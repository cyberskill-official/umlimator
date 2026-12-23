// uml.state-machine: a transition's "trigger [guard] / effect" too long for one row has its effect on a row of its own. It
// was cut at 280 px on one row: the type's own example (tests/fixtures/order-states.json is its copy) drew "capture failed [attempts < 3] / count the att...".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../src/map/typed.js';
import '../src/uml/state.js';
import { layout, check } from '../src/map/api.js';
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
    // between the rows, the space a reader of the text gets (svg.js's ROW_GAP), so the two read as words apart
    assert.match(s, /<tspan[^>]*>capture failed \[attempts &lt; 3\]<\/tspan><tspan font-size="0"> <\/tspan><tspan[^>]*dy="12">\/ count the attempt<\/tspan>/, `${f}: both rows drawn`);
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
  // nothing before the effect, or no effect, and each part fits a row: the type adds no break before an effect, and every word is drawn
  for (const [p, full] of [[{ effect: long }, '/ ' + long], [{ trigger: long }, long], [{ trigger: long, guard: 'nobody answered' }, long + ' [nobody answered]']]) {
    const t = label(p).text;
    assert.equal(t.split('\n').join(' '), full);
    assert.ok(!t.split('\n').slice(1).some(r => r.startsWith('/ ')), JSON.stringify(t)); }
});

test('a label too long for two rows has its guard on a row too, and a part too long for a row is broken between words: no row is cut', () => {
  const m = read('tests/state-stress.json'), v = m.views.find(x => (x.edges || []).some(e => e.id === 'ec-t10')) || m.views.find(x => x.id === 'edge-cases');
  const g = layout(m, v.id), e = g.edges.find(x => x.id === 'ec-t10');
  // the premise: the trigger alone is wider than a row, so the effect on its own row left the first row cut
  assert.ok(textW('capture failed after the provider timed out three times', 10) > 280);
  assert.equal(e.lbl.text, 'capture failed after the\nprovider timed out three times\n[attempts < 3 and the card is still valid]\n/ count the attempt and schedule a retry');
  for (const r of e.lbl.text.split('\n')) assert.ok(textW(r, 10) <= 280, `"${r}" fits a row`);
  assert.deepEqual(g.edges.filter(x => x.lbl && /\u2026/.test(x.lbl.text)).map(x => x.id), [], 'no label of the view is cut');
  for (const o of g.edges) if (o !== e && o.lbl) assert.ok(!over(e.lbl, o.lbl), `on the label of ${o.id}`);
  for (const n of g.nodes.filter(n => n.shape === 'state' && !n.composite)) assert.ok(!over(e.lbl, n), `on ${n.id}`);
  assert.deepEqual(diagramOf(v).edits.rename(m, v, 'ec-t10', e.label), [], 'F2 reads the four rows back as the same parts');
  // a word changed in one row changes that part alone: the row break in the trigger is the space it took the place of
  const set = t => diagramOf(v).edits.rename(m, v, 'ec-t10', t).map(c => [c.path, c.value]);
  assert.deepEqual(set(e.label.replace('schedule a retry', 'page the desk')), [['props.effect', 'count the attempt and page the desk']]);
  assert.deepEqual(set(e.label.replace('three times', 'twice')), [['props.trigger', 'capture failed after the provider timed out twice']]);
  // rows joined by hand to one line read the same; a text with other breaks than the rows drawn is read as typed
  assert.deepEqual(set(e.label.split('\n').join(' ')), []);
  // one part wider than a row is broken between its words, and every word is drawn
  const long = 'the courier has not confirmed the pickup window in time and the depot has closed for the public holiday', t = label({ trigger: long, effect: 'mail the shopper' }).text.split('\n');
  assert.ok(t.length >= 3 && t[t.length - 1] === '/ mail the shopper', JSON.stringify(t));
  assert.equal(t.slice(0, -1).join(' '), long);
  for (const r of t) assert.ok(textW(r, 10) <= 280 && !/\u2026/.test(r), `"${r}" fits a row`);
});

test('on rows a part with two spaces together is not set by an edit elsewhere: the rows draw a run of spaces as one, and that is no edit', () => {
  // the guard has two spaces after "and": drawn on rows it reads back with one, and a word changed in the trigger set the guard too
  const props = { trigger: 'payment captured', guard: 'the order total is over the limit and  the shopper has no saved card on file', effect: 'ask for a second factor' };
  const m = tiny(props), v = m.views[0], drawn = layout(m, 'v').edges[0].label, rename = t => diagramOf(v).edits.rename(m, v, 't', t).map(c => [c.path, c.value]);
  assert.ok(drawn.split('\n').length > 1, 'the premise: the label is on rows');
  assert.deepEqual(rename(drawn), []);
  assert.deepEqual(rename(drawn.replace('payment captured', 'payment settled')), [['props.trigger', 'payment settled']]);
  // a word changed in the part itself is still an edit, and so is a part taken out
  assert.deepEqual(rename(drawn.replace('saved card', 'card')), [['props.guard', 'the order total is over the limit and the shopper has no card on file']]);
  assert.deepEqual(rename('payment captured / ask for a second factor'), [['props.guard', undefined]]);
  // on one row nothing is drawn as another text: two spaces typed there are what is set
  const short = tiny({ trigger: 'paid', guard: 'a  b' }), sv = short.views[0];
  assert.deepEqual(diagramOf(sv).edits.rename(short, sv, 't', 'paid [a b]').map(c => [c.path, c.value]), [['props.guard', 'a b']]);
});

test('on rows a line break typed into a part or taken out of one is an edit of that part, and of no other', () => {
  const rename = (m, t) => diagramOf(m.views[0]).edits.rename(m, m.views[0], 't', t).map(c => [c.path, c.value]), rowsOf = m => layout(m, 'v').edges[0].label;
  const parts = { trigger: 'payment captured', guard: 'the order total is over the limit', effect: 'ask for a second factor and wait' };
  // typed in: Shift + Enter before "and wait"
  const m = tiny(parts), drawn = rowsOf(m);
  assert.ok(drawn.split('\n').length > 1, 'the premise: the label is on rows');
  assert.deepEqual(rename(m, drawn.replace(' and wait', '\nand wait')), [['props.effect', 'ask for a second factor\nand wait']]);
  // taken out: the effect the author broke, its break replaced by a space
  const b = tiny({ ...parts, effect: 'ask for a second factor\nand wait' }), broken = rowsOf(b);
  assert.match(broken, /factor\nand wait$/);
  assert.deepEqual(rename(b, broken), [], 'unchanged, it sets nothing');
  assert.deepEqual(rename(b, broken.replace('factor\nand wait', 'factor and wait')), [['props.effect', 'ask for a second factor and wait']]);
  assert.deepEqual(rename(b, broken.replace('payment captured', 'payment settled')), [['props.trigger', 'payment settled']], 'and a word of another part sets that part alone');
  // a row that ends inside a part: with another row's break taken out the text is read as typed, and the break the rows
  // drew inside the guard is no edit of the guard
  const long = tiny({ trigger: 'payment captured', guard: 'the order total is over the limit and the shopper has no saved card on file', effect: 'ask for a second factor' }), rows = rowsOf(long).split('\n');
  assert.ok(rows.length === 4 && rows[1].startsWith('[') && rows[2].endsWith(']'), rows.join(' | '));
  assert.deepEqual(rename(long, `${rows[0]} ${rows[1]}\n${rows[2]}\n${rows[3]}`), []);
  assert.deepEqual(rename(long, `${rows[0]} ${rows[1]}\n${rows[2]}\n${rows[3]} now`), [['props.effect', 'ask for a second factor now']]);
});

test('a line break the author wrote ends a row: each of the lines is measured by itself, and no row starts with a space', () => {
  // the two lines of the guard fit a row each. Measured as one they were broken again, with "and" on a row of its own
  const one = label({ trigger: 'payment captured', guard: 'the order total is over the limit\nand the shopper has no saved card on file', effect: 'ask for a second factor' });
  assert.deepEqual(one.text.split('\n'), ['payment captured', '[the order total is over the limit', 'and the shopper has no saved card on file]', '/ ask for a second factor']);
  // two spaces where a row breaks: the second row begins with its word
  const two = label({ trigger: 'payment captured', guard: 'the order total is over the limit and  the shopper has no saved card on file', effect: 'ask for a second factor' });
  assert.ok(two.text.split('\n').every(r => r === r.trim()), JSON.stringify(two.text));
});

test('a label on rows that finds no room between lines side by side is drawn on one row, cut, as it was before labels took rows', () => {
  // three transitions between two states run 18 px apart: the rows of the long one do not fit between its neighbours, and
  // the label was not drawn at all, where one row cut at 280 px had been
  const long = 'checks the stock level and the price list before it goes on to the depot that holds the item';
  const view = trigger => ({ schemaVersion: 2, nodes: [{ id: 'order', type: 'uml.State', label: 'Order' }, { id: 'line', type: 'uml.State', label: 'Line' }, { id: 'item', type: 'uml.State', label: 'Item' }],
    edges: [T('e0', 'order', 'item', { trigger: 'stock' }), T('e1', 'line', 'order', { trigger }), { id: 'e2', type: 'uml.Transition', from: 'order', to: 'line' }, T('e3', 'order', 'line', { trigger: 'stock' })],
    views: [{ id: 'v', diagram: 'uml.state-machine', nodeIds: ['order', 'line', 'item'] }] });
  const m = view(long), g = layout(m, 'v'), e1 = g.edges.find(e => e.id === 'e1');
  assert.ok(e1.lbl, 'the long label is drawn');
  assert.ok(!/\n/.test(e1.lbl.text) && e1.lbl.text.endsWith('\u2026') && long.startsWith(e1.lbl.text.slice(0, -1)) && e1.lbl.w <= 292, `on one row, cut: ${JSON.stringify(e1.lbl.text)}, ${e1.lbl.w} px`);
  assert.deepEqual(g.edges.filter(e => e.label && !e.lbl).map(e => e.id), [], 'and every other label');
  assert.deepEqual(check(m, 'v').map(p => p.message), []);
  assert.equal(JSON.stringify(layout(structuredClone(m), 'v').edges.map(e => [e.id, e.pts, e.lbl])), JSON.stringify(g.edges.map(e => [e.id, e.pts, e.lbl])), 'the same picture each time');
  // F2 opens the label as it is written, on one row: unchanged it sets nothing, and a word changed sets its part
  const rename = t => diagramOf(m.views[0]).edits.rename(m, m.views[0], 'e1', t).map(c => [c.path, c.value]);
  assert.equal(e1.label, long); assert.deepEqual(rename(e1.label), []);
  assert.deepEqual(rename(long.replace('depot', 'store')), [['props.trigger', long.replace('depot', 'store')]]);
  // drawn again from the view's memo it is the same picture, and nothing is laid out again. The host may also keep a
  // picture in another memo than the one it was laid out with (key, g and dg: the try without the port swap,
  // src/map/context.js): a draw from there finds the one-row picture beside the one it was given
  const T2 = diagramOf(m.views[0]), pic = h => JSON.stringify(h.edges.map(e => [e.id, e.pts, e.lbl])), pos = { order: [0, .5], item: [1, 0], line: [1, 1] }, memo = {};
  const a = T2.layout({ model: m, view: m.views[0], pos, memo }), first = pic(a);
  assert.equal(first, pic(g), 'the picture layout() gives');
  assert.equal(pic(T2.layout({ model: m, view: m.views[0], pos, memo })), first); assert.equal(memo.runs, 1);
  const other = { key: memo.key, g: memo.g, dg: memo.dg };
  assert.equal(pic(T2.layout({ model: m, view: m.views[0], pos, memo: other })), first); assert.deepEqual([memo.runs, other.runs], [1, undefined]);
  assert.deepEqual(Object.keys(other).sort(), ['dg', 'g', 'key'], 'and nothing was laid out for it: the second picture is found by the first');
  // the rows an author broke are theirs: such a label is not put on one row
  const own = layout(view(long.replace(' before', '\nbefore').replace(' that', '\nthat')), 'v').edges.find(e => e.id === 'e1');
  assert.ok(!own.lbl || /\n/.test(own.lbl.text), JSON.stringify(own.lbl && own.lbl.text));
});

