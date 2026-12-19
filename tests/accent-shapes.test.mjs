// The accent stroke by shape. A rectangle carries its accent as a header rule just under its top border. A shape with no
// straight top to carry one (an ellipse, a diamond, a circle, a hexagon, a slanted or rounded outline) paints nothing
// inside itself at rest: its accent is its own outline, unseen until the shape flashes or waves. And a flowchart's
// decision reads at the weight of every other symbol's text. Asserts on the SVG each module produces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHAPE, accentRing } from '../src/draw/shapes.js';
import '../src/map/typed.js';
import { layout } from '../src/map/api.js';
import { svgOf } from '../src/draw/svg.js';
import { STYLES } from '../src/canvas/styles.js';
import '../src/uml/flow.js';
import '../src/uml/usecase.js';
import '../src/uml/state.js';
import '../src/uml/structure.js';
import '../src/flowchart/flowchart.js';
import '../src/bpmn/notation.js';
import '../src/dfd/dfd.js';
import '../src/c4/c4.js';
import '../src/c4/views.js';

// every accent of a piece of markup: [whole tag, its d]
const accents = s => [...s.matchAll(/<(?:path|rect|circle)\b[^>]*class="[^"]*\bn-accent\b[^"]*"[^>]*>/g)].map(m => m[0]);
const attr = (tag, k) => (new RegExp(` ${k}="([^"]*)"`).exec(tag) || [])[1];
const body = s => attr((/<path\b[^>]*class="n-body[^"]*"[^>]*>/.exec(s) || [''])[0], 'd') ?? attr((/<path\b[^>]*d="[^"]*"[^>]*class="n-body/.exec(s) || [''])[0], 'd');
// an accent that is the outline again and paints nothing at rest
const isOwn = tag => /\bn-own\b/.test(attr(tag, 'class')) && attr(tag, 'stroke-opacity') === '0' && ['none', 'transparent'].includes(attr(tag, 'fill'));
// an accent that is one straight horizontal rule
const isRule = tag => /^M-?[\d.]+ -?[\d.]+H-?[\d.]+$/.test(attr(tag, 'd') || '');
const groups = svg => [...svg.matchAll(/<g class="node[^"]*" data-id="([^"]*)"[^>]*>(.*?)<\/g>/gs)].map(m => ({ id: m[1], s: m[0] }));

test('accentRing: the outline again, not painted at rest, lit by the page when the shape flashes or waves', () => {
  const t = accentRing('M0 0H10V10Z', 'var(--um-muted)');
  assert.equal(attr(t, 'd'), 'M0 0H10V10Z');
  assert.ok(isOwn(t), t);
  assert.match(attr(t, 'class'), /\bn-accent\b/, 'still the accent motion looks for');
  assert.match(STYLES, /svg \.node\.flash \.n-own, svg \.node\.um-wave \.n-own \{ stroke-opacity: \.7; \}/);
});

test('flowchart: no stroke inside a terminator, a data symbol, a manual input, a delay, a decision or a connector; a process and a document keep their rule', () => {
  const N = (id, t) => ({ id, type: 'flow.' + t, label: 'Step ' + id });
  const nodes = [N('term', 'Terminator'), N('io', 'InputOutput'), N('manual', 'ManualInput'), N('delay', 'Delay'), N('dec', 'Decision'), N('conn', 'Connector'), N('proc', 'Process'), N('doc', 'Document')];
  const edges = nodes.slice(1).map((n, i) => ({ id: 'f' + i, type: 'flow.Flow', from: nodes[i].id, to: n.id }));
  const svg = svgOf(layout({ schemaVersion: 2, nodes, edges, views: [{ id: 'v', diagram: 'flowchart', nodeIds: nodes.map(n => n.id) }] }, 'v'));
  const by = Object.fromEntries(groups(svg).map(g => [g.id, g.s]));
  for (const id of ['term', 'io', 'manual', 'delay', 'dec', 'conn']) {
    const a = accents(by[id]);
    assert.equal(a.length, 1, `${id}: one accent`);
    assert.ok(isOwn(a[0]), `${id}: its accent is not painted at rest: ${a[0]}`);
    assert.equal(attr(a[0], 'd'), body(by[id]), `${id}: its accent is its outline`);
    // nothing else is stroked inside it: the body, its mask, the accent and its text only
    assert.equal(by[id].replace(/<path[^>]*class="n-(mask|body)[^>]*>/g, '').replace(a[0], '').replace(/<text.*?<\/text>/gs, '').replace(/<circle[^>]*class="fl-hit"[^>]*>/g, '').replace(/^<g[^>]*>|<\/g>$/g, ''), '', `${id}: no other mark`);
  }
  for (const id of ['proc', 'doc']) {
    const a = accents(by[id]);
    assert.equal(a.length, 1, `${id}: one accent`);
    assert.ok(isRule(a[0]) && !isOwn(a[0]), `${id}: a header rule under its straight top: ${a[0]}`);
  }
});

test('flowchart: a decision\'s text is semibold, as every other symbol\'s', () => {
  const nodes = [{ id: 'a', type: 'flow.Process', label: 'Check the parcel' }, { id: 'b', type: 'flow.Decision', label: 'Fit for resale?' }, { id: 'c', type: 'flow.Terminator', label: 'Done' }];
  const svg = svgOf(layout({ schemaVersion: 2, nodes, edges: [{ id: 'f', type: 'flow.Flow', from: 'a', to: 'b' }, { id: 'g', type: 'flow.Flow', from: 'b', to: 'c' }], views: [{ id: 'v', diagram: 'flowchart', nodeIds: ['a', 'b', 'c'] }] }, 'v'));
  const weights = [...svg.matchAll(/<text[^>]*class="c-name"[^>]*style="font:(\d+) /g)].map(m => m[1]);
  assert.ok(weights.length >= 3, 'a text line or more for each symbol');
  assert.deepEqual([...new Set(weights)], ['600'], 'one weight for all three');
  assert.match(SHAPE.diamond.draw({ id: 'd', label: 'Fit for resale?', shape: 'diamond', x: 0, y: 0, w: 140, h: 44 }), /<text[^>]*style="font:600 /, 'the diamond itself, in an activity too');
});

test('UML, BPMN and DFD: a shape with no straight top paints no accent inside itself', () => {
  const at = (shape, w, h, more = {}) => ({ id: 'n', label: 'Name', shape, x: 100, y: 100, w, h, ...more });
  const cases = [
    ['initial', at('initial', 20, 20)], ['diamond', at('diamond', 120, 40)], ['bar', at('bar', 80, 6)], ['ellipse', at('ellipse', 140, 60)],
    ['junction', at('junction', 12, 12)], ['history', at('history', 24, 24)], ['ball', at('ball', 16, 16, { label: '' })], ['port', at('port', 12, 12)],
    ['bpmn-event', at('bpmn-event', 32, 32)], ['bpmn-event', at('bpmn-event', 32, 32, { type: 'bpmn.IntermediateCatchEvent' })], ['bpmn-gateway', at('bpmn-gateway', 40, 40)],
    ['bpmn-data', at('bpmn-data', 36, 50)], ['bpmn-note', at('bpmn-note', 120, 40)], ['bpmn-group', at('bpmn-group', 200, 120)],
  ];
  for (const [k, n] of cases) {
    const s = SHAPE[k].draw(n, 'var(--um-muted)', 'var(--um-stage-bg)'), a = accents(s);
    assert.ok(a.length >= 1, `${k}: an accent for motion to light`);
    a.forEach(t => assert.ok(isOwn(t), `${k}: not painted at rest: ${t}`));
  }
  // an intermediate event keeps BPMN's second ring, which is its notation and not an accent
  assert.match(SHAPE['bpmn-event'].draw(at('bpmn-event', 32, 32, { type: 'bpmn.IntermediateCatchEvent' })), /class="bp-ring"/);
  // the hexagon of the map and of C4
  assert.ok(isOwn(SHAPE.hexagon.det(at('hexagon', 120, 60), 'var(--um-muted)')));
});

test('boxes that hold others: no stub of a rule under the top of a subject, a composite state or a C4 deployment node', () => {
  const f = { id: 'f', label: 'Box', title: 'Box', x: 0, y: 0, w: 300, h: 200 };
  for (const k of ['subject', 'state', 'c4-node']) {
    const s = SHAPE[k].frame({ ...f, name: 'Box', kw: k === 'c4-node' ? '[Deployment Node: Linux]' : undefined });
    assert.match(s, /family-box|st-head/, `${k}: its box`);
    assert.doesNotMatch(s, /n-accent/, `${k}: no accent stub in its frame`);
    assert.doesNotMatch(s, /<path d="M12 3H/, `${k}: no rule 3 px under its top`);
  }
});
