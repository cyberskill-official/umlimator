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
