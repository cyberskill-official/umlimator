// node bench/competitive/metrics.test.mjs   known-answer checks for the scorer (also run by the repository's `npm test`)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measure, sameGeometry, editStability, timeScore } from './metrics.mjs';
test('competitive benchmark: the scorer gives the known answers (metrics.mjs)', () => {
const line = (a, b, n = 20) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
const graph = { nodes: [{ id: 'a', label: 'A box', group: 'g' }, { id: 'b', label: 'B box', group: 'g' }, { id: 'c', label: 'C', group: null }, { id: 'd', label: 'D', group: null }], groups: [{ id: 'g', label: 'G', parent: null }],
  edges: [{ id: 'e1', from: 'a', to: 'b', label: 'x' }, { id: 'e2', from: 'b', to: 'a', label: 'y' }, { id: 'e3', from: 'c', to: 'd', label: null }] };
const nodes = [{ id: 'a', x: 0, y: 0, w: 100, h: 40, text: 'A box' }, { id: 'b', x: 300, y: 0, w: 100, h: 40, text: 'B  box' }, { id: 'c', x: 0, y: 200, w: 100, h: 40, text: 'C' }, { id: 'd', x: 300, y: 200, w: 100, h: 40, text: 'D' }];
const perfect = { nodes, groups: [{ id: 'g', x: -10, y: -30, w: 420, h: 80, text: 'G' }], fontPx: 14, texts: [{ kind: 'edge', text: 'x / y', x: 180, y: 10, w: 40, h: 16 }],
  edges: [{ from: 'a', to: 'b', label: 'x / y', bidir: true, pts: line([100, 20], [300, 20]) }, { from: 'c', to: 'd', label: null, pts: line([100, 220], [300, 220]) }] };
let m = measure(graph, perfect);
assert.equal(Math.round(m.F), 100, 'a merged two-headed line stands for both edges and both labels'); assert.equal(m.readability.crossings, 0); assert.equal(m.readability.through, 0); assert.equal(Math.round(m.R), 100);

// one edge missing, one phantom node, a crossing, a line through a box, a label on a node, an overlap
const bad = structuredClone(perfect);
bad.edges = [{ from: 'a', to: 'b', label: 'x', pts: line([100, 20], [300, 20]) }, { from: 'c', to: 'd', label: null, pts: line([100, 220], [300, 220]) }, { from: 'a', to: 'd', label: null, pts: line([50, 40], [350, 200]) }, { from: 'c', to: 'b', label: null, pts: line([50, 200], [350, 40]) }];
m = measure(graph, bad);
assert.equal(m.fidelity.edgesMatched, 2); assert.equal(m.fidelity.phantomEdges, 2); assert.equal(m.fidelity.labelsMatched, 1);
assert.equal(m.readability.crossings, 1, 'a>d and c>b cross once and share no node');
const thru = structuredClone(perfect); thru.nodes.push({ id: 'zz', x: 180, y: 200, w: 40, h: 40, text: 'ghost' }); m = measure(graph, thru);
assert.equal(m.fidelity.phantomNodes, 1); assert.equal(m.readability.through, 1, 'c>d runs through the ghost box'); assert.ok(m.fidelity.P < 1);
const lab = structuredClone(perfect); lab.texts[0] = { kind: 'edge', text: 'x / y', x: 290, y: 10, w: 40, h: 16 }; assert.equal(measure(graph, lab).readability.clashes, 1);
const ov = structuredClone(perfect); ov.nodes[2] = { ...ov.nodes[2], x: 50, y: 20 }; assert.equal(measure(graph, ov).readability.overlapPairs, 1);
const det = structuredClone(perfect); det.edges[1].pts = line([100, 320], [300, 320]); m = measure(graph, det); assert.equal(m.fidelity.detached, 1); assert.equal(m.fidelity.edgesMatched, 2);
const wrongLabel = structuredClone(perfect); wrongLabel.nodes[0].text = 'A b…'; assert.equal(measure(graph, wrongLabel).fidelity.NR, 3.5 / 4);
const noIds = structuredClone(perfect); noIds.edges = [{ from: null, to: null, label: null, pts: line([100, 20], [300, 20]) }, { from: null, to: null, label: null, pts: line([300, 30], [100, 30]) }, { from: null, to: null, label: null, pts: line([100, 220], [300, 220]) }];
noIds.texts = [{ kind: 'edge', text: 'x', x: 150, y: 2, w: 10, h: 10 }, { kind: 'edge', text: 'y', x: 250, y: 30, w: 10, h: 8 }]; m = measure(graph, noIds); assert.equal(m.fidelity.ER, 1); assert.equal(m.fidelity.LR, 1, 'edges and labels attached by geometry');
const zoomed = structuredClone(perfect); zoomed.scale = 0.5; for (const n of [...zoomed.nodes, ...zoomed.groups, ...zoomed.texts]) { n.x /= 2; n.y /= 2; n.w /= 2; n.h /= 2; } for (const e of zoomed.edges) e.pts = e.pts.map(p => [p[0] / 2, p[1] / 2]); zoomed.fontPx = 7;
assert.equal(Math.round(measure(graph, zoomed).F), 100); assert.equal(measure(graph, zoomed).readability.fontPx, 14);

assert.deepEqual(sameGeometry(perfect, perfect), { nodeShare: 0, edgesSame: true });
const moved = structuredClone(perfect); moved.nodes[0].x += 3; assert.equal(sameGeometry(perfect, moved).nodeShare, 0.25);
const shifted = structuredClone(perfect); for (const n of shifted.nodes) { n.x += 500; n.y += 70; } let e = editStability(perfect, shifted); assert.equal(e.order, 1); assert.equal(e.shift, 0);
const swapped = structuredClone(perfect); [swapped.nodes[0].x, swapped.nodes[1].x] = [swapped.nodes[1].x, swapped.nodes[0].x]; e = editStability(perfect, swapped); assert.ok(e.order < 1 && e.shift > 0);
assert.equal(timeScore(1, 8).score, 100); assert.equal(timeScore(10, 8).score, 0); assert.equal(timeScore(11, 30).score, 50);
});
