// Ports moved apart for their labels (layoutPass's labelPitch, src/layout/layered.js) must not draw a view worse than the side's
// own gap did. A moved port's place came out a few bits from another port that is the same coordinate on paper, which the
// router took for a second track, and laid one line on another. A moved port lies on a 1/64 px grid now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../src/map/typed.js';
import '../src/typed/draw.js';
import '../src/uml/class.js';
import { check, layout } from '../src/map/api.js';
import { layoutTyped } from '../src/typed/layout.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = name => JSON.parse(readFileSync(join(here, 'fixtures', name + '.json'), 'utf8'));
// the pairs of distinct coordinates of a view's lines that lie less than 1e-6 px apart, on either axis
const near = g => [0, 1].flatMap(ax => { const u = [...new Set(g.edges.flatMap(e => e.pts.map(p => p[ax])))].sort((a, b) => a - b); return u.slice(1).map((v, i) => [u[i], v]).filter(([a, b]) => b - a < 1e-6); });
const quiet = f => { const w = console.warn; console.warn = () => {}; try { return f(); } finally { console.warn = w; } };

test('a class view laid out down, four lines into a 96 px top: ports one coordinate on paper are one coordinate, and no two lines share a line', () => {
  // Item's first port and Line's first port both lie where their sides' middle 84 % starts, x = 7.68: summed from scaled
  // pitches one came out 7.679999999999993, a second track to the router, which laid Item-Line on Item-Order's line
  const m = fixture('pitch-noise-class');
  assert.deepEqual(check(m, 'v').map(p => p.message), []);
  assert.deepEqual(near(quiet(() => layout(m, 'v'))), []);
});

test('a moved port lies on a 1/64 px grid, and one that kept its place has the coordinate the side\'s own gap gives', () => {
  const g = quiet(() => layout(fixture('pitch-noise-class'), 'v'));
  const tops = g.edges.map(e => (e.from === 'c2' ? e.pts[0] : e.to === 'c2' ? e.pts.at(-1) : null)).filter(Boolean).map(p => p[0]).sort((a, b) => a - b); // Item's top
  assert.equal(tops.length, 4);
  tops.forEach(x => assert.equal(Math.round(x * 64) / 64, x, `${x} is on the grid`));
  // a hub's three lines, the first with a multiplicity: the line level with its far node keeps its port to the bit
  const hub = { nodes: [{ id: 'hub', col: 0, row: 1, w: 150, h: 110 }, ...[0, 1, 2].map(k => ({ id: 'p' + k, col: 1, row: k, w: 150, h: 110 }))],
    edges: [0, 1, 2].map(k => ({ id: 'l' + k, from: 'hub', to: 'p' + k, ...(k ? {} : { end: { from: 'none', to: 'none', labels: { from: { mult: '1' } } } }) })) };
  const plain = { ...hub, edges: hub.edges.map(e => ({ id: e.id, from: e.from, to: e.to })) };
  const at = (h, id) => h.edges.find(e => e.id === id).pts[0][1];
  const a = layoutTyped(hub), b = layoutTyped(plain);
  assert.equal(at(a, 'l1'), at(b, 'l1'));
  assert.equal(at(a, 'l1') - at(a, 'l0'), 26);
});
