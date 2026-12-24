// A pack's field that holds a list (a bullet chart's bands, a bump chart's ranks, a B-tree node's keys, a permission's
// actions, a part definition's attributes) is declared kind 'list': validate() reads an array there as what the pack draws,
// and the panel shows it joined by commas and writes it back as an array. (Declared 'text', each warned "is not text" on its
// own type page's model, and the panel wrote one string, which only the permission matrix reads.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../src/map/typed.js';
import '../src/packs/charts.js';
import '../src/packs/cs.js';
import '../src/packs/ea.js';
import '../src/packs/sysml2.js';
import { diagramOf } from '../src/core/registry.js';
import { apply } from '../src/core/apply.js';
import { layout } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { typedEditor } from '../src/canvas/edit.js';

const page = id => JSON.parse(readFileSync(new URL(`./fixtures/${id}.json`, import.meta.url)));
// each: a copy of the type page's model (tests/fixtures/), the element or line type that holds the list, its key
const LISTS = [['chart-bullet', 'chart.Metric', 'ranges'], ['chart-bump', 'chart.Series', 'ranks'], ['cs-data-struct', 'cs.BTreeNode', 'keys'],
  ['ea-rbac-matrix', 'ea.Permission', 'actions'], ['sysml2-general', 'sysml2.PartDef', 'attributes']];

test('a pack\'s list field is declared a list, and its type page\'s model validates with no "is not text"', () => {
  for (const [id, type, key] of LISTS) { const m = page(id), T = diagramOf(m.views[0]);
    const f = (T.props[type] || []).find(x => x.key === key);
    assert.equal(f && f.kind, 'list', `${id}: ${type}.${key}`);
    const holders = [...m.nodes, ...m.edges].filter(x => x.type === type && x.props && Array.isArray(x.props[key]));
    assert.ok(holders.length, `${id}: the model holds a ${key} list`);
    assert.deepEqual(validate(m).filter(p => / is not text: /.test(p.message)), [], id); }
});

// the panel, over a document that keeps what it is given: the properties section's markup, and the change handler
function panelOf(m, sel) {
  const sections = {}, handlers = {}, got = [];
  const panel = { set innerHTML(v) {}, setAttribute() {}, remove() {}, addEventListener: (k, f) => { handlers[k] = f; }, querySelector: q => (sections[q] ||= { innerHTML: '', hidden: false }) };
  const was = globalThis.document; globalThis.document = { createElement: () => panel };
  try { const ed = typedEditor({ root: { addEventListener() {}, appendChild() {}, activeElement: null }, stage: { addEventListener() {}, parentNode: null }, can: () => true, say() {}, status() {},
    emit: c => got.push(c), view: () => m.views[0].id, model: () => m, picked: () => [], sel: () => sel, geo: () => layout(m, m.views[0].id), cam: () => null, focus() {}, touch() {} });
    ed.mount(); } finally { if (was === undefined) delete globalThis.document; else globalThis.document = was; }
  return { html: sections['.um-props'].innerHTML, change: target => handlers.change({ target: { type: 'text', setAttribute() {}, removeAttribute() {}, ...target } }), got };
}
const field = (html, key) => { const t = new RegExp(`<input data-f="p:${key}"[^>]*>`).exec(html); assert.ok(t, `a field for ${key}`); return t[0]; };

test('the panel shows a pack\'s list joined by commas and writes what is typed back as an array, which the pack draws', () => {
  const m = page('chart-bullet'), P = panelOf(m, { type: 'node', id: 'arr' }), t = field(P.html, 'ranges');
  assert.match(t, /value="50, 75, 100"/, 'the list, joined');
  assert.match(t, / data-list/, 'marked a list');
  P.change({ value: '40, 70, 90', dataset: { f: 'p:ranges', key: 'ranges', list: '', was: '50, 75, 100' } });
  assert.deepEqual(P.got, [[{ op: 'set', id: 'arr', path: 'props.ranges', value: ['40', '70', '90'] }]]);
  const r = apply(m, P.got[0]);
  assert.deepEqual(r.nodes.find(n => n.id === 'arr').props.ranges, ['40', '70', '90']);
  assert.deepEqual(validate(r), [], 'an array of text is a list too');
  // the pack draws the bands that were typed, not its defaults
  const bands = g => JSON.stringify(g.nodes.find(n => n.id === 'arr'));
  assert.notEqual(bands(layout(r, r.views[0].id)), bands(layout(m, m.views[0].id)), 'the picture follows the list');
  // a text the panel of 2026.12.8 stored is shown, not an empty field, and an edit writes it as a list
  const old = page('chart-bullet'); old.nodes.find(n => n.id === 'arr').props.ranges = '40, 70, 90';
  const O = panelOf(old, { type: 'node', id: 'arr' });
  assert.match(field(O.html, 'ranges'), /value="40, 70, 90"[^>]* data-list/);
  O.change({ value: '40, 70, 95', dataset: { f: 'p:ranges', key: 'ranges', list: '', was: '40, 70, 90' } });
  assert.deepEqual(O.got, [[{ op: 'set', id: 'arr', path: 'props.ranges', value: ['40', '70', '95'] }]]);
  // a line's list too, were one selected (a matrix draws no line to select): a permission's actions
  const e = page('ea-rbac-matrix'), perm = e.edges.find(x => x.type === 'ea.Permission' && Array.isArray(x.props.actions));
  const E = panelOf(e, { type: 'edge', ids: [perm.id] });
  assert.match(field(E.html, 'actions'), new RegExp(`value="${perm.props.actions.join(', ')}"[^>]* data-list`));
  E.change({ value: 'R,  X ', dataset: { f: 'p:actions', key: 'actions', list: '', was: perm.props.actions.join(', ') } });
  assert.deepEqual(E.got, [[{ op: 'set', id: perm.id, path: 'props.actions', value: ['R', 'X'] }]]);
  assert.deepEqual(validate(apply(e, E.got[0])), []);
  // a bump chart's ranks typed in the panel are text, and its own rule reads them as its layout does, as numbers: the
  // model the editor wrote is not an error (it was "ranks must be >= 1", of ranks that all were)
  const b = page('chart-bump'), ser = b.nodes.find(x => x.type === 'chart.Series' && Array.isArray(x.props.ranks) && new Set(x.props.ranks).size > 1);
  const was = ser.props.ranks.join(', '), typed = [...ser.props.ranks].reverse().map(String), B = panelOf(b, { type: 'node', id: ser.id });
  assert.notEqual(typed.join(', '), was, 'the premise: another order');
  B.change({ value: typed.join(', '), dataset: { f: 'p:ranks', key: 'ranks', list: '', was } });
  assert.deepEqual(B.got, [[{ op: 'set', id: ser.id, path: 'props.ranks', value: typed }]]);
  const rb = apply(b, B.got[0]), rank = g => JSON.stringify(g.nodes.find(x => x.id === ser.id));
  assert.deepEqual(validate(rb), [], 'ranks as text are ranks');
  assert.notEqual(rank(layout(rb, rb.views[0].id)), rank(layout(b, b.views[0].id)), 'the picture follows the ranks typed');
  // a rank under 1, and one that is no number, are still what the rule is for, typed or not
  for (const bad of ['0', 'first', ' ', 0, -2, null, true, [2], '2px', '1,5']) { const x = structuredClone(rb); x.nodes.find(y => y.id === ser.id).props.ranks = [...typed.slice(1), bad];
    assert.ok(validate(x).some(w => /bump-rank/.test(w.message) && w.level === 'error'), `a rank of ${JSON.stringify(bad)} is an error`); }
});

test('an edit of one item of a list leaves an item with a comma in its brackets whole', () => {
  const m = page('sysml2-general'), part = m.nodes.find(n => n.type === 'sysml2.PartDef' && Array.isArray(n.props.attributes));
  const write = value => { const P = panelOf(m, { type: 'node', id: part.id }); P.change({ value, dataset: { f: 'p:attributes', key: 'attributes', list: '', was: '' } }); return P.got[0][0].value; };
  for (const items of [['limits : Map<Axis, Real>', 'volts : Real'], ['m : Map<A, List<B, C>>', 'x'], ['move(x, y)', 'p : Real[2, 3]', 'set{a, b}'], ['a < 5', 'b > 3'], ['f : (A, B) -> C', 'g'], ['f(A -> B, C)', 'g'], ['a) b', 'c']]) assert.deepEqual(write(items.join(', ')), items);
  // a bracket left open: every comma splits
  assert.deepEqual(write('limits : Map<Axis, volts : Real'), ['limits : Map<Axis', 'volts : Real']);
});
