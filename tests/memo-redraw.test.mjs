// A view drawn again from its memo. The canvas keeps one memo a view and draws from it on every change that leaves the
// geometry as it was (a theme, a selection, an edit of a colour): the second draw must be the first, for every type. Two
// faults this holds off, both found by drawing each shipped view three times (audit 2026-12-20): four pack views threw on
// the second draw (the memo's repaint put a pack's own word back in a node's k, a kind no colour is kept for), and a data
// schema's tables grew one more circle at each port on every draw (the finisher added to the memo's own nodes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import '../src/map/typed.js';
import { mapContext } from '../src/map/context.js';

// every type's module, as lib/umlimator-all.js holds them
for (const d of ['uml', 'sysml', 'bpmn', 'c4', 'cloud', 'dfd', 'er', 'flowchart', 'mindmap', 'packs'])
  for (const f of readdirSync(new URL(`../src/${d}/`, import.meta.url))) if (f.endsWith('.js')) await import(`../src/${d}/${f}`);

const root = new URL('../', import.meta.url);
const models = dir => readdirSync(new URL(dir, root)).filter(f => f.endsWith('.json') && !f.startsWith('.')).sort()
  .map(f => [dir + f, JSON.parse(readFileSync(new URL(dir + f, root), 'utf8'))]).filter(([, m]) => m && Array.isArray(m.views) && Array.isArray(m.nodes));

test('every view of examples/ and examples/types/ draws the same markup a second and a third time from one memo, and throws on none', () => {
  let n = 0; const bad = [];
  for (const [file, m] of [...models('examples/'), ...models('examples/types/')]) for (const v of m.views) {
    if (!v || typeof v.id !== 'string') continue;
    const memos = {}, out = [];
    for (let k = 0; k < 3; k++) { try { out.push(mapContext(m, { memos }).buildView(v.id).markup); } catch (e) { out.push('throws: ' + e.message); } }
    n++;
    if (out[1] !== out[0] || out[2] !== out[0]) bad.push(`${file}#${v.id} (${v.diagram || 'map'}): ${out.map(s => (s.startsWith('throws') ? s : s.length + ' chars')).join(', ')}`);
  }
  assert.ok(n > 300, `${n} views drawn`);
  assert.deepEqual(bad, []);
});

test('a node keeps the kind the layout gave it when its view is drawn again, whatever word a pack wrote in k', () => {
  const m = JSON.parse(readFileSync(new URL('examples/types/devops-cicd.json', root), 'utf8')), memos = {}, ctx = () => mapContext(m, { memos });
  const kinds = () => ctx().buildGeo(m.root).nodes.map(x => x.k);
  const cold = kinds(), warm = kinds();
  assert.ok(cold.length > 3 && memos[m.root].runs === 1, 'one layout, drawn from twice');
  assert.deepEqual(warm, cold);
});
