import { registerDiagramType, idTable, kindWord, countOf } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit } from '../core/text.js';
import { SHAPE, r2, portsOn } from '../draw/shapes.js';
import { PRIMITIVES, TYPED_SHAPES, minOf, maxOf, safeNum, safePin, resolveOverlaps } from '../typed/draw.js';

/* ---------- Quantitative & BI Charts Pack (umlimator/charts) ----------
   Registers 8 chart diagram types:
   - chart.sankey     Proportional Flow Ribbons
   - chart.bar        Categorical / Grouped / Stacked Bars
   - chart.line       Line / Slopegraph / Ridgeline Series
   - chart.scatter    Scatter / Bubble Plot
   - chart.heatmap    2D Intensity Matrix
   - chart.treemap    Hierarchical Proportional Tiles
   - chart.waterfall  Cumulative Bridge Bars
   - chart.unit-grid  Proportional Unit / Waffle Grid
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

const CH_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const CH_ARR = x => (Array.isArray(x) ? x : []);
const CH_HAS = x => x != null && String(x).trim() !== '';
const CH_P = x => (CH_OBJ(x && x.props) ? x.props : {});
const CH_PALETTE = [
  'var(--um-chart-1, var(--um-cyan))',
  'var(--um-chart-2, var(--um-green))',
  'var(--um-chart-3, var(--um-violet))',
  'var(--um-chart-4, var(--um-amber))',
  'var(--um-chart-5, var(--um-rose))',
  'var(--um-chart-6, var(--um-orange))',
  'var(--um-chart-7, var(--um-fuchsia))',
  'var(--um-chart-8, var(--um-slate))',
];
const chColor = i => CH_PALETTE[((i % CH_PALETTE.length) + CH_PALETTE.length) % CH_PALETTE.length];
const chPlural = (k, w) => countOf(k, w);
const chIdx = model => {
  const at = new Map(), edges = [];
  CH_ARR(model && model.nodes).forEach(n => { if (CH_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  CH_ARR(model && model.edges).forEach(e => { if (CH_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const chEdgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const chWord = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const chWordHook = untyped => (model, id) => {
  const n = chIdx(model).at.get(id);
  return n ? chWord(untyped, n) : null;
};
const chRowsHook = keys => (model, _view, id) => {
  const n = chIdx(model).at.get(id);
  if (!n) return null;
  const p = CH_P(n);
  const rows = keys.filter(k => p[k] != null && String(p[k]).trim() !== '').map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : CH_OBJ(p[k]) ? JSON.stringify(p[k]) : p[k]}`);
  return rows.length ? rows : null;
};
const chTextHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...chIdx(model).edges];
  const e = edges.find(x => CH_OBJ(x) && (x.id === id || x._id === id));
  if (!e) return null;
  const v = CH_P(e).value;
  return CH_HAS(e.label) ? String(e.label) : v != null ? String(v) : null;
};
const chFreeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'item').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'item';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const chGridVal = (model, view) => (view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0);
const chSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function chSnapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: chSnap(n.x, g), y: chSnap(n.y, g), w: Math.max(g, chSnap(n.w, g)), h: Math.max(g, chSnap(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = CH_ARR(geo.families).map(f => ({ ...f, x: chSnap(f.x, g), y: chSnap(f.y, g), w: Math.max(g, chSnap(f.w, g)), h: Math.max(g, chSnap(f.h, g)) }));
  const bounds = { x: chSnap(geo.bounds.x, g), y: chSnap(geo.bounds.y, g), w: Math.max(g, chSnap(geo.bounds.w, g)), h: Math.max(g, chSnap(geo.bounds.h, g)) };
  return { ...geo, nodes, byId, families, bounds };
}
const chLeg = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const chOrd = (shown, pos) => {
  const idx = new Map(shown.map((id, i) => [id, i]));
  return (a, b) => {
    const pa = CH_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null;
    const pb = CH_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[0] - pb[0]) || (pa[1] - pb[1]) || ((idx.get(a) ?? 0) - (idx.get(b) ?? 0));
    return (idx.get(a) ?? 0) - (idx.get(b) ?? 0);
  };
};
function chEdits(defaultNode, defaultProps, defaultLine = null) {
  return {
    add(model, view, entry, label) {
      const type = (entry && entry.type) || defaultNode;
      const id = chFreeId(model, type.split('.').pop());
      const vid = CH_OBJ(view) ? view.id : (typeof view === 'string' ? view : undefined);
      return [{ op: 'add', element: { id, type, label: CH_HAS(label) ? label : kindWord(type), props: { ...defaultProps, ...(CH_OBJ(entry && entry.props) ? entry.props : {}) } }, view: vid }];
    },
    ...(defaultLine ? {
      connect(model, _view, from, to, _at, line) {
        if (from === to) return null;
        const I = chIdx(model);
        if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must exist' };
        return [{ op: 'add', element: { id: chFreeId(model, `${from}-${to}`), type: (line && line.type) || defaultLine, from, to, props: { value: 10 } } }];
      },
    } : {}),
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
  };
}

const chClamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function chRrect(x, y, w, h, r) {
  const [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r];
  const mx = Math.min(w / 2, h / 2);
  const ra = chClamp(a, 0, mx), rb = chClamp(b, 0, mx), rc = chClamp(c, 0, mx), rd = chClamp(d, 0, mx);
  const A = (q, X, Y) => (q > 0 ? `A${r2(q)} ${r2(q)} 0 0 1 ${r2(X)} ${r2(Y)}` : '');
  return `M${r2(x + ra)} ${r2(y)}H${r2(x + w - rb)}${A(rb, x + w, y + rb)}V${r2(y + h - rc)}${A(rc, x + w - rc, y + h)}H${r2(x + rd)}${A(rd, x, y + h - rd)}V${r2(y + ra)}${A(ra, x + ra, y)}Z`;
}
function chScatterPath(kind, cx, cy, r) {
  if (kind === 'square') {
    const s = r2(r * 0.86);
    return `M${r2(cx - s)} ${r2(cy - s)}H${r2(cx + s)}V${r2(cy + s)}H${r2(cx - s)}Z`;
  }
  if (kind === 'diamond') {
    const d = r2(r * 1.12);
    return `M${r2(cx)} ${r2(cy - d)}L${r2(cx + d)} ${r2(cy)}L${r2(cx)} ${r2(cy + d)}L${r2(cx - d)} ${r2(cy)}Z`;
  }
  if (kind === 'triangle') {
    const h = r2(r * 1.18), s = r2(r * 1.05);
    return `M${r2(cx)} ${r2(cy - h)}L${r2(cx + s)} ${r2(cy + h * 0.78)}H${r2(cx - s)}Z`;
  }
  return `M${r2(cx - r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx + r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx - r)} ${r2(cy)}Z`;
}

const chM_clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const chM_sty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const chM_waapi = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function chM_enter(svg, opts, duration = 420) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.node,.family').forEach((el, i) => {
    const a = chM_waapi(el, [{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 22, 320), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function chM_syncParticles(svg, paths, ribbons, u, show) {
  if (!svg || !svg.ownerDocument || typeof svg.ownerDocument.createElementNS !== 'function') return;
  let layer = svg.querySelector('.chart-sankey-particles');
  if (!show) { if (layer && layer.parentNode) layer.parentNode.removeChild(layer); return; }
  const ns = 'http://www.w3.org/2000/svg';
  if (!layer) {
    layer = svg.ownerDocument.createElementNS(ns, 'g');
    layer.setAttribute('class', 'um-trip chart-sankey-particles');
    layer.setAttribute('aria-hidden', 'true');
    svg.appendChild(layer);
  }
  const want = paths.length * 2;
  while (layer.children.length < want) {
    const c = svg.ownerDocument.createElementNS(ns, 'circle');
    c.setAttribute('r', '2.8');
    c.setAttribute('fill', 'var(--um-accent)');
    layer.appendChild(c);
  }
  while (layer.children.length > want && layer.lastChild) layer.removeChild(layer.lastChild);
  for (let pi = 0; pi < paths.length; pi++) {
    const p = paths[pi], rib = ribbons[pi];
    for (let k = 0; k < 2; k++) {
      const c = layer.children[pi * 2 + k];
      const raw = u * 1.4 - k * 0.25 - (pi % 3) * 0.06;
      const phase = ((raw % 1) + 1) % 1;
      if (p && typeof /** @type {any} */ (p).getTotalLength === 'function') {
        const len = /** @type {any} */ (p).getTotalLength();
        const pt = len > 0 ? /** @type {any} */ (p).getPointAtLength(phase * len * 0.48) : null;
        if (pt) { c.setAttribute('cx', String(r2(pt.x))); c.setAttribute('cy', String(r2(pt.y))); }
      } else if (rib && rib.p1 && rib.p2) {
        const [x0, y0] = rib.p1, [x3, y3] = rib.p2;
        const m = 1 - phase;
        const c1 = rib.down ? [x0, (y0 + y3) / 2] : [(x0 + x3) / 2, y0];
        const c2 = rib.down ? [x3, (y0 + y3) / 2] : [(x0 + x3) / 2, y3];
        const cx = m * m * m * x0 + 3 * m * m * phase * c1[0] + 3 * m * phase * phase * c2[0] + phase * phase * phase * x3;
        const cy = m * m * m * y0 + 3 * m * m * phase * c1[1] + 3 * m * phase * phase * c2[1] + phase * phase * phase * y3;
        c.setAttribute('cx', String(r2(cx)));
        c.setAttribute('cy', String(r2(cy)));
      } else if (rib) {
        c.setAttribute('cx', String(r2(rib.lx)));
        c.setAttribute('cy', String(r2(rib.ly)));
      }
      chM_sty(c, 'opacity', String(r2(Math.sin(phase * Math.PI) * 0.9 + 0.1)));
    }
  }
}
function chM_focusInteract(svg, _geo, targetId, active) {
  if (!svg) return;
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', Boolean(active && targetId && id === targetId));
    chM_sty(el, 'opacity', !active || !targetId ? '' : (id === targetId ? '1' : '0.35'));
  });
}

SHAPE['chart-rect'] = {
  draw(n) {
    const { x, y, w, h } = n;
    const col = n.colorVar || 'var(--um-accent)';
    const fill = n.fillVar || `color-mix(in srgb, ${col} 22%, var(--um-panel))`;
    const rSpec = n.barDir === 'up' ? [6, 6, 0, 0] : n.barDir === 'right' ? [0, 6, 6, 0] : (n.rx ?? 3);
    const bodyPath = Array.isArray(rSpec) ? chRrect(x, y, w, h, rSpec) : null;
    const maskEl = bodyPath
      ? `<path d="${bodyPath}" class="n-mask"/>`
      : `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${rSpec}" class="n-mask"/>`;
    const bodyEl = bodyPath
      ? `<path d="${bodyPath}" class="n-body" fill="${fill}" stroke="${col}"/>`
      : `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${rSpec}" class="n-body" fill="${fill}" stroke="${col}"/>`;
    let accentEl = '';
    if (n.sankeyRail) {
      accentEl = n.sankeyRail === 'horiz'
        ? `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="4" rx="1.5" class="n-accent" fill="${col}" stroke="none"/>`
        : `<rect x="${r2(x)}" y="${r2(y)}" width="4" height="${r2(h)}" rx="1.5" class="n-accent" fill="${col}" stroke="none"/>`;
    } else if (n.barDir === 'up') {
      accentEl = `<path d="M${r2(x + 2)} ${r2(y + 1.5)}H${r2(x + w - 2)}" class="n-det n-accent" stroke="${col}" stroke-width="2.2"/>`;
    } else if (n.barDir === 'right') {
      accentEl = `<path d="M${r2(x + w - 1.5)} ${r2(y + 2)}V${r2(y + h - 2)}" class="n-det n-accent" stroke="${col}" stroke-width="2.2"/>`;
    } else if (n.tileDepth != null) {
      accentEl = `<rect x="${r2(x + 1)}" y="${r2(y + 1)}" width="${r2(Math.max(2, w - 2))}" height="${r2(Math.min(5, h * 0.22))}" rx="1.5" class="n-accent" fill="${col}" stroke="none" opacity="0.7"/>`;
    } else if (n.wfKind) {
      const capY = n.wfKind === 'decrease' ? y + h - 1.5 : y + 1.5;
      accentEl = `<path d="M${r2(x + 1.5)} ${r2(capY)}H${r2(x + w - 1.5)}" class="n-det n-accent" stroke="${col}" stroke-width="2.4"/>`;
    } else if (n.unitCard) {
      accentEl = `<rect x="${r2(x + 2)}" y="${r2(y + 4)}" width="4" height="${r2(Math.max(4, h - 8))}" rx="2" class="n-accent" fill="${col}" stroke="none"/>`;
    } else {
      accentEl = `<path d="M${r2(x + 4)} ${r2(y + 2)}H${r2(x + w - 4)}" class="n-det n-accent" stroke="${col}" stroke-width="1.6"/>`;
    }
    const dataAttrs = (n.rowKey != null ? ` data-row="${esc(n.rowKey)}"` : '') + (n.colKey != null ? ` data-col="${esc(n.colKey)}"` : '');
    const subEl = n.subLabel && w >= 42 && h >= 32
      ? `<text x="${r2(n.tx ?? x + w / 2)}" y="${r2((n.ty ?? y + h / 2) + 12)}" text-anchor="${n.anchor || 'middle'}" class="n-sub" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${esc(fit(n.subLabel, 9, Math.max(12, w - 10)))}</text>`
      : '';
    const textY = n.subLabel && w >= 42 && h >= 32 ? (n.ty ?? y + h / 2) - 2 : (n.ty ?? y + h / 2 + 4);
    return `<g class="node chart-rect" data-id="${esc(n.id)}" data-shape="chart-rect"${dataAttrs} tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + maskEl + bodyEl + accentEl
      + (n.innerSvg || '')
      + (n.showText !== false && w >= 28 && h >= 14 ? `<text x="${r2(n.tx ?? x + w / 2)}" y="${r2(textY)}" text-anchor="${n.anchor || 'middle'}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 ${n.px || 10.5}px var(--um-sans, sans-serif)">${esc(fit(labelOr(n.display, elName(n)), n.px || 10.5, Math.max(12, w - (n.unitCard ? 16 : 8))))}</text>${subEl}` : '')
      + `</g>`;
  },
};

SHAPE['chart-dot'] = {
  draw(n) {
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2, r = Math.min(n.w, n.h) / 2;
    const col = n.colorVar || 'var(--um-accent)';
    const mk = n.markerKind || 'circle';
    const outer = chScatterPath(n.bubble ? 'circle' : mk, cx, cy, r);
    const fill = n.bubble ? `color-mix(in srgb, ${col} 20%, transparent)` : `color-mix(in srgb, ${col} 28%, var(--um-panel))`;
    let accent = '';
    if (n.bubble) {
      const innerR = Math.max(3.5, Math.min(6, r * 0.45));
      accent = `<path d="${chScatterPath(mk, cx, cy, innerR)}" class="n-accent" fill="${col}" stroke="var(--um-stage-bg)" stroke-width="1"/>`;
    } else if (n.innerCut) {
      accent = `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(Math.max(2, r * 0.44))}" class="n-det n-accent" fill="var(--um-stage-bg)" stroke="${col}" stroke-width="1.6"/>`;
    } else {
      accent = `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(Math.max(1.8, r * 0.36))}" class="n-accent" fill="${col}" stroke="none"/>`;
    }
    return `<g class="node chart-dot" data-id="${esc(n.id)}" data-shape="chart-dot" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + `<path d="${outer}" class="n-mask"/>`
      + `<path d="${outer}" class="n-body" fill="${fill}" stroke="${col}" stroke-width="1.8"/>`
      + accent
      + (n.showLabel ? `<text x="${r2(cx)}" y="${r2(cy - r - 14 < 12 ? cy + r + 12 : cy - r - 4)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 9.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 9.5, Math.max(48, n.w + 28)))}</text>` : '')
      + `</g>`;
  },
};

SHAPE['chart-group'] = {
  titleLh: 18,
  frame: f => {
    const col = f.strokeVar || 'var(--um-border-2)';
    const depth = f.depth || 0;
    const fillPct = Math.min(20, 8 + depth * 4);
    const hdrH = Math.min(20, Math.max(14, f.h * 0.25));
    return `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="4" fill="color-mix(in srgb, ${col} ${fillPct}%, var(--um-panel))" stroke="${col}"/>`
      + `<path d="${chRrect(f.x + 0.5, f.y + 0.5, Math.max(2, f.w - 1), hdrH, [3.5, 3.5, 0, 0])}" fill="color-mix(in srgb, ${col} 18%, var(--um-panel))"/>`
      + `<path d="M${r2(f.x)} ${r2(f.y + hdrH)}H${r2(f.x + f.w)}" class="n-det n-accent" stroke="${col}"/>`
      + `<text class="family-title" x="${r2(f.x + 8)}" y="${r2(f.y + hdrH - 5)}" fill="var(--um-text)" style="font:700 10px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(labelOr(f.title, elName(f)), 10, Math.max(16, f.w - 16)))}</text>`;
  },
};

/* ============================================================================
   16. chart.sankey — Proportional Flow Ribbons
   ============================================================================ */
function chSankeyGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const flows = chEdgeList(model, view, I).filter(e => CH_OBJ(e) && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const colMap = new Map(shown.map(id => [id, Number.isFinite(CH_P(I.at.get(id)).column) ? CH_P(I.at.get(id)).column : 0]));
  for (let pass = 0; pass < shown.length; pass++) {
    let ch = false;
    flows.forEach(e => {
      if (CH_P(I.at.get(e.to)).column == null) {
        const nc = (colMap.get(e.from) ?? 0) + 1;
        if (nc > (colMap.get(e.to) ?? 0)) { colMap.set(e.to, nc); ch = true; }
      }
    });
    if (!ch) break;
  }
  const inSum = new Map(), outSum = new Map();
  flows.forEach(e => {
    const rawV = Number(CH_P(e).value);
    const v = safeNum(rawV > 0 ? rawV : 1, 1, 0.1, 1e9);
    outSum.set(e.from, (outSum.get(e.from) || 0) + v);
    inSum.set(e.to, (inSum.get(e.to) || 0) + v);
  });
  const valOf = id => {
    const rawN = Number(CH_P(I.at.get(id)).value);
    const nv = safeNum(rawN > 0 ? rawN : 10, 10, 0.1, 1e9);
    return Math.max(inSum.get(id) || 0, outSum.get(id) || 0, nv);
  };
  const cols = [...new Set(shown.map(id => colMap.get(id) ?? 0))].sort((a, b) => a - b);
  const byCol = new Map(cols.map(c => [c, []]));
  shown.forEach(id => byCol.get(colMap.get(id) ?? 0).push(id));
  const ord = chOrd(shown, pos);
  cols.forEach(c => byCol.get(c).sort(ord));

  const maxColSum = Math.max(1, maxOf(cols.map(c => byCol.get(c).reduce((s, id) => s + valOf(id), 0)), 1));
  const down = view.direction === 'down';
  const spanPx = 280, scale = spanPx / maxColSum, nodeThick = 24, colStep = 190, pad = 28;
  const nodes = [], order = [];
  cols.forEach((c, ci) => {
    let cursor = pad;
    byCol.get(c).forEach((id, ri) => {
      const n = I.at.get(id), v = valOf(id), len = Math.max(22, Math.round(v * scale));
      const x = down ? cursor : pad + ci * colStep;
      const y = down ? pad + ci * (colStep * 0.75) : cursor;
      const w = down ? len : nodeThick, h = down ? nodeThick : len;
      nodes.push({
        id, label: elName(n), type: n.type || 'chart.Stage', k: 'backend', shape: 'chart-rect',
        colorVar: chColor(ci * 3 + ri), display: `${elName(n)} (${r2(v)})`, showText: false,
        sankeyRail: down ? 'horiz' : 'vert',
        x, y, w, h, col: down ? ri : ci, row: down ? ci : ri, value: v,
        aria: `${chWord('Stage', n)} ${elName(n)}, flow total ${r2(v)}`,
      });
      order.push(id);
      cursor += len + 18;
    });
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const outOff = new Map(nodes.map(n => [n.id, 0])), inOff = new Map(nodes.map(n => [n.id, 0]));
  const ribbons = flows.map((e, _i) => {
    const rawV = Number(CH_P(e).value);
    const s = byId[e.from], t = byId[e.to], v = safeNum(rawV > 0 ? rawV : 1, 1, 0.1, 1e9);
    const thick = Math.max(4, v * scale);
    const so = outOff.get(e.from) || 0, ti = inOff.get(e.to) || 0;
    outOff.set(e.from, so + thick); inOff.set(e.to, ti + thick);
    if (down) {
      const x1 = r2(s.x + Math.min(s.w - 2, so)), y1 = r2(s.y + s.h);
      const x2 = r2(t.x + Math.min(t.w - 2, ti)), y2 = r2(t.y);
      const t1 = r2(Math.min(s.w, thick)), t2 = r2(Math.min(t.w, thick));
      const my = r2((y1 + y2) / 2);
      const d = `M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}H${r2(x2 + t2)}C${r2(x2 + t2)} ${my} ${r2(x1 + t1)} ${my} ${r2(x1 + t1)} ${y1}Z`;
      return { d, w: thick, col: s.colorVar, targetCol: t.colorVar, label: `${elName(s)} → ${elName(t)}: ${r2(v)}`, valText: String(r2(v)), lx: r2((x1 + x2 + t1) / 2), ly: my, p1: [r2(x1 + t1 / 2), y1], p2: [r2(x2 + t2 / 2), y2], down: true };
    }
    const x1 = r2(s.x + s.w), y1 = r2(s.y + Math.min(s.h - 2, so));
    const x2 = r2(t.x), y2 = r2(t.y + Math.min(t.h - 2, ti));
    const t1 = r2(Math.min(s.h, thick)), t2 = r2(Math.min(t.h, thick));
    const mx = r2((x1 + x2) / 2);
    const d = `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}V${r2(y2 + t2)}C${mx} ${r2(y2 + t2)} ${mx} ${r2(y1 + t1)} ${x1} ${r2(y1 + t1)}Z`;
    return { d, w: thick, col: s.colorVar, targetCol: t.colorVar, label: `${elName(s)} → ${elName(t)}: ${r2(v)}`, valText: String(r2(v)), lx: mx, ly: r2((y1 + y2 + (t1 + t2) / 2) / 2), p1: [x1, r2(y1 + t1 / 2)], p2: [x2, r2(y2 + t2 / 2)], down: false };
  });
  const maxX = Math.max(360, maxOf(nodes.map(n => n.x + n.w), 360)) + 110;
  const maxY = Math.max(240, maxOf(nodes.map(n => n.y + n.h), 240)) + 40;
  const bounds = { x: 0, y: 0, w: r2(maxX), h: r2(maxY) };
  const legend = [chLeg('<path d="M2 5C10 5 18 11 26 11" fill="none" stroke="var(--um-cyan)" stroke-width="5" opacity="0.5"/>', 'Flow ribbon', 'Width proportional to flow magnitude')];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId, bounds, map: false, slots, legend, order, sankey: { ribbons, down } }, chGridVal(model, view));
}

registerDiagramType('chart.sankey', {
  title: 'Sankey flow chart',
  pack: 'charts',
  untyped: 'Stage',
  untypedLine: null,
  elements: [{ type: 'chart.Stage', label: 'Stage' }],
  lines: [{ type: 'chart.Flow', label: 'Proportional Flow', props: { value: 10 } }],
  props: {
    'chart.Stage': [{ key: 'column', label: 'Column', kind: 'number' }, { key: 'value', label: 'Fallback Value', kind: 'number' }],
    'chart.Flow': [{ key: 'value', label: 'Flow Value', kind: 'number' }],
  },
  layout: chSankeyGeo,
  draw(g) {
    if (!g.sankey) return { under: '', over: '' };
    const rSvg = g.sankey.ribbons.map(r => `<path d="${r.d}" fill="color-mix(in srgb, ${r.col} 28%, transparent)" stroke="color-mix(in srgb, ${r.col} 55%, transparent)" stroke-width="0.9"><title>${esc(r.label)}</title></path>`
      + (r.w >= 14 ? `<text x="${r.lx}" y="${r2(r.ly + 3.5)}" text-anchor="middle" fill="var(--um-text)" style="font:600 9px var(--um-mono, monospace)" opacity="0.8">${esc(r.valText)}</text>` : '')).join('');
    const labels = g.nodes.map(n => g.sankey.down
      ? `<text x="${r2(n.x + n.w / 2)}" y="${r2(n.y - 6)}" text-anchor="middle" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)">${esc(labelOr(n.display, elName(n)))}</text>`
      : `<text x="${r2(n.x + n.w + 8)}" y="${r2(n.y + n.h / 2 + 3.5)}" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)">${esc(labelOr(n.display, elName(n)))}</text>`).join('');
    return { under: `<g class="chart-sankey-ribbons">${rSvg}</g>`, over: `<g class="chart-sankey-labels">${labels}</g>` };
  },
  validate(model, view) {
    const out = [], I = chIdx(model), shown = new Set(CH_ARR(view && view.nodeIds));
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const v = CH_P(e).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v > 0)) out.push({ level: 'error', rule: 'sankey-value', path: `edges[${i}].props.value`, ids: [e.id], message: `sankey-value: flow "${e.id}" value ${jsonText(v)} must be > 0` });
    });
    return out;
  },
  rules: { 'sankey-value': 'Sankey flow values must be positive finite numbers' },
  word: chWordHook('Stage'),
  rows: chRowsHook(['column', 'value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    const fs = chEdgeList(model, v, I).filter(e => CH_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: a Sankey diagram of ${chPlural(ids.length, 'stage')} and ${chPlural(fs.length, 'flow')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${chWord('Stage', n)} ${elName(n)}.`; }),
      ...fs.map(e => `${elName(I.at.get(e.from))} → ${elName(I.at.get(e.to))}: ${CH_P(e).value ?? 1}.`)].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 460); },
    interact: chM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], sk = geo && geo.sankey;
      const maxCol = Math.max(1, maxOf(nodes.map(n => n.col || 0), 1));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const p = n ? (n.col || 0) / maxCol : 0;
        const f = reset ? 1 : chM_clamp01((u - p * 0.55) / 0.35);
        chM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      const ribPaths = [...svg.querySelectorAll('.chart-sankey-ribbons path')];
      ribPaths.forEach((p, i) => {
        const f = reset ? 1 : chM_clamp01((u - (i / Math.max(1, ribPaths.length)) * 0.3) / 0.5);
        chM_sty(p, 'opacity', reset ? '' : String(r2(0.15 + 0.85 * f)));
      });
      svg.querySelectorAll('.chart-sankey-labels text').forEach(el => chM_sty(el, 'opacity', reset ? '' : String(r2(chM_clamp01((u - 0.35) / 0.4)))));
      chM_syncParticles(svg, ribPaths, (sk && sk.ribbons) || [], u, !reset && u > 0.001);
    },
  },
  edits: chEdits('chart.Stage', { value: 10 }, 'chart.Flow'),
});

/* ============================================================================
   17. chart.bar — Categorical / Grouped / Stacked Bars
   ============================================================================ */
function chBarGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const horiz = view.direction === 'right';
  const padL = horiz ? 110 : 54, padT = 28, plotW = 360, plotH = 210, stepGap = 14;
  const values = shown.map(id => {
    const p = CH_P(I.at.get(id));
    if (CH_OBJ(p.values)) return Object.values(p.values).reduce((s, x) => s + (Number(x) || 0), 0);
    return Number.isFinite(Number(p.value)) ? Number(p.value) : 0;
  });
  const maxVal = Math.max(1, maxOf(values.map(v => Math.abs(v)), 1));
  const count = Math.max(1, shown.length);
  const slotLen = Math.max(26, ((horiz ? plotH : plotW) - (count - 1) * stepGap) / count);
  const nodes = [], ticks = [], order = [];
  shown.forEach((id, i) => {
    const n = I.at.get(id), val = values[i], ratio = Math.max(0.02, Math.abs(val) / maxVal);
    const col = chColor(CH_P(n).series ? String(CH_P(n).series).length + i : i);
    const len = horiz ? ratio * plotW : ratio * plotH;
    const x = horiz ? padL : padL + i * (slotLen + stepGap);
    const y = horiz ? padT + i * (slotLen + stepGap) : padT + plotH - len;
    const w = horiz ? len : slotLen, h = horiz ? slotLen : len;
    nodes.push({
      id, label: elName(n), type: n.type || 'chart.Bar', k: 'backend', shape: 'chart-rect',
      colorVar: col, display: `${r2(val)}`, showText: false, barDir: horiz ? 'right' : 'up',
      x, y, w, h, col: horiz ? 0 : i, row: horiz ? i : 0, value: val,
      aria: `${chWord('Bar', n)} ${elName(n)}: ${val}`,
    });
    ticks.push({ label: elName(n), val: r2(val), tx: horiz ? padL : x + w / 2, ty: horiz ? y + h / 2 : padT + plotH, x: horiz ? padL - 8 : x + w / 2, y: horiz ? y + h / 2 + 4 : padT + plotH + 16, vx: horiz ? x + w + 6 : x + w / 2, vy: horiz ? y + h / 2 + 4 : y - 6 });
    order.push(id);
  });
  const totalW = horiz ? padL + plotW + 64 : Math.max(padL + count * (slotLen + stepGap) + 32, padL + plotW + 32);
  const totalH = horiz ? Math.max(padT + count * (slotLen + stepGap) + 32, padT + plotH + 36) : padT + plotH + 44;
  const bounds = { x: 0, y: 0, w: r2(totalW), h: r2(totalH) };
  const legend = [chLeg('<path d="M4 14V5A2 2 0 0 1 6 3H12A2 2 0 0 1 14 5V14ZM16 14V8A2 2 0 0 1 18 6H22A2 2 0 0 1 24 8V14Z" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.3"/>', 'Category bar', `Max value ${r2(maxVal)}`)];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order, bar: { horiz, padL, padT, plotW, plotH, maxVal, ticks } }, chGridVal(model, view));
}

registerDiagramType('chart.bar', {
  title: 'categorical bar chart',
  pack: 'charts',
  untyped: 'Bar',
  untypedLine: null,
  elements: [{ type: 'chart.Bar', label: 'Bar' }, { type: 'chart.BarGroup', label: 'Bar Group' }],
  lines: [],
  props: {
    'chart.Bar': [{ key: 'value', label: 'Value', kind: 'number' }, { key: 'series', label: 'Series', kind: 'text' }, { key: 'category', label: 'Category', kind: 'text' }],
  },
  layout: chBarGeo,
  draw(g) {
    if (!g.bar) return { under: '', over: '' };
    const { horiz, padL, padT, plotW, plotH, ticks } = g.bar;
    const ax = `<path d="M${padL} ${padT}V${padT + plotH}H${padL + plotW}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`;
    const grid = [0.25, 0.5, 0.75, 1].map(f => horiz
      ? `<path d="M${r2(padL + f * plotW)} ${padT}V${padT + plotH}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="3 3"/>`
      : `<path d="M${padL} ${r2(padT + (1 - f) * plotH)}H${padL + plotW}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="3 3"/>`).join('');
    const baseTicks = ticks.map(t => horiz
      ? `<line x1="${r2(t.tx - 4)}" y1="${r2(t.ty)}" x2="${r2(t.tx)}" y2="${r2(t.ty)}" stroke="var(--um-border-2)" stroke-width="1.1"/>`
      : `<line x1="${r2(t.tx)}" y1="${r2(t.ty)}" x2="${r2(t.tx)}" y2="${r2(t.ty + 4)}" stroke="var(--um-border-2)" stroke-width="1.1"/>`).join('');
    const tx = ticks.map(t => `<text x="${r2(t.x)}" y="${r2(t.y)}" text-anchor="${horiz ? 'end' : 'middle'}" fill="var(--um-muted)" style="font:500 10px var(--um-sans, sans-serif)">${esc(fit(t.label, 10, 96))}</text>`
      + `<text x="${r2(t.vx)}" y="${r2(t.vy)}" text-anchor="${horiz ? 'start' : 'middle'}" fill="var(--um-text)" style="font:600 9.5px var(--um-mono, monospace)">${esc(String(t.val))}</text>`).join('');
    return { under: `<g class="chart-axes">${grid}${ax}${baseTicks}</g>`, over: `<g class="chart-bar-labels">${tx}</g>` };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n);
      if (p.value != null && !(typeof p.value === 'number' && Number.isFinite(p.value))) out.push({ level: 'error', rule: 'bar-numeric', path: `nodes[${i}].props.value`, ids: [n.id], message: `bar-numeric: "${elName(n)}" value must be finite` });
    });
    return out;
  },
  rules: { 'bar-numeric': 'bar values must be finite numbers' },
  word: chWordHook('Bar'),
  rows: chRowsHook(['value', 'series', 'category']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a bar chart of ${chPlural(ids.length, 'bar')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${chWord('Bar', n)} ${elName(n)}: ${CH_P(n).value ?? 0}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: chM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], horiz = Boolean(geo && geo.bar && geo.bar.horiz);
      const byId = new Map(nodes.map(n => [n.id, n]));
      const idxMap = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = byId.get(id);
        if (reset || !n) {
          chM_sty(el, 'opacity', '1');
          chM_sty(el, 'transform', '');
          chM_sty(el, 'transformOrigin', '');
          return;
        }
        const f = chM_clamp01((u - (idxMap.get(id) || 0) * 0.45) / 0.5);
        chM_sty(el, 'opacity', String(r2(0.25 + 0.75 * f)));
        if (horiz) {
          chM_sty(el, 'transformOrigin', `${r2(n.x)}px ${r2(n.y + n.h / 2)}px`);
          chM_sty(el, 'transform', `scaleX(${r2(0.05 + 0.95 * f)})`);
        } else {
          chM_sty(el, 'transformOrigin', `${r2(n.x + n.w / 2)}px ${r2(n.y + n.h)}px`);
          chM_sty(el, 'transform', `scaleY(${r2(0.05 + 0.95 * f)})`);
        }
      });
      svg.querySelectorAll('.chart-bar-labels text').forEach(el => chM_sty(el, 'opacity', reset ? '' : String(r2(chM_clamp01((u - 0.35) / 0.45)))));
    },
  },
  edits: chEdits('chart.Bar', { value: 25 }),
});

/* ============================================================================
   18. chart.line — Line / Slopegraph / Ridgeline Series
   ============================================================================ */
function chLineGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const padL = 56, padT = 28, plotW = 380, plotH = 210;
  const pts = shown.map((id, i) => {
    const n = I.at.get(id), p = CH_P(n);
    const xv = Number.isFinite(Number(p.x)) ? Number(p.x) : i;
    const yv = Number.isFinite(Number(p.y ?? p.value)) ? Number(p.y ?? p.value) : 0;
    return { id, n, series: String(p.series || 'default'), xv, yv };
  });
  const xs = pts.map(p => p.xv), ys = pts.map(p => p.yv);
  const xMin = xs.length ? minOf(xs, 0) : 0, xMax = xs.length ? maxOf(xs, 1) : 1;
  const yMin = ys.length ? Math.min(0, minOf(ys, 0)) : 0, yMax = ys.length ? Math.max(1, maxOf(ys, 1)) : 1;
  const xSpan = xMax - xMin || 1, ySpan = yMax - yMin || 1;
  const nodes = [], order = [], bySeries = new Map();
  pts.forEach((pt, i) => {
    const cx = padL + ((pt.xv - xMin) / xSpan) * plotW;
    const cy = padT + plotH - ((pt.yv - yMin) / ySpan) * plotH;
    let sList = bySeries.get(pt.series);
    if (!sList) bySeries.set(pt.series, sList = []);
    const col = chColor([...bySeries.keys()].indexOf(pt.series));
    const r = 7;
    nodes.push({
      id: pt.id, label: elName(pt.n), type: pt.n.type || 'chart.Point', k: 'frontend', shape: 'chart-dot',
      colorVar: col, innerCut: true, x: r2(cx - r), y: r2(cy - r), w: r * 2, h: r * 2, col: i, row: 0,
      aria: `${chWord('Point', pt.n)} ${elName(pt.n)} (${pt.series}: ${pt.xv}, ${pt.yv})`,
    });
    sList.push([cx, cy]);
    order.push(pt.id);
  });
  const baseLineY = padT + plotH;
  const seriesPaths = [...bySeries.entries()].map(([name, sPts], si) => {
    const col = chColor(si);
    sPts.sort((a, b) => a[0] - b[0]);
    const d = sPts.map((p, i) => `${i ? 'L' : 'M'}${r2(p[0])} ${r2(p[1])}`).join('');
    const areaD = sPts.length >= 2
      ? `${d}L${r2(sPts[sPts.length - 1][0])} ${r2(baseLineY)}H${r2(sPts[0][0])}Z`
      : '';
    return { name, col, d, areaD };
  });
  const bounds = { x: 0, y: 0, w: r2(padL + plotW + 48), h: r2(padT + plotH + 44) };
  const legend = seriesPaths.map(s => chLeg(`<path d="M2 8H26" stroke="${s.col}" stroke-width="2"/><circle cx="14" cy="8" r="3" fill="var(--um-stage-bg)" stroke="${s.col}" stroke-width="1.6"/>`, s.name, 'Line series'));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order, lineChart: { padL, padT, plotW, plotH, yMin, yMax, seriesPaths } }, chGridVal(model, view));
}

registerDiagramType('chart.line', {
  title: 'line & slopegraph chart',
  pack: 'charts',
  untyped: 'Point',
  untypedLine: null,
  elements: [{ type: 'chart.Point', label: 'Data Point' }, { type: 'chart.Series', label: 'Series' }],
  lines: [],
  props: {
    'chart.Point': [{ key: 'series', label: 'Series', kind: 'text' }, { key: 'x', label: 'X', kind: 'number' }, { key: 'y', label: 'Y', kind: 'number' }],
  },
  layout: chLineGeo,
  draw(g) {
    if (!g.lineChart) return { under: '', over: '' };
    const { padL, padT, plotW, plotH, seriesPaths } = g.lineChart;
    const ax = `<path d="M${padL} ${padT}V${padT + plotH}H${padL + plotW}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`;
    const grid = [0.25, 0.5, 0.75, 1].map(f => `<path d="M${padL} ${r2(padT + (1 - f) * plotH)}H${padL + plotW}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="2 3"/>`).join('');
    const areas = seriesPaths.map(s => s.areaD ? `<path d="${s.areaD}" fill="color-mix(in srgb, ${s.col} 14%, transparent)" stroke="none"/>` : '').join('');
    const paths = seriesPaths.map(s => `<path d="${s.d}" fill="none" stroke="${s.col}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`).join('');
    const chips = seriesPaths.map((s, i) => {
      const cx = r2(padL + 10 + i * 108), cy = r2(padT - 12);
      return `<rect x="${cx - 6}" y="${cy - 6}" width="12" height="12" rx="3" fill="color-mix(in srgb, ${s.col} 16%, var(--um-panel))" stroke="${s.col}" stroke-width="1.2"/>`
        + `<circle cx="${cx}" cy="${cy}" r="2.2" fill="${s.col}"/>`
        + `<text x="${cx + 10}" y="${cy + 3.5}" fill="var(--um-muted)" style="font:600 9.5px var(--um-sans, sans-serif)">${esc(fit(s.name, 9.5, 82))}</text>`;
    }).join('');
    return { under: `<g class="chart-line-axes">${grid}${areas}${ax}${paths}${chips}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n), yv = p.y ?? p.value;
      if (yv != null && !(typeof yv === 'number' && Number.isFinite(yv))) out.push({ level: 'error', rule: 'line-numeric', path: `nodes[${i}].props.y`, ids: [n.id], message: `line-numeric: "${elName(n)}" y value must be finite` });
    });
    return out;
  },
  rules: { 'line-numeric': 'line chart coordinates must be finite numbers' },
  word: chWordHook('Point'),
  rows: chRowsHook(['series', 'x', 'y', 'value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a line chart of ${chPlural(ids.length, 'point')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH_P(n); return `${chWord('Point', n)} ${elName(n)}: (${p.x ?? 0}, ${p.y ?? p.value ?? 0}).`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: chM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], lc = geo && geo.lineChart;
      const minX = lc ? lc.padL : Math.min(0, minOf(nodes.map(n => n.x || 0), 0));
      const spanX = lc ? Math.max(1, lc.plotW) : Math.max(1, maxOf(nodes.map(n => (n.x || 0) - minX), 1));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.chart-line-axes path[stroke-width="2"]').forEach(p => {
        if (reset) {
          chM_sty(p, 'strokeDasharray', '');
          chM_sty(p, 'strokeDashoffset', '');
          chM_sty(p, 'opacity', '');
          return;
        }
        if (typeof /** @type {any} */ (p).getTotalLength === 'function') {
          const len = /** @type {any} */ (p).getTotalLength() || 1;
          chM_sty(p, 'strokeDasharray', String(r2(len)));
          chM_sty(p, 'strokeDashoffset', String(r2(len * (1 - u))));
        } else {
          chM_sty(p, 'opacity', String(r2(0.15 + 0.85 * u)));
        }
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const px = n ? ((n.x || 0) - minX) / spanX : 0;
        const f = reset ? 1 : chM_clamp01((u - px * 0.72) / 0.25);
        chM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: chEdits('chart.Point', { series: 'default', x: 1, y: 10 }),
});

/* ============================================================================
   19. chart.scatter — Scatter / Bubble Plot
   ============================================================================ */
function chScatterGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const padL = 56, padT = 40, plotW = 360, plotH = 240;
  const pts = shown.map((id, i) => {
    const n = I.at.get(id), p = CH_P(n);
    return {
      id, n,
      xv: Number.isFinite(Number(p.x)) ? Number(p.x) : i * 10,
      yv: Number.isFinite(Number(p.y)) ? Number(p.y) : i * 10,
      sz: Number.isFinite(Number(p.size ?? p.r)) && Number(p.size ?? p.r) > 0 ? Number(p.size ?? p.r) : 8,
      cat: String(p.category || p.series || 'default'),
    };
  });
  const xs = pts.map(p => p.xv), ys = pts.map(p => p.yv);
  const xMin = xs.length ? Math.min(0, minOf(xs, 0)) : 0, xMax = xs.length ? Math.max(1, maxOf(xs, 1)) : 100;
  const yMin = ys.length ? Math.min(0, minOf(ys, 0)) : 0, yMax = ys.length ? Math.max(1, maxOf(ys, 1)) : 100;
  const maxSz = Math.max(1, maxOf(pts.map(p => p.sz), 1)), cats = [...new Set(pts.map(p => p.cat))];
  const SCATTER_SHAPES = ['circle', 'square', 'diamond', 'triangle'];
  const hasBubbles = pts.some(q => q.sz !== 8);
  const nodes = [], placed = [];
  pts.forEach((pt, i) => {
    const r = hasBubbles ? Math.max(7, Math.min(22, 6 + 16 * Math.sqrt(pt.sz / maxSz))) : 9;
    let cx = padL + ((pt.xv - xMin) / (xMax - xMin || 1)) * plotW;
    let cy = padT + plotH - ((pt.yv - yMin) / (yMax - yMin || 1)) * plotH;
    // deterministic micro-jitter if two points share identical coordinates so overlapIssues === 0
    let guard = 0;
    while (placed.some(q => Math.abs(cx - q.cx) < r + q.r + 2 && Math.abs(cy - q.cy) < r + q.r + 2) && guard++ < 16) {
      cx += (guard % 2 ? 1 : -1) * (r + 4);
      cy += (guard % 3 ? -1 : 1) * (r + 2);
    }
    placed.push({ cx, cy, r });
    const ci = cats.indexOf(pt.cat);
    const markerKind = SCATTER_SHAPES[ci % SCATTER_SHAPES.length];
    nodes.push({
      id: pt.id, label: elName(pt.n), type: pt.n.type || 'chart.Bubble', k: 'frontend', shape: 'chart-dot',
      colorVar: chColor(ci), markerKind, bubble: hasBubbles, showLabel: r >= 9,
      x: r2(cx - r), y: r2(cy - r), w: r2(r * 2), h: r2(r * 2), col: i, row: 0,
      aria: `${chWord('Bubble', pt.n)} ${elName(pt.n)} at (${pt.xv}, ${pt.yv})${pt.sz !== 8 ? `, size ${pt.sz}` : ''}`,
    });
  });
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const a = nodes[i], b = nodes[j];
    if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) { resolveOverlaps(nodes, 4); break; }
  }
  const meanCx = placed.length ? placed.reduce((s, p) => s + p.cx, 0) / placed.length : padL + plotW / 2;
  const meanCy = placed.length ? placed.reduce((s, p) => s + p.cy, 0) / placed.length : padT + plotH / 2;
  const maxX = Math.max(padL + plotW + 40, maxOf(nodes.map(n => n.x + n.w + 20), padL + plotW + 40));
  const maxY = Math.max(padT + plotH + 40, maxOf(nodes.map(n => n.y + n.h + 20), padT + plotH + 40));
  const bounds = { x: 0, y: 0, w: r2(maxX), h: r2(maxY) };
  const legend = cats.map((c, i) => {
    const mk = SCATTER_SHAPES[i % SCATTER_SHAPES.length];
    return chLeg(`<path d="${chScatterPath(mk, 14, 8, 5)}" fill="color-mix(in srgb, ${chColor(i)} 30%, var(--um-panel))" stroke="${chColor(i)}" stroke-width="1.4"/>`, c, `Scatter category (${mk})`);
  });
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, scatter: { padL, padT, plotW, plotH, meanCx: r2(meanCx), meanCy: r2(meanCy) } }, chGridVal(model, view));
}

registerDiagramType('chart.scatter', {
  title: 'scatter & bubble plot',
  pack: 'charts',
  untyped: 'Bubble',
  untypedLine: null,
  elements: [{ type: 'chart.Point', label: 'Point' }, { type: 'chart.Bubble', label: 'Bubble' }],
  lines: [],
  props: {
    'chart.Bubble': [{ key: 'x', label: 'X', kind: 'number' }, { key: 'y', label: 'Y', kind: 'number' }, { key: 'size', label: 'Size', kind: 'number' }, { key: 'category', label: 'Category', kind: 'text' }],
  },
  layout: chScatterGeo,
  draw(g) {
    if (!g.scatter) return { under: '', over: '' };
    const { padL, padT, plotW, plotH, meanCx, meanCy } = g.scatter;
    const ax = `<path d="M${padL} ${padT}V${padT + plotH}H${padL + plotW}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`;
    const cross = `<path d="M${meanCx} ${padT}V${padT + plotH}M${padL} ${meanCy}H${padL + plotW}" stroke="var(--um-muted)" stroke-width="0.9" stroke-dasharray="4 3" opacity="0.65"/>`
      + `<circle cx="${meanCx}" cy="${meanCy}" r="3" fill="var(--um-stage-bg)" stroke="var(--um-muted)" stroke-width="1.2"/>`;
    return { under: `<g class="chart-scatter-axes">${cross}${ax}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n);
      if (p.size != null && !(Number.isFinite(p.size) && p.size >= 0)) out.push({ level: 'error', rule: 'scatter-size', path: `nodes[${i}].props.size`, ids: [n.id], message: `scatter-size: "${elName(n)}" size must be >= 0` });
    });
    return out;
  },
  rules: { 'scatter-size': 'bubble size must be a non-negative number' },
  word: chWordHook('Bubble'),
  rows: chRowsHook(['x', 'y', 'size', 'category']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a scatter plot of ${chPlural(ids.length, 'point')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH_P(n); return `${chWord('Bubble', n)} ${elName(n)}: (${p.x ?? 0}, ${p.y ?? 0}).`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: chM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const idxMap = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = byId.get(id);
        if (reset || !n) {
          chM_sty(el, 'opacity', '1');
          chM_sty(el, 'transform', '');
          chM_sty(el, 'transformOrigin', '');
          return;
        }
        const f = chM_clamp01((u - (idxMap.get(id) || 0) * 0.5) / 0.45);
        chM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
        chM_sty(el, 'transformOrigin', `${r2(n.x + n.w / 2)}px ${r2(n.y + n.h / 2)}px`);
        chM_sty(el, 'transform', `scale(${r2(0.15 + 0.85 * f)})`);
      });
    },
  },
  edits: chEdits('chart.Bubble', { x: 20, y: 30, size: 10 }),
});

/* ============================================================================
   20. chart.heatmap — 2D Intensity Matrix
   ============================================================================ */
function chHeatmapGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const cells = shown.map((id, idx) => {
    const n = I.at.get(id), p = CH_P(n);
    return {
      id, n,
      row: CH_HAS(p.row) ? String(p.row) : `R${Math.floor(idx / 3) + 1}`,
      col: CH_HAS(p.col) ? String(p.col) : `C${(idx % 3) + 1}`,
      val: Number.isFinite(Number(p.value)) ? Number(p.value) : 0,
    };
  });
  const rows = [...new Set(cells.map(c => c.row))], cols = [...new Set(cells.map(c => c.col))];
  const vals = cells.map(c => c.val), minV = vals.length ? minOf(vals, 0) : 0, maxV = vals.length ? maxOf(vals, 1) : 1;
  const cellW = 76, cellH = 42, padL = 96, padT = 38, gap = 2;
  const nodes = [];
  cells.forEach((c, _idx) => {
    const ri = rows.indexOf(c.row), ci = cols.indexOf(c.col);
    const ratio = maxV === minV ? 0.5 : (c.val - minV) / (maxV - minV);
    const pct = Math.round(8 + ratio * 40);
    const tok = ratio >= 0.7 ? 'var(--um-rose)' : ratio >= 0.4 ? 'var(--um-amber)' : 'var(--um-accent)';
    const x = padL + ci * (cellW + gap), y = padT + ri * (cellH + gap);
    nodes.push({
      id: c.id, label: elName(c.n), type: c.n.type || 'chart.Cell', k: 'backend', shape: 'chart-rect',
      colorVar: tok, fillVar: `color-mix(in srgb, var(--um-accent) ${pct}%, var(--um-stage-bg))`,
      display: String(r2(c.val)), rx: 3, rowKey: c.row, colKey: c.col,
      x, y, w: cellW, h: cellH, col: ci, row: ri,
      aria: `${chWord('Cell', c.n)} ${elName(c.n)} (${c.row}, ${c.col}): ${c.val}`,
    });
  });
  const totalW = padL + Math.max(1, cols.length) * (cellW + gap) + 24;
  const totalH = padT + Math.max(1, rows.length) * (cellH + gap) + 24;
  const bounds = { x: 0, y: 0, w: r2(totalW), h: r2(totalH) };
  const legend = [
    chLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', `Low (${r2(minV)})`, 'Lower intensity'),
    chLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', `High (${r2(maxV)})`, 'Higher intensity'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, heatmap: { rows, cols, cellW, cellH, padL, padT, gap } }, chGridVal(model, view));
}

registerDiagramType('chart.heatmap', {
  title: '2D intensity heatmap',
  pack: 'charts',
  untyped: 'Cell',
  untypedLine: null,
  elements: [{ type: 'chart.Cell', label: 'Heatmap Cell' }],
  lines: [],
  props: {
    'chart.Cell': [{ key: 'row', label: 'Row', kind: 'text' }, { key: 'col', label: 'Column', kind: 'text' }, { key: 'value', label: 'Value', kind: 'number' }],
  },
  layout: chHeatmapGeo,
  draw(g) {
    if (!g.heatmap) return { under: '', over: '' };
    const { rows, cols, cellW, cellH, padL, padT, gap } = g.heatmap;
    const ch = cols.map((c, i) => `<text x="${r2(padL + i * (cellW + gap) + cellW / 2)}" y="${r2(padT - 10)}" text-anchor="middle" fill="var(--um-muted)" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(c, 10, cellW))}</text>`).join('');
    const rh = rows.map((r, i) => `<text x="${r2(padL - 8)}" y="${r2(padT + i * (cellH + gap) + cellH / 2 + 4)}" text-anchor="end" fill="var(--um-muted)" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(r, 10, padL - 16))}</text>`).join('');
    return { under: `<g class="chart-heatmap-headers">${ch}${rh}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds)), seen = new Set();
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n), k = `${p.row ?? ''}|${p.col ?? ''}`;
      if (p.row != null && p.col != null) {
        if (seen.has(k)) out.push({ level: 'warning', rule: 'heatmap-dup', path: `nodes[${i}]`, ids: [n.id], message: `heatmap-dup: duplicate cell coordinate (${p.row}, ${p.col})` });
        seen.add(k);
      }
    });
    return out;
  },
  rules: { 'heatmap-dup': 'heatmap cells should have unique (row, col) coordinates' },
  word: chWordHook('Cell'),
  rows: chRowsHook(['row', 'col', 'value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a 2D heatmap of ${chPlural(ids.length, 'cell')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH_P(n); return `${chWord('Cell', n)} ${elName(n)} (${p.row ?? '?'}, ${p.col ?? '?'}): ${p.value ?? 0}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    controls: ['crosshair'],
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 400); },
    interact(svg, geo, targetId, active) {
      if (!svg) return;
      svg.classList.toggle('um-has-crosshair', Boolean(active && targetId));
      const nodes = (geo && geo.nodes) || [];
      const hit = targetId ? nodes.find(n => n.id === targetId) : null;
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = nodes.find(x => x.id === id);
        if (!active || !hit || !n) {
          el.classList.remove('um-rc-hot', 'um-cell-hot');
          return;
        }
        el.classList.toggle('um-cell-hot', id === targetId);
        el.classList.toggle('um-rc-hot', n.row === hit.row || n.col === hit.col);
      });
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const maxDiag = Math.max(1, maxOf(nodes.map(n => (n.row || 0) + (n.col || 0)), 1));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset || !n) {
          chM_sty(el, 'opacity', '1');
          chM_sty(el, 'transform', '');
          return;
        }
        const d = ((n.row || 0) + (n.col || 0)) / maxDiag;
        const f = chM_clamp01((u - d * 0.55) / 0.4);
        chM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
    },
  },
  edits: chEdits('chart.Cell', { row: 'R1', col: 'C1', value: 50 }),
});

/* ============================================================================
   21. chart.treemap — Hierarchical Proportional Tiles
   ============================================================================ */
function chTreemapSlice(items, x, y, w, h, horiz) {
  const total = Math.max(1e-6, items.reduce((s, it) => s + it.val, 0));
  const out = [];
  let cur = 0;
  items.forEach(it => {
    const frac = it.val / total;
    if (horiz) {
      const iw = Math.max(12, frac * w);
      out.push({ ...it, x: r2(x + cur), y: r2(y), w: r2(iw), h: r2(h) });
      cur += iw;
    } else {
      const ih = Math.max(12, frac * h);
      out.push({ ...it, x: r2(x), y: r2(y + cur), w: r2(w), h: r2(ih) });
      cur += ih;
    }
  });
  return out;
}
function chTreemapGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), ord = chOrd(shown, pos);
  const children = new Map(), roots = [];
  shown.forEach(id => {
    const p = I.at.get(id).parent;
    if (p != null && p !== id && shownSet.has(p)) {
      let a = children.get(p); if (!a) children.set(p, a = []); a.push(id);
    } else roots.push(id);
  });
  const valOf = (id, seen = new Set()) => {
    if (seen.has(id)) return 1;
    seen.add(id);
    const ks = children.get(id) || [];
    if (ks.length) return Math.max(1, ks.reduce((s, k) => s + valOf(k, seen), 0));
    const v = CH_P(I.at.get(id)).value;
    return safeNum(v, 10, 1e-3, 1e6);
  };
  const nodes = [], families = [], order = [];
  const totalW = 480, totalH = 280, pad = 20;
  const rootTotal = Math.max(1, roots.reduce((s, id) => s + valOf(id), 0));
  function layoutLevel(ids, x, y, w, h, horiz, colorSeed, depth) {
    const items = ids.slice().sort(ord).map((id, i) => ({ id, val: valOf(id), ci: colorSeed + i }));
    const rects = chTreemapSlice(items, x, y, w, h, horiz);
    rects.forEach(rc => {
      const n = I.at.get(rc.id), ks = children.get(rc.id) || [];
      if (ks.length) {
        families.push({ id: rc.id, label: elName(n), title: elName(n), nodeIds: ks, shape: 'chart-group', depth, strokeVar: chColor(rc.ci), fillVar: chColor(rc.ci), x: rc.x + 2, y: rc.y + 2, w: Math.max(24, rc.w - 4), h: Math.max(28, rc.h - 4), aria: `${chWord('Tile', n)} ${elName(n)}` });
        order.push(rc.id);
        layoutLevel(ks, rc.x + 6, rc.y + 22, Math.max(16, rc.w - 12), Math.max(16, rc.h - 28), !horiz, rc.ci * 2, depth + 1);
      } else {
        const pct = Math.round((rc.val / rootTotal) * 100);
        const col = chColor(rc.ci);
        nodes.push({
          id: rc.id, label: elName(n), type: n.type || 'chart.Tile', k: 'backend', shape: 'chart-rect',
          colorVar: col, fillVar: `color-mix(in srgb, ${col} ${Math.min(28, 12 + depth * 6)}%, var(--um-panel))`,
          display: elName(n), subLabel: `${pct}% · ${r2(rc.val)}`, tileDepth: depth, rx: 3,
          x: r2(rc.x + 2), y: r2(rc.y + 2), w: r2(Math.max(14, rc.w - 4)), h: r2(Math.max(14, rc.h - 4)),
          col: 0, row: nodes.length, aria: `${chWord('Tile', n)} ${elName(n)}, value ${r2(rc.val)}`,
        });
        order.push(rc.id);
      }
    });
  }
  if (roots.length) layoutLevel(roots, pad, pad, totalW, totalH, view.direction !== 'down', 0, 0);
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const bounds = { x: 0, y: 0, w: totalW + 2 * pad, h: totalH + 2 * pad };
  const legend = roots.slice(0, 5).map((id, i) => chLeg(`<rect x="3" y="2" width="22" height="12" rx="2" fill="color-mix(in srgb, ${chColor(i)} 20%, var(--um-panel))" stroke="${chColor(i)}" stroke-width="1.4"/>`, elName(I.at.get(id)), 'Proportional area'));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families, lanes: [], byId, bounds, map: false, slots, legend, order }, chGridVal(model, view));
}

registerDiagramType('chart.treemap', {
  title: 'hierarchical treemap',
  pack: 'charts',
  untyped: 'Tile',
  untypedLine: null,
  elements: [{ type: 'chart.Group', label: 'Group' }, { type: 'chart.Tile', label: 'Tile' }],
  lines: [],
  props: { 'chart.Tile': [{ key: 'value', label: 'Value', kind: 'number' }] },
  layout: chTreemapGeo,
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const v = CH_P(n).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v > 0)) out.push({ level: 'warning', rule: 'treemap-positive', path: `nodes[${i}].props.value`, ids: [n.id], message: `treemap-positive: "${elName(n)}" value should be > 0` });
    });
    return out;
  },
  rules: { 'treemap-positive': 'treemap leaf tiles require positive numeric values' },
  word: chWordHook('Tile'),
  rows: chRowsHook(['value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a treemap of ${chPlural(ids.length, 'tile')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${chWord('Tile', n)} ${elName(n)}: ${CH_P(n).value ?? 'group'}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 440); },
    interact: chM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const idxMap = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.family').forEach((el, i) => {
        const f = reset ? 1 : chM_clamp01((u - i * 0.08) / 0.45);
        chM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = byId.get(id);
        if (reset || !n) {
          chM_sty(el, 'opacity', '1');
          chM_sty(el, 'transform', '');
          chM_sty(el, 'transformOrigin', '');
          return;
        }
        const f = chM_clamp01((u - (idxMap.get(id) || 0) * 0.5) / 0.45);
        chM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
        chM_sty(el, 'transformOrigin', `${r2(n.x + n.w / 2)}px ${r2(n.y + n.h / 2)}px`);
        chM_sty(el, 'transform', `scale(${r2(0.84 + 0.16 * f)})`);
      });
    },
  },
  edits: chEdits('chart.Tile', { value: 25 }),
});

/* ============================================================================
   22. chart.waterfall — Cumulative Bridge Bars
   ============================================================================ */
// The running total behind both the bars and describe(): start sets it, increase/decrease move it by the
// value (a positive decrease counts down) and subtotal/total show it.
function chWaterfallSteps(I, shown) {
  let running = 0;
  return shown.map(id => {
    const n = I.at.get(id), p = CH_P(n), kind = String(p.kind || '').toLowerCase();
    const raw = safeNum(p.value, 0, -1e6, 1e6);
    if (kind === 'start') { running = raw; return { id, n, kind: 'start', lo: Math.min(0, raw), hi: Math.max(0, raw), val: raw }; }
    if (kind === 'total' || kind === 'subtotal') { return { id, n, kind, lo: Math.min(0, running), hi: Math.max(0, running), val: running }; }
    const delta = kind === 'decrease' && raw > 0 ? -raw : raw;
    const prev = running;
    running += delta;
    return { id, n, kind: delta >= 0 ? 'increase' : 'decrease', lo: Math.min(prev, running), hi: Math.max(prev, running), val: delta, total: running };
  });
}
function chWaterfallGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const steps = chWaterfallSteps(I, shown);
  const minY = Math.min(0, minOf(steps.map(s => s.lo), 0)), maxY = Math.max(1, maxOf(steps.map(s => s.hi), 1));
  const span = maxY - minY || 1;
  const padL = 56, padT = 30, barW = 52, gap = 18, plotH = 200;
  const yOf = v => padT + plotH - ((v - minY) / span) * plotH;
  const nodes = [], bridges = [], labels = [];
  steps.forEach((s, i) => {
    const x = padL + i * (barW + gap), yTop = yOf(s.hi), yBot = yOf(s.lo), h = Math.max(14, yBot - yTop);
    const col = s.kind === 'increase' ? 'var(--um-green)' : s.kind === 'decrease' ? 'var(--um-rose)' : 'var(--um-text)';
    nodes.push({
      id: s.id, label: elName(s.n), type: s.n.type || 'chart.Step', k: 'backend', shape: 'chart-rect',
      colorVar: col, fillVar: s.kind === 'total' || s.kind === 'start' || s.kind === 'subtotal' ? 'color-mix(in srgb, var(--um-text) 16%, var(--um-panel))' : undefined,
      wfKind: s.kind, showText: false, x: r2(x), y: r2(yTop), w: barW, h: r2(h), col: i, row: 0,
      aria: `${chWord('Step', s.n)} ${elName(s.n)} (${s.kind}): ${r2(s.val)}`,
    });
    labels.push({ x: r2(x + barW / 2), y: r2(padT + plotH + 16), vx: r2(x + barW / 2), vy: r2(yTop - 5), name: elName(s.n), val: (s.kind === 'increase' && s.val > 0 ? '+' : '') + r2(s.val) });
    if (i > 0) {
      const prev = steps[i - 1];
      const by = yOf(prev.kind === 'decrease' ? prev.lo : prev.hi);
      bridges.push(`<path d="M${r2(x - gap)} ${r2(by)}H${r2(x)}" stroke="var(--um-muted)" stroke-width="1" stroke-dasharray="3 3"/>`);
    }
  });
  const plotW = Math.max(240, shown.length * (barW + gap));
  const bounds = { x: 0, y: 0, w: r2(padL + plotW + 32), h: r2(padT + plotH + 44) };
  const legend = [
    chLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Increase', 'Positive contribution'),
    chLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', 'Decrease', 'Negative contribution'),
    chLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-accent-f)" stroke="var(--um-accent)" stroke-width="1.4"/>', 'Total', 'Starting or cumulative total'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, wf: { padL, padT, plotW, plotH, zeroY: yOf(0), bridges, labels } }, chGridVal(model, view));
}

registerDiagramType('chart.waterfall', {
  title: 'cumulative waterfall chart',
  pack: 'charts',
  untyped: 'Step',
  untypedLine: null,
  elements: [{ type: 'chart.Step', label: 'Waterfall Step' }],
  lines: [],
  props: {
    'chart.Step': [
      { key: 'kind', label: 'Kind', kind: 'enum', options: ['start', 'increase', 'decrease', 'subtotal', 'total'] },
      { key: 'value', label: 'Value', kind: 'number' },
    ],
  },
  layout: chWaterfallGeo,
  draw(g) {
    if (!g.wf) return { under: '', over: '' };
    const { padL, padT, plotW, plotH, zeroY, bridges, labels } = g.wf;
    const ax = `<path d="M${padL} ${padT}V${padT + plotH}M${padL} ${r2(zeroY)}H${r2(padL + plotW)}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`;
    const tx = labels.map(l => `<text x="${l.x}" y="${l.y}" text-anchor="middle" fill="var(--um-muted)" style="font:500 10px var(--um-sans, sans-serif)">${esc(fit(l.name, 10, 62))}</text>`
      + `<text x="${l.vx}" y="${l.vy}" text-anchor="middle" fill="var(--um-text)" style="font:600 9.5px var(--um-mono, monospace)">${esc(l.val)}</text>`).join('');
    return { under: `<g class="chart-wf-axes">${ax}${bridges.join('')}</g>`, over: `<g class="chart-wf-labels">${tx}</g>` };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const k = CH_P(n).kind;
      if (k != null && !['start', 'increase', 'decrease', 'subtotal', 'total'].includes(String(k).toLowerCase())) {
        out.push({ level: 'warning', rule: 'wf-kind', path: `nodes[${i}].props.kind`, ids: [n.id], message: `wf-kind: unknown waterfall kind ${jsonText(k)}` });
      }
    });
    return out;
  },
  rules: { 'wf-kind': 'waterfall step kind is start, increase, decrease, subtotal or total' },
  word: chWordHook('Step'),
  rows: chRowsHook(['kind', 'value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    const steps = chWaterfallSteps(I, [...new Set(ids)]);
    return [`${labelOr(v.title, v.id)}: a waterfall bridge of ${chPlural(steps.length, 'step')}.`,
      ...steps.map(st => {
        const head = `${chWord('Step', st.n)} ${elName(st.n)} [${st.kind}]`;
        return st.kind === 'increase' || st.kind === 'decrease' ? `${head}: ${st.val >= 0 ? '+' : ''}${r2(st.val)} (running total ${r2(st.total)}).` : `${head}: ${r2(st.val)}.`;
      })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 440); },
    interact: chM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const idxMap = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = byId.get(id);
        if (reset || !n) {
          chM_sty(el, 'opacity', '1');
          chM_sty(el, 'transform', '');
          chM_sty(el, 'transformOrigin', '');
          return;
        }
        const f = chM_clamp01((u - (idxMap.get(id) || 0) * 0.6) / 0.35);
        chM_sty(el, 'opacity', String(r2(0.22 + 0.78 * f)));
        chM_sty(el, 'transformOrigin', `${r2(n.x + n.w / 2)}px ${r2(n.y + n.h)}px`);
        chM_sty(el, 'transform', `scaleY(${r2(0.1 + 0.9 * f)})`);
      });
      svg.querySelectorAll('.chart-wf-axes path[stroke-dasharray],.chart-wf-labels text').forEach(el => {
        chM_sty(el, 'opacity', reset ? '' : String(r2(chM_clamp01((u - 0.25) / 0.55))));
      });
    },
    story(model, viewId) {
      const I = chIdx(model);
      const v = CH_ARR(model && model.views).find(x => x && x.id === viewId) || CH_ARR(model && model.views)[0];
      const ids = CH_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      const starts = ids.filter(id => String(CH_P(I.at.get(id)).kind || '').toLowerCase() === 'start');
      const deltas = ids.filter(id => ['increase', 'decrease', ''].includes(String(CH_P(I.at.get(id)).kind || '').toLowerCase()));
      const totals = ids.filter(id => ['subtotal', 'total'].includes(String(CH_P(I.at.get(id)).kind || '').toLowerCase()));
      const steps = [
        starts.length ? { focus: starts, title: 'Opening Baseline', caption: `Starting baseline across ${chPlural(starts.length, 'anchor')}.` } : null,
        deltas.length ? { focus: deltas, title: 'Cumulative Variance Steps', caption: `${chPlural(deltas.length, 'positive & negative delta')} shifting running balance.` } : null,
        totals.length ? { focus: totals, title: 'Net Bridge Totals', caption: `Reconciled ${chPlural(totals.length, 'subtotal/total')}.` } : null,
      ].filter(Boolean);
      if (!steps.length) return null;
      return { id: `${(v && v.id) || 'waterfall'}-bridge`, title: `${labelOr(v && v.title, 'Waterfall')} — Step Bridge`, steps };
    },
  },
  edits: chEdits('chart.Step', { kind: 'increase', value: 15 }),
});

/* ============================================================================
   23. chart.unit-grid — Proportional Unit / Waffle Grid
   ============================================================================ */
function chUnitGridGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const rawVals = shown.map(id => { const p = CH_P(I.at.get(id)); return Math.max(0, Number(p.count ?? p.value) || 0); });
  const sum = Math.max(1, rawVals.reduce((s, v) => s + v, 0));
  const gridCols = 10, gridRows = 10, totalUnits = gridCols * gridRows;
  const counts = rawVals.map(v => Math.round((v / sum) * totalUnits));
  const cellSz = 18, cellGap = 4, gx = 24, gy = 24;
  const cells = [];
  let cursor = 0;
  shown.forEach((id, si) => {
    const col = chColor(si);
    const nUnits = counts[si];
    for (let u = 0; u < nUnits && cursor < totalUnits; u++, cursor++) {
      const r = Math.floor(cursor / gridCols), c = cursor % gridCols;
      cells.push({ x: gx + c * (cellSz + cellGap), y: gy + r * (cellSz + cellGap), w: cellSz, h: cellSz, col });
    }
  });
  while (cursor < totalUnits) {
    const r = Math.floor(cursor / gridCols), c = cursor % gridCols;
    cells.push({ x: gx + c * (cellSz + cellGap), y: gy + r * (cellSz + cellGap), w: cellSz, h: cellSz, col: 'var(--um-border)' });
    cursor++;
  }
  const waffleW = gridCols * (cellSz + cellGap) - cellGap;
  const waffleH = gridRows * (cellSz + cellGap) - cellGap;
  const lx = gx + waffleW + 28, cardW = 194, cardH = 38, cardGap = 8; // 178 px for the name and its count, the 16 px clear the colour bar
  const unitShape = String(CH_P(view).unitShape || view?.unitShape || 'waffle').toLowerCase();
  const nodes = shown.map((id, i) => {
    const n = I.at.get(id), col = chColor(i), pct = Math.round((rawVals[i] / sum) * 100);
    return {
      id, label: elName(n), type: n.type || 'chart.Segment', k: 'backend', shape: 'chart-rect',
      colorVar: col, unitCard: true, display: `${elName(n)} · ${pct}% (${counts[i]}/100)`, rx: 5,
      x: lx, y: gy + i * (cardH + cardGap), w: cardW, h: cardH, col: 0, row: i,
      aria: `${chWord('Segment', n)} ${elName(n)}: ${r2(rawVals[i])} (${pct}%)`,
    };
  });
  const bounds = { x: 0, y: 0, w: r2(lx + cardW + 24), h: r2(Math.max(gy + waffleH + 24, gy + shown.length * (cardH + cardGap) + 24)) };
  const legend = shown.map((id, i) => chLeg(`<rect x="4" y="2" width="12" height="12" rx="2" fill="color-mix(in srgb, ${chColor(i)} 35%, var(--um-panel))" stroke="${chColor(i)}" stroke-width="1.4"/>`, elName(I.at.get(id)), `${Math.round((rawVals[i] / sum) * 100)}% of total`));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, unitGrid: { cells, unitShape } }, chGridVal(model, view));
}

registerDiagramType('chart.unit-grid', {
  title: 'proportional unit / waffle grid',
  pack: 'charts',
  untyped: 'Segment',
  untypedLine: null,
  elements: [{ type: 'chart.Segment', label: 'Unit Segment' }],
  lines: [],
  props: { 'chart.Segment': [{ key: 'value', label: 'Value / Count', kind: 'number' }, { key: 'category', label: 'Category', kind: 'text' }] },
  layout: chUnitGridGeo,
  draw(g) {
    if (!g.unitGrid) return { under: '', over: '' };
    const mode = g.unitGrid.unitShape;
    const actorPrim = mode === 'actor' || mode === 'person' ? PRIMITIVES.actorSilh() : null;
    const rects = g.unitGrid.cells.map(c => {
      const fill = `color-mix(in srgb, ${c.col} 35%, var(--um-panel))`;
      if (actorPrim) {
        return `<path d="${actorPrim.out({ x: c.x + 1, y: c.y + 1, w: c.w - 2, h: c.h - 2 })}" fill="${fill}" stroke="${c.col}" stroke-width="1"/>`;
      }
      if (mode === 'circle') {
        return `<circle cx="${r2(c.x + c.w / 2)}" cy="${r2(c.y + c.h / 2)}" r="${r2(c.w / 2 - 1)}" fill="${fill}" stroke="${c.col}" stroke-width="1.1"/>`;
      }
      return `<rect x="${r2(c.x)}" y="${r2(c.y)}" width="${c.w}" height="${c.h}" rx="${mode === 'square' ? 0 : 2}" fill="${fill}" stroke="${c.col}" stroke-width="1.1"/>`;
    }).join('');
    return { under: `<g class="chart-unit-waffle">${rects}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const v = CH_P(n).count ?? CH_P(n).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v >= 0)) out.push({ level: 'error', rule: 'unit-nonneg', path: `nodes[${i}].props.value`, ids: [n.id], message: `unit-nonneg: "${elName(n)}" value must be >= 0` });
    });
    return out;
  },
  rules: { 'unit-nonneg': 'unit grid values must be non-negative finite numbers' },
  word: chWordHook('Segment'),
  rows: chRowsHook(['value', 'count', 'category']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a unit waffle grid of ${chPlural(ids.length, 'segment')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${chWord('Segment', n)} ${elName(n)}: ${CH_P(n).count ?? CH_P(n).value ?? 0}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: chM_focusInteract,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const cells = [...svg.querySelectorAll('.chart-unit-waffle > *')];
      cells.forEach((c, i) => {
        const p = i / Math.max(1, cells.length);
        const f = reset ? 1 : chM_clamp01((u - p * 0.72) / 0.25);
        chM_sty(c, 'opacity', reset ? '' : String(r2(0.15 + 0.85 * f)));
      });
      svg.querySelectorAll('.node[data-id]').forEach((el, i, arr) => {
        const p = i / Math.max(1, arr.length);
        const f = reset ? 1 : chM_clamp01((u - p * 0.55) / 0.4);
        chM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
    },
  },
  edits: chEdits('chart.Segment', { value: 25 }),
});

/* ============================================================================
   Phase 4 Quantitative & BI Charts (+9 types, CH_P4_ prefixed identifiers)
   - chart.donut     Donut / Pie / Semi-Circle Gauge
   - chart.boxplot   Boxplot & Violin Distribution
   - chart.pareto    Pareto Chart (Sorted Bars + Cumulative %)
   - chart.sunburst  Hierarchical Radial Sunburst
   - chart.chord     Circular Chord Flow Diagram
   - chart.bullet    Stephen Few Bullet KPI Gauge
   - chart.slope     Two-Point Slope Graph
   - chart.bump      Multi-Period Rank Bump Chart
   - chart.dumbbell  Dumbbell / Dot Range Comparison
   ============================================================================ */

const CH_P4_PACK = 'charts';
const CH_P4_NUM = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const CH_P4_CLAMP = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const CH_P4_SUM = xs => xs.reduce((s, v) => s + v, 0);

function CH_P4_applyPins(nodes, pos, stepX = 88, stepY = 56) {
  if (!CH_OBJ(pos) || !nodes.length) return;
  const pinned = new Set();
  nodes.forEach(n => {
    const sp = Object.hasOwn(pos, n.id) ? safePin(pos[n.id], -64, 64) : null;
    if (!sp) return;
    const pc = Number(Array.isArray(sp) ? sp[0] : sp.x), pr = Number(Array.isArray(sp) ? sp[1] : sp.y);
    if (!Number.isFinite(pc) || !Number.isFinite(pr)) return;
    if (pc !== n.col || pr !== n.row) {
      const dx = (pc - n.col) * stepX;
      const dy = (pr - n.row) * stepY;
      n.x = r2(Math.max(12, n.x + dx));
      n.y = r2(Math.max(12, n.y + dy));
      n.col = pc;
      n.row = pr;
      pinned.add(n.id);
    }
  });
  if (!pinned.size) return;
  const hit = (a, b) => a.x < b.x + b.w + 8 && b.x < a.x + a.w + 8 && a.y < b.y + b.h + 8 && b.y < a.y + a.h + 8;
  for (let pass = 0; pass < nodes.length * 2; pass++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        if (!hit(a, b)) continue;
        const target = pinned.has(b.id) && !pinned.has(a.id) ? a : b;
        const anchor = target === a ? b : a;
        target.y = r2(anchor.y + anchor.h + 12);
        moved = true;
      }
    }
    if (!moved) break;
  }
}

function CH_P4_expandBounds(bounds, nodes, pad = 24) {
  let maxX = bounds.w, maxY = bounds.h;
  nodes.forEach(n => {
    maxX = Math.max(maxX, n.x + n.w + pad);
    maxY = Math.max(maxY, n.y + n.h + pad);
  });
  return { x: bounds.x, y: bounds.y, w: r2(maxX), h: r2(maxY) };
}

function CH_P4_edits(defaultNode, defaultProps, defaultLine = null) {
  return {
    add(model, view, entry, label) {
      const type = (entry && entry.type) || defaultNode;
      const id = chFreeId(model, type.split('.').pop());
      const vid = CH_OBJ(view) ? view.id : (typeof view === 'string' ? view : undefined);
      return [{ op: 'add', element: { id, type, label: CH_HAS(label) ? label : kindWord(type), props: { ...defaultProps, ...(CH_OBJ(entry && entry.props) ? entry.props : {}) } }, view: vid }];
    },
    connect(model, _view, from, to, _at, line) {
      if (!defaultLine) return null;
      if (from === to) return null;
      const I = chIdx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must exist' };
      return [{ op: 'add', element: { id: chFreeId(model, `${from}-${to}`), type: (line && line.type) || defaultLine, from, to, props: { value: 10 } } }];
    },
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
    remove(model, view, ids, fromModel) {
      const V = CH_OBJ(view) ? view : CH_ARR(model && model.views).find(v => CH_OBJ(v) && v.id === view);
      const raw = CH_ARR(ids).filter(Boolean);
      if (!V || !raw.length) return null;
      if (fromModel) return raw.map(id => ({ op: 'delete', id }));
      const edgeIds = Array.isArray(V.edges) ? null : new Set(CH_ARR(model && model.edges).map(e => e && e.id));
      const list = edgeIds ? raw.filter(id => !edgeIds.has(id)) : raw;
      return list.length ? list.map(id => ({ op: 'hide', id, view: V.id })) : null;
    },
    moveTo(model, view, id, at) {
      const V = CH_OBJ(view) ? view : CH_ARR(model && model.views).find(v => CH_OBJ(v) && v.id === view);
      if (!V || !CH_OBJ(at)) return null;
      const cur = (V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]]
        : Array.isArray(at.pt) ? [Math.round(at.pt[0] / 88), Math.round(at.pt[1] / 56)]
        : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

function CH_P4_interactFocus(svg, _geo, targetId, active) {
  if (!svg) return;
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', Boolean(active && targetId && id === targetId));
    chM_sty(el, 'opacity', !active || !targetId ? '' : (id === targetId ? '1' : '0.35'));
  });
  svg.querySelectorAll('[data-for]').forEach(el => {
    const owner = el.getAttribute('data-for');
    const rel = el.getAttribute('data-to');
    const hit = !active || !targetId || owner === targetId || rel === targetId;
    chM_sty(el, 'opacity', !active || !targetId ? '' : (hit ? '1' : '0.22'));
  });
}

function CH_P4_resetChildren(svg, selector) {
  svg.querySelectorAll(selector).forEach(el => {
    chM_sty(el, 'opacity', '');
    chM_sty(el, 'transform', '');
    chM_sty(el, 'transformOrigin', '');
    chM_sty(el, 'strokeDasharray', '');
    chM_sty(el, 'strokeDashoffset', '');
  });
}

function CH_P4_deoverlapY(items, padTop = 24) {
  const sorted = items.slice().sort((a, b) => a.y - b.y || a.i - b.i);
  for (let k = 1; k < sorted.length; k++) {
    const prev = sorted[k - 1], cur = sorted[k];
    if (cur.y < prev.y + prev.h + 8) cur.y = r2(prev.y + prev.h + 8);
  }
  if (sorted.length && sorted[0].y < padTop) {
    const shift = padTop - sorted[0].y;
    sorted.forEach(s => { s.y = r2(s.y + shift); });
  }
}

/* ---------- Phase 4 Custom Chart Shapes ---------- */
const CH_P4_SHAPES = {
  'chart-p4-slice': {
    size: n => ({ w: n.w || 168, h: n.h || 34 }),
    out: (n, d = 0) => chRrect(n.x - d, n.y - d, n.w + 2 * d, n.h + 2 * d, 6 + d),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const { x, y, w, h } = n;
      const col = n.colorVar || 'var(--um-accent)';
      const fill = n.fillVar || `color-mix(in srgb, ${col} 18%, var(--um-panel))`;
      const bodyPath = chRrect(x, y, w, h, 6);
      const badgeCx = r2(x + 15), badgeCy = r2(y + h / 2);
      const arcIcon = TYPED_SHAPES.arcSlice(badgeCx, badgeCy, 3.8, 7.5, -Math.PI * 0.5, Math.PI * 0.9);
      const accentEl = `<path d="${arcIcon}" class="n-accent" fill="${col}" fill-rule="evenodd" stroke="none"/>`;
      const hasSub = Boolean(n.subLabel) && h >= 28;
      const titleY = hasSub ? y + h / 2 - 2 : y + h / 2 + 4;
      const lbl = fit(labelOr(n.display, elName(n)), 10.5, Math.max(24, w - 34));
      const subEl = hasSub
        ? `<text x="${r2(x + 28)}" y="${r2(y + h / 2 + 10.5)}" class="n-sub" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${esc(fit(n.subLabel, 9, Math.max(24, w - 34)))}</text>`
        : '';
      return `<g class="node chart-p4-slice" data-id="${esc(n.id)}" data-shape="chart-p4-slice" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
        + `<path d="${bodyPath}" class="n-mask"/>`
        + `<path d="${bodyPath}" class="n-body" fill="${fill}" stroke="${col}" stroke-width="1.5"/>`
        + accentEl
        + `<text x="${r2(x + 28)}" y="${r2(titleY)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10.5px var(--um-sans, sans-serif)">${esc(lbl)}</text>`
        + subEl
        + `</g>`;
    },
  },

  'chart-p4-boxplot': {
    size: n => ({ w: n.w || 68, h: n.h || 200 }),
    out: (n, d = 0) => chRrect(n.x - d, n.y - d, n.w + 2 * d, n.h + 2 * d, 4 + d),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const { x, y, w, h } = n;
      const col = n.colorVar || 'var(--um-accent)';
      const stats = n.boxStats || { min: 10, q1: 25, median: 50, q3: 75, max: 90, outliers: [] };
      const lo = CH_P4_NUM(n.scaleMin, 0), hi = Math.max(lo + 1e-6, CH_P4_NUM(n.scaleMax, 100));
      const horiz = Boolean(n.horiz);
      const pad = 12;
      let maskEl = '', bodyEl = '', accentEl = '', extras = '', lblEl = '';

      if (horiz) {
        const trackX = x + 6, trackW = Math.max(24, w - 12);
        const xOf = v => trackX + ((v - lo) / (hi - lo)) * trackW;
        const cy = y + h * 0.44, boxH = Math.min(24, Math.max(12, h * 0.42));
        const xMin = xOf(stats.min), xQ1 = xOf(stats.q1), xMed = xOf(stats.median), xQ3 = xOf(stats.q3), xMax = xOf(stats.max);
        const boxW = Math.max(4, xQ3 - xQ1);
        maskEl = `<rect x="${r2(xMin - 4)}" y="${r2(cy - boxH / 2 - 4)}" width="${r2(Math.max(12, xMax - xMin + 8))}" height="${r2(boxH + 8)}" rx="4" class="n-mask"/>`;
        if (Array.isArray(stats.kde) && stats.kde.length >= 3) {
          const topPts = stats.kde.map(([kv, kd]) => `${r2(xOf(kv))} ${r2(cy - kd * boxH * 0.68)}`);
          const botPts = stats.kde.slice().reverse().map(([kv, kd]) => `${r2(xOf(kv))} ${r2(cy + kd * boxH * 0.68)}`);
          extras += `<path d="M${topPts.join('L')}L${botPts.join('L')}Z" fill="color-mix(in srgb, ${col} 16%, transparent)" stroke="${col}" stroke-width="1" stroke-dasharray="2 2"/>`;
        }
        extras += `<path d="M${r2(xMin)} ${r2(cy)}H${r2(xQ1)}M${r2(xQ3)} ${r2(cy)}H${r2(xMax)}M${r2(xMin)} ${r2(cy - boxH * 0.3)}V${r2(cy + boxH * 0.3)}M${r2(xMax)} ${r2(cy - boxH * 0.3)}V${r2(cy + boxH * 0.3)}" stroke="${col}" stroke-width="1.5" stroke-linecap="round"/>`;
        bodyEl = `<rect x="${r2(xQ1)}" y="${r2(cy - boxH / 2)}" width="${r2(boxW)}" height="${r2(boxH)}" rx="3" class="n-body" fill="color-mix(in srgb, ${col} 26%, var(--um-panel))" stroke="${col}" stroke-width="1.8"/>`;
        accentEl = `<path d="M${r2(xMed)} ${r2(cy - boxH / 2 + 1)}V${r2(cy + boxH / 2 - 1)}" class="n-det n-accent" stroke="var(--um-text)" stroke-width="2.6" stroke-linecap="round"/>`;
        CH_ARR(stats.outliers).forEach(ov => {
          extras += `<circle cx="${r2(xOf(ov))}" cy="${r2(cy)}" r="2.6" fill="var(--um-stage-bg)" stroke="${col}" stroke-width="1.5"/>`;
        });
        lblEl = `<text x="${r2(x + w / 2)}" y="${r2(y + h - 4)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(`${elName(n)} (med ${r2(stats.median)})`, 10, Math.max(24, w - 8)))}</text>`;
      } else {
        const trackY = y + pad, trackH = Math.max(24, h - 32);
        const yOf = v => trackY + trackH - ((v - lo) / (hi - lo)) * trackH;
        const cx = x + w / 2, boxW = Math.min(34, Math.max(16, w * 0.52));
        const yMax = yOf(stats.max), yQ3 = yOf(stats.q3), yMed = yOf(stats.median), yQ1 = yOf(stats.q1), yMin = yOf(stats.min);
        const boxH = Math.max(4, yQ1 - yQ3);
        maskEl = `<rect x="${r2(cx - boxW / 2 - 4)}" y="${r2(yMax - 4)}" width="${r2(boxW + 8)}" height="${r2(Math.max(12, yMin - yMax + 8))}" rx="4" class="n-mask"/>`;
        if (Array.isArray(stats.kde) && stats.kde.length >= 3) {
          const leftPts = stats.kde.map(([kv, kd]) => `${r2(cx - kd * boxW * 0.68)} ${r2(yOf(kv))}`);
          const rightPts = stats.kde.slice().reverse().map(([kv, kd]) => `${r2(cx + kd * boxW * 0.68)} ${r2(yOf(kv))}`);
          extras += `<path d="M${leftPts.join('L')}L${rightPts.join('L')}Z" fill="color-mix(in srgb, ${col} 16%, transparent)" stroke="${col}" stroke-width="1" stroke-dasharray="2 2"/>`;
        }
        extras += `<path d="M${r2(cx)} ${r2(yMax)}V${r2(yQ3)}M${r2(cx)} ${r2(yQ1)}V${r2(yMin)}M${r2(cx - boxW * 0.3)} ${r2(yMax)}H${r2(cx + boxW * 0.3)}M${r2(cx - boxW * 0.3)} ${r2(yMin)}H${r2(cx + boxW * 0.3)}" stroke="${col}" stroke-width="1.5" stroke-linecap="round"/>`;
        bodyEl = `<rect x="${r2(cx - boxW / 2)}" y="${r2(yQ3)}" width="${r2(boxW)}" height="${r2(boxH)}" rx="3" class="n-body" fill="color-mix(in srgb, ${col} 26%, var(--um-panel))" stroke="${col}" stroke-width="1.8"/>`;
        accentEl = `<path d="M${r2(cx - boxW / 2 + 1)} ${r2(yMed)}H${r2(cx + boxW / 2 - 1)}" class="n-det n-accent" stroke="var(--um-text)" stroke-width="2.6" stroke-linecap="round"/>`;
        CH_ARR(stats.outliers).forEach(ov => {
          extras += `<circle cx="${r2(cx)}" cy="${r2(yOf(ov))}" r="2.6" fill="var(--um-stage-bg)" stroke="${col}" stroke-width="1.5"/>`;
        });
        lblEl = `<text x="${r2(cx)}" y="${r2(y + h - 4)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(elName(n), 10, Math.max(20, w - 4)))}</text>`;
      }

      return `<g class="node chart-p4-boxplot" data-id="${esc(n.id)}" data-shape="chart-p4-boxplot" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
        + maskEl + extras + bodyEl + accentEl + lblEl + `</g>`;
    },
  },

  'chart-p4-bullet': {
    size: n => ({ w: n.w || 420, h: n.h || 54 }),
    out: (n, d = 0) => chRrect(n.x - d, n.y - d, n.w + 2 * d, n.h + 2 * d, 4 + d),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const { x, y, w, h } = n;
      const col = n.colorVar || 'var(--um-accent)';
      const b = n.bullet || { actual: 72, target: 80, prev: null, ranges: [50, 80, 100], max: 100 };
      const maxV = Math.max(1e-6, b.max || 100);
      const horiz = !n.vert;
      const [rPoor, rSat, rGood] = b.ranges;

      if (!horiz) {
        const padT = 10, trackH = Math.max(24, h - 38), trackW = Math.min(38, Math.max(20, w * 0.56));
        const tx = r2(x + (w - trackW) / 2), ty = r2(y + padT);
        const hOf = v => CH_P4_CLAMP(v / maxV, 0, 1) * trackH;
        const pH = hOf(rPoor), sH = hOf(rSat), gH = hOf(rGood);
        const aH = Math.max(2, hOf(b.actual)), tY = r2(ty + trackH - hOf(b.target));
        const barW = r2(trackW * 0.42), barX = r2(tx + (trackW - barW) / 2);
        return `<g class="node chart-p4-bullet" data-id="${esc(n.id)}" data-shape="chart-p4-bullet" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
          + `<rect x="${tx}" y="${ty}" width="${trackW}" height="${r2(trackH)}" rx="3" class="n-mask"/>`
          + `<rect x="${tx}" y="${r2(ty + trackH - gH)}" width="${trackW}" height="${r2(gH)}" rx="3" fill="color-mix(in srgb, var(--um-text) 7%, var(--um-panel))" stroke="var(--um-border)"/>`
          + `<rect x="${tx}" y="${r2(ty + trackH - sH)}" width="${trackW}" height="${r2(sH)}" fill="color-mix(in srgb, var(--um-text) 14%, var(--um-panel))"/>`
          + `<rect x="${tx}" y="${r2(ty + trackH - pH)}" width="${trackW}" height="${r2(pH)}" rx="2" fill="color-mix(in srgb, var(--um-text) 22%, var(--um-panel))"/>`
          + `<rect x="${barX}" y="${r2(ty + trackH - aH)}" width="${barW}" height="${r2(aH)}" rx="2" class="n-body chart-bullet-actual" data-ty="${r2(ty + trackH)}" data-actual-len="${r2(aH)}" data-prev-len="${r2(b.prev != null ? Math.max(2, hOf(b.prev)) : aH * 0.72)}" fill="${col}" stroke="${col}"/>`
          + `<path d="M${r2(tx + 3)} ${tY}H${r2(tx + trackW - 3)}" class="n-det n-accent chart-bullet-target" stroke="var(--um-text)" stroke-width="2.8" stroke-linecap="round"/>`
          + `<text x="${r2(x + w / 2)}" y="${r2(y + h - 6)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(elName(n), 10, Math.max(24, w - 6)))}</text>`
          + `</g>`;
      }

      const hdrW = Math.min(132, Math.max(76, w * 0.3));
      const tx = r2(x + hdrW + 8), trackW = Math.max(40, w - hdrW - 44), trackH = Math.max(18, h - 18), ty = r2(y + (h - trackH) / 2);
      const wOf = v => CH_P4_CLAMP(v / maxV, 0, 1) * trackW;
      const pW = wOf(rPoor), sW = wOf(rSat), gW = wOf(rGood);
      const aW = Math.max(2, wOf(b.actual)), tX = r2(tx + wOf(b.target));
      const barH = r2(trackH * 0.44), barY = r2(ty + (trackH - barH) / 2);
      const prevEl = b.prev != null
        ? `<path d="M${r2(tx + wOf(b.prev))} ${r2(ty + 3)}V${r2(ty + trackH - 3)}" class="chart-bullet-prev" stroke="var(--um-muted)" stroke-width="1.4" stroke-dasharray="2 2"/>`
        : '';
      return `<g class="node chart-p4-bullet" data-id="${esc(n.id)}" data-shape="chart-p4-bullet" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
        + `<rect x="${tx}" y="${ty}" width="${r2(trackW)}" height="${r2(trackH)}" rx="3" class="n-mask"/>`
        + `<rect x="${tx}" y="${ty}" width="${r2(gW)}" height="${r2(trackH)}" rx="3" fill="color-mix(in srgb, var(--um-text) 7%, var(--um-panel))" stroke="var(--um-border)"/>`
        + `<rect x="${tx}" y="${ty}" width="${r2(sW)}" height="${r2(trackH)}" fill="color-mix(in srgb, var(--um-text) 14%, var(--um-panel))"/>`
        + `<rect x="${tx}" y="${ty}" width="${r2(pW)}" height="${r2(trackH)}" rx="2" fill="color-mix(in srgb, var(--um-text) 22%, var(--um-panel))"/>`
        + prevEl
        + `<rect x="${tx}" y="${barY}" width="${r2(aW)}" height="${barH}" rx="2" class="n-body chart-bullet-actual" data-tx="${tx}" data-actual-len="${r2(aW)}" data-prev-len="${r2(b.prev != null ? Math.max(2, wOf(b.prev)) : aW * 0.72)}" fill="${col}" stroke="${col}"/>`
        + `<path d="M${tX} ${r2(ty + 2)}V${r2(ty + trackH - 2)}" class="n-det n-accent chart-bullet-target" stroke="var(--um-text)" stroke-width="2.8" stroke-linecap="round"/>`
        + `<text x="${r2(x + hdrW)}" y="${r2(ty + trackH / 2 + 1)}" text-anchor="end" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 10.5, hdrW - 4))}</text>`
        + `<text x="${r2(x + hdrW)}" y="${r2(ty + trackH / 2 + 11)}" text-anchor="end" class="n-sub" fill="var(--um-muted)" style="font:500 8.5px var(--um-mono, monospace)">${esc(`${r2(b.actual)} / ${r2(b.target)}`)}</text>`
        + `<text x="${r2(tx + trackW + 6)}" y="${r2(ty + trackH / 2 + 3.5)}" class="n-sub" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${esc(String(r2(b.actual)))}</text>`
        + `</g>`;
    },
  },

  'chart-p4-dumbbell': {
    size: n => ({ w: n.w || 420, h: n.h || 42 }),
    out: (n, d = 0) => chRrect(n.x - d, n.y - d, n.w + 2 * d, n.h + 2 * d, 4 + d),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const { x, y, w, h } = n;
      const d = n.dumbbell || { start: 30, end: 70, min: 0, max: 100 };
      const lo = CH_P4_NUM(d.min, 0), hi = Math.max(lo + 1e-6, CH_P4_NUM(d.max, 100));
      const delta = d.end - d.start;
      const col = delta > 0 ? 'var(--um-green)' : delta < 0 ? 'var(--um-rose)' : (n.colorVar || 'var(--um-accent)');
      const deltaTxt = `${delta > 0 ? '+' : ''}${r2(delta)}`;

      if (n.vert) {
        const cx = r2(x + w / 2), yTop = y + 14, trackH = Math.max(24, h - 38);
        const yOf = v => yTop + trackH - ((v - lo) / (hi - lo)) * trackH;
        const ys = r2(yOf(d.start)), ye = r2(yOf(d.end));
        const y0 = Math.min(ys, ye), y1 = Math.max(ys, ye);
        return `<g class="node chart-p4-dumbbell" data-id="${esc(n.id)}" data-shape="chart-p4-dumbbell" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
          + `<rect x="${r2(cx - 8)}" y="${r2(y0 - 6)}" width="16" height="${r2(Math.max(14, y1 - y0 + 12))}" rx="8" class="n-mask"/>`
          + `<line x1="${cx}" y1="${r2(yTop)}" x2="${cx}" y2="${r2(yTop + trackH)}" stroke="var(--um-border)" stroke-width="1" stroke-dasharray="2 3"/>`
          + `<line x1="${cx}" y1="${ys}" x2="${cx}" y2="${ye}" class="n-det n-accent chart-db-bar" data-sy="${ys}" data-ey="${ye}" stroke="${col}" stroke-width="4.5" stroke-linecap="round"/>`
          + `<circle cx="${cx}" cy="${ys}" r="4.5" class="chart-db-start" fill="var(--um-stage-bg)" stroke="var(--um-muted)" stroke-width="2"/>`
          + `<circle cx="${cx}" cy="${ye}" r="5.5" class="n-body chart-db-end" fill="color-mix(in srgb, ${col} 32%, var(--um-panel))" stroke="${col}" stroke-width="2"/>`
          + `<text x="${cx}" y="${r2(y + h - 5)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 9.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 9.5, Math.max(24, w - 4)))}</text>`
          + `</g>`;
      }

      const hdrW = Math.min(124, Math.max(72, w * 0.28));
      const tx = r2(x + hdrW + 8), trackW = Math.max(40, w - hdrW - 56), cy = r2(y + h / 2);
      const xOf = v => tx + ((v - lo) / (hi - lo)) * trackW;
      const xs = r2(xOf(d.start)), xe = r2(xOf(d.end));
      const x0 = Math.min(xs, xe), x1 = Math.max(xs, xe);
      return `<g class="node chart-p4-dumbbell" data-id="${esc(n.id)}" data-shape="chart-p4-dumbbell" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
        + `<rect x="${r2(x0 - 6)}" y="${r2(cy - 8)}" width="${r2(Math.max(14, x1 - x0 + 12))}" height="16" rx="8" class="n-mask"/>`
        + `<line x1="${tx}" y1="${cy}" x2="${r2(tx + trackW)}" y2="${cy}" stroke="var(--um-border)" stroke-width="1" stroke-dasharray="2 3"/>`
        + `<line x1="${xs}" y1="${cy}" x2="${xe}" y2="${cy}" class="n-det n-accent chart-db-bar" data-sx="${xs}" data-ex="${xe}" stroke="${col}" stroke-width="4.5" stroke-linecap="round"/>`
        + `<circle cx="${xs}" cy="${cy}" r="4.5" class="chart-db-start" fill="var(--um-stage-bg)" stroke="var(--um-muted)" stroke-width="2"/>`
        + `<circle cx="${xe}" cy="${cy}" r="5.5" class="n-body chart-db-end" fill="color-mix(in srgb, ${col} 32%, var(--um-panel))" stroke="${col}" stroke-width="2"/>`
        + `<text x="${r2(x + hdrW)}" y="${r2(cy + 3.5)}" text-anchor="end" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 10.5, hdrW - 4))}</text>`
        + `<text x="${r2(tx + trackW + 8)}" y="${r2(cy + 3.5)}" class="n-sub" fill="${col}" style="font:600 9.5px var(--um-mono, monospace)">${esc(deltaTxt)}</text>`
        + `</g>`;
    },
  },

  'chart-p4-slope-pt': {
    size: n => ({ w: n.w || 150, h: n.h || 26 }),
    out: (n, d = 0) => chRrect(n.x - d, n.y - d, n.w + 2 * d, n.h + 2 * d, 12 + d),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const { x, y, w, h } = n;
      const col = n.colorVar || 'var(--um-accent)';
      const cy = r2(y + h / 2), dotX = r2(x + 12), r = 6.5;
      const bodyPath = chRrect(x, y, w, h, 12);
      const badge = n.badgeText != null ? String(n.badgeText) : '';
      const accentEl = n.polarity === 'up'
        ? `<path d="M${r2(dotX)} ${r2(cy - 3)}L${r2(dotX + 3)} ${r2(cy + 2)}H${r2(dotX - 3)}Z" class="n-accent" fill="${col}" stroke="none"/>`
        : n.polarity === 'down'
          ? `<path d="M${r2(dotX)} ${r2(cy + 3)}L${r2(dotX + 3)} ${r2(cy - 2)}H${r2(dotX - 3)}Z" class="n-accent" fill="${col}" stroke="none"/>`
          : `<circle cx="${dotX}" cy="${cy}" r="2.6" class="n-accent" fill="${col}" stroke="none"/>`;
      return `<g class="node chart-p4-slope-pt" data-id="${esc(n.id)}" data-shape="chart-p4-slope-pt" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
        + `<path d="${bodyPath}" class="n-mask"/>`
        + `<path d="${bodyPath}" class="n-body" fill="color-mix(in srgb, ${col} 16%, var(--um-panel))" stroke="${col}" stroke-width="1.5"/>`
        + `<circle cx="${dotX}" cy="${cy}" r="${r}" fill="var(--um-stage-bg)" stroke="${col}" stroke-width="1.4"/>`
        + accentEl
        + `<text x="${r2(x + 24)}" y="${r2(cy + 3.5)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(labelOr(n.display, elName(n)), 10, Math.max(20, w - (badge ? 56 : 30))))}</text>`
        + (badge ? `<text x="${r2(x + w - 8)}" y="${r2(cy + 3.5)}" text-anchor="end" class="n-sub" fill="${col}" style="font:600 9px var(--um-mono, monospace)">${esc(badge)}</text>` : '')
        + `</g>`;
    },
  },
};

Object.entries(CH_P4_SHAPES).forEach(([k, s]) => {
  s.ports = (n, side, c = 1) => portsOn(s, n, side, c);
  SHAPE[k] = s;
});

/* ============================================================================
   24. chart.donut — Donut / Pie / Semi-Circle Gauge
   ============================================================================ */
function CH_P4_donutGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const down = view && view.direction === 'down';
  const vp = CH_P(view);
  const firstP = shown.length ? CH_P(I.at.get(shown[0])) : {};
  const variantRaw = String(vp.variant || (view && view.variant) || firstP.variant || (shown.some(id => I.at.get(id).type === 'chart.Gauge') ? 'gauge' : 'donut')).toLowerCase();
  const variant = variantRaw === 'pie' || variantRaw === 'gauge' ? variantRaw : 'donut';
  const vals = shown.map(id => Math.max(0, CH_P4_NUM(CH_P(I.at.get(id)).value, 10)));
  const total = Math.max(1e-6, CH_P4_SUM(vals));
  const cx = down ? 220 : 156, cy = variant === 'gauge' ? 176 : 152;
  const rOut = 104, rIn = variant === 'pie' ? 0 : variant === 'gauge' ? 66 : 58;
  const aStart = variant === 'gauge' ? -Math.PI : -Math.PI / 2;
  const aSpan = variant === 'gauge' ? Math.PI : Math.PI * 2;
  let ang = aStart;
  const slices = [], nodes = [], leaders = [];
  const listX = down ? 32 : 308, listY = down ? 278 : 34, cardW = 176, cardH = 34, gap = 10;
  shown.forEach((id, i) => {
    const n = I.at.get(id), v = vals[i], frac = v / total;
    const sweep = frac * aSpan;
    const a0 = ang, a1 = ang + sweep;
    ang = a1;
    const col = chColor(i);
    const pct = Math.round(frac * 100);
    const d = TYPED_SHAPES.arcSlice(cx, cy, rIn, rOut, a0, a1);
    const midA = (a0 + a1) / 2;
    const lx0 = r2(cx + Math.cos(midA) * rOut), ly0 = r2(cy + Math.sin(midA) * rOut);
    const colIdx = down ? i % 2 : 0, rowIdx = down ? Math.floor(i / 2) : i;
    const nx = listX + colIdx * (cardW + 14), ny = listY + rowIdx * (cardH + gap);
    slices.push({ id, d, col, label: elName(n), val: v, pct, midA, lx0, ly0 });
    nodes.push({
      id, label: elName(n), type: n.type || 'chart.Slice', k: 'backend', shape: 'chart-p4-slice',
      colorVar: col, display: elName(n), subLabel: `${pct}% · ${r2(v)}`,
      x: r2(nx), y: r2(ny), w: cardW, h: cardH, col: colIdx, row: rowIdx,
      aria: `${chWord('Slice', n)} ${elName(n)}: ${r2(v)} (${pct}%)`,
    });
    leaders.push({ id, x1: lx0, y1: ly0, x2: down ? r2(nx + cardW / 2) : r2(nx), y2: down ? r2(ny) : r2(ny + cardH / 2), col });
  });
  CH_P4_applyPins(nodes, pos, cardW + 18, cardH + gap);
  const centerLabel = String(vp.centerLabel || (variant === 'gauge' ? `${Math.round((vals[0] / total) * 100)}%` : `${r2(total)}`));
  const centerSub = String(vp.centerSub || (variant === 'gauge' ? elName(I.at.get(shown[0]) || { id: 'Gauge' }) : 'Total'));
  const bounds = CH_P4_expandBounds({ x: 0, y: 0, w: down ? 440 : 512, h: down ? 340 : 304 }, nodes, 24);
  const legend = [chLeg(`<path d="${TYPED_SHAPES.arcSlice(14, 8, 3, 7, -1.5, 2.2)}" fill="color-mix(in srgb, var(--um-cyan) 35%, var(--um-panel))" stroke="var(--um-cyan)" stroke-width="1.2"/>`, variant === 'gauge' ? 'Gauge arc' : 'Ring slice', 'Angle proportional to value')];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, donut: { cx, cy, rIn, rOut, variant, slices, leaders, centerLabel, centerSub } }, chGridVal(model, view));
}
CH_P4_donutGeo.rank = false;

registerDiagramType('chart.donut', {
  title: 'donut, pie & semi-circle gauge',
  pack: CH_P4_PACK,
  untyped: 'Slice',
  untypedLine: null,
  elements: [{ type: 'chart.Slice', label: 'Slice' }, { type: 'chart.Gauge', label: 'Gauge Metric' }],
  lines: [],
  props: {
    'chart.Slice': [{ key: 'value', label: 'Value', kind: 'number' }, { key: 'category', label: 'Category', kind: 'text' }, { key: 'variant', label: 'Variant', kind: 'text' }],
  },
  layout: CH_P4_donutGeo,
  draw(g) {
    if (!g.donut) return { under: '', over: '' };
    const { cx, cy, rIn, rOut, variant, slices, leaders, centerLabel, centerSub } = g.donut;
    const track = variant === 'gauge'
      ? `<path d="${TYPED_SHAPES.arcSlice(cx, cy, rIn, rOut, -Math.PI, 0)}" fill="color-mix(in srgb, var(--um-text) 6%, var(--um-panel))" stroke="var(--um-border)" stroke-width="1"/>`
      : '';
    const sliceSvg = slices.map(s => s.d
      ? `<path d="${s.d}" class="chart-donut-slice" data-for="${esc(s.id)}" fill="color-mix(in srgb, ${s.col} 36%, var(--um-panel))" fill-rule="evenodd" stroke="${s.col}" stroke-width="1.8"><title>${esc(`${s.label}: ${r2(s.val)} (${s.pct}%)`)}</title></path>`
      : '').join('');
    const leaderSvg = leaders.map(l => `<path d="M${l.x1} ${l.y1}L${l.x2} ${l.y2}" data-for="${esc(l.id)}" stroke="${l.col}" stroke-width="1" stroke-dasharray="3 3" opacity="0.55"/>`).join('');
    const center = variant === 'pie' ? ''
      : `<text x="${cx}" y="${r2(variant === 'gauge' ? cy - 22 : cy + 2)}" text-anchor="middle" fill="var(--um-text)" style="font:700 18px var(--um-sans, sans-serif)">${esc(fit(centerLabel, 18, Math.max(36, rIn * 1.6)))}</text>`
      + `<text x="${cx}" y="${r2(variant === 'gauge' ? cy - 6 : cy + 18)}" text-anchor="middle" fill="var(--um-muted)" style="font:500 10px var(--um-sans, sans-serif)">${esc(fit(centerSub, 10, Math.max(36, rIn * 1.6)))}</text>`;
    return { under: `<g class="chart-donut-ring">${track}${leaderSvg}${sliceSvg}</g>`, over: `<g class="chart-donut-center">${center}</g>` };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const v = CH_P(n).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v >= 0)) {
        out.push({ level: 'error', rule: 'donut-value', path: `nodes[${i}].props.value`, ids: [n.id], message: `donut-value: "${elName(n)}" value must be >= 0` });
      }
    });
    return out;
  },
  rules: { 'donut-value': 'donut slice values must be finite non-negative numbers' },
  word: chWordHook('Slice'),
  rows: chRowsHook(['value', 'category', 'variant']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    const tot = Math.max(1e-6, ids.reduce((s, id) => s + Math.max(0, CH_P4_NUM(CH_P(I.at.get(id)).value, 10)), 0));
    return [`${labelOr(v.title, v.id)}: a donut breakdown of ${chPlural(ids.length, 'slice')}.`,
      ...ids.map(id => { const n = I.at.get(id), val = Math.max(0, CH_P4_NUM(CH_P(n).value, 10)); return `${chWord('Slice', n)} ${elName(n)}: ${r2(val)} (${Math.round((val / tot) * 100)}%).`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: CH_P4_interactFocus,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const d = geo && geo.donut, cx = (d && d.cx) || 156, cy = (d && d.cy) || 152;
      if (reset) {
        CH_P4_resetChildren(svg, '.chart-donut-slice,.chart-donut-ring path,.node[data-id]');
        return;
      }
      const slices = [...svg.querySelectorAll('.chart-donut-slice')];
      slices.forEach((el, i) => {
        const f = chM_clamp01((u - (i / Math.max(1, slices.length)) * 0.5) / 0.45);
        chM_sty(el, 'opacity', String(r2(0.15 + 0.85 * f)));
        chM_sty(el, 'transformOrigin', `${r2(cx)}px ${r2(cy)}px`);
        chM_sty(el, 'transform', `scale(${r2(0.4 + 0.6 * f)})`);
      });
      const nodes = [...svg.querySelectorAll('.node[data-id]')];
      nodes.forEach((el, i) => {
        const f = chM_clamp01((u - (i / Math.max(1, nodes.length)) * 0.55) / 0.4);
        chM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const I = chIdx(model);
      const v = CH_ARR(model && model.views).find(x => x && x.id === viewId) || CH_ARR(model && model.views)[0];
      const ids = CH_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const ranked = ids.slice().sort((a, b) => CH_P4_NUM(CH_P(I.at.get(b)).value, 0) - CH_P4_NUM(CH_P(I.at.get(a)).value, 0));
      const top = ranked[0], rest = ranked.slice(1);
      const steps = [
        { focus: [top], select: top, title: 'Dominant Segment', caption: `${elName(I.at.get(top))} holds the largest share (${CH_P4_NUM(CH_P(I.at.get(top)).value, 10)}).` },
        ...(rest.length ? [{ focus: rest, title: 'Remaining Segments', caption: `${chPlural(rest.length, 'remaining segment')} complete the total ring.` }] : []),
      ];
      return { id: `${(v && v.id) || 'donut'}-share`, title: `${labelOr(v && v.title, 'Donut')} — Share Breakdown`, steps };
    },
  },
  edits: CH_P4_edits('chart.Slice', { value: 25 }),
});

/* ============================================================================
   25. chart.boxplot — Boxplot & Violin Distribution
   ============================================================================ */
function CH_P4_boxStats(p) {
  const rawSamples = Array.isArray(p.samples) ? p.samples : Array.isArray(p.values) ? p.values : null;
  if (rawSamples && rawSamples.length) {
    const s = rawSamples.map(Number).filter(Number.isFinite).sort((a, b) => a - b);
    if (s.length) {
      const qAt = q => {
        const pos = q * (s.length - 1), lo = Math.floor(pos), hi = Math.ceil(pos);
        return lo === hi ? s[lo] : s[lo] + (s[hi] - s[lo]) * (pos - lo);
      };
      const q1 = qAt(0.25), median = qAt(0.5), q3 = qAt(0.75), iqr = Math.max(1e-6, q3 - q1);
      const loFence = q1 - 1.5 * iqr, hiFence = q3 + 1.5 * iqr;
      const inlier = s.filter(v => v >= loFence && v <= hiFence);
      const outliers = s.filter(v => v < loFence || v > hiFence);
      const min = inlier.length ? inlier[0] : s[0], max = inlier.length ? inlier[inlier.length - 1] : s[s.length - 1];
      let kde = null;
      if (p.violin !== false && s.length >= 4) {
        const span = Math.max(1e-6, max - min), bw = Math.max(span * 0.16, iqr * 0.45);
        const steps = 11, pts = [];
        for (let i = 0; i <= steps; i++) {
          const kv = min + (i / steps) * span;
          const density = s.reduce((acc, sv) => acc + Math.exp(-0.5 * ((kv - sv) / bw) ** 2), 0);
          pts.push([kv, density]);
        }
        const maxD = Math.max(1e-6, maxOf(pts.map(x => x[1]), 1));
        kde = pts.map(([kv, d]) => [kv, d / maxD]);
      }
      return { min, q1, median, q3, max, outliers, kde };
    }
  }
  const min = CH_P4_NUM(p.min, 15), q1 = CH_P4_NUM(p.q1, 32), median = CH_P4_NUM(p.median, 52), q3 = CH_P4_NUM(p.q3, 72), max = CH_P4_NUM(p.max, 90);
  const outliers = Array.isArray(p.outliers) ? p.outliers.map(Number).filter(Number.isFinite) : [];
  let kde = Array.isArray(p.kde) ? p.kde : null;
  if (!kde && p.violin) {
    const span = Math.max(1e-6, max - min);
    const sig = Math.max(1e-6, (q3 - q1) * 0.65);
    kde = [];
    for (let i = 0; i <= 10; i++) {
      const kv = min + (i / 10) * span;
      kde.push([kv, Math.exp(-0.5 * ((kv - median) / sig) ** 2)]);
    }
  }
  return { min, q1, median, q3, max, outliers, kde };
}

function CH_P4_boxplotGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const horiz = view && view.direction === 'right';
  const items = shown.map(id => {
    const n = I.at.get(id), st = CH_P4_boxStats(CH_P(n));
    const allV = [st.min, st.max, ...st.outliers];
    return { id, n, st, lo: minOf(allV, 0), hi: maxOf(allV, 100) };
  });
  const scaleMin = items.length ? Math.min(0, minOf(items.map(it => it.lo), 0)) : 0;
  const scaleMax = items.length ? Math.max(100, maxOf(items.map(it => it.hi), 100)) : 100;
  const padL = 56, padT = 28, slotW = 76, gap = 16, plotH = 200;
  const plotW = 360, rowH = 52, rowGap = 12;
  const nodes = items.map((it, i) => {
    const col = chColor(i);
    const x = horiz ? padL : padL + i * (slotW + gap);
    const y = horiz ? padT + i * (rowH + rowGap) : padT;
    const w = horiz ? plotW : slotW, h = horiz ? rowH : plotH;
    return {
      id: it.id, label: elName(it.n), type: it.n.type || 'chart.Distribution', k: 'backend', shape: 'chart-p4-boxplot',
      colorVar: col, horiz, boxStats: it.st, scaleMin, scaleMax,
      x: r2(x), y: r2(y), w: r2(w), h: r2(h), col: horiz ? 0 : i, row: horiz ? i : 0,
      aria: `${chWord('Distribution', it.n)} ${elName(it.n)}: median ${r2(it.st.median)}, IQR ${r2(it.st.q1)} to ${r2(it.st.q3)}`,
    };
  });
  CH_P4_applyPins(nodes, pos, slotW + gap, rowH + rowGap);
  const totalW = horiz ? padL + plotW + 32 : Math.max(320, padL + items.length * (slotW + gap) + 24);
  const totalH = horiz ? Math.max(200, padT + items.length * (rowH + rowGap) + 32) : padT + plotH + 32;
  const bounds = CH_P4_expandBounds({ x: 0, y: 0, w: totalW, h: totalH }, nodes, 24);
  const legend = [
    chLeg('<line x1="14" y1="2" x2="14" y2="14" stroke="var(--um-cyan)" stroke-width="1.4"/><rect x="8" y="5" width="12" height="6" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.2"/><line x1="8" y1="8" x2="20" y2="8" stroke="var(--um-text)" stroke-width="2"/>', 'IQR + Median', 'Whiskers (min–max), Q1–Q3 box, median'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, boxplot: { horiz, padL, padT, plotW: totalW - padL - 24, plotH, scaleMin, scaleMax } }, chGridVal(model, view));
}
CH_P4_boxplotGeo.rank = false;

registerDiagramType('chart.boxplot', {
  title: 'boxplot & violin distribution',
  pack: CH_P4_PACK,
  untyped: 'Distribution',
  untypedLine: null,
  elements: [{ type: 'chart.Distribution', label: 'Distribution' }],
  lines: [],
  props: {
    'chart.Distribution': [
      { key: 'min', label: 'Min', kind: 'number' },
      { key: 'q1', label: 'Q1', kind: 'number' },
      { key: 'median', label: 'Median', kind: 'number' },
      { key: 'q3', label: 'Q3', kind: 'number' },
      { key: 'max', label: 'Max', kind: 'number' },
      { key: 'violin', label: 'Violin KDE', kind: 'boolean' },
    ],
  },
  layout: CH_P4_boxplotGeo,
  draw(g) {
    if (!g.boxplot) return { under: '', over: '' };
    const { horiz, padL, padT, plotW, plotH, scaleMin, scaleMax } = g.boxplot;
    const grid = [0, 0.25, 0.5, 0.75, 1].map(f => {
      const val = r2(scaleMin + f * (scaleMax - scaleMin));
      if (horiz) {
        const gx = r2(padL + f * 348);
        return `<path d="M${gx} ${padT}V${r2(padT + Math.max(140, g.nodes.length * 64))}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="3 3"/>`
          + `<text x="${gx}" y="${r2(padT - 8)}" text-anchor="middle" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${val}</text>`;
      }
      const gy = r2(padT + 12 + (1 - f) * (plotH - 32));
      return `<path d="M${padL} ${gy}H${r2(padL + plotW)}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="3 3"/>`
        + `<text x="${r2(padL - 8)}" y="${r2(gy + 3)}" text-anchor="end" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${val}</text>`;
    }).join('');
    const ax = horiz
      ? `<path d="M${padL} ${padT}H${r2(padL + 360)}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`
      : `<path d="M${padL} ${r2(padT + 12)}V${r2(padT + plotH - 20)}H${r2(padL + plotW)}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`;
    return { under: `<g class="chart-boxplot-axes">${grid}${ax}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n);
      if ([p.min, p.q1, p.median, p.q3, p.max].every(v => typeof v === 'number' && Number.isFinite(v))) {
        if (!(p.min <= p.q1 && p.q1 <= p.median && p.median <= p.q3 && p.q3 <= p.max)) {
          out.push({ level: 'error', rule: 'boxplot-order', path: `nodes[${i}].props`, ids: [n.id], message: `boxplot-order: "${elName(n)}" must satisfy min <= q1 <= median <= q3 <= max` });
        }
      }
    });
    return out;
  },
  rules: { 'boxplot-order': 'boxplot quantiles must satisfy min <= q1 <= median <= q3 <= max' },
  word: chWordHook('Distribution'),
  rows: chRowsHook(['min', 'q1', 'median', 'q3', 'max']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a boxplot distribution of ${chPlural(ids.length, 'group')}.`,
      ...ids.map(id => { const n = I.at.get(id), st = CH_P4_boxStats(CH_P(n)); return `${chWord('Distribution', n)} ${elName(n)}: median ${r2(st.median)} (IQR ${r2(st.q1)}–${r2(st.q3)}).`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: CH_P4_interactFocus,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset || !n) {
          chM_sty(el, 'opacity', '1');
          chM_sty(el, 'transform', '');
          chM_sty(el, 'transformOrigin', '');
          return;
        }
        const f = chM_clamp01((u - (i / Math.max(1, nodes.length)) * 0.45) / 0.5);
        chM_sty(el, 'opacity', String(r2(0.25 + 0.75 * f)));
        chM_sty(el, 'transformOrigin', `${r2(n.x + n.w / 2)}px ${r2(n.y + n.h / 2)}px`);
        chM_sty(el, 'transform', n.horiz ? `scaleX(${r2(0.15 + 0.85 * f)})` : `scaleY(${r2(0.15 + 0.85 * f)})`);
      });
    },
    story(model, viewId) {
      const I = chIdx(model);
      const v = CH_ARR(model && model.views).find(x => x && x.id === viewId) || CH_ARR(model && model.views)[0];
      const ids = CH_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const byMed = ids.slice().sort((a, b) => CH_P4_boxStats(CH_P(I.at.get(b))).median - CH_P4_boxStats(CH_P(I.at.get(a))).median);
      const hi = byMed[0], lo = byMed[byMed.length - 1];
      const steps = [
        { focus: [hi], select: hi, title: 'Highest Median', caption: `${elName(I.at.get(hi))} shows the highest median (${r2(CH_P4_boxStats(CH_P(I.at.get(hi))).median)}).` },
        ...(lo !== hi ? [{ focus: [lo], select: lo, title: 'Lowest Median', caption: `${elName(I.at.get(lo))} shows the lowest median (${r2(CH_P4_boxStats(CH_P(I.at.get(lo))).median)}).` }] : []),
      ];
      return { id: `${(v && v.id) || 'boxplot'}-dist`, title: `${labelOr(v && v.title, 'Boxplot')} — Distribution Compare`, steps };
    },
  },
  edits: CH_P4_edits('chart.Distribution', { min: 15, q1: 30, median: 50, q3: 70, max: 90 }),
});

/* ============================================================================
   26. chart.pareto — Pareto Chart (Sorted Bars + Cumulative %)
   ============================================================================ */
function CH_P4_paretoGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const rawIdx = new Map(shown.map((id, i) => [id, i]));
  shown.sort((a, b) => {
    const va = Math.max(0, CH_P4_NUM(CH_P(I.at.get(a)).value, 10));
    const vb = Math.max(0, CH_P4_NUM(CH_P(I.at.get(b)).value, 10));
    return (vb - va) || ((rawIdx.get(a) ?? 0) - (rawIdx.get(b) ?? 0));
  });
  const horiz = view && view.direction === 'down';
  const vals = shown.map(id => Math.max(0, CH_P4_NUM(CH_P(I.at.get(id)).value, 10)));
  const total = Math.max(1e-6, CH_P4_SUM(vals));
  const maxVal = Math.max(1, maxOf(vals, 1));
  const padL = horiz ? 112 : 56, padT = 32, plotW = 360, plotH = 200, gap = 14;
  const count = Math.max(1, shown.length);
  const slotLen = Math.max(28, ((horiz ? plotH : plotW) - (count - 1) * gap) / count);
  let cum = 0;
  const nodes = [], cumPts = [], ticks = [];
  shown.forEach((id, i) => {
    const n = I.at.get(id), v = vals[i];
    const prevCumPct = (cum / total) * 100;
    cum += v;
    const cumPct = (cum / total) * 100;
    const vitalFew = prevCumPct < 80;
    const col = vitalFew ? 'var(--um-cyan)' : 'var(--um-slate)';
    const ratio = Math.max(0.06, v / maxVal);
    const len = Math.max(12, horiz ? ratio * plotW : ratio * plotH);
    const x = horiz ? padL : padL + i * (slotLen + gap);
    const y = horiz ? padT + i * (slotLen + gap) : padT + plotH - len;
    const w = horiz ? len : slotLen, h = horiz ? slotLen : len;
    nodes.push({
      id, label: elName(n), type: n.type || 'chart.Category', k: 'backend', shape: 'chart-rect',
      colorVar: col, display: `${r2(v)}`, showText: false, barDir: horiz ? 'right' : 'up', vitalFew,
      x: r2(x), y: r2(y), w: r2(w), h: r2(h), col: horiz ? 0 : i, row: horiz ? i : 0, value: v, cumPct: r2(cumPct),
      aria: `${chWord('Category', n)} ${elName(n)}: ${r2(v)}, cumulative ${Math.round(cumPct)}%`,
    });
    const px = horiz ? padL + (cumPct / 100) * plotW : x + w / 2;
    const py = horiz ? y + h / 2 : padT + plotH - (cumPct / 100) * plotH;
    cumPts.push({ id, x: r2(px), y: r2(py), pct: Math.round(cumPct), vitalFew });
    ticks.push({ label: elName(n), val: r2(v), tx: horiz ? padL - 8 : r2(x + w / 2), ty: horiz ? r2(y + h / 2 + 3.5) : r2(padT + plotH + 16), vx: horiz ? r2(x + w + 6) : r2(x + w / 2), vy: horiz ? r2(y + h / 2 + 3.5) : r2(y - 6) });
  });
  CH_P4_applyPins(nodes, pos, slotLen + gap, slotLen + gap);
  const actualPlotW = horiz ? plotW : Math.max(plotW, count * (slotLen + gap));
  const bounds = CH_P4_expandBounds({ x: 0, y: 0, w: padL + actualPlotW + 64, h: padT + plotH + 44 }, nodes, 24);
  const legend = [
    chLeg('<rect x="3" y="3" width="10" height="11" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.3"/><path d="M16 12L21 6L26 3" fill="none" stroke="var(--um-amber)" stroke-width="1.8"/>', 'Vital few + Cum %', 'Sorted frequencies & 80% Pareto cutoff'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, pareto: { horiz, padL, padT, plotW: actualPlotW, plotH, maxVal, cumPts, ticks } }, chGridVal(model, view));
}
CH_P4_paretoGeo.rank = false;

registerDiagramType('chart.pareto', {
  title: 'Pareto chart (sorted bars & cumulative %)',
  pack: CH_P4_PACK,
  untyped: 'Category',
  untypedLine: null,
  elements: [{ type: 'chart.Category', label: 'Pareto Category' }],
  lines: [],
  props: {
    'chart.Category': [{ key: 'value', label: 'Count / Frequency', kind: 'number' }],
  },
  layout: CH_P4_paretoGeo,
  draw(g) {
    if (!g.pareto) return { under: '', over: '' };
    const { horiz, padL, padT, plotW, plotH, maxVal, cumPts, ticks } = g.pareto;
    const ax = `<path d="M${padL} ${padT}V${padT + plotH}H${padL + plotW}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`
      + (horiz ? '' : `<path d="M${padL + plotW} ${padT}V${padT + plotH}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`);
    const y80 = r2(padT + plotH * 0.2), x80 = r2(padL + plotW * 0.8);
    const guide80 = horiz
      ? `<path d="M${x80} ${padT}V${padT + plotH}" stroke="var(--um-amber)" stroke-width="1.2" stroke-dasharray="5 4"/><text x="${x80}" y="${padT - 6}" text-anchor="middle" fill="var(--um-amber)" style="font:600 9px var(--um-mono, monospace)">80%</text>`
      : `<path d="M${padL} ${y80}H${padL + plotW}" stroke="var(--um-amber)" stroke-width="1.2" stroke-dasharray="5 4"/><text x="${padL + plotW + 6}" y="${r2(y80 + 3)}" fill="var(--um-amber)" style="font:600 9px var(--um-mono, monospace)">80%</text>`;
    const rightTicks = horiz ? '' : [0, 50, 100].map(p => `<text x="${padL + plotW + 6}" y="${r2(padT + plotH - (p / 100) * plotH + 3)}" fill="var(--um-muted)" style="font:500 8.5px var(--um-mono, monospace)">${p}%</text>`).join('')
      + [0, 0.5, 1].map(f => `<text x="${padL - 6}" y="${r2(padT + plotH - f * plotH + 3)}" text-anchor="end" fill="var(--um-muted)" style="font:500 8.5px var(--um-mono, monospace)">${r2(f * maxVal)}</text>`).join('');
    const curveD = cumPts.length >= 2 ? 'M' + cumPts.map(p => `${p.x} ${p.y}`).join('L') : '';
    const curve = curveD ? `<path d="${curveD}" class="chart-pareto-curve" fill="none" stroke="var(--um-amber)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : '';
    const dots = cumPts.map(p => `<circle cx="${p.x}" cy="${p.y}" r="3.5" class="chart-pareto-dot" data-for="${esc(p.id)}" fill="var(--um-stage-bg)" stroke="var(--um-amber)" stroke-width="1.8"><title>${esc(`${p.pct}% cumulative`)}</title></circle>`).join('');
    const tx = ticks.map(t => `<text x="${t.tx}" y="${t.ty}" text-anchor="${horiz ? 'end' : 'middle'}" fill="var(--um-muted)" style="font:500 9.5px var(--um-sans, sans-serif)">${esc(fit(t.label, 9.5, 80))}</text>`
      + `<text x="${t.vx}" y="${t.vy}" text-anchor="${horiz ? 'start' : 'middle'}" fill="var(--um-text)" style="font:600 9px var(--um-mono, monospace)">${esc(String(t.val))}</text>`).join('');
    return { under: `<g class="chart-pareto-axes">${ax}${rightTicks}${guide80}</g>`, over: `<g class="chart-pareto-over">${curve}${dots}${tx}</g>` };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const v = CH_P(n).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v >= 0)) {
        out.push({ level: 'error', rule: 'pareto-nonneg', path: `nodes[${i}].props.value`, ids: [n.id], message: `pareto-nonneg: "${elName(n)}" frequency must be >= 0` });
      }
    });
    return out;
  },
  rules: { 'pareto-nonneg': 'Pareto frequencies must be finite non-negative numbers' },
  word: chWordHook('Category'),
  rows: chRowsHook(['value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Pareto chart across ${chPlural(ids.length, 'category')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${chWord('Category', n)} ${elName(n)}: ${CH_P(n).value ?? 10}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: CH_P4_interactFocus,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], byId = new Map(nodes.map(n => [n.id, n]));
      if (reset) {
        CH_P4_resetChildren(svg, '.node[data-id],.chart-pareto-curve,.chart-pareto-dot');
        return;
      }
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const n = byId.get(el.getAttribute('data-id'));
        if (!n) return;
        const f = chM_clamp01((u - (i / Math.max(1, nodes.length)) * 0.45) / 0.45);
        chM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
        if (n.barDir === 'right') {
          chM_sty(el, 'transformOrigin', `${r2(n.x)}px ${r2(n.y + n.h / 2)}px`);
          chM_sty(el, 'transform', `scaleX(${r2(0.08 + 0.92 * f)})`);
        } else {
          chM_sty(el, 'transformOrigin', `${r2(n.x + n.w / 2)}px ${r2(n.y + n.h)}px`);
          chM_sty(el, 'transform', `scaleY(${r2(0.08 + 0.92 * f)})`);
        }
      });
      svg.querySelectorAll('.chart-pareto-curve').forEach(p => {
        const len = typeof /** @type {any} */ (p).getTotalLength === 'function' ? (/** @type {any} */ (p).getTotalLength() || 1) : 1;
        chM_sty(p, 'strokeDasharray', String(r2(len)));
        chM_sty(p, 'strokeDashoffset', String(r2(len * (1 - u))));
      });
      svg.querySelectorAll('.chart-pareto-dot').forEach((d, i, arr) => {
        const f = chM_clamp01((u - (i / Math.max(1, arr.length)) * 0.6) / 0.35);
        chM_sty(d, 'opacity', String(r2(f)));
      });
    },
    story(model, viewId) {
      const I = chIdx(model);
      const v = CH_ARR(model && model.views).find(x => x && x.id === viewId) || CH_ARR(model && model.views)[0];
      const ids = CH_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const sorted = ids.slice().sort((a, b) => CH_P4_NUM(CH_P(I.at.get(b)).value, 10) - CH_P4_NUM(CH_P(I.at.get(a)).value, 10));
      const total = Math.max(1e-6, sorted.reduce((s, id) => s + Math.max(0, CH_P4_NUM(CH_P(I.at.get(id)).value, 10)), 0));
      let acc = 0; const vital = [], rest = [];
      sorted.forEach(id => { const val = Math.max(0, CH_P4_NUM(CH_P(I.at.get(id)).value, 10)); if ((acc / total) < 0.8) vital.push(id); else rest.push(id); acc += val; });
      const steps = [
        { focus: vital, select: vital[0], title: 'Vital Few (<= 80%)', caption: `${chPlural(vital.length, 'top driver')} account for the core Pareto impact.` },
        ...(rest.length ? [{ focus: rest, title: 'Trivial Many', caption: `${chPlural(rest.length, 'long-tail category')} form the remaining share.` }] : []),
      ];
      return { id: `${(v && v.id) || 'pareto'}-80-20`, title: `${labelOr(v && v.title, 'Pareto')} — 80/20 Vital Few`, steps };
    },
  },
  edits: CH_P4_edits('chart.Category', { value: 20 }),
});

/* ============================================================================
   27. chart.sunburst — Hierarchical Radial Sunburst
   ============================================================================ */
function CH_P4_sunburstGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), ord = chOrd(shown, pos);
  const children = new Map(), roots = [];
  shown.forEach(id => {
    const p = I.at.get(id).parent;
    if (p != null && p !== id && shownSet.has(p)) {
      let a = children.get(p); if (!a) children.set(p, a = []); a.push(id);
    } else roots.push(id);
  });
  const valOf = (id, seen = new Set()) => {
    if (seen.has(id)) return 10;
    seen.add(id);
    const ks = children.get(id) || [];
    if (ks.length) return Math.max(1, ks.reduce((s, k) => s + valOf(k, seen), 0));
    return Math.max(0.1, CH_P4_NUM(CH_P(I.at.get(id)).value, 10));
  };
  const down = view && view.direction === 'down';
  const cx = down ? 220 : 158, cy = 152, baseR = 26, ringW = 34;
  const sectors = [], nodes = [];
  const listX = down ? 24 : 316, listY = down ? 292 : 24, cardW = 180, cardH = 30, gap = 8;
  let maxDepth = 0;
  function walk(ids, a0, a1, depth, colorSeed, seen) {
    maxDepth = Math.max(maxDepth, depth);
    const ordered = ids.slice().sort(ord);
    const sum = Math.max(1e-6, ordered.reduce((s, id) => s + valOf(id), 0));
    let cur = a0;
    ordered.forEach((id, i) => {
      if (seen.has(id)) return;
      seen.add(id);
      const n = I.at.get(id), v = valOf(id), frac = v / sum, sweep = frac * (a1 - a0);
      const s0 = cur, s1 = cur + sweep;
      cur = s1;
      const col = chColor(depth === 0 ? i : colorSeed);
      const rIn = baseR + depth * ringW, rOut = rIn + ringW - 3;
      const d = TYPED_SHAPES.arcSlice(cx, cy, rIn, rOut, s0, s1);
      sectors.push({ id, d, col, depth, label: elName(n), val: v });
      const idx = nodes.length;
      const colIdx = down ? idx % 2 : 0, rowIdx = down ? Math.floor(idx / 2) : idx;
      const nx = listX + colIdx * (cardW + 12) + (down ? 0 : Math.min(24, depth * 10));
      const ny = listY + rowIdx * (cardH + gap);
      nodes.push({
        id, label: elName(n), type: n.type || (depth === 0 ? 'chart.Root' : 'chart.Sector'), k: 'backend', shape: 'chart-p4-slice',
        colorVar: col, display: elName(n), subLabel: `L${depth} · ${r2(v)}`, depth,
        x: r2(nx), y: r2(ny), w: cardW, h: cardH, col: colIdx, row: rowIdx,
        aria: `${chWord('Sector', n)} ${elName(n)}: ${r2(v)}`,
      });
      const ks = children.get(id) || [];
      if (ks.length) walk(ks, s0, s1, depth + 1, depth === 0 ? i : colorSeed, seen);
    });
  }
  if (roots.length) walk(roots, -Math.PI / 2, Math.PI * 1.5, 0, 0, new Set());
  CH_P4_applyPins(nodes, pos, cardW + 16, cardH + gap);
  const bounds = CH_P4_expandBounds({ x: 0, y: 0, w: down ? 440 : 532, h: Math.max(304, (baseR + (maxDepth + 1) * ringW) * 2 + 24) }, nodes, 24);
  const legend = [chLeg(`<path d="${TYPED_SHAPES.arcSlice(14, 8, 2, 7, -1.6, 1.8)}" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.2"/>`, 'Concentric ring', 'Depth level from center root outward')];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, sunburst: { cx, cy, baseR, sectors } }, chGridVal(model, view));
}
CH_P4_sunburstGeo.rank = false;

registerDiagramType('chart.sunburst', {
  title: 'hierarchical radial sunburst',
  pack: CH_P4_PACK,
  untyped: 'Sector',
  untypedLine: null,
  elements: [{ type: 'chart.Sector', label: 'Sunburst Sector' }, { type: 'chart.Root', label: 'Root' }],
  lines: [],
  props: { 'chart.Sector': [{ key: 'value', label: 'Value', kind: 'number' }] },
  layout: CH_P4_sunburstGeo,
  draw(g) {
    if (!g.sunburst) return { under: '', over: '' };
    const { cx, cy, baseR, sectors } = g.sunburst;
    const hub = `<circle cx="${cx}" cy="${cy}" r="${baseR - 3}" fill="var(--um-panel)" stroke="var(--um-border-2)" stroke-width="1.4"/>`;
    const arcs = sectors.map(s => s.d
      ? `<path d="${s.d}" class="chart-sunburst-arc" data-for="${esc(s.id)}" data-depth="${s.depth}" fill="color-mix(in srgb, ${s.col} ${Math.max(16, 40 - s.depth * 8)}%, var(--um-panel))" fill-rule="evenodd" stroke="${s.col}" stroke-width="1.4"><title>${esc(`${s.label}: ${r2(s.val)}`)}</title></path>`
      : '').join('');
    return { under: `<g class="chart-sunburst-rings">${hub}${arcs}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const v = CH_P(n).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v > 0)) {
        out.push({ level: 'error', rule: 'sunburst-positive', path: `nodes[${i}].props.value`, ids: [n.id], message: `sunburst-positive: "${elName(n)}" value must be > 0` });
      }
    });
    return out;
  },
  rules: { 'sunburst-positive': 'sunburst sector values must be finite positive numbers' },
  word: chWordHook('Sector'),
  rows: chRowsHook(['value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a radial sunburst of ${chPlural(ids.length, 'sector')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${chWord('Sector', n)} ${elName(n)}: ${CH_P(n).value ?? 'group'}.`; })].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: CH_P4_interactFocus,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const sb = geo && geo.sunburst, cx = (sb && sb.cx) || 158, cy = (sb && sb.cy) || 152;
      if (reset) {
        CH_P4_resetChildren(svg, '.chart-sunburst-arc,.node[data-id]');
        return;
      }
      const arcs = [...svg.querySelectorAll('.chart-sunburst-arc')];
      const maxD = Math.max(1, maxOf(arcs.map(a => Number(a.getAttribute('data-depth')) || 0), 1));
      arcs.forEach(el => {
        const d = Number(el.getAttribute('data-depth')) || 0;
        const f = chM_clamp01((u - (d / (maxD + 1)) * 0.55) / 0.4);
        chM_sty(el, 'opacity', String(r2(0.15 + 0.85 * f)));
        chM_sty(el, 'transformOrigin', `${r2(cx)}px ${r2(cy)}px`);
        chM_sty(el, 'transform', `scale(${r2(0.35 + 0.65 * f)})`);
      });
      const nodes = (geo && geo.nodes) || [], byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const d = n ? (n.depth || 0) : 0;
        const f = chM_clamp01((u - (d / (maxD + 1)) * 0.55) / 0.4);
        chM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const I = chIdx(model);
      const v = CH_ARR(model && model.views).find(x => x && x.id === viewId) || CH_ARR(model && model.views)[0];
      const ids = CH_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const idSet = new Set(ids);
      const roots = ids.filter(id => !I.at.get(id).parent || !idSet.has(I.at.get(id).parent));
      const leaves = ids.filter(id => !roots.includes(id));
      const steps = [
        ...(roots.length ? [{ focus: roots, select: roots[0], title: 'Inner Core Ring', caption: `${chPlural(roots.length, 'top-level sector')} anchor the inner ring.` }] : []),
        ...(leaves.length ? [{ focus: leaves, select: leaves[0], title: 'Outer Hierarchy Rings', caption: `${chPlural(leaves.length, 'nested sector')} radiate outward.` }] : []),
      ];
      return { id: `${(v && v.id) || 'sunburst'}-rings`, title: `${labelOr(v && v.title, 'Sunburst')} — Hierarchical Shares`, steps };
    },
  },
  edits: CH_P4_edits('chart.Sector', { value: 20 }),
});

/* ============================================================================
   28. chart.chord — Circular Chord Flow Diagram
   ============================================================================ */
function CH_P4_chordGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const shownSet = new Set(shown);
  const flows = chEdgeList(model, view, I).filter(e => CH_OBJ(e) && shownSet.has(e.from) && shownSet.has(e.to));
  const totals = new Map(shown.map(id => [id, 0]));
  flows.forEach(e => {
    const v = Math.max(0.1, CH_P4_NUM(CH_P(e).value, 10));
    totals.set(e.from, (totals.get(e.from) || 0) + v);
    if (e.to !== e.from) totals.set(e.to, (totals.get(e.to) || 0) + v);
  });
  shown.forEach(id => { if (!totals.get(id)) totals.set(id, Math.max(1, CH_P4_NUM(CH_P(I.at.get(id)).value, 10))); });
  const grand = Math.max(1e-6, CH_P4_SUM(Array.from(totals.values())));
  const down = view && view.direction === 'down';
  const cx = down ? 260 : 272, cy = down ? 230 : 186, rOut = 114, rIn = 96;
  const padAng = shown.length > 1 ? 0.06 : 0;
  const availAng = Math.PI * 2 - padAng * shown.length;
  let ang = -Math.PI / 2;
  const arcs = [], arcById = new Map(), leftItems = [], rightItems = [];
  shown.forEach((id, i) => {
    const n = I.at.get(id), tot = totals.get(id) || 1;
    const span = Math.max(0.08, (tot / grand) * availAng);
    const a0 = ang, a1 = ang + span;
    ang = a1 + padAng;
    const col = chColor(i), midA = (a0 + a1) / 2;
    const d = TYPED_SHAPES.arcSlice(cx, cy, rIn, rOut, a0, a1);
    const item = { id, label: elName(n), type: n.type, col, a0, a1, midA, curA: a0, tot, d };
    arcs.push(item);
    arcById.set(id, item);
    const py = cy + Math.sin(midA) * (rOut + 24) - 16;
    const target = Math.cos(midA) >= 0 ? rightItems : leftItems;
    target.push({ id, i, y: r2(py), h: 32, item });
  });
  CH_P4_deoverlapY(leftItems, 20);
  CH_P4_deoverlapY(rightItems, 20);
  const cardW = 128, cardH = 32;
  const nodes = [];
  const placeSide = (list, xPos) => {
    list.forEach((it, idx) => {
      const { id, item, y } = it;
      nodes.push({
        id, label: item.label, type: item.type || 'chart.Entity', k: 'backend', shape: 'chart-p4-slice',
        colorVar: item.col, display: item.label, subLabel: `Flow ${r2(item.tot)}`,
        x: r2(xPos), y: r2(y), w: cardW, h: cardH, col: xPos < cx ? 0 : 1, row: idx,
        aria: `${chWord('Entity', { type: item.type })} ${item.label}: flow ${r2(item.tot)}`,
      });
    });
  };
  placeSide(leftItems, 12);
  placeSide(rightItems, cx + rOut + 18);
  CH_P4_applyPins(nodes, pos, cardW + 16, cardH + 10);

  const ribbons = flows.map(e => {
    const s = arcById.get(e.from), t = arcById.get(e.to);
    const v = Math.max(0.1, CH_P4_NUM(CH_P(e).value, 10));
    const sa0 = s.curA, sa1 = Math.min(s.a1, sa0 + (v / s.tot) * (s.a1 - s.a0));
    s.curA = sa1;
    const ta0 = t.curA, ta1 = Math.min(t.a1, ta0 + (v / t.tot) * (t.a1 - t.a0));
    if (t !== s) t.curA = ta1;
    const pt = (r, a) => [r2(cx + r * Math.cos(a)), r2(cy + r * Math.sin(a))];
    const [sx0, sy0] = pt(rIn, sa0), [sx1, sy1] = pt(rIn, sa1);
    const [tx0, ty0] = pt(rIn, ta0), [tx1, ty1] = pt(rIn, ta1);
    const d = `M${sx0} ${sy0}A${rIn} ${rIn} 0 0 1 ${sx1} ${sy1}Q${cx} ${cy} ${tx0} ${ty0}A${rIn} ${rIn} 0 0 1 ${tx1} ${ty1}Q${cx} ${cy} ${sx0} ${sy0}Z`;
    const sm = (sa0 + sa1) / 2, tm = (ta0 + ta1) / 2;
    const [mx0, my0] = pt(rIn, sm), [mx1, my1] = pt(rIn, tm);
    const pD = `M${mx0} ${my0}Q${cx} ${cy} ${mx1} ${my1}`;
    return { from: e.from, to: e.to, d, pD, col: s.col, val: v, label: `${s.label} → ${t.label}: ${r2(v)}` };
  });
  const bounds = CH_P4_expandBounds({ x: 0, y: 0, w: cx + rOut + cardW + 46, h: Math.max(360, cy + rOut + 36) }, nodes, 20);
  const legend = [chLeg('<path d="M4 13C10 3 18 3 24 13" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.3"/>', 'Chord ribbon', 'Bilateral flow proportional to edge value')];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, chord: { cx, cy, rIn, rOut, arcs, ribbons } }, chGridVal(model, view));
}
CH_P4_chordGeo.rank = false;

registerDiagramType('chart.chord', {
  title: 'circular chord flow diagram',
  pack: CH_P4_PACK,
  untyped: 'Entity',
  untypedLine: null,
  elements: [{ type: 'chart.Entity', label: 'Entity' }],
  lines: [{ type: 'chart.Chord', label: 'Chord Flow', props: { value: 10 } }],
  props: {
    'chart.Entity': [{ key: 'value', label: 'Fallback Weight', kind: 'number' }],
    'chart.Chord': [{ key: 'value', label: 'Flow Value', kind: 'number' }],
  },
  layout: Object.assign(CH_P4_chordGeo, { pins: false }), // pins: false: an entity's arc is in the view's nodeIds order and its card beside its arc; a pin, read against the host's ranking, reordered the arcs and moved the cards off them (a drag is put back)
  draw(g) {
    if (!g.chord) return { under: '', over: '' };
    const { cx, cy, rOut, arcs, ribbons } = g.chord;
    const leaders = g.nodes.map(n => {
      const a = arcs.find(x => x.id === n.id);
      if (!a) return '';
      const x1 = r2(cx + Math.cos(a.midA) * rOut), y1 = r2(cy + Math.sin(a.midA) * rOut);
      const x2 = n.x < cx ? r2(n.x + n.w) : r2(n.x), y2 = r2(n.y + n.h / 2);
      return `<path d="M${x1} ${y1}L${x2} ${y2}" data-for="${esc(n.id)}" stroke="${a.col}" stroke-width="1" stroke-dasharray="2 2" opacity="0.5"/>`;
    }).join('');
    const ribSvg = ribbons.map(r => `<path d="${r.d}" class="chart-chord-ribbon" data-for="${esc(r.from)}" data-to="${esc(r.to)}" data-pd="${esc(r.pD)}" fill="color-mix(in srgb, ${r.col} 30%, transparent)" stroke="${r.col}" stroke-width="1"><title>${esc(r.label)}</title></path>`).join('');
    const arcSvg = arcs.map(a => `<path d="${a.d}" class="chart-chord-arc" data-for="${esc(a.id)}" fill="color-mix(in srgb, ${a.col} 42%, var(--um-panel))" fill-rule="evenodd" stroke="${a.col}" stroke-width="1.6"><title>${esc(`${a.label}: ${r2(a.tot)}`)}</title></path>`).join('');
    return { under: `<g class="chart-chord-diagram">${leaders}${ribSvg}${arcSvg}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = chIdx(model), shown = new Set(CH_ARR(view && view.nodeIds));
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const v = CH_P(e).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v > 0)) {
        out.push({ level: 'error', rule: 'chord-value', path: `edges[${i}].props.value`, ids: [e.id], message: `chord-value: chord "${e.id}" value must be > 0` });
      }
    });
    return out;
  },
  rules: { 'chord-value': 'chord flow values must be finite positive numbers' },
  word: chWordHook('Entity'),
  rows: chRowsHook(['value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    const fs = chEdgeList(model, v, I).filter(e => CH_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: a chord flow diagram of ${chPlural(ids.length, 'entity')} and ${chPlural(fs.length, 'chord')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${chWord('Entity', n)} ${elName(n)}.`; }),
      ...fs.map(e => `${elName(I.at.get(e.from))} → ${elName(I.at.get(e.to))}: ${CH_P(e).value ?? 10}.`)].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: CH_P4_interactFocus,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      if (reset) {
        CH_P4_resetChildren(svg, '.chart-chord-arc,.chart-chord-ribbon,.node[data-id]');
        const layer = svg.querySelector('.chart-chord-particles');
        if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
        return;
      }
      const ribs = [...svg.querySelectorAll('.chart-chord-ribbon')];
      ribs.forEach((el, i) => {
        const f = chM_clamp01((u - (i / Math.max(1, ribs.length)) * 0.4) / 0.5);
        chM_sty(el, 'opacity', String(r2(0.15 + 0.85 * f)));
      });
      svg.querySelectorAll('.node[data-id]').forEach((el, i, arr) => {
        const f = chM_clamp01((u - (i / Math.max(1, arr.length)) * 0.4) / 0.5);
        chM_sty(el, 'opacity', String(r2(0.25 + 0.75 * f)));
      });
      const ch = geo && geo.chord;
      if (ch && ch.ribbons && ch.ribbons.length && svg.ownerDocument && typeof svg.ownerDocument.createElementNS === 'function') {
        const ns = 'http://www.w3.org/2000/svg';
        let layer = svg.querySelector('.chart-chord-particles');
        if (!layer) {
          layer = svg.ownerDocument.createElementNS(ns, 'g');
          layer.setAttribute('class', 'um-trip chart-chord-particles');
          layer.setAttribute('aria-hidden', 'true');
          svg.appendChild(layer);
        }
        while (layer.children.length < ch.ribbons.length) {
          const c = svg.ownerDocument.createElementNS(ns, 'circle');
          c.setAttribute('r', '2.8');
          c.setAttribute('fill', 'var(--um-accent)');
          layer.appendChild(c);
        }
        ch.ribbons.forEach((rb, i) => {
          const c = layer.children[i];
          const phase = ((u * 1.3 - (i % 3) * 0.12) % 1 + 1) % 1;
          const m = /M([\d.-]+) ([\d.-]+)Q([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)/.exec(rb.pD || '');
          if (m) {
            const x0 = +m[1], y0 = +m[2], qx = +m[3], qy = +m[4], x1 = +m[5], y1 = +m[6], k = 1 - phase;
            c.setAttribute('cx', String(r2(k * k * x0 + 2 * k * phase * qx + phase * phase * x1)));
            c.setAttribute('cy', String(r2(k * k * y0 + 2 * k * phase * qy + phase * phase * y1)));
          }
          chM_sty(c, 'opacity', String(r2(Math.sin(phase * Math.PI) * 0.85 + 0.15)));
        });
      }
    },
    story(model, viewId) {
      const I = chIdx(model);
      const v = CH_ARR(model && model.views).find(x => x && x.id === viewId) || CH_ARR(model && model.views)[0];
      const ids = CH_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      const fs = chEdgeList(model, v, I).filter(e => CH_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
      if (!ids.length) return null;
      const top = fs.slice().sort((a, b) => CH_P4_NUM(CH_P(b).value, 0) - CH_P4_NUM(CH_P(a).value, 0))[0];
      const steps = top
        ? [
          { focus: [top.from, top.to], select: top.from, title: 'Primary Bilateral Flow', caption: `${elName(I.at.get(top.from))} → ${elName(I.at.get(top.to))} carries the largest flow (${CH_P(top).value ?? 10}).` },
          { focus: ids, title: 'Full Exchange Ring', caption: `${chPlural(fs.length, 'chord ribbon')} link ${chPlural(ids.length, 'entity')}.` },
        ]
        : [{ focus: ids, select: ids[0], title: 'Entity Ring', caption: `${chPlural(ids.length, 'entity')} arranged radially.` }];
      return { id: `${(v && v.id) || 'chord'}-flows`, title: `${labelOr(v && v.title, 'Chord')} — Bilateral Flows`, steps };
    },
  },
  edits: CH_P4_edits('chart.Entity', { value: 20 }, 'chart.Chord'),
});

/* ============================================================================
   29. chart.bullet — Stephen Few Bullet KPI Gauge
   ============================================================================ */
function CH_P4_bulletGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const vert = view && view.direction === 'down';
  const items = shown.map(id => {
    const n = I.at.get(id), p = CH_P(n);
    const actual = Math.max(0, CH_P4_NUM(p.actual ?? p.value, 65));
    const target = Math.max(0, CH_P4_NUM(p.target, 80));
    const prev = p.prev != null ? Math.max(0, CH_P4_NUM(p.prev, actual * 0.75)) : null;
    const rawR = Array.isArray(p.ranges) && p.ranges.length >= 3 ? p.ranges.map(v => Math.max(0, Number(v) || 0)) : [50, 80, 100];
    const max = Math.max(1, actual, target, maxOf(rawR, 100), CH_P4_NUM(p.max, 0));
    return { id, n, bullet: { actual, target, prev, ranges: [rawR[0], Math.max(rawR[0], rawR[1]), Math.max(rawR[1], rawR[2])], max } };
  });
  const padL = 24, padT = 24, rowW = 420, rowH = 52, gap = 12, colW = 92, colH = 210;
  const nodes = items.map((it, i) => {
    const col = chColor(i);
    const x = vert ? padL + i * (colW + gap) : padL;
    const y = vert ? padT : padT + i * (rowH + gap);
    const w = vert ? colW : rowW, h = vert ? colH : rowH;
    return {
      id: it.id, label: elName(it.n), type: it.n.type || 'chart.Metric', k: 'backend', shape: 'chart-p4-bullet',
      colorVar: col, vert, bullet: it.bullet,
      x: r2(x), y: r2(y), w: r2(w), h: r2(h), col: vert ? i : 0, row: vert ? 0 : i,
      aria: `${chWord('Metric', it.n)} ${elName(it.n)}: actual ${r2(it.bullet.actual)} vs target ${r2(it.bullet.target)}`,
    };
  });
  CH_P4_applyPins(nodes, pos, vert ? colW + gap : rowW + 20, vert ? colH + 20 : rowH + gap);
  const bounds = CH_P4_expandBounds({ x: 0, y: 0, w: vert ? Math.max(320, padL + items.length * (colW + gap) + 24) : padL + rowW + 24, h: vert ? padT + colH + 28 : Math.max(180, padT + items.length * (rowH + gap) + 24) }, nodes, 24);
  const legend = [
    chLeg('<rect x="2" y="3" width="24" height="10" rx="2" fill="color-mix(in srgb, var(--um-text) 14%, var(--um-panel))" stroke="var(--um-border)"/><rect x="2" y="6" width="16" height="4" fill="var(--um-cyan)"/><line x1="20" y1="2" x2="20" y2="14" stroke="var(--um-text)" stroke-width="2.2"/>', 'Actual vs Target', 'Qualitative bands, performance bar, target tick'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, bulletChart: { vert } }, chGridVal(model, view));
}
CH_P4_bulletGeo.rank = false;

registerDiagramType('chart.bullet', {
  title: 'Stephen Few bullet KPI gauge',
  pack: CH_P4_PACK,
  untyped: 'Metric',
  untypedLine: null,
  elements: [{ type: 'chart.Metric', label: 'Bullet Metric' }],
  lines: [],
  props: {
    'chart.Metric': [
      { key: 'actual', label: 'Actual', kind: 'number' },
      { key: 'target', label: 'Target', kind: 'number' },
      { key: 'prev', label: 'Prior Baseline', kind: 'number' },
      { key: 'ranges', label: 'Qualitative Bands [poor, sat, good]', kind: 'list' },
    ],
  },
  layout: CH_P4_bulletGeo,
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n);
      for (const [k, val] of [['actual', p.actual ?? p.value], ['target', p.target]]) {
        if (val != null && !(typeof val === 'number' && Number.isFinite(val) && val >= 0)) {
          out.push({ level: 'error', rule: 'bullet-ranges', path: `nodes[${i}].props.${k}`, ids: [n.id], message: `bullet-ranges: "${elName(n)}" ${k} must be >= 0` });
        }
      }
    });
    return out;
  },
  rules: { 'bullet-ranges': 'bullet bands and values must be finite non-negative numbers' },
  word: chWordHook('Metric'),
  rows: chRowsHook(['actual', 'target', 'prev', 'ranges']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Stephen Few bullet KPI chart of ${chPlural(ids.length, 'metric')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH_P(n); return `${chWord('Metric', n)} ${elName(n)}: actual ${p.actual ?? p.value ?? 65} vs target ${p.target ?? 80}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    controls: ['compare'],
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: CH_P4_interactFocus,
    simulate(svg, geo, opts) {
      if (!svg) return;
      CH_P4_resetChildren(svg, '.node[data-id],.chart-bullet-actual');
      const before = Boolean(opts && opts.mode === 'before' && opts.active !== false);
      if (!before) return;
      const vertHint = Boolean(geo && geo.bulletChart && geo.bulletChart.vert);
      svg.querySelectorAll('.chart-bullet-actual').forEach(bar => {
        const aLen = Number(bar.getAttribute('data-actual-len')) || 1;
        const pLen = Number(bar.getAttribute('data-prev-len')) || aLen * 0.7;
        const ratio = CH_P4_CLAMP(pLen / Math.max(1e-6, aLen), 0.1, 1.5);
        const vert = vertHint || (bar.hasAttribute('data-ty') && !bar.hasAttribute('data-tx'));
        if (vert) {
          const ty = Number(bar.getAttribute('data-ty')) || 0;
          chM_sty(bar, 'transformOrigin', `0px ${r2(ty)}px`);
          chM_sty(bar, 'transform', `scaleY(${r2(ratio)})`);
        } else {
          const tx = Number(bar.getAttribute('data-tx')) || 0;
          chM_sty(bar, 'transformOrigin', `${r2(tx)}px 0px`);
          chM_sty(bar, 'transform', `scaleX(${r2(ratio)})`);
        }
        chM_sty(bar, 'opacity', '0.78');
      });
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      const vert = Boolean(geo && geo.bulletChart && geo.bulletChart.vert);
      if (reset) {
        CH_P4_resetChildren(svg, '.node[data-id],.chart-bullet-actual');
        return;
      }
      svg.querySelectorAll('.chart-bullet-actual').forEach((bar, i, arr) => {
        const f = chM_clamp01((u - (i / Math.max(1, arr.length)) * 0.45) / 0.5);
        if (vert) {
          const ty = Number(bar.getAttribute('data-ty')) || 0;
          chM_sty(bar, 'transformOrigin', `0px ${r2(ty)}px`);
          chM_sty(bar, 'transform', `scaleY(${r2(0.08 + 0.92 * f)})`);
        } else {
          const tx = Number(bar.getAttribute('data-tx')) || 0;
          chM_sty(bar, 'transformOrigin', `${r2(tx)}px 0px`);
          chM_sty(bar, 'transform', `scaleX(${r2(0.08 + 0.92 * f)})`);
        }
      });
      svg.querySelectorAll('.node[data-id]').forEach((el, i, arr) => {
        const f = chM_clamp01((u - (i / Math.max(1, arr.length)) * 0.45) / 0.5);
        chM_sty(el, 'opacity', String(r2(0.25 + 0.75 * f)));
      });
    },
    story(model, viewId) {
      const I = chIdx(model);
      const v = CH_ARR(model && model.views).find(x => x && x.id === viewId) || CH_ARR(model && model.views)[0];
      const ids = CH_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const met = ids.filter(id => { const p = CH_P(I.at.get(id)); return CH_P4_NUM(p.actual ?? p.value, 65) >= CH_P4_NUM(p.target, 80); });
      const gap = ids.filter(id => !met.includes(id));
      const steps = [
        ...(met.length ? [{ focus: met, select: met[0], title: 'On/Above Target', caption: `${chPlural(met.length, 'KPI')} hit or exceed target thresholds.` }] : []),
        ...(gap.length ? [{ focus: gap, select: gap[0], title: 'Below Target', caption: `${chPlural(gap.length, 'KPI')} remain below target.` }] : []),
      ];
      return { id: `${(v && v.id) || 'bullet'}-kpi`, title: `${labelOr(v && v.title, 'Bullet')} — KPI Targets`, steps };
    },
  },
  edits: CH_P4_edits('chart.Metric', { actual: 72, target: 85, ranges: [50, 80, 100] }),
});

/* ============================================================================
   30. chart.slope — Two-Point Slope Graph
   ============================================================================ */
function CH_P4_slopeGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const down = view && view.direction === 'down';
  const vp = CH_P(view);
  const leftLbl = String(vp.leftLabel || 'Before'), rightLbl = String(vp.rightLabel || 'After');
  const items = shown.map((id, i) => {
    const n = I.at.get(id), p = CH_P(n);
    const before = CH_P4_NUM(p.before ?? p.start, 40 + i * 10);
    const after = CH_P4_NUM(p.after ?? p.end ?? p.value, 55 + i * 8);
    return { id, n, before, after, delta: after - before };
  });
  const allV = items.flatMap(it => [it.before, it.after]);
  const vMin = allV.length ? Math.min(0, minOf(allV, 0)) : 0, vMax = allV.length ? Math.max(10, maxOf(allV, 10)) : 100;
  const span = vMax - vMin || 1;
  const ax1 = 136, ax2 = 340, padT = 36, plotH = 210;
  const yOf = v => padT + plotH - ((v - vMin) / span) * plotH;
  const xOf = v => 56 + ((v - vMin) / span) * 320;
  const rightAnchors = items.map((it, i) => ({
    id: it.id, i, y: down ? r2(padT + plotH * 0.72) : r2(yOf(it.after) - 13), h: 26,
    x: down ? r2(xOf(it.after) - 65) : ax2 + 12, it,
  }));
  if (!down) CH_P4_deoverlapY(rightAnchors, padT - 4);
  const slopes = [], nodes = [];
  rightAnchors.forEach((ra, rankIdx) => {
    const { it } = ra;
    const pol = it.delta > 0 ? 'up' : it.delta < 0 ? 'down' : 'flat';
    const col = pol === 'up' ? 'var(--um-green)' : pol === 'down' ? 'var(--um-rose)' : chColor(ra.i);
    const p1 = down ? [r2(xOf(it.before)), padT + 20] : [ax1, r2(yOf(it.before))];
    const p2 = down ? [r2(xOf(it.after)), padT + plotH - 36] : [ax2, r2(yOf(it.after))];
    slopes.push({ id: it.id, p1, p2, col, before: it.before, after: it.after, label: elName(it.n) });
    const nx = down ? 18 + ra.i * 156 : ra.x;
    const ny = down ? padT + plotH - 20 : ra.y;
    nodes.push({
      id: it.id, label: elName(it.n), type: it.n.type || 'chart.Slope', k: 'backend', shape: 'chart-p4-slope-pt',
      colorVar: col, display: elName(it.n), badgeText: `${it.delta > 0 ? '+' : ''}${r2(it.delta)}`, polarity: pol,
      x: r2(nx), y: r2(ny), w: 146, h: 26, col: down ? ra.i : 0, row: down ? 0 : rankIdx,
      aria: `${chWord('Slope', it.n)} ${elName(it.n)}: ${r2(it.before)} to ${r2(it.after)}`,
    });
  });
  CH_P4_applyPins(nodes, pos, 158, 34);
  const bounds = CH_P4_expandBounds({ x: 0, y: 0, w: down ? Math.max(440, 24 + items.length * 156) : 510, h: padT + plotH + 40 }, nodes, 20);
  const legend = [
    chLeg('<line x1="3" y1="12" x2="25" y2="4" stroke="var(--um-green)" stroke-width="2"/><circle cx="3" cy="12" r="2.2" fill="var(--um-green)"/><circle cx="25" cy="4" r="2.2" fill="var(--um-green)"/>', 'Increase', 'Positive shift left-to-right'),
    chLeg('<line x1="3" y1="4" x2="25" y2="12" stroke="var(--um-rose)" stroke-width="2"/><circle cx="3" cy="4" r="2.2" fill="var(--um-rose)"/><circle cx="25" cy="12" r="2.2" fill="var(--um-rose)"/>', 'Decrease', 'Negative shift left-to-right'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, slope: { down, ax1, ax2, padT, plotH, leftLbl, rightLbl, slopes } }, chGridVal(model, view));
}
CH_P4_slopeGeo.rank = false;

registerDiagramType('chart.slope', {
  title: 'two-point slope graph',
  pack: CH_P4_PACK,
  untyped: 'Slope',
  untypedLine: null,
  elements: [{ type: 'chart.Slope', label: 'Slope Series' }],
  lines: [],
  props: {
    'chart.Slope': [{ key: 'before', label: 'Before', kind: 'number' }, { key: 'after', label: 'After', kind: 'number' }],
  },
  layout: CH_P4_slopeGeo,
  draw(g) {
    if (!g.slope) return { under: '', over: '' };
    const { down, ax1, ax2, padT, plotH, leftLbl, rightLbl, slopes } = g.slope;
    const axes = down
      ? `<path d="M40 ${padT + 20}H420M40 ${padT + plotH - 36}H420" stroke="var(--um-border-2)" stroke-width="1.3"/>`
        + `<text x="20" y="${padT + 24}" fill="var(--um-muted)" style="font:700 10px var(--um-sans, sans-serif)">${esc(leftLbl)}</text>`
        + `<text x="20" y="${padT + plotH - 32}" fill="var(--um-muted)" style="font:700 10px var(--um-sans, sans-serif)">${esc(rightLbl)}</text>`
      : `<path d="M${ax1} ${padT}V${padT + plotH}M${ax2} ${padT}V${padT + plotH}" stroke="var(--um-border-2)" stroke-width="1.3"/>`
        + `<text x="${ax1}" y="${padT - 10}" text-anchor="middle" fill="var(--um-muted)" style="font:700 10.5px var(--um-sans, sans-serif)">${esc(leftLbl)}</text>`
        + `<text x="${ax2}" y="${padT - 10}" text-anchor="middle" fill="var(--um-muted)" style="font:700 10.5px var(--um-sans, sans-serif)">${esc(rightLbl)}</text>`;
    const lines = slopes.map(s => `<path d="M${s.p1[0]} ${s.p1[1]}L${s.p2[0]} ${s.p2[1]}" class="chart-slope-line" data-for="${esc(s.id)}" fill="none" stroke="${s.col}" stroke-width="2.2" stroke-linecap="round"/>`
      + `<circle cx="${s.p1[0]}" cy="${s.p1[1]}" r="4" class="chart-slope-dot" data-for="${esc(s.id)}" fill="var(--um-stage-bg)" stroke="${s.col}" stroke-width="1.8"/>`
      + `<circle cx="${s.p2[0]}" cy="${s.p2[1]}" r="4" class="chart-slope-dot" data-for="${esc(s.id)}" fill="${s.col}" stroke="var(--um-stage-bg)" stroke-width="1.2"/>`
      + (down ? '' : `<text x="${s.p1[0] - 8}" y="${r2(s.p1[1] + 3.5)}" text-anchor="end" fill="var(--um-text)" style="font:500 9.5px var(--um-sans, sans-serif)">${esc(fit(`${s.label} (${r2(s.before)})`, 9.5, 118))}</text>`)).join('');
    return { under: `<g class="chart-slope-graph">${axes}${lines}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n);
      for (const [k, val] of [['before', p.before ?? p.start], ['after', p.after ?? p.end]]) {
        if (val != null && !(typeof val === 'number' && Number.isFinite(val))) {
          out.push({ level: 'error', rule: 'slope-numeric', path: `nodes[${i}].props.${k}`, ids: [n.id], message: `slope-numeric: "${elName(n)}" ${k} must be finite` });
        }
      }
    });
    return out;
  },
  rules: { 'slope-numeric': 'slope start and end values must be finite numbers' },
  word: chWordHook('Slope'),
  rows: chRowsHook(['before', 'after']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a two-point slope graph of ${chPlural(ids.length, 'series')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH_P(n); return `${chWord('Slope', n)} ${elName(n)}: ${p.before ?? p.start ?? 40} → ${p.after ?? p.end ?? 55}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    controls: ['compare'],
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: CH_P4_interactFocus,
    simulate(svg, _geo, opts) {
      if (!svg) return;
      CH_P4_resetChildren(svg, '.chart-slope-line,.chart-slope-dot,.node[data-id]');
      const before = Boolean(opts && opts.mode === 'before' && opts.active !== false);
      if (!before) return;
      svg.querySelectorAll('.chart-slope-line').forEach(p => {
        chM_sty(p, 'strokeDasharray', '4 4');
        chM_sty(p, 'opacity', '0.45');
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => chM_sty(el, 'opacity', '0.45'));
    },
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      if (reset) {
        CH_P4_resetChildren(svg, '.chart-slope-line,.chart-slope-dot,.node[data-id]');
        return;
      }
      svg.querySelectorAll('.chart-slope-line').forEach(p => {
        const len = typeof /** @type {any} */ (p).getTotalLength === 'function' ? (/** @type {any} */ (p).getTotalLength() || 1) : 1;
        chM_sty(p, 'strokeDasharray', String(r2(len)));
        chM_sty(p, 'strokeDashoffset', String(r2(len * (1 - u))));
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => chM_sty(el, 'opacity', String(r2(chM_clamp01((u - 0.3) / 0.6)))));
    },
    story(model, viewId) {
      const I = chIdx(model);
      const v = CH_ARR(model && model.views).find(x => x && x.id === viewId) || CH_ARR(model && model.views)[0];
      const ids = CH_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const gainers = ids.filter(id => { const p = CH_P(I.at.get(id)); return CH_P4_NUM(p.after ?? p.end, 55) >= CH_P4_NUM(p.before ?? p.start, 40); });
      const decliners = ids.filter(id => !gainers.includes(id));
      const steps = [
        ...(gainers.length ? [{ focus: gainers, select: gainers[0], title: 'Upward Slopes', caption: `${chPlural(gainers.length, 'series')} gained between periods.` }] : []),
        ...(decliners.length ? [{ focus: decliners, select: decliners[0], title: 'Downward Slopes', caption: `${chPlural(decliners.length, 'series')} declined between periods.` }] : []),
      ];
      return { id: `${(v && v.id) || 'slope'}-change`, title: `${labelOr(v && v.title, 'Slope')} — Period Change`, steps };
    },
  },
  edits: CH_P4_edits('chart.Slope', { before: 40, after: 65 }),
});

/* ============================================================================
   31. chart.bump — Multi-Period Rank Bump Chart
   ============================================================================ */
function CH_P4_bumpGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const down = view && view.direction === 'down';
  const vp = CH_P(view);
  const periods = Array.isArray(vp.periods) && vp.periods.length ? vp.periods.map(String) : ['P1', 'P2', 'P3', 'P4'];
  const series = shown.map((id, i) => {
    const n = I.at.get(id), p = CH_P(n);
    const ranks = Array.isArray(p.ranks) && p.ranks.length
      ? p.ranks.map(v => Math.round(safeNum(Number(v) || (i + 1), i + 1, 1, 100)))
      : periods.map((pk, pi) => (CH_OBJ(p.ranks) && p.ranks[pk] != null ? Math.round(safeNum(Number(p.ranks[pk]) || (i + 1), i + 1, 1, 100)) : ((i + pi) % Math.max(1, shown.length)) + 1));
    return { id, n, ranks, col: chColor(i) };
  });
  const nPeriods = Math.max(2, maxOf(series.map(s => s.ranks.length), 2));
  const pLabels = Array.from({ length: nPeriods }, (_, i) => periods[i] || `P${i + 1}`);
  const maxRank = Math.max(1, maxOf(series.flatMap(s => s.ranks), 1));
  const padL = 48, padT = 40, colStep = 86, rowStep = 44;
  const xAt = pi => (down ? padL + (pi * rowStep) : padL + pi * colStep);
  const yAt = rk => (down ? padT + (rk - 1) * colStep : padT + (rk - 1) * rowStep);
  const ribbons = [], nodes = [];
  const endAnchors = series.map((s, i) => {
    const pts = s.ranks.map((rk, pi) => (down ? [r2(padL + (rk - 1) * 64), r2(padT + pi * 54)] : [r2(xAt(pi)), r2(yAt(rk))]));
    let d = '';
    for (let k = 0; k < pts.length; k++) {
      if (k === 0) d = `M${pts[0][0]} ${pts[0][1]}`;
      else {
        const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
        if (down) { const my = r2((y0 + y1) / 2); d += `C${x0} ${my} ${x1} ${my} ${x1} ${y1}`; }
        else { const mx = r2((x0 + x1) / 2); d += `C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`; }
      }
    }
    ribbons.push({ id: s.id, d, pts, ranks: s.ranks, col: s.col, label: elName(s.n) });
    const last = pts[pts.length - 1] || [padL, padT];
    return { s, i, x: down ? r2(padL + i * 116) : r2(last[0] + 16), y: down ? r2(padT + nPeriods * 54 + 12) : r2(last[1] - 13), h: 26 };
  });
  if (!down) CH_P4_deoverlapY(endAnchors, padT - 12);
  endAnchors.forEach((ea, idx) => {
    const { s } = ea, lastR = s.ranks[s.ranks.length - 1] ?? 1, firstR = s.ranks[0] ?? 1;
    const pol = lastR < firstR ? 'up' : lastR > firstR ? 'down' : 'flat';
    nodes.push({
      id: s.id, label: elName(s.n), type: s.n.type || 'chart.Series', k: 'backend', shape: 'chart-p4-slope-pt',
      colorVar: s.col, display: elName(s.n), badgeText: `#${lastR}`, polarity: pol,
      x: ea.x, y: ea.y, w: down ? 108 : 138, h: 26, col: down ? idx : nPeriods - 1, row: down ? 0 : idx,
      aria: `${chWord('Series', s.n)} ${elName(s.n)}: rank #${firstR} to #${lastR}`,
    });
  });
  CH_P4_applyPins(nodes, pos, 148, 34);
  const bounds = CH_P4_expandBounds({ x: 0, y: 0, w: down ? Math.max(400, padL + maxRank * 68) : padL + (nPeriods - 1) * colStep + 178, h: down ? padT + nPeriods * 54 + 54 : padT + maxRank * rowStep + 24 }, nodes, 20);
  const legend = [chLeg('<path d="M2 12C10 12 18 4 26 4" fill="none" stroke="var(--um-cyan)" stroke-width="2.2"/><circle cx="2" cy="12" r="2.2" fill="var(--um-cyan)"/><circle cx="26" cy="4" r="2.2" fill="var(--um-cyan)"/>', 'Rank trajectory', 'Smooth S-curves across periods (#1 at top)')];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, bump: { down, padL, padT, colStep, rowStep, pLabels, ribbons } }, chGridVal(model, view));
}
CH_P4_bumpGeo.rank = false;

registerDiagramType('chart.bump', {
  title: 'multi-period rank bump chart',
  pack: CH_P4_PACK,
  untyped: 'Series',
  untypedLine: null,
  elements: [{ type: 'chart.Series', label: 'Ranked Series' }, { type: 'chart.Point', label: 'Rank Point' }],
  lines: [],
  props: {
    'chart.Series': [{ key: 'ranks', label: 'Ranks [r1, r2, ...]', kind: 'list' }],
  },
  layout: CH_P4_bumpGeo,
  draw(g) {
    if (!g.bump) return { under: '', over: '' };
    const { down, padL, padT, colStep, pLabels, ribbons } = g.bump;
    const cols = pLabels.map((lbl, pi) => down
      ? `<text x="16" y="${r2(padT + pi * 54 + 4)}" fill="var(--um-muted)" style="font:700 10px var(--um-sans, sans-serif)">${esc(lbl)}</text>`
      : `<line x1="${r2(padL + pi * colStep)}" y1="${padT - 8}" x2="${r2(padL + pi * colStep)}" y2="${r2(g.bounds.h - 24)}" stroke="var(--um-border)" stroke-width="0.9" stroke-dasharray="3 3"/>`
        + `<text x="${r2(padL + pi * colStep)}" y="${padT - 16}" text-anchor="middle" fill="var(--um-muted)" style="font:700 10px var(--um-sans, sans-serif)">${esc(lbl)}</text>`).join('');
    const paths = ribbons.map(r => `<path d="${r.d}" class="chart-bump-ribbon" data-for="${esc(r.id)}" fill="none" stroke="${r.col}" stroke-width="3" stroke-linecap="round" opacity="0.82"/>`).join('');
    const dots = ribbons.flatMap(r => r.pts.map(([px, py], pi) => `<g class="chart-bump-pt" data-for="${esc(r.id)}" data-period="${pi}"><circle cx="${px}" cy="${py}" r="8" fill="var(--um-stage-bg)" stroke="${r.col}" stroke-width="2"/><text x="${px}" y="${r2(py + 3.3)}" text-anchor="middle" fill="var(--um-text)" style="font:700 9px var(--um-mono, monospace)">${r.ranks[pi]}</text></g>`)).join('');
    return { under: `<g class="chart-bump-grid">${cols}${paths}</g>`, over: `<g class="chart-bump-dots">${dots}</g>` };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const rs = CH_P(n).ranks;
      // a rank typed in the panel is text (a list field's items are): read as the layout reads it, a number
      const rank = r => typeof r === 'string' && r.trim() !== '' ? Number(r) : r;
      if (Array.isArray(rs) && rs.some(r => !(typeof rank(r) === 'number' && Number.isFinite(rank(r)) && rank(r) >= 1))) {
        out.push({ level: 'error', rule: 'bump-rank', path: `nodes[${i}].props.ranks`, ids: [n.id], message: `bump-rank: "${elName(n)}" ranks must be >= 1` });
      }
    });
    return out;
  },
  rules: { 'bump-rank': 'bump chart ranks must be positive numbers >= 1' },
  word: chWordHook('Series'),
  rows: chRowsHook(['ranks']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a rank bump chart of ${chPlural(ids.length, 'series')}.`,
      ...ids.map(id => { const n = I.at.get(id), rs = CH_P(n).ranks; return `${chWord('Series', n)} ${elName(n)}: ${Array.isArray(rs) ? rs.join(' → ') : 'ranked'}.`; })].join('\n');
  },
  motion: {
    archetype: 'timeline-sweep',
    controls: ['compare'],
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: CH_P4_interactFocus,
    simulate(svg, _geo, opts) {
      if (!svg) return;
      CH_P4_resetChildren(svg, '.chart-bump-ribbon,.chart-bump-pt,.node[data-id]');
      const before = Boolean(opts && opts.mode === 'before' && opts.active !== false);
      if (!before) return;
      svg.querySelectorAll('.chart-bump-pt').forEach(el => {
        const pi = Number(el.getAttribute('data-period')) || 0;
        chM_sty(el, 'opacity', pi === 0 ? '1' : '0.25');
      });
      svg.querySelectorAll('.chart-bump-ribbon').forEach(el => chM_sty(el, 'opacity', '0.25'));
    },
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      if (reset) {
        CH_P4_resetChildren(svg, '.chart-bump-ribbon,.chart-bump-pt,.node[data-id]');
        return;
      }
      svg.querySelectorAll('.chart-bump-ribbon').forEach(p => {
        const len = typeof /** @type {any} */ (p).getTotalLength === 'function' ? (/** @type {any} */ (p).getTotalLength() || 1) : 1;
        chM_sty(p, 'strokeDasharray', String(r2(len)));
        chM_sty(p, 'strokeDashoffset', String(r2(len * (1 - u))));
      });
      const pts = [...svg.querySelectorAll('.chart-bump-pt')];
      const maxP = Math.max(1, maxOf(pts.map(pt => Number(pt.getAttribute('data-period')) || 0), 1));
      pts.forEach(pt => {
        const pi = Number(pt.getAttribute('data-period')) || 0;
        chM_sty(pt, 'opacity', String(r2(chM_clamp01((u - (pi / (maxP + 1)) * 0.7) / 0.25))));
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => chM_sty(el, 'opacity', String(r2(chM_clamp01((u - 0.5) / 0.45)))));
    },
    story(model, viewId) {
      const I = chIdx(model);
      const v = CH_ARR(model && model.views).find(x => x && x.id === viewId) || CH_ARR(model && model.views)[0];
      const ids = CH_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const winner = ids.slice().sort((a, b) => {
        const ra = CH_ARR(CH_P(I.at.get(a)).ranks), rb = CH_ARR(CH_P(I.at.get(b)).ranks);
        return (Number(ra[ra.length - 1]) || 99) - (Number(rb[rb.length - 1]) || 99);
      })[0];
      return {
        id: `${(v && v.id) || 'bump'}-ranks`,
        title: `${labelOr(v && v.title, 'Bump')} — Rank Shifts`,
        steps: [
          { focus: [winner], select: winner, title: 'Final #1 Leader', caption: `${elName(I.at.get(winner))} finishes on top across the trajectory.` },
          { focus: ids, title: 'All Trajectories', caption: `Rank crossovers across ${chPlural(ids.length, 'competing series')}.` },
        ],
      };
    },
  },
  edits: CH_P4_edits('chart.Series', { ranks: [1, 2, 1, 1] }),
});

/* ============================================================================
   32. chart.dumbbell — Dumbbell / Dot Range Comparison
   ============================================================================ */
function CH_P4_dumbbellGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const vert = view && view.direction === 'down';
  const items = shown.map(id => {
    const n = I.at.get(id), p = CH_P(n);
    const start = CH_P4_NUM(p.start ?? p.before, 35);
    const end = CH_P4_NUM(p.end ?? p.after ?? p.value, 72);
    return { id, n, start, end };
  });
  const allV = items.flatMap(it => [it.start, it.end]);
  const vMin = allV.length ? Math.min(0, minOf(allV, 0)) : 0, vMax = allV.length ? Math.max(100, maxOf(allV, 100)) : 100;
  const padL = 24, padT = 28, rowW = 420, rowH = 42, gap = 10, colW = 76, colH = 210;
  const nodes = items.map((it, i) => {
    const col = chColor(i);
    const x = vert ? padL + 32 + i * (colW + gap) : padL;
    const y = vert ? padT : padT + i * (rowH + gap);
    const w = vert ? colW : rowW, h = vert ? colH : rowH;
    const delta = it.end - it.start;
    return {
      id: it.id, label: elName(it.n), type: it.n.type || 'chart.Range', k: 'backend', shape: 'chart-p4-dumbbell',
      colorVar: col, vert, dumbbell: { start: it.start, end: it.end, min: vMin, max: vMax },
      x: r2(x), y: r2(y), w: r2(w), h: r2(h), col: vert ? i : 0, row: vert ? 0 : i,
      aria: `${chWord('Range', it.n)} ${elName(it.n)}: ${r2(it.start)} to ${r2(it.end)} (${delta >= 0 ? '+' : ''}${r2(delta)})`,
    };
  });
  CH_P4_applyPins(nodes, pos, vert ? colW + gap : rowW + 20, vert ? colH + 20 : rowH + gap);
  const bounds = CH_P4_expandBounds({ x: 0, y: 0, w: vert ? Math.max(320, padL + 32 + items.length * (colW + gap) + 24) : padL + rowW + 24, h: vert ? padT + colH + 28 : Math.max(180, padT + items.length * (rowH + gap) + 24) }, nodes, 24);
  const legend = [
    chLeg('<line x1="6" y1="8" x2="22" y2="8" stroke="var(--um-green)" stroke-width="3.2"/><circle cx="6" cy="8" r="3" fill="var(--um-stage-bg)" stroke="var(--um-muted)" stroke-width="1.6"/><circle cx="22" cy="8" r="3.5" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.6"/>', 'Range gap', 'Hollow baseline start to filled end dot'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, dumbbellChart: { vert, vMin, vMax, padL, padT, colH } }, chGridVal(model, view));
}
CH_P4_dumbbellGeo.rank = false;

registerDiagramType('chart.dumbbell', {
  title: 'dumbbell & dot range comparison',
  pack: CH_P4_PACK,
  untyped: 'Range',
  untypedLine: null,
  elements: [{ type: 'chart.Range', label: 'Dumbbell Range' }],
  lines: [],
  props: {
    'chart.Range': [{ key: 'start', label: 'Start / Baseline', kind: 'number' }, { key: 'end', label: 'End / Target', kind: 'number' }],
  },
  layout: CH_P4_dumbbellGeo,
  draw(g) {
    if (!g.dumbbellChart) return { under: '', over: '' };
    const { vert, vMin, vMax, padL, padT, colH } = g.dumbbellChart;
    if (vert) {
      const yTop = padT + 14, trackH = colH - 38;
      const guides = [0, 0.5, 1].map(f => {
        const gy = r2(yTop + trackH - f * trackH);
        return `<path d="M${padL + 24} ${gy}H${r2(g.bounds.w - 24)}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="3 3"/>`
          + `<text x="${padL + 18}" y="${r2(gy + 3)}" text-anchor="end" fill="var(--um-muted)" style="font:500 8.5px var(--um-mono, monospace)">${r2(vMin + f * (vMax - vMin))}</text>`;
      }).join('');
      return { under: `<g class="chart-dumbbell-axes">${guides}</g>`, over: '' };
    }
    const hdrW = Math.min(124, Math.max(72, 420 * 0.28));
    const tx = padL + hdrW + 8, trackW = 420 - hdrW - 56;
    const guides = [0, 0.25, 0.5, 0.75, 1].map(f => {
      const gx = r2(tx + f * trackW);
      return `<path d="M${gx} ${padT - 4}V${r2(g.bounds.h - 22)}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="3 3"/>`
        + `<text x="${gx}" y="${padT - 10}" text-anchor="middle" fill="var(--um-muted)" style="font:500 8.5px var(--um-mono, monospace)">${r2(vMin + f * (vMax - vMin))}</text>`;
    }).join('');
    return { under: `<g class="chart-dumbbell-axes">${guides}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n);
      for (const [k, val] of [['start', p.start ?? p.before], ['end', p.end ?? p.after]]) {
        if (val != null && !(typeof val === 'number' && Number.isFinite(val))) {
          out.push({ level: 'error', rule: 'dumbbell-numeric', path: `nodes[${i}].props.${k}`, ids: [n.id], message: `dumbbell-numeric: "${elName(n)}" ${k} must be finite` });
        }
      }
    });
    return out;
  },
  rules: { 'dumbbell-numeric': 'dumbbell start and end values must be finite numbers' },
  word: chWordHook('Range'),
  rows: chRowsHook(['start', 'end']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a dumbbell range chart of ${chPlural(ids.length, 'category')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH_P(n); return `${chWord('Range', n)} ${elName(n)}: ${p.start ?? p.before ?? 35} → ${p.end ?? p.after ?? 72}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    controls: ['compare'],
    enter(svg, _geo, opts) { return chM_enter(svg, opts, 420); },
    interact: CH_P4_interactFocus,
    simulate(svg, _geo, opts) {
      if (!svg) return;
      CH_P4_resetChildren(svg, '.node[data-id],.chart-db-bar,.chart-db-end');
      const before = Boolean(opts && opts.mode === 'before' && opts.active !== false);
      if (!before) return;
      svg.querySelectorAll('.chart-db-bar,.chart-db-end').forEach(el => {
        chM_sty(el, 'opacity', '0.25');
      });
    },
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = chM_clamp01(t), reset = u >= 0.999;
      if (reset) {
        CH_P4_resetChildren(svg, '.node[data-id],.chart-db-bar,.chart-db-end');
        return;
      }
      svg.querySelectorAll('.chart-db-bar').forEach((bar, i, arr) => {
        const f = chM_clamp01((u - (i / Math.max(1, arr.length)) * 0.45) / 0.5);
        const sx = bar.getAttribute('data-sx'), sy = bar.getAttribute('data-sy');
        if (sx != null) {
          chM_sty(bar, 'transformOrigin', `${sx}px 0px`);
          chM_sty(bar, 'transform', `scaleX(${r2(0.05 + 0.95 * f)})`);
        } else if (sy != null) {
          chM_sty(bar, 'transformOrigin', `0px ${sy}px`);
          chM_sty(bar, 'transform', `scaleY(${r2(0.05 + 0.95 * f)})`);
        }
      });
      svg.querySelectorAll('.chart-db-end').forEach((el, i, arr) => {
        const f = chM_clamp01((u - (i / Math.max(1, arr.length)) * 0.45) / 0.5);
        chM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.node[data-id]').forEach((el, i, arr) => {
        const f = chM_clamp01((u - (i / Math.max(1, arr.length)) * 0.45) / 0.5);
        chM_sty(el, 'opacity', String(r2(0.25 + 0.75 * f)));
      });
    },
    story(model, viewId) {
      const I = chIdx(model);
      const v = CH_ARR(model && model.views).find(x => x && x.id === viewId) || CH_ARR(model && model.views)[0];
      const ids = CH_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const byGap = ids.slice().sort((a, b) => {
        const pa = CH_P(I.at.get(a)), pb = CH_P(I.at.get(b));
        return Math.abs(CH_P4_NUM(pb.end ?? pb.after, 72) - CH_P4_NUM(pb.start ?? pb.before, 35))
          - Math.abs(CH_P4_NUM(pa.end ?? pa.after, 72) - CH_P4_NUM(pa.start ?? pa.before, 35));
      });
      const top = byGap[0], rest = byGap.slice(1);
      return {
        id: `${(v && v.id) || 'dumbbell'}-gaps`,
        title: `${labelOr(v && v.title, 'Dumbbell')} — Gap Comparison`,
        steps: [
          { focus: [top], select: top, title: 'Widest Gap', caption: `${elName(I.at.get(top))} exhibits the largest start-to-end shift.` },
          ...(rest.length ? [{ focus: rest, title: 'Comparative Ranges', caption: `${chPlural(rest.length, 'other range')} benchmarked on the same scale.` }] : []),
        ],
      };
    },
  },
  edits: CH_P4_edits('chart.Range', { start: 30, end: 75 }),
});

export { CH_PALETTE, CH_P4_PACK };
