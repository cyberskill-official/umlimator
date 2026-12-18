// Round 4 of the audit fix loop: Mermaid hints that would hold a directive, a SQL type grammar and quoting, unique and
// resolvable ids in the Draw.io, ArchiMate and Excalidraw writers, C4 deployment in PlantUML, and XMI member types.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportSqlDdl } from '../src/writers/sql-ddl.js';
import { writePlantUml } from '../src/writers/plantuml.js';
import { writeXmi } from '../src/writers/xmi.js';
import { readXmi } from '../src/readers/xmi.js';
import { writeArchimateXml } from '../src/writers/archimate.js';
import { writeDrawio } from '../src/writers/drawio.js';
import { writeExcalidraw } from '../src/writers/excalidraw.js';
import { readMermaidFlowchart, writeMermaidFlowchart } from '../src/readers/mermaid-flowchart.js';
import { readMermaidClass, writeMermaidClass } from '../src/readers/mermaid-class.js';
import { readMermaidState, writeMermaidState } from '../src/readers/mermaid-state.js';
import { readMermaidSequence, writeMermaidSequence } from '../src/readers/mermaid-sequence.js';
import { readMermaidMindmap, writeMermaidMindmap } from '../src/readers/mermaid-mindmap.js';
import { readMermaidRequirement, writeMermaidRequirement } from '../src/readers/mermaid-requirement.js';
import { readMermaidEr, writeMermaidEr } from '../src/readers/mermaid-er.js';

const modelOf = x => x.model || x;
const dupes = ids => ids.filter((x, i) => ids.indexOf(x) !== i);

/* ---------- 1: a Mermaid hint never carries "%%{", and is never written mangled ---------- */
const MERMAID = [
  ['flowchart', writeMermaidFlowchart, readMermaidFlowchart, 'flow.Process', 'flow.Flow'],
  ['uml.class', writeMermaidClass, readMermaidClass, 'uml.Class', 'uml.Association'],
  ['uml.state-machine', writeMermaidState, readMermaidState, 'uml.State', 'uml.Transition'],
  ['uml.sequence', writeMermaidSequence, readMermaidSequence, 'uml.Lifeline', null],
  ['mindmap', writeMermaidMindmap, readMermaidMindmap, 'mindmap.Topic', null],
  ['sysml.requirement', writeMermaidRequirement, readMermaidRequirement, 'sysml.Requirement', 'sysml.Satisfy'],
  ['er', writeMermaidEr, readMermaidEr, 'er.Entity', 'er.Relationship'],
];
const D = 'a%%{init}%%b';

test('every Mermaid writer refuses an id holding "%%{" with a note, never writing it mangled (round 4, 1)', () => {
  for (const [diagram, write, read, type] of MERMAID) {
    const nodes = [{ id: D, type, label: 'L' }, { id: 'B', type, label: 'B', ...(diagram === 'mindmap' ? {} : {}) }];
    if (diagram === 'mindmap') nodes.reverse(); // B the root, so the refused topic is a child
    const m = { root: 'v', views: [{ id: 'v', diagram, nodeIds: nodes.map(n => n.id) }], nodes, edges: [] };
    const text = write(m, 'v');
    assert.doesNotMatch(text, /%%\{/, `${diagram}\n${text}`);
    assert.match(text, /%% not written: a#37;%\{init\}%%b/, `${diagram}: the id is named in a note\n${text}`);
    const back = modelOf(read(text));
    for (const n of back.nodes) assert.doesNotMatch(String(n.id), /#37;|%%\{/, `${diagram}: a mangled id read back\n${text}`);
    assert.ok(back.nodes.some(n => n.id === 'B'), `${diagram}\n${text}`);
  }
});

test('a Mermaid edge id or view id holding "%%{" is refused, not mangled; an ordinary id still round-trips (round 4, 1)', () => {
  for (const [diagram, write, read, type, etype] of MERMAID) {
    if (!etype) continue;
    const nodes = [{ id: 'A', type, label: 'A' }, { id: 'B', type, label: 'B' }];
    for (const eid of [D, 'plain-e']) {
      const m = { root: 'v', views: [{ id: 'v', diagram, nodeIds: ['A', 'B'] }], nodes, edges: [{ id: eid, type: etype, from: 'A', to: 'B', label: 'L' }] };
      const text = write(m, 'v');
      assert.doesNotMatch(text, /%%\{/, `${diagram}\n${text}`);
      const back = modelOf(read(text));
      for (const e of back.edges) assert.doesNotMatch(String(e.id), /#37;/, `${diagram}\n${text}`);
      if (eid === 'plain-e' && diagram !== 'uml.state-machine') assert.ok(back.edges.some(e => e.id === 'plain-e'), `${diagram}\n${text}`);
    }
  }
  for (const [diagram, write, read, type] of MERMAID) {
    const nodes = diagram === 'mindmap' ? [{ id: 'A', type, label: 'A' }] : [{ id: 'A', type, label: 'A' }, { id: 'B', type, label: 'B' }];
    const text = write({ root: D, views: [{ id: D, diagram, nodeIds: nodes.map(n => n.id) }], nodes, edges: [] }, D);
    assert.doesNotMatch(text, /%%\{/, `${diagram}\n${text}`);
    assert.doesNotMatch(String(modelOf(read(text)).root ?? ''), /#37;/, `${diagram}\n${text}`);
  }
});

test('no Mermaid writer output holds "%%{": hints, names, titles and the early notes (round 4, 1)', () => {
  const props = { dataType: D, valueType: D, references: D, reqId: D, text: D, kind: D, docRef: D, elementType: D, returnType: D };
  for (const [diagram, write, , type, etype] of MERMAID) {
    for (const where of ['vid', 'aid', 'eid', 'mid', 'mlabel', 'props', 'title']) {
      const A = { id: where === 'aid' ? D : 'A', type, label: 'A' };
      if (where === 'props') A.props = { ...props };
      if (diagram === 'uml.class' || diagram === 'er') {
        A.members = [{ id: where === 'mid' ? D : 'm', type: diagram === 'er' ? 'er.Column' : 'uml.Property', label: where === 'mlabel' ? D : 'm', props: where === 'props' ? { ...props } : { dataType: 'int' } }];
      }
      const B = { id: 'B', type, label: 'B', ...(diagram === 'mindmap' ? { parent: A.id } : {}) };
      const v = { id: where === 'vid' ? D : 'v', diagram, nodeIds: [A.id, 'B'], ...(where === 'title' ? { title: D } : {}) };
      const edges = etype ? [{ id: where === 'eid' ? D : 'e1', type: etype, from: A.id, to: 'B', label: 'L' }] : [];
      const text = write({ root: v.id, views: [v], nodes: [A, B], edges }, v.id);
      assert.doesNotMatch(text, /%%\{/, `${diagram} ${where}\n${text}`);
    }
    // a view the model does not have: the note names it with no directive
    const note = write({ views: [{ id: 'v', diagram, nodeIds: [] }], nodes: [] }, D);
    assert.doesNotMatch(note, /%%\{/, `${diagram}\n${note}`);
  }
});

test('a Mermaid title holding "%%{" is written as JSON with \\u0025 and reads back whole (round 4, 1)', () => {
  const T = 'T %%{init}%% x';
  for (const [diagram, write, read, type] of MERMAID) {
    const nodes = diagram === 'mindmap' ? [{ id: 'A', type, label: 'A' }] : [{ id: 'A', type, label: 'A' }, { id: 'B', type, label: 'B' }];
    const text = write({ title: T, root: 'v', views: [{ id: 'v', diagram, nodeIds: nodes.map(n => n.id) }], nodes, edges: [] }, 'v');
    assert.doesNotMatch(text, /%%\{/, `${diagram}\n${text}`);
    assert.equal(modelOf(read(text)).title, T, `${diagram}\n${text}`);
  }
});

/* ---------- 2, 3, 11, 12, 13: SQL DDL ---------- */
const col = (label, dataType) => ({ id: label, label, props: { dataType } });
const ddlOf = (cols, dialect = 'postgres', tlabel = 't') => exportSqlDdl({ nodes: [{ id: 't', label: tlabel, members: cols }] }, dialect);
const refusedType = (ty, d = 'postgres') => /"c" varchar\(255\) \/\* type not written: |`c` STRING \/\* type not written: /.test(ddlOf([col('c', ty)], d));

test('exportSqlDdl refuses a type over 1024 characters, and a 200 KB one, by its length alone (round 4, 2)', () => {
  const long = 'enum(' + Array(300).fill("'a'").join(',') + ')'; // valid by the grammar, 1203 characters
  assert.ok(long.length > 1024);
  assert.ok(refusedType(long), 'over the cap: not written');
  assert.ok(!refusedType('enum(' + Array(200).fill("'a'").join(',') + ')'), 'under the cap: written');
  assert.ok(refusedType('enum(x' + ' '.repeat(200000) + "x,'a')"));
  assert.ok(refusedType('enum(' + Array(50000).fill("'a'").join(',') + ')'));
});

test('exportSqlDdl reads a type by a grammar: column options after it are refused, real types kept (round 4, 11)', () => {
  const refused = ['int MASKING POLICY evil_policy', 'int SRID 4326', 'point SRID 4326 INVISIBLE', 'int INVISIBLE', 'int ENCRYPT', 'int SPARSE',
    'uniqueidentifier ROWGUIDCOL', 'varbinary(max) FILESTREAM', 'int with time zone zone', 'int unsigned evil', 'NOT', 'int TAG (a = 1)'];
  for (const ty of refused) assert.ok(refusedType(ty), JSON.stringify(ty));
  assert.ok(refusedType('int MASKING POLICY evil_policy', 'snowflake'));
  const kept = ['double precision', 'character varying(255)', 'character varying', 'timestamp with local time zone', 'int unsigned zerofill',
    'national character varying(10)', 'long raw', 'ARRAY<STRUCT<x INT64, y ARRAY<STRING>>>', 'struct<a:int,b:string>', 'public.my_type',
    "enum('a','b')", 'timestamp(3) with time zone', 'decimal(10,2) unsigned', 'geometry(Point, 4326)', 'STRUCT<a INT64, b STRING>',
    'numeric(10,2)[]', 'varchar2(100 char)', 'varchar(max)', 'map<string, list<int>>'];
  for (const ty of kept) assert.ok(ddlOf([col('c', ty)], 'mysql').includes(`\`c\` ${ty}\n`), JSON.stringify(ty));
});

test('exportSqlDdl writes a BigQuery table name with "." as "_", so it names no other dataset or project (round 4, 3)', () => {
  const m = { nodes: [{ id: 'u', label: 'proj.ds.users', members: [{ id: 'u.id', label: 'id', props: { dataType: 'int', primaryKey: true } }] },
    { id: 'o', label: 'other.orders', members: [{ id: 'o.uid', label: 'uid', props: { dataType: 'int', references: 'u.id' } }, { id: 'o.ix', type: 'data.Index', label: 'ix', props: { column: 'uid' } }] }],
  edges: [{ id: 'e', type: 'er.Relationship', from: 'u', to: 'o', props: { toColumn: 'uid2' } }] };
  const ddl = exportSqlDdl(m, 'bigquery');
  assert.match(ddl, /CREATE TABLE `proj_ds_users`/);
  assert.match(ddl, /CREATE TABLE `other_orders`/);
  assert.doesNotMatch(ddl.replace(/`[^`]*`\s*\(`?[^`]*`?\)/g, ''), /`[^`]*\.[^`]*`/, ddl);
  for (const t of ddl.matchAll(/(?:TABLE|REFERENCES|ON) `([^`]*)`/g)) assert.doesNotMatch(t[1], /\./, ddl);
  // other dialects keep the name as it is
  assert.match(exportSqlDdl(m, 'postgres'), /CREATE TABLE "proj\.ds\.users"/);
});

test('exportSqlDdl strips bidirectional, zero-width and BOM characters from names and comments (round 4, 12)', () => {
  const bad = '\u202Aa\u202B\u202C\u202D\u202Eb\u2066\u2067\u2068\u2069c\u200B\u200C\u200D\u200E\u200Fd\u2028\u2029\uFEFFe';
  const line = exportSqlDdl({ nodes: [{ id: 't', label: 't', members: [{ id: 'c', label: bad, props: { dataType: 'int' } }] }] }).split('\n')[3];
  assert.equal(line, '  "abcde" int');
  const c = /\/\* type not written: (.*) \*\//.exec(ddlOf([col('c', `int ${bad} x`)]));
  assert.ok(c);
  assert.doesNotMatch(c[1], /[\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/);
});

test('exportSqlDdl takes a double quote out of an Oracle name, which cannot hold one (round 4, 13)', () => {
  const ddl = exportSqlDdl({ nodes: [{ id: 't', label: 'a"b', members: [{ id: 'c', label: 'x" int, evil int, "y', props: { dataType: 'int' } }, { id: 'q', label: '"', props: { dataType: 'int' } }] }] }, 'oracle');
  assert.match(ddl, /CREATE TABLE "ab" \(/);
  assert.match(ddl, /^ {2}"x int, evil int, y" NUMBER\(10\)/m);
  assert.match(ddl, /^ {2}"col" NUMBER\(10\)/m);
  for (const l of ddl.split('\n')) assert.ok(((l.match(/"/g) || []).length) % 2 === 0, l);
});

/* ---------- 4, 5, 6: Draw.io ---------- */
function drawioCheck(x) {
  const cells = [...x.matchAll(/<mxCell id="([^"]*)"([^>]*)>/g)].map(a => ({ id: a[1], attrs: a[2] }));
  const ids = cells.map(c => c.id);
  const attr = (c, k) => (new RegExp(` ${k}="([^"]*)"`).exec(c.attrs) || [])[1];
  assert.deepEqual(dupes(ids), [], x);
  for (const c of cells) for (const k of ['parent', 'source', 'target']) { const r = attr(c, k); if (r !== undefined) assert.ok(ids.includes(r), `${k}=${r} names no cell\n${x}`); }
  const parent = new Map(cells.map(c => [c.id, attr(c, 'parent')]));
  for (const c of cells) { // every chain of parents ends at the root, with no loop
    const seen = new Set();
    for (let k = c.id; k !== undefined; k = parent.get(k)) { assert.ok(!seen.has(k), `a loop of parents at ${k}\n${x}`); seen.add(k); }
  }
  return { cells, attr };
}

test('writeDrawio draws a node, edge or box a view lists twice once (round 4, 6)', () => {
  const x1 = writeDrawio({ nodes: [{ id: 'a' }, { id: 'b' }], views: [{ id: 'v', nodeIds: ['a', 'a', 'b'] }] });
  assert.equal(drawioCheck(x1).cells.filter(c => / vertex="1"/.test(c.attrs)).length, 2);
  const x2 = writeDrawio({ nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ id: 'e', from: 'a', to: 'b' }], views: [{ id: 'v', nodeIds: ['a', 'b'], edges: ['e', 'e'] }] });
  assert.equal(drawioCheck(x2).cells.filter(c => / edge="1"/.test(c.attrs)).length, 1);
  const x3 = writeDrawio({ nodes: [{ id: 'a' }], views: [{ id: 'v', nodeIds: ['a'], containers: [{ id: 'c', nodeIds: ['a'] }, { id: 'c' }] }] });
  assert.equal((x3.match(/swimlane/g) || []).length, 1, x3);
  drawioCheck(x3);
});

test('writeDrawio keys cells by node, so ids {} and [] are two cells, and makes no id the model names (round 4, 4, 6)', () => {
  const x = writeDrawio({ nodes: [{ id: {}, label: 'one' }, { id: [], label: 'two' }] });
  const { cells } = drawioCheck(x);
  assert.equal(cells.filter(c => / vertex="1"/.test(c.attrs)).length, 2, x);
  assert.match(x, /value="one"/);
  assert.match(x, /value="two"/);
  // node a shares its id with a box, so takes a made id: never "a-2", which a hidden node has and an edge names
  const y = writeDrawio({ nodes: [{ id: 'a', label: 'A' }, { id: 'a-2', label: 'hidden' }, { id: 'x' }], edges: [{ id: 'e', from: 'x', to: 'a-2' }],
    views: [{ id: 'v', nodeIds: ['a', 'x'], edges: ['e'], containers: [{ id: 'a' }] }] });
  drawioCheck(y);
  assert.doesNotMatch(y, /<mxCell id="a-2"/, y);
  assert.doesNotMatch(y, /<mxCell id="e"/, 'an edge whose end is not drawn is not written\n' + y);
});

test('writeDrawio puts a self-parented node and a loop of boxes or nodes on the layer, not in a parent loop (round 4, 5)', () => {
  drawioCheck(writeDrawio({ nodes: [{ id: 'a', parent: 'a' }] }));
  assert.match(writeDrawio({ nodes: [{ id: 'a', parent: 'a' }] }), /<mxCell id="a"[^>]* parent="1"/);
  drawioCheck(writeDrawio({ nodes: [], views: [{ id: 'v', nodeIds: [], containers: [{ id: 'p', parent: 'q' }, { id: 'q', parent: 'p' }, { id: 's', parent: 's' }] }] }));
  drawioCheck(writeDrawio({ nodes: [{ id: 'a', parent: 'b' }, { id: 'b', parent: 'c' }, { id: 'c', parent: 'a' }, { id: 'd', parent: 'a' }] }));
});

/* ---------- 7, 8: ArchiMate ---------- */
function archiCheck(x) {
  const ids = [...x.matchAll(/ identifier="([^"]*)"/g)].map(a => a[1]);
  assert.deepEqual(dupes(ids), [], x);
  for (const r of x.matchAll(/ (source|target|elementRef|relationshipRef|identifierRef)="([^"]*)"/g)) assert.ok(ids.includes(r[2]), `${r[1]}=${r[2]} names nothing\n${x}`);
}

test('writeArchimateXml breaks a loop of view-node parents and draws every node, each once (round 4, 7)', () => {
  const m = { nodes: [{ id: 'a', type: 'ea.BusinessActor', label: 'a', parent: 'b' }, { id: 'b', type: 'ea.BusinessActor', label: 'b', parent: 'a' }, { id: 'c', type: 'ea.BusinessActor', label: 'c' }],
    edges: [{ id: 'r', from: 'a', to: 'c', type: 'ea.Association' }], views: [{ id: 'v', nodeIds: ['a', 'b', 'c', 'a'] }] };
  const x = writeArchimateXml(m);
  archiCheck(x);
  for (const id of ['a', 'b', 'c']) assert.equal((x.match(new RegExp(`elementRef="${id}"`, 'g')) || []).length, 1, x);
  assert.match(x, /<connection [^>]*relationshipRef="r"/);
  assert.match(x, /<organizations>/); // the loop is cut in the organization tree too, so both elements are in it
  for (const id of ['a', 'b', 'c']) assert.match(x, new RegExp(`identifierRef="${id}"`));
  archiCheck(writeArchimateXml({ nodes: [{ id: 'A', type: 'ea.BusinessActor', label: 'n' }], edges: [{ from: 'A', to: 'A', type: 'ea.Serving' }], views: [{ id: 'A', nodeIds: ['A', 'A'], edges: [] }] }));
  archiCheck(writeArchimateXml({ nodes: [{ id: 'A', type: 'ea.BusinessActor' }, { id: 'B', type: 'ea.BusinessActor' }], edges: [{ id: 'r', from: 'A', to: 'B' }], views: [{ id: 'v' }] }));
});

test('writeArchimateXml skips a relationship whose end is no element (round 4, 8)', () => {
  const x = writeArchimateXml({ nodes: [{ id: 'a', type: 'ea.BusinessActor', label: 'a' }], edges: [{ id: 'r', from: 'a', to: 'ghost', type: 'ea.Serving' }, { id: 's', from: 'a', to: 'a', type: 'ea.Serving' }] });
  archiCheck(x);
  assert.doesNotMatch(x, /identifier="r"/);
  assert.match(x, /<relationship identifier="s"/);
});

/* ---------- 9: Excalidraw ---------- */
test('writeExcalidraw gives every element its own id and every reference names the element as written (round 4, 9)', () => {
  const out = JSON.parse(writeExcalidraw({ nodes: [{ id: 'a', label: 'A' }, { id: 'a__text', label: 'T' }, { id: 'edge-1', label: 'E' }, { id: 'c', label: 'C' }, { id: {}, label: 'O1' }, { id: [], label: 'O2' }],
    edges: [{ from: 'a', to: 'c', label: 'x' }, { id: 'c', from: 'c', to: 'a' }], views: [{ id: 'v', nodeIds: ['a', 'a__text', 'edge-1', 'c', 'a'], containers: [{ id: 'a', nodeIds: ['c'] }, { id: 'a' }] }] }));
  const els = out.elements, ids = els.map(e => e.id), byId = new Map(els.map(e => [e.id, e]));
  assert.deepEqual(dupes(ids), [], JSON.stringify(ids));
  for (const e of els) {
    if (e.containerId != null) assert.ok(byId.has(e.containerId), `containerId ${e.containerId}`);
    if (e.frameId != null) assert.equal(byId.get(e.frameId)?.type, 'frame', `frameId ${e.frameId}`);
    for (const b of e.boundElements || []) {
      assert.ok(byId.has(b.id), `bound ${b.id}`);
      const other = byId.get(b.id);
      assert.ok(other.containerId === e.id || other.startBinding?.elementId === e.id || other.endBinding?.elementId === e.id, `${b.id} is bound to ${e.id} but names it not`);
    }
    for (const k of ['startBinding', 'endBinding']) if (e[k]) assert.ok(byId.has(e[k].elementId), `${k} ${e[k].elementId}`);
  }
  // each node's text sits in its own node: the text of node "a" is "A", of node "a__text" is "T"
  const textOf = label => els.find(e => e.type === 'text' && e.text === label);
  assert.equal(byId.get(textOf('A').containerId).customData.umlimator.label, 'A');
  assert.equal(byId.get(textOf('T').containerId).customData.umlimator.label, 'T');
  assert.equal(els.filter(e => e.type === 'text' && (e.text === 'O1' || e.text === 'O2')).length, 0, 'the view lists no {} or []');
});

/* ---------- 10, low: PlantUML ---------- */
test('writePlantUml includes C4_Deployment when a view has a deployment node (round 4, 10)', () => {
  const out = writePlantUml({ views: [{ id: 'v', diagram: 'c4.deployment' }], nodes: [{ id: 'd', type: 'c4.DeploymentNode', label: 'D' }, { id: 'c', type: 'c4.Container', label: 'C', parent: 'd' }] });
  assert.match(out, /^!include <C4\/C4_Component>$/m);
  assert.match(out, /^!include <C4\/C4_Deployment>$/m);
  assert.doesNotMatch(writePlantUml({ views: [{ id: 'v', diagram: 'c4.container' }], nodes: [{ id: 'a', type: 'c4.Container', label: 'A' }] }), /C4_Deployment/);
});

test('writePlantUml writes no "/\'" mid-line and no bidirectional control in any value (round 4, low, 12)', () => {
  const out = writePlantUml({ title: 'x /\' t', views: [{ id: 'v', diagram: 'uml.class' }], nodes: [{ id: 'A', type: 'uml.Class', label: 'a "/ b /\' c \u202Ed\u2066e\u200Bf\uFEFFg',
    members: [{ id: 'm', type: 'uml.Property', label: 'x /\' y', props: { valueType: 'q"/z' } }] }, { id: 'B', type: 'uml.Class', label: 'B' }],
  edges: [{ id: 'e', from: 'A', to: 'B', label: 'l /\'' }] });
  assert.doesNotMatch(out, /\/'/, out);
  assert.doesNotMatch(out, /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/, out);
  assert.match(out, /class "a '\/ b \/&#x27; c defg" as A/, out);
});

/* ---------- 14: XMI member types ---------- */
test('writeXmi writes type="" only for an element it writes, else a <type href>, and readXmi reads each back (round 4, 14)', () => {
  const m = { nodes: [{ id: 'A', type: 'uml.Class', label: 'A', members: [
    { id: 'p', type: 'uml.Property', label: 'p', props: { valueType: 'B c', multiplicity: '0..1' } },
    { id: 'q', type: 'uml.Property', label: 'q', props: { valueType: 'Map<a#b>' } },
    { id: 'r', type: 'uml.Property', label: 'r', props: { valueType: 'Bee' } },
    { id: 'o', type: 'uml.Operation', label: 'o', props: { returnType: 'int', parameters: [{ name: 'x', valueType: 'B c' }, { name: 'y', valueType: 'str#1' }] } },
    { id: 'pt', type: 'sysml.Port', label: 'pt', props: { valueType: '~Iface' } }] },
  { id: 'B c', type: 'uml.Class', label: 'Bee' }] };
  const x = writeXmi(m);
  const ids = [...x.matchAll(/xmi:id="([^"]*)"/g)].map(a => a[1]);
  for (const t of x.matchAll(/ type="([^"]*)"/g)) assert.ok(ids.includes(t[1]), `type="${t[1]}" names no element\n${x}`);
  assert.match(x, /<type href="#int" \/>/);
  assert.match(x, /<type href="#Map&lt;a#b&gt;" \/>/);
  const back = modelOf(readXmi(x)).nodes.find(n => n.label === 'A').members;
  const props = id => back.find(mm => mm.label === id).props;
  assert.equal(props('p').valueType, 'Bee'); // an element's type reads back as its name
  assert.equal(props('p').multiplicity, '0..1');
  assert.equal(props('q').valueType, 'Map<a#b>');
  assert.equal(props('r').valueType, 'Bee');
  assert.equal(props('o').returnType, 'int');
  assert.deepEqual(props('o').parameters.map(a => a.valueType), ['Bee', 'str#1']);
  assert.equal(props('pt').valueType, '~Iface');
  // a model type not in the view's file is a <type href> too, never a dangling IDREF
  const y = writeXmi({ nodes: [{ id: 'A', type: 'uml.Class', label: 'A', members: [{ id: 'p', type: 'uml.Property', label: 'p', props: { valueType: 'Z' } }] }, { id: 'Z', type: 'uml.Class', label: 'Z' }],
    views: [{ id: 'v', nodeIds: ['A'] }] });
  assert.doesNotMatch(y, / type="Z"/, y);
  assert.match(y, /<type href="#Z" \/>/);
});
