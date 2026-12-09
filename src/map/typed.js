import { isTypedModel } from '../core/model.js';
import { diagramOf, registerDiagramType } from '../core/registry.js';
import { warn } from '../core/warn.js';

/* The map: today's notation, and the default diagram type. A view of a version-1 model, or a version-2 view with no
   `diagram`, is a map and takes exactly today's code path. */
const MAP_MOTION = (() => {
  const clamp = v => Math.max(0, Math.min(1, Number(v) || 0));
  const segLen = pts => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; };
  const ptAt = (pts, d) => {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], s = Math.hypot(dx, dy);
      if (acc + s >= d && s > 0) { const k = (d - acc) / s; return [pts[i - 1][0] + dx * k, pts[i - 1][1] + dy * k]; }
      acc += s;
    }
    return pts[pts.length - 1];
  };
  return {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || (opts && (opts.still || opts.seekMode))) return [];
      const spd = Math.max(0.25, Math.min(4, Number(opts && opts.speed) || 1));
      const anims = [];
      const nodes = [...svg.querySelectorAll('.node')].slice(0, 32);
      nodes.forEach((el, i) => {
        if (typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(
            [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
            { duration: Math.max(1, Math.round(280 / spd)), delay: Math.round((i * 22) / spd), fill: 'backwards', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          ));
        } catch {}
      });
      return anims;
    },
    ambient(svg, _geo, opts) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || (opts && opts.still)) return { stop() {} };
      const spd = Math.max(0.25, Math.min(4, Number(opts && opts.speed) || 1));
      const anims = [];
      const targets = [...svg.querySelectorAll('.node.main-step .n-sigil, .node .n-accent')].slice(0, 24);
      targets.forEach((el, i) => {
        if (typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(
            [{ opacity: 1 }, { opacity: 0.62 }, { opacity: 1 }],
            { duration: Math.max(600, Math.round(2400 / spd)), delay: (i % 6) * 180, iterations: Infinity, easing: 'ease-in-out' },
          ));
        } catch {}
      });
      return { stop() { anims.forEach(a => { try { a.cancel(); } catch {} }); } };
    },
    interact(svg, _geo, targetId, active) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || targetId == null) return;
      const tid = String(targetId);
      svg.querySelectorAll('.node').forEach(el => {
        if (/** @type {SVGElement} */ (el).dataset?.id === tid) el.classList.toggle('um-wave', !!active);
      });
      svg.querySelectorAll('.edge-g').forEach(el => {
        const d = /** @type {SVGElement} */ (el).dataset;
        if (d && (d.from === tid || d.to === tid)) el.classList.toggle('um-trace-hot', !!active);
      });
    },
    scrub(svg, geo, t) {
      if (!svg || typeof svg.querySelectorAll !== 'function') return;
      const u = clamp(t), g = geo || {}, edges = Array.isArray(g.edges) ? g.edges : [];
      svg.querySelectorAll('.flow-packets .tour-packet').forEach((dot, idx) => {
        const ei = Number(/** @type {SVGElement} */ (dot).dataset?.i), ge = edges[ei];
        if (!ge || !Array.isArray(ge.pts) || ge.pts.length < 2) return;
        const l = segLen(ge.pts), phase = (u * 2 + (idx % 6) * 0.17) % 1;
        const [px, py] = ptAt(ge.pts, l * phase);
        dot.setAttribute('cx', String(px));
        dot.setAttribute('cy', String(py));
      });
      const nodes = [...svg.querySelectorAll('.node')];
      if (u >= 0.999) {
        nodes.forEach(el => { if ('style' in el) { const st = /** @type {SVGElement} */ (el).style; st.opacity = ''; st.transform = ''; } });
        svg.querySelectorAll('.um-wave, .um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
        svg.querySelectorAll('.um-token-layer, .um-playhead-layer').forEach(el => { el.innerHTML = ''; if (typeof el.remove === 'function') el.remove(); });
        return;
      }
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, idx) => {
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = idx < cut ? '1' : '0.55';
      });
    },
  };
})();
const MAP = registerDiagramType('map', { title: 'architecture map', motion: MAP_MOTION });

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
