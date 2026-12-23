// The types that place their own nodes, and what a drag does on them. A drop names a cell by the canvas's nearest-column
// rule and writes it as the card's pin (view.layout). These types read a pin as an offset by their own arithmetic (a radar
// label 24 px a column named, a packet field 18 px off its bits), or as a cell of another grid than the one the drop named
// (a Markov state, a syntax tree's node): the card was drawn somewhere else than where it was dropped, and where a type's
// columns run backwards the cell was negative and the drop did nothing. They have layout.pins false: a drag is put back,
// and a pin a model holds is not read. A sankey keeps its pins: they order the bars of a column.
// The editor is the one a shipped pack bundle has: src/typed/edit.js is loaded, which asks a type's own moveTo before the
// canvas's drop. The packs' shared moveTo answered a drag, and Alt + an arrow, with the pin all the same: the card stayed
// where it was, the model held a pin, and validate() warned of it. A moveTo that answers with pins alone is now refused
// for such a type, a SysML v2 grid among them. Nothing else is refused there (a mind map's own move, a pin with another
// command beside it), and on any type no pin is stored for an id that is no card: a line picked, a member moved in the panel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/packs/strategy.js';
import '../src/packs/charts.js';
import '../src/packs/sci.js';
import '../src/packs/cs.js';
import '../src/packs/tech.js';
import '../src/packs/sysml2.js';
import '../src/mindmap/mindmap.js';
import '../src/typed/edit.js';
import { validate } from '../src/map/validate.js';
import { layout } from '../src/map/api.js';
import { diagramOf, TYPED } from '../src/core/registry.js';
import { typedEditor } from '../src/canvas/edit.js';

const OFF = ['strat.radar', 'strat.polar', 'strat.venn', 'strat.causal-loop', 'strat.loop-venn-pyramid', 'strat.pyramid', 'strat.funnel',
  'chart.chord', 'sci.axonometric', 'sci.math-plot', 'cs.ast', 'math.markov', 'tech.packet', 'sysml2.grid'];
// a model of the type's own first element and line kinds: four nodes in a chain
const chain = id => { const T = diagramOf({ diagram: id }), el = T.elements[0], ln = (T.lines || []).find(l => !/Comment/.test(l.type));
  const nodes = [0, 1, 2, 3].map(i => ({ id: 'n' + i, type: el.type, label: 'Item ' + i, ...(el.props ? { props: { ...el.props } } : {}) }));
  const edges = ln ? [0, 1, 2].map(i => ({ id: 'l' + i, type: ln.type, from: 'n' + i, to: 'n' + (i + 1), ...(ln.props ? { props: { ...ln.props } } : {}) })) : [];
  return { schemaVersion: 2, nodes, edges, views: [{ id: 'v', diagram: id, nodeIds: nodes.map(n => n.id) }] }; };
const places = g => g.nodes.map(n => [n.id, n.x, n.y]);
const noop = { addEventListener() {} };
// the canvas's editor over a model, with what it emitted: drop(node, cell) is a card dropped on that cell, in the box it was in
const editor = m => { const got = [], heard = {}, root = { addEventListener: (k, f) => { (heard[k] ||= []).push(f); } };
  const ed = typedEditor({ root, stage: noop, can: () => true, say() {}, status() {}, emit: c => (got.push(...c), true),
  model: () => m, view: () => 'v', picked: () => pick, sel: () => pick[0] || null, geo: () => layout(m, 'v'), cam: () => ({}), drawn: () => true, touch() {} });
  let pick = [];
  return { got, drop: (n, [col, row]) => ed.drop(n, { col, row, x: n.x + 200, y: n.y + 120 }, null, null),
    // Alt + an arrow on the card picked
    alt: (id, key) => { pick = [{ type: 'node', id }]; return ed.key({ key, altKey: true, preventDefault() {} }); },
    // Alt + an arrow with a line picked
    altLine: (id, key) => { pick = [{ type: 'edge', ids: [id] }]; return ed.key({ key, altKey: true, preventDefault() {} }); },
    // the up button of a member's row in the panel: true where the type's hook took the click from the panel's own move
    up: id => { let took = false; const b = { dataset: { up: id } };
      for (const f of heard.click || []) f({ target: { closest: q => (/data-up/.test(q) ? b : null) }, preventDefault() { took = true; }, stopPropagation() {} });
      return took; } }; };

test('a type whose pins named no cell has layout.pins false: a drag is put back, and a pin in the model is not read', () => {
  for (const id of OFF) { const T = diagramOf({ diagram: id }), m = chain(id), g = layout(m, 'v');
    assert.equal(T.layout.pins, false, id);
    assert.ok(g.nodes.length >= 4, `${id}: the premise, its nodes are drawn`);
    // a drop on any other cell emits nothing and is not a move: the canvas puts the card back
    for (const n of g.nodes.filter(n => /^n\d$/.test(n.id))) for (const cell of [[n.col + 1, n.row], [n.col, n.row + 2], [0, 0], [3, 1]]) {
      if (cell[0] === n.col && cell[1] === n.row) continue;
      const e = editor(m); assert.ok(!e.drop(n, cell), `${id}: ${n.id} dropped on ${cell} is no move`); assert.deepEqual(e.got, [], `${id}: nothing emitted`); }
    // nor does Alt + an arrow on a picked card store one
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) { const e = editor(m); e.alt('n1', key); assert.deepEqual(e.got, [], `${id}: Alt + ${key} emits nothing`); }
    // a model's own pins change nothing drawn (each was an offset, or a cell of another grid)
    const m2 = structuredClone(m); m2.views[0].layout = { n0: [3, 2], n2: [1, 1] };
    assert.deepEqual(places(layout(m2, 'v')), places(g), `${id}: drawn where the type computes, pin or no pin`); }
});

test('the editor under test is the one a pack bundle has, and a pin is the one thing refused: a type\'s own moveTo is asked', () => {
  assert.equal(typeof TYPED.edit, 'function', 'src/typed/edit.js is loaded');
  // the premise of the test above: each of these types has a moveTo, and asked alone it still answers a move with a pin
  for (const id of OFF) { const mv = (diagramOf({ diagram: id }).edits || {}).moveTo, m = chain(id);
    assert.equal(typeof mv, 'function', `${id}: has a moveTo`);
    assert.deepEqual(mv(m, 'v', 'n1', { by: [1, 0], geo: layout(m, 'v') }), [{ op: 'set', view: 'v', path: ['layout', 'n1'], value: [1, 0] }], `${id}: its moveTo answers with a pin`);
    // and the pin, were it stored, is the one validate() warns of
    const m2 = structuredClone(m); m2.views[0].layout = { n1: [1, 0] };
    assert.ok(validate(m2).some(w => w.code === 'pins-ignored'), `${id}: a stored pin is warned of`); }
  // a type that reads its pins keeps its own moveTo: a Wardley map's answers Alt + an arrow by its own arithmetic (one
  // step from the pin it has, none here), where the canvas would name the cell beside the card (column 3)
  const m = chain('strat.wardley'), g = layout(m, 'v'), e = editor(m);
  assert.notEqual(diagramOf({ diagram: 'strat.wardley' }).layout.pins, false);
  assert.equal(g.byId.n2.col, 2, 'the premise: the card is in column 2');
  e.alt('n2', 'ArrowRight'); assert.deepEqual(e.got, [{ op: 'set', view: 'v', path: ['layout', 'n2'], value: [1, 0] }]);
});

test('the pin guard refuses pins alone and nothing else, and no pin is stored for an id that is no card', () => {
  // a mind map places its own topics (layout.pins false) and has a move of its own, which is no pin: Alt + ArrowLeft on a
  // topic right of the root puts it and its subtree on the other side
  const T = 'mindmap.Topic', mm = { schemaVersion: 2, nodes: [{ id: 'r', type: T, label: 'Root' }, ...['a', 'b', 'c', 'd'].map(id => ({ id, type: T, label: 'Topic ' + id, parent: 'r' })), { id: 'a1', type: T, label: 'Leaf', parent: 'a' }],
    edges: [], views: [{ id: 'v', diagram: 'mindmap', nodeIds: ['r', 'a', 'b', 'c', 'd', 'a1'] }] };
  assert.equal(diagramOf({ diagram: 'mindmap' }).layout.pins, false);
  const right = layout(mm, 'v').nodes.find(n => n.depth === 1 && n.side === 'right'), e0 = editor(mm);
  assert.ok(right, 'the premise: a topic right of the root');
  e0.alt(right.id, 'ArrowLeft');
  assert.ok(e0.got.length && e0.got.every(c => c.op === 'set' && c.path[0] !== 'layout'), `the mind map's own move is emitted: ${JSON.stringify(e0.got)}`);
  // a moveTo of such a type asked through the editor, by what it answers: pins alone are refused in either form a hook
  // answers in; a pin with another command beside it, a command on the layout that sets no pin, and an answer of no
  // commands at all are the hook's own business
  const D = diagramOf({ diagram: 'strat.radar' }), was = D.edits.moveTo, m = chain('strat.radar');
  const pin = { op: 'set', view: 'v', path: ['layout', 'n1'], value: [1, 0] }, name = { op: 'set', id: 'n1', path: 'label', value: 'Moved' };
  const asked = answer => { D.edits.moveTo = () => answer; try { const e = editor(m); e.alt('n1', 'ArrowRight'); return e.got; } finally { D.edits.moveTo = was; } };
  assert.deepEqual(asked([pin]), [], 'the premise: a pin alone is refused');
  assert.deepEqual(asked({ commands: [pin] }), [], 'and in the { commands } form');
  assert.deepEqual(asked([pin, name]), [pin, name], 'a pin beside another command is let through whole');
  assert.deepEqual(asked({ commands: [pin, name] }), [pin, name]);
  assert.deepEqual(asked([{ ...pin, op: 'delete' }]), [{ ...pin, op: 'delete' }], 'a command that sets no pin is no pin');
  assert.deepEqual(asked([name]), [name]);
  // an answer of no commands is the hook saying it has dealt with the move: a member's click is then the hook's, not the panel's
  const mem = chain('strat.radar'); mem.nodes[1].members = [{ id: 'm1', label: 'one' }, { id: 'm2', label: 'two' }];
  D.edits.moveTo = () => []; try { const e = editor(mem); assert.equal(e.up('m2'), true, 'no commands: the click is taken'); assert.deepEqual(e.got, []); } finally { D.edits.moveTo = was; }
  // on a type that reads its pins, a card's pin is stored, and an answer of pins is refused whole where one of them names no
  // card: the move is then the default's, which pins the card alone
  const W = diagramOf({ diagram: 'strat.wardley' }), wWas = W.edits.moveTo, wm = chain('strat.wardley'), stray = { op: 'set', view: 'v', path: ['layout', 'l1'], value: [1, 0] };
  const wAsked = answer => { W.edits.moveTo = () => answer; try { const e = editor(wm); e.alt('n1', 'ArrowRight'); return e.got; } finally { W.edits.moveTo = wWas; } };
  assert.deepEqual(wAsked([pin]), [pin], 'the premise: a card\'s pin is stored on a type that reads pins');
  for (const answer of [[pin, stray], [stray, pin], { commands: [pin, stray] }]) { const got = wAsked(answer);
    assert.equal(got.length, 1, `a card's pin beside a line's: the move is still made: ${JSON.stringify(got)}`);
    assert.deepEqual([got[0].op, got[0].path], ['set', ['layout', 'n1']], 'by the default, which pins the card and no line'); }
  // on a type that reads its pins (a Wardley map) the shared moveTo pinned whatever id it was handed: a line picked, and a
  // member whose up button was pressed in the panel, where the list then stayed as it was. Neither is stored now, and the
  // member's click is left to the panel's own move; a type with pins off leaves it too
  for (const id of ['strat.wardley', ...OFF]) { const w = chain(id); w.nodes[1].members = [{ id: 'm1', label: 'one' }, { id: 'm2', label: 'two' }];
    const mv = diagramOf({ diagram: id }).edits.moveTo;
    assert.deepEqual(mv(w, 'v', 'm2', { by: [0, -1] }), [{ op: 'set', view: 'v', path: ['layout', 'm2'], value: [0, -1] }], `${id}: the premise, its moveTo pins a member`);
    const e = editor(w); assert.equal(e.up('m2'), false, `${id}: the member's click is the panel's`); assert.deepEqual(e.got, [], `${id}: no pin for a member`);
    if (w.edges.length) { const l = editor(w); l.altLine('l1', 'ArrowRight'); assert.deepEqual(l.got, [], `${id}: no pin for a line`); } }
});

test('a sankey keeps its pins: a bar dragged up or down takes that place in its column, and its column is its flows\'', () => {
  const S = (id, label) => ({ id, type: 'chart.Stage', label }), F = (id, from, to, value) => ({ id, type: 'chart.Flow', from, to, props: { value } });
  const m = { schemaVersion: 2, nodes: [S('web', 'Web'), S('app', 'App'), S('shop', 'Shop'), S('cart', 'Cart')],
    edges: [F('f1', 'web', 'cart', 6), F('f2', 'app', 'cart', 4), F('f3', 'shop', 'cart', 2)], views: [{ id: 'v', diagram: 'chart.sankey', nodeIds: ['web', 'app', 'shop', 'cart'] }] };
  const col = (g, c) => g.nodes.filter(n => n.col === c).sort((a, b) => a.y - b.y).map(n => n.id), g = layout(m, 'v');
  assert.notEqual(diagramOf({ diagram: 'chart.sankey' }).layout.pins, false);
  assert.deepEqual([col(g, 0), col(g, 1)], [['web', 'app', 'shop'], ['cart']], 'the premise: three sources in nodeIds order, one target');
  // Shop dropped on Web's cell: one pin emitted, and Shop is the first bar of its column
  const e = editor(m), top = g.byId.web; assert.ok(e.drop(g.byId.shop, [top.col, top.row]));
  assert.deepEqual(e.got, [{ op: 'set', view: 'v', path: ['layout', 'shop'], value: [0, 0] }]);
  const m2 = structuredClone(m); m2.views[0].layout = { shop: [0, 0] }; const g2 = layout(m2, 'v');
  assert.deepEqual([col(g2, 0), col(g2, 1)], [['shop', 'web', 'app'], ['cart']]);
  assert.equal(g2.byId.shop.x, g.byId.shop.x, 'in the column it was in');
  // dropped in the target's column, it stays in its own (its column is one after no flow: the first) and is its last bar
  const m3 = structuredClone(m); m3.views[0].layout = { web: [1, 0] }; const g3 = layout(m3, 'v');
  assert.deepEqual([col(g3, 0), col(g3, 1)], [['app', 'shop', 'web'], ['cart']]);
  assert.equal(g3.byId.web.x, g.byId.web.x);
});
