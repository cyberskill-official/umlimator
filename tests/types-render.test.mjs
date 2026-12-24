// Every registered diagram type draws its example (examples/types/<type>.json, each view of that type): it lays out and draws
// with no error, every node the view lists is drawn (a card, a box, or a band of the type's own layer, found by its label), no two nodes overlap, and it draws notation, a shape no plain map draws
// that is not a plain rectangle (tools/type-report.mjs, notation()). GENERIC is the public record of the types that draw
// none: plain rectangles and text only. A type leaves it when it draws its notation; the test says when one does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { typeIds, exampleOf, renderView, notation } from '../tools/type-report.mjs';
import { overlapIssues } from '../src/layout/audit.js';
import { esc } from '../src/core/text.js';
import { STYLES } from '../src/canvas/styles.js';
import { readdirSync, readFileSync } from 'node:fs';
import '../src/map/typed.js';
import { mapContext } from '../src/map/context.js';

const GENERIC = {
  'chart.marimekko': 'its tiles are rectangles sized by share, with no other mark',
  'chart.unit-grid': 'its units are squares in a grid, with no other mark',
  'data.query-plan': 'operator cards with rows, cost and a bar, all rectangles',
};

test('every registered diagram type draws its example: no error, every listed node, no overlap, its notation unless GENERIC lists it', async () => {
  const bad = [], ids = typeIds();
  assert.ok(ids.length >= 187, `only ${ids.length} type ids in the schema`);
  for (const id of ids) {
    const ex = exampleOf(id);
    if (!ex || !ex.views.length) { bad.push(`${id}: no view of this type in its example`); continue; }
    let marks = 0;
    for (const view of ex.views) {
      let r;
      try { r = await renderView(ex.model, view); } catch (e) { bad.push(`${id} ${view.id}: threw ${e && e.message}`); continue; }
      const listed = [...(view.nodeIds || []), ...(view.nodes || []).map(n => n && n.id)].filter(Boolean);
      // drawn as a card or a box (by id), or as a band the type's own layer draws (a lane, a theme, a release): by its label
      const byId = new Map([...ex.model.nodes, ...(view.nodes || [])].filter(Boolean).map(n => [n.id, n]));
      const missing = listed.filter(n => !r.svg.includes(`data-id="${n}"`) && !r.svg.includes(`data-family="${n}"`)
        && !(byId.get(n)?.label && r.svg.includes(`>${esc(byId.get(n).label)}<`)));
      if (missing.length) bad.push(`${id} ${view.id}: nodes not drawn: ${missing.join(', ')}`);
      const overlaps = overlapIssues(r.g, id);
      if (overlaps.length) bad.push(`${id} ${view.id}: ${overlaps.join('; ')}`);
      marks += notation(r.svg).marks.length;
    }
    if (GENERIC[id] && marks) bad.push(`${id} draws notation now: take it off GENERIC`);
    if (!GENERIC[id] && !marks) bad.push(`${id}: draws plain rectangles only (no shape a plain map lacks): draw its notation, or list it in GENERIC with why`);
  }
  for (const id of Object.keys(GENERIC)) if (!ids.includes(id)) bad.push(`GENERIC names ${id}, which is not a registered type`);
  assert.deepEqual(bad, []);
});

// A mark the page does not show. The page's style gives every detail mark (class n-det) fill: none (src/canvas/styles.js), so
// one drawn with a fill and no stroke is seen in an export without the style and not in the page: a wireframe's primary
// button, a gauge's bar, a final state's disc were drawn so. So was one whose only stroke is a halo in the panel's or the
// stage's colour round a coloured fill. A detail mark has a stroke of its own or of a group round it;
// a filled mark does not carry n-det; a shape's own outline as its accent (n-own, shapes.js accentRing) is unpainted at
// rest on purpose. hiddenMarks(svg): the leaves that break this, as "<tag class fill>"
function hiddenMarks(svg) {
  const at = (t, k) => { const m = new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(t); return m ? m[1] : null; }, none = v => v == null || v === 'none' || v === 'transparent';
  const ground = v => /^var\(--um-(panel|stage-bg)\)$/.test(v || ''), halo = (stroke, fill) => ground(stroke) && !none(fill) && !ground(fill);
  const out = [], up = [];
  for (const [, close, tag, a, self] of svg.matchAll(/<(\/?)([a-zA-Z]+)\b([^>]*?)(\/?)>/g)) {
    if (close) { up.pop(); continue; }
    const over = up[up.length - 1] || {}, stroke = at(a, 'stroke') ?? over.stroke, so = at(a, 'stroke-opacity') ?? over.so, cls = (at(a, 'class') || '').split(/\s+/);
    if (['path', 'circle', 'rect', 'ellipse', 'polygon', 'polyline', 'line', 'text'].includes(tag) && cls.includes('n-det') && !cls.includes('n-own')
      && !/fill\s*:/.test(at(a, 'style') || '') && (none(stroke) || so === '0' || halo(stroke, at(a, 'fill')))) out.push(`<${tag} class="${cls.join(' ')}" fill="${at(a, 'fill')}">`);
    if (!self) up.push({ stroke, so });
  }
  return out;
}

test('no type draws a mark the page style hides: a detail mark (n-det) has a stroke, a filled mark is not a detail mark', async () => {
  // the premise: the page hollows every detail mark, and the rule below sees such a mark and no other
  assert.match(STYLES, /svg \.n-det \{ fill: none;/);
  assert.deepEqual(hiddenMarks('<svg><g><circle r="2" class="n-det n-accent" fill="red" stroke="none"/><rect class="n-det" fill="red"/>'
    + '<circle class="n-det" fill="red" stroke="var(--um-panel)"/></g></svg>'), ['<circle class="n-det n-accent" fill="red">', '<rect class="n-det" fill="red">', '<circle class="n-det" fill="red">']);
  assert.deepEqual(hiddenMarks('<svg><circle class="n-accent" fill="red"/><path class="n-det" fill="none" stroke="red"/><g stroke="red"><path class="n-det"/></g><circle class="n-det" fill="var(--um-stage-bg)" stroke="red"/>'
    + '<path class="n-det n-accent n-own" fill="transparent" stroke="red" stroke-opacity="0"/></svg>'), []);
  const bad = [];
  for (const id of typeIds()) { const ex = exampleOf(id); if (!ex) continue;
    for (const view of ex.views) { const h = hiddenMarks((await renderView(ex.model, view)).svg);
      if (h.length) bad.push(`${id} ${view.id}: ${h.length} hidden, the first ${h[0]}`); } }
  assert.deepEqual(bad, []);
});

test('no shared primitive draws a detail mark the page style hides: each one\'s detail, with its options at rest and with a tail', async () => {
  const { PRIMITIVES } = await import('../src/typed/draw.js');
  const n = { x: 0, y: 0, w: 120, h: 64 }, bad = [];
  assert.ok(Object.keys(PRIMITIVES).length >= 10, `${Object.keys(PRIMITIVES).length} primitives`);
  for (const [name, make] of Object.entries(PRIMITIVES)) for (const opts of [{}, { tail: 12 }]) { const p = make(opts);
    if (typeof p.det !== 'function') continue;
    for (const stroke of [undefined, 'var(--um-cyan)']) { const h = hiddenMarks(`<svg>${p.det(n, stroke) || ''}</svg>`); if (h.length) bad.push(`${name}: ${h[0]}`); } }
  assert.deepEqual([...new Set(bad)], []);
});

// A view drawn again from its memo. The canvas keeps one memo a view and draws from it on every change that leaves the
// geometry as it was (a theme, a selection, an edit of a colour): the second draw must be the first, for every type. Two
// faults this holds off, both found by drawing each example three times (audit 2026-12-20): four pack views threw on the
// second draw (the memo's repaint put a pack's own word back in a node's k, a kind no colour is kept for), and a data
// schema's tables grew one more circle at each port on every draw (the finisher added to the memo's own nodes).
// From src/, with every type's module loaded as lib/umlimator-all.js holds them: mapContext takes the memos
test('every type\'s example draws the same markup a second and a third time from one memo, and throws on none', async () => {
  for (const d of ['uml', 'sysml', 'bpmn', 'c4', 'cloud', 'dfd', 'er', 'flowchart', 'mindmap', 'packs'])
    for (const f of readdirSync(new URL(`../src/${d}/`, import.meta.url))) if (f.endsWith('.js')) await import(`../src/${d}/${f}`);
  let n = 0, shipped = 0; const bad = [], kinds = [];
  const thrice = (model, view, name) => { const memos = {}, out = [], ks = [];
    for (let k = 0; k < 3; k++) { try { const c = mapContext(model, { memos }); out.push(c.buildView(view.id).markup); ks.push(JSON.stringify(c.buildGeo(view.id).nodes.map(x => x.k))); } catch (e) { out.push('throws: ' + e.message); } }
    if (out[1] !== out[0] || out[2] !== out[0]) bad.push(`${name} ${view.id}: ${out.map(s => (s.startsWith('throws') ? s : s.length + ' chars')).join(', ')}`);
    // a node keeps the kind the layout gave it, whatever word a pack wrote in k
    if (new Set(ks).size > 1) kinds.push(`${name} ${view.id}`); };
  for (const id of typeIds()) { const ex = exampleOf(id); if (!ex) continue;
    for (const view of ex.views) { thrice(ex.model, view, id); n++; } }
  assert.ok(n >= 187, `${n} views drawn`);
  // and every view the examples ship, whatever its type: the map views of the showcase models, and the views of another
  // type that a type's example file holds beside its own
  for (const dir of ['../examples/', '../examples/types/'])
    for (const f of readdirSync(new URL(dir, import.meta.url)).filter(f => f.endsWith('.json') && !f.startsWith('.')).sort()) {
      const m = JSON.parse(readFileSync(new URL(dir + f, import.meta.url), 'utf8'));
      if (!m || !Array.isArray(m.views) || !Array.isArray(m.nodes)) continue;
      for (const view of m.views) if (view && typeof view.id === 'string') { thrice(m, view, dir.slice(3) + f); shipped++; } }
  assert.ok(shipped > 300, `${shipped} shipped views drawn`);
  assert.deepEqual(bad, []);
  assert.deepEqual(kinds, [], 'a node\'s kind changed between draws from one memo');
});
