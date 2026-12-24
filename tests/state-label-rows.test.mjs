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
import '../src/typed/edit.js';
import { typedEditor } from '../src/canvas/edit.js';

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
  // a transition past two states runs between the lines to them: the two rows of its label do not fit there, and the label
  // was not drawn at all, where one row cut at 280 px had been. (Three transitions between two states were the case here
  // till a picture that draws every label was kept on a tie, src/layout/layered.js: that one has its rows now.)
  const long = 'checks the stock level and the price list before it goes on';
  const view = trigger => ({ schemaVersion: 2, nodes: [{ id: 'order', type: 'uml.State', label: 'Order' }, { id: 'line', type: 'uml.State', label: 'Line' }, { id: 'item', type: 'uml.State', label: 'Item' }, { id: 'buyer', type: 'uml.State', label: 'Buyer' }],
    edges: [T('e1', 'order', 'buyer', { trigger }), T('e0', 'order', 'line', { trigger: 'no' }), T('e2', 'order', 'item', { trigger: 'paid in full' }), T('e3', 'line', 'buyer', { trigger: 'the order is checked' })],
    views: [{ id: 'v', diagram: 'uml.state-machine', nodeIds: ['order', 'line', 'item', 'buyer'] }] });
  const m = view(long), g = layout(m, 'v'), e1 = g.edges.find(e => e.id === 'e1');
  assert.ok(e1.lbl, 'the long label is drawn');
  assert.ok(!/\n/.test(e1.lbl.text) && e1.lbl.text.endsWith('\u2026') && long.startsWith(e1.lbl.text.slice(0, -1)) && e1.lbl.w <= 292, `on one row, cut: ${JSON.stringify(e1.lbl.text)}, ${e1.lbl.w} px`);
  assert.deepEqual(g.edges.filter(e => e.label && !e.lbl).map(e => e.id), [], 'and every other label');
  assert.deepEqual(check(m, 'v').map(p => p.message), []);
  assert.equal(JSON.stringify(layout(structuredClone(m), 'v').edges.map(e => [e.id, e.pts, e.lbl])), JSON.stringify(g.edges.map(e => [e.id, e.pts, e.lbl])), 'the same picture each time');
  // F2 opens the label as it is written, on one row: unchanged it sets nothing, and a word changed sets its part
  const rename = t => diagramOf(m.views[0]).edits.rename(m, m.views[0], 'e1', t).map(c => [c.path, c.value]);
  assert.equal(e1.label, long); assert.deepEqual(rename(e1.label), []);
  assert.deepEqual(rename(long.replace('stock', 'store')), [['props.trigger', long.replace('stock', 'store')]]);
  // the editor hands the hook its picture, and on one row no break is a row's: a break typed where the rows not drawn
  // would break (after 'and the') is the user's, as one typed anywhere else is. It was taken for the row's own, and the
  // edit did nothing. Read with no picture, or against a picture that draws the rows, it is the row's
  const renameAt = (t, geo) => diagramOf(m.views[0]).edits.rename(m, m.views[0], 'e1', t, { geo }).map(c => [c.path, c.value]);
  const atRow = long.replace('and the price', 'and the\nprice'), elsewhere = long.replace('stock level', 'stock\nlevel');
  assert.deepEqual(rename(atRow), [], 'the premise: that is where the rows break');
  assert.deepEqual(renameAt(atRow, g), [['props.trigger', atRow]]);
  assert.deepEqual([renameAt(long, g), renameAt(elsewhere, g), rename(elsewhere)], [[], [['props.trigger', elsewhere]], [['props.trigger', elsewhere]]]);
  const rowsDrawn = { edges: g.edges.map(e => (e.id === 'e1' ? { ...e, label: atRow } : e)) };
  assert.deepEqual([renameAt(atRow, rowsDrawn), renameAt(atRow, { edges: [] }), renameAt(atRow, null)], [[], [], []], 'a picture with the rows drawn, or without the line');
  // and the editor is what hands it in: F2 on the line with that break typed emits the one edit
  const got = [], noop = { addEventListener() {} }, ed = typedEditor({ root: noop, stage: noop, can: () => true, say() {}, status() {}, emit: c => (got.push(...c), true),
    model: () => m, view: () => 'v', picked: () => [], sel: () => null, geo: () => g, cam: () => ({}), drawn: () => true, touch() {} });
  ed.label({ type: 'edge', ids: ['e1'] }, atRow);
  assert.deepEqual(got.map(c => [c.id, c.path, c.value]), [['e1', 'props.trigger', atRow]]);
  // drawn again from the view's memo it is the same picture, and nothing is laid out again. The host may also keep a
  // picture in another memo than the one it was laid out with (key, g and dg: the try without the port swap,
  // src/map/context.js): a draw from there finds the one-row picture beside the one it was given
  const T2 = diagramOf(m.views[0]), pic = h => JSON.stringify(h.edges.map(e => [e.id, e.pts, e.lbl])), pos = { order: [0, .5], line: [1, 0], item: [1, 1], buyer: [2, .5] }, memo = {};
  const a = T2.layout({ model: m, view: m.views[0], pos, memo }), first = pic(a);
  assert.equal(first, pic(g), 'the picture layout() gives');
  assert.equal(T2.layout({ model: m, view: m.views[0], pos, memo }).edges, a.edges, 'the picture kept, not one laid out again'); assert.equal(memo.runs, 1);
  const other = { key: memo.key, g: memo.g, dg: memo.dg };
  assert.equal(pic(T2.layout({ model: m, view: m.views[0], pos, memo: other })), first); assert.deepEqual([memo.runs, other.runs], [1, undefined]);
  assert.deepEqual(Object.keys(other).sort(), ['dg', 'g', 'key'], 'and nothing was laid out for it: the second picture is found by the first');
  // only the label with no room is put on one row: the other labels on rows in the view keep their rows
  const far = 'checks the stock level and the price list before it goes on to the depot that holds the item', S5 = ['order', 'line', 'item', 'buyer', 'stock'];
  const both = { schemaVersion: 2, nodes: S5.map(id => ({ id, type: 'uml.State', label: id[0].toUpperCase() + id.slice(1) })),
    edges: [['order', 'stock', far], ['stock', 'buyer', 'yes'], ['line', 'item', 'the order is checked'], ['item', 'buyer', far], ['buyer', 'stock', 'yes'], ['line', 'buyer', far], ['line', 'stock', 'ok']].map(([from, to, trigger], k) => T('e' + k, from, to, { trigger })),
    views: [{ id: 'v', diagram: 'uml.state-machine', nodeIds: S5 }] };
  const texts = layout(both, 'v').edges.filter(e => e.label && e.label.replace(/\n/g, ' ') === far).map(e => e.lbl && e.lbl.text);
  assert.deepEqual(texts.map(t => (!t ? 'not drawn' : /\n/.test(t) ? (t.replace(/\n/g, ' ') === far ? 'rows' : 'rows, cut') : t.endsWith('\u2026') ? 'one row, cut' : 'one row')), ['rows', 'rows', 'one row, cut']);
  assert.deepEqual(check(both, 'v').map(p => p.message), []);
  // on one row a label is drawn as its rows were: two spaces where a row ended are one space, as a row's break was
  const sp = layout(view(long.replace(' the price', ' the  price')), 'v').edges.find(e => e.id === 'e1');
  assert.deepEqual([sp.label, sp.lbl && sp.lbl.text], [long, e1.lbl.text]);
  // and reads as it was written: no space where a row ended between two ideographs
  const zh = '\u652f\u4ed8\u5b8c\u6210\u540e\u901a\u77e5\u4ed3\u5e93\u53d1\u8d27\u5e76\u4e14\u8bb0\u5f55\u65e5\u5fd7\u7136\u540e\u7b49\u5f85\u786e\u8ba4\u4fe1\u606f\u8fd4\u56de\u5230\u7cfb\u7edf\u4e4b\u4e2d\u518d\u7ee7\u7eed';
  const z1 = layout(view(zh), 'v').edges.find(e => e.id === 'e1');
  assert.equal(z1.label, zh); assert.ok(z1.lbl && z1.lbl.text.endsWith('\u2026') && zh.startsWith(z1.lbl.text.slice(0, -1)), JSON.stringify(z1.lbl));
  // the one-row picture is kept only where it draws more of the labels: where the label has no room on the rows its
  // author wrote either, the view keeps the rows it had (and check() says of them that they are not drawn)
  const E5 = [['line', 'item', 'the item for the buyer who paid\nin full'], ['order', 'stock'], ['buyer', 'stock', 'the\nstock level and the price list before it goes on to the depot that holds the item'], ['stock', 'order', 'for the buyer who paid in full'],
    ['order', 'line'], ['order', 'stock', 'price list before it goes on to the depot that holds the item\nfor the buyer who paid'], ['order', 'buyer']];
  const none = { schemaVersion: 2, nodes: both.nodes, edges: E5.map(([from, to, trigger], k) => T('e' + k, from, to, trigger ? { trigger } : {})), views: both.views };
  const e5 = layout(none, 'v').edges.find(e => e.id === 'e5');
  assert.deepEqual([e5.label, e5.lbl ?? null], ['price list before it goes on to\nthe depot that holds the item\nfor the buyer who paid', null]);
  // the rows an author broke are theirs: such a label is not put on one row
  const own = layout(view(long.replace(' and', '\nand').replace(' before', '\nbefore')), 'v').edges.find(e => e.id === 'e1');
  assert.ok(!own.lbl || /\n/.test(own.lbl.text), JSON.stringify(own.lbl && own.lbl.text));
});

test('F2 stores no break the rows made: a part set keeps the breaks the author wrote and the one typed, and no other', () => {
  const rename = (m, t) => diagramOf(m.views[0]).edits.rename(m, m.views[0], 't', t).map(c => [c.path, c.value]), rowsOf = m => layout(m, 'v').edges[0].label;
  const guard = 'the order total is over the limit and the shopper has no saved card on file';
  // a break typed into a part the rows break: the row's own break before it was stored with it, two breaks for one typed
  const a = tiny({ trigger: 'payment captured', guard, effect: 'ask for a second factor' }), ra = rowsOf(a);
  assert.equal(ra.split('\n').length, 4, ra);
  assert.deepEqual(rename(a, ra.replace(' on file]', '\non file]')), [['props.guard', 'the order total is over the limit and the shopper has no saved card\non file']]);
  // the effect holds a break the author wrote: a word changed in the guard sets the guard as it was written, on one line
  const b = tiny({ trigger: 'payment captured', guard, effect: 'ask for a second factor\nand wait' }), rb = rowsOf(b);
  assert.equal(rb.split('\n').length, 5, rb);
  assert.deepEqual(rename(b, rb), []);
  assert.deepEqual(rename(b, rb.replace('saved card', 'card')), [['props.guard', 'the order total is over the limit and the shopper has no card on file']]);
  // and a word changed in the effect keeps the author's break there
  assert.deepEqual(rename(b, rb.replace('and wait', 'and hold')), [['props.effect', 'ask for a second factor\nand hold']]);
  // a row that ends inside a word: no break is stored inside it
  const word = 'order.checkout.payment.provider.capture.status.is.settled.or.pending.review', c = tiny({ trigger: 'paid', guard: word + ' also ok', effect: 'log\nit' }), rc = rowsOf(c);
  assert.ok(rc.split('\n').some(r => !r.includes(' ') && word.includes(r.replace('[', '')) && r.length < word.length), `the premise: a row ends inside the word: ${JSON.stringify(rc)}`);
  assert.deepEqual(rename(c, rc.replace('also ok', 'also fine')), [['props.guard', word + ' also fine']]);
  // nor between two ideographs
  const zh = '\u652f\u4ed8\u5b8c\u6210\u540e\u901a\u77e5\u4ed3\u5e93\u53d1\u8d27\u5e76\u4e14\u8bb0\u5f55\u65e5\u5fd7\u7136\u540e\u7b49\u5f85\u786e\u8ba4\u4fe1\u606f\u8fd4\u56de\u5230\u7cfb\u7edf\u4e4b\u4e2d\u518d\u7ee7\u7eed', d = tiny({ trigger: zh, effect: 'log\nit' }), rd = rowsOf(d);
  assert.ok(rd.split('\n').length === 4 && rd.split('\n').slice(0, 2).join('') === zh, rd);
  assert.deepEqual(rename(d, rd.replace('\n/ log', '\u5427\n/ log')), [['props.trigger', zh + '\u5427']]);
  // two rows joined by hand and a word changed in another: each break left stands for what the rows drew there
  const rows = ra.split('\n');
  assert.deepEqual(rename(a, `${rows[0]}\n${rows[1]}\n${rows[2].replace('saved card', 'card')} ${rows[3]}`), [['props.guard', 'the order total is over the limit and the shopper has no card on file']]);
  // two rows next to each other both changed: the break between them is still the rows' own
  assert.deepEqual(rename(a, `${rows[0]}\n${rows[1].replace('limit and', 'limit or')}\n${rows[2].replace('saved card', 'card')}\n${rows[3]}`), [['props.guard', 'the order total is over the limit or the shopper has no card on file']]);
  // a line the author wrote that the rows break again: its own break is kept, the rows' break in it is not
  const two = 'is over the limit\nand the shopper has no saved card on file or any other way to pay today', f = tiny({ trigger: 'payment captured', guard: two }), rf = rowsOf(f);
  assert.equal(rf.split('\n').length, 4, rf);
  assert.deepEqual(rename(f, rf), []);
  assert.deepEqual(rename(f, rf.replace('pay today', 'pay now')), [['props.guard', two.replace('pay today', 'pay now')]]);
  // a line typed between two rows is text of the part it stands in
  assert.deepEqual(rename(a, `${rows[0]}\n${rows[1]}\nor\n${rows[2]}\n${rows[3]}`), [['props.guard', 'the order total is over the limit and or the shopper has no saved card on file']]);
});

// round 12: an edit that did two things at once was read line by line, and no typed line was a row any more: a word
// changed in one row and Enter pressed in another stored the rows' break with the typed one; two rows joined and Enter
// pressed in a third was read by place, the typed break for a row's
test('F2 reads an edit that does two things at once: the typed text is laid along the drawn rows, and each break is a row\'s or the user\'s by where it stands', () => {
  const raw = (m, t) => diagramOf(m.views[0]).edits.rename(m, m.views[0], 't', t), rename = (m, t) => raw(m, t).map(c => [c.path, c.value]), rowsOf = m => layout(m, 'v').edges[0].label.split('\n');
  const T2 = 'payment captured by the issuing bank after a manual review of the order by the team', t = tiny({ trigger: T2 }), [r1, r2] = rowsOf(t), set = v => [['props.trigger', v]];
  assert.deepEqual([r1, r2], ['payment captured by the issuing bank after', 'a manual review of the order by the team']);
  // a word changed in one row and Enter pressed in the other: one break typed, one stored
  assert.deepEqual(rename(t, `${r1.replace('payment', 'refund')}\n${r2.replace(' by the team', '\nby the team')}`), set('refund captured by the issuing bank after a manual review of the order\nby the team'));
  assert.deepEqual(rename(t, `${r1.replace(' by the', '\nby the')}\n${r2.replace('team', 'crew')}`), set('payment captured\nby the issuing bank after a manual review of the order by the crew'));
  // a word changed in each row and a line typed after the last one
  assert.deepEqual(rename(t, `${r1.replace('payment', 'refund')}\n${r2.replace('team', 'crew')}\nat once`), set('refund captured by the issuing bank after a manual review of the order by the crew\nat once'));
  assert.deepEqual(rename(t, `${r1}\n${r2}\nnow`), set(T2 + '\nnow'), 'a line typed after the last row: no row starts there');
  // the words on both sides of the rows' break changed: it is read by its place
  assert.deepEqual(rename(t, `${r1.replace('after', 'before')}\n${r2.replace('a manual', 'the manual')}`), set(T2.replace('after a', 'before the')));
  // and Enter pressed among them as well: the first is the rows', the one more is the user's
  assert.deepEqual(rename(t, `${r1.replace('after', 'before')}\nthe\nmanual${r2.slice('a manual'.length)}`), set('payment captured by the issuing bank before the\nmanual review of the order by the team'));
  // a letter and a break the new words share with the old ones ("the r" before the break, "after" before the rows') are chance: two characters hold nothing
  assert.deepEqual(rename(t, `${r1.replace('after', 'befor')}\nthe r\nmanual${r2.slice('a manual'.length)}`), set('payment captured by the issuing bank befor the r\nmanual review of the order by the team'));
  // the two rows joined and Enter pressed a word further on, or two letters further still: the break was moved, and is the user's
  assert.deepEqual(rename(t, `${r1} a\n${r2.slice(2)}`), set('payment captured by the issuing bank after a\nmanual review of the order by the team'));
  assert.deepEqual(rename(t, `${r1} a ma\n${r2.slice(4)}`), set('payment captured by the issuing bank after a ma\nnual review of the order by the team'));
  // Enter pressed two letters before a row's end and the next row's first word changed: the two letters and the break hold
  assert.deepEqual(rename(t, `${r1.replace('after', 'aft\ner')}\n${r2.replace(/^a /, 'one ')}`), set('payment captured by the issuing bank aft\ner one manual review of the order by the team'));
  // a line typed between the rows after a word changed in the first: it stands where that row ended
  assert.deepEqual(rename(t, `${r1.replace('bank', 'bonk')}\nor\n${r2}`), set('payment captured by the issuing bonk after or a manual review of the order by the team'));
  // and with a space, a tab or a carriage return left at that row's end
  for (const gap of [' ', '\t', '\r']) assert.deepEqual(rename(t, `${r1.replace('bank', 'bonk')}${gap}\nor\n${r2}`), set('payment captured by the issuing bonk after or a manual review of the order by the team'), JSON.stringify(gap));
  // a space typed at a row's end is no edit there
  assert.deepEqual(rename(t, `${r1} \n${r2.replace(' by the team', '\nby the team')}`), set('payment captured by the issuing bank after a manual review of the order\nby the team'));
  // a row's last words changed and a line typed after it that shares letters with them ("never", "over"): text of that part
  const h = tiny({ trigger: 'for it review a total no before total factor by buyer over stock', guard: 'payment', effect: 'now file of payment buyer y card goes' }), rh = rowsOf(h);
  assert.deepEqual(rh.slice(1, 3), ['total factor by buyer over stock', '[payment]']);
  assert.deepEqual(rename(h, [rh[0], rh[1].replace('over stock', 'Q hold'), 'never', rh[3]].join('\n')), [['props.trigger', 'for it review a total no before total factor by buyer Q hold never'], ['props.guard', undefined]]);
  // two rows joined and Enter pressed in a third, with as many lines as before
  const guard = 'the order total is over the limit and the shopper has no saved card on file';
  const b = tiny({ trigger: 'payment captured', guard, effect: 'ask for a second factor and wait' }), rb = rowsOf(b);
  assert.equal(rb.length, 4, rb.join('|'));
  assert.deepEqual(rename(b, [`${rb[0]} ${rb[1]}`, rb[2], rb[3].replace(' and wait', '\nand wait')].join('\n')), [['props.effect', 'ask for a second factor\nand wait']]);
  // and where the effect holds a break of its author's: that one stays, and the typed one with it
  const c = tiny({ trigger: 'payment captured', guard, effect: 'ask for a second factor\nand wait for the bank' }), rc = rowsOf(c);
  assert.equal(rc.length, 5, rc.join('|'));
  assert.deepEqual(rename(c, [`${rc[0]} ${rc[1]}`, rc[2], rc[3], rc[4].replace(' for the bank', '\nfor the bank')].join('\n')), [['props.effect', 'ask for a second factor\nand wait\nfor the bank']]);
  // a line typed between two rows with spaces round it is text of the part still
  const a = tiny({ trigger: 'payment captured', guard, effect: 'ask for a second factor' }), ra = rowsOf(a);
  assert.deepEqual(rename(a, `${ra[0]}\n${ra[1]}\nor  \n  ${ra[2]}\n${ra[3]}`), [['props.guard', 'the order total is over the limit and or the shopper has no saved card on file']]);
  // a text over the size a transition reads at is refused as it was, however many lines it has
  assert.match(raw(t, 'ab\n'.repeat(200000)).error, /the text is over 4096 characters/);
});

test('a label the author broke into lines that each fit has those lines for rows: its guard stays on its line, no row is empty or padded, and F2 sets the part edited', () => {
  const rename = (m, t) => diagramOf(m.views[0]).edits.rename(m, m.views[0], 't', t).map(c => [c.path, c.value]);
  // measured as one line the label was taken for wider than 280 px, and "[ok]" put on a row of its own
  const two = label({ trigger: 'line one of the trigger is here\nline two of the trigger is here', guard: 'ok' });
  assert.deepEqual(two.text.split('\n'), ['line one of the trigger is here', 'line two of the trigger is here [ok]']);
  // and so does its effect: nothing is on a row of its own that the author did not put there
  assert.equal(label({ trigger: 'paid', effect: 'log it\nand wait' }).text, 'paid / log it\nand wait');
  // an empty line is no row, and a row is drawn without the white space round it, as in a label wider than a row
  assert.equal(label({ trigger: 'paid\n\nlate' }).text, 'paid\nlate');
  assert.equal(label({ trigger: 'paid \n late', guard: 'x' }).text, 'paid\nlate [x]');
  assert.equal(label({ trigger: 'payment captured by the provider', guard: 'the order total is over\n\nthe limit', effect: 'ask for a second factor' }).text, 'payment captured by the provider\n[the order total is over\nthe limit]\n/ ask for a second factor');
  // F2 on such a label: unchanged it sets nothing, and a word changed sets its part with the author's break kept
  const m = tiny({ trigger: 'paid \n late', guard: 'x' }), drawn = layout(m, 'v').edges[0].label;
  assert.equal(drawn, 'paid\nlate [x]'); assert.deepEqual(rename(m, drawn), []);
  assert.deepEqual(rename(m, 'paid\nlate [y]'), [['props.guard', 'y']]);
  assert.deepEqual(rename(m, 'paid\nlater [x]'), [['props.trigger', 'paid\nlater']]);
  // and on one row: white space round a part is not drawn, so the label unchanged sets nothing and an edit sets its part alone
  const pad = tiny({ trigger: ' \ncount', effect: '>=' });
  assert.equal(layout(pad, 'v').edges[0].label, 'count / >='); assert.deepEqual(rename(pad, 'count / >='), []);
  assert.deepEqual(rename(pad, 'count / >=1'), [['props.effect', '>=1']]);
});

test('a label on rows is said as it was written, with no space where a row broke inside a word (details panel, story)', () => {
  const url = 'https://example.test/orders/' + 'a1b2c3d4e5'.repeat(9), effect = '\u6ce8\u6587\u3092\u78ba\u8a8d\u3057\u3066'.repeat(8);
  const mk = props => ({ schemaVersion: 2, nodes: [{ id: 'i', type: 'uml.Pseudostate', props: { kind: 'initial' } }, { id: 'a', type: 'uml.State', label: 'A' }, { id: 'b', type: 'uml.State', label: 'B' }],
    edges: [{ id: 'e0', type: 'uml.Transition', from: 'i', to: 'a' }, { id: 'e1', type: 'uml.Transition', from: 'a', to: 'b', props }], views: [{ id: 'v', diagram: 'uml.state-machine', nodeIds: ['i', 'a', 'b'] }] });
  for (const [props, word] of [[{ trigger: url }, url], [{ trigger: 't', effect }, effect], [{ trigger: 'the order is paid', guard: 'the stock is reserved and the address is known', effect: 'send the order' }, 'the address is known']]) {
    const m = mk(props), e = layout(m, 'v').edges.find(x => x.id === 'e1');
    assert.ok(e.label.includes('\n'), 'the premise: on rows');
    assert.ok(e.said.includes(word) && !e.said.includes('\n'), e.said);
    assert.ok(diagramOf(m.views[0]).motion.story(m, 'v').steps.some(s => s.caption.includes(word)), word); }
  assert.equal(layout(mk({ trigger: 'go' }), 'v').edges.find(x => x.id === 'e1').said, undefined, 'a label on one row is its own text');
});
