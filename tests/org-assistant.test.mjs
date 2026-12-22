// org.chart: an assistant's card carries an ASST tag in its top right corner. The card was sized for its texts alone and the
// tag's room then taken from both: the type's own example drew "Samira ..." and "Chief of..." for Samira Patel, Chief of
// Staff. The card is wide enough for the name beside the tag, and the title, a row below the tag, has the whole width.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../src/map/typed.js';
import '../src/packs/org.js';
import { layout } from '../src/map/api.js';
import { SHAPE } from '../src/draw/shapes.js';
import { textW } from '../src/core/text.js';

// a copy of the type page's model
const EX = JSON.parse(readFileSync(new URL('./fixtures/org-chart.json', import.meta.url)));
const texts = s => Object.fromEntries([...s.matchAll(/<text[^>]*class="(n-label|n-sub)"[^>]*>([^<]*)<\/text>/g)].map(m => [m[1], m[2]]));
const tagX = s => Number(/<rect x="([\d.]+)"[^>]*stroke="var\(--um-amber\)"\/><text[^>]*>ASST</.exec(s)?.[1]);
const one = (label, title, assistant) => { const m = { schemaVersion: 2, nodes: [{ id: 'p', type: 'org.Person', label, props: { title, assistant } }], edges: [], views: [{ id: 'v', diagram: 'org.chart', nodeIds: ['p'] }] };
  const n = layout(m, 'v').byId.p; return { n, s: SHAPE['org-card'].draw(n) }; };

test('org.chart: an assistant\'s name and title are whole on the example, the name clear of the ASST tag', () => {
  const g = layout(EX, EX.views[0].id), n = g.byId.ea, s = SHAPE['org-card'].draw(n), t = texts(s);
  assert.equal(n.assistant, true, 'the premise: the example has an assistant');
  assert.deepEqual(t, { 'n-label': 'Samira Patel', 'n-sub': 'Chief of Staff' });
  assert.ok(n.x + 42 + textW('Samira Patel', 12.5) <= tagX(s) - 4 + 1e-6, 'the name ends before the tag');
  // no card of the example is cut
  for (const c of g.nodes.filter(c => c.shape === 'org-card')) assert.doesNotMatch(SHAPE['org-card'].draw(c), /\u2026/, c.id);
});

test('org.chart: the tag takes room from the name alone; a card with no tag is as wide as before', () => {
  // a title wider than the name: the card is as wide as the title asks, and the tag takes nothing from it
  const a = one('Bo Li', 'Assistant to the board', true), plain = one('Bo Li', 'Assistant to the board', false);
  assert.deepEqual(texts(a.s), { 'n-label': 'Bo Li', 'n-sub': 'Assistant to the board' });
  assert.equal(a.n.w, plain.n.w, 'the title sets both widths');
  assert.ok(textW('Assistant to the board', 10.5) > textW('Bo Li', 12.5) + 34 && a.n.w < 244, 'the premise: the title is the wider, and under the card\'s most');
  // a name wider than the title: the tag's 34 px are added, to the card's most (244 px)
  const b = one('Alexandra Montgomery', 'Clerk', true), c = one('Alexandra Montgomery', 'Clerk', false);
  assert.equal(b.n.w, c.n.w + 34);
  assert.equal(texts(b.s)['n-label'], 'Alexandra Montgomery');
  assert.ok(b.n.x + 42 + textW('Alexandra Montgomery', 12.5) <= tagX(b.s) - 4 + 1e-6);
  assert.ok(one('A name far too long for any card of this chart to hold', 'Clerk', true).n.w === 244, 'the widest card is 244 px, tag or no tag');
});
