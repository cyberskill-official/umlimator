// validate()'s diagnostic codes (src/map/codes.js): each problem's code, ids and fix; the new warnings; strict; the table
// in docs/api/apply-and-commands.md, written from the source
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validate } from '../lib/umlimator-all.js';
import { CODES, KEYS } from '../src/map/codes.js';
import { codesTable, pageWithTable, typeRules } from '../tools/validation-codes.mjs';

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const FIXTURES = read('./fixtures/validate-codes.json');
const codes = (m, strict) => validate(m, { strict }).map(p => p.code).sort();

test('each broken fixture model says exactly its codes, each problem with a path, ids and a fix', () => {
  assert.ok(FIXTURES.length >= 30, `${FIXTURES.length} fixtures`);
  for (const f of FIXTURES) {
    assert.deepEqual(codes(f.model, !!f.strict), [...f.codes].sort(), f.name);
    for (const p of validate(f.model, { strict: !!f.strict })) {
      assert.equal(typeof p.path, 'string', f.name); assert.ok(Array.isArray(p.ids), f.name);
      assert.ok(typeof p.fix === 'string' && p.fix.length > 10 && !p.fix.includes('undefined'), `${f.name}: ${p.fix}`);
    }
  }
});

test('the ids name the line and the end that is missing, and a slip gets a "did you mean"', () => {
  const [end] = validate(FIXTURES[0].model);
  assert.deepEqual([end.code, end.path, end.ids, end.message], ['edge-unknown-end', 'edges[0].to', ['e1', 'ghost'], '"ghost" is neither a card nor a box']);
  const fix = m => validate(m).map(p => p.fix).join(' ');
  assert.match(fix({ nodes: [{ id: 'a', labl: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] }), /rename it to "label"/);
  assert.match(fix({ nodes: [{ id: 'a', kind: 'databse' }], views: [{ id: 'v', nodeIds: ['a'] }] }), /Did you mean "database"/);
  assert.match(fix({ schemaVersion: 2, nodes: [], views: [{ id: 'v', diagram: 'uml.sequense', nodeIds: [] }] }), /Did you mean "uml.sequence"/);
  assert.match(fix({ nodes: [], views: [{ id: 'v', diagram: 'uml.class', nodeIds: [] }] }), /Add "schemaVersion": 2 to the model, and use the diagram type "uml.class"/);
});

test('strict says the strict codes as errors and leaves every other warning a warning', () => {
  const m = { nodes: [{ id: 'a', labl: 'A', kind: 'databse' }, { id: 'b' }], edges: [{ from: 'box', to: 'box' }], views: [{ id: 'v', nodeIds: ['a'], containers: [{ id: 'box', nodeIds: ['a'] }] }] };
  const lax = validate(m), strict = validate(m, { strict: true });
  assert.deepEqual(lax.map(p => [p.code, p.level]), [['unknown-kind', 'warning'], ['edge-self-loop', 'warning'], ['unknown-property', 'warning']]);
  assert.deepEqual(strict.map(p => [p.code, p.level]), [['unknown-kind', 'error'], ['edge-self-loop', 'warning'], ['unknown-property', 'error'], ['node-not-shown', 'error']]);
  assert.deepEqual(strict.slice(0, 3).map(p => p.message), lax.map(p => p.message));
});

test('no problem validate() says of the broken fixtures or the fixture models is unclassified, and every code is in the table with a fix', () => {
  const known = new Set([...CODES.map(c => c.code), ...typeRules()]);
  // a test pins its own models in tests/fixtures/, never examples/ (tests/showcase.test.mjs)
  const dir = new URL('./fixtures/', import.meta.url), models = [...FIXTURES.map(f => f.model), ...readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.json'))
    .map(f => { try { return JSON.parse(readFileSync(new URL(f, dir), 'utf8')); } catch { return null; } }).filter(m => m && typeof m === 'object' && Array.isArray(m.nodes))];
  for (const m of models) for (const p of validate(m)) assert.ok(known.has(p.code) && p.code !== 'unclassified', `${p.code}: ${p.message}`);
  for (const c of CODES) assert.ok(c.fix && c.level, c.code);
  // every code src/ writes as a literal is a code of the table (apply() throws with one)
  const src = new URL('../src/', import.meta.url);
  for (const f of readdirSync(src, { recursive: true }).filter(f => f.endsWith('.js')))
    for (const [, code] of readFileSync(new URL(f, src), 'utf8').matchAll(/\bcode = '([a-z0-9-]+)'|\bcode: '([a-z0-9-]+)'/g)) if (code) assert.ok(known.has(code), `${f}: ${code}`);
});

test('the codes table in docs/api/apply-and-commands.md is the one the source writes (node tools/validation-codes.mjs)', () => {
  const page = readFileSync(new URL('../docs/api/apply-and-commands.md', import.meta.url), 'utf8');
  assert.ok(page === pageWithTable(page), 'the table is stale: run node tools/validation-codes.mjs');
  const table = codesTable(); for (const c of CODES) assert.ok(table.includes(`\`${c.code}\``), c.code);
});

test('the fields validate() knows are the schema\'s, and the few it reads that the schema leaves out', () => {
  const s = read('../lib/umlimator.schema.json'), extra = { model: ['meta'], node: ['w', 'h'], view: ['props', 'description', 'cardSteps'] };
  const of = { model: s.properties, node: s.$defs.node.properties, edge: s.$defs.edge.properties, view: s.$defs.view.properties, container: s.$defs.container.properties };
  for (const [k, props] of Object.entries(of)) assert.deepEqual([...KEYS[k]].sort(), [...Object.keys(props), ...(extra[k] || [])].sort(), k);
});

// a slip in a type's name was said by nothing: "uml.Clas" drew a class with an invented keyword, "uml.Assoc" drew no line and
// "uml.Attribute" drew no row, each with a clean report. A notation no registered type has is a host's own and is not judged
test('a type no registered diagram declares is a warning with the type it was most likely meant as', () => {
  const typed = (nodes, edges = []) => ({ schemaVersion: 2, nodes, edges, views: [{ id: 'v', diagram: 'uml.class', nodeIds: nodes.map(n => n.id) }] });
  const said = m => validate(m).filter(p => p.code === 'unknown-type').map(p => [p.level, p.path, p.fix.split('?')[0]]);
  assert.deepEqual(said(typed([{ id: 'a', type: 'uml.Clas', label: 'A' }])), [['warning', 'nodes[0].type', 'Did you mean "uml.Class"']]);
  assert.deepEqual(said(typed([{ id: 'a', type: 'uml.Class', label: 'A' }, { id: 'b', type: 'uml.Class', label: 'B' }], [{ id: 'e', type: 'uml.Assoc', from: 'a', to: 'b' }])),
    [['warning', 'edges[0].type', 'Did you mean "uml.Association"']]);
  assert.deepEqual(said(typed([{ id: 'a', type: 'uml.Class', label: 'A', members: [{ id: 'a.x', type: 'uml.Attribute', label: 'x' }] }])),
    [['warning', 'nodes[0].members[0].type', 'Did you mean "uml.Property"']]);
  assert.deepEqual(said(typed([{ id: 'a', type: 'er.Table', label: 'a' }])).map(x => x[2]), ['Did you mean "er.Entity"']);
  // every type the class diagram declares, and the member types, are read: nothing is said of them
  assert.deepEqual(said(typed([{ id: 'a', type: 'uml.Class', label: 'A', members: [{ id: 'a.x', type: 'uml.Property', label: 'x' }, { id: 'a.f', type: 'uml.Operation', label: 'f' }] },
    { id: 'i', type: 'uml.Interface', label: 'I' }], [{ id: 'e', type: 'uml.InterfaceRealization', from: 'a', to: 'i' }])), []);
  // a type near none this release reads is not called a slip (a page may register only some of a notation's types)
  assert.deepEqual(said(typed([{ id: 'a', type: 'uml.Widget', label: 'A' }])), []);
  // nor is a whole word another type begins with, or a type more than one edit from every type read: either may be a real
  // type of a diagram this page has not registered (uml.Object beside uml.ObjectNode, uml.Component beside uml.Comment)
  for (const t of ['uml.Object', 'uml.Inter', 'uml.Classifier', 'uml.Commponentt']) assert.deepEqual(said(typed([{ id: 'a', type: t, label: 'A' }])), [], t);
  assert.deepEqual(said(typed([{ id: 'a', type: 'uml.Enum', label: 'A' }])).map(x => x[2]), ['Did you mean "uml.Enumeration"'], 'the one element type it stops short of');
  assert.deepEqual(said(typed([{ id: 'a', type: 'uml.Calss', label: 'A' }])).map(x => x[2]), ['Did you mean "uml.Class"'], 'two letters swapped are one edit');
  // a notation of the host's own, and a model that is not typed, are left alone
  assert.deepEqual(said(typed([{ id: 'a', type: 'mine.Widget', label: 'A' }])), []);
  assert.deepEqual(said({ nodes: [{ id: 'a', type: 'uml.Clas', label: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] }), []);
  assert.equal(validate(typed([{ id: 'a', type: 'uml.Clas', label: 'A' }]), { strict: true }).find(p => p.code === 'unknown-type').level, 'error');
});

// a first model written from memory names its cards "elements" and a card's label "name": the engine then said only that
// every line had an unknown end. The field's own name is said, when the object has no field of that name
test('a field written under a common other name is said with the name to use', () => {
  const fixes = m => validate(m).filter(p => p.code === 'unknown-property').map(p => [p.path, p.fix]);
  assert.deepEqual(fixes({ elements: [{ id: 'a', label: 'A' }], views: [{ id: 'v', nodeIds: [] }] }), [['elements', 'Remove "elements", or rename it to "nodes": no release reads it.']]);
  assert.deepEqual(fixes({ nodes: [{ id: 'a', name: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', target: 'b' }], views: [{ id: 'v', elements: ['a', 'b'] }] }).map(x => x[1].match(/rename it to "(\w+)"/)[1]),
    ['label', 'to', 'nodeIds']);
  // a host's own field beside the field umlimator reads stays quiet, as before
  assert.deepEqual(fixes({ nodes: [{ id: 'a', label: 'A', name: 'kept by the host' }], views: [{ id: 'v', title: 'V', name: 'the host\'s', nodeIds: ['a'] }] }), []);
  assert.deepEqual(fixes({ nodes: [{ id: 'a', label: 'A', attributes: { mine: 1 } }], views: [{ id: 'v', nodeIds: ['a'] }] }), []);
  // a view's "type" or "kind" is its diagram only when it names a registered diagram; a host's own "kind" or "label" on a view stays quiet
  assert.deepEqual(fixes({ schemaVersion: 2, nodes: [{ id: 'a', type: 'uml.Class', label: 'A' }], views: [{ id: 'v', title: 'V', type: 'uml.class', nodeIds: ['a'] }] }),
    [['views[0].type', 'Remove "type", or rename it to "diagram": no release reads it.']]);
  assert.deepEqual(fixes({ nodes: [{ id: 'a', label: 'A' }], views: [{ id: 'v', label: 'V', kind: 'overview', nodeIds: ['a'] }] }), []);
});
