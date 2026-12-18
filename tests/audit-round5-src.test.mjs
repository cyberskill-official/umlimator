// Round 5 of the audit fix loop: Mermaid hints built from model data (an interaction use's refersTo, the map writer's
// ids, the not-written note for a view of another kind), SQL interval and array types, BigQuery type mapping and table
// names, XMI parameter types and UML primitives, and derived ids in the Draw.io and Excalidraw writers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { exportSqlDdl } from '../src/writers/sql-ddl.js';
import { writeXmi } from '../src/writers/xmi.js';
import { readXmi } from '../src/readers/xmi.js';
import { writeDrawio } from '../src/writers/drawio.js';
import { writeExcalidraw } from '../src/writers/excalidraw.js';
import { readMermaidFlowchart, writeMermaidFlowchart } from '../src/readers/mermaid-flowchart.js';
import { writeMermaidClass } from '../src/readers/mermaid-class.js';
import { writeMermaidState } from '../src/readers/mermaid-state.js';
import { readMermaidSequence, writeMermaidSequence } from '../src/readers/mermaid-sequence.js';
import { writeMermaidMindmap } from '../src/readers/mermaid-mindmap.js';
import { writeMermaidRequirement } from '../src/readers/mermaid-requirement.js';
import { writeMermaidEr } from '../src/readers/mermaid-er.js';

const DIRECTIVE = 'x%%{init}%%';
const hintLines = out => out.split('\n').filter(l => /^\s*%%/.test(l));

// ---- 1: an interaction use's refersTo, and every hint any Mermaid writer builds from model data

const useModel = () => readMermaidSequence('sequenceDiagram\n  participant A\n  participant B\n  A->>B: hi\n  %% use: u1 refersTo=other\n  Note over A,B: ref Login\n').model;

test('mermaid sequence: a refersTo holding a directive or a line break is named in a note, never written as a hint', () => {
  for (const ref of [DIRECTIVE, 'a\nb', 'a\rb']) {
    for (const longId of [false, true]) {
      const m = useModel();
      const use = m.views[0].edges.find(e => e.type === 'uml.InteractionUse');
      use.props.refersTo = ref;
      if (longId) use.id = 'u refersTo=q'; // written as %% id: / %% refers-to: / %% use:
      const out = writeMermaidSequence(m);
      assert.ok(!out.includes('%%{'), out);
      assert.ok(!hintLines(out).some(l => /^\s*%% (?:refers-to:|use: .*refersTo=)/.test(l)), out);
      assert.ok(out.includes('not written'), out);
      const back = readMermaidSequence(out).model.views[0].edges.find(e => e.type === 'uml.InteractionUse');
      assert.equal(back?.props?.refersTo, undefined); // a line break drops the use whole (named in its note)
    }
  }
  const m = useModel();
  const back = readMermaidSequence(writeMermaidSequence(m)).model.views[0].edges.find(e => e.type === 'uml.InteractionUse');
  assert.equal(back.props.refersTo, 'other');
});

test('mermaid writers: a directive or a line break in any string of any example view never reaches a hint or the file', () => {
  const W = { 'uml.class': writeMermaidClass, er: writeMermaidEr, flowchart: writeMermaidFlowchart, mindmap: writeMermaidMindmap,
    'sysml.requirement': writeMermaidRequirement, 'uml.sequence': writeMermaidSequence, 'uml.state-machine': writeMermaidState };
  const writerOf = v => W[v.diagram] || (v.diagram == null || v.diagram === 'map' ? writeMermaidFlowchart : null);
  const strings = (o, acc = new Set()) => {
    if (typeof o === 'string') acc.add(o);
    else if (o && typeof o === 'object') for (const k of Object.keys(o)) strings(o[k], acc);
    return acc;
  };
  // every occurrence of one string (a value or a key) replaced, so ids and the references to them stay one
  const sub = (o, from, to) => {
    if (typeof o === 'string') return o === from ? to : o;
    if (Array.isArray(o)) return o.map(x => sub(x, from, to));
    if (o && typeof o === 'object') { const r = {}; for (const [k, v] of Object.entries(o)) r[k === from ? to : k] = sub(v, from, to); return r; }
    return o;
  };
  const SKIP = new Set(['views', 'nodes', 'edges', 'id', 'label', 'props', 'type', 'members', 'from', 'to', 'title']);
  const problem = out => {
    if (out.includes('%%{')) return 'a directive';
    const L = out.split('\n');
    if (L.some((l, i) => i > 0 && l.trim().startsWith('ZQXbrk') && /^\s*%%/.test(L[i - 1]))) return 'a comment broken across lines';
    return null;
  };
  const dir = new URL('fixtures/', import.meta.url); // a test pins its own models (tests/showcase.test.mjs)
  const bad = [];
  let views = 0;
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json')).sort()) {
    const m = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
    if (!m || !Array.isArray(m.views)) continue;
    for (const v of m.views) {
      const write = writerOf(v);
      if (!write) continue;
      views++;
      // the view with only the elements it names, when that writes the same (it keeps the sweep quick), else the whole model
      const inView = strings(v), full = { ...m, views: [v] };
      const trim = { ...full, nodes: (m.nodes || []).filter(n => inView.has(n.id)), edges: (m.edges || []).filter(e => inView.has(e.id) || (inView.has(e.from) && inView.has(e.to))) };
      const mv = write(trim, v.id) === write(full, v.id) ? trim : full;
      assert.equal(problem(write(mv, v.id)), null, `${f} ${v.id} as written`);
      for (const s of strings(mv)) {
        if (SKIP.has(s)) continue;
        for (const add of [DIRECTIVE, '\nZQXbrk']) {
          const c = sub(mv, s, s + add);
          const why = problem(write(c, c.views[0].id));
          if (why && bad.length < 20) bad.push(`${f} ${v.id}: ${JSON.stringify(s + add)} gives ${why}`);
        }
      }
    }
  }
  assert.ok(views > 30, `only ${views} views swept`);
  assert.deepEqual(bad, []);
});

test('mermaid writers: the note for a view of another kind keeps its diagram kind on one line, with no directive', () => {
  for (const write of [writeMermaidClass, writeMermaidEr, writeMermaidFlowchart, writeMermaidMindmap, writeMermaidRequirement, writeMermaidSequence, writeMermaidState]) {
    const out = write({ nodes: [], views: [{ id: 'v', diagram: `${DIRECTIVE}\nZQXbrk` }] }, 'v');
    assert.ok(!out.includes('%%{'), out);
    assert.ok(!out.split('\n').some(l => l.startsWith('ZQXbrk')), out);
  }
});

// ---- 2: the flowchart writer's map form

test('mermaid flowchart map: a card or box id with a line break, an end space or "->" is named in a note, not written', () => {
  const evil = 'a\nclick b href "javascript:alert(1)"';
  const m = { nodes: [{ id: evil, label: 'A' }, { id: 'b', label: 'B' }, { id: 'c->d' }, { id: 'd' }, { id: 'e\rf' }],
    edges: [{ id: 'x', from: evil, to: 'b' }],
    views: [{ id: 'map', diagram: 'map', nodeIds: [evil, 'b', 'c->d', 'd', 'e\rf'], containers: [{ id: 'g\n  b --> d', nodeIds: ['b'] }, { id: ' x ', nodeIds: ['d'] }] }] };
  const out = writeMermaidFlowchart(m, 'map');
  assert.ok(!/^\s*click\b/m.test(out), out);
  assert.ok(!/^\s*b --> d/m.test(out), out);
  assert.ok(!/^\s*f\b/m.test(out), out);
  for (const l of hintLines(out)) if (!l.includes('not written')) assert.match(l, /^\s*%% id: \S(.*\S)?$/);
  assert.equal((out.match(/not written:/g) || []).length, 5, out);
  const ids = readMermaidFlowchart(out).model.nodes.map(n => n.id).sort();
  assert.deepEqual(ids, ['b', 'd']);
  const bad = writeMermaidFlowchart({ nodes: [{ id: 'a' }], views: [{ id: 'v\nw', diagram: 'map', nodeIds: ['a'] }] }, 'v\nw');
  assert.ok(!/^w$/m.test(bad) && bad.includes('not written'), bad);
});

// ---- 3 and 4: SQL types

const sqlCol = (ty, d = 'postgres') => exportSqlDdl({ nodes: [{ id: 't', type: 'data.Table', members: [{ id: 'c', type: 'data.Column', props: { dataType: ty } }] }] }, d);
const kept = ty => !/type not written/.test(sqlCol(ty));

test('sql ddl: interval types are kept, with their fields and precisions', () => {
  for (const ty of ['interval', 'INTERVAL', 'interval(6)', 'interval day', 'interval second(3)', 'interval day to second', 'interval day(3) to second(6)',
    'INTERVAL YEAR(2) TO MONTH', 'INTERVAL DAY(2) TO SECOND(6)', 'interval year to month', 'interval hour to minute', 'Interval Minute To Second(2)', 'interval day to second[]']) {
    assert.ok(kept(ty), ty);
    assert.ok(sqlCol(ty).includes(ty), ty);
  }
  for (const ty of ['interval decade', 'interval day to', 'interval day to decade', 'interval day(3)(4)', 'interval day to second masking policy p',
    'interval day masking policy p', 'interval to second']) assert.ok(!kept(ty), ty);
});

test('sql ddl: array suffixes after a time zone, ARRAY and ARRAY[n] tails and MySQL binary are kept; column options are not', () => {
  for (const ty of ['timestamp with time zone[]', 'timestamp(3) with time zone[]', 'timestamp without time zone[][]', 'time with time zone[3]',
    'timestamp with local time zone[]', 'integer ARRAY[4]', 'text ARRAY', 'int array', 'varchar(255) binary', 'char(10) binary']) assert.ok(kept(ty), ty);
  for (const ty of ['varchar(10) masking policy p', 'timestamp with time zone[] masking policy p', 'integer ARRAY[4] not null', 'int array masking',
    'text ARRAY[x]', 'timestamp with time zone[', 'varchar(255) binary srid 4326', "int with masking policy p", 'int identity', 'varchar(10)); drop table x; --'])
    assert.ok(!kept(ty), ty);
});

// ---- 5: BigQuery types

test('sql ddl bigquery: only a scalar head is mapped, anchored; arrays, structs and intervals keep their form', () => {
  const bq = ty => sqlCol(ty, 'bigquery').match(/`c` (.*?)(?: NOT NULL)?$/m)[1];
  assert.equal(bq('interval'), 'INTERVAL');
  assert.equal(bq('interval day to second'), 'INTERVAL');
  assert.equal(bq('ARRAY<STRUCT<a INT64>>'), 'ARRAY<STRUCT<a INT64>>');
  assert.equal(bq('STRUCT<name STRING, n INT64>'), 'STRUCT<name STRING, n INT64>');
  // round 6: an array is BigQuery's ARRAY<...>, its element mapped, and a type BigQuery lacks is not written
  assert.equal(bq('text[]'), 'ARRAY<STRING>');
  assert.equal(bq('integer ARRAY'), 'ARRAY<INT64>');
  assert.equal(bq('point'), 'STRING /* type not written: point */');
  assert.equal(bq('character varying(10)'), 'STRING');
  assert.equal(bq('national character varying(10)'), 'STRING');
  assert.equal(bq('varchar(20)'), 'STRING');
  assert.equal(bq('char(3)'), 'STRING');
  assert.equal(bq('uuid'), 'STRING');
  assert.equal(bq('int4'), 'INT64');
  assert.equal(bq('bigint'), 'INT64');
  assert.equal(bq('smallserial'), 'INT64');
  assert.equal(bq('double precision'), 'FLOAT64');
  assert.equal(bq('numeric(10,2)'), 'NUMERIC(10,2)'); // round 7: precision and scale kept
  assert.equal(bq('bignumeric(76,38)'), 'BIGNUMERIC(76,38)');
  assert.equal(bq('geography'), 'GEOGRAPHY');
  assert.equal(bq('boolean'), 'BOOL');
});

// ---- 8: BigQuery table names

test('sql ddl bigquery: tables whose names read as one once "." is "_" take distinct names everywhere', () => {
  const m = { nodes: [
    { id: 't1', label: 'a.b', members: [{ id: 'c1', label: 'id', props: { dataType: 'int', primaryKey: true } }] },
    { id: 't2', label: 'a_b', members: [{ id: 'c2', label: 'x', props: { dataType: 'int', references: 'c1' } }] },
    { id: 't3', label: 'a_b_2', members: [{ id: 'c3', label: 'y', props: { dataType: 'int', references: 'c1' } }] },
    { id: 't4', label: 'c.d', members: [{ id: 'i4', type: 'data.Index', label: 'ix', props: { column: 'id' } }] },
  ], edges: [{ from: 't1', to: 't4' }] };
  const out = exportSqlDdl(m, 'bigquery');
  const creates = [...out.matchAll(/CREATE TABLE `([^`]+)`/g)].map(x => x[1]);
  assert.deepEqual(creates, ['a_b_3', 'a_b', 'a_b_2', 'c_d']);
  assert.match(out, /ALTER TABLE `a_b` ADD FOREIGN KEY \(`x`\) REFERENCES `a_b_3` \(`id`\)/);
  assert.match(out, /ALTER TABLE `a_b_2` ADD FOREIGN KEY \(`y`\) REFERENCES `a_b_3` \(`id`\)/);
  // the key column is named for the parent as written (audit R9)
  assert.match(out, /ALTER TABLE `c_d` ADD FOREIGN KEY \(`a_b_3_id`\) REFERENCES `a_b_3` \(`id`\)/);
  assert.match(out, /-- index not written: ix on c_d, BigQuery has no CREATE INDEX/); // (audit R16)
  // other dialects keep the names as they are
  assert.match(exportSqlDdl(m, 'postgres'), /CREATE TABLE "a\.b"/);
});

// ---- 6 and 9: XMI

const XMI_HEAD = '<?xml version="1.0"?><xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.omg.org/spec/UML/20161101"><uml:Model xmi:type="uml:Model" xmi:id="m" name="M">';

test('xmi reader: a parameter or return <type> idref or "#id" naming an element reads as its name, also when it comes later', () => {
  const x = `${XMI_HEAD}
<packagedElement xmi:type="uml:Class" xmi:id="ord" name="Order">
 <ownedAttribute xmi:type="uml:Property" xmi:id="a1" name="c"><type xmi:idref="cust"/></ownedAttribute>
 <ownedOperation xmi:type="uml:Operation" xmi:id="o1" name="run">
  <ownedParameter xmi:id="p1" name="x"><type xmi:idref="cust"/></ownedParameter>
  <ownedParameter xmi:id="p2" name="y"><type href="#ord"/></ownedParameter>
  <ownedParameter xmi:id="p3" name="z"><type href="#int"/></ownedParameter>
  <ownedParameter xmi:id="p4" name="w"><type href="http://www.omg.org/spec/UML/20131001/PrimitiveTypes.xmi#String"/></ownedParameter>
  <ownedParameter xmi:id="p5" direction="return"><type href="#cust"/></ownedParameter>
 </ownedOperation>
</packagedElement>
<packagedElement xmi:type="uml:Class" xmi:id="cust" name="Customer"/></uml:Model></xmi:XMI>`;
  const ord = readXmi(x).model.nodes.find(n => n.label === 'Order');
  assert.equal(ord.members.find(m => m.label === 'c').props.valueType, 'Customer');
  const run = ord.members.find(m => m.label === 'run').props;
  assert.equal(run.returnType, 'Customer');
  assert.deepEqual(run.parameters.map(p => p.valueType), ['Customer', 'Order', 'int', 'String']);
});

test('xmi writer: a UML primitive named exactly is the OMG primitive, read back as the same text; other types as before', () => {
  const m = { nodes: [{ id: 'A', type: 'uml.Class', label: 'A', members: [
    { id: 'A.n', type: 'uml.Property', label: 'n', props: { valueType: 'Integer' } },
    { id: 'A.s', type: 'uml.Property', label: 's', props: { valueType: 'String' } },
    { id: 'A.i', type: 'uml.Property', label: 'i', props: { valueType: 'int' } },
    { id: 'A.f', type: 'uml.Operation', label: 'f', props: { parameters: [{ name: 'b', valueType: 'Boolean' }, { name: 'u', valueType: 'UnlimitedNatural' }, { name: 'q', valueType: 'string' }], returnType: 'Real' } },
  ] }] };
  const out = writeXmi(m);
  for (const p of ['Integer', 'String', 'Boolean', 'UnlimitedNatural', 'Real']) assert.ok(out.includes(`href="http://www.omg.org/spec/UML/20131001/PrimitiveTypes.xmi#${p}"`), p);
  assert.ok(out.includes('href="#int"') && out.includes('href="#string"'), out);
  const a = readXmi(out).model.nodes.find(n => n.label === 'A');
  const by = l => a.members.find(x => x.label === l).props;
  assert.equal(by('n').valueType, 'Integer');
  assert.equal(by('s').valueType, 'String');
  assert.equal(by('i').valueType, 'int');
  assert.deepEqual(by('f').parameters.map(p => p.valueType), ['Boolean', 'UnlimitedNatural', 'string']);
  assert.equal(by('f').returnType, 'Real');
});

// ---- 7: derived ids in Draw.io and Excalidraw

test('drawio and excalidraw: a derived id (edge-N, __text, __label) never takes an id the model names, drawn or not', () => {
  const m = { nodes: [{ id: 'a' }, { id: 'b' }, { id: 'b__text' }], edges: [{ id: 'edge-1', from: 'a', to: 'ghost' }, { from: 'a', to: 'b' }] };
  const cells = [...writeDrawio(m).matchAll(/<mxCell id="([^"]+)"/g)].map(x => x[1]);
  assert.ok(!cells.includes('edge-1'), cells.join(' '));
  const els = JSON.parse(writeExcalidraw(m)).elements.map(e => e.id);
  assert.ok(!els.includes('edge-1'), els.join(' '));
  assert.equal(new Set(els).size, els.length);
  const m2 = { nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ id: 'b__text', from: 'a', to: 'ghost' }, { id: 'e1__label', from: 'a', to: 'ghost' }, { id: 'e1', from: 'a', to: 'b', label: 'L' }] };
  const els2 = JSON.parse(writeExcalidraw(m2)).elements.map(e => e.id);
  assert.ok(!els2.includes('b__text'), els2.join(' '));
  assert.ok(!els2.includes('e1__label'), els2.join(' '));
  const v = { nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ id: 'edge-1', from: 'a', to: 'b' }, { from: 'a', to: 'b' }],
    views: [{ id: 'v', nodeIds: ['a', 'b'], edges: [{ from: 'a', to: 'b' }] }] };
  assert.ok(![...writeDrawio(v, 'v').matchAll(/<mxCell id="([^"]+)"/g)].some(x => x[1] === 'edge-1'));
  assert.ok(!JSON.parse(writeExcalidraw(v, 'v')).elements.some(e => e.id === 'edge-1'));
});
