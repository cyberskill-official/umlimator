// SysML notation as drawn: a constraint property's box holds its block's equation whole (it was cut to a box sized from the
// name alone), two containment crosshairs on one side of an owner do not touch, an operation whose name already holds its
// parameter list is drawn once ("selfTest()", not "selfTest()()"), and a proxy port's flow arrows are the only marks in its
// square. Each asserts on the SVG the type draws. Imports src/; lib/umlimator-all.js holds the same code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/sysml/parametric.js';
import '../src/sysml/requirement.js';
import '../src/sysml/blocks.js';
import '../src/sysml/internal.js';
import { layout } from '../src/map/api.js';
import { mapContext } from '../src/map/context.js';
import { svgOf } from '../src/draw/svg.js';
import { textW } from '../src/core/text.js';
import { ENDS } from '../src/typed/draw.js';

const texts = (s, cls) => [...s.matchAll(new RegExp(`<text[^>]*class="${cls}"[^>]*>([^<]*)</text>`, 'g'))].map(m => m[1].replace(/&amp;/g, '&'));

/* ---- sysml.parametric ---- */
const par = expr => ({ schemaVersion: 2, title: 'Range', nodes: [
  { id: 'bike', type: 'sysml.Block', label: 'CargoBike', members: [
    { id: 'bike.energy', type: 'sysml.ValueProperty', label: 'energy', props: { valueType: 'Real' } },
    { id: 'bike.range', type: 'sysml.ValueProperty', label: 'range', props: { valueType: 'Real' } },
    { id: 'bike.eq', type: 'sysml.ConstraintProperty', label: 'eq', props: { valueType: 'RangeEq' } }] },
  { id: 'range-eq', type: 'sysml.ConstraintBlock', label: 'RangeEq', props: { constraint: expr }, members: [
    { id: 'range-eq.e', type: 'sysml.ConstraintParameter', label: 'e', props: { valueType: 'Real' } },
    { id: 'range-eq.r', type: 'sysml.ConstraintParameter', label: 'r', props: { valueType: 'Real' } }] }],
edges: [
  { id: 'bind-e', type: 'sysml.BindingConnector', from: 'bike.energy', to: 'range-eq.e', props: { ends: { to: { part: 'bike.eq' } } } },
  { id: 'bind-r', type: 'sysml.BindingConnector', from: 'bike.range', to: 'range-eq.r', props: { ends: { to: { part: 'bike.eq' } } } }],
views: [{ id: 'v', diagram: 'sysml.parametric', title: 'Range', subject: 'bike', nodeIds: ['bike'] }] });

test('sysml.parametric: a constraint property is as wide as its equation, which is drawn whole', () => {
  for (const expr of ['r = e / 7', 'laden = empty + 0.1 * payload', 'range = usable_energy / laden_consumption']) {
    const g = layout(par(expr), 'v'), n = g.byId['bike.eq'], s = svgOf(g, { title: 't' }), said = `{${expr}}`;
    assert.equal(n.shape, 'sysml-constraint');
    assert.deepEqual(texts(s, 'c-expr'), [said], 'the whole equation, on one line, no ellipsis');
    assert.ok(n.w - 20 >= textW(said, 11) * 1.05 - 1e-6, `${expr}: the box (${n.w}) holds its italic text (${textW(said, 11)})`);
  }
});
test('sysml.parametric: an equation longer than 300 px goes onto two lines in a taller box; one with none keeps the part\'s box', () => {
  const long = 'range = (capacity * usable_share - reserve_energy) / (empty_consumption + 0.1 * payload_mass + headwind_loss)';
  const g = layout(par(long), 'v'), n = g.byId['bike.eq'], ls = texts(svgOf(g, { title: 't' }), 'c-expr');
  assert.equal(ls.length, 2);
  assert.ok(!ls[0].includes('\u2026') && ls[0].startsWith('{range = '), 'the first line is whole');
  assert.ok(n.w <= 320 && n.h >= 62, `two lines: ${n.w} x ${n.h}`);
  ls.forEach(l => assert.ok(textW(l, 11) * 1.05 <= n.w - 20 + 1e-6, `"${l}" is inside the box`));
  const short = layout(par('r = e / 7'), 'v').byId['bike.eq'];
  const none = par(''); delete none.nodes[1].props;
  const g0 = layout(none, 'v');
  assert.deepEqual(texts(svgOf(g0, { title: 't' }), 'c-expr'), []);
  assert.equal(short.h, g0.byId['bike.eq'].h, 'one line: as tall as with no equation');
  assert.ok(n.h > short.h || n.h >= 62, 'two lines: taller');
});

/* ---- sysml.requirement ---- */
test('sysml.requirement: containment crosshairs that share an owner\'s side do not touch', () => {
  const [L, H, path] = ENDS.crosshair, stroke = 1.5;
  assert.ok(2 * H + stroke <= 16 - 2, `a ${2 * H} px circle with its ${stroke} px stroke leaves 2 px at the 16 px pitch of two ends`);
  assert.equal(L, 2 * H, 'a circle: as long as it is tall');
  assert.match(path, /^M0 6A6 6 0 1 0 12 6A6 6 0 1 0 0 6ZM6 0V12M0 6H12$/, 'the circle and its cross, to its edge');
  const req = (id, parent) => ({ id, type: 'sysml.Requirement', label: id, ...(parent ? { parent } : {}), props: { reqId: id, text: `The bike shall ${id}.` } });
  const m = { schemaVersion: 2, title: 'Needs', nodes: [req('carry'), req('lock', 'carry'), req('range', 'carry'), req('dock', 'carry')], edges: [],
    views: [{ id: 'v', diagram: 'sysml.requirement', title: 'Needs', nodeIds: ['carry', 'lock', 'range', 'dock'] }] };
  const g = layout(m, 'v'), ends = g.edges.filter(e => e.end && e.end.to === 'crosshair').map(e => e.pts[e.pts.length - 1]);
  assert.equal(ends.length, 3);
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    const d = Math.hypot(ends[i][0] - ends[j][0], ends[i][1] - ends[j][1]);
    assert.ok(d >= 2 * H + stroke + 1, `ends ${i} and ${j} are ${d} px apart: their ${2 * H} px circles keep clear`);
  }
  assert.match(svgOf(g, { title: 't' }), /<marker id="[^"]+-crosshair-d" markerWidth="12" markerHeight="12" refX="12" refY="6"/);
});

/* ---- sysml.block-definition (and every class box): an operation's own parameter list ---- */
test('an operation whose name already holds its parameter list is drawn as written, once', () => {
  const op = (id, label, props) => ({ id: 'ctl.' + id, type: 'uml.Operation', label, ...(props ? { props } : {}) });
  const m = { schemaVersion: 2, title: 'Blocks', nodes: [{ id: 'ctl', type: 'sysml.Block', label: 'Controller', members: [
    op('a', 'selfTest()'), op('b', 'probe()', { returnType: 'Boolean' }), op('c', 'charge(amount: Energy): Boolean', { returnType: 'Boolean' }), op('d', 'lock(code: Text)', { visibility: 'public' }),
    // as before: a bare name gets the list its parameters give
    op('e', 'stop'), op('f', 'assist', { parameters: [{ name: 'torque', valueType: 'Real' }], returnType: 'Power' }),
    // and what is not an operation is untouched
    { id: 'ctl.g', type: 'sysml.ValueProperty', label: 'f()', props: { valueType: 'Real' } }] }], edges: [],
  views: [{ id: 'v', diagram: 'sysml.block-definition', title: 'Blocks', nodeIds: ['ctl'] }] };
  const s = svgOf(layout(m, 'v'), { title: 't' }), rows = [...s.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(x => x[1]);
  for (const t of ['selfTest()', 'probe(): Boolean', 'charge(amount: Energy): Boolean', '+ lock(code: Text)', 'stop()', 'assist(torque: Real): Power', 'f(): Real'])
    assert.ok(rows.includes(t), `"${t}" among ${JSON.stringify(rows)}`);
  assert.ok(!s.includes('()()') && !s.includes('Boolean: Boolean'), 'no doubled list, no return type said twice');
});

/* ---- sysml.internal-block ---- */
test('sysml.internal-block: a proxy port\'s flow arrow is the only mark in its 12 px square', () => {
  const flow = d => ({ id: 'charge-if.power', type: 'sysml.FlowProperty', label: 'power', props: { valueType: 'Real', direction: d } });
  const ibd = d => ({ schemaVersion: 2, title: 'Inside', nodes: [
    { id: 'bike', type: 'sysml.Block', label: 'CargoBike', members: [
      { id: 'bike.battery', type: 'sysml.PartProperty', label: 'battery', props: { valueType: 'Battery' } },
      { id: 'bike.dock', type: 'sysml.PartProperty', label: 'dock', props: { valueType: 'Dock' } }] },
    { id: 'charge-if', type: 'sysml.InterfaceBlock', label: 'ChargeInterface', members: [flow(d)] },
    { id: 'battery', type: 'sysml.Block', label: 'Battery', members: [{ id: 'battery.charge', type: 'sysml.Port', label: 'charge', props: { kind: 'proxy', valueType: 'ChargeInterface' } }] },
    { id: 'dock', type: 'sysml.Block', label: 'Dock', members: [{ id: 'dock.charge', type: 'sysml.Port', label: 'charge', props: { kind: 'proxy', valueType: '~ChargeInterface' } }] }],
  edges: [{ id: 'dock-battery', type: 'sysml.Connector', from: 'dock.charge', to: 'battery.charge', props: { ends: { from: { part: 'bike.dock' }, to: { part: 'bike.battery' } } } }],
  views: [{ id: 'v', diagram: 'sysml.internal-block', title: 'Inside', subject: 'bike', nodeIds: ['bike'] }] });
  for (const d of ['in', 'out', 'inout']) {
    const g = layout(ibd(d), 'v'), s = mapContext(ibd(d)).buildView('v').markup, ports = g.nodes.filter(n => n.shape === 'port');
    assert.equal(ports.length, 2);
    assert.ok(ports.every(p => p.flow && p.w === 12 && p.h === 12), 'each port flows, in its 12 px square');
    assert.equal((s.match(/class="ib-flow"/g) || []).length, 2, 'an arrow each');
    for (const [, body] of s.matchAll(/<g class="node port"[^>]*>(.*?)<\/g>/g)) {
      // inside the square nothing is painted but its body: an inner square under the arrow made the two a blob
      const marks = [...body.matchAll(/<(rect|path|circle)\b[^>]*>/g)].map(x => x[0]).filter(t => !/class="(n-mask|n-body|fl-hit)"/.test(t));
      assert.ok(marks.length >= 1 && marks.every(t => /stroke-opacity="0"/.test(t) && /fill="transparent"/.test(t)), `${d}: ${marks.join(' ')}`);
    }
  }
});
