import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { brLines, PRIMITIVES, drawPackGlyph, TYPED_SHAPES, maxOf } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- DevOps, Mesh, Consensus & Observability Pack (umlimator/devops) ----------
   Registers 6 DevOps & distributed systems diagram types:
   - devops.cicd          CI/CD Pipeline & Deployment Gates
   - devops.traffic-mesh  Canary, Blue/Green & Traffic Split Mesh
   - dist.consensus       Distributed Consensus (Raft / Paxos)
   - dist.streaming       Event Streaming Partitions & Consumer Groups
   - devops.telemetry     Observability & Golden Signals Telemetry
   - devops.blast-radius  Incident Blast Radius & Failure Propagation
   Zero literal colors: all styling uses CSS custom properties (var(--um-*)). */

const DEVOPS_PACK = 'devops';
const DEVOPS_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const DEVOPS_ARR = x => (Array.isArray(x) ? x : []);
const DEVOPS_HAS = x => x != null && String(x).trim() !== '';
const DEVOPS_P = x => (DEVOPS_OBJ(x && x.props) ? x.props : {});
const DEVOPS_plural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
const DEVOPS_view = (model, view) => (DEVOPS_OBJ(view) ? view : DEVOPS_ARR(model && model.views).find(v => DEVOPS_OBJ(v) && v.id === view)) || null;
const DEVOPS_idx = model => {
  const at = new Map(), edges = [];
  DEVOPS_ARR(model && model.nodes).forEach(n => { if (DEVOPS_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  DEVOPS_ARR(model && model.edges).forEach(e => { if (DEVOPS_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const DEVOPS_edgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const DEVOPS_word = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const DEVOPS_lineWord = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const DEVOPS_wordHook = untyped => (model, id) => {
  const n = DEVOPS_idx(model).at.get(id);
  return n ? DEVOPS_word(untyped, n) : null;
};
const DEVOPS_rowsHook = keys => (model, _view, id) => {
  const n = DEVOPS_idx(model).at.get(id);
  if (!n) return null;
  const p = DEVOPS_P(n);
  const rows = keys.filter(k => Object.hasOwn(p, k) && DEVOPS_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return rows.length ? rows : null;
};
const DEVOPS_textHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...DEVOPS_idx(model).edges];
  const e = edges.find(x => DEVOPS_OBJ(x) && (x.id === id || x._id === id));
  return e && DEVOPS_HAS(e.label) ? String(e.label) : null;
};
const DEVOPS_freeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'dv').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'dv';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const DEVOPS_gridVal = (model, view) => (view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0);
const DEVOPS_snap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function DEVOPS_snapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: DEVOPS_snap(n.x, g), y: DEVOPS_snap(n.y, g), w: Math.max(g, DEVOPS_snap(n.w, g)), h: Math.max(g, DEVOPS_snap(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = DEVOPS_ARR(geo.families).map(f => ({ ...f, x: DEVOPS_snap(f.x, g), y: DEVOPS_snap(f.y, g), w: Math.max(g, DEVOPS_snap(f.w, g)), h: Math.max(g, DEVOPS_snap(f.h, g)) }));
  const edges = DEVOPS_ARR(geo.edges).map(e => ({
    ...e,
    s: Object.hasOwn(byId, e.from) ? byId[e.from] : e.s,
    t: Object.hasOwn(byId, e.to) ? byId[e.to] : e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [DEVOPS_snap(x, g), DEVOPS_snap(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: DEVOPS_snap(e.lbl.x, g), y: DEVOPS_snap(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: DEVOPS_snap(geo.bounds.x, g), y: DEVOPS_snap(geo.bounds.y, g), w: Math.max(g, DEVOPS_snap(geo.bounds.w, g)), h: Math.max(g, DEVOPS_snap(geo.bounds.h, g)) };
  return { ...geo, nodes, byId, families, edges, bounds };
}
const DEVOPS_leg = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const DEVOPS_wrap = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

/* ---- Motion Helpers ---- */
const DEVOPS_mClamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const DEVOPS_mSty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const DEVOPS_mWaapi = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function DEVOPS_mAlong(pts, u) {
  if (!pts || !pts.length) return null;
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
    segs.push(l); total += l;
  }
  if (!total) return pts[0];
  let d = DEVOPS_mClamp01(u) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = segs[i] > 0 ? d / segs[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    }
    d -= segs[i];
  }
  return pts[pts.length - 1];
}
function DEVOPS_mScrubPackets(svg, geo, t, speedFn) {
  const edges = (geo && geo.edges) || [];
  const edgeByIdx = new Map(edges.map((e, i) => [String(i), e]));
  const reset = t >= 0.999 || t <= 0.001;
  svg.querySelectorAll('.flow-packets .tour-packet').forEach((pkt, pi) => {
    const idx = pkt.getAttribute('data-i');
    const e = idx != null ? edgeByIdx.get(idx) : edges[pi];
    const pts = e && (e.pts || (e.p1 && e.p2 ? [e.p1, e.p2] : null));
    if (reset || !pts) {
      DEVOPS_mSty(pkt, 'opacity', '');
      pkt.removeAttribute('transform');
      return;
    }
    const mult = speedFn ? speedFn(e, pi) : 1.4;
    const phase = DEVOPS_mClamp01((t * mult - (pi % 4) * 0.08) % 1);
    const pt = DEVOPS_mAlong(pts, phase);
    if (pt) {
      pkt.setAttribute('transform', `translate(${r2(pt[0])} ${r2(pt[1])})`);
      DEVOPS_mSty(pkt, 'opacity', String(r2(Math.sin(phase * Math.PI) * 0.9 + 0.1)));
    }
  });
}
function DEVOPS_mSetPlayhead(svg, x, y1, y2, show) {
  if (!svg || !svg.ownerDocument || typeof svg.ownerDocument.createElementNS !== 'function') return;
  let layer = svg.querySelector('.um-playhead-layer');
  if (!show) { if (layer && layer.parentNode) layer.parentNode.removeChild(layer); return; }
  const ns = 'http://www.w3.org/2000/svg';
  if (!layer) {
    layer = svg.ownerDocument.createElementNS(ns, 'g');
    layer.setAttribute('class', 'um-trip um-playhead-layer');
    layer.setAttribute('aria-hidden', 'true');
    const line = svg.ownerDocument.createElementNS(ns, 'line');
    line.setAttribute('class', 'um-playhead');
    const cap = svg.ownerDocument.createElementNS(ns, 'circle');
    cap.setAttribute('class', 'um-playhead-cap');
    cap.setAttribute('r', '4');
    layer.appendChild(line);
    layer.appendChild(cap);
    svg.appendChild(layer);
  }
  const line = layer.querySelector('.um-playhead'), cap = layer.querySelector('.um-playhead-cap');
  if (line) { line.setAttribute('x1', String(r2(x))); line.setAttribute('x2', String(r2(x))); line.setAttribute('y1', String(r2(y1))); line.setAttribute('y2', String(r2(y2))); }
  if (cap) { cap.setAttribute('cx', String(r2(x))); cap.setAttribute('cy', String(r2(y1))); }
}
function DEVOPS_mEnter(svg, opts, duration = 440) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.family,.node').forEach((el, i) => {
    const a = DEVOPS_mWaapi(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 26, 360), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function DEVOPS_mFocusInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g,.family').forEach(el => {
      el.classList.remove('um-wave');
      DEVOPS_mSty(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    DEVOPS_mSty(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    DEVOPS_mSty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}
function DEVOPS_mSimArgs(arg) {
  const isObj = arg !== null && typeof arg === 'object';
  return {
    active: isObj ? arg.active !== false : Boolean(arg),
    mode: isObj && typeof arg.mode === 'string' ? arg.mode : null,
  };
}

/* ---- Shared Primitives & Custom Shapes ---- */
const DEVOPS_PRIMS = Object.freeze(Object.assign(Object.create(null), {
  chevron: PRIMITIVES.chevron({ tip: 13 }),
  diamond: PRIMITIVES.diamond({ ch: 0 }),
  stadium: PRIMITIVES.stadium(),
  doc: PRIMITIVES.foldedDoc({ fold: 12 }),
  hex: PRIMITIVES.elongatedHex({ point: 14 }),
  chamfer: PRIMITIVES.chamferRect({ ch: 10, corners: 'all' }),
  shield: PRIMITIVES.shield({ apex: 15 }),
  octagon: PRIMITIVES.bevelOctagon({ ch: 11 }),
  dwall: PRIMITIVES.doubleWall({ side: 5 }),
}));
const DEVOPS_primOf = n => (n && n.prim && Object.hasOwn(DEVOPS_PRIMS, n.prim) ? DEVOPS_PRIMS[n.prim] : null);

const DEVOPS_CARD = { px: 12, lh: 15, sub: 10, slh: 13, padX: 14, padY: 9, minW: 142, maxW: 256 };
function DEVOPS_cardParts(n) {
  if (n.prim === 'diamond') {
    const ls = DEVOPS_wrap(elName(n), 11, 98, 2);
    const w = Math.max(138, Math.ceil(widest(ls, l => textW(l, 11)) + 52));
    const h = Math.max(68, 36 + ls.length * 14);
    return { ls, tag: n.tag || '', sub: n.sub ? fit(String(n.sub), 9.5, 86) : '', badge: n.badge || '', bw: 0, w, h, padTop: 18, padBot: 14, P0: DEVOPS_primOf(n) };
  }
  const extraX = (n.prim === 'chevron' || n.prim === 'hex' ? 20 : n.prim === 'stadium' ? 14 : n.prim === 'octagon' ? 12 : 0) + (n.glyph ? 16 : 0);
  const padTop = DEVOPS_CARD.padY;
  const padBot = n.prim === 'shield' ? 14 : DEVOPS_CARD.padY + (n.splitPct != null ? 10 : 0);
  const max = DEVOPS_CARD.maxW - 2 * DEVOPS_CARD.padX - extraX;
  const ls = DEVOPS_wrap(elName(n), DEVOPS_CARD.px, Math.max(60, max), 2);
  const tag = DEVOPS_HAS(n.tag) ? fit(String(n.tag), DEVOPS_CARD.sub, Math.max(40, max)) : '';
  const sub = DEVOPS_HAS(n.sub) ? fit(String(n.sub), DEVOPS_CARD.sub, Math.max(40, max)) : '';
  const badge = DEVOPS_HAS(n.badge) ? String(n.badge) : '';
  const bw = badge ? Math.ceil(textW(badge, 9) + 12) : 0;
  const tw = Math.max(widest(ls, l => textW(l, DEVOPS_CARD.px)), tag ? textW(tag, DEVOPS_CARD.sub) + (bw ? bw + 6 : 0) : bw, sub ? textW(sub, DEVOPS_CARD.sub) : 0);
  const w = Math.ceil(Math.min(DEVOPS_CARD.maxW + extraX, Math.max(DEVOPS_CARD.minW, tw + 2 * DEVOPS_CARD.padX + extraX)));
  const h = Math.ceil(padTop + padBot + (tag || badge ? DEVOPS_CARD.slh + 2 : 0) + ls.length * DEVOPS_CARD.lh + (sub ? DEVOPS_CARD.slh + 2 : 0));
  return { ls, tag, sub, badge, bw, w, h, padTop, padBot, P0: DEVOPS_primOf(n) };
}
const DEVOPS_cardOut = (n, d = 0) => (DEVOPS_primOf(n) ? DEVOPS_primOf(n).out(n, d) : boxOut(8)(n, d));
const DEVOPS_cardFace = n => (DEVOPS_primOf(n) ? DEVOPS_primOf(n).face(n) : [n.y, n.y + n.h]);
const DEVOPS_cardInset = (n, s, t) => (DEVOPS_primOf(n) ? DEVOPS_primOf(n).inset(n, s, t) : SHAPE.box.inset(n, s, t));

SHAPE['dv-card'] = {
  size: n => { const p = DEVOPS_cardParts(n); return { w: p.w, h: p.h }; },
  out: (n, d = 0) => DEVOPS_cardOut(n, d),
  face: n => DEVOPS_cardFace(n),
  inset: (n, s, t) => DEVOPS_cardInset(n, s, t),
  draw(n) {
    const P = DEVOPS_cardParts(n), { x, y, w, h } = n;
    const isDiamond = n.prim === 'diamond';
    const stroke = n.strokeVar || 'var(--um-border-2)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const dash = n.dashed ? ' stroke-dasharray="5 3"' : '';
    const out = DEVOPS_cardOut(n, 0);
    const leftPad = DEVOPS_CARD.padX + (n.prim === 'chevron' || n.prim === 'hex' ? 12 : n.prim === 'stadium' ? 6 : 0);
    const rightPad = DEVOPS_CARD.padX + (n.prim === 'chevron' || n.prim === 'hex' ? 12 : n.prim === 'stadium' ? 6 : 0);
    const max = Math.max(40, w - leftPad - rightPad);
    let ty = y + P.padTop;
    const parts = [];
    parts.push(`<path d="${out}" class="n-mask"/>`);
    parts.push(`<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${dash}/>`);
    if (P.P0 && P.P0.det) parts.push(P.P0.det(n, stroke, fill));
    if (n.glyph) {
      const gx = isDiamond ? x + w / 2 - 6 : x + w - rightPad - 10;
      const gy = isDiamond ? y + 6 : y + 7;
      parts.push(`<g class="n-glyph">${drawPackGlyph(n.glyph, gx, gy, 13, { color: accent, className: n.accentGlyph ? 'n-accent' : '' })}</g>`);
    }
    if (!P.P0?.det && !n.accentGlyph && !n.badgeAccent && n.splitPct == null) {
      parts.push(`<rect x="${r2(x + (n.prim === 'hex' || n.prim === 'chevron' ? 10 : 2))}" y="${r2(y + 6)}" width="3" height="${r2(Math.max(8, h - 12))}" rx="1.5" fill="${accent}" class="n-accent"/>`);
    }
    if (!isDiamond && (P.tag || P.badge)) {
      const tagMax = max - (P.bw ? P.bw + 6 : 0) - (n.glyph ? 15 : 0);
      if (P.tag) parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 9.5)}" class="c-st" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(fit(P.tag, 9.5, Math.max(24, tagMax)))}</text>`);
      if (P.badge) {
        const bx = x + w - rightPad - P.bw - (n.glyph ? 15 : 0);
        parts.push(`<rect x="${r2(bx)}" y="${r2(ty - 1)}" width="${P.bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${accent}" stroke-width="1"${n.badgeAccent ? ' class="n-accent"' : ''}/>`);
        parts.push(`<text x="${r2(bx + P.bw / 2)}" y="${r2(ty + 8.5)}" text-anchor="middle" class="badge-tx" fill="${accent}" style="font:700 8.5px var(--um-mono, monospace)">${esc(P.badge)}</text>`);
      }
      ty += DEVOPS_CARD.slh + 2;
    }
    P.ls.forEach((l, i) => {
      const tx = isDiamond ? x + w / 2 : x + leftPad;
      const anchor = isDiamond ? ' text-anchor="middle"' : '';
      parts.push(`<text x="${r2(tx)}" y="${r2(ty + 11.5)}"${anchor} class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${isDiamond ? 11 : DEVOPS_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, isDiamond ? 11 : DEVOPS_CARD.px, max - (!isDiamond && !P.tag && !P.badge && n.glyph ? 15 : 0)))}</text>`);
      ty += isDiamond ? 14 : DEVOPS_CARD.lh;
    });
    if (P.sub) {
      const sx = isDiamond ? x + w / 2 : x + leftPad;
      parts.push(`<text x="${r2(sx)}" y="${r2(ty + 10.5)}"${isDiamond ? ' text-anchor="middle"' : ''} class="c-sub" fill="var(--um-muted)" style="font:400 ${DEVOPS_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, DEVOPS_CARD.sub, max))}</text>`);
    }
    if (n.splitPct != null) {
      const bw = Math.max(36, w - leftPad - rightPad), bx = x + leftPad, by = y + h - 9;
      const pct = Math.max(0, Math.min(100, Number(n.splitPct) || 0));
      parts.push(`<rect x="${r2(bx)}" y="${r2(by)}" width="${r2(bw)}" height="4" rx="2" fill="var(--um-panel-2)" stroke="var(--um-border)" stroke-width="0.6"/>`);
      parts.push(`<rect x="${r2(bx)}" y="${r2(by)}" width="${r2(Math.max(3, bw * pct / 100))}" height="4" rx="2" fill="${accent}" class="n-accent"/>`);
    }
    return `<g class="node dv-card" data-id="${esc(n.id)}" data-shape="dv-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['dv-card'].ports = (n, side, k = 1) => portsOn(SHAPE['dv-card'], n, side, k);

SHAPE['dv-boundary'] = {
  titleLh: 16,
  frame: f => {
    const stroke = f.strokeVar || 'var(--um-cyan)';
    const gSvg = f.glyph ? drawPackGlyph(f.glyph, f.x + f.w - 22, f.y + 7, 13, { color: stroke }) : '';
    return `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="8" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.28' : '0'}" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="${f.dashed !== false ? '7 4' : 'none'}"/>${gSvg}`
      + brLines(labelOr(f.title, elName(f))).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="${f.titleVar || 'var(--um-text)'}" style="font:600 11.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11.5, Math.max(24, f.w - 38)))}</text>`).join('');
  },
};

function DEVOPS_buildBoxes(model, view, boxTypes, boxShape = 'dv-boundary', extra = _n => ({})) {
  const I = DEVOPS_idx(model), shown = [...new Set(DEVOPS_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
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
      ...(p ? { parent: p } : {}),
      shape: boxShape, aria: `${kindWord(n.type)} ${elName(n)}`, ...extra(n),
    });
  });
  return { I, shown, boxes, open };
}

function DEVOPS_edits(defaultNode, defaultLine) {
  return {
    add(model, view, entry, label, at) {
      const V = DEVOPS_view(model, view);
      if (!V) return null;
      const type = (entry && entry.type) || defaultNode;
      const id = DEVOPS_freeId(model, type.split('.').pop());
      const sel = DEVOPS_ARR(at && at.sel).find(Boolean);
      const I = DEVOPS_idx(model);
      const parent = sel && I.at.has(sel) ? sel : undefined;
      return [{ op: 'add', element: { id, type, label: DEVOPS_HAS(label) ? label : kindWord(type), ...(DEVOPS_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      if (from === to) return null;
      const V = DEVOPS_view(model, view);
      const I = DEVOPS_idx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must exist' };
      const type = (line && line.type) || defaultLine;
      return [{ op: 'add', element: { id: DEVOPS_freeId(model, `${from}-${to}`), type, from, to, ...(line && DEVOPS_HAS(line.label) ? { label: line.label } : {}) }, ...(V ? { view: V.id } : {}) }];
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    remove(model, view, ids, fromModel) {
      const V = DEVOPS_view(model, view);
      const raw = DEVOPS_ARR(ids).filter(Boolean);
      if (!V || !raw.length) return null;
      if (fromModel) return raw.map(id => ({ op: 'delete', id }));
      const edgeIds = Array.isArray(V.edges) ? null : new Set(DEVOPS_ARR(model && model.edges).map(e => e && e.id));
      const list = edgeIds ? raw.filter(id => !edgeIds.has(id)) : raw;
      return list.length ? list.map(id => ({ op: 'hide', id, view: V.id })) : null;
    },
    moveTo(model, view, id, at) {
      const V = DEVOPS_view(model, view);
      if (!V || !DEVOPS_OBJ(at)) return null;
      const cur = V.layout && Object.hasOwn(V.layout, id) && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0];
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]] : Array.isArray(at.pt) ? [Math.round(at.pt[0] / 80), Math.round(at.pt[1] / 60)] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

/* ============================================================================
   1. devops.cicd — CI/CD Pipeline & Deployment Gates
   ============================================================================ */
const DEVOPS_CICD_BOXES = new Set(['cicd.Stage']);
const DEVOPS_CICD_RULES = {
  'cicd-gate-prod': 'Production environments should be preceded by an approval or policy gate',
  'cicd-rollback-target': 'Rollback edges should connect a target environment back to an earlier stage or artifact',
};
const DEVOPS_CICD_NOTA = Object.freeze(Object.assign(Object.create(null), {
  'cicd.Trigger': { prim: 'doc', glyph: 'branch' },
  'cicd.Build': { prim: 'chevron', glyph: 'devops.pipeline', accentGlyph: true },
  'cicd.Test': { prim: 'chevron', glyph: 'devops.pipeline', accentGlyph: true },
  'cicd.Scan': { prim: 'chevron', glyph: 'shield', accentGlyph: true },
  'cicd.Gate': { prim: 'diamond', glyph: 'gate', accentGlyph: true },
  'cicd.Artifact': { prim: 'stadium', glyph: 'tag' },
  'cicd.Environment': { prim: 'stadium', glyph: 'ingress', accentGlyph: true },
  'cicd.Stage': { prim: 'chamfer', glyph: 'devops.pipeline' },
}));

function DEVOPS_cicdGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = DEVOPS_buildBoxes(model, view, DEVOPS_CICD_BOXES, 'dv-boundary', n => ({
    title: `${elName(n)}${DEVOPS_P(n).duration ? ` (${DEVOPS_P(n).duration})` : ''}`,
    glyph: 'devops.pipeline',
    strokeVar: 'var(--um-cyan)',
    fillVar: 'color-mix(in srgb, var(--um-cyan) 5%, var(--um-panel))',
  }));
  const shownSet = new Set(shown), P = id => (DEVOPS_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = DEVOPS_P(n);
    const nota = (n.type && Object.hasOwn(DEVOPS_CICD_NOTA, n.type) ? DEVOPS_CICD_NOTA[n.type] : null) || { prim: 'chevron', glyph: 'devops.pipeline' };
    const st = String(p.status || '').toLowerCase();
    const tok = st === 'fail' ? '--um-rose' : st === 'warn' || n.type === 'cicd.Gate' ? '--um-amber' : st === 'pass' || n.type === 'cicd.Environment' ? '--um-green' : '--um-cyan';
    const badge = DEVOPS_HAS(p.status) ? String(p.status).toUpperCase() : DEVOPS_HAS(p.gateKind) ? String(p.gateKind).toUpperCase() : DEVOPS_HAS(p.version) ? String(p.version) : '';
    const d = {
      id, label: elName(n), type: n.type || 'cicd.Stage', k: 'ops', shape: 'dv-card',
      prim: nota.prim, glyph: nota.glyph, accentGlyph: !!nota.accentGlyph, badgeAccent: Boolean(badge),
      tag: DEVOPS_word('Stage', n).toUpperCase(), badge, sub: [p.duration, p.env].filter(DEVOPS_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${DEVOPS_word('Stage', n)} ${elName(n)}${p.status ? `, ${p.status}` : ''}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dv-card'].size(d) };
  });
  const edges = DEVOPS_edgeList(model, view, I)
    .filter(e => DEVOPS_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const lw = DEVOPS_lineWord('Next', e), isBack = e.type === 'cicd.Rollback';
      const lbl = DEVOPS_HAS(e.label) ? String(e.label) : undefined;
      return {
        id: e.id, _id: e.id, type: e.type || 'cicd.Next', from: e.from, to: e.to, label: lbl,
        ...(isBack ? { back: true, style: 'security' } : {}),
        end: { from: 'none', to: 'arrow', ...(isBack || e.type === 'cicd.Publishes' ? { dashed: true } : {}) },
        cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 50, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    DEVOPS_leg('<path d="M2 2H20L26 8L20 14H2L8 8Z" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Build / Test / Scan', 'CI pipeline stage'),
    DEVOPS_leg('<path d="M14 2L24 8L14 14L4 8Z" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'Approval Gate', 'Manual, policy or canary gate'),
    DEVOPS_leg('<path d="M2 8H20" stroke="var(--um-rose)" stroke-width="1.4" stroke-dasharray="3 2"/><path d="M19 4L25 8L19 12Z" fill="var(--um-rose)"/>', 'Rollback', 'Automated deployment rollback'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return DEVOPS_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, DEVOPS_gridVal(model, view));
}

registerDiagramType('devops.cicd', {
  title: 'CI/CD pipeline & gates',
  pack: DEVOPS_PACK,
  untyped: 'Stage',
  untypedLine: 'Next',
  elements: ['cicd.Stage', 'cicd.Trigger', 'cicd.Build', 'cicd.Test', 'cicd.Scan', 'cicd.Gate', 'cicd.Artifact', 'cicd.Environment'].map(type => ({ type, label: kindWord(type) })),
  lines: ['cicd.Next', 'cicd.Promotes', 'cicd.Publishes', 'cicd.Rollback'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'cicd.Build': [{ key: 'duration', label: 'Duration', kind: 'text' }, { key: 'status', label: 'Status', kind: 'enum', options: ['pass', 'warn', 'fail', 'pending'] }],
    'cicd.Test': [{ key: 'duration', label: 'Duration', kind: 'text' }, { key: 'status', label: 'Status', kind: 'enum', options: ['pass', 'warn', 'fail', 'pending'] }],
    'cicd.Gate': [{ key: 'gateKind', label: 'Gate Kind', kind: 'enum', options: ['manual', 'canary', 'policy'] }, { key: 'status', label: 'Status', kind: 'enum', options: ['pass', 'warn', 'fail', 'pending'] }],
    'cicd.Environment': [{ key: 'env', label: 'Environment', kind: 'enum', options: ['dev', 'staging', 'prod'] }, { key: 'version', label: 'Version', kind: 'text' }],
  },
  boxes: (model, view) => DEVOPS_buildBoxes(model, view, DEVOPS_CICD_BOXES).boxes,
  flowRole: e => (!DEVOPS_OBJ(e) ? null : e.type === 'cicd.Rollback' || e.type === 'cicd.Publishes' ? 'dep' : 'branch'),
  zoneOf: x => (!DEVOPS_OBJ(x) ? null : x.type === 'cicd.Trigger' ? 'first' : x.type === 'cicd.Artifact' ? 'under' : null),
  layout: DEVOPS_cicdGeo,
  validate(model, view) {
    const out = [], I = DEVOPS_idx(model), shown = new Set(DEVOPS_ARR(view && view.nodeIds));
    const inEdges = new Map();
    I.edges.filter(e => !isGone(e) && shown.has(e.from) && shown.has(e.to)).forEach(e => {
      if (!inEdges.has(e.to)) inEdges.set(e.to, []);
      inEdges.get(e.to).push(I.at.get(e.from)?.type);
    });
    DEVOPS_ARR(model && model.nodes).forEach((n, i) => {
      if (!DEVOPS_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if (n.type === 'cicd.Environment' && String(DEVOPS_P(n).env || '').toLowerCase() === 'prod') {
        const srcs = inEdges.get(n.id) || [];
        if (srcs.length && !srcs.some(t => t === 'cicd.Gate' || t === 'cicd.Scan')) {
          out.push({ level: 'warning', rule: 'cicd-gate-prod', path: `nodes[${i}]`, ids: [n.id], message: `cicd-gate-prod: prod environment "${elName(n)}" is promoted without an upstream Gate or Scan` });
        }
      }
    });
    return out;
  },
  rules: DEVOPS_CICD_RULES,
  word: DEVOPS_wordHook('Stage'),
  rows: DEVOPS_rowsHook(['duration', 'status', 'gateKind', 'env', 'version']),
  text: DEVOPS_textHook(),
  describe(model, viewId) {
    const v = DEVOPS_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = DEVOPS_idx(model), ids = DEVOPS_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a CI/CD pipeline of ${DEVOPS_plural(ids.length, 'stage')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${DEVOPS_word('Stage', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'timeline-sweep',
    enter: (svg, _geo, opts) => DEVOPS_mEnter(svg, opts, 430),
    interact: DEVOPS_mFocusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = DEVOPS_mClamp01(t), reset = u >= 0.999;
      if (reset) svg.querySelectorAll('.um-wave,.um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const b = (geo && geo.bounds) || { x: 0, y: 0, w: 400, h: 200 };
      const px = b.x + 24 + u * Math.max(40, b.w - 48);
      DEVOPS_mSetPlayhead(svg, px, b.y + 12, b.y + b.h - 12, !reset && u > 0.001);
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const p = i / Math.max(1, nodes.length);
        const f = reset ? 1 : DEVOPS_mClamp01((u - p * 0.55) / 0.3);
        el.classList.toggle('um-wave', !reset && u >= p * 0.55 && u <= p * 0.55 + 0.22);
        DEVOPS_mSty(el, 'opacity', String(r2(reset ? 1 : 0.26 + 0.74 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : DEVOPS_mClamp01((u - p * 0.55) / 0.3);
        DEVOPS_mSty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const I = DEVOPS_idx(model), v = DEVOPS_view(model, viewId) || DEVOPS_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = DEVOPS_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const ci = nodes.filter(n => ['cicd.Trigger', 'cicd.Build', 'cicd.Test', 'cicd.Scan'].includes(n.type)).map(n => n.id);
      const gates = nodes.filter(n => ['cicd.Gate', 'cicd.Artifact'].includes(n.type)).map(n => n.id);
      const cd = nodes.filter(n => n.type === 'cicd.Environment').map(n => n.id);
      const steps = [
        ci.length ? { view: vid, select: ci[0], highlight: ci, caption: 'Commit, Build & Security Scan: Commits trigger automated build, unit tests, and vulnerability scans.', duration: 2800 } : null,
        gates.length ? { view: vid, select: gates[0], highlight: gates, caption: 'Artifact & Approval Gate: Signed artifacts wait on manual or policy canary gates.', duration: 2800 } : null,
        cd.length ? { view: vid, select: cd[0], highlight: cd, caption: 'Environment Promotion: Validated releases roll out to staging and production.', duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `CI/CD Pipeline: ${DEVOPS_plural(ids.length, 'stage')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'cicd'}-run-story`, title: `${labelOr(v && v.title, 'CI/CD Pipeline')} — Run`, steps } : null;
    },
  },
  edits: DEVOPS_edits('cicd.Stage', 'cicd.Next'),
});

/* ============================================================================
   2. devops.traffic-mesh — Canary, Blue/Green & Traffic Split Mesh
   ============================================================================ */
const DEVOPS_MESH_RULES = {
  'mesh-split-sum': 'Outbound traffic split percentages from a Splitter should sum to 100%',
};
const DEVOPS_MESH_ANIMS = new WeakMap();
const DEVOPS_MESH_NOTA = Object.freeze(Object.assign(Object.create(null), {
  'mesh.Ingress': { prim: 'stadium', glyph: 'ingress', accentGlyph: true },
  'mesh.Splitter': { prim: 'hex', glyph: 'lb', accentGlyph: true },
  'mesh.Service': { prim: 'chamfer', glyph: 'pod' },
  'mesh.Pod': { prim: 'octagon', glyph: 'pod' },
  'mesh.Shadow': { prim: 'doc', glyph: 'filter' },
}));

function DEVOPS_meshGeo({ model, view, pos, memo }) {
  const I = DEVOPS_idx(model), shown = [...new Set(DEVOPS_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (DEVOPS_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const rawEdges = DEVOPS_edgeList(model, view, I).filter(e => DEVOPS_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const splitTargetPct = new Map();
  rawEdges.forEach(e => {
    const w = DEVOPS_P(e).weight;
    if (Number.isFinite(w)) splitTargetPct.set(e.to, (splitTargetPct.get(e.to) || 0) + Number(w));
  });
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = DEVOPS_P(n);
    const nota = (n.type && Object.hasOwn(DEVOPS_MESH_NOTA, n.type) ? DEVOPS_MESH_NOTA[n.type] : null) || { prim: 'chamfer', glyph: 'pod' };
    const ver = String(p.version || '').toLowerCase();
    const tok = ver.includes('canary') ? '--um-amber' : ver.includes('green') || ver.includes('v2') ? '--um-green' : n.type === 'mesh.Shadow' ? '--um-violet' : n.type === 'mesh.Splitter' ? '--um-orange' : '--um-cyan';
    const pct = Number.isFinite(p.weight) ? Number(p.weight) : splitTargetPct.has(id) ? splitTargetPct.get(id) : null;
    const badge = pct != null ? `${pct}%` : DEVOPS_HAS(p.version) ? String(p.version) : '';
    const d = {
      id, label: elName(n), type: n.type || 'mesh.Service', k: 'cloud', shape: 'dv-card',
      prim: nota.prim, glyph: nota.glyph, accentGlyph: !!nota.accentGlyph, badgeAccent: Boolean(badge),
      splitPct: pct,
      tag: DEVOPS_word('Service', n).toUpperCase(), badge, sub: [p.version, p.replicas ? `${p.replicas} pods` : '', p.slo].filter(DEVOPS_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      dashed: n.type === 'mesh.Shadow',
      aria: `${DEVOPS_word('Service', n)} ${elName(n)}${pct != null ? `, ${pct}% traffic` : ''}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dv-card'].size(d) };
  });
  const edges = rawEdges.map(e => {
    const lw = DEVOPS_lineWord('Routes', e), p = DEVOPS_P(e), isMirror = e.type === 'mesh.Mirror';
    const wStr = Number.isFinite(p.weight) ? `${p.weight}%` : '';
    const lbl = [DEVOPS_HAS(e.label) ? e.label : '', wStr].filter(DEVOPS_HAS).join(' ') || undefined;
    const weightNum = Number.isFinite(p.weight) && p.weight >= 50 ? 2 : 1;
    return {
      id: e.id, _id: e.id, type: e.type || 'mesh.Routes', from: e.from, to: e.to, label: lbl,
      weight: weightNum, splitWeight: Number.isFinite(p.weight) ? Number(p.weight) : 50,
      style: isMirror ? 'async' : undefined,
      end: { from: 'none', to: 'arrow', ...(isMirror ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 54, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    DEVOPS_leg('<path d="M2 8H24" stroke="var(--um-cyan)" stroke-width="2.5"/>', 'Primary Split', 'Weighted stable traffic route'),
    DEVOPS_leg('<path d="M2 8H24" stroke="var(--um-amber)" stroke-width="1.4"/>', 'Canary Split', 'Incremental canary traffic %'),
    DEVOPS_leg('<path d="M2 8H24" stroke="var(--um-violet)" stroke-width="1.3" stroke-dasharray="3 2"/>', 'Shadow Mirror', 'Async dark traffic replay'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return DEVOPS_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, DEVOPS_gridVal(model, view));
}

registerDiagramType('devops.traffic-mesh', {
  title: 'Canary & traffic split mesh',
  pack: DEVOPS_PACK,
  untyped: 'Service',
  untypedLine: 'Routes',
  elements: ['mesh.Ingress', 'mesh.Splitter', 'mesh.Service', 'mesh.Pod', 'mesh.Shadow'].map(type => ({ type, label: kindWord(type) })),
  lines: ['mesh.Routes', 'mesh.Split', 'mesh.Mirror'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'mesh.Service': [{ key: 'version', label: 'Version', kind: 'text' }, { key: 'weight', label: 'Weight (%)', kind: 'number' }, { key: 'replicas', label: 'Replicas', kind: 'number' }],
    'mesh.Split': [{ key: 'weight', label: 'Traffic %', kind: 'number' }],
  },
  flowRole: e => (!DEVOPS_OBJ(e) ? null : e.type === 'mesh.Mirror' ? 'dep' : 'branch'),
  zoneOf: x => (!DEVOPS_OBJ(x) ? null : x.type === 'mesh.Ingress' ? 'first' : x.type === 'mesh.Shadow' ? 'under' : null),
  layout: DEVOPS_meshGeo,
  validate(model, view) {
    const out = [], I = DEVOPS_idx(model), shown = new Set(DEVOPS_ARR(view && view.nodeIds));
    const bySplitter = new Map();
    I.edges.filter(e => !isGone(e) && shown.has(e.from) && shown.has(e.to) && e.type === 'mesh.Split').forEach(e => {
      if (I.at.get(e.from)?.type === 'mesh.Splitter') {
        if (!bySplitter.has(e.from)) bySplitter.set(e.from, []);
        bySplitter.get(e.from).push(e);
      }
    });
    for (const [sid, es] of bySplitter) {
      const weights = es.map(e => DEVOPS_P(e).weight).filter(w => Number.isFinite(w));
      if (weights.length) {
        const sum = weights.reduce((a, b) => a + Number(b), 0);
        if (Math.abs(sum - 100) > 0.5) {
          out.push({ level: 'warning', rule: 'mesh-split-sum', path: 'edges', ids: [sid, ...es.map(e => e.id)], message: `mesh-split-sum: splitter "${elName(I.at.get(sid))}" split weights sum to ${sum}% instead of 100%` });
        }
      }
    }
    return out;
  },
  rules: DEVOPS_MESH_RULES,
  word: DEVOPS_wordHook('Service'),
  rows: DEVOPS_rowsHook(['version', 'weight', 'replicas', 'slo']),
  text: DEVOPS_textHook(),
  describe(model, viewId) {
    const v = DEVOPS_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = DEVOPS_idx(model), ids = DEVOPS_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a traffic-split mesh of ${DEVOPS_plural(ids.length, 'endpoint')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${DEVOPS_word('Service', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    controls: ['trace'],
    enter: (svg, _geo, opts) => DEVOPS_mEnter(svg, opts, 440),
    interact: DEVOPS_mFocusInteract,
    simulate(svg, geo, arg, opts) {
      if (!svg) return null;
      const prev = DEVOPS_MESH_ANIMS.get(svg);
      if (prev) {
        prev.forEach(a => a && typeof a.cancel === 'function' && a.cancel());
        DEVOPS_MESH_ANIMS.delete(svg);
      }
      const { active } = DEVOPS_mSimArgs(arg);
      if (!active) {
        svg.querySelectorAll('.um-trace-hot,.um-wave').forEach(el => el.classList.remove('um-trace-hot', 'um-wave'));
        svg.querySelectorAll('.edge-g').forEach(el => { DEVOPS_mSty(el, 'opacity', ''); });
        return null;
      }
      const edges = (geo && geo.edges) || [];
      const anims = [];
      const still = Boolean((opts && opts.still) || svg.closest?.('.um-still'));
      const dur = Math.round(1600 / Math.max(0.25, (opts && opts.speed) || 1));
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        const hot = Boolean(e && e.type !== 'mesh.Mirror');
        el.classList.toggle('um-trace-hot', hot);
        DEVOPS_mSty(el, 'opacity', hot ? '1' : '0.42');
        const path = el.querySelector('.edge');
        if (hot && path && !still) {
          const a = DEVOPS_mWaapi(path, [{ strokeDashoffset: '24' }, { strokeDashoffset: '0' }], { duration: dur, iterations: Infinity });
          if (a) anims.push(a);
        }
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => el.classList.add('um-wave'));
      if (anims.length) DEVOPS_MESH_ANIMS.set(svg, anims);
      let cancelled = false;
      return {
        cancel() {
          if (cancelled) return;
          cancelled = true;
          const cur = DEVOPS_MESH_ANIMS.get(svg);
          if (cur === anims) DEVOPS_MESH_ANIMS.delete(svg);
          anims.forEach(a => a && typeof a.cancel === 'function' && a.cancel());
          svg.querySelectorAll('.um-trace-hot,.um-wave').forEach(el => el.classList.remove('um-trace-hot', 'um-wave'));
          svg.querySelectorAll('.edge-g').forEach(el => { DEVOPS_mSty(el, 'opacity', ''); });
        },
      };
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = DEVOPS_mClamp01(t), reset = u >= 0.999;
      if (reset) svg.querySelectorAll('.um-wave,.um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const f = reset ? 1 : DEVOPS_mClamp01((u - (i / Math.max(1, nodes.length)) * 0.45) / 0.35);
        DEVOPS_mSty(el, 'opacity', String(r2(reset ? 1 : 0.3 + 0.7 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = reset ? 1 : DEVOPS_mClamp01((u - (i / Math.max(1, edges.length)) * 0.45) / 0.35);
        DEVOPS_mSty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      DEVOPS_mScrubPackets(svg, geo, u, e => 1.1 + ((e && e.splitWeight) || 50) / 100);
    },
    story(model, viewId) {
      const I = DEVOPS_idx(model), v = DEVOPS_view(model, viewId) || DEVOPS_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = DEVOPS_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const split = nodes.filter(n => ['mesh.Ingress', 'mesh.Splitter'].includes(n.type)).map(n => n.id);
      const svcs = nodes.filter(n => ['mesh.Service', 'mesh.Pod'].includes(n.type)).map(n => n.id);
      const shadow = nodes.filter(n => n.type === 'mesh.Shadow').map(n => n.id);
      const steps = [
        split.length ? { view: vid, select: split[0], highlight: split, caption: 'Ingress Weight Splitter: Gateway splits inbound requests by configured canary weights.', duration: 2800 } : null,
        svcs.length ? { view: vid, select: svcs[0], highlight: svcs, caption: 'Stable & Canary Backends: Traffic routes proportionally between stable and canary pods.', duration: 2800 } : null,
        shadow.length ? { view: vid, select: shadow[0], highlight: shadow, caption: 'Shadow Traffic Mirror: Dark mirror asynchronously replays requests for parity checks.', duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `Traffic Mesh: ${DEVOPS_plural(ids.length, 'endpoint')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'mesh'}-canary-story`, title: `${labelOr(v && v.title, 'Traffic Mesh')} — Canary Split`, steps } : null;
    },
  },
  edits: DEVOPS_edits('mesh.Service', 'mesh.Split'),
});

/* ============================================================================
   3. dist.consensus — Distributed Consensus (Raft / Paxos)
   ============================================================================ */
const DEVOPS_CONS_BOXES = new Set(['cons.Cluster']);
const DEVOPS_CONS_RULES = {
  'consensus-single-leader': 'At most one Leader should be active in a consensus cluster for the same term',
  'consensus-term': 'Consensus term should be a positive integer',
};

SHAPE['dv-consensus-node'] = {
  size: n => {
    const entries = DEVOPS_ARR(n.logEntries);
    const logW = entries.length ? entries.length * 26 + 16 : 0;
    const tw = Math.max(textW(elName(n), 12), textW(n.badge || '', 9) + 28);
    return {
      w: Math.max(148, Math.min(276, Math.ceil(Math.max(tw + 32, logW + 24)))),
      h: entries.length ? 76 : 56,
    };
  },
  out: (n, d = 0) => boxOut(10)(n, d),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n;
    const tok = n.accentVar || 'var(--um-cyan)';
    const fill = n.fillVar || `color-mix(in srgb, ${tok} 11%, var(--um-panel))`;
    const isLeader = n.role === 'leader';
    const parts = [];
    parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="10" class="n-mask"/>`);
    if (isLeader) {
      parts.push(`<rect x="${r2(x - 3)}" y="${r2(y - 3)}" width="${r2(w + 6)}" height="${r2(h + 6)}" rx="13" fill="none" stroke="${tok}" stroke-width="1.2" stroke-dasharray="4 2" opacity="0.75"/>`);
    }
    parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="10" class="n-body" fill="${fill}" stroke="${tok}"${n.role === 'candidate' ? ' stroke-dasharray="5 3"' : ''}/>`);
    if (isLeader) {
      const cx = x + w - 18, cy = y + 12;
      parts.push(`<path d="M${r2(cx - 6)} ${r2(cy + 4)}L${r2(cx - 7)} ${r2(cy - 3)}L${r2(cx - 3)} ${r2(cy)}L${r2(cx)} ${r2(cy - 5)}L${r2(cx + 3)} ${r2(cy)}L${r2(cx + 7)} ${r2(cy - 3)}L${r2(cx + 6)} ${r2(cy + 4)}Z" fill="${tok}" class="n-accent"/>`);
    } else {
      parts.push(`<rect x="${r2(x + 2)}" y="${r2(y + 8)}" width="3" height="${r2(h - 16)}" rx="1.5" fill="${tok}" class="n-accent"/>`);
    }
    if (n.badge) {
      const bw = Math.ceil(textW(n.badge, 8.5) + 12);
      const bx = x + w - bw - (isLeader ? 30 : 10);
      parts.push(`<rect x="${r2(bx)}" y="${r2(y + 6)}" width="${bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${tok}" stroke-width="1"/>`);
      parts.push(`<text x="${r2(bx + bw / 2)}" y="${r2(y + 15.5)}" text-anchor="middle" class="badge-tx" fill="${tok}" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.badge)}</text>`);
    }
    parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 17)}" class="c-st" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${esc(fit(n.tag || '', 9, w - 76))}</text>`);
    parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 34)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12px var(--um-sans, sans-serif)">${esc(fit(elName(n), 12, w - 24))}</text>`);
    const entries = DEVOPS_ARR(n.logEntries);
    if (entries.length) {
      const slotW = Math.min(26, Math.floor((w - 24) / entries.length)), sx = x + 12, sy = y + h - 24;
      entries.forEach((ent, idx) => {
        const committed = idx < (n.commitIndex ?? entries.length);
        const lx = sx + idx * (slotW + 2);
        const txt = DEVOPS_OBJ(ent) ? `T${ent.term ?? 1}` : String(ent);
        parts.push(`<rect x="${r2(lx)}" y="${r2(sy)}" width="${r2(slotW)}" height="14" rx="2" fill="${committed ? `color-mix(in srgb, ${tok} 22%, var(--um-panel))` : 'var(--um-panel-2)'}" stroke="${committed ? tok : 'var(--um-border-2)'}" stroke-width="0.9"${committed ? '' : ' stroke-dasharray="2 2"'}/>`);
        parts.push(`<text x="${r2(lx + slotW / 2)}" y="${r2(sy + 10)}" text-anchor="middle" fill="var(--um-text)" style="font:600 8px var(--um-mono, monospace)">${esc(fit(txt, 8, slotW - 4))}</text>`);
      });
      const ci = Math.max(0, Math.min(entries.length, Number(n.commitIndex ?? entries.length)));
      if (ci > 0) {
        const barX = sx + ci * (slotW + 2) - 1;
        parts.push(`<path d="M${r2(barX)} ${r2(sy - 3)}V${r2(sy + 17)}" stroke="var(--um-green)" stroke-width="1.6"/>`);
      }
    }
    return `<g class="node dv-consensus-node" data-id="${esc(n.id)}" data-role="${esc(n.role || 'follower')}" data-shape="dv-consensus-node" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['dv-consensus-node'].ports = (n, side, k = 1) => portsOn(SHAPE['dv-consensus-node'], n, side, k);

function DEVOPS_consGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = DEVOPS_buildBoxes(model, view, DEVOPS_CONS_BOXES, 'dv-boundary', n => ({
    title: `${elName(n)}${DEVOPS_P(n).term != null ? ` [Term ${DEVOPS_P(n).term}]` : ''}`,
    strokeVar: 'var(--um-violet)',
    fillVar: 'color-mix(in srgb, var(--um-violet) 5%, var(--um-panel))',
  }));
  const shownSet = new Set(shown), P = id => (DEVOPS_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = DEVOPS_P(n);
    const role = String(p.role || (n.type === 'cons.Leader' ? 'leader' : n.type === 'cons.Candidate' ? 'candidate' : n.type === 'cons.Client' ? 'client' : 'follower')).toLowerCase();
    const tok = role === 'leader' ? '--um-green' : role === 'candidate' ? '--um-amber' : role === 'client' ? '--um-slate' : '--um-cyan';
    const badge = [p.term != null ? `T${p.term}` : '', role === 'leader' || role === 'candidate' ? role.toUpperCase() : ''].filter(Boolean).join(' · ');
    const d = {
      id, label: elName(n), type: n.type || 'cons.Follower', k: 'ops', shape: 'dv-consensus-node',
      role, logEntries: DEVOPS_ARR(p.log), commitIndex: p.commitIndex,
      tag: DEVOPS_word('Follower', n).toUpperCase(), badge,
      accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${DEVOPS_word('Follower', n)} ${elName(n)}${p.term != null ? `, term ${p.term}` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dv-consensus-node'].size(d) };
  });
  const edges = DEVOPS_edgeList(model, view, I)
    .filter(e => DEVOPS_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const lw = DEVOPS_lineWord('Append Entries', e);
      const lbl = DEVOPS_HAS(e.label) ? String(e.label) : undefined;
      return {
        id: e.id, _id: e.id, type: e.type || 'cons.AppendEntries', from: e.from, to: e.to, label: lbl,
        style: e.type === 'cons.RequestVote' ? 'dashed' : undefined,
        end: { from: 'none', to: 'arrow', ...(e.type === 'cons.RequestVote' || e.type === 'cons.Heartbeat' ? { dashed: true } : {}) },
        cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 54, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    DEVOPS_leg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Leader', 'Elected term leader with commit bar'),
    DEVOPS_leg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4" stroke-dasharray="3 2"/>', 'Candidate', 'Split-vote / election requester'),
    DEVOPS_leg('<rect x="3" y="4" width="6" height="8" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><rect x="11" y="4" width="6" height="8" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><path d="M19 2V14" stroke="var(--um-green)" stroke-width="1.6"/>', 'Commit Index', 'Replicated & committed log slots'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return DEVOPS_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, DEVOPS_gridVal(model, view));
}

registerDiagramType('dist.consensus', {
  title: 'Distributed consensus (Raft / Paxos)',
  pack: DEVOPS_PACK,
  untyped: 'Follower',
  untypedLine: 'Append Entries',
  elements: ['cons.Cluster', 'cons.Leader', 'cons.Follower', 'cons.Candidate', 'cons.Client'].map(type => ({ type, label: kindWord(type) })),
  lines: ['cons.AppendEntries', 'cons.RequestVote', 'cons.Heartbeat', 'cons.ClientWrite'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'cons.Leader': [{ key: 'term', label: 'Term', kind: 'number' }, { key: 'commitIndex', label: 'Commit Index', kind: 'number' }],
    'cons.Follower': [{ key: 'term', label: 'Term', kind: 'number' }, { key: 'commitIndex', label: 'Commit Index', kind: 'number' }],
    'cons.Candidate': [{ key: 'term', label: 'Term', kind: 'number' }],
  },
  boxes: (model, view) => DEVOPS_buildBoxes(model, view, DEVOPS_CONS_BOXES).boxes,
  flowRole: e => (!DEVOPS_OBJ(e) ? null : e.type === 'cons.Heartbeat' ? 'dep' : 'branch'),
  zoneOf: x => (!DEVOPS_OBJ(x) ? null : x.type === 'cons.Client' ? 'first' : null),
  layout: DEVOPS_consGeo,
  validate(model, view) {
    const out = [], I = DEVOPS_idx(model), shown = new Set(DEVOPS_ARR(view && view.nodeIds));
    const leadersByTerm = new Map();
    DEVOPS_ARR(model && model.nodes).forEach((n, i) => {
      if (!DEVOPS_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = DEVOPS_P(n);
      if (p.term != null && (!Number.isInteger(p.term) || p.term < 1)) {
        out.push({ level: 'warning', rule: 'consensus-term', path: `nodes[${i}].props.term`, ids: [n.id], message: `consensus-term: "${elName(n)}" term ${jsonText(p.term)} should be a positive integer` });
      }
      if (n.type === 'cons.Leader') {
        const k = String(p.term ?? 1);
        if (!leadersByTerm.has(k)) leadersByTerm.set(k, []);
        leadersByTerm.get(k).push(n.id);
      }
    });
    for (const [term, ids] of leadersByTerm) {
      if (ids.length > 1) {
        out.push({ level: 'error', rule: 'consensus-single-leader', path: 'nodes', ids, message: `consensus-single-leader: ${ids.length} leaders active in term ${term}` });
      }
    }
    return out;
  },
  rules: DEVOPS_CONS_RULES,
  word: DEVOPS_wordHook('Follower'),
  rows: DEVOPS_rowsHook(['term', 'role', 'commitIndex']),
  text: DEVOPS_textHook(),
  describe(model, viewId) {
    const v = DEVOPS_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = DEVOPS_idx(model), ids = DEVOPS_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a distributed consensus cluster of ${DEVOPS_plural(ids.length, 'node')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${DEVOPS_word('Follower', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'sequence-cascade',
    controls: ['fault'],
    enter: (svg, _geo, opts) => DEVOPS_mEnter(svg, opts, 440),
    interact: DEVOPS_mFocusInteract,
    simulate(svg, geo, arg) {
      if (!svg) return null;
      const { active } = DEVOPS_mSimArgs(arg);
      if (!active) {
        svg.querySelectorAll('.um-attack-edge,.um-wave').forEach(el => el.classList.remove('um-attack-edge', 'um-wave'));
        svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => DEVOPS_mSty(el, 'opacity', ''));
        return null;
      }
      const leaderIds = new Set(((geo && geo.nodes) || []).filter(n => n.role === 'leader').map(n => n.id));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id');
        if (leaderIds.has(id)) { DEVOPS_mSty(el, 'opacity', '0.4'); el.classList.remove('um-wave'); }
        else el.classList.add('um-wave');
      });
      svg.querySelectorAll('.edge-g').forEach(el => {
        const from = el.getAttribute('data-from');
        el.classList.toggle('um-attack-edge', leaderIds.has(from));
      });
      return { cancel() { svg.querySelectorAll('.um-attack-edge,.um-wave').forEach(el => el.classList.remove('um-attack-edge', 'um-wave')); svg.querySelectorAll('.node[data-id]').forEach(el => DEVOPS_mSty(el, 'opacity', '')); } };
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = DEVOPS_mClamp01(t), reset = u >= 0.999;
      if (reset) svg.querySelectorAll('.um-wave,.um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const p = i / Math.max(1, nodes.length);
        const f = reset ? 1 : DEVOPS_mClamp01((u - p * 0.5) / 0.32);
        el.classList.toggle('um-wave', !reset && u >= p * 0.5 && u <= p * 0.5 + 0.24);
        DEVOPS_mSty(el, 'opacity', String(r2(reset ? 1 : 0.28 + 0.72 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : DEVOPS_mClamp01((u - p * 0.5) / 0.32);
        DEVOPS_mSty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
      DEVOPS_mScrubPackets(svg, geo, u);
    },
    story(model, viewId) {
      const I = DEVOPS_idx(model), v = DEVOPS_view(model, viewId) || DEVOPS_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = DEVOPS_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const client = nodes.filter(n => n.type === 'cons.Client').map(n => n.id);
      const leader = nodes.filter(n => n.type === 'cons.Leader').map(n => n.id);
      const followers = nodes.filter(n => ['cons.Follower', 'cons.Candidate'].includes(n.type)).map(n => n.id);
      const steps = [
        client.length ? { view: vid, select: client[0], highlight: client, caption: 'Client Proposal: Client submits command to cluster leader.', duration: 2800 } : null,
        leader.length ? { view: vid, select: leader[0], highlight: leader, caption: 'Leader Log Append: Leader appends entry at current term and broadcasts AppendEntries.', duration: 2800 } : null,
        followers.length ? { view: vid, select: followers[0], highlight: followers, caption: 'Quorum Commit: Followers acknowledge replication and advance commit index.', duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `Consensus Cluster: ${DEVOPS_plural(ids.length, 'node')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'consensus'}-raft-story`, title: `${labelOr(v && v.title, 'Consensus')} — Replication`, steps } : null;
    },
  },
  edits: DEVOPS_edits('cons.Follower', 'cons.AppendEntries'),
});

/* ============================================================================
   4. dist.streaming — Event Streaming Partitions & Consumer Groups
   ============================================================================ */
const DEVOPS_STR_BOXES = new Set(['stream.Topic', 'stream.ConsumerGroup']);
const DEVOPS_STR_RULES = {
  'stream-lag-warn': 'Consumer or partition lag above 100 indicates backpressure',
};

SHAPE['dv-partition-lane'] = {
  size: n => ({ w: Math.max(168, Math.ceil(Math.max(textW(elName(n), 11.5) + 74, 186))), h: 58 }),
  out: (n, d = 0) => boxOut(6)(n, d),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n;
    const tok = n.accentVar || 'var(--um-cyan)';
    const fill = n.fillVar || `color-mix(in srgb, ${tok} 10%, var(--um-panel))`;
    const parts = [];
    parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-mask"/>`);
    parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-body" fill="${fill}" stroke="${tok}"/>`);
    parts.push(`<rect x="${r2(x + 2)}" y="${r2(y + 6)}" width="3" height="${r2(h - 12)}" rx="1.5" fill="${tok}" class="n-accent"/>`);
    parts.push(`<text x="${r2(x + 10)}" y="${r2(y + 18)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 11.5, w - 74))}</text>`);
    if (n.badge) {
      const bw = Math.ceil(textW(n.badge, 8.5) + 12), bx = x + w - bw - 8;
      parts.push(`<rect x="${r2(bx)}" y="${r2(y + 6)}" width="${bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${tok}" stroke-width="1"/>`);
      parts.push(`<text x="${r2(bx + bw / 2)}" y="${r2(y + 15.5)}" text-anchor="middle" class="badge-tx" fill="${tok}" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.badge)}</text>`);
    }
    const slots = 6, sw = (w - 20) / slots, sy = y + h - 22;
    for (let i = 0; i < slots; i++) {
      const sx = x + 10 + i * sw, committed = i < 4;
      parts.push(`<rect x="${r2(sx + 1)}" y="${r2(sy)}" width="${r2(sw - 3)}" height="13" rx="2" fill="${committed ? `color-mix(in srgb, ${tok} 24%, var(--um-panel))` : 'var(--um-panel-2)'}" stroke="${tok}" stroke-width="0.8"/>`);
      parts.push(`<text x="${r2(sx + sw / 2)}" y="${r2(sy + 9.5)}" text-anchor="middle" fill="var(--um-text)" style="font:600 7.5px var(--um-mono, monospace)">${(n.baseOffset || 0) + i}</text>`);
    }
    return `<g class="node dv-partition-lane" data-id="${esc(n.id)}" data-shape="dv-partition-lane" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['dv-partition-lane'].ports = (n, side, k = 1) => portsOn(SHAPE['dv-partition-lane'], n, side, k);

function DEVOPS_streamGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = DEVOPS_buildBoxes(model, view, DEVOPS_STR_BOXES, 'dv-boundary', n => ({
    title: `${elName(n)}${DEVOPS_P(n).partitions ? ` (${DEVOPS_P(n).partitions} partitions)` : ''}`,
    glyph: 'stream',
    strokeVar: n.type === 'stream.Topic' ? 'var(--um-cyan)' : 'var(--um-green)',
    fillVar: `color-mix(in srgb, ${n.type === 'stream.Topic' ? 'var(--um-cyan)' : 'var(--um-green)'} 5%, var(--um-panel))`,
  }));
  const shownSet = new Set(shown), P = id => (DEVOPS_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = DEVOPS_P(n);
    if (n.type === 'stream.Partition') {
      const lag = Number.isFinite(p.lag) ? Number(p.lag) : 0;
      const tok = lag > 100 ? '--um-rose' : lag > 0 ? '--um-amber' : '--um-cyan';
      const badge = `lag:${lag}`;
      const d = {
        id, label: elName(n), type: n.type, k: 'data', shape: 'dv-partition-lane',
        badge, baseOffset: Number.isFinite(p.offset) ? Number(p.offset) : 100,
        accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
        aria: `${DEVOPS_word('Partition', n)} ${elName(n)}, lag ${lag}`, col: P(id)[0], row: P(id)[1],
      };
      return { ...d, ...SHAPE['dv-partition-lane'].size(d) };
    }
    const isProd = n.type === 'stream.Producer', isCons = n.type === 'stream.Consumer';
    const lag = Number.isFinite(p.lag) ? Number(p.lag) : null;
    const tok = lag != null && lag > 100 ? '--um-rose' : isProd ? '--um-violet' : isCons ? '--um-green' : '--um-cyan';
    const badge = lag != null ? `lag:${lag}` : DEVOPS_HAS(p.key) ? String(p.key) : '';
    const d = {
      id, label: elName(n), type: n.type || 'stream.Consumer', k: 'data', shape: 'dv-card',
      prim: isProd ? 'chevron' : 'chamfer', glyph: 'stream', accentGlyph: isProd, badgeAccent: Boolean(badge),
      tag: DEVOPS_word('Consumer', n).toUpperCase(), badge, sub: [p.group, p.offset != null ? `off:${p.offset}` : ''].filter(DEVOPS_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${DEVOPS_word('Consumer', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dv-card'].size(d) };
  });
  const edges = DEVOPS_edgeList(model, view, I)
    .filter(e => DEVOPS_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const lw = DEVOPS_lineWord('Consumes', e), isDlq = e.type === 'stream.DLQ';
      const lbl = DEVOPS_HAS(e.label) ? String(e.label) : undefined;
      return {
        id: e.id, _id: e.id, type: e.type || 'stream.Consumes', from: e.from, to: e.to, label: lbl,
        style: isDlq ? 'security' : e.type === 'stream.Assigns' ? 'dashed' : undefined,
        end: { from: 'none', to: 'arrow', ...(isDlq || e.type === 'stream.Assigns' ? { dashed: true } : {}) },
        cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    DEVOPS_leg('<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Partition Lane', 'Ordered immutable offset log'),
    DEVOPS_leg('<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Consumer Group', 'Rebalanced partition consumers'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return DEVOPS_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, DEVOPS_gridVal(model, view));
}

registerDiagramType('dist.streaming', {
  title: 'Event streaming partitions & consumers',
  pack: DEVOPS_PACK,
  untyped: 'Consumer',
  untypedLine: 'Consumes',
  elements: ['stream.Producer', 'stream.Topic', 'stream.Partition', 'stream.ConsumerGroup', 'stream.Consumer'].map(type => ({ type, label: kindWord(type) })),
  lines: ['stream.Produces', 'stream.Assigns', 'stream.Consumes', 'stream.DLQ'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'stream.Topic': [{ key: 'partitions', label: 'Partitions', kind: 'number' }],
    'stream.Partition': [{ key: 'offset', label: 'Offset', kind: 'number' }, { key: 'lag', label: 'Lag', kind: 'number' }],
    'stream.Consumer': [{ key: 'lag', label: 'Lag', kind: 'number' }, { key: 'group', label: 'Group', kind: 'text' }],
  },
  boxes: (model, view) => DEVOPS_buildBoxes(model, view, DEVOPS_STR_BOXES).boxes,
  flowRole: e => (!DEVOPS_OBJ(e) ? null : e.type === 'stream.DLQ' ? 'dep' : 'branch'),
  zoneOf: x => (!DEVOPS_OBJ(x) ? null : x.type === 'stream.Producer' ? 'first' : null),
  layout: DEVOPS_streamGeo,
  validate(model, view) {
    const out = [], shown = new Set(DEVOPS_ARR(view && view.nodeIds));
    DEVOPS_ARR(model && model.nodes).forEach((n, i) => {
      if (!DEVOPS_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const lag = DEVOPS_P(n).lag;
      if (Number.isFinite(lag) && Number(lag) > 100) {
        out.push({ level: 'warning', rule: 'stream-lag-warn', path: `nodes[${i}].props.lag`, ids: [n.id], message: `stream-lag-warn: "${elName(n)}" lag (${lag}) exceeds 100` });
      }
    });
    return out;
  },
  rules: DEVOPS_STR_RULES,
  word: DEVOPS_wordHook('Consumer'),
  rows: DEVOPS_rowsHook(['partitions', 'offset', 'lag', 'key', 'group']),
  text: DEVOPS_textHook(),
  describe(model, viewId) {
    const v = DEVOPS_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = DEVOPS_idx(model), ids = DEVOPS_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a streaming partition topology of ${DEVOPS_plural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${DEVOPS_word('Consumer', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter: (svg, _geo, opts) => DEVOPS_mEnter(svg, opts, 440),
    interact: DEVOPS_mFocusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = DEVOPS_mClamp01(t), reset = u >= 0.999;
      if (reset) svg.querySelectorAll('.um-wave,.um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      svg.querySelectorAll('.family').forEach((el, i) => DEVOPS_mSty(el, 'opacity', String(reset ? 1 : r2(0.4 + 0.6 * DEVOPS_mClamp01((u - i * 0.08) / 0.4)))));
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => DEVOPS_mSty(el, 'opacity', String(reset ? 1 : r2(0.3 + 0.7 * DEVOPS_mClamp01((u - (i / Math.max(1, nodes.length)) * 0.45) / 0.35)))));
      svg.querySelectorAll('.edge-g').forEach((el, i) => DEVOPS_mSty(el, 'opacity', String(reset ? 1 : r2(0.25 + 0.75 * DEVOPS_mClamp01((u - (i / Math.max(1, edges.length)) * 0.45) / 0.35)))));
      DEVOPS_mScrubPackets(svg, geo, u);
    },
    story(model, viewId) {
      const I = DEVOPS_idx(model), v = DEVOPS_view(model, viewId) || DEVOPS_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = DEVOPS_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const prod = nodes.filter(n => n.type === 'stream.Producer').map(n => n.id);
      const parts = nodes.filter(n => ['stream.Topic', 'stream.Partition'].includes(n.type)).map(n => n.id);
      const cons = nodes.filter(n => ['stream.ConsumerGroup', 'stream.Consumer'].includes(n.type)).map(n => n.id);
      const steps = [
        prod.length ? { view: vid, select: prod[0], highlight: prod, caption: 'Event Producers: Producers append keyed events to topic partitions.', duration: 2800 } : null,
        parts.length ? { view: vid, select: parts[0], highlight: parts, caption: 'Partition Offset Lanes: Partitions maintain strict per-key offset ordering.', duration: 2800 } : null,
        cons.length ? { view: vid, select: cons[0], highlight: cons, caption: 'Consumer Group Reads: Consumer instances track committed offsets and lag.', duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `Streaming Partition Flow: ${DEVOPS_plural(ids.length, 'element')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'stream'}-story`, title: `${labelOr(v && v.title, 'Streaming')} — Partition Flow`, steps } : null;
    },
  },
  edits: DEVOPS_edits('stream.Consumer', 'stream.Consumes'),
});

/* ============================================================================
   5. devops.telemetry — Observability & Golden Signals Telemetry
   ============================================================================ */
const DEVOPS_TEL_RULES = {
  'tel-slo-threshold': 'Alert rules should declare an SLO target or numeric threshold',
};

SHAPE['dv-telemetry-card'] = {
  size: n => {
    const hasSpark = Array.isArray(n.series) && n.series.length >= 2;
    const tw = Math.max(textW(elName(n), 12), textW(n.sub || '', 9.5));
    return { w: Math.max(166, Math.min(248, Math.ceil(tw + 38))), h: hasSpark ? 82 : 56 };
  },
  out: (n, d = 0) => boxOut(8)(n, d),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n;
    const tok = n.accentVar || 'var(--um-cyan)';
    const fill = n.fillVar || `color-mix(in srgb, ${tok} 11%, var(--um-panel))`;
    const parts = [];
    parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="8" class="n-mask"/>`);
    parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="8" class="n-body" fill="${fill}" stroke="${tok}"/>`);
    parts.push(`<rect x="${r2(x + 2)}" y="${r2(y + 6)}" width="3" height="${r2(h - 12)}" rx="1.5" fill="${tok}" class="n-accent"/>`);
    parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 16)}" class="c-st" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${esc(fit(n.tag || '', 9, w - 72))}</text>`);
    if (n.badge) {
      const bw = Math.ceil(textW(n.badge, 8.5) + 12), bx = x + w - bw - 8;
      parts.push(`<rect x="${r2(bx)}" y="${r2(y + 5)}" width="${bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${tok}" stroke-width="1"/>`);
      parts.push(`<text x="${r2(bx + bw / 2)}" y="${r2(y + 14.5)}" text-anchor="middle" class="badge-tx" fill="${tok}" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.badge)}</text>`);
    }
    parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 32)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12px var(--um-sans, sans-serif)">${esc(fit(elName(n), 12, w - 24))}</text>`);
    if (n.sub) parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 45)}" class="c-sub" fill="var(--um-muted)" style="font:400 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, w - 24))}</text>`);
    if (Array.isArray(n.series) && n.series.length >= 2) {
      const sx = x + 12, sy = y + h - 27, sw = w - 24, sh = 20;
      const d = TYPED_SHAPES.sparkPath(n.series, sx, sy, sw, sh);
      parts.push(`<rect x="${r2(sx)}" y="${r2(sy)}" width="${r2(sw)}" height="${r2(sh)}" rx="3" fill="var(--um-stage-bg)" stroke="var(--um-border)" stroke-width="0.6"/>`);
      parts.push(`<path d="M${r2(sx)} ${r2(sy + 6)}H${r2(sx + sw)}" stroke="var(--um-rose)" stroke-width="0.8" stroke-dasharray="3 2" opacity="0.6"/>`);
      parts.push(`<path d="${d}" fill="none" stroke="${tok}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
    return `<g class="node dv-telemetry-card" data-id="${esc(n.id)}" data-shape="dv-telemetry-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['dv-telemetry-card'].ports = (n, side, k = 1) => portsOn(SHAPE['dv-telemetry-card'], n, side, k);

function DEVOPS_telGeo({ model, view, pos, memo }) {
  const I = DEVOPS_idx(model), shown = [...new Set(DEVOPS_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (DEVOPS_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = DEVOPS_P(n);
    const st = String(p.status || '').toLowerCase();
    const tok = st === 'firing' || n.type === 'tel.Pager' ? '--um-rose' : st === 'warn' || n.type === 'tel.AlertRule' ? '--um-amber' : n.type === 'tel.Traces' ? '--um-violet' : n.type === 'tel.Logs' ? '--um-green' : '--um-cyan';
    const hasSpark = ['tel.Collector', 'tel.Metrics', 'tel.Logs', 'tel.Traces', 'tel.AlertRule'].includes(n.type);
    const series = Array.isArray(p.series) && p.series.length >= 2 ? p.series : hasSpark ? [12, 18, 15, 24, 21, 34, 28, 42] : null;
    const badge = DEVOPS_HAS(p.slo) ? String(p.slo) : DEVOPS_HAS(p.threshold) ? String(p.threshold) : st ? st.toUpperCase() : '';
    const sub = [p.latencyMs != null ? `p99 ${p.latencyMs}ms` : '', p.errorRate != null ? `err ${p.errorRate}%` : ''].filter(DEVOPS_HAS).join(' · ');
    if (hasSpark) {
      const d = {
        id, label: elName(n), type: n.type || 'tel.Metrics', k: 'ops', shape: 'dv-telemetry-card',
        series, tag: DEVOPS_word('Metrics', n).toUpperCase(), badge, sub,
        accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
        aria: `${DEVOPS_word('Metrics', n)} ${elName(n)}${p.slo ? `, SLO ${p.slo}` : ''}`, col: P(id)[0], row: P(id)[1],
      };
      return { ...d, ...SHAPE['dv-telemetry-card'].size(d) };
    }
    const d = {
      id, label: elName(n), type: n.type || 'tel.Service', k: 'ops', shape: 'dv-card',
      prim: n.type === 'tel.Pager' ? 'shield' : 'chamfer', glyph: n.type === 'tel.Pager' ? 'alert' : 'auto',
      accentGlyph: n.type === 'tel.Pager', badgeAccent: Boolean(badge),
      tag: DEVOPS_word('Service', n).toUpperCase(), badge, sub,
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${DEVOPS_word('Service', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dv-card'].size(d) };
  });
  const edges = DEVOPS_edgeList(model, view, I)
    .filter(e => DEVOPS_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const lw = DEVOPS_lineWord('Emits', e), isTrig = e.type === 'tel.Triggers';
      const lbl = DEVOPS_HAS(e.label) ? String(e.label) : undefined;
      return {
        id: e.id, _id: e.id, type: e.type || 'tel.Emits', from: e.from, to: e.to, label: lbl,
        style: isTrig ? 'security' : undefined,
        end: { from: 'none', to: 'arrow', ...(isTrig ? { dashed: true } : {}) },
        cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 50, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    DEVOPS_leg('<path d="M2 12L7 8L12 10L18 4L25 7" fill="none" stroke="var(--um-cyan)" stroke-width="1.6"/>', 'Golden Signals', 'Inline sparkline & SLO threshold'),
    DEVOPS_leg('<path d="M14 2L5 5V9C5 12 8.5 14 14 15C19.5 14 23 12 23 9V5Z" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', 'Alert & Pager', 'Threshold breach notification'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return DEVOPS_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, DEVOPS_gridVal(model, view));
}

registerDiagramType('devops.telemetry', {
  title: 'Observability & golden signals',
  pack: DEVOPS_PACK,
  untyped: 'Service',
  untypedLine: 'Emits',
  elements: ['tel.Service', 'tel.Collector', 'tel.Metrics', 'tel.Logs', 'tel.Traces', 'tel.AlertRule', 'tel.Pager'].map(type => ({ type, label: kindWord(type) })),
  lines: ['tel.Emits', 'tel.Collects', 'tel.Evaluates', 'tel.Triggers'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'tel.Service': [{ key: 'slo', label: 'SLO', kind: 'text' }, { key: 'latencyMs', label: 'P99 Latency (ms)', kind: 'number' }, { key: 'errorRate', label: 'Error Rate (%)', kind: 'number' }],
    'tel.Metrics': [{ key: 'slo', label: 'SLO', kind: 'text' }, { key: 'status', label: 'Status', kind: 'enum', options: ['ok', 'warn', 'firing'] }],
    'tel.AlertRule': [{ key: 'threshold', label: 'Threshold', kind: 'text' }, { key: 'status', label: 'Status', kind: 'enum', options: ['ok', 'warn', 'firing'] }],
  },
  flowRole: e => (!DEVOPS_OBJ(e) ? null : e.type === 'tel.Triggers' ? 'dep' : 'branch'),
  zoneOf: x => (!DEVOPS_OBJ(x) ? null : x.type === 'tel.Service' ? 'first' : x.type === 'tel.Pager' ? 'under' : null),
  layout: DEVOPS_telGeo,
  validate(model, view) {
    const out = [], shown = new Set(DEVOPS_ARR(view && view.nodeIds));
    DEVOPS_ARR(model && model.nodes).forEach((n, i) => {
      if (!DEVOPS_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = DEVOPS_P(n);
      if (n.type === 'tel.AlertRule' && !DEVOPS_HAS(p.threshold) && !DEVOPS_HAS(p.slo)) {
        out.push({ level: 'warning', rule: 'tel-slo-threshold', path: `nodes[${i}].props`, ids: [n.id], message: `tel-slo-threshold: alert rule "${elName(n)}" lacks a threshold or SLO target` });
      }
    });
    return out;
  },
  rules: DEVOPS_TEL_RULES,
  word: DEVOPS_wordHook('Service'),
  rows: DEVOPS_rowsHook(['slo', 'threshold', 'latencyMs', 'errorRate', 'status']),
  text: DEVOPS_textHook(),
  describe(model, viewId) {
    const v = DEVOPS_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = DEVOPS_idx(model), ids = DEVOPS_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a telemetry & observability pipeline of ${DEVOPS_plural(ids.length, 'signal')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${DEVOPS_word('Service', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    controls: ['fault'],
    enter: (svg, _geo, opts) => DEVOPS_mEnter(svg, opts, 440),
    interact: DEVOPS_mFocusInteract,
    simulate(svg, geo, arg) {
      if (!svg) return null;
      const { active } = DEVOPS_mSimArgs(arg);
      if (!active) {
        svg.querySelectorAll('.um-attack-edge,.um-wave').forEach(el => el.classList.remove('um-attack-edge', 'um-wave'));
        return null;
      }
      const alertIds = new Set(((geo && geo.nodes) || []).filter(n => ['tel.AlertRule', 'tel.Pager', 'tel.Metrics'].includes(n.type)).map(n => n.id));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        if (alertIds.has(el.getAttribute('data-id'))) el.classList.add('um-wave');
      });
      svg.querySelectorAll('.edge-g').forEach(el => {
        const to = el.getAttribute('data-to');
        if (alertIds.has(to)) el.classList.add('um-attack-edge');
      });
      return { cancel() { svg.querySelectorAll('.um-attack-edge,.um-wave').forEach(el => el.classList.remove('um-attack-edge', 'um-wave')); } };
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = DEVOPS_mClamp01(t), reset = u >= 0.999;
      if (reset) svg.querySelectorAll('.um-wave,.um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const p = i / Math.max(1, nodes.length);
        const f = reset ? 1 : DEVOPS_mClamp01((u - p * 0.48) / 0.34);
        el.classList.toggle('um-wave', !reset && u >= p * 0.48 && u <= p * 0.48 + 0.24);
        DEVOPS_mSty(el, 'opacity', String(r2(reset ? 1 : 0.3 + 0.7 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : DEVOPS_mClamp01((u - p * 0.48) / 0.34);
        DEVOPS_mSty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      DEVOPS_mScrubPackets(svg, geo, u);
    },
    story(model, viewId) {
      const I = DEVOPS_idx(model), v = DEVOPS_view(model, viewId) || DEVOPS_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = DEVOPS_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const svc = nodes.filter(n => ['tel.Service', 'tel.Collector'].includes(n.type)).map(n => n.id);
      const sig = nodes.filter(n => ['tel.Metrics', 'tel.Logs', 'tel.Traces'].includes(n.type)).map(n => n.id);
      const al = nodes.filter(n => ['tel.AlertRule', 'tel.Pager'].includes(n.type)).map(n => n.id);
      const steps = [
        svc.length ? { view: vid, select: svc[0], highlight: svc, caption: 'Instrumentation & Collectors: Services emit OpenTelemetry metrics, logs, and traces.', duration: 2800 } : null,
        sig.length ? { view: vid, select: sig[0], highlight: sig, caption: 'Golden Signal Streams: Latency, traffic, errors, and saturation sparklines are evaluated.', duration: 2800 } : null,
        al.length ? { view: vid, select: al[0], highlight: al, caption: 'SLO Threshold & Pager: Threshold breach triggers on-call alert routing.', duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `Telemetry Pipeline: ${DEVOPS_plural(ids.length, 'signal')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'tel'}-story`, title: `${labelOr(v && v.title, 'Telemetry')} — Alert Pipeline`, steps } : null;
    },
  },
  edits: DEVOPS_edits('tel.Service', 'tel.Emits'),
});

/* ============================================================================
   6. devops.blast-radius — Incident Blast Radius & Failure Propagation
   ============================================================================ */
const DEVOPS_BLAST_RULES = {
  'blast-origin': 'Blast radius views should identify an Origin failure node',
  'blast-circuit-breaker': 'Cascading dependencies should be guarded by a CircuitBreaker or Fallback',
};
const DEVOPS_BLAST_MODES = new WeakMap();
const DEVOPS_BLAST_NOTA = Object.freeze(Object.assign(Object.create(null), {
  'blast.Origin': { prim: 'octagon', glyph: 'alert', accentGlyph: true },
  'blast.DirectDep': { prim: 'chamfer', glyph: 'auto' },
  'blast.Cascading': { prim: 'chamfer', glyph: 'alert' },
  'blast.CircuitBreaker': { prim: 'shield', glyph: 'shield', accentGlyph: true },
  'blast.Fallback': { prim: 'stadium', glyph: 'lb', accentGlyph: true },
}));

function DEVOPS_blastGeo({ model, view, pos, memo }) {
  const I = DEVOPS_idx(model), shown = [...new Set(DEVOPS_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (DEVOPS_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = DEVOPS_P(n);
    const nota = (n.type && Object.hasOwn(DEVOPS_BLAST_NOTA, n.type) ? DEVOPS_BLAST_NOTA[n.type] : null) || { prim: 'chamfer', glyph: 'auto' };
    const isOrigin = n.type === 'blast.Origin', isBreaker = n.type === 'blast.CircuitBreaker', isFallback = n.type === 'blast.Fallback';
    const tok = isOrigin ? '--um-rose' : isBreaker || isFallback ? '--um-green' : n.type === 'blast.DirectDep' ? '--um-orange' : '--um-amber';
    const badge = p.tripped ? 'TRIPPED' : DEVOPS_HAS(p.severity) ? String(p.severity).toUpperCase() : p.impactPct != null ? `${p.impactPct}%` : '';
    const d = {
      id, label: elName(n), type: n.type || 'blast.DirectDep', k: 'security', shape: 'dv-card',
      prim: nota.prim, glyph: nota.glyph, accentGlyph: !!nota.accentGlyph, badgeAccent: Boolean(badge),
      tag: DEVOPS_word('Direct Dep', n).toUpperCase(), badge, sub: [p.tier != null ? `Ring ${p.tier}` : '', p.impactPct != null ? `${p.impactPct}% impact` : ''].filter(DEVOPS_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      dashed: n.type === 'blast.Fallback',
      aria: `${DEVOPS_word('Direct Dep', n)} ${elName(n)}${p.severity ? `, ${p.severity}` : ''}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dv-card'].size(d) };
  });
  const edges = DEVOPS_edgeList(model, view, I)
    .filter(e => DEVOPS_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const lw = DEVOPS_lineWord('Propagates', e);
      const isProp = e.type === 'blast.Propagates' || e.type === 'blast.Degrades';
      const isIso = e.type === 'blast.Isolates' || e.type === 'blast.FallbacksTo';
      const lbl = DEVOPS_HAS(e.label) ? String(e.label) : undefined;
      return {
        id: e.id, _id: e.id, type: e.type || 'blast.Propagates', from: e.from, to: e.to, label: lbl,
        style: isProp ? 'security' : isIso ? 'added' : undefined,
        end: { from: 'none', to: 'arrow', ...(isIso ? { dashed: true } : {}) },
        cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 54, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const origin = g.nodes.find(n => n.type === 'blast.Origin') || g.nodes[0];
  const cx = origin ? origin.x + origin.w / 2 : g.bounds.x + g.bounds.w / 2;
  const cy = origin ? origin.y + origin.h / 2 : g.bounds.y + g.bounds.h / 2;
  const maxR = Math.max(120, maxOf(g.nodes.map(n => Math.hypot(n.x + n.w / 2 - cx, n.y + n.h / 2 - cy) + 26), 120));
  const rings = [
    { r: Math.round(maxR * 0.36), tok: '--um-rose', label: 'Tier 0' },
    { r: Math.round(maxR * 0.68), tok: '--um-orange', label: 'Tier 1' },
    { r: Math.round(maxR), tok: '--um-amber', label: 'Tier 2' },
  ];
  const legend = [
    DEVOPS_leg('<circle cx="14" cy="8" r="6" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', 'Blast Origin', 'Root incident fault source'),
    DEVOPS_leg('<path d="M14 2L5 5V9C5 12 8.5 14 14 15C19.5 14 23 12 23 9V5Z" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Circuit Breaker', 'Bulkhead halting failure cascade'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return DEVOPS_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)], blast: { cx, cy, rings } }, DEVOPS_gridVal(model, view));
}

registerDiagramType('devops.blast-radius', {
  title: 'Incident blast radius & failure propagation',
  pack: DEVOPS_PACK,
  untyped: 'Direct Dep',
  untypedLine: 'Propagates',
  elements: ['blast.Origin', 'blast.DirectDep', 'blast.Cascading', 'blast.CircuitBreaker', 'blast.Fallback'].map(type => ({ type, label: kindWord(type) })),
  lines: ['blast.Propagates', 'blast.Isolates', 'blast.Degrades', 'blast.FallbacksTo'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'blast.Origin': [{ key: 'severity', label: 'Severity', kind: 'enum', options: ['sev1', 'sev2', 'sev3'] }, { key: 'impactPct', label: 'Impact (%)', kind: 'number' }],
    'blast.DirectDep': [{ key: 'tier', label: 'Tier', kind: 'number' }, { key: 'impactPct', label: 'Impact (%)', kind: 'number' }],
    'blast.CircuitBreaker': [{ key: 'tripped', label: 'Tripped', kind: 'bool' }],
  },
  flowRole: e => (!DEVOPS_OBJ(e) ? null : e.type === 'blast.Isolates' || e.type === 'blast.FallbacksTo' ? 'dep' : 'branch'),
  zoneOf: x => (!DEVOPS_OBJ(x) ? null : x.type === 'blast.Origin' ? 'first' : x.type === 'blast.Fallback' ? 'under' : null),
  layout: DEVOPS_blastGeo,
  draw(g) {
    if (!g.blast) return { under: '', over: '' };
    const { cx, cy, rings } = g.blast;
    const svg = rings.map(rg => `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(rg.r)}" fill="none" stroke="var(${rg.tok})" stroke-width="1" stroke-dasharray="5 4" opacity="0.32" class="blast-ring"/>`).join('');
    return { under: `<g class="blast-rings">${svg}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = DEVOPS_idx(model), shown = DEVOPS_ARR(view && view.nodeIds).filter(id => I.at.has(id));
    const types = shown.map(id => I.at.get(id).type);
    if (shown.length > 1 && types.some(t => String(t).startsWith('blast.')) && !types.includes('blast.Origin')) {
      out.push({ level: 'warning', rule: 'blast-origin', path: 'nodes', ids: [shown[0]], message: 'blast-origin: blast radius view has no blast.Origin node' });
    }
    if (types.includes('blast.Cascading') && !types.includes('blast.CircuitBreaker') && !types.includes('blast.Fallback')) {
      const cid = shown.find(id => I.at.get(id).type === 'blast.Cascading');
      out.push({ level: 'warning', rule: 'blast-circuit-breaker', path: 'nodes', ids: [cid], message: 'blast-circuit-breaker: cascading blast path has no CircuitBreaker or Fallback isolation' });
    }
    return out;
  },
  rules: DEVOPS_BLAST_RULES,
  word: DEVOPS_wordHook('Direct Dep'),
  rows: DEVOPS_rowsHook(['tier', 'severity', 'tripped', 'impactPct']),
  text: DEVOPS_textHook(),
  describe(model, viewId) {
    const v = DEVOPS_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = DEVOPS_idx(model), ids = DEVOPS_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a blast radius graph of ${DEVOPS_plural(ids.length, 'service')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${DEVOPS_word('Direct Dep', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    controls: ['trace', 'fault'],
    enter: (svg, _geo, opts) => DEVOPS_mEnter(svg, opts, 440),
    interact: DEVOPS_mFocusInteract,
    simulate(svg, geo, arg) {
      if (!svg) return null;
      const { active, mode } = DEVOPS_mSimArgs(arg);
      let state = DEVOPS_BLAST_MODES.get(svg);
      if (!state) {
        state = { trace: false, fault: false };
        DEVOPS_BLAST_MODES.set(svg, state);
      }
      const clearMode = m => {
        if (m === 'trace') {
          state.trace = false;
          svg.querySelectorAll('.um-trace-hot').forEach(el => el.classList.remove('um-trace-hot'));
        } else if (m === 'fault') {
          state.fault = false;
          svg.querySelectorAll('.um-attack-edge').forEach(el => el.classList.remove('um-attack-edge'));
        } else {
          state.trace = false;
          state.fault = false;
          svg.querySelectorAll('.um-attack-edge,.um-trace-hot').forEach(el => el.classList.remove('um-attack-edge', 'um-trace-hot'));
        }
        if (!state.trace && !state.fault) {
          svg.querySelectorAll('.um-wave').forEach(el => el.classList.remove('um-wave'));
          DEVOPS_BLAST_MODES.delete(svg);
        }
      };
      if (!active) {
        clearMode(mode);
        return null;
      }
      const edges = (geo && geo.edges) || [];
      const breakerIds = new Set(((geo && geo.nodes) || []).filter(n => n.type === 'blast.CircuitBreaker').map(n => n.id));
      const effMode = mode === 'trace' ? 'trace' : 'fault';
      if (effMode === 'trace') {
        state.trace = true;
        svg.querySelectorAll('.edge-g').forEach((el, i) => {
          const e = edges[i];
          el.classList.toggle('um-trace-hot', Boolean(e && (e.type === 'blast.Propagates' || e.type === 'blast.Degrades')));
        });
        svg.querySelectorAll('.node[data-id]').forEach(el => el.classList.add('um-wave'));
      } else {
        state.fault = true;
        svg.querySelectorAll('.edge-g').forEach((el, i) => {
          const e = edges[i];
          el.classList.toggle('um-attack-edge', Boolean(e && !breakerIds.has(e.from) && e.type !== 'blast.Isolates'));
        });
        svg.querySelectorAll('.node[data-id],.blast-ring').forEach(el => el.classList.add('um-wave'));
      }
      return { cancel() { clearMode(effMode); } };
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = DEVOPS_mClamp01(t), reset = u >= 0.999;
      if (reset) svg.querySelectorAll('.um-wave,.um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      svg.querySelectorAll('.blast-ring').forEach((el, i) => {
        el.classList.toggle('um-wave', !reset && u >= i * 0.25 && u <= i * 0.25 + 0.35);
      });
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const p = i / Math.max(1, nodes.length);
        const f = reset ? 1 : DEVOPS_mClamp01((u - p * 0.5) / 0.32);
        el.classList.toggle('um-wave', !reset && u >= p * 0.5 && u <= p * 0.5 + 0.22);
        DEVOPS_mSty(el, 'opacity', String(r2(reset ? 1 : 0.3 + 0.7 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : DEVOPS_mClamp01((u - p * 0.5) / 0.32);
        DEVOPS_mSty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      DEVOPS_mScrubPackets(svg, geo, u);
    },
    story(model, viewId) {
      const I = DEVOPS_idx(model), v = DEVOPS_view(model, viewId) || DEVOPS_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = DEVOPS_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const origin = nodes.filter(n => n.type === 'blast.Origin').map(n => n.id);
      const deps = nodes.filter(n => ['blast.DirectDep', 'blast.Cascading'].includes(n.type)).map(n => n.id);
      const iso = nodes.filter(n => ['blast.CircuitBreaker', 'blast.Fallback'].includes(n.type)).map(n => n.id);
      const steps = [
        origin.length ? { view: vid, select: origin[0], highlight: origin, caption: 'Failure Origin (Ring 0): Primary fault initiates outward radial impact.', duration: 2800 } : null,
        deps.length ? { view: vid, select: deps[0], highlight: deps, caption: 'Direct & Cascading Impact: Dependent services experience latency spikes or degradation.', duration: 2800 } : null,
        iso.length ? { view: vid, select: iso[0], highlight: iso, caption: 'Circuit Breaker Containment: Tripped circuit breakers isolate blast radius and engage fallbacks.', duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `Blast Radius: ${DEVOPS_plural(ids.length, 'service')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'blast'}-story`, title: `${labelOr(v && v.title, 'Blast Radius')} — Propagation`, steps } : null;
    },
  },
  edits: DEVOPS_edits('blast.DirectDep', 'blast.Propagates'),
});

export { DEVOPS_PACK };
