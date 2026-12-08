import { idTable } from '../core/registry.js';
import { WIRE_KINDS, arrOf, endsIn, picks } from './validate.js';

/* a lens (#94): what it lights on a view, as a layer of marks. Without `line`, the cards its pick picks and the lines
   between two of them; with `line` (line kinds), the lines of those kinds between two cards the rest of it picks, and the
   cards at their ends. The rest dims. With color 'owner', each lit card is ringed in its owner's tone, the same on every
   view (owners in name order); `owners`: the view's lit owners and their tones, for a legend. */
const OWNER_TONES = ['cyan', 'violet', 'green', 'amber', 'fuchsia', 'orange', 'rose', 'slate'];
function lensOf(ctx, vid, lens) {
  const v = ctx.V[vid], s = lens.pick && typeof lens.pick === 'object' && !Array.isArray(lens.pick) ? lens.pick : {}, { end } = endsIn(ctx, v), ok = id => picks(s, end(id));
  const kinds = s.line == null ? null : [s.line].flat(), cards = arrOf(v.nodeIds).filter(id => ctx.N[id]), all = ctx.viewEdges(v);
  const lines = all.filter(e => (!kinds || kinds.includes(WIRE_KINDS.includes(e.kind) ? e.kind : 'calls')) && ok(e.from) && ok(e.to));
  const lit = new Set(kinds ? lines.flatMap(e => [e.from, e.to]) : cards.filter(ok));
  // ponytail: eight tones, so the ninth owner shares the first's; a host that needs more rings cards itself with overlay()
  const toneByOwner = new Map();
  if (lens.color === 'owner') {
    const seen = new Set();
    for (const n of ctx.nodes) if (n && typeof n.owner === 'string') seen.add(n.owner);
    for (const w of ctx.views) if (w.nodeOverrides) for (const n of Object.values(w.nodeOverrides)) if (n && typeof n.owner === 'string') seen.add(n.owner);
    const names = [...seen].sort();
    for (let i = 0; i < names.length; i++) toneByOwner.set(names[i], OWNER_TONES[i % OWNER_TONES.length]);
  }
  const litOwners = new Set(), entries = [];
  for (const id of cards) {
    if (!lit.has(id)) continue;
    const owner = end(id).owner, t = owner !== undefined ? toneByOwner.get(owner) : undefined;
    if (t) { entries.push([id, { tone: t }]); litOwners.add(owner); }
    else entries.push([id, {}]);
  }
  const nodes = idTable(Object.fromEntries(entries));
  const owners = [...litOwners].sort().map(o => [o, toneByOwner.get(o)]);
  const dim = Object.keys(nodes).length < cards.length || lines.length < all.length; // a lens that lights everything leaves the selection its own dimming
  return { layer: { nodes, edges: idTable(Object.fromEntries(lines.map(e => [e._id, {}]))), dim }, owners };
}

export { lensOf };
