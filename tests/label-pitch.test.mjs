// A typed view's lines into one side of a node stand as far apart as the labels they carry there take (layoutPass's labelPitch,
// src/layout/layered.js): an end's multiplicity is drawn 8 px after its line in the side's order and its role 8 px before it
// (endLabels, src/typed/draw.js), a label of two rows lies 15 px either side of its line. Lines without labels keep the side's
// own gap, 16 px on a side whose lines leave sideways.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/typed/draw.js';
import '../src/uml/class.js';
import { layout } from '../src/map/api.js';
import { layoutTyped } from '../src/typed/layout.js';
import { routeAudit } from '../src/layout/audit.js';

const node = (id, col, row, w = 160, h = 120) => ({ id, col, row, w, h });
const line = (id, from, to, labels, more) => ({ id, from, to, ...(labels ? { end: { from: 'none', to: 'none', labels } } : {}), ...more });
// a hub and three nodes in the next column, a line from the hub to each; ends: (k) => the labels of line k
const HUB = (ends, more) => ({ nodes: [node('hub', 0, 1), node('p0', 1, 0), node('p1', 1, 1), node('p2', 1, 2)], edges: [0, 1, 2].map(k => line('l' + k, 'hub', 'p' + k, ends && ends(k))), ...more });
// the gaps between the ports of the lines that leave `id`, in their order along its side (right: down the right side; down: along the bottom)
const gaps = (g, id, down) => { const at = g.edges.filter(e => e.from === id).map(e => e.pts[0][down ? 0 : 1]).sort((a, b) => a - b); return at.slice(1).map((v, i) => Math.round((v - at[i]) * 100) / 100); };

test('three lines out of one side with no labels stand 16 px apart, as before, laid out right and down', () => {
  assert.deepEqual(gaps(layoutTyped(HUB()), 'hub'), [16, 16]);
  assert.deepEqual(gaps(layoutTyped(HUB(null, { direction: 'down' })), 'hub', true), [16, 16]);
});

test('each with a multiplicity at that end, they stand 26 px apart: 8 px to the label, its 14 px, and 4 px to the next line', () => {
  const mult = () => ({ from: { mult: '1' } });
  assert.deepEqual(gaps(layoutTyped(HUB(mult)), 'hub'), [26, 26]);
  // laid out down the lines leave the bottom, and a multiplicity lies right of its line: its width (text and 6 px) in place of its height
  const down = gaps(layoutTyped(HUB(() => ({ from: { mult: '0..*' } }), { direction: 'down' })), 'hub', true);
  assert.ok(down[0] === down[1] && down[0] > 26 && down[0] < 60, `down: ${down}`);
  // a label at the far end takes no room here
  assert.deepEqual(gaps(layoutTyped(HUB(() => ({ to: { mult: '1', role: 'part' } }))), 'hub'), [16, 16]);
  // only the first line carries one: the room after it, and the gap between the other two
  assert.deepEqual(gaps(layoutTyped(HUB(k => (k ? null : { from: { mult: '1' } }))), 'hub'), [26, 16]);
  // the line after it starts with a symbol, a generalization's triangle 14 px high: half of that and 1 px in place of the 4 px
  const tri = HUB(k => (k ? null : { from: { mult: '1' } })); tri.edges[1].end = { from: 'triangle', to: 'none' };
  assert.deepEqual(gaps(layoutTyped(tri), 'hub'), [30, 16]);
});

test('a multiplicity after one line and a role before the next take both their rooms, 45 px, where the side holds them', () => {
  const both = () => ({ from: { mult: '1', role: 'owner' } });
  assert.deepEqual(gaps(layoutTyped(HUB(both)), 'hub'), [45, 45]);
  // a side too short for that, 100 px: the ports as far apart as its middle 84 % allows, and none off it
  const short = HUB(both); short.nodes[0] = node('hub', 0, 1, 160, 100);
  const g = layoutTyped(short), hub = g.nodes.find(n => n.id === 'hub'), at = g.edges.map(e => e.pts[0][1]);
  assert.deepEqual(gaps(g, 'hub'), [42, 42]);
  assert.ok(Math.min(...at) >= hub.y + hub.h * 0.08 - 1e-6 && Math.max(...at) <= hub.y + hub.h * 0.92 + 1e-6, `ports ${at} on a side from ${hub.y} to ${hub.y + hub.h}`);
});

test('a view of more than 40 nodes keeps the 16 px: its lines are not moved for their labels', () => {
  const big = HUB(() => ({ from: { mult: '1' } })); for (let k = 0; k < 38; k++) big.nodes.push(node('x' + k, 3 + (k % 6), Math.floor(k / 6)));
  assert.equal(big.nodes.length, 42);
  assert.deepEqual(gaps(layoutTyped(big), 'hub'), [16, 16]);
});

test('a line with a label too long for one row stands 18 px from its neighbours, and the label is drawn whole on two rows', () => {
  const long = 'replicates every order and every payment to the standby site over a private link, in batches';
  const dg = k => ({ nodes: [node('a', 0, 0, 160, 90), node('b', 1, 0, 160, 90)], edges: [line('l0', 'a', 'b', null, { label: 'first' }), line('l1', 'a', 'b', null, { label: k ? long : 'second', cut: 288 }), line('l2', 'a', 'b', null, { label: 'third' })] });
  assert.deepEqual(gaps(layoutTyped(dg(0)), 'a'), [16, 16], 'three short labels: as before');
  const g = layoutTyped(dg(1)), l1 = g.edges.find(e => e.id === 'l1');
  assert.deepEqual(gaps(g, 'a'), [18, 18]);
  assert.deepEqual(g.edges.map(e => e.pts.length), [2, 2, 2], 'the three run straight: the far side stands as wide');
  assert.deepEqual([l1.lbl.text.split('\n').length, l1.lbl.text.replace(/\n/g, ' ')], [2, long]);
  assert.deepEqual(routeAudit(g, ''), []);
});

test('a line level with its far node keeps its port, so it still runs straight: the labelled line beside it moves away', () => {
  // a note over a class, and an association into the class's top from the next column with a role and a multiplicity there
  const dg = labels => ({ direction: 'down', nodes: [node('note', 0, 0, 200, 50), node('cls', 1, 0, 200, 120), node('far', 0, 1, 160, 80)], edges: [line('n', 'note', 'cls'), line('a', 'far', 'cls', labels)] });
  const plain = layoutTyped(dg()), g = layoutTyped(dg({ to: { role: 'orders', mult: '0..*' } }));
  const end = (h, id) => h.edges.find(e => e.id === id).pts.at(-1);
  assert.deepEqual(end(g, 'n'), end(plain, 'n'), 'the note\'s line ends where it did');
  assert.equal(g.edges.find(e => e.id === 'n').pts.length, plain.edges.find(e => e.id === 'n').pts.length);
  assert.ok(Math.abs(end(g, 'a')[0] - end(g, 'n')[0]) > Math.abs(end(plain, 'a')[0] - end(plain, 'n')[0]) + 20, `the association's end stands off: ${end(g, 'a')} and ${end(g, 'n')}`);
});

// drawn: a class with three parts, each line with a multiplicity at the class's end. 16 px apart the three 1s piled by the first line
// or marched along it; now each lies within 12 px of its own line's end and between its line and the next
const endLabs = svg => [...svg.matchAll(/<text[^>]*class="end-lab"[^>]*data-i="(\d+)"[^>]*data-end="(from|to)"[^>]*data-box="([-\d. ]+)"/g)].map(x => { const [X, Y, W, H] = x[3].split(' ').map(Number); return { i: +x[1], end: x[2], x: X, y: Y, w: W, h: H }; });
test('drawn: three compositions out of one class, each multiplicity by its own line\'s end, laid out right and down', async () => {
  const { svgOf } = await import('../src/draw/svg.js');
  const part = (k) => ({ id: 'a' + k, type: 'uml.Association', from: 'whole', to: 'p' + k, props: { ends: { from: { multiplicity: '1', aggregation: 'composite' }, to: { multiplicity: '0..*' } } } });
  const m = { schemaVersion: 2, nodes: [{ id: 'whole', type: 'uml.Class', label: 'Whole', props: { attributes: ['+ a: Integer', '+ b: Integer', '+ c: Integer', '+ d: Integer'] } }, ...[0, 1, 2].map(k => ({ id: 'p' + k, type: 'uml.Class', label: 'Part ' + k }))],
    edges: [0, 1, 2].map(part), views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['whole', 'p0', 'p1', 'p2'], direction: 'right' }] };
  for (const d of ['right', 'down']) { m.views[0].direction = d;
    const g = layout(m, 'v'), labs = endLabs(String(svgOf(g))).filter(b => b.end === 'from');
    assert.equal(labs.length, 3, d);
    for (const b of labs) { const p = g.edges[b.i].pts[0], dx = Math.max(b.x - p[0], 0, p[0] - b.x - b.w), dy = Math.max(b.y - p[1], 0, p[1] - b.y - b.h);
      assert.ok(Math.hypot(dx, dy) <= 12, `${d}: the multiplicity of ${g.edges[b.i].id} lies ${Math.hypot(dx, dy).toFixed(1)} px from its end`); }
    labs.forEach((a, i) => labs.slice(i + 1).forEach(b => assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), `${d}: two multiplicities overlap`)));
  }
});
