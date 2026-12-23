// Ports moved apart for their labels (layoutPass's labelPitch, src/layout/layered.js) must not draw a view worse than the side's
// own gap did. Two things went wrong in small views: a moved port's place came out a few bits from another port that is the
// same coordinate on paper, which the router took for a second track; and the later passes, seeing the ports elsewhere, chose a
// route or a swap that drew a crossing, or laid a label on a line. A moved port lies on a 1/64 px grid now, and layoutTyped lays
// a view whose ports moved out with the side's own gap too, and keeps that one where check() has less to say of it. The own-gap
// view is laid out at both row placements where the first still draws a fault, and two lines side by side under 4 px apart
// count as a fault there, which check() does not name, and so does a label left with no room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../src/map/typed.js';
import '../src/typed/draw.js';
import '../src/uml/class.js';
import '../src/uml/component.js';
import { check, layout } from '../src/map/api.js';
import { layoutTyped } from '../src/typed/layout.js';
import { layoutGraph } from '../src/layout/layered.js';
import { leaveIssues, overlapIssues, routeAudit, throughIssues } from '../src/layout/audit.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = name => JSON.parse(readFileSync(join(here, 'fixtures', name + '.json'), 'utf8'));
const told = g => [...overlapIssues(g, ''), ...routeAudit(g, ''), ...throughIssues(g, ''), ...leaveIssues(g, '')];
// the pairs of distinct coordinates of a view's lines that lie less than 1e-6 px apart, on either axis
const near = g => [0, 1].flatMap(ax => { const u = [...new Set(g.edges.flatMap(e => e.pts.map(p => p[ax])))].sort((a, b) => a - b); return u.slice(1).map((v, i) => [u[i], v]).filter(([a, b]) => b - a < 1e-6); });
const quiet = f => { const w = console.warn; console.warn = () => {}; try { return f(); } finally { console.warn = w; } };

test('a class view laid out down, four lines into a 96 px top: ports one coordinate on paper are one coordinate, and no two lines share a line', () => {
  // Item's first port and Line's first port both lie where their sides' middle 84 % starts, x = 7.68: summed from scaled
  // pitches one came out 7.679999999999993, a second track to the router, which laid Item-Line on Item-Order's line
  const m = fixture('pitch-noise-class'), g = quiet(() => layout(m, 'v'));
  assert.deepEqual(check(m, 'v').map(p => p.message), []);
  assert.deepEqual(near(g), []);
  // and the view drawn is the one with its ports moved: without the grid, check() names the shared line of that view, and the
  // view with the side's own gap is drawn in its place, whose whole-number ports say nothing of the rounding
  assert.equal(g.pitched, true);
  const end = (id, k) => g.edges.find(e => e.id === id).pts.at(k)[0];
  assert.deepEqual([end('e2', 0), end('e0', -1)], [7.6875, 7.6875], "Item's first port and Line's first port");
});

test('a moved port lies on a 1/64 px grid, and one that kept its place has the coordinate the side\'s own gap gives', () => {
  const g = quiet(() => layout(fixture('pitch-noise-class'), 'v'));
  const tops = g.edges.map(e => (e.from === 'c2' ? e.pts[0] : e.to === 'c2' ? e.pts.at(-1) : null)).filter(Boolean).map(p => p[0]).sort((a, b) => a - b); // Item's top
  assert.equal(tops.length, 4);
  assert.equal(g.pitched, true, 'the ports of the view drawn are the moved ones');
  assert.ok(tops.some(x => x !== Math.round(x)), `a moved port is off the whole pixels: ${tops}`);
  tops.forEach(x => assert.equal(Math.round(x * 64) / 64, x, `${x} is on the grid`));
  // a hub of four lines with a multiplicity each, which check() has nothing to say of either way, so the moved ports are
  // the ones drawn: 22.4 px apart on paper, which summed gave 130.4, 152.8, 175.20000000000002 and 197.60000000000002
  const four = { nodes: [{ id: 'hub', col: 0, row: 1, w: 150, h: 80 }, ...[0, 1, 2, 3].map(k => ({ id: 'p' + k, col: 1, row: k, w: 150, h: 80 }))],
    edges: [0, 1, 2, 3].map(k => ({ id: 'l' + k, from: 'hub', to: 'p' + k, end: { from: 'none', to: 'none', labels: { from: { mult: '1' } } } })) };
  const f = layoutTyped(four);
  assert.equal(f.pitched, true); assert.deepEqual(told(f), []);
  assert.deepEqual(f.edges.map(e => e.pts[0][1]), [130.40625, 152.796875, 175.203125, 197.59375]);
  // a hub's three lines, the first with a multiplicity: the line level with its far node keeps its port to the bit
  const hub = { nodes: [{ id: 'hub', col: 0, row: 1, w: 150, h: 110 }, ...[0, 1, 2].map(k => ({ id: 'p' + k, col: 1, row: k, w: 150, h: 110 }))],
    edges: [0, 1, 2].map(k => ({ id: 'l' + k, from: 'hub', to: 'p' + k, ...(k ? {} : { end: { from: 'none', to: 'none', labels: { from: { mult: '1' } } } }) })) };
  const plain = { ...hub, edges: hub.edges.map(e => ({ id: e.id, from: e.from, to: e.to })) };
  const at = (h, id) => h.edges.find(e => e.id === id).pts[0][1];
  const a = layoutTyped(hub), b = layoutTyped(plain);
  assert.equal(at(a, 'l1'), at(b, 'l1'));
  assert.equal(at(a, 'l1') - at(a, 'l0'), 26);
});

test('five classes and seven lines, laid out right: no crossing, as with the side\'s own gap', () => {
  assert.deepEqual(check(fixture('pitch-cross-class'), 'v').map(p => p.message), []);
});

test('three nodes in one column, one role label: the lines do not cross', () => {
  // the role moved the far port 30 px, the crossings pass then swapped two ports for it, and the line round the middle node
  // was drawn by the last resort over the labelled one
  assert.deepEqual(told(layoutTyped(fixture('pitch-swap-view'))), []);
});

test('three lines between one pair, one multiplicity: the parallel lines do not cross', () => {
  assert.deepEqual(told(layoutTyped(fixture('pitch-pair-view'))), []);
});

test('a role beside a labelled line: the label does not lie on another line', () => {
  assert.deepEqual(told(layoutTyped(fixture('pitch-label-view'))), []);
});

test('the view with the side\'s own gap is laid out at the other row placement too, and the better of the two set against the moved ports', () => {
  // five nodes and six lines: centred on their rows, the moved ports and the own gap each drew one crossing, and at the rows'
  // tops the moved ports drew one too. The own gap at the rows' tops, which draws none, was never laid out
  const a = fixture('pitch-rows-view'), ma = {}, ga = quiet(() => layoutTyped(a, ma));
  assert.deepEqual(told(ga), []);
  assert.ok(ma.tops >= 2, `row-top layouts: ${ma.tops}`);
  // four nodes and eight lines, the other way about: the moved ports kept their rows' tops (as many crossings centred, fewer
  // turns), where the own gap draws three crossings too; centred it draws one
  const b = fixture('pitch-rows-top-view'), cross = g => told(g).filter(s => / cross$/.test(s)).length;
  const gb = quiet(() => layoutTyped(b)), own = quiet(() => layoutTyped({ ...fixture('pitch-rows-top-view'), ownGap: true }));
  assert.equal(cross(own), 1);
  assert.ok(cross(gb) <= cross(own), `${cross(gb)} crossings for the own gap's ${cross(own)}`);
});

// the pairs of stretches of two lines of a view that run side by side under 4 px apart for more than 8 px
const beside = g => { const segs = g.edges.flatMap((e, i) => e.pts.slice(1).map((q, k) => [e.pts[k], q, i])), out = [];
  segs.forEach(([a, b, i], x) => segs.slice(x + 1).forEach(([c, d, j]) => { if (i !== j) [0, 1].forEach(k => { const o = 1 - k, apart = Math.abs(a[k] - c[k]);
    const along = Math.min(Math.max(a[o], b[o]), Math.max(c[o], d[o])) - Math.max(Math.min(a[o], b[o]), Math.min(c[o], d[o]));
    if (a[k] === b[k] && c[k] === d[k] && apart < 4 && along > 8) out.push([g.edges[i].id, g.edges[j].id, apart, along]); }); }));
  return out; };

test('four classes and five relationships, laid out right: no two lines run side by side closer than 4 px', () => {
  // a composition of Line and Order along y 118 and a dependency of the same two along y 115, 3 px apart for 298 px: a port
  // moved for its label stood beside its neighbour's track, and check(), which counts lines under 1 px apart, said nothing
  const m = fixture('pitch-beside-class'), g = quiet(() => layout(m, 'v'));
  assert.deepEqual(beside(g), []);
  assert.deepEqual(check(m, 'v').map(p => p.message), []);
});

test('three nodes in one column and five lines, laid out down: every label is drawn, as with the side\'s own gap', () => {
  // the view with its ports moved was 214 px narrower, and "checks the stock level" had no room on its line: not drawn. No
  // line crossed and no label lay on a line, so the guard saw nothing to set against the own gap, which draws every label
  const g = quiet(() => layoutTyped(fixture('pitch-room-view')));
  assert.deepEqual(told(g), []);
  assert.deepEqual(g.edges.filter(e => e.label && !e.lbl).map(e => e.id), []);
});

test('the second layout is made only where it can win: not for a view check() has nothing to say of, nor for one no label moved a port in', () => {
  const hub = more => ({ nodes: [{ id: 'hub', col: 0, row: 1, w: 160, h: 120 }, ...[0, 1, 2].map(k => ({ id: 'p' + k, col: 1, row: k, w: 160, h: 120 }))],
    edges: [0, 1, 2].map(k => ({ id: 'l' + k, from: 'hub', to: 'p' + k, ...more })) });
  const passes = dg => { const memo = {}; layoutTyped(dg, memo); return memo.passes; };
  // ports moved, nothing to say: one layout
  assert.equal(passes(hub({ end: { from: 'none', to: 'none', labels: { from: { mult: '1' } } } })), 1);
  // the swap view: something to say of the moved ports' layout, so the side's own gap is tried, and wins
  const memo = {}, g = layoutTyped(fixture('pitch-swap-view'), memo);
  assert.ok(memo.passes > 1, `passes: ${memo.passes}`);
  assert.deepEqual(g.edges.filter(e => e.from === 'n0').map(e => e.pts[0][0]).sort((a, b) => a - b), [54, 106]);
  // the same view without its role label: no port moved, and it is laid out as often as before
  const bare = fixture('pitch-swap-view'); bare.edges.forEach(e => delete e.end);
  const m2 = {}; layoutTyped(bare, m2);
  assert.ok(m2.passes < memo.passes, `bare ${m2.passes}, labelled ${memo.passes}`);
});

test('a view laid out from its memo is laid out again when an end label changes, and not when nothing does', () => {
  const node = (id, col, row) => ({ id, col, row, w: 160, h: 120 });
  const hub = mult => ({ nodes: [node('hub', 0, 1), node('p0', 1, 0), node('p1', 1, 1), node('p2', 1, 2)],
    edges: [0, 1, 2].map(k => ({ id: 'l' + k, from: 'hub', to: 'p' + k, ...(mult ? { end: { from: 'none', to: 'none', labels: { from: { mult } } } } : {}) })) });
  const ys = g => g.edges.map(e => e.pts[0][1]), memo = {};
  const plain = ys(layoutTyped(hub(), memo)); assert.equal(memo.runs, 1);
  assert.deepEqual(ys(layoutTyped(hub(), memo)), plain); assert.equal(memo.runs, 1);
  // a multiplicity typed on each line: the ports as a view laid out afresh has them, 26 px apart
  const again = ys(layoutTyped(hub('1'), memo)); assert.equal(memo.runs, 2);
  assert.deepEqual(again, ys(layoutTyped(hub('1'))));
  assert.deepEqual(again.slice(1).map((v, i) => v - again[i]), [26, 26]);
  assert.deepEqual(ys(layoutTyped(hub('1'), memo)), again); assert.equal(memo.runs, 2);
  // as far as the ends move ports, and no further: with 36 more nodes, 40 in all, the multiplicity lays the view out again; with
  // 37, a view the ends move nothing in (layoutPass's LABEL_PITCH_CAP), it is drawn from the memo, as a view laid out afresh is
  const big = (n, mult) => { const h = hub(mult); for (let k = 0; k < n; k++) h.nodes.push(node('x' + k, 2 + (k % 6), Math.floor(k / 6))); return h; };
  for (const [n, runs] of [[36, 2], [37, 1]]) { const m = {}; layoutTyped(big(n), m);
    assert.deepEqual(ys(layoutTyped(big(n, '1'), m)), ys(layoutTyped(big(n, '1'))), `${n + 4} nodes`); assert.equal(m.runs, runs, `${n + 4} nodes`); }
});

test('a map view reads no label pitch: its ports keep the side\'s own gap', () => {
  const g = layoutGraph(fixture('pitch-swap-view'), true);
  const top = g.edges.map(e => (e.from === 'n0' ? e.pts[0] : e.to === 'n0' ? e.pts.at(-1) : null)).filter(Boolean).map(p => p[0]).sort((a, b) => a - b);
  assert.deepEqual(top.slice(1).map((v, i) => v - top[i]), [26, 26]);
});

test('a view of few lines that cross more often than the guard counts as dense is still laid out with the side\'s own gap, and that one kept', () => {
  // Four cards and eight lines, each with labels at its ends: the moved ports drew nine crossings, more than DENSE (8),
  // where a view is left as it is, since a second layout of a dense view seldom wins. A view of at most 32 lines is
  // small enough whatever it draws (the bound was DENSE lines when this was written), and its second layout draws four
  const g = quiet(() => layoutTyped(fixture('pitch-dense-view')));
  assert.equal(g.edges.length, 8);
  assert.equal(told(g).filter(s => /^: edges .* cross$/.test(s)).length, 4, told(g).join('\n'));
});

test('the side\'s own gap is tried for a view of up to 32 lines however many crossings the moved ends drew', () => {
  // the second layout was not made for a view with more than eight crossings unless it had no more than eight lines, so the
  // views the moved ends drew worst kept them: three classes and ten associations drew 10 crossings, and none with the own gap
  const P = (id, label) => ({ id, type: 'uml.Property', label });
  const model = (diagram, nodes, line, lines) => ({ schemaVersion: 2, nodes, edges: lines.map(([id, from, to, label]) => ({ id, type: line, from, to, ...(label ? { label } : {}) })),
    views: [{ id: 'v', diagram, nodeIds: nodes.map(n => n.id) }] });
  const crossings = m => { const g = layout(m, 'v'), c = check(m, 'v').map(p => p.message);
    assert.deepEqual(g.edges.filter(e => e.label && !e.lbl).map(e => e.label), [], 'every name is drawn');
    assert.deepEqual(c.filter(x => !/cross$/.test(x)), [], 'and check() names nothing but crossings');
    return [c.length, Math.round(g.bounds.w)]; };
  const cls = model('uml.class', [{ id: 'n0', type: 'uml.Class', label: 'Order', members: [P('n0.m0', 'and'), P('n0.m1', 'list'), P('n0.m2', 'goes'), P('n0.m3', 'the')] }, { id: 'n1', type: 'uml.Class', label: 'Line' },
    { id: 'n2', type: 'uml.Class', label: 'Item', members: [P('n2.m0', 'level'), P('n2.m1', 'price'), P('n2.m2', 'it')] }], 'uml.Association',
  [['a0', 'n1', 'n0', 'who paid in full checks the stock level'], ['a1', 'n2', 'n0', 'who paid in full'], ['a2', 'n1', 'n0', 'list before'], ['a3', 'n2', 'n0', 'that holds the item for the buyer who'],
    ['a4', 'n0', 'n1', 'on to the depot'], ['a5', 'n2', 'n0', 'in full checks'], ['a6', 'n0', 'n2', 'stock level'], ['a7', 'n2', 'n0'], ['a8', 'n2', 'n0', 'in full checks the stock level and the price'], ['a9', 'n1', 'n0']]);
  assert.deepEqual(crossings(cls), [0, 970], 'ten associations: no crossing (it drew 10)');
  // twelve dependencies between a component and two artifacts: 3 crossings (it drew 10)
  const comp = model('uml.component', [{ id: 'n0', type: 'uml.Component', label: 'Order' }, { id: 'n1', type: 'uml.Artifact', label: 'Line' }, { id: 'n2', type: 'uml.Artifact', label: 'Item' }], 'uml.Dependency',
    [['e8', 'n1', 'n2', 'for the'], ['e10', 'n2', 'n0', 'in full checks'], ['e7', 'n1', 'n0', 'and'], ['e2', 'n2', 'n0', 'the item for'], ['e3', 'n0', 'n2', 'the stock level and the price list before it goes on'],
      ['e11', 'n2', 'n0', 'item for the buyer who paid in'], ['e0', 'n2', 'n0', 'on'], ['e5', 'n1', 'n0', 'stock level'], ['e6', 'n0', 'n1', 'the item for the buyer who paid in full checks the'], ['e1', 'n2', 'n0', 'paid'],
      ['e9', 'n1', 'n0', 'in full checks the'], ['e4', 'n2', 'n0', 'full checks the stock']]);
  assert.equal(crossings(comp)[0], 3, 'twelve dependencies: three crossings');
  // past 16 lines, where the bound stood next: five classes and 17 associations (9 crossings), nine classes and 28 (18)
  assert.equal(crossings(fixture('pitch-17-lines-class'))[0], 2, '17 associations: two crossings');
  assert.equal(crossings(fixture('pitch-28-lines-class'))[0], 11, '28 associations: eleven crossings');
  // and past 32 lines a view of at most 8 crossings is still laid out a second time: twelve classes and 33 associations
  // drew one crossing with the ends moved (the lines bound alone would leave it)
  assert.equal(crossings(fixture('pitch-33-lines-class'))[0], 0, '33 associations and one crossing with the ends moved: none');
  // the bound itself, from both sides. Five classes and 32 associations: with the own gap no two lines lie on one line (at a
  // bound of 31 two pairs do). Nine classes and 33 associations with 46 crossings: past it, the ends stay moved and one pair of
  // lines shares a line (a bound of 33 draws none and 35 crossings; the cost of that is why it stands at 32)
  const drawn = m => { const g = quiet(() => layout(m, 'v')), t = told(g); return [t.filter(s => / share a line$/.test(s)).length, t.filter(s => / cross$/.test(s)).length]; };
  assert.deepEqual(drawn(fixture('pitch-32-lines-class')), [0, 109], '32 associations: laid out with the own gap');
  assert.deepEqual(drawn(fixture('pitch-33-dense-class')), [1, 46], '33 associations and 46 crossings: not laid out a second time');
});
