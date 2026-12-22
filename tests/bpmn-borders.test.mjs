// BPMN: a pool's or a lane's border runs unbroken where a flow crosses it. Every line is drawn on a halo of the stage's
// colour, so a border drawn only under the lines lost a 6 px gap at each crossing; the borders are drawn again over the
// lines. Asserts on the markup the view builds.
//
// That second pass is painted after the nodes as well (the page has no layer between the lines and the nodes), so it stops
// at a node that stands on a border: drawn whole, the border ran across the node's card. A task comes to stand on one where
// the lane after its own opens with an expanded sub-process (tests/fixtures/bpmn-border-task.json, its task pinned where it
// is drawn), and wherever a node is moved there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { diagramOf } from '../src/core/registry.js';
import '../src/typed/edit.js';
import '../src/map/typed.js';
import { layout } from '../src/map/api.js';
import { mapContext } from '../src/map/context.js';
import '../src/bpmn/process.js';

const N = (id, type, label, more = {}) => ({ id, type: 'bpmn.' + type, ...(label ? { label } : {}), ...more });
const F = (id, from, to, type = 'SequenceFlow', more = {}) => ({ id, type: 'bpmn.' + type, from, to, ...more });
const LANE = id => ({ id, type: 'bpmn.Lane', label: id.toUpperCase() });
const model = (nodes, edges, more = {}) => ({ schemaVersion: 2, nodes, edges, views: [{ id: 'v', diagram: 'bpmn', nodeIds: nodes.map(n => n.id), ...more }] });
const attrs = tag => Object.fromEntries([...tag.matchAll(/ ([a-z-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));

for (const direction of ['right', 'down']) test(`a sequence flow from lane to lane leaves the lane border whole (${direction})`, () => {
  const m = model([N('p', 'Participant', 'Shop', { members: [LANE('sales'), LANE('store')] }), N('s', 'StartEvent', 'Order in', { parent: 'sales' }), N('t1', 'Task', 'Take the order', { parent: 'sales' }),
    N('t2', 'Task', 'Pick the book', { parent: 'store' }), N('e', 'EndEvent', 'Sent', { parent: 'store' })], [F('f1', 's', 't1'), F('f2', 't1', 't2'), F('f3', 't2', 'e')], { direction });
  const g = layout(m, 'v'), a = g.bands.find(b => b.id === 'sales'), b = g.bands.find(x => x.id === 'store');
  assert.ok(a && b, 'two lanes as bands');
  // the test means something only if a line crosses the border the two lanes share
  const flat = Math.abs(a.x - b.x) < 1, at = flat ? Math.max(a.y, b.y) : Math.max(a.x, b.x), k = flat ? 1 : 0;
  const crossing = g.edges.find(e => e.pts && e.pts.slice(1).some((q, i) => Math.min(e.pts[i][k], q[k]) < at && Math.max(e.pts[i][k], q[k]) > at));
  assert.ok(crossing, 'a flow crosses the border between the lanes');
  const s = mapContext(m).buildView('v').markup;
  const under = [...s.matchAll(/<rect class="bz-(?:pool|lane)"[^>]*>/g)].map(x => attrs(x[0])), over = [...s.matchAll(/<rect class="bz-border"[^>]*>/g)].map(x => attrs(x[0]));
  assert.equal(under.length, 3, 'the pool and its two lanes under the lines');
  assert.equal(over.length, 3, 'and each again over them');
  const key = r => [r.x, r.y, r.width, r.height, r.stroke, r['stroke-width'], r.fill].join(' ');
  assert.deepEqual(over.map(key), under.map(key), 'the same strokes');
  assert.ok(over.every(r => r['data-o'] === undefined), 'nothing to select in the copy');
  const i = s.indexOf('<g class="bz-borders" pointer-events="none" aria-hidden="true">');
  assert.ok(i > 0, 'in a group nothing hits and nothing reads');
  assert.ok(i > s.lastIndexOf('class="halo"'), 'drawn after every line\'s halo, which would rub a gap out of it');
  assert.ok(i > s.lastIndexOf('<g class="node '), 'and after the nodes, as the labels outside are');
  // the header strips' closing lines too
  assert.equal((s.slice(i).match(/<path d="M[^"]*" class="bz-border"/g) || []).length, 3);
});

test('a view with no pool draws no border group', () => {
  const m = model([N('s', 'StartEvent', 'Go'), N('t', 'Task', 'Do'), N('e', 'EndEvent', 'Done')], [F('f1', 's', 't'), F('f2', 't', 'e')]);
  assert.doesNotMatch(mapContext(m).buildView('v').markup, /bz-borders|bz-border/);
});

// what the second pass strokes, read from the markup: each whole border's four sides and each stretch of a split one
const strokes = s => { const i = s.indexOf('<g class="bz-borders"'), part = i < 0 ? '' : s.slice(i, s.indexOf('</g>', i)), out = [];
  for (const r of part.matchAll(/<rect class="bz-border"[^>]*>/g)) { const a = attrs(r[0]), [x, y, w, h] = [a.x, a.y, a.width, a.height].map(Number); out.push([x, y, x + w, y], [x, y + h, x + w, y + h], [x, y, x, y + h], [x + w, y, x + w, y + h]); }
  for (const p of part.matchAll(/<path [^>]*>/g)) for (const q of attrs(p[0]).d.matchAll(/M(-?[\d.]+) (-?[\d.]+)([HV])(-?[\d.]+)/g)) out.push(q[3] === 'H' ? [+q[1], +q[2], +q[4], +q[2]] : [+q[1], +q[2], +q[1], +q[4]]);
  return out; };
// a stroke over a node's box: on it or inside it across, and sharing a length of it along
const over = (n, [x1, y1, x2, y2]) => (y1 === y2 ? y1 >= n.y && y1 <= n.y + n.h && Math.max(x1, n.x) < Math.min(x2, n.x + n.w) : x1 >= n.x && x1 <= n.x + n.w && Math.max(y1, n.y) < Math.min(y2, n.y + n.h));
const cards = g => g.nodes.filter(n => !n.holder && n.shape !== 'bpmn-pool' && n.shape !== 'bpmn-lane');
// the points where a flow crosses a side of a band, outside every node's box
const crossings = g => { const out = [], sides = g.bands.flatMap(b => [[b.x, b.y, b.x + b.w, b.y], [b.x, b.y + b.h, b.x + b.w, b.y + b.h], [b.x, b.y, b.x, b.y + b.h], [b.x + b.w, b.y, b.x + b.w, b.y + b.h]]);
  for (const e of g.edges) for (let i = 1; i < (e.pts || []).length; i++) { const [ax, ay] = e.pts[i - 1], [bx, by] = e.pts[i];
    for (const [x1, y1, x2, y2] of sides) { const p = y1 === y2 ? (ax === bx && Math.min(ay, by) < y1 && Math.max(ay, by) > y1 && ax > x1 && ax < x2 ? [ax, y1] : null) : (ay === by && Math.min(ax, bx) < x1 && Math.max(ax, bx) > x1 && ay > y1 && ay < y2 ? [x1, ay] : null);
      if (p && !cards(g).some(n => p[0] > n.x - 3 && p[0] < n.x + n.w + 3 && p[1] > n.y - 3 && p[1] < n.y + n.h + 3)) out.push(p); } }
  return out; };
const on = ([px, py], [x1, y1, x2, y2]) => (y1 === y2 ? Math.abs(py - y1) < .01 && px >= x1 && px <= x2 : Math.abs(px - x1) < .01 && py >= y1 && py <= y2);

for (const direction of ['right', 'down']) test(`the second pass stops at a task that stands on a lane border, and is whole beside it (${direction})`, () => {
  const m = JSON.parse(readFileSync(new URL('./fixtures/bpmn-border-task.json', import.meta.url), 'utf8')); m.views[0].direction = direction;
  const g = layout(m, 'desk'), k = direction === 'down' ? 0 : 1, [A, S, B, T] = k ? ['y', 'h', 'x', 'w'] : ['x', 'w', 'y', 'h'], task = g.byId.sort, sorting = g.bands.find(b => b.id === 'sorting'), loading = g.bands.find(b => b.id === 'loading');
  // the premise: the pinned task stands on the border its lane shares with the next (were the lanes laid out to keep it off,
  // this would say so: the test after this one puts a task on a border itself)
  const at = loading[A]; assert.ok(Math.abs(sorting[A] + sorting[S] - at) < 1 && task[A] + 1 < at && task[A] + task[S] - 1 > at, `the task stands on the border at ${at}: ${task[A]}..${task[A] + task[S]}`);
  assert.deepEqual(m.views[0].layout, { sort: [2, 1] }, 'and it is pinned');
  const s = mapContext(m).buildView('desk').markup, drawn = strokes(s);
  assert.ok(s.indexOf('<g class="bz-borders"') > s.lastIndexOf('<g class="node '), 'the second pass is painted after the nodes');
  for (const n of cards(g)) assert.deepEqual(drawn.filter(q => over(n, q)), [], `no stroke of it runs over ${n.id}`);
  // the border the task stands on: drawn again up to the task and from it on, a gap no wider than the task and 2 px each side
  const along = drawn.filter(q => q[k] === q[k + 2] && Math.abs(q[k] - at) < .01).map(q => [q[1 - k], q[3 - k]]).sort((p, q) => p[0] - q[0]);
  const before = along.filter(q => q[1] <= task[B]), after = along.filter(q => q[0] >= task[B] + task[T]);
  assert.ok(before.length && after.length, `a stretch each side of the task: ${JSON.stringify(along)}`);
  assert.ok(Math.max(...before.map(q => q[1])) >= task[B] - 2.01 && Math.min(...after.map(q => q[0])) <= task[B] + task[T] + 2.01, 'each ends 2 px from the task');
  assert.ok(Math.min(...before.map(q => q[0])) <= loading[B] + .01 && Math.max(...after.map(q => q[1])) >= loading[B] + loading[T] - .01, 'and they reach the ends of the border');
  // a flow that crosses a border beside the nodes still has the border drawn over its halo
  const xs = crossings(g); assert.ok(xs.length, 'a flow crosses a border');
  for (const p of xs) assert.ok(drawn.some(q => on(p, q)), `the border is drawn again where a flow crosses it at ${p}`);
  // under the lines the borders are whole, the task's card over them
  assert.equal([...s.matchAll(/<rect class="bz-(?:pool|lane)"[^>]*>/g)].length, g.bands.length);
});

for (const direction of ['right', 'down']) test(`a node moved onto a border: the second pass leaves its box out, whatever side it is on (${direction})`, () => {
  const m = model([N('p', 'Participant', 'Shop', { members: [LANE('sales'), LANE('store')] }), N('s', 'StartEvent', 'Order in', { parent: 'sales' }), N('t1', 'Task', 'Take the order', { parent: 'sales' }),
    N('t2', 'Task', 'Pick the book', { parent: 'store' }), N('e', 'EndEvent', 'Sent', { parent: 'store' })], [F('f1', 's', 't1'), F('f2', 't1', 't2'), F('f3', 't2', 'e')], { direction });
  const T = diagramOf(m.views[0]), g = layout(m, 'v'), store = g.bands.find(b => b.id === 'store'), pool = g.bands.find(b => b.id === 'p'), [A, S, B, W] = direction === 'down' ? ['x', 'w', 'y', 'h'] : ['y', 'h', 'x', 'w'];
  const whole = strokes(T.draw(g).over); assert.equal(whole.length, 3 * 5, 'no node on a border: three whole borders and their header strips');
  // the task onto the border between the lanes, the end event onto the pool's far side, the start event onto a header strip's line
  const t2 = g.byId.t2, e = g.byId.e, st = g.byId.s; t2[A] = store[A] - t2[S] / 2; e[B] = pool[B] + pool[W] - e[W] / 2; st[B] = store.head[B] + store.head[W] - st[W] / 2; st[A] = store[A] + 30;
  const drawn = strokes(T.draw(g).over);
  for (const n of [t2, e, st]) { assert.ok(whole.some(q => over(n, q)), `the premise: a border runs under ${n.id}`); assert.deepEqual(drawn.filter(q => over(n, q)), [], `no stroke of the second pass runs over ${n.id}`); }
  // nothing else is lost: all that the whole borders drew and the split ones do not lies within 2 px of one of the three boxes
  const len = qs => qs.reduce((t, [x1, y1, x2, y2]) => t + Math.abs(x2 - x1) + Math.abs(y2 - y1), 0), lost = len(whole) - len(drawn);
  const most = [t2, e, st].reduce((t, n) => t + 2 * (n.w + n.h + 8), 0);
  assert.ok(lost > 0 && lost <= most, `the second pass lost ${lost} px of stroke, at most ${most} round the three boxes`);
  // a box that covers a whole border leaves nothing of it, and the markup stays well formed
  t2.x = pool.x - 10; t2.y = pool.y - 10; t2.w = pool.w + 20; t2.h = pool.h + 20;
  const none = T.draw(g).over; assert.deepEqual(strokes(none), []); assert.doesNotMatch(none, /d=""/);
});
