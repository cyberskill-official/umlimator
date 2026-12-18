// Round 10 of the audit fix loop: a key column the author named after a parent's label is still found when the label was
// cut for length, and BigQuery table names are measured in UTF-8 bytes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportSqlDdl } from '../src/writers/sql-ddl.js';

const col = (id, props = {}, label = id) => ({ id, label, type: 'data.Column', props: { dataType: 'int', ...props } });
const table = (id, members = [], label = id) => ({ id, label, type: 'data.Table', members });
const rel = (from, to) => ({ id: `${from}-${to}`, type: 'er.Relationship', from, to });

test('a child column named after a long parent label is the key column, not a second added one', () => {
  const L = 'customer_account_'.repeat(4); // 68 characters: cut on Postgres
  const model = { nodes: [
    table('p', [col('pid', { primaryKey: true }, 'id')], L),
    table('c', [col('cid', { primaryKey: true }, 'id'), col('fk', {}, `${L}_id`)])
  ], edges: [rel('p', 'c')] };
  const sql = exportSqlDdl(model, 'postgres');
  const create = sql.match(/CREATE TABLE "c" \(([\s\S]*?)\n\);/)[1];
  assert.equal(create.split('\n').filter(l => /^  "/.test(l)).length, 2, create); // id and the author's column, nothing added
  const fk = sql.match(/FOREIGN KEY \("([^"]+)"\)/)[1];
  assert.ok(create.includes(`"${fk}"`), 'the foreign key uses the column the table already has');
});

test('the label fallback is not used when another table carries the same label', () => {
  const model = { nodes: [
    table('p1', [col('a', { primaryKey: true }, 'id')], 'users'),
    table('p2', [col('b', { primaryKey: true }, 'id')], 'users'),
    table('c', [col('x', { primaryKey: true }, 'id'), col('y', {}, 'users_id')])
  ], edges: [rel('p2', 'c')] };
  const sql = exportSqlDdl(model, 'postgres');
  // p2 is written users_2, so its key column is users_2_id: users_id is not claimed for it by label
  assert.match(sql, /"users_2_id" int/);
  assert.match(sql, /FOREIGN KEY \("users_2_id"\) REFERENCES "users_2"/);
});

test('a BigQuery table name is cut to 1024 UTF-8 bytes', () => {
  const sql = exportSqlDdl({ nodes: [table('t', [col('a')], '表'.repeat(400))] }, 'bigquery');
  const name = sql.match(/CREATE TABLE `(.*?)`/)[1];
  assert.ok(new TextEncoder().encode(name).length <= 1024, `${new TextEncoder().encode(name).length} bytes`);
  assert.match(name, /_[0-9a-f]{8}$/);
  // a column name keeps its 300-character limit
  const sql2 = exportSqlDdl({ nodes: [table('t', [col('a', {}, '表'.repeat(300))])] }, 'bigquery');
  assert.ok(sql2.includes('表'.repeat(300)), 'a 300-character column name is kept whole');
});

test('labels that differ only in case never make two parents share a child column (postgres)', () => {
  const L = 'CustomerAccount_'.repeat(5); // 80 characters: cut on Postgres
  const model = { nodes: [
    table('a', [col('a1', { primaryKey: true }, 'id')], L),
    table('b', [col('b1', { primaryKey: true }, 'id')], L.toLowerCase()),
    table('c', [col('c1', { primaryKey: true }, 'id'), col('c2', {}, `${L.toLowerCase()}_id`)])
  ], edges: [rel('a', 'c'), rel('b', 'c')] };
  const sql = exportSqlDdl(model, 'postgres');
  const fkCols = [...sql.matchAll(/FOREIGN KEY \("([^"]+)"\)/g)].map(m => m[1]);
  assert.equal(fkCols.length, 2, sql);
  assert.notEqual(fkCols[0], fkCols[1], sql);
});

test('two parents labelled X and x never share the child x_id column (oracle, snowflake)', () => {
  for (const d of ['oracle', 'snowflake', 'postgres']) {
    const model = { nodes: [
      table('a', [col('a1', { primaryKey: true }, 'id')], 'X'),
      table('b', [col('b1', { primaryKey: true }, 'id')], 'x'),
      table('c', [col('c1', { primaryKey: true }, 'id'), col('c2', {}, 'x_id')])
    ], edges: [rel('a', 'c'), rel('b', 'c')] };
    const sql = exportSqlDdl(model, d);
    const fkCols = [...sql.matchAll(/FOREIGN KEY \("([^"]+)"\)/g)].map(m => m[1]);
    assert.equal(fkCols.length, 2, `${d}\n${sql}`);
    assert.notEqual(fkCols[0], fkCols[1], `${d}\n${sql}`);
  }
});

test('an explicit toColumn naming a keyless child\'s generated id is used as declared, for each parent', () => {
  const model = { nodes: [
    table('a', [col('a1', { primaryKey: true, dataType: 'bigint' }, 'id')]),
    table('b', [col('b1', { primaryKey: true, dataType: 'bigint' }, 'id')]),
    table('c')
  ], edges: [{ ...rel('a', 'c'), props: { toColumn: 'id' } }, { ...rel('b', 'c'), id: 'b-c', props: { toColumn: 'id' } }] };
  const sql = exportSqlDdl(model, 'postgres');
  const fkCols = [...sql.matchAll(/FOREIGN KEY \("([^"]+)"\)/g)].map(m => m[1]);
  assert.deepEqual(fkCols, ['id', 'id'], sql); // the author named id for both: no column is invented
});

test('an explicit toColumn already used by another parent is used as declared', () => {
  const model = { nodes: [
    table('p', [col('p1', { primaryKey: true }, 'id')]),
    table('q', [col('q1', { primaryKey: true }, 'id')]),
    table('c', [col('c1', { primaryKey: true }, 'id'), col('c2', { references: 'p1' }, 'x')])
  ], edges: [{ ...rel('q', 'c'), props: { toColumn: 'x' } }] };
  const sql = exportSqlDdl(model, 'postgres');
  assert.match(sql, /FOREIGN KEY \("x"\) REFERENCES "q"/, sql);
  assert.doesNotMatch(sql, /"x_2"/, sql);
});

test('a column that references one parent is never another parent\'s edge key column', () => {
  const model = { nodes: [
    table('orders', [col('o1', { primaryKey: true }, 'id')]),
    table('users', [col('u1', { primaryKey: true }, 'id')]),
    table('k', [col('k1', { primaryKey: true }, 'id'), col('k2', { references: 'o1' }, 'users_id')])
  ], edges: [rel('users', 'k')] };
  for (const d of ['postgres', 'mysql', 'sqlserver', 'oracle', 'snowflake', 'bigquery']) {
    const sql = exportSqlDdl(model, d);
    const fks = [...sql.matchAll(/FOREIGN KEY \(["`\[]([^"`\]]+)["`\]]\) REFERENCES ["`\[]([^"`\]]+)["`\]]/g)].map(m => `${m[1]}>${m[2]}`);
    const byCol = new Map();
    for (const f of fks) { const [c, p] = f.split('>'); byCol.set(c, new Set([...(byCol.get(c) || []), p])); }
    for (const [c, ps] of byCol) assert.equal(ps.size, 1, `${d}: ${c} -> ${[...ps]}\n${sql}`);
  }
});

test('a BigQuery column name never holds a "." (written as "_", the same in every reference)', () => {
  const model = { nodes: [
    table('a.b', [col('k', { primaryKey: true, dataType: 'INT64' }, 'id')]),
    table('c', [col('c1', { primaryKey: true, dataType: 'INT64' }, 'id'), col('c2', { dataType: 'INT64' }, 'a.b_id'), col('c3', { dataType: 'STRING' }, 'x.y')])
  ], edges: [rel('a.b', 'c')] };
  const sql = exportSqlDdl(model, 'bigquery');
  const names = [...sql.matchAll(/`([^`]+)`/g)].map(m => m[1]);
  assert.ok(names.every(n => !n.includes('.')), sql);
  assert.match(sql, /`x_y` STRING/);
  assert.match(sql, /`a_b_id` INT64/);
  assert.equal((sql.match(/`a_b_id`/g) || []).length >= 2, true, sql); // declared and used by the key
});

test('BigQuery names hold no character BigQuery refuses, and STRUCT fields never share a name', () => {
  const model = { nodes: [
    table('t', [col('a', { dataType: 'INT64' }, 'price ($)'), col('b', { dataType: 'INT64' }, 'a/b'),
      col('s', { dataType: 'STRUCT<a.b INT64, a_b STRING, A.B BOOL>' }, 's')], 'sales (eu)/2026')
  ] };
  const sql = exportSqlDdl(model, 'bigquery');
  assert.match(sql, /CREATE TABLE `sales _eu__2026`/, sql);
  assert.match(sql, /`price ___` INT64/, sql);
  assert.match(sql, /`a_b` INT64/, sql);
  assert.match(sql, /STRUCT<a_b INT64, a_b_2 STRING, A_B_3 BOOL>/, sql);
});

test('BigQuery gets no CREATE INDEX: a comment stands in for each index', () => {
  const model = { nodes: [table('t', [col('a', { dataType: 'INT64' }), { id: 'ix', label: 'ix_a', type: 'data.Index', props: { columns: ['a'] } }])] };
  const sql = exportSqlDdl(model, 'bigquery');
  assert.doesNotMatch(sql, /^CREATE (UNIQUE )?INDEX/m, sql);
  assert.match(sql, /-- index not written: ix_a on t, BigQuery has no CREATE INDEX/, sql);
  assert.match(exportSqlDdl(model, 'postgres'), /CREATE INDEX "ix_a" ON "t"/);
});

test('BigQuery column names keep only the characters BigQuery takes and never a reserved prefix', () => {
  const model = { nodes: [table('t', [col('a', { dataType: 'INT64' }, 'temp (\u00b0C)'), col('b', { dataType: 'INT64' }, 'price \u20ac'),
    col('c', { dataType: 'INT64' }, 'a&b%c'), col('e', { dataType: 'INT64' }, '_PARTITIONTIME'), col('f', { dataType: 'INT64' }, '(TABLE)x'),
    col('s', { dataType: 'STRUCT<_file_x INT64>' }, 's')])] };
  const sql = exportSqlDdl(model, 'bigquery');
  assert.match(sql, /`temp __C_` INT64/, sql);
  assert.match(sql, /`price _` INT64/, sql);
  assert.match(sql, /`a&b%c` INT64/, sql);
  assert.match(sql, /`c_PARTITIONTIME` INT64/, sql);
  assert.match(sql, /`c_TABLE_x` INT64/, sql);
  assert.match(sql, /STRUCT<c_file_x INT64>/, sql);
});

test('a numbered BigQuery column or STRUCT field never gains a reserved prefix, and an index comment names the model\'s index', () => {
  const model = { nodes: [table('t', [col('a', { dataType: 'INT64' }, '_file'), col('b', { dataType: 'INT64' }, '_FILE'),
    col('s', { dataType: 'STRUCT<_file INT64, _FILE STRING>' }, 's'),
    { id: 'ix', label: 'ix (a) / users.email', type: 'data.Index', props: { columns: ['_file'] } }])] };
  const sql = exportSqlDdl(model, 'bigquery');
  const names = [...sql.matchAll(/`([^`]+)`/g)].map(m => m[1]).concat([...sql.matchAll(/STRUCT<([^>]+)>/g)].flatMap(m => m[1].split(', ').map(f => f.split(' ')[0])));
  assert.ok(names.every(n => !/^(?:_TABLE_|_FILE_|_PARTITION|_ROW_TIMESTAMP|__ROOT__|_COLIDENTIFIER|_CHANGE_)/i.test(n)), sql);
  assert.match(sql, /`c_FILE_2` INT64/, sql);
  assert.match(sql, /STRUCT<_file INT64, c_FILE_2 STRING>/, sql);
  assert.match(sql, /-- index not written: ix \(a\) \/ users\.email on t,/, sql);
});

test('neither a name nor a comment holds a lone surrogate half', () => {
  const model = { nodes: [table('t', [col('a', { dataType: 'INT64' }), { id: 'ix', label: 'ix\ud800', type: 'data.Index', props: { columns: ['a'] } }])] };
  for (const d of ['bigquery', 'postgres', 'mysql', 'sqlserver', 'oracle', 'snowflake']) {
    const sql = exportSqlDdl(model, d);
    assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(sql), `${d}\n${sql}`);
  }
});

test('an index on a column the table lacks never writes a lone surrogate half', () => {
  const model = { nodes: [table('t', [col('a', { dataType: 'INT64' }), { id: 'ix', label: 'i', type: 'data.Index', props: { columns: ['zz\ud800'] } }])] };
  for (const d of ['postgres', 'mysql', 'sqlserver', 'oracle', 'snowflake', 'bigquery']) {
    const sql = exportSqlDdl(model, d);
    assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(sql), `${d}\n${sql}`);
  }
});
