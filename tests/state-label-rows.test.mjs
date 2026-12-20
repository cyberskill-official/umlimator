// uml.state-machine: a transition's "trigger [guard] / effect" too long for one row has its effect on a row of its own. It
// was cut at 280 px on one row: the type's own example (tests/fixtures/order-states.json is its copy) drew "capture failed [attempts < 3] / count the att...".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../src/map/typed.js';
import '../src/uml/state.js';
import { layout } from '../src/map/api.js';
import { mapContext } from '../src/map/context.js';
import { textW } from '../src/core/text.js';
import { diagramOf } from '../src/core/registry.js';

const read = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const over = (a, b) => a.x < b.x + b.w - .5 && b.x < a.x + a.w - .5 && a.y < b.y + b.h - .5 && b.y < a.y + a.h - .5;
const T = (id, from, to, props) => ({ id, type: 'uml.Transition', from, to, props });
const tiny = props => ({ schemaVersion: 2, nodes: [{ id: 'a', type: 'uml.State', label: 'Waiting' }, { id: 'b', type: 'uml.State', label: 'Sending' }], edges: [T('t', 'a', 'b', props)],
  views: [{ id: 'v', diagram: 'uml.state-machine', nodeIds: ['a', 'b'] }] });
const label = props => layout(tiny(props), 'v').edges[0].lbl;

test('the order life cycle\'s self-transition is drawn whole, its effect on a row of its own', () => {
  for (const f of ['tests/fixtures/order-states.json']) { const m = read(f), g = layout(m, 'order-life'), e = g.edges.find(x => x.id === 't-capture-retry');
    // the premise: on one row it is wider than the 280 px a transition's row is cut at
    assert.ok(textW('capture failed [attempts < 3] / count the attempt', 10) > 280, 'too wide for one row');
    assert.equal(e.lbl.text, 'capture failed [attempts < 3]\n/ count the attempt', f);
    assert.equal(e.lbl.h, 30, 'a box of two rows');
    assert.match(e.aria, /capture failed \[attempts < 3\] \/ count the attempt/, 'its name reads on, on one line');
    // beside its own loop, on no other label and on no state
    for (const o of g.edges) if (o !== e && o.lbl) assert.ok(!over(e.lbl, o.lbl), `${f}: on the label of ${o.id}`);
    for (const n of g.nodes.filter(n => n.shape === 'state' && !n.composite)) assert.ok(!over(e.lbl, n), `${f}: on ${n.id}`);
    const s = mapContext(m).buildView('order-life').markup;
    assert.match(s, /<tspan[^>]*>capture failed \[attempts &lt; 3\]<\/tspan><tspan[^>]*dy="12">\/ count the attempt<\/tspan>/, `${f}: both rows drawn`);
    assert.doesNotMatch(s, /count the att\u2026/, `${f}: not cut`);
    // and no label of the view is cut
    assert.deepEqual(g.edges.filter(x => x.lbl && /\u2026/.test(x.lbl.text)).map(x => x.id), [], f);
    // F2 opens the label as drawn, and the two rows read back as the same parts: nothing changes
    const D = diagramOf(m.views.find(v => v.id === 'order-life'));
    assert.deepEqual(D.edits.rename(m, m.views.find(v => v.id === 'order-life'), 't-capture-retry', e.label), []); }
});

test('a transition that fits one row stays on one; a long one breaks before its effect, and nowhere in a part it could keep whole', () => {
  assert.equal(label({ trigger: 'sent', guard: 'ok', effect: 'log it' }).text, 'sent [ok] / log it');
  assert.equal(label({ trigger: 'capture failed', guard: 'attempts < 3', effect: 'count the attempt' }).text, 'capture failed [attempts < 3]\n/ count the attempt');
  const long = 'the courier has not confirmed the pickup window in time';
  // an effect that holds " / " itself: the row of the effect starts at its own "/", and every word is drawn
  const rows = label({ trigger: long, effect: 'mail the shopper / call the depot' }).text.split('\n'), at = rows.findIndex(r => r.startsWith('/ '));
  assert.ok(at > 0, JSON.stringify(rows));
  assert.equal(rows.slice(0, at).join(' '), long);
  assert.equal(rows.slice(at).join(' '), '/ mail the shopper / call the depot');
  // nothing before the effect, or no effect: the type adds no break of its own, and the label is whole where the view has the room
  for (const [p, full] of [[{ effect: long }, '/ ' + long], [{ trigger: long }, long], [{ trigger: long, guard: 'nobody answered' }, long + ' [nobody answered]']]) {
    const t = label(p).text;
    assert.equal(t.split('\n').join(' '), full);
    assert.ok(!t.split('\n').slice(1).some(r => r.startsWith('/ ')), JSON.stringify(t)); }
});
