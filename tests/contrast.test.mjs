// Contrast of what a diagram is drawn in, by WCAG 2's formula, in the default light and dark themes: text (--um-text, and
// --um-muted for keywords and names of ends) at least 4.5:1 on the stage and on a card, lines and outlines (--um-muted) and a
// label pill's border (--um-dim, src/canvas/styles.js .e-lbg) at least 3:1. The pill's border was --um-border-2: 1.4:1 light,
// 2.1:1 dark, measured on the exported stills of every star type.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STYLES } from '../src/canvas/styles.js';

const css = readFileSync(new URL('../src/canvas/theme.css', import.meta.url), 'utf8');
const block = head => { const i = css.indexOf(head); assert.ok(i >= 0, head); const a = css.indexOf('{', i), b = css.indexOf('\n}', a); return css.slice(a + 1, b); };
const varsOf = (...bodies) => { const v = {}; for (const body of bodies) for (const [, k, x] of body.matchAll(/(--um-[\w-]+)\s*:\s*([^;]+);/g)) v[k] = x.trim();
  const res = (x, d = 0) => { const m = /^var\((--um-[\w-]+)\)$/.exec(x); return m && d < 8 ? res(v[m[1]], d + 1) : x; };
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, res(x)])); };
const LIGHT = varsOf(block(':root, umlimator-map[theme="light"]')), DARK = varsOf(block(':root, umlimator-map[theme="light"]'), block(':root[data-theme="dark"], umlimator-map[theme="dark"]'));
const rgb = h => { const m = /^#([0-9a-f]{6})$/i.exec(h); assert.ok(m, `a hex colour: ${h}`); return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)); };
const lum = h => { const [r, g, b] = rgb(h).map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

test('WCAG\'s formula: black on white is 21:1, a colour on itself 1:1', () => {
  assert.equal(Math.round(ratio('#000000', '#ffffff') * 100) / 100, 21);
  assert.equal(ratio('#59636e', '#59636e'), 1);
});

test('a label pill\'s border is drawn in --um-dim, 3:1 or more on the stage and on the pill, light and dark', () => {
  const rules = [...STYLES.matchAll(/svg \.e-lbg \{([^}]*)\}/g)].map(m => m[1]);
  assert.equal(rules.length, 2, 'the page\'s rule and the element\'s');
  rules.forEach(r => assert.match(r, /stroke: var\(--um-dim\);/));
  for (const [name, T] of [['light', LIGHT], ['dark', DARK]]) for (const bg of ['--um-stage-bg', '--um-panel', '--um-bg-2', '--um-bg'])
    assert.ok(ratio(T['--um-dim'], T[bg]) >= 3, `${name}: --um-dim ${T['--um-dim']} on ${bg} ${T[bg]} is ${ratio(T['--um-dim'], T[bg]).toFixed(2)}:1`);
  // what it was
  assert.ok(ratio(LIGHT['--um-border-2'], LIGHT['--um-stage-bg']) < 3 && ratio(DARK['--um-border-2'], DARK['--um-stage-bg']) < 3, 'the border colour it had is under 3:1');
});

test('text and line colours of a diagram: 4.5:1 for text, 3:1 for lines, on the stage and on a card, light and dark', () => {
  for (const [name, T] of [['light', LIGHT], ['dark', DARK]]) for (const bg of ['--um-stage-bg', '--um-panel', '--um-bg']) {
    for (const fg of ['--um-text', '--um-muted']) assert.ok(ratio(T[fg], T[bg]) >= 4.5, `${name}: ${fg} ${T[fg]} on ${bg} ${T[bg]} is ${ratio(T[fg], T[bg]).toFixed(2)}:1`);
    assert.ok(ratio(T['--um-muted'], T[bg]) >= 3, `${name}: a line on ${bg}`);
  }
});
