// uml.timing, what a reader of the picture sees: a message's label keeps off its own arrowhead; a step line is whole where
// a message crosses it or arrives beside it; no tick runs through a state's name; a lifeline's name is drawn whole where
// the rows beside it leave the room. Asserts on the geometry and on the markup the view builds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import { layout } from '../src/map/api.js';
import { mapContext } from '../src/map/context.js';
import { SHAPE } from '../src/draw/shapes.js';
import { TR, layoutTimeRuler } from '../src/layout/timeruler.js';
import '../src/uml/timing.js';

const LIFE = (id, label, represents, states) => ({ id, type: 'uml.Lifeline', label, props: { represents, states } });
const MSG = (id, from, to, label, sort, sentAt, receivedAt, more = {}) => ({ id, type: 'uml.Message', from, to, label, props: { sort, sentAt, receivedAt, ...more } });
const CH = (id, lifeline, at, state) => ({ id, lifeline, at, state });
// a till asks a card reader to take a payment: the call goes down early, the reply comes up late over a line 48 px tall
const model = (reader = LIFE('reader', 'reader', 'CardReaderTerminal', ['Idle', 'Reading', 'Settling'])) => ({ schemaVersion: 2,
  nodes: [LIFE('till', 'till', 'Till', ['Idle', 'Waiting for the card', 'Printing']), reader], edges: [],
  views: [{ id: 'v', diagram: 'uml.timing', nodeIds: ['till', 'reader'],
    edges: [MSG('take', 'till', 'reader', 'take(amount)', 'call', 100, 140), MSG('taken', 'reader', 'till', 'taken', 'reply', 720, 760, { replyTo: 'take' })],
    timeline: { unit: 'ms', changes: [CH('t0', 'till', 0, 'Idle'), CH('t1', 'till', 100, 'Waiting for the card'), CH('t2', 'till', 760, 'Printing'), CH('t3', 'till', 900, 'Idle'),
      CH('r0', 'reader', 0, 'Idle'), CH('r1', 'reader', 140, 'Reading'), CH('r2', 'reader', 480, 'Settling'), CH('r3', 'reader', 720, 'Idle')], constraints: [] } }] });
const meets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
// the last 12 px of a line, as a box: where its arrowhead is drawn
const headOf = ([p, q]) => { const len = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(12, len / 2) / len, hx = q[0] - (q[0] - p[0]) * k, hy = q[1] - (q[1] - p[1]) * k;
  return { x: Math.min(q[0], hx), y: Math.min(q[1], hy), w: Math.abs(q[0] - hx) || .01, h: Math.abs(q[1] - hy) || .01 }; };

test('a message\'s label keeps off the arrowhead of its own line, and stays beside the line', () => {
  const o = layout(model(), 'v').tr;
  assert.deepEqual(o.problems, []);
  for (const l of o.lines) { const [p, q] = l.pts, top = Math.min(p[1], q[1]), bottom = Math.max(p[1], q[1]);
    assert.ok(l.lbl.w > 0 && l.lbl.h > 0, `${l.id}: a label`);
    assert.ok(!meets(l.lbl, headOf(l.pts)), `${l.id}: its label ${JSON.stringify(l.lbl)} is off its arrowhead ${JSON.stringify(headOf(l.pts))}`);
    assert.ok(l.lbl.y + l.lbl.h >= top - TR.lift && l.lbl.y <= bottom, `${l.id}: no higher than 4 px over its line's top end, no lower than its bottom end`);
    const cx = l.lbl.x + l.lbl.w / 2, lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]);
    assert.ok(cx > lo - l.lbl.w && cx < hi + l.lbl.w, `${l.id}: within its own width of its line`); }
  // the reply is the case that failed: its line rises 48 px, and a label 4 px over the middle of that lay on the head
  const taken = o.lines.find(l => l.id === 'taken');
  assert.ok(Math.abs(taken.pts[1][1] - taken.pts[0][1]) <= 48, 'the reply is a short line');
});

test('layoutTimeRuler: with staggeredLabels a label over a short line moves beside it; without, it is where it was', () => {
  const inp = staggeredLabels => ({ staggeredLabels, unit: null, constraints: [],
    lanes: [{ id: 'a', name: { w: 40, h: 16 }, form: 'states', rows: [{ state: 'One', w: 20 }, { state: 'Two', w: 20 }], changes: [{ id: 'a0', at: 0, state: 'One', w: 20 }, { id: 'a1', at: 80, state: 'Two', w: 20 }] },
      { id: 'b', name: { w: 40, h: 16 }, form: 'states', rows: [{ state: 'One', w: 20 }, { state: 'Two', w: 20 }], changes: [{ id: 'b0', at: 0, state: 'One', w: 20 }, { id: 'b1', at: 70, state: 'Two', w: 20 }, { id: 'b2', at: 75, state: 'One', w: 20 }] }],
    messages: [{ id: 'm', from: 'b', to: 'a', sentAt: 75, receivedAt: 80, w: 30, h: 16 }] });
  const on = layoutTimeRuler(inp(true)).lines[0], off = layoutTimeRuler(inp(false)).lines[0];
  assert.deepEqual(on.pts, off.pts, 'the line is the same');
  assert.ok(!meets(on.lbl, headOf(on.pts)), `off its head: ${JSON.stringify(on.lbl)}`);
});

test('a step line is drawn after the messages, whole: no halo of a message rubs a gap out of it', () => {
  const s = mapContext(model()).buildView('v').markup;
  const over = s.indexOf('<g class="tm-over" pointer-events="none">');
  assert.ok(over > 0, 'a layer over the lines that nothing hits');
  assert.ok(over > s.lastIndexOf('class="halo"'), 'after every message\'s halo');
  assert.equal((s.slice(over).match(/class="tm-step"/g) || []).length, 2, 'both lanes\' step lines in it');
  assert.equal((s.slice(0, over).match(/class="tm-step"/g) || []).length, 0, 'and none under the lines');
  assert.match(s, /<g class="tm-under"><path d="M[^"]*" stroke="var\(--um-muted\)" stroke-width="1"\/><\/g>/, 'the rule between the lanes stays under them');
  // the values form's bands too
  const m = model(); m.views[0].present = { reader: { as: 'values' } };
  const v = mapContext(m).buildView('v').markup, at = v.indexOf('<g class="tm-over"');
  assert.ok(at > v.lastIndexOf('class="halo"') && /class="tm-band"/.test(v.slice(at)) && !/class="tm-band"/.test(v.slice(0, at)));
});

test('a state\'s name has no tick through it: the row paints its text only', () => {
  const s = SHAPE['tm-row'].draw({ id: 'till->Idle', label: 'Idle', shape: 'tm-row', x: 200, y: 20, w: 22, h: 16 });
  const painted = [...s.matchAll(/<(path|line)\b[^>]*>/g)].map(m => m[0]).filter(t => !/stroke-opacity="0"/.test(t));
  assert.deepEqual(painted, [], 'no stroke at rest');
  assert.match(s, /class="n-det n-accent n-own"/, 'its accent is its box, lit only in motion');
  assert.match(s, />Idle<\/text>/);
});

test('a lifeline\'s name is drawn whole where the state names beside it leave room, and cut where they do not', () => {
  const name = s => (/<g class="node tm-lane" data-id="reader"[^>]*>.*?<text[^>]*class="c-name"[^>]*>([^<]*)<\/text>/s.exec(s) || [])[1];
  // "reader : CardReaderTerminal" is wider than 160 px; the state beside it (the middle row) is "Reading"
  const g = layout(model(), 'v'), lane = g.tr.lanes.find(l => l.id === 'reader');
  assert.ok(lane.name.cut > TR.cut, `more than ${TR.cut} px of room: ${lane.name.cut}`);
  assert.equal(name(mapContext(model()).buildView('v').markup), 'reader : CardReaderTerminal');
  // the room ends 12 px before the state names on the rows the name is beside
  const x0 = g.tr.ruler.x0, row = g.nodes.find(n => n.id === 'reader->Reading');
  assert.ok(lane.name.x + lane.name.cut <= row.x - TR.gap + .01, 'clear of the state name beside it');
  assert.ok(row.x + row.w <= x0, 'which is in its column');
  // long state names on every row: no more room than the name's own column
  const long = model(LIFE('reader', 'reader', 'CardReaderTerminal', ['Idle and waiting for a card to be shown', 'Reading the card that was shown to it', 'Settling the payment with the bank']));
  long.views[0].timeline.changes = long.views[0].timeline.changes.map(c => (c.lifeline !== 'reader' ? c : { ...c, state: { Idle: 'Idle and waiting for a card to be shown', Reading: 'Reading the card that was shown to it', Settling: 'Settling the payment with the bank' }[c.state] }));
  const gl = layout(long, 'v'), ll = gl.tr.lanes.find(l => l.id === 'reader');
  const beside = gl.nodes.find(n => n.id === 'reader->Reading the card that was shown to it');
  assert.ok(ll.name.cut >= TR.cut && ll.name.cut <= TR.cut + 2 * TR.pad, `about ${TR.cut} px, as before: ${ll.name.cut}`);
  assert.ok(ll.name.x + ll.name.cut <= beside.x - TR.gap + .01, 'and clear of the state name beside it');
  assert.match(name(mapContext(long).buildView('v').markup), /^reader : .*…$/, 'cut, with an ellipsis');
});
