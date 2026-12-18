// Regression tests for the core writer/reader audit: injection through the text formats (Draw.io, XMI, PlantUML, SQL,
// ArchiMate), reader robustness and cost (Draw.io, XMI, ArchiMate, Excalidraw), deterministic SVG ids and undo limits.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readDrawio } from '../src/readers/drawio.js';
import { writeDrawio } from '../src/writers/drawio.js';
import { readXmi } from '../src/readers/xmi.js';
import { writeXmi } from '../src/writers/xmi.js';
import { readArchimateXml } from '../src/readers/archimate.js';
import { writeArchimateXml } from '../src/writers/archimate.js';
import { readExcalidraw } from '../src/readers/excalidraw.js';
import { writePlantUml } from '../src/writers/plantuml.js';
import { exportSqlDdl } from '../src/writers/sql-ddl.js';
import { history } from '../src/core/history.js';

const XML_ILLEGAL = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/u;
// every attribute of every tag well formed: name="value" with no quote or < inside the value
const wellFormedTags = xml => (xml.match(/<[^!?][^>]*>/g) || []).every(t => /^<\/?[\w:.-]+(\s+[\w:.-]+="[^"<]*")*\s*\/?>$/.test(t));
const drawioDoc = cells => `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells}</root></mxGraphModel>`;

test('writeDrawio coerces every geometry number: a string pin, layout or waypoint cannot inject markup (audit 1)', () => {
  const m = {
    nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }],
    edges: [{ id: 'e', from: 'a', to: 'b', ext: { drawio: { points: [{ x: '1"/><injected foo="', y: 2 }, null, { x: 3, y: '4' }] } } }],
    views: [{ id: 'v', nodeIds: ['a', 'b', 'c'], containers: [{ id: 'box', nodeIds: ['c'] }],
      layout: { b: { x: 300, y: '"><x/>', w: '"><y/>', h: 50 } },
      ext: { drawio: { pins: { a: { x: 0, y: 0, w: '9"><x/', h: '"><z/>' }, box: { x: 10, y: '"/><q/>', w: 'w"', h: 100 } } } } }],
  };
  const out = writeDrawio(m);
  assert.doesNotMatch(out, /<injected|<x\/|<y\/|<z\/|<q\//);
  assert.ok(wellFormedTags(out), out);
  for (const [, v] of out.matchAll(/\b(?:x|y|width|height)="([^"]*)"/g)) assert.ok(Number.isFinite(Number(v)), `geometry ${v}`);
  assert.match(out, /<mxPoint x="0" y="2" \/><mxPoint x="3" y="4" \/>/);
  assert.match(out, /<mxCell id="a"[^>]*><mxGeometry x="0" y="0" width="180" height="72"/);
});

test('XML writers replace characters XML 1.0 cannot hold; XML readers never produce them (audit 13)', () => {
  const bad = 'a\u0001b\ud800c\uffff';
  const m = { title: bad, nodes: [{ id: 'n', label: bad, type: 'uml.Class' }, { id: 'o', label: 'o', type: 'uml.Class' }], edges: [{ id: 'e', from: 'n', to: 'o', label: bad }], views: [{ id: 'v', title: bad, nodeIds: ['n', 'o'] }] };
  for (const [name, out] of [['drawio', writeDrawio(m)], ['xmi', writeXmi(m)], ['archimate', writeArchimateXml(m)]]) {
    assert.doesNotMatch(out, XML_ILLEGAL, name);
    assert.ok(out.includes('a\uFFFDb\uFFFDc\uFFFD'), name);
  }
  const ref = 'x&#1;y&#xD800;z&#xFFFE;';
  const dw = readDrawio(drawioDoc(`<mxCell id="a" value="${ref}" vertex="1" parent="1"><mxGeometry width="80" height="40" as="geometry"/></mxCell>`));
  assert.equal(dw.model.nodes[0].label, 'x\uFFFDy\uFFFDz\uFFFD');
  const xm = readXmi(`<xmi:XMI xmlns:xmi="x" xmlns:uml="u"><uml:Model xmi:id="m" name="M"><packagedElement xmi:type="uml:Class" xmi:id="c" name="${ref}"/></uml:Model></xmi:XMI>`);
  assert.doesNotMatch(JSON.stringify(xm.model.nodes.map(n => n.label)), /\\u0001|\\ud800|\\ufffe/i);
  assert.ok(xm.model.nodes.some(n => n.label === 'x\uFFFDy\uFFFDz\uFFFD'), JSON.stringify(xm.model.nodes));
  const am = readArchimateXml(`<model><name>M</name><elements><element identifier="e1" xsi:type="BusinessActor"><name>${ref}</name></element></elements></model>`);
  assert.equal(am.model.nodes[0].label, 'x\uFFFDy\uFFFDz\uFFFD');
});

test('writeXmi writes a sysml.* edge stereotype only under a plain XML name (audit 2)', () => {
  const m = { nodes: [{ id: 'a' }, { id: 'c' }], edges: [{ id: 'e', from: 'a', to: 'c', type: 'sysml.Satisfy x="1"/><injected/><z' }, { id: 'f', from: 'a', to: 'c', type: 'sysml.Satisfy' }] };
  const out = writeXmi(m);
  assert.doesNotMatch(out, /<injected|<z\b/);
  assert.ok(wellFormedTags(out), out);
  assert.match(out, /<packagedElement xmi:type="uml:Abstraction" xmi:id="e" client="a" supplier="c" \/>/);
  assert.match(out, /<sysml:Satisfy xmi:id="st-f" base_Abstraction="f" \/>/);
  assert.doesNotMatch(out, /st-e"/);
});

test('writeXmi writes nodes on a parent cycle at the top level, so the edges that name them resolve (audit 14)', () => {
  const m = { nodes: [{ id: 'a', parent: 'b', type: 'uml.Class' }, { id: 'b', parent: 'a', type: 'uml.Class' }, { id: 's', parent: 's', type: 'uml.Class' }, { id: 'k', parent: 'a', type: 'uml.Class' }, { id: 'c', type: 'uml.Class' }],
    edges: [{ id: 'e', from: 'a', to: 'c' }, { id: 'f', from: 's', to: 'b' }] };
  const out = writeXmi(m);
  for (const id of ['a', 'b', 's', 'k', 'c']) assert.match(out, new RegExp(`xmi:id="${id}"`), id);
  assert.match(out, /<packagedElement xmi:type="uml:Class" xmi:id="a" name="a">\n {6}<packagedElement xmi:type="uml:Class" xmi:id="k"/);
  const back = readXmi(out).model.nodes.map(n => n.id);
  for (const id of ['a', 'b', 'c', 's']) assert.ok(back.includes(id), id);
});

test('writePlantUml keeps every value on its line and every id quoted when it must be: no directive injection (audit 3)', () => {
  const evil = 'x\n}\n!include /etc/passwd\r\nclass Z {\u2028!define A\u2029@enduml';
  // values that start a line of their own once written as a class body's member, enum literal, operation or attribute
  const leads = ['!include /etc/passwd', '@enduml', '}', '  !define X', '%getenv("HOME")', 'a %getenv("HOME")'];
  const cls = writePlantUml({ nodes: [{ id: 'A', type: 'uml.Class', props: { stereotypes: [evil] }, members: [
    { id: 'm', label: evil, props: { valueType: evil } },
    { id: 'o', type: 'uml.Operation', label: evil, props: { returnType: evil, parameters: [{ name: evil, valueType: evil }, null] } },
    ...leads.map((l, i) => ({ id: `a${i}`, label: l })), ...leads.map((l, i) => ({ id: `o${i}`, type: 'uml.Operation', label: l })),
  ] }, { id: 'B', type: 'uml.Enumeration', members: [{ id: 'l', type: 'uml.EnumerationLiteral', label: evil }, ...leads.map((l, i) => ({ id: `l${i}`, type: 'uml.EnumerationLiteral', label: l }))] }, { id: 'P', type: 'uml.Package', label: 'p' }],
  edges: [{ id: 'e', from: 'A', to: 'B', props: { ends: { from: { multiplicity: evil }, to: { multiplicity: '1"\n!include x' } } } }],
  views: [{ id: 'v\n!include /etc/hosts', diagram: 'uml.class', nodeIds: ['A', 'B', 'P'] }] });
  const comp = writePlantUml({ nodes: [{ id: 'my svc\n!include y', label: 'S' }, { id: 'db', label: 'D', type: 'uml.Interface' }], edges: [{ id: 'e', from: 'my svc\n!include y', to: 'db' }], views: [{ id: 'v', diagram: 'uml.component', nodeIds: ['my svc\n!include y', 'db'] }] });
  const sm = writePlantUml({ nodes: [{ id: 'S 1\n!include z', type: 'uml.State', props: { entry: 'go' } }, { id: 'c\n!x', type: 'uml.Pseudostate', props: { kind: 'choice\n!y' } }], edges: [{ from: 'S 1\n!include z', to: 'c\n!x' }], views: [{ id: 'v', diagram: 'uml.state-machine' }] });
  for (const out of [cls, comp, sm]) {
    const lines = out.split('\n');
    assert.match(lines[0], /^@startuml\b/);
    assert.deepEqual(lines.slice(-2), ['@enduml', '']);
    // only the first line and the last may start with "@"; no line starts with "!"; no builtin call; each block closes once
    for (const ln of lines.slice(1, -2)) assert.doesNotMatch(ln, /^\s*[!@]/, `a line that starts a directive:\n${out}`);
    assert.doesNotMatch(out, /%\w+\(/);
    assert.equal(lines.filter(l => /^\s*\}/.test(l)).length, lines.filter(l => /\{\s*$/.test(l)).length, out);
    assert.doesNotMatch(out, /[\r\u2028\u2029]/);
  }
  assert.match(cls, /^ {2}&#x21;include \/etc\/passwd$/m);
  assert.match(cls, /^ {2}&#x40;enduml$/m);
  assert.match(cls, /^ {2}&#x7D;$/m);
  assert.match(cls, /^ {4}&#x21;define X$/m);
  assert.match(cls, /^ {2}&#x25;getenv\('HOME'\)$/m);
  assert.match(cls, /^ {2}a &#x25;getenv\('HOME'\)$/m);
  assert.match(cls, /^ {2}&#x7D;\(\)$/m);
  assert.match(cls, /^@startuml v !include \/etc\/hosts$/m);
  assert.match(comp, /^component "S" as "my svc !include y"$/m);
  assert.match(comp, /^"my svc !include y" \.\.> db$/m);
  assert.match(sm, /^state "S 1 !include z" as "S 1 !include z"$/m);
});

test('writePlantUml writes a nested initial or final state\'s transitions inside its composite state (audit 18)', () => {
  const m = { nodes: [
    { id: 'i0', type: 'uml.Pseudostate', props: { kind: 'initial' } },
    { id: 'S', type: 'uml.State', label: 'Active' },
    { id: 'i1', type: 'uml.Pseudostate', parent: 'S', props: { kind: 'initial' } },
    { id: 'A', type: 'uml.State', parent: 'S' },
    { id: 'f1', type: 'uml.FinalState', parent: 'S' },
    { id: 'R', type: 'uml.State', members: [{ id: 'R.r1', type: 'uml.Region' }] },
    { id: 'i2', type: 'uml.Pseudostate', parent: 'R.r1', props: { kind: 'initial' } },
    { id: 'B', type: 'uml.State', parent: 'R.r1' },
    { id: 'f0', type: 'uml.FinalState' }],
  edges: [{ from: 'i0', to: 'S' }, { from: 'i1', to: 'A' }, { from: 'A', to: 'f1' }, { from: 'S', to: 'R' }, { from: 'i2', to: 'B' }, { from: 'R', to: 'f0' }],
  views: [{ id: 'v', diagram: 'uml.state-machine' }] };
  assert.equal(writePlantUml(m), [
    '@startuml v',
    'state "Active" as S {',
    '  state "A" as A',
    '  [*] --> A',
    '  A --> [*]',
    '}',
    'state "R" as R {',
    '  state "B" as B',
    '  [*] --> B',
    '}',
    '[*] --> S',
    'S --> R',
    'R --> [*]',
    '@enduml',
    '',
  ].join('\n'));
});

test('exportSqlDdl writes only allowlisted actions, index methods and column types (audit 4)', () => {
  const m = { nodes: [
    { id: 'u', type: 'er.Entity', label: 'users', members: [{ id: 'u.id', type: 'er.Column', label: 'id', props: { dataType: 'int', primaryKey: true } },
      { id: 'u.ix', type: 'data.Index', label: 'ix_u', props: { column: 'id', method: 'btree; DROP TABLE users' } },
      { id: 'u.ix2', type: 'data.Index', label: 'ix_u2', props: { column: 'id', method: 'GIN' } }] },
    { id: 'o', type: 'er.Entity', label: 'orders', members: [
      { id: 'o.id', type: 'er.Column', label: 'id', props: { dataType: 'int); DROP TABLE users; --', primaryKey: true } },
      { id: 'o.t', type: 'er.Column', label: 'total', props: { dataType: 'numeric(10, 2)' } },
      { id: 'o.n', type: 'er.Column', label: 'note', props: { dataType: 'varchar(max)' } },
      { id: 'o.g', type: 'er.Column', label: 'tags', props: { dataType: 'text[]' } },
      { id: 'o.z', type: 'er.Column', label: 'at', props: { dataType: 'timestamp with time zone' } }] }],
  edges: [{ id: 'e1', type: 'er.Relationship', from: 'u', to: 'o', props: { toColumn: 'buyer_id', onDelete: 'CASCADE; DROP TABLE x', onUpdate: 'set  null' } },
    { id: 'e2', type: 'er.Relationship', from: 'u', to: 'o', props: { toColumn: 'seller_id', onDelete: 'restrict' } }] };
  const ddl = exportSqlDdl(m, 'postgres');
  assert.doesNotMatch(ddl, /"id" int\);|DROP TABLE x|btree;/);
  assert.match(ddl, /"id" varchar\(255\) \/\* type not written: int\); DROP TABLE users; -- \*\/ NOT NULL/);
  assert.match(ddl, /"total" numeric\(10, 2\)/);
  assert.match(ddl, /"note" varchar\(max\)/);
  assert.match(ddl, /"tags" text\[\]/);
  assert.match(ddl, /"at" timestamp with time zone/);
  assert.match(ddl, /CREATE INDEX "ix_u" ON "users" \("id"\);/);
  assert.match(ddl, /CREATE INDEX "ix_u2" ON "users" USING gin \("id"\);/);
  assert.match(ddl, /FOREIGN KEY \("buyer_id"\) REFERENCES "users" \("id"\) ON UPDATE SET NULL;/);
  assert.match(ddl, /FOREIGN KEY \("seller_id"\) REFERENCES "users" \("id"\) ON DELETE RESTRICT;/);
  // a type comment cannot end itself early
  assert.match(exportSqlDdl({ nodes: [{ id: 't', label: 't', members: [{ id: 'c', label: 'c', props: { dataType: 'x */ DROP TABLE t; /*' } }] }] }), /\/\* type not written: x \* \/ DROP TABLE t; \/ \* \*\//);
});

test('exportSqlDdl names each edge foreign key for its column and adds the column it lacks (audit 12)', () => {
  const m = { nodes: [
    { id: 'u', type: 'er.Entity', label: 'users', members: [{ id: 'u.id', type: 'er.Column', label: 'id', props: { dataType: 'bigserial', primaryKey: true } }] },
    { id: 'o', type: 'er.Entity', label: 'orders', members: [{ id: 'o.id', type: 'er.Column', label: 'id', props: { dataType: 'int', primaryKey: true } }] },
    { id: 'x', type: 'er.Entity', label: 'empty' }],
  edges: [{ id: 'e1', type: 'er.Relationship', from: 'u', to: 'o', props: { toColumn: 'buyer_id' } }, { id: 'e2', type: 'er.Relationship', from: 'u', to: 'o', props: { toColumn: 'seller_id' } },
    { id: 'e3', type: 'er.Relationship', from: 'u', to: 'x' }] };
  const ddl = exportSqlDdl(m, 'postgres');
  const names = [...ddl.matchAll(/ADD CONSTRAINT "([^"]+)"/g)].map(x => x[1]);
  assert.deepEqual(names, ['fk_orders_users_buyer_id', 'fk_orders_users_seller_id', 'fk_empty_users_users_id']);
  assert.equal(new Set(names).size, names.length);
  assert.match(ddl, /CREATE TABLE "orders" \(\n {2}"id" int NOT NULL,\n {2}"buyer_id" bigint,\n {2}"seller_id" bigint,\n {2}PRIMARY KEY \("id"\)\n\);/);
  assert.match(ddl, /CREATE TABLE "empty" \(\n {2}"id" bigint PRIMARY KEY,\n {2}"users_id" bigint\n\);/);
  // a column the table already has is not added again
  const has = exportSqlDdl({ nodes: [m.nodes[0], { id: 'o', label: 'orders', members: [{ id: 'o.b', label: 'buyer_id', props: { dataType: 'int' } }] }], edges: [m.edges[0]] }, 'mysql');
  assert.equal((has.match(/`buyer_id`/g) || []).length, 2);
});

test('XML readers skip a close tag no open element names without scanning the stack (audit 5)', () => {
  const k = 60000, x = '<a>'.repeat(k) + '</b>'.repeat(k) + '</a>'.repeat(k);
  for (const read of [readDrawio, readXmi, readArchimateXml]) assert.ok(read(x).report.length >= 1, read.name);
  // close tags still close the element they name, and those above it
  const doc = drawioDoc('<mxCell id="a" value="A" vertex="1" parent="1"><mxGeometry width="80" height="40" as="geometry"><foo></mxGeometry></mxCell></bar><mxCell id="b" value="B" vertex="1" parent="1"/>');
  assert.deepEqual(readDrawio(doc).model.nodes.map(n => n.id), ['a', 'b']);
});

test('readers place slots and suffix ids exactly as a row-by-row probe would (audit 6)', () => {
  // a reference: the first free row at or below the asked one, ids suffixed from -2 up
  const reference = els => {
    const used = new Set(), occ = new Set(), ids = new Map(), layout = {};
    const uniq = b => { if (!used.has(b)) { used.add(b); return b; } let k = 2; while (used.has(`${b}-${k}`)) k++; used.add(`${b}-${k}`); return `${b}-${k}`; };
    for (const el of els) ids.set(el.id, uniq(el.id)); // as the reader keys them: by the id read, the last one given wins
    for (const el of els) { const id = ids.get(el.id), col = Math.max(0, Math.round(el.x / 220)); let row = Math.max(0, Math.round(el.y / 120)); while (occ.has(`${col},${row}`)) row++; occ.add(`${col},${row}`); layout[id] = [col, row]; }
    return layout;
  };
  let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let t = 0; t < 40; t++) {
    const els = Array.from({ length: 5 + Math.floor(rnd() * 80) }, (_, i) => ({ id: ['a', 'a-2', 'b', 'a-3', `n${i}`][Math.floor(rnd() * 5)], type: 'rectangle', x: Math.floor(rnd() * 3) * 220, y: Math.floor(rnd() * 8) * 120 }));
    const got = readExcalidraw({ elements: els }).model.views[0].layout;
    assert.deepEqual({ ...got }, reference(els), `case ${t}`);
  }
  // many shapes on one spot, many under one id: each one probe away from its row, each suffix one try away
  const n = 20000, got = readExcalidraw({ elements: Array.from({ length: n }, (_, i) => ({ id: i % 2 ? 'r' : `s${i}`, type: 'rectangle', x: 0, y: 0 })) }).model;
  assert.equal(got.nodes.length, n);
  assert.deepEqual(got.views[0].layout['r-10000'], [0, n - 1]);
  assert.deepEqual(got.views[0].layout[`s${n - 2}`], [0, n - 2]);
  const dw = readDrawio(drawioDoc(Array.from({ length: 3000 }, (_, i) => `<mxCell id="c${i}" value="c" vertex="1" parent="1"><mxGeometry width="80" height="40" as="geometry"/></mxCell>`).join('')));
  assert.equal(dw.model.nodes.length, 3000);
  assert.deepEqual(dw.model.views[0].layout.c2999, [0, 2999]);
});

test('readExcalidraw reads plausible JSON it cannot fully use instead of throwing (audit 7)', () => {
  const a = readExcalidraw(JSON.stringify({ elements: [{ id: 'r', type: 'rectangle', customData: { umlimator: { label: 42 } } }] }));
  assert.equal(a.model.nodes[0].label, '42');
  const b = readExcalidraw(JSON.stringify({ elements: [{ id: 'r', type: 'rectangle' }, { id: 's', type: 'rectangle' }, { id: 'a', type: 'arrow', startBinding: { elementId: 'r' }, endBinding: { elementId: 's' }, points: [null, [1, 2], 'x'] }] }));
  assert.deepEqual(b.model.edges[0].ext.excalidraw.points, [[1, 2]]);
  const c = readExcalidraw({ elements: [{ id: 'r', type: 'rectangle', frameId: 'f' }, { type: 'frame', id: 'f', name: { toString: null } }] });
  assert.equal(c.model.views[0].containers[0].label, 'f');
  const d = readExcalidraw({ elements: [{ id: { toString: null }, type: 'text', text: { toString: null } }, { id: 'x', type: 'arrow', startBinding: { elementId: 'r' } }] });
  assert.equal(d.model.nodes.length, 1);
  // a value that throws while read: nothing read, and the report says so
  const e = readExcalidraw({ elements: [{ id: 'r', type: 'rectangle', get x() { throw new Error('boom'); } }] });
  assert.deepEqual(e.model.nodes, []);
  assert.match(e.report.at(-1).message, /failed to read Excalidraw JSON \(boom\)/);
});

test('readDrawio decodes a label once, strips markup only for html=1, and decodes &nbsp; (audit 8)', () => {
  const doc = drawioDoc([
    '<mxCell id="a" value="List&lt;String&gt;" vertex="1" parent="1"><mxGeometry width="80" height="40" as="geometry"/></mxCell>',
    '<mxCell id="b" value="Tom &amp;amp; Jerry" vertex="1" parent="1"><mxGeometry x="200" width="80" height="40" as="geometry"/></mxCell>',
    '<mxCell id="c" value="Order&amp;nbsp;Service&lt;br&gt;&lt;b&gt;two&lt;/b&gt; &amp;lt;3" style="html=1;" vertex="1" parent="1"><mxGeometry x="400" width="80" height="40" as="geometry"/></mxCell>',
    '<mxCell id="d" value="a&lt;br&gt;b" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="600" width="80" height="40" as="geometry"/></mxCell>',
  ].join(''));
  assert.deepEqual(readDrawio(doc).model.nodes.map(n => n.label), ['List<String>', 'Tom &amp; Jerry', 'Order\u00a0Service\ntwo <3', 'a<br>b']);
});

test('writeDrawio and readDrawio round-trip a label with markup characters and line breaks (audit 9)', () => {
  const labels = ['List<String>\nline2', 'a & b "quoted"', '<b>not bold</b>', 'x&amp;y'];
  const m = { nodes: labels.map((label, i) => ({ id: `n${i}`, label })).concat([{ id: 'p', label: 'plain\nline', ext: { drawio: { x: 0, y: 0, style: 'rounded=1;' } } }]),
    edges: [{ id: 'e', from: 'n0', to: 'n1', label: 'calls<T>\nretry' }], views: [{ id: 'v', nodeIds: ['n0', 'n1', 'n2', 'n3', 'p'], containers: [{ id: 'box', label: 'Box <1>\nsub', nodeIds: ['n3'] }] }] };
  const out = writeDrawio(m);
  assert.match(out, /value="plain&#10;line" style="rounded=1;"/);
  const back = readDrawio(out).model;
  assert.deepEqual(back.nodes.map(n => n.label), [...labels, 'plain\nline']);
  assert.equal(back.edges[0].label, 'calls<T>\nretry');
  assert.equal(back.views[0].containers[0].label, 'Box <1>\nsub');
});

test('readDrawio cuts a parent cycle instead of dropping the file (audit 10)', () => {
  const doc = drawioDoc([
    '<mxCell id="a" value="A" vertex="1" parent="b"><mxGeometry x="10" y="10" width="80" height="40" as="geometry"/></mxCell>',
    '<mxCell id="b" value="B" vertex="1" parent="a"><mxGeometry x="5" y="5" width="300" height="200" as="geometry"/></mxCell>',
    '<mxCell id="c" value="C" vertex="1" parent="1"><mxGeometry x="400" y="0" width="80" height="40" as="geometry"/></mxCell>',
  ].join(''));
  const r = readDrawio(doc);
  assert.deepEqual(r.model.views[0].ext.drawio.pins.c, { x: 400, y: 0, w: 80, h: 40 });
  assert.ok(r.model.views[0].ext.drawio.pins.a && r.model.views[0].ext.drawio.pins.b);
  assert.ok(r.report.some(x => /parent chain loops/.test(x.message)), JSON.stringify(r.report));
  assert.ok(!r.report.some(x => /failed to parse/.test(x.message)));
  // a deep chain is read without recursion
  const depth = 20000, deep = drawioDoc(Array.from({ length: depth }, (_, i) => `<mxCell id="v${i}" value="v" vertex="1" parent="${i ? `v${i - 1}` : '1'}"><mxGeometry x="1" y="2" width="80" height="40" as="geometry"/></mxCell>`).join(''));
  const pins = readDrawio(deep).model.views[0].ext.drawio.pins;
  assert.deepEqual([pins[`v${depth - 1}`].x, pins[`v${depth - 1}`].y], [depth, 2 * depth]);
});

test('writeDrawio places a nested box the same whichever of it and its parent the view lists first (audit 11)', () => {
  const pins = { inner: { x: 500, y: 500, w: 100, h: 100 }, outer: { x: 400, y: 400, w: 400, h: 400 }, a: { x: 520, y: 540, w: 50, h: 30 } };
  const inner = { id: 'inner', parent: 'outer', nodeIds: ['a'] }, outer = { id: 'outer', nodeIds: [] };
  const read = order => readDrawio(writeDrawio({ nodes: [{ id: 'a' }], views: [{ id: 'v', nodeIds: ['a'], containers: order, ext: { drawio: { pins } } }] })).model.views[0].ext.drawio.pins;
  const a = read([outer, inner]), b = read([inner, outer]);
  for (const id of ['inner', 'outer', 'a']) { assert.deepEqual(a[id], pins[id], id); assert.deepEqual(b[id], pins[id], id); }
});

test('readDrawio reads kinds from whole words: "Feedback" is no database, "Business" no queue (audit 15)', () => {
  const cell = (id, v, x) => `<mxCell id="${id}" value="${v}" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="${x}" width="80" height="40" as="geometry"/></mxCell>`;
  const r = readDrawio(drawioDoc([cell('a', 'Feedback', 0), cell('b', 'Business Rules', 200), cell('c', 'Orders DB', 400), cell('d', 'Event bus', 600), cell('e', 'PowerBus', 800), cell('f', 'PostgreSQL', 1000), cell('g', 'Ambush', 1200)].join('')));
  assert.deepEqual(r.model.nodes.map(n => n.kind), ['backend', 'backend', 'database', 'queue', 'queue', 'database', 'backend']);
});

test('svgOf (src) draws the same bytes on every call, with marker ids that resolve (audit 16)', async () => {
  const { svgOf } = await import('../src/draw/svg.js');
  const { mapContext } = await import('../src/map/context.js');
  const m = { nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c', style: 'dashed' }], views: [{ id: 'v', nodeIds: ['a', 'b', 'c'] }, { id: 'w', nodeIds: ['a', 'b'] }] };
  const draw = vid => mapContext(m).buildView(vid).markup;
  const v1 = draw('v'), w1 = draw('w'), v2 = draw('v');
  assert.equal(v1, v2);
  assert.doesNotMatch(v1, /\u0001/);
  const ids = s => new Set([...s.matchAll(/<marker id="(g\d+)-/g)].map(x => x[1]));
  assert.equal(ids(v1).size, 1);
  assert.notDeepEqual([...ids(v1)], [...ids(w1)]);
  for (const [, ref] of v1.matchAll(/url\(#([^)]+)\)/g)) assert.ok(v1.includes(`id="${ref}"`), `url(#${ref}) resolves`);
  const geo = { nodes: [], edges: [], groups: [], bounds: { x: 0, y: 0, w: 10, h: 10 } };
  assert.equal(svgOf(geo), svgOf(geo));
});

test('history() keeps the default cap of 100 when the limit is not a usable number, and Infinity keeps every step (audit 19)', () => {
  const inf = history(0, Infinity); for (let i = 1; i <= 150; i++) inf.push(i);
  let k = 0; while (inf.canUndo) { inf.undo(); k++; }
  assert.equal(k, 150);
  for (const limit of [NaN, undefined, null, '5', -1]) {
    const h = history(0, limit);
    for (let i = 1; i <= 150; i++) h.push(i);
    let n = 0; while (h.canUndo) { h.undo(); n++; }
    assert.equal(n, 100, String(limit));
  }
  const h = history(0, 3); for (let i = 1; i <= 10; i++) h.push(i);
  let n = 0; while (h.canUndo) { h.undo(); n++; }
  assert.equal(n, 3);
  const z = history(0, 0); z.push(1); assert.equal(z.canUndo, false);
});

test('writeArchimateXml writes whole-number geometry and NCName identifiers, the same at every reference (audit 17)', () => {
  const m = { nodes: [{ id: 'svc 1', label: 'S', type: 'ea.ApplicationComponent' }, { id: '2db', label: 'D', type: 'ea.DataObject', parent: 'svc 1' }, { id: 'ok', label: 'O', type: 'ea.Node' }, { id: 'id-svc_1', label: 'clash', type: 'ea.Node' }],
    edges: [{ id: 'e:1', from: 'svc 1', to: '2db', type: 'ea.Access' }, { id: 'e2', from: 'ok', to: 'svc 1' }],
    views: [{ id: 'view 1', diagram: 'ea.archimate', nodeIds: ['svc 1', '2db', 'ok', 'id-svc_1'], ext: { archimate: { pins: { 'svc 1': { x: '12.6', y: 'x"', w: 200, h: '64' }, ok: { x: 5, y: 6 } } } } }] };
  const out = writeArchimateXml(m, 'view 1');
  assert.doesNotMatch(out, /NaN/);
  assert.ok(wellFormedTags(out), out);
  for (const [, attr, v] of out.matchAll(/\b(identifier|identifierRef|elementRef|relationshipRef|source|target)="([^"]*)"/g)) assert.match(v, /^[A-Za-z_][\w.-]*$/, `${attr}=${v}`);
  for (const [, v] of out.matchAll(/\b[xywh]="([^"]*)"/g)) assert.match(v, /^-?\d+$/);
  assert.match(out, /elementRef="id-svc_1-2" xsi:type="Element" x="13" y="0" w="200" h="64"/);
  // every reference names an identifier the file defines
  const defined = new Set([...out.matchAll(/\bidentifier="([^"]*)"/g)].map(x => x[1]));
  for (const [, v] of out.matchAll(/\b(?:identifierRef|elementRef|relationshipRef|source|target)="([^"]*)"/g)) assert.ok(defined.has(v), v);
  const back = readArchimateXml(out).model;
  assert.equal(back.nodes.length, 4);
  assert.equal(back.edges.length, 2);
});
