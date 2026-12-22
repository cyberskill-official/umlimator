// Where the words by a line and by a port go, measured on small models made here: a port's name by its own port, a label
// clear of its line's arrowhead and turns, a label whole where there is room for it. Each test
// lays a model out and measures the drawn geometry; none pins a position. Imports src/ to reach the internals;
// lib/umlimator-all.js holds the same code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import { layout } from '../src/map/api.js';
import '../src/uml/component.js';
import '../src/sysml/internal.js';
import { portsDrawn } from '../src/uml/structure.js';
import '../src/uml/package.js';
import '../src/c4/c4.js';
import { TYPED } from '../src/core/registry.js';
import { textW, fit } from '../src/core/text.js';
import { leaveIssues } from '../src/layout/audit.js';
import { cpuMs } from './clock.mjs';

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

/* ---- a line's label, looked at again once every line is routed (TYPED.relabel) ---- */
// hand-built geometry, as a layout returns it: nodes, lines and each label where the placer put it
const node = (id, x, y, w, h) => ({ id, label: id, x, y, w, h });
const pill = (text, cx, cy) => { const rows = text.split('\n'), w = Math.max(...rows.map(r => textW(r, 10))) + 12, h = 18 + 12 * (rows.length - 1); return { x: cx - w / 2, y: cy - h / 2, w, h, text, step: null, short: false }; };
const line = (id, label, pts, lbl) => ({ id, from: id + '.a', to: id + '.b', label, pts, lbl });
const geo = (nodes, edges, bounds = { x: -400, y: -400, w: 1600, h: 1200 }) => ({ nodes, edges, families: [], byId: Object.fromEntries(nodes.map(n => [n.id, n])), bounds });
// the last 12 px of a line at each end (an arrowhead's, a diamond's, a crow's foot's room) and its turns
const endZones = pts => [[pts[0], pts[1]], [pts.at(-1), pts.at(-2)]].map(([p, q]) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.min(1, 12 / d), r = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const w = Math.abs(r[0] - p[0]), h = Math.abs(r[1] - p[1]); return { x: Math.min(p[0], r[0]) - (w ? 0 : .5), y: Math.min(p[1], r[1]) - (h ? 0 : .5), w: w || 1, h: h || 1 }; });
const onTurn = (b, pts) => pts.slice(1, -1).some(p => p[0] > b.x - 3 && p[0] < b.x + b.w + 3 && p[1] > b.y - 3 && p[1] < b.y + b.h + 3);
const toLine = (b, e) => Math.min(...segsOf({ edges: [e] }).map(s => gap(b, s)));
// what holds of every label a view draws: off its line's ends and turns, on its line or within 6 px of it, off every node
const sound = (g, e, say = e.id) => { const b = e.lbl;
  for (const z of endZones(e.pts)) assert.ok(gap(b, z) >= 0, `${say}: its label over an end of its line`);
  assert.ok(!onTurn(b, e.pts), `${say}: its label over a turn of its line`);
  assert.ok(toLine(b, e) <= 6, `${say}: its label ${toLine(b, e)} px off its line`);
  for (const n of g.nodes) assert.ok(gap(b, n) >= 0, `${say}: its label over ${n.id}`); };

test('relabel: a label on a line shorter than it, over the arrowhead, goes beside the line; one with room on its line stays', () => {
  const short = line('short', '\u00abmerge\u00bb', [[100, 60], [100, 100]]), long = line('long', 'uses', [[400, 60], [400, 360]]);
  short.lbl = pill(short.label, 100, 80); long.lbl = pill(long.label, 400, 210); const was = { ...long.lbl };
  const g = TYPED.relabel(geo([node('a', 0, 0, 200, 60), node('b', 0, 100, 200, 60), node('c', 300, 0, 200, 60), node('d', 300, 360, 200, 60)], [short, long]));
  sound(g, short); assert.equal(short.lbl.text, short.label);
  assert.ok(gap(short.lbl, segsOf(g)[0]) >= 3, 'beside its line, not on it: the line and its arrowhead show');
  assert.ok(short.lbl.y >= 62 && short.lbl.y + short.lbl.h <= 98, 'between the two nodes');
  assert.deepEqual(long.lbl, was, 'a label with nothing wrong is not moved');
});

test('relabel: a label wider than the gap between two nodes side by side has no clear spot beside its line and stays on it', () => {
  const e = line('e', 'a long label for a short line', [[200, 30], [260, 30]]); e.lbl = pill(e.label, 230, 30); const was = { ...e.lbl };
  TYPED.relabel(geo([node('a', 0, 0, 200, 60), node('b', 260, 0, 200, 60)], [e]));
  assert.deepEqual(e.lbl, was);
});

test('relabel: a label cut although its line has room is drawn whole; with room for half of it, on two rows; with no room, as it was', () => {
  const full = 'Reads the price list and sends each new order through [JSON over HTTPS, port 443]', cut = fit(full, 10, 280), W = textW(full, 10) + 12;
  assert.notEqual(cut, full);
  // 1: a straight line twice as long as the text
  const roomy = line('roomy', full, [[0, 0], [2 * W, 0]]); roomy.lbl = pill(cut, W, 0);
  const g1 = TYPED.relabel(geo([node('a', -100, -30, 100, 60), node('b', 2 * W, -30, 100, 60)], [roomy]));
  assert.equal(roomy.lbl.text, full); assert.equal(roomy.lbl.w, W); assert.equal(roomy.lbl.h, 18); sound(g1, roomy); assert.ok(toLine(roomy.lbl, roomy) < 0, 'on its line');
  // 2: a line a little longer than half the text, nodes over and under it that leave 40 px: two rows on the line
  const L = W / 2 + 80, tight = line('tight', full, [[0, 0], [L, 0]]); tight.lbl = pill(fit(full, 10, 150), L / 2, 0);
  const g2 = TYPED.relabel(geo([node('a', -100, -30, 100, 60), node('b', L, -30, 100, 60), node('over', 0, -120, L, 100), node('under', 0, 20, L, 100)], [tight]));
  assert.equal(tight.lbl.text.split('\n').length, 2); assert.equal(tight.lbl.text.replace(/\n/g, ' '), full); assert.equal(tight.lbl.h, 30); sound(g2, tight);
  assert.ok(tight.lbl.w <= L - 24 && tight.lbl.w === Math.max(...tight.lbl.text.split('\n').map(r => textW(r, 10))) + 12, 'as wide as its wider row');
  // 3: a line between nodes 100 px apart, more nodes close over and under it: no room for the text on any number of rows, on
  // the line or beside it, and the cut label stays
  const none = line('none', full, [[0, 0], [100, 0]]); none.lbl = pill(fit(full, 10, 70), 50, 0); const was = { ...none.lbl };
  TYPED.relabel(geo([node('a', -100, -100, 100, 200), node('b', 100, -100, 100, 200), node('over', 0, -112, 100, 100), node('under', 0, 12, 100, 100)], [none]));
  assert.deepEqual(none.lbl, was);
});

test('relabel: a label over a turn of its line moves along to a straight stretch; one put off its line comes back onto it', () => {
  const jog = line('jog', 'places', [[0, 50], [200, 50], [200, 58], [420, 58]]), far = line('far', 'reads', [[0, 300], [400, 300]]);
  jog.lbl = pill(jog.label, 190, 50); far.lbl = pill(far.label, 200, 340);
  const g = TYPED.relabel(geo([node('a', -100, 20, 100, 60), node('b', 420, 28, 100, 60), node('c', -100, 270, 100, 60), node('d', 400, 270, 100, 60)], [jog, far]));
  sound(g, jog); sound(g, far);
  assert.ok(toLine(jog.lbl, jog) < 0 && [50, 58].includes(jog.lbl.y + 9), 'on a stretch of its line'); assert.ok(toLine(far.lbl, far) < 0 && far.lbl.y + 9 === 300, 'on its line');
});

test('relabel: a moved label keeps clear of every node, every other line and every other label', () => {
  // three lines 14 px apart, the middle one's label cut: whole it fits its line only where the others' labels are not
  const full = 'Marks each parcel as handed over in the delivery ledger', W = textW(full, 10) + 12;
  const up = line('up', 'one', [[0, -14], [900, -14]]), mid = line('mid', full, [[0, 0], [900, 0]]), down = line('down', 'two', [[0, 14], [900, 14]]);
  up.lbl = pill('one', 450, -14); down.lbl = pill('two', 300, 14); mid.lbl = pill(fit(full, 10, 150), 450, 0);
  const g = TYPED.relabel(geo([node('a', -100, -40, 100, 80), node('b', 900, -40, 100, 80)], [up, mid, down]));
  assert.equal(mid.lbl.text, full); sound(g, mid);
  for (const o of [up, down]) { assert.ok(gap(mid.lbl, o.lbl) >= 3, `clear of ${o.id}'s label`); for (const s of segsOf({ edges: [o] })) assert.ok(gap(mid.lbl, s) >= 0, `clear of line ${o.id}`); }
});

test('relabel: a numbered line\'s label that shows its step alone, moved off the arrowhead, is still short, and check() still says its text has no room', () => {
  // a line 40 px long between two nodes, a node 3 px past the step's spot on either side: beside the line there is room for
  // "5" and none for "5 \u00b7 calls"; on the line there is room for neither
  const a = node('a', 0, 0, 200, 60), b = node('b', 0, 100, 200, 60), b2 = node('b', 0, 200, 200, 60), w5 = textW('5', 10) + 12, W = textW('5 \u00b7 calls', 10) + 12;
  const e = { ...line('e', 'calls', [[100, 60], [100, 100]]), step: '5', from: 'a', to: 'b', s: a, t: b };
  e.lbl = { ...pill('5', 100, 80), short: true };
  const g = TYPED.relabel(geo([a, b, node('l', 0, 64, 92 - w5, 32), node('r', 108 + w5, 64, 92 - w5, 32)], [e]));
  assert.ok(W > w5 + 20, 'the whole text is wider than the room beside the line');
  assert.equal(e.lbl.text, '5'); assert.ok(gap(e.lbl, segsOf(g)[0]) >= 3, 'moved beside its line, off the arrowhead');
  for (const n of g.nodes) assert.ok(gap(e.lbl, n) >= 0, `off ${n.id}`);
  assert.equal(e.lbl.short, true, 'its step alone: still short');
  assert.deepEqual(leaveIssues(g, 'v'), ['v: label "calls" has no room on edge a\u2192b: only its step 5 shows']);
  // drawn whole where there is room, the same label is short no more
  const f = { ...line('f', 'calls', [[100, 60], [100, 200]]), step: '5', from: 'a', to: 'b', s: a, t: b2 }; f.lbl = { ...pill('5', 100, 68), short: true };
  const h = TYPED.relabel(geo([a, b2], [f]));
  assert.equal(f.lbl.text, '5 \u00b7 calls'); assert.equal(f.lbl.short, false); assert.deepEqual(leaveIssues(h, 'v'), []);
});

// a square of k by k nodes, a line from each to the node right of it (its label cut, with room for all of it) and to the
// node under it (its label over the arrowhead): relabel has every label to move. It tested each spot against every node,
// stretch and label of the view, so four times the view took sixteen times as long
const lattice = k => { const nodes = [], edges = [], full = 'Reads the price list and sends each new order on', at = (c, r) => [c * 520, r * 200];
  for (let c = 0; c < k; c++) for (let r = 0; r < k; r++) { const [x, y] = at(c, r); nodes.push(node(`n${c}_${r}`, x, y, 140, 64));
    if (c + 1 < k) { const e = line(`h${c}_${r}`, full, [[x + 140, y + 32], [x + 520, y + 32]]); e.lbl = pill(fit(full, 10, 150), x + 330, y + 32); edges.push(e); }
    if (r + 1 < k) { const e = line(`v${c}_${r}`, 'checks', [[x + 70, y + 64], [x + 70, y + 200]]); e.lbl = pill('checks', x + 70, y + 190); edges.push(e); } }
  return geo(nodes, edges, { x: -100, y: -100, w: k * 520 + 200, h: k * 200 + 200 }); };
test('relabel looks at what is near a spot, not at the whole view: four times the lines take under eight times as long (timed)', () => {
  const time = k => Math.min(...[0, 1, 2].map(() => { const g = lattice(k), t = cpuMs(); TYPED.relabel(g); return cpuMs() - t; }));
  // and it moves what it moved before: every label whole on its line, clear of its ends, off every node
  const g = TYPED.relabel(lattice(6)); assert.equal(g.edges.length, 60);
  for (const e of g.edges) { assert.equal(e.lbl.text, e.label, e.id); sound(g, e); assert.ok(toLine(e.lbl, e) < 0, `${e.id}: on its line`); }
  time(10); const small = time(20), large = time(40); // 760 lines, then 3120
  assert.ok(large <= 8 * small + 10, `760 lines: ${small.toFixed(1)} ms, 3120 lines: ${large.toFixed(1)} ms`);
});

// laid out: packages one over the other, the lines between them shorter than their labels are wide
const pkg = (id, kids) => [{ id, type: 'uml.Package', label: id }, ...kids.map(k => ({ id: `${id}.${k}`, type: 'uml.Class', label: k, parent: id }))];
const stock = { schemaVersion: 2, title: 'Warehouse packages',
  nodes: [...pkg('stock', ['Pallet', 'Shelf']), ...pkg('picking', ['PickList']), ...pkg('audit', ['Count']), ...pkg('units', ['Weight'])],
  edges: [{ id: 'm', type: 'uml.PackageMerge', from: 'picking', to: 'stock' }, { id: 'i', type: 'uml.PackageImport', from: 'audit', to: 'stock', props: { visibility: 'public' } },
    { id: 'a', type: 'uml.PackageImport', from: 'stock', to: 'units', props: { visibility: 'private' } }],
  views: [{ id: 'v', diagram: 'uml.package', title: 'Packages', direction: 'down', nodeIds: ['stock', 'stock.Pallet', 'stock.Shelf', 'picking', 'picking.PickList', 'audit', 'audit.Count', 'units', 'units.Weight'], edges: ['m', 'i', 'a'] }] };
for (const dir of ['down', 'right']) test(`a package diagram's keyword labels leave every arrowhead and turn of their lines to be seen (${dir})`, () => {
  const g = layout({ ...stock, views: [{ ...stock.views[0], direction: dir }] }, 'v'), L = g.edges.filter(e => e.lbl);
  assert.equal(L.length, 3); for (const e of L) sound(g, e);
});

// laid out: a container view whose relationships carry long descriptions and a technology
const c4n = (id, type, label, parent) => ({ id, type: `c4.${type}`, label, ...(parent ? { parent } : {}), props: { description: 'Does one job of the depot.', ...(type === 'Container' ? { technology: 'Go' } : {}) } });
const c4e = (id, from, to, label, technology) => ({ id, type: 'c4.Relationship', from, to, label, props: { technology } });
const depot = { schemaVersion: 2, title: 'Depot',
  nodes: [c4n('clerk', 'Person', 'Clerk'), c4n('depot', 'SoftwareSystem', 'Depot'), c4n('desk', 'Container', 'Front desk', 'depot'), c4n('api', 'Container', 'Depot API', 'depot'), c4n('store', 'Container', 'Ledger', 'depot')],
  edges: [c4e('r1', 'clerk', 'desk', 'Books parcels in and hands them over with', 'HTTPS'), c4e('r2', 'desk', 'api', 'Reads the price list and sends each new parcel through', 'JSON over HTTPS, port 443'),
    c4e('r3', 'api', 'store', 'Reads and writes parcels, shelves and handovers in', 'SQL, port 5432, private network')],
  views: [{ id: 'v', diagram: 'c4.container', title: 'Depot: containers', subject: 'depot', nodeIds: ['depot', 'clerk', 'desk', 'api', 'store'] }] };
test('a container view draws every relationship label whole, wrapped where its line is shorter, and clear of its line\'s ends', () => {
  const g = layout(depot, 'v'), L = g.edges.filter(e => e.lbl);
  assert.equal(L.length, 3);
  for (const e of L) { assert.equal(String(e.lbl.text).replace(/\n/g, ' '), e.label, `${e.id}: whole`); assert.ok(/\[.*\]$/.test(e.label)); sound(g, e);
    for (const o of g.edges) if (o !== e) for (const s of segsOf({ edges: [o] })) assert.ok(gap(e.lbl, s) >= 0, `${e.id}: its label over line ${o.id}`); }
});
