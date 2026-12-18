// Round 6 of the audit fix loop: line separators in Mermaid notes, hints and titles, BigQuery's type mapping, SQL names
// that read as one once written, XMI property types, and fixed identifiers in the ArchiMate and Draw.io writers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { exportSqlDdl } from '../src/writers/sql-ddl.js';
import { readXmi } from '../src/readers/xmi.js';
import { writeArchimateXml } from '../src/writers/archimate.js';
import { writeDrawio } from '../src/writers/drawio.js';
import { readMermaidFlowchart, writeMermaidFlowchart } from '../src/readers/mermaid-flowchart.js';
import { writeMermaidClass } from '../src/readers/mermaid-class.js';
import { writeMermaidState } from '../src/readers/mermaid-state.js';
import { writeMermaidSequence } from '../src/readers/mermaid-sequence.js';
import { readMermaidMindmap, writeMermaidMindmap } from '../src/readers/mermaid-mindmap.js';
import { writeMermaidRequirement } from '../src/readers/mermaid-requirement.js';
import { readMermaidEr, writeMermaidEr } from '../src/readers/mermaid-er.js';

const WRITERS = { class: writeMermaidClass, er: writeMermaidEr, flowchart: writeMermaidFlowchart, mindmap: writeMermaidMindmap,
  requirement: writeMermaidRequirement, sequence: writeMermaidSequence, state: writeMermaidState };
const FIXTURES = ['uml-class.json', 'mcp-class.json', 'returns-flowchart.json', 'order-states.json', 'sysml-requirement.json', 'mcp-sequence.json']
  .map(f => JSON.parse(fs.readFileSync(new URL(`fixtures/${f}`, import.meta.url), 'utf8')));
const ER = 'erDiagram\n  %% id: shop\n  CUSTOMER ||--o{ ORDER : places\n  CUSTOMER {\n    string name PK "the name"\n    int age\n  }\n  ORDER {\n    int id PK\n  }\n';
const MINDMAP = 'mindmap\n  %% id: plan\n  root((Plan))\n    A[First]\n      ::icon(fa fa-book)\n    B(Second)\n';
const KEEP = new Set(['diagram', 'type', 'direction', 'kind', 'shape', 'side', 'sort']);
// every string of a model, other than its kinds and directions, with p after it
const inject = (x, p, k = '') => (Array.isArray(x) ? x.map(v => inject(v, p, k))
  : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([kk, v]) => [kk, inject(v, p, kk)]))
  : typeof x === 'string' && !KEEP.has(k) ? x + p : x);
// each Mermaid writer's text for every model (one of each kind), with p after each of its strings, for no view and each view
function* everyOutput(p) {
  const models = [...FIXTURES, readMermaidEr(ER).model, readMermaidMindmap(MINDMAP).model];
  for (const [i, base] of models.entries()) {
    const m = inject(base, p);
    for (const [k, w] of Object.entries(WRITERS)) {
      for (const v of [undefined, ...(Array.isArray(m.views) ? m.views.map(x => x.id) : [])]) yield [`${k} model ${i} ${v}`, w(structuredClone(m), v)];
    }
  }
}

// ---- 1: U+2028, U+2029, NEL, VT and FF in Mermaid output

test('mermaid writers: a directive after a line or paragraph separator, NEL, VT or FF never reaches the output', () => {
  for (const p of ['\u2028%%{init}%%', '\u2029%%{x}%%', '\u0085%%{x}%%', '\v%%{x}%%', '\f%%{y}%%', '\u2028\r%%{init}%%']) {
    for (const [where, out] of everyOutput(p)) {
      assert.ok(!out.includes('%%{'), `${JSON.stringify(p)} ${where}\n${out}`);
      assert.doesNotMatch(out, /[\u0085\v\f]/, `${JSON.stringify(p)} ${where}`);
      for (const l of out.split('\n')) if (/^\s*%%/.test(l)) assert.doesNotMatch(l, /[\r\u2028\u2029\u0085\v\f]/, `${JSON.stringify(p)} ${where}: ${JSON.stringify(l)}`);
    }
  }
});

test('mermaid writers: no "%%" follows a line or paragraph separator, where Mermaid\'s comment cleanup would start a line', () => {
  for (const p of ['\u2028%% z', '\u2029 %%x', '\u2028\t%%']) {
    for (const [where, out] of everyOutput(p)) assert.doesNotMatch(out, /[\u2028\u2029]\s*%%/, `${JSON.stringify(p)} ${where}`);
  }
});

test('mermaid writers: a front matter title writes U+2028, U+2029 and NEL as \\u escapes', () => {
  const m = { nodes: [{ id: 'n', label: 'x', type: 'flow.Process' }], edges: [],
    views: [{ id: 'flowchart', diagram: 'flowchart', title: 'a\u2028b\u2029c\u0085d', nodeIds: ['n'] }] };
  const out = writeMermaidFlowchart(m);
  assert.match(out, /^title: "a\\u2028b\\u2029c\\u0085d"$/m, out);
  assert.doesNotMatch(out, /[\u2028\u2029\u0085]/);
  assert.deepEqual(readMermaidFlowchart(out).report, []);
});

test('mermaid writers: a hint value holding VT, FF or NEL is named in a note, a hint with U+2028 alone is kept', () => {
  const m = id => ({ nodes: [{ id: 'n', label: 'x', type: 'flow.Process' }], edges: [], views: [{ id, diagram: 'flowchart', nodeIds: ['n'] }] });
  for (const c of ['\v', '\f', '\u0085']) {
    const out = writeMermaidFlowchart(m(`v${c}1`));
    assert.doesNotMatch(out, /%% id:/, JSON.stringify(out));
    assert.match(out, /%% not written: v 1/, JSON.stringify(out));
  }
  assert.equal(readMermaidFlowchart(writeMermaidFlowchart(m('v\u20281'))).model.views[0].id, 'v\u20281');
});

// ---- 2, 3 and 7: BigQuery types

const sqlCol = (ty, d) => exportSqlDdl({ nodes: [{ id: 't', type: 'data.Table', members: [{ id: 'c', type: 'data.Column', props: { dataType: ty } }] }] }, d);
const bq = ty => sqlCol(ty, 'bigquery').match(/`c` (.*?)(?: NOT NULL)?$/m)[1];

test('sql ddl bigquery: arrays are ARRAY<...> of the mapped element; an array of arrays is not written', () => {
  for (const [ty, want] of [['integer[]', 'ARRAY<INT64>'], ['text[]', 'ARRAY<STRING>'], ['int[3]', 'ARRAY<INT64>'], ['varchar(20)[]', 'ARRAY<STRING>'],
    ['integer array', 'ARRAY<INT64>'], ['integer ARRAY[4]', 'ARRAY<INT64>'], ['timestamp with time zone[]', 'ARRAY<TIMESTAMP>'],
    ['ARRAY<integer>', 'ARRAY<INT64>'], ['array<struct<a:int>>', 'ARRAY<STRUCT<a INT64>>'], ['struct<a:int,b:text>', 'STRUCT<a INT64, b STRING>'],
    ['STRUCT<x ARRAY<varchar(3)>>', 'STRUCT<x ARRAY<STRING>>'], ['ARRAY<STRUCT<a INT64, b STRING>>', 'ARRAY<STRUCT<a INT64, b STRING>>'], ['RANGE<DATE>', 'RANGE<DATE>']])
    assert.equal(bq(ty), want, ty);
  for (const ty of ['integer[][]', 'ARRAY<ARRAY<INT64>>', 'ARRAY<text[]>', 'int[] array', 'MAP<STRING, INT>', 'STRUCT<a money>', 'RANGE<INT64>'])
    assert.equal(bq(ty), `STRING /* type not written: ${ty} */`, ty);
});

test('sql ddl bigquery: text, uuid, binary, time zone and Oracle types map to BigQuery\'s; enum and set are STRING; others are not written', () => {
  const want = { tinytext: 'STRING', mediumtext: 'STRING', longtext: 'STRING', citext: 'STRING', ntext: 'STRING', uuid: 'STRING', 'text[]': 'ARRAY<STRING>',
    timestamptz: 'TIMESTAMP', 'timestamp with time zone': 'TIMESTAMP', 'timestamp(6)': 'TIMESTAMP', 'timestamp(3) with time zone': 'TIMESTAMP',
    bytea: 'BYTES', blob: 'BYTES', tinyblob: 'BYTES', mediumblob: 'BYTES', longblob: 'BYTES', 'binary(16)': 'BYTES', 'varbinary(255)': 'BYTES',
    clob: 'STRING', nclob: 'STRING', 'varchar2(100)': 'STRING', 'varchar2(100 char)': 'STRING', 'nvarchar2(50)': 'STRING',
    "enum('a','b')": 'STRING', "set('x y','z')": 'STRING', 'datetime(6)': 'DATETIME', 'STRING(10)': 'STRING(10)', 'BYTES(16)': 'BYTES(16)' };
  for (const [ty, w] of Object.entries(want)) assert.equal(bq(ty), w, ty);
  for (const ty of ['point', 'money', 'inet', 'public.mytype', 'geometry(Point, 4326)', 'time with time zone', 'LowCardinality(String)'])
    assert.equal(bq(ty), `STRING /* type not written: ${ty} */`, ty);
  // literals are never upper-cased
  assert.doesNotMatch(exportSqlDdl({ nodes: [{ id: 't', members: [{ id: 'c', props: { dataType: "enum('a','b')" } }] }] }, 'bigquery'), /'A'/);
});

// ---- 8: names that read as one once written

const names = (out, re) => [...out.matchAll(re)].map(x => x[1]);

test('sql ddl: two tables of one written name take distinct names, the same in CREATE, ALTER, REFERENCES and INDEX', () => {
  const m = { nodes: [
    { id: 'a', label: 'users', members: [{ id: 'a.id', label: 'id', props: { dataType: 'int', primaryKey: true } }] },
    { id: 'b', label: 'users', members: [{ id: 'b.id', label: 'id', props: { dataType: 'int', unique: true, references: 'a.id' } }, { id: 'b.ix', type: 'data.Index', label: 'ix', props: { column: 'id' } }] },
    { id: 'c', label: 'us\u0000ers', members: [{ id: 'c.id', label: 'id', props: { dataType: 'int' } }] },
  ], edges: [{ from: 'b', to: 'a', props: { toColumn: 'owner' } }] };
  const out = exportSqlDdl(m, 'postgres');
  assert.deepEqual(names(out, /CREATE TABLE "([^"]+)"/g), ['users', 'users_2', 'users_3']);
  assert.match(out, /ALTER TABLE "users_2" ADD CONSTRAINT "fk_users_2_id" FOREIGN KEY \("id"\) REFERENCES "users" \("id"\);/);
  assert.match(out, /INDEX "ix" ON "users_2" \("id"\)/);
  assert.match(out, /ALTER TABLE "users" ADD CONSTRAINT "fk_users_users_2_owner" FOREIGN KEY \("owner"\) REFERENCES "users_2" \("id"\)/);
});

test('sql ddl: two columns of one written name take distinct names in every dialect, also in PRIMARY KEY, REFERENCES and INDEX', () => {
  const m = (a, b) => ({ nodes: [
    { id: 't', label: 't', members: [{ id: 'c1', label: a, props: { dataType: 'int', primaryKey: true } }, { id: 'c2', label: b, props: { dataType: 'int', primaryKey: true } },
      { id: 'ix', type: 'data.Index', label: 'ix', props: { columns: [a, b] } }] },
    { id: 'u', label: 'u', members: [{ id: 'u1', label: 'x', props: { dataType: 'int', references: 'c2' } }] },
  ] });
  const q = { postgres: ['"', '"'], oracle: ['"', '"'], snowflake: ['"', '"'], mysql: ['`', '`'], bigquery: ['`', '`'], sqlserver: ['[', ']'] };
  const cases = [['postgres', 'a', 'a\u0007', 'a', 'a_2'], ['oracle', 'ab', 'a"b', 'ab', 'ab_2'], ['mysql', 'Id', 'id', 'Id', 'id_2'],
    ['sqlserver', 'Id', 'ID', 'Id', 'ID_2'], ['bigquery', 'Id', 'id', 'Id', 'id_2'], ['snowflake', 'a', 'a\u200b', 'a', 'a_2']];
  for (const [d, a, b, wa, wb] of cases) {
    const out = exportSqlDdl(m(a, b), d), [o, c] = q[d], Q = s => `${o}${s}${c}`;
    assert.ok(out.includes(`  ${Q(wa)} `) && out.includes(`  ${Q(wb)} `), `${d}\n${out}`);
    assert.ok(out.includes(`PRIMARY KEY (${Q(wa)}, ${Q(wb)})`), `${d}\n${out}`);
    assert.ok(out.includes(`REFERENCES ${Q('t')} (${Q(wb)})`), `${d}\n${out}`);
    // BigQuery has no CREATE INDEX: a comment stands in for it (audit R16)
    if (d !== 'bigquery') assert.ok(out.includes(`(${Q(wa)}, ${Q(wb)});`), `${d}\n${out}`);
  }
  // names that differ only in case stay as they are where the dialect tells them apart
  assert.match(exportSqlDdl(m('Id', 'id'), 'postgres'), /"Id" int NOT NULL,\n {2}"id" int NOT NULL/);
});

test('sql ddl: a key column an edge adds never takes the written name of a column the table has', () => {
  const m = { nodes: [
    { id: 'p', label: 'p', members: [{ id: 'p.id', label: 'id', props: { dataType: 'int', primaryKey: true } }] },
    { id: 'k', label: 'k', members: [{ id: 'k.a', label: 'P_ID', props: { dataType: 'int' } }] },
  ], edges: [{ from: 'p', to: 'k' }] };
  // round 7: MySQL reads P_ID and p_id as one name, so the edge's key is the column the table has
  const out = exportSqlDdl(m, 'mysql');
  assert.doesNotMatch(out, /p_id_2/i, out);
  assert.match(out, /FOREIGN KEY \(`P_ID`\) REFERENCES `p` \(`id`\)/, out);
  // Postgres tells them apart: a new column
  assert.match(exportSqlDdl(m, 'postgres'), /"P_ID" int,\n {2}"p_id" int/);
});

// ---- 4 and 5: XMI property types

const XMI = body => `<?xml version="1.0"?><xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.omg.org/spec/UML/20131001"><uml:Model xmi:id="m" name="M">${body}</uml:Model></xmi:XMI>`;

test('xmi reader: a property typed by another file\'s href keeps that name, never a local element\'s whose id matches', () => {
  const x = XMI(`<packagedElement xmi:type="uml:Class" xmi:id="A" name="A">
    <ownedAttribute xmi:id="A.x" name="x"><type href="pathmap://UML_LIBRARIES/UMLPrimitiveTypes.library.uml#String"/></ownedAttribute>
    <ownedAttribute xmi:id="A.y" name="y"><type xmi:idref="C"/></ownedAttribute>
    <ownedAttribute xmi:id="A.z" name="z"><type href="#C"/></ownedAttribute></packagedElement>
    <packagedElement xmi:type="uml:Class" xmi:id="String" name="MyStr"/><packagedElement xmi:type="uml:Class" xmi:id="C" name="Cee"/>`);
  const ms = readXmi(x).model.nodes.find(n => n.label === 'A').members;
  assert.deepEqual(ms.map(m => m.props.valueType), ['String', 'Cee', 'Cee']);
});

test('xmi reader: a property type resolved to a name is never looked up again as an id', () => {
  const x = XMI(`<packagedElement xmi:type="uml:Class" xmi:id="C" name="D"/><packagedElement xmi:type="uml:Class" xmi:id="D" name="E"/>
    <packagedElement xmi:type="uml:Class" xmi:id="A" name="A"><ownedAttribute xmi:id="A.x" name="x" type="C"/></packagedElement>
    <packagedElement xmi:type="uml:Class" xmi:id="B" name="B"><ownedAttribute xmi:id="B.x" name="x" type="F"/></packagedElement>
    <packagedElement xmi:type="uml:Class" xmi:id="F" name="C"/>`);
  const nodes = readXmi(x).model.nodes;
  assert.equal(nodes.find(n => n.label === 'A').members[0].props.valueType, 'D');
  assert.equal(nodes.find(n => n.label === 'B').members[0].props.valueType, 'C'); // a later element: its name, once
});

// ---- 6: fixed identifiers

test('archimate writer: the stereotype property definition takes an identifier no element, relationship or view holds', () => {
  for (const clash of ['node', 'edge', 'view']) {
    const m = { nodes: [{ id: clash === 'node' ? 'prop-stereotype' : 'a', label: 'A', type: 'ea.ApplicationComponent', props: { stereotype: 's' } }, { id: 'b', label: 'B', type: 'ea.ApplicationComponent' }],
      edges: [{ id: clash === 'edge' ? 'prop-stereotype' : 'r', from: clash === 'node' ? 'prop-stereotype' : 'a', to: 'b', type: 'ea.Serving' }],
      views: [{ id: clash === 'view' ? 'prop-stereotype' : 'v', diagram: 'archimate', nodeIds: [clash === 'node' ? 'prop-stereotype' : 'a', 'b'] }] };
    const out = writeArchimateXml(m);
    const ids = names(out, /identifier="([^"]+)"/g);
    assert.equal(new Set(ids).size, ids.length, `${clash}\n${out}`);
    const def = /<propertyDefinition identifier="([^"]+)"/.exec(out)[1];
    assert.notEqual(def, 'prop-stereotype', clash);
    assert.deepEqual([...new Set(names(out, /propertyDefinitionRef="([^"]+)"/g))], [def], clash);
  }
});

test('drawio writer: each <diagram> id is written once, a made one never taking a view\'s own', () => {
  const m = { nodes: [{ id: 'n', label: 'n' }], edges: [], views: [{ id: 'diagram-2', nodeIds: ['n'] }, { nodeIds: ['n'] }, { nodeIds: ['n'] }, { id: 'diagram-2', nodeIds: ['n'] }] };
  const ids = names(writeDrawio(m), /<diagram id="([^"]+)"/g);
  assert.equal(ids.length, 4);
  assert.equal(new Set(ids).size, 4, ids.join(' '));
  assert.equal(ids[0], 'diagram-2');
});
