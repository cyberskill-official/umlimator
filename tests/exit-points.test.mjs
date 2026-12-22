// Where a line leaves or meets a node when its type knows better than the router does.
//
// A decision's exits (flowchart: fcGeo in src/flowchart/flowchart.js; interaction overview: src/uml/overview.js): of the
// exits to another lane the one that goes furthest to either side takes that side of the diamond (of two that go as far, the
// one to the nearest rank ahead), the exit ahead keeps the front, and an overview's loop back along its own lane leaves a
// free side point and comes into a merge by the point on the same side. An exit stands on the point where no other line of
// the decision shares its side; the lines of a shared side stand apart beside the point, as the router spaces them (16 px,
// more along a long side). Left to the router, the two
// exits of a plain decision stood so on the front side, and a loop back left the corner beside the way in. Two loops back of
// one lane that overlap, neither inside the other, stay the router's, which sends them over and under by turns (the overview
// half of "audit 78: two checks in a row" in tests/activity.test.mjs); one inside the other keeps its side point, as one
// alone does. An overview's exit back to another lane is the router's too.
//
// A secondary actor (use case: ucLast in src/uml/usecase.js), one whose associations all come from use cases, stands on the
// far side of the subject in every use case view, not only in one arranged by flow. "zones": false on the view keeps it where
// it was, with the primary actors, and so does a zone of its own, or one in the view's nodeOverrides. A zone of "last" on any
// other actor changes nothing in a view without arrange "flow", and a specialized actor follows the zone its general is drawn by.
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
import { readFileSync } from 'node:fs';
import { layoutTyped } from '../src/typed/layout.js';
import { routeAudit } from '../src/layout/audit.js';

const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));

const laid = m => { const g = layout(m, 'v'); return { g, N: Object.fromEntries(g.nodes.map(n => [n.id, n])), E: Object.fromEntries(g.edges.map(e => [e.id, e])) }; };
// the four points of a diamond: the middle of each side of its box
const points = n => ({ L: [n.x, n.y + n.h / 2], R: [n.x + n.w, n.y + n.h / 2], T: [n.x + n.w / 2, n.y], B: [n.x + n.w / 2, n.y + n.h] });
const at = (p, q) => Math.abs(p[0] - q[0]) < 1 && Math.abs(p[1] - q[1]) < 1;
const leaves = (e, n, side) => assert.ok(e.fs === side && at(e.pts[0], points(n)[side]), `${e.id} leaves ${n.id} at its ${side} point: ${e.fs} ${JSON.stringify(e.pts[0])}, the point ${JSON.stringify(points(n)[side])}`);
const bends = e => e.pts.length - 2;

const flow = (extra = [], direction) => ({ schemaVersion: 2, nodes: [{ id: 'in', type: 'flow.Terminator', label: 'Parcel arrives' }, { id: 'ok', type: 'flow.Decision', label: 'Label readable?' },
  { id: 'sort', type: 'flow.Process', label: 'Sort by route' }, { id: 'desk', type: 'flow.Process', label: 'Send to the desk' }, ...extra.map(id => ({ id, type: 'flow.Process', label: 'Weigh it again' })), { id: 'out', type: 'flow.Terminator', label: 'Done' }],
edges: [{ id: 'a', type: 'flow.Flow', from: 'in', to: 'ok' }, { id: 'yes', type: 'flow.Flow', from: 'ok', to: 'sort', label: 'yes' }, { id: 'no', type: 'flow.Flow', from: 'ok', to: 'desk', label: 'no' },
  ...extra.map(id => ({ id: 'to-' + id, type: 'flow.Flow', from: 'ok', to: id, label: 'heavy' })), ...extra.map(id => ({ id: 'from-' + id, type: 'flow.Flow', from: id, to: 'out' })),
  { id: 'b', type: 'flow.Flow', from: 'sort', to: 'out' }, { id: 'c', type: 'flow.Flow', from: 'desk', to: 'out' }],
views: [{ id: 'v', diagram: 'flowchart', ...(direction ? { direction } : {}), nodeIds: ['in', 'ok', 'sort', 'desk', ...extra, 'out'] }] });
// a side in the frame of a view laid out right (T and B: the lanes on either side, R: ahead), as the view's direction draws it
const turned = (direction, side) => (direction === 'down' ? { T: 'L', B: 'R', R: 'B', L: 'T' }[side] : side);
// a decision at [1, 2] with three exits, their steps pinned ([rank, lane], whatever the direction), as a flowchart or an overview
const three = (kind, direction, pins) => { const fc = kind === 'flowchart', step = (id, label) => ({ id, type: fc ? 'flow.Process' : 'uml.InteractionUse', label }), line = (id, from, to, guard) => ({ id, type: fc ? 'flow.Flow' : 'uml.ControlFlow', from, to, ...(guard ? (fc ? { label: guard } : { props: { guard } }) : {}) });
  return { schemaVersion: 2, nodes: [{ id: 'in', type: fc ? 'flow.Terminator' : 'uml.InitialNode', ...(fc ? { label: 'Parcel arrives' } : {}) }, { id: 'd', type: fc ? 'flow.Decision' : 'uml.DecisionNode', label: 'Which belt?' }, step('p', 'Send by air'), step('q', 'Send by road'), step('r', 'Hold it'),
    { id: 'out', type: fc ? 'flow.Terminator' : 'uml.ActivityFinalNode', ...(fc ? { label: 'Done' } : {}) }],
  edges: [line('a', 'in', 'd'), line('e-p', 'd', 'p', 'air'), line('e-q', 'd', 'q', 'road'), line('e-r', 'd', 'r', 'held'), line('p-out', 'p', 'out'), line('q-out', 'q', 'out'), line('r-out', 'r', 'out')],
  views: [{ id: 'v', diagram: kind, direction, nodeIds: ['in', 'd', 'p', 'q', 'r', 'out'], layout: { in: [0, 2], d: [1, 2], ...pins, out: [5, 2] } }] }; };
const cells = N => Object.fromEntries(['d', 'p', 'q', 'r'].map(id => [id, [N[id].col, N[id].row]]));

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

test('a flowchart laid out right sends its exits from the same points, turned: the side points above and below, the front at the right', () => {
  const two = flow([], 'right'), a = laid(two);
  leaves(a.E.yes, a.N.ok, 'T'); leaves(a.E.no, a.N.ok, 'B'); assert.deepEqual([bends(a.E.yes), bends(a.E.no)], [1, 1]); assert.deepEqual(check(two, 'v'), []);
  const more = flow(['weigh'], 'right'), b = laid(more);
  leaves(b.E.yes, b.N.ok, 'T'); leaves(b.E.no, b.N.ok, 'R'); leaves(b.E['to-weigh'], b.N.ok, 'B'); assert.equal(bends(b.E.no), 0, 'the exit ahead runs straight'); assert.deepEqual(check(more, 'v'), []);
});

for (const kind of ['flowchart', 'uml.interaction-overview']) for (const direction of ['right', 'down']) test(`of two exits to the lanes on one side the further takes the side point, the nearer the front (${kind}, ${direction})`, () => {
  const { N, E } = laid(three(kind, direction, { p: [2, 0], q: [2, 1], r: [2, 3] }));
  // the premise: both p and q are in lanes on the first side of the decision's, p two lanes off and q one, in the same rank
  assert.deepEqual(cells(N), { d: [1, 2], p: [2, 0], q: [2, 1], r: [2, 3] });
  leaves(E['e-p'], N.d, turned(direction, 'T')); leaves(E['e-r'], N.d, turned(direction, 'B'));
  leaves(E['e-q'], N.d, turned(direction, 'R')); // the nearer, the router's: by the front, which no exit ahead has
});

for (const kind of ['flowchart', 'uml.interaction-overview']) for (const direction of ['right', 'down']) test(`of two exits that go as far to one side, the one to the nearest rank ahead takes the side point (${kind}, ${direction})`, () => {
  const { N, E } = laid(three(kind, direction, { p: [3, 0], q: [2, 0], r: [2, 3] }));
  // the premise: p and q are in the same lane, two off, and q is a rank nearer though p's exit comes first in the model
  assert.deepEqual(cells(N), { d: [1, 2], p: [3, 0], q: [2, 0], r: [2, 3] });
  leaves(E['e-q'], N.d, turned(direction, 'T')); leaves(E['e-r'], N.d, turned(direction, 'B')); leaves(E['e-p'], N.d, turned(direction, 'R'));
});

for (const direction of ['right', 'down']) test(`a decision with four exits: the furthest each side from a side point, and two that share a side apart beside its point (${direction})`, () => {
  const xs = ['x0', 'x1', 'x2', 'x3'], m = { schemaVersion: 2, nodes: [{ id: 'in', type: 'flow.Terminator', label: 'Parcel arrives' }, { id: 'd', type: 'flow.Decision', label: 'Which belt?' }, ...xs.map((id, i) => ({ id, type: 'flow.Process', label: 'Belt ' + (i + 1) })), { id: 'out', type: 'flow.Terminator', label: 'Done' }],
    edges: [{ id: 'a', type: 'flow.Flow', from: 'in', to: 'd' }, ...xs.map(id => ({ id: 'e-' + id, type: 'flow.Flow', from: 'd', to: id })), ...xs.map(id => ({ id: id + '-out', type: 'flow.Flow', from: id, to: 'out' }))], views: [{ id: 'v', diagram: 'flowchart', direction, nodeIds: ['in', 'd', ...xs, 'out'] }] };
  const { N, E } = laid(m), e = xs.map(id => E['e-' + id]), down = direction === 'down';
  assert.deepEqual(xs.map(id => N[id].row), [0, 1, 2, 3], 'the premise: four lanes, the decision between the second and the third'); assert.equal(N.d.row, 1.5);
  // the two sides: the furthest exit each way. Laid out down, the two nearer exits share the front; laid out right, the router
  // sends one of them out by the first side as well, and one keeps the front to itself
  const shared = down ? [e[1], e[2]] : [e[0], e[1]], side = down ? 'B' : 'T', mid = points(N.d)[side];
  if (down) { leaves(e[0], N.d, 'L'); leaves(e[3], N.d, 'R'); } else { leaves(e[3], N.d, 'B'); leaves(e[2], N.d, 'R'); }
  assert.deepEqual(shared.map(x => x.fs), [side, side], 'two exits leave by one side');
  const offs = shared.map(x => x.pts[0][0] - mid[0]).sort((p, q) => p - q);
  // the pitch is the router's (16 px here laid out down, 26 along the diamond's long side laid out right): no number of it is held here
  assert.ok(offs[0] <= -6 && offs[1] >= 6 && Math.abs(offs[0] + offs[1]) < 1, `neither on the point, one each side of it and as far: ${JSON.stringify(offs)}`);
  if (down) assert.deepEqual(check(m, 'v'), []);
});

// an overview whose decision stands a lane off the merge it loops back to: a note linked to it and a fork of three after it
const retry = direction => { const U = (id, label) => ({ id, type: 'uml.InteractionUse', label }), C = (id, from, to, guard) => ({ id, type: 'uml.ControlFlow', from, to, ...(guard ? { props: { guard } } : {}) }), br = ['print', 'open', 'log'];
  const nodes = [{ id: 'start', type: 'uml.InitialNode' }, { id: 'again', type: 'uml.MergeNode' }, U('pay', 'Take the payment'), { id: 'paid', type: 'uml.DecisionNode', label: 'Paid?' }, { id: 'split', type: 'uml.ForkNode' },
    U('print', 'Print the ticket'), U('open', 'Open the gate'), U('log', 'Log the ride'), { id: 'both', type: 'uml.JoinNode' }, { id: 'end', type: 'uml.ActivityFinalNode' }, { id: 'why', type: 'uml.Comment', label: 'A card that is declined is asked for again' }];
  return { schemaVersion: 2, nodes, edges: [C('s', 'start', 'again'), C('f2', 'again', 'pay'), C('f3', 'pay', 'paid'), C('yes', 'paid', 'split', 'paid'), C('back', 'paid', 'again', 'else'), ...br.map(x => C('to-' + x, 'split', x)), ...br.map(x => C(x + '-both', x, 'both')), C('fin', 'both', 'end'),
    { id: 'why-link', type: 'uml.CommentLink', from: 'why', to: 'paid' }], views: [{ id: 'v', diagram: 'uml.interaction-overview', direction, nodeIds: nodes.map(n => n.id) }] }; };

for (const direction of ['right', 'down']) test(`an interaction overview exit back to another lane is the router's: it does not take the side point towards that lane (${direction})`, () => {
  const m = retry(direction), { N, E } = laid(m);
  assert.ok(N.again.row < N.paid.row && N.again.col < N.paid.col, `the premise: the merge is behind the decision, in another lane: ${[N.again.col, N.again.row]} and ${[N.paid.col, N.paid.row]}`);
  // the way in comes from that lane. Given the side point towards it, the exit back turned twice and the way in (laid out
  // right) or the flows ahead (laid out down) were pushed off their straight runs
  assert.notEqual(E.back.fs, turned(direction, 'T'), 'not by the side point towards the merge\'s lane');
  assert.equal(bends(E.back), 1, 'one turn back to the merge');
  leaves(E.yes, N.paid, turned(direction, 'R')); assert.equal(bends(E.yes), 0, 'the way on keeps the point in front, straight');
  assert.deepEqual(check(m, 'v'), []);
});

// loops back along one lane: merges, steps and decisions in a row (m.., d..: a merge, a decision), each loop from a decision to a merge
const row = (direction, ids, loops) => { const C = (id, from, to, guard) => ({ id, type: 'uml.ControlFlow', from, to, ...(guard ? { props: { guard } } : {}) });
  const nodes = [{ id: 'start', type: 'uml.InitialNode' }, ...ids.map(id => (id[0] === 'm' ? { id, type: 'uml.MergeNode' } : id[0] === 'd' ? { id, type: 'uml.DecisionNode', label: 'Again?' } : { id, type: 'uml.InteractionUse', label: 'Pack a box' })), { id: 'end', type: 'uml.ActivityFinalNode' }];
  return { schemaVersion: 2, nodes, edges: [C('s', 'start', ids[0]), ...ids.slice(1).map((id, i) => C(ids[i] + '-' + id, ids[i], id)), C('fin', ids.at(-1), 'end'), ...loops.map(([f, to]) => C('back-' + f, f, to, 'else'))],
    views: [{ id: 'v', diagram: 'uml.interaction-overview', direction, nodeIds: nodes.map(n => n.id) }] }; };

test('two loops back that overlap, neither inside the other, are the router\'s: one over the lane and one under, no crossing', () => {
  const m = row('right', ['m1', 'a', 'm2', 'b', 'd1', 'c', 'd2'], [['d1', 'm1'], ['d2', 'm2']]), { N, E } = laid(m), one = E['back-d1'], two = E['back-d2'];
  assert.ok(N.m1.col < N.m2.col && N.m2.col < N.d1.col && N.d1.col < N.d2.col, 'the premise: the two loops share the stretch from the second merge to the first decision');
  assert.deepEqual([one.fs, two.fs].sort(), ['B', 'T'], `one leaves by each side: ${one.fs} and ${two.fs}`);
  assert.deepEqual([one.ts, two.ts], [one.fs, two.fs], 'each comes into its merge by the side it left by');
  assert.deepEqual([bends(one), bends(two)], [2, 2]);
  assert.deepEqual(check(m, 'v'), [], 'given the same side point each, the two crossed');
});

for (const direction of ['right', 'down']) test(`a loop back inside another keeps its side point, as one alone does: each two turns, the outer further out (${direction})`, () => {
  const m = row(direction, ['m1', 'a', 'm2', 'b', 'd2', 'c', 'd1'], [['d1', 'm1'], ['d2', 'm2']]), { N, E } = laid(m), outer = E['back-d1'], inner = E['back-d2'], side = turned(direction, 'T'), k = direction === 'down' ? 0 : 1;
  assert.ok(N.m1.col < N.m2.col && N.d2.col < N.d1.col, 'the premise: the second loop lies inside the first');
  for (const [e, d, mg] of [[outer, N.d1, N.m1], [inner, N.d2, N.m2]]) { leaves(e, d, side); assert.ok(e.ts === side && at(e.pts.at(-1), points(mg)[side]), `${e.id} comes into its merge by the same point: ${e.ts}`); assert.equal(bends(e), 2, `${e.id}: out, back and in`); }
  assert.ok(outer.pts[1][k] < inner.pts[1][k], `the outer loop runs outside the inner: ${outer.pts[1][k]} and ${inner.pts[1][k]}`);
  // left to the router as two that overlap, each loop took four turns and pushed the flows of the lane off their straight runs
  assert.deepEqual(m.edges.filter(e => !e.id.startsWith('back-')).map(e => bends(E[e.id])), m.edges.filter(e => !e.id.startsWith('back-')).map(() => 0), 'the lane\'s flows run straight');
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

const gate = (view = {}, fares = {}, lines = []) => ({ schemaVersion: 2, nodes: [{ id: 'rider', type: 'uml.Actor', label: 'Rider' }, { id: 'fares', type: 'uml.Actor', label: 'Fare server', ...fares }, { id: 'gate', type: 'uml.Subject', label: 'Gate' },
  { id: 'enter', type: 'uml.UseCase', label: 'Tap in', parent: 'gate' }, { id: 'leave', type: 'uml.UseCase', label: 'Tap out', parent: 'gate' }, { id: 'price', type: 'uml.UseCase', label: 'Check the fare', parent: 'gate' }],
edges: [{ id: 'a1', type: 'uml.Association', from: 'rider', to: 'enter' }, { id: 'a2', type: 'uml.Association', from: 'rider', to: 'leave' }, { id: 'a3', type: 'uml.Association', from: 'price', to: 'fares' },
  { id: 'i1', type: 'uml.Include', from: 'enter', to: 'price' }, { id: 'i2', type: 'uml.Include', from: 'leave', to: 'price' }, ...lines],
views: [{ id: 'v', diagram: 'uml.use-case', nodeIds: ['rider', 'fares', 'gate', 'enter', 'leave', 'price'], ...view }] });
const cases = N => [N.enter, N.leave, N.price];

test('a decision\'s side point is a wish: with other lines between the exit\'s two nodes that it would cross, the exit is the router\'s', () => {
  // a step and the decision after it a lane apart, laid out down, two flows on and one back: held to the decision's side point
  // the flow back ran straight into the step's bottom across both flows on; left to the router it leaves the decision's top
  // beside the two that come in
  const m = fixture('exit-twin-flow'), { E } = laid(m);
  assert.deepEqual(check(m, 'v').map(p => p.message), []);
  assert.equal(E.back.fs, 'T', 'the flow back leaves by the side the two flows come in by');
  // the smallest views found that drew it (no models of a process: two nodes, pinned): a flowchart's terminator and decision
  // with two flows on and one back, and an overview's decision and initial node with a flow each way
  const pair = (diagram, a, b, line, edges, layout) => ({ schemaVersion: 2, nodes: [{ id: 'n0', type: a, label: 'Order' }, { id: 'n1', type: b, label: 'Line' }],
    edges: edges.map(([from, to, text], k) => ({ id: 'e' + k, type: line, from, to, ...(diagram === 'flowchart' ? { label: text } : { props: { guard: text } }) })),
    views: [{ id: 'v', diagram, direction: 'down', nodeIds: ['n0', 'n1'], layout }] });
  const small = pair('flowchart', 'flow.Terminator', 'flow.Decision', 'flow.Flow', [['n0', 'n1', 'yes'], ['n1', 'n0', 'the order is checked against the stock level'], ['n0', 'n1', 'no']], { n0: [0, 1], n1: [2, 2] });
  assert.deepEqual(check(small, 'v').map(p => p.message), []);
  const over = pair('uml.interaction-overview', 'uml.DecisionNode', 'uml.InitialNode', 'uml.ControlFlow', [['n0', 'n1', 'ok'], ['n1', 'n0', 'ok']], { n0: [0, 3], n1: [2, 0] });
  assert.deepEqual(check(over, 'v').map(p => p.message), []);
  // the side a flow back comes into a second decision by is a wish too: held to it, the flow back crossed the decision's flow on
  const N3 = (id, type, label) => ({ id, type, label }), F = (id, from, to, guard) => ({ id, type: 'uml.ControlFlow', from, to, ...(guard ? { props: { guard } } : {}) });
  const loop = { schemaVersion: 2, nodes: [N3('d', 'uml.DecisionNode', 'D'), N3('m', 'uml.DecisionNode', 'M'), N3('n2', 'uml.InteractionUse', 'Step 2')],
    edges: [F('back', 'd', 'm', 'again'), F('e1', 'm', 'n2', 'g1'), F('e2', 'd', 'n2')],
    views: [{ id: 'v', diagram: 'uml.interaction-overview', direction: 'right', nodeIds: ['d', 'm', 'n2'], layout: { d: [3, 2], m: [0, 2], n2: [2, 0] } }] };
  assert.deepEqual(check(loop, 'v').map(p => p.message), []);
});

test('a side given as a wish is dropped only where it draws a fault, the view is laid out once for it, and a side given as a rule holds', () => {
  // the view the flowchart above hands layoutTyped
  const view = soft => ({ nodes: [{ id: 'n0', col: 0, row: 1, w: 116, h: 40 }, { id: 'n1', col: 2, row: 2, w: 65, h: 32, shape: 'diamond' }],
    edges: [{ id: 'e0', from: 'n0', to: 'n1', label: 'yes', cut: 280 }, { id: 'e1', from: 'n1', to: 'n0', fromSide: 'top', ...(soft ? { softFrom: true } : {}), label: 'the order is checked against the stock level', cut: 280 }, { id: 'e2', from: 'n0', to: 'n1', label: 'no', cut: 280 }],
    direction: 'down', gap: 48, rgap: 56, labelGaps: true, repair: false, reroute: false, sideSwap: true });
  const crossings = g => routeAudit(g, '').filter(t => / cross$/.test(t)).length, memo = {};
  const g = layoutTyped(view(true), memo);
  assert.equal(crossings(g), 0);
  assert.equal(memo.runs, 1); layoutTyped(view(true), memo); assert.equal(memo.runs, 1, 'drawn from its memo the second time');
  const hard = layoutTyped(view(false));
  assert.equal(hard.edges.find(e => e.id === 'e1').fs, 'L', 'top, in the frame of a view laid out right');
  assert.ok(crossings(hard) > 0, 'the side point crosses a flow in');
  // a wish turned into a rule on the same side is another view to the memo (softFrom and softTo are in its key): laid out
  // again and drawn as the rule is drawn fresh, not as the wish was; and turned back, as the wish
  const pts = h => h.edges.map(e => e.pts);
  assert.deepEqual(pts(layoutTyped(view(false), memo)), pts(hard)); assert.equal(memo.runs, 2);
  assert.deepEqual(pts(layoutTyped(view(true), memo)), pts(g)); assert.equal(memo.runs, 3);
  // the wish kept where it draws no fault: the two-exit decision of the first test leaves by its side points still
  const two = flow(), a = laid(two); leaves(a.E.yes, a.N.ok, 'L'); leaves(a.E.no, a.N.ok, 'R');
});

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

const first = (N, why) => assert.ok(N.fares.x + N.fares.w < Math.min(...cases(N).map(n => n.x)), `${why}: the actor is before the use cases, at ${N.fares.x}`);
const last = (N, why) => assert.ok(N.fares.x > Math.max(...cases(N).map(n => n.x + n.w)), `${why}: the actor is after the use cases, at ${N.fares.x}`);

test('an actor with an association each way is no secondary actor: it stays with the primary actors', () => {
  const m = gate({}, {}, [{ id: 'a4', type: 'uml.Association', from: 'fares', to: 'enter' }]);
  assert.deepEqual(m.edges.filter(e => e.type === 'uml.Association' && (e.from === 'fares' || e.to === 'fares')).map(e => e.to === 'fares'), [true, false], 'the premise: one association comes into it and one starts at it');
  first(laid(m).N, 'one each way'); assert.deepEqual(check(m, 'v'), []);
});

test('a zone of its own, or one in the view\'s nodeOverrides, beats the secondary actor\'s default and "zones": false', () => {
  last(laid(gate()).N, 'the premise, no zone');
  first(laid(gate({}, { zone: 'first' })).N, 'zone "first" on the actor');
  first(laid(gate({ nodeOverrides: { fares: { zone: 'first' } } })).N, 'zone "first" in nodeOverrides');
  // the view's zone for the actor beats the actor's own, each way
  first(laid(gate({ nodeOverrides: { fares: { zone: 'first' } } }, { zone: 'last' })).N, 'nodeOverrides "first" over the actor\'s "last"');
  last(laid(gate({ nodeOverrides: { fares: { zone: 'last' } } }, { zone: 'first' })).N, 'nodeOverrides "last" over the actor\'s "first"');
  // "zones": false turns off the default, not a zone that is written
  last(laid(gate({ zones: false }, { zone: 'last' })).N, 'zones false, zone "last" on the actor');
  last(laid(gate({ zones: false, nodeOverrides: { fares: { zone: 'last' } } })).N, 'zones false, zone "last" in nodeOverrides');
});

test('a zone of "last" on an actor with a line of its own to a use case moves nothing in a view without arrange "flow"', () => {
  // two primary actors, one told "last": a view without arrange "flow" has no column after the flow, so the view is drawn as
  // without the word (the actor stood in a column of its own between the other actor and the subject, and the use cases moved)
  const till = (clerk = {}, view = {}) => ({ schemaVersion: 2, nodes: [{ id: 'shopper', type: 'uml.Actor', label: 'Shopper' }, { id: 'clerk', type: 'uml.Actor', label: 'Clerk', ...clerk }, { id: 'shop', type: 'uml.Subject', label: 'Shop' },
    { id: 'buy', type: 'uml.UseCase', label: 'Buy', parent: 'shop' }, { id: 'pay', type: 'uml.UseCase', label: 'Pay', parent: 'shop' }],
  edges: [{ id: 'a1', type: 'uml.Association', from: 'shopper', to: 'buy' }, { id: 'a2', type: 'uml.Association', from: 'clerk', to: 'pay' }, { id: 'i', type: 'uml.Include', from: 'buy', to: 'pay' }],
  views: [{ id: 'v', diagram: 'uml.use-case', nodeIds: ['shopper', 'clerk', 'shop', 'buy', 'pay'], ...view }] });
  const places = m => Object.fromEntries(Object.entries(laid(m).N).map(([id, n]) => [id, [n.x, n.y]]));
  assert.deepEqual(places(till({ zone: 'last' })), places(till()), 'the actor\'s own zone');
  assert.deepEqual(places(till({}, { nodeOverrides: { clerk: { zone: 'last' } } })), places(till()), 'a zone in nodeOverrides');
  assert.deepEqual(check(till({ zone: 'last' }), 'v'), []);
  // and Rider of the model above, with two associations of its own
  const m = gate(); m.nodes.find(n => n.id === 'rider').zone = 'last'; assert.deepEqual(places(m), places(gate()));
});

// a specialized actor: no association of its own, a generalization to the actor that has them
const shop = (direction, lines = []) => { const A = (id, label) => ({ id, type: 'uml.Actor', label }), U = (id, label) => ({ id, type: 'uml.UseCase', label, parent: 'shop' }), L = (id, t, from, to) => ({ id, type: 'uml.' + t, from, to });
  return { schemaVersion: 2, nodes: [A('shopper', 'Shopper'), A('bank', 'Bank'), A('card', 'Card bank'), A('member', 'Member'), { id: 'shop', type: 'uml.Subject', label: 'Shop' }, U('pay', 'Pay'), U('refund', 'Refund')],
    edges: [L('a1', 'Association', 'shopper', 'pay'), L('a2', 'Association', 'shopper', 'refund'), L('a3', 'Association', 'pay', 'bank'), L('a4', 'Association', 'refund', 'bank'), L('g', 'Generalization', 'card', 'bank'), L('g2', 'Generalization', 'member', 'shopper'), ...lines.map(l => L(...l))],
    views: [{ id: 'v', diagram: 'uml.use-case', direction, nodeIds: ['shopper', 'bank', 'card', 'member', 'shop', 'pay', 'refund'] }] }; };
const crosses = (e, b) => e.pts.some((p, i) => i && Math.min(p[0], e.pts[i - 1][0]) < b.x + b.w && Math.max(p[0], e.pts[i - 1][0]) > b.x && Math.min(p[1], e.pts[i - 1][1]) < b.y + b.h && Math.max(p[1], e.pts[i - 1][1]) > b.y);

test('a specialized actor with no association of its own stands with its general: a secondary actor\'s after the subject, a primary actor\'s before it', () => {
  for (const dir of ['right', 'down']) { const m = shop(dir), { g, N, E } = laid(m), box = g.families.find(f => f.id === 'shop'), k = dir === 'down' ? 'y' : 'x', len = dir === 'down' ? 'h' : 'w';
    // the premise: Card bank and Member have no association, and Bank is a secondary actor
    assert.ok(!m.edges.some(e => e.type === 'uml.Association' && ['card', 'member'].some(id => e.from === id || e.to === id)));
    assert.ok(N.bank[k] >= box[k] + box[len], `${dir}: the secondary actor is after the subject`);
    assert.ok(N.card[k] >= box[k] + box[len], `${dir}: its specialization is after the subject too, at ${N.card[k]}`);
    assert.ok(N.member[k] + N.member[len] <= box[k] && N.shopper[k] + N.shopper[len] <= box[k], `${dir}: the primary actor and its specialization are before it`);
    for (const id of ['g', 'g2']) { assert.ok(!crosses(E[id], box), `${dir}: ${id} does not lead through the subject`); assert.equal(bends(E[id]), 0, `${dir}: ${id} is one straight line`); }
    assert.deepEqual(check(m, 'v'), [], dir); }
});

test('a family of actors is last only where each member with an association is a secondary actor, and a cycle of generalizations ends', () => {
  // Card bank is also a kind of Shopper, a primary actor: the family is mixed, and it stays with the primary actors
  const mixed = laid(shop('right', [['g3', 'Generalization', 'card', 'shopper']])), box = mixed.g.families.find(f => f.id === 'shop');
  assert.ok(mixed.N.card.x + mixed.N.card.w <= box.x, `a mixed family's actor is before the subject: at ${mixed.N.card.x}`);
  assert.ok(mixed.N.bank.x >= box.x + box.w, 'the secondary actor itself is still after it');
  // Bank a kind of Card bank and Card bank a kind of Bank: the walk ends, both after the subject
  const ring = laid(shop('right', [['g4', 'Generalization', 'bank', 'card']])), b2 = ring.g.families.find(f => f.id === 'shop');
  assert.ok(ring.N.card.x >= b2.x + b2.w && ring.N.bank.x >= b2.x + b2.w);
});

test('a specialized actor follows the zone its general was given, not only the one its general\'s lines give', () => {
  for (const dir of ['right', 'down']) { const k = dir === 'down' ? 'y' : 'x', len = dir === 'down' ? 'h' : 'w';
    // Bank is a secondary actor told to stay with the other actors: Card bank, a kind of it, stays there too
    for (const how of ['own', 'nodeOverrides']) { const m = shop(dir); if (how === 'own') m.nodes.find(n => n.id === 'bank').zone = 'first'; else m.views[0].nodeOverrides = { bank: { zone: 'first' } };
      const { g, N, E } = laid(m), box = g.families.find(f => f.id === 'shop');
      assert.ok(N.bank[k] + N.bank[len] <= box[k], `${dir}, ${how}: the general is before the subject`);
      assert.ok(N.card[k] + N.card[len] <= box[k], `${dir}, ${how}: its specialization is before it too, at ${N.card[k]}`);
      assert.ok(!crosses(E.g, box), `${dir}, ${how}: the generalization does not lead through the subject`); }
  }
});

test('zone "last" on a specialized actor of a plain use case view is nothing written: its family stands where it stood, with zones on and off', () => {
  const place = g => g.nodes.map(n => [n.id, Math.round(n.x), Math.round(n.y)]);
  for (const dir of ['right', 'down']) {
    // Bank is secondary, Card bank a kind of it, Chip bank a kind of Card bank: neither of the two has a line of its own
    const family = () => shop(dir, [['g5', 'Generalization', 'chip', 'card']]);
    const withChip = m => { m.nodes.push({ id: 'chip', type: 'uml.Actor', label: 'Chip bank' }); m.views[0].nodeIds.push('chip'); return m; };
    const plain = place(layout(withChip(family()), 'v'));
    for (const id of ['card', 'chip']) for (const how of ['own', 'nodeOverrides']) {
      const m = withChip(family()); if (how === 'own') m.nodes.find(n => n.id === id).zone = 'last'; else m.views[0].nodeOverrides = { [id]: { zone: 'last' } };
      assert.deepEqual(place(layout(m, 'v')), plain, `${dir}: "last" on ${id} (${how}) moves no actor`);
    }
    // with "zones": false every actor is in the actors' column: "last" on the specialized one does not take it out alone
    const off = () => { const m = shop(dir); m.views[0].zones = false; return m; };
    const told = off(); told.nodes.find(n => n.id === 'card').zone = 'last';
    assert.deepEqual(place(layout(told, 'v')), place(layout(off(), 'v')), `${dir}, zones off: "last" on the specialized actor is nothing written`);
    // and on the secondary actor itself it still holds its place after the subject, as before
    const held = off(); held.nodes.find(n => n.id === 'bank').zone = 'last';
    const { g, N } = laid(held), box = g.families.find(f => f.id === 'shop'), k = dir === 'down' ? 'y' : 'x', len = dir === 'down' ? 'h' : 'w';
    assert.ok(N.bank[k] >= box[k] + box[len], `${dir}, zones off: a secondary actor told "last" is after the subject`);
    // and its specialization follows it there, told "last" itself or told nothing: the family is not drawn apart, with
    // the generalization through the subject. Told another word, it stays with the other actors
    assert.ok(N.card[k] >= box[k] + box[len], `${dir}, zones off: the specialization follows its general, at ${N.card[k]}`);
    for (const word of ['last', 'first']) { const both = off(); both.nodes.find(n => n.id === 'bank').zone = 'last'; both.nodes.find(n => n.id === 'card').zone = word;
      const b = laid(both), bx = b.g.families.find(f => f.id === 'shop');
      if (word === 'last') { assert.ok(b.N.card[k] >= bx[k] + bx[len], `${dir}, zones off, both told "last": together after the subject`); assert.ok(!crosses(b.E.g, bx), `${dir}: the generalization is not through the subject`); }
      else assert.ok(b.N.card[k] + b.N.card[len] <= bx[k], `${dir}, zones off: a specialization told "first" stays before the subject`); }
  }
});

test('a secondary actor that a primary actor is a kind of is drawn after the subject, not in a column of its own before it', () => {
  // Manager approves leave, which Staff is told of; Manager asks for leave too, and is a kind of Staff. The turned
  // generalization ranked Staff before Manager and so before the use case it is drawn after: a column between the actors
  // and the subject, an empty one after it, and a picture twice as wide
  for (const dir of ['right', 'down']) { const k = dir === 'down' ? 'y' : 'x', len = dir === 'down' ? 'h' : 'w';
    const A = (id, label) => ({ id, type: 'uml.Actor', label }), U = (id, label) => ({ id, type: 'uml.UseCase', label, parent: 'hr' }), L = (id, t, from, to) => ({ id, type: 'uml.' + t, from, to });
    const m = { schemaVersion: 2, nodes: [A('staff', 'Staff'), A('manager', 'Manager'), { id: 'hr', type: 'uml.Subject', label: 'Leave' }, U('approve', 'Approve leave'), U('ask', 'Ask for leave')],
      edges: [L('a1', 'Association', 'manager', 'approve'), L('a2', 'Association', 'approve', 'staff'), L('a3', 'Association', 'manager', 'ask'), L('g', 'Generalization', 'manager', 'staff')],
      views: [{ id: 'v', diagram: 'uml.use-case', direction: dir, nodeIds: ['staff', 'manager', 'hr', 'approve', 'ask'] }] };
    const { g, N } = laid(m), box = g.families.find(f => f.id === 'hr');
    assert.ok(N.manager[k] + N.manager[len] <= box[k], `${dir}: the primary actor is before the subject`);
    assert.ok(N.staff[k] >= box[k] + box[len], `${dir}: the secondary actor is after it, at ${N.staff[k]} (the subject ends at ${box[k] + box[len]})`);
    assert.ok(box[k] - (N.manager[k] + N.manager[len]) < 200, `${dir}: no empty column between the actors and the subject (${box[k] - N.manager[k] - N.manager[len]} px)`);
    assert.deepEqual(check(m, 'v').map(p => p.message), []);
  }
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

test('a card\'s title is paint: one that holds a word the audit says ("through") draws the picture another title of its width draws', () => {
  // The guards counted check()'s sentences by their words, and a sentence holds its cards' names: with every card titled
  // "Pay through k", each sentence was a line through a card, the second layout was asked for and another picture kept
  // (the third view here drew clean under that title and two labels on lines under any other)
  const D = 'flow.Decision', P = 'flow.Process', T = 'flow.Terminator', long = 'checks the stock level and the price list before it goes on', mid = 'the order is checked against the stock level';
  const views = [
    [[D, T, T, D, T], [[4, 2, 'ok'], [4, 0], [2, 1, 'no'], [4, 2, long], [3, 1], [1, 2], [4, 1]], 'down'],
    [[D, D, P, P], [[3, 0, 'paid in full'], [1, 2, mid], [3, 2, long], [3, 0, 'stock']]],
    [[D, P, P, D, T], [[1, 0, long], [4, 3], [3, 4, mid], [3, 2], [2, 3], [2, 0, mid]], 'down'],
  ];
  const geo = g => JSON.stringify([g.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]), g.edges.map(e => [e.id, e.pts, e.lbl && [e.lbl.x, e.lbl.y, e.lbl.w, e.lbl.h]]), g.bounds]);
  const quiet = f => { const w = console.warn; console.warn = () => {}; try { return f(); } finally { console.warn = w; } };
  views.forEach(([types, lines, direction], k) => {
    const model = word => ({ schemaVersion: 2, nodes: types.map((type, i) => ({ id: 'n' + i, type, label: `${word} ${i}` })),
      edges: lines.map(([a, b, label], i) => ({ id: 'e' + i, from: 'n' + a, to: 'n' + b, type: 'flow.Flow', ...(label ? { label } : {}) })),
      views: [{ id: 'v', diagram: 'flowchart', nodeIds: types.map((_, i) => 'n' + i), ...(direction ? { direction } : {}) }] });
    const [a, b] = ['Pay through', 'Pay thruogh'].map(w => quiet(() => layout(model(w), 'v')));
    assert.deepEqual(a.nodes.map(n => [n.w, n.h]), b.nodes.map(n => [n.w, n.h]), `view ${k}: the two titles are one width`);
    assert.equal(geo(a), geo(b), `view ${k}: the word in the titles changed the picture`);
  });
});
