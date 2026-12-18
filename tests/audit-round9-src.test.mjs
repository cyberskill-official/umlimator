// Round 9 of the audit fix loop: every name the SQL writer writes fits the dialect's length limit (cut with a hash of
// the whole name, the same name everywhere it is used), and an edge's key column is named for the parent's written name,
// so two parents never share one child column.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportSqlDdl } from '../src/writers/sql-ddl.js';

const col = (id, props = {}, label = id) => ({ id, label, type: 'data.Column', props: { dataType: 'int', ...props } });
const table = (id, members = [], label = id) => ({ id, label, type: 'data.Table', members });
const rel = (from, to, props) => ({ id: `${from}-${to}`, type: 'er.Relationship', from, to, ...(props ? { props } : {}) });
const LIMIT = { postgres: 63, mysql: 64 };
const quoted = (d, s) => [...s.matchAll(d === 'mysql' ? /`((?:[^`]|``)*)`/g : /"((?:[^"]|"")*)"/g)].map(x => x[1]);
const utf8 = s => new TextEncoder().encode(s).length;

test('a composite edge foreign key constraint name fits the dialect limit', () => {
  const m = {
    nodes: [
      table('oi', [col('order_id', { primaryKey: true }), col('product_id', { primaryKey: true })], 'order_items'),
      table('si', [col('id', { primaryKey: true })], 'shipment_items'),
    ],
    edges: [rel('oi', 'si')],
  };
  for (const d of ['mysql', 'postgres']) {
    const sql = exportSqlDdl(m, d);
    const fk = sql.split('\n').find(l => l.includes('FOREIGN KEY'));
    const name = fk.match(/CONSTRAINT [`"](.*?)[`"]/)[1];
    assert.ok(name.length <= LIMIT[d], `${d}: ${name} is ${name.length} long`);
    assert.match(name, /^fk_shipment_items_order_items_.*_[0-9a-f]{8}$/, d);
    // the same model writes the same name
    assert.equal(exportSqlDdl(m, d), sql, d);
    // every name in the output fits
    for (const n of quoted(d, sql)) assert.ok(n.length <= LIMIT[d], `${d}: ${n}`);
  }
});

test('two long constraint names that share a start stay apart', () => {
  const long = 'a'.repeat(70);
  const m = {
    nodes: [table('p', [col('p.id', { primaryKey: true }, 'id')]), table('c', [col(`${long}_x`, { references: 'p.id' }), col(`${long}_y`, { references: 'p.id' })])],
  };
  const sql = exportSqlDdl(m, 'postgres');
  const names = [...sql.matchAll(/CONSTRAINT "(.*?)"/g)].map(x => x[1]);
  assert.equal(names.length, 2);
  assert.notEqual(names[0], names[1]);
  for (const n of names) assert.ok(utf8(n) <= 63, n);
  // the columns themselves are cut too, and the constraints name them as written
  const cols = [...sql.matchAll(/^ {2}"(a+.*?)" int/gm)].map(x => x[1]);
  assert.equal(cols.length, 2);
  for (const c of cols) {
    assert.ok(utf8(c) <= 63, c);
    assert.ok(sql.includes(`FOREIGN KEY ("${c}")`), c);
  }
});

test('a user table name over the Postgres limit is cut the same way everywhere it is written', () => {
  const long = 't'.repeat(80);
  const m = {
    nodes: [
      table('big', [col('big.id', { primaryKey: true }, 'id'), { id: 'ix', type: 'data.Index', label: 'ix_big', props: { column: 'id' } }], long),
      table('kid', [col('x')]),
      table('ref', [col('big_ref', { references: 'big.id' })]),
    ],
    edges: [rel('big', 'kid')],
  };
  const sql = exportSqlDdl(m, 'postgres');
  const written = sql.match(/^CREATE TABLE "(t+_[0-9a-f]{8})"/m)?.[1];
  assert.ok(written, sql);
  assert.equal(utf8(written), 63);
  assert.ok(!sql.includes(long), 'the 80-character name is not written');
  assert.ok(sql.includes(`REFERENCES "${written}" ("id")`), sql);
  assert.ok(sql.includes(`ON "${written}"`), sql);
  for (const n of quoted('postgres', sql)) assert.ok(utf8(n) <= 63, n);
  // the edge's key column, named for the written parent, fits too and is the column its key names
  const kidCol = sql.match(/FOREIGN KEY \("(t+_[0-9a-f]{8}_id|t+_[0-9a-f]{8})"\) REFERENCES/)?.[1];
  assert.ok(kidCol, sql);
  assert.ok(sql.includes(`  "${kidCol}" int`), sql);
});

test('a multibyte name is cut on whole characters within the Postgres byte limit', () => {
  const long = '\u00e9'.repeat(40); // 80 bytes
  const sql = exportSqlDdl({ nodes: [table('x', [col('id')], long)] }, 'postgres');
  const written = sql.match(/^CREATE TABLE "(.*?)"/m)[1];
  assert.ok(utf8(written) <= 63, written);
  assert.match(written, /^\u00e9+_[0-9a-f]{8}$/);
});

test('names within the limit are written as they are', () => {
  const name = 'n'.repeat(63);
  const sql = exportSqlDdl({ nodes: [table('x', [col('id')], name)] }, 'postgres');
  assert.ok(sql.includes(`CREATE TABLE "${name}"`));
  // MySQL takes 64, so a 64-character name stays, a 65-character one is cut
  assert.ok(exportSqlDdl({ nodes: [table('x', [col('id')], 'm'.repeat(64))] }, 'mysql').includes(`\`${'m'.repeat(64)}\``));
  assert.ok(!exportSqlDdl({ nodes: [table('x', [col('id')], 'm'.repeat(65))] }, 'mysql').includes('m'.repeat(65)));
});

test('two parents that share a label each get their own key column and foreign key', () => {
  const m = {
    nodes: [
      table('u1', [col('id', { primaryKey: true })], 'users'),
      table('u2', [col('id', { primaryKey: true })], 'users'),
      table('c', [col('x')]),
    ],
    edges: [rel('u1', 'c'), rel('u2', 'c')],
  };
  for (const d of ['postgres', 'mysql', 'sqlserver', 'oracle', 'snowflake', 'bigquery']) {
    const sql = exportSqlDdl(m, d);
    const fks = sql.split('\n').filter(l => l.includes('FOREIGN KEY'));
    assert.equal(fks.length, 2, `${d}\n${sql}`);
    const q = d === 'mysql' || d === 'bigquery' ? '`' : d === 'sqlserver' ? '[' : '"';
    const Q = s => (q === '[' ? `[${s}]` : `${q}${s}${q}`);
    assert.ok(fks.some(l => l.includes(`FOREIGN KEY (${Q('users_id')}) REFERENCES ${Q('users')}`)), `${d}\n${sql}`);
    assert.ok(fks.some(l => l.includes(`FOREIGN KEY (${Q('users_2_id')}) REFERENCES ${Q('users_2')}`)), `${d}\n${sql}`);
  }
});

test('two parents with the same toColumn never share the child column', () => {
  const m = {
    nodes: [table('a', [col('id', { primaryKey: true })]), table('b', [col('id', { primaryKey: true })]), table('c', [col('x')])],
    edges: [rel('a', 'c', { toColumn: 'owner_id' }), rel('b', 'c', { toColumn: 'owner_id' })],
  };
  const sql = exportSqlDdl(m, 'postgres');
  const kids = [...sql.matchAll(/FOREIGN KEY \("(.*?)"\)/g)].map(x => x[1]);
  assert.equal(kids.length, 2, sql);
  assert.notEqual(kids[0], kids[1], sql);
});

test('the same edge twice still writes one foreign key, and a repeated constraint name is kept apart', () => {
  const m = {
    nodes: [table('a', [col('id', { primaryKey: true })]), table('b', [col('x')])],
    edges: [rel('a', 'b'), { ...rel('a', 'b'), id: 'again' }],
  };
  const sql = exportSqlDdl(m, 'postgres');
  assert.equal(sql.split('\n').filter(l => l.includes('FOREIGN KEY')).length, 1, sql);
  // a column reference and an edge whose constraint names come out the same get two names
  // a column reference (fk_c_ + q_id) and an edge (fk_c_ + q_ + id) whose constraint names come out the same
  const m2 = {
    nodes: [
      table('p', [col('p.id', { primaryKey: true }, 'id')]),
      table('q', [col('q.id', { primaryKey: true }, 'id')]),
      table('c', [col('q_id', { references: 'p.id' }), col('c.id', {}, 'id')]),
    ],
    edges: [rel('q', 'c', { toColumn: 'id' })],
  };
  const sql2 = exportSqlDdl(m2, 'mysql');
  const names = [...sql2.matchAll(/CONSTRAINT `(.*?)`/g)].map(x => x[1].toLowerCase());
  assert.equal(names.length, 2, sql2);
  assert.equal(new Set(names).size, 2, sql2);
});
