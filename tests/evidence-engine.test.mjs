// Code evidence in the engine: what validate() says of a citation wherever `umlimator.py evidence` reads one (a model
// card, a model line, a view's own card, a view's own line and a view's nodeOverrides, in a map view and in a typed
// one), and the sources describe() lists for a typed view. The CLI's side is tests/evidence.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/typed/draw.js';
import '../src/uml/class.js';
import '../src/uml/sequence.js';
import { validate } from '../src/map/validate.js';

// one model with a source at one of the five places evidence reads (umlimator_evidence.py items_of), map or typed
const PLACES = { node: 'nodes[0]', edge: 'edges[0]', vnode: 'views[0].nodes[0]', vedge: 'views[0].edges[0]', ov: 'views[0].nodeOverrides.a' };
const mapModel = src => ({ nodes: [{ id: 'a', label: 'A', ...src.node }, { id: 'b', label: 'B' }], edges: [{ id: 'e', from: 'a', to: 'b', ...src.edge }],
  views: [{ id: 'v', nodeIds: ['a', 'b'], ...(src.vnode ? { nodes: [{ id: 'c', label: 'C', ...src.vnode }] } : {}),
    ...(src.vedge ? { edges: [{ id: 'e2', from: 'a', to: 'b', ...src.vedge }] } : {}), ...(src.ov ? { nodeOverrides: { a: src.ov } } : {}) }] });
const typedModel = src => ({ schemaVersion: 2, nodes: [{ id: 'a', type: 'uml.Class', label: 'A', ...src.node }, { id: 'b', type: 'uml.Class', label: 'B' }],
  edges: [{ id: 'e', type: 'uml.Association', from: 'a', to: 'b', ...src.edge }],
  views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['a', 'b'], ...(src.vnode ? { nodes: [{ id: 'c', type: 'uml.Class', label: 'C', ...src.vnode }] } : {}),
    ...(src.vedge ? { edges: [{ id: 'e2', type: 'uml.Association', from: 'a', to: 'b', ...src.vedge }] } : {}), ...(src.ov ? { nodeOverrides: { a: src.ov } } : {}) }] });
const cited = p => /citation|source is a path/.test(p.message);
const said = (m, opt) => validate(m, opt).filter(cited).map(p => [p.level, p.code, p.path]);

// a range that ends before it starts, as an object and as text, alone and in a list; and a source that is no citation
const BAD = { path: 'src/a.js', lines: '3-2' }, BAD_TEXT = 'src/a.js:3-2';
const FORMS = [
  ['an object in a list', [BAD], at => [['warning', 'source-citation', `${at}.source[0].lines`]]],
  ['an object alone', BAD, at => [['warning', 'source-citation', `${at}.source.lines`]]],
  ['text in a list', [BAD_TEXT], at => [['warning', 'source-citation', `${at}.source[0]`]]],
  ['text alone', BAD_TEXT, at => [['warning', 'source-citation', `${at}.source`]]],
  ['a number', 5, at => [['warning', 'wrong-value-type', `${at}.source`]]],
  ['a list that holds a number', ['src/a.js', 5], at => [['warning', 'wrong-value-type', `${at}.source`]]],
];

test('validate() says a citation it cannot read at every place evidence reads one, in a map view and in a typed view, and names that place', () => {
  for (const [kind, make] of [['map', mapModel], ['typed', typedModel]]) for (const [place, at] of Object.entries(PLACES)) for (const [form, source, want] of FORMS) {
    const m = make({ [place]: { source } });
    assert.deepEqual(said(m), want(at), `${kind} model, ${place}, ${form}`);
    assert.deepEqual(said(m, { strict: true }).map(p => p[2]), want(at).map(p => p[2]), `${kind} model, ${place}, ${form}, strict`);
    assert.deepEqual(validate(make({ [place]: { source: { path: 'src/a.js', lines: '2-3', anchor: 'route' } } })).filter(cited), [], `${kind} model, ${place}: a citation that reads is not spoken of`);
  }
});

test('a sequence diagram\'s messages are the view\'s own lines: a citation on one that cannot be read is said, at the message', () => {
  const life = id => ({ id, type: 'uml.Lifeline', label: id, props: { represents: id } });
  const m = { schemaVersion: 2, nodes: [life('desk'), life('store')], edges: [],
    views: [{ id: 'find', diagram: 'uml.sequence', nodeIds: ['desk', 'store'], nodeOverrides: { store: { source: { path: '../store.js' } } }, edges: [
      { id: 'm1', type: 'uml.Message', from: 'desk', to: 'store', label: 'find(title)', props: { sort: 'call' }, source: 'src/desk.js:4' },
      { id: 'm2', type: 'uml.Message', from: 'store', to: 'desk', label: 'books', props: { sort: 'reply', replyTo: 'm1' }, source: [{ path: 'src/store.js', lines: '9-7' }, { path: 'src/store.js', line: 3 }] }] }] };
  assert.deepEqual(validate(m).filter(p => p.level === 'error'), []);
  assert.deepEqual(validate(m).filter(cited).map(p => [p.code, p.path, p.message]), [
    ['source-citation', 'views[0].edges[1].source[0].lines', 'citation lines "9-7" end before they start: line 9 is cited'],
    ['source-citation', 'views[0].edges[1].source[1].line', 'citation field "line" is not read: a citation holds path, lines, anchor and hash (did you mean "lines"?)'],
    ['source-citation', 'views[0].nodeOverrides.store.source.path', 'citation path "../store.js" is not inside the repository (write it from the repository root, with / and no ..): never read']]);
});
