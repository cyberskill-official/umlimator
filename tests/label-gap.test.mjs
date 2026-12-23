// The gap between two ranks where lines carry labels (layoutPass's gapAfter and its label room, src/layout/layered.js). Lines
// at one side of a node run 16 px apart there, too close for their labels to stack, so the gap took all of them side by side,
// wherever the lines led: four lines with labels of 252 px opened 1080 px between two ranks, and a box across the gap kept a
// band that wide with nothing in it. Only lines to one row run side by side all the way. Of the others the widest label
// counts in full and each other up to 48 px (LABEL_TRACK), and where a label then finds no room the gap takes the widest
// such label once, or goes back to side by side where that is less (and where a label is then still not drawn, the view is
// laid out once more with the labels in full: the last test). Labels of lines that run closer together than a label is
// high still add up there: the generated view of tests/deployment-stress.json pins that (tests/stage5-fixtures.test.mjs and
// tests/deployment.test.mjs: its three lines 12 to 20 px apart keep the one finding they had, not a label on another line).
// A map's gaps are as they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/typed/draw.js';
import { layoutTyped } from '../src/typed/layout.js';
import { routeAudit } from '../src/layout/audit.js';
import '../src/dfd/dfd.js';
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
});

test('a label left on other lines by the smaller gap is given the gap in full too', () => {
  const m = flows([['line', 'buyer', 'on to'], ['line', 'item', 'level and the price'], ['item', 'line', 'in'], ['item', 'order', 'the'], ['item', 'line', 'it goes'], ['line', 'item', 'buyer who paid in full checks the stock level and the price']]);
  const g = layout(m, 'v'), said = check(m, 'v').map(p => p.message);
  assert.deepEqual(said.filter(t => / lies on edge /.test(t)), [], 'no label on a line');
  assert.equal(said.length, 3, 'three crossings, as the wider gap of the release before drew'); assert.ok(said.every(t => / cross$/.test(t)), said.join(' | '));
  assert.ok(g.bounds.w < 1397, `narrower than the release before: ${Math.round(g.bounds.w)} px`);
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
