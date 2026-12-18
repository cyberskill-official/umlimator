const SQW_DIALECTS = ['postgres', 'mysql', 'sqlserver', 'oracle', 'snowflake', 'bigquery'];

const SQW_STR = (s, fb = '') => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : fb);

// line breaks, NUL and the other control characters, which no quoted name or one-line comment should carry, and the
// invisible format characters that would make a name or comment read other than it runs: the bidirectional embeddings,
// overrides and isolates (U+202A-202E, U+2066-2069), zero-width spaces and joiners and the direction marks
// (U+200B-200F), the line and paragraph separators (U+2028, U+2029) and the byte order mark (U+FEFF) (audit R4)
const SQW_CTRL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g;

// a quoted identifier, escaped the way each dialect reads it: the closing quote doubled ("" for ANSI, Postgres and
// Snowflake, `` for MySQL, ]] for SQL Server); for Oracle, whose quoted names cannot hold a double quote at all, each
// one taken out (audit R4); and for BigQuery, whose quoted names take string escapes, a backslash before each backtick
// and backslash
function sqwQuote(name, dialect) {
  const s = SQW_STR(name, 'col').replace(SQW_CTRL, '') || 'col';
  if (dialect === 'mysql') return '`' + s.replace(/`/g, '``') + '`';
  if (dialect === 'bigquery') return '`' + s.replace(/[\\`]/g, '\\$&') + '`';
  if (dialect === 'sqlserver') return '[' + s.replace(/\]/g, ']]') + ']';
  if (dialect === 'oracle') return '"' + (s.replace(/"/g, '') || 'col') + '"';
  return '"' + s.replace(/"/g, '""') + '"';
}
// a table's quoted name: for BigQuery a "." in a quoted name is a path (project.dataset.table), so a name with one
// would name a table in another dataset or project; each "." is written "_" (audit R4)
const sqwTable = (name, dialect) => sqwQuote(dialect === 'bigquery' ? SQW_STR(name, 'table').replace(/\./g, '_') : name, dialect);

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
        if (i > s && i < n && sqwIsAlpha(t[i]) && !SQW_TYPE_MODS.has(peek())) { if (!type(depth + 1)) return false; } else { i = s; if (!type(depth + 1, w)) return false; }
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
      if (m !== null && (SQW_TYPE_MODS.has(m) || (prev === 'national' && /^(?:char|character|nchar|varchar)$/.test(m)) || (prev === 'long' && /^(?:raw|varchar)$/.test(m)))) { prev = m; continue; }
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
  let s = SQW_STR(v).replace(SQW_CTRL, ' ').replace(/\$/g, '');
  while (/\/\*|\*\//.test(s)) s = s.replace(/\*\//g, '* /').replace(/\/\*/g, '/ *');
  return s;
};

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
  if (dialect === 'bigquery') {
    // only a scalar's head is mapped, each pattern anchored at the start: an array (ARRAY<...>, text[], integer ARRAY)
    // or a struct is written as it is (its field names kept), and an interval stays one (audit R5)
    if (/[<[]|\sarray\b/.test(low)) return t;
    if (/^interval\b/.test(low)) return 'INTERVAL';
    if (/^(?:national\s+)?(?:n?varchar|n?char(?:acter)?)(?:\s+varying)?\b|^(?:text|uuid)\b/.test(low)) return 'STRING';
    if (/^(?:(?:big|small|tiny|medium)?int(?:eger)?\d*|(?:big|small)?serial\d*)\b/.test(low)) return 'INT64';
    if (/^(?:float\d*|double(?:\s+precision)?|real)\b/.test(low)) return 'FLOAT64';
    if (/^bool(?:ean)?$/.test(low)) return 'BOOL';
    if (/^jsonb?$/.test(low)) return 'JSON';
    if (/^(?:decimal|numeric|dec)\b/.test(low)) return 'NUMERIC';
    return t.toUpperCase();
  }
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
  // each table's quoted name; for BigQuery, where each "." is written "_", two names that would then read as one (a.b and
  // a_b) are kept apart: a name with no "." keeps its own, and a name with one takes the next free of base, base_2,
  // base_3 ..., in the tables' order, the same in CREATE, ALTER and REFERENCES (audit R5)
  const bqNames = new Map();
  if (d === 'bigquery') {
    const flatName = n => n.replace(SQW_CTRL, '').replace(/\./g, '_');
    const names = [...new Set(tables.map(t => SQW_STR(t.label) || SQW_STR(t.id, 'table')))];
    const taken = new Set(names.filter(n => !n.includes('.')).map(flatName));
    for (const n of names) {
      if (!n.includes('.')) { bqNames.set(n, flatName(n)); continue; }
      const base = flatName(n);
      let x = base;
      for (let k = 2; taken.has(x); k++) x = `${base}_${k}`;
      taken.add(x);
      bqNames.set(n, x);
    }
  }
  const tbl = name => (d === 'bigquery' && bqNames.has(SQW_STR(name, 'table')) ? sqwQuote(bqNames.get(SQW_STR(name, 'table')), d) : sqwTable(name, d));
  const colTypes = new Set(['data.Column', 'er.Column', 'uml.Property']);
  const isColMember = c => c && typeof c === 'object' && (!c.type || colTypes.has(c.type));
  const colLookup = new Map();
  for (const t of tables) {
    const tName = SQW_STR(t.label) || SQW_STR(t.id, 'table');
    for (const c of arr(t.members)) {
      if (isColMember(c) && c.id != null) colLookup.set(c.id, { table: tName, column: SQW_STR(c.label) || SQW_STR(c.id, 'col') });
    }
  }

  const out = [`-- Generated by Umlimator (${d})`];
  const alterFks = [];
  const createIndexes = [];
  const colName = c => SQW_STR(c.label) || SQW_STR(c.id, 'col');
  const colType = c => { const p = c.props || {}; return SQW_STR(p.dataType || p.valueType || 'varchar(255)').trim() || 'varchar(255)'; };

  // relationship edges not already drawn by a column's props.references: each a foreign key on the edge's target table,
  // named for its table, the table it references and its column (two edges between the same tables keep apart); a key
  // column the target table lacks is added to it, typed as the column it references
  const edgeFks = [], addedCols = new Map();
  for (const e of edges) {
    if (e.type && e.type !== 'er.Relationship' && e.type !== 'data.Relation' && e.type !== 'data.ForeignKey') continue;
    const fromT = tables.find(t => t.id === e.from), toT = tables.find(t => t.id === e.to);
    if (!fromT || !toT) continue;
    const fromName = SQW_STR(fromT.label) || SQW_STR(fromT.id, 'table');
    const toName = SQW_STR(toT.label) || SQW_STR(toT.id, 'table');
    const hasColRef = arr(toT.members).some(c => c && c.props && c.props.references && colLookup.get(c.props.references)?.table === fromName);
    if (hasColRef) continue;
    const ep = e.props || {};
    const fkCol = SQW_STR(ep.toColumn) || `${fromName.toLowerCase()}_id`;
    const refCol = SQW_STR(ep.fromColumn) || 'id';
    if (!arr(toT.members).filter(isColMember).some(c => colName(c) === fkCol)) {
      const added = addedCols.get(toT) || [];
      if (!added.some(x => x.name === fkCol)) {
        const ref = arr(fromT.members).filter(isColMember).find(c => colName(c) === refCol);
        const raw = ref && sqwTypeOk(colType(ref)) ? colType(ref) : 'bigint';
        added.push({ name: fkCol, type: raw.replace(/^bigserial$/i, 'bigint').replace(/^serial$/i, 'integer') });
        addedCols.set(toT, added);
      }
    }
    edgeFks.push({ fromName, toName, fkCol, refCol, onDelete: sqwAction(ep.onDelete), onUpdate: sqwAction(ep.onUpdate) });
  }

  for (const t of tables) {
    const tName = SQW_STR(t.label) || SQW_STR(t.id, 'table');
    const cols = arr(t.members).filter(isColMember);
    const pkCols = [];
    const lines = [];

    for (const c of cols) {
      const p = c.props || {};
      const cName = SQW_STR(c.label) || SQW_STR(c.id, 'col');
      const rawType = SQW_STR(p.dataType || p.valueType || 'varchar(255)').trim() || 'varchar(255)';
      const typeOk = sqwTypeOk(rawType);
      const dtype = sqwMapType(typeOk ? rawType : 'varchar(255)', d);
      const parts = [`  ${sqwQuote(cName, d)} ${dtype}${typeOk ? '' : ` /* type not written: ${sqwComment(rawType)} */`}`];
      if (p.primaryKey) pkCols.push(cName);
      if (p.nullable === false || (!p.nullable && p.primaryKey)) {
        parts.push('NOT NULL');
      }
      if (p.unique && !p.primaryKey && d !== 'bigquery') parts.push('UNIQUE');
      if (p.references && colLookup.has(p.references)) {
        const ref = colLookup.get(p.references);
        if (d === 'bigquery') {
          // BigQuery uses table-level NOT ENFORCED constraints
          alterFks.push(`ALTER TABLE ${tbl(tName)} ADD FOREIGN KEY (${sqwQuote(cName, d)}) REFERENCES ${tbl(ref.table)} (${sqwQuote(ref.column, d)}) NOT ENFORCED;`);
        } else {
          alterFks.push(`ALTER TABLE ${tbl(tName)} ADD CONSTRAINT ${sqwQuote(`fk_${tName}_${cName}`, d)} FOREIGN KEY (${sqwQuote(cName, d)}) REFERENCES ${tbl(ref.table)} (${sqwQuote(ref.column, d)});`);
        }
      }
      lines.push(parts.join(' '));
    }
    if (!cols.length) lines.push(`  ${sqwQuote('id', d)} ${sqwMapType('bigint', d)} PRIMARY KEY${d === 'bigquery' ? ' NOT ENFORCED' : ''}`);
    for (const x of addedCols.get(t) || []) lines.push(`  ${sqwQuote(x.name, d)} ${sqwMapType(x.type, d)}`);

    if (pkCols.length) {
      const pkExpr = `PRIMARY KEY (${pkCols.map(c => sqwQuote(c, d)).join(', ')})`;
      lines.push(d === 'bigquery' ? `  ${pkExpr} NOT ENFORCED` : `  ${pkExpr}`);
    }
    out.push(`CREATE TABLE ${tbl(tName)} (\n${lines.join(',\n')}\n);`);

    // Emit CREATE INDEX for data.Index members (skipping data.Constraint / er.Key from table columns)
    const colNames = cols.map(c => SQW_STR(c.label) || SQW_STR(c.id, 'col')).filter(Boolean);
    for (const mem of arr(t.members)) {
      if (!mem || typeof mem !== 'object' || mem.type !== 'data.Index') continue;
      const ip = mem.props || {};
      const idxName = SQW_STR(mem.label) || SQW_STR(mem.id, 'idx');
      let idxCols = Array.isArray(ip.columns) ? ip.columns.map(x => SQW_STR(x)).filter(Boolean)
        : typeof ip.column === 'string' && ip.column.trim() ? [ip.column.trim()]
        : [];
      if (!idxCols.length) {
        const lowIdx = idxName.toLowerCase();
        const matches = colNames.filter(cn => lowIdx.includes(cn.toLowerCase())).sort((a, b) => b.length - a.length);
        if (matches.length) idxCols = [matches[0]];
        else idxCols = [pkCols[0] || colNames[0] || 'id'];
      }
      const method = SQW_STR(ip.method).trim().toLowerCase();
      const using = d === 'postgres' && SQW_METHODS.has(method) ? ` USING ${method}` : '';
      createIndexes.push(`CREATE${ip.unique ? ' UNIQUE' : ''} INDEX ${sqwQuote(idxName, d)} ON ${tbl(tName)}${using} (${idxCols.map(cn => sqwQuote(cn, d)).join(', ')});`);
    }
  }

  for (const fk of alterFks) out.push(fk);
  for (const ix of createIndexes) out.push(ix);

  const seenPairs = new Set(alterFks);
  for (const fk of edgeFks) {
    const { fromName, toName, fkCol, refCol } = fk;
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
    const stmt = d === 'bigquery'
      ? `ALTER TABLE ${tbl(toName)} ADD FOREIGN KEY (${sqwQuote(fkCol, d)}) REFERENCES ${tbl(fromName)} (${sqwQuote(refCol, d)}) NOT ENFORCED;`
      : `ALTER TABLE ${tbl(toName)} ADD CONSTRAINT ${sqwQuote(`fk_${toName}_${fromName}_${fkCol}`, d)} FOREIGN KEY (${sqwQuote(fkCol, d)}) REFERENCES ${tbl(fromName)} (${sqwQuote(refCol, d)})${actions};`;
    if (!seenPairs.has(stmt)) { seenPairs.add(stmt); out.push(stmt); }
  }

  return out.join('\n\n') + '\n';
}

export { exportSqlDdl };
