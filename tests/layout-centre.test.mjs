// A typed view's nodes are centred on their row (src/layout/layered.js, layoutPass's place): a chain of nodes of other sizes,
// one a rank, is drawn on one axis with straight lines, laid out right and down. A node whose lines name a port keeps its
// row's top, where its ports are level with the next node's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAR, FAR_78, ROW_TOP, layoutGraph } from '../src/layout/layered.js';
import { layoutTyped } from '../src/typed/layout.js';
import { routeAudit, overlapIssues } from '../src/layout/audit.js';
import { cpuMs } from './clock.mjs';

// a start circle, a task, a decision diamond and an end circle, as their shapes size them
const CHAIN = dir => ({ direction: dir, nodes: [{ id: 'start', col: 0, row: 0, w: 32, h: 32 }, { id: 'task', col: 1, row: 0, w: 168, h: 64 }, { id: 'ask', col: 2, row: 0, w: 96, h: 48 }, { id: 'big', col: 3, row: 0, w: 220, h: 140 }, { id: 'end', col: 4, row: 0, w: 32, h: 32 }],
  edges: [['start', 'task'], ['task', 'ask'], ['ask', 'big'], ['big', 'end']].map(([from, to]) => ({ id: from + '-' + to, from, to })) });
const mid = (n, k) => n[k] + n[k === 'x' ? 'w' : 'h'] / 2;

test('a chain of nodes of other sizes, one a rank, runs straight: every node on one axis and every line two points, right and down', () => {
  for (const dir of ['right', 'down']) { const g = layoutTyped(CHAIN(dir)), across = dir === 'down' ? 'x' : 'y';
    assert.deepEqual([overlapIssues(g, ''), routeAudit(g, '')], [[], []], dir);
    assert.equal(new Set(g.nodes.map(n => mid(n, across))).size, 1, `${dir}: one centre line, ${g.nodes.map(n => mid(n, across))}`);
    g.edges.forEach(e => assert.equal(e.pts.length, 2, `${dir}: ${e.id} is straight, ${JSON.stringify(e.pts)}`)); }
});

test('laid out with each node at its row\'s top (as up to 2026.12.8) the same chain turns twice on the way to a node its line cannot reach straight', () => {
  const g = layoutTyped({ ...CHAIN('right'), [ROW_TOP]: true });
  assert.equal(new Set(g.nodes.map(n => n.y)).size, 1, 'every node at the row\'s top');
  assert.deepEqual(g.edges.map(e => e.pts.length), [2, 2, 4, 4]); // the 140 px node's middle is below the 48 px one, and the 32 px end above it
});

test('a node on a half row lies between its two rows\' centre lines, and a fan of two keeps its nodes level with their own rows', () => {
  const g = layoutTyped({ nodes: [{ id: 'a', col: 0, row: .5, w: 100, h: 40 }, { id: 'b', col: 1, row: 0, w: 100, h: 120 }, { id: 'c', col: 1, row: 1, w: 100, h: 60 }, { id: 'd', col: 2, row: 0, w: 100, h: 30 }],
    edges: [{ id: 'ab', from: 'a', to: 'b' }, { id: 'ac', from: 'a', to: 'c' }, { id: 'bd', from: 'b', to: 'd' }] }), at = Object.fromEntries(g.nodes.map(n => [n.id, n]));
  assert.equal(mid(at.a, 'y'), (mid(at.b, 'y') + mid(at.c, 'y')) / 2);
  assert.equal(mid(at.d, 'y'), mid(at.b, 'y')); assert.equal(g.edges.find(e => e.id === 'bd').pts.length, 2);
  assert.deepEqual(overlapIssues(g, ''), []);
});

test('rows of nodes all one size are laid out as before: centring moves nothing', () => {
  const dg = { nodes: [{ id: 'a', col: 0, row: 0, w: 140, h: 80 }, { id: 'b', col: 1, row: 0, w: 120, h: 80 }, { id: 'c', col: 1, row: 1, w: 90, h: 50 }, { id: 'd', col: 0, row: 1, w: 90, h: 50 }], edges: [{ id: 'x', from: 'a', to: 'b' }, { id: 'y', from: 'a', to: 'c' }] };
  const box = g => [g.nodes.map(n => [n.id, n.x, n.y]), g.edges.map(e => e.pts)];
  assert.deepEqual(box(layoutTyped(dg)), box(layoutTyped({ ...dg, [ROW_TOP]: true })));
});

test('a node whose line names a port keeps its row\'s top, so its ports stay level with the ports of the node beside it', () => {
  const dg = { repair: false, nodes: [{ id: 'a', col: 0, row: 0, w: 96, h: 56 }, { id: 'b', col: 1, row: 0, w: 96, h: 66 }, { id: 'plain', col: 2, row: 0, w: 96, h: 30 }],
    edges: [{ id: 'p', from: 'a', to: 'b', fromPort: 'a1', toPort: 'b1', fromSide: 'right', toSide: 'left' }, { id: 'q', from: 'b', to: 'plain' }] };
  const g = layoutTyped(dg), at = Object.fromEntries(g.nodes.map(n => [n.id, n]));
  assert.deepEqual([at.a.y, at.b.y], [0, 0], 'the two with ports at the top');
  assert.equal(mid(at.plain, 'y'), 33, 'the plain node on the row\'s centre line');
});

test('a view of more than 40 nodes is laid out with each node at its row\'s top, as before: a view that large is not laid out both ways', () => {
  const sizes = [[32, 32], [168, 64], [96, 48], [220, 140]], chain = n => ({ nodes: Array.from({ length: n }, (_, k) => ({ id: 'n' + k, col: k % 10, row: Math.floor(k / 10), w: sizes[k % 4][0], h: sizes[k % 4][1] })),
    edges: Array.from({ length: n - 1 }, (_, k) => ({ id: 'e' + k, from: 'n' + k, to: 'n' + (k + 1) })) });
  const box = g => [g.nodes.map(n => [n.id, n.x, n.y]), g.edges.map(e => e.pts)], tops = g => new Set(g.nodes.filter(n => n.row === 0).map(n => n.y)).size;
  const big = chain(41), small = chain(40);
  assert.deepEqual(box(layoutTyped(big)), box(layoutTyped({ ...big, [ROW_TOP]: true })));
  assert.equal(tops(layoutTyped(big)), 1, 'the first row\'s nodes at one top');
  assert.equal(new Set(layoutTyped(small).nodes.filter(n => n.row === 0).map(n => mid(n, 'y'))).size, 1, '40 nodes: the first row\'s nodes on one centre line');
});

// The second layout (each node at its row's top) is taken where the centred view leaves check() something to say, and it
// costs as much as the first. memo.tops counts the row-top layouts of a call, memo.passes all of them.
const SIZE = { S: [32, 32], T: [168, 64], D: [96, 48], B: [220, 140], M: [120, 90] };
const GRID = (sizes, edges, more) => ({ nodes: [...sizes].map((s, k) => ({ id: 'n' + k, col: k % 3, row: Math.floor(k / 3), w: SIZE[s][0], h: SIZE[s][1] })), edges: edges.map(([a, b]) => ({ id: `e${a}-${b}`, from: 'n' + a, to: 'n' + b })), ...more });
const places = g => JSON.stringify([g.nodes.map(n => [n.id, n.x, n.y]), g.edges.map(e => e.pts)]);
const crossings = g => routeAudit(g, '').filter(s => / cross$/.test(s)).length;
// a decision with 39 exits in three columns, every exit labelled: 40 nodes, the most a view is centred with (CENTRE_CAP)
const FAN = K => ({ nodes: [{ id: 'd', col: 0, row: (K - 1) / 2 | 0, w: 96, h: 48 }, ...Array.from({ length: K }, (_, i) => ({ id: 't' + i, col: 1 + (i % 3), row: i, w: 168, h: i % 2 ? 64 : 96 }))],
  edges: Array.from({ length: K }, (_, i) => ({ id: 'e' + i, from: 'd', to: 't' + i, label: 'the guard of exit number ' + i + ' is long enough to be cut' })), sideSwap: true });

test('a centred view with more than 8 crossings is not laid out at its rows\' tops too', () => {
  const col = k => Array.from({ length: 5 }, (_, r) => ({ id: `c${k}r${r}`, col: k, row: r, w: SIZE['STDBM'[(r + k) % 5]][0], h: SIZE['STDBM'[(r + k) % 5]][1] }));
  const dg = { nodes: [...col(0), ...col(1)], edges: col(0).flatMap(a => col(1).map(b => ({ id: a.id + b.id, from: a.id, to: b.id }))) }, memo = {}, g = layoutTyped(dg, memo);
  assert.ok(crossings(g) > 8, 'every node of one column to every node of the next: a dense view');
  assert.equal(memo.tops, 0, `row-top layouts, of ${memo.passes}`);
  const fan = {}; assert.ok(crossings(layoutTyped(FAN(39), fan)) > 8); assert.deepEqual([fan.passes, fan.tops], [1, 0], 'a fan of 39 exits: laid out once');
});

test('a centred view with up to 8 crossings is laid out at its rows\' tops too, through every try, and the row-top view drawn where check() says less of it', () => {
  // (the row-top view takes its tries whatever check() says of it as first laid out: audit 74's second view, tests/class-box-lines.test.mjs,
  // draws two crossings so, for the centred view's one, and FAR's try of it then draws none)
  const kept = GRID('TDMBDMM', [[6, 1], [0, 2], [4, 6], [0, 4]]), m0 = {}, g0 = layoutTyped(kept, m0);
  assert.ok(m0.tops >= 1, `row-top layouts: ${m0.tops}`);
  assert.notEqual(places(g0), places(layoutTyped({ ...kept, [ROW_TOP]: true })), 'check() says no less of the row-top view: the centred one is drawn');
  const first = GRID('DTSBBD', [[4, 0], [5, 2], [0, 2], [5, 1], [1, 2], [5, 4]]), m1 = {}, g1 = layoutTyped(first, m1);
  assert.equal(m1.tops, 1); assert.deepEqual(routeAudit(g1, ''), []);
  assert.equal(places(g1), places(layoutTyped({ ...first, [ROW_TOP]: true })), 'laid out once at the rows\' tops, and that one drawn');
  const tried = GRID('SMSDSDTS', [[3, 5], [3, 1], [3, 7], [1, 7], [5, 2], [6, 4], [5, 0]]), m2 = {}, g2 = layoutTyped(tried, m2);
  assert.ok(m2.tops > 1, `the row-top view's own tries are taken: ${m2.tops}`);
  assert.equal(places(g2), places(layoutTyped({ ...tried, [ROW_TOP]: true })));
});

// An arranged view's main cards (memo.flow) are centred on the tallest main card of their row only where each node lies at its
// row's top (layoutPass's place): the try that lays the view out with them top-aligned is taken there, and not on a view
// centred on its rows, where it gave the same layout again (87 of 150 seeded views took it, 48 of them centred: 72 layouts)
test('main cards are laid out top-aligned too only where the view lies at its rows\' tops: a centred view takes no layout for them', () => {
  const dg = () => GRID('MDTSM', [[2, 0], [1, 3], [0, 4], [3, 0]]), flow = cards => ({ flow: { cards: new Set(cards), main: new Set(['e2-0', 'e1-3', 'e3-0']), dep: new Set() } });
  const withCards = flow(['n0', 'n1', 'n3']), none = flow([]), g = layoutTyped(dg(), withCards), g0 = layoutTyped(dg(), none);
  assert.ok(routeAudit(g, '').length > 0, 'check() has something to say of the view');
  assert.equal(withCards.passes - withCards.tops, none.passes - none.tops, 'centred: as many layouts with main cards as without');
  assert.equal(withCards.tops, none.tops + 1, 'its row-top view: one more, the main cards top-aligned');
  assert.equal(places(g), places(g0));
  const top = flow(['n0', 'n1', 'n3']), top0 = flow([]), h = layoutTyped({ ...dg(), [ROW_TOP]: true }, top), h0 = layoutTyped({ ...dg(), [ROW_TOP]: true }, top0);
  assert.deepEqual([top.passes, top0.passes], [3, 2], 'at the rows\' tops: the view, FAR\'s try, and the main cards top-aligned');
  assert.notEqual(places(h), places(h0), 'where the main cards are centred the view is another');
});

// FAR's second try (FAR_78, audit 79) is laid out only where FAR's layout took a way FAR_78 does not (its farOwn, layoutPass):
// elsewhere it is the same layout, 37 of the 283 layouts of the examples' and stress models' 196 views
test('a view FAR lays out as FAR_78 would is not laid out with FAR_78: the layouts are the same wherever FAR took none of its own ways', () => {
  const way = (dg, more) => layoutGraph({ ...dg, typed: true, [ROW_TOP]: true, [FAR]: true, ...more }, false);
  let seed = 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  let own = 0, other = 0;
  for (let it = 0; it < 120; it++) { const n = ri(5, 8), sizes = Array.from({ length: n }, () => 'STDBM'[ri(0, 4)]).join(''), E = [];
    for (let i = ri(4, 8); i > 0; i--) { const a = ri(0, n - 1), b = ri(0, n - 1); if (a !== b && !E.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) E.push([a, b]); }
    for (const direction of ['right', 'down']) { const far = way(GRID(sizes, E, { direction })), far78 = way(GRID(sizes, E, { direction }), { [FAR_78]: true });
      if (far.farOwn) own++; else assert.equal(places(far), places(far78), `${sizes} ${JSON.stringify(E)} ${direction}`);
      if (places(far) !== places(far78)) other++; } }
  assert.ok(!Object.keys(way(GRID('DSSTB', [[3, 4], [0, 2], [3, 2], [0, 4]]))).includes('farOwn'), 'the mark is no field a copy or a comparison sees');
  assert.ok(own > 0 && other > 0, `of 240 layouts ${own} took a way of FAR's own, and ${other} are drawn another way with FAR_78`);
  // one crossing left by FAR, none of its own ways taken: the view and FAR's try (3 layouts up to 2026.12.8)
  const same = {}; layoutTyped(GRID('MDTSM', [[2, 0], [1, 3], [0, 4], [3, 0]], { [ROW_TOP]: true }), same); assert.equal(same.passes, 2);
  // FAR's own ways taken and a crossing left: FAR_78 is laid out too
  const both = {}; layoutTyped(GRID('DSSTB', [[3, 4], [0, 2], [3, 2], [0, 4]], { [ROW_TOP]: true }), both); assert.equal(both.passes, 3);
});

// A view of 30 to 40 nodes that leaves check() something to say was laid out twice, centred and at its rows' tops: the fan
// took 1.9 times the row-top layout's time. Dense, it is laid out once (DENSE): 1.1 times here, and the budget is 1.5
test('a dense view of 40 nodes costs no more centred than 1.5 times its layout at the rows\' tops (timed)', () => {
  const best = f => { let m = Infinity; for (let i = 0; i < 3; i++) { const t = cpuMs(); f(); m = Math.min(m, cpuMs() - t); } return m; };
  const quiet = console.warn; console.warn = () => {};
  try { layoutTyped(FAN(39), {}); // warm
    const centred = best(() => layoutTyped(FAN(39), {})), top = best(() => layoutTyped({ ...FAN(39), [ROW_TOP]: true }, {}));
    assert.ok(centred <= 1.5 * top + 20, `centred ${centred.toFixed(0)} ms, at the rows' tops ${top.toFixed(0)} ms`); } finally { console.warn = quiet; }
});
