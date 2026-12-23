// The gap between two ranks where lines carry labels (layoutPass's gapAfter and its label room, src/layout/layered.js). Lines
// at one side of a node run 16 px apart there, too close for their labels to stack, so the gap took all of them side by side,
// wherever the lines led: four lines with labels of 252 px opened 1080 px between two ranks, and a box across the gap kept a
// band that wide with nothing in it. Only lines to one row run side by side all the way. Of the others the widest label
// counts in full and each other up to 48 px (LABEL_TRACK), and where a label then finds no room the gap takes the widest
// such label once, or goes back to side by side where that is less. Where a label is then still not drawn, or lies on
// another line, the view is laid out once more with the labels in full, and where one is not drawn even so, a last time
// with the gaps as they were before (the tests from 'a label that still has no room in the gap ...' on). A state
// machine laid out the plain way too keeps its first picture where the plain one draws fewer labels (src/typed/layout.js); three more choices there weigh a label not drawn: the try without the port swap, the picture with each side's own gap (taken where it draws more of the labels, no more lines on one line, and is no larger), and the picture without end sides, the smaller of the two on a tie. Labels of lines that run closer together than a label is
// high still add up there: the generated view of tests/deployment-stress.json pins that (tests/stage5-fixtures.test.mjs and
// tests/deployment.test.mjs: its three lines 12 to 20 px apart keep the one finding they had, not a label on another line).
// A map's gaps are as they were. The tie between two pictures is a map's too, and draws few maps another way (none of
// 12,000 generated ones, one of 2,500 with numbered lines); one it must not change, two lines crossed for a label, is
// the test 'on a tie a map keeps ...'.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/typed/draw.js';
import { layoutTyped } from '../src/typed/layout.js';
import { routeAudit } from '../src/layout/audit.js';
import '../src/dfd/dfd.js';
import '../src/uml/state.js';
import '../src/uml/deployment.js';
import '../src/uml/class.js';
import { layout, check } from '../src/map/api.js';

const node = (id, col, row, w = 160, h = 80) => ({ id, col, row, w, h });
// a hub and one node a label in the next rank, each on its own row, a labelled line from the hub to each
const fan = (labels, more, row = (labels.length - 1) / 2) => ({ nodes: [node('hub', 0, row), ...labels.map((_, k) => node('p' + k, 1, k))], edges: labels.map((l, k) => ({ id: 'l' + k, from: 'hub', to: 'p' + k, label: l, cut: 400 })), ...more });
const gap = g => Math.min(...g.nodes.filter(n => n.col === 1).map(n => n.x)) - Math.max(...g.nodes.filter(n => n.col === 0).map(n => n.x + n.w));
const whole = g => g.edges.map(e => (e.lbl && e.lbl.text === e.label ? e.lbl.w : 'cut or none'));
const X = n => 'x'.repeat(n);

test('four lines to four rows with labels of 252 px: the gap holds the widest and 48 px for each other, 450 px where it took 1080', () => {
  const g = layoutTyped(fan([X(40), X(40), X(40), X(40)], null, 1)); // the hub level with the second
  assert.deepEqual(whole(g), [252, 252, 252, 252]);
  assert.equal(gap(g), 252 + 3 * 48 + 54);
  assert.deepEqual(routeAudit(g, ''), []);
  // the hub between the second and the third: one label finds no room in 450 px, and the gap takes its 252 px more
  const mid = layoutTyped(fan([X(40), X(40), X(40), X(40)]));
  assert.deepEqual([whole(mid), gap(mid), routeAudit(mid, '')], [[252, 252, 252, 252], 702, []]);
  // one such line: its label and the 54 px either way, as before
  assert.equal(gap(layoutTyped(fan([X(40)]))), 306);
});

test('labels of up to 42 px count in full, so short labels open the gap they did: 240 px for four', () => {
  const g = layoutTyped(fan([X(5), X(5), X(5), X(5)]));
  assert.deepEqual(whole(g), [42, 42, 42, 42]);
  assert.equal(gap(g), 4 * 48 - 6 + 54);
});

test('lines to one row run side by side all the way: two between one pair keep the gap for both labels', () => {
  const g = layoutTyped({ nodes: [node('a', 0, 0), node('b', 1, 0)], edges: [0, 1].map(k => ({ id: 'l' + k, from: 'a', to: 'b', label: X(40), cut: 400 })) });
  assert.deepEqual(whole(g), [252, 252]);
  assert.ok(gap(g) >= 2 * 258 - 6 + 54, `gap ${gap(g)}`);
  assert.equal(gap(g), 816, 'as before: both labels side by side, and one label\'s room more for the one that found none');
});

test('where a label finds no room in the smaller gap, the gap takes the widest such label once, or goes back to side by side where that is less', () => {
  // five labels of 96 px: 96 + 4 * 48 + 54 is 342, one label finds no room, and 96 px more hold all five: 438 where side by side took 558
  const five = layoutTyped(fan(Array.from({ length: 5 }, () => 'abcdefghijklmn')));
  assert.deepEqual(whole(five), [96, 96, 96, 96, 96]);
  assert.equal(gap(five), 342 + 96);
  // labels of 60, 90 and 72 px: 240 px leave one no room, and side by side is 48 px more, less than a label: the gap it had, 288
  const three = layoutTyped(fan(['reserves', 'BookingAtRate', 'secured by']));
  assert.deepEqual(whole(three), [60, 90, 72]);
  assert.equal(gap(three), 60 + 90 + 72 + 12 + 54);
});

test('a view laid out down keeps its gaps: its labels lie across the gap, one row high each', () => {
  const g = layoutTyped(fan([X(40), X(40), X(40), X(40)], { direction: 'down' }, 1));
  assert.deepEqual(whole(g), [252, 252, 252, 252]);
  assert.deepEqual([Math.round(g.bounds.w), Math.round(g.bounds.h)], [936, 398]);
});

test('a label that still has no room in the gap its labels side by side would take is given the gap in full: it is drawn', () => {
  // three flows between two processes run 18 px apart, the long label's line between two short ones. The short labels
  // stand in the middle of the gap, so the long one has half of what is left: the gap of the labels side by side (510 px)
  // does not hold it, and it was not drawn, its words left to the line's title. One more try takes it in full
  const P = (id, label) => ({ id, type: 'dfd.Process', label }), F = (id, from, to, label) => ({ id, type: 'dfd.DataFlow', from, to, label });
  const long = 'checks the stock level and the price list before it goes on';
  const nodes = [{ id: 'order', type: 'dfd.DataStore', label: 'Order' }, P('line', 'Line'), P('item', 'Item'), P('buyer', 'Buyer')];
  const edges = [F('e0', 'line', 'item', 'stock'), F('e1', 'buyer', 'line', 'the order is checked against the stock level'), F('e2', 'item', 'line', long), F('e3', 'order', 'item', 'no'), F('e4', 'line', 'item', 'paid in full'), F('e5', 'buyer', 'order', 'yes')];
  const m = { schemaVersion: 2, nodes, edges, views: [{ id: 'v', diagram: 'dfd', nodeIds: nodes.map(n => n.id) }] };
  const g = layout(m, 'v'), N = Object.fromEntries(g.nodes.map(n => [n.id, n])), e2 = g.edges.find(e => e.id === 'e2');
  assert.deepEqual(g.edges.filter(e => !e.lbl).map(e => e.id), [], 'every label is drawn');
  assert.equal(e2.lbl.text.replace(/\n/g, ' '), long, 'and the long one whole');
  assert.deepEqual(check(m, 'v').map(p => p.message), []);
  // the premise: the gap is wider than the labels side by side, which was the most the room pass gave
  assert.ok(N.item.x - (N.line.x + N.line.w) > 510, `the gap is ${N.item.x - (N.line.x + N.line.w)} px`);
  // by its labels in full, the first of the further tries: the gap of the release before would hold it too, in a wider view
  assert.ok(g.bounds.w < 1530, `${Math.round(g.bounds.w)} px wide`);
  // a shorter label is not drawn in the smaller gap either (336 px), and the further try draws it in the labels' own 480
  const short = structuredClone(m); short.edges.find(e => e.id === 'e2').label = 'checks the stock level';
  const h = layout(short, 'v'), M = Object.fromEntries(h.nodes.map(n => [n.id, n]));
  assert.deepEqual(h.edges.filter(e => !e.lbl).map(e => e.id), []); assert.ok(M.item.x - (M.line.x + M.line.w) <= 510, `a shorter label: ${M.item.x - (M.line.x + M.line.w)} px`);
});

const flows = list => { const P = (id, label) => ({ id, type: 'dfd.Process', label }), nodes = [{ id: 'order', type: 'dfd.DataStore', label: 'Order' }, P('line', 'Line'), P('item', 'Item'), P('buyer', 'Buyer')];
  return { schemaVersion: 2, nodes, edges: list.map(([from, to, label], i) => ({ id: 'e' + i, type: 'dfd.DataFlow', from, to, label })), views: [{ id: 'v', diagram: 'dfd', nodeIds: nodes.map(n => n.id) }] }; };

test('the further tries are for a label not drawn or drawn on a line: a view with neither keeps the smaller gap', () => {
  // its long label is drawn, cut at the widest a label is drawn, as it was before the gaps followed their labels. The gap
  // with its labels in full would be 288 px wider (1006 px in all), for nothing check() says
  const m = flows([['line', 'item', 'holds the'], ['line', 'buyer', 'goes'], ['line', 'item', 'the stock level and the price list before it goes on to']]), g = layout(m, 'v');
  assert.deepEqual([g.edges.filter(e => !e.lbl).length, check(m, 'v').length], [0, 0]);
  assert.ok(g.bounds.w < 760, `${Math.round(g.bounds.w)} px wide`);
  // nor is a crossing a reason for one: a state machine with two lines that cross and no label on a line keeps its 1016 px
  // (read as the trigger of the try with the labels in full, a crossing drew it 1214 px wide with the crossing still there)
  const mc = machine(4, [['order', 'line', 'to'], ['item', 'line', 'list before it goes on to the depot that holds the item'], ['buyer', 'item', 'before it goes on'], ['order', 'line', 'stock level and'],
    ['item', 'line', 'that holds the'], ['item', 'buyer', 'that holds'], ['order', 'line', 'it goes on'], ['order', 'item', 'it']]), gc = layout(mc, 'v'), saidC = check(mc, 'v').map(p => p.message);
  assert.deepEqual([gc.edges.filter(e => e.label && !e.lbl).length, saidC.length, saidC.filter(t => / cross$/.test(t)).length], [0, 1, 1], saidC.join(' | '));
  assert.ok(gc.bounds.w < 1100, `${Math.round(gc.bounds.w)} px wide`);
});

test('a label left on other lines by the smaller gap is given the gap in full too', () => {
  const m = flows([['line', 'buyer', 'on to'], ['line', 'item', 'level and the price'], ['item', 'line', 'in'], ['item', 'order', 'the'], ['item', 'line', 'it goes'], ['line', 'item', 'buyer who paid in full checks the stock level and the price']]);
  const g = layout(m, 'v'), said = check(m, 'v').map(p => p.message);
  assert.deepEqual(said.filter(t => / lies on edge /.test(t)), [], 'no label on a line');
  assert.equal(said.length, 3, 'three crossings, as the wider gap of the release before drew'); assert.ok(said.every(t => / cross$/.test(t)), said.join(' | '));
  assert.ok(g.bounds.w < 1397, `narrower than the release before: ${Math.round(g.bounds.w)} px`);
  // (the try that takes the label off its line widens the view by 26%, from 1046 px: under the 30% such a try may cost)
  assert.ok(g.bounds.w < 1330, `${Math.round(g.bounds.w)} px wide`);
});

test('a label of a line through two gaps that is still not drawn with its gap in full is given the gap of the release before: it is drawn', () => {
  // three flows from Line to Item run 18 px apart through the gap before Order and the gap after it. The longest label
  // found no room, its gap took the label's width, the two placed labels moved to the middle of the longer run, and it
  // found none again: no gap had been cut short, so there was nothing to give in full
  const m = flows([['order', 'item', 'before it goes'], ['line', 'item', 'the price list before it goes on to the depot'], ['line', 'item', 'it goes on to the depot that holds the item for the buyer who paid in'], ['buyer', 'order', 'depot that holds'], ['line', 'item', 'it goes on']]);
  const g = layout(m, 'v');
  assert.deepEqual(g.edges.filter(e => !e.lbl).map(e => e.id), [], 'every label is drawn');
  assert.deepEqual(check(m, 'v').map(p => p.message), []);
  assert.ok(g.bounds.w <= 1090, `no wider than the release before: ${Math.round(g.bounds.w)} px`);
});

// four states and their transitions, [from, to, trigger] each
const NAMES = ['order', 'line', 'item', 'buyer', 'stock'];
const machine = (n, lines) => ({ schemaVersion: 2, nodes: NAMES.slice(0, n).map(id => ({ id, type: 'uml.State', label: id[0].toUpperCase() + id.slice(1) })),
  edges: lines.map(([from, to, trigger], k) => ({ id: 'e' + k, type: 'uml.Transition', from, to, ...(trigger ? { props: { trigger } } : {}) })), views: [{ id: 'v', diagram: 'uml.state-machine', nodeIds: NAMES.slice(0, n) }] });

test('of two pictures that weigh the same the one with fewer labels not drawn is kept: a label the release before drew is drawn', () => {
  // the first picture has one label with no room; the picture with room for it draws every label, two of them placed by
  // the late tries (off every line, nothing for check() to say), which weigh what the one not drawn weighs: it was thrown away
  const m = machine(4, [['order', 'line', 'the depot that'], ['order', 'item', 'before it goes on to the depot that holds the'], ['order', 'buyer', 'holds the item'], ['line', 'item', 'it goes'],
    ['line', 'item', 'the buyer who paid in full checks the stock level and'], ['line', 'order', 'the depot that'], ['order', 'item', 'before'], ['order', 'line']]);
  const g = layout(m, 'v');
  assert.deepEqual(g.edges.filter(e => e.label && !e.lbl).map(e => e.label), [], 'every label is drawn');
  assert.deepEqual(check(m, 'v').map(p => p.message), []);
});

test('on a tie the picture with fewer labels not drawn is kept only where check() has no more to say of it: no label is drawn on another line for it', () => {
  // a picture that drew the label the first one lost, and two labels on other lines with it, weighs what the first weighs:
  // kept on the tie, it left the view 1684 px wide with those two for check() to say. The view is clear at 1477 px
  const m = machine(5, [['item', 'order', 'paid in full checks the stock level and the price list before it goes on to the'], ['line', 'order', 'for the buyer who'], ['item', 'buyer', 'the price list before it goes on to the depot'],
    ['item', 'line', 'goes on to the depot that holds the item for the buyer'], ['line', 'order', 'and the'], ['item', 'line', 'that holds the item for the buyer who paid in full checks the stock level and the'], ['stock', 'buyer', 'the'], ['item', 'stock', 'paid in'],
    ['item', 'order', 'the stock level and the price list before it goes on to the depot that holds the item']]);
  const g = layout(m, 'v');
  assert.deepEqual(g.edges.filter(e => e.label && !e.lbl).map(e => e.label), [], 'every label is drawn');
  assert.deepEqual(check(m, 'v').map(p => p.message), []);
  assert.ok(g.bounds.w < 1500, `${Math.round(g.bounds.w)} px wide`);
  // and where it has one sentence more, no more: a picture that drew the lost label on the line Item to Buyer was kept
  // at 1402 px, and the view is clear at 1641 px (the two views above are refused at two sentences more)
  const m1 = machine(4, [['line', 'order', 'goes on to the depot that holds the'], ['item', 'line', 'the depot that holds the item for the buyer who'], ['line', 'order', 'depot that holds'], ['order', 'item', 'list before it goes on to the depot that holds the item'],
    ['line', 'item', 'that holds the item for the buyer who paid in full checks the stock level'], ['item', 'buyer', 'buyer who paid in full checks the stock level and the price list before it'], ['item', 'buyer', 'goes on to']]);
  assert.deepEqual([layout(m1, 'v').edges.filter(e => e.label && !e.lbl).length, check(m1, 'v').map(p => p.message)], [0, []]);
});

test('a state machine keeps its first picture where the plain one draws fewer of its labels: a label the release before drew is drawn', () => {
  // src/typed/layout.js lays a view that nests (a state machine) and leaves check() something to say out the plain way too, and took that picture
  // where it left less to say. A label on a line is said and counted; one not drawn was not counted there, so the plain
  // picture that lost the trigger of Line to Item (1324 px) beat the one that drew every label with one on a line
  const m = machine(5, [['line', 'item', 'the stock level and the price list before it goes on to the depot'], ['order', 'item', 'level and the price list before it'], ['stock', 'order', 'it'], ['line', 'item', 'that holds'], ['line', 'order', 'full checks'],
    ['order', 'item'], ['line', 'item', 'price list before it goes on to the depot that'], ['line', 'order', 'the stock level and'], ['stock', 'line', 'full checks the stock level and the price']]);
  const g = layout(m, 'v'), said = check(m, 'v').map(p => p.message);
  assert.deepEqual(g.edges.filter(e => e.label && !e.lbl).map(e => e.label), [], 'every label is drawn');
  assert.ok(said.length <= 1 && said.every(t => / lies on edge /.test(t)), `one label on a line at most: ${said.join(' | ')}`);
  assert.ok(g.bounds.w < 1972, `no wider than the release before: ${Math.round(g.bounds.w)} px`);
});

test('on a tie a map keeps its picture too where the other has more for check() to say: no two lines cross for a label', () => {
  // six cards and ten lines with labels: the picture that drew every label crossed two lines the first picture kept apart,
  // at 1536 px where the map was 1433 px wide
  const m = { schemaVersion: 2, nodes: [['order', 'external'], ['line', 'external'], ['item', 'queue'], ['buyer', 'service'], ['stock', 'store'], ['price', 'external']].map(([id, kind]) => ({ id, label: id[0].toUpperCase() + id.slice(1), kind })),
    edges: [['price', 'order', 'who paid in full checks the stock'], ['price', 'buyer', 'list before it goes'], ['order', 'buyer', 'holds the item'], ['price', 'buyer', 'goes on to the depot that holds the'], ['order', 'line', 'for the buyer who'],
      ['stock', 'price', 'depot that holds the'], ['line', 'buyer', 'on to the depot'], ['buyer', 'price', 'the price list before it goes on to'], ['buyer', 'order', 'and'], ['buyer', 'stock', 'checks']].map(([from, to, label]) => ({ from, to, label })),
    views: [{ id: 'v', nodeIds: ['order', 'line', 'item', 'buyer', 'stock', 'price'] }] };
  const g = layout(m, 'v'), said = check(m, 'v').map(p => p.message);
  assert.deepEqual(said.filter(t => / cross$/.test(t)), [], said.join(' | '));
  assert.ok(g.bounds.w < 1500, `${Math.round(g.bounds.w)} px wide`);
});

test('a try with the labels in full made for a label on a line alone is kept where the view grows by no more than 30% and crosses no more', () => {
  // (the view of the test above 'a label left on other lines ...' grows by 26% and keeps its wider gap)
  // a view with nothing for check() to say stays as wide as it was: in one of the ways it is laid out two labels lay on
  // lines, the gap in full took them off at 1570 px, and that picture, as clean as the first, was taken for it
  const m = machine(5, [['item', 'order', 'full checks the stock level and the price'], ['order', 'item', 'for the buyer who paid in full checks the stock level and the price list before it'], ['order', 'item', 'level'], ['order', 'line', 'for the'], ['order', 'item', 'before it goes']]);
  const g = layout(m, 'v');
  assert.deepEqual([g.edges.filter(e => e.label && !e.lbl).length, check(m, 'v').length], [0, 0]);
  assert.ok(g.bounds.w < 1100, `${Math.round(g.bounds.w)} px wide`);
  // and a label off its line is not paid for with a crossing: seven crossings and one label on a line, not eight crossings
  const f = { schemaVersion: 2, nodes: [{ id: 'order', type: 'dfd.Process', label: 'Order' }, { id: 'line', type: 'dfd.Process', label: 'Line' }, { id: 'item', type: 'dfd.Process', label: 'Item' }, { id: 'buyer', type: 'dfd.DataStore', label: 'Buyer' }, { id: 'stock', type: 'dfd.ExternalEntity', label: 'Stock' }],
    edges: [['order', 'line', 'buyer'], ['order', 'item', 'paid in full checks'], ['buyer', 'stock', 'the'], ['item', 'line', 'before it goes on to the depot that holds the item'], ['item', 'buyer', 'the depot that holds'], ['order', 'line', 'the buyer'],
      ['order', 'line', 'to the depot that holds the item for the buyer who paid in full checks the stock'], ['line', 'order', 'and the price list before it goes on to the depot that'], ['order', 'item', 'the'], ['order', 'line', 'and the price list before it goes on to the depot that']]
      .map(([from, to, label], k) => ({ id: 'e' + k, type: 'dfd.DataFlow', from, to, label })), views: [{ id: 'v', diagram: 'dfd', nodeIds: ['order', 'line', 'item', 'buyer', 'stock'] }] };
  const said = check(f, 'v').map(p => p.message);
  assert.deepEqual([said.filter(t => / cross$/.test(t)).length, said.filter(t => / lies on edge /.test(t)).length, said.length], [7, 1, 8], said.join(' | '));
  // the bound is 30%: a try that takes this view from 832 px to 1090 px, 31% more, is not kept
  const d = { schemaVersion: 2, nodes: NAMES.slice(0, 4).map(id => ({ id, type: 'dfd.Process', label: id[0].toUpperCase() + id.slice(1) })),
    edges: [['order', 'item', 'depot'], ['order', 'line'], ['order', 'line', 'before it goes on to the depot that holds the item for the buyer who paid in full'], ['order', 'buyer', 'checks the'], ['order', 'item', 'the item for the'], ['item', 'line', 'it goes']]
      .map(([from, to, label], k) => ({ id: 'e' + k, type: 'dfd.DataFlow', from, to, ...(label && { label }) })), views: [{ id: 'v', diagram: 'dfd', nodeIds: NAMES.slice(0, 4) }] };
  const dl = layout(d, 'v');
  assert.deepEqual([dl.edges.filter(e => e.label && !e.lbl).length, check(d, 'v').length], [0, 0]);
  assert.ok(dl.bounds.w < 900, `${Math.round(dl.bounds.w)} px wide`);
  // a label not drawn is worth any width: its try grows this view by 57%, to 1228 px, and is kept (1522 px in the release before)
  const n = machine(5, [['item', 'order', 'the price'], ['buyer', 'stock', 'holds the item'], ['item', 'line', 'the'], ['item', 'order', 'level and the price list before it goes on to the depot that holds the item for the'],
    ['item', 'order', 'that holds the item for the buyer who paid in full checks the stock level'], ['stock', 'order', 'the'], ['buyer', 'line', 'for the buyer who paid in']]);
  const h = layout(n, 'v');
  assert.deepEqual([h.edges.filter(e => e.label && !e.lbl).length, check(n, 'v').length], [0, 0]);
  assert.ok(h.bounds.w < 1300, `${Math.round(h.bounds.w)} px wide`);
  // and a try made where a label is not drawn and another lies on a line is one for the label not drawn: no bound is on it
  // (held to 30%, that try was let go and the view came out 2458 px wide)
  const b = machine(5, [['line', 'buyer'], ['line', 'order', 'item for the buyer who paid in full checks the stock level'], ['line', 'order', 'item for the buyer who paid in full checks the'], ['line', 'order', 'the item for the buyer who paid in full checks the stock level and the'],
    ['item', 'order'], ['line', 'order', 'goes on to the depot that holds the item for the buyer who paid'], ['item', 'buyer', 'level and the price list before'], ['line', 'item', 'level and the price list before it goes on to the'],
    ['line', 'order', 'to the depot that holds the item for the buyer'], ['order', 'stock', 'full checks the stock level and the price list'], ['item', 'order', 'depot that']]);
  const bl = layout(b, 'v');
  assert.equal(bl.edges.filter(e => e.label && !e.lbl).length, 0, 'every label is drawn');
  assert.ok(bl.bounds.w < 2300, `${Math.round(bl.bounds.w)} px wide`);
});

test('a picture of the far ways that draws a label the first picture lost is taken with as many crossings: a deployment view draws every label', () => {
  // the far ways' picture was taken only with fewer crossings. Here both cross once, and the first had no room for one of
  // the two labels between Line and Order, which the release before drew
  const m = { schemaVersion: 2, nodes: [{ id: 'order', type: 'uml.Device', label: 'Order' }, { id: 'line', type: 'uml.Node', label: 'Line' }, { id: 'item', type: 'uml.Device', label: 'Item' }, { id: 'buyer', type: 'uml.Device', label: 'Buyer' }],
    edges: [['order', 'buyer', 'the buyer'], ['line', 'item', 'stock level and the price list before it goes on to the depot that holds the'], ['line', 'order', 'on to the depot that holds the item for the buyer who paid in full checks the'],
      ['line', 'order', 'the buyer who paid in full checks the stock level and the price list before it'], ['item', 'buyer', 'holds the item for the buyer who paid in full'], ['order', 'item', 'on to the depot that holds the item for the'],
      ['line', 'item', 'for the buyer who paid in full checks the stock'], ['order', 'item', 'the depot that']].map(([from, to, label], k) => ({ id: 'e' + k, type: 'uml.CommunicationPath', from, to, label })),
    views: [{ id: 'v', diagram: 'uml.deployment', nodeIds: ['order', 'line', 'item', 'buyer'] }] };
  const g = layout(m, 'v'), said = check(m, 'v').map(p => p.message);
  assert.deepEqual(g.edges.filter(e => e.label && !e.lbl).map(e => e.label), [], 'every label is drawn');
  assert.equal(said.length, 1, said.join(' | ')); assert.match(said[0], / cross$/);
});

test('with as many crossings the far ways\' picture is taken only for a label the first picture lost: a view that draws every label keeps its picture', () => {
  // ten paths between three nodes, every label drawn. Taken for fewer other issues alone, the far ways' picture drew four
  // crossings here where the view has none
  const m = { schemaVersion: 2, nodes: [['order', 'Order'], ['line', 'Line'], ['item', 'Item']].map(([id, label]) => ({ id, type: 'uml.Node', label })),
    edges: [['order', 'line'], ['order', 'line', 'and the price list'], ['line', 'item'], ['order', 'line', 'level and the price list before it'], ['order', 'line', 'to the depot that'], ['order', 'item', 'list before it goes on to'],
      ['order', 'line', 'holds the item for the buyer who paid in full'], ['order', 'item', 'and'], ['order', 'line', 'level and the price list before it goes on to the depot that holds the item'], ['order', 'line', 'checks']]
      .map(([from, to, label], k) => ({ id: 'e' + k, type: 'uml.CommunicationPath', from, to, ...(label && { label }) })),
    views: [{ id: 'v', diagram: 'uml.deployment', nodeIds: ['order', 'line', 'item'] }] };
  const g = layout(m, 'v'), said = check(m, 'v').map(p => p.message);
  assert.deepEqual(g.edges.filter(e => e.label && !e.lbl).map(e => e.label), [], 'every label is drawn');
  assert.deepEqual(said.filter(t => / cross$/.test(t)), [], said.join(' | '));
});

test('three more choices of the typed layout weigh a label not drawn, and a tie is the smaller picture\'s', () => {
  const drawnAll = g => assert.deepEqual(g.edges.filter(e => (e.label || (e.props || {}).trigger) && !e.lbl).map(e => e.id), [], 'every label is drawn');
  // the picture with each side's own gap is taken where it draws more of the labels and no more lines on one line: it
  // was refused for one crossing, and the second name from Item to Line, which the release before drew, was not drawn
  const C = (id, label) => ({ id, type: 'uml.Class', label }), names = [['item', 'line', 'goes on to the depot that holds the item for the buyer who paid in'], ['order', 'line', 'who paid in full checks the stock level and'],
    ['order', 'line', 'the stock level'], ['order', 'line', 'stock level and the price list before it goes on to the depot that holds'], ['order', 'line', 'and'], ['item', 'line', 'on to the depot that holds the item for the buyer who paid'],
    ['order', 'line', 'list before it goes on to the'], ['order', 'item', 'the item']];
  const cls = { schemaVersion: 2, nodes: NAMES.map(id => C(id, id[0].toUpperCase() + id.slice(1))), edges: names.map(([from, to, label], k) => ({ id: 'e' + k, type: 'uml.Association', from, to, label })),
    views: [{ id: 'v', diagram: 'uml.class', nodeIds: NAMES }] };
  const gc = layout(cls, 'v'); drawnAll(gc);
  assert.deepEqual(check(cls, 'v').map(p => p.message.replace(/^.*?: /, '')), ['edges Item→Line and Item→Line cross'], 'and one crossing is what it costs');
  assert.ok(gc.bounds.w <= 899, `no wider for it: ${Math.round(gc.bounds.w)} px`);
  // only where it is no larger: in this state machine the own-gap picture drew the label too, 185 px wider and with a
  // crossing more, and taken for the label it kept the wider gaps from being tried, which draw every label with five crossings
  const big = machine(5, [['line', 'item', 'list before it goes on to the depot that holds the'], ['line', 'item', 'the'], ['line', 'item', 'in'], ['line', 'item', 'to the depot that holds the item for the buyer who'],
    ['item', 'buyer', 'full checks the stock level and the price list before it goes on'], ['item', 'line'], ['order', 'item', 'checks the stock level'],
    ['line', 'order', 'in full checks the stock level and the price list before it goes on to the'], ['line', 'order', 'that holds the']]);
  drawnAll(layout(big, 'v'));
  assert.equal(check(big, 'v').length, 5, 'five crossings, not the six of the larger picture');
  // the try without the port swap is not taken where it draws fewer of the labels: it was, by what check() says alone, and
  // the picture that went on from it was 1563 px wide where this one is 1383 (the release before: 2098)
  const swap = machine(5, [['buyer', 'order', 'before it goes on to the depot that holds the item for the'], ['order', 'line'], ['stock', 'order', 'depot that holds the item for the buyer who paid in full checks'], ['item', 'stock', 'for the buyer who'],
    ['order', 'item', 'depot that holds the item for the buyer'], ['item', 'line'], ['order', 'item', 'price list before it goes on to the depot that holds the'], ['order', 'line'], ['order', 'line', 'it goes on to'], ['order', 'line', 'checks the stock level and the price']]);
  const gs = layout(swap, 'v'); drawnAll(gs);
  assert.ok(gs.bounds.w < 1500, `the narrower picture: ${Math.round(gs.bounds.w)} px`);
  assert.equal(check(swap, 'v').length, 3, 'with the three crossings every picture of it has');
  // a view laid out a second time with no end sides kept the second picture on a tie whatever its size: with nothing for
  // check() to say of either, this one was 2060 px wide where its first picture is 1376 (the release before: 1396)
  const tie = machine(5, [['line', 'order', 'on'], ['line', 'order', 'holds the item for the buyer who paid'], ['line', 'item', 'holds the item for the buyer who paid in full'], ['line', 'order', 'before it goes on to the depot that holds the'],
    ['line', 'order', 'goes on to the depot that holds the item for the buyer'], ['stock', 'order', 'depot that holds the item for'], ['item', 'stock'], ['line', 'order', 'level and the price list before it goes'],
    ['line', 'item', 'holds the item for the buyer who paid in full checks the stock level and the price']]);
  const gt = layout(tie, 'v'); drawnAll(gt);
  assert.deepEqual(check(tie, 'v'), [], 'nothing to say of it');
  assert.ok(gt.bounds.w < 1500, `the smaller of the two: ${Math.round(gt.bounds.w)} px`);
  // and where the picture without end sides is the smaller it is still the one taken (1540 px, the first 1798)
  const tie2 = machine(5, [['order', 'item'], ['order', 'item', 'full checks the stock level and the price'], ['line', 'order', 'goes on to the depot that holds the item for the buyer who paid in full checks the'], ['item', 'line', 'on to the depot'], ['item', 'line', 'the price list before it goes on'], ['order', 'item', 'the price list before'], ['line', 'order', 'stock level and the'], ['buyer', 'item'], ['item', 'order']]);
  const g2 = layout(tie2, 'v'); drawnAll(g2);
  assert.deepEqual(check(tie2, 'v'), []);
  assert.ok(g2.bounds.w < 1600, `the smaller of the two: ${Math.round(g2.bounds.w)} px`);
  // the smaller by area, not by width: this one's first picture is the wider of the two and the smaller (1504 x 219 px, the
  // other 1222 x 280)
  const tie3 = machine(4, [['item', 'line', 'price list before it goes on to the depot that holds the item for'], ['order', 'item'], ['item', 'order', 'checks'], ['item', 'line', 'in full checks the stock level and the'],
    ['item', 'line', 'in full'], ['order', 'line', 'price list'], ['item', 'line', 'and the price list before it goes on to the depot'], ['item', 'line']]);
  const g3 = layout(tie3, 'v'); drawnAll(g3);
  assert.ok(g3.bounds.h < 250 && g3.bounds.w > 1400, `the smaller by area: ${Math.round(g3.bounds.w)} x ${Math.round(g3.bounds.h)} px`);
});

test('a row-top picture is weighed by its labels first: a class view keeps an association\'s name for one crossing', () => {
  // a view with rows of mixed heights is laid out with each node at its row's top too, and that picture was taken or
  // refused by what check() says in the order lines on one line, crossings, everything: a label not drawn is one sentence
  // as a crossing is and counted a place later, so the picture with no crossing and a name missing won both ways
  const P = (id, label) => ({ id, type: 'uml.Property', label });
  const view = (nodes, lines) => ({ schemaVersion: 2, nodes, edges: lines.map(([from, to, label], k) => ({ id: 'a' + k, type: 'uml.Association', from, to, ...(label ? { label } : {}) })),
    views: [{ id: 'v', diagram: 'uml.class', nodeIds: nodes.map(n => n.id) }] });
  const all = (m, wide) => { const g = layout(m, 'v');
    assert.deepEqual(g.edges.filter(e => e.label && !e.lbl).map(e => e.label), [], 'every name is drawn');
    assert.deepEqual(check(m, 'v').map(p => /cross$/.test(p.message)), [true], 'and one crossing is what it costs');
    assert.ok(g.bounds.w <= wide, `no wider than ${wide} px: ${Math.round(g.bounds.w)}`); };
  // the row-top picture alone draws the name (the release before drew it 892 px wide; this is 808)
  all(view([{ id: 'order', type: 'uml.Class', label: 'Order' }, { id: 'line', type: 'uml.Class', label: 'Line', members: [P('line.level', 'level')] },
    { id: 'item', type: 'uml.Class', label: 'Item', members: [P('item.level', 'level'), P('item.price', 'price')] }],
  [['item', 'order', 'depot'], ['line', 'order', 'on'], ['line', 'order', 'the buyer'], ['line', 'item', 'the price list before'], ['line', 'order', 'item for the']]), 808);
  // the row-top picture alone loses a name, and is not taken (the release before: 1042 px; this is 748)
  all(view([{ id: 'order', type: 'uml.Class', label: 'Order' }, { id: 'line', type: 'uml.Class', label: 'Line', members: [P('line.level', 'level'), P('line.price', 'price'), P('line.it', 'it')] },
    { id: 'item', type: 'uml.Class', label: 'Item' }],
  [['line', 'order', 'full checks the stock level'], ['order', 'item'], ['line', 'order'], ['item', 'line', 'buyer'], ['item', 'line', 'stock level and'], ['item', 'order'], ['item', 'order', 'for'], ['item', 'order', 'the'],
    ['item', 'order', 'goes'], ['line', 'order', 'full']]), 748);
  // the same rule decides between the own-gap picture's two row placements: weighed by crossings first, the row-top one was
  // taken with a name missing (856 x 203 px for 861 x 217 with every name)
  const ids = (nodes, lines) => ({ schemaVersion: 2, nodes, edges: lines.map(([id, from, to, label]) => ({ id, type: 'uml.Association', from, to, ...(label ? { label } : {}) })),
    views: [{ id: 'v', diagram: 'uml.class', nodeIds: nodes.map(n => n.id) }] });
  const own = ids([{ id: 'n0', type: 'uml.Class', label: 'Order' }, { id: 'n1', type: 'uml.Class', label: 'Line', members: [P('n1.m0', 'the')] }, { id: 'n2', type: 'uml.Class', label: 'Item' }],
    [['e1', 'n1', 'n0', 'list before it goes'], ['e5', 'n1', 'n2', 'item'], ['e3', 'n1', 'n0', 'stock level and the price list before it goes'],
      ['e2', 'n1', 'n0', 'paid in full checks the stock level and the price list before it goes on'], ['e6', 'n2', 'n0', 'depot that holds the item for the buyer who paid in full checks the stock'],
      ['e0', 'n1', 'n0', 'who paid in full checks the stock level and the price list before'], ['e4', 'n1', 'n2', 'it goes on to the depot that holds the']]);
  assert.deepEqual(layout(own, 'v').edges.filter(e => e.label && !e.lbl).map(e => e.label), [], 'the own-gap picture keeps every name');
  // and a name is not worth two lines on one line, in the row-top choice or the own-gap take: this view leaves one name out
  const M = (n, ...ls) => ls.map((l, k) => P(`${n}.m${k}`, l));
  const one = ids([{ id: 'n0', type: 'uml.Class', label: 'Order', members: M('n0', 'the', 'before', 'on', 'depot', 'the') }, { id: 'n1', type: 'uml.Class', label: 'Line', members: M('n1', 'the', 'before', 'on', 'depot', 'the') },
    { id: 'n2', type: 'uml.Class', label: 'Item' }, { id: 'n3', type: 'uml.Class', label: 'Buyer', members: M('n3', 'and', 'list', 'goes', 'the') }],
  [['e2', 'n0', 'n1', 'item for the buyer who paid in full checks the stock level and the'], ['e1', 'n0', 'n2', 'stock level'], ['e3', 'n0', 'n1', 'the'],
    ['e0', 'n0', 'n2', 'level and the price list before it goes on to the depot that holds the item'], ['e4', 'n1', 'n2']]);
  assert.deepEqual(check(one, 'v').filter(p => /share a line$/.test(p.message)), [], 'no two lines on one line');
  assert.ok(layout(one, 'v').edges.filter(e => e.label && !e.lbl).length <= 1, 'for at most the one name that has no room');
});
