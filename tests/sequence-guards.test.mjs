// uml.sequence: an operand's guard and an interaction use's name are read without blotting out what runs under them. Each
// was drawn on a box in the stage's colour, which hid the activation bar or the lifeline's stem behind it. Now each is
// drawn with a halo and no box, and is moved clear of bars and stems where its frame has the room. Asserts on the nodes the
// view lays out and on the SVG the shapes and the view draw.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import { layout } from '../src/map/api.js';
import { mapContext } from '../src/map/context.js';
import { SHAPE } from '../src/draw/shapes.js';
import { guardSize } from '../src/uml/frame.js';
import { sqClear } from '../src/uml/sequence.js';

const LIFE = (id, represents) => ({ id, type: 'uml.Lifeline', label: id, props: { represents } });
const MSG = (id, from, to, label, sort, more = {}) => ({ id, type: 'uml.Message', from, to, label, ...(more.parent ? { parent: more.parent } : {}), props: { sort, ...(more.replyTo ? { replyTo: more.replyTo } : {}) } });
// a desk asks a kitchen for a meal, the kitchen asks a store for stock: both calls are open (their bars run) while an alt
// with two operands and a ref are drawn over them
const model = (guard2 = 'else') => ({ schemaVersion: 2, nodes: [LIFE('guest', 'Guest'), LIFE('desk', 'FrontDesk'), LIFE('kitchen', 'Kitchen'), LIFE('store', 'ColdStore')], edges: [],
  views: [{ id: 'v', diagram: 'uml.sequence', nodeIds: ['guest', 'desk', 'kitchen', 'store'],
    edges: [MSG('m1', 'guest', 'desk', 'order(meal)', 'call'), MSG('m2', 'desk', 'kitchen', 'cook(meal)', 'call'), MSG('m3', 'kitchen', 'store', 'take(stock)', 'call'),
      MSG('m4', 'store', 'kitchen', 'stock', 'reply', { parent: 'a-ok', replyTo: 'm3' }),
      { id: 'u1', type: 'uml.InteractionUse', label: 'Plate the meal', parent: 'a-ok', props: { covers: ['desk', 'kitchen', 'store'] } },
      MSG('m5', 'store', 'kitchen', 'none left', 'reply', { parent: 'a-no', replyTo: 'm3' }),
      MSG('m6', 'kitchen', 'desk', 'result', 'reply', { replyTo: 'm2' }), MSG('m7', 'desk', 'guest', 'served', 'reply', { replyTo: 'm1' })],
    fragments: [{ id: 'a', type: 'uml.CombinedFragment', props: { operator: 'alt' }, members: [{ id: 'a-ok', type: 'uml.InteractionOperand', label: 'in stock' }, { id: 'a-no', type: 'uml.InteractionOperand', label: guard2 }] }] }] });
const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const guardBox = n => { const s = guardSize(n.label); return { x: n.gx, y: n.gy, w: Math.min(s.w, n.x + n.w - n.gx - 2), h: Math.max(14, s.h) }; };

test('sqClear: where it is, when nothing is under it; else the nearest clear place; bars before stems; else where it was', () => {
  assert.equal(sqClear(10, 40, 10, 300, []), 10);
  assert.equal(sqClear(10, 40, 10, 300, [[30, 44, true]]), 44, 'just past the bar');
  assert.equal(sqClear(100, 40, 10, 300, [[120, 134, true]], 100), 80, 'just before it, nearer than past it');
  assert.equal(sqClear(10, 40, 10, 300, [[30, 34, false]]), 34, 'past a stem too');
  assert.equal(sqClear(10, 40, 10, 60, [[30, 34, false]]), 10, 'no room past the stem: it stays, on the stem');
  assert.equal(sqClear(10, 40, 10, 100, [[30, 34, false], [44, 58, true]]), 58, 'no place clear of both: clear of the bar');
  assert.equal(sqClear(10, 40, 10, 60, [[30, 44, true]]), 10, 'no room at all: where it was');
});

test('a guard that would lie on an activation bar is drawn beside it; one with a clear place stays', () => {
  const g = layout(model(), 'v'), o = g.ta, no = g.byId['a-no'], ok = g.byId['a-ok'];
  const part = id => o.frames[0].parts.find(p => p.id === id);
  // the layout's own place for [else] is on the desk's bar: the test means something
  assert.ok(o.bars.some(b => over({ ...guardBox({ ...no, gx: part('a-no').gx }) }, b)), 'laid out on a bar');
  assert.ok(no.gx > part('a-no').gx, 'moved right');
  for (const n of [no, ok]) { const box = guardBox(n);
    assert.ok(!o.bars.some(b => over(box, { x: b.x - 2, y: b.y, w: b.w + 4, h: b.h })), `${n.id}: 2 px or more clear of every bar`);
    assert.ok(!o.stems.some(s => s.x > box.x && s.x < box.x + box.w && s.y1 < box.y + box.h && s.y2 > box.y), `${n.id}: off every stem`);
    assert.ok(box.x >= n.x && box.x + box.w <= n.x + n.w, `${n.id}: inside its operand`); }
});

test('a use\'s name is drawn in a gap between the bars that run through its box', () => {
  const g = layout(model(), 'v'), o = g.ta, u = g.byId.u1, s = SHAPE.use.draw(u);
  const r = /<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)" class="f-name"/.exec(s), box = { x: +r[1], y: +r[2], w: +r[3], h: +r[4] };
  const through = o.bars.filter(b => b.y < u.y + u.h && b.y + b.h > u.y);
  assert.ok(through.length >= 2, 'two bars or more run through the use');
  assert.ok(through.some(b => over({ x: u.x + u.w / 2 - box.w / 2, y: box.y, w: box.w, h: box.h }, b)), 'centred, it would lie on one: the test means something');
  assert.ok(Number.isFinite(u.nx) && Math.abs(u.nx - (u.x + u.w / 2)) > 1, 'so it is moved');
  assert.ok(!through.some(b => over(box, b)), `its name ${JSON.stringify(box)} is off them`);
  assert.ok(box.x >= u.x && box.x + box.w <= u.x + u.w, 'inside its box');
});

test('neither is drawn on a box in the stage\'s colour: a halo round the letters, and no rule over a guard', () => {
  const g = layout(model(), 'v');
  for (const id of ['a-ok', 'a-no', 'u1']) { const n = g.byId[id], s = SHAPE[n.shape].draw(n);
    assert.doesNotMatch(s.replace(/<path[^>]*class="n-body f-tag[^>]*>/g, ''), /fill="var\(--um-stage-bg\)"/, `${id}: no backing`);
    assert.match(s, /class="f-(guard|name)" fill="transparent"/, `${id}: a box to hit, unpainted`);
    const texts = [...s.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].filter(m => m[1] !== 'ref');
    assert.ok(texts.length >= 1 && texts.every(m => /paint-order:stroke;stroke:var\(--um-stage-bg\);stroke-width:3px/.test(m[0])), `${id}: its text has a halo`);
    const painted = [...s.matchAll(/<path\b[^>]*>/g)].map(m => m[0]).filter(t => !/f-tag/.test(t) && !/stroke-opacity="0"/.test(t));
    assert.deepEqual(painted, [], `${id}: no stroke of its own at rest`); }
  // the bars are still drawn, under the nodes: nothing over them but the text
  const s = mapContext(model()).buildView('v').markup;
  assert.ok(s.indexOf('class="seq-bar"') > 0 && s.indexOf('class="seq-bar"') < s.indexOf('class="node operand"'));
});

test('a guard too wide for any gap stays where the layout put it, readable by its halo', () => {
  const m = model('the store has none of it left and the guest has to choose again'), g = layout(m, 'v'), n = g.byId['a-no'], p = g.ta.frames[0].parts.find(x => x.id === 'a-no');
  const box = guardBox(n);
  if (g.ta.bars.some(b => over(box, b))) assert.equal(n.gx, p.gx, 'no clear place: not moved');
  assert.match(SHAPE.operand.draw(n), /paint-order:stroke/);
});
