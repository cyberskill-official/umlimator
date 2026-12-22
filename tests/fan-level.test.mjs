// A view laid out down fans the labelled lines between one pair out to lanes that hold their labels (TYPED.fan,
// src/typed/layout.js). Where the labels fit between the lines as their ports stand, within 2 px, the lines stay straight:
// a lane 1 px beside its line's ports drew the line with two 1 px steps, which check() says nothing of.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../src/map/typed.js';
import '../src/typed/draw.js';
import '../src/flowchart/flowchart.js';
import { check, layout } from '../src/map/api.js';

const here = dirname(fileURLToPath(import.meta.url));
const loop = () => JSON.parse(readFileSync(join(here, 'fixtures', 'retry-loop-flow.json'), 'utf8'));
// the stretches of a view's lines shorter than 2 px
const short = g => g.edges.flatMap(e => e.pts.slice(1).map((p, i) => [e.id, Math.hypot(p[0] - e.pts[i][0], p[1] - e.pts[i][1])])).filter(([, d]) => d < 2);

test('a retry loop laid out down, the line back labelled "no": the two lines between the step and the decision are straight', () => {
  const m = loop(), g = layout(m, 'v'), at = id => g.edges.find(e => e.id === id);
  assert.deepEqual(short(g), []);
  assert.equal(at('f').pts.length, 2, JSON.stringify(at('f').pts));
  assert.equal(at('r').pts.length, 2, JSON.stringify(at('r').pts));
  // 16 px apart, and the label by its own line, clear of the other
  assert.equal(Math.abs(at('f').pts[0][0] - at('r').pts[0][0]), 16);
  assert.ok(at('r').lbl && at('r').lbl.text === 'no');
  assert.deepEqual(check(m, 'v').map(p => p.message), []);
});

test('with no label on the line back, and with one on both lines, as before: straight, and fanned out to hold the two labels', () => {
  const bare = loop(); delete bare.edges[3].label;
  const g0 = layout(bare, 'v'); assert.deepEqual(['f', 'r'].map(id => g0.edges.find(e => e.id === id).pts.length), [2, 2]);
  const both = loop(); both.edges[1].label = 'the code is read';
  const g2 = layout(both, 'v'), lanes = ['f', 'r'].map(id => g2.edges.find(e => e.id === id)).map(e => e.pts[Math.floor(e.pts.length / 2)][0]);
  assert.ok(Math.abs(lanes[0] - lanes[1]) > 40, `lanes: ${lanes}`);
  assert.deepEqual(short(g2), []);
});
