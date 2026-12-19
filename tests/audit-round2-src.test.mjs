// Regression tests for the second review round of the core writers, readers and sync extractors: SQL comment and type
// injection, PlantUML lines that start a directive, ArchiMate and XMI ids, Helm named templates, Excalidraw geometry,
// Draw.io kinds, quoted YAML keys, undo limits, line budgets, SVG id salts, critical paths with negative lag and
// AsyncAPI edge ids.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpuMs } from './clock.mjs';

import '../src/packs/ops.js';
import { layout } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { exportSqlDdl } from '../src/writers/sql-ddl.js';
import { writePlantUml } from '../src/writers/plantuml.js';
import { writeArchimateXml } from '../src/writers/archimate.js';
import { writeExcalidraw } from '../src/writers/excalidraw.js';
import { writeXmi } from '../src/writers/xmi.js';
import { writeDrawio } from '../src/writers/drawio.js';
import { readDrawio } from '../src/readers/drawio.js';
import { readXmi } from '../src/readers/xmi.js';
import { readArchimateXml } from '../src/readers/archimate.js';
import { extractSql } from '../src/sync/sql.js';
import { extractK8sHelm } from '../src/sync/k8s-helm.js';
import { extractOpenApi } from '../src/sync/openapi.js';
import { extractAsyncApi } from '../src/sync/asyncapi.js';
import { history } from '../src/core/history.js';
import { svgOf } from '../src/draw/svg.js';
import { mapContext } from '../src/map/context.js';

const col = (label, dataType, extra = {}) => ({ id: label, label, props: { dataType, ...extra } });
const ddlOf = (cols, dialect = 'postgres') => exportSqlDdl({ nodes: [{ id: 't', label: 't', members: cols }] }, dialect);
const modelOf = x => x.model || x;

test('exportSqlDdl: a type comment neutralises "/*" as well as "*/", so a nested comment cannot stay open (round 2, 1)', () => {
  const ddl = ddlOf([col('c1', 'a /* b */ c /*/ d'), { id: 'c2', label: '*/; DROP TABLE users; --', props: { dataType: 'int' } }]);
  const comment = /\/\* type not written: (.*) \*\//.exec(ddl);
  assert.ok(comment, ddl);
  assert.doesNotMatch(comment[1], /\/\*|\*\//);
  // outside quoted names the file has one comment start and one end, none nested
  const bare = ddl.replace(/"[^"]*"/g, '""');
  assert.equal((bare.match(/\/\*/g) || []).length, 1, ddl);
  assert.equal((bare.match(/\*\//g) || []).length, 1, ddl);
});

test('exportSqlDdl keeps valid column types and refuses any that could extend the column (round 2, 5)', () => {
  for (const ty of ["enum('a','b')", 'timestamp(3) with time zone', 'decimal(10,2) unsigned', 'geometry(Point, 4326)', 'ARRAY<STRING>', 'varchar2(100 char)',
    'numeric(10, 2)', 'varchar(max)', 'text[]', "set('x y','z_1.2-3')"]) {
    assert.match(ddlOf([col('c', ty)], 'mysql'), new RegExp(`\`c\` ${ty.replace(/[()[\]\\.*+?^$|]/g, '\\$&')}\\n`), ty);
  }
  const refused = [
    'int references other(id) on delete cascade', 'int constraint x check (1=1)', 'int primary key', 'int default 5', 'int not null',
    'int null', 'int generated always as (1) stored', 'int collate x', 'int, evil text', 'int)', 'int(', "enum('a)", 'int; drop table t',
    'int -- x', 'int /* x', 'int # x', 'int\nevil', 'int\u2028evil', 'int\revil', "enum('a\\'b')", 'varchar(10) "x"', 'varchar(10) `x`',
    "'a' int", "enum('a;b')", "enum('a','b' )) , x int (", 'decimal(10,2>', "enum('not null')x not null", "enum('a') on update now",
  ];
  for (const ty of refused) {
    const ddl = ddlOf([col('c', ty)]);
    assert.match(ddl, /"c" varchar\(255\) \/\* type not written: /, JSON.stringify(ty));
  }
  // enum literals are blanked before the keyword check: a literal that names a keyword is kept
  assert.match(ddlOf([col('c', "enum('default','null')")], 'mysql'), /`c` enum\('default','null'\)/);
  // extractSql -> exportSqlDdl keeps the types it read
  const m = modelOf(extractSql(`CREATE TABLE users (id bigint PRIMARY KEY, status enum('a','b'), at timestamp(3) with time zone);`));
  const out = exportSqlDdl(m, 'postgres');
  assert.match(out, /"status" enum\('a','b'\),/);
  assert.match(out, /"at" timestamp\(3\) with time zone/);
});

test('exportSqlDdl writes only the referential actions each dialect has, and says what it left out (round 2, 11)', () => {
  const m = a => ({ nodes: [{ id: 'u', label: 'users', members: [col('id', 'int', { primaryKey: true })] }, { id: 'o', label: 'orders', members: [col('id', 'int')] }],
    edges: [{ id: 'e', type: 'er.Relationship', from: 'u', to: 'o', props: { toColumn: 'uid', ...a } }] });
  const fk = (a, d) => exportSqlDdl(m(a), d).split('\n').find(l => /FOREIGN KEY/.test(l));
  assert.match(fk({ onDelete: 'restrict', onUpdate: 'cascade' }, 'postgres'), / ON DELETE RESTRICT ON UPDATE CASCADE;$/);
  // MySQL (InnoDB) refuses SET DEFAULT (round 3, 4)
  assert.match(fk({ onDelete: 'restrict', onUpdate: 'set default' }, 'mysql'), / ON DELETE RESTRICT \/\* not supported by mysql: ON UPDATE SET DEFAULT \*\/;$/);
  assert.match(fk({ onDelete: 'restrict', onUpdate: 'set default' }, 'sqlserver'), /\) ON UPDATE SET DEFAULT \/\* not supported by sqlserver: ON DELETE RESTRICT \*\/;$/);
  assert.match(fk({ onDelete: 'set default', onUpdate: 'cascade' }, 'oracle'), /\) \/\* not supported by oracle: ON DELETE SET DEFAULT, ON UPDATE CASCADE \*\/;$/);
  assert.match(fk({ onDelete: 'set null', onUpdate: 'cascade' }, 'oracle'), /\) ON DELETE SET NULL \/\* not supported by oracle: ON UPDATE CASCADE \*\/;$/);
  assert.match(fk({ onDelete: 'cascade' }, 'oracle'), /\) ON DELETE CASCADE;$/);
});

test('writePlantUml escapes a class-body line that starts with "!", "@" or "}" and every "%" builtin call (round 2, 2 and 15)', () => {
  const out = writePlantUml({ nodes: [{ id: 'A', type: 'uml.Class', members: [
    { id: 'm', label: '!include /etc/passwd' }, { id: 'm2', label: '@enduml' }, { id: 'm3', label: '}' },
    { id: 'm4', label: '  !define X', props: { valueType: '%getenv("HOME")' } }, { id: 'op', type: 'uml.Operation', label: '}' }] },
  { id: 'B', type: 'uml.Enumeration', label: '%date()', members: [{ id: 'l', type: 'uml.EnumerationLiteral', label: '@startuml' }] }],
  views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['A', 'B'] }] });
  const lines = out.split('\n');
  assert.equal(lines.filter(l => /^\s*@/.test(l)).length, 2, out);
  assert.ok(!lines.some(l => /^\s*!/.test(l)), out);
  assert.equal(lines.filter(l => /^\s*\}/.test(l)).length, 2, out);
  assert.doesNotMatch(out, /%\w/);
  assert.match(out, /^ {2}&#x21;include \/etc\/passwd$/m);
  assert.match(out, /^ {2}&#x40;enduml$/m);
  assert.match(out, /^ {2}&#x7D;$/m);
  assert.match(out, /^ {4}&#x21;define X: &#x25;getenv\('HOME'\)$/m);
  assert.match(out, /^ {2}&#x7D;\(\)$/m);
  assert.match(out, /^enum "&#x25;date\(\)" as B \{$/m);
  assert.match(out, /^ {2}&#x40;startuml$/m);
  // a member with a visibility starts with it, and is written as before
  assert.match(writePlantUml({ nodes: [{ id: 'A', type: 'uml.Class', members: [{ id: 'm', label: '!x', props: { visibility: 'public' } }] }], views: [{ id: 'v', diagram: 'uml.class' }] }), /^ {2}\+!x$/m);
});

test('writePlantUml writes a nested initial state\'s transition inside its composite only when both ends are inside (round 2, 14)', () => {
  const m = { nodes: [
    { id: 'S', type: 'uml.State', label: 'S' },
    { id: 'i1', type: 'uml.Pseudostate', parent: 'S', props: { kind: 'initial' } },
    { id: 'A', type: 'uml.State', parent: 'S' },
    { id: 'R', type: 'uml.State', members: [{ id: 'R.r', type: 'uml.Region' }] },
    { id: 'i2', type: 'uml.Pseudostate', parent: 'R.r', props: { kind: 'initial' } },
    { id: 'In', type: 'uml.State', parent: 'X' }, { id: 'X', type: 'uml.State', parent: 'R.r' },
    { id: 'Out', type: 'uml.State' }],
  edges: [{ from: 'i1', to: 'A' }, { from: 'i1', to: 'Out' }, { from: 'i2', to: 'In' }],
  views: [{ id: 'v', diagram: 'uml.state-machine' }] };
  const lines = writePlantUml(m).split('\n');
  const close = lines.indexOf('}');
  assert.ok(lines.indexOf('  [*] --> A') > 0 && lines.indexOf('  [*] --> A') < close, lines.join('\n'));
  assert.ok(lines.includes('[*] --> Out'), lines.join('\n'));
  assert.ok(!lines.includes('  [*] --> Out'), lines.join('\n'));
  assert.ok(lines.includes('  [*] --> In'), lines.join('\n')); // In sits inside R through X and the region
});

test('writeArchimateXml names an id-less relationship the same at its connection (round 2, 3)', () => {
  const m = { nodes: [{ id: 'a', type: 'ea.Node' }, { id: 'b', type: 'ea.Node' }, { id: 'c', type: 'ea.Node' }],
    edges: [{ from: 'a', to: 'c' }, { from: 'a', to: 'b' }], views: [{ id: 'v', diagram: 'ea.archimate', nodeIds: ['a', 'b'] }] };
  const out = writeArchimateXml(m, 'v');
  const rel = /<relationship identifier="([^"]+)" source="a" target="b"/.exec(out);
  assert.ok(rel, out);
  assert.match(out, new RegExp(`<connection [^>]*relationshipRef="${rel[1]}"`));
  const back = readArchimateXml(out).model;
  assert.equal(back.edges.length, 2);
});

test('extractK8sHelm renders named templates: *.fullname the release, *.name the chart (round 2, 4)', () => {
  const dep = (name, app) => `apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: ${name}\nspec:\n  template:\n    metadata:\n      labels:\n        app: ${app}\n`;
  const files = { 'Chart.yaml': 'name: shop\nversion: 1.0.0\n',
    'templates/a.yaml': dep('{{ include "shop.fullname" . }}-api', 'api'),
    'templates/b.yaml': dep('{{ include "shop.fullname" . }}-web', 'web'),
    'templates/c.yaml': dep('{{- template "shop.name" . -}}-worker', 'w'),
    'templates/d.yaml': dep('{{ include "shop.labels.suffix" . }}', 'x') };
  const ids = modelOf(extractK8sHelm({ files }, { release: 'prod' })).nodes.map(n => n.id);
  assert.ok(ids.includes('default-deployment-prod-api'), ids.join(' '));
  assert.ok(ids.includes('default-deployment-prod-web'), ids.join(' '));
  assert.ok(ids.includes('default-deployment-shop-worker'), ids.join(' '));
  assert.ok(ids.includes('default-deployment-suffix'), ids.join(' '));
  assert.ok(!ids.some(id => /--/.test(id)), ids.join(' '));
});

test('writeExcalidraw coerces every coordinate and size, and an arrow\'s points and origin, to finite numbers (round 2, 6)', () => {
  const m = { nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C', ext: { excalidraw: { x: 1, y: 2, w: NaN, h: '"x' } } }],
    edges: [{ id: 'e', from: 'a', to: 'b', ext: { excalidraw: { x: Infinity, y: 3, points: [[0, 0], ['1"', NaN], null, [5, {}]] } } }],
    views: [{ id: 'v', nodeIds: ['a', 'b', 'c'], containers: [{ id: 'box', nodeIds: [] }],
      ext: { excalidraw: { pins: { a: { x: 10, y: Infinity, w: 'big', h: {} }, box: { x: 5, y: 'zz', w: -Infinity } } } }, layout: { b: { x: NaN, y: 2, w: '30' } } }] };
  const els = JSON.parse(writeExcalidraw(m)).elements;
  for (const el of els) for (const k of ['x', 'y', 'width', 'height']) assert.ok(Number.isFinite(el[k]), `${el.id}.${k} = ${el[k]}`);
  const arrow = els.find(el => el.type === 'arrow');
  assert.deepEqual(arrow.points, [[0, 0], [0, 0], [5, 0]]);
  const at = id => { const el = els.find(x => x.id === id); return [el.x, el.y, el.width, el.height]; };
  assert.deepEqual(at('a'), [10, 0, 180, 72]);
  assert.deepEqual(at('b'), [0, 2, 30, 72]);
  assert.deepEqual(at('box'), [5, 0, 280, 180]);
});

test('readDrawio reads kinds from words split at "_" and digits: orders_db, event_bus, job_queue, db01 (round 2, 7)', () => {
  const labels = ['orders_db', 'event_bus', 'job_queue', 'db01', 'Feedback', 'feedback_form', 'busy'];
  const cells = labels.map((l, i) => `<mxCell id="c${i}" value="${l}" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="${i * 200}" width="80" height="40" as="geometry"/></mxCell>`).join('');
  const r = readDrawio(`<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells}</root></mxGraphModel>`);
  assert.deepEqual(r.model.nodes.map(n => n.kind), ['database', 'queue', 'queue', 'database', 'backend', 'backend', 'backend']);
});

test('OpenAPI, AsyncAPI and Helm read a quoted key with spaces before its colon (round 2, 8)', () => {
  const oa = modelOf(extractOpenApi('openapi: 3.0.0\ninfo:\n  title: T\npaths:\n  "/pets" :\n    get:\n      summary: x\n  \'/owners\'\t:\n    get:\n      summary: y\n'));
  const ids = oa.nodes.map(n => n.id);
  assert.ok(ids.includes('res-pets') && ids.includes('res-owners'), ids.join(' '));
  const aa = modelOf(extractAsyncApi('asyncapi: 2.6.0\ninfo:\n  title: T\nchannels:\n  "orders" :\n    publish:\n      message:\n        name: Placed\n'));
  assert.ok(aa.nodes.some(n => n.id === 'ch-orders'), aa.nodes.map(n => n.id).join(' '));
  const kh = modelOf(extractK8sHelm('apiVersion: v1\nkind: Service\nmetadata:\n  "name" : web\n'));
  assert.ok(kh.nodes.some(n => n.label === 'web'), JSON.stringify(kh.nodes));
});

test('extractAsyncApi keeps two distinct flows whose ids collide, numbering the second ~2 (round 2, 18)', () => {
  const doc = 'asyncapi: 3.0.0\ninfo:\n  title: T\nchannels:\n  a:\n    address: a\n  a-op-b:\n    subscribe:\n      message:\n        name: c\noperations:\n  b-ev-c:\n    action: receive\n    channel:\n      $ref: "#/channels/a"\n';
  const m = modelOf(extractAsyncApi(doc));
  const flows = m.edges.filter(e => e.id === 'ch-a-op-b-ev-c' || e.id === 'ch-a-op-b-ev-c~2');
  assert.equal(flows.length, 2, JSON.stringify(m.edges.map(e => [e.id, e.from, e.to])));
  assert.notDeepEqual([flows[0].from, flows[0].to], [flows[1].from, flows[1].to]);
  assert.equal(new Set(m.edges.map(e => e.id)).size, m.edges.length);
});

test('history() with an Infinity limit keeps every step (round 2, 9)', () => {
  const h = history(0, Infinity);
  for (let i = 1; i <= 250; i++) h.push(i);
  let n = 0; while (h.canUndo) { h.undo(); n++; }
  assert.equal(n, 250);
});

test('validate() warns of a line latency or cost that is Infinity (round 2, 10)', () => {
  const m = { nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ id: 'e', from: 'a', to: 'b', latency: Infinity, cost: -Infinity }, { id: 'f', from: 'b', to: 'a', latency: 3, cost: 0 }], views: [{ id: 'v', nodeIds: ['a', 'b'] }] };
  const ps = validate(m).filter(p => /\.(latency|cost)$/.test(p.path));
  assert.deepEqual(ps.map(p => p.path).sort(), ['edges[0].cost', 'edges[0].latency']);
  assert.ok(ps.every(p => p.level === 'warning' && p.code === 'invalid-value'), JSON.stringify(ps));
});

test('svgOf: opts.idSalt gives two identical pictures their own ids; with no salt the bytes are as before (round 2, 12)', () => {
  const m = { nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b' }], views: [{ id: 'v', nodeIds: ['a', 'b'] }] };
  const ctx = mapContext(m), g = ctx.buildView('v').g;
  const plain = svgOf(g), again = svgOf(g, {}), s1 = svgOf(g, { idSalt: 'one' }), s2 = svgOf(g, { idSalt: 2 });
  const ids = s => new Set([...s.matchAll(/<marker id="(g\d+)-/g)].map(x => x[1]));
  assert.equal(plain, again);
  assert.equal(ids(s1).size, 1);
  assert.notDeepEqual([...ids(s1)], [...ids(plain)]);
  assert.notDeepEqual([...ids(s1)], [...ids(s2)]);
  assert.equal(s1.replaceAll([...ids(s1)][0], 'G'), plain.replaceAll([...ids(plain)][0], 'G'));
  for (const s of [s1, s2]) for (const [, ref] of s.matchAll(/url\(#([^)]+)\)/g)) assert.ok(s.includes(`id="${ref}"`), ref);
});

test('a dependency with a negative lag that drives its successor, clamped to start at 0, is on the critical path (round 2, 13)', () => {
  const T = (id, d) => ({ id, type: 'ops.Task', label: id, props: { duration: d } });
  // a (2) -> c (5) ends at 7; b (7) after a with lag -3 would start at -1 and starts at 0, ending at 7 too: all critical
  const m = { schemaVersion: 2, nodes: [T('a', 2), T('b', 7), T('c', 5)], edges: [
    { id: 'ac', type: 'ops.Dependency', from: 'a', to: 'c' }, { id: 'ab', type: 'ops.Dependency', from: 'a', to: 'b', props: { lag: -3 } }],
  views: [{ id: 'g', diagram: 'ops.gantt', nodeIds: ['a', 'b', 'c'] }] };
  const g = layout(m, 'g');
  assert.ok(g.nodes.every(n => n.critical), JSON.stringify(g.nodes.map(n => [n.id, n.critical])));
  const style = Object.fromEntries(g.edges.map(e => [e.id, e.style]));
  assert.deepEqual(style, { ac: 'security', ab: 'security' });
});

test('writeXmi writes NCName ids, the same at every reference, and line breaks and tabs as character references (round 2, 16)', () => {
  const m = { nodes: [{ id: 'svc 1', label: 'S\tone\ntwo', type: 'uml.Class', members: [{ id: 'm:1', label: 'x\ty', type: 'uml.Operation', props: { parameters: [{ name: 'p' }] } }] },
    { id: '2db', label: 'D', type: 'uml.Class' }, { id: 'id-svc_1', label: 'clash', type: 'uml.Class' }, { id: 'ok', type: 'sysml.Block' }],
  edges: [{ id: 'e 1', from: 'svc 1', to: '2db', type: 'uml.Generalization' }, { from: 'ok', to: 'svc 1' }, { id: 'u', from: '2db', to: 'ok', type: 'uml.Dependency' }] };
  const out = writeXmi(m);
  for (const [, attr, v] of out.matchAll(/\b(xmi:id|general|client|supplier|type|base_Class)="([^"]*)"/g)) {
    if (attr === 'type' && !/^(id-|svc|2db|ok)/.test(v)) continue;
    assert.match(v, /^[A-Za-z_][\w.-]*$/, `${attr}=${v}`);
  }
  assert.match(out, /xmi:id="id-svc_1-2" name="S&#9;one&#10;two"/);
  assert.match(out, /xmi:id="id-svc_1" name="clash"/);
  assert.match(out, /<generalization xmi:type="uml:Generalization" xmi:id="id-e_1" general="id-2db" \/>/);
  assert.match(out, /xmi:id="id-m_1" name="x&#9;y"/);
  assert.match(out, /xmi:id="id-m_1-p0"/);
  assert.match(out, /type="id-svc_1-2"/);
  assert.doesNotMatch(out, /="[^"]*[\t\n][^"]*"/);
  const back = readXmi(out).model;
  assert.ok(back.nodes.some(n => n.label === 'S\tone\ntwo'), JSON.stringify(back.nodes.map(n => n.label)));
  // an id that is already an NCName is written as is
  assert.match(writeXmi({ nodes: [{ id: 'a', type: 'uml.Class' }] }), /xmi:id="a" name="a"/);
});

test('writeDrawio writes a tab in a value as &#9;, so it reads back as a tab (round 2, 16)', () => {
  const m = { nodes: [{ id: 'a', label: 'A\tB' }, { id: 'b', label: 'C\tD', ext: { drawio: { style: 'rounded=1;' } } }], views: [{ id: 'v', nodeIds: ['a', 'b'] }] };
  const out = writeDrawio(m);
  assert.doesNotMatch(out, /\t/);
  assert.match(out, /value="C&#9;D"/);
  assert.deepEqual(readDrawio(out).model.nodes.map(n => n.label), ['A\tB', 'C\tD']);
});

test('writeXmi walks each node\'s parent chain once, not once per node below it (round 2, 17)', () => {
  // a chain d deep and d leaves under its deepest node, each parent read counted: walked once per node the reads are
  // linear in d (before: each node's walk went up to the root, d * d reads)
  let reads = 0;
  const node = (id, type, parent) => { const n = { id, type }; if (parent != null) Object.defineProperty(n, 'parent', { enumerable: true, get: () => { reads++; return parent; } }); return n; };
  const d = 400;
  const m = { nodes: [...Array.from({ length: d }, (_, i) => node(`n${i}`, 'uml.Package', i ? `n${i - 1}` : null)),
    ...Array.from({ length: d }, (_, i) => node(`l${i}`, 'uml.Class', `n${d - 1}`)), node('a', 'uml.Class', 'b'), node('b', 'uml.Class', 'a')] };
  const out = writeXmi(m);
  assert.ok(reads <= 20 * 2 * d, `${reads} parent reads for ${2 * d} nodes`);
  // the cycle is still found and written at the top level, every node once
  for (const id of ['n0', `n${d - 1}`, 'l0', 'a', 'b']) assert.equal(out.split(`xmi:id="${id}"`).length, 2, id);
  assert.match(out, /^ {4}<packagedElement xmi:type="uml:Class" xmi:id="a"/m);
});

test('XML readers skip unmatched close tags in time linear in the input (round 2, 19) (timed)', () => {
  const doc = k => '<a>'.repeat(k) + '</b>'.repeat(k) + '</a>'.repeat(k);
  for (const read of [readDrawio, readXmi, readArchimateXml]) {
    // this thread's CPU time (tests/clock.mjs), as the other timed tests: wall time stretched under load and failed it
    const time = k => { const x = doc(k), t0 = cpuMs(); read(x); return cpuMs() - t0; };
    time(2000);
    const a = Math.min(time(10000), time(10000)), b = Math.min(time(40000), time(40000));
    assert.ok(b <= 8 * Math.max(a, 1), `${read.name}: 4x input took ${(b / Math.max(a, 1)).toFixed(1)}x (${a.toFixed(1)} ms -> ${b.toFixed(1)} ms)`);
  }
});
