// Two marks of the structure types as drawn: a component's icon keeps clear of a port on the same border (the port's square
// lay over the icon's edge), and a member's tagged values in a profile view go on rows of their own when one row is wider
// than the class box holds (it was drawn cut: "{name = placed_a..."). Each asserts on the SVG the module draws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/uml/component.js';
import '../src/uml/profile.js';
import { layout } from '../src/map/api.js';
import { svgOf } from '../src/draw/svg.js';
import { SHAPE } from '../src/draw/shapes.js';
import { textW } from '../src/core/text.js';

test('uml.component: the icon is clear of a port on the right border, on the card and on the frame', () => {
  const n = { id: 'checkout', label: 'Checkout', x: 100, y: 40, w: 160, h: 48, shape: 'component' };
  const s = SHAPE.component.draw(n, 'c', 'f'), [, d] = s.match(/<path d="([^"]*)" class="n-det sn-icon"/);
  const hs = [...d.matchAll(/[MH](-?[\d.]+)/g)].map(m => +m[1]), right = Math.max(...hs), left = Math.min(...hs);
  // a port is a 12 px square centred on the border, with a 1.5 px stroke: it reaches 6.75 px in
  const port = SHAPE.port.size({}), reach = n.x + n.w - port.w / 2 - 0.75;
  assert.equal(port.w, 12);
  assert.ok(right + 0.75 <= reach - 4, `the icon's right edge (${right}) is at least 4 px from the port (${reach})`);
  assert.ok(left >= n.x + 8 && right - left === 16, 'the icon whole, inside the card');
  // the header rule stops before the icon
  const [, rule] = s.match(/<path d="M[\d.]+ [\d.]+H([\d.]+)" class="n-det n-accent"/);
  assert.ok(+rule <= left - 4, `the rule (${rule}) ends before the icon (${left})`);
  const f = SHAPE.component.frame({ id: 'api', title: 'Shop API', x: 0, y: 0, w: 400, h: 300 });
  const fx = [...f.match(/<path d="([^"]*)" class="n-det sn-icon"/)[1].matchAll(/[MH](-?[\d.]+)/g)].map(m => +m[1]);
  assert.ok(Math.max(...fx) + 0.75 <= 400 - 6.75 - 4, `the frame's icon too (${Math.max(...fx)})`);
});

test('uml.component: in a view, no port square meets its owner\'s icon', () => {
  const m = { schemaVersion: 2, title: 'Parts', nodes: [
    { id: 'api', type: 'uml.Component', label: 'Shop API' },
    { id: 'checkout', type: 'uml.Component', label: 'Checkout', parent: 'api', members: [{ id: 'checkout.pay', type: 'uml.Port', label: 'pay' }, { id: 'checkout.orders', type: 'uml.Port', label: 'orders' }] },
    { id: 'bank', type: 'uml.Component', label: 'Card bank', members: [{ id: 'bank.charges', type: 'uml.Port', label: 'charges' }] },
    { id: 'desk', type: 'uml.Component', label: 'Order desk', members: [{ id: 'desk.in', type: 'uml.Port', label: 'in' }] }],
  edges: [{ id: 'a', type: 'uml.Connector', from: 'checkout.pay', to: 'bank.charges' }, { id: 'b', type: 'uml.Connector', from: 'checkout.orders', to: 'desk.in' }],
  views: [{ id: 'v', diagram: 'uml.component', title: 'Parts', nodeIds: ['api', 'checkout', 'bank', 'desk'] }] };
  const g = layout(m, 'v'), ports = g.nodes.filter(n => n.shape === 'port');
  assert.ok(ports.length >= 4, 'the ports are drawn');
  for (const p of ports) { const o = g.byId[p.owner]; if (!o || o.shape !== 'component') continue;
    const ix0 = o.x + o.w - 30, ix1 = o.x + o.w - 14, iy0 = o.y + 6, iy1 = o.y + 18; // the icon's box (structure.js)
    const meets = p.x - 0.75 < ix1 + 0.75 && ix0 - 0.75 < p.x + p.w + 0.75 && p.y - 0.75 < iy1 + 0.75 && iy0 - 0.75 < p.y + p.h + 0.75;
    assert.ok(!meets, `${p.id} at ${p.x},${p.y} is clear of ${o.id}'s icon`); }
});

/* ---- uml.profile ---- */
const profile = (tags, defs) => ({ schemaVersion: 2, title: 'Conventions', nodes: [
  { id: 'conv', type: 'uml.Profile', label: 'Conventions' },
  { id: 'mc', type: 'uml.MetaclassReference', label: 'Property', parent: 'conv' },
  { id: 'column', type: 'uml.Stereotype', label: 'column', parent: 'conv', members: defs.map(d => ({ id: 'column.' + d, type: 'uml.Property', label: d, props: { valueType: 'String', multiplicity: '0..1' } })) },
  { id: 'sales', type: 'uml.Package', label: 'sales' },
  { id: 'order', type: 'uml.Class', label: 'Order', parent: 'sales', members: [
    { id: 'order.placedAt', type: 'uml.Property', label: 'placedAt', props: { visibility: 'private', valueType: 'Instant', multiplicity: '0..1', stereotypes: ['column'], tags: { column: tags } } }] }],
edges: [{ id: 'ext', type: 'uml.Extension', from: 'column', to: 'mc' }, { id: 'app', type: 'uml.ProfileApplication', from: 'sales', to: 'conv' }],
views: [{ id: 'v', diagram: 'uml.profile', title: 'Conventions', nodeIds: ['conv', 'mc', 'column', 'sales', 'order'] }] });
const rowsOf = (m, id) => { const g = layout(m, 'v'), s = svgOf(g, { title: 't' }), own = new RegExp(`data-id="${id}"[\\s\\S]*?</g></g>`).exec(s)[0];
  return { said: g.byId[id].compartments.at(-1).members.map(r => r.label), drawn: [...own.matchAll(/class="c-row"[^>]*>([^<]*)<\/text>/g)].map(x => x[1]), w: g.byId[id].w }; };

test('uml.profile: a member\'s tagged values go on their own row when one row is wider than the box holds; nothing is cut', () => {
  const r = rowsOf(profile({ name: 'placed_at', indexed: 'true' }, ['name', 'indexed']), 'order');
  assert.deepEqual(r.said, ['«column» - placedAt: Instant [0..1]', '{name = placed_at, indexed = true}']);
  assert.deepEqual(r.drawn, r.said, 'drawn as said: no ellipsis');
  assert.ok(r.drawn.every(t => textW(t, 11) <= r.w - 16 + 1e-6) && r.w <= 320, `each row inside the ${r.w} px box`);
});
test('uml.profile: a short one stays on one row; many tags fill as many rows as they need', () => {
  const one = rowsOf(profile({ key: 'at' }, ['key']), 'order');
  assert.deepEqual(one.drawn, ['«column» - placedAt: Instant [0..1] {key = at}']);
  const defs = ['name', 'indexed', 'collation', 'comment', 'storage'];
  const many = rowsOf(profile({ name: 'placed_at', indexed: 'true', collation: 'unicode_ci', comment: 'when the shopper paid', storage: 'timestamp with time zone' }, defs), 'order');
  assert.equal(many.said[0], '«column» - placedAt: Instant [0..1]');
  assert.ok(many.said.length >= 3, many.said.join(' | '));
  assert.equal(many.said.slice(1).join(' '), '{name = placed_at, indexed = true, collation = unicode_ci, comment = when the shopper paid, storage = timestamp with time zone}');
  assert.deepEqual(many.drawn, many.said, 'no row is cut');
});
