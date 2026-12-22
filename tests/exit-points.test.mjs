// Where a line leaves or meets a node when its type knows better than the router does.
//
// A decision's exits (flowchart: fcGeo in src/flowchart/flowchart.js; interaction overview: src/uml/overview.js): of the
// exits to another lane the one that goes furthest to either side takes the diamond's point on that side, the exit ahead
// keeps the point in front, and an overview's loop back along its own lane leaves a free side point and comes into a merge
// by the point on the same side. Left to the router, two exits stood 16 px apart on the front side, each on a slanted edge
// beside the point, and a loop back left the corner beside the way in. Two loops back of one lane that span part of the same
// stretch stay the router's, which sends them over and under by turns (the overview half of "audit 78: two checks in a row"
// in tests/activity.test.mjs).
//
// A secondary actor (use case: ucLast in src/uml/usecase.js), one whose associations all come from use cases, stands on the
// far side of the subject in every use case view, not only in one arranged by flow. "zones": false on the view keeps it where
// it was, with the primary actors.
//
// A line between a port on a box's border and a part inside (layoutPass in src/layout/layered.js) meets the part on the side
// that faces the port. By the centres alone it took the far side of a part left of the middle of its box, and came round
// into the part's top with a hook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/typed/draw.js';
import '../src/flowchart/flowchart.js';
import '../src/uml/sequence.js';
import '../src/uml/overview.js';
import '../src/uml/usecase.js';
import '../src/uml/composite.js';
import { layout, check } from '../src/map/api.js';

const laid = m => { const g = layout(m, 'v'); return { g, N: Object.fromEntries(g.nodes.map(n => [n.id, n])), E: Object.fromEntries(g.edges.map(e => [e.id, e])) }; };
// the four points of a diamond: the middle of each side of its box
const points = n => ({ L: [n.x, n.y + n.h / 2], R: [n.x + n.w, n.y + n.h / 2], T: [n.x + n.w / 2, n.y], B: [n.x + n.w / 2, n.y + n.h] });
const at = (p, q) => Math.abs(p[0] - q[0]) < 1 && Math.abs(p[1] - q[1]) < 1;
const leaves = (e, n, side) => assert.ok(e.fs === side && at(e.pts[0], points(n)[side]), `${e.id} leaves ${n.id} at its ${side} point: ${e.fs} ${JSON.stringify(e.pts[0])}, the point ${JSON.stringify(points(n)[side])}`);
const bends = e => e.pts.length - 2;

const flow = (extra = []) => ({ schemaVersion: 2, nodes: [{ id: 'in', type: 'flow.Terminator', label: 'Parcel arrives' }, { id: 'ok', type: 'flow.Decision', label: 'Label readable?' },
  { id: 'sort', type: 'flow.Process', label: 'Sort by route' }, { id: 'desk', type: 'flow.Process', label: 'Send to the desk' }, ...extra.map(id => ({ id, type: 'flow.Process', label: 'Weigh it again' })), { id: 'out', type: 'flow.Terminator', label: 'Done' }],
edges: [{ id: 'a', type: 'flow.Flow', from: 'in', to: 'ok' }, { id: 'yes', type: 'flow.Flow', from: 'ok', to: 'sort', label: 'yes' }, { id: 'no', type: 'flow.Flow', from: 'ok', to: 'desk', label: 'no' },
  ...extra.map(id => ({ id: 'to-' + id, type: 'flow.Flow', from: 'ok', to: id, label: 'heavy' })), ...extra.map(id => ({ id: 'from-' + id, type: 'flow.Flow', from: id, to: 'out' })),
  { id: 'b', type: 'flow.Flow', from: 'sort', to: 'out' }, { id: 'c', type: 'flow.Flow', from: 'desk', to: 'out' }],
views: [{ id: 'v', diagram: 'flowchart', nodeIds: ['in', 'ok', 'sort', 'desk', ...extra, 'out'] }] });

test('a flowchart decision with two exits sends one from each side point', () => {
  const m = flow(), { N, E } = laid(m);
  leaves(E.yes, N.ok, 'L'); leaves(E.no, N.ok, 'R');
  assert.deepEqual([bends(E.yes), bends(E.no)], [1, 1], 'each exit turns once, down into its step');
  assert.deepEqual(check(m, 'v'), []);
});

test('with three exits the one ahead keeps the point in front', () => {
  const m = flow(['weigh']), { N, E } = laid(m);
  leaves(E.yes, N.ok, 'L'); leaves(E.no, N.ok, 'B'); leaves(E['to-weigh'], N.ok, 'R');
  assert.equal(bends(E.no), 0, 'the exit ahead runs straight');
  assert.deepEqual(check(m, 'v'), []);
});

test('an interaction overview decision sends its two exits to other lanes from its side points', () => {
  const m = { schemaVersion: 2, nodes: [{ id: 'start', type: 'uml.InitialNode' }, { id: 'known', type: 'uml.DecisionNode', label: 'Member known?' }, { id: 'lend', type: 'uml.InteractionUse', label: 'Lend the item' },
    { id: 'refuse', type: 'uml.InteractionUse', label: 'Refuse the loan' }, { id: 'end', type: 'uml.ActivityFinalNode' }, { id: 'stop', type: 'uml.FlowFinalNode' }],
  edges: [{ id: 'f1', type: 'uml.ControlFlow', from: 'start', to: 'known' }, { id: 'yes', type: 'uml.ControlFlow', from: 'known', to: 'lend', props: { guard: 'yes' } }, { id: 'no', type: 'uml.ControlFlow', from: 'known', to: 'refuse', props: { guard: 'else' } },
    { id: 'f4', type: 'uml.ControlFlow', from: 'lend', to: 'end' }, { id: 'f5', type: 'uml.ControlFlow', from: 'refuse', to: 'stop' }],
  views: [{ id: 'v', diagram: 'uml.interaction-overview', nodeIds: ['start', 'known', 'lend', 'refuse', 'end', 'stop'] }] };
  const { N, E } = laid(m);
  leaves(E.yes, N.known, 'T'); leaves(E.no, N.known, 'B');
  assert.deepEqual([bends(E.yes), bends(E.no)], [1, 1]);
  assert.deepEqual(check(m, 'v'), []);
});

test('an interaction overview loop back leaves a side point and comes into the merge by the point on the same side', () => {
  const m = { schemaVersion: 2, nodes: [{ id: 'start', type: 'uml.InitialNode' }, { id: 'again', type: 'uml.MergeNode' }, { id: 'pay', type: 'uml.InteractionUse', label: 'Take the payment' },
    { id: 'paid', type: 'uml.DecisionNode', label: 'Paid?' }, { id: 'end', type: 'uml.ActivityFinalNode' }],
  edges: [{ id: 'f1', type: 'uml.ControlFlow', from: 'start', to: 'again' }, { id: 'f2', type: 'uml.ControlFlow', from: 'again', to: 'pay' }, { id: 'f3', type: 'uml.ControlFlow', from: 'pay', to: 'paid' },
    { id: 'yes', type: 'uml.ControlFlow', from: 'paid', to: 'end', props: { guard: 'paid' } }, { id: 'back', type: 'uml.ControlFlow', from: 'paid', to: 'again', props: { guard: 'else' } }],
  views: [{ id: 'v', diagram: 'uml.interaction-overview', nodeIds: ['start', 'again', 'pay', 'paid', 'end'] }] };
  const { N, E } = laid(m);
  leaves(E.back, N.paid, 'T');
  assert.ok(E.back.ts === 'T' && at(E.back.pts.at(-1), points(N.again).T), `the loop comes into the merge's top point: ${E.back.ts} ${JSON.stringify(E.back.pts.at(-1))}`);
  assert.equal(bends(E.back), 2, 'up, back and down: no hook at either end');
  leaves(E.yes, N.paid, 'R'); assert.equal(bends(E.yes), 0, 'the way on keeps the point in front');
  assert.equal(bends(E.f2), 0, 'and the merge sends its flow straight on');
  assert.deepEqual(check(m, 'v'), []);
});

const gate = (view = {}) => ({ schemaVersion: 2, nodes: [{ id: 'rider', type: 'uml.Actor', label: 'Rider' }, { id: 'fares', type: 'uml.Actor', label: 'Fare server' }, { id: 'gate', type: 'uml.Subject', label: 'Gate' },
  { id: 'enter', type: 'uml.UseCase', label: 'Tap in', parent: 'gate' }, { id: 'leave', type: 'uml.UseCase', label: 'Tap out', parent: 'gate' }, { id: 'price', type: 'uml.UseCase', label: 'Check the fare', parent: 'gate' }],
edges: [{ id: 'a1', type: 'uml.Association', from: 'rider', to: 'enter' }, { id: 'a2', type: 'uml.Association', from: 'rider', to: 'leave' }, { id: 'a3', type: 'uml.Association', from: 'price', to: 'fares' },
  { id: 'i1', type: 'uml.Include', from: 'enter', to: 'price' }, { id: 'i2', type: 'uml.Include', from: 'leave', to: 'price' }],
views: [{ id: 'v', diagram: 'uml.use-case', nodeIds: ['rider', 'fares', 'gate', 'enter', 'leave', 'price'], ...view }] });
const cases = N => [N.enter, N.leave, N.price];

test('a secondary actor stands on the far side of the subject', () => {
  const m = gate(), { N, E } = laid(m);
  assert.ok(N.rider.x + N.rider.w < Math.min(...cases(N).map(n => n.x)), 'the primary actor is before the use cases');
  assert.ok(N.fares.x > Math.max(...cases(N).map(n => n.x + n.w)), `the secondary actor is after them: at ${N.fares.x}`);
  assert.equal(bends(E.a3), 0, 'and its association runs straight to it, not back round the subject');
  assert.deepEqual(check(m, 'v'), []);
});

test('"zones": false on the view keeps the secondary actor with the primary actors', () => {
  const { N } = laid(gate({ zones: false }));
  assert.ok(N.fares.x + N.fares.w < Math.min(...cases(N).map(n => n.x)), `the actor is before the use cases: at ${N.fares.x}`);
});

test('a line from a border port meets the part inside on the side that faces the port', () => {
  const part = (id, label, valueType, multiplicity) => ({ id, type: 'uml.Property', label, props: { valueType, multiplicity, aggregation: 'composite' } });
  const m = { schemaVersion: 2, nodes: [{ id: 'gate', type: 'uml.Class', label: 'Gate', members: [{ id: 'gate.tap', type: 'uml.Port', label: 'tap' }, { id: 'gate.out', type: 'uml.Port', label: 'out' },
    part('gate.reader', 'reader', 'Reader', '1'), part('gate.ctl', 'controller', 'Controller', '1'), part('gate.bar', 'barriers', 'Barrier', '1..*'), part('gate.log', 'log', 'Log', '0..1')] }],
  edges: [{ id: 'c-tap', type: 'uml.Connector', from: 'gate.tap', to: 'gate.reader' }, { id: 'c1', type: 'uml.Connector', from: 'gate.reader', to: 'gate.ctl' }, { id: 'c2', type: 'uml.Connector', from: 'gate.ctl', to: 'gate.bar' },
    { id: 'c3', type: 'uml.Connector', from: 'gate.ctl', to: 'gate.log' }, { id: 'c-out', type: 'uml.Connector', from: 'gate.bar', to: 'gate.out' }],
  views: [{ id: 'v', diagram: 'uml.composite-structure', subject: 'gate', nodeIds: ['gate'], present: { 'gate.tap': { side: 'left' }, 'gate.out': { side: 'right' } } }] };
  const { N, E } = laid(m), tap = E['c-tap'], out = E['c-out'], reader = N['gate.reader'], bar = N['gate.bar'];
  assert.equal(tap.ts, 'L', 'the left border port comes into the part by its left side');
  assert.ok(tap.pts.at(-1)[0] === reader.x && tap.pts.every(p => p[0] <= reader.x), `and never passes the part's left side: ${JSON.stringify(tap.pts)}`);
  assert.equal(out.fs, 'R', 'the part leaves for the right border port by its right side');
  assert.ok(out.pts[0][0] === bar.x + bar.w && out.pts.every(p => p[0] >= bar.x + bar.w), `and never runs back under the part: ${JSON.stringify(out.pts)}`);
  assert.deepEqual(check(m, 'v'), []);
});
