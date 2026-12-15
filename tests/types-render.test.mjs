// Every registered diagram type draws its example (examples/types/<type>.json, each view of that type): it lays out and draws
// with no error, every node the view lists is drawn (a card, a box, or a band of the type's own layer, found by its label), no two nodes overlap, and it draws notation, a shape no plain map draws
// that is not a plain rectangle (tools/type-report.mjs, notation()). GENERIC is the public record of the types that draw
// none: plain rectangles and text only. A type leaves it when it draws its notation; the test says when one does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { typeIds, exampleOf, renderView, notation } from '../tools/type-report.mjs';
import { overlapIssues } from '../src/layout/audit.js';
import { esc } from '../src/core/text.js';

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
