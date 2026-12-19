// BPMN: a pool's or a lane's border runs unbroken where a flow crosses it. Every line is drawn on a halo of the stage's
// colour, so a border drawn only under the lines lost a 6 px gap at each crossing; the borders are drawn again over the
// lines. Asserts on the markup the view builds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
