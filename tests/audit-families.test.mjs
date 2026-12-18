// Regression tests for the audit's findings in the sync extractors, the packs and the typed layout (one test per finding).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import '../src/packs/ops.js';
import '../src/packs/charts.js';
import '../src/packs/sci.js';
import '../src/packs/sysml2.js';
import '../src/bpmn/process.js';
import '../src/uml/class.js';
import '../src/er/er.js';

import { syncModel } from '../src/sync/sync.js';
import { extractTerraform } from '../src/sync/terraform.js';
import { extractK8sHelm } from '../src/sync/k8s-helm.js';
import { extractOpenApi } from '../src/sync/openapi.js';
import { extractAsyncApi } from '../src/sync/asyncapi.js';
import { extractGraphql } from '../src/sync/graphql.js';
import { extractProto } from '../src/sync/proto.js';
import { extractSql } from '../src/sync/sql.js';
import { countOf } from '../src/core/registry.js';
import { layout } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { describe } from '../src/map/insight.js';
import { layoutTyped } from '../src/typed/layout.js';

const unique = list => new Set(list).size === list.length;
const ruleOf = p => p.rule || p.code;

test('syncModel: two incoming edges never claim one old edge, and an id-less old edge is not kept twice', () => {
  const spec = props => ({ openapi: '3.0.0', info: { title: 'S' }, components: { schemas: { Address: { properties: { street: { type: 'string' } } }, Order: { properties: props } } } });
  const v1 = extractOpenApi(spec({ billing: { $ref: '#/components/schemas/Address' } }), { diagram: 'uml.class' });
  const v2 = extractOpenApi(spec({ billing: { $ref: '#/components/schemas/Address' }, shipping: { $ref: '#/components/schemas/Address' } }), { diagram: 'uml.class' });
  const { model } = syncModel(v1, v2);
  const ids = model.edges.map(e => e.id);
  assert.ok(unique(ids), `duplicate edge ids: ${ids}`);
  assert.equal(model.edges.length, v2.edges.length);
  // signature fallback: two new a->b edges against one old a->b edge (no id, no sourceKey)
  const base = { nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b', label: 'old' }], views: [] };
  const next = { nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ id: 'x1', from: 'a', to: 'b' }, { id: 'x2', from: 'a', to: 'b' }], views: [] };
  const r = syncModel(base, next, { prune: false });
  assert.equal(r.model.edges.length, 2, JSON.stringify(r.model.edges));
});

test('extractSql: an information-schema column met twice (PK and FK) is one column, and schemas key the tables', () => {
  const rows = [
    { table_schema: 'public', table_name: 'orders', column_name: 'id', data_type: 'int', is_nullable: 'NO', column_key: 'PRI' },
    { table_schema: 'public', table_name: 'order_items', column_name: 'order_id', data_type: 'int', is_nullable: 'NO', column_key: 'PRI' },
    { table_schema: 'public', table_name: 'order_items', column_name: 'order_id', data_type: 'int', is_nullable: 'NO', column_key: '', referenced_table_name: 'orders', referenced_column_name: 'id' },
  ];
  const m = extractSql(rows);
  const items = m.nodes.find(n => n.id === 'order_items');
  assert.deepEqual(items.members.map(c => c.id), ['order_items.order_id']);
  assert.equal(items.members[0].props.primaryKey, true);
  assert.equal(items.members[0].props.foreignKey, true);
  assert.equal(m.edges.length, 1);
  // two schemas with one table name: two tables, each FK resolved within its own schema
  const two = extractSql([
    { table_schema: 'a', table_name: 'users', column_name: 'id', data_type: 'int', column_key: 'PRI' },
    { table_schema: 'b', table_name: 'users', column_name: 'id', data_type: 'int', column_key: 'PRI' },
    { table_schema: 'b', table_name: 'posts', column_name: 'user_id', data_type: 'int', referenced_table_name: 'users', referenced_column_name: 'id' },
  ]);
  assert.deepEqual(two.nodes.map(n => n.id).sort(), ['a.users', 'b.posts', 'b.users']);
  assert.deepEqual(two.edges.map(e => [e.from, e.to]), [['b.users', 'b.posts']]);
});

test('extractSql: quoted CREATE TABLE names with spaces, and edge ids that would collide on "-"', () => {
  const m = extractSql('CREATE TABLE "order line" ("line id" int primary key); CREATE TABLE `x y` (id int); CREATE TABLE [p q] (id int);');
  assert.deepEqual(m.nodes.map(n => n.id), ['order line', 'x y', 'p q']);
  const ddl = 'CREATE TABLE a (id int primary key); CREATE TABLE "a-b" (id int primary key); CREATE TABLE "b-c"(id int primary key, x int references a(id)); CREATE TABLE b (id int primary key); CREATE TABLE c (id int primary key, y int references "a-b"(id), z int references b(id));';
  const ids = extractSql(ddl).edges.map(e => e.id);
  assert.equal(ids.length, 3);
  assert.ok(unique(ids), `colliding ids: ${ids}`);
  assert.ok(ids.includes('b-c'), 'the common case keeps from-to');
});

test('extractOpenApi: one permission edge per role and operation; quoted YAML keys holding ":"', () => {
  const yaml = `openapi: 3.0.0
info:
  title: Shop
paths:
  /books:
    get:
      tags: [books]
      security:
        - bearer: [reader]
      responses:
        '200':
          description: ok
  /books/{id}:
    get:
      tags: [books]
      security:
        - bearer: [reader]
      responses:
        '200':
          description: ok
  "/books:batchGet":
    post:
      tags: [batch]
      responses:
        '200':
          description: ok
`;
  const m = extractOpenApi(yaml, { diagram: 'all' });
  const perms = m.edges.filter(e => e.type === 'ea.Permission').map(e => e.id);
  assert.equal(perms.length, 2);
  assert.ok(unique(m.edges.map(e => e.id)));
  assert.ok(m.nodes.some(n => n.id === 'comp-batch'), 'the quoted path "/books:batchGet" is read whole');
});

test('extractAsyncApi: one message on two channels gives one svc->event edge; quoted keys with ":" parse', () => {
  const m = extractAsyncApi({ asyncapi: '2.6.0', info: { title: 'Orders' }, channels: {
    orders: { publish: { message: { $ref: '#/components/messages/OrderPlaced' } } },
    audit: { publish: { message: { $ref: '#/components/messages/OrderPlaced' } } } } });
  assert.ok(unique(m.edges.map(e => e.id)), m.edges.map(e => e.id).join());
  const y = extractAsyncApi('asyncapi: 2.6.0\ninfo:\n  title: T\nchannels:\n  "orders:created":\n    publish:\n      message:\n        name: Created\n');
  assert.ok(y.nodes.some(n => n.label === 'orders:created'));
});

test('extractK8sHelm: a CronJob reads its pod template under jobTemplate; quoted keys with ":" parse', () => {
  const y = `apiVersion: batch/v1
kind: CronJob
metadata:
  name: nightly
spec:
  jobTemplate:
    spec:
      template:
        spec:
          serviceAccountName: runner
---
apiVersion: v1
kind: ServiceAccount
metadata:
  name: runner
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: cfg
  annotations:
    "example.com/a:b": yes
`;
  const m = extractK8sHelm(y);
  assert.deepEqual(m.edges.map(e => [e.from, e.to]), [['default-cronjob-nightly', 'default-serviceaccount-runner']]);
});

test('extractGraphql: one-line fields drop the comma, lists are 0..*, unions run over lines', () => {
  const m = extractGraphql(`type A { x: Int, y: [String!]!, b: B }
type B { z: Int }
type C { w: Int }
union U =
  | A
  | B
  | C
`);
  const a = m.nodes.find(n => n.id === 'A');
  assert.deepEqual(a.members.map(x => [x.label, x.props.valueType, x.props.multiplicity]), [['x', 'Int', '0..1'], ['y', '[String!]!', '0..*'], ['b', 'B', '0..1']]);
  assert.equal(m.edges.filter(e => e.from === 'U').length, 3);
});

test('extractProto: a nested enum resolves in its own message first', () => {
  const m = extractProto(`syntax = "proto3"; package shop;
message Order { enum Status { NEW = 0; PAID = 1; } Status status = 1; }
message Payment { enum Status { PENDING = 0; } Status status = 1; }
`);
  assert.deepEqual(m.edges.map(e => [e.from, e.to]), [['shop.Order', 'shop.Order.Status'], ['shop.Payment', 'shop.Payment.Status']]);
});

test('extractTerraform: apostrophes and heredocs do not swallow blocks; tfstate modules prefix addresses', () => {
  const hcl = `resource "aws_instance" "web" {
  user_data = <<-EOT
    #!/bin/bash
    echo we can't wait } {
  EOT
}
resource "aws_s3_bucket" "logs" {
  bucket = "logs"
}
`;
  assert.deepEqual(extractTerraform(hcl).nodes.map(n => n.id), ['aws_instance.web', 'aws_s3_bucket.logs']);
  const st = { version: 4, resources: [
    { module: 'module.a', mode: 'managed', type: 'aws_instance', name: 'web', instances: [{ attributes: { id: 'i-1' }, dependencies: ['module.a.aws_security_group.sg'] }] },
    { module: 'module.b', mode: 'managed', type: 'aws_instance', name: 'web', instances: [{ attributes: { id: 'i-2' } }] },
    { module: 'module.a', mode: 'managed', type: 'aws_security_group', name: 'sg', instances: [{ attributes: { id: 'sg-1' } }] },
  ] };
  const m = extractTerraform(st);
  assert.deepEqual(m.nodes.map(n => n.id), ['module.a.aws_instance.web', 'module.b.aws_instance.web', 'module.a.aws_security_group.sg']);
  assert.equal(m.edges.length, 1);
});

test('PERT and gantt: a link between two critical tasks is critical only when it drives the successor', () => {
  const A = (id, d, type = 'ops.Activity') => ({ id, type, label: id.toUpperCase(), props: { duration: d } });
  const m = { schemaVersion: 2, nodes: [A('a', 2), A('b', 3), A('c', 1)], edges: [
    { id: 'ab', type: 'ops.Precedence', from: 'a', to: 'b' }, { id: 'bc', type: 'ops.Precedence', from: 'b', to: 'c' }, { id: 'ac', type: 'ops.Precedence', from: 'a', to: 'c' }],
  views: [{ id: 'v', diagram: 'ops.schedule-network', nodeIds: ['a', 'b', 'c'] }] };
  const style = g => Object.fromEntries(g.edges.map(e => [e.id, e.style]));
  assert.deepEqual(style(layout(m, 'v')), { ab: 'security', bc: 'security', ac: undefined });
  const gm = { schemaVersion: 2, nodes: [A('a', 2, 'ops.Task'), A('b', 3, 'ops.Task'), A('c', 1, 'ops.Task')], edges: m.edges.map(e => ({ ...e, type: 'ops.Dependency' })),
    views: [{ id: 'g', diagram: 'ops.gantt', nodeIds: ['a', 'b', 'c'] }] };
  const gs = style(layout(gm, 'g'));
  assert.equal(gs.ab, 'security');
  assert.equal(gs.ac, undefined);
});

test('gantt-cycle names only the tasks on the cycle, and gantt-duration rejects Infinity', () => {
  const T = (id, d = 1) => ({ id, type: 'ops.Task', label: id, props: { duration: d } });
  const m = { schemaVersion: 2, nodes: [T('a'), T('b'), T('c'), T('d', Infinity)], edges: [
    { id: 'ab', type: 'ops.Dependency', from: 'a', to: 'b' }, { id: 'bc', type: 'ops.Dependency', from: 'b', to: 'c' }, { id: 'cb', type: 'ops.Dependency', from: 'c', to: 'b' }],
  views: [{ id: 'g', diagram: 'ops.gantt', nodeIds: ['a', 'b', 'c', 'd'] }] };
  const ps = validate(m);
  const cyc = ps.find(p => ruleOf(p) === 'gantt-cycle' || /gantt-cycle/.test(p.message));
  assert.ok(cyc, JSON.stringify(ps));
  assert.deepEqual(cyc.ids, ['b', 'c']);
  assert.ok(ps.some(p => /gantt-duration/.test(p.message) && p.path === 'nodes[3].props.duration'), JSON.stringify(ps));
});

test('waterfall describe follows the running total the bars draw', () => {
  const S = (id, kind, value) => ({ id, type: 'chart.Step', label: id, props: { kind, value } });
  const m = { schemaVersion: 2, nodes: [S('base', 'start', 100), S('up', 'increase', 35), S('down', 'decrease', 15), S('end', 'total', 999)], edges: [],
    views: [{ id: 'w', diagram: 'chart.waterfall', nodeIds: ['base', 'up', 'down', 'end'] }] };
  const d = describe(m, 'w');
  assert.match(d, /down \[decrease\]: -15 \(running total 120\)/);
  assert.match(d, /end \[total\]: 120\./);
  assert.doesNotMatch(d, /999/);
});

test('countOf: plurals of the words the packs count', () => {
  assert.deepEqual(['series', 'entity', 'category', 'capability', 'activity', 'class', 'axis', 'person', 'step'].map(w => countOf(2, w)),
    ['2 series', '2 entities', '2 categories', '2 capabilities', '2 activities', '2 classes', '2 axes', '2 people', '2 steps']);
  const m = { schemaVersion: 2, nodes: [{ id: 'a', type: 'ops.Activity', label: 'A' }, { id: 'b', type: 'ops.Activity', label: 'B' }], edges: [], views: [{ id: 'v', diagram: 'ops.schedule-network', nodeIds: ['a', 'b'] }] };
  assert.match(describe(m, 'v'), /2 activities/);
});

test('bpmn gateway-flows: the default flow of an exclusive split needs no name', () => {
  const m = { schemaVersion: 2, nodes: [
    { id: 's', type: 'bpmn.StartEvent', label: 'Start' }, { id: 'g', type: 'bpmn.ExclusiveGateway', label: 'OK?', props: { default: 'f3' } },
    { id: 't1', type: 'bpmn.Task', label: 'Yes' }, { id: 't2', type: 'bpmn.Task', label: 'No' }, { id: 'e', type: 'bpmn.EndEvent', label: 'End' }],
  edges: [{ id: 'f1', type: 'bpmn.SequenceFlow', from: 's', to: 'g' }, { id: 'f2', type: 'bpmn.SequenceFlow', from: 'g', to: 't1', label: 'yes' },
    { id: 'f3', type: 'bpmn.SequenceFlow', from: 'g', to: 't2' }, { id: 'f4', type: 'bpmn.SequenceFlow', from: 't1', to: 'e' }, { id: 'f5', type: 'bpmn.SequenceFlow', from: 't2', to: 'e' }],
  views: [{ id: 'p', diagram: 'bpmn.process', nodeIds: ['s', 'g', 't1', 't2', 'e'] }] };
  const gw = validate(m).filter(p => /splits the flow/.test(p.message));
  assert.deepEqual(gw, []);
});

test('markov-prob and queuing-rate report the field that was read', () => {
  const m = { schemaVersion: 2, nodes: [{ id: 'a', type: 'math.MarkovState', label: 'A' }, { id: 'b', type: 'math.MarkovState', label: 'B' }],
    edges: [{ id: 't', type: 'math.Transition', from: 'a', to: 'b', props: { p: 2 } }], views: [{ id: 'v', diagram: 'math.markov', nodeIds: ['a', 'b'] }] };
  const mk = validate(m).find(p => /markov-prob/.test(p.message));
  assert.ok(mk, 'markov-prob reported');
  assert.match(mk.path, /\.props\.p$/);
  const q = { schemaVersion: 2, nodes: [{ id: 'srv', type: 'sys.Queue', label: 'S', props: { mu: -1 } }], edges: [], views: [{ id: 'v', diagram: 'sys.queuing', nodeIds: ['srv'] }] };
  const qr = validate(q).find(p => /queuing-rate/.test(p.message));
  assert.ok(qr, 'queuing-rate reported');
  assert.equal(qr.path, 'nodes[0].props.mu');
});

test('layoutTyped: a call lays out a bounded number of ways and reports them (memo.passes); a second call reuses the memo', () => {
  const nodes = Array.from({ length: 10 }, (_, i) => ({ id: 'n' + i, label: 'N' + i, w: 120, h: 48 }));
  const edges = Array.from({ length: 20 }, (_, i) => ({ id: 'e' + i, from: 'n' + (i % 10), to: 'n' + ((i * 7 + 3) % 10) })).filter(e => e.from !== e.to);
  // with side swaps and moved ends allowed the retries fire: more than one way is laid out, never past the budget (24)
  const memo = {};
  const g1 = layoutTyped({ nodes, edges, sideSwap: true, endSides: true }, memo);
  assert.ok(memo.passes > 1 && memo.passes <= 24, `passes ${memo.passes}`);
  assert.equal(memo.runs, 1);
  // the same geometry again: repainted from the memo, nothing laid out (an unmemoized call would lay out memo.passes ways again)
  const passes = memo.passes;
  const g2 = layoutTyped({ nodes, edges, sideSwap: true, endSides: true }, memo);
  assert.equal(memo.runs, 1);
  assert.equal(memo.passes, passes);
  assert.deepEqual(g2.nodes.map(n => [n.id, n.x, n.y]), g1.nodes.map(n => [n.id, n.x, n.y]));
  const fresh = {};
  layoutTyped({ nodes, edges, sideSwap: true, endSides: true }, fresh);
  assert.equal(fresh.passes, passes);
});
