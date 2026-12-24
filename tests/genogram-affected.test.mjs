// sci.genogram: a person's `affected` shades that many quarters of the symbol. The quarters were drawn under the symbol's
// body, whose fill is opaque, so no person of any genogram was seen as affected (the type's example has four). They are
// drawn on the body, and the outline once more on them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/packs/sci.js';
import { layout } from '../src/map/api.js';
import { SHAPE } from '../src/draw/shapes.js';

const person = (id, sex, affected) => ({ id, type: 'sci.Person', label: id, props: { sex, affected } });
const draw = (sex, affected) => { const m = { schemaVersion: 2, nodes: [person('p', sex, affected)], edges: [], views: [{ id: 'v', diagram: 'sci.genogram', nodeIds: ['p'] }] };
  const n = layout(m, 'v').byId.p; return SHAPE[n.shape].draw(n); };
// the leaves of the symbol in the order drawn: 'mask', 'body' (opaque fill), 'quarter' (the shade), 'edge' (stroke, no fill)
const order = s => [...s.matchAll(/<(?:path|circle|rect)\b[^>]*>/g)].map(m => m[0]).map(t => (/class="n-mask"/.test(t) ? 'mask' : /class="n-body"/.test(t) ? 'body'
  : /fill="color-mix\(in srgb, [^"]* 65%, var\(--um-panel\)\)" stroke="none"/.test(t) ? 'quarter' : /fill="none" stroke="[^"]+" stroke-width="1.6"/.test(t) && !/class=/.test(t) ? 'edge' : 'other'));

test('sci.genogram: the shaded quarters are drawn on the body, the outline on them', () => {
  for (const [sex, shown] of [['M', n => n], ['F', n => n], ['P', n => Math.min(1, n)], ['U', n => Math.min(1, n)]]) for (const k of [1, 2, 3, 4]) {
    const o = order(draw(sex, k)), body = o.indexOf('body'), q = o.flatMap((x, i) => (x === 'quarter' ? [i] : [])), edge = o.indexOf('edge');
    assert.equal(q.length, shown(k), `${sex} affected ${k}: the quarters shaded`);
    assert.ok(body >= 0 && q.every(i => i > body), `${sex} affected ${k}: each quarter is after the body, so on it`);
    assert.ok(edge > q[q.length - 1], `${sex} affected ${k}: the outline is drawn again on the quarters`);
    assert.equal(o.filter(x => x === 'body').length, 1, 'one body, the element a hover and a selection style');
  }
});

test('sci.genogram: a person not affected has no shade and no second outline', () => {
  for (const sex of ['M', 'F', 'P', 'U']) { const o = order(draw(sex, 0));
    assert.deepEqual(o.filter(x => x === 'quarter' || x === 'edge'), [], sex);
    assert.deepEqual(o.slice(0, 2), ['mask', 'body'], sex); }
});
