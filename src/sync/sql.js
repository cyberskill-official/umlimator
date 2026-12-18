const INTROSPECTION_QUERIES = {
  postgres: `SELECT c.table_schema, c.table_name, c.column_name, c.data_type, c.is_nullable,
  CASE WHEN tc.constraint_type = 'PRIMARY KEY' THEN 'PRI' WHEN tc.constraint_type = 'UNIQUE' THEN 'UNI' ELSE '' END AS column_key,
  ccu.table_name AS referenced_table_name, ccu.column_name AS referenced_column_name
FROM information_schema.columns c
LEFT JOIN information_schema.key_column_usage kcu ON c.table_schema = kcu.table_schema AND c.table_name = kcu.table_name AND c.column_name = kcu.column_name
LEFT JOIN information_schema.table_constraints tc ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
LEFT JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name AND tc.constraint_type = 'FOREIGN KEY'
WHERE c.table_schema NOT IN ('pg_catalog', 'information_schema')
ORDER BY c.table_schema, c.table_name, c.ordinal_position;`,
  mysql: `SELECT c.TABLE_SCHEMA AS table_schema, c.TABLE_NAME AS table_name, c.COLUMN_NAME AS column_name, c.DATA_TYPE AS data_type,
  c.IS_NULLABLE AS is_nullable, c.COLUMN_KEY AS column_key,
  kcu.REFERENCED_TABLE_NAME AS referenced_table_name, kcu.REFERENCED_COLUMN_NAME AS referenced_column_name
FROM information_schema.columns c
LEFT JOIN information_schema.key_column_usage kcu ON c.TABLE_SCHEMA = kcu.TABLE_SCHEMA AND c.TABLE_NAME = kcu.TABLE_NAME AND c.COLUMN_NAME = kcu.COLUMN_NAME
WHERE c.TABLE_SCHEMA = DATABASE()
ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION;`,
  sqlserver: `SELECT c.TABLE_SCHEMA AS table_schema, c.TABLE_NAME AS table_name, c.COLUMN_NAME AS column_name, c.DATA_TYPE AS data_type,
  c.IS_NULLABLE AS is_nullable,
  CASE WHEN tc.CONSTRAINT_TYPE = 'PRIMARY KEY' THEN 'PRI' WHEN tc.CONSTRAINT_TYPE = 'UNIQUE' THEN 'UNI' ELSE '' END AS column_key,
  OBJECT_NAME(fkc.referenced_object_id) AS referenced_table_name, COL_NAME(fkc.referenced_object_id, fkc.referenced_column_id) AS referenced_column_name
FROM INFORMATION_SCHEMA.COLUMNS c
LEFT JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu ON c.TABLE_SCHEMA = kcu.TABLE_SCHEMA AND c.TABLE_NAME = kcu.TABLE_NAME AND c.COLUMN_NAME = kcu.COLUMN_NAME
LEFT JOIN INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc ON kcu.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
LEFT JOIN sys.foreign_key_columns fkc ON OBJECT_NAME(fkc.parent_object_id) = c.TABLE_NAME AND COL_NAME(fkc.parent_object_id, fkc.parent_column_id) = c.COLUMN_NAME
ORDER BY c.TABLE_SCHEMA, c.TABLE_NAME, c.ORDINAL_POSITION;`,
  oracle: `SELECT c.OWNER AS table_schema, c.TABLE_NAME AS table_name, c.COLUMN_NAME AS column_name, c.DATA_TYPE AS data_type,
  c.NULLABLE AS is_nullable,
  CASE WHEN con.CONSTRAINT_TYPE = 'P' THEN 'PRI' WHEN con.CONSTRAINT_TYPE = 'U' THEN 'UNI' ELSE '' END AS column_key,
  rcon.TABLE_NAME AS referenced_table_name, rcol.COLUMN_NAME AS referenced_column_name
FROM ALL_TAB_COLUMNS c
LEFT JOIN ALL_CONS_COLUMNS col ON c.OWNER = col.OWNER AND c.TABLE_NAME = col.TABLE_NAME AND c.COLUMN_NAME = col.COLUMN_NAME
LEFT JOIN ALL_CONSTRAINTS con ON col.OWNER = con.OWNER AND col.CONSTRAINT_NAME = con.CONSTRAINT_NAME
LEFT JOIN ALL_CONSTRAINTS rcon ON con.R_OWNER = rcon.OWNER AND con.R_CONSTRAINT_NAME = rcon.CONSTRAINT_NAME
LEFT JOIN ALL_CONS_COLUMNS rcol ON rcon.OWNER = rcol.OWNER AND rcon.CONSTRAINT_NAME = rcol.CONSTRAINT_NAME AND col.POSITION = rcol.POSITION
ORDER BY c.OWNER, c.TABLE_NAME, c.COLUMN_ID;`,
  snowflake: `SELECT c.TABLE_SCHEMA AS table_schema, c.TABLE_NAME AS table_name, c.COLUMN_NAME AS column_name, c.DATA_TYPE AS data_type,
  c.IS_NULLABLE AS is_nullable,
  CASE WHEN tc.CONSTRAINT_TYPE = 'PRIMARY KEY' THEN 'PRI' WHEN tc.CONSTRAINT_TYPE = 'UNIQUE' THEN 'UNI' ELSE '' END AS column_key
FROM INFORMATION_SCHEMA.COLUMNS c
LEFT JOIN INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc ON c.TABLE_SCHEMA = tc.TABLE_SCHEMA AND c.TABLE_NAME = tc.TABLE_NAME
ORDER BY c.TABLE_SCHEMA, c.TABLE_NAME, c.ORDINAL_POSITION;`,
  bigquery: `SELECT c.table_schema, c.table_name, c.column_name, c.data_type, c.is_nullable,
  CASE WHEN kcu.constraint_name IS NOT NULL THEN 'PRI' ELSE '' END AS column_key
FROM INFORMATION_SCHEMA.COLUMNS c
LEFT JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu ON c.table_schema = kcu.table_schema AND c.table_name = kcu.table_name AND c.column_name = kcu.column_name
ORDER BY c.table_schema, c.table_name, c.ordinal_position;`,
};

const SQR_UNQ = s => String(s || '').trim().replace(/^["`[]|["`\]]$/g, '');
const SQR_TBL = s => {
  const parts = String(s || '').trim().split('.').map(SQR_UNQ).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
};

function sqrSplitTop(body) {
  const out = [];
  let cur = '', depth = 0, q = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (q) { cur += c; if (c === q && body[i - 1] !== '\\') q = ''; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; cur += c; continue; }
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ',' && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function sqrField(obj, ...names) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const n of names) {
    if (obj[n] !== undefined) return obj[n];
    const up = n.toUpperCase(), lo = n.toLowerCase();
    if (obj[up] !== undefined) return obj[up];
    if (obj[lo] !== undefined) return obj[lo];
  }
  return undefined;
}

function sqrFromInfoSchema(dump, diagram, title) {
  const tables = new Map(), fkLinks = [], byName = new Map();
  const rows = Array.isArray(dump) ? dump : Array.isArray(dump.columns) ? dump.columns : Array.isArray(dump.rows) ? dump.rows : [];
  // Tables are keyed by schema + name; the schema shows in ids and labels only when the dump spans more than one.
  const schemas = new Set();
  for (const r of rows) { const sc = sqrField(r, 'table_schema', 'TABLE_SCHEMA'); if (sc) schemas.add(String(sc)); }
  const multi = schemas.size > 1;
  const keyOf = (name, schema) => {
    const tName = SQR_TBL(name);
    return multi && schema ? `${schema}.${tName}` : tName;
  };
  const ensureTable = (name, schema) => {
    const tName = SQR_TBL(name), key = keyOf(name, schema);
    if (!tables.has(key)) {
      tables.set(key, {
        id: key,
        type: 'er.Entity',
        label: key,
        members: [],
        cols: new Map(),
        meta: { sourceKey: `sql:table:${key}` },
      });
      if (!byName.has(tName)) byName.set(tName, []);
      byName.get(tName).push(key);
    }
    return tables.get(key);
  };
  // A reference names a table, maybe without its schema: prefer the given schema, then the referrer's, then any.
  const resolveRef = (name, schema, ownSchema) => {
    const tName = SQR_TBL(name);
    if (!multi) return tName;
    for (const sc of [schema, ownSchema]) if (sc && tables.has(`${sc}.${tName}`)) return `${sc}.${tName}`;
    return (byName.get(tName) || [])[0] || tName;
  };

  const pending = [];
  for (const r of rows) {
    const tName = sqrField(r, 'table_name', 'TABLE_NAME');
    const cName = sqrField(r, 'column_name', 'COLUMN_NAME');
    if (!tName || !cName) continue;
    const schema = sqrField(r, 'table_schema', 'TABLE_SCHEMA');
    const t = ensureTable(tName, schema ? String(schema) : '');
    const colKey = String(sqrField(r, 'column_key', 'COLUMN_KEY') || '').toUpperCase();
    const isNull = String(sqrField(r, 'is_nullable', 'IS_NULLABLE') || '').toUpperCase();
    const dtype = String(sqrField(r, 'data_type', 'DATA_TYPE') || 'varchar');
    const props = { dataType: dtype };
    if (colKey === 'PRI' || sqrField(r, 'primaryKey', 'primary_key') === true) props.primaryKey = true;
    if (colKey === 'UNI' || sqrField(r, 'unique') === true) props.unique = true;
    if (colKey === 'MUL' || colKey === 'FK' || sqrField(r, 'foreignKey', 'foreign_key') === true) props.foreignKey = true;
    if ((isNull === 'YES' || isNull === 'Y' || isNull === 'TRUE') && !props.primaryKey) props.nullable = true;
    const prev = t.cols.get(cName);
    if (prev) {
      // The same column shows once per constraint it takes part in (a PK that is also an FK): merge, never repeat.
      Object.assign(prev.props, props);
      if (prev.props.primaryKey) delete prev.props.nullable;
    } else {
      const cid = `${t.id}.${cName}`;
      const col = { id: cid, type: 'er.Column', label: cName, props, meta: { sourceKey: `sql:col:${t.id}.${cName}` } };
      t.cols.set(cName, col);
      t.members.push(col);
    }

    const refTable = sqrField(r, 'referenced_table_name', 'REFERENCED_TABLE_NAME');
    const refCol = sqrField(r, 'referenced_column_name', 'REFERENCED_COLUMN_NAME');
    if (refTable && refCol) {
      pending.push({ refTable, refSchema: sqrField(r, 'referenced_table_schema', 'REFERENCED_TABLE_SCHEMA'), ownSchema: schema, fromCol: SQR_UNQ(refCol), toTable: t.id, toCol: cName });
    }
  }
  for (const p of pending) fkLinks.push({ fromTable: resolveRef(p.refTable, p.refSchema, p.ownSchema), fromCol: p.fromCol, toTable: p.toTable, toCol: p.toCol });

  for (const k of Array.isArray(dump.key_column_usage) ? dump.key_column_usage : []) {
    const tName = sqrField(k, 'table_name', 'TABLE_NAME');
    const cName = sqrField(k, 'column_name', 'COLUMN_NAME');
    const refT = sqrField(k, 'referenced_table_name', 'REFERENCED_TABLE_NAME');
    const refC = sqrField(k, 'referenced_column_name', 'REFERENCED_COLUMN_NAME');
    if (tName && cName && refT && refC) {
      const ownSchema = sqrField(k, 'table_schema', 'TABLE_SCHEMA');
      fkLinks.push({ fromTable: resolveRef(refT, sqrField(k, 'referenced_table_schema', 'REFERENCED_TABLE_SCHEMA'), ownSchema), fromCol: SQR_UNQ(refC), toTable: resolveRef(tName, ownSchema, ownSchema), toCol: SQR_UNQ(cName) });
    }
  }

  if (Array.isArray(dump.tables)) {
    for (const tb of dump.tables) {
      const t = ensureTable(tb.name || tb.id, tb.schema || '');
      for (const c of Array.isArray(tb.columns) ? tb.columns : []) {
        const cName = c.name || c.label;
        const cid = `${t.id}.${cName}`;
        const props = { dataType: c.type || c.dataType || 'varchar', ...(c.primaryKey ? { primaryKey: true } : {}), ...(c.unique ? { unique: true } : {}), ...(c.nullable ? { nullable: true } : {}) };
        const col = { id: cid, type: 'er.Column', label: cName, props, meta: { sourceKey: `sql:col:${cid}` } };
        t.cols.set(cName, col);
        t.members.push(col);
        if (c.references) {
          const [rt, rc] = String(c.references).split('.');
          if (rt && rc) fkLinks.push({ fromTable: SQR_TBL(rt), fromCol: SQR_UNQ(rc), toTable: t.id, toCol: cName });
        }
      }
    }
  }

  return sqrFinalize(tables, fkLinks, diagram, title);
}

function sqrFromDdl(sql, diagram, title) {
  const cleaned = sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const tables = new Map(), fkLinks = [];
  const ensureTable = name => {
    const tName = SQR_TBL(name);
    if (!tables.has(tName)) {
      tables.set(tName, { id: tName, type: 'er.Entity', label: tName, members: [], cols: new Map(), meta: { sourceKey: `sql:table:${tName}` } });
    }
    return tables.get(tName);
  };

  // Match CREATE TABLE [IF NOT EXISTS] name ( ... )
  const ctRe = /CREATE\s+(?:OR\s+REPLACE\s+)?(?:TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?((?:(?:"[^"]+"|`[^`]+`|\[[^\]]+\]|[^\s(."`[]+)\.)*(?:"[^"]+"|`[^`]+`|\[[^\]]+\]|[^\s(."`[]+))\s*\(/gi;
  let m;
  while ((m = ctRe.exec(cleaned))) {
    const t = ensureTable(m[1]);
    let i = ctRe.lastIndex, depth = 1, q = '';
    while (i < cleaned.length && depth > 0) {
      const c = cleaned[i];
      if (q) { if (c === q && cleaned[i - 1] !== '\\') q = ''; }
      else if (c === "'" || c === '"' || c === '`') q = c;
      else if (c === '(') depth++;
      else if (c === ')') depth--;
      i++;
    }
    const body = cleaned.slice(ctRe.lastIndex, i - 1);
    ctRe.lastIndex = i;
    for (const part of sqrSplitTop(body)) {
      const p = part.trim();
      if (!p) continue;
      const pkM = /^(?:CONSTRAINT\s+\S+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i.exec(p);
      if (pkM) {
        for (const cName of pkM[1].split(',').map(SQR_UNQ)) {
          const col = t.cols.get(cName);
          if (col) { col.props.primaryKey = true; delete col.props.nullable; }
        }
        continue;
      }
      const ukM = /^(?:CONSTRAINT\s+\S+\s+)?UNIQUE\s*(?:KEY\s+\S+\s*)?\(([^)]+)\)/i.exec(p);
      if (ukM) {
        for (const cName of ukM[1].split(',').map(SQR_UNQ)) {
          const col = t.cols.get(cName);
          if (col) col.props.unique = true;
        }
        continue;
      }
      const fkM = /^(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([^\s(]+)\s*\(([^)]+)\)/i.exec(p);
      if (fkM) {
        const toCols = fkM[1].split(',').map(SQR_UNQ), refT = SQR_TBL(fkM[2]), refCols = fkM[3].split(',').map(SQR_UNQ);
        toCols.forEach((tc, idx) => {
          fkLinks.push({ fromTable: refT, fromCol: refCols[idx] || refCols[0], toTable: t.id, toCol: tc });
        });
        continue;
      }
      if (/^(?:CONSTRAINT|INDEX|KEY|CHECK)\b/i.test(p)) continue;
      // Column definition: name type [constraints...]
      const cm = /^((?:"[^"]+"|`[^`]+`|\[[^\]]+\]|[^\s(]+))\s+([A-Za-z_][\w]*(?:\s*\([^)]*\))?(?:\s+precision|\s+with\s+time\s+zone)?)(.*)$/i.exec(p);
      if (!cm) continue;
      const cName = SQR_UNQ(cm[1]), dtype = cm[2].trim(), rest = cm[3] || '';
      const props = { dataType: dtype };
      if (/PRIMARY\s+KEY/i.test(rest)) props.primaryKey = true;
      if (/\bUNIQUE\b/i.test(rest)) props.unique = true;
      if (!/\bNOT\s+NULL\b/i.test(rest) && !props.primaryKey) props.nullable = true;
      const refM = /REFERENCES\s+([^\s(]+)\s*\(([^)]+)\)/i.exec(rest);
      if (refM) fkLinks.push({ fromTable: SQR_TBL(refM[1]), fromCol: SQR_UNQ(refM[2]), toTable: t.id, toCol: cName });
      const cid = `${t.id}.${cName}`;
      const col = { id: cid, type: 'er.Column', label: cName, props, meta: { sourceKey: `sql:col:${cid}` } };
      t.cols.set(cName, col);
      t.members.push(col);
    }
  }

  // ALTER TABLE ... ADD [CONSTRAINT ...] FOREIGN KEY (...) REFERENCES ...
  const altRe = /ALTER\s+TABLE\s+([^\s]+)\s+ADD\s+(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([^\s(]+)\s*\(([^)]+)\)/gi;
  while ((m = altRe.exec(cleaned))) {
    const toT = SQR_TBL(m[1]), toCols = m[2].split(',').map(SQR_UNQ), refT = SQR_TBL(m[3]), refCols = m[4].split(',').map(SQR_UNQ);
    toCols.forEach((tc, idx) => fkLinks.push({ fromTable: refT, fromCol: refCols[idx] || refCols[0], toTable: toT, toCol: tc }));
  }

  return sqrFinalize(tables, fkLinks, diagram, title);
}

function sqrFinalize(tables, fkLinks, diagram, title) {
  const edges = [], seenEdges = new Set(), usedEdgeIds = new Set();
  for (const fk of fkLinks) {
    const fromT = tables.get(fk.fromTable), toT = tables.get(fk.toTable);
    if (!fromT || !toT) continue;
    const toCol = toT.cols.get(fk.toCol), fromCol = fromT.cols.get(fk.fromCol);
    if (toCol && fromCol) {
      toCol.props.foreignKey = true;
      toCol.props.references = fromCol.id;
    }
    const pair = `${fromT.id}\0${toT.id}`;
    if (seenEdges.has(pair)) continue;
    seenEdges.add(pair);
    // from-to reads well, but ids holding "-" can collide (a + b-c vs a-b + c): number the later ones.
    let eid = `${fromT.id}-${toT.id}`;
    for (let n = 2; usedEdgeIds.has(eid); n++) eid = `${fromT.id}-${toT.id}~${n}`;
    usedEdgeIds.add(eid);
    edges.push({
      id: eid,
      type: 'er.Relationship',
      from: fromT.id,
      to: toT.id,
      meta: { sourceKey: `sql:fk:${fromT.id}->${toT.id}` },
      props: {
        identifying: !!(toCol && toCol.props.primaryKey),
        ends: { from: { multiplicity: toCol && toCol.props.nullable ? '0..1' : '1' }, to: { multiplicity: '0..*' } },
      },
    });
  }

  const nodes = [...tables.values()].map(({ cols, ...n }) => n);
  const vid = diagram === 'er' ? 'er-schema' : 'db-schema';
  return {
    schemaVersion: 2,
    ...(title ? { title } : {}),
    root: vid,
    nodes,
    edges,
    views: [{ id: vid, diagram, ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id) }],
  };
}

function extractSql(input, options = {}) {
  const diagram = options.diagram || 'data.db-schema';
  const title = options.title;
  if (input && typeof input === 'object') return sqrFromInfoSchema(input, diagram, title);
  const s = String(input ?? '').trim();
  if (!s) return sqrFinalize(new Map(), [], diagram, title);
  if (s[0] === '{' || s[0] === '[') {
    try { return sqrFromInfoSchema(JSON.parse(s), diagram, title); } catch { /* fall through to DDL */ }
  }
  return sqrFromDdl(s, diagram, title);
}

export { extractSql, INTROSPECTION_QUERIES };
