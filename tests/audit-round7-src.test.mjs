// Round 7 of the audit fix loop: BigQuery's NUMERIC and BIGNUMERIC bounds, DATETIME, repeated fields, field names and
// multi-word heads inside "<...>", edge foreign keys that name only columns the tables have, index names once in the
// schema, and Draw.io <diagram> ids checked as a reader reads them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportSqlDdl } from '../src/writers/sql-ddl.js';
import { writeDrawio } from '../src/writers/drawio.js';

const sqlCol = (ty, d, props = {}) => exportSqlDdl({ nodes: [{ id: 't', type: 'data.Table', members: [{ id: 'c', type: 'data.Column', props: { dataType: ty, ...props } }] }] }, d);
const bq = ty => sqlCol(ty, 'bigquery').match(/`c` (.*?)(?: NOT NULL)?$/m)[1];
const col = (id, props = {}) => ({ id, type: 'data.Column', props: { dataType: 'int', ...props } });
const table = (id, members = []) => ({ id, type: 'data.Table', members });
const rel = (from, to, props) => ({ id: `${from}-${to}`, type: 'er.Relationship', from, to, ...(props ? { props } : {}) });
// the column lines of table t in a CREATE TABLE
const colLines = (sql, t, q = '"') => sql.match(new RegExp(`CREATE TABLE ${q === '[' ? '\\[' : q}${t}[\\]"\`] \\(\\n([\\s\\S]*?)\\n\\);`))[1].split(',\n').map(s => s.trim());

test('sql ddl bigquery: decimal, numeric and number keep precision and scale within NUMERIC, else BIGNUMERIC, else not written', () => {
  const want = { 'numeric(10,2)': 'NUMERIC(10,2)', 'decimal(38, 9)': 'NUMERIC(38,9)', 'number(10)': 'NUMERIC(10)', numeric: 'NUMERIC',
    'numeric(29)': 'NUMERIC(29)', 'numeric(30)': 'BIGNUMERIC(30)', 'number(38)': 'BIGNUMERIC(38)', 'decimal(20,10)': 'BIGNUMERIC(20,10)',
    'numeric(76,38)': 'BIGNUMERIC(76,38)', 'bignumeric(76,38)': 'BIGNUMERIC(76,38)', bignumeric: 'BIGNUMERIC' };
  for (const [ty, w] of Object.entries(want)) assert.equal(bq(ty), w, ty);
  for (const ty of ['numeric(77,38)', 'decimal(40,39)', 'numeric(5,6)', 'numeric(0)', 'bignumeric(78,38)'])
    assert.equal(bq(ty), `STRING /* type not written: ${ty} */`, ty);
});

test('sql ddl bigquery: timestamp without time zone is DATETIME; with a zone it stays TIMESTAMP', () => {
  assert.equal(bq('timestamp without time zone'), 'DATETIME');
  assert.equal(bq('timestamp(3) without time zone'), 'DATETIME');
  assert.equal(bq('timestamp without time zone[]'), 'ARRAY<DATETIME>');
  assert.equal(bq('timestamp with time zone'), 'TIMESTAMP');
});

test('sql ddl bigquery: an ARRAY column is never NOT NULL nor a primary key', () => {
  const pk = sqlCol('integer[]', 'bigquery', { primaryKey: true });
  assert.match(pk, /`c` ARRAY<INT64> \/\* not a primary key: BigQuery cannot key an ARRAY column \*\//);
  assert.doesNotMatch(pk, /NOT NULL|PRIMARY KEY/);
  assert.doesNotMatch(sqlCol('text[]', 'bigquery', { nullable: false }), /NOT NULL/);
  // a scalar keeps both
  assert.match(sqlCol('integer', 'bigquery', { primaryKey: true }), /`c` INT64 NOT NULL,\n  PRIMARY KEY \(`c`\) NOT ENFORCED/);
  // other dialects keep NOT NULL on an array
  assert.match(sqlCol('integer[]', 'postgres', { nullable: false }), /"c" integer\[\] NOT NULL/);
});

test('sql ddl: inside <...> a multi-word head (national char, long raw) is the type, not a field name and a type', () => {
  assert.equal(bq('ARRAY<long raw>'), 'ARRAY<BYTES>');
  assert.equal(bq('ARRAY<national char(3)>'), 'ARRAY<STRING>');
  assert.equal(bq('STRUCT<national character varying(3)>'), 'STRUCT<STRING>');
  assert.equal(bq('STRUCT<a long varchar, b double precision, c character varying(2)>'), 'STRUCT<a STRING, b FLOAT64, c STRING>');
});

test('sql ddl bigquery: a STRUCT field name with a character BigQuery refuses is written with "_"', () => {
  assert.equal(bq('STRUCT<a.b INT64, c STRING>'), 'STRUCT<a_b INT64, c STRING>'); // a "." is "_" (audit R16)
  assert.equal(bq('struct<x.y:int>'), 'STRUCT<x_y INT64>');
});

test('sql ddl: an edge column named id on a table with no columns is its generated id, never a second one', () => {
  for (const d of ['postgres', 'mysql', 'bigquery']) {
    const q = d === 'mysql' || d === 'bigquery' ? '`' : '"';
    const sql = exportSqlDdl({ nodes: [table('A', [col('k', { primaryKey: true, dataType: 'bigint' })]), table('B')], edges: [rel('A', 'B', { toColumn: 'id' })] }, d);
    const lines = colLines(sql, 'B', q);
    assert.equal(lines.filter(l => l.startsWith(`${q}id${q}`)).length, 1, d);
    assert.equal(lines.length, 1, d);
    assert.match(sql, new RegExp(`FOREIGN KEY \\(${q}id${q}\\) REFERENCES ${q}A${q} \\(${q}k${q}\\)`), d);
  }
});

test('sql ddl: in MySQL and SQL Server an edge key column matches an existing column in any case', () => {
  const m = { nodes: [table('Customer', [col('id', { primaryKey: true })]), table('Orders', [col('Customer_ID')])], edges: [rel('Customer', 'Orders')] };
  const my = exportSqlDdl(m, 'mysql');
  assert.deepEqual(colLines(my, 'Orders', '`'), ['`Customer_ID` int']);
  assert.match(my, /FOREIGN KEY \(`Customer_ID`\) REFERENCES `Customer` \(`id`\)/);
  const ss = exportSqlDdl(m, 'sqlserver');
  assert.doesNotMatch(ss, /customer_id_2/i);
  assert.match(ss, /FOREIGN KEY \(\[Customer_ID\]\) REFERENCES \[Customer\] \(\[id\]\)/);
  // Postgres names are case-sensitive: a new column
  assert.match(exportSqlDdl(m, 'postgres'), /FOREIGN KEY \("customer_id"\)/);
  // an edge's fromColumn matches in any case too
  const m2 = { nodes: [table('P', [col('Code', { dataType: 'varchar(5)' })]), table('C', [col('x')])], edges: [rel('P', 'C', { fromColumn: 'code', toColumn: 'pcode' })] };
  assert.match(exportSqlDdl(m2, 'mysql'), /`pcode` varchar\(5\)/);
  assert.match(exportSqlDdl(m2, 'mysql'), /REFERENCES `P` \(`Code`\)/);
});

test('sql ddl: an edge with no fromColumn references the parent\'s primary key, else its generated id, never a missing column', () => {
  const pk = exportSqlDdl({ nodes: [table('P', [col('code', { primaryKey: true, dataType: 'varchar(5)' })]), table('C', [col('x')])], edges: [rel('P', 'C')] });
  assert.match(pk, /REFERENCES "P" \("code"\)/);
  assert.match(pk, /"p_id" varchar\(5\)/);
  const gen = exportSqlDdl({ nodes: [table('P'), table('C', [col('x')])], edges: [rel('P', 'C')] });
  assert.match(gen, /REFERENCES "P" \("id"\)/);
  const none = exportSqlDdl({ nodes: [table('P', [col('name')]), table('C', [col('x')])], edges: [rel('P', 'C')] });
  assert.doesNotMatch(none, /REFERENCES "P"/);
  assert.match(none, /-- foreign key not written: C -> P, which has no key column/);
});

test('sql ddl: index names are written once in the schema', () => {
  const idx = (id, label, column) => ({ id, type: 'data.Index', label, props: { column } });
  const m = { nodes: [table('A', [col('x'), idx('i1', 'ix', 'x')]), table('B', [col('y'), idx('i2', 'ix', 'y'), idx('i3', 'IX', 'y')])] };
  const names = sql => [...sql.matchAll(/INDEX (\S+) ON/g)].map(x => x[1]);
  assert.deepEqual(names(exportSqlDdl(m, 'postgres')), ['"ix"', '"ix_2"', '"IX"']);
  assert.deepEqual(names(exportSqlDdl(m, 'mysql')), ['`ix`', '`ix_2`', '`IX_3`']);
  // Postgres keeps indexes in the tables' namespace
  const clash = { nodes: [table('A', [col('x'), idx('i1', 'B', 'x')]), table('B', [col('y')])] };
  assert.deepEqual(names(exportSqlDdl(clash, 'postgres')), ['"B_2"']);
});

test('drawio writer: <diagram> ids that read as one once written (line breaks, tabs, characters XML cannot hold) are told apart', () => {
  const m = { nodes: [], views: [{ id: 'a\nb' }, { id: 'a b' }, { id: 'a\tb' }, { id: 'x\u0001' }, { id: 'x\u0002' }, { id: 'c\r\nd' }, { id: 'c d' }] };
  const ids = [...writeDrawio(m).matchAll(/<diagram id="([^"]*)"/g)].map(x => x[1]);
  assert.deepEqual(ids, ['a b', 'a b-2', 'a b-3', 'x\uFFFD', 'x\uFFFD-2', 'c d', 'c d-2']);
  assert.equal(new Set(ids).size, ids.length);
});
