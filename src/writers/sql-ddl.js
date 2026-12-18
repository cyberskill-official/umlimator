const SQW_DIALECTS = ['postgres', 'mysql', 'sqlserver', 'oracle', 'snowflake', 'bigquery'];

const SQW_STR = (s, fb = '') => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : fb);

// line breaks, NUL and the other control characters, which no quoted name or one-line comment should carry, and the
// invisible format characters that would make a name or comment read other than it runs: the bidirectional embeddings,
// overrides and isolates (U+202A-202E, U+2066-2069), zero-width spaces and joiners and the direction marks
// (U+200B-200F), the line and paragraph separators (U+2028, U+2029) and the byte order mark (U+FEFF) (audit R4)
const SQW_CTRL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g;

// the longest name each dialect takes: Postgres 63 bytes, MySQL 64 characters, SQL Server 128 (UTF-16 units), Oracle 128
// bytes, Snowflake 255 characters; BigQuery 1024 bytes for a table, 300 characters for a column and 128 for anything
// else (audit R9, R10)
// BigQuery: a column (or STRUCT field) name holds only letters, marks, numbers, connectors, dashes, spaces and
// & % = + : ' < > # |, and a table name only letters, marks, numbers, connectors, dashes and spaces; any other character
// is written "_" (audit R15, R16, R17). A column name never starts with one of the prefixes BigQuery keeps for itself
const SQW_BQ_COL_BAD = /[^\p{L}\p{M}\p{N}\p{Pc}\p{Pd}\p{Zs}&%=+:'<>#|]/gu;
const SQW_BQ_COL_PREFIX = /^(?:_TABLE_|_FILE_|_PARTITION|_ROW_TIMESTAMP|__ROOT__|_COLIDENTIFIER|_CHANGE_)/i;
const sqwBqSafe = s => (SQW_BQ_COL_PREFIX.test(s) ? `c${s}` : s);
const sqwBqCol = s => sqwBqSafe(s.replace(SQW_BQ_COL_BAD, '_'));
const SQW_BQ_TABLE_BAD = /[^\p{L}\p{M}\p{N}\p{Pc}\p{Pd}\p{Zs}]/gu;
const SQW_NAME_MAX = { postgres: 63, mysql: 64, sqlserver: 128, oracle: 128, snowflake: 255, bigquery: 128 };
const SQW_BQ_NAME_MAX = { table: 1024, column: 300 };
const sqwNameLen = (s, dialect, kind) => {
  if (dialect === 'sqlserver') return s.length;
  const bytes = dialect === 'postgres' || dialect === 'oracle' || (dialect === 'bigquery' && kind === 'table');
  let n = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    n += bytes ? (cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4) : 1;
  }
  return n;
};
// 32-bit FNV-1a of a name's UTF-16 units, as 8 hex digits
const sqwHash = s => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
};
// a name the dialect takes as it is, else as much of it as fits, whole characters only, then "_" and the hash of the
// whole name, so two long names with one start stay apart (audit R9)
function sqwFitName(s, dialect, kind) {
  const max = (dialect === 'bigquery' && SQW_BQ_NAME_MAX[kind]) || SQW_NAME_MAX[dialect];
  if (sqwNameLen(s, dialect, kind) <= max) return s;
  const tail = `_${sqwHash(s)}`, room = max - tail.length;
  let head = '', n = 0;
  for (const ch of s) {
    const w = sqwNameLen(ch, dialect, kind);
    if (n + w > room) break;
    head += ch; n += w;
  }
  return head + tail;
}

// a quoted identifier, escaped the way each dialect reads it: the closing quote doubled ("" for ANSI, Postgres and
// Snowflake, `` for MySQL, ]] for SQL Server); for Oracle, whose quoted names cannot hold a double quote at all, each
// one taken out (audit R4); and for BigQuery, whose quoted names take string escapes, a backslash before each backtick
// and backslash
function sqwQuote(name, dialect) {
  // a lone surrogate half is no character, so no name holds one, on any path (audit R18, R19)
  const s = SQW_STR(name, 'col').replace(SQW_CTRL, '').replace(/\p{Cs}/gu, '_') || 'col';
  if (dialect === 'mysql') return '`' + s.replace(/`/g, '``') + '`';
  if (dialect === 'bigquery') return '`' + s.replace(/[\\`]/g, '\\$&') + '`';
  if (dialect === 'sqlserver') return '[' + s.replace(/\]/g, ']]') + ']';
  if (dialect === 'oracle') return '"' + (s.replace(/"/g, '') || 'col') + '"';
  return '"' + s.replace(/"/g, '""') + '"';
}

// a column type as written, kept only when it reads as one type by this grammar, so nothing can end the column and
// start another column, clause or statement (audit R4: a grammar, not a character allowlist, so a type cannot carry
// MASKING POLICY, SRID, INVISIBLE, ENCRYPT, SPARSE, ROWGUIDCOL, FILESTREAM or any other column option):
//   type  := head [args] [generic] array*            then, at the top, tail*
//   head  := word (" " varying | " " precision)*      (national char..., long raw|varchar too); a word is
//            [A-Za-z_][A-Za-z0-9_]* with "."-joined parts (a schema's type), never a keyword that would extend the column
//   args  := "(" arg ("," arg)* ")"                    arg: words and numbers ([A-Za-z0-9_.]) apart by spaces, or a
//            single-quoted literal of [A-Za-z0-9 _.-]
//   generic := "<" item ("," item)* ">"               item: [name (" " | ":")] type
//   array := "[" digits "]"
//   interval := interval [field [args] [to field [args]]]   field: year | month | day | hour | minute | second
//   tail  := unsigned | zerofill | signed | varying | precision | char | byte | binary | array array* |
//            (with time zone | without time zone | with local time zone) array*
// Spaces may sit between tokens. A type over SQW_TYPE_MAX characters is not written; the check is one pass, linear in
// the type. Kept: enum('a','b'), timestamp(3) with time zone, decimal(10,2) unsigned, geometry(Point, 4326),
// ARRAY<STRING>, STRUCT<a INT64, b STRING>, numeric(10,2)[], varchar2(100 char), varchar(max), double precision,
// character varying(255)
const SQW_TYPE_STOP = new Set(['references', 'constraint', 'primary', 'foreign', 'key', 'unique', 'check', 'default', 'not', 'null', 'generated', 'as', 'on',
  'collate', 'identity', 'auto_increment', 'autoincrement', 'charset', 'with', 'without', 'using', 'comment', 'encode', 'compression', 'virtual', 'stored',
  'masking', 'policy', 'srid', 'invisible', 'visible', 'encrypt', 'sparse', 'rowguidcol', 'filestream', 'tag', 'projection']);
const SQW_TYPE_MODS = new Set(['varying', 'precision']);
const SQW_TYPE_TAILS = new Set(['unsigned', 'zerofill', 'signed', 'varying', 'precision', 'char', 'byte', 'binary']);
const SQW_INTERVAL_FIELDS = new Set(['year', 'month', 'day', 'hour', 'minute', 'second']);
const SQW_TYPE_MAX = 1024, SQW_TYPE_DEPTH = 32;
// whether the word m goes on a type's head whose last word is prev: character varying, double precision, national char,
// long raw. Inside "<...>" a first word the next one goes on with is the type's head, never a field's name (audit R7)
const sqwHeadMore = (prev, m) => SQW_TYPE_MODS.has(m) || (prev === 'national' && /^(?:char|character|nchar|varchar)$/.test(m)) || (prev === 'long' && /^(?:raw|varchar)$/.test(m));
const sqwIsAlpha = c => (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || c === '_';
const sqwIsDigit = c => c >= '0' && c <= '9';
const sqwIsWordCh = c => sqwIsAlpha(c) || sqwIsDigit(c);
const sqwIsLit = c => sqwIsWordCh(c) || c === ' ' || c === '.' || c === '-';
function sqwTypeOk(raw) {
  const t = SQW_STR(raw), n = t.length;
  if (!t.trim() || n > SQW_TYPE_MAX) return false;
  let i = 0;
  const sp = () => { const s = i; while (i < n && t[i] === ' ') i++; return i > s; };
  // a word at i (letters, digits, "_", "."-joined parts), lower case, or null with i unmoved
  const word = () => {
    if (i >= n || !sqwIsAlpha(t[i])) return null;
    const s = i;
    for (;;) {
      while (i < n && sqwIsWordCh(t[i])) i++;
      if (i + 1 < n && t[i] === '.' && sqwIsAlpha(t[i + 1])) { i++; continue; }
      break;
    }
    return t.slice(s, i).toLowerCase();
  };
  // the word at i when it is the next one after spaces, else null with i unmoved
  const nextWord = () => { const s = i; if (!sp()) return null; const w = word(); if (w === null) i = s; return w; };
  const args = () => { // at "("
    i++;
    for (;;) {
      sp();
      if (t[i] === "'") {
        i++;
        while (i < n && t[i] !== "'") { if (!sqwIsLit(t[i])) return false; i++; }
        if (i >= n) return false;
        i++;
      } else {
        if (i >= n || !(sqwIsWordCh(t[i]) || t[i] === '.')) return false;
        for (;;) { // words and numbers apart by spaces: 10, max, 100 char, Point
          while (i < n && (sqwIsWordCh(t[i]) || t[i] === '.')) i++;
          const s = i;
          sp();
          if (i < n && (sqwIsWordCh(t[i]) || t[i] === '.')) continue;
          i = s;
          break;
        }
      }
      sp();
      if (t[i] === ',') { i++; continue; }
      if (t[i] === ')') { i++; return true; }
      return false;
    }
  };
  let type;
  const generic = depth => { // at "<"
    i++;
    for (;;) {
      sp();
      const w = word();
      if (w === null) return false;
      // a field's name before its type (STRUCT<a INT64>, struct<a:int>), else the word is the type's own head
      if (t[i] === ':') { i++; sp(); if (!type(depth + 1)) return false; } else {
        const s = i;
        sp();
        if (i > s && i < n && sqwIsAlpha(t[i]) && !sqwHeadMore(w, peek())) { if (!type(depth + 1)) return false; } else { i = s; if (!type(depth + 1, w)) return false; }
      }
      sp();
      if (t[i] === ',') { i++; continue; }
      if (t[i] === '>') { i++; return true; }
      return false;
    }
  };
  const peek = () => { const s = i, w = word(); i = s; return w; };
  type = (depth, head) => {
    if (depth > SQW_TYPE_DEPTH) return false;
    const w = head ?? word();
    if (w === null || (SQW_TYPE_STOP.has(w) && w !== 'character')) return false;
    let prev = w;
    for (;;) { // the words of a type's head: character varying, double precision, national char, long raw
      const s = i, m = nextWord();
      if (m !== null && sqwHeadMore(prev, m)) { prev = m; continue; }
      i = s;
      break;
    }
    // an interval's fields: interval day, interval day(3) to second(6), interval year to month
    const fieldArgs = () => { const s = i; sp(); if (t[i] === '(') return args(); i = s; return true; };
    let fielded = false;
    if (prev === 'interval') {
      const s0 = i, f = nextWord();
      if (f !== null && SQW_INTERVAL_FIELDS.has(f)) {
        fielded = true;
        if (!fieldArgs()) return false;
        const s1 = i;
        if (nextWord() === 'to') { if (!SQW_INTERVAL_FIELDS.has(nextWord()) || !fieldArgs()) return false; } else i = s1;
      } else i = s0;
    }
    let s = i;
    sp();
    if (!fielded && t[i] === '(') { if (!args()) return false; s = i; sp(); }
    if (!fielded && t[i] === '<') { if (!generic(depth)) return false; s = i; sp(); }
    i = s;
    return arrays();
  };
  // array suffixes ([] or [n], any number), spaces allowed before each; i is left after the last one
  const arrays = () => {
    let s = i;
    sp();
    while (t[i] === '[') {
      i++;
      while (i < n && sqwIsDigit(t[i])) i++;
      if (t[i] !== ']') return false;
      i++;
      s = i;
      sp();
    }
    i = s;
    return true;
  };
  sp();
  if (!type(0)) return false;
  for (;;) { // the words allowed after a type
    const w = nextWord();
    if (w === null) break;
    if (SQW_TYPE_TAILS.has(w)) continue;
    if (w === 'array') { if (!arrays()) return false; continue; } // integer ARRAY, integer ARRAY[4]
    if (w === 'with' || w === 'without') {
      let z = nextWord();
      if (w === 'with' && z === 'local') z = nextWord();
      if (z !== 'time' || nextWord() !== 'zone') return false;
      if (!arrays()) return false; // timestamp with time zone[]
      continue;
    }
    return false;
  }
  sp();
  return i === n;
}
const SQW_ACTIONS = new Set(['CASCADE', 'SET NULL', 'SET DEFAULT', 'RESTRICT', 'NO ACTION']);
// the referential actions each dialect accepts, for ON DELETE and ON UPDATE (Oracle has no ON UPDATE)
const SQW_DIALECT_ACTIONS = {
  mysql: { 'ON DELETE': new Set(['CASCADE', 'SET NULL', 'RESTRICT', 'NO ACTION']), 'ON UPDATE': new Set(['CASCADE', 'SET NULL', 'RESTRICT', 'NO ACTION']) },
  sqlserver: { 'ON DELETE': new Set(['NO ACTION', 'CASCADE', 'SET NULL', 'SET DEFAULT']), 'ON UPDATE': new Set(['NO ACTION', 'CASCADE', 'SET NULL', 'SET DEFAULT']) },
  oracle: { 'ON DELETE': new Set(['CASCADE', 'SET NULL']), 'ON UPDATE': new Set() },
};
const SQW_METHODS = new Set(['btree', 'hash', 'gin', 'gist', 'brin', 'spgist']);
// a referential action, upper case with single spaces, when it is one SQL names; else ''
const sqwAction = v => { const a = SQW_STR(v).trim().replace(/\s+/g, ' ').toUpperCase(); return SQW_ACTIONS.has(a) ? a : ''; };
// a comment's text on one line, with no control characters, no "$" (so no dollar quote can open) and no start or end of
// comment in it (Postgres and SQL Server nest comments, so a "/*" in the text would keep the comment open past its own "*/")
const sqwComment = v => {
  // a lone surrogate half (no character on its own, and no valid UTF-8) is written as "?" (audit R18)
  let s = SQW_STR(v).replace(SQW_CTRL, ' ').replace(/\$/g, '').replace(/\p{Cs}/gu, '?');
  while (/\/\*|\*\//.test(s)) s = s.replace(/\*\//g, '* /').replace(/\/\*/g, '/ *');
  return s;
};

// a type that passed sqwTypeOk as a tree: { head: lower-case head words joined by " ", args: the text inside "(...)" or
// null, items: [{ name, type }] inside "<...>" or null, arrays: how many array levels it has, zone: 'with', 'without',
// 'local' or null } (audit R6)
function sqwTypeTree(t) {
  const n = t.length;
  let i = 0;
  const sp = () => { while (i < n && t[i] === ' ') i++; };
  const word = () => { const s = i; while (i < n && (sqwIsWordCh(t[i]) || (t[i] === '.' && sqwIsAlpha(t[i + 1] || '')))) i++; return t.slice(s, i); };
  const peekWord = () => { const s = i; sp(); const w = i < n && sqwIsAlpha(t[i]) ? word() : ''; i = s; return w.toLowerCase(); };
  const nextWord = () => { sp(); return word(); };
  const brackets = () => { let k = 0; for (;;) { const s = i; sp(); if (t[i] !== '[') { i = s; return k; } while (t[i] !== ']') i++; i++; k++; } };
  const args = () => { const s = ++i; let q = false; while (q || t[i] !== ')') { if (t[i] === "'") q = !q; i++; } return t.slice(s, i++); };
  let node;
  const items = () => { // at "<"
    i++;
    const list = [];
    for (;;) {
      sp();
      const s = i, w = word();
      let name = null;
      if (t[i] === ':') { i++; name = w; } else {
        const s2 = i;
        sp();
        if (i > s2 && i < n && sqwIsAlpha(t[i]) && !sqwHeadMore(w.toLowerCase(), peekWord())) name = w; else i = s;
      }
      sp();
      list.push({ name, type: node() });
      sp();
      if (t[i++] === '>') return list;
    }
  };
  node = () => {
    const words = [nextWord().toLowerCase()];
    for (;;) {
      const m = peekWord(), prev = words[words.length - 1];
      if (m && sqwHeadMore(prev, m)) { words.push(nextWord().toLowerCase()); continue; }
      break;
    }
    if (words[0] === 'interval') {
      const s = i, f = peekWord();
      if (SQW_INTERVAL_FIELDS.has(f)) { // an interval's fields are only its kind: INTERVAL either way
        nextWord(); { const s1 = i; sp(); if (t[i] === '(') args(); else i = s1; }
        if (peekWord() === 'to') { nextWord(); nextWord(); const s1 = i; sp(); if (t[i] === '(') args(); else i = s1; }
        return { head: 'interval', args: null, items: null, arrays: brackets(), zone: null };
      }
      i = s;
    }
    const r = { head: words.join(' '), args: null, items: null, arrays: 0, zone: null };
    let s = i;
    sp();
    if (t[i] === '(') { r.args = args(); s = i; sp(); }
    if (t[i] === '<') { r.items = items(); s = i; }
    i = s;
    r.arrays = brackets();
    return r;
  };
  sp();
  const root = node();
  for (;;) { // the words after a type at the top: its tails
    const w = nextWord().toLowerCase();
    if (!w) break;
    if (w === 'array') { root.arrays += Math.max(1, brackets()); continue; }
    if (w === 'with' || w === 'without') {
      let z = nextWord().toLowerCase();
      if (z === 'local') { root.zone = 'local'; nextWord(); } else root.zone = w;
      nextWord();
      root.arrays += brackets();
      continue;
    }
    root.tails = [...(root.tails || []), w];
  }
  return root;
}

// a type as BigQuery writes it, or null when it names no BigQuery type, for the caller to write as STRING with a
// "type not written" comment: a scalar's head is mapped to BigQuery's name (INT64, FLOAT64, NUMERIC, STRING, BYTES,
// TIMESTAMP ...); text[], integer ARRAY, integer ARRAY[4] and ARRAY<integer> are ARRAY<INT64>, the element mapped too; a
// STRUCT's fields keep their names and map their types; BigQuery has no array of arrays, so an array of an array is null,
// as is any type BigQuery lacks (MAP<...>, MONEY, INET, a schema's own type ...). Literals are never upper-cased: an
// enum or set is STRING (audit R6)
// BigQuery's reserved keywords, which a STRUCT field's name can only be when quoted (audit R8)
const SQW_BQ_RESERVED = new Set(('ALL AND ANY ARRAY AS ASC ASSERT_ROWS_MODIFIED AT BETWEEN BY CASE CAST COLLATE CONTAINS CREATE CROSS CUBE CURRENT ' +
  'DEFAULT DEFINE DESC DISTINCT ELSE END ENUM ESCAPE EXCEPT EXCLUDE EXISTS EXTRACT FALSE FETCH FOLLOWING FOR FROM FULL GROUP GROUPING GROUPS ' +
  'HASH HAVING IF IGNORE IN INNER INTERSECT INTERVAL INTO IS JOIN LATERAL LEFT LIKE LIMIT LOOKUP MERGE NATURAL NEW NO NOT NULL NULLS OF ON ' +
  'OR ORDER OUTER OVER PARTITION PRECEDING PROTO QUALIFY RANGE RECURSIVE RESPECT RIGHT ROLLUP ROWS SELECT SET SOME STRUCT TABLESAMPLE THEN ' +
  'TO TREAT TRUE UNBOUNDED UNION UNNEST USING WHEN WHERE WINDOW WITH WITHIN').split(' '));
function sqwBqType(raw) {
  const t = SQW_STR(raw).trim();
  if (!sqwTypeOk(t)) return null;
  const scalar = x => {
    const h = x.head, a = x.args, num = a !== null && /^\s*\d+\s*$/.test(a);
    if (x.items) return null;
    if (h === 'interval') return 'INTERVAL';
    if (/^(?:(?:big|small|tiny|medium)?int(?:eger)?\d*|(?:big|small)?serial\d*|int64|byteint)$/.test(h)) return 'INT64';
    if (/^(?:float\d*|double(?: precision)?|real|float64)$/.test(h)) return 'FLOAT64';
    // a precision and scale: NUMERIC holds a scale up to 9 and 29 digits before the point, BIGNUMERIC a scale up to 38 and
    // 38 digits before it; a precision alone has scale 0; a number either cannot hold is not written (audit R7)
    const ps = () => {
      const g = /^\s*(\d+)\s*(?:,\s*(\d+)\s*)?$/.exec(a);
      if (!g) return null;
      const p = +g[1], sc = g[2] === undefined ? 0 : +g[2];
      return p >= 1 && sc <= p ? { p, sc, txt: g[2] === undefined ? `${p}` : `${p},${sc}` } : null;
    };
    const big = q => (q && q.sc <= 38 && q.p - q.sc <= 38 ? `BIGNUMERIC(${q.txt})` : null);
    if (/^(?:decimal|numeric|dec|number)$/.test(h)) {
      if (a === null) return 'NUMERIC';
      const q = ps();
      return q && q.sc <= 9 && q.p - q.sc <= 29 ? `NUMERIC(${q.txt})` : big(q);
    }
    if (/^(?:bignumeric|bigdecimal)$/.test(h)) return a === null ? 'BIGNUMERIC' : big(ps());
    if (/^bool(?:ean)?$/.test(h)) return 'BOOL';
    if (h === 'string') return num ? `STRING(${a.trim()})` : a === null ? 'STRING' : null;
    if (h === 'bytes') return num ? `BYTES(${a.trim()})` : a === null ? 'BYTES' : null;
    if (/^(?:national )?(?:n?varchar2?|n?char(?:acter)?)(?: varying)?$|^(?:national )?(?:char|character|nchar|varchar)$|^long varchar$/.test(h)) return 'STRING';
    if (/^(?:(?:tiny|medium|long|ci|n)?text|uuid|n?clob|enum|set)$/.test(h)) return 'STRING';
    if (/^(?:bytea|(?:tiny|medium|long)?blob|binary|varbinary|raw|long raw)$/.test(h)) return 'BYTES';
    if (/^jsonb?$/.test(h)) return 'JSON';
    if (h === 'date') return 'DATE';
    if (/^(?:datetime2?|smalldatetime|timestamp_ntz)$/.test(h)) return 'DATETIME';
    if (h === 'timestamp' && x.zone === 'without') return 'DATETIME'; // a time of day with no zone is BigQuery's DATETIME (audit R7)
    if (/^(?:timestamptz|timestamp|datetimeoffset|timestamp_tz|timestamp_ltz)$/.test(h)) return 'TIMESTAMP';
    if (h === 'time') return x.zone === 'with' ? null : 'TIME';
    if (h === 'geography') return a === null ? 'GEOGRAPHY' : null;
    return null;
  };
  const map = (x, top) => {
    let el;
    if (x.items && x.head === 'array') {
      if (x.items.length !== 1 || x.items[0].name !== null || x.arrays) return null;
      const inner = map(x.items[0].type, false);
      return inner === null || inner.startsWith('ARRAY<') ? null : `ARRAY<${inner}>`;
    }
    if (x.items && x.head === 'struct') {
      // a field's name is written as it is when it is a plain name and no reserved word, else quoted (from) (audit R7, R8);
      // a character BigQuery refuses in a name is "_" (a.b is a_b), and two fields never share a name in any case (audit R16)
      const seen = new Set();
      const fname = raw => {
        const base = sqwBqCol(raw) || '_';
        let f = base;
        for (let n = 2; seen.has(f.toLowerCase()); n++) f = sqwBqSafe(`${base}_${n}`); // _file_2 is no _FILE_ name (audit R18)
        seen.add(f.toLowerCase());
        return /^[A-Za-z_][A-Za-z0-9_]*$/.test(f) && !SQW_BQ_RESERVED.has(f.toUpperCase()) ? f : sqwQuote(f, 'bigquery');
      };
      const fs = x.items.map(f => { const ft = map(f.type, false); return ft === null ? null : f.name === null ? ft : `${fname(f.name)} ${ft}`; });
      if (fs.includes(null)) return null;
      el = `STRUCT<${fs.join(', ')}>`;
    } else if (x.items && x.head === 'range') {
      const inner = x.items.length === 1 && x.items[0].name === null ? map(x.items[0].type, false) : null;
      if (!/^(?:DATE|DATETIME|TIMESTAMP)$/.test(inner || '')) return null;
      el = `RANGE<${inner}>`;
    } else {
      el = scalar(x);
      if (el === null) return null;
    }
    if (top && x.tails && x.tails.some(w => !/^(?:unsigned|signed|zerofill|binary)$/.test(w) || (w === 'binary' && el !== 'STRING'))) return null;
    if (x.arrays > 1) return null; // BigQuery has no array of arrays
    return x.arrays === 1 ? `ARRAY<${el}>` : el;
  };
  return map(sqwTypeTree(t), true);
}

function sqwMapType(raw, dialect) {
  const t = SQW_STR(raw).trim() || 'varchar(255)';
  const low = t.toLowerCase();
  if (dialect === 'postgres') {
    if (low === 'int64') return 'BIGINT';
    if (low === 'string') return 'TEXT';
    if (low === 'bool') return 'BOOLEAN';
    return t;
  }
  if (dialect === 'mysql') {
    if (low === 'text') return 'TEXT';
    if (low === 'boolean' || low === 'bool') return 'TINYINT(1)';
    if (low === 'jsonb') return 'JSON';
    if (low === 'uuid') return 'CHAR(36)';
    if (low === 'serial') return 'INT AUTO_INCREMENT';
    if (low === 'bigserial') return 'BIGINT AUTO_INCREMENT';
    return t;
  }
  if (dialect === 'sqlserver') {
    if (low === 'boolean' || low === 'bool') return 'BIT';
    if (low === 'text') return 'NVARCHAR(MAX)';
    if (/^varchar\((\d+)\)$/i.test(t)) return t.replace(/^varchar/i, 'NVARCHAR');
    if (low === 'timestamp' || low === 'timestamptz') return 'DATETIME2';
    if (low === 'uuid') return 'UNIQUEIDENTIFIER';
    if (low === 'json' || low === 'jsonb') return 'NVARCHAR(MAX)';
    if (low === 'serial') return 'INT IDENTITY(1,1)';
    if (low === 'bigserial') return 'BIGINT IDENTITY(1,1)';
    return t;
  }
  if (dialect === 'oracle') {
    if (low === 'boolean' || low === 'bool') return 'NUMBER(1)';
    if (low === 'int' || low === 'integer') return 'NUMBER(10)';
    if (low === 'bigint' || low === 'int64') return 'NUMBER(19)';
    if (low === 'text') return 'CLOB';
    if (/^varchar\((\d+)\)$/i.test(t)) return t.replace(/^varchar/i, 'VARCHAR2');
    if (low === 'json' || low === 'jsonb') return 'CLOB';
    if (low === 'serial') return 'NUMBER(10) GENERATED BY DEFAULT AS IDENTITY';
    if (low === 'bigserial') return 'NUMBER(19) GENERATED BY DEFAULT AS IDENTITY';
    return t;
  }
  if (dialect === 'snowflake') {
    if (low === 'json' || low === 'jsonb') return 'VARIANT';
    if (low === 'text') return 'VARCHAR';
    if (low === 'serial' || low === 'bigserial') return 'NUMBER AUTOINCREMENT';
    return t;
  }
  if (dialect === 'bigquery') return sqwBqType(t);
  return t;
}

function exportSqlDdl(model, dialect = 'postgres') {
  const d = String(dialect || 'postgres').toLowerCase();
  if (!SQW_DIALECTS.includes(d)) {
    throw new Error(`Unsupported SQL dialect "${dialect}". Expected one of: ${SQW_DIALECTS.join(', ')}`);
  }
  const m = model && typeof model === 'object' ? model : {};
  const arr = x => (Array.isArray(x) ? x : []);
  const nodes = arr(m.nodes).filter(n => n && typeof n === 'object');
  const edges = arr(m.edges).filter(e => e && typeof e === 'object');

  const tables = nodes.filter(n => !n.type || n.type === 'er.Entity' || n.type === 'data.Table' || n.type === 'uml.Class');
  const colTypes = new Set(['data.Column', 'er.Column', 'uml.Property']);
  const isColMember = c => c && typeof c === 'object' && (!c.type || colTypes.has(c.type));
  const colName = c => SQW_STR(c.label) || SQW_STR(c.id, 'col');
  const colType = c => { const p = c.props || {}; return SQW_STR(p.dataType || p.valueType || 'varchar(255)').trim() || 'varchar(255)'; };
  const tRaw = t => SQW_STR(t.label) || SQW_STR(t.id, 'table');

  // each name as it is written, once its control characters are out and the dialect has its say (for BigQuery a "." in a
  // table's name is "_", as a quoted name with one is a path, and the other characters BigQuery refuses in a name are
  // "_" too; Oracle's quoted names hold no double quote) (audit R4, R5, R15, R16)
  const finalName = (raw, isTable) => {
    let s = raw.replace(SQW_CTRL, '').replace(/\p{Cs}/gu, '_'); // a lone surrogate half is no character (audit R18)
    if (d === 'bigquery') s = isTable ? s.replace(SQW_BQ_TABLE_BAD, '_') : sqwBqCol(s);
    if (d === 'oracle') s = s.replace(/"/g, '');
    return s || 'col';
  };
  // two tables, or two columns of one table, never share a written name: a name the dialect leaves as it is keeps its
  // own, first come first served, and the others take the next free of base, base_2, base_3 ..., in order; the same name
  // in CREATE, ALTER, REFERENCES and INDEX. MySQL and SQL Server match names in any case, as BigQuery does columns
  // (audit R5, R6). A name longer than the dialect takes is cut to fit with a hash of the whole name, and so is each
  // base_2 ... that would run over (audit R9)
  const caseFree = isTable => d === 'mysql' || d === 'sqlserver' || (d === 'bigquery' && !isTable);
  const assign = (items, isTable, taken = new Set(), kind = isTable ? 'table' : 'column') => {
    const key = s => (caseFree(isTable) ? s.toLowerCase() : s), names = new Map();
    const fit = s => sqwFitName(s, d, kind);
    for (const pass of [true, false]) {
      for (const [obj, raw] of items) {
        const full = finalName(raw, isTable), base = fit(full);
        if ((base === raw) !== pass || names.has(obj)) continue;
        let x = base;
        // a numbered BigQuery column name is checked for a reserved prefix again (_file_2 starts with _FILE_) (audit R18)
        for (let k = 2; taken.has(key(x)); k++) x = fit(d === 'bigquery' && !isTable ? sqwBqSafe(`${full}_${k}`) : `${full}_${k}`);
        taken.add(key(x));
        names.set(obj, x);
      }
    }
    return names;
  };
  const tName = assign(tables.map(t => [t, tRaw(t)]), true);
  // two column names are one when the dialect reads them as one (audit R7)
  const ckey = s => (caseFree(false) ? s.toLowerCase() : s);
  const colsOf = t => arr(t.members).filter(isColMember);
  const tbl = t => sqwQuote(tName.get(t), d);
  const colLookup = new Map();
  for (const t of tables) {
    for (const c of arr(t.members)) {
      if (isColMember(c) && c.id != null) colLookup.set(c.id, { table: t, col: c });
    }
  }

  const out = [`-- Generated by Umlimator (${d})`];
  // each foreign key: its table, the constraint name it is written with before that name is made to fit and kept apart
  // from the others, and the statement's text after the name; the same statement twice is written once (audit R9)
  const alterFks = [];
  const fkEntry = (t, raw, body) => ({ t, raw, body, key: `${tName.get(t)}\u0000${d === 'bigquery' ? '' : raw}\u0000${body}` });
  const createIndexes = [];

  // a type as the dialect writes it, and whether it was written as it came: a type out of the grammar, or one BigQuery
  // has no form for, is written as the dialect's varchar(255) with a comment
  const typeOf = raw => {
    const mapped = sqwTypeOk(raw) ? sqwMapType(raw, d) : null;
    return mapped === null ? [sqwMapType('varchar(255)', d), false] : [mapped, true];
  };
  // a BigQuery ARRAY column (a repeated field), which can be neither a key nor referenced by one (audit R7, R8)
  const bqArr = c => d === 'bigquery' && typeOf(colType(c))[0].startsWith('ARRAY<');
  // a table's primary-key columns, in order, as its CREATE TABLE writes them
  const pkOf = t => colsOf(t).filter(c => c.props && c.props.primaryKey && !bqArr(c));
  // whether a foreign key may reference column c of t alone: t's whole primary key, or a column written UNIQUE (audit R8)
  const isKeyCol = (t, c) => { const pk = pkOf(t); return (pk.length === 1 && pk[0] === c) || (d !== 'bigquery' && !!c.props && !!c.props.unique && !c.props.primaryKey); };
  // the type a key column takes for the column it references: the type that column is written as (a type not written is
  // the dialect's varchar(255)), a serial as the integer it counts in; the generated id is a bigint
  const keyTypeRaw = raw => (typeOf(raw)[1] ? raw : 'varchar(255)')
    .replace(/^(?:bigserial|serial8)$/i, 'bigint').replace(/^(?:serial|serial4)$/i, 'integer').replace(/^(?:smallserial|serial2)$/i, 'smallint');
  const keyType = c => (c ? keyTypeRaw(colType(c)) : 'bigint');
  // a type as it is written, in one spelling, to tell whether two columns hold the same values: lower case, an identity
  // clause out, and the integer names one type goes by taken as one (audit R8)
  const sameType = (a, b) => {
    const norm = raw => typeOf(keyTypeRaw(raw))[0].toLowerCase().replace(/\s+/g, ' ')
      .replace(/ (?:auto_increment|autoincrement|identity\(1,1\)|generated by default as identity)$/, '')
      .replace(/^(?:int|int4|integer)$/, 'integer').replace(/^(?:int8|bigint)$/, 'bigint').replace(/^(?:int2|smallint)$/, 'smallint');
    return norm(a) === norm(b);
  };
  // the column of t named raw, matched first as written, then as the dialect reads names
  const colByName = (cols, raw) => cols.find(c => colName(c) === raw) || cols.find(c => ckey(colName(c)) === ckey(raw));

  // relationship edges not already drawn by a column's props.references: each a foreign key on the edge's target table,
  // named for its table, the table it references and its columns (two edges between the same tables keep apart). With no
  // fromColumn the key references the parent's primary key, all its columns in order, else its generated id (a table with
  // no columns), else a column named id written UNIQUE; a parent with none of these, a fromColumn it lacks, or a toColumn
  // for a key of more than one column, takes no key and a comment says so (audit R7, R8). A key column the target table
  // lacks is added to it, typed as the column it references
  const edgeFks = [], addedCols = new Map(), keyOwner = new Map();
  // a column that already references a parent through props.references is that parent's key column: no other parent's
  // default-named edge takes it (an explicit toColumn is used as declared) (audit R12, R14)
  for (const t of tables) for (const c of arr(t.members)) {
    const ref = c && c.props && c.props.references != null ? colLookup.get(c.props.references) : null;
    if (isColMember(c) && ref) keyOwner.set(c, ref.table);
  }
  for (const e of edges) {
    if (e.type && e.type !== 'er.Relationship' && e.type !== 'data.Relation' && e.type !== 'data.ForeignKey') continue;
    const fromT = tables.find(t => t.id === e.from), toT = tables.find(t => t.id === e.to);
    if (!fromT || !toT) continue;
    // the parent's name as it is written, so two parents that share a label name their key columns apart (audit R9)
    const fromName = tName.get(fromT);
    const hasColRef = arr(toT.members).some(c => c && c.props && c.props.references && colLookup.get(c.props.references)?.table === fromT);
    if (hasColRef) continue;
    const ep = e.props || {};
    const skip = why => edgeFks.push({ fromT, toT, skip: why });
    const fromCols = colsOf(fromT), toCols = colsOf(toT), fromColumn = SQW_STR(ep.fromColumn), toColumn = SQW_STR(ep.toColumn);
    // refs: the parent's columns the key references, null for its generated id
    let refs;
    if (!fromCols.length) {
      if (fromColumn && ckey(fromColumn) !== ckey('id')) { skip(`which has no column ${sqwComment(fromColumn)}`); continue; }
      refs = [null];
    } else if (fromColumn) {
      const c = colByName(fromCols, fromColumn);
      if (!c || bqArr(c)) { skip(c ? `whose column ${sqwComment(fromColumn)} is an ARRAY` : `which has no column ${sqwComment(fromColumn)}`); continue; }
      refs = [c];
    } else {
      const pk = pkOf(fromT);
      if (pk.length) refs = pk;
      else {
        const idc = colByName(fromCols, 'id');
        if (!idc || !isKeyCol(fromT, idc)) { skip('which has no key column'); continue; }
        refs = [idc];
      }
    }
    if (refs.length > 1 && toColumn) { skip(`whose key has ${refs.length} columns, more than the one toColumn names`); continue; }
    const added = addedCols.get(toT) || [];
    addedCols.set(toT, added);
    // a key column added to the target table, or one an earlier edge from the same parent added by that name and type;
    // two parents never share one (audit R9)
    const addCol = (name, type) => {
      let x = added.find(y => ckey(y.name) === ckey(name) && y.type === type && y.from === fromT);
      if (!x) { x = { name, type, from: fromT }; added.push(x); }
      return { added: x };
    };
    let kids;
    if (refs.length > 1) {
      // one column per primary-key column, named <parent>_<column> and never an existing column's name (audit R8)
      kids = refs.map(c => addCol(`${fromName.toLowerCase()}_${colName(c)}`, keyType(c)));
    } else {
      const fkCol = toColumn || `${fromName.toLowerCase()}_id`, type = keyType(refs[0]);
      // the default name follows the parent's written name; when that was cut or renamed, a column the author named
      // after the parent's label is still the key column, as long as no other table carries that label (audit R10)
      const label = tRaw(fromT), labelCol = `${label.toLowerCase()}_id`;
      const lk = x => ckey(String(x).toLowerCase());
      const labelOnly = !toColumn && label !== fromName
        && !tables.some(t => t !== fromT && (lk(tRaw(t)) === lk(label) || lk(tName.get(t)) === lk(label)));
      const found = toCols.length ? (colByName(toCols, fkCol) || (labelOnly ? colByName(toCols, labelCol) : null)) : null;
      // a child column that another parent's key already uses is never shared by a default-named key: the second parent
      // gets a column of its own. A column an explicit toColumn names (a keyless child's generated id included) is the
      // author's choice and is used as declared (audit R11, R13)
      const free = k => !keyOwner.has(k) || keyOwner.get(k) === fromT;
      const own = found && (toColumn || free(found)) ? found : null;
      // the child's own column the edge's toColumn names is the key column, as the author chose it; the one the default
      // name finds, or for a table with no columns its generated id, is the key column only when it is written as the type
      // of the column it references, else the key column is a new one beside it (audit R7, R8)
      const genKey = `gen:${toT.id}`;
      if (own && (toColumn || sameType(colType(own), type))) { kids = [{ own }]; if (!keyOwner.has(own)) keyOwner.set(own, fromT); }
      else if (!toCols.length && ckey(fkCol) === ckey('id') && sameType('bigint', type) && (toColumn || free(genKey))) { kids = [{ gen: true }]; if (!keyOwner.has(genKey)) keyOwner.set(genKey, fromT); }
      else kids = [addCol(fkCol, type)];
    }
    edgeFks.push({ fromT, toT, refs, kids, onDelete: sqwAction(ep.onDelete), onUpdate: sqwAction(ep.onUpdate) });
  }

  // each table's columns' written names: its own columns first, then the key columns edges add to it
  const colNames = new Map(), cName = c => colNames.get(c);
  for (const t of tables) {
    const own = assign(colsOf(t).map(c => [c, colName(c)]), false);
    // a table with no columns has the generated id, which no added column takes (audit R7)
    const taken = new Set(own.size ? [...own.values()].map(ckey) : [ckey('id')]);
    const extra = assign((addedCols.get(t) || []).map(x => [x, x.name]), false, taken);
    colNames.set(t, { own, extra });
  }
  // the written name of a table's column named raw (its first one by that name, matched as the dialect matches names; a
  // table with no columns has its generated id), else raw as it is
  const colIn = (t, raw) => {
    const { own, extra } = colNames.get(t);
    for (const [c, s] of own) if (colName(c) === raw) return s; // the same name as written first, then as the dialect reads it
    for (const [x, s] of extra) if (x.name === raw) return s;
    for (const [c, s] of own) if (ckey(colName(c)) === ckey(raw)) return s;
    for (const [x, s] of extra) if (ckey(x.name) === ckey(raw)) return s;
    if (!own.size && ckey(raw) === ckey('id')) return 'id';
    return raw;
  };
  // every index's written name, once in the schema: MySQL and SQL Server match them in any case, and Postgres keeps them
  // in one namespace with the tables (Oracle, like the others, gives indexes a namespace of their own) (audit R7, R8)
  const idxMems = tables.flatMap(t => arr(t.members).filter(mem => mem && typeof mem === 'object' && mem.type === 'data.Index'));
  const idxTaken = new Set(d === 'postgres' ? [...tName.values()] : []);
  const idxName = assign(idxMems.map(mem => [mem, SQW_STR(mem.label) || SQW_STR(mem.id, 'idx')]), true, idxTaken, 'index');

  for (const t of tables) {
    const cols = arr(t.members).filter(isColMember);
    const { own, extra } = colNames.get(t);
    const pkCols = [];
    const lines = [];

    for (const c of cols) {
      const p = c.props || {};
      const name = own.get(c);
      const rawType = colType(c);
      const [dtype, typeOk] = typeOf(rawType);
      const parts = [`  ${sqwQuote(name, d)} ${dtype}${typeOk ? '' : ` /* type not written: ${sqwComment(rawType)} */`}`];
      // a BigQuery array (a repeated field) can neither be NOT NULL nor a key (audit R7)
      const bqArray = d === 'bigquery' && dtype.startsWith('ARRAY<');
      if (p.primaryKey && !bqArray) pkCols.push(name);
      if (!bqArray && (p.nullable === false || (!p.nullable && p.primaryKey))) {
        parts.push('NOT NULL');
      }
      if (bqArray && p.primaryKey) parts.push('/* not a primary key: BigQuery cannot key an ARRAY column */');
      if (p.unique && !p.primaryKey && d !== 'bigquery') parts.push('UNIQUE');
      if (p.references && colLookup.has(p.references)) {
        const ref = colLookup.get(p.references), refName = colNames.get(ref.table).own.get(ref.col);
        // BigQuery uses table-level NOT ENFORCED constraints, with no name
        alterFks.push(fkEntry(t, `fk_${tName.get(t)}_${name}`, `FOREIGN KEY (${sqwQuote(name, d)}) REFERENCES ${tbl(ref.table)} (${sqwQuote(refName, d)})${d === 'bigquery' ? ' NOT ENFORCED' : ''};`));
      }
      lines.push(parts.join(' '));
    }
    if (!cols.length) lines.push(`  ${sqwQuote('id', d)} ${sqwMapType('bigint', d)} PRIMARY KEY${d === 'bigquery' ? ' NOT ENFORCED' : ''}`);
    for (const x of addedCols.get(t) || []) lines.push(`  ${sqwQuote(extra.get(x), d)} ${typeOf(x.type)[0]}`);

    if (pkCols.length) {
      const pkExpr = `PRIMARY KEY (${pkCols.map(c => sqwQuote(c, d)).join(', ')})`;
      lines.push(d === 'bigquery' ? `  ${pkExpr} NOT ENFORCED` : `  ${pkExpr}`);
    }
    out.push(`CREATE TABLE ${tbl(t)} (\n${lines.join(',\n')}\n);`);

    // Emit CREATE INDEX for data.Index members (skipping data.Constraint / er.Key from table columns)
    const rawCols = cols.map(colName).filter(Boolean);
    for (const mem of arr(t.members)) {
      if (!mem || typeof mem !== 'object' || mem.type !== 'data.Index') continue;
      const ip = mem.props || {};
      const rawIdx = SQW_STR(mem.label) || SQW_STR(mem.id, 'idx');
      let idxCols = Array.isArray(ip.columns) ? ip.columns.map(x => SQW_STR(x)).filter(Boolean)
        : typeof ip.column === 'string' && ip.column.trim() ? [ip.column.trim()]
        : [];
      let written;
      if (!idxCols.length) {
        const lowIdx = rawIdx.toLowerCase();
        const matches = rawCols.filter(cn => lowIdx.includes(cn.toLowerCase())).sort((a, b) => b.length - a.length);
        written = [matches.length ? colIn(t, matches[0]) : pkCols[0] || (cols.length ? own.get(cols[0]) : 'id')];
      } else written = idxCols.map(cn => colIn(t, cn));
      const method = SQW_STR(ip.method).trim().toLowerCase();
      const using = d === 'postgres' && SQW_METHODS.has(method) ? ` USING ${method}` : '';
      // BigQuery has no CREATE INDEX (only search and vector indexes), so a comment stands in for it (audit R16)
      if (d === 'bigquery') { createIndexes.push(`-- index not written: ${sqwComment(rawIdx)} on ${sqwComment(tName.get(t))}, BigQuery has no CREATE INDEX`); continue; }
      createIndexes.push(`CREATE${ip.unique ? ' UNIQUE' : ''} INDEX ${sqwQuote(idxName.get(mem), d)} ON ${tbl(t)}${using} (${written.map(cn => sqwQuote(cn, d)).join(', ')});`);
    }
  }

  const seenPairs = new Set(alterFks.map(x => x.key)), edgeOut = [];
  for (const fk of edgeFks) {
    if (fk.skip) { edgeOut.push(`-- foreign key not written: ${sqwComment(tName.get(fk.toT))} -> ${sqwComment(tName.get(fk.fromT))}, ${fk.skip}`); continue; }
    const { fromT, toT } = fk;
    const kidNames = fk.kids.map(k => (k.gen ? 'id' : k.own ? colNames.get(toT).own.get(k.own) : colNames.get(toT).extra.get(k.added)));
    const refNames = fk.refs.map(c => (c ? colNames.get(fromT).own.get(c) : 'id'));
    const kq = kidNames.map(n => sqwQuote(n, d)).join(', '), rq = refNames.map(n => sqwQuote(n, d)).join(', ');
    // an action the dialect has no form for is left out, and a comment says so
    let actions = '', skipped = [];
    if (d !== 'bigquery' && d !== 'snowflake') {
      for (const [kw, a] of [['ON DELETE', fk.onDelete], ['ON UPDATE', fk.onUpdate]]) {
        if (!a) continue;
        const ok = SQW_DIALECT_ACTIONS[d] ? SQW_DIALECT_ACTIONS[d][kw].has(a) : true;
        if (ok) actions += ` ${kw} ${a}`; else skipped.push(`${kw} ${a}`);
      }
      if (skipped.length) actions += ` /* not supported by ${d}: ${skipped.join(', ')} */`;
    }
    const entry = fkEntry(toT, `fk_${tName.get(toT)}_${tName.get(fromT)}_${kidNames.join('_')}`,
      `FOREIGN KEY (${kq}) REFERENCES ${tbl(fromT)} (${rq})${d === 'bigquery' ? ' NOT ENFORCED' : actions};`);
    if (!seenPairs.has(entry.key)) { seenPairs.add(entry.key); edgeOut.push(entry); }
  }
  // every constraint name made to fit the dialect and once in the schema (MySQL, Oracle and SQL Server want that; SQL
  // Server keeps them in one namespace with the tables) (audit R9)
  const fkAll = [...alterFks, ...edgeOut.filter(x => typeof x !== 'string')];
  const conTaken = new Set(d === 'sqlserver' ? [...tName.values()].map(s => s.toLowerCase()) : []);
  const conName = d === 'bigquery' ? new Map() : assign(fkAll.map(x => [x, x.raw]), true, conTaken, 'constraint');
  const fkStmt = x => `ALTER TABLE ${tbl(x.t)} ADD ${d === 'bigquery' ? '' : `CONSTRAINT ${sqwQuote(conName.get(x), d)} `}${x.body}`;
  for (const x of alterFks) out.push(fkStmt(x));
  for (const ix of createIndexes) out.push(ix);
  for (const x of edgeOut) out.push(typeof x === 'string' ? x : fkStmt(x));
  return out.join('\n\n') + '\n';
}

export { exportSqlDdl };
