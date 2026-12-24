// bpmn: where an event's, a gateway's or a data item's name goes, outside its shape. A place inside the item's own pool is
// taken before one outside it, and a name is tried with its left or right edge on its shape's as well as centred. (A start
// event's name wider than the event, beside a lane's header, was clear nowhere centred till it had left the pool: it was
// drawn over the pool's border, as if it were the pool's caption.) Inside the pool the places are tried 4 px apart and then,
// within 40 px of the shape, 1 px apart: a name that fits between its shape and a lane's border with 3 px to spare was
// put outside the pool.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../src/map/typed.js';
import '../src/bpmn/process.js';
import { layout } from '../src/map/api.js';
import { bpmnLabels } from '../src/bpmn/notation.js';

const meets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const within = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url)));
// a view's outside labels, each with its item, its item's pool (the largest band that holds the item's middle) and what it meets
const labelsOf = (m, vid) => { const g = layout(m, vid);
  return g.labels.map(b => { const n = g.byId[b.id], cx = n.x + n.w / 2, cy = n.y + n.h / 2;
    const pool = g.bands.filter(p => cx >= p.x && cx <= p.x + p.w && cy >= p.y && cy <= p.y + p.h).sort((p, q) => q.w * q.h - p.w * p.h)[0];
    const hits = [...g.nodes.filter(o => o.id !== b.id && !o.holder && !/^bpmn-(pool|lane|group)/.test(o.shape || '') && meets(b, o)).map(o => o.id), ...g.labels.filter(o => o !== b && meets(b, o)).map(o => o.id + "'s name"),
      ...g.edges.filter(e => e.pts.slice(1).some((q, k) => meets(b, { x: Math.min(e.pts[k][0], q[0]), y: Math.min(e.pts[k][1], q[1]), w: Math.abs(q[0] - e.pts[k][0]) || .01, h: Math.abs(q[1] - e.pts[k][1]) || .01 }))).map(e => e.id)];
    return { b, n, pool, hits, gap: Math.max(n.x - (b.x + b.w), b.x - (n.x + n.w), 0) + Math.max(n.y - (b.y + b.h), b.y - (n.y + n.h), 0) }; }); };

test('bpmnLabels: a name wider than its event, beside a header, goes under the event with their left edges in line, inside the pool', () => {
  // a start event 32 px wide at the left of a pool, a header strip beside it, its sequence flow leaving to the right
  const event = { id: 'start', x: 0, y: 16, w: 32, h: 32, label: 'Request received' }, head = { x: -46, y: -24, w: 22, h: 160 }, pool = { x: -46, y: -24, w: 800, h: 160 };
  const flow = [[32, 32], [80, 32]];
  const [b] = bpmnLabels([event], [flow], [head], [pool]);
  assert.ok(!b.clash && within(b, pool), `inside the pool: ${JSON.stringify(b)}`);
  assert.equal(b.x, event.x, 'its left edge on the event\'s');
  assert.equal(b.y, event.y + event.h + 4, '4 px under it');
  assert.ok(!meets(b, head));
  // with no pool said, the centred places alone would do here only outside the header: the place is still a clear one
  const [free] = bpmnLabels([event], [flow], [head]);
  assert.ok(!free.clash && !meets(free, head));
  // nothing in the way: centred, 4 px under, as it was
  const [plain] = bpmnLabels([{ ...event, label: 'Go' }], [], [], [pool]);
  assert.equal(plain.x + plain.w / 2, event.x + event.w / 2);
  assert.equal(plain.y, event.y + event.h + 4);
});

test('bpmnLabels: a place inside the item\'s pool is taken before a nearer one outside it', () => {
  // an end event against its pool's right border, a task under it and one over it: right of it is clear at 8 px, outside the
  // pool; inside, the first clear place is left of it, past its sequence flow's end
  const event = { id: 'end', x: 760, y: 16, w: 32, h: 32, label: 'Order shipped' }, pool = { x: 0, y: -24, w: 800, h: 100 };
  const borders = [{ x: 799, y: -24, w: 1, h: 100 }, { x: 0, y: 75, w: 800, h: 1 }], tasks = [{ x: 600, y: 50, w: 195, h: 24 }, { x: 600, y: -20, w: 195, h: 34 }], flow = [[700, 32], [760, 32]];
  const [was] = bpmnLabels([event], [flow], [...borders, ...tasks]); // no pool said: wherever is nearest
  assert.ok(!was.clash && !within(was, pool) && was.x >= event.x + event.w, `the nearest clear place is outside: ${JSON.stringify(was)}`);
  const [b] = bpmnLabels([event], [flow], [...borders, ...tasks], [pool]);
  assert.ok(!b.clash && within(b, pool), `inside the pool: ${JSON.stringify(b)}`);
  assert.ok(b.x + b.w <= event.x && ![...borders, ...tasks].some(k => meets(b, k)), 'left of the event, clear of the tasks and the borders');
});

test('bpmnLabels: a place inside the pool between two steps of the search is taken before one outside it', () => {
  // a gateway in a pool that leaves no room over, under or left of it; right of it a mark 3 px wide and, 3 px further
  // than the name is wide, a wall across the pool: the name fits beside the gateway 3 px from it alone, and at the 4 px
  // the search steps by it meets the wall (it was put under the gateway, outside the pool)
  const gate = { id: 'paid', x: 100, y: 100, w: 40, h: 40, label: 'Paid in full?' }, [alone] = bpmnLabels([gate], [], [], []), { w, h } = alone;
  assert.deepEqual([alone.x + w / 2, alone.y], [gate.x + gate.w / 2, gate.y + gate.h + 4], 'no pool said: 4 px under the gateway, as it was');
  const pool = { x: gate.x - 3, y: gate.y - 3, w: 600, h: gate.h + 6 }, mark = { x: gate.x + gate.w, y: gate.y, w: 3, h: gate.h }, wall = { x: gate.x + gate.w + w + 3, y: gate.y - 3, w: 600, h: gate.h + 6 };
  const [b] = bpmnLabels([gate], [], [mark, wall], [pool]);
  assert.ok(!b.clash && within(b, pool) && !meets(b, wall) && !meets(b, mark), `inside the pool: ${JSON.stringify(b)}`);
  assert.deepEqual([b.x, b.y + h / 2], [gate.x + gate.w + 3, gate.y + gate.h / 2], 'beside the gateway, 3 px from it');
  // with the wall 1 px nearer there is no room for it there: under the gateway, outside the pool, as it was
  const [out] = bpmnLabels([gate], [], [mark, { ...wall, x: wall.x - 1 }], [pool]);
  assert.deepEqual([out.x + w / 2, out.y], [gate.x + gate.w / 2, gate.y + gate.h + 4]);
  // the 1 px places reach 40 px from the shape: a place 39 px beside the gateway is taken, one 41 px from it is not (out
  // to 200 px a name went from 4 px outside its pool to over 100 px away inside it)
  const far = o => bpmnLabels([gate], [], [{ ...mark, w: o }, { ...wall, x: gate.x + gate.w + w + o }], [pool])[0];
  assert.deepEqual([far(39).x, far(39).y + h / 2], [gate.x + gate.w + 39, gate.y + gate.h / 2]);
  assert.deepEqual([far(41).x + w / 2, far(41).y], [gate.x + gate.w / 2, gate.y + gate.h + 4]);
  // and a place at a step of 4 px is taken before a nearer one between two steps: 4 px under the gateway, not 2
  const [four] = bpmnLabels([gate], [], [], [{ x: 0, y: gate.y - 3, w: 600, h: 400 }]);
  assert.deepEqual([four.x + w / 2, four.y], [gate.x + gate.w / 2, gate.y + gate.h + 4]);
});

test('the newcomer\'s model and two fuller ones: every outside name is inside its item\'s pool and meets nothing', () => {
  const MIN = read('../tools/minimal/bpmn.json'), start = labelsOf(MIN, 'appointment').find(l => l.b.id === 'start');
  assert.ok(start.pool && within(start.b, start.pool), `"Request received" is inside the Clinic pool: ${JSON.stringify(start.b)}`);
  assert.ok(start.gap <= 20, `and beside its event: ${start.gap} px`);
  let n = 0;
  for (const [f, m] of [['tools/minimal/bpmn.json', MIN], ['tests/fixtures/bpmn-gallery.json', read('./fixtures/bpmn-gallery.json')], ['tests/fixtures/bookshop-order-to-shipment.json', read('./fixtures/bookshop-order-to-shipment.json')]])
    for (const v of m.views.filter(v => v.diagram === 'bpmn')) for (const l of labelsOf(m, v.id)) { n++;
      assert.ok(!l.b.clash, `${f} ${v.id}: ${l.b.id} has a clear place`);
      assert.ok(!l.pool || within(l.b, l.pool), `${f} ${v.id}: ${l.b.id}'s name is inside its pool`);
      assert.deepEqual(l.hits, [], `${f} ${v.id}: ${l.b.id}'s name meets nothing`); }
  assert.ok(n >= 30, `the names checked: ${n}`); // the three files hold 30 or more named events, gateways and data items
});

test('a name keeps clear of an event with no name: laid out down it is beside its own event, not across the next one', () => {
  // two pools laid out down. In Shop: a start, a timer with no name, a catch event with a long name, a task, an end with no
  // name. The flow passes every place above and below the named event, and the body of the end event, which no line
  // runs inside and which was in neither list the search keeps clear of, was the first clear place in the pool: the name
  // lay across it, 196 px from its own event
  const m = { schemaVersion: 2, nodes: [{ id: 'shop', type: 'bpmn.Participant', label: 'Shop' }, { id: 'bank', type: 'bpmn.Participant', label: 'Bank' },
    { id: 'b1', type: 'bpmn.StartEvent', label: 'Asked', parent: 'bank' }, { id: 'b2', type: 'bpmn.Task', label: 'Pay', parent: 'bank' }, { id: 'b3', type: 'bpmn.EndEvent', label: 'Paid', parent: 'bank' },
    { id: 'start', type: 'bpmn.StartEvent', label: 'Order', parent: 'shop' }, { id: 'wait', type: 'bpmn.IntermediateCatchEvent', parent: 'shop', props: { definition: 'timer' } },
    { id: 'paid', type: 'bpmn.IntermediateCatchEvent', label: 'The payment is received by the bank', parent: 'shop', props: { definition: 'message' } }, { id: 'pack', type: 'bpmn.Task', label: 'Pack', parent: 'shop' }, { id: 'end', type: 'bpmn.EndEvent', parent: 'shop' }],
    edges: [['start', 'wait'], ['wait', 'paid'], ['paid', 'pack'], ['pack', 'end'], ['b1', 'b2'], ['b2', 'b3']].map(([from, to], k) => ({ id: 'f' + k, type: 'bpmn.SequenceFlow', from, to })),
    views: [{ id: 'v', diagram: 'bpmn', direction: 'down', nodeIds: ['shop', 'bank', 'b1', 'b2', 'b3', 'start', 'wait', 'paid', 'pack', 'end'] }] };
  const all = labelsOf(m, 'v'), name = all.find(x => x.b.id === 'paid');
  assert.deepEqual(all.map(x => [x.b.id, x.hits]).filter(([, hits]) => hits.length), [], 'no name meets a node, a line or another name');
  // (the pool is too narrow for the name beside its event, and the flow runs above and below: it stands level with its
  // event, left of the pool, a clear place and no clash)
  assert.ok(!name.b.clash && name.b.y < name.n.y + name.n.h && name.b.y + name.b.h > name.n.y, `level with its own event: ${JSON.stringify(name.b)}`);
  const g = layout(m, 'v'); assert.ok(g.byId.end && !all.some(x => x.b.id === 'end'), 'the end event is drawn, with no name');
});

