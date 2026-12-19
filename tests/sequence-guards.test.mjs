// uml.sequence: an operand's guard and an interaction use's name are read without blotting out what runs under them. Each
// was drawn on a box in the stage's colour, which hid the activation bar or the lifeline's stem behind it. Now each is
// drawn with a halo and no box, and is moved clear of bars and stems where its frame has the room. A guard that no place
// holds clear on one row is broken on two, in an operand a row taller. Asserts on the nodes the view lays out and on the SVG
// the shapes and the view draw.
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
// the guard as drawn: n.guard where the type broke the label in rows, else the label
const guardBox = n => { const s = guardSize(n.guard ?? n.label); return { x: n.gx, y: n.gy, w: Math.min(s.w, n.x + n.w - n.gx - 2), h: Math.max(14, s.h) }; };
// the bars that run through a guard's band, and the widest room between them (and the operand's sides) a guard could take
const barsThrough = (o, box) => o.bars.filter(b => b.y < box.y + box.h && b.y + b.h > box.y).sort((a, b) => a.x - b.x);
const widestRoom = (o, n, p, box) => { const xs = barsThrough(o, box).filter(b => b.x + b.w + 2 > p.gx && b.x - 2 < n.x + n.w - 2); let at = p.gx, best = 0;
  for (const b of xs) { best = Math.max(best, b.x - 2 - at); at = Math.max(at, b.x + b.w + 2); } return Math.max(best, n.x + n.w - 2 - at); };
const drawnRows = s => [...s.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]);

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

test('a guard no place holds clear of a bar on one row is broken on two, in an operand a row taller, and is then clear', () => {
  const label = 'the store has none of it left', g = layout(model(label), 'v'), o = g.ta, n = g.byId['a-no'], p = o.frames[0].parts.find(x => x.id === 'a-no'), box = guardBox(n);
  // the premise: on one row it is wider than any room between the bars under it, so wherever it went it lay on one
  const one = guardSize(label).w, room = widestRoom(o, n, p, box);
  assert.ok(one > room, `on one row it is ${one} px, and the widest room is ${room} px`);
  // so it is on two rows, each whole, and the label is as written
  assert.equal(n.guard, 'the store has\nnone of it left');
  assert.equal(n.label, label);
  assert.match(n.aria, /^Operand the store has none of it left of alt/);
  assert.deepEqual(drawnRows(SHAPE.operand.draw(n)), ['[the store has', 'none of it left]']);
  assert.equal(box.h, 27, 'two rows');
  assert.ok(!o.bars.some(b => over(box, { x: b.x - 2, y: b.y, w: b.w + 4, h: b.h })), `2 px or more clear of every bar: ${JSON.stringify(box)}`);
  assert.ok(box.x >= n.x && box.x + box.w <= n.x + n.w, 'inside its operand');
  // the operand is a row taller than with a guard of one row, and what it holds starts under the guard
  const short = layout(model(), 'v');
  assert.equal(n.h - short.byId['a-no'].h, 13);
  assert.equal(g.bounds.h - short.bounds.h, 13);
  const m5 = g.edges.find(e => e.id === 'm5');
  assert.ok(Math.min(...m5.pts.map(q => q[1])) > box.y + box.h, 'its first message is under both rows');
  // a guard with a clear place on one row is not broken
  for (const id of ['a-ok', 'a-no']) assert.equal(short.byId[id].guard, undefined);
});

test('a frame\'s first guard on two rows starts under the frame\'s top line, beside its tag', async () => {
  const { readFileSync } = await import('node:fs');
  for (const [file, view, id] of [['checkout-sequence', 'checkout-sequence', 'f2-notify'], ['types/uml-sequence', 'checkout', 'f-page-op']]) {
    const m = JSON.parse(readFileSync(new URL(`../examples/${file}.json`, import.meta.url))), g = layout(m, view), o = g.ta, n = g.byId[id], box = guardBox(n);
    assert.equal(n.label, 'shopper is still on the page', file);
    // the premise: the bar of the call that is open runs through the operand, and one row of 195 px has no room beside it
    assert.ok(guardSize(n.label).w > widestRoom(o, n, o.frames.flatMap(f => f.parts).find(x => x.id === id), box), `${file}: no room on one row`);
    assert.equal(n.guard, 'shopper is still\non the page', file);
    assert.ok(!o.bars.some(b => over(box, { x: b.x - 2, y: b.y, w: b.w + 4, h: b.h })), `${file}: clear of every bar: ${JSON.stringify(box)}`);
    assert.ok(box.y >= n.y + 1.5 && box.y + box.h <= n.y + n.h, `${file}: under the frame's top line, inside the operand`);
    assert.ok(box.x >= n.x && box.x + box.w <= n.x + n.w, `${file}: inside its operand`);
  }
});

test('a guard too wide even on two rows is broken where that takes it off a bar; one word stays where the layout put it, readable by its halo', () => {
  const count = (o, box) => o.bars.filter(b => over(box, b)).length;
  // two rows of 221 px have no clear place either, and lie on two bars; the one row of 416 px lay on three
  const long = 'the store has none of it left and the guest has to choose again', g = layout(model(long), 'v'), n = g.byId['a-no'], p = g.ta.frames[0].parts.find(x => x.id === 'a-no'), box = guardBox(n);
  const one = { ...box, x: p.gx, w: guardSize(long).w, h: 14 };
  assert.ok(guardSize(n.guard).w > widestRoom(g.ta, n, p, box), 'the premise: no room for a row of it between the bars');
  assert.equal(n.guard, 'the store has none of it left\nand the guest has to choose again');
  assert.ok(count(g.ta, box) >= 1 && count(g.ta, box) < count(g.ta, one), `on ${count(g.ta, box)} bars, where one row lay on ${count(g.ta, one)}`);
  assert.deepEqual(drawnRows(SHAPE.operand.draw(n)), ['[the store has none of it left', 'and the guest has to choose again]'], 'both rows whole');
  assert.match(SHAPE.operand.draw(n), /paint-order:stroke/);
  // one word has no place to break: on one row, where the layout put it, on the bar
  const word = 'noneOfItIsLeftInTheColdStoreAtAllToday', h = layout(model(word), 'v'), w = h.byId['a-no'], q = h.ta.frames[0].parts.find(x => x.id === 'a-no');
  assert.ok(count(h.ta, guardBox(w)) >= 1, 'the premise: it lies on a bar');
  assert.equal(w.guard, undefined);
  assert.equal(w.gx, q.gx, 'no clear place: not moved');
  assert.match(SHAPE.operand.draw(w), /paint-order:stroke/);
  // a guard the author broke is left as written, whatever it lies on
  const own = 'the store has none\nof it left at all today', k = layout(model(own), 'v').byId['a-no'];
  assert.equal(k.guard, undefined);
  assert.deepEqual(drawnRows(SHAPE.operand.draw(k)), ['[the store has none', 'of it left at all today]']);
});
