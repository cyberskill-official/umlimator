import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { ENDS, brLines, PRIMITIVES, drawPackGlyph, minOf, maxOf, placeEdgeLabel } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Process, Lean & Formal Workflow Pack (umlimator/proc) ----------
   Registers 7 process & operations modeling diagram types:
   - lean.vsm         Lean Value Stream Mapping (Rother & Shook + VA/NVA ladder)
   - proc.dmn         DMN Decision Requirements & Hit-Policy Decision Table
   - proc.petri-net   Petri Net (Places with tokens, Transitions, Inhibitor arcs)
   - proc.sipoc       Six Sigma SIPOC 5-Column Diagram
   - proc.cmmn        Case Management Model & Notation (CasePlanModel + Sentries)
   - proc.epc         Event-Driven Process Chain (Events, Functions, Logic Connectors)
   - proc.idef0       IDEF0 Functional Modeling (Stepped diagonal A-boxes + 4-side ICOM)
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

export const PROC_PACK = 'proc';

const PROC_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const PROC_ARR = x => (Array.isArray(x) ? x : []);
const PROC_HAS = x => x != null && String(x).trim() !== '';
const PROC_P = x => (PROC_OBJ(x && x.props) ? x.props : {});
const PROC_CLAMP = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const PROC_PLURAL = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;

const PROC_IDX = model => {
  const at = new Map(), edges = [];
  PROC_ARR(model && model.nodes).forEach(n => { if (PROC_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  PROC_ARR(model && model.edges).forEach(e => { if (PROC_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const PROC_VIEW = (model, view) => (PROC_OBJ(view) ? view : PROC_ARR(model && model.views).find(v => PROC_OBJ(v) && v.id === view)) || null;
const PROC_EDGE_LIST = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const PROC_WORD = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const PROC_LINE_WORD = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const PROC_WORD_HOOK = untyped => (model, id) => {
  const n = PROC_IDX(model).at.get(id);
  return n ? PROC_WORD(untyped, n) : null;
};
const PROC_ROWS_HOOK = keys => (model, _view, id) => {
  const n = PROC_IDX(model).at.get(id);
  if (!n) return null;
  const p = PROC_P(n);
  const rows = keys.filter(k => PROC_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : PROC_OBJ(p[k]) ? JSON.stringify(p[k]) : p[k]}`);
  return rows.length ? rows : null;
};
const PROC_TEXT_HOOK = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...PROC_IDX(model).edges];
  const e = edges.find(x => PROC_OBJ(x) && (x.id === id || x._id === id));
  return e && PROC_HAS(e.label) ? String(e.label) : null;
};
const PROC_FREE_ID = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'proc').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'proc';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const PROC_GRID_VAL = (model, view) => (view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0);
const PROC_SNAP = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function PROC_snapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: PROC_SNAP(n.x, g), y: PROC_SNAP(n.y, g), w: Math.max(g, PROC_SNAP(n.w, g)), h: Math.max(g, PROC_SNAP(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = PROC_ARR(geo.families).map(f => ({ ...f, x: PROC_SNAP(f.x, g), y: PROC_SNAP(f.y, g), w: Math.max(g, PROC_SNAP(f.w, g)), h: Math.max(g, PROC_SNAP(f.h, g)) }));
  const edges = PROC_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [PROC_SNAP(x, g), PROC_SNAP(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: PROC_SNAP(e.lbl.x, g), y: PROC_SNAP(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: PROC_SNAP(geo.bounds.x, g), y: PROC_SNAP(geo.bounds.y, g), w: Math.max(g, PROC_SNAP(geo.bounds.w, g)), h: Math.max(g, PROC_SNAP(geo.bounds.h, g)) };
  return { ...geo, nodes, byId, families, edges, bounds };
}
const PROC_LEG = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const PROC_WRAP = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

function PROC_edits(defaultNode, defaultLine) {
  return {
    add(model, view, entry, label, at) {
      const V = PROC_VIEW(model, view) || { id: 'v' };
      const type = (entry && entry.type) || defaultNode;
      const id = PROC_FREE_ID(model, type.split('.').pop());
      const sel = PROC_ARR(at && at.sel).find(Boolean);
      const I = PROC_IDX(model);
      const parent = sel && I.at.has(sel) ? sel : undefined;
      return [{ op: 'add', element: { id, type, label: PROC_HAS(label) ? label : kindWord(type), ...(PROC_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      if (from === to) return null;
      const I = PROC_IDX(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must exist' };
      const type = (line && line.type) || defaultLine;
      const V = PROC_VIEW(model, view);
      return [{ op: 'add', element: { id: PROC_FREE_ID(model, `${from}-${to}`), type, from, to, ...(line && line.label ? { label: line.label } : {}) }, ...(V ? { view: V.id } : {}) }];
    },
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
    remove(model, view, ids, fromModel) {
      const V = PROC_VIEW(model, view);
      const raw = PROC_ARR(ids).filter(Boolean);
      if (!V || !raw.length) return null;
      if (fromModel) return raw.map(id => ({ op: 'delete', id }));
      const edgeIds = Array.isArray(V.edges) ? null : new Set(PROC_ARR(model && model.edges).map(e => e && e.id));
      const list = edgeIds ? raw.filter(id => !edgeIds.has(id)) : raw;
      return list.length ? list.map(id => ({ op: 'hide', id, view: V.id })) : null;
    },
    moveTo(model, view, id, at) {
      const V = PROC_VIEW(model, view);
      if (!V || !PROC_OBJ(at)) return null;
      const cur = V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0];
      const next = Array.isArray(at.by)
        ? [cur[0] + at.by[0], cur[1] + at.by[1]]
        : Number.isFinite(at.col) ? [at.col, Number.isFinite(at.row) ? at.row : cur[1]] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

function PROC_buildBoxes(model, view, boxTypes, extra = _n => ({})) {
  const I = PROC_IDX(model), shown = [...new Set(PROC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), boxes = [], open = new Set(), children = new Map();
  shown.forEach(id => {
    const n = I.at.get(id), p = n.parent;
    if (p != null && p !== id && shownSet.has(p)) {
      let arr = children.get(p); if (!arr) children.set(p, arr = []); arr.push(id);
    }
  });
  shown.forEach(id => {
    const n = I.at.get(id);
    if (!n || !boxTypes.has(n.type)) return;
    const kids = children.get(id) || [];
    if (!kids.length) return;
    open.add(id);
    const p = n.parent != null && shownSet.has(n.parent) && boxTypes.has(I.at.get(n.parent)?.type) ? n.parent : undefined;
    boxes.push({
      id, label: elName(n), title: `${elName(n)} [${kindWord(n.type)}]`,
      nodeIds: kids.filter(k => !boxTypes.has(I.at.get(k)?.type) || !(children.get(k) || []).length),
      ...(p ? { parent: p } : {}), shape: 'proc-group', aria: `${kindWord(n.type)} ${elName(n)}`, ...extra(n),
    });
  });
  return { I, shown, boxes, open };
}

SHAPE['proc-group'] = {
  titleLh: 16,
  frame: f => `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="8" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.26' : '0'}" stroke="${f.strokeVar || 'var(--um-border-2)'}" stroke-dasharray="${f.dashed ? '6 4' : 'none'}"/>`
    + brLines(labelOr(f.title, elName(f))).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11.5, Math.max(24, f.w - 24)))}</text>`).join(''),
};

const PROC_M_CLAMP01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const PROC_M_STY = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const PROC_M_WAAPI = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function PROC_mEnter(svg, opts, duration = 440) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.node,.family').forEach((el, i) => {
    const a = PROC_M_WAAPI(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 26, 360), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function PROC_mFocusInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
      el.classList.remove('um-wave');
      PROC_M_STY(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    PROC_M_STY(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    PROC_M_STY(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}
function PROC_mAlong(pts, u) {
  if (!pts || !pts.length) return null;
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
    segs.push(l); total += l;
  }
  if (!total) return pts[0];
  let d = PROC_M_CLAMP01(u) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = segs[i] > 0 ? d / segs[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    }
    d -= segs[i];
  }
  return pts[pts.length - 1];
}
function PROC_mScrubPackets(svg, geo, t) {
  const edges = (geo && geo.edges) || [];
  const edgeByIdx = new Map(edges.map((e, i) => [String(i), e]));
  const reset = t >= 0.999 || t <= 0.001;
  svg.querySelectorAll('.flow-packets .tour-packet').forEach((pkt, pi) => {
    const idx = pkt.getAttribute('data-i');
    const e = idx != null ? edgeByIdx.get(idx) : edges[pi];
    const pts = e && (e.pts || (e.p1 && e.p2 ? [e.p1, e.p2] : null));
    if (reset || !pts) {
      PROC_M_STY(pkt, 'opacity', '');
      pkt.removeAttribute('transform');
      return;
    }
    const phase = PROC_M_CLAMP01((t * 1.35 - (pi % 4) * 0.07) % 1);
    const pt = PROC_mAlong(pts, phase);
    if (pt) {
      pkt.setAttribute('transform', `translate(${r2(pt[0])} ${r2(pt[1])})`);
      PROC_M_STY(pkt, 'opacity', String(r2(Math.sin(phase * Math.PI) * 0.85 + 0.15)));
    }
  });
}

Object.assign(ENDS, {
  'proc-inhibitor': [10, 5, 'M0 5A4.5 4.5 0 1 0 9 5A4.5 4.5 0 1 0 0 5Z', 'hollow'],
  'proc-sentry-entry': [14, 6, 'M0 6L7 1L14 6L7 11Z', 'hollow'],
  'proc-sentry-exit': [14, 6, 'M0 6L7 1L14 6L7 11Z', 'line'],
});

/* ============================================================================
   1. lean.vsm — Lean Value Stream Mapping (Rother & Shook)
   ============================================================================ */
const PROC_VSM_TOK = {
  'vsm.Supplier': ['SUPPLIER', '--um-slate', 'factory'],
  'vsm.Customer': ['CUSTOMER', '--um-slate', 'factory'],
  'vsm.ProductionControl': ['PROD CONTROL', '--um-violet', 'control'],
  'vsm.Process': ['PROCESS', '--um-cyan', 'process'],
  'vsm.Inventory': ['INVENTORY', '--um-amber', 'triangle'],
  'vsm.Supermarket': ['SUPERMARKET', '--um-green', 'super'],
  'vsm.Ship': ['SHIPMENT', '--um-orange', 'chevron'],
};
const PROC_VSM_RULES = {
  'vsm-cycle-time': 'VSM process cycle time (C/T) and changeover (C/O) must be non-negative numbers',
  'vsm-value-stream': 'value stream connects material or information nodes',
};
const PROC_VSM_CHEV = PRIMITIVES.chevron({ tip: 12 });
function PROC_vsmParts(n) {
  if (n.vsmKind === 'triangle') {
    const lbl = fit(elName(n), 10, 84);
    return { w: 96, h: 78, lbl, rows: [] };
  }
  if (n.vsmKind === 'process') {
    const rows = [
      n.ct != null ? `C/T: ${n.ct}s` : null,
      n.co != null ? `C/O: ${n.co}m` : null,
      n.uptime != null ? `Uptime: ${n.uptime}%` : null,
    ].filter(Boolean);
    const w = Math.ceil(PROC_CLAMP(Math.max(152, textW(elName(n), 12) + 46, widest(rows, r => textW(r, 9.5)) + 28), 152, 224));
    const h = 44 + (rows.length ? 10 + rows.length * 14 : 18);
    return { w, h, lbl: fit(elName(n), 12, w - 42), rows };
  }
  const w = Math.ceil(PROC_CLAMP(Math.max(140, textW(elName(n), 11.5) + 42), 140, 220));
  return { w, h: n.vsmKind === 'factory' ? 62 : 54, lbl: fit(elName(n), 11.5, w - 30), rows: [] };
}
SHAPE['proc-vsm'] = {
  size: n => { const p = PROC_vsmParts(n); return { w: p.w, h: p.h }; },
  out(n, d = 0) {
    if (n.vsmKind === 'chevron') return PROC_VSM_CHEV.out(n, d);
    return boxOut(n.vsmKind === 'process' ? 4 : 6)(n, d);
  },
  face: n => [n.y, n.y + n.h],
  inset: (n, s, t) => (n.vsmKind === 'chevron' ? PROC_VSM_CHEV.inset(n, s, t) : 0),
  draw(n) {
    const P = PROC_vsmParts(n), { x, y, w, h } = n;
    const tok = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-cyan) 10%, var(--um-panel))';
    const parts = [];
    if (n.vsmKind === 'triangle') {
      const topX = r2(x + w / 2), botY = r2(y + h - 18), tri = `M${topX} ${r2(y + 4)}L${r2(x + w - 10)} ${botY}H${r2(x + 10)}Z`;
      parts.push(`<path d="${tri}" class="n-mask"/>`);
      parts.push(`<path d="${tri}" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.6"/>`);
      parts.push(`<text x="${topX}" y="${r2(y + 36)}" text-anchor="middle" fill="${tok}" class="n-accent" style="font:700 11px var(--um-mono, monospace)">I</text>`);
      parts.push(`<text x="${topX}" y="${r2(y + h - 4)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10px var(--um-sans, sans-serif)">${esc(P.lbl)}</text>`);
      if (PROC_HAS(n.waitTxt)) parts.push(`<text x="${topX}" y="${r2(y + h - 24)}" text-anchor="middle" fill="var(--um-text)" style="font:600 8.5px var(--um-mono, monospace)">${esc(fit(n.waitTxt, 8.5, 62))}</text>`);
    } else if (n.vsmKind === 'factory') {
      const rY = y + 14;
      const saw = `M${r2(x)} ${r2(rY)}L${r2(x + w * 0.25)} ${r2(y + 2)}V${r2(rY)}L${r2(x + w * 0.5)} ${r2(y + 2)}V${r2(rY)}L${r2(x + w * 0.75)} ${r2(y + 2)}V${r2(rY)}H${r2(x + w)}V${r2(y + h)}H${r2(x)}Z`;
      parts.push(`<path d="${saw}" class="n-mask"/>`);
      parts.push(`<path d="${saw}" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.5"/>`);
      parts.push(`<rect x="${r2(x)}" y="${r2(rY)}" width="${r2(w)}" height="3" fill="${tok}" class="n-accent"/>`);
      parts.push(`<text x="${r2(x + w / 2)}" y="${r2(rY + 24)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11.5px var(--um-sans, sans-serif)">${esc(P.lbl)}</text>`);
      if (PROC_HAS(n.sub)) parts.push(`<text x="${r2(x + w / 2)}" y="${r2(rY + 38)}" text-anchor="middle" class="c-sub" fill="var(--um-muted)" style="font:400 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, w - 18))}</text>`);
    } else if (n.vsmKind === 'process') {
      const boxH = 38;
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-mask"/>`);
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-body" fill="var(--um-panel)" stroke="${tok}" stroke-width="1.5"/>`);
      parts.push(`<rect x="${r2(x + 0.75)}" y="${r2(y + 0.75)}" width="${r2(w - 1.5)}" height="${r2(boxH - 1)}" rx="3" fill="${fill}"/>`);
      parts.push(`<path d="M${r2(x)} ${r2(y + boxH)}H${r2(x + w)}" stroke="${tok}" stroke-width="1.3"/>`);
      parts.push(`<rect x="${r2(x + 1)}" y="${r2(y + 5)}" width="3.5" height="${r2(boxH - 10)}" rx="1.5" fill="${tok}" class="n-accent"/>`);
      parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 22)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12px var(--um-sans, sans-serif)">${esc(P.lbl)}</text>`);
      if (n.ops != null) parts.push(`<text x="${r2(x + w - 10)}" y="${r2(y + 22)}" text-anchor="end" fill="${tok}" style="font:700 9px var(--um-mono, monospace)">OP:${esc(n.ops)}</text>`);
      P.rows.forEach((r, idx) => {
        parts.push(`<text x="${r2(x + 10)}" y="${r2(y + boxH + 14 + idx * 14)}" class="c-row" fill="var(--um-text)" style="font:500 9.5px var(--um-mono, monospace)">${esc(r)}</text>`);
      });
      if (!P.rows.length) {
        parts.push(`<text x="${r2(x + 10)}" y="${r2(y + boxH + 13)}" class="c-sub" fill="var(--um-muted)" style="font:400 9.5px var(--um-mono, monospace)">Data Box</text>`);
      }
    } else {
      const out = SHAPE['proc-vsm'].out(n, 0);
      parts.push(`<path d="${out}" class="n-mask"/>`);
      parts.push(`<path d="${out}" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.5"/>`);
      parts.push(`<rect x="${r2(x + (n.vsmKind === 'chevron' ? 10 : 2))}" y="${r2(y + 6)}" width="3" height="${r2(Math.max(8, h - 12))}" rx="1.5" fill="${tok}" class="n-accent"/>`);
      parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + 24)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11.5px var(--um-sans, sans-serif)">${esc(P.lbl)}</text>`);
      if (PROC_HAS(n.sub)) parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + 39)}" text-anchor="middle" class="c-sub" fill="var(--um-muted)" style="font:400 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, w - 26))}</text>`);
    }
    return `<g class="node proc-vsm" data-id="${esc(n.id)}" data-shape="proc-vsm" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['proc-vsm'].ports = (n, side, k = 1) => portsOn(SHAPE['proc-vsm'], n, side, k);

function PROC_vsmGeo({ model, view, pos, memo }) {
  const I = PROC_IDX(model), shown = [...new Set(PROC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (PROC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = PROC_P(n), m = PROC_VSM_TOK[n.type] || PROC_VSM_TOK['vsm.Process'];
    const ct = p.ct ?? p.cycleTime, co = p.co ?? p.changeover;
    const waitDays = p.waitDays ?? p.leadDays;
    const d = {
      id, label: elName(n), type: n.type || 'vsm.Process', k: n.type === 'vsm.Inventory' ? 'queue' : 'backend',
      shape: 'proc-vsm', vsmKind: m[2],
      ct, co, uptime: p.uptime, ops: p.operators,
      waitTxt: (() => {
        const qStr = p.qty != null ? String(p.qty).trim() : '';
        const hasUnit = /\b(d|day|days|h|hr|hrs|m|min|w|wk)\b/i.test(qStr);
        const wStr = waitDays != null && !hasUnit ? `${waitDays}d` : '';
        return [qStr, wStr].filter(Boolean).join(' · ');
      })(),
      waitDays: Number(waitDays) || 0,
      vaSec: Number(ct) || 0,
      sub: [p.schedule, p.frequency].filter(PROC_HAS).join(' · '),
      strokeVar: `var(${m[1]})`, fillVar: `color-mix(in srgb, var(${m[1]}) 12%, var(--um-panel))`,
      aria: `${PROC_WORD('Process', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['proc-vsm'].size(d) };
  });
  const edges = PROC_EDGE_LIST(model, view, I).filter(e => PROC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = PROC_LINE_WORD('Push Flow', e), lbl = PROC_HAS(e.label) ? String(e.label).trim() : undefined;
    const isInfo = e.type === 'vsm.InfoFlow' || e.type === 'vsm.ElectronicInfo';
    const isPull = e.type === 'vsm.PullFlow';
    return {
      id: e.id, _id: e.id, type: e.type || 'vsm.PushFlow', from: e.from, to: e.to, label: lbl,
      style: isInfo ? 'async' : isPull ? 'added' : undefined,
      end: { from: 'none', to: 'arrow', ...(isPull || isInfo ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 52, labelGaps: true, repair: false, reroute: false }, memo);
  const streamNodes = [...g.nodes]
    .filter(n => n.type === 'vsm.Process' || n.type === 'vsm.Inventory' || n.type === 'vsm.Supermarket')
    .sort((a, b) => a.x - b.x || a.y - b.y);
  const maxY = Math.max(120, maxOf(g.nodes.map(n => n.y + n.h), 120));
  const totalVa = streamNodes.reduce((s, n) => s + (n.type === 'vsm.Process' ? (n.vaSec || 0) : 0), 0);
  const totalNvaDays = streamNodes.reduce((s, n) => s + (n.type !== 'vsm.Process' ? (n.waitDays || 0) : 0), 0);
  const totalLtSec = totalVa + totalNvaDays * 86400;
  const vaPct = totalLtSec > 0 ? Math.round((totalVa / totalLtSec) * 1000) / 10 : 0;
  const ladder = streamNodes.length ? {
    y: r2(maxY + 28),
    segs: streamNodes.map(n => ({
      id: n.id, x1: r2(n.x), x2: r2(n.x + n.w), isVa: n.type === 'vsm.Process',
      lbl: n.type === 'vsm.Process' ? `${n.vaSec || 0}s` : `${n.waitDays || 0}d`,
    })),
    totalVa: `${totalVa}s`,
    totalNva: `${totalNvaDays}d`,
    vaPct: `${vaPct}%`,
  } : null;
  const bounds = ladder
    ? { ...g.bounds, w: Math.max(g.bounds.w, (ladder.segs.at(-1)?.x2 || 300) + 180), h: r2(ladder.y + 62 - g.bounds.y) }
    : g.bounds;
  const legend = [
    PROC_LEG('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Process + Data Box', 'C/T, C/O & uptime metrics'),
    PROC_LEG('<path d="M14 2L24 14H4Z" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'Inventory', 'Buffered NVA wait days'),
    PROC_LEG('<path d="M2 5H10V11H18V5H26" fill="none" stroke="var(--um-text)" stroke-width="1.4"/>', 'VA / NVA Ladder', 'Lead-time vs value-added timeline'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return PROC_snapGeo({ ...g, bounds, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)], procVsmLadder: ladder }, PROC_GRID_VAL(model, view));
}

registerDiagramType('lean.vsm', {
  title: 'Lean Value Stream Mapping (VSM)',
  pack: PROC_PACK,
  untyped: 'Process',
  untypedLine: 'Push Flow',
  elements: Object.keys(PROC_VSM_TOK).map(type => ({ type, label: kindWord(type) })),
  lines: ['vsm.PushFlow', 'vsm.PullFlow', 'vsm.InfoFlow', 'vsm.ElectronicInfo'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'vsm.Process': [
      { key: 'ct', label: 'Cycle Time (s)', kind: 'number' },
      { key: 'co', label: 'Changeover (m)', kind: 'number' },
      { key: 'uptime', label: 'Uptime (%)', kind: 'number' },
      { key: 'operators', label: 'Operators', kind: 'number' },
    ],
    'vsm.Inventory': [{ key: 'qty', label: 'Quantity', kind: 'text' }, { key: 'waitDays', label: 'Wait (days)', kind: 'number' }],
    'vsm.ProductionControl': [{ key: 'schedule', label: 'Schedule', kind: 'text' }],
  },
  flowRole: e => (!PROC_OBJ(e) ? null : (e.type === 'vsm.InfoFlow' || e.type === 'vsm.ElectronicInfo') ? 'dep' : 'branch'),
  zoneOf: x => (!PROC_OBJ(x) ? null : x.type === 'vsm.Supplier' ? 'first' : x.type === 'vsm.Customer' ? 'last' : x.type === 'vsm.ProductionControl' ? 'under' : null),
  layout: PROC_vsmGeo,
  draw(g) {
    const ld = g.procVsmLadder;
    if (!ld || !ld.segs.length) return { under: '', over: '' };
    const yTop = ld.y, yBot = r2(yTop + 26);
    let d = `M${r2(ld.segs[0].x1 - 12)} ${yTop}`;
    const labels = [];
    ld.segs.forEach((s, idx) => {
      const y = s.isVa ? yBot : yTop;
      if (idx > 0) d += `V${y}`;
      else d = `M${s.x1} ${y}`;
      d += `H${s.x2}`;
      const cx = r2((s.x1 + s.x2) / 2);
      labels.push(`<text x="${cx}" y="${r2(s.isVa ? yBot + 13 : yTop - 5)}" text-anchor="middle" class="proc-vsm-step" data-id="${esc(s.id)}" fill="${s.isVa ? 'var(--um-cyan)' : 'var(--um-amber)'}" style="font:700 9.5px var(--um-mono, monospace)">${esc(s.isVa ? 'VA ' : 'NVA ')}${esc(s.lbl)}</text>`);
    });
    const endX = ld.segs.at(-1).x2 + 16;
    const sumBox = `<rect x="${r2(endX)}" y="${r2(yTop - 6)}" width="150" height="44" rx="5" fill="var(--um-panel-2)" stroke="var(--um-border-2)" stroke-width="1.2"/>`
      + `<text x="${r2(endX + 10)}" y="${r2(yTop + 10)}" fill="var(--um-text)" style="font:700 9.5px var(--um-mono, monospace)">LT: ${esc(ld.totalNva)} + ${esc(ld.totalVa)}</text>`
      + `<text x="${r2(endX + 10)}" y="${r2(yTop + 26)}" fill="var(--um-cyan)" style="font:700 9.5px var(--um-mono, monospace)">VA: ${esc(ld.totalVa)} (${esc(ld.vaPct)})</text>`;
    return { under: `<g class="proc-vsm-ladder"><path d="${d}" fill="none" stroke="var(--um-text)" stroke-width="1.8"/>${labels.join('')}${sumBox}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = PROC_IDX(model), shown = new Set(PROC_ARR(view && view.nodeIds));
    let connected = 0;
    I.edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) connected++; });
    PROC_ARR(model && model.nodes).forEach((n, i) => {
      if (!PROC_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if (n.type === 'vsm.Process') {
        const p = PROC_P(n), ct = p.ct ?? p.cycleTime, co = p.co ?? p.changeover;
        if ((ct != null && (!Number.isFinite(Number(ct)) || Number(ct) < 0)) || (co != null && (!Number.isFinite(Number(co)) || Number(co) < 0))) {
          out.push({ level: 'error', rule: 'vsm-cycle-time', path: `nodes[${i}].props`, ids: [n.id], message: `vsm-cycle-time: process "${elName(n)}" has negative or invalid C/T or C/O` });
        }
      }
    });
    if (shown.size > 1 && connected === 0) {
      out.push({ level: 'warning', rule: 'vsm-value-stream', path: 'edges', ids: [...shown], message: 'vsm-value-stream: value stream has no connected material or info flows' });
    }
    return out;
  },
  rules: PROC_VSM_RULES,
  word: PROC_WORD_HOOK('Process'),
  rows: PROC_ROWS_HOOK(['ct', 'co', 'uptime', 'waitDays', 'schedule']),
  text: PROC_TEXT_HOOK(),
  describe(model, viewId) {
    const v = PROC_ARR(model && model.views).find(x => PROC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = PROC_IDX(model), ids = PROC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Lean Value Stream Map of ${PROC_PLURAL(ids.length, 'station')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${PROC_WORD('Process', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'timeline-sweep',
    controls: ['compare'],
    enter(svg, _geo, opts) { return PROC_mEnter(svg, opts, 460); },
    interact: PROC_mFocusInteract,
    simulate(svg, geo, opts) {
      if (!svg) return;
      const mode = PROC_OBJ(opts) ? opts.mode : (opts ? 'after' : 'before');
      const active = PROC_OBJ(opts) ? opts.active !== false : true;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
        PROC_M_STY(el, 'opacity', '');
        PROC_M_STY(el, 'transform', '');
        PROC_M_STY(el, 'strokeDashoffset', '');
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const isInv = n && n.type === 'vsm.Inventory';
        const isProc = n && n.type === 'vsm.Process';
        el.classList.toggle('um-wave', Boolean(active && ((mode === 'before' && isInv) || (mode === 'after' && isProc))));
      });
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = PROC_M_CLAMP01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const minX = Math.min(0, minOf(nodes.map(n => n.x || 0), 0));
      const spanX = Math.max(1, maxOf(nodes.map(n => (n.x || 0) - minX), 1));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset) { el.classList.remove('um-wave'); PROC_M_STY(el, 'opacity', '1'); return; }
        const p = n ? ((n.x || 0) - minX) / spanX : 0;
        const f = PROC_M_CLAMP01((u - p * 0.6) / 0.3);
        PROC_M_STY(el, 'opacity', String(r2(0.24 + 0.76 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : PROC_M_CLAMP01((u - p * 0.6) / 0.3);
        PROC_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const I = PROC_IDX(model);
      const v = PROC_VIEW(model, viewId) || PROC_ARR(model && model.views)[0];
      const nodes = PROC_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const ctrl = nodes.filter(n => n.type === 'vsm.ProductionControl' || n.type === 'vsm.Supplier').map(n => n.id);
      const inv = nodes.filter(n => n.type === 'vsm.Inventory' || n.type === 'vsm.Supermarket').map(n => n.id);
      const proc = nodes.filter(n => n.type === 'vsm.Process').map(n => n.id);
      const steps = [
        ctrl.length ? { focus: ctrl, title: 'Customer Demand & MRP Control', caption: 'Electronic forecasts and schedules triggering supplier replenishment.' } : null,
        inv.length ? { focus: inv, title: 'Inventory & Wait Lead Time', caption: `${PROC_PLURAL(inv.length, 'inventory buffer')} contributing non-value-added wait days.` } : null,
        proc.length ? { focus: proc, title: 'Value-Added Process Stations', caption: `${PROC_PLURAL(proc.length, 'process step')} transforming material within C/T.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'vsm'}-stream`, title: `${labelOr(v && v.title, 'Value Stream')} — Lead Time`, steps } : null;
    },
  },
  edits: PROC_edits('vsm.Process', 'vsm.PushFlow'),
});

/* ============================================================================
   2. proc.dmn — DMN Decision Requirements & Hit-Policy Decision Table
   ============================================================================ */
const PROC_DMN_TOK = {
  'dmn.Decision': ['DECISION', '--um-cyan', 'rect'],
  'dmn.InputData': ['INPUT', '--um-green', 'stadium'],
  'dmn.KnowledgeSource': ['KNOWLEDGE', '--um-amber', 'doc'],
  'dmn.BusinessKnowledgeModel': ['BKM', '--um-violet', 'chamfer'],
  'dmn.TextAnnotation': ['NOTE', '--um-slate', 'openStore'],
};
const PROC_DMN_HIT_POLICIES = new Set(['U', 'F', 'P', 'A', 'C', 'C+', 'C#', 'C<', 'C>', 'R', 'O']);
const PROC_DMN_RULES = {
  'dmn-hit-policy': 'DMN Decision hitPolicy must be a valid code (U, F, P, A, C, C+, C#, C<, C>, R, O)',
  'dmn-decision-inputs': 'DMN Decisions should have at least one Information or Knowledge requirement',
};
const PROC_DMN_PRIMS = {
  stadium: PRIMITIVES.stadium(),
  doc: PRIMITIVES.foldedDoc({ fold: 12 }),
  chamfer: PRIMITIVES.chamferRect({ ch: 10, corners: ['tl', 'br'] }),
  openStore: PRIMITIVES.openStore(),
};
function PROC_dmnParts(n) {
  const ls = PROC_WRAP(elName(n), 12, 168, 2);
  const w = Math.ceil(PROC_CLAMP(Math.max(152, widest(ls, l => textW(l, 12)) + 44), 152, 240));
  const h = Math.ceil(26 + ls.length * 15 + (PROC_HAS(n.sub) ? 14 : 0));
  return { ls, w, h };
}
SHAPE['proc-dmn'] = {
  size: n => { const p = PROC_dmnParts(n); return { w: p.w, h: p.h }; },
  out(n, d = 0) {
    const P0 = PROC_DMN_PRIMS[n.dmnPrim];
    return P0 ? P0.out(n, d) : boxOut(4)(n, d);
  },
  face: n => (PROC_DMN_PRIMS[n.dmnPrim] ? PROC_DMN_PRIMS[n.dmnPrim].face(n) : [n.y, n.y + n.h]),
  inset: (n, s, t) => (PROC_DMN_PRIMS[n.dmnPrim] ? PROC_DMN_PRIMS[n.dmnPrim].inset(n, s, t) : 0),
  draw(n) {
    const P = PROC_dmnParts(n), { x, y, w, h } = n;
    const tok = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-cyan) 11%, var(--um-panel))';
    const out = SHAPE['proc-dmn'].out(n, 0);
    const P0 = PROC_DMN_PRIMS[n.dmnPrim];
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.5"/>`,
    ];
    if (P0 && P0.det) parts.push(P0.det(n, tok, fill));
    if (n.hitPolicy) {
      parts.push(`<rect x="${r2(x + 8)}" y="${r2(y + 5)}" width="20" height="14" rx="3" fill="${tok}" class="n-accent"/>`);
      parts.push(`<text x="${r2(x + 18)}" y="${r2(y + 15)}" text-anchor="middle" fill="var(--um-accent-fg, var(--um-panel))" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.hitPolicy)}</text>`);
      parts.push(`<text x="${r2(x + 34)}" y="${r2(y + 15)}" class="c-st" fill="${tok}" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.tag || 'DECISION')}</text>`);
    } else {
      parts.push(`<rect x="${r2(x + (n.dmnPrim === 'stadium' ? 12 : 2))}" y="${r2(y + 6)}" width="3" height="${r2(Math.max(8, h - 12))}" rx="1.5" fill="${tok}" class="n-accent"/>`);
      parts.push(`<text x="${r2(x + (n.dmnPrim === 'stadium' ? 20 : 12))}" y="${r2(y + 15)}" class="c-st" fill="${tok}" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.tag || 'DMN')}</text>`);
    }
    P.ls.forEach((l, i) => parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + 30 + i * 15)}" text-anchor="middle" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 12px var(--um-sans, sans-serif)">${esc(l)}</text>`));
    if (PROC_HAS(n.sub)) parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + h - 6)}" text-anchor="middle" class="c-sub" fill="var(--um-muted)" style="font:400 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, w - 24))}</text>`);
    return `<g class="node proc-dmn" data-id="${esc(n.id)}" data-shape="proc-dmn" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['proc-dmn'].ports = (n, side, k = 1) => portsOn(SHAPE['proc-dmn'], n, side, k);

function PROC_dmnGeo({ model, view, pos, memo }) {
  const I = PROC_IDX(model), shown = [...new Set(PROC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (PROC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = PROC_P(n), m = PROC_DMN_TOK[n.type] || PROC_DMN_TOK['dmn.Decision'];
    const d = {
      id, label: elName(n), type: n.type || 'dmn.Decision', k: 'backend', shape: 'proc-dmn',
      dmnPrim: m[2], tag: m[0],
      hitPolicy: n.type === 'dmn.Decision' ? String(p.hitPolicy || 'U') : '',
      sub: p.output ? `out: ${p.output}` : p.source ? String(p.source) : '',
      strokeVar: `var(${m[1]})`, fillVar: `color-mix(in srgb, var(${m[1]}) 11%, var(--um-panel))`,
      aria: `${PROC_WORD('Decision', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['proc-dmn'].size(d) };
  });
  const edges = PROC_EDGE_LIST(model, view, I).filter(e => PROC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = PROC_LINE_WORD('Information Requirement', e), lbl = PROC_HAS(e.label) ? String(e.label).trim() : undefined;
    const isKnow = e.type === 'dmn.KnowledgeRequirement', isAuth = e.type === 'dmn.AuthorityRequirement';
    return {
      id: e.id, _id: e.id, type: e.type || 'dmn.InformationRequirement', from: e.from, to: e.to, label: lbl,
      end: isAuth ? { from: 'none', to: 'circle', dashed: true } : isKnow ? { from: 'none', to: 'open', dashed: true } : { from: 'none', to: 'arrow' },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 50, labelGaps: true, repair: false, reroute: false }, memo);
  const decNode = shown.map(id => I.at.get(id)).find(n => n && n.type === 'dmn.Decision');
  const dp = PROC_P(decNode);
  const rawRules = Array.isArray(dp.rules) && dp.rules.length ? dp.rules : null;
  const inputs = shown.map(id => I.at.get(id)).filter(n => n && n.type === 'dmn.InputData').map(n => elName(n));
  const cols = rawRules && Array.isArray(dp.inputs) && dp.inputs.length ? dp.inputs : (inputs.length ? inputs.slice(0, 3) : ['Input']);
  const tableRows = rawRules || [
    [...cols.map((_, ci) => (ci === 0 ? '>= 700' : 'true')), dp.output || 'Approve'],
    [...cols.map((_, ci) => (ci === 0 ? '< 700' : '-')), 'Review'],
  ];
  const maxY = Math.max(120, maxOf(g.nodes.map(n => n.y + n.h), 120));
  const tbl = decNode ? {
    x: r2(g.bounds.x + 12),
    y: r2(maxY + 24),
    title: elName(decNode),
    hitPolicy: String(dp.hitPolicy || 'U'),
    inputs: cols,
    output: String(dp.output || 'Decision'),
    rows: tableRows,
  } : null;
  const tblW = tbl ? (tbl.inputs.length + 1) * 118 + 38 : 0;
  const tblH = tbl ? 50 + tbl.rows.length * 22 : 0;
  const bounds = tbl
    ? { ...g.bounds, w: Math.max(g.bounds.w, tblW + 24), h: r2(tbl.y + tblH + 14 - g.bounds.y) }
    : g.bounds;
  const legend = [
    PROC_LEG('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Decision', 'DRD node & hit-policy table'),
    PROC_LEG('<rect x="3" y="2" width="22" height="12" rx="6" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Input Data', 'Decision table input column'),
    PROC_LEG('<path d="M5 2H23L26 6V10L23 14H5L2 10V6Z" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.4"/>', 'BKM', 'Reusable business knowledge logic'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return PROC_snapGeo({ ...g, bounds, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)], procDmnTable: tbl }, PROC_GRID_VAL(model, view));
}

registerDiagramType('proc.dmn', {
  title: 'DMN decision requirements & decision table',
  pack: PROC_PACK,
  untyped: 'Decision',
  untypedLine: 'Information Requirement',
  elements: Object.keys(PROC_DMN_TOK).map(type => ({ type, label: kindWord(type) })),
  lines: ['dmn.InformationRequirement', 'dmn.KnowledgeRequirement', 'dmn.AuthorityRequirement'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'dmn.Decision': [
      { key: 'hitPolicy', label: 'Hit Policy', kind: 'enum', options: ['U', 'F', 'P', 'A', 'C', 'R', 'O'] },
      { key: 'output', label: 'Output Name', kind: 'text' },
    ],
    'dmn.KnowledgeSource': [{ key: 'source', label: 'Authority', kind: 'text' }],
  },
  layout: PROC_dmnGeo,
  draw(g) {
    const t = g.procDmnTable;
    if (!t) return { under: '', over: '' };
    const colW = 118, numW = 38, headH = 24, subH = 24, rowH = 22;
    const totalW = numW + (t.inputs.length + 1) * colW;
    const totalH = headH + subH + t.rows.length * rowH;
    const parts = [
      `<rect x="${t.x}" y="${t.y}" width="${totalW}" height="${totalH}" rx="5" fill="var(--um-panel)" stroke="var(--um-border-2)" stroke-width="1.4"/>`,
      `<rect x="${t.x}" y="${t.y}" width="${numW}" height="${headH}" fill="var(--um-cyan-f)" stroke="var(--um-border)"/>`,
      `<text x="${r2(t.x + numW / 2)}" y="${r2(t.y + 16)}" text-anchor="middle" fill="var(--um-cyan)" style="font:700 10.5px var(--um-mono, monospace)">${esc(t.hitPolicy)}</text>`,
      `<text x="${r2(t.x + numW + 10)}" y="${r2(t.y + 16)}" fill="var(--um-text)" style="font:700 11px var(--um-sans, sans-serif)">${esc(t.title)}</text>`,
      `<path d="M${t.x} ${r2(t.y + headH)}H${r2(t.x + totalW)}" stroke="var(--um-border-2)" stroke-width="1.2"/>`,
    ];
    t.inputs.forEach((inp, ci) => {
      const cx = t.x + numW + ci * colW;
      parts.push(`<rect x="${cx}" y="${r2(t.y + headH)}" width="${colW}" height="${subH}" fill="var(--um-green-f)" stroke="var(--um-border)"/>`);
      parts.push(`<text x="${r2(cx + colW / 2)}" y="${r2(t.y + headH + 16)}" text-anchor="middle" fill="var(--um-text)" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(inp, 10, colW - 10))}</text>`);
    });
    const outX = t.x + numW + t.inputs.length * colW;
    parts.push(`<rect x="${outX}" y="${r2(t.y + headH)}" width="${colW}" height="${subH}" fill="var(--um-cyan-f)" stroke="var(--um-border)"/>`);
    parts.push(`<text x="${r2(outX + colW / 2)}" y="${r2(t.y + headH + 16)}" text-anchor="middle" fill="var(--um-cyan)" style="font:700 10px var(--um-sans, sans-serif)">${esc(fit(t.output, 10, colW - 10))}</text>`);
    t.rows.forEach((row, ri) => {
      const ry = t.y + headH + subH + ri * rowH;
      parts.push(`<rect x="${t.x}" y="${ry}" width="${numW}" height="${rowH}" fill="var(--um-panel-2)" stroke="var(--um-border)"/>`);
      parts.push(`<text x="${r2(t.x + numW / 2)}" y="${r2(ry + 14.5)}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${ri + 1}</text>`);
      const vals = Array.isArray(row) ? row : [...t.inputs.map(k => (row && row[k]) ?? '-'), (row && (row.output ?? row[t.output])) ?? '-'];
      for (let ci = 0; ci < t.inputs.length + 1; ci++) {
        const cx = t.x + numW + ci * colW;
        parts.push(`<rect x="${cx}" y="${ry}" width="${colW}" height="${rowH}" fill="none" stroke="var(--um-border)"/>`);
        parts.push(`<text x="${r2(cx + colW / 2)}" y="${r2(ry + 14.5)}" text-anchor="middle" fill="var(--um-text)" style="font:500 9.5px var(--um-mono, monospace)">${esc(fit(String(vals[ci] ?? '-'), 9.5, colW - 10))}</text>`);
      }
    });
    return { under: `<g class="proc-dmn-table">${parts.join('')}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = PROC_IDX(model), shown = new Set(PROC_ARR(view && view.nodeIds));
    const hasIn = new Set();
    I.edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) hasIn.add(e.to); });
    PROC_ARR(model && model.nodes).forEach((n, i) => {
      if (!PROC_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'dmn.Decision') return;
      const hp = PROC_P(n).hitPolicy;
      if (PROC_HAS(hp) && !PROC_DMN_HIT_POLICIES.has(String(hp))) {
        out.push({ level: 'error', rule: 'dmn-hit-policy', path: `nodes[${i}].props.hitPolicy`, ids: [n.id], message: `dmn-hit-policy: invalid DMN hit policy "${hp}" on "${elName(n)}"` });
      }
      if (!hasIn.has(n.id)) {
        out.push({ level: 'warning', rule: 'dmn-decision-inputs', path: `nodes[${i}]`, ids: [n.id], message: `dmn-decision-inputs: Decision "${elName(n)}" has no input or knowledge requirements` });
      }
    });
    return out;
  },
  rules: PROC_DMN_RULES,
  word: PROC_WORD_HOOK('Decision'),
  rows: PROC_ROWS_HOOK(['hitPolicy', 'output', 'source']),
  text: PROC_TEXT_HOOK(),
  describe(model, viewId) {
    const v = PROC_ARR(model && model.views).find(x => PROC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = PROC_IDX(model), ids = PROC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a DMN decision requirements model of ${PROC_PLURAL(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${PROC_WORD('Decision', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return PROC_mEnter(svg, opts, 440); },
    interact: PROC_mFocusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = PROC_M_CLAMP01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset) { PROC_M_STY(el, 'opacity', '1'); return; }
        const start = n && n.type === 'dmn.Decision' ? 0.45 : n && n.type === 'dmn.BusinessKnowledgeModel' ? 0.25 : 0;
        const f = PROC_M_CLAMP01((u - start) / 0.35);
        PROC_M_STY(el, 'opacity', String(r2(0.24 + 0.76 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : PROC_M_CLAMP01((u - p * 0.5) / 0.35);
        PROC_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const I = PROC_IDX(model);
      const v = PROC_VIEW(model, viewId) || PROC_ARR(model && model.views)[0];
      const nodes = PROC_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const inputs = nodes.filter(n => n.type === 'dmn.InputData' || n.type === 'dmn.KnowledgeSource').map(n => n.id);
      const decs = nodes.filter(n => n.type === 'dmn.Decision' || n.type === 'dmn.BusinessKnowledgeModel').map(n => n.id);
      const steps = [
        inputs.length ? { focus: inputs, title: 'Input Data & Knowledge Sources', caption: 'Facts and regulatory policies feeding the decision table.' } : null,
        decs.length ? { focus: decs, title: 'Decision Logic & Hit Policy', caption: 'Evaluated DMN decision table emitting deterministic outcome.' } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'dmn'}-logic`, title: `${labelOr(v && v.title, 'DMN')} — Evaluation`, steps } : null;
    },
  },
  edits: PROC_edits('dmn.Decision', 'dmn.InformationRequirement'),
});

/* ============================================================================
   3. proc.petri-net — Petri Net (Places, Transitions & Tokens)
   ============================================================================ */
const PROC_PETRI_TOK = {
  'petri.Place': ['--um-cyan', 'place'],
  'petri.SinkPlace': ['--um-green', 'sink'],
  'petri.Transition': ['--um-text', 'trans'],
  'petri.TimedTransition': ['--um-amber', 'timed'],
};
const PROC_PETRI_RULES = {
  'petri-bipartite': 'Petri net arcs must connect a Place to a Transition or a Transition to a Place',
  'petri-tokens-nonneg': 'Place token marking must be a non-negative integer',
};
SHAPE['proc-petri'] = {
  size(n) {
    if (n.petriKind === 'trans' || n.petriKind === 'timed') {
      return n.down ? { w: 72, h: 36 } : { w: 42, h: 72 };
    }
    return { w: 76, h: 76 };
  },
  out(n, d = 0) {
    if (n.petriKind === 'trans' || n.petriKind === 'timed') return boxOut(2)(n, d);
    const r = Math.min(n.w, n.h) / 2 - 8 + d, cx = n.x + n.w / 2, cy = n.y + n.h / 2 - 6;
    return `M${r2(cx - r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx + r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx - r)} ${r2(cy)}Z`;
  },
  face: n => [n.y, n.y + n.h],
  inset(n, side, t) {
    if (n.petriKind === 'trans' || n.petriKind === 'timed') return 0;
    const r = Math.min(n.w, n.h) / 2 - 8, cx = n.x + n.w / 2, cy = n.y + n.h / 2 - 6;
    if (side === 'L') return Math.max(0, (cx - n.x) - (Math.abs(t - cy) <= r ? Math.sqrt(Math.max(0, r * r - (t - cy) ** 2)) : 0));
    if (side === 'R') return Math.max(0, (n.x + n.w - cx) - (Math.abs(t - cy) <= r ? Math.sqrt(Math.max(0, r * r - (t - cy) ** 2)) : 0));
    if (side === 'T') return Math.max(0, (cy - n.y) - (Math.abs(t - cx) <= r ? Math.sqrt(Math.max(0, r * r - (t - cx) ** 2)) : 0));
    return Math.max(0, (n.y + n.h - cy) - (Math.abs(t - cx) <= r ? Math.sqrt(Math.max(0, r * r - (t - cx) ** 2)) : 0));
  },
  draw(n) {
    const { x, y, w, h } = n;
    const tok = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-cyan) 10%, var(--um-panel))';
    const parts = [];
    if (n.petriKind === 'trans' || n.petriKind === 'timed') {
      const bw = n.down ? 56 : 16, bh = n.down ? 16 : 52;
      const bx = r2(x + (w - bw) / 2), by = r2(y + (h - bh) / 2 - (n.down ? 6 : 6));
      parts.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="2" class="n-mask"/>`);
      if (n.petriKind === 'timed') {
        parts.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="2" class="n-body" fill="var(--um-panel)" stroke="${tok}" stroke-width="2"/>`);
        parts.push(`<rect x="${r2(bx + 3)}" y="${r2(by + 3)}" width="${r2(bw - 6)}" height="${r2(bh - 6)}" fill="${tok}" class="n-accent"/>`);
      } else {
        parts.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="2" class="n-body" fill="var(--um-text)" stroke="var(--um-text)" stroke-width="1.5"/>`);
        parts.push(`<rect x="${r2(bx + 2)}" y="${r2(by + 2)}" width="${r2(Math.max(2, bw - 4))}" height="${r2(Math.max(2, bh - 4))}" fill="${tok}" class="n-accent" opacity="0.45"/>`);
      }
      parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + h - 2)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(elName(n), 10, w + 16))}</text>`);
    } else {
      const cx = r2(x + w / 2), cy = r2(y + h / 2 - 6), r = r2(Math.min(w, h) / 2 - 12);
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" class="n-mask"/>`);
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.7"/>`);
      if (n.petriKind === 'sink') {
        parts.push(`<circle cx="${cx}" cy="${cy}" r="${r2(r - 4)}" fill="none" stroke="${tok}" stroke-width="1.1"/>`);
      }
      const k = Math.max(0, Math.floor(Number(n.tokens) || 0));
      const dots = k === 1 ? [[0, 0]]
        : k === 2 ? [[-6, 0], [6, 0]]
          : k === 3 ? [[0, -6], [-6, 5], [6, 5]]
            : k === 4 ? [[-6, -6], [6, -6], [-6, 6], [6, 6]] : [];
      if (dots.length) {
        dots.forEach(([dx, dy], di) => parts.push(`<circle cx="${r2(cx + dx)}" cy="${r2(cy + dy)}" r="4" fill="var(--um-text)"${di === 0 ? ' class="n-accent"' : ''}/>`));
      } else if (k > 4) {
        parts.push(`<circle cx="${r2(cx - 6)}" cy="${cy}" r="3.5" fill="var(--um-text)" class="n-accent"/><text x="${r2(cx + 6)}" y="${r2(cy + 3.5)}" text-anchor="middle" fill="var(--um-text)" style="font:700 10px var(--um-mono, monospace)">×${k}</text>`);
      } else {
        parts.push(`<circle cx="${cx}" cy="${r2(cy - r + 4)}" r="2" fill="${tok}" class="n-accent"/>`);
      }
      parts.push(`<text x="${cx}" y="${r2(y + h - 2)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(elName(n), 10, w + 14))}</text>`);
    }
    return `<g class="node proc-petri" data-id="${esc(n.id)}" data-shape="proc-petri" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['proc-petri'].ports = (n, side, k = 1) => portsOn(SHAPE['proc-petri'], n, side, k);

function PROC_petriGeo({ model, view, pos, memo }) {
  const I = PROC_IDX(model), shown = [...new Set(PROC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (PROC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const down = view.direction === 'down';
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = PROC_P(n), m = PROC_PETRI_TOK[n.type] || PROC_PETRI_TOK['petri.Place'];
    const d = {
      id, label: elName(n), type: n.type || 'petri.Place', k: m[1] === 'trans' || m[1] === 'timed' ? 'backend' : 'queue',
      shape: 'proc-petri', petriKind: m[1], down,
      tokens: p.tokens != null ? p.tokens : (n.type === 'petri.Place' ? 0 : 0),
      strokeVar: `var(${m[0]})`, fillVar: `color-mix(in srgb, var(${m[0]}) 11%, var(--um-panel))`,
      aria: `${PROC_WORD('Place', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['proc-petri'].size(d) };
  });
  const edges = PROC_EDGE_LIST(model, view, I).filter(e => PROC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = PROC_LINE_WORD('Arc', e), ep = PROC_P(e);
    const lbl = PROC_HAS(e.label) ? String(e.label).trim() : (ep.weight != null && Number(ep.weight) > 1 ? String(ep.weight) : undefined);
    const isInh = e.type === 'petri.InhibitorArc';
    return {
      id: e.id, _id: e.id, type: e.type || 'petri.Arc', from: e.from, to: e.to, label: lbl,
      end: isInh ? { from: 'none', to: 'proc-inhibitor' } : { from: 'none', to: 'arrow', ...(e.type === 'petri.ResetArc' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: down ? 'down' : 'right', gap: 50, rgap: 48, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    PROC_LEG('<circle cx="14" cy="8" r="6" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.5"/><circle cx="14" cy="8" r="2.2" fill="var(--um-text)"/>', 'Place & Token', 'Marking state holding tokens'),
    PROC_LEG('<rect x="11" y="2" width="6" height="12" fill="var(--um-text)"/>', 'Transition', 'Fires when input places marked'),
    PROC_LEG('<path d="M3 8H19" stroke="var(--um-muted)" stroke-width="1.4"/><circle cx="22" cy="8" r="3" fill="var(--um-stage-bg)" stroke="var(--um-muted)" stroke-width="1.4"/>', 'Inhibitor Arc', 'Blocks firing while place marked'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return PROC_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, PROC_GRID_VAL(model, view));
}

registerDiagramType('proc.petri-net', {
  title: 'Petri net (places, transitions & tokens)',
  pack: PROC_PACK,
  untyped: 'Place',
  untypedLine: 'Arc',
  elements: Object.keys(PROC_PETRI_TOK).map(type => ({ type, label: kindWord(type) })),
  lines: ['petri.Arc', 'petri.InhibitorArc', 'petri.ResetArc'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'petri.Place': [{ key: 'tokens', label: 'Tokens', kind: 'number' }],
    'petri.Arc': [{ key: 'weight', label: 'Weight', kind: 'number' }],
  },
  layout: PROC_petriGeo,
  validate(model, view) {
    const out = [], I = PROC_IDX(model), shown = new Set(PROC_ARR(view && view.nodeIds));
    const isPlace = t => t === 'petri.Place' || t === 'petri.SinkPlace';
    const isTrans = t => t === 'petri.Transition' || t === 'petri.TimedTransition';
    PROC_ARR(model && model.nodes).forEach((n, i) => {
      if (!PROC_OBJ(n) || isGone(n) || !shown.has(n.id) || !isPlace(n.type)) return;
      const tk = PROC_P(n).tokens;
      if (tk != null && (!Number.isInteger(Number(tk)) || Number(tk) < 0)) {
        out.push({ level: 'error', rule: 'petri-tokens-nonneg', path: `nodes[${i}].props.tokens`, ids: [n.id], message: `petri-tokens-nonneg: Place "${elName(n)}" tokens must be a non-negative integer` });
      }
    });
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const a = I.at.get(e.from), b = I.at.get(e.to);
      if (a && b && ((isPlace(a.type) && isPlace(b.type)) || (isTrans(a.type) && isTrans(b.type)))) {
        out.push({ level: 'error', rule: 'petri-bipartite', path: `edges[${i}]`, ids: [e.id, a.id, b.id], message: `petri-bipartite: arc "${e.id}" connects same-kind nodes (${a.type} -> ${b.type})` });
      }
    });
    return out;
  },
  rules: PROC_PETRI_RULES,
  word: PROC_WORD_HOOK('Place'),
  rows: PROC_ROWS_HOOK(['tokens']),
  text: PROC_TEXT_HOOK(),
  describe(model, viewId) {
    const v = PROC_ARR(model && model.views).find(x => PROC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = PROC_IDX(model), ids = PROC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Petri net of ${PROC_PLURAL(ids.length, 'node')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${PROC_WORD('Place', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'state-transition',
    enter(svg, _geo, opts) { return PROC_mEnter(svg, opts, 420); },
    interact: PROC_mFocusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = PROC_M_CLAMP01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : PROC_M_CLAMP01((u - p * 0.55) / 0.3);
        el.classList.toggle('um-wave', !reset && u >= p * 0.55 && u <= p * 0.55 + 0.25);
        PROC_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.28 + 0.72 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : PROC_M_CLAMP01((u - p * 0.55) / 0.3);
        PROC_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
    },
    story(model, viewId) {
      const I = PROC_IDX(model);
      const v = PROC_VIEW(model, viewId) || PROC_ARR(model && model.views)[0];
      const nodes = PROC_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const places = nodes.filter(n => n.type === 'petri.Place' || n.type === 'petri.SinkPlace').map(n => n.id);
      const trans = nodes.filter(n => n.type === 'petri.Transition' || n.type === 'petri.TimedTransition').map(n => n.id);
      const steps = [
        places.length ? { focus: places, title: 'Initial Marking Places', caption: `${PROC_PLURAL(places.length, 'place')} holding token markings.` } : null,
        trans.length ? { focus: trans, title: 'Enabled Transitions', caption: `${PROC_PLURAL(trans.length, 'transition')} firing tokens across arcs.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'petri'}-firing`, title: `${labelOr(v && v.title, 'Petri Net')} — Firing`, steps } : null;
    },
  },
  edits: PROC_edits('petri.Place', 'petri.Arc'),
});

/* ============================================================================
   4. proc.sipoc — Six Sigma SIPOC 5-Column Diagram
   ============================================================================ */
const PROC_SIPOC_COLS = [
  ['sipoc.Supplier', 0, 'S', 'Supplier', '--um-slate'],
  ['sipoc.Input', 1, 'I', 'Input', '--um-green'],
  ['sipoc.Process', 2, 'P', 'Process', '--um-cyan'],
  ['sipoc.Output', 3, 'O', 'Output', '--um-amber'],
  ['sipoc.Customer', 4, 'C', 'Customer', '--um-violet'],
];
const PROC_SIPOC_RULES = {
  'sipoc-five-columns': 'SIPOC diagram should populate Supplier, Input, Process, Output, and Customer stages',
  'sipoc-forward-flow': 'SIPOC flows progress S -> I -> P -> O -> C unless marked Feedback',
};
SHAPE['proc-sipoc'] = {
  size(n) {
    const ls = PROC_WRAP(elName(n), 11.5, 134, 2);
    return { w: 156, h: Math.max(46, 22 + ls.length * 15 + (PROC_HAS(n.sub) ? 14 : 0)), ls };
  },
  out: boxOut(7),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n;
    const ls = n.ls || PROC_WRAP(elName(n), 11.5, 134, 2);
    const tok = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-cyan) 11%, var(--um-panel))';
    const parts = [
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="7" class="n-mask"/>`,
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="7" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.4"/>`,
      `<rect x="${r2(x + 1)}" y="${r2(y + 6)}" width="3" height="${r2(h - 12)}" rx="1.5" fill="${tok}" class="n-accent"/>`,
      `<text x="${r2(x + 11)}" y="${r2(y + 14)}" class="c-st" fill="${tok}" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.tag || 'SIPOC')}</text>`,
    ];
    ls.forEach((l, i) => parts.push(`<text x="${r2(x + 11)}" y="${r2(y + 29 + i * 15)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 11.5px var(--um-sans, sans-serif)">${esc(l)}</text>`));
    if (PROC_HAS(n.sub)) parts.push(`<text x="${r2(x + 11)}" y="${r2(y + h - 6)}" class="c-sub" fill="var(--um-muted)" style="font:400 9px var(--um-mono, monospace)">${esc(fit(n.sub, 9, w - 22))}</text>`);
    return `<g class="node proc-sipoc" data-id="${esc(n.id)}" data-shape="proc-sipoc" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['proc-sipoc'].ports = (n, side, k = 1) => portsOn(SHAPE['proc-sipoc'], n, side, k);

function PROC_sipocGeo({ model, view, pos }) {
  const I = PROC_IDX(model), shown = [...new Set(PROC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const down = view.direction === 'down';
  const stageMeta = t => PROC_SIPOC_COLS.find(c => c[0] === t) || PROC_SIPOC_COLS[2];
  const byCol = new Map(PROC_SIPOC_COLS.map(c => [c[1], []]));
  const nodes = [];
  shown.forEach(id => {
    const n = I.at.get(id), p = PROC_P(n), m = stageMeta(n.type);
    const pin = PROC_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : null;
    const col = pin ? Math.max(0, Math.min(4, Math.round(pin[0]))) : m[1];
    const d = {
      id, label: elName(n), type: n.type || 'sipoc.Process', k: 'backend', shape: 'proc-sipoc',
      tag: m[3].toUpperCase(), sub: p.spec || p.sla || '',
      strokeVar: `var(${m[4]})`, fillVar: `color-mix(in srgb, var(${m[4]}) 11%, var(--um-panel))`,
      aria: `${PROC_WORD('Process', n)} ${elName(n)}`, col, row: pin ? Math.max(0, Math.round(pin[1])) : byCol.get(col).length,
    };
    const sz = SHAPE['proc-sipoc'].size(d);
    const node = { ...d, w: sz.w, h: sz.h, ls: sz.ls };
    byCol.get(col).push(node);
    nodes.push(node);
  });
  const colW = 182, rowH = 74, padX = 20, padY = 64;
  const colBoxes = [];
  PROC_SIPOC_COLS.forEach(([, cIdx, letter, title, tok]) => {
    const list = (byCol.get(cIdx) || []).sort((a, b) => a.row - b.row);
    const taken = new Set();
    list.forEach(n => { while (taken.has(n.row)) n.row++; taken.add(n.row); });
    list.forEach(n => {
      n.x = r2(down ? padX + n.row * colW : padX + cIdx * colW + (colW - n.w) / 2);
      n.y = r2(down ? padY + cIdx * rowH : padY + n.row * rowH);
    });
    const bx = down ? padX - 8 : padX + cIdx * colW + 4;
    const by = down ? padY + cIdx * rowH - 8 : 16;
    const bw = down ? Math.max(220, list.length * colW + 16) : colW - 8;
    const bh = down ? rowH - 4 : Math.max(140, (list.length ? maxOf(list.map(x => x.y + x.h), 140) + 16 : 140));
    colBoxes.push({ letter, title, tok, x: r2(bx), y: r2(by), w: r2(bw), h: r2(bh), down });
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const shownSet = new Set(shown);
  const edges = PROC_EDGE_LIST(model, view, I).filter(e => PROC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const s = byId[e.from], t = byId[e.to], lw = PROC_LINE_WORD('Flow', e);
    const lbl = PROC_HAS(e.label) ? String(e.label).trim() : undefined;
    const x1 = r2(s.x + s.w), y1 = r2(s.y + s.h / 2), x2 = r2(t.x), y2 = r2(t.y + t.h / 2);
    const mx = r2((x1 + x2) / 2);
    const pts = Math.abs(y1 - y2) < 2 ? [[x1, y1], [x2, y2]] : [[x1, y1], [mx, y1], [mx, y2], [x2, y2]];
    const lwPx = lbl ? Math.ceil(textW(lbl, 10) + 10) : 0;
    const lblBox = lbl ? { text: lbl, x: r2(mx - lwPx / 2), y: r2((y1 + y2) / 2 - 9), w: lwPx, h: 18 } : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'sipoc.Flow', from: e.from, to: e.to, s, t, fs: 'R', ts: 'L', p1: pts[0], p2: pts.at(-1), pts,
      label: lbl, ...(lblBox ? { lbl: lblBox } : {}), end: { from: 'none', to: 'arrow', ...(e.type === 'sipoc.Feedback' ? { dashed: true } : {}) },
      aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(s)} to ${elName(t)}`,
    };
  });
  const maxX = Math.max(920, maxOf(colBoxes.map(b => b.x + b.w), 0), maxOf(nodes.map(n => n.x + n.w), 0)) + 20;
  const maxY = Math.max(240, maxOf(colBoxes.map(b => b.y + b.h), 0), maxOf(nodes.map(n => n.y + n.h), 0)) + 20;
  const bounds = { x: 0, y: 0, w: r2(maxX), h: r2(maxY) };
  const legend = [
    PROC_LEG('<path d="M2 2H22L26 8L22 14H2L6 8Z" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'SIPOC Column', 'Synchronized S-I-P-O-C stages'),
    PROC_LEG('<path d="M2 8H20" stroke="var(--um-muted)" stroke-width="1.4"/><path d="M18 4L25 8L18 12Z" fill="var(--um-muted)"/>', 'Cross-Stage Flow', 'Handoff across SIPOC columns'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return PROC_snapGeo({ nodes, edges, groups: [], families: [], lanes: [], byId, bounds, map: false, legend, slots, order: [...nodes.map(n => n.id), ...edges.map(e => e.id)], procSipocCols: colBoxes }, PROC_GRID_VAL(model, view));
}

registerDiagramType('proc.sipoc', {
  title: 'Six Sigma SIPOC diagram',
  pack: PROC_PACK,
  untyped: 'Process',
  untypedLine: 'Flow',
  elements: PROC_SIPOC_COLS.map(([type, , , label]) => ({ type, label })),
  lines: ['sipoc.Flow', 'sipoc.Feedback'].map(type => ({ type, label: kindWord(type) })),
  props: Object.fromEntries(PROC_SIPOC_COLS.map(([t]) => [t, [{ key: 'spec', label: 'Spec / SLA', kind: 'text' }]])),
  layout: { run: (m, v, ctx) => PROC_sipocGeo({ model: m, view: v, pos: (ctx && ctx.pos) || {} }), rank: false },
  draw(g) {
    const cols = PROC_ARR(g.procSipocCols);
    if (!cols.length) return { under: '', over: '' };
    const svg = cols.map(c => {
      const hdrH = 34;
      const chev = `M${c.x} ${c.y}H${r2(c.x + c.w - 10)}L${r2(c.x + c.w)} ${r2(c.y + hdrH / 2)}L${r2(c.x + c.w - 10)} ${r2(c.y + hdrH)}H${c.x}Z`;
      return `<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="7" fill="color-mix(in srgb, var(${c.tok}) 5%, var(--um-panel))" stroke="var(--um-border)" stroke-width="1"/>`
        + `<path d="${chev}" fill="color-mix(in srgb, var(${c.tok}) 16%, var(--um-panel))" stroke="var(${c.tok})" stroke-width="1.3"/>`
        + `<text x="${r2(c.x + c.w / 2)}" y="${r2(c.y + 21)}" text-anchor="middle" fill="var(${c.tok})" style="font:700 11.5px var(--um-sans, sans-serif)">${esc(c.letter)} · ${esc(c.title)}</text>`;
    }).join('');
    return { under: `<g class="proc-sipoc-cols">${svg}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = PROC_IDX(model), shown = new Set(PROC_ARR(view && view.nodeIds));
    const rankOf = new Map(PROC_SIPOC_COLS.map(c => [c[0], c[1]]));
    const present = new Set([...shown].map(id => I.at.get(id)?.type).filter(t => rankOf.has(t)));
    if (present.size < 5) {
      out.push({ level: 'warning', rule: 'sipoc-five-columns', path: 'views[0].nodeIds', ids: [...shown], message: `sipoc-five-columns: SIPOC view has ${present.size} of 5 stages populated` });
    }
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to) || e.type === 'sipoc.Feedback') return;
      const a = rankOf.get(I.at.get(e.from)?.type), b = rankOf.get(I.at.get(e.to)?.type);
      if (a != null && b != null && a > b) {
        out.push({ level: 'warning', rule: 'sipoc-forward-flow', path: `edges[${i}]`, ids: [e.id], message: `sipoc-forward-flow: flow "${e.id}" runs backwards from stage ${a} to ${b}` });
      }
    });
    return out;
  },
  rules: PROC_SIPOC_RULES,
  word: PROC_WORD_HOOK('Process'),
  rows: PROC_ROWS_HOOK(['spec']),
  text: PROC_TEXT_HOOK(),
  describe(model, viewId) {
    const v = PROC_ARR(model && model.views).find(x => PROC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = PROC_IDX(model), ids = PROC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Six Sigma SIPOC diagram of ${PROC_PLURAL(ids.length, 'item')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${PROC_WORD('Process', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'timeline-sweep',
    enter(svg, _geo, opts) { return PROC_mEnter(svg, opts, 440); },
    interact: PROC_mFocusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = PROC_M_CLAMP01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset) { PROC_M_STY(el, 'opacity', '1'); return; }
        const p = n ? (n.col || 0) / 4 : 0;
        const f = PROC_M_CLAMP01((u - p * 0.65) / 0.28);
        PROC_M_STY(el, 'opacity', String(r2(0.24 + 0.76 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : PROC_M_CLAMP01((u - p * 0.6) / 0.3);
        PROC_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const I = PROC_IDX(model);
      const v = PROC_VIEW(model, viewId) || PROC_ARR(model && model.views)[0];
      const nodes = PROC_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const si = nodes.filter(n => n.type === 'sipoc.Supplier' || n.type === 'sipoc.Input').map(n => n.id);
      const pr = nodes.filter(n => n.type === 'sipoc.Process').map(n => n.id);
      const oc = nodes.filter(n => n.type === 'sipoc.Output' || n.type === 'sipoc.Customer').map(n => n.id);
      const steps = [
        si.length ? { focus: si, title: 'Suppliers & Inputs', caption: 'Upstream providers and required process inputs.' } : null,
        pr.length ? { focus: pr, title: 'Core Process Steps', caption: 'Value-adding process activities transforming inputs.' } : null,
        oc.length ? { focus: oc, title: 'Outputs & Customers', caption: 'Delivered outputs meeting customer CTQ specs.' } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'sipoc'}-sweep`, title: `${labelOr(v && v.title, 'SIPOC')} — Sweep`, steps } : null;
    },
  },
  edits: PROC_edits('sipoc.Process', 'sipoc.Flow'),
});

/* ============================================================================
   5. proc.cmmn — Case Management Model & Notation (CMMN)
   ============================================================================ */
const PROC_CMMN_TOK = {
  'cmmn.HumanTask': ['HUMAN TASK', '--um-cyan', 'actor'],
  'cmmn.ProcessTask': ['PROCESS TASK', '--um-green', 'auto'],
  'cmmn.CaseTask': ['CASE TASK', '--um-violet', 'artifact'],
  'cmmn.Milestone': ['MILESTONE', '--um-amber', 'stadium'],
  'cmmn.EventListener': ['LISTENER', '--um-rose', 'circle'],
  'cmmn.Stage': ['STAGE', '--um-violet', 'chamfer'],
};
const PROC_CMMN_RULES = {
  'cmmn-case-plan': 'CMMN case tasks and milestones belong to a CasePlanModel or Stage when one is present',
  'cmmn-sentry-target': 'Entry and Exit sentries attach cleanly between case items',
};
SHAPE['proc-cmmn-folder'] = {
  titleLh: 16,
  frame: f => {
    const tw = Math.min(180, Math.max(96, Math.round(textW(f.title || f.label || f.id, 10.5) + 28))), th = 18;
    const d = `M${r2(f.x)} ${r2(f.y + th)}V${r2(f.y + 4)}A4 4 0 0 1 ${r2(f.x + 4)} ${r2(f.y)}H${r2(f.x + tw - 6)}L${r2(f.x + tw + 6)} ${r2(f.y + th)}H${r2(f.x + f.w - 6)}A6 6 0 0 1 ${r2(f.x + f.w)} ${r2(f.y + th + 6)}V${r2(f.y + f.h - 6)}A6 6 0 0 1 ${r2(f.x + f.w - 6)} ${r2(f.y + f.h)}H${r2(f.x + 6)}A6 6 0 0 1 ${r2(f.x)} ${r2(f.y + f.h - 6)}Z`;
    return `<path class="family-box" d="${d}" fill="color-mix(in srgb, var(--um-cyan) 6%, var(--um-panel))" stroke="var(--um-border-2)" stroke-width="1.5"${f.dashed ? ' stroke-dasharray="6 4"' : ''}/>`
      + `<path d="M${r2(f.x)} ${r2(f.y + th)}H${r2(f.x + tw + 6)}" stroke="var(--um-cyan)" stroke-width="1.4" class="n-accent"/>`
      + `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + th + 16)}" fill="var(--um-text)" style="font:700 11px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(f.title || f.label || f.id, 11, Math.max(24, f.w - 24)))}</text>`;
  },
};
const PROC_CMMN_STAD = PRIMITIVES.stadium();
const PROC_CMMN_CHAMF = PRIMITIVES.chamferRect({ ch: 10, corners: 'all' });
function PROC_cmmnParts(n) {
  if (n.cmmnKind === 'circle') return { w: 72, h: 66, ls: [fit(elName(n), 10, 68)] };
  const ls = PROC_WRAP(elName(n), 11.5, 146, 2);
  const w = Math.ceil(PROC_CLAMP(Math.max(152, widest(ls, l => textW(l, 11.5)) + 44), 152, 232));
  const h = Math.ceil(28 + ls.length * 15 + (PROC_HAS(n.sub) ? 14 : 0));
  return { w, h, ls };
}
SHAPE['proc-cmmn'] = {
  size: n => { const p = PROC_cmmnParts(n); return { w: p.w, h: p.h }; },
  out(n, d = 0) {
    if (n.cmmnKind === 'stadium') return PROC_CMMN_STAD.out(n, d);
    if (n.cmmnKind === 'chamfer') return PROC_CMMN_CHAMF.out(n, d);
    return boxOut(8)(n, d);
  },
  face: n => [n.y, n.y + n.h],
  inset: (n, s, t) => (n.cmmnKind === 'stadium' ? PROC_CMMN_STAD.inset(n, s, t) : n.cmmnKind === 'chamfer' ? PROC_CMMN_CHAMF.inset(n, s, t) : 0),
  draw(n) {
    const P = PROC_cmmnParts(n), { x, y, w, h } = n;
    const tok = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-cyan) 11%, var(--um-panel))';
    const parts = [];
    if (n.cmmnKind === 'circle') {
      const cx = r2(x + w / 2), cy = r2(y + 24), r = 18;
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" class="n-mask"/>`);
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.5"/>`);
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r2(r - 4)}" fill="none" stroke="${tok}" stroke-width="1" class="n-accent"/>`);
      parts.push(`<text x="${cx}" y="${r2(y + h - 4)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10px var(--um-sans, sans-serif)">${esc(P.ls[0])}</text>`);
    } else {
      const out = SHAPE['proc-cmmn'].out(n, 0);
      parts.push(`<path d="${out}" class="n-mask"/>`);
      parts.push(`<path d="${out}" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.5"${n.discretionary ? ' stroke-dasharray="5 3"' : ''}/>`);
      if (n.glyph) parts.push(drawPackGlyph(n.glyph, x + w - 22, y + 6, 13, { color: tok, className: 'n-accent' }));
      else parts.push(`<rect x="${r2(x + 12)}" y="${r2(y + 5)}" width="16" height="3" rx="1.5" fill="${tok}" class="n-accent"/>`);
      parts.push(`<text x="${r2(x + 14)}" y="${r2(y + 15)}" class="c-st" fill="${tok}" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.tag || 'TASK')}</text>`);
      P.ls.forEach((l, i) => parts.push(`<text x="${r2(x + 14)}" y="${r2(y + 31 + i * 15)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 11.5px var(--um-sans, sans-serif)">${esc(l)}</text>`));
      if (PROC_HAS(n.sub)) parts.push(`<text x="${r2(x + 14)}" y="${r2(y + h - 6)}" class="c-sub" fill="var(--um-muted)" style="font:400 9px var(--um-mono, monospace)">${esc(fit(n.sub, 9, w - 28))}</text>`);
    }
    return `<g class="node proc-cmmn" data-id="${esc(n.id)}" data-shape="proc-cmmn" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['proc-cmmn'].ports = (n, side, k = 1) => portsOn(SHAPE['proc-cmmn'], n, side, k);

function PROC_cmmnGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = PROC_buildBoxes(model, view, new Set(['cmmn.CasePlanModel', 'cmmn.Stage']), n => ({
    shape: n.type === 'cmmn.CasePlanModel' ? 'proc-cmmn-folder' : 'proc-group',
    strokeVar: n.type === 'cmmn.CasePlanModel' ? 'var(--um-cyan)' : 'var(--um-violet)',
    fillVar: n.type === 'cmmn.Stage' ? 'var(--um-violet-f)' : undefined,
    dashed: n.type === 'cmmn.Stage' && !!PROC_P(n).discretionary,
  }));
  const shownSet = new Set(shown), P = id => (PROC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = PROC_P(n), m = PROC_CMMN_TOK[n.type] || PROC_CMMN_TOK['cmmn.HumanTask'];
    const d = {
      id, label: elName(n), type: n.type || 'cmmn.HumanTask', k: 'backend', shape: 'proc-cmmn',
      cmmnKind: m[2] === 'stadium' ? 'stadium' : m[2] === 'chamfer' ? 'chamfer' : m[2] === 'circle' ? 'circle' : 'rect',
      glyph: m[2] === 'actor' || m[2] === 'auto' || m[2] === 'artifact' ? m[2] : null,
      tag: m[0], discretionary: !!p.discretionary, sub: p.role || p.condition || '',
      strokeVar: `var(${m[1]})`, fillVar: `color-mix(in srgb, var(${m[1]}) 11%, var(--um-panel))`,
      aria: `${PROC_WORD('Human Task', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['proc-cmmn'].size(d) };
  });
  const edges = PROC_EDGE_LIST(model, view, I).filter(e => PROC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = PROC_LINE_WORD('Entry Sentry', e), lbl = PROC_HAS(e.label) ? String(e.label).trim() : undefined;
    const end = e.type === 'cmmn.ExitSentry'
      ? { from: 'none', to: 'proc-sentry-exit' }
      : e.type === 'cmmn.Discretionary'
        ? { from: 'none', to: 'open', dashed: true }
        : { from: 'none', to: 'proc-sentry-entry' };
    return {
      id: e.id, _id: e.id, type: e.type || 'cmmn.EntrySentry', from: e.from, to: e.to, label: lbl, end, cut: 240,
      aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 50, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    PROC_LEG('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Case Task', 'Human, Process, or Case task'),
    PROC_LEG('<path d="M2 8H15" stroke="var(--um-muted)" stroke-width="1.4"/><path d="M15 8L20 4L25 8L20 12Z" fill="var(--um-stage-bg)" stroke="var(--um-muted)" stroke-width="1.3"/>', 'Entry / Exit Sentry', 'Hollow entry & filled exit criteria'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return PROC_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, PROC_GRID_VAL(model, view));
}

registerDiagramType('proc.cmmn', {
  title: 'case management (CMMN)',
  pack: PROC_PACK,
  untyped: 'Human Task',
  untypedLine: 'Entry Sentry',
  elements: ['cmmn.CasePlanModel', ...Object.keys(PROC_CMMN_TOK)].map(type => ({ type, label: kindWord(type) })),
  lines: ['cmmn.EntrySentry', 'cmmn.ExitSentry', 'cmmn.Discretionary', 'cmmn.OnPart'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'cmmn.HumanTask': [{ key: 'role', label: 'Case Role', kind: 'text' }, { key: 'discretionary', label: 'Discretionary', kind: 'bool' }],
    'cmmn.Milestone': [{ key: 'condition', label: 'Condition', kind: 'text' }],
  },
  boxes: (model, view) => PROC_buildBoxes(model, view, new Set(['cmmn.CasePlanModel', 'cmmn.Stage'])).boxes,
  layout: PROC_cmmnGeo,
  validate(model, view) {
    const out = [], I = PROC_IDX(model), shown = new Set(PROC_ARR(view && view.nodeIds));
    const hasPlan = [...shown].some(id => I.at.get(id)?.type === 'cmmn.CasePlanModel');
    if (hasPlan) {
      PROC_ARR(model && model.nodes).forEach((n, i) => {
        if (!PROC_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type === 'cmmn.CasePlanModel') return;
        if (!n.parent || !shown.has(n.parent)) {
          out.push({ level: 'warning', rule: 'cmmn-case-plan', path: `nodes[${i}]`, ids: [n.id], message: `cmmn-case-plan: "${elName(n)}" is outside CasePlanModel` });
        }
      });
    }
    return out;
  },
  rules: PROC_CMMN_RULES,
  word: PROC_WORD_HOOK('Human Task'),
  rows: PROC_ROWS_HOOK(['role', 'condition', 'discretionary']),
  text: PROC_TEXT_HOOK(),
  describe(model, viewId) {
    const v = PROC_ARR(model && model.views).find(x => PROC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = PROC_IDX(model), ids = PROC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a CMMN case model of ${PROC_PLURAL(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${PROC_WORD('Human Task', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'state-transition',
    enter(svg, _geo, opts) { return PROC_mEnter(svg, opts, 440); },
    interact: PROC_mFocusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = PROC_M_CLAMP01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byDataId = new Map();
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id');
        if (id != null && !byDataId.has(id)) byDataId.set(id, el);
      });
      nodes.forEach((n, i) => {
        const el = byDataId.get(n.id);
        if (!el) return;
        const p = i / Math.max(1, nodes.length);
        const f = reset ? 1 : PROC_M_CLAMP01((u - p * 0.55) / 0.3);
        PROC_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : PROC_M_CLAMP01((u - p * 0.55) / 0.3);
        PROC_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const I = PROC_IDX(model);
      const v = PROC_VIEW(model, viewId) || PROC_ARR(model && model.views)[0];
      const nodes = PROC_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const tasks = nodes.filter(n => n.type === 'cmmn.HumanTask' || n.type === 'cmmn.ProcessTask' || n.type === 'cmmn.CaseTask').map(n => n.id);
      const miles = nodes.filter(n => n.type === 'cmmn.Milestone' || n.type === 'cmmn.EventListener').map(n => n.id);
      const steps = [
        tasks.length ? { focus: tasks, title: 'Discretionary & Required Tasks', caption: `${PROC_PLURAL(tasks.length, 'case task')} unlocked by entry sentries.` } : null,
        miles.length ? { focus: miles, title: 'Case Milestones & Listeners', caption: `${PROC_PLURAL(miles.length, 'milestone')} marking case progress.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'cmmn'}-case`, title: `${labelOr(v && v.title, 'CMMN')} — Case Flow`, steps } : null;
    },
  },
  edits: PROC_edits('cmmn.HumanTask', 'cmmn.EntrySentry'),
});

/* ============================================================================
   6. proc.epc — Event-Driven Process Chain (EPC)
   ============================================================================ */
const PROC_EPC_TOK = {
  'epc.Event': ['EVENT', '--um-rose', 'hex'],
  'epc.Function': ['FUNCTION', '--um-green', 'stadium'],
  'epc.And': ['∧', '--um-amber', 'gate'],
  'epc.Or': ['∨', '--um-amber', 'gate'],
  'epc.Xor': ['×', '--um-amber', 'gate'],
  'epc.OrgUnit': ['ORG', '--um-cyan', 'stadium'],
  'epc.DataObject': ['DATA', '--um-violet', 'doc'],
};
const PROC_EPC_RULES = {
  'epc-alternation': 'EPC Events and Functions should alternate along control flow (optionally via logic connectors)',
  'epc-start-end-event': 'EPC process should begin with an Event node',
};
const PROC_EPC_PRIMS = {
  hex: PRIMITIVES.elongatedHex({ point: 14 }),
  stadium: PRIMITIVES.stadium(),
  doc: PRIMITIVES.foldedDoc({ fold: 12 }),
};
function PROC_epcParts(n) {
  if (n.epcKind === 'gate') return { w: 46, h: 46, ls: [] };
  const ls = PROC_WRAP(elName(n), 11.5, 146, 2);
  const w = Math.ceil(PROC_CLAMP(Math.max(146, widest(ls, l => textW(l, 11.5)) + 48), 146, 234));
  const h = Math.ceil(26 + ls.length * 15);
  return { w, h, ls };
}
SHAPE['proc-epc'] = {
  size: n => { const p = PROC_epcParts(n); return { w: p.w, h: p.h }; },
  out(n, d = 0) {
    if (n.epcKind === 'gate') {
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, r = Math.min(n.w, n.h) / 2 + d;
      return `M${r2(cx - r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx + r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx - r)} ${r2(cy)}Z`;
    }
    return (PROC_EPC_PRIMS[n.epcKind] || PROC_EPC_PRIMS.stadium).out(n, d);
  },
  face: n => [n.y, n.y + n.h],
  inset(n, side, t) {
    if (n.epcKind === 'gate') {
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, r = Math.min(n.w, n.h) / 2;
      if (side === 'L') return Math.max(0, (cx - n.x) - (Math.abs(t - cy) <= r ? Math.sqrt(Math.max(0, r * r - (t - cy) ** 2)) : 0));
      if (side === 'R') return Math.max(0, (n.x + n.w - cx) - (Math.abs(t - cy) <= r ? Math.sqrt(Math.max(0, r * r - (t - cy) ** 2)) : 0));
      if (side === 'T') return Math.max(0, (cy - n.y) - (Math.abs(t - cx) <= r ? Math.sqrt(Math.max(0, r * r - (t - cx) ** 2)) : 0));
      return Math.max(0, (n.y + n.h - cy) - (Math.abs(t - cx) <= r ? Math.sqrt(Math.max(0, r * r - (t - cx) ** 2)) : 0));
    }
    return (PROC_EPC_PRIMS[n.epcKind] || PROC_EPC_PRIMS.stadium).inset(n, side, t);
  },
  draw(n) {
    const P = PROC_epcParts(n), { x, y, w, h } = n;
    const tok = n.strokeVar || 'var(--um-green)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-green) 11%, var(--um-panel))';
    const parts = [];
    if (n.epcKind === 'gate') {
      const cx = r2(x + w / 2), cy = r2(y + h / 2), r = r2(Math.min(w, h) / 2);
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" class="n-mask"/>`);
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.7"/>`);
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r2(r - 4)}" fill="none" stroke="${tok}" stroke-width="1" class="n-accent"/>`);
      parts.push(`<text x="${cx}" y="${r2(cy + 5)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:700 15px var(--um-sans, sans-serif)">${esc(n.gateSym || '∧')}</text>`);
    } else {
      const out = SHAPE['proc-epc'].out(n, 0);
      const P0 = PROC_EPC_PRIMS[n.epcKind];
      parts.push(`<path d="${out}" class="n-mask"/>`);
      parts.push(`<path d="${out}" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.5"/>`);
      if (P0 && P0.det) parts.push(P0.det(n, tok, fill));
      else parts.push(`<rect x="${r2(x + 14)}" y="${r2(y + 5)}" width="14" height="3" rx="1.5" fill="${tok}" class="n-accent"/>`);
      parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + 15)}" text-anchor="middle" class="c-st" fill="${tok}" style="font:700 8px var(--um-mono, monospace)">${esc(n.tag || 'EPC')}</text>`);
      P.ls.forEach((l, i) => parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + 30 + i * 15)}" text-anchor="middle" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 11.5px var(--um-sans, sans-serif)">${esc(l)}</text>`));
    }
    return `<g class="node proc-epc" data-id="${esc(n.id)}" data-shape="proc-epc" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['proc-epc'].ports = (n, side, k = 1) => portsOn(SHAPE['proc-epc'], n, side, k);

function PROC_epcGeo({ model, view, pos, memo }) {
  const I = PROC_IDX(model), shown = [...new Set(PROC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (PROC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), m = PROC_EPC_TOK[n.type] || PROC_EPC_TOK['epc.Function'];
    const d = {
      id, label: elName(n), type: n.type || 'epc.Function', k: n.type === 'epc.Event' ? 'queue' : 'backend',
      shape: 'proc-epc', epcKind: m[2], gateSym: m[0], tag: m[0],
      strokeVar: `var(${m[1]})`, fillVar: `color-mix(in srgb, var(${m[1]}) 11%, var(--um-panel))`,
      aria: `${PROC_WORD('Function', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['proc-epc'].size(d) };
  });
  const edges = PROC_EDGE_LIST(model, view, I).filter(e => PROC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = PROC_LINE_WORD('Control Flow', e), lbl = PROC_HAS(e.label) ? String(e.label).trim() : undefined;
    const isAssoc = e.type === 'epc.OrgAssign' || e.type === 'epc.DataLink';
    return {
      id: e.id, _id: e.id, type: e.type || 'epc.ControlFlow', from: e.from, to: e.to, label: lbl,
      end: isAssoc ? { from: 'none', to: 'none', dashed: true } : { from: 'none', to: 'arrow' },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 48, rgap: 48, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    PROC_LEG('<path d="M6 2H22L26 8L22 14H6L2 8Z" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', 'Event', 'Hexagonal passive state trigger'),
    PROC_LEG('<rect x="3" y="2" width="22" height="12" rx="6" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Function', 'Active task or activity'),
    PROC_LEG('<circle cx="14" cy="8" r="6" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'Logic Connector', 'AND (∧), OR (∨), XOR (×) split/join'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return PROC_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, PROC_GRID_VAL(model, view));
}

registerDiagramType('proc.epc', {
  title: 'Event-Driven Process Chain (EPC)',
  pack: PROC_PACK,
  untyped: 'Function',
  untypedLine: 'Control Flow',
  elements: Object.keys(PROC_EPC_TOK).map(type => ({ type, label: kindWord(type) })),
  lines: ['epc.ControlFlow', 'epc.OrgAssign', 'epc.DataLink'].map(type => ({ type, label: kindWord(type) })),
  props: { 'epc.Function': [{ key: 'system', label: 'IT System', kind: 'text' }] },
  flowRole: e => (!PROC_OBJ(e) ? null : (e.type === 'epc.OrgAssign' || e.type === 'epc.DataLink') ? 'dep' : 'branch'),
  zoneOf: x => (!PROC_OBJ(x) ? null : (x.type === 'epc.OrgUnit' || x.type === 'epc.DataObject') ? 'under' : null),
  layout: PROC_epcGeo,
  validate(model, view) {
    const out = [], I = PROC_IDX(model), shown = new Set(PROC_ARR(view && view.nodeIds));
    const hasEvent = [...shown].some(id => I.at.get(id)?.type === 'epc.Event');
    if (shown.size > 0 && !hasEvent) {
      out.push({ level: 'warning', rule: 'epc-start-end-event', path: 'views[0].nodeIds', ids: [...shown], message: 'epc-start-end-event: EPC chain should include at least one Event' });
    }
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to) || (e.type && e.type !== 'epc.ControlFlow')) return;
      const a = I.at.get(e.from), b = I.at.get(e.to);
      if (a && b && ((a.type === 'epc.Event' && b.type === 'epc.Event') || (a.type === 'epc.Function' && b.type === 'epc.Function'))) {
        out.push({ level: 'warning', rule: 'epc-alternation', path: `edges[${i}]`, ids: [e.id, a.id, b.id], message: `epc-alternation: EPC control flow directly connects ${a.type} to ${b.type}` });
      }
    });
    return out;
  },
  rules: PROC_EPC_RULES,
  word: PROC_WORD_HOOK('Function'),
  rows: PROC_ROWS_HOOK(['system']),
  text: PROC_TEXT_HOOK(),
  describe(model, viewId) {
    const v = PROC_ARR(model && model.views).find(x => PROC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = PROC_IDX(model), ids = PROC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an Event-Driven Process Chain of ${PROC_PLURAL(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${PROC_WORD('Function', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) { return PROC_mEnter(svg, opts, 440); },
    interact: PROC_mFocusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = PROC_M_CLAMP01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : PROC_M_CLAMP01((u - p * 0.55) / 0.3);
        PROC_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.24 + 0.76 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : PROC_M_CLAMP01((u - p * 0.55) / 0.3);
        PROC_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
      PROC_mScrubPackets(svg, geo, u);
    },
    story(model, viewId) {
      const I = PROC_IDX(model);
      const v = PROC_VIEW(model, viewId) || PROC_ARR(model && model.views)[0];
      const nodes = PROC_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const evts = nodes.filter(n => n.type === 'epc.Event').map(n => n.id);
      const funcs = nodes.filter(n => n.type === 'epc.Function').map(n => n.id);
      const steps = [
        evts.length ? { focus: evts, title: 'Triggering & Outcome Events', caption: `${PROC_PLURAL(evts.length, 'EPC event')} guarding process states.` } : null,
        funcs.length ? { focus: funcs, title: 'Executed Functions', caption: `${PROC_PLURAL(funcs.length, 'EPC function')} carrying out business work.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'epc'}-chain`, title: `${labelOr(v && v.title, 'EPC')} — Chain`, steps } : null;
    },
  },
  edits: PROC_edits('epc.Function', 'epc.ControlFlow'),
});

/* ============================================================================
   7. proc.idef0 — IDEF0 Functional Modeling (ICOM)
   ============================================================================ */
const PROC_IDEF0_TOK = {
  'idef0.Function': ['FUNCTION', '--um-cyan'],
  'idef0.Input': ['INPUT', '--um-green'],
  'idef0.Control': ['CONTROL', '--um-amber'],
  'idef0.Mechanism': ['MECHANISM', '--um-violet'],
  'idef0.Output': ['OUTPUT', '--um-orange'],
};
const PROC_IDEF0_RULES = {
  'idef0-icom-sides': 'IDEF0 Functions should have at least one Control or Output arrow',
  'idef0-node-number': 'IDEF0 Function boxes carry a hierarchical node number (e.g. A1, A2)',
};
SHAPE['proc-idef0'] = {
  size(n) {
    if (n.isFunc) {
      const ls = PROC_WRAP(elName(n), 12, 146, 2);
      return { w: Math.ceil(PROC_CLAMP(Math.max(156, widest(ls, l => textW(l, 12)) + 34), 156, 210)), h: Math.max(66, 32 + ls.length * 16), ls };
    }
    const ls = PROC_WRAP(elName(n), 10.5, 118, 2);
    return { w: Math.ceil(PROC_CLAMP(Math.max(116, widest(ls, l => textW(l, 10.5)) + 24), 116, 168)), h: Math.max(38, 18 + ls.length * 14), ls };
  },
  out: boxOut(0),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n;
    const ls = n.ls || PROC_WRAP(elName(n), n.isFunc ? 12 : 10.5, w - 24, 2);
    const tok = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-cyan) 10%, var(--um-panel))';
    const parts = [];
    if (n.isFunc) {
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="0" class="n-mask"/>`);
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="0" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.7"/>`);
      parts.push(`<circle cx="${r2(x + w / 2)}" cy="${r2(y + 1)}" r="2" fill="var(--um-amber)" class="n-accent"/>`);
      parts.push(`<circle cx="${r2(x + 1)}" cy="${r2(y + h / 2)}" r="2" fill="var(--um-green)"/>`);
      parts.push(`<circle cx="${r2(x + w - 1)}" cy="${r2(y + h / 2)}" r="2" fill="var(--um-orange)"/>`);
      parts.push(`<circle cx="${r2(x + w / 2)}" cy="${r2(y + h - 1)}" r="2" fill="var(--um-violet)"/>`);
      ls.forEach((l, i) => parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + (ls.length > 1 ? 26 + i * 16 : h / 2 + 4))}" text-anchor="middle" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 12px var(--um-sans, sans-serif)">${esc(l)}</text>`));
      parts.push(`<text x="${r2(x + w - 8)}" y="${r2(y + h - 7)}" text-anchor="end" fill="${tok}" style="font:700 10px var(--um-mono, monospace)">${esc(n.nodeNum || 'A1')}</text>`);
    } else {
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-mask"/>`);
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.3" stroke-dasharray="4 2"/>`);
      parts.push(`<rect x="${r2(x + 1)}" y="${r2(y + 5)}" width="2.8" height="${r2(h - 10)}" fill="${tok}" class="n-accent"/>`);
      parts.push(`<text x="${r2(x + 10)}" y="${r2(y + 13)}" class="c-st" fill="${tok}" style="font:700 8px var(--um-mono, monospace)">${esc(n.tag || 'ICOM')}</text>`);
      ls.forEach((l, i) => parts.push(`<text x="${r2(x + 10)}" y="${r2(y + 26 + i * 14)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 10.5px var(--um-sans, sans-serif)">${esc(l)}</text>`));
    }
    return `<g class="node proc-idef0" data-id="${esc(n.id)}" data-shape="proc-idef0" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['proc-idef0'].ports = (n, side, k = 1) => portsOn(SHAPE['proc-idef0'], n, side, k);

function PROC_idef0Geo({ model, view, pos }) {
  const I = PROC_IDX(model), shown = [...new Set(PROC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const down = view.direction === 'down';
  const rawEdges = PROC_EDGE_LIST(model, view, I).filter(e => PROC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const funcs = shown.filter(id => { const t = I.at.get(id)?.type; return !t || t === 'idef0.Function' || !PROC_IDEF0_TOK[t]; });
  const icoms = shown.filter(id => !funcs.includes(id));

  const nodes = [];
  const originX = 210, originY = 120, stepX = 264, stepY = 124;
  funcs.forEach((id, fi) => {
    const n = I.at.get(id), p = PROC_P(n), m = PROC_IDEF0_TOK['idef0.Function'];
    const pin = PROC_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : null;
    const col = pin ? pin[0] : fi, row = pin ? pin[1] : fi;
    const d = {
      id, label: elName(n), type: n.type || 'idef0.Function', k: 'backend', shape: 'proc-idef0',
      isFunc: true, nodeNum: p.nodeNumber || `A${fi + 1}`, tag: m[0],
      strokeVar: `var(${m[1]})`, fillVar: `color-mix(in srgb, var(${m[1]}) 11%, var(--um-panel))`,
      aria: `${PROC_WORD('Function', n)} ${elName(n)}`, col, row,
    };
    const sz = SHAPE['proc-idef0'].size(d);
    const x = r2(originX + (down ? row * stepX : col * stepX));
    const y = r2(originY + (down ? col * stepY : row * stepY));
    nodes.push({ ...d, ...sz, x, y });
  });
  const funcById = new Map(nodes.map(n => [n.id, n]));
  const sideGroups = new Map();
  const icomItems = icoms.map(id => {
    const n = I.at.get(id), m = PROC_IDEF0_TOK[n.type] || PROC_IDEF0_TOK['idef0.Input'];
    const pin = PROC_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : null;
    const rel = rawEdges.find(e => e.from === id || e.to === id);
    const targetFunc = rel ? (funcById.get(rel.to) || funcById.get(rel.from)) : nodes[0];
    const side = n.type === 'idef0.Control' ? 'T' : n.type === 'idef0.Mechanism' ? 'B' : n.type === 'idef0.Output' ? 'R' : 'L';
    const d = {
      id, label: elName(n), type: n.type || 'idef0.Input', k: 'file', shape: 'proc-idef0',
      isFunc: false, tag: m[0],
      strokeVar: `var(${m[1]})`, fillVar: `color-mix(in srgb, var(${m[1]}) 11%, var(--um-panel))`,
      aria: `${PROC_WORD('Input', n)} ${elName(n)}`,
    };
    const sz = SHAPE['proc-idef0'].size(d);
    const key = `${targetFunc ? targetFunc.id : '_none'}:${side}`;
    let idx = 0;
    if (!pin && targetFunc) {
      if (!sideGroups.has(key)) sideGroups.set(key, []);
      const grp = sideGroups.get(key);
      idx = grp.length;
      grp.push(sz);
    }
    return { id, pin, targetFunc, side, d, sz, key, idx };
  });
  const groupOffsets = new Map();
  sideGroups.forEach((grp, key) => {
    const side = key.slice(-1);
    const gap = side === 'T' || side === 'B' ? 16 : 10;
    let cur = 0, total = 0;
    const offs = grp.map((sz, i) => {
      const off = cur;
      const dim = side === 'T' || side === 'B' ? sz.w : sz.h;
      cur += dim + gap;
      total += dim + (i ? gap : 0);
      return off;
    });
    groupOffsets.set(key, { total, offs });
  });
  let fallbackIdx = 0;
  const icomHit = (a, b) => a.x < b.x + b.w + 4 && b.x < a.x + a.w + 4 && a.y < b.y + b.h + 4 && b.y < a.y + a.h + 4;
  icomItems.forEach(({ id, pin, targetFunc, side, d, sz, key, idx }) => {
    let x = 24, y = 120 + fallbackIdx * 54;
    if (pin) {
      x = r2(36 + pin[0] * 180);
      y = r2(36 + pin[1] * 92);
    } else if (targetFunc) {
      const info = groupOffsets.get(key);
      if (side === 'L') {
        x = r2(targetFunc.x - sz.w - 46);
        y = r2(targetFunc.y + (targetFunc.h - sz.h) / 2 + (info ? info.offs[idx] : idx * 48));
      } else if (side === 'R') {
        x = r2(targetFunc.x + targetFunc.w + 46);
        y = r2(targetFunc.y + (targetFunc.h - sz.h) / 2 + (info ? info.offs[idx] : idx * 48));
      } else if (side === 'T') {
        const startX = info && info.offs.length > 1 ? Math.max(16, targetFunc.x + (targetFunc.w - info.total) / 2) : targetFunc.x + (targetFunc.w - sz.w) / 2;
        x = r2(startX + (info ? info.offs[idx] : 0));
        y = r2(Math.max(16, targetFunc.y - sz.h - 46));
      } else {
        const startX = info && info.offs.length > 1 ? Math.max(16, targetFunc.x + (targetFunc.w - info.total) / 2) : targetFunc.x + (targetFunc.w - sz.w) / 2;
        x = r2(startX + (info ? info.offs[idx] : 0));
        y = r2(targetFunc.y + targetFunc.h + 46);
      }
      let guard = 0;
      while (nodes.some(o => icomHit({ x, y, w: sz.w, h: sz.h }, o)) && guard < 20) {
        if (side === 'T') { if (y > 16) y = r2(Math.max(16, y - (sz.h + 10))); else x = r2(x + sz.w + 16); }
        else y = r2(y + sz.h + 10);
        guard++;
      }
    } else {
      fallbackIdx++;
    }
    nodes.push({ ...d, ...sz, x, y, col: pin ? pin[0] : idx, row: pin ? pin[1] : 0 });
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const metaEdges = rawEdges.map(e => {
    const s = byId[e.from], t = byId[e.to], lw = PROC_LINE_WORD('Input Arrow', e);
    const lbl = PROC_HAS(e.label) ? String(e.label).trim() : undefined;
    let fs = 'R', ts = 'L';
    if (e.type === 'idef0.ControlArrow' || s.type === 'idef0.Control') {
      fs = s.isFunc ? 'R' : 'B'; ts = 'T';
    } else if (e.type === 'idef0.MechanismArrow' || s.type === 'idef0.Mechanism') {
      fs = 'T'; ts = 'B';
    } else if (e.type === 'idef0.OutputArrow' || t.type === 'idef0.Output') {
      fs = 'R'; ts = 'L';
    }
    return { e, s, t, fs, ts, lw, lbl };
  });
  const outFace = new Map(), inFace = new Map();
  metaEdges.forEach(m => {
    const ok = `${m.s.id}:${m.fs}`, ik = `${m.t.id}:${m.ts}`;
    if (!outFace.has(ok)) outFace.set(ok, []);
    outFace.get(ok).push(m);
    if (!inFace.has(ik)) inFace.set(ik, []);
    inFace.get(ik).push(m);
  });
  const idCmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  outFace.forEach((arr, key) => {
    const side = key.slice(-1);
    const vert = side === 'L' || side === 'R';
    arr.sort((a, b) => (vert ? (a.t.y + a.t.h / 2) - (b.t.y + b.t.h / 2) : (a.t.x + a.t.w / 2) - (b.t.x + b.t.w / 2)) || idCmp(a.e.id, b.e.id));
  });
  inFace.forEach((arr, key) => {
    const side = key.slice(-1);
    const vert = side === 'L' || side === 'R';
    arr.sort((a, b) => (vert ? (a.s.y + a.s.h / 2) - (b.s.y + b.s.h / 2) : (a.s.x + a.s.w / 2) - (b.s.x + b.s.w / 2)) || idCmp(a.e.id, b.e.id));
  });
  const edges = metaEdges.map(({ e, s, t, fs, ts, lw, lbl }) => {
    const oGrp = outFace.get(`${s.id}:${fs}`) || [], iGrp = inFace.get(`${t.id}:${ts}`) || [];
    const oi = Math.max(0, oGrp.findIndex(x => x.e === e)), ii = Math.max(0, iGrp.findIndex(x => x.e === e));
    const oPorts = SHAPE['proc-idef0'].ports(s, fs, Math.max(1, oGrp.length));
    const iPorts = SHAPE['proc-idef0'].ports(t, ts, Math.max(1, iGrp.length));
    const p1 = oPorts[oi] ? [r2(oPorts[oi][0]), r2(oPorts[oi][1])] : [r2(s.x + s.w), r2(s.y + s.h / 2)];
    const p2 = iPorts[ii] ? [r2(iPorts[ii][0]), r2(iPorts[ii][1])] : [r2(t.x), r2(t.y + t.h / 2)];
    const staggerIdx = iGrp.length > 1 ? ii - (iGrp.length - 1) / 2 : (oGrp.length > 1 ? oi - (oGrp.length - 1) / 2 : 0);
    let pts;
    if (fs === 'R' && ts === 'L') {
      const mx = r2((p1[0] + p2[0]) / 2 + staggerIdx * 8);
      pts = Math.abs(p1[1] - p2[1]) < 2 ? [p1, p2] : [p1, [mx, p1[1]], [mx, p2[1]], p2];
    } else if ((fs === 'B' && ts === 'T') || (fs === 'T' && ts === 'B')) {
      const my = r2((p1[1] + p2[1]) / 2 + staggerIdx * 8);
      pts = Math.abs(p1[0] - p2[0]) < 2 ? [p1, p2] : [p1, [p1[0], my], [p2[0], my], p2];
    } else {
      const elbow = fs === 'R' && ts === 'T' ? r2(p2[0] + staggerIdx * 6) : p2[0];
      pts = [p1, [elbow, p1[1]], ...(elbow !== p2[0] ? [[elbow, r2(p2[1] - 12)], [p2[0], r2(p2[1] - 12)]] : []), p2];
    }
    return {
      id: e.id, _id: e.id, type: e.type || 'idef0.InputArrow', from: e.from, to: e.to, s, t, fs, ts, p1, p2, pts,
      label: lbl, end: { from: 'none', to: 'arrow' },
      aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(s)} to ${elName(t)}`,
    };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  edges.forEach(e => (e.pts || []).forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }));
  const bounds = nodes.length ? { x: r2(x0 - 24), y: r2(y0 - 24), w: r2(x1 - x0 + 48), h: r2(y1 - y0 + 48) } : { x: 0, y: 0, w: 480, h: 320 };
  edges.forEach(e => placeEdgeLabel(e, nodes, edges, bounds));
  const legend = [
    PROC_LEG('<rect x="3" y="2" width="22" height="12" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'A-Node Box', 'Stepped diagonal IDEF0 function'),
    PROC_LEG('<path d="M2 8H10M14 2V6M14 10V14M18 8H26" stroke="var(--um-muted)" stroke-width="1.4"/>', 'ICOM Sides', 'Left Input, Top Control, Bottom Mech, Right Output'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return PROC_snapGeo({ nodes, edges, groups: [], families: [], lanes: [], byId, bounds, map: false, legend, slots, order: [...nodes.map(n => n.id), ...edges.map(e => e.id)] }, PROC_GRID_VAL(model, view));
}

registerDiagramType('proc.idef0', {
  title: 'IDEF0 functional modeling (ICOM)',
  pack: PROC_PACK,
  untyped: 'Function',
  untypedLine: 'Input Arrow',
  elements: Object.keys(PROC_IDEF0_TOK).map(type => ({ type, label: kindWord(type) })),
  lines: ['idef0.InputArrow', 'idef0.ControlArrow', 'idef0.MechanismArrow', 'idef0.OutputArrow', 'idef0.CallArrow'].map(type => ({ type, label: kindWord(type) })),
  props: { 'idef0.Function': [{ key: 'nodeNumber', label: 'Node Number', kind: 'text' }] },
  layout: { run: (m, v, ctx) => PROC_idef0Geo({ model: m, view: v, pos: (ctx && ctx.pos) || {} }), rank: false },
  validate(model, view) {
    const out = [], I = PROC_IDX(model), shown = new Set(PROC_ARR(view && view.nodeIds));
    const edges = I.edges.filter(e => !isGone(e) && shown.has(e.from) && shown.has(e.to));
    PROC_ARR(model && model.nodes).forEach((n, i) => {
      if (!PROC_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'idef0.Function') return;
      const num = PROC_P(n).nodeNumber;
      if (PROC_HAS(num) && !/^A\d+(\.\d+)*$/.test(String(num))) {
        out.push({ level: 'warning', rule: 'idef0-node-number', path: `nodes[${i}].props.nodeNumber`, ids: [n.id], message: `idef0-node-number: invalid IDEF0 node number "${num}" on "${elName(n)}"` });
      }
      const hasCtrlOrOut = edges.some(e => (e.to === n.id && (e.type === 'idef0.ControlArrow' || I.at.get(e.from)?.type === 'idef0.Control'))
        || (e.from === n.id && (e.type === 'idef0.OutputArrow' || I.at.get(e.to)?.type === 'idef0.Output')));
      if (!hasCtrlOrOut) {
        out.push({ level: 'warning', rule: 'idef0-icom-sides', path: `nodes[${i}]`, ids: [n.id], message: `idef0-icom-sides: Function "${elName(n)}" lacks a Control or Output arrow` });
      }
    });
    return out;
  },
  rules: PROC_IDEF0_RULES,
  word: PROC_WORD_HOOK('Function'),
  rows: PROC_ROWS_HOOK(['nodeNumber']),
  text: PROC_TEXT_HOOK(),
  describe(model, viewId) {
    const v = PROC_ARR(model && model.views).find(x => PROC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = PROC_IDX(model), ids = PROC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an IDEF0 ICOM model of ${PROC_PLURAL(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${PROC_WORD('Function', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) { return PROC_mEnter(svg, opts, 440); },
    interact: PROC_mFocusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = PROC_M_CLAMP01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : PROC_M_CLAMP01((u - p * 0.55) / 0.3);
        PROC_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.24 + 0.76 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : PROC_M_CLAMP01((u - p * 0.55) / 0.3);
        PROC_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
      PROC_mScrubPackets(svg, geo, u);
    },
    story(model, viewId) {
      const I = PROC_IDX(model);
      const v = PROC_VIEW(model, viewId) || PROC_ARR(model && model.views)[0];
      const nodes = PROC_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const funcs = nodes.filter(n => n.type === 'idef0.Function').map(n => n.id);
      const icom = nodes.filter(n => n.type !== 'idef0.Function').map(n => n.id);
      const steps = [
        icom.length ? { focus: icom, title: 'Inputs, Controls & Mechanisms', caption: '4-side ICOM constraints and resources governing transformation.' } : null,
        funcs.length ? { focus: funcs, title: 'Stepped Diagonal Functions', caption: `${PROC_PLURAL(funcs.length, 'IDEF0 function box')} producing controlled outputs.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'idef0'}-icom`, title: `${labelOr(v && v.title, 'IDEF0')} — ICOM Chain`, steps } : null;
    },
  },
  edits: PROC_edits('idef0.Function', 'idef0.InputArrow'),
});
