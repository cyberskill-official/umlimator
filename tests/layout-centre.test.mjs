// A typed view's nodes are centred on their row (src/layout/layered.js, layoutPass's place): a chain of nodes of other sizes,
// one a rank, is drawn on one axis with straight lines, laid out right and down. A node whose lines name a port keeps its
// row's top, where its ports are level with the next node's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROW_TOP } from '../src/layout/layered.js';
import { layoutTyped } from '../src/typed/layout.js';
import { routeAudit, overlapIssues } from '../src/layout/audit.js';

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

test('laid out with each node at its row\'s top (as up to 2026.12.7) the same chain turns twice on the way to a node its line cannot reach straight', () => {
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
