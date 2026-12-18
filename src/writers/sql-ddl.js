const SQW_DIALECTS = ['postgres', 'mysql', 'sqlserver', 'oracle', 'snowflake', 'bigquery'];

const SQW_STR = (s, fb = '') => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : fb);

// line breaks, NUL and the other control characters, which no quoted name or one-line comment should carry
const SQW_CTRL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;

// a quoted identifier, escaped the way each dialect reads it: the closing quote doubled ("" for ANSI, Postgres, Oracle
// and Snowflake, `` for MySQL, ]] for SQL Server), and for BigQuery, whose quoted names take string escapes, a backslash
// before each backtick and backslash
function sqwQuote(name, dialect) {
  const s = SQW_STR(name, 'col').replace(SQW_CTRL, '') || 'col';
  if (dialect === 'mysql') return '`' + s.replace(/`/g, '``') + '`';
  if (dialect === 'bigquery') return '`' + s.replace(/[\\`]/g, '\\$&') + '`';
  if (dialect === 'sqlserver') return '[' + s.replace(/\]/g, ']]') + ']';
  return '"' + s.replace(/"/g, '""') + '"';
}

// a column type as written, kept only when every character is on an allowlist, so nothing can end the column and start
// another column, clause or statement. Outside literals only letters, digits, "_", spaces and , ( ) [ ] < > . : appear;
// (), [] and <> balance; commas sit only inside brackets; a single-quoted literal of [A-Za-z0-9 _.-] appears only inside
// parentheses, right after "(" or "," and right before "," or ")" (spaces aside). With the literals and the phrases
// "with time zone" and "without time zone" blanked, no keyword that would carry the definition past its type may appear.
// Kept: enum('a','b'), timestamp(3) with time zone, decimal(10,2) unsigned, geometry(Point, 4326), ARRAY<STRING>,
// STRUCT<a INT64, b STRING>, numeric(10,2)[], varchar2(100 char), varchar(max)
const SQW_TYPE_STOP = /\b(?:REFERENCES|CONSTRAINT|PRIMARY|FOREIGN|KEY|UNIQUE|CHECK|DEFAULT|NOT|NULL|GENERATED|AS|ON|COLLATE|IDENTITY|AUTO_INCREMENT|AUTOINCREMENT|CHARACTER|CHARSET|WITH|USING|COMMENT|ENCODE|COMPRESSION|VIRTUAL|STORED)\b/i;
const SQW_TYPE_CHAR = /[A-Za-z0-9_ ,()[\]<>.:]/;
function sqwTypeOk(raw) {
  const t = SQW_STR(raw);
  if (!t.trim()) return false;
  const close = { '(': ')', '[': ']', '<': '>' }, stack = [];
  let blanked = '';
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === "'") {
      if (stack[stack.length - 1] !== ')') return false;
      const before = blanked.replace(/ +$/, '').slice(-1);
      if (before !== '(' && before !== ',') return false;
      let j = i + 1;
      for (; j < t.length && t[j] !== "'"; j++) if (!/[A-Za-z0-9 _.-]/.test(t[j])) return false;
      if (j >= t.length) return false;
      const after = t.slice(j + 1).replace(/^ +/, '').charAt(0);
      if (after !== ',' && after !== ')') return false;
      i = j;
      blanked += "''";
      continue;
    }
    if (!SQW_TYPE_CHAR.test(ch)) return false;
    if (close[ch]) stack.push(close[ch]);
    else if (ch === ')' || ch === ']' || ch === '>') { if (stack.pop() !== ch) return false; }
    else if (ch === ',' && !stack.length) return false;
    blanked += ch;
  }
  if (stack.length) return false;
  return !SQW_TYPE_STOP.test(blanked.replace(/\bwith(?:out)? +time +zone\b/gi, ' '));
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
    if (/^(?:var)?char\b|text|uuid/i.test(low)) return 'STRING';
    if (/^(?:big)?int|integer|smallint|serial|bigserial/i.test(low)) return 'INT64';
    if (/^(?:float|double|real)/i.test(low)) return 'FLOAT64';
    if (/^boolean$/i.test(low)) return 'BOOL';
    if (/^jsonb?$/i.test(low)) return 'JSON';
    if (/^decimal|numeric/i.test(low)) return 'NUMERIC';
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
          alterFks.push(`ALTER TABLE ${sqwQuote(tName, d)} ADD FOREIGN KEY (${sqwQuote(cName, d)}) REFERENCES ${sqwQuote(ref.table, d)} (${sqwQuote(ref.column, d)}) NOT ENFORCED;`);
        } else {
          alterFks.push(`ALTER TABLE ${sqwQuote(tName, d)} ADD CONSTRAINT ${sqwQuote(`fk_${tName}_${cName}`, d)} FOREIGN KEY (${sqwQuote(cName, d)}) REFERENCES ${sqwQuote(ref.table, d)} (${sqwQuote(ref.column, d)});`);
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
    out.push(`CREATE TABLE ${sqwQuote(tName, d)} (\n${lines.join(',\n')}\n);`);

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
      createIndexes.push(`CREATE${ip.unique ? ' UNIQUE' : ''} INDEX ${sqwQuote(idxName, d)} ON ${sqwQuote(tName, d)}${using} (${idxCols.map(cn => sqwQuote(cn, d)).join(', ')});`);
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
      ? `ALTER TABLE ${sqwQuote(toName, d)} ADD FOREIGN KEY (${sqwQuote(fkCol, d)}) REFERENCES ${sqwQuote(fromName, d)} (${sqwQuote(refCol, d)}) NOT ENFORCED;`
      : `ALTER TABLE ${sqwQuote(toName, d)} ADD CONSTRAINT ${sqwQuote(`fk_${toName}_${fromName}_${fkCol}`, d)} FOREIGN KEY (${sqwQuote(fkCol, d)}) REFERENCES ${sqwQuote(fromName, d)} (${sqwQuote(refCol, d)})${actions};`;
    if (!seenPairs.has(stmt)) { seenPairs.add(stmt); out.push(stmt); }
  }

  return out.join('\n\n') + '\n';
}

export { exportSqlDdl };
