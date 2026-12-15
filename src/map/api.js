import { jsonText } from '../core/model.js';
import { boxThroughIssues, leaveIssues, overlapIssues, routeAudit, throughIssues } from '../layout/audit.js';
import { getLayoutEngine, listLayoutEngines, registerLayoutEngine, runLayeredLod, setDefaultLayoutRunner } from '../layout/engine.js';
import { mapContext } from './context.js';
import { kindOf } from './kinds.js';

const edgeRefIds = e => [...new Set((e.all || [e]).map(x => x._id).filter(Boolean))];

function resolveEngineId(model, viewId, options) {
  try {
    const o = options && typeof options === 'object' ? options : null;
    const oEng = o ? (o.engine ?? o.layoutEngine) : null;
    if (typeof oEng === 'string') return oEng;
    if (model && typeof model === 'object') {
      const vs = model.views;
      if (Array.isArray(vs)) {
        for (let i = 0; i < vs.length; i++) {
          const x = vs[i];
          if (x && typeof x === 'object' && x.id === viewId && typeof x.layoutEngine === 'string') return x.layoutEngine;
        }
      }
      if (typeof model.layoutEngine === 'string') return model.layoutEngine;
    }
  } catch { /* hostile Proxy / throwing getter falls through to runCoreLayout/unreadable */ }
  return null;
}

/* a big map view as layout() lays it out: the layered-lod engine from lodEngineThreshold (1,200) cards, when no engine is
   named; null otherwise. render() takes the same geometry, so a big view draws where layout() says (audit B3) */
function lodGeo(ctx, viewId, options = {}) {
  const v = ctx.V[viewId], count = Array.isArray(v.nodeIds) ? v.nodeIds.length : 0;
  const reqRaw = options.engine ?? options.layoutEngine ?? v?.layoutEngine ?? ctx.D?.layoutEngine;
  const requested = typeof reqRaw === 'string' ? reqRaw : null;
  if ((requested && requested !== 'auto') || (v.diagram && v.diagram !== 'map') || count < (options.lodEngineThreshold ?? 1200)) return null;
  // the view's cards as the canvas reads them (their kind as k, their overrides), so the SVG near a big view draws them
  const nodes = v.nodeIds.filter(id => ctx.N[id]).map(id => { const n = ctx.nodeIn(id, viewId); return { ...n, k: kindOf(n.kind, true), sub: n.sub || n.sublabel }; });
  const g = runLayeredLod({ ...ctx.D, nodes }, viewId, options);
  g.edges.forEach(e => { e.ids = edgeRefIds(e); });
  return g;
}

function runCoreLayout(model, viewId, options = {}) {
  const ctx = mapContext(model, {
    measure: options.measure,
    ...(options.grid != null ? { grid: options.grid } : {}),
    ...(options.expand ? { expand: { [viewId]: options.expand } } : {}),
    ...(options.stableFrom ? { base: options.stableFrom } : {}),
  }); // expand: cards unfolded in place (#71); stableFrom: the model before an edit, whose cells the cards it left alone keep (layout-flow.md section 8)
  const v = ctx.V[viewId];
  if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
  const lodThreshold = options.lodThreshold ?? 400;
  const viewNodeCount = Array.isArray(v.nodeIds) ? v.nodeIds.length : 0;
  const big = lodGeo(ctx, viewId, options);
  if (big) return big;
  ctx.planOf(viewId);
  const g = ctx.buildGeo(viewId, undefined, options.repair, false, options);
  if (!options.expand && !(Number(options.grid) > 0) && options.repair !== false && typeof ctx.memoBase === 'function') {
    ctx.memoBase(model, viewId, g);
  }
  g.edges.forEach(e => { e.ids = edgeRefIds(e); });
  if (options.expand) g.unfolded = ctx.unfolded[viewId] || [];
  if (viewNodeCount >= lodThreshold && !g.lodHint) {
    g.lodHint = { mode: 'lod', totalNodes: viewNodeCount };
  }
  return g;
}

setDefaultLayoutRunner(runCoreLayout);

/* layout(model, viewId): one view's geometry, as the canvas draws it. No DOM. */
export function layout(model, viewId, options = {}) {
  const req = resolveEngineId(model, viewId, options);
  if (req && req !== 'auto' && req !== 'fast-ortho' && req !== 'worker' && req !== 'elk-wasm') {
    const eng = getLayoutEngine(req);
    if (!eng) throw new Error(`umlimator: unknown layout engine ${jsonText(req)}`);
    if (typeof eng.layout === 'function') {
      const g = eng.layout(model, viewId, options);
      if (g && Array.isArray(g.edges)) g.edges.forEach(e => { if (!Array.isArray(e.ids)) e.ids = edgeRefIds(e); });
      return g;
    }
  }
  return runCoreLayout(model, viewId, options);
}

/* layoutAsync(model, viewId, options): async engine execution (`worker`, `elk-wasm`, `layered-lod`, `force-webgl`, or `fast-ortho`). */
async function layoutAsync(model, viewId, options = {}) {
  const req = resolveEngineId(model, viewId, options) || 'worker';
  const eng = req === 'auto' ? getLayoutEngine('fast-ortho') : getLayoutEngine(req);
  if (!eng) throw new Error(`umlimator: unknown layout engine ${jsonText(req)}`);
  const g = typeof eng.layoutAsync === 'function'
    ? await eng.layoutAsync(model, viewId, options)
    : eng.layout(model, viewId, options);
  if (g && Array.isArray(g.edges)) g.edges.forEach(e => { if (!Array.isArray(e.ids)) e.ids = edgeRefIds(e); });
  return g;
}

/** The layout check's geometry for one view, without a browser: overlapping cards, crossing or shared lines, detours,
 *  lines round their own ends, against reading order or through a card, labels on lines or off their own, boxes and lanes. The page's check
 *  (`umlimator.py check`) adds what it measures in the DOM: text that overflows its card or touches its mark, titles
 *  that overflow, edge labels on cards or on each other. Each issue names the cards and lines it is about. options.throughBoxes:
 *  also a typed view's line through a box that holds neither of its ends (audit 71), on the views whose type runs the box pass */
export function check(model, viewId, options = {}) {
  const g = layout(model, viewId, options), where = `view ${viewId}`, about = [], lines = new Set([...g.edges, ...(g.notDrawn || [])]), boxes = new Set(g.families || []);
  const ref = x => lines.has(x) ? { type: 'edge', ids: x.ids, view: viewId } : boxes.has(x) ? { type: 'container', id: x.id, view: viewId } : { type: 'node', id: x.id, view: viewId };
  return [...overlapIssues(g, where, about), ...routeAudit(g, where, null, about), ...throughIssues(g, where, about), ...(options.throughBoxes ? boxThroughIssues(g, where, about) : []), ...leaveIssues(g, where, about)]
    .map((message, i) => ({ message, targets: about[i].filter(Boolean).map(ref) }));
}

export { edgeRefIds, lodGeo, layoutAsync, registerLayoutEngine, getLayoutEngine, listLayoutEngines };
