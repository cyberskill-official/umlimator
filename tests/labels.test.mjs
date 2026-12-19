// Where the words by a line and by a port go, measured on small models made here: a port's name by its own port, a line's
// end labels by their own line, a label clear of its line's arrowhead, a label whole where there is room for it. Each test
// lays a model out and measures the drawn geometry; none pins a position. Imports src/ to reach the internals;
// lib/umlimator-all.js holds the same code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import { layout } from '../src/map/api.js';
import '../src/uml/component.js';
import '../src/sysml/internal.js';
import { portsDrawn } from '../src/uml/structure.js';

// the gap between two rectangles: under 0 where they overlap
const gap = (a, b) => Math.max(b.x - a.x - a.w, a.x - b.x - b.w, b.y - a.y - a.h, a.y - b.y - b.h);
const segsOf = g => g.edges.flatMap(e => e.pts.slice(1).map((q, k) => { const p = e.pts[k]; return { id: e.id, x: Math.min(p[0], q[0]) - .5, y: Math.min(p[1], q[1]) - .5, w: Math.abs(q[0] - p[0]) + 1, h: Math.abs(q[1] - p[1]) + 1 }; }));

/* ---- a port's name by its own port ---- */
// a block with five parts: the pump in the middle has three ports with a line each on one side, two on the other and one
// with no line; each line has a port at one end only, so the gap between two parts holds one name (the layout does not
// widen a gap for the names of two ports that face each other); `dir` is the view's direction
const part = (id, valueType) => ({ id: `plant.${id}`, type: 'sysml.PartProperty', label: id, props: { valueType, multiplicity: '1' } });
const port = (id, label, valueType) => ({ id, type: 'sysml.Port', label, ...(valueType ? { props: { valueType } } : {}) });
const wire = (id, from, to, ends) => ({ id, type: 'sysml.Connector', from, to, props: { ends } });
const plant = dir => ({ schemaVersion: 2, title: 'Pump station',
  nodes: [{ id: 'plant', type: 'sysml.Block', label: 'Plant', members: [part('tank', 'Tank'), part('pump', 'Pump'), part('valve', 'Valve'), part('panel', 'Panel'), part('meter', 'Meter'), part('drive', 'Drive')] },
    { id: 'tank', type: 'sysml.Block', label: 'Tank' }, { id: 'valve', type: 'sysml.Block', label: 'Valve' }, { id: 'panel', type: 'sysml.Block', label: 'Panel' }, { id: 'meter', type: 'sysml.Block', label: 'Meter' }, { id: 'drive', type: 'sysml.Block', label: 'Drive' },
    { id: 'pump', type: 'sysml.Block', label: 'Pump', members: [port('pump.inlet', 'inlet', 'Water'), port('pump.power', 'power'), port('pump.outlet', 'outlet', 'Water'), port('pump.speed', 'speed'), port('pump.alarm', 'alarm'), port('pump.spare', 'spare')] }],
  edges: [wire('w1', 'plant.tank', 'pump.inlet', { to: { part: 'plant.pump' } }), wire('w2', 'plant.panel', 'pump.power', { to: { part: 'plant.pump' } }), wire('w3', 'pump.outlet', 'plant.valve', { from: { part: 'plant.pump' } }),
    wire('w4', 'plant.drive', 'pump.speed', { to: { part: 'plant.pump' } }), wire('w5', 'pump.alarm', 'plant.meter', { from: { part: 'plant.pump' } })],
  views: [{ id: 'inside', diagram: 'sysml.internal-block', title: 'Inside the plant', subject: 'plant', nodeIds: ['plant'], edges: ['w1', 'w2', 'w3', 'w4', 'w5'], ...(dir ? { direction: dir } : {}) }] });

for (const dir of [undefined, 'down']) test(`a port's name sits by its own port, nearer it than any other port, clear of lines, ports and names${dir ? ' (down)' : ''}`, () => {
  const g = layout(plant(dir), 'inside'), ports = g.nodes.filter(n => n.shape === 'port'), segs = segsOf(g);
  assert.ok(ports.length === 6 && ports.every(p => p.nameBox), 'every port drawn and named');
  ports.forEach((p, i) => { const b = p.nameBox, far = gap(b, p);
    // the room by the port: its line's first stretch (the layout leaves a gap of 64 px between two parts whatever their ports
    // are called); a name that fits it touches its port, a longer one stays within reach of it
    const e = g.edges.find(e => e.fromPort === p.id || e.toPort === p.id), pts = e && (e.fromPort === p.id ? e.pts : e.pts.slice().reverse()), room = pts ? Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) : Infinity;
    // (down: a name is wider than the 28 px between two ports of a top side, and the one in the middle stands off its port)
    assert.ok(far >= 0 && far <= (!dir && room >= b.w + 8 ? 8.01 : 40), `${p.id}: its name ${far} px from its port, ${room} px of line by it`);
    for (const q of ports) if (q !== p) assert.ok(gap(b, q) > far - .01, `${p.id}: its name nearer ${q.id}`);
    for (const q of ports) assert.ok(gap(b, q) >= 0, `${p.id}: its name over port ${q.id}`);
    for (const s of segs) assert.ok(gap(b, s) >= 0, `${p.id}: its name over line ${s.id}`);
    for (const n of g.nodes) if (n.shape !== 'port') assert.ok(gap(b, n) >= 0, `${p.id}: its name over ${n.id}`);
    for (const q of ports.slice(i + 1)) assert.ok(gap(b, q.nameBox) >= 0, `${p.id}: its name over ${q.id}'s`); });
  // in port order: along each side of a part its names run as its ports do
  const sides = new Map(); for (const p of ports) { const k = `${p.owner} ${p.side}`; sides.set(k, [...(sides.get(k) || []), p]); }
  for (const [k, ps] of sides) { const v = /[LR]$/.test(k), at = r => (v ? r.y + r.h / 2 : r.x + r.w / 2), byPort = ps.slice().sort((p, q) => at(p) - at(q)), byName = ps.slice().sort((p, q) => at(p.nameBox) - at(q.nameBox));
    assert.deepEqual(byName.map(p => p.id), byPort.map(p => p.id), `${k}: names in port order`); }
});

// hand-built geometry, as a layout returns it: a node with three ports on each side, 30 px apart, each with a straight line
// 120 px long and a port with no line; every name touches its own port, over its own line, and no name is nearer another port
test('portsDrawn: with a line 120 px long by each port, every name is within 4 px of its own port and of its own line, nearer them than any other', () => {
  const n = { id: 'n', label: 'N', x: 200, y: 200, w: 160, h: 160, col: 0, row: 0 }, OUT = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] };
  const at = (s, k) => (s === 'L' ? [200, 240 + 30 * k] : s === 'R' ? [360, 240 + 30 * k] : s === 'T' ? [240 + 30 * k, 200] : [240 + 30 * k, 360]);
  const edges = [], ports = [];
  // (a name is wider than 30 px: on the top and bottom the first and the last port have room for theirs, one between has not)
  for (const s of 'LRTB') for (let k = 0; k < (/[LR]/.test(s) ? 3 : 2); k++) { const [x, y] = at(s, k), [dx, dy] = OUT[s], id = `n.${s}${k}`;
    ports.push({ id, owner: 'n', side: s, label: `port${s}${k}`, valueType: k === 1 ? 'Kind' : undefined });
    edges.push({ id: `e${s}${k}`, from: 'n', to: 'far', fromPort: id, fs: s, ts: s, pts: [[x, y], [x + dx * 126, y + dy * 126]] }); }
  ports.push({ id: 'n.spare', owner: 'n', side: 'L', label: 'spare' });
  const out = portsDrawn({ nodes: [n], edges, families: [], byId: { n }, bounds: { x: 0, y: 0, w: 560, h: 560 } }, ports), sq = out.nodes.filter(p => p.shape === 'port'), segs = segsOf(out);
  assert.equal(sq.length, 11);
  sq.forEach((p, i) => { const b = p.nameBox, far = gap(b, p), e = out.edges.find(e => e.fromPort === p.id);
    assert.ok(b && far >= 0 && far <= 4.01, `${p.id}: its name ${far} px from its port`);
    for (const q of sq) if (q !== p) assert.ok(gap(b, q) > far, `${p.id}: its name as near ${q.id}`);
    for (const s of segs) assert.ok(gap(b, s) >= 0, `${p.id}: its name over line ${s.id}`);
    assert.ok(gap(b, n) >= 0, `${p.id}: its name over its node`);
    for (const q of sq.slice(i + 1)) assert.ok(gap(b, q.nameBox) >= 0, `${p.id}: its name over ${q.id}'s`);
    // over its own line (left of one that runs up or down), within 4 px of it: no other line is nearer
    if (e) { const own = segs.find(s => s.id === e.id), d = gap(b, own); assert.ok(d <= 4, `${p.id}: its name ${d} px from its line`);
      for (const s of segs) if (s.id !== e.id) assert.ok(gap(b, s) > d, `${p.id}: its name as near line ${s.id}`);
      // over a line that runs sideways; on the top and bottom the first port's name left of its line and the last one's, too
      // wide for the 30 px between the two lines, right of it
      assert.ok(/[LR]/.test(p.side) ? b.y + b.h <= own.y + .5 : /0$/.test(p.id) ? b.x + b.w <= own.x + .5 : b.x >= own.x + own.w - .5, `${p.id}: its name on its side of its line`); } });
});

test('two ports with a line each on one side stand 28 px apart, so that a name fits between their lines', () => {
  const g = layout(plant(), 'inside'), by = new Map();
  for (const p of g.nodes.filter(n => n.shape === 'port')) { const k = `${p.owner} ${p.side}`; by.set(k, [...(by.get(k) || []), p]); }
  let pairs = 0;
  for (const [k, ps] of by) { const v = /[LR]$/.test(k), at = r => (v ? r.y : r.x); ps.sort((p, q) => at(p) - at(q));
    ps.slice(1).forEach((q, i) => { pairs++; assert.ok(at(q) - at(ps[i]) >= 28 - .01, `${k}: ${ps[i].id} and ${q.id} ${at(q) - at(ps[i])} px apart`); }); }
  assert.ok(pairs >= 2);
});
