// sysml2.action-flow and sysml2.state-transition, as drawn: a decision's question is whole in a diamond as wide as it needs
// (it was cut to a 54 px diamond: "TTC < ..."), and the start, done, initial and final marks are painted (their discs carried
// the class n-det, which the page's stylesheet gives fill: none, so a start node was an empty ring).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../src/map/typed.js';
import '../src/packs/sysml2.js';
import { layout } from '../src/map/api.js';
import { mapContext } from '../src/map/context.js';
import { SHAPE } from '../src/draw/shapes.js';
import { STYLES } from '../src/canvas/styles.js';

// copies of the two type pages' models
const page = id => JSON.parse(readFileSync(new URL(`./fixtures/${id}.json`, import.meta.url)));
const ACT = SHAPE['sysml2-p4-act'], ST = SHAPE['sysml2-p4-st'];
const rows = s => [...s.matchAll(/<text[^>]*class="c-name"[^>]*>([^<]*)<\/text>/g)].map(m => m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
const decision = label => { const n = { id: 'd', label, actKind: 'decision', aria: label, x: 0, y: 0 }; Object.assign(n, ACT.size(n)); return { n, rows: rows(ACT.draw(n)) }; };
// what the page paints of a circle: nothing when its class is n-det (fill: none) and it has no stroke
const circles = s => [...s.matchAll(/<circle [^>]*>/g)].map(m => m[0]).filter(c => !/class="n-mask"/.test(c)).map(c => ({ r: +/ r="([\d.]+)"/.exec(c)[1], fill: /fill="([^"]*)"/.exec(c)[1], stroke: (/stroke="([^"]*)"/.exec(c) || [])[1],
  painted: !(/class="[^"]*\bn-det\b/.test(c)) ? /fill="(?!none)/.test(c) || !/stroke="none"/.test(c) : !/stroke="none"/.test(c) }));

test('the page gives n-det no fill: a filled mark must not carry it', () => {
  assert.match(STYLES, /svg \.n-det \{ fill: none;/);
});

test('sysml2.action-flow: a decision\'s question is drawn whole, its diamond as wide as it needs; a long one on two rows', () => {
  const m = page('sysml2-action-flow'), g = layout(m, m.views[0].id), d = g.nodes.find(n => n.actKind === 'decision');
  assert.equal(d.label, 'TTC < 1.5s?');
  assert.deepEqual(rows(ACT.draw(d)), ['TTC < 1.5s?'], 'whole, on one row');
  assert.ok(d.w >= 11 * 5.75 + 24 && d.h === 48, `the diamond holds 11 letters of 9.5 px mono: ${d.w} x ${d.h}`);
  assert.doesNotMatch(mapContext(m).buildView(m.views[0].id).markup, /TTC &lt; [^<]*\u2026/, 'not cut in the view');
  // a short one keeps the 54 px diamond
  assert.deepEqual([decision('ok?').n.w, decision('ok?').n.h], [54, 48]);
  // a long one: two rows, each whole, in a taller and wider diamond
  const long = decision('Is the obstacle inside braking range?');
  assert.equal(long.rows.length, 2);
  assert.equal(long.rows.join(' '), 'Is the obstacle inside braking range?');
  assert.equal(long.n.h, 60);
  for (const r of long.rows) assert.ok(r.length * 5.75 + 8 <= long.n.w * (1 - 24 / long.n.h), `"${r}" inside the diamond where it is drawn (${long.n.w} px wide)`);
  // past two rows the second row is cut: the limit, said here
  const over = decision('Is the obstacle closer than the braking distance at the speed the car is doing now?');
  assert.equal(over.rows.length, 2);
  assert.match(over.rows[1], /\u2026$/);
});

test('sysml2.action-flow: the start node is one filled disc, the done node a ring round a painted disc', () => {
  const draw = actKind => circles(ACT.draw({ id: 'a', label: 'a', aria: 'a', actKind, x: 0, y: 0, w: 36, h: 36, tone: 'var(--um-green)' }));
  const start = draw('start'), done = draw('done');
  assert.ok(start.every(c => c.painted), JSON.stringify(start));
  assert.equal(start[0].fill, 'var(--um-green)', 'the start node\'s body is filled');
  assert.equal(done.length, 2);
  assert.ok(done[0].fill === 'var(--um-panel)' && done[0].stroke === 'var(--um-green)', 'a ring');
  assert.ok(done[1].painted && done[1].fill === 'var(--um-green)' && done[1].r < done[0].r, `round a painted disc: ${JSON.stringify(done[1])}`);
});

test('sysml2.state-transition: the initial state is one filled disc, the final a ring round a painted disc, a decision\'s dot painted', () => {
  const draw = stKind => circles(ST.draw({ id: 's', label: 's', aria: 's', stKind, x: 0, y: 0, w: 36, h: 36, tone: 'var(--um-violet)' }));
  const initial = draw('initial'), final = draw('final');
  assert.ok(initial.every(c => c.painted) && initial[0].fill === 'var(--um-violet)', JSON.stringify(initial));
  assert.ok(final[0].fill === 'var(--um-panel)' && final[1].painted && final[1].fill === 'var(--um-violet)', JSON.stringify(final));
  assert.ok(draw('decision').every(c => c.painted));
  // the example's own marks, in the view
  const m = page('sysml2-state-transition'), s = mapContext(m).buildView(m.views[0].id).markup;
  assert.doesNotMatch(s, /<circle[^>]*class="n-det n-accent" fill="var/, 'no filled disc is given fill: none');
});
