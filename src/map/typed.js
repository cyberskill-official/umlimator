import { isTypedModel } from '../core/model.js';
import { diagramOf, registerDiagramType } from '../core/registry.js';
import { warn } from '../core/warn.js';

/* The map: today's notation, and the default diagram type. A view of a version-1 model, or a version-2 view with no
   `diagram`, is a map and takes exactly today's code path. */
const MAP = registerDiagramType('map', { title: 'architecture map' });

/* A typed view whose diagram this release does not draw becomes a plain map view of its nodes, so it still shows what
   it holds (risks.md M13): its nodes as cards, and its typed lines between them, a line that ends on a member drawn to
   the node that owns it. Fragments, timelines and `present` are not drawn. Works on the copy of the model that
   mapContext makes; a version-1 model, or one whose typed views are all of known types, is left as it is. */
function plainViews(D) {
  const views = Array.isArray(D.views) ? D.views.filter(v => v && typeof v === 'object') : [];
  if (!isTypedModel(D) || !views.some(v => v.diagram != null && !diagramOf(v))) return;
  const isRec = x => x && typeof x === 'object' && !Array.isArray(x);
  const ownerOf = new Map(), own = (x, top, out = ownerOf) => { // a stack: members thousands deep (audit 62)
    for (const s = [x], seen = new Set([x]); s.length;) { const y = s.pop(); for (const m of Array.isArray(y.members) ? y.members : []) if (isRec(m) && typeof m.id === 'string' && m.id && !seen.has(m)) { seen.add(m); out.set(m.id, top); s.push(m); } } };
  (Array.isArray(D.nodes) ? D.nodes : []).forEach(n => { if (isRec(n) && typeof n.id === 'string' && n.id) own(n, n.id); });
  // the view's own copies of its lines, so a map view of the same model sees the model's lines as they are
  const byId = new Map();
  for (const e of Array.isArray(D.edges) ? D.edges : []) if (isRec(e) && typeof e.id === 'string' && !byId.has(e.id)) byId.set(e.id, e);
  const toNodes = (e, vOwn) => { const x = typeof e === 'string' ? byId.get(e) : e; if (!isRec(x)) return e;
    const y = { ...x }; ['from', 'to'].forEach(k => { const o = (vOwn && vOwn.get(y[k])) ?? ownerOf.get(y[k]); if (o != null) y[k] = o; }); return y; };
  views.forEach(v => { if (v.diagram == null || diagramOf(v)) return;
    warn(`view "${v.id}": diagram "${v.diagram}" is not drawn by this release; its nodes are drawn as plain cards`);
    let vOwn = null;
    if (Array.isArray(v.nodes) && v.nodes.length) {
      vOwn = new Map();
      v.nodes.forEach(n => { if (isRec(n) && typeof n.id === 'string' && n.id) own(n, n.id, vOwn); });
      if (!vOwn.size) vOwn = null;
    }
    v.edges = (Array.isArray(v.edges) ? v.edges : Array.isArray(D.edges) ? D.edges : []).map(e => toNodes(e, vOwn));
    delete v.diagram; });
}

export { plainViews };
