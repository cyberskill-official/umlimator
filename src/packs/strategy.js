import { registerDiagramType, idTable, kindWord, countOf } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { PRIMITIVES, drawPackGlyph, minOf, maxOf, placeEdgeLabel, resolveOverlaps } from '../typed/draw.js';

/* ---------- Strategy & Product Pack (umlimator/strategy) ----------
   Ten semantic diagram types (+ 1 backward-compatible alias):
   - strat.wardley (Value Chain Y-axis vs Evolution X-axis + Movement Arrows)
   - strat.quadrant (2x2 Matrix / BCG / McKinsey Quadrant)
   - strat.radar (Multi-axis Radar / Spider Chart)
   - strat.polar (Polar / Radial Lollipop Chart)
   - strat.journey (User Journey + Emotion Curve + Pain Points)
   - strat.story-map (Backbone + Release Cut Lines)
   - strat.causal-loop (Causal Loop / Flywheel Diagram)
   - strat.venn (Venn Set Intersection Diagram)
   - strat.pyramid (Tiered Pyramid Diagram)
   - strat.funnel (Conversion Funnel Diagram)
   - strat.loop-venn-pyramid (Backward-compatible alias dispatching by view.mode)
   Zero literal colors; all styling uses --um-* CSS custom properties. */

const S_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const S_ARR = x => (Array.isArray(x) ? x : []);
const S_HAS = x => x != null && String(x).trim() !== '';
const S_P = x => (S_OBJ(x && x.props) ? x.props : {});
const S_NUM = (x, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const S_CLAMP = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sName = elName;
const sPlural = (k, w) => countOf(k, w);
const sNKind = n => (n && n.type ? kindWord(n.type) : 'Element');
const sEKind = e => (e && e.type ? kindWord(e.type) : 'Line');
const sEAria = (e, sL, tL) => {
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${sEKind(e)}${lbl} from ${sL} to ${tL}`;
};

const PALETTE = [
  'var(--um-chart-1, var(--um-cyan))',
  'var(--um-chart-2, var(--um-green))',
  'var(--um-chart-3, var(--um-violet))',
  'var(--um-chart-4, var(--um-amber))',
  'var(--um-chart-5, var(--um-rose))',
  'var(--um-chart-6, var(--um-orange))',
];

const sTone = (t, i = 0) => {
  if (typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)) return `var(--um-${t})`;
  return PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length];
};

const sLegend = (name, says, svg) =>
  `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const sGrid = (model, view) => {
  const vg = S_OBJ(view) && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = S_OBJ(model) && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};
const sSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
const sSnapBox = (b, g) => {
  if (!g) return b;
  return {
    ...b,
    x: sSnap(b.x, g),
    y: sSnap(b.y, g),
    w: Math.max(g, sSnap(b.w, g)),
    h: Math.max(g, sSnap(b.h, g)),
  };
};
const sSnapGeo = (geo, g) => {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => sSnapBox(n, g));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = geo.edges.map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    pts: (e.pts || []).map(([px, py]) => [sSnap(px, g), sSnap(py, g)]),
    ...(e.lbl ? { lbl: sSnapBox(e.lbl, g) } : {}),
  }));
  const families = (geo.families || []).map(f => sSnapBox(f, g));
  const bounds = sSnapBox(geo.bounds, g);
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: sSnap(n.x + n.w / 2, g), y: sSnap(n.y + n.h / 2, g) }));
  return { ...geo, nodes, edges, families, byId, bounds, slots };
};

const stratM_clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const stratM_sty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const stratM_waapi = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function stratM_enter(svg, opts, duration = 440) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.node,.family').forEach((el, i) => {
    const a = stratM_waapi(el, [{ opacity: 0, transform: 'scale(0.95)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 26, 360), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function stratM_focusInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
      el.classList.remove('um-wave');
      stratM_sty(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    stratM_sty(el, 'opacity', nbrs.has(id) ? '1' : '0.35');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    stratM_sty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}
function stratM_along(pts, u) {
  if (!pts || !pts.length) return null;
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
    segs.push(l); total += l;
  }
  if (!total) return pts[0];
  let d = stratM_clamp01(u) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = segs[i] > 0 ? d / segs[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    }
    d -= segs[i];
  }
  return pts[pts.length - 1];
}
function stratM_loopAmbient(svg, geo, opts) {
  if (!svg || (opts && opts.still)) return [];
  const anims = [];
  const d = geo && geo.lvp;
  const isBal = Boolean(d && d.loopBadge && d.loopBadge.includes('B'));
  const speed = Math.max(0.25, ((opts && opts.speed) || 1) * (isBal ? 0.72 : 1.25));
  const dur = Math.round(3200 / speed);
  svg.querySelectorAll('.flywheel-ring ellipse').forEach(el => {
    const a = stratM_waapi(el, [{ strokeDashoffset: '40' }, { strokeDashoffset: '0' }], { duration: dur, iterations: Infinity });
    if (a) anims.push(a);
  });
  svg.querySelectorAll('.loop-marks circle').forEach((el, i) => {
    const a = stratM_waapi(el, [{ opacity: 0.55 }, { opacity: 1 }, { opacity: 0.55 }], { duration: Math.round(dur * 0.65), delay: i * 180, iterations: Infinity });
    if (a) anims.push(a);
  });
  return anims;
}
function stratM_loopScrub(svg, geo, t) {
  if (!svg) return;
  const u = stratM_clamp01(t), reset = u >= 0.999;
  const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
  const d = geo && geo.lvp;
  const isBal = Boolean(d && d.loopBadge && d.loopBadge.includes('B'));
  const turns = isBal ? 0.85 : 1.25;
  const edgeByIdx = new Map(edges.map((e, i) => [String(i), e]));
  svg.querySelectorAll('.flywheel-ring ellipse').forEach(el => {
    stratM_sty(el, 'strokeDashoffset', reset ? '' : String(r2((1 - u) * 60 * turns)));
  });
  svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
    const p = i / Math.max(1, nodes.length);
    const f = reset ? 1 : stratM_clamp01((u - p * 0.45) / 0.35);
    stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.28 + 0.72 * f)));
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const p = i / Math.max(1, edges.length);
    const f = reset ? 1 : stratM_clamp01((u - p * 0.45) / 0.35);
    stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
  });
  svg.querySelectorAll('.flow-packets .tour-packet').forEach((pkt, pi) => {
    const idx = pkt.getAttribute('data-i');
    const e = idx != null ? edgeByIdx.get(idx) : edges[pi];
    const pts = e && (e.pts || (e.p1 && e.p2 ? [e.p1, e.p2] : null));
    if (reset || u <= 0.001 || !pts) {
      stratM_sty(pkt, 'opacity', '');
      pkt.removeAttribute('transform');
      return;
    }
    const phase = stratM_clamp01((u * turns - (pi % Math.max(1, edges.length)) * 0.1) % 1);
    const pt = stratM_along(pts, phase);
    if (pt) {
      pkt.setAttribute('transform', `translate(${r2(pt[0])} ${r2(pt[1])})`);
      stratM_sty(pkt, 'opacity', String(r2(Math.sin(phase * Math.PI) * 0.85 + 0.15)));
    }
  });
}
function stratM_loopInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
      el.classList.remove('um-wave');
      stratM_sty(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const reach = new Set([targetId]);
  let grew = true;
  while (grew) {
    grew = false;
    edges.forEach(e => {
      if (reach.has(e.from) && !reach.has(e.to)) { reach.add(e.to); grew = true; }
    });
  }
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    stratM_sty(el, 'opacity', reach.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    const hit = Boolean(e && reach.has(e.from) && reach.has(e.to));
    el.classList.toggle('um-wave', hit);
    stratM_sty(el, 'opacity', hit ? '1' : '0.2');
  });
}
function stratM_vennScrub(svg, geo, t) {
  if (!svg) return;
  const u = stratM_clamp01(t), reset = u >= 0.999;
  const d = geo && geo.lvp, cx = (d && d.cx) || 300, cy = (d && d.cy) || 210;
  svg.querySelectorAll('.venn-sets circle').forEach(el => {
    if (reset) { stratM_sty(el, 'opacity', ''); stratM_sty(el, 'transform', ''); stratM_sty(el, 'transformOrigin', ''); return; }
    stratM_sty(el, 'transformOrigin', `${r2(cx)}px ${r2(cy)}px`);
    stratM_sty(el, 'transform', `scale(${r2(0.84 + 0.16 * u)})`);
    stratM_sty(el, 'opacity', String(r2(0.25 + 0.75 * u)));
  });
  svg.querySelectorAll('.node[data-id]').forEach((el, i, arr) => {
    const f = reset ? 1 : stratM_clamp01((u - (i / Math.max(1, arr.length)) * 0.4) / 0.45);
    stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
  });
}
function stratM_vennInteract(svg, _geo, targetId, active) {
  if (!svg) return;
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', Boolean(active && id === targetId));
    stratM_sty(el, 'opacity', !active || !targetId ? '' : (id === targetId ? '1' : '0.38'));
  });
}
function stratM_pyramidScrub(svg, geo, t) {
  if (!svg) return;
  const u = stratM_clamp01(t), reset = u >= 0.999;
  const nodes = (geo && geo.nodes) || [];
  const byId = new Map(nodes.map(n => [n.id, n]));
  const total = Math.max(1, nodes.length - 1);
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const n = byId.get(el.getAttribute('data-id'));
    if (reset || !n) { stratM_sty(el, 'opacity', '1'); stratM_sty(el, 'transform', ''); return; }
    // Bottom-up reveal: lowest row (largest row index) appears first
    const idx = Math.max(0, total - (n.row || 0));
    const f = stratM_clamp01((u - (idx / Math.max(1, nodes.length)) * 0.65) / 0.35);
    stratM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
    stratM_sty(el, 'transform', `translateY(${r2((1 - f) * 10)}px)`);
  });
}
function stratM_funnelScrub(svg, geo, t) {
  if (!svg) return;
  const u = stratM_clamp01(t), reset = u >= 0.999;
  const nodes = (geo && geo.nodes) || [];
  const byId = new Map(nodes.map(n => [n.id, n]));
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const n = byId.get(el.getAttribute('data-id'));
    if (reset || !n) { stratM_sty(el, 'opacity', '1'); stratM_sty(el, 'transform', ''); return; }
    // Top-down conversion cascade
    const idx = n.row || 0;
    const f = stratM_clamp01((u - (idx / Math.max(1, nodes.length)) * 0.65) / 0.35);
    stratM_sty(el, 'opacity', String(r2(0.22 + 0.78 * f)));
    stratM_sty(el, 'transform', `translateY(${r2((1 - f) * -8)}px)`);
  });
  svg.querySelectorAll('.funnel-necks > *').forEach(el => {
    stratM_sty(el, 'opacity', reset ? '' : String(r2(stratM_clamp01((u - 0.3) / 0.5))));
  });
}

const sNewId = (model, base) => {
  const used = usedIds(model, new Set());
  let k = 1;
  while (used.has(`${base}-${k}`)) k++;
  return `${base}-${k}`;
};

const sView = (model, view) =>
  (S_OBJ(view) ? view : S_ARR(model && model.views).find(v => S_OBJ(v) && v.id === view)) || null;

function sIndex(model, view, allowedTypes) {
  const N = new Map();
  const E = new Map();
  const path = new Map();
  S_ARR(model && model.nodes).forEach((n, i) => {
    if (S_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) {
      N.set(n.id, n);
      path.set(n.id, `nodes[${i}]`);
    }
  });
  S_ARR(view && view.nodes).forEach((n, j) => {
    if (S_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) {
      N.set(n.id, n);
      path.set(n.id, `view.nodes[${j}]`);
    }
  });
  S_ARR(model && model.edges).forEach((e, i) => {
    if (S_OBJ(e) && typeof e.id === 'string' && !E.has(e.id)) {
      E.set(e.id, e);
      path.set(e.id, `edges[${i}]`);
    }
  });
  const ids = view
    ? [...new Set(S_ARR(view.nodeIds).filter(id => N.has(id)))]
    : [...N.keys()].filter(id => !allowedTypes || allowedTypes.includes(N.get(id).type));
  const on = new Set(ids);
  const rawEdges = view && Array.isArray(view.edges)
    ? [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))]
    : [...E.values()];
  const lines = rawEdges.filter(e => S_OBJ(e) && typeof e.id === 'string' && on.has(e.from) && on.has(e.to));
  return { N, E, path, ids, on, lines };
}

function sLinePts(a, b) {
  const ax = a.x + a.w / 2, ay = a.y + a.h / 2;
  const bx = b.x + b.w / 2, by = b.y + b.h / 2;
  if (Math.abs(ax - bx) < 1 && Math.abs(ay - by) < 1) {
    return [[ax, ay], [ax + 24, ay - 24], [ax + 24, ay]];
  }
  const dx = bx - ax, dy = by - ay;
  const clip = (n, ux, uy) => {
    const hw = Math.max(1, n.w / 2), hh = Math.max(1, n.h / 2);
    const sx = Math.abs(ux) > 1e-6 ? hw / Math.abs(ux) : Infinity;
    const sy = Math.abs(uy) > 1e-6 ? hh / Math.abs(uy) : Infinity;
    const t = Math.min(sx, sy);
    return [r2(n.x + hw + ux * t), r2(n.y + hh + uy * t)];
  };
  const len = Math.hypot(dx, dy) || 1;
  return [clip(a, dx / len, dy / len), clip(b, -dx / len, -dy / len)];
}

function sFixOverlaps(nodes, pad = 6, axis = 'both') {
  let hit = false;
  for (let i = 0; !hit && i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) { hit = true; break; }
    }
  }
  if (!hit) return;
  const orig = nodes.map(n => ({ ox: n.x, oy: n.y }));
  resolveOverlaps(nodes, pad, { axis });
  nodes.forEach((n, i) => {
    const dx = n.x - orig[i].ox, dy = n.y - orig[i].oy;
    if (n.mx != null) n.mx = r2(n.mx + dx);
    if (n.my != null) n.my = r2(n.my + dy);
    if (n.lx != null) n.lx = r2(n.lx + dx);
    if (n.ly != null) n.ly = r2(n.ly + dy);
  });
}

function sFinishGeo(nodes, rawEdges, model, view, extra = {}) {
  const grid = sGrid(model, view);
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = rawEdges
    .filter(e => byId[e.from] && byId[e.to])
    .map(e => {
      const s = byId[e.from], t = byId[e.to];
      const pts = Array.isArray(e.pts) && e.pts.length >= 2 ? e.pts : sLinePts(s, t);
      const p1 = pts[0], p2 = pts[pts.length - 1];
      const fs = Math.abs(p2[0] - p1[0]) >= Math.abs(p2[1] - p1[1]) ? (p2[0] >= p1[0] ? 'R' : 'L') : (p2[1] >= p1[1] ? 'B' : 'T');
      const ts = fs === 'R' ? 'L' : fs === 'L' ? 'R' : fs === 'B' ? 'T' : 'B';
      return {
        ...e,
        _id: e.id,
        s,
        t,
        p1,
        p2,
        fs,
        ts,
        pts,
        end: e.end || { from: 'none', to: 'arrow' },
        aria: e.aria || sEAria(e, s.label, t.label),
      };
    });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y, w, h) => {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h);
  };
  nodes.forEach(n => grow(n.x, n.y, n.w, n.h));
  (extra.families || []).forEach(f => grow(f.x, f.y, f.w, f.h));
  edges.forEach(e => (e.pts || []).forEach(p => grow(p[0], p[1], 0, 0)));
  if (extra.bounds) grow(extra.bounds.x, extra.bounds.y, extra.bounds.w, extra.bounds.h);
  const pad = extra.pad ?? 28;
  const bounds = Number.isFinite(x0)
    ? { x: r2(x0 - pad), y: r2(y0 - pad), w: r2(Math.max(120, x1 - x0 + 2 * pad)), h: r2(Math.max(80, y1 - y0 + 2 * pad)) }
    : { x: 0, y: 0, w: 480, h: 320 };
  edges.forEach(e => placeEdgeLabel(e, nodes, edges, bounds));
  const geo = {
    nodes,
    edges,
    groups: [],
    families: extra.families || [],
    byId,
    bounds,
    map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: extra.legend || [],
    ...extra.data,
  };
  return sSnapGeo(geo, grid);
}

const S_CHEVRON = PRIMITIVES.chevron({ tip: 14 });
const S_STICKY = PRIMITIVES.stickyNote({ curl: 14 });
const S_ACTOR = PRIMITIVES.actorSilh();
const S_DIAMOND = PRIMITIVES.diamond();

const sStickyMap = {
  amber: ['var(--um-sticky-yellow)', 'var(--um-sticky-1)'],
  yellow: ['var(--um-sticky-yellow)', 'var(--um-sticky-1)'],
  cyan: ['var(--um-sticky-blue)', 'var(--um-sticky-2)'],
  blue: ['var(--um-sticky-blue)', 'var(--um-sticky-2)'],
  green: ['var(--um-sticky-green)', 'var(--um-sticky-3)'],
  rose: ['var(--um-sticky-pink)', 'var(--um-sticky-4)'],
  pink: ['var(--um-sticky-pink)', 'var(--um-sticky-4)'],
  violet: ['var(--um-sticky-purple)', 'var(--um-sticky-5)'],
  purple: ['var(--um-sticky-purple)', 'var(--um-sticky-5)'],
  orange: ['var(--um-sticky-orange)', 'var(--um-sticky-6)'],
};
const sStickyCycle = [
  ['var(--um-sticky-yellow)', 'var(--um-sticky-1)'],
  ['var(--um-sticky-blue)', 'var(--um-sticky-2)'],
  ['var(--um-sticky-green)', 'var(--um-sticky-3)'],
  ['var(--um-sticky-pink)', 'var(--um-sticky-4)'],
  ['var(--um-sticky-purple)', 'var(--um-sticky-5)'],
  ['var(--um-sticky-orange)', 'var(--um-sticky-6)'],
];

/* ---- Shared Strategy Shapes ---- */
const STRAT_SHAPES = {
  // Unboxed marker + label (Wardley component/need, Quadrant item, Radar axis, Polar spoke, Causal loop variable, Venn label)
  'strat-marker': {
    size: n => {
      if (n.markerMode === 'venn-label') return { w: Math.max(76, Math.min(184, Math.ceil(textW(n.label, 11.5) + 18))), h: 24 };
      if (n.markerMode === 'radar-axis' || n.markerMode === 'polar-spoke') return { w: Math.max(72, Math.min(132, Math.ceil(textW(n.label, 11) + 20))), h: 24 };
      if (n.markerMode === 'loop-var') return { w: Math.max(84, Math.min(156, Math.ceil(textW(n.label, 11.5) + 24))), h: 26 };
      return { w: Math.max(92, Math.min(210, Math.ceil(textW(n.label, 11) + 2 * S_CLAMP(S_NUM(n.radius, 7), 4, 15) + 20))), h: 24 };
    },
    out: (n, d = 0) => {
      const r = S_CLAMP(S_NUM(n.radius, 7), 4, 15) + d;
      const cx = n.mx != null ? n.mx : n.x + n.w / 2;
      const cy = n.my != null ? n.my : n.y + n.h / 2;
      return `M${r2(cx - r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx + r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx - r)} ${r2(cy)}Z`;
    },
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-accent)';
      const r = S_CLAMP(S_NUM(n.radius, 7), 4, 15);
      const cx = r2(n.mx != null ? n.mx : n.x + 12);
      const cy = r2(n.my != null ? n.my : n.y + n.h / 2);

      if (n.markerMode === 'wardley') {
        if (n.isUserNeed) {
          const ap = S_ACTOR.out({ x: cx - 10, y: cy - 10, w: 20, h: 20 }, 0);
          return `<g class="node strat-marker strat-wardley-need" data-id="${esc(n.id)}" data-shape="strat-marker" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
            + `<path d="${ap}" class="n-mask"/><path d="${ap}" class="n-body" fill="color-mix(in srgb, ${tone} 20%, var(--um-panel))" stroke="${tone}" stroke-width="1.6"/>`
            + `<circle cx="${cx}" cy="${r2(cy - 3)}" r="3.2" class="n-accent" fill="${tone}" stroke="none"/>`
            + `<text x="${r2(cx + 15)}" y="${r2(cy + 4)}" class="n-label" fill="var(--um-text)" style="font:700 11.5px var(--um-sans, sans-serif);paint-order:stroke;stroke:var(--um-stage-bg);stroke-width:3px" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 22))}</text></g>`;
        }
        const pipelineRing = n.pipeline ? `<circle cx="${cx}" cy="${cy}" r="${r2(r + 3.5)}" fill="none" stroke="${tone}" stroke-width="1.2" opacity="0.7"/>` : '';
        const inertia = n.inertia ? `<path d="M${r2(cx + r + 5)} ${r2(cy - 10)}V${r2(cy + 10)}" stroke="var(--um-rose)" stroke-width="3.5" stroke-linecap="round"/><path d="M${r2(cx + r + 5)} ${r2(cy - 8)}l4 -2M${r2(cx + r + 5)} ${r2(cy)}l4 -2M${r2(cx + r + 5)} ${r2(cy + 8)}l4 -2" stroke="var(--um-rose)" stroke-width="1.1"/>` : '';
        const lblX = r2(cx + r + (n.inertia ? 13 : 8));
        return `<g class="node strat-marker strat-wardley-comp" data-id="${esc(n.id)}" data-shape="strat-marker" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + pipelineRing
          + `<circle cx="${cx}" cy="${cy}" r="${r}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${r}" class="n-body" fill="var(--um-stage-bg)" stroke="${tone}" stroke-width="2"/>`
          + `<circle cx="${cx}" cy="${cy}" r="2.5" class="n-accent" fill="${tone}" stroke="none"/>${inertia}`
          + `<text x="${lblX}" y="${r2(cy + 4)}" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-sans, sans-serif);paint-order:stroke;stroke:var(--um-stage-bg);stroke-width:3px" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - (lblX - n.x)))}</text></g>`;
      }

      if (n.markerMode === 'quadrant') {
        const isDia = n.ptShape === 'diamond';
        const shapeEl = isDia
          ? `<path d="${S_DIAMOND.out({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, 0)}" class="n-mask"/><path d="${S_DIAMOND.out({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, 0)}" class="n-body" fill="color-mix(in srgb, ${tone} 26%, var(--um-panel))" stroke="${tone}" stroke-width="1.8"/>`
          : `<circle cx="${cx}" cy="${cy}" r="${r}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${r}" class="n-body" fill="color-mix(in srgb, ${tone} 26%, var(--um-panel))" stroke="${tone}" stroke-width="1.8"/>`;
        const leader = `<line x1="${r2(cx + r)}" y1="${cy}" x2="${r2(cx + r + 6)}" y2="${cy}" stroke="${tone}" stroke-width="1.1"/>`;
        return `<g class="node strat-marker strat-quad-pt" data-id="${esc(n.id)}" data-shape="strat-marker" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + shapeEl
          + `<circle cx="${cx}" cy="${cy}" r="${r2(Math.max(2, r * 0.36))}" class="n-accent" fill="${tone}" stroke="none"/>${leader}`
          + `<text x="${r2(cx + r + 8)}" y="${r2(cy + 3.5)}" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-sans, sans-serif);paint-order:stroke;stroke:var(--um-stage-bg);stroke-width:3px" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - (cx - n.x + r + 8)))}</text></g>`;
      }

      if (n.markerMode === 'radar-axis') {
        const tx = r2(n.tx ?? n.x + n.w / 2), ty = r2(n.ty ?? n.y + n.h / 2);
        const px = r2(n.px ?? tx), py = r2(n.py ?? ty);
        const anchor = n.anchor || 'middle';
        return `<g class="node strat-marker strat-radar-axis" data-id="${esc(n.id)}" data-shape="strat-marker" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${px}" cy="${py}" r="3.8" class="n-mask"/><circle cx="${px}" cy="${py}" r="3.8" class="n-body" fill="var(--um-stage-bg)" stroke="var(--um-border-2)" stroke-width="1.5"/>`
          + `<circle cx="${px}" cy="${py}" r="1.6" class="n-accent" fill="var(--um-accent)" stroke="none"/>`
          + `<text x="${tx}" y="${ty}" text-anchor="${anchor}" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, 120))}</text></g>`;
      }

      if (n.markerMode === 'polar-spoke') {
        const lx = r2(n.lx ?? cx + r + 6), ly = r2(n.ly ?? cy + 4);
        const anchor = n.anchor || 'start';
        return `<g class="node strat-marker strat-polar-pt" data-id="${esc(n.id)}" data-shape="strat-marker" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${cx}" cy="${cy}" r="${r}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${r}" class="n-body" fill="color-mix(in srgb, ${tone} 26%, var(--um-panel))" stroke="${tone}" stroke-width="2"/>`
          + `<circle cx="${cx}" cy="${cy}" r="${r2(Math.max(2.2, r * 0.38))}" class="n-accent" fill="${tone}" stroke="none"/>`
          + `<text x="${lx}" y="${ly}" text-anchor="${anchor}" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-sans, sans-serif);paint-order:stroke;stroke:var(--um-stage-bg);stroke-width:3px" data-o="${esc(n.id)}">${esc(fit(n.label, 11, 120))}</text></g>`;
      }

      if (n.markerMode === 'venn-label') {
        const vcx = r2(n.x + n.w / 2), vcy = r2(n.y + n.h / 2);
        return `<g class="node strat-marker strat-venn-lbl" data-id="${esc(n.id)}" data-shape="strat-marker" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${vcx}" cy="${r2(vcy - 10)}" r="3.5" class="n-mask"/><circle cx="${vcx}" cy="${r2(vcy - 10)}" r="3.5" class="n-body" fill="${tone}" stroke="var(--um-panel)" stroke-width="1"/>`
          + `<circle cx="${vcx}" cy="${r2(vcy - 10)}" r="1.5" class="n-accent" fill="var(--um-panel)" stroke="none"/>`
          + `<text x="${vcx}" y="${r2(vcy + 5)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 12px var(--um-sans, sans-serif);paint-order:stroke;stroke:var(--um-stage-bg);stroke-width:3px" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 4))}</text></g>`;
      }

      // loop-var: unboxed variable label + crisp node dot
      const vcy = r2(n.y + n.h / 2);
      return `<g class="node strat-marker strat-loop-var" data-id="${esc(n.id)}" data-shape="strat-marker" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<circle cx="${r2(n.x + 10)}" cy="${vcy}" r="5" class="n-mask"/><circle cx="${r2(n.x + 10)}" cy="${vcy}" r="5" class="n-body" fill="color-mix(in srgb, ${tone} 22%, var(--um-panel))" stroke="${tone}" stroke-width="1.8"/>`
        + `<circle cx="${r2(n.x + 10)}" cy="${vcy}" r="2" class="n-accent" fill="${tone}" stroke="none"/>`
        + `<text x="${r2(n.x + 20)}" y="${r2(vcy + 4)}" class="n-label" fill="var(--um-text)" style="font:700 11.5px var(--um-sans, sans-serif);paint-order:stroke;stroke:var(--um-stage-bg);stroke-width:3px" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 22))}</text></g>`;
    },
  },
  'strat-trapezoid': {
    size: n => ({ w: n.w || 180, h: n.h || 48 }),
    out: (n, d = 0) => {
      const cx = n.x + n.w / 2, wt = (n.wTop ?? n.w) / 2 + d, wb = (n.wBot ?? n.w) / 2 + d;
      const y0 = n.y - d, y1 = n.y + n.h + d;
      return `M${r2(cx - wt)} ${r2(y0)}H${r2(cx + wt)}L${r2(cx + wb)} ${r2(y1)}H${r2(cx - wb)}Z`;
    },
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 17%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2);
      const wt = (n.wTop ?? n.w) / 2, wb = (n.wBot ?? n.w) / 2;
      const d = `M${r2(cx - wt)} ${r2(n.y)}H${r2(cx + wt)}L${r2(cx + wb)} ${r2(n.y + n.h)}H${r2(cx - wb)}Z`;
      const lbl = n.pct != null ? `${n.label} (${n.pct}%)` : n.label;
      const innerW = Math.min(wt, wb) * 2 - 12;
      const leader = innerW < 76
        ? `<line x1="${r2(cx + Math.max(wt, wb))}" y1="${cy}" x2="${r2(cx + Math.max(wt, wb) + 18)}" y2="${cy}" stroke="${tone}" stroke-width="1.2"/><text x="${r2(cx + Math.max(wt, wb) + 22)}" y="${r2(cy + 4)}" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(lbl)}</text>`
        : `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(lbl, 11.5, Math.max(24, innerW)))}</text>`;
      return `<g class="node strat-trapezoid" data-id="${esc(n.id)}" data-shape="strat-trapezoid" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(lbl)}</title>`
        + `<path d="${d}" class="n-mask"/><path d="${d}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.8"/>`
        + `<path d="M${r2(cx - wt + 4)} ${r2(n.y + 2)}H${r2(cx + wt - 4)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.4"/>`
        + leader + `</g>`;
    },
  },
  'strat-stage-chevron': {
    frame: f => {
      const tone = f.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 6%, var(--um-panel))`;
      const banH = 24;
      const chev = S_CHEVRON.out({ x: f.x + 2, y: f.y + 2, w: Math.max(40, f.w - 4), h: banH }, 0);
      return `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="10" fill="${bg}" stroke="var(--um-border)" stroke-dasharray="4 3"/>`
        + `<path d="${chev}" fill="color-mix(in srgb, ${tone} 18%, var(--um-panel))" stroke="${tone}" stroke-width="1.4"/>`
        + `<text class="family-title" x="${r2(f.x + f.w / 2)}" y="${r2(f.y + 18)}" text-anchor="middle" fill="${tone}" style="font:700 11px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(f.title || f.label || f.id, 11, Math.max(20, f.w - 32)))}</text>`;
    },
  },
  'strat-dot': {
    size: n => ({ w: Math.max(96, Math.min(180, Math.ceil(textW(n.label, 11) + 32))), h: 28 }),
    out: boxOut(14),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-accent)';
      const r = S_CLAMP(S_NUM(n.radius, 5), 4, 10);
      const cx = r2(n.x + r + 8), cy = r2(n.y + n.h / 2);
      return `<g class="node strat-dot" data-id="${esc(n.id)}" data-shape="strat-dot" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<circle cx="${cx}" cy="${cy}" r="${r}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${r}" class="n-body" fill="color-mix(in srgb, ${tone} 26%, var(--um-panel))" stroke="${tone}" stroke-width="1.8"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${r2(r * 0.45)}" class="n-accent" fill="${tone}" stroke="none"/>`
        + `<text x="${r2(cx + r + 7)}" y="${r2(cy + 4)}" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - 2 * r - 20))}</text></g>`;
    },
  },
  'strat-card': {
    size: n => ({
      w: Math.max(120, Math.min(220, Math.ceil(Math.max(textW(n.label, 12) + (n.pain || n.opportunity ? 16 : 0), textW(n.sub || '', 10)) + 28))),
      h: n.sub ? 54 : 40,
    }),
    out: (n, d = 0) => {
      if (n.cardKind === 'chevron') return S_CHEVRON.out(n, d);
      if (n.cardKind === 'sticky') return S_STICKY.out(n, d);
      return boxOut(8)(n, d);
    },
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => {
      if (n.cardKind === 'chevron') return S_CHEVRON.inset(n, side, t);
      if (n.cardKind === 'sticky') return S_STICKY.inset(n, side, t);
      return 0;
    },
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2);
      if (n.cardKind === 'chevron') {
        const dOut = S_CHEVRON.out(n, 0);
        return `<g class="node strat-card strat-chevron" data-id="${esc(n.id)}" data-shape="strat-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
          + `<path d="M${r2(n.x + 12)} ${r2(n.y + 3)}H${r2(n.x + n.w - 18)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.2"/>`
          + `<text x="${cx}" y="${r2(n.y + n.h / 2 + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 34))}</text></g>`;
      }
      if (n.cardKind === 'sticky') {
        const [sBg, sStroke] = sStickyMap[n.stickyTone] || sStickyCycle[(n.stickyIdx || 0) % sStickyCycle.length];
        const dOut = S_STICKY.out(n, 0);
        const det = S_STICKY.det(n, sStroke, sBg);
        const chip = n.sub ? `<rect x="${r2(n.x + 8)}" y="${r2(n.y + n.h - 17)}" width="${Math.max(32, Math.ceil(textW(n.sub, 9) + 10))}" height="12" rx="6" fill="var(--um-panel)" stroke="${sStroke}" stroke-width="0.9"/><text x="${r2(n.x + 24)}" y="${r2(n.y + n.h - 8.5)}" text-anchor="middle" class="n-sub" fill="${sStroke}" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.sub)}</text>` : '';
        return `<g class="node strat-card strat-sticky" data-id="${esc(n.id)}" data-shape="strat-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${sBg}" stroke="${sStroke}"/>${det}${chip}`
          + `<text x="${cx}" y="${r2(n.y + (n.sub ? 21 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 20))}</text></g>`;
      }
      const painBadge = n.pain ? drawPackGlyph('alert', n.x + n.w - 20, n.y + 4, 14, { color: 'var(--um-rose)', className: 'n-det n-accent' }) : '';
      const oppPip = n.opportunity ? `<circle cx="${r2(n.x + n.w - 11)}" cy="${r2(n.y + 11)}" r="4" class="n-accent" fill="var(--um-green)" stroke="var(--um-panel)" stroke-width="1"/>` : '';
      const accent = `<path d="M${r2(n.x + 8)} ${r2(n.y + 2)}H${r2(n.x + n.w - 8)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.2"/>`;
      const sub = n.sub ? `<text x="${cx}" y="${r2(n.y + 40)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 10px var(--um-sans, sans-serif)">${esc(fit(n.sub, 10, n.w - 18))}</text>` : '';
      return `<g class="node strat-card" data-id="${esc(n.id)}" data-shape="strat-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + accent + painBadge + oppPip
        + `<text x="${cx}" y="${r2(n.y + (n.sub ? 22 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - (n.pain || n.opportunity ? 34 : 16)))}</text>${sub}</g>`;
    },
  },
};
SHAPE['strat-stage-chevron'] = STRAT_SHAPES['strat-stage-chevron'];
for (const [k, S] of Object.entries(STRAT_SHAPES)) {
  S.ports = (n, side, c = 1) => portsOn(S, n, side, c);
  SHAPE[k] = S;
}

/* ---- Shared Edits Factory ---- */
/** @param {string} defaultNodeType @param {string} defaultLineType @param {(type: string) => Record<string, any>} [extraProps] */
function makeStrategyEdits(defaultNodeType, defaultLineType, extraProps = () => ({})) {
  return {
    add(model, view, entry, label) {
      const V = sView(model, view);
      if (!V || !S_OBJ(entry)) return null;
      const text = String(label ?? '').trim() || entry.label || 'Item';
      const type = entry.type || defaultNodeType;
      return [{ op: 'add', element: { id: sNewId(model, type.split('.').pop().toLowerCase()), type, label: text, ...extraProps(type) }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = sView(model, view);
      if (!V) return null;
      const type = S_OBJ(line) && line.type ? line.type : defaultLineType;
      return [{ op: 'add', element: { id: sNewId(model, 'link'), type, from, to }, view: V.id }];
    },
    remove(model, view, ids, fromModel) {
      const V = sView(model, view);
      if (!V || !S_ARR(ids).length || !fromModel) return null;
      return ids.map(id => ({ op: 'delete', id }));
    },
    rename(model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    moveTo(model, view, id, at) {
      const V = sView(model, view);
      if (!V || !S_OBJ(at)) return null;
      const cur = (V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]] : Array.isArray(at.pt) ? [Math.round(at.pt[0] / 80), Math.round(at.pt[1] / 60)] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

/* ============================================================================
   1. strat.wardley — Wardley Map (Value Chain Y vs Evolution X + Movement)
   ============================================================================ */
/** @type {[string, number, number, string][]} */
const WARDLEY_STAGES = [
  ['Genesis', 0, 0.25, 'var(--um-zone-genesis, var(--um-violet))'],
  ['Custom Built', 0.25, 0.5, 'var(--um-zone-custom, var(--um-cyan))'],
  ['Product', 0.5, 0.75, 'var(--um-zone-product, var(--um-green))'],
  ['Commodity', 0.75, 1.0, 'var(--um-zone-commodity, var(--um-slate))'],
];
const WARDLEY_RULES = {
  'wardley-range': 'evolution and visibility must be numbers between 0 and 1',
  'wardley-ends': 'dependencies connect elements present on the map',
  'wardley-self': 'a component should not depend on itself',
};

const sClipPts = (ax, ay, ar, bx, by, br) => {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d;
  return [[r2(ax + ux * ar), r2(ay + uy * ar)], [r2(bx - ux * br), r2(by - uy * br)]];
};

function wardleyLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const padL = 64, padT = 48, W = 720, H = 420;
  const nodes = I.ids.map((id, idx) => {
    const n = I.N.get(id), p = S_P(n);
    const pin = Array.isArray(pos[id]) ? pos[id] : null;
    const ev = S_CLAMP(pin ? ((pin[0] % 4) * 0.25 + 0.125) : S_NUM(p.evolution, ((idx % 4) * 0.22 + 0.15)), 0.02, 0.98);
    const vis = S_CLAMP(pin ? (1 - ((pin[1] % 5) * 0.2 + 0.1)) : S_NUM(p.visibility, n.type === 'strat.UserNeed' || n.type === 'strat.Anchor' ? 0.94 : 0.8 - Math.floor(idx / 4) * 0.22), 0.04, 0.98);
    const px = r2(down ? padL + (1 - vis) * W : padL + ev * W);
    const py = r2(down ? padT + ev * H : padT + (1 - vis) * H);
    const isUserNeed = n.type === 'strat.UserNeed' || n.type === 'strat.Anchor';
    const base = {
      id,
      label: sName(n),
      type: n.type || 'strat.Component',
      k: 'file',
      shape: 'strat-marker',
      markerMode: 'wardley',
      isUserNeed,
      pipeline: p.pipeline === true || (!isUserNeed && ev >= 0.75),
      radius: isUserNeed ? 9 : 7,
      tone: isUserNeed ? 'var(--um-violet)' : sTone(p.tone, idx),
      inertia: p.inertia === true,
      evolution: ev,
      evolveTo: (typeof p.evolveTo === 'number' && Number.isFinite(p.evolveTo)) ? S_CLAMP(p.evolveTo, 0.02, 0.98) : null,
      visibility: vis,
      col: Math.floor(ev * 4),
      row: Math.floor((1 - vis) * 4),
      aria: `${sNKind(n)} ${sName(n)}, evolution ${Math.round(ev * 100)}%, visibility ${Math.round(vis * 100)}%`,
    };
    const sz = SHAPE['strat-marker'].size(base);
    return { ...base, ...sz, x: r2(px - 12), y: r2(py - sz.h / 2), mx: px, my: py };
  });
  sFixOverlaps(nodes, 6);
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
  const rawEdges = I.lines.map(e => {
    const evo = e.type === 'strat.Evolution';
    const s = byId[e.from], t = byId[e.to];
    const pts = s && t ? sClipPts(s.mx, s.my, (s.radius || 7) + 1, t.mx, t.my, (t.radius || 7) + 1) : undefined;
    return {
      id: e.id,
      type: e.type || 'strat.Dependency',
      from: e.from,
      to: e.to,
      ...(pts ? { pts } : {}),
      label: S_HAS(e.label) ? String(e.label) : undefined,
      style: evo ? 'added' : e.style,
      end: evo ? { from: 'none', to: 'arrow', dashed: true } : { from: 'none', to: 'arrow' },
      aria: sEAria(e, sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
    };
  });
  // Synthetic evolution movement arrows when props.evolveTo is set
  const evoTargets = [];
  nodes.forEach(n => {
    const raw = I.N.get(n.id), evoTo = S_P(raw).evolveTo;
    if (typeof evoTo === 'number' && Number.isFinite(evoTo) && evoTo > n.evolution && !down) {
      const tx = r2(padL + S_CLAMP(evoTo, 0.02, 0.98) * W), cy = r2(n.my);
      evoTargets.push({ x: tx, y: cy, tone: n.tone });
      rawEdges.push({
        id: `${n.id}->evolve`,
        type: 'strat.Evolution',
        from: n.id,
        to: n.id,
        label: undefined,
        pts: [[r2(n.mx + (n.radius || 7) + 2), cy], [tx - 8, cy]],
        end: { from: 'none', to: 'arrow', dashed: true },
        style: 'added',
        aria: `${n.label} evolves to ${Math.round(evoTo * 100)}%`,
      });
    }
  });
  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: padL, y: padT, w: W, h: H },
    legend: [
      sLegend('Component', 'value chain dot (unboxed)', '<circle cx="14" cy="8" r="5" fill="var(--um-stage-bg)" stroke="var(--um-cyan)" stroke-width="2"/><circle cx="14" cy="8" r="2" fill="var(--um-cyan)"/>'),
      sLegend('Dependency', 'value chain dependency', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-muted)" stroke-width="1.5"/>'),
      sLegend('Evolution', 'movement toward commodity', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-green)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
    ],
    data: { wardley: { padL, padT, W, H, down, stages: WARDLEY_STAGES, evoTargets, nodesCount: Object.keys(byId).length } },
  });
}

function wardleyDraw(g) {
  const wd = g.wardley;
  if (!wd) return { under: '', over: '' };
  const { padL, padT, W, H, down, evoTargets = [] } = wd;
  const cols = WARDLEY_STAGES.map(([name, a, b, zoneVar]) => {
    const x = down ? padL : padL + a * W, y = down ? padT + a * H : padT;
    const w = down ? W : (b - a) * W, h = down ? (b - a) * H : H;
    const band = `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" fill="color-mix(in srgb, ${zoneVar} 6%, transparent)"/>`;
    const div = a > 0 ? (down ? `<line x1="${padL}" y1="${r2(y)}" x2="${padL + W}" y2="${r2(y)}" stroke="var(--um-border-2)" stroke-dasharray="4 4"/>`
      : `<line x1="${r2(x)}" y1="${padT}" x2="${r2(x)}" y2="${padT + H}" stroke="var(--um-border-2)" stroke-dasharray="4 4"/>`) : '';
    const tx = down ? padL + 10 : r2(x + w / 2), ty = down ? r2(y + 18) : padT + H + 20;
    const anchor = down ? 'start' : 'middle';
    return `${band}${div}<text x="${tx}" y="${ty}" text-anchor="${anchor}" fill="var(--um-muted)" style="font:600 11px var(--um-sans, sans-serif)">${esc(name)}</text>`;
  }).join('');
  const axes = `<rect x="${padL}" y="${padT}" width="${W}" height="${H}" fill="none" stroke="var(--um-border)"/>`
    + `<text x="${padL - 12}" y="${r2(padT + H / 2)}" text-anchor="middle" transform="rotate(-90 ${padL - 12} ${r2(padT + H / 2)})" fill="var(--um-muted)" style="font:600 11px var(--um-sans, sans-serif)">${down ? 'Evolution →' : 'Visibility (Value Chain) ↑'}</text>`;
  const ghosts = evoTargets.map(gt =>
    `<circle cx="${gt.x}" cy="${gt.y}" r="6" class="n-det n-accent" fill="none" stroke="var(--um-green)" stroke-width="1.6" stroke-dasharray="2 2"/>`
  ).join('');
  return { under: `<g class="wardley-grid">${axes}${cols}${ghosts}</g>`, over: '' };
}

function wardleyValidate(model, view) {
  const out = [], I = sIndex(model, view);
  const say = (level, rule, path, ids, msg) => out.push({ level, rule, path, ids, message: `${rule}: ${msg}` });
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.evolution != null && (typeof p.evolution !== 'number' || p.evolution < 0 || p.evolution > 1)) {
      say('error', 'wardley-range', `${at}.props.evolution`, [id], `${sName(n)} evolution ${jsonText(p.evolution)} must be in [0, 1]`);
    }
    if (p.visibility != null && (typeof p.visibility !== 'number' || p.visibility < 0 || p.visibility > 1)) {
      say('error', 'wardley-range', `${at}.props.visibility`, [id], `${sName(n)} visibility ${jsonText(p.visibility)} must be in [0, 1]`);
    }
  });
  I.lines.forEach(e => {
    const at = I.path.get(e.id) || 'edge';
    if (e.from === e.to) say('warning', 'wardley-self', at, [e.id], `dependency ${e.id} points to itself`);
  });
  return out;
}

const STRAT_WARDLEY = registerDiagramType('strat.wardley', {
  title: 'Wardley map',
  pack: 'strategy',
  elements: [
    { type: 'strat.UserNeed', label: 'User need' },
    { type: 'strat.Component', label: 'Component' },
    { type: 'strat.Anchor', label: 'Anchor' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'strat.Dependency', label: 'Dependency' },
    { type: 'strat.Evolution', label: 'Evolution' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'strat.Component': [
      { key: 'evolution', label: 'Evolution (0..1)', kind: 'number' },
      { key: 'visibility', label: 'Visibility (0..1)', kind: 'number' },
      { key: 'inertia', label: 'Inertia', kind: 'bool' },
      { key: 'evolveTo', label: 'Evolve to (0..1)', kind: 'number' },
    ],
    'strat.UserNeed': [{ key: 'evolution', label: 'Evolution (0..1)', kind: 'number' }, { key: 'visibility', label: 'Visibility (0..1)', kind: 'number' }],
    'strat.Dependency': [],
    'strat.Evolution': [],
  },
  layout: { run: wardleyLayout, rank: false },
  draw: wardleyDraw,
  validate: wardleyValidate,
  rules: WARDLEY_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    const stageOf = ev => (WARDLEY_STAGES.find(([, a, b]) => ev >= a && ev <= b) || WARDLEY_STAGES[0])[0];
    return [
      `${labelOr(V.title, V.id)}: a Wardley map of ${sPlural(I.ids.length, 'component')} and ${sPlural(I.lines.length, 'dependency')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id), p = S_P(n), ev = S_NUM(p.evolution, 0.5), vis = S_NUM(p.visibility, 0.5);
        return `${sName(n)} (${sNKind(n).toLowerCase()}, ${stageOf(ev)}, visibility ${Math.round(vis * 100)}%${p.inertia ? ', inertia' : ''}).`;
      }),
    ].join('\n');
  },
  rows: (model, view, id) => {
    const V = sView(model, view);
    const I = sIndex(model, V);
    const n = I.N.get(id);
    if (!n) return [];
    const p = S_P(n);
    return [`Evolution: ${Math.round(S_NUM(p.evolution, 0.5) * 100)}%`, `Visibility: ${Math.round(S_NUM(p.visibility, 0.5) * 100)}%`];
  },
  text: (model, view, id) => {
    const I = sIndex(model, sView(model, view));
    const e = I.E.get(id);
    return e ? `${sName(I.N.get(e.from) || { id: e.from })} -> ${sName(I.N.get(e.to) || { id: e.to })}` : '';
  },
  motion: {
    archetype: 'data-morph',
    controls: ['wardley-evolve'],
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 440); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999 || u <= 0.001, wd = geo && geo.wardley;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (!n) return;
        const canEvo = typeof n.evolveTo === 'number' && n.evolveTo > n.evolution && wd;
        if (!canEvo || u <= 0.001) {
          el.classList.remove('um-wave');
          stratM_sty(el, 'transform', '');
          stratM_sty(el, 'opacity', '1');
          return;
        }
        // Inertia resists initial movement before breaking free toward evolveTo
        const prog = n.inertia
          ? (u < 0.28 ? u * 0.25 : 0.07 + Math.pow((u - 0.28) / 0.72, 1.45) * 0.93)
          : u;
        const dist = (n.evolveTo - n.evolution) * (wd.down ? wd.H : wd.W) * prog;
        el.classList.toggle('um-wave', Boolean(n.inertia && u > 0.05 && u < 0.45));
        stratM_sty(el, 'transform', wd.down ? `translateY(${r2(dist)}px)` : `translateX(${r2(dist)}px)`);
        stratM_sty(el, 'opacity', '1');
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        if (e && e.type === 'strat.Evolution') {
          stratM_sty(el, 'opacity', reset ? '' : String(r2(0.35 + 0.65 * Math.sin(u * Math.PI))));
        }
      });
      svg.querySelectorAll('.wardley-grid circle.n-accent').forEach(el => {
        stratM_sty(el, 'opacity', reset ? '' : String(r2(0.5 + 0.5 * u)));
      });
    },
  },
  edits: makeStrategyEdits('strat.Component', 'strat.Dependency', () => ({ props: { evolution: 0.5, visibility: 0.5 } })),
});

/* ============================================================================
   2. strat.quadrant — 2x2 Matrix / BCG / McKinsey Quadrant
   ============================================================================ */
const QUAD_NAMES = { q1: [0.75, 0.75], q2: [0.25, 0.75], q3: [0.25, 0.25], q4: [0.75, 0.25], topRight: [0.75, 0.75], topLeft: [0.25, 0.75], bottomLeft: [0.25, 0.25], bottomRight: [0.75, 0.25] };
const QUAD_RULES = {
  'quadrant-range': 'item coordinates x and y must be numbers in [0, 1]',
  'quadrant-ends': 'movement lines must connect shown items',
};

function quadrantLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const padL = 56, padT = 48, W = 520, H = 520;
  const vp = S_P(view), qs = S_OBJ(view.quadrants) ? view.quadrants : S_OBJ(vp.quadrants) ? vp.quadrants : {};
  const qLabels = {
    tl: labelOr(qs.topLeft, 'Invest / High-Low'),
    tr: labelOr(qs.topRight, 'Leaders / Stars'),
    bl: labelOr(qs.bottomLeft, 'Divest / Dogs'),
    br: labelOr(qs.bottomRight, 'Niche / Cash Cows'),
  };
  const nodes = I.ids.map((id, idx) => {
    const n = I.N.get(id), p = S_P(n), pin = Array.isArray(pos[id]) ? pos[id] : null;
    const q = QUAD_NAMES[p.quadrant];
    const vx = S_CLAMP(pin ? ((pin[0] % 4) * 0.22 + 0.16) : S_NUM(p.x, q ? q[0] : ((idx % 4) * 0.22 + 0.16)), 0.04, 0.96);
    const vy = S_CLAMP(pin ? (1 - ((pin[1] % 4) * 0.22 + 0.16)) : S_NUM(p.y, q ? q[1] : (0.82 - Math.floor(idx / 4) * 0.22)), 0.04, 0.96);
    const px = r2(down ? padL + (1 - vy) * W : padL + vx * W);
    const py = r2(down ? padT + vx * H : padT + (1 - vy) * H);
    const rad = S_CLAMP(S_NUM(p.size, 7), 5, 13);
    const base = {
      id,
      label: sName(n),
      type: n.type || 'strat.Item',
      k: 'file',
      shape: 'strat-marker',
      markerMode: 'quadrant',
      ptShape: p.shape === 'diamond' ? 'diamond' : 'circle',
      tone: sTone(p.tone, idx),
      radius: rad,
      qx: vx,
      qy: vy,
      col: vx >= 0.5 ? 1 : 0,
      row: vy >= 0.5 ? 0 : 1,
      aria: `${sNKind(n)} ${sName(n)} at (${Math.round(vx * 100)}%, ${Math.round(vy * 100)}%)`,
    };
    const sz = SHAPE['strat-marker'].size(base);
    return { ...base, ...sz, x: r2(px - rad - 4), y: r2(py - sz.h / 2), mx: px, my: py };
  });
  sFixOverlaps(nodes, 6);
  const qById = Object.fromEntries(nodes.map(n => [n.id, n]));
  const segAabbHits = (a, b, r, p = 2) => (
    Math.max(a[0], b[0]) > r.x - p && Math.min(a[0], b[0]) < r.x + r.w + p &&
    Math.max(a[1], b[1]) > r.y - p && Math.min(a[1], b[1]) < r.y + r.h + p
  );
  const qHits = (pts, s, t) => nodes.some(o => o !== s && o !== t && pts.some((_, i) => i > 0 && segAabbHits(pts[i - 1], pts[i], o, 2)));
  const rawEdges = I.lines.map(e => {
    const s = qById[e.from], t = qById[e.to];
    let pts = s && t ? sClipPts(s.mx, s.my, (s.radius || 7) + 1, t.mx, t.my, (t.radius || 7) + 1) : undefined;
    if (pts && s && t) {
      const steps = Math.max(2, Math.ceil(Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) / 32));
      const straight = Array.from({ length: steps + 1 }, (_, k) => {
        const u = k / steps;
        return [r2(pts[0][0] + (pts[1][0] - pts[0][0]) * u), r2(pts[0][1] + (pts[1][1] - pts[0][1]) * u)];
      });
      if (!qHits(straight, s, t)) {
        pts = straight;
      } else {
        const dx = t.mx - s.mx, dy = t.my - s.my, len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len, mx = (s.mx + t.mx) / 2, my = (s.my + t.my) / 2;
        for (const bow of [42, -42, 68, -68, 96, -96, 128, -128, 160, -160, 200, -200]) {
          const cx = mx + nx * bow, cy = my + ny * bow;
          const curve = Array.from({ length: 13 }, (_, k) => {
            const u = k / 12, m = 1 - u;
            return [r2(m * m * pts[0][0] + 2 * m * u * cx + u * u * pts[1][0]), r2(m * m * pts[0][1] + 2 * m * u * cy + u * u * pts[1][1])];
          });
          if (!qHits(curve, s, t)) { pts = curve; break; }
        }
      }
    }
    return {
      id: e.id,
      type: e.type || 'strat.Move',
      from: e.from,
      to: e.to,
      ...(pts ? { pts } : {}),
      label: S_HAS(e.label) ? String(e.label).trim() : undefined,
      end: { from: 'none', to: 'arrow', dashed: e.type === 'uml.CommentLink' },
      aria: sEAria(e, sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
    };
  });
  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: padL, y: padT, w: W, h: H },
    legend: [
      sLegend('Item', 'positioned marker callout', '<circle cx="14" cy="8" r="5" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.6"/>'),
      sLegend('Move', 'strategic movement', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-muted)" stroke-width="1.5"/>'),
    ],
    data: { quadrant: { padL, padT, W, H, qLabels, xLabel: labelOr(vp.xLabel, 'Completeness / Market Share →'), yLabel: labelOr(vp.yLabel, 'Ability / Growth ↑') } },
  });
}

function quadrantDraw(g) {
  const q = g.quadrant;
  if (!q) return { under: '', over: '' };
  const { padL, padT, W, H, qLabels, xLabel, yLabel } = q;
  const mx = r2(padL + W / 2), my = r2(padT + H / 2);
  const cells = [
    [padL, padT, 'var(--um-cyan)', qLabels.tl],
    [mx, padT, 'var(--um-green)', qLabels.tr],
    [padL, my, 'var(--um-slate)', qLabels.bl],
    [mx, my, 'var(--um-amber)', qLabels.br],
  ].map(([x, y, c, lbl]) =>
    `<rect x="${x}" y="${y}" width="${r2(W / 2)}" height="${r2(H / 2)}" fill="color-mix(in srgb, ${c} 7%, var(--um-panel))" stroke="var(--um-border)"/>`
    + `<text x="${r2(x + 12)}" y="${r2(y + 20)}" fill="var(--um-muted)" style="font:700 11px var(--um-sans, sans-serif)">${esc(lbl)}</text>`
  ).join('');
  const arrows = `<polygon points="${mx},${padT - 6} ${mx - 4},${padT + 3} ${mx + 4},${padT + 3}" fill="var(--um-border-2)"/>`
    + `<polygon points="${mx},${padT + H + 6} ${mx - 4},${padT + H - 3} ${mx + 4},${padT + H - 3}" fill="var(--um-border-2)"/>`
    + `<polygon points="${padL - 6},${my} ${padL + 3},${my - 4} ${padL + 3},${my + 4}" fill="var(--um-border-2)"/>`
    + `<polygon points="${padL + W + 6},${my} ${padL + W - 3},${my - 4} ${padL + W - 3},${my + 4}" fill="var(--um-border-2)"/>`;
  return {
    under: `<g class="quadrant-grid">${cells}`
      + `<line x1="${mx}" y1="${padT}" x2="${mx}" y2="${padT + H}" stroke="var(--um-border-2)" stroke-width="1.5"/>`
      + `<line x1="${padL}" y1="${my}" x2="${padL + W}" y2="${my}" stroke="var(--um-border-2)" stroke-width="1.5"/>${arrows}`
      + `<text x="${mx}" y="${padT + H + 22}" text-anchor="middle" fill="var(--um-muted)" style="font:600 11px var(--um-sans, sans-serif)">${esc(xLabel)}</text>`
      + `<text x="${padL - 14}" y="${my}" text-anchor="middle" transform="rotate(-90 ${padL - 14} ${my})" fill="var(--um-muted)" style="font:600 11px var(--um-sans, sans-serif)">${esc(yLabel)}</text></g>`,
    over: '',
  };
}

function quadrantValidate(model, view) {
  const out = [], I = sIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    ['x', 'y'].forEach(k => {
      if (p[k] != null && (typeof p[k] !== 'number' || p[k] < 0 || p[k] > 1)) {
        out.push({ level: 'error', rule: 'quadrant-range', path: `${at}.props.${k}`, ids: [id], message: `quadrant-range: ${sName(n)} ${k}=${jsonText(p[k])} must be in [0, 1]` });
      }
    });
  });
  return out;
}

const STRAT_QUADRANT = registerDiagramType('strat.quadrant', {
  title: '2x2 quadrant matrix',
  pack: 'strategy',
  elements: [
    { type: 'strat.Item', label: 'Item' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'strat.Move', label: 'Move' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'strat.Item': [
      { key: 'x', label: 'X (0..1)', kind: 'number' },
      { key: 'y', label: 'Y (0..1)', kind: 'number' },
      { key: 'size', label: 'Size', kind: 'number' },
    ],
  },
  layout: { run: quadrantLayout, rank: false },
  draw: quadrantDraw,
  validate: quadrantValidate,
  rules: QUAD_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: a 2x2 quadrant matrix of ${sPlural(I.ids.length, 'item')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id), p = S_P(n);
        return `${sName(n)} (${sNKind(n).toLowerCase()}) at (${Math.round(S_NUM(p.x, 0.5) * 100)}%, ${Math.round(S_NUM(p.y, 0.5) * 100)}%).`;
      }),
    ].join('\n');
  },
  rows: (model, view, id) => {
    const n = sIndex(model, sView(model, view)).N.get(id);
    if (!n) return [];
    const p = S_P(n);
    return [`X: ${Math.round(S_NUM(p.x, 0.5) * 100)}%`, `Y: ${Math.round(S_NUM(p.y, 0.5) * 100)}%`];
  },
  text: () => '',
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : stratM_clamp01((u - p * 0.5) / 0.4);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = reset ? 1 : stratM_clamp01((u - (i / Math.max(1, edges.length)) * 0.45) / 0.45);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: makeStrategyEdits('strat.Item', 'strat.Move', () => ({ props: { x: 0.5, y: 0.5 } })),
});

/* ============================================================================
   3. strat.radar — Multi-axis Radar / Spider Chart
   ============================================================================ */
const RADAR_RULES = {
  'radar-axes': 'a radar chart needs at least 3 axes to form a polygon',
  'radar-values': 'series values must be finite numbers within [0, max]',
};

function radarLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const cx = 320, cy = 260;
  const axes = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Axis');
  const series = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Series' || (n.type !== 'strat.Axis' && n.type !== 'uml.Comment'));
  const axisList = axes.length ? axes : ['Speed', 'Reliability', 'Security', 'Cost', 'UX'].map((label, i) => ({ id: `axis-${i}`, label, props: { max: 100 } }));
  const N = Math.max(3, axisList.length);
  const R = Math.max(175, N * 16);
  const rot = down ? 0 : -Math.PI / 2;
  const nodes = [];
  axes.forEach((ax, i) => {
    const ang = rot + (2 * Math.PI * i) / N;
    const pin = Array.isArray(pos[ax.id]) ? pos[ax.id] : null;
    const cos = Math.cos(ang), sin = Math.sin(ang);
    const px = r2(cx + cos * R), py = r2(cy + sin * R);
    const tx = r2(cx + cos * (R + 20) + (pin ? pin[0] * 24 : 0));
    const ty = r2(cy + sin * (R + 20) + (pin ? pin[1] * 24 : 0) + 4);
    const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
    const base = {
      id: ax.id, label: sName(ax), type: ax.type, k: 'file', shape: 'strat-marker', markerMode: 'radar-axis',
      tone: 'var(--um-muted)', px, py, tx, ty, anchor, mx: px, my: py, radius: 4,
      col: pin ? pin[0] : i, row: pin ? pin[1] : 0,
      aria: `${sNKind(ax)} ${sName(ax)}, max ${S_NUM(S_P(ax).max, 100)}`,
    };
    const sz = SHAPE['strat-marker'].size(base);
    const lx = anchor === 'end' ? tx - sz.w + 8 : anchor === 'middle' ? tx - sz.w / 2 : tx - 8;
    nodes.push({ ...base, ...sz, x: r2(lx), y: r2(ty - sz.h / 2 - 4) });
  });
  const polys = [];
  series.forEach((sr, idx) => {
    const p = S_P(sr), vals = S_OBJ(p.values) ? p.values : {};
    const pin = Array.isArray(pos[sr.id]) ? pos[sr.id] : null;
    const tone = sTone(p.tone, idx);
    const pts = axisList.map((ax, i) => {
      const ang = rot + (2 * Math.PI * i) / N;
      const max = Math.max(1e-6, S_NUM(S_P(ax).max, 100));
      const raw = vals[ax.id] ?? vals[sName(ax)] ?? S_NUM(p.value, 60);
      const frac = S_CLAMP(S_NUM(raw, 0) / max, 0, 1);
      return [r2(cx + Math.cos(ang) * R * frac), r2(cy + Math.sin(ang) * R * frac)];
    });
    polys.push({ id: sr.id, label: sName(sr), tone, pts });
    const base = {
      id: sr.id, label: sName(sr), type: sr.type || 'strat.Series', k: 'file', shape: 'strat-dot',
      tone, col: pin ? pin[0] : idx, row: pin ? pin[1] : 1, aria: `${sNKind(sr)} ${sName(sr)}`,
    };
    const sz = SHAPE['strat-dot'].size(base);
    nodes.push({ ...base, ...sz, x: r2(cx + R + 70 + (pin ? pin[0] * 24 : 0)), y: r2(80 + idx * 54 + (pin ? pin[1] * 24 : 0)) });
  });
  I.ids.map(id => I.N.get(id)).filter(n => n.type === 'uml.Comment').forEach((c, idx) => {
    nodes.push({ id: c.id, label: sName(c), type: c.type, k: 'file', shape: 'strat-card', tone: 'var(--um-slate)', w: 140, h: 42, x: 24, y: 24 + idx * 54, col: 0, row: 0, aria: `${sNKind(c)} ${sName(c)}` });
  });
  sFixOverlaps(nodes, 6);
  const rawEdges = I.lines.map(e => ({ id: e.id, type: e.type, from: e.from, to: e.to, label: e.label }));
  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: cx - R - 80, y: cy - R - 50, w: 2 * R + 240, h: 2 * R + 100 },
    legend: polys.map(p => sLegend(p.label, 'radar series', `<polygon points="4,12 10,3 20,5 24,13 12,14" fill="color-mix(in srgb, ${p.tone} 25%, transparent)" stroke="${p.tone}"/>`)),
    data: { radar: { cx, cy, R, N, rot, axes: axisList.map(a => sName(a)), polys } },
  });
}

function radarDraw(g) {
  const rd = g.radar;
  if (!rd) return { under: '', over: '' };
  const { cx, cy, R, N, rot, axes, polys } = rd;
  const rings = [0.2, 0.4, 0.6, 0.8, 1].map(f => {
    const pts = Array.from({ length: N }, (_, i) => {
      const a = rot + (2 * Math.PI * i) / N;
      return `${r2(cx + Math.cos(a) * R * f)},${r2(cy + Math.sin(a) * R * f)}`;
    }).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="var(--um-border)"/>`;
  }).join('');
  const spokes = axes.map((_, i) => {
    const a = rot + (2 * Math.PI * i) / N;
    return `<line x1="${cx}" y1="${cy}" x2="${r2(cx + Math.cos(a) * R)}" y2="${r2(cy + Math.sin(a) * R)}" stroke="var(--um-border-2)"/>`;
  }).join('');
  const shapes = polys.map(p => {
    const d = p.pts.map(([x, y]) => `${x},${y}`).join(' ');
    const dots = p.pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="var(--um-stage-bg)" stroke="${p.tone}" stroke-width="2"/>`).join('');
    return `<polygon points="${d}" fill="color-mix(in srgb, ${p.tone} 20%, transparent)" stroke="${p.tone}" stroke-width="2"/>${dots}`;
  }).join('');
  return { under: `<g class="radar-chart">${rings}${spokes}${shapes}</g>`, over: '' };
}

function radarValidate(model, view) {
  const out = [], I = sIndex(model, view);
  const axes = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Axis');
  if (axes.length > 0 && axes.length < 3) {
    out.push({ level: 'warning', rule: 'radar-axes', path: 'view.nodeIds', ids: axes.map(a => a.id), message: `radar-axes: only ${axes.length} axes defined (3+ recommended)` });
  }
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (n.type === 'strat.Series' && S_OBJ(p.values)) {
      Object.entries(p.values).forEach(([k, v]) => {
        if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
          out.push({ level: 'error', rule: 'radar-values', path: `${at}.props.values.${k}`, ids: [id], message: `radar-values: ${sName(n)} value for ${k} (${jsonText(v)}) must be a non-negative number` });
        }
      });
    }
  });
  return out;
}

const STRAT_RADAR = registerDiagramType('strat.radar', {
  title: 'radar / spider chart',
  pack: 'strategy',
  elements: [
    { type: 'strat.Axis', label: 'Axis' },
    { type: 'strat.Series', label: 'Series' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Compare', label: 'Compare' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Axis': [{ key: 'max', label: 'Max value', kind: 'number' }],
    'strat.Series': [{ key: 'tone', label: 'Tone', kind: 'text' }],
  },
  layout: { run: radarLayout, rank: false, pins: false }, // pins: false: a pin here was an offset by the layout's own arithmetic, no cell a drop names (a drag is put back)
  draw: radarDraw,
  validate: radarValidate,
  rules: RADAR_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    const axes = I.ids.filter(id => I.N.get(id).type === 'strat.Axis');
    const series = I.ids.filter(id => I.N.get(id).type === 'strat.Series');
    return [
      `${labelOr(V.title, V.id)}: a radar chart with ${sPlural(axes.length, 'axis')} and ${sPlural(series.length, 'series')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${sNKind(I.N.get(id)).toLowerCase()}).`),
    ].join('\n');
  },
  rows: (model, view, id) => {
    const n = sIndex(model, sView(model, view)).N.get(id);
    if (!n) return [];
    const p = S_P(n);
    if (n.type === 'strat.Axis') return [`Max: ${S_NUM(p.max, 100)}`];
    return Object.entries(S_OBJ(p.values) ? p.values : {}).map(([k, v]) => `${k}: ${v}`);
  },
  text: () => '',
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const rd = geo && geo.radar, cx = (rd && rd.cx) || 260, cy = (rd && rd.cy) || 210;
      svg.querySelectorAll('.radar-chart polygon').forEach((el, i) => {
        if (reset) { stratM_sty(el, 'opacity', ''); stratM_sty(el, 'transform', ''); stratM_sty(el, 'transformOrigin', ''); return; }
        const f = stratM_clamp01((u - i * 0.08) / 0.7);
        stratM_sty(el, 'transformOrigin', `${r2(cx)}px ${r2(cy)}px`);
        stratM_sty(el, 'transform', `scale(${r2(0.08 + 0.92 * f)})`);
        stratM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => stratM_sty(el, 'opacity', reset ? '1' : String(r2(0.25 + 0.75 * u))));
    },
  },
  edits: makeStrategyEdits('strat.Series', 'strat.Compare'),
});

/* ============================================================================
   4. strat.polar — Polar / Radial Lollipop Chart
   ============================================================================ */
const POLAR_RULES = {
  'polar-value': 'polar spoke values must be finite non-negative numbers',
};

function polarLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const items = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const maxVal = Math.max(1, maxOf(items.map(n => S_NUM(S_P(n).max, S_NUM(S_P(n).value, 100))), 1));
  const N = Math.max(1, items.length);
  const R = Math.max(170, N * 16);
  const cx = 320, cy = 260;
  const rot = down ? 0 : -Math.PI / 2;
  const stems = [];
  const nodes = items.map((n, i) => {
    const p = S_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
    const val = S_CLAMP(S_NUM(p.value, 50), 0, maxVal);
    const ang = p.angle != null && Number.isFinite(p.angle) ? (p.angle * Math.PI) / 180 + rot : rot + (2 * Math.PI * i) / N;
    const rad = 28 + (val / maxVal) * (R - 28);
    const cos = Math.cos(ang), sin = Math.sin(ang);
    const hx = r2(cx + cos * rad + (pin ? pin[0] * 24 : 0));
    const hy = r2(cy + sin * rad + (pin ? pin[1] * 24 : 0));
    const dotR = r2(5 + (val / maxVal) * 7);
    const tone = sTone(p.tone, i);
    stems.push({ x1: cx, y1: cy, x2: hx, y2: hy, tone });
    const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
    const lx = r2(hx + cos * (dotR + 10));
    const ly = r2(hy + sin * (dotR + 10) + 4);
    const base = {
      id: n.id, label: sName(n), type: n.type || 'strat.Spoke', k: 'file', shape: 'strat-marker', markerMode: 'polar-spoke',
      tone, radius: dotR, mx: hx, my: hy, lx, ly, anchor, col: pin ? pin[0] : i, row: pin ? pin[1] : 0, aria: `${sNKind(n)} ${sName(n)}: ${val} of ${maxVal}`,
    };
    const sz = SHAPE['strat-marker'].size(base);
    return { ...base, ...sz, x: r2(hx - dotR - 4), y: r2(hy - sz.h / 2) };
  });
  I.ids.map(id => I.N.get(id)).filter(n => n.type === 'uml.Comment').forEach((c, idx) => {
    nodes.push({ id: c.id, label: sName(c), type: c.type, k: 'file', shape: 'strat-card', tone: 'var(--um-slate)', w: 140, h: 40, x: 20, y: 20 + idx * 50, col: 0, row: 0, aria: `${sNKind(c)} ${sName(c)}` });
  });
  sFixOverlaps(nodes, 6);
  const pById = Object.fromEntries(nodes.map(n => [n.id, n]));
  const rawEdges = I.lines.map(e => {
    const s = pById[e.from], t = pById[e.to];
    const pts = s && t && s.mx != null && t.mx != null
      ? [[s.mx, s.my], [r2((s.mx + t.mx + cx) / 3), r2((s.my + t.my + cy) / 3)], [t.mx, t.my]]
      : undefined;
    return { id: e.id, type: e.type, from: e.from, to: e.to, ...(pts ? { pts } : {}), label: e.label };
  });
  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: cx - R - 70, y: cy - R - 40, w: 2 * R + 140, h: 2 * R + 80 },
    legend: [sLegend('Spoke', 'radial magnitude lollipop', '<line x1="4" y1="8" x2="20" y2="8" stroke="var(--um-cyan)" stroke-width="2"/><circle cx="20" cy="8" r="4" fill="var(--um-cyan)"/>')],
    data: { polar: { cx, cy, R, stems } },
  });
}

function polarDraw(g) {
  const pl = g.polar;
  if (!pl) return { under: '', over: '' };
  const { cx, cy, R, stems } = pl;
  const rings = [0.25, 0.5, 0.75, 1].map(f => `<circle cx="${cx}" cy="${cy}" r="${r2(R * f)}" fill="none" stroke="var(--um-border)" stroke-dasharray="3 3"/>`).join('');
  const lines = stems.map(s => `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${s.tone}" stroke-width="2.2"/>`).join('');
  return { under: `<g class="polar-chart">${rings}${lines}</g>`, over: '' };
}

function polarValidate(model, view) {
  const out = [], I = sIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.value != null && (typeof p.value !== 'number' || !Number.isFinite(p.value) || p.value < 0)) {
      out.push({ level: 'error', rule: 'polar-value', path: `${at}.props.value`, ids: [id], message: `polar-value: ${sName(n)} value ${jsonText(p.value)} must be >= 0` });
    }
  });
  return out;
}

const STRAT_POLAR = registerDiagramType('strat.polar', {
  title: 'polar / radial lollipop chart',
  pack: 'strategy',
  elements: [{ type: 'strat.Spoke', label: 'Spoke' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'strat.Relation', label: 'Relation' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Spoke': [{ key: 'value', label: 'Value', kind: 'number' }, { key: 'angle', label: 'Angle (deg)', kind: 'number' }],
  },
  layout: { run: polarLayout, rank: false, pins: false }, // pins: false: a pin here was an offset by the layout's own arithmetic, no cell a drop names (a drag is put back)
  draw: polarDraw,
  validate: polarValidate,
  rules: POLAR_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a polar lollipop chart of ${sPlural(I.ids.length, 'spoke')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${sNKind(I.N.get(id)).toLowerCase()}): ${S_NUM(S_P(I.N.get(id)).value, 0)}.`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = sIndex(model, sView(model, view)).N.get(id);
    return n ? [`Value: ${S_NUM(S_P(n).value, 0)}`] : [];
  },
  text: () => '',
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const pl = geo && geo.polar, cx = (pl && pl.cx) || 240, cy = (pl && pl.cy) || 210;
      const lines = [...svg.querySelectorAll('.polar-chart line')];
      lines.forEach((el, i) => {
        if (reset) { stratM_sty(el, 'opacity', ''); stratM_sty(el, 'transform', ''); stratM_sty(el, 'transformOrigin', ''); return; }
        const f = stratM_clamp01((u - (i / Math.max(1, lines.length)) * 0.45) / 0.45);
        stratM_sty(el, 'transformOrigin', `${r2(cx)}px ${r2(cy)}px`);
        stratM_sty(el, 'transform', `scale(${r2(0.06 + 0.94 * f)})`);
        stratM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.node[data-id]').forEach((el, i, arr) => {
        const f = reset ? 1 : stratM_clamp01((u - (i / Math.max(1, arr.length)) * 0.45) / 0.45);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: makeStrategyEdits('strat.Spoke', 'strat.Relation', () => ({ props: { value: 50 } })),
});

/* ============================================================================
   5. strat.journey — User Journey + Emotion Curve + Pain Points
   ============================================================================ */
const JOURNEY_RULES = {
  'journey-score': 'journey step emotion score must be a number in [-5, 5]',
  'journey-pain': 'steps with negative emotion score should flag painPoint or mitigation',
};

function journeyLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const stages = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Stage');
  const steps = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'strat.Stage' && n.type !== 'uml.Comment');
  const stepPitch = 180, baseX = 48, baseY = 48, curveBase = 240, amp = 46;
  const nodes = [];
  const families = [];
  const curvePts = [];
  const pains = [];
  const stageIdx = new Map(stages.map((s, i) => [s.id, i]));
  const orderedSteps = [...steps].sort((a, b) => {
    const sa = stageIdx.get(S_P(a).stage ?? a.parent) ?? 999;
    const sb = stageIdx.get(S_P(b).stage ?? b.parent) ?? 999;
    return sa - sb;
  });
  orderedSteps.forEach((st, i) => {
    const p = S_P(st), pin = Array.isArray(pos[st.id]) ? pos[st.id] : null;
    const score = S_CLAMP(S_NUM(p.score, 1), -5, 5);
    const pain = p.painPoint === true || st.type === 'strat.PainPoint' || score <= -2;
    const opp = p.opportunity === true || st.type === 'strat.Opportunity';
    const tone = pain ? 'var(--um-rose)' : score >= 2 ? 'var(--um-green)' : 'var(--um-cyan)';
    const col = pin ? pin[0] : i;
    const base = {
      id: st.id, label: sName(st), sub: S_HAS(p.actor) ? `${p.actor} · ${score >= 0 ? '+' : ''}${score}` : `Score: ${score >= 0 ? '+' : ''}${score}`,
      type: st.type || 'strat.Step', k: 'file', shape: 'strat-card', pain, opportunity: opp, tone, col, row: 0,
      aria: `${sNKind(st)} ${sName(st)}, score ${score}${pain ? ', pain point' : ''}`,
    };
    const sz = SHAPE['strat-card'].size(base);
    const x = down ? baseX + 180 : baseX + col * stepPitch;
    const y = down ? baseY + col * 110 : baseY + 48;
    nodes.push({ ...base, ...sz, x: r2(x), y: r2(y) });
    const cx = down ? r2(baseX + 90 + (score / 5) * amp) : r2(x + sz.w / 2);
    const cy = down ? r2(y + sz.h / 2) : r2(curveBase - (score / 5) * amp);
    curvePts.push([cx, cy, pain, tone, score, opp]);
    if (pain) pains.push({ x: cx, y: cy, label: sName(st) });
  });
  // Group stage boxes around steps when stages exist
  stages.forEach((sg, i) => {
    const kids = nodes.filter(n => {
      const raw = I.N.get(n.id);
      return (S_P(raw).stage === sg.id || raw.parent === sg.id);
    });
    const x = kids.length ? minOf(kids.map(k => k.x), baseX + i * stepPitch) - 10 : baseX + i * stepPitch;
    const y = kids.length ? minOf(kids.map(k => k.y), baseY) - 34 : baseY;
    const maxX = kids.length ? maxOf(kids.map(k => k.x + k.w), x + 150) + 10 : x + 150;
    const maxY = kids.length ? maxOf(kids.map(k => k.y + k.h), y + 90) + 10 : y + 90;
    families.push({ id: sg.id, label: sName(sg), title: sName(sg), shape: 'strat-stage-chevron', tone: sTone(S_P(sg).tone, i), nodeIds: kids.map(k => k.id), x: r2(x), y: r2(y), w: r2(maxX - x), h: r2(maxY - y) });
  });
  const rawEdges = I.lines.length
    ? I.lines.map(e => ({ id: e.id, type: e.type, from: e.from, to: e.to, label: e.label }))
    : orderedSteps.slice(1).map((st, i) => ({ id: `j-${i}`, type: 'strat.Flow', from: orderedSteps[i].id, to: st.id }));
  return sFinishGeo(nodes, rawEdges, model, view, {
    families,
    bounds: down
      ? { x: baseX, y: baseY, w: 420, h: Math.max(240, orderedSteps.length * 110 + 40) }
      : { x: baseX, y: baseY, w: Math.max(360, orderedSteps.length * stepPitch), h: curveBase + amp + 36 },
    legend: [
      sLegend('Step', 'journey touchpoint', '<rect x="3" y="3" width="22" height="10" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      sLegend('Pain point', 'negative emotion hotspot', '<circle cx="14" cy="8" r="5" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="2"/>'),
      sLegend('Emotion curve', 'sentiment across stages', '<path d="M2 12Q10 2 16 9T26 5" fill="none" stroke="var(--um-accent)" stroke-width="1.8"/>'),
    ],
    data: { journey: { curvePts, pains, curveBase, down, minX: baseX, maxX: Math.max(baseX + 300, baseX + orderedSteps.length * stepPitch - 20) } },
  });
}

function journeyDraw(g) {
  const j = g.journey;
  if (!j || !j.curvePts.length) return { under: '', over: '' };
  const pts = j.curvePts;
  const baseline = j.down
    ? `<line x1="${r2(g.bounds.x + 90)}" y1="${g.bounds.y + 20}" x2="${r2(g.bounds.x + 90)}" y2="${g.bounds.y + g.bounds.h - 20}" stroke="var(--um-border)" stroke-dasharray="4 4"/>`
    : `<line x1="${j.minX}" y1="${j.curveBase}" x2="${j.maxX}" y2="${j.curveBase}" stroke="var(--um-border)" stroke-dasharray="4 4"/>`;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const mx = r2((x0 + x1) / 2), my = r2((y0 + y1) / 2);
    d += j.down ? ` C${x0} ${my} ${x1} ${my} ${x1} ${y1}` : ` C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`;
  }
  const dots = pts.map(([x, y, pain, tone, score = 0, opp]) => {
    const r = pain ? 10 : 8.5;
    const mouth = score >= 2
      ? `M${r2(x - 3.5)} ${r2(y + 1.5)}Q${x} ${r2(y + 5.5)} ${r2(x + 3.5)} ${r2(y + 1.5)}`
      : score <= -2
        ? `M${r2(x - 3.5)} ${r2(y + 4)}Q${x} ${r2(y + 0.5)} ${r2(x + 3.5)} ${r2(y + 4)}`
        : `M${r2(x - 3)} ${r2(y + 2.5)}H${r2(x + 3)}`;
    const spike = pain ? `<polygon points="${x},${r2(y - r - 6)} ${r2(x - 4)},${r2(y - r + 1)} ${r2(x + 4)},${r2(y - r + 1)}" fill="var(--um-rose)"/>` : '';
    const oppMark = opp ? `<circle cx="${r2(x + r)}" cy="${r2(y - r)}" r="3.5" fill="var(--um-green)" stroke="var(--um-panel)" stroke-width="1"/>` : '';
    return `${spike}<circle cx="${x}" cy="${y}" r="${r}" fill="${pain ? 'var(--um-rose-f)' : 'var(--um-panel)'}" stroke="${tone}" stroke-width="2"/>`
      + `<circle cx="${r2(x - 2.6)}" cy="${r2(y - 2)}" r="1" fill="${tone}"/><circle cx="${r2(x + 2.6)}" cy="${r2(y - 2)}" r="1" fill="${tone}"/>`
      + `<path d="${mouth}" fill="none" stroke="${tone}" stroke-width="1.3" stroke-linecap="round"/>${oppMark}`;
  }).join('');
  return { under: `<g class="journey-curve">${baseline}<path d="${d}" fill="none" stroke="var(--um-accent)" stroke-width="2.4"/>${dots}</g>`, over: '' };
}

function journeyValidate(model, view) {
  const out = [], I = sIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.score != null && (typeof p.score !== 'number' || p.score < -5 || p.score > 5)) {
      out.push({ level: 'error', rule: 'journey-score', path: `${at}.props.score`, ids: [id], message: `journey-score: ${sName(n)} score ${jsonText(p.score)} must be in [-5, 5]` });
    } else if (typeof p.score === 'number' && p.score <= -2 && p.painPoint !== true && !S_HAS(p.mitigation)) {
      out.push({ level: 'warning', rule: 'journey-pain', path: at, ids: [id], message: `journey-pain: ${sName(n)} has low score ${p.score}; mark painPoint: true or add mitigation` });
    }
  });
  return out;
}

const STRAT_JOURNEY = registerDiagramType('strat.journey', {
  title: 'user journey map',
  pack: 'strategy',
  elements: [
    { type: 'strat.Stage', label: 'Stage' },
    { type: 'strat.Step', label: 'Step' },
    { type: 'strat.PainPoint', label: 'Pain point' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Flow', label: 'Flow' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Step': [{ key: 'score', label: 'Emotion (-5..5)', kind: 'number' }, { key: 'painPoint', label: 'Pain point', kind: 'bool' }, { key: 'actor', label: 'Actor', kind: 'text' }],
  },
  layout: { run: journeyLayout, rank: false },
  draw: journeyDraw,
  validate: journeyValidate,
  rules: JOURNEY_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a user journey map of ${sPlural(I.ids.length, 'element')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id), p = S_P(n);
        return `${sName(n)} (${sNKind(n).toLowerCase()})${p.score != null ? ` (emotion ${p.score})` : ''}${p.painPoint ? ' [pain point]' : ''}.`;
      })].join('\n');
  },
  rows: (model, view, id) => {
    const n = sIndex(model, sView(model, view)).N.get(id);
    if (!n) return [];
    const p = S_P(n);
    return [p.score != null ? `Score: ${p.score}` : '', p.painPoint ? 'Pain point' : ''].filter(Boolean);
  },
  text: () => '',
  motion: {
    archetype: 'timeline-sweep',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 440); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const j = geo && geo.journey, nodes = (geo && geo.nodes) || [];
      const minP = j && j.down ? Math.min(0, minOf(nodes.map(n => n.y || 0), 0)) : ((j && j.minX) || 0);
      const span = j && j.down ? Math.max(1, maxOf(nodes.map(n => (n.y || 0) - minP), 1)) : Math.max(1, ((j && j.maxX) || 360) - minP);
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.journey-curve path[stroke-width="2.4"]').forEach(p => {
        if (reset) { stratM_sty(p, 'strokeDasharray', ''); stratM_sty(p, 'strokeDashoffset', ''); stratM_sty(p, 'opacity', ''); return; }
        if (typeof /** @type {any} */ (p).getTotalLength === 'function') {
          const len = /** @type {any} */ (p).getTotalLength() || 1;
          stratM_sty(p, 'strokeDasharray', String(r2(len)));
          stratM_sty(p, 'strokeDashoffset', String(r2(len * (1 - u))));
        } else {
          stratM_sty(p, 'opacity', String(r2(0.2 + 0.8 * u)));
        }
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const posVal = n ? (j && j.down ? (n.y || 0) : (n.x || 0)) : minP;
        const p = stratM_clamp01((posVal - minP) / span);
        const f = reset ? 1 : stratM_clamp01((u - p * 0.65) / 0.3);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i, arr) => {
        const f = reset ? 1 : stratM_clamp01((u - (i / Math.max(1, arr.length)) * 0.6) / 0.35);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: makeStrategyEdits('strat.Step', 'strat.Flow', () => ({ props: { score: 1 } })),
});

/* ============================================================================
   6. strat.story-map — User Story Map (Backbone + Release Cut Lines)
   ============================================================================ */
const STORY_RULES = {
  'story-orphan': 'stories should belong to a parent task or activity',
  'story-release': 'story release should name a declared release when releases are listed',
};

function storyMapLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const acts = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Activity');
  const tasks = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Task');
  const stories = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Story' || (!['strat.Activity', 'strat.Task', 'strat.Release', 'uml.Comment'].includes(n.type)));
  const relNames = [...new Set([
    ...I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Release').map(r => sName(r)),
    ...stories.map(s => S_P(s).release || 'Release 1'),
  ])];
  if (!relNames.length) relNames.push('Release 1');
  const colW = 166, rowH = 64, padX = 110, padY = 36;
  const cols = tasks.length ? tasks : acts.length ? acts : stories.slice(0, 1);
  const colIdx = new Map(cols.map((c, i) => [c.id, i]));
  const nodes = [];
  acts.forEach((a, i) => {
    const pin = Array.isArray(pos[a.id]) ? pos[a.id] : null;
    const kids = tasks.filter(t => t.parent === a.id);
    const c0 = pin ? pin[0] : (kids.length ? minOf(kids.map(k => colIdx.get(k.id) ?? i), i) : i);
    const span = Math.max(1, kids.length);
    const w = span * colW - 14, h = 40;
    const x = down ? padX : padX + c0 * colW, y = down ? padY + c0 * rowH : padY;
    nodes.push({ id: a.id, label: sName(a), type: a.type, k: 'file', shape: 'strat-card', cardKind: 'chevron', tone: 'var(--um-violet)', w, h, x: r2(x), y: r2(y), col: c0, row: 0, aria: `${sNKind(a)} ${sName(a)}` });
  });
  tasks.forEach((t, i) => {
    const pin = Array.isArray(pos[t.id]) ? pos[t.id] : null;
    const c = pin ? pin[0] : i;
    const x = down ? padX + 180 : padX + c * colW, y = down ? padY + c * rowH : padY + 54;
    nodes.push({ id: t.id, label: sName(t), type: t.type, k: 'file', shape: 'strat-card', tone: 'var(--um-cyan)', w: colW - 14, h: 40, x: r2(x), y: r2(y), col: c, row: 1, aria: `${sNKind(t)} ${sName(t)}` });
  });
  const releaseY = new Map();
  let curY = padY + (acts.length ? 54 : 0) + (tasks.length ? 54 : 0) + 16;
  const cutLines = [];
  relNames.forEach((rName, ri) => {
    releaseY.set(rName, curY);
    const inRel = stories.filter(s => (S_P(s).release || 'Release 1') === rName);
    const maxPerCol = Math.max(1, maxOf(cols.map(c => inRel.filter(s => (s.parent || S_P(s).task) === c.id).length), 1));
    const laneH = maxPerCol * rowH + 16;
    cutLines.push({ name: rName, y: curY - 10, h: laneH, ri });
    const slotCounts = new Map();
    inRel.forEach((s, si) => {
      const pin = Array.isArray(pos[s.id]) ? pos[s.id] : null;
      const pid = s.parent || S_P(s).task;
      const ci = pin ? pin[0] : (colIdx.has(pid) ? colIdx.get(pid) : si % Math.max(1, cols.length));
      const slot = pin ? pin[1] : (slotCounts.get(ci) || 0);
      if (!pin) slotCounts.set(ci, slot + 1);
      const x = down ? padX + 360 + ri * colW : padX + ci * colW;
      const y = down ? padY + (ci + slot) * rowH : curY + slot * rowH;
      const pts = S_P(s).points != null ? `${S_P(s).points} pts` : undefined;
      nodes.push({ id: s.id, label: sName(s), sub: pts, type: s.type || 'strat.Story', k: 'file', shape: 'strat-card', cardKind: 'sticky', stickyTone: S_P(s).tone, stickyIdx: ri, tone: sTone(S_P(s).tone, ri), w: colW - 14, h: pts ? 52 : 44, x: r2(x), y: r2(y), col: ci, row: 2 + ri, aria: `${sNKind(s)} ${sName(s)} (${rName})` });
    });
    curY += maxPerCol * rowH + 20;
  });
  sFixOverlaps(nodes, 6, 'y');
  return sFinishGeo(nodes, I.lines.map(e => ({ id: e.id, type: e.type, from: e.from, to: e.to, label: e.label })), model, view, {
    bounds: { x: 20, y: padY - 10, w: Math.max(400, padX + cols.length * colW), h: Math.max(240, curY - padY + 20) },
    legend: [
      sLegend('Activity', 'backbone goal', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-violet-f)" stroke="var(--um-violet)"/>'),
      sLegend('Task', 'backbone step', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      sLegend('Release cut', 'scope slice divider', '<line x1="2" y1="8" x2="26" y2="8" stroke="var(--um-rose)" stroke-dasharray="4 3" stroke-width="1.6"/>'),
    ],
    data: { storyMap: { cutLines, down, minX: 20, maxX: Math.max(420, padX + cols.length * colW + 20) } },
  });
}

function storyMapDraw(g) {
  const sm = g.storyMap;
  if (!sm) return { under: '', over: '' };
  const cuts = sm.cutLines.map(c =>
    `<rect x="${sm.minX}" y="${r2(c.y)}" width="${r2(sm.maxX - sm.minX)}" height="${r2(c.h || 72)}" rx="8" fill="color-mix(in srgb, ${sTone(null, c.ri)} 4%, transparent)"/>`
    + `<line x1="${sm.minX}" y1="${r2(c.y)}" x2="${sm.maxX}" y2="${r2(c.y)}" stroke="var(--um-rose)" stroke-dasharray="6 4" stroke-width="1.4"/>`
    + `<rect x="${sm.minX + 6}" y="${r2(c.y + 4)}" width="${Math.max(54, Math.ceil(textW(c.name, 9.5) + 14))}" height="16" rx="8" fill="var(--um-panel)" stroke="var(--um-rose)" stroke-width="1"/>`
    + `<text x="${sm.minX + 13}" y="${r2(c.y + 15)}" fill="var(--um-rose)" style="font:700 9.5px var(--um-mono, monospace)">${esc(c.name)}</text>`
  ).join('');
  return { under: `<g class="story-cuts">${cuts}</g>`, over: '' };
}

function storyMapValidate(model, view) {
  const out = [], I = sIndex(model, view);
  const parents = new Set(I.ids.filter(id => ['strat.Activity', 'strat.Task'].includes(I.N.get(id).type)));
  const rels = new Set(I.ids.filter(id => I.N.get(id).type === 'strat.Release').map(id => sName(I.N.get(id))));
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (n.type === 'strat.Story') {
      const pid = n.parent || p.task;
      if (!pid || !parents.has(pid)) {
        out.push({ level: 'warning', rule: 'story-orphan', path: at, ids: [id], message: `story-orphan: story ${sName(n)} is not attached to a shown task` });
      }
      if (rels.size && p.release && !rels.has(p.release)) {
        out.push({ level: 'warning', rule: 'story-release', path: `${at}.props.release`, ids: [id], message: `story-release: release ${jsonText(p.release)} is not listed` });
      }
    }
  });
  return out;
}

const STRAT_STORY_MAP = registerDiagramType('strat.story-map', {
  title: 'user story map',
  pack: 'strategy',
  elements: [
    { type: 'strat.Activity', label: 'Activity' },
    { type: 'strat.Task', label: 'Task' },
    { type: 'strat.Story', label: 'Story' },
    { type: 'strat.Release', label: 'Release' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Dependency', label: 'Dependency' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Story': [{ key: 'release', label: 'Release', kind: 'text' }, { key: 'points', label: 'Points', kind: 'number' }],
  },
  layout: { run: storyMapLayout, rank: false },
  draw: storyMapDraw,
  validate: storyMapValidate,
  rules: STORY_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a user story map of ${sPlural(I.ids.length, 'item')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${sNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = sIndex(model, sView(model, view)).N.get(id);
    if (!n) return [];
    const p = S_P(n);
    return [p.release ? `Release: ${p.release}` : '', p.points != null ? `Points: ${p.points}` : ''].filter(Boolean);
  },
  text: () => '',
  motion: {
    archetype: 'timeline-sweep',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 440); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const maxRow = Math.max(1, maxOf(nodes.map(n => n.row || 0), 1));
      const maxCol = Math.max(1, maxOf(nodes.map(n => n.col || 0), 1));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset || !n) { stratM_sty(el, 'opacity', '1'); return; }
        // Backbone (row 0) then release slices descending
        const p = ((n.row || 0) / maxRow) * 0.55 + ((n.col || 0) / maxCol) * 0.25;
        const f = stratM_clamp01((u - p) / 0.25);
        stratM_sty(el, 'opacity', String(r2(0.22 + 0.78 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = reset ? 1 : stratM_clamp01((u - (i / Math.max(1, edges.length)) * 0.5) / 0.4);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: makeStrategyEdits('strat.Story', 'strat.Dependency', () => ({ props: { release: 'Release 1' } })),
});

/* ============================================================================
   7. strat.causal-loop / strat.venn / strat.pyramid / strat.funnel
      + strat.loop-venn-pyramid backward-compatible alias
   ============================================================================ */
const LVP_MODES = ['loop', 'venn', 'pyramid', 'funnel'];
const LVP_RULES = {
  'lvp-mode': 'mode must be one of loop, venn, pyramid or funnel',
  'lvp-items': 'diagram should contain at least 2 elements',
};

function lvpLayout(model, view, { pos = {} } = {}, defaultMode = 'loop') {
  const I = sIndex(model, view);
  const mode = String((view && (view.mode || view.notation || S_P(view).mode)) || defaultMode).toLowerCase();
  const down = view.direction === 'down';
  const items = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const cx = 320, cy = 240, N = Math.max(1, items.length);
  const nodes = [];
  const bg = { mode, circles: [], tiers: [], necks: [], arcs: [], polarities: [], delays: [], loopBadge: null, cx, cy };

  if (mode === 'venn') {
    const r = 115, spread = N <= 2 ? 75 : 70;
    const rot = down ? 0 : -Math.PI / 2;
    items.forEach((n, i) => {
      const pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const ang = (2 * Math.PI * i) / N + rot;
      const x0 = cx + (N === 1 ? 0 : Math.cos(ang) * spread) + (pin ? pin[0] * 24 : 0);
      const y0 = cy + (N === 1 ? 0 : Math.sin(ang) * spread) + (pin ? pin[1] * 24 : 0);
      const lx = x0 + (N === 1 ? 0 : Math.cos(ang) * 44);
      const ly = y0 + (N === 1 ? 0 : Math.sin(ang) * 44);
      const tone = sTone(S_P(n).tone, i);
      bg.circles.push({ x: r2(x0), y: r2(y0), r, tone });
      const base = { id: n.id, label: sName(n), type: n.type || 'strat.Set', k: 'file', shape: 'strat-marker', markerMode: 'venn-label', tone, col: pin ? pin[0] : i, row: pin ? pin[1] : 0, aria: `${sNKind(n)} ${sName(n)}` };
      const sz = SHAPE['strat-marker'].size(base);
      nodes.push({ ...base, ...sz, x: r2(lx - sz.w / 2), y: r2(ly - sz.h / 2) });
    });
  } else if (mode === 'pyramid' || mode === 'funnel') {
    const maxW = 450, minW = 168, tierH = 48, gap = I.lines.length ? 26 : 10;
    const topY = 48;
    const tiersInfo = items.map((n, i) => {
      const pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const t0 = i / Math.max(1, N), t1 = (i + 0.85) / Math.max(1, N);
      const wTop = mode === 'funnel' ? maxW - t0 * (maxW - minW) : minW + t0 * (maxW - minW);
      const wBot = mode === 'funnel' ? maxW - t1 * (maxW - minW) : minW + t1 * (maxW - minW);
      const y = topY + i * (tierH + gap) + (pin ? pin[1] * 24 : 0);
      const tone = sTone(S_P(n).tone, i);
      const p = S_P(n);
      const pct = p.pct ?? p.percent ?? p.rate ?? (mode === 'funnel' ? Math.round((wTop / maxW) * 100) : undefined);
      const nodeW = r2(mode === 'funnel' ? wTop : wBot);
      const nx = r2(cx - nodeW / 2 + (pin ? pin[0] * 24 : 0));
      nodes.push({
        id: n.id, label: sName(n), type: n.type || 'strat.Tier', k: 'file', shape: 'strat-trapezoid',
        wTop: r2(wTop), wBot: r2(wBot), pct, tone,
        w: nodeW, h: tierH, x: nx, y: r2(y), col: pin ? pin[0] : 0, row: pin ? pin[1] : i,
        aria: `${sNKind(n)} ${sName(n)} (tier ${i + 1})`,
      });
      return { y: r2(y), h: tierH, wTop: r2(wTop), wBot: r2(wBot), pct, val: S_NUM(p.value, 0) };
    });
    if (mode === 'funnel') {
      for (let i = 0; i < tiersInfo.length - 1; i++) {
        const a = tiersInfo[i], b = tiersInfo[i + 1];
        const drop = a.val > 0 && b.val > 0 ? `${Math.round((b.val / a.val) * 100)}%` : `${Math.round((b.wTop / Math.max(1, a.wTop)) * 100)}%`;
        bg.necks.push({ x: cx, y: r2(a.y + a.h + gap / 2 + 3), text: drop });
      }
    }
  } else {
    // causal loop / flywheel
    const rx = Math.max(down ? 140 : 190, N * 26), ry = Math.max(down ? 170 : 130, N * 20);
    items.forEach((n, i) => {
      const pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const ang = (2 * Math.PI * i) / N - Math.PI / 2;
      const nx = cx + Math.cos(ang) * rx + (pin ? pin[0] * 24 : 0);
      const ny = cy + Math.sin(ang) * ry + (pin ? pin[1] * 24 : 0);
      const tone = sTone(S_P(n).tone, i);
      const base = { id: n.id, label: sName(n), type: n.type || 'strat.Stage', k: 'file', shape: 'strat-marker', markerMode: 'loop-var', tone, col: pin ? pin[0] : i, row: pin ? pin[1] : 0, aria: `${sNKind(n)} ${sName(n)}` };
      const sz = SHAPE['strat-marker'].size(base);
      nodes.push({ ...base, ...sz, x: r2(nx - sz.w / 2), y: r2(ny - sz.h / 2), lx: r2(nx), ly: r2(ny), ang });
    });
    bg.rx = rx; bg.ry = ry;
    sFixOverlaps(nodes, 6);
  }

  const rawList = I.lines.length
    ? I.lines
    : (mode === 'loop' && items.length >= 2)
      ? items.map((n, i) => ({ id: `loop-${i}`, type: 'strat.Reinforce', from: n.id, to: items[(i + 1) % items.length].id }))
      : [];
  const lById = Object.fromEntries(nodes.map(n => [n.id, n]));
  const idxOf = new Map(nodes.map((n, i) => [n.id, i]));
  const trapRight = nd => r2(nd.x + nd.w / 2 + ((nd.wTop ?? nd.w) + (nd.wBot ?? nd.w)) / 4);
  let negCount = 0, fbSlot = 0;
  const rawEdges = rawList.map(e => {
    const s = lById[e.from], t = lById[e.to], ep = S_P(e);
    if (mode === 'loop' && s && t && s !== t) {
      const sx = s.lx ?? s.x + s.w / 2, sy = s.ly ?? s.y + s.h / 2;
      const tx = t.lx ?? t.x + t.w / 2, ty = t.ly ?? t.y + t.h / 2;
      const mx = (sx + tx) / 2, my = (sy + ty) / 2;
      const vx = mx - cx, vy = my - cy, vl = Math.hypot(vx, vy) || 1;
      const bx = r2(mx + (vx / vl) * 28), by = r2(my + (vy / vl) * 28);
      const [p0, p1] = sClipPts(sx, sy, 14, tx, ty, 14);
      const pol = ep.polarity || (e.type === 'strat.Balance' ? '-' : '+');
      if (pol === '-') negCount++;
      bg.polarities.push({ x: r2(bx * 0.22 + p1[0] * 0.78 + (vx / vl) * 10), y: r2(by * 0.22 + p1[1] * 0.78 + (vy / vl) * 10), text: String(pol) });
      if (ep.delay === true) {
        const dx = p1[0] - bx, dy = p1[1] - by, dl = Math.hypot(dx, dy) || 1;
        bg.delays.push({ x: r2(bx), y: r2(by), ux: -dy / dl, uy: dx / dl });
      }
      return { id: e.id, type: e.type, from: e.from, to: e.to, label: e.label, pts: [p0, [bx, by], p1] };
    }
    if ((mode === 'pyramid' || mode === 'funnel') && s && t && s !== t) {
      const si = idxOf.get(s.id) ?? -1, ti = idxOf.get(t.id) ?? -1;
      if (si >= 0 && ti === si + 1 && s.y + s.h <= t.y) {
        return { id: e.id, type: e.type, from: e.from, to: e.to, label: e.label, pts: [[r2(s.x + s.w / 2), r2(s.y + s.h)], [r2(t.x + t.w / 2), r2(t.y)]] };
      }
      const sideX = r2(cx + 210 + 36 + fbSlot++ * 28);
      const syMid = r2(s.y + s.h / 2), tyMid = r2(t.y + t.h / 2);
      return { id: e.id, type: e.type, from: e.from, to: e.to, label: e.label, pts: [[trapRight(s), syMid], [sideX, syMid], [sideX, tyMid], [trapRight(t), tyMid]] };
    }
    return { id: e.id, type: e.type, from: e.from, to: e.to, label: e.label };
  });
  if (mode === 'loop') {
    const isBal = negCount % 2 === 1;
    bg.loopBadge = isBal ? '↺ B' : '↻ R';
  }

  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: 40, y: 30, w: 560, h: Math.max(380, items.length * 58 + 60) },
    legend: [
      sLegend(mode === 'venn' ? 'Set' : mode === 'pyramid' ? 'Tier' : mode === 'funnel' ? 'Stage' : 'Flywheel', `${mode} element`, '<circle cx="14" cy="8" r="6" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
    ],
    data: { lvp: bg },
  });
}

function lvpDraw(g) {
  const d = g.lvp;
  if (!d) return { under: '', over: '' };
  if (d.mode === 'venn') {
    const cs = d.circles.map(c => `<circle cx="${c.x}" cy="${c.y}" r="${c.r}" fill="color-mix(in srgb, ${c.tone} 16%, transparent)" stroke="${c.tone}" stroke-width="2"/>`).join('');
    return { under: `<g class="venn-sets">${cs}</g>`, over: '' };
  }
  if (d.mode === 'pyramid' || d.mode === 'funnel') {
    const necks = (d.necks || []).map(nk =>
      `<rect x="${r2(nk.x - 18)}" y="${r2(nk.y - 10)}" width="36" height="14" rx="7" fill="var(--um-panel)" stroke="var(--um-border-2)" stroke-width="1"/>`
      + `<text x="${nk.x}" y="${nk.y}" text-anchor="middle" fill="var(--um-accent)" style="font:700 8.5px var(--um-mono, monospace)">${esc(nk.text)}</text>`
    ).join('');
    return { under: '', over: necks ? `<g class="funnel-necks">${necks}</g>` : '' };
  }
  const pols = (d.polarities || []).map(p =>
    `<circle cx="${p.x}" cy="${p.y}" r="8" fill="var(--um-panel)" stroke="${p.text === '-' ? 'var(--um-rose)' : 'var(--um-green)'}" stroke-width="1.2"/>`
    + `<text x="${p.x}" y="${r2(p.y + 3.5)}" text-anchor="middle" fill="${p.text === '-' ? 'var(--um-rose)' : 'var(--um-green)'}" style="font:700 10.5px var(--um-mono, monospace)">${esc(p.text)}</text>`
  ).join('');
  const dels = (d.delays || []).map(dl =>
    `<line x1="${r2(dl.x - dl.ux * 5 - 2)}" y1="${r2(dl.y - dl.uy * 5)}" x2="${r2(dl.x + dl.ux * 5 - 2)}" y2="${r2(dl.y + dl.uy * 5)}" stroke="var(--um-amber)" stroke-width="2"/>`
    + `<line x1="${r2(dl.x - dl.ux * 5 + 2)}" y1="${r2(dl.y - dl.uy * 5)}" x2="${r2(dl.x + dl.ux * 5 + 2)}" y2="${r2(dl.y + dl.uy * 5)}" stroke="var(--um-amber)" stroke-width="2"/>`
  ).join('');
  const badge = d.loopBadge
    ? `<circle cx="${d.cx}" cy="${d.cy}" r="20" fill="var(--um-panel)" stroke="var(--um-accent)" stroke-width="1.6"/><text x="${d.cx}" y="${r2(d.cy + 4)}" text-anchor="middle" fill="var(--um-accent)" style="font:700 12px var(--um-mono, monospace)">${esc(d.loopBadge)}</text>`
    : '';
  return {
    under: `<g class="flywheel-ring"><ellipse cx="${d.cx}" cy="${d.cy}" rx="${d.rx}" ry="${d.ry}" fill="none" stroke="var(--um-border)" stroke-dasharray="6 4" stroke-width="1.4"/>${badge}</g>`,
    over: pols || dels ? `<g class="loop-marks">${pols}${dels}</g>` : '',
  };
}

function lvpValidate(model, view, defaultMode = 'loop') {
  const out = [], I = sIndex(model, view);
  const mode = String((view && (view.mode || view.notation || S_P(view).mode)) || defaultMode).toLowerCase();
  if (!LVP_MODES.includes(mode)) {
    out.push({ level: 'warning', rule: 'lvp-mode', path: 'view.mode', ids: [], message: `lvp-mode: mode ${jsonText(mode)} is not loop, venn, pyramid or funnel` });
  }
  if (I.ids.length < 2) {
    out.push({ level: 'warning', rule: 'lvp-items', path: 'view.nodeIds', ids: I.ids, message: `lvp-items: expected at least 2 elements, found ${I.ids.length}` });
  }
  return out;
}

const lvpDescribe = (defaultMode) => (model, viewId) => {
  const V = sView(model, viewId);
  if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
  const I = sIndex(model, V);
  const mode = V.mode || V.notation || S_P(V).mode || defaultMode;
  return [`${labelOr(V.title, V.id)}: a ${mode} diagram of ${sPlural(I.ids.length, 'element')}.`,
    ...I.ids.map(id => `${sName(I.N.get(id))} (${sNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
};

const lvpRows = (model, view, id) => {
  const n = sIndex(model, sView(model, view)).N.get(id);
  if (!n) return [];
  const p = S_P(n), out = [];
  if (p.weight != null) out.push(`Weight: ${p.weight}`);
  if (p.value != null) out.push(`Value: ${p.value}`);
  if (p.pct != null) out.push(`Rate: ${p.pct}%`);
  return out;
};

registerDiagramType('strat.causal-loop', {
  title: 'causal loop / flywheel diagram',
  pack: 'strategy',
  elements: [
    { type: 'strat.Variable', label: 'Variable' },
    { type: 'strat.Stage', label: 'Stage' },
    { type: 'strat.Node', label: 'Node' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'strat.Reinforce', label: 'Reinforce (+)' },
    { type: 'strat.Balance', label: 'Balance (-)' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'strat.Variable': [{ key: 'tone', label: 'Tone', kind: 'text' }, { key: 'weight', label: 'Weight', kind: 'number' }],
    'strat.Stage': [{ key: 'tone', label: 'Tone', kind: 'text' }, { key: 'weight', label: 'Weight', kind: 'number' }],
    'strat.Node': [{ key: 'tone', label: 'Tone', kind: 'text' }, { key: 'weight', label: 'Weight', kind: 'number' }],
    'strat.Reinforce': [{ key: 'polarity', label: 'Polarity (+ / -)', kind: 'text' }, { key: 'delay', label: 'Delay', kind: 'bool' }],
    'strat.Balance': [{ key: 'polarity', label: 'Polarity (+ / -)', kind: 'text' }, { key: 'delay', label: 'Delay', kind: 'bool' }],
  },
  layout: { run: (model, view, opts) => lvpLayout(model, view, opts, 'loop'), rank: false, pins: false }, // pins: false: a pin here was an offset by the layout's own arithmetic, no cell a drop names (a drag is put back)
  draw: lvpDraw,
  validate: (model, view) => lvpValidate(model, view, 'loop'),
  rules: LVP_RULES,
  describe: lvpDescribe('loop'),
  rows: lvpRows,
  text: () => '',
  motion: {
    archetype: 'loop-circulation',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    ambient: stratM_loopAmbient,
    interact: stratM_loopInteract,
    scrub: stratM_loopScrub,
  },
  edits: makeStrategyEdits('strat.Variable', 'strat.Reinforce'),
});

registerDiagramType('strat.venn', {
  title: 'Venn diagram',
  pack: 'strategy',
  elements: [
    { type: 'strat.Set', label: 'Set' },
    { type: 'strat.Node', label: 'Node' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'strat.Intersection', label: 'Intersection' },
    { type: 'strat.Relation', label: 'Relation' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'strat.Set': [{ key: 'tone', label: 'Tone', kind: 'text' }, { key: 'weight', label: 'Weight', kind: 'number' }],
    'strat.Node': [{ key: 'tone', label: 'Tone', kind: 'text' }, { key: 'weight', label: 'Weight', kind: 'number' }],
  },
  layout: { run: (model, view, opts) => lvpLayout(model, view, opts, 'venn'), rank: false, pins: false }, // pins: false: a pin here was an offset by the layout's own arithmetic, no cell a drop names (a drag is put back)
  draw: lvpDraw,
  validate: (model, view) => lvpValidate(model, view, 'venn'),
  rules: LVP_RULES,
  describe: lvpDescribe('venn'),
  rows: lvpRows,
  text: () => '',
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_vennInteract,
    scrub: stratM_vennScrub,
  },
  edits: makeStrategyEdits('strat.Set', 'strat.Intersection'),
});

registerDiagramType('strat.pyramid', {
  title: 'pyramid diagram',
  pack: 'strategy',
  elements: [
    { type: 'strat.Tier', label: 'Tier' },
    { type: 'strat.Node', label: 'Node' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'strat.Supports', label: 'Supports' },
    { type: 'strat.Dependency', label: 'Dependency' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'strat.Tier': [{ key: 'level', label: 'Level', kind: 'number' }, { key: 'pct', label: 'Percent', kind: 'number' }, { key: 'tone', label: 'Tone', kind: 'text' }],
    'strat.Node': [{ key: 'tone', label: 'Tone', kind: 'text' }, { key: 'weight', label: 'Weight', kind: 'number' }],
  },
  layout: { run: (model, view, opts) => lvpLayout(model, view, opts, 'pyramid'), rank: false, pins: false }, // pins: false: a pin here was an offset by the layout's own arithmetic, no cell a drop names (a drag is put back)
  draw: lvpDraw,
  validate: (model, view) => lvpValidate(model, view, 'pyramid'),
  rules: LVP_RULES,
  describe: lvpDescribe('pyramid'),
  rows: lvpRows,
  text: () => '',
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_focusInteract,
    scrub: stratM_pyramidScrub,
  },
  edits: makeStrategyEdits('strat.Tier', 'strat.Supports'),
});

registerDiagramType('strat.funnel', {
  title: 'conversion funnel diagram',
  pack: 'strategy',
  elements: [
    { type: 'strat.Stage', label: 'Stage' },
    { type: 'strat.Tier', label: 'Tier' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'strat.Flow', label: 'Flow' },
    { type: 'strat.Conversion', label: 'Conversion' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'strat.Stage': [{ key: 'value', label: 'Count / Value', kind: 'number' }, { key: 'pct', label: 'Rate (%)', kind: 'number' }, { key: 'tone', label: 'Tone', kind: 'text' }],
    'strat.Tier': [{ key: 'value', label: 'Count / Value', kind: 'number' }, { key: 'pct', label: 'Rate (%)', kind: 'number' }, { key: 'tone', label: 'Tone', kind: 'text' }],
  },
  layout: { run: (model, view, opts) => lvpLayout(model, view, opts, 'funnel'), rank: false, pins: false }, // pins: false: a pin here was an offset by the layout's own arithmetic, no cell a drop names (a drag is put back)
  draw: lvpDraw,
  validate: (model, view) => lvpValidate(model, view, 'funnel'),
  rules: LVP_RULES,
  describe: lvpDescribe('funnel'),
  rows: lvpRows,
  text: () => '',
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_focusInteract,
    scrub: stratM_funnelScrub,
  },
  edits: makeStrategyEdits('strat.Stage', 'strat.Flow'),
});

const STRAT_LVP = registerDiagramType('strat.loop-venn-pyramid', {
  title: 'loop / venn / pyramid diagram',
  pack: 'strategy',
  elements: [
    { type: 'strat.Node', label: 'Node' },
    { type: 'strat.Stage', label: 'Stage' },
    { type: 'strat.Set', label: 'Set' },
    { type: 'strat.Tier', label: 'Tier' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Reinforce', label: 'Reinforce' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Node': [{ key: 'tone', label: 'Tone', kind: 'text' }, { key: 'weight', label: 'Weight', kind: 'number' }],
  },
  layout: { run: (model, view, opts) => lvpLayout(model, view, opts, 'loop'), rank: false, pins: false }, // pins: false: a pin here was an offset by the layout's own arithmetic, no cell a drop names (a drag is put back)
  draw: lvpDraw,
  validate: (model, view) => lvpValidate(model, view, 'loop'),
  rules: LVP_RULES,
  describe: lvpDescribe('loop'),
  rows: lvpRows,
  text: () => '',
  motion: {
    archetype: 'loop-circulation',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    ambient(svg, geo, opts) {
      const m = geo && geo.lvp && geo.lvp.mode;
      return m && m !== 'loop' ? [] : stratM_loopAmbient(svg, geo, opts);
    },
    interact(svg, geo, targetId, active) {
      const m = geo && geo.lvp && geo.lvp.mode;
      if (m === 'venn') return stratM_vennInteract(svg, geo, targetId, active);
      if (m === 'pyramid' || m === 'funnel') return stratM_focusInteract(svg, geo, targetId, active);
      return stratM_loopInteract(svg, geo, targetId, active);
    },
    scrub(svg, geo, t) {
      const m = geo && geo.lvp && geo.lvp.mode;
      if (m === 'venn') return stratM_vennScrub(svg, geo, t);
      if (m === 'pyramid') return stratM_pyramidScrub(svg, geo, t);
      if (m === 'funnel') return stratM_funnelScrub(svg, geo, t);
      return stratM_loopScrub(svg, geo, t);
    },
  },
  edits: makeStrategyEdits('strat.Node', 'strat.Reinforce'),
});

/* ============================================================================
   Phase 4 Extensions (prefix STRAT_P4_ / stratP4_):
   8.  strat.canvas         — Business Model / Lean Canvas (9-Block Grid)
   9.  strat.driver-tree    — KPI / Metric Driver Tree
   10. strat.roadmap        — Now / Next / Later Product Roadmap
   11. strat.vpc            — Value Proposition Canvas
   12. strat.matrix-2x2     — Configurable N×M Strategy Matrix
   13. strat.five-forces    — Porter's Five Forces
   14. strat.empathy-map    — User Empathy Map (4-Quad + Pains/Gains)
   15. strat.double-diamond — Design Thinking Double Diamond
   16. strat.feature-matrix — Competitive Feature Comparison Matrix
   ============================================================================ */

const STRAT_P4_OCT = PRIMITIVES.bevelOctagon({ ch: 12 });
const STRAT_P4_CHAMFER = PRIMITIVES.chamferRect({ ch: 9, corners: ['tr', 'bl'] });
const STRAT_P4_STADIUM = PRIMITIVES.stadium();
const STRAT_P4_FOLDED = PRIMITIVES.foldedDoc({ fold: 10 });

const stratP4_word = (untyped, model, id) => {
  const n = sIndex(model, null).N.get(id);
  if (!n) return null;
  return typeof n.type === 'string' && n.type.includes('.') ? kindWord(n.type) : untyped;
};
const stratP4_rows = (keys) => (model, view, id) => {
  const n = sIndex(model, sView(model, view)).N.get(id);
  if (!n) return [];
  const p = S_P(n);
  return keys.filter(k => p[k] != null && String(p[k]).trim() !== '').map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
};
const stratP4_text = (model, view, id) => {
  const I = sIndex(model, sView(model, view));
  const e = I.E.get(id);
  return e ? `${sName(I.N.get(e.from) || { id: e.from })} -> ${sName(I.N.get(e.to) || { id: e.to })}` : '';
};
const stratP4_nKind = (n, untyped) => (n && typeof n.type === 'string' && n.type.includes('.') ? kindWord(n.type) : untyped);
const stratP4_eAria = (e, untypedLine, sL, tL) => {
  const k = e && typeof e.type === 'string' && e.type.includes('.') ? kindWord(e.type) : untypedLine;
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${k}${lbl} from ${sL} to ${tL}`;
};
const stratP4_liveNodes = (I) => I.ids.filter(id => !isGone(I.N.get(id)));

const STRAT_P4_SHAPES = {
  'strat-p4-driver': {
    size: n => {
      const badgeW = n.delta ? 52 : 0;
      const w = Math.max(156, Math.min(256, Math.ceil(Math.max(textW(n.label, 12) + 34, textW(n.metric || '', 10) + 34, badgeW + 40))));
      const h = n.delta ? (n.metric ? 66 : 52) : (n.metric ? 56 : 42);
      return { w, h };
    },
    out: (n, d = 0) => (n.isRoot ? STRAT_P4_CHAMFER.out(n, d) : boxOut(8)(n, d)),
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => (n.isRoot ? STRAT_P4_CHAMFER.inset(n, side, t) : 0),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} ${n.isRoot ? 18 : 11}%, var(--um-panel))`;
      const dOut = STRAT_P4_SHAPES['strat-p4-driver'].out(n, 0);
      const cx = r2(n.x + n.w / 2);
      const badge = n.delta
        ? `<rect x="${r2(n.x + n.w - 48)}" y="${r2(n.y + 5)}" width="42" height="14" rx="7" class="n-det n-accent" fill="color-mix(in srgb, ${tone} 20%, var(--um-panel))" stroke="${tone}" stroke-width="1"/><text x="${r2(n.x + n.w - 27)}" y="${r2(n.y + 15)}" text-anchor="middle" fill="${tone}" style="font:700 8.5px var(--um-mono, monospace)">${esc(fit(n.delta, 8.5, 38))}</text>`
        : `<rect x="${r2(n.x + 4)}" y="${r2(n.y + 6)}" width="3.5" height="${r2(Math.max(8, n.h - 12))}" rx="1.75" class="n-accent" fill="${tone}" stroke="none"/>`;
      const labelY = n.delta ? n.y + 34 : n.y + (n.metric ? 23 : n.h / 2 + 4);
      const metric = n.metric
        ? `<text x="${cx}" y="${r2(n.delta ? n.y + 53 : n.y + 42)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:600 10px var(--um-mono, monospace)">${esc(fit(n.metric, 10, n.w - 18))}</text>`
        : '';
      return `<g class="node strat-p4-driver" data-id="${esc(n.id)}" data-shape="strat-p4-driver" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="${n.isRoot ? '2' : '1.5'}"/>`
        + badge
        + `<text x="${cx}" y="${r2(labelY)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:${n.isRoot ? 700 : 600} 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 22))}</text>`
        + metric + `</g>`;
    },
  },
  'strat-p4-force': {
    size: n => ({
      w: Math.max(154, Math.min(220, Math.ceil(textW(n.label, 12) + 36))),
      h: n.isCenter ? 68 : 62,
    }),
    out: (n, d = 0) => (n.isCenter ? STRAT_P4_OCT.out(n, d) : boxOut(9)(n, d)),
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => (n.isCenter ? STRAT_P4_OCT.inset(n, side, t) : 0),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} ${n.isCenter ? 18 : 11}%, var(--um-panel))`;
      const dOut = STRAT_P4_SHAPES['strat-p4-force'].out(n, 0);
      const cx = r2(n.x + n.w / 2);
      const level = S_CLAMP(Math.round(S_NUM(n.intensity, 3)), 1, 5);
      const gaugeW = Math.min(n.w - 32, 90), segW = (gaugeW - 8) / 5;
      const gx = cx - gaugeW / 2, gy = n.y + n.h - 14;
      const bars = Array.from({ length: 5 }, (_, k) =>
        `<rect x="${r2(gx + k * (segW + 2))}" y="${r2(gy)}" width="${r2(segW)}" height="5" rx="2"${k === level - 1 ? ' class="n-accent"' : ''} fill="${k < level ? tone : 'var(--um-border)'}"/>`
      ).join('');
      const sub = n.sub
        ? `<text x="${cx}" y="${r2(n.y + 38)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-sans, sans-serif)">${esc(fit(n.sub, 9.5, n.w - 20))}</text>`
        : '';
      return `<g class="node strat-p4-force" data-id="${esc(n.id)}" data-shape="strat-p4-force" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="${n.isCenter ? '2.2' : '1.6'}"/>`
        + bars
        + `<text x="${cx}" y="${r2(n.y + 23)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 24))}</text>`
        + sub + `</g>`;
    },
  },
  'strat-p4-persona': {
    size: n => ({ w: Math.max(96, Math.ceil(textW(n.label, 11) + 28)), h: 74 }),
    out: (n, d = 0) => S_ACTOR.out({ x: n.x, y: n.y, w: n.w, h: n.h - 18 }, d),
    face: n => S_ACTOR.face({ x: n.x, y: n.y, w: n.w, h: n.h - 18 }),
    inset: (n, side, t) => S_ACTOR.inset({ x: n.x, y: n.y, w: n.w, h: n.h - 18 }, side, t),
    draw(n) {
      const tone = n.tone || 'var(--um-violet)';
      const bg = `color-mix(in srgb, ${tone} 16%, var(--um-panel))`;
      const silBox = { x: n.x + (n.w - 52) / 2, y: n.y, w: 52, h: 52 };
      const dOut = S_ACTOR.out(silBox, 0);
      const det = S_ACTOR.det(silBox, tone);
      const cx = r2(n.x + n.w / 2);
      return `<g class="node strat-p4-persona" data-id="${esc(n.id)}" data-shape="strat-p4-persona" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.8"/>${det}`
        + `<text x="${cx}" y="${r2(n.y + 68)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 11.5px var(--um-sans, sans-serif);paint-order:stroke;stroke:var(--um-stage-bg);stroke-width:3px" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w))}</text></g>`;
    },
  },
  'strat-p4-pill': {
    size: n => ({
      w: Math.max(124, Math.min(206, Math.ceil(Math.max(textW(n.label, 11.5), textW(n.sub || '', 9.5)) + 34))),
      h: n.sub ? 46 : 34,
    }),
    out: (n, d = 0) => (n.pillKind === 'milestone' ? S_DIAMOND.out(n, d) : n.pillKind === 'doc' ? STRAT_P4_FOLDED.out(n, d) : STRAT_P4_STADIUM.out(n, d)),
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => (n.pillKind === 'milestone' ? S_DIAMOND.inset(n, side, t) : n.pillKind === 'doc' ? STRAT_P4_FOLDED.inset(n, side, t) : STRAT_P4_STADIUM.inset(n, side, t)),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} ${n.highlight ? 20 : 12}%, var(--um-panel))`;
      const dOut = STRAT_P4_SHAPES['strat-p4-pill'].out(n, 0);
      const cx = r2(n.x + n.w / 2);
      const accent = n.pillKind === 'doc'
        ? STRAT_P4_FOLDED.det(n, tone, bg)
        : `<circle cx="${r2(n.x + (n.pillKind === 'milestone' ? 12 : 10))}" cy="${r2(n.y + n.h / 2)}" r="3" class="n-accent" fill="${tone}" stroke="none"/>`; // clear of a label as wide as the node holds (it starts 17 px in); a milestone's sits in its diamond's corner
      const sub = n.sub
        ? `<text x="${cx}" y="${r2(n.y + 35)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-sans, sans-serif)">${esc(fit(n.sub, 9.5, n.w - 26))}</text>`
        : '';
      return `<g class="node strat-p4-pill" data-id="${esc(n.id)}" data-shape="strat-p4-pill" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="${n.highlight ? '2' : '1.5'}"/>`
        + accent
        + `<text x="${cx}" y="${r2(n.y + (n.sub ? 20 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:${n.highlight ? 700 : 600} 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 30))}</text>`
        + sub + `</g>`;
    },
  },
};
for (const [k, S] of Object.entries(STRAT_P4_SHAPES)) {
  S.ports = (n, side, c = 1) => portsOn(S, n, side, c);
  SHAPE[k] = S;
}

/* ============================================================================
   8. strat.canvas — Business Model / Lean Canvas (9-Block Grid)
   ============================================================================ */
const STRAT_P4_CANVAS_BMC = [
  ['kp', 'Key Partners', 0, 0, 1, 2, 'var(--um-violet)'],
  ['ka', 'Key Activities', 1, 0, 1, 1, 'var(--um-cyan)'],
  ['kr', 'Key Resources', 1, 1, 1, 1, 'var(--um-cyan)'],
  ['vp', 'Value Propositions', 2, 0, 1, 2, 'var(--um-green)'],
  ['cr', 'Customer Relationships', 3, 0, 1, 1, 'var(--um-amber)'],
  ['ch', 'Channels', 3, 1, 1, 1, 'var(--um-amber)'],
  ['cs', 'Customer Segments', 4, 0, 1, 2, 'var(--um-rose)'],
  ['cost', 'Cost Structure', 0, 2, 2.5, 1, 'var(--um-slate)'],
  ['rev', 'Revenue Streams', 2.5, 2, 2.5, 1, 'var(--um-green)'],
];
const STRAT_P4_CANVAS_LEAN = {
  kp: 'Problem',
  ka: 'Solution',
  kr: 'Key Metrics',
  vp: 'Unique Value Prop',
  cr: 'Unfair Advantage',
  ch: 'Channels',
  cs: 'Customer Segments',
  cost: 'Cost Structure',
  rev: 'Revenue Streams',
};
const STRAT_P4_CANVAS_RULES = {
  'canvas-block': 'canvas items should map to one of the 9 canonical BMC/Lean blocks',
  'canvas-coverage': 'a canvas should populate at least 3 distinct blocks',
};
const stratP4_blockKey = raw => {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (/^(kp|partner|problem)/.test(s)) return 'kp';
  if (/^(ka|activit|solution)/.test(s)) return 'ka';
  if (/^(kr|resource|metric)/.test(s)) return 'kr';
  if (/^(vp|uvp|value)/.test(s)) return 'vp';
  if (/^(cr|relation|unfair|advantage)/.test(s)) return 'cr';
  if (/^(ch|channel)/.test(s)) return 'ch';
  if (/^(cs|segment|customer)/.test(s)) return 'cs';
  if (/^(cost)/.test(s)) return 'cost';
  if (/^(rev|stream)/.test(s)) return 'rev';
  return null;
};

function stratP4_canvasLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const ids = stratP4_liveNodes(I);
  const vp = S_P(view);
  const lean = vp.mode === 'lean' || view.mode === 'lean';
  const down = view.direction === 'down';
  const blocks = STRAT_P4_CANVAS_BMC.map(([key, bmcTitle, cx, cy, cw, ch, tone], idx) => ({
    key,
    title: lean ? STRAT_P4_CANVAS_LEAN[key] : bmcTitle,
    cx,
    cy,
    cw,
    ch,
    tone,
    idx,
    items: [],
  }));
  const byKey = new Map(blocks.map(b => [b.key, b]));
  ids.forEach((id, i) => {
    const n = I.N.get(id), p = S_P(n);
    const k = stratP4_blockKey(p.block || p.quadrant || n.parent) || blocks[i % blocks.length].key;
    byKey.get(k).items.push(n);
  });

  const colW = 192, rowH = 148, padX = 32, padY = 32;
  const maxStackTop = Math.max(1, maxOf(blocks.filter(b => b.cy < 2).map(b => b.items.length), 1));
  const topRowH = Math.max(136, 36 + Math.ceil(maxStackTop / 1) * 56);
  const botMax = Math.max(1, maxOf(blocks.filter(b => b.cy === 2).map(b => b.items.length), 1));
  const botRowH = Math.max(122, 36 + Math.ceil(botMax / 2) * 56);
  const unitH = Math.max(rowH, topRowH);

  const rects = blocks.map(b => {
    const x = down ? padX + b.cy * (colW + 12) : padX + b.cx * colW;
    const y = down ? padY + b.cx * 140 : padY + (b.cy === 2 ? 2 * unitH : b.cy * unitH);
    const w = down ? (b.cy === 2 ? colW : colW) : b.cw * colW;
    const h = down ? b.cw * 134 : (b.cy === 2 ? botRowH : b.ch * unitH);
    return { ...b, x: r2(x), y: r2(y), w: r2(w), h: r2(h) };
  });

  const nodes = [];
  rects.forEach(b => {
    const isWide = b.w >= 260;
    const cols = isWide ? 2 : 1;
    const cardW = Math.min(170, Math.floor((b.w - 24 - (cols - 1) * 10) / cols));
    b.items.forEach((n, idx) => {
      const p = S_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const c = idx % cols, r = Math.floor(idx / cols);
      const x = r2(b.x + 12 + c * (cardW + 10) + (pin ? pin[0] * 18 : 0));
      const y = r2(b.y + 32 + r * 54 + (pin ? pin[1] * 18 : 0));
      const h = S_HAS(p.metric) || S_HAS(p.sub) ? 48 : 42;
      const kind = stratP4_nKind(n, 'Canvas Item');
      nodes.push({
        id: n.id,
        label: sName(n),
        sub: S_HAS(p.metric) ? String(p.metric) : S_HAS(p.sub) ? String(p.sub) : undefined,
        type: n.type || 'strat.CanvasItem',
        k: 'file',
        shape: 'strat-card',
        cardKind: 'sticky',
        stickyTone: p.tone,
        stickyIdx: b.idx,
        tone: b.tone,
        blockKey: b.key,
        w: cardW,
        h,
        x,
        y,
        col: pin ? pin[0] : Math.floor(b.cx),
        row: pin ? pin[1] : Math.floor(b.cy),
        aria: `${kind} ${sName(n)}, block ${b.title}`,
      });
    });
  });

  const rawEdges = I.lines.map(e => ({
    id: e.id,
    type: e.type || 'strat.Dependency',
    from: e.from,
    to: e.to,
    label: S_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'arrow', dashed: e.type === 'uml.CommentLink' },
    aria: stratP4_eAria(e, 'Dependency', sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
  }));

  const maxX = maxOf(rects.map(b => b.x + b.w), padX + 400);
  const maxY = maxOf(rects.map(b => b.y + b.h), padY + 300);
  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: padX, y: padY, w: r2(maxX - padX), h: r2(maxY - padY) },
    legend: [
      sLegend('Canvas block', lean ? 'Lean Canvas 9-block grid' : 'BMC 9-block grid', '<rect x="2" y="2" width="24" height="12" rx="2" fill="var(--um-panel)" stroke="var(--um-border-2)"/><path d="M10 2v9M18 2v9M2 11h24" stroke="var(--um-border)" stroke-width="1"/>'),
      sLegend('Sticky item', 'canvas note inside block', '<path d="M4 2h20v8l-4 4H4z" fill="var(--um-sticky-yellow)" stroke="var(--um-sticky-1)"/>'),
    ],
    data: { canvas9: { rects: rects.map(({ items, ...b }) => b), lean } },
  });
}

function stratP4_canvasDraw(g) {
  const c9 = g.canvas9;
  if (!c9) return { under: '', over: '' };
  const cells = c9.rects.map(b =>
    `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="6" fill="color-mix(in srgb, ${b.tone} 6%, var(--um-panel))" stroke="var(--um-border-2)" stroke-width="1.3"/>`
    + `<rect x="${r2(b.x + 1)}" y="${r2(b.y + 1)}" width="${r2(Math.max(4, b.w - 2))}" height="22" rx="5" fill="color-mix(in srgb, ${b.tone} 14%, var(--um-panel))"/>`
    + `<text x="${r2(b.x + 10)}" y="${r2(b.y + 16)}" fill="${b.tone}" style="font:700 10.5px var(--um-sans, sans-serif)">${esc(fit(b.title, 10.5, b.w - 20))}</text>`
  ).join('');
  return { under: `<g class="strat-canvas-grid" data-lean="${c9.lean ? '1' : '0'}">${cells}</g>`, over: '' };
}

function stratP4_canvasValidate(model, view) {
  const out = [], I = sIndex(model, view);
  const blocksUsed = new Set();
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.block != null) {
      const k = stratP4_blockKey(p.block);
      if (!k) out.push({ level: 'warning', rule: 'canvas-block', path: `${at}.props.block`, ids: [id], message: `canvas-block: ${sName(n)} block ${jsonText(p.block)} is not a standard BMC/Lean block` });
      else blocksUsed.add(k);
    }
  });
  if (I.ids.length >= 3 && blocksUsed.size > 0 && blocksUsed.size < 3) {
    out.push({ level: 'warning', rule: 'canvas-coverage', path: 'view.nodeIds', ids: I.ids, message: `canvas-coverage: only ${blocksUsed.size} blocks populated (3+ recommended)` });
  }
  return out;
}

const STRAT_P4_CANVAS = registerDiagramType('strat.canvas', {
  title: 'Business Model / Lean Canvas',
  pack: 'strategy',
  untyped: 'Canvas Item',
  untypedLine: 'Dependency',
  elements: [
    { type: 'strat.CanvasItem', label: 'Canvas Item' },
    { type: 'strat.Sticky', label: 'Sticky Note' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Dependency', label: 'Dependency' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.CanvasItem': [{ key: 'block', label: 'Block (vp/cs/ch/cr/ka/kr/kp/cost/rev)', kind: 'text' }, { key: 'tone', label: 'Tone', kind: 'text' }],
  },
  layout: { run: stratP4_canvasLayout, rank: false },
  draw: stratP4_canvasDraw,
  validate: stratP4_canvasValidate,
  rules: STRAT_P4_CANVAS_RULES,
  word: (model, id) => stratP4_word('Canvas Item', model, id),
  rows: stratP4_rows(['block', 'metric']),
  text: stratP4_text,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: a 9-block business canvas with ${sPlural(I.ids.length, 'item')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id), p = S_P(n);
        return `${sName(n)} (${stratP4_nKind(n, 'Canvas Item').toLowerCase()}${S_HAS(p.block) ? `, ${p.block}` : ''}).`;
      }),
    ].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 440); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const order = { vp: 0, cs: 0.15, ch: 0.25, cr: 0.35, ka: 0.45, kr: 0.55, kp: 0.65, rev: 0.72, cost: 0.78 };
      const byId = new Map(((geo && geo.nodes) || []).map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const p = n && order[n.blockKey] != null ? order[n.blockKey] : 0.4;
        const f = reset ? 1 : stratM_clamp01((u - p * 0.7) / 0.28);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
    },
    story(model, viewId) {
      const V = sView(model, viewId);
      if (!V) return null;
      const I = sIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `canvas-${V.id}`,
        title: `${labelOr(V.title, V.id)}: canvas walkthrough`,
        steps: I.ids.map((id, i) => ({
          view: V.id,
          select: id,
          highlight: [id],
          caption: `${i + 1}. ${sName(I.N.get(id))}${S_HAS(S_P(I.N.get(id)).block) ? ` [${S_P(I.N.get(id)).block}]` : ''}.`,
          duration: 850,
        })),
      }];
    },
  },
  edits: makeStrategyEdits('strat.CanvasItem', 'strat.Dependency', () => ({ props: { block: 'vp' } })),
});

/* ============================================================================
   9. strat.driver-tree — KPI / Metric Driver Tree
   ============================================================================ */
const STRAT_P4_DRIVER_RULES = {
  'driver-operator': 'formula operator must be one of +, -, *, ×, /, =',
  'driver-cycle': 'a KPI driver tree must not contain cycles',
};
const STRAT_P4_OPS = new Set(['+', '-', '*', '×', '/', '=']);

function stratP4_driverLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const ids = stratP4_liveNodes(I);
  const down = view.direction === 'down';
  const children = new Map(ids.map(id => [id, []]));
  const hasParent = new Set();
  ids.forEach(id => {
    const p = I.N.get(id).parent;
    if (p && I.on.has(p) && p !== id) { children.get(p).push(id); hasParent.add(id); }
  });
  I.lines.forEach(e => {
    if (e.type !== 'uml.CommentLink' && e.from !== e.to && children.has(e.from) && children.has(e.to) && !hasParent.has(e.to)) {
      children.get(e.from).push(e.to);
      hasParent.add(e.to);
    }
  });
  const roots = ids.filter(id => !hasParent.has(id));
  if (!roots.length && ids.length) roots.push(ids[0]);

  const sized = new Map();
  ids.forEach((id, idx) => {
    const n = I.N.get(id), p = S_P(n);
    const kind = stratP4_nKind(n, 'Driver');
    const isRoot = roots.includes(id) || n.type === 'strat.Kpi';
    const metric = S_HAS(p.value) ? String(p.value) : S_HAS(p.target) ? `Target ${p.target}` : undefined;
    const delta = S_HAS(p.delta) ? String(p.delta) : undefined;
    const d = {
      id,
      label: sName(n),
      metric,
      delta,
      isRoot,
      operator: S_HAS(p.operator) ? String(p.operator) : undefined,
      type: n.type || 'strat.Driver',
      k: 'file',
      shape: 'strat-p4-driver',
      tone: isRoot ? 'var(--um-violet)' : sTone(p.tone, idx),
      aria: `${kind} ${sName(n)}${metric ? `, ${metric}` : ''}${delta ? `, ${delta}` : ''}`,
    };
    sized.set(id, { ...d, ...SHAPE['strat-p4-driver'].size(d) });
  });

  const gx = 24, gy = 72;
  const seen = new Set(), span = new Map();
  const measure = (id, depth) => {
    seen.add(id);
    const n = sized.get(id);
    n.depth = depth;
    const kids = (children.get(id) || []).filter(k => !seen.has(k));
    kids.forEach(k => measure(k, depth + 1));
    const selfSpan = down ? n.w : n.h;
    const kidsSpan = kids.length ? kids.reduce((s, k, i) => s + span.get(k) + (i ? gx : 0), 0) : 0;
    span.set(id, Math.max(selfSpan, kidsSpan));
    n._kids = kids;
  };
  roots.forEach(r => { if (!seen.has(r)) measure(r, 0); });
  ids.forEach(id => { if (!seen.has(id)) measure(id, 0); });

  const nodes = [], edges = [], ops = [];
  let cursor = 36;
  const lineByPair = new Map(I.lines.map(e => [`${e.from}->${e.to}`, e]));
  const usedLines = new Set();

  const place = (id, bandStart, levelOffset) => {
    const n = sized.get(id);
    const pin = Array.isArray(pos[id]) ? pos[id] : null;
    const mySpan = span.get(id);
    const mid = bandStart + mySpan / 2;
    const x = down ? mid - n.w / 2 + (pin ? pin[0] * 28 : 0) : levelOffset + (pin ? pin[0] * 28 : 0);
    const y = down ? levelOffset + (pin ? pin[1] * 28 : 0) : mid - n.h / 2 + (pin ? pin[1] * 28 : 0);
    const placed = { ...n, x: r2(x), y: r2(y), col: down ? Math.round(x / 120) : n.depth, row: down ? n.depth : Math.round(y / 60) };
    nodes.push(placed);
    let kStart = bandStart + Math.max(0, (mySpan - n._kids.reduce((s, k, i) => s + span.get(k) + (i ? gx : 0), 0)) / 2);
    const nextLvl = levelOffset + (down ? n.h + gy : n.w + gy);
    if (n._kids.length && n.operator) {
      ops.push({
        x: down ? r2(placed.x + placed.w / 2) : r2(placed.x + placed.w + gy / 2),
        y: down ? r2(placed.y + placed.h + gy / 2) : r2(placed.y + placed.h / 2),
        op: n.operator === '*' ? '×' : n.operator,
        tone: placed.tone,
      });
    }
    n._kids.forEach(k => {
      const child = place(k, kStart, nextLvl);
      const pts = down
        ? [[r2(placed.x + placed.w / 2), r2(placed.y + placed.h)], [r2(placed.x + placed.w / 2), r2(placed.y + placed.h + gy / 2)], [r2(child.x + child.w / 2), r2(placed.y + placed.h + gy / 2)], [r2(child.x + child.w / 2), r2(child.y)]]
        : [[r2(placed.x + placed.w), r2(placed.y + placed.h / 2)], [r2(placed.x + placed.w + gy / 2), r2(placed.y + placed.h / 2)], [r2(placed.x + placed.w + gy / 2), r2(child.y + child.h / 2)], [r2(child.x), r2(child.y + child.h / 2)]];
      const m = lineByPair.get(`${id}->${k}`);
      if (m) usedLines.add(m.id);
      const mp = S_P(m);
      if (m && S_HAS(mp.operator) && !n.operator) {
        ops.push({ x: r2((pts[0][0] + pts[pts.length - 1][0]) / 2), y: r2((pts[0][1] + pts[pts.length - 1][1]) / 2), op: mp.operator === '*' ? '×' : String(mp.operator), tone: placed.tone });
      }
      edges.push({
        id: m ? m.id : `${id}->${k}`,
        type: m ? m.type : 'strat.Formula',
        from: id,
        to: k,
        pts,
        fixed: pts,
        label: m && S_HAS(m.label) ? String(m.label).trim() : undefined,
        end: { from: 'none', to: 'arrow' },
        aria: stratP4_eAria(m || { type: 'strat.Formula' }, 'Formula', sName(I.N.get(id) || { id }), sName(I.N.get(k) || { id: k })),
      });
      kStart += span.get(k) + gx;
    });
    return placed;
  };
  roots.forEach(r => {
    if (nodes.some(n => n.id === r)) return;
    place(r, cursor, 36);
    cursor += span.get(r) + 40;
  });
  ids.filter(id => !nodes.some(n => n.id === id)).forEach(id => {
    place(id, cursor, 36);
    cursor += span.get(id) + 40;
  });
  I.lines.forEach(e => {
    if (!usedLines.has(e.id)) {
      edges.push({
        id: e.id,
        type: e.type || 'strat.Formula',
        from: e.from,
        to: e.to,
        label: S_HAS(e.label) ? String(e.label).trim() : undefined,
        end: { from: 'none', to: 'arrow' },
        aria: stratP4_eAria(e, 'Formula', sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
      });
    }
  });

  return sFinishGeo(nodes, edges, model, view, {
    legend: [
      sLegend('KPI / Driver', 'metric card with target & delta', '<rect x="3" y="3" width="22" height="10" rx="3" fill="var(--um-violet-f)" stroke="var(--um-violet)"/>'),
      sLegend('Operator', 'arithmetic decomposition (+, ×, -, /)', '<circle cx="14" cy="8" r="6" fill="var(--um-panel)" stroke="var(--um-cyan)"/><text x="14" y="11" text-anchor="middle" fill="var(--um-cyan)" style="font:700 10px monospace">×</text>'),
    ],
    data: { driverTree: { ops } },
  });
}

function stratP4_driverDraw(g) {
  const dt = g.driverTree;
  if (!dt || !dt.ops.length) return { under: '', over: '' };
  const pills = dt.ops.map(o =>
    `<circle cx="${o.x}" cy="${o.y}" r="11" fill="var(--um-panel)" stroke="${o.tone}" stroke-width="1.6"/>`
    + `<text x="${o.x}" y="${r2(o.y + 4)}" text-anchor="middle" fill="${o.tone}" style="font:700 12px var(--um-mono, monospace)">${esc(o.op)}</text>`
  ).join('');
  return { under: '', over: `<g class="driver-ops">${pills}</g>` };
}

function stratP4_driverValidate(model, view) {
  const out = [], I = sIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.operator != null && !STRAT_P4_OPS.has(String(p.operator))) {
      out.push({ level: 'error', rule: 'driver-operator', path: `${at}.props.operator`, ids: [id], message: `driver-operator: invalid operator ${jsonText(p.operator)}` });
    }
  });
  const adj = new Map();
  I.lines.forEach(e => {
    if (e.type !== 'uml.CommentLink') {
      if (!adj.has(e.from)) adj.set(e.from, []);
      adj.get(e.from).push([e.to, e]);
    }
  });
  const st = new Map();
  for (const id of I.ids) {
    if (st.has(id)) continue;
    const stack = [[id, 0]];
    st.set(id, 1);
    while (stack.length) {
      const top = stack[stack.length - 1], list = adj.get(top[0]) || [];
      if (top[1] >= list.length) { st.set(top[0], 2); stack.pop(); continue; }
      const [nxt, e] = list[top[1]++];
      if (st.get(nxt) === 1) {
        out.push({ level: 'error', rule: 'driver-cycle', path: I.path.get(e.id) || 'edge', ids: [e.id, top[0], nxt], message: `driver-cycle: circular dependency through ${sName(I.N.get(nxt))}` });
      } else if (!st.has(nxt)) { st.set(nxt, 1); stack.push([nxt, 0]); }
    }
  }
  return out;
}

const STRAT_P4_DRIVER_TREE = registerDiagramType('strat.driver-tree', {
  title: 'KPI / Metric Driver Tree',
  pack: 'strategy',
  untyped: 'Driver',
  untypedLine: 'Formula',
  elements: [
    { type: 'strat.Kpi', label: 'Root KPI' },
    { type: 'strat.Driver', label: 'Driver' },
    { type: 'strat.Lever', label: 'Leaf Lever' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Formula', label: 'Formula link' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Kpi': [{ key: 'value', label: 'Value', kind: 'text' }, { key: 'delta', label: 'Delta', kind: 'text' }, { key: 'operator', label: 'Operator', kind: 'text' }],
    'strat.Driver': [{ key: 'value', label: 'Value', kind: 'text' }, { key: 'delta', label: 'Delta', kind: 'text' }, { key: 'operator', label: 'Operator', kind: 'text' }],
    'strat.Lever': [{ key: 'value', label: 'Value', kind: 'text' }, { key: 'delta', label: 'Delta', kind: 'text' }],
  },
  layout: { run: stratP4_driverLayout, rank: false },
  draw: stratP4_driverDraw,
  validate: stratP4_driverValidate,
  rules: STRAT_P4_DRIVER_RULES,
  word: (model, id) => stratP4_word('Driver', model, id),
  rows: stratP4_rows(['value', 'delta', 'operator']),
  text: stratP4_text,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: a KPI driver tree of ${sPlural(I.ids.length, 'metric')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id), p = S_P(n);
        return `${sName(n)} (${stratP4_nKind(n, 'Driver').toLowerCase()}${S_HAS(p.value) ? `, ${p.value}` : ''}).`;
      }),
    ].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const maxD = Math.max(1, maxOf(nodes.map(n => n.depth || 0), 1));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const d = n ? (n.depth || 0) / maxD : 0;
        const f = reset ? 1 : stratM_clamp01((u - d * 0.6) / 0.35);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
      svg.querySelectorAll('.edge-g,.driver-ops > *').forEach((el, i, arr) => {
        const f = reset ? 1 : stratM_clamp01((u - (i / Math.max(1, arr.length)) * 0.55) / 0.35);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
    },
    story(model, viewId) {
      const V = sView(model, viewId);
      if (!V) return null;
      const I = sIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `driver-${V.id}`,
        title: `${labelOr(V.title, V.id)}: driver breakdown`,
        steps: I.ids.map((id, i) => ({
          view: V.id,
          select: id,
          highlight: [id],
          caption: `${i + 1}. ${sName(I.N.get(id))}${S_HAS(S_P(I.N.get(id)).value) ? ` = ${S_P(I.N.get(id)).value}` : ''}.`,
          duration: 850,
        })),
      }];
    },
  },
  edits: makeStrategyEdits('strat.Driver', 'strat.Formula', () => ({ props: { value: '0', delta: '+0%' } })),
});

/* ============================================================================
   10. strat.roadmap — Now / Next / Later Product Roadmap
   ============================================================================ */
const STRAT_P4_ROADMAP_RULES = {
  'roadmap-horizon': 'initiative horizon should match a declared roadmap horizon',
  'roadmap-cycle': 'roadmap dependencies must not form a cycle',
};

function stratP4_roadmapLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const ids = stratP4_liveNodes(I);
  const vp = S_P(view);
  const down = view.direction === 'down';
  const horizons = Array.isArray(vp.horizons) && vp.horizons.length ? vp.horizons.map(String) : ['Now', 'Next', 'Later'];
  const themes = ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Theme');
  const items = ids.map(id => I.N.get(id)).filter(n => n.type !== 'strat.Theme' && n.type !== 'uml.Comment');
  const laneList = themes.length ? themes.map((t, i) => ({ id: t.id, label: sName(t), tone: sTone(S_P(t).tone, i) })) : [{ id: '_default', label: 'Core Roadmap', tone: 'var(--um-cyan)' }];
  const laneIdx = new Map(laneList.map((l, i) => [l.id, i]));
  const hIdx = h => {
    const s = String(h || '').trim().toLowerCase();
    const k = horizons.findIndex(x => x.toLowerCase() === s);
    return k >= 0 ? k : 0;
  };

  const cellItems = new Map();
  items.forEach((n, idx) => {
    const p = S_P(n);
    const li = laneIdx.has(n.parent || p.theme) ? laneIdx.get(n.parent || p.theme) : (themes.length ? idx % laneList.length : 0);
    const hi = S_HAS(p.horizon) ? hIdx(p.horizon) : (S_HAS(p.quarter) ? hIdx(p.quarter) : idx % horizons.length);
    const key = `${li}|${hi}`;
    if (!cellItems.has(key)) cellItems.set(key, []);
    cellItems.get(key).push(n);
  });

  const colW = 200, headH = 38, laneLabelW = 132, padX = 32, padY = 32;
  const laneHeights = laneList.map((_, li) => {
    const maxStack = Math.max(1, maxOf(horizons.map((__, hi) => (cellItems.get(`${li}|${hi}`) || []).length), 1));
    return Math.max(82, 24 + maxStack * 56);
  });

  const nodes = [];
  let curY = padY + headH;
  const laneBoxes = [];
  laneList.forEach((ln, li) => {
    const lh = laneHeights[li];
    laneBoxes.push({ ...ln, x: padX, y: curY, w: laneLabelW + horizons.length * colW, h: lh });
    horizons.forEach((hz, hi) => {
      const list = cellItems.get(`${li}|${hi}`) || [];
      list.forEach((n, si) => {
        const p = S_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
        const isMile = n.type === 'strat.Milestone';
        const sub = S_HAS(p.status) ? String(p.status) : S_HAS(p.owner) ? String(p.owner) : undefined;
        const base = {
          id: n.id,
          label: sName(n),
          sub,
          pillKind: isMile ? 'milestone' : 'pill',
          highlight: hi === 0,
          type: n.type || 'strat.Initiative',
          k: 'file',
          shape: 'strat-p4-pill',
          tone: ln.tone,
          aria: `${stratP4_nKind(n, 'Initiative')} ${sName(n)}, ${hz}`,
        };
        const sz = SHAPE['strat-p4-pill'].size(base);
        const w = Math.min(colW - 24, sz.w);
        const x = down
          ? padX + laneLabelW + li * colW + (colW - w) / 2 + (pin ? pin[0] * 18 : 0)
          : padX + laneLabelW + hi * colW + (colW - w) / 2 + (pin ? pin[0] * 18 : 0);
        const y = down
          ? padY + headH + hi * 110 + 14 + si * 54 + (pin ? pin[1] * 18 : 0)
          : curY + 14 + si * 54 + (pin ? pin[1] * 18 : 0);
        nodes.push({ ...base, w: r2(w), h: sz.h, x: r2(x), y: r2(y), col: hi, row: li });
      });
    });
    curY += lh;
  });

  const rawEdges = I.lines.map(e => ({
    id: e.id,
    type: e.type || 'strat.Dependency',
    from: e.from,
    to: e.to,
    label: S_HAS(e.label) ? String(e.label).trim() : undefined,
    style: e.type === 'strat.Dependency' ? 'security' : e.style,
    end: { from: 'none', to: 'arrow', dashed: true },
    aria: stratP4_eAria(e, 'Dependency', sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
  }));

  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: padX, y: padY, w: laneLabelW + horizons.length * colW, h: curY - padY },
    legend: [
      sLegend('Horizon pill', 'scheduled roadmap initiative', '<rect x="3" y="3" width="22" height="10" rx="5" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      sLegend('Red-yarn link', 'cross-horizon dependency', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-rose)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
    ],
    data: { roadmap: { padX, padY, headH, laneLabelW, colW, horizons, laneBoxes, totalH: curY - padY } },
  });
}

function stratP4_roadmapDraw(g) {
  const rm = g.roadmap;
  if (!rm) return { under: '', over: '' };
  const cols = rm.horizons.map((hz, hi) => {
    const x = r2(rm.padX + rm.laneLabelW + hi * rm.colW);
    return `<rect x="${x}" y="${rm.padY}" width="${rm.colW}" height="${rm.totalH}" fill="color-mix(in srgb, ${sTone(null, hi)} ${hi === 0 ? 7 : 4}%, transparent)" stroke="var(--um-border)"/>`
      + `<text x="${r2(x + rm.colW / 2)}" y="${r2(rm.padY + 24)}" text-anchor="middle" fill="${sTone(null, hi)}" style="font:700 12px var(--um-sans, sans-serif)">${esc(hz)}</text>`;
  }).join('');
  const lanes = rm.laneBoxes.map(ln =>
    `<rect x="${ln.x}" y="${ln.y}" width="${ln.w}" height="${ln.h}" fill="none" stroke="var(--um-border)"/>`
    + `<text x="${r2(ln.x + 12)}" y="${r2(ln.y + ln.h / 2 + 4)}" fill="var(--um-text)" style="font:700 11px var(--um-sans, sans-serif)">${esc(fit(ln.label, 11, rm.laneLabelW - 20))}</text>`
  ).join('');
  return { under: `<g class="roadmap-grid">${cols}${lanes}</g>`, over: '' };
}

function stratP4_roadmapValidate(model, view) {
  const out = [], I = sIndex(model, view);
  const vp = S_P(view);
  const horizons = Array.isArray(vp.horizons) && vp.horizons.length ? vp.horizons.map(h => String(h).toLowerCase()) : ['now', 'next', 'later'];
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.horizon != null && !horizons.includes(String(p.horizon).trim().toLowerCase())) {
      out.push({ level: 'warning', rule: 'roadmap-horizon', path: `${at}.props.horizon`, ids: [id], message: `roadmap-horizon: ${sName(n)} horizon ${jsonText(p.horizon)} is not in [${horizons.join(', ')}]` });
    }
  });
  return out;
}

const STRAT_P4_ROADMAP = registerDiagramType('strat.roadmap', {
  title: 'Now / Next / Later Product Roadmap',
  pack: 'strategy',
  untyped: 'Initiative',
  untypedLine: 'Dependency',
  elements: [
    { type: 'strat.Theme', label: 'Theme Lane' },
    { type: 'strat.Initiative', label: 'Initiative' },
    { type: 'strat.Milestone', label: 'Milestone' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Dependency', label: 'Dependency' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Initiative': [{ key: 'horizon', label: 'Horizon (Now/Next/Later)', kind: 'text' }, { key: 'status', label: 'Status', kind: 'text' }],
  },
  layout: { run: stratP4_roadmapLayout, rank: false },
  draw: stratP4_roadmapDraw,
  validate: stratP4_roadmapValidate,
  rules: STRAT_P4_ROADMAP_RULES,
  word: (model, id) => stratP4_word('Initiative', model, id),
  rows: stratP4_rows(['horizon', 'status', 'owner']),
  text: stratP4_text,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: a product roadmap with ${sPlural(I.ids.length, 'item')} and ${sPlural(I.lines.length, 'dependency')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${stratP4_nKind(I.N.get(id), 'Initiative').toLowerCase()}).`),
    ].join('\n');
  },
  motion: {
    archetype: 'timeline-sweep',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 440); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], rm = geo && geo.roadmap;
      const maxCol = Math.max(1, (rm ? rm.horizons.length - 1 : 2));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const p = n ? (n.col || 0) / maxCol : 0;
        const f = reset ? 1 : stratM_clamp01((u - p * 0.65) / 0.3);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i, arr) => {
        const f = reset ? 1 : stratM_clamp01((u - (i / Math.max(1, arr.length)) * 0.6) / 0.35);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const V = sView(model, viewId);
      if (!V) return null;
      const I = sIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `roadmap-${V.id}`,
        title: `${labelOr(V.title, V.id)}: horizons`,
        steps: I.ids.map((id, i) => ({
          view: V.id,
          select: id,
          highlight: [id],
          caption: `${i + 1}. ${sName(I.N.get(id))}${S_HAS(S_P(I.N.get(id)).horizon) ? ` (${S_P(I.N.get(id)).horizon})` : ''}.`,
          duration: 850,
        })),
      }];
    },
  },
  edits: makeStrategyEdits('strat.Initiative', 'strat.Dependency', () => ({ props: { horizon: 'Next' } })),
});

/* ============================================================================
   11. strat.vpc — Value Proposition Canvas
   ============================================================================ */
const STRAT_P4_VPC_RULES = {
  'vpc-balance': 'a Value Proposition Canvas should include items on both Value Map and Customer Profile sides',
};

function stratP4_vpcLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const ids = stratP4_liveNodes(I);
  const sqX = 48, sqY = 56, sqSize = 312;
  const cx = 670, cy = sqY + sqSize / 2, cr = 168;
  const zones = {
    product: [],
    gainCreator: [],
    painReliever: [],
    job: [],
    gain: [],
    pain: [],
  };
  ids.forEach((id, i) => {
    const n = I.N.get(id), t = String(n.type || ''), p = S_P(n);
    const z = t === 'strat.Product' || p.zone === 'product' ? 'product'
      : t === 'strat.GainCreator' || p.zone === 'gainCreator' ? 'gainCreator'
        : t === 'strat.PainReliever' || p.zone === 'painReliever' ? 'painReliever'
          : t === 'strat.Job' || p.zone === 'job' ? 'job'
            : t === 'strat.Gain' || p.zone === 'gain' ? 'gain'
              : t === 'strat.Pain' || p.zone === 'pain' ? 'pain'
                : Object.keys(zones)[i % 6];
    zones[z].push(n);
  });

  const nodes = [];
  const placeList = (list, baseX, baseY, maxW, tone, col, row, zoneKey) => {
    list.forEach((n, idx) => {
      const p = S_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const w = Math.min(maxW, Math.max(106, Math.ceil(textW(sName(n), 11) + 24)));
      const h = 34;
      nodes.push({
        id: n.id,
        label: sName(n),
        type: n.type || 'strat.Product',
        k: 'file',
        shape: 'strat-card',
        cardKind: 'sticky',
        stickyTone: p.tone,
        stickyIdx: col * 3 + row,
        tone,
        vpcZone: zoneKey,
        w,
        h,
        x: r2(baseX + (pin ? pin[0] * 18 : 0)),
        y: r2(baseY + idx * 42 + (pin ? pin[1] * 18 : 0)),
        col: pin ? pin[0] : col,
        row: pin ? pin[1] : row,
        aria: `${stratP4_nKind(n, 'VPC Item')} ${sName(n)}`,
      });
    });
  };
  placeList(zones.product, sqX + 12, sqY + 66, 138, 'var(--um-cyan)', 0, 1, 'product');
  placeList(zones.gainCreator, sqX + 160, sqY + 38, 140, 'var(--um-green)', 1, 0, 'gainCreator');
  placeList(zones.painReliever, sqX + 160, sqY + 188, 140, 'var(--um-amber)', 1, 2, 'painReliever');
  placeList(zones.gain, cx - 144, cy - 112, 136, 'var(--um-green)', 2, 0, 'gain');
  placeList(zones.pain, cx - 144, cy + 32, 136, 'var(--um-rose)', 2, 2, 'pain');
  placeList(zones.job, cx + 12, cy - 36, 138, 'var(--um-violet)', 3, 1, 'job');
  sFixOverlaps(nodes, 6, 'y');

  const rawEdges = I.lines.map(e => ({
    id: e.id,
    type: e.type || 'strat.Fit',
    from: e.from,
    to: e.to,
    label: S_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'arrow', dashed: e.type === 'uml.CommentLink' },
    aria: stratP4_eAria(e, 'Fit', sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
  }));

  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: sqX - 16, y: sqY - 24, w: cx + cr - sqX + 48, h: cr * 2 + 48 },
    legend: [
      sLegend('Value Map', 'Products, Pain Relievers & Gain Creators', '<rect x="3" y="2" width="12" height="12" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><path d="M16 8h9" stroke="var(--um-accent)" stroke-width="1.6"/>'),
      sLegend('Customer Profile', 'Jobs, Pains & Gains', '<circle cx="14" cy="8" r="6" fill="var(--um-violet-f)" stroke="var(--um-violet)"/>'),
    ],
    data: { vpc: { sqX, sqY, sqSize, cx, cy, cr } },
  });
}

function stratP4_vpcDraw(g) {
  const v = g.vpc;
  if (!v) return { under: '', over: '' };
  const { sqX, sqY, sqSize, cx, cy, cr } = v;
  const sqMidY = r2(sqY + sqSize / 2), sqMidX = r2(sqX + sqSize / 2);
  const valueMap = `<rect x="${sqX}" y="${sqY}" width="${sqSize}" height="${sqSize}" rx="10" fill="color-mix(in srgb, var(--um-cyan) 6%, var(--um-panel))" stroke="var(--um-cyan)" stroke-width="1.8"/>`
    + `<line x1="${sqX}" y1="${sqY}" x2="${sqMidX}" y2="${sqMidY}" stroke="var(--um-border-2)"/>`
    + `<line x1="${sqX}" y1="${sqY + sqSize}" x2="${sqMidX}" y2="${sqMidY}" stroke="var(--um-border-2)"/>`
    + `<line x1="${sqMidX}" y1="${sqMidY}" x2="${sqX + sqSize}" y2="${sqMidY}" stroke="var(--um-border-2)"/>`
    + `<text x="${sqMidX}" y="${sqY - 8}" text-anchor="middle" fill="var(--um-cyan)" style="font:700 12px var(--um-sans, sans-serif)">Value Map</text>`
    + `<text x="${sqX + 14}" y="${sqY + 48}" fill="var(--um-muted)" style="font:700 9.5px var(--um-sans, sans-serif)">Products</text>`
    + `<text x="${sqX + sqSize - 12}" y="${sqY + 18}" text-anchor="end" fill="var(--um-green)" style="font:700 9.5px var(--um-sans, sans-serif)">Gain Creators</text>`
    + `<text x="${sqX + sqSize - 12}" y="${sqY + sqSize - 10}" text-anchor="end" fill="var(--um-amber)" style="font:700 9.5px var(--um-sans, sans-serif)">Pain Relievers</text>`;
  const profile = `<circle cx="${cx}" cy="${cy}" r="${cr}" fill="color-mix(in srgb, var(--um-violet) 6%, var(--um-panel))" stroke="var(--um-violet)" stroke-width="1.8"/>`
    + `<line x1="${cx - cr}" y1="${cy}" x2="${cx}" y2="${cy}" stroke="var(--um-border-2)"/>`
    + `<line x1="${cx}" y1="${cy}" x2="${r2(cx + cr * 0.7)}" y2="${r2(cy - cr * 0.7)}" stroke="var(--um-border-2)"/>`
    + `<line x1="${cx}" y1="${cy}" x2="${r2(cx + cr * 0.7)}" y2="${r2(cy + cr * 0.7)}" stroke="var(--um-border-2)"/>`
    + `<text x="${cx}" y="${cy - cr - 8}" text-anchor="middle" fill="var(--um-violet)" style="font:700 12px var(--um-sans, sans-serif)">Customer Profile</text>`
    + `<text x="${cx - 48}" y="${cy - cr + 28}" text-anchor="middle" fill="var(--um-green)" style="font:700 9.5px var(--um-sans, sans-serif)">Gains</text>`
    + `<text x="${cx - 48}" y="${cy + cr - 18}" text-anchor="middle" fill="var(--um-rose)" style="font:700 9.5px var(--um-sans, sans-serif)">Pains</text>`
    + `<text x="${cx + cr - 18}" y="${cy - 48}" text-anchor="end" fill="var(--um-violet)" style="font:700 9.5px var(--um-sans, sans-serif)">Jobs</text>`;
  const bridgeX1 = sqX + sqSize + 10, bridgeX2 = cx - cr - 10;
  const bridge = `<path d="M${bridgeX1} ${cy}H${bridgeX2}" stroke="var(--um-accent)" stroke-width="2.2" stroke-dasharray="4 3"/>`
    + `<rect x="${r2((bridgeX1 + bridgeX2) / 2 - 22)}" y="${cy - 11}" width="44" height="22" rx="11" fill="var(--um-panel)" stroke="var(--um-accent)" stroke-width="1.5"/>`
    + `<text x="${r2((bridgeX1 + bridgeX2) / 2)}" y="${cy + 4}" text-anchor="middle" fill="var(--um-accent)" style="font:700 10px var(--um-mono, monospace)">FIT</text>`;
  return { under: `<g class="vpc-canvas">${valueMap}${profile}${bridge}</g>`, over: '' };
}

function stratP4_vpcValidate(model, view) {
  const out = [], I = sIndex(model, view);
  const vm = new Set(['strat.Product', 'strat.GainCreator', 'strat.PainReliever']);
  const cp = new Set(['strat.Job', 'strat.Gain', 'strat.Pain']);
  const hasVm = I.ids.some(id => vm.has(I.N.get(id).type));
  const hasCp = I.ids.some(id => cp.has(I.N.get(id).type));
  if (I.ids.length >= 2 && (hasVm !== hasCp)) {
    out.push({ level: 'warning', rule: 'vpc-balance', path: 'view.nodeIds', ids: I.ids, message: 'vpc-balance: Value Proposition Canvas should include items on both Value Map and Customer Profile sides' });
  }
  return out;
}

const STRAT_P4_VPC = registerDiagramType('strat.vpc', {
  title: 'Value Proposition Canvas',
  pack: 'strategy',
  untyped: 'VPC Item',
  untypedLine: 'Fit',
  elements: [
    { type: 'strat.Product', label: 'Product / Service' },
    { type: 'strat.GainCreator', label: 'Gain Creator' },
    { type: 'strat.PainReliever', label: 'Pain Reliever' },
    { type: 'strat.Job', label: 'Customer Job' },
    { type: 'strat.Gain', label: 'Gain' },
    { type: 'strat.Pain', label: 'Pain' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Fit', label: 'Fit bridge' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Product': [{ key: 'tone', label: 'Tone', kind: 'text' }],
    'strat.Job': [{ key: 'tone', label: 'Tone', kind: 'text' }],
  },
  layout: { run: stratP4_vpcLayout, rank: false },
  draw: stratP4_vpcDraw,
  validate: stratP4_vpcValidate,
  rules: STRAT_P4_VPC_RULES,
  word: (model, id) => stratP4_word('VPC Item', model, id),
  rows: stratP4_rows(['zone', 'tone']),
  text: stratP4_text,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: a Value Proposition Canvas with ${sPlural(I.ids.length, 'element')} and ${sPlural(I.lines.length, 'fit link')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${stratP4_nKind(I.N.get(id), 'VPC Item').toLowerCase()}).`),
    ].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const isRight = n && (n.col || 0) >= 2;
        const f = reset ? 1 : stratM_clamp01((u - (isRight ? 0.38 : 0.05)) / 0.45);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = reset ? 1 : stratM_clamp01((u - 0.25 - (i / Math.max(1, edges.length)) * 0.3) / 0.35);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const V = sView(model, viewId);
      if (!V) return null;
      const I = sIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `vpc-${V.id}`,
        title: `${labelOr(V.title, V.id)}: problem-solution fit`,
        steps: I.ids.map((id, i) => ({
          view: V.id,
          select: id,
          highlight: [id],
          caption: `${i + 1}. ${stratP4_nKind(I.N.get(id), 'VPC Item')}: ${sName(I.N.get(id))}.`,
          duration: 850,
        })),
      }];
    },
  },
  edits: makeStrategyEdits('strat.Product', 'strat.Fit'),
});

/* ============================================================================
   12. strat.matrix-2x2 — Configurable N×M Strategy Matrix
   ============================================================================ */
const STRAT_P4_MATRIX_RULES = {
  'matrix-bounds': 'item col and row indices must fall inside [0, cols-1] and [0, rows-1]',
};

function stratP4_matrixLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const ids = stratP4_liveNodes(I);
  const vp = S_P(view);
  const down = view.direction === 'down';
  const cols = S_CLAMP(Math.round(S_NUM(vp.cols, 3)), 2, 5);
  const rows = S_CLAMP(Math.round(S_NUM(vp.rows, 3)), 2, 5);
  const cellW = 176, cellH = 128, padL = 96, padT = 52;
  const cells = new Map();
  ids.forEach((id, idx) => {
    const n = I.N.get(id), p = S_P(n), pin = Array.isArray(pos[id]) ? pos[id] : null;
    const c = S_CLAMP(Math.floor(pin ? pin[0] : S_NUM(p.col, idx % cols)), 0, cols - 1);
    const r = S_CLAMP(Math.floor(pin ? pin[1] : S_NUM(p.row, Math.floor(idx / cols) % rows)), 0, rows - 1);
    const key = `${c}|${r}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push({ n, c, r, idx });
  });

  const nodes = [];
  cells.forEach(list => {
    list.forEach(({ n, c, r, idx }, si) => {
      const p = S_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const gc = down ? r : c, gr = down ? c : r;
      const ex = pin && pin[0] >= cols ? (pin[0] - cols + 1) * 14 : 0;
      const ey = pin && pin[1] >= rows ? (pin[1] - rows + 1) * 14 : 0;
      const x = r2(padL + gc * cellW + 14 + ex);
      const y = r2(padT + gr * cellH + 28 + si * 48 + ey);
      const w = cellW - 28, h = S_HAS(p.score) ? 44 : 38;
      nodes.push({
        id: n.id,
        label: sName(n),
        sub: S_HAS(p.score) ? String(p.score) : undefined,
        type: n.type || 'strat.Item',
        k: 'file',
        shape: 'strat-card',
        cardKind: 'sticky',
        stickyTone: p.tone,
        stickyIdx: idx,
        tone: sTone(p.tone, idx),
        w,
        h,
        x,
        y,
        col: gc,
        row: gr,
        aria: `${stratP4_nKind(n, 'Item')} ${sName(n)}, cell (${c + 1}, ${r + 1})`,
      });
    });
  });
  sFixOverlaps(nodes, 6, 'y');

  const rawEdges = I.lines.map(e => ({
    id: e.id,
    type: e.type || 'strat.Move',
    from: e.from,
    to: e.to,
    label: S_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'arrow', dashed: e.type === 'uml.CommentLink' },
    aria: stratP4_eAria(e, 'Move', sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
  }));

  const xLabs = Array.isArray(vp.colLabels) ? vp.colLabels : ['Low', 'Medium', 'High', 'Very High', 'Max'].slice(0, cols);
  const yLabs = Array.isArray(vp.rowLabels) ? vp.rowLabels : ['High', 'Medium', 'Low', 'Min', 'Base'].slice(0, rows);
  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: padL - 76, y: padT - 16, w: cols * cellW + 96, h: rows * cellH + 44 },
    legend: [sLegend('Matrix item', `${cols}×${rows} strategy grid`, '<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-panel)" stroke="var(--um-cyan)"/><path d="M10 2v12M18 2v12M3 8h22" stroke="var(--um-border)" stroke-width="1"/>')],
    data: { matrixNM: { cols, rows, cellW, cellH, padL, padT, xLabs, yLabs, xLabel: labelOr(vp.xLabel, 'Competitive Strength / Impact →'), yLabel: labelOr(vp.yLabel, 'Market Attractiveness / Effort ↑') } },
  });
}

function stratP4_matrixDraw(g) {
  const mx = g.matrixNM;
  if (!mx) return { under: '', over: '' };
  const cells = [];
  for (let r = 0; r < mx.rows; r++) {
    for (let c = 0; c < mx.cols; c++) {
      const x = r2(mx.padL + c * mx.cellW), y = r2(mx.padT + r * mx.cellH);
      const priority = c + (mx.rows - 1 - r);
      const tone = priority >= mx.cols ? 'var(--um-green)' : priority === mx.cols - 1 ? 'var(--um-amber)' : 'var(--um-slate)';
      cells.push(`<rect x="${x}" y="${y}" width="${mx.cellW}" height="${mx.cellH}" fill="color-mix(in srgb, ${tone} 7%, var(--um-panel))" stroke="var(--um-border-2)"/>`);
    }
  }
  const colHdrs = mx.xLabs.map((l, c) =>
    `<text x="${r2(mx.padL + (c + 0.5) * mx.cellW)}" y="${r2(mx.padT - 8)}" text-anchor="middle" fill="var(--um-muted)" style="font:700 10.5px var(--um-sans, sans-serif)">${esc(String(l))}</text>`
  ).join('');
  const rowHdrs = mx.yLabs.map((l, r) =>
    `<text x="${r2(mx.padL - 10)}" y="${r2(mx.padT + (r + 0.5) * mx.cellH + 4)}" text-anchor="end" fill="var(--um-muted)" style="font:700 10.5px var(--um-sans, sans-serif)">${esc(String(l))}</text>`
  ).join('');
  const axX = `<text x="${r2(mx.padL + (mx.cols * mx.cellW) / 2)}" y="${r2(mx.padT + mx.rows * mx.cellH + 20)}" text-anchor="middle" fill="var(--um-text)" style="font:600 11px var(--um-sans, sans-serif)">${esc(mx.xLabel)}</text>`;
  const axY = `<text x="${r2(mx.padL - 68)}" y="${r2(mx.padT + (mx.rows * mx.cellH) / 2)}" text-anchor="middle" transform="rotate(-90 ${r2(mx.padL - 68)} ${r2(mx.padT + (mx.rows * mx.cellH) / 2)})" fill="var(--um-text)" style="font:600 11px var(--um-sans, sans-serif)">${esc(mx.yLabel)}</text>`;
  return { under: `<g class="matrix-nm-grid">${cells.join('')}${colHdrs}${rowHdrs}${axX}${axY}</g>`, over: '' };
}

function stratP4_matrixValidate(model, view) {
  const out = [], I = sIndex(model, view), vp = S_P(view);
  const cols = S_CLAMP(Math.round(S_NUM(vp.cols, 3)), 2, 5);
  const rows = S_CLAMP(Math.round(S_NUM(vp.rows, 3)), 2, 5);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.col != null && (typeof p.col !== 'number' || p.col < 0 || p.col >= cols)) {
      out.push({ level: 'error', rule: 'matrix-bounds', path: `${at}.props.col`, ids: [id], message: `matrix-bounds: ${sName(n)} col=${jsonText(p.col)} outside [0, ${cols - 1}]` });
    }
    if (p.row != null && (typeof p.row !== 'number' || p.row < 0 || p.row >= rows)) {
      out.push({ level: 'error', rule: 'matrix-bounds', path: `${at}.props.row`, ids: [id], message: `matrix-bounds: ${sName(n)} row=${jsonText(p.row)} outside [0, ${rows - 1}]` });
    }
  });
  return out;
}

const STRAT_P4_MATRIX_2X2 = registerDiagramType('strat.matrix-2x2', {
  title: 'Configurable N×M Strategy Matrix',
  pack: 'strategy',
  untyped: 'Item',
  untypedLine: 'Move',
  elements: [
    { type: 'strat.Item', label: 'Matrix Item' },
    { type: 'strat.Sticky', label: 'Sticky Note' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Move', label: 'Move' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Item': [{ key: 'col', label: 'Column (0..N-1)', kind: 'number' }, { key: 'row', label: 'Row (0..M-1)', kind: 'number' }, { key: 'score', label: 'Score', kind: 'text' }],
  },
  layout: { run: stratP4_matrixLayout, rank: false },
  draw: stratP4_matrixDraw,
  validate: stratP4_matrixValidate,
  rules: STRAT_P4_MATRIX_RULES,
  word: (model, id) => stratP4_word('Item', model, id),
  rows: stratP4_rows(['col', 'row', 'score']),
  text: stratP4_text,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: an N×M strategy matrix of ${sPlural(I.ids.length, 'item')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${stratP4_nKind(I.N.get(id), 'Item').toLowerCase()}).`),
    ].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : stratM_clamp01((u - p * 0.55) / 0.35);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
    },
    story(model, viewId) {
      const V = sView(model, viewId);
      if (!V) return null;
      const I = sIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `matrix-${V.id}`,
        title: `${labelOr(V.title, V.id)}: portfolio cells`,
        steps: I.ids.map((id, i) => ({ view: V.id, select: id, highlight: [id], caption: `${i + 1}. ${sName(I.N.get(id))}.`, duration: 850 })),
      }];
    },
  },
  edits: makeStrategyEdits('strat.Item', 'strat.Move', () => ({ props: { col: 1, row: 1 } })),
});

/* ============================================================================
   13. strat.five-forces — Porter's Five Forces
   ============================================================================ */
const STRAT_P4_FORCES_RULES = {
  'forces-intensity': 'force intensity must be a number in [1, 5]',
};

function stratP4_forcesLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const ids = stratP4_liveNodes(I);
  const down = view.direction === 'down';
  const cx = 360, cy = 240, dx = down ? 220 : 250, dy = down ? 165 : 148;
  const slots = {
    rivalry: [cx, cy, 'var(--um-rose)', true],
    entrants: [cx, cy - dy, 'var(--um-amber)', false],
    substitutes: [cx, cy + dy, 'var(--um-violet)', false],
    suppliers: [cx - dx, cy, 'var(--um-cyan)', false],
    buyers: [cx + dx, cy, 'var(--um-green)', false],
  };
  const slotOrder = ['rivalry', 'entrants', 'buyers', 'substitutes', 'suppliers'];
  const roleOf = (n, i) => {
    const p = S_P(n), r = String(p.force || n.type || '').toLowerCase();
    if (/rivalry|center/.test(r)) return 'rivalry';
    if (/entrant|new/.test(r)) return 'entrants';
    if (/subst/.test(r)) return 'substitutes';
    if (/suppl/.test(r)) return 'suppliers';
    if (/buyer/.test(r)) return 'buyers';
    return slotOrder[i % 5];
  };

  const taken = new Set();
  const staged = ids.map((id, i) => {
    const n = I.N.get(id), p = S_P(n), pin = Array.isArray(pos[id]) ? pos[id] : null;
    let role = roleOf(n, i);
    if (taken.has(role)) role = slotOrder.find(k => !taken.has(k)) || null;
    if (role) taken.add(role);
    const [, , defTone, isCenter] = role ? slots[role] : [0, 0, 'var(--um-slate)', false];
    const intensity = S_CLAMP(S_NUM(p.intensity, 3), 1, 5);
    const base = {
      id,
      label: sName(n),
      sub: S_HAS(p.summary) ? String(p.summary) : `Force ${intensity}/5`,
      isCenter,
      intensity,
      forceRole: role || 'extra',
      type: n.type || 'strat.Force',
      k: 'file',
      shape: 'strat-p4-force',
      tone: p.tone ? sTone(p.tone, i) : defTone,
      aria: `${stratP4_nKind(n, 'Force')} ${sName(n)}, intensity ${intensity} of 5`,
    };
    const sz = SHAPE['strat-p4-force'].size(base);
    return { base, sz, role, pin };
  });

  const extras = staged.filter(item => !item.role);
  const extraCols = Math.min(3, Math.max(1, extras.length));
  const extraColW = Array.from({ length: extraCols }, () => 0);
  extras.forEach((item, ei) => {
    const c = ei % extraCols;
    extraColW[c] = Math.max(extraColW[c], item.sz.w);
  });
  const extraGapX = 24, extraGapY = 22, extraTopY = cy + dy + 64;
  const totalExtraW = extraColW.reduce((a, b) => a + b, 0) + extraGapX * Math.max(0, extraCols - 1);
  const extraStartX = cx - totalExtraW / 2;
  const extraColCenterX = [];
  let curExtraX = extraStartX;
  for (let c = 0; c < extraCols; c++) {
    extraColCenterX.push(curExtraX + extraColW[c] / 2);
    curExtraX += extraColW[c] + extraGapX;
  }

  let extraIdx = 0;
  const nodes = staged.map(({ base, sz, role, pin }) => {
    let sx, sy, col, row;
    if (role) {
      [sx, sy] = slots[role];
      col = role === 'suppliers' ? 0 : role === 'buyers' ? 2 : 1;
      row = role === 'entrants' ? 0 : role === 'substitutes' ? 2 : 1;
    } else {
      const ei = extraIdx++;
      const ec = ei % extraCols, er = Math.floor(ei / extraCols);
      sx = extraColCenterX[ec];
      sy = extraTopY + er * (sz.h + extraGapY) + sz.h / 2;
      col = ec;
      row = 3 + er;
    }
    const px = r2(sx - sz.w / 2 + (pin ? pin[0] * 24 : 0));
    const py = r2(sy - sz.h / 2 + (pin ? pin[1] * 24 : 0));
    return { ...base, ...sz, x: px, y: py, col: pin ? pin[0] : col, row: pin ? pin[1] : row };
  });

  const centerNode = nodes.find(n => n.isCenter) || nodes[0];
  const rawEdges = I.lines.length
    ? I.lines.map(e => ({
      id: e.id,
      type: e.type || 'strat.Pressure',
      from: e.from,
      to: e.to,
      label: S_HAS(e.label) ? String(e.label).trim() : undefined,
      end: { from: 'none', to: 'arrow' },
      aria: stratP4_eAria(e, 'Pressure', sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
    }))
    : (centerNode ? nodes.filter(n => n.id !== centerNode.id && n.forceRole !== 'extra').map((n, i) => ({
      id: `force-${i}`,
      type: 'strat.Pressure',
      from: n.id,
      to: centerNode.id,
      end: { from: 'none', to: 'arrow' },
      aria: `Pressure from ${n.label} to ${centerNode.label}`,
    })) : []);

  return sFinishGeo(nodes, rawEdges, model, view, {
    legend: [
      sLegend('Industry Rivalry', 'central competitive arena', '<polygon points="6,2 22,2 26,6 26,10 22,14 6,14 2,10 2,6" fill="var(--um-rose-f)" stroke="var(--um-rose)"/>'),
      sLegend('Force intensity', '1..5 pressure bar', '<rect x="3" y="6" width="22" height="4" rx="2" fill="var(--um-amber)"/>'),
    ],
    data: { fiveForces: { cx, cy, dx, dy } },
  });
}

function stratP4_forcesDraw(g) {
  const ff = g.fiveForces;
  if (!ff) return { under: '', over: '' };
  return {
    under: `<g class="five-forces-rings"><ellipse cx="${ff.cx}" cy="${ff.cy}" rx="${ff.dx}" ry="${ff.dy}" fill="none" stroke="var(--um-border)" stroke-dasharray="6 4"/></g>`,
    over: '',
  };
}

function stratP4_forcesValidate(model, view) {
  const out = [], I = sIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.intensity != null && (typeof p.intensity !== 'number' || !Number.isFinite(p.intensity) || p.intensity < 1 || p.intensity > 5)) {
      out.push({ level: 'error', rule: 'forces-intensity', path: `${at}.props.intensity`, ids: [id], message: `forces-intensity: ${sName(n)} intensity ${jsonText(p.intensity)} must be in [1, 5]` });
    }
  });
  return out;
}

const STRAT_P4_FIVE_FORCES = registerDiagramType('strat.five-forces', {
  title: "Porter's Five Forces",
  pack: 'strategy',
  untyped: 'Force',
  untypedLine: 'Pressure',
  elements: [
    { type: 'strat.Rivalry', label: 'Industry Rivalry' },
    { type: 'strat.Force', label: 'Competitive Force' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Pressure', label: 'Force Pressure' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Force': [{ key: 'force', label: 'Force (entrants/buyers/suppliers/substitutes)', kind: 'text' }, { key: 'intensity', label: 'Intensity (1..5)', kind: 'number' }],
    'strat.Rivalry': [{ key: 'intensity', label: 'Intensity (1..5)', kind: 'number' }],
  },
  layout: { run: stratP4_forcesLayout, rank: false },
  draw: stratP4_forcesDraw,
  validate: stratP4_forcesValidate,
  rules: STRAT_P4_FORCES_RULES,
  word: (model, id) => stratP4_word('Force', model, id),
  rows: stratP4_rows(['force', 'intensity', 'summary']),
  text: stratP4_text,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: Porter's Five Forces analysis of ${sPlural(I.ids.length, 'force')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${stratP4_nKind(I.N.get(id), 'Force').toLowerCase()}).`),
    ].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const byId = new Map(((geo && geo.nodes) || []).map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const f = reset ? 1 : (n && n.isCenter ? stratM_clamp01((u - 0.35) / 0.5) : stratM_clamp01(u / 0.45));
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i, arr) => {
        const f = reset ? 1 : stratM_clamp01((u - 0.2 - (i / Math.max(1, arr.length)) * 0.25) / 0.4);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
    },
    story(model, viewId) {
      const V = sView(model, viewId);
      if (!V) return null;
      const I = sIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `forces-${V.id}`,
        title: `${labelOr(V.title, V.id)}: competitive pressure`,
        steps: I.ids.map((id, i) => ({ view: V.id, select: id, highlight: [id], caption: `${i + 1}. ${sName(I.N.get(id))} (${S_NUM(S_P(I.N.get(id)).intensity, 3)}/5).`, duration: 850 })),
      }];
    },
  },
  edits: makeStrategyEdits('strat.Force', 'strat.Pressure', () => ({ props: { intensity: 3 } })),
});

/* ============================================================================
   14. strat.empathy-map — User Empathy Map (4-Quad + Pains/Gains)
   ============================================================================ */
const STRAT_P4_EMPATHY_RULES = {
  'empathy-quadrant': 'empathy items should target says, thinks, does, feels, pains, or gains',
};
const STRAT_P4_EMP_QUADS = new Set(['says', 'thinks', 'does', 'feels', 'pains', 'gains']);

function stratP4_empathyLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const ids = stratP4_liveNodes(I);
  const padX = 36, padY = 36, quadW = 340, quadH = 176, trayH = 128;
  const cx = padX + quadW, cy = padY + quadH;
  const persona = ids.map(id => I.N.get(id)).find(n => n.type === 'strat.Persona');
  const stickies = ids.map(id => I.N.get(id)).filter(n => !persona || n.id !== persona.id);
  const buckets = { says: [], thinks: [], does: [], feels: [], pains: [], gains: [] };
  const keys = Object.keys(buckets);
  stickies.forEach((n, i) => {
    const q = String(S_P(n).quadrant || '').trim().toLowerCase();
    buckets[STRAT_P4_EMP_QUADS.has(q) ? q : keys[i % 6]].push(n);
  });

  const nodes = [];
  if (persona) {
    const pin = Array.isArray(pos[persona.id]) ? pos[persona.id] : null;
    const base = { id: persona.id, label: sName(persona), type: persona.type, k: 'file', shape: 'strat-p4-persona', tone: 'var(--um-violet)', aria: `Persona ${sName(persona)}` };
    const sz = SHAPE['strat-p4-persona'].size(base);
    nodes.push({ ...base, ...sz, x: r2(cx - sz.w / 2 + (pin ? pin[0] * 18 : 0)), y: r2(cy - sz.h / 2 + (pin ? pin[1] * 18 : 0)), col: 1, row: 1, quadKey: 'persona' });
  }

  const placeQuad = (list, x0, y0, w, tone, qKey, qIdx) => {
    const cols = list.length <= 2 ? 1 : 2, cardW = cols === 1 ? Math.min(220, w - 28) : Math.floor((w - 64) / cols);
    list.forEach((n, idx) => {
      const p = S_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const c = idx % cols, r = Math.floor(idx / cols);
      const x = r2(x0 + 14 + c * (cardW + 10) + (pin ? pin[0] * 16 : 0));
      const y = r2(y0 + 34 + r * 52 + (pin ? pin[1] * 16 : 0));
      nodes.push({
        id: n.id,
        label: sName(n),
        type: n.type || 'strat.Insight',
        k: 'file',
        shape: 'strat-card',
        cardKind: 'sticky',
        stickyTone: p.tone,
        stickyIdx: qIdx,
        tone,
        quadKey: qKey,
        w: cardW,
        h: 42,
        x,
        y,
        col: pin ? pin[0] : (qKey === 'thinks' || qKey === 'feels' || qKey === 'gains' ? 1 : 0),
        row: pin ? pin[1] : (qKey === 'says' || qKey === 'thinks' ? 0 : qKey === 'pains' || qKey === 'gains' ? 2 : 1),
        aria: `${stratP4_nKind(n, 'Insight')} ${sName(n)}, ${qKey}`,
      });
    });
  };
  placeQuad(buckets.says, padX, padY, quadW - 44, 'var(--um-cyan)', 'says', 0);
  placeQuad(buckets.thinks, cx + 52, padY, quadW - 44, 'var(--um-violet)', 'thinks', 1);
  placeQuad(buckets.does, padX, cy + 28, quadW - 44, 'var(--um-amber)', 'does', 2);
  placeQuad(buckets.feels, cx + 52, cy + 28, quadW - 44, 'var(--um-green)', 'feels', 3);
  placeQuad(buckets.pains, padX, padY + quadH * 2 + 12, quadW, 'var(--um-rose)', 'pains', 4);
  placeQuad(buckets.gains, cx, padY + quadH * 2 + 12, quadW, 'var(--um-green)', 'gains', 5);

  const rawEdges = I.lines.map(e => ({
    id: e.id,
    type: e.type || 'strat.Relation',
    from: e.from,
    to: e.to,
    label: S_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'arrow', dashed: e.type === 'uml.CommentLink' },
    aria: stratP4_eAria(e, 'Relation', sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
  }));

  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: padX, y: padY, w: quadW * 2, h: quadH * 2 + trayH + 16 },
    legend: [sLegend('Empathy quadrant', 'Says / Thinks / Does / Feels + Pains / Gains', '<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-panel)" stroke="var(--um-violet)"/><path d="M14 2v12M3 8h22" stroke="var(--um-border)" stroke-width="1"/>')],
    data: { empathyMap: { padX, padY, quadW, quadH, trayH, cx, cy } },
  });
}

function stratP4_empathyDraw(g) {
  const em = g.empathyMap;
  if (!em) return { under: '', over: '' };
  const { padX, padY, quadW, quadH, trayH, cx, cy } = em;
  const quads = [
    [padX, padY, quadW, quadH, 'Says', 'var(--um-cyan)', false],
    [cx, padY, quadW, quadH, 'Thinks', 'var(--um-violet)', true],
    [padX, cy, quadW, quadH, 'Does', 'var(--um-amber)', false],
    [cx, cy, quadW, quadH, 'Feels', 'var(--um-green)', true],
    [padX, padY + quadH * 2 + 12, quadW, trayH, 'Pains', 'var(--um-rose)', false],
    [cx, padY + quadH * 2 + 12, quadW, trayH, 'Gains', 'var(--um-green)', true],
  ].map(([x, y, w, h, title, tone, rightAlign]) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="color-mix(in srgb, ${tone} 6%, var(--um-panel))" stroke="var(--um-border-2)"/>`
    + `<text x="${rightAlign ? Number(x) + Number(w) - 12 : Number(x) + 12}" y="${Number(y) + 20}"${rightAlign ? ' text-anchor="end"' : ''} fill="${tone}" style="font:700 11px var(--um-sans, sans-serif)">${title}</text>`
  ).join('');
  return { under: `<g class="empathy-grid">${quads}</g>`, over: '' };
}

function stratP4_empathyValidate(model, view) {
  const out = [], I = sIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.quadrant != null && !STRAT_P4_EMP_QUADS.has(String(p.quadrant).trim().toLowerCase())) {
      out.push({ level: 'warning', rule: 'empathy-quadrant', path: `${at}.props.quadrant`, ids: [id], message: `empathy-quadrant: ${sName(n)} quadrant ${jsonText(p.quadrant)} is unknown` });
    }
  });
  return out;
}

const STRAT_P4_EMPATHY_MAP = registerDiagramType('strat.empathy-map', {
  title: 'User Empathy Map',
  pack: 'strategy',
  untyped: 'Insight',
  untypedLine: 'Relation',
  elements: [
    { type: 'strat.Persona', label: 'Persona' },
    { type: 'strat.Insight', label: 'Empathy Note' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Relation', label: 'Relation' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Insight': [{ key: 'quadrant', label: 'Quadrant (says/thinks/does/feels/pains/gains)', kind: 'text' }],
  },
  layout: { run: stratP4_empathyLayout, rank: false },
  draw: stratP4_empathyDraw,
  validate: stratP4_empathyValidate,
  rules: STRAT_P4_EMPATHY_RULES,
  word: (model, id) => stratP4_word('Insight', model, id),
  rows: stratP4_rows(['quadrant']),
  text: stratP4_text,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: an empathy map with ${sPlural(I.ids.length, 'element')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${stratP4_nKind(I.N.get(id), 'Insight').toLowerCase()}).`),
    ].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const order = { persona: 0, says: 0.12, thinks: 0.25, feels: 0.4, does: 0.55, pains: 0.68, gains: 0.78 };
      const byId = new Map(((geo && geo.nodes) || []).map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const p = n && order[n.quadKey] != null ? order[n.quadKey] : 0.3;
        const f = reset ? 1 : stratM_clamp01((u - p * 0.75) / 0.25);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
    },
    story(model, viewId) {
      const V = sView(model, viewId);
      if (!V) return null;
      const I = sIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `empathy-${V.id}`,
        title: `${labelOr(V.title, V.id)}: persona reflection`,
        steps: I.ids.map((id, i) => ({ view: V.id, select: id, highlight: [id], caption: `${i + 1}. ${sName(I.N.get(id))}.`, duration: 850 })),
      }];
    },
  },
  edits: makeStrategyEdits('strat.Insight', 'strat.Relation', () => ({ props: { quadrant: 'says' } })),
});

/* ============================================================================
   15. strat.double-diamond — Design Thinking Double Diamond
   ============================================================================ */
const STRAT_P4_DD_PHASES = ['discover', 'define', 'develop', 'deliver'];
const STRAT_P4_DD_RULES = {
  'diamond-phase': 'double-diamond items should target discover, define, develop, or deliver',
};

function stratP4_ddLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const ids = stratP4_liveNodes(I);
  const padX = 40, padY = 48, qW = 212, h = 300;
  const cols = { discover: [], define: [], develop: [], deliver: [] };
  ids.forEach((id, i) => {
    const n = I.N.get(id), ph = String(S_P(n).phase || '').trim().toLowerCase();
    const key = STRAT_P4_DD_PHASES.includes(ph) ? ph : STRAT_P4_DD_PHASES[i % 4];
    cols[key].push(n);
  });

  const nodes = [];
  const tones = ['var(--um-cyan)', 'var(--um-violet)', 'var(--um-amber)', 'var(--um-green)'];
  STRAT_P4_DD_PHASES.forEach((ph, ci) => {
    const list = cols[ph];
    list.forEach((n, ri) => {
      const p = S_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const base = {
        id: n.id,
        label: sName(n),
        sub: S_HAS(p.deliverable) ? String(p.deliverable) : undefined,
        pillKind: n.type === 'strat.Gate' ? 'milestone' : 'pill',
        highlight: n.type === 'strat.Phase' || n.type === 'strat.Gate',
        type: n.type || 'strat.Deliverable',
        k: 'file',
        shape: 'strat-p4-pill',
        tone: p.tone ? sTone(p.tone, ci) : tones[ci],
        phaseIdx: ci,
        aria: `${stratP4_nKind(n, 'Deliverable')} ${sName(n)}, ${ph} phase`,
      };
      const sz = SHAPE['strat-p4-pill'].size(base);
      const w = Math.min(qW - 36, sz.w);
      const xNudge = (ci === 0 || ci === 2) ? 12 : -12;
      const startY = padY + 92;
      const x = r2(padX + ci * qW + (qW - w) / 2 + xNudge + (pin ? pin[0] * 18 : 0));
      const y = r2(startY + ri * 54 + (pin ? pin[1] * 18 : 0));
      nodes.push({ ...base, w: r2(w), h: sz.h, x, y, col: ci, row: ri });
    });
  });

  const rawEdges = I.lines.map(e => ({
    id: e.id,
    type: e.type || 'strat.Flow',
    from: e.from,
    to: e.to,
    label: S_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'arrow', dashed: e.type === 'uml.CommentLink' },
    aria: stratP4_eAria(e, 'Flow', sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
  }));

  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: padX, y: padY - 12, w: qW * 4, h: h + 32 },
    legend: [sLegend('Double Diamond', 'Diverge ◇ Converge -> Diverge ◇ Converge', '<polygon points="2,8 8,2 14,8 8,14" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><polygon points="14,8 20,2 26,8 20,14" fill="var(--um-green-f)" stroke="var(--um-green)"/>')],
    data: { doubleDiamond: { padX, padY, qW, h, tones } },
  });
}

function stratP4_ddDraw(g) {
  const dd = g.doubleDiamond;
  if (!dd) return { under: '', over: '' };
  const { padX, padY, qW, h } = dd;
  const cy = r2(padY + h / 2);
  const d1 = `M${padX} ${cy}L${padX + qW} ${padY + 26}L${padX + qW * 2} ${cy}L${padX + qW} ${padY + h - 26}Z`;
  const d2 = `M${padX + qW * 2} ${cy}L${padX + qW * 3} ${padY + 26}L${padX + qW * 4} ${cy}L${padX + qW * 3} ${padY + h - 26}Z`;
  const labels = ['1. Discover (Diverge)', '2. Define (Converge)', '3. Develop (Diverge)', '4. Deliver (Converge)'].map((t, i) =>
    `<text x="${r2(padX + (i + 0.5) * qW)}" y="${padY + 12}" text-anchor="middle" fill="${dd.tones[i]}" style="font:700 11px var(--um-sans, sans-serif)">${t}</text>`
  ).join('');
  const div = `<line x1="${padX + qW}" y1="${padY + 26}" x2="${padX + qW}" y2="${padY + h - 26}" stroke="var(--um-border)" stroke-dasharray="4 3"/>`
    + `<line x1="${padX + qW * 3}" y1="${padY + 26}" x2="${padX + qW * 3}" y2="${padY + h - 26}" stroke="var(--um-border)" stroke-dasharray="4 3"/>`;
  return {
    under: `<g class="double-diamond-poly"><path d="${d1}" fill="color-mix(in srgb, var(--um-cyan) 7%, var(--um-panel))" stroke="var(--um-cyan)" stroke-width="1.8"/><path d="${d2}" fill="color-mix(in srgb, var(--um-green) 7%, var(--um-panel))" stroke="var(--um-green)" stroke-width="1.8"/>${div}${labels}</g>`,
    over: '',
  };
}

function stratP4_ddValidate(model, view) {
  const out = [], I = sIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.phase != null && !STRAT_P4_DD_PHASES.includes(String(p.phase).trim().toLowerCase())) {
      out.push({ level: 'warning', rule: 'diamond-phase', path: `${at}.props.phase`, ids: [id], message: `diamond-phase: ${sName(n)} phase ${jsonText(p.phase)} should be discover, define, develop, or deliver` });
    }
  });
  return out;
}

const STRAT_P4_DOUBLE_DIAMOND = registerDiagramType('strat.double-diamond', {
  title: 'Design Thinking Double Diamond',
  pack: 'strategy',
  untyped: 'Deliverable',
  untypedLine: 'Flow',
  elements: [
    { type: 'strat.Phase', label: 'Phase' },
    { type: 'strat.Deliverable', label: 'Deliverable' },
    { type: 'strat.Gate', label: 'Synthesis Gate' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Flow', label: 'Phase flow' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Deliverable': [{ key: 'phase', label: 'Phase (discover/define/develop/deliver)', kind: 'text' }],
  },
  layout: { run: stratP4_ddLayout, rank: false },
  draw: stratP4_ddDraw,
  validate: stratP4_ddValidate,
  rules: STRAT_P4_DD_RULES,
  word: (model, id) => stratP4_word('Deliverable', model, id),
  rows: stratP4_rows(['phase', 'deliverable']),
  text: stratP4_text,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: a Double Diamond design process of ${sPlural(I.ids.length, 'item')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${stratP4_nKind(I.N.get(id), 'Deliverable').toLowerCase()}).`),
    ].join('\n');
  },
  motion: {
    archetype: 'timeline-sweep',
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 440); },
    interact: stratM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      const byId = new Map(((geo && geo.nodes) || []).map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const p = n ? (n.phaseIdx || 0) / 3 : 0;
        const f = reset ? 1 : stratM_clamp01((u - p * 0.65) / 0.3);
        stratM_sty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
    },
    story(model, viewId) {
      const V = sView(model, viewId);
      if (!V) return null;
      const I = sIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `diamond-${V.id}`,
        title: `${labelOr(V.title, V.id)}: design process`,
        steps: I.ids.map((id, i) => ({ view: V.id, select: id, highlight: [id], caption: `${i + 1}. ${sName(I.N.get(id))}.`, duration: 850 })),
      }];
    },
  },
  edits: makeStrategyEdits('strat.Deliverable', 'strat.Flow', () => ({ props: { phase: 'discover' } })),
});

/* ============================================================================
   16. strat.feature-matrix — Competitive Feature Comparison Matrix
   ============================================================================ */
const STRAT_P4_FEAT_RULES = {
  'feature-support': 'support rating values should be full, partial, none, boolean, or a short tier label',
};

function stratP4_featureLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const ids = stratP4_liveNodes(I);
  const products = ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Product');
  const features = ids.map(id => I.N.get(id)).filter(n => n.type !== 'strat.Product' && n.type !== 'uml.Comment');
  const colList = products.length ? products : [{ id: '_ours', label: 'Our Product', props: { isOurs: true } }];
  const featW = 200, colW = 136, rowH = 52, headH = 52, padX = 32, padY = 32;
  const nodes = [];

  colList.forEach((pr, ci) => {
    const p = S_P(pr), pin = Array.isArray(pos[pr.id]) ? pos[pr.id] : null;
    const isOurs = p.isOurs === true || p.highlight === true || ci === 0;
    const x = r2(padX + featW + 12 + ci * colW + (pin ? pin[0] * 16 : 0));
    const y = r2(padY + (pin ? pin[1] * 16 : 0));
    if (products.length) {
      nodes.push({
        id: pr.id,
        label: sName(pr),
        sub: S_HAS(p.price) ? String(p.price) : (isOurs ? 'Our Product' : undefined),
        pillKind: 'pill',
        highlight: isOurs,
        type: pr.type || 'strat.Product',
        k: 'file',
        shape: 'strat-p4-pill',
        tone: isOurs ? 'var(--um-green)' : sTone(p.tone, ci + 1),
        isProduct: true,
        isOurs,
        w: colW - 10,
        h: headH - 6,
        x,
        y,
        col: ci + 1,
        row: 0,
        aria: `Product ${sName(pr)}${isOurs ? ', highlighted' : ''}`,
      });
    }
  });

  const matrixCells = [];
  features.forEach((ft, ri) => {
    const p = S_P(ft), pin = Array.isArray(pos[ft.id]) ? pos[ft.id] : null;
    const y = r2(padY + headH + 10 + ri * rowH + (pin ? pin[1] * 52 : 0));
    const x = r2(padX + (pin ? pin[0] * 24 : 0));
    nodes.push({
      id: ft.id,
      label: sName(ft),
      sub: S_HAS(p.category) ? String(p.category) : undefined,
      type: ft.type || 'strat.Feature',
      k: 'file',
      shape: 'strat-card',
      tone: 'var(--um-cyan)',
      w: featW,
      h: rowH - 6,
      x,
      y,
      col: 0,
      row: ri + 1,
      aria: `${stratP4_nKind(ft, 'Feature')} ${sName(ft)}`,
    });
    const scores = S_OBJ(p.scores) ? p.scores : S_OBJ(p.support) ? p.support : {};
    colList.forEach((pr, ci) => {
      const raw = scores[pr.id] ?? scores[sName(pr)] ?? (ci === 0 ? 'full' : 'partial');
      const norm = raw === true || /^full$/i.test(String(raw)) ? 'full'
        : raw === false || /^none$/i.test(String(raw)) ? 'none'
          : /^partial$/i.test(String(raw)) ? 'partial'
            : String(raw);
      const isOurs = S_P(pr).isOurs === true || S_P(pr).highlight === true || ci === 0;
      matrixCells.push({
        cx: r2(padX + featW + 12 + ci * colW + (colW - 10) / 2),
        cy: r2(y + (rowH - 6) / 2),
        val: norm,
        isOurs,
        ri,
        ci,
      });
    });
  });

  const rawEdges = I.lines.map(e => ({
    id: e.id,
    type: e.type || 'strat.Compare',
    from: e.from,
    to: e.to,
    label: S_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'arrow', dashed: e.type === 'uml.CommentLink' },
    aria: stratP4_eAria(e, 'Compare', sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
  }));

  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: padX, y: padY, w: featW + 16 + colList.length * colW, h: headH + 16 + Math.max(1, features.length) * rowH },
    legend: [
      sLegend('Full ✓', 'full capability support', '<circle cx="14" cy="8" r="5.5" fill="var(--um-green)"/>'),
      sLegend('Partial ◐', 'partial or add-on', '<circle cx="14" cy="8" r="5.5" fill="none" stroke="var(--um-amber)" stroke-width="1.6"/><path d="M14 2.5A5.5 5.5 0 0 0 14 13.5Z" fill="var(--um-amber)"/>'),
      sLegend('None ○', 'not supported', '<circle cx="14" cy="8" r="5.5" fill="none" stroke="var(--um-muted)" stroke-width="1.4"/>'),
    ],
    data: { featureMatrix: { padX, padY, featW, colW, rowH, headH, cols: colList.length, rows: features.length, cells: matrixCells } },
  });
}

function stratP4_featureDraw(g) {
  const fm = g.featureMatrix;
  if (!fm) return { under: '', over: '' };
  const rowBands = Array.from({ length: fm.rows }, (_, ri) => {
    const y = r2(fm.padY + fm.headH + 8 + ri * fm.rowH);
    return `<rect x="${fm.padX}" y="${y}" width="${r2(fm.featW + 12 + fm.cols * fm.colW)}" height="${fm.rowH - 2}" rx="4" fill="color-mix(in srgb, var(--um-border) ${ri % 2 === 0 ? 18 : 6}%, transparent)"/>`;
  }).join('');
  const cells = fm.cells.map(c => {
    const cls = `fm-cell${c.isOurs ? ' fm-ours' : ' fm-comp'}`;
    if (c.val === 'full') {
      return `<g class="${cls}" data-ri="${c.ri}" data-ci="${c.ci}"><circle cx="${c.cx}" cy="${c.cy}" r="8" fill="color-mix(in srgb, var(--um-green) 18%, var(--um-panel))" stroke="var(--um-green)" stroke-width="1.6"/><path d="M${r2(c.cx - 3.5)} ${r2(c.cy + 0.3)}l2.4 2.5 4.8-5" fill="none" stroke="var(--um-green)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    }
    if (c.val === 'partial') {
      return `<g class="${cls}" data-ri="${c.ri}" data-ci="${c.ci}"><circle cx="${c.cx}" cy="${c.cy}" r="8" fill="none" stroke="var(--um-amber)" stroke-width="1.6"/><path d="M${c.cx} ${r2(c.cy - 8)}A8 8 0 0 0 ${c.cx} ${r2(c.cy + 8)}Z" fill="var(--um-amber)"/></g>`;
    }
    if (c.val === 'none') {
      return `<g class="${cls}" data-ri="${c.ri}" data-ci="${c.ci}"><circle cx="${c.cx}" cy="${c.cy}" r="8" fill="none" stroke="var(--um-muted)" stroke-width="1.4" opacity="0.65"/></g>`;
    }
    return `<g class="${cls}" data-ri="${c.ri}" data-ci="${c.ci}"><text x="${c.cx}" y="${r2(c.cy + 4)}" text-anchor="middle" fill="var(--um-text)" style="font:600 10.5px var(--um-mono, monospace)">${esc(fit(c.val, 10.5, fm.colW - 16))}</text></g>`;
  }).join('');
  return { under: `<g class="feature-matrix-grid">${rowBands}</g>`, over: `<g class="feature-matrix-cells">${cells}</g>` };
}

function stratP4_featureValidate(model, view) {
  const out = [], I = sIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    const scores = S_OBJ(p.scores) ? p.scores : S_OBJ(p.support) ? p.support : null;
    if (scores) {
      Object.entries(scores).forEach(([k, v]) => {
        if (v != null && typeof v !== 'string' && typeof v !== 'boolean' && typeof v !== 'number') {
          out.push({ level: 'error', rule: 'feature-support', path: `${at}.props.scores.${k}`, ids: [id], message: `feature-support: invalid value ${jsonText(v)} for ${k}` });
        }
      });
    }
  });
  return out;
}

const STRAT_P4_FEATURE_MATRIX = registerDiagramType('strat.feature-matrix', {
  title: 'Competitive Feature Comparison Matrix',
  pack: 'strategy',
  untyped: 'Feature',
  untypedLine: 'Compare',
  elements: [
    { type: 'strat.Product', label: 'Product / Competitor' },
    { type: 'strat.Feature', label: 'Feature Row' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Compare', label: 'Compare' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Product': [{ key: 'isOurs', label: 'Highlight as Ours', kind: 'bool' }, { key: 'price', label: 'Price / Tier', kind: 'text' }],
    'strat.Feature': [{ key: 'category', label: 'Category', kind: 'text' }],
  },
  layout: { run: stratP4_featureLayout, rank: false },
  draw: stratP4_featureDraw,
  validate: stratP4_featureValidate,
  rules: STRAT_P4_FEAT_RULES,
  word: (model, id) => stratP4_word('Feature', model, id),
  rows: stratP4_rows(['category', 'price', 'isOurs']),
  text: stratP4_text,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: a competitive feature matrix with ${sPlural(I.ids.length, 'entry')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${stratP4_nKind(I.N.get(id), 'Feature').toLowerCase()}).`),
    ].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    controls: ['compare'],
    enter(svg, _geo, opts) { return stratM_enter(svg, opts, 420); },
    interact: stratM_focusInteract,
    simulate(svg, _geo, { mode } = {}) {
      if (!svg) return;
      const before = mode === 'before';
      svg.querySelectorAll('.fm-comp').forEach(el => stratM_sty(el, 'opacity', before ? '1' : '0.45'));
      svg.querySelectorAll('.fm-ours').forEach(el => stratM_sty(el, 'opacity', before ? '0.55' : '1'));
    },
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = stratM_clamp01(t), reset = u >= 0.999;
      svg.querySelectorAll('.fm-cell').forEach((el, i, arr) => {
        const f = reset ? 1 : stratM_clamp01((u - (i / Math.max(1, arr.length)) * 0.65) / 0.3);
        stratM_sty(el, 'opacity', reset ? '' : String(r2(0.18 + 0.82 * f)));
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => stratM_sty(el, 'opacity', reset ? '1' : String(r2(0.35 + 0.65 * u))));
    },
    story(model, viewId) {
      const V = sView(model, viewId);
      if (!V) return null;
      const I = sIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `feature-matrix-${V.id}`,
        title: `${labelOr(V.title, V.id)}: competitive edge`,
        steps: I.ids.map((id, i) => ({ view: V.id, select: id, highlight: [id], caption: `${i + 1}. ${sName(I.N.get(id))}.`, duration: 850 })),
      }];
    },
  },
  edits: makeStrategyEdits('strat.Feature', 'strat.Compare', () => ({ props: { category: 'Core' } })),
});

export { STRAT_WARDLEY, STRAT_QUADRANT, STRAT_RADAR, STRAT_POLAR, STRAT_JOURNEY, STRAT_STORY_MAP, STRAT_LVP, STRAT_P4_CANVAS, STRAT_P4_DRIVER_TREE, STRAT_P4_ROADMAP, STRAT_P4_VPC, STRAT_P4_MATRIX_2X2, STRAT_P4_FIVE_FORCES, STRAT_P4_EMPATHY_MAP, STRAT_P4_DOUBLE_DIAMOND, STRAT_P4_FEATURE_MATRIX };
