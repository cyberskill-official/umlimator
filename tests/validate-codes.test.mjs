// validate()'s diagnostic codes (src/map/codes.js): each problem's code, ids and fix; the new warnings; strict; the table
// in docs/api/apply-and-commands.md, written from the source
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validate } from '../lib/umlimator-all.js';
import { CODES, KEYS, RULE_FIX } from '../src/map/codes.js';
import { codesTable, pageWithTable, typeRules } from '../tools/validation-codes.mjs';
import { cpuMs } from './clock.mjs';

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

// audit 2026-12-19 (ease of use): "diagram" beside the model's title drew every view as a map with a clean report, exit 0
test('a diagram type written on the model is a warning that says the view to move it to', () => {
  const cls = { id: 'a', type: 'uml.Class', label: 'A' };
  const said = (m, strict) => validate(m, { strict }).filter(p => p.code === 'diagram-on-model').map(p => [p.level, p.path, p.ids, p.message, p.fix]);
  assert.deepEqual(said({ schemaVersion: 2, diagram: 'uml.class', nodes: [cls], views: [{ id: 'v', nodeIds: ['a'] }] }), [['warning', 'diagram', ['v'],
    'diagram "uml.class" is written on the model, where no release reads it: view "v" is drawn as a map',
    'Move it to the view: { "id": "v", "diagram": "uml.class", "nodeIds": [...] }. Each view names its own diagram type.']]);
  // the field is said once: not again as a field no release reads, strict or not
  for (const strict of [false, true]) assert.deepEqual(validate({ schemaVersion: 2, diagram: 'uml.class', nodes: [cls], views: [{ id: 'v', nodeIds: ['a'] }] }, { strict }).map(p => [p.code, p.level]),
    [['diagram-on-model', strict ? 'error' : 'warning']]);
  // with no schemaVersion the fix says that too, and a slip of a diagram's name is said with the name it meant
  assert.match(said({ diagram: 'uml.class', nodes: [cls], views: [{ id: 'v', nodeIds: ['a'] }] })[0][4], /"diagram": "uml\.class", "nodeIds": \[\.\.\.\] \}, and add "schemaVersion": 2 to the model\./);
  const two = said({ schemaVersion: 2, diagram: 'uml.clas', nodes: [cls], views: [{ id: 'v', nodeIds: ['a'] }, { id: 'w', diagram: 'uml.class', nodeIds: ['a'] }, { id: 'x', nodeIds: ['a'] }] })[0];
  assert.deepEqual(two[2], ['v', 'x']); assert.match(two[3], /: views "v" and "x" are drawn as maps$/); assert.match(two[4], /"diagram": "uml\.class"/);
  // it must not fire: every view names its own diagram; the word is a host's own; a map model with no such field
  assert.deepEqual(said({ schemaVersion: 2, diagram: 'uml.class', nodes: [cls], views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['a'] }] }), []);
  assert.deepEqual(validate({ diagram: 'overview', nodes: [{ id: 'a', label: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] }), []);
  assert.deepEqual(validate({ diagram: 'map', nodes: [{ id: 'a', label: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] }), []);
  assert.deepEqual(validate({ diagram: { mine: 1 }, nodes: [{ id: 'a', label: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] }), []);
});

// "open()" as an operation's label drew "open()()": the row is the label, then the parameters in brackets. A label that ends
// with its own list is now drawn as written (src/typed/draw.js opSign), and the message says that, not a second pair
test('an operation whose label holds brackets is a warning that says the name to write, and what is drawn', () => {
  const m = labels => ({ schemaVersion: 2, nodes: [{ id: 'a', type: 'uml.Class', label: 'A', members: labels.map((label, i) => ({ id: `a.${i}`, type: i === 2 ? 'uml.Property' : 'uml.Operation', label })) }],
    views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['a'] }] });
  const said = validate(m(['open()', 'close', 'limit(1)', 'renew(days: Integer)']));
  assert.deepEqual(said.map(p => [p.code, p.level, p.path, p.ids]), [['operation-brackets', 'warning', 'nodes[0].members[0].label', ['a', 'a.0']], ['operation-brackets', 'warning', 'nodes[0].members[3].label', ['a', 'a.3']]]);
  assert.equal(said[0].message, 'label "open()" holds brackets: an operation\'s label is its name alone; this one ends with a list of its own, so it is drawn as written and props.parameters is not drawn');
  assert.match(said[1].message, /^label "renew\(days: Integer\)" holds brackets: .*; this one ends with a list of its own, so it is drawn as written and props\.parameters is not drawn$/);
  // a bracket that is no list of its own still gets the list after it: "retry(" is drawn "retry(()"
  const odd = validate(m(['retry(']));
  assert.deepEqual(odd.map(p => [p.code, p.message]), [['operation-brackets', 'label "retry(" holds brackets: an operation\'s label is its name alone, so it is drawn with a second pair']]);
  assert.match(said[0].fix, /^Write the name alone in label \("open"\) and each parameter in props\.parameters/); assert.match(said[1].fix, /label \("renew"\)/);
  // it must not fire: a name alone, a property (its label is drawn as written), a map card
  assert.deepEqual(validate(m(['open', 'close', 'limit(1)'])), []);
  assert.deepEqual(validate({ nodes: [{ id: 'a', label: 'open()' }], views: [{ id: 'v', nodeIds: ['a'] }] }), []);
});

// a line to "copi" beside the card "copy", or to a card's label, said only that the id was unknown
test('pins on a view of a type that reads none are a warning, said once for the view; a type that says it in its own rule says it alone', () => {
  const N = (id, type) => ({ id, type, label: id }), pins = (diagram, type, layout) => validate({ schemaVersion: 2, nodes: [N('a', type), N('b', type), N('c', type), N('d', type), N('e', type), N('f', type), N('g', type)], edges: [],
    views: [{ id: 'v', diagram, nodeIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], ...(layout ? { layout } : {}) }] }).filter(p => p.path === 'views[0].layout');
  // a radar, a chord and a mind map place their own elements (layout.pins false): the view is drawn as without the pins
  for (const [diagram, type] of [['strat.radar', 'strat.Axis'], ['chart.chord', 'chart.Entity'], ['mindmap', 'mindmap.Topic']]) {
    const [p, ...more] = pins(diagram, type, { a: [2, 1], b: [0, 3] });
    assert.deepEqual([p.code, p.level, p.message, more.length], ['pins-ignored', 'warning', `view "v" pins a, b: a ${diagram} view places its own elements, so its pins change nothing`, 0], diagram);
    assert.match(p.fix, /^Remove layout from this view/);
    assert.deepEqual(pins(diagram, type), [], `${diagram}: no pins, nothing said`);
    assert.deepEqual(pins(diagram, type, {}), [], `${diagram}: an empty layout, nothing said`);
  }
  // many pins: the first five and how many more
  assert.match(pins('strat.radar', 'strat.Axis', { a: [0, 0], b: [0, 0], c: [0, 0], d: [0, 0], e: [0, 0], f: [0, 0], g: [0, 0] })[0].message, /pins a, b, c, d, e and 2 more: /);
  // a sequence says it in its own view rule, once
  assert.deepEqual(pins('uml.sequence', 'uml.Lifeline', { a: [2, 1] }).map(p => p.code), ['view']);
  // a type that reads pins says nothing
  assert.deepEqual(pins('uml.class', 'uml.Class', { a: [2, 1] }), []);
});

test('an id that names nothing is said with the id it most likely meant', () => {
  const m = (nodes, edges, ids) => ({ nodes, edges, views: [{ id: 'v', nodeIds: ids || nodes.map(n => n.id) }] });
  const two = [{ id: 'member', label: 'Member' }, { id: 'loan', label: 'Loan' }];
  const fix = model => validate(model).filter(p => p.code === 'edge-unknown-end' || p.code === 'unknown-card').map(p => p.fix);
  assert.deepEqual(fix(m(two, [{ id: 'e', from: 'member', to: 'laon' }])), ['Did you mean "loan"? Point the line at the id of a card, element or box that exists, or add that card first.']);
  // a label written where an id goes: the one card of that label
  assert.deepEqual(fix(m([{ id: 'm1', label: 'Member' }, { id: 'l1', label: 'Loan' }], [{ id: 'e', from: 'Member', to: 'l1' }])),
    ['Did you mean "m1", whose label that is? A line\'s end is an id, never a label. Point the line at the id of a card, element or box that exists, or add that card first.']);
  // a typed model says it in the same words, and a view's nodeIds too
  assert.match(fix({ schemaVersion: 2, nodes: two.map(n => ({ ...n, type: 'uml.Class' })), edges: [{ id: 'e', type: 'uml.Association', from: 'member', to: 'laon' }], views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['member', 'loan'] }] })[0], /^Did you mean "loan"\? /);
  assert.deepEqual(fix(m(two, [], ['membr', 'loan'])), ['Did you mean "member"? Add the card to the model\'s nodes, or take its id out of the list.']);
  // no guess: two ids as near as each other, a word of one or two letters, a word near nothing, two cards of the label written
  const plain = ['Point the line at the id of a card, element or box that exists, or add that card first.'];
  assert.deepEqual(fix(m([{ id: 'loan1', label: 'A' }, { id: 'loan2', label: 'B' }], [{ id: 'e', from: 'loan1', to: 'loan3' }])), plain);
  assert.deepEqual(fix(m([{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], [{ id: 'e', from: 'a', to: 'c' }])), plain);
  assert.deepEqual(fix(m(two, [{ id: 'e', from: 'member', to: 'warehouse' }])), plain);
  assert.deepEqual(fix(m([{ id: 'x1', label: 'Copy' }, { id: 'x2', label: 'Copy' }], [{ id: 'e', from: 'x1', to: 'Copy' }])), plain);
  // an end left out says the field to write, and that "source" is not it
  assert.deepEqual(fix(m(two, [{ id: 'e', source: 'member', to: 'loan' }])), ['Give the line a "from": the id of the card, element or box it starts at ("source" cites the code behind the line; its start is "from").']);
  assert.deepEqual(fix(m(two, [{ id: 'e', from: 'member' }])), ['Give the line a "to": the id of the card, element or box it ends at.']);
  // a generated model with many broken ends is answered for the first 50 only: the rest keep the plain sentence
  const many = fix(m(two, Array.from({ length: 60 }, (_, i) => ({ id: `e${i}`, from: 'member', to: 'laon' }))));
  assert.equal(many.length, 60); assert.equal(many.filter(f => f.startsWith('Did you mean')).length, 50); assert.deepEqual(many.slice(50, 51), plain);
});

// a view's "nodes" written as its list of ids said "views[0].nodes[0].id: a card needs an id", once per id
test('a view whose nodes holds ids, and a type written as a kind, are said with the field to use', () => {
  const ids = validate({ nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], views: [{ id: 'v', nodes: ['a', 'b'] }] });
  assert.ok(ids.length && ids.every(p => p.path.startsWith('views[0].nodes[')), JSON.stringify(ids.map(p => p.path)));
  for (const p of ids) assert.match(p.fix, /^Rename this view's "nodes" to "nodeIds": /);
  // a view's own card with no id keeps the sentence it had
  assert.deepEqual(validate({ nodes: [], views: [{ id: 'v', nodes: [{ label: 'A' }], nodeIds: [] }] }).filter(p => p.code === 'missing-id').map(p => p.fix), ['Give the entry an "id": text that is unique in the model.']);
  const kind = m => validate(m).filter(p => p.code === 'unknown-kind').map(p => p.fix);
  assert.deepEqual(kind({ schemaVersion: 2, nodes: [{ id: 'a', kind: 'uml.Class', label: 'A' }], views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['a'] }] }),
    ['Write it as "type": "uml.Class": a typed element\'s type is its "type" ("kind" is a map card\'s, docs/maps/model.md).']);
  // a slip of a map kind keeps its "Did you mean", and a kind beside a type is the map's own word
  assert.match(kind({ nodes: [{ id: 'a', kind: 'databse' }], views: [{ id: 'v', nodeIds: ['a'] }] })[0], /^Did you mean "database"\? /);
});

// BPMN says a type it does not draw in its own words; it had no code and no type to write. A rule a first model most often
// breaks says what to write, in place of the sentence every rule has
test('a type a diagram says in its own words keeps the type it meant, and a common rule says what to write', () => {
  const bpmn = t => validate({ schemaVersion: 2, nodes: [{ id: 'a', type: t, label: 'A' }], views: [{ id: 'v', diagram: 'bpmn', nodeIds: ['a'] }] }).filter(p => p.path === 'nodes[0].type');
  const [slip, ...more] = bpmn('bpmn.Taks'); assert.equal(more.length, 0, 'said once');
  assert.deepEqual([slip.code, slip.level, slip.fix], ['unknown-type', 'warning', 'Did you mean "bpmn.Task"? Use an element, member or line type the diagram\'s page lists (docs/types/).']);
  assert.match(slip.message, /is of type "bpmn\.Taks", which is no BPMN element umlimator draws: drawn as a task$/);
  assert.deepEqual(bpmn('bpmn.Task'), []);
  const seq = sort => validate({ schemaVersion: 2, nodes: [{ id: 'a', type: 'uml.Lifeline', label: 'A' }, { id: 'b', type: 'uml.Lifeline', label: 'B' }],
    views: [{ id: 'v', diagram: 'uml.sequence', nodeIds: ['a', 'b'], edges: [{ id: 'm', type: 'uml.Message', from: 'a', to: 'b', label: 'go', props: { sort } }] }] });
  assert.deepEqual(seq('sync').map(p => [p.code, p.fix]), [['sort', 'Set the message\'s props.sort to one of the sorts named above, as "props": { "sort": "call" }.']]);
  assert.deepEqual(seq('call'), []);
  // each rule with a fix of its own is a rule some diagram type has, and the page names it
  const dir = new URL('../src/', import.meta.url), src = readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.js') && !/codes\.js$/.test(f)).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  const said = codesTable().split('The rules ')[1] || '';
  for (const [r, fix] of Object.entries(RULE_FIX)) { assert.ok(src.includes(`'${r}'`), r); assert.ok(typeof fix === 'string' && fix.length > 20, r); assert.ok(said.includes(`\`${r}\``), r); }
});

// A model is untrusted input (the MCP server, the hub and the Action validate models they did not write), and "Did you
// mean" compares letters: |word| x |candidate| steps a pair. Before the bounds, 200 ids of 600 letters beside 50 broken ends
// of 600 letters took 36 s of CPU, four times the 300-letter model's 8.5 s, and thousands of ids of 200,000 letters hours
const hostile = (len, ids, ends) => { const pad = i => (String(i).padStart(6, '0') + 'x'.repeat(len)).slice(0, len);
  return { nodes: Array.from({ length: ids }, (_, i) => ({ id: pad(i), label: 'n' })), edges: Array.from({ length: ends }, (_, i) => ({ id: `e${i}`, from: pad(0), to: `y${pad(i).slice(1)}` })), views: [] }; };
const spent = m => { const t = cpuMs(), out = validate(m); return [out, cpuMs() - t]; };

test('a hostile model (very long ids and line ends, 5000 ids, thousands of broken ends, a 200,000-letter word in every field that is compared) is answered in bounded time (timed)', () => {
  // 1. long ids, long ends: no word longer than 64 letters is compared at all
  for (const [len, ids, ends] of [[600, 200, 50], [2000, 400, 100], [20000, 60, 60]]) { const [out, ms] = spent(hostile(len, ids, ends));
    assert.equal(out.filter(p => p.code === 'edge-unknown-end').length, ends, `${len}: every broken end is still said`);
    assert.ok(out.every(p => !/Did you mean/.test(p.fix)), `${len}: no suggestion for a word that long`);
    assert.ok(ms < 1500, `${len} letters, ${ids} ids, ${ends} ends: ${Math.round(ms)} ms`); }
  // 2. the longest words that are compared, against the most ids that are: the run's budget ends the search
  { const [out, ms] = spent(hostile(64, 5000, 3000));
    assert.equal(out.filter(p => p.code === 'edge-unknown-end').length, 3000);
    assert.ok(ms < 3000, `5000 ids of 64 letters, 3000 broken ends: ${Math.round(ms)} ms`); }
  // 3. a field no release reads, another on every card (twenty thousand), and a mistyped type, another on every element
  { const m = { nodes: Array.from({ length: 20000 }, (_, i) => ({ id: `n${i}`, label: 'x', [`lablesub${i}`]: 1, [`sublabell${i}`]: 2 })), edges: [], views: [] };
    const [, ms] = spent(m); assert.ok(ms < 3000, `40000 unknown fields: ${Math.round(ms)} ms`); }
  { const m = { schemaVersion: 2, nodes: Array.from({ length: 30000 }, (_, i) => ({ id: `n${i}`, type: `uml.Clas${String.fromCharCode(65 + i % 26)}${i}`, label: 'x' })), edges: [], views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['n0'] }] };
    const [, ms] = spent(m); assert.ok(ms < 3000, `30000 mistyped types: ${Math.round(ms)} ms`); }
  // 4. one word of 200,000 letters wherever a word is compared: a field, a kind, a shape, a type, a diagram, a line's end and kind, a view's id list
  { const big = 'a'.repeat(200000);
    const m = { schemaVersion: 2, diagram: big, nodes: [{ id: 'a', kind: big, shape: big, label: 'x', [big]: 1 }, { id: 'b', type: `uml.C${big}`, label: 'y' }], edges: [{ id: 'e', from: 'a', to: big, kind: big }],
      views: [{ id: 'v', diagram: big, nodeIds: [big] }, { id: 'w', nodes: [{ id: 'c', kind: big }], nodeIds: ['c'] }] };
    const [out, ms] = spent(m); assert.ok(out.length >= 4, 'the problems are still said'); assert.ok(out.every(p => !/Did you mean/.test(p.fix)));
    assert.ok(ms < 1500, `200,000-letter words: ${Math.round(ms)} ms`); }
});

test('an ordinary slip keeps its suggestion: beside a hostile run, in a model of 5000 ids, and when the same host field is on every card', () => {
  const near = (m, code) => validate(m).filter(p => p.code === code).map(p => p.fix);
  const slips = { schemaVersion: 2, nodes: [{ id: 'member', type: 'uml.Clas', label: 'Member', lable: 'x' }, { id: 'loan_item', type: 'uml.Class', label: 'Loan item' }],
    edges: [{ id: 'a1', type: 'uml.Assoc', from: 'member', to: 'loan_itm' }], views: [{ id: 'v', diagram: 'uml.clas', nodeIds: ['member', 'loan_item'] }] };
  const expect = () => { const out = validate(slips), fix = code => out.filter(p => p.code === code).map(p => p.fix).join(' | ');
    assert.match(fix('edge-unknown-end'), /^Did you mean "loan_item"\? /); assert.match(fix('unknown-property'), /rename it to "label"/);
    assert.match(fix('unknown-type'), /Did you mean "uml\.Class"\?.*Did you mean "uml\.Association"\?/); assert.match(fix('unknown-diagram'), /^Did you mean "uml\.class"\? /); };
  expect(); validate(hostile(64, 5000, 200)); validate(hostile(3000, 50, 50)); expect();  // each run has its own budget
  // 5000 ids of ordinary length: the slip is still found among them
  const many = { nodes: Array.from({ length: 4999 }, (_, i) => ({ id: `card-${i}`, label: `Card ${i}` })).concat([{ id: 'ledger', label: 'Ledger' }]), edges: [{ id: 'e', from: 'card-1', to: 'ledgre' }], views: [] };
  assert.match(near(many, 'edge-unknown-end')[0], /^Did you mean "ledger"\? /);
  // an id of 64 letters is still a candidate, one of 65 is not, and a word of 65 letters gets no suggestion
  const id64 = 'k'.repeat(64), ends = to => near({ nodes: [{ id: id64, label: 'A' }, { id: `${id64}z`, label: 'B' }, { id: 'c', label: 'C' }], edges: [{ id: 'e', from: 'c', to }], views: [] }, 'edge-unknown-end')[0];
  assert.match(ends(`${id64.slice(1)}`), new RegExp(`^Did you mean "${id64}"\\? `));
  assert.ok(!/Did you mean/.test(ends(`${id64}zz`)), 'a word of 66 letters gets none, though an id is two letters away');
  // a host's own field on fifty thousand cards is compared once, and a slip written on every card is said on every card
  const host = { nodes: Array.from({ length: 50000 }, (_, i) => ({ id: `n${i}`, label: 'x', hostTicketRef: i, lable: 'y' })), edges: [], views: [] };
  const said = validate(host).filter(p => p.code === 'unknown-property');
  assert.equal(said.length, 50000); assert.ok(said.every(p => /rename it to "label"/.test(p.fix)));
});
