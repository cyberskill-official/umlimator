import { registerDiagramType, idTable, kindWord, countOf } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2, accentRing } from '../draw/shapes.js';
import { ENDS, brLines, PRIMITIVES, drawPackGlyph, minOf, maxOf, resolveOverlaps } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Modern Data & Eventing Pack (umlimator/data) ----------
   Registers 5 data & event-driven diagram types:
   - data.medallion       Bronze/Silver/Gold Lakehouse + Quality Policies
   - data.dp-integration  Sources -> Core -> Consumers Integration Hub
   - data.db-schema       Physical SQL Tables, Types, Indexes, Constraints, Column FKs
   - data.event-modeling  Timeline + Commands + Events + Read Models + Views
   - data.event-storming  Domain Events / Commands / Aggregates / Policies / Bounded Contexts
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

const DT_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const DT_ARR = x => (Array.isArray(x) ? x : []);
const DT_HAS = x => x != null && String(x).trim() !== '';
const DT_P = x => (DT_OBJ(x && x.props) ? x.props : {});
const dtPlural = (k, w) => countOf(k, w);
const dtIdx = model => {
  const at = new Map(), edges = [];
  DT_ARR(model && model.nodes).forEach(n => { if (DT_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  DT_ARR(model && model.edges).forEach(e => { if (DT_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const dtEdgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const dtWord = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const dtLineWord = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const dtWordHook = untyped => (model, id) => {
  const n = dtIdx(model).at.get(id);
  return n ? dtWord(untyped, n) : null;
};
const dtRowsHook = keys => (model, _view, id) => {
  const n = dtIdx(model).at.get(id);
  if (!n) return null;
  const p = DT_P(n);
  const rows = keys.filter(k => DT_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return rows.length ? rows : null;
};
const dtP4RowsHook = keys => (model, _view, id) => {
  const n = dtIdx(model).at.get(id);
  if (!n) return null;
  const p = DT_P(n);
  const propRows = keys.filter(k => DT_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  const memRows = dtP4MemberRows(n).map(r => [r.mark, r.name, r.dtype].filter(Boolean).join(' ')).filter(Boolean);
  const rows = [...propRows, ...memRows];
  return rows.length ? rows : null;
};
const dtTextHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...dtIdx(model).edges];
  const e = edges.find(x => DT_OBJ(x) && (x.id === id || x._id === id));
  return e && DT_HAS(e.label) ? String(e.label) : null;
};
const dtFreeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'data').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'data';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const dtGridVal = (model, view) => (view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0);
const dtSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function dtSnapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({
    ...n,
    x: dtSnap(n.x, g), y: dtSnap(n.y, g),
    w: Math.max(g, dtSnap(n.w, g)), h: Math.max(g, dtSnap(n.h, g)),
    ...(Array.isArray(n.rowPorts) ? { rowPorts: n.rowPorts.map(p => ({ ...p, x: dtSnap(p.x, g), y: dtSnap(p.y, g) })) } : {}),
  }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = DT_ARR(geo.families).map(f => ({ ...f, x: dtSnap(f.x, g), y: dtSnap(f.y, g), w: Math.max(g, dtSnap(f.w, g)), h: Math.max(g, dtSnap(f.h, g)) }));
  const edges = DT_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [dtSnap(x, g), dtSnap(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: dtSnap(e.lbl.x, g), y: dtSnap(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: dtSnap(geo.bounds.x, g), y: dtSnap(geo.bounds.y, g), w: Math.max(g, dtSnap(geo.bounds.w, g)), h: Math.max(g, dtSnap(geo.bounds.h, g)) };
  const dtP4Splines = Array.isArray(geo.dtP4Splines)
    ? geo.dtP4Splines.map(sp => {
        const x1 = dtSnap(sp.x1, g), y1 = dtSnap(sp.y1, g);
        const x2 = dtSnap(sp.x2, g), y2 = dtSnap(sp.y2, g);
        const goRight = x1 <= x2;
        const dx = Math.max(24, Math.abs(x2 - x1) * 0.45);
        const cx1 = goRight ? x1 + dx : x1 - dx;
        const cx2 = goRight ? x2 - dx : x2 + dx;
        return {
          ...sp,
          x1, y1, x2, y2,
          d: `M${r2(x1)} ${r2(y1)}C${r2(cx1)} ${r2(y1)} ${r2(cx2)} ${r2(y2)} ${r2(x2)} ${r2(y2)}`,
        };
      })
    : undefined;
  return { ...geo, nodes, byId, families, edges, bounds, ...(dtP4Splines ? { dtP4Splines } : {}) };
}
const dtLeg = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const dtWrap = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

const dtM_clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const dtM_sty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const dtM_waapi = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function dtM_along(pts, u) {
  if (!pts || !pts.length) return null;
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
    segs.push(l); total += l;
  }
  if (!total) return pts[0];
  let d = dtM_clamp01(u) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = segs[i] > 0 ? d / segs[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    }
    d -= segs[i];
  }
  return pts[pts.length - 1];
}
function dtM_scrubPackets(svg, geo, t) {
  const edges = (geo && geo.edges) || [];
  const edgeByIdx = new Map(edges.map((e, i) => [String(i), e]));
  const reset = t >= 0.999 || t <= 0.001;
  svg.querySelectorAll('.flow-packets .tour-packet').forEach((pkt, pi) => {
    const idx = pkt.getAttribute('data-i');
    const e = idx != null ? edgeByIdx.get(idx) : edges[pi];
    const pts = e && (e.pts || (e.p1 && e.p2 ? [e.p1, e.p2] : null));
    if (reset || !pts) {
      dtM_sty(pkt, 'opacity', '');
      pkt.removeAttribute('transform');
      return;
    }
    const phase = dtM_clamp01((t * 1.35 - (pi % 4) * 0.07) % 1);
    const pt = dtM_along(pts, phase);
    if (pt) {
      pkt.setAttribute('transform', `translate(${r2(pt[0])} ${r2(pt[1])})`);
      dtM_sty(pkt, 'opacity', String(r2(Math.sin(phase * Math.PI) * 0.85 + 0.15)));
    }
  });
}
function dtM_enter(svg, opts, duration = 450) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.node,.em-bands rect').forEach((el, i) => {
    const a = dtM_waapi(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 28, 360), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function dtM_focusInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
      el.classList.remove('um-wave');
      dtM_sty(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    dtM_sty(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    dtM_sty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}

/* ---- Shared Data Primitives & Card Shape ---- */
const DT_PRIMS = {
  cylinder: PRIMITIVES.cylinder({ ryRatio: 0.14 }),
  shield: PRIMITIVES.shield({ apex: 15 }),
  hex: PRIMITIVES.elongatedHex({ point: 15 }),
  chevron: PRIMITIVES.chevron({ tip: 13 }),
  doc: PRIMITIVES.foldedDoc({ fold: 12 }),
  sticky: PRIMITIVES.stickyNote({ curl: 13 }),
  win: PRIMITIVES.wireframeWin({ barH: 15 }),
  openStore: PRIMITIVES.openStore(),
  actor: PRIMITIVES.actorSilh(),
  diamond: PRIMITIVES.diamond({ ch: 0 }),
  stadium: PRIMITIVES.stadium(),
  sharp: PRIMITIVES.chamferRect({ ch: 0, corners: 'all' }),
};
const dtPrimOf = n => (n && n.prim && DT_PRIMS[n.prim]) || null;

const DT_CARD = { px: 12, lh: 15, sub: 10, slh: 13, padX: 14, padY: 9, minW: 142, maxW: 256 };
function dtCardParts(n) {
  if (n.stickySquare) {
    const ls = dtWrap(elName(n), 11.5, 108, 3);
    const w = 132, h = Math.max(92, 34 + ls.length * 14 + (DT_HAS(n.sub) ? 14 : 0));
    return { ls, tag: n.tag || '', sub: n.sub ? fit(String(n.sub), 9.5, 108) : '', badge: n.badge || '', bw: 0, w, h, padTop: 10, padBot: 14, P0: dtPrimOf(n) };
  }
  if (n.prim === 'diamond') {
    const ls = dtWrap(elName(n), 11, 88, 2);
    const w = 136, h = 88;
    return { ls, tag: n.tag || '', sub: n.sub ? fit(String(n.sub), 9.5, 84) : '', badge: '', bw: 0, w, h, padTop: 20, padBot: 16, P0: dtPrimOf(n) };
  }
  const extraX = (n.prim === 'hex' || n.prim === 'chevron' ? 22 : n.prim === 'stadium' ? 12 : 0) + (n.glyph ? 14 : 0);
  const padTop = n.prim === 'win' ? 18 : n.prim === 'cylinder' ? 13 : n.prim === 'actor' ? 16 : DT_CARD.padY;
  const padBot = n.prim === 'cylinder' ? 12 : n.prim === 'shield' ? 15 : DT_CARD.padY;
  const max = DT_CARD.maxW - 2 * DT_CARD.padX - extraX;
  const ls = dtWrap(elName(n), DT_CARD.px, Math.max(60, max), 2);
  const tag = DT_HAS(n.tag) ? fit(String(n.tag), DT_CARD.sub, Math.max(40, max)) : '';
  const sub = DT_HAS(n.sub) ? fit(String(n.sub), DT_CARD.sub, Math.max(40, max)) : '';
  const badge = DT_HAS(n.badge) ? String(n.badge) : '';
  const bw = badge ? Math.ceil(textW(badge, 9) + 12) : 0;
  const tw = Math.max(widest(ls, l => textW(l, DT_CARD.px)), tag ? textW(tag, DT_CARD.sub) + (bw ? bw + 6 : 0) : bw, sub ? textW(sub, DT_CARD.sub) : 0);
  const w = Math.ceil(Math.min(DT_CARD.maxW + extraX, Math.max(DT_CARD.minW, tw + 2 * DT_CARD.padX + extraX)));
  const h = Math.ceil(padTop + padBot + (tag || badge ? DT_CARD.slh + 2 : 0) + ls.length * DT_CARD.lh + (sub ? DT_CARD.slh + 2 : 0) + (n.refineBars ? 10 : 0));
  return { ls, tag, sub, badge, bw, w, h, padTop, padBot, P0: dtPrimOf(n) };
}
function dtCardOut(n, d = 0) {
  const P0 = dtPrimOf(n);
  return P0 ? P0.out(n, d) : boxOut(7)(n, d);
}
function dtCardFace(n) {
  const P0 = dtPrimOf(n);
  return P0 ? P0.face(n) : [n.y, n.y + n.h];
}
function dtCardInset(n, s, t) {
  const P0 = dtPrimOf(n);
  return P0 ? P0.inset(n, s, t) : SHAPE.box.inset(n, s, t);
}

SHAPE['dt-card'] = {
  size: n => { const p = dtCardParts(n); return { w: p.w, h: p.h }; },
  out: (n, d = 0) => dtCardOut(n, d),
  face: n => dtCardFace(n),
  inset: (n, s, t) => dtCardInset(n, s, t),
  draw(n) {
    const P = dtCardParts(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-border-2)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const out = dtCardOut(n, 0);
    const isDiamond = n.prim === 'diamond';
    const leftPad = DT_CARD.padX + (n.prim === 'hex' || n.prim === 'chevron' ? 12 : n.prim === 'stadium' ? 6 : 0);
    const rightPad = DT_CARD.padX + (n.prim === 'hex' || n.prim === 'chevron' ? 12 : n.prim === 'stadium' ? 6 : 0);
    const max = isDiamond ? 86 : Math.max(40, w - (n.stickySquare ? 28 : leftPad + rightPad));
    let ty = y + P.padTop;
    const parts = [`<path d="${out}" class="n-mask"/>`];
    if (n.prim === 'openStore') {
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" fill="${fill}"/>`);
      parts.push(`<path d="${out}" class="n-body" fill="none" stroke="${stroke}"${n.dashed ? ' stroke-dasharray="5 3"' : ''}/>`);
    } else {
      parts.push(`<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${n.dashed ? ' stroke-dasharray="5 3"' : ''}/>`);
    }
    if (P.P0 && P.P0.det) parts.push(P.P0.det(n, stroke, fill));
    if (n.hexPorts) {
      parts.push(`<circle cx="${r2(x + 4)}" cy="${r2(y + h / 2)}" r="3.2" fill="var(--um-panel)" stroke="${accent}" stroke-width="1.5" class="n-accent"/>`);
      parts.push(`<circle cx="${r2(x + w - 4)}" cy="${r2(y + h / 2)}" r="3.2" fill="var(--um-panel)" stroke="${accent}" stroke-width="1.5" class="n-accent"/>`);
    }
    if (n.dualGear) {
      parts.push(`<g class="n-accent">${drawPackGlyph('auto', x + w - 28, y + 6, 13, { color: accent, className: 'n-accent' })}${drawPackGlyph('auto', x + w - 18, y + 12, 10, { color: accent, className: 'n-accent' })}</g>`);
    } else if (n.glyph) {
      const gx = isDiamond ? x + w / 2 - 6 : x + w - rightPad - 10;
      const gy = isDiamond ? y + 7 : y + (n.prim === 'win' ? 18 : n.prim === 'cylinder' ? 12 : 7);
      parts.push(`<g class="n-glyph">${drawPackGlyph(n.glyph, gx, gy, 13, { color: accent, className: n.accentGlyph ? 'n-accent' : '' })}</g>`);
    }
    if (!P.P0?.det && !n.dualGear && !n.accentGlyph) {
      parts.push(`<rect x="${r2(x + (n.prim === 'chevron' ? 11 : 1))}" y="${r2(y + 6)}" width="3" height="${r2(Math.max(8, h - 12))}" rx="1.5" fill="${accent}" class="n-accent"/>`);
    }
    if (!isDiamond && (P.tag || P.badge)) {
      const tagX = n.stickySquare ? x + 12 : x + leftPad;
      const tagMax = max - (P.bw ? P.bw + 6 : 0) - (n.glyph || n.dualGear ? 16 : 0);
      if (P.tag) parts.push(`<text x="${r2(tagX)}" y="${r2(ty + 9.5)}" class="c-st" fill="${n.stickySquare ? accent : 'var(--um-muted)'}" style="font:700 9px var(--um-mono, monospace)">${esc(fit(P.tag, 9, Math.max(24, tagMax)))}</text>`);
      if (P.badge) {
        const bx = x + w - rightPad - P.bw - (n.glyph ? 14 : 0);
        parts.push(`<rect x="${r2(bx)}" y="${r2(ty - 1)}" width="${P.bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${accent}" stroke-width="1"/>`);
        parts.push(`<text x="${r2(bx + P.bw / 2)}" y="${r2(ty + 8.5)}" text-anchor="middle" class="badge-tx" fill="${accent}" style="font:700 8.5px var(--um-mono, monospace)">${esc(P.badge)}</text>`);
      }
      ty += DT_CARD.slh + 2;
    }
    P.ls.forEach((l, i) => {
      const tx = isDiamond ? x + w / 2 : n.stickySquare ? x + 12 : x + leftPad;
      const anchor = isDiamond ? ' text-anchor="middle"' : '';
      parts.push(`<text x="${r2(tx)}" y="${r2(ty + 11.5)}"${anchor} class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${n.stickySquare ? 11.5 : DT_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, n.stickySquare ? 11.5 : DT_CARD.px, max - (!isDiamond && !P.tag && !P.badge && n.glyph ? 14 : 0)))}</text>`);
      ty += n.stickySquare ? 14 : DT_CARD.lh;
    });
    if (P.sub) {
      const sx = isDiamond ? x + w / 2 : n.stickySquare ? x + 12 : x + leftPad;
      parts.push(`<text x="${r2(sx)}" y="${r2(ty + 10.5)}"${isDiamond ? ' text-anchor="middle"' : ''} class="c-sub" fill="var(--um-muted)" style="font:400 ${DT_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, DT_CARD.sub, max))}</text>`);
    }
    if (n.refineBars) {
      const by = y + h - 13;
      for (let b = 0; b < n.refineBars; b++) {
        parts.push(`<rect x="${r2(x + leftPad + b * 14)}" y="${r2(by)}" width="10" height="3.5" rx="1.75" fill="${accent}" class="n-accent"/>`);
      }
    }
    return `<g class="node dt-card" data-id="${esc(n.id)}" data-shape="dt-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['dt-card'].ports = (n, side, k = 1) => portsOn(SHAPE['dt-card'], n, side, k);

SHAPE['dt-group'] = {
  titleLh: 16,
  frame: f => `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="8" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.3' : '0'}" stroke="${f.strokeVar || 'var(--um-border-2)'}" stroke-dasharray="${f.dashed ? '6 4' : 'none'}"/>`
    + brLines(labelOr(f.title, elName(f))).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11.5, Math.max(24, f.w - 24)))}</text>`).join(''),
};

function dtBuildBoxes(model, view, boxTypes, extra = _n => ({})) {
  const I = dtIdx(model), shown = [...new Set(DT_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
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
      ...(p ? { parent: p } : {}), shape: 'dt-group', aria: `${kindWord(n.type)} ${elName(n)}`, ...extra(n),
    });
  });
  return { I, shown, boxes, open };
}

function dtEdits(defaultNode, defaultLine) {
  return {
    add(model, view, entry, label, at) {
      const type = (entry && entry.type) || defaultNode;
      const id = dtFreeId(model, type.split('.').pop());
      const sel = DT_ARR(at && at.sel).find(Boolean);
      const I = dtIdx(model);
      const parent = sel && I.at.has(sel) ? sel : undefined;
      const vid = DT_OBJ(view) ? view.id : (typeof view === 'string' ? view : undefined);
      return [{ op: 'add', element: { id, type, label: DT_HAS(label) ? label : kindWord(type), ...(DT_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: vid }];
    },
    connect(model, _view, from, to, _at, line) {
      if (from === to) return null;
      const I = dtIdx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must be elements of the model' };
      const type = (line && line.type) || defaultLine;
      return [{ op: 'add', element: { id: dtFreeId(model, `${from}-${to}`), type, from, to, ...(line && line.label ? { label: line.label } : {}) } }];
    },
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
  };
}

/* ============================================================================
   11. data.medallion — Bronze / Silver / Gold Lakehouse + Quality Policies
   ============================================================================ */
const DT_MED_TIER = {
  'data.Source': [0, 'SOURCE', '--um-slate'],
  'data.BronzeTable': [1, 'BRONZE', '--um-medallion-bronze, var(--um-orange)'],
  'data.SilverTable': [2, 'SILVER', '--um-medallion-silver, var(--um-cyan)'],
  'data.GoldTable': [3, 'GOLD', '--um-medallion-gold, var(--um-amber)'],
  'data.PlatinumTable': [4, 'PLATINUM', '--um-medallion-platinum, var(--um-cyan)'],
  'data.QualityPolicy': [2, 'QUALITY', '--um-green'],
};
const DT_MED_RULES = {
  'medallion-direction': 'lakehouse data flows forward from Source -> Bronze -> Silver -> Gold',
  'medallion-quality': 'Silver and Gold tables have a linked quality policy or upstream transform',
};
function dtMedGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = dtBuildBoxes(model, view, new Set(['data.Zone']), n => {
    const tier = String(DT_P(n).tier || '').toLowerCase();
    const tok = tier === 'bronze' ? '--um-medallion-bronze, var(--um-orange)' : tier === 'silver' ? '--um-medallion-silver, var(--um-cyan)' : tier === 'gold' ? '--um-medallion-gold, var(--um-amber)' : '--um-border-2';
    return { strokeVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 7%, var(--um-panel))` };
  });
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const medNota = {
    'data.Source': { prim: 'win', glyph: 'stream', bars: 0 },
    'data.BronzeTable': { prim: 'cylinder', glyph: 'bronze', bars: 1 },
    'data.SilverTable': { prim: 'cylinder', glyph: 'silver', bars: 2 },
    'data.GoldTable': { prim: 'cylinder', glyph: 'gold', bars: 3 },
    'data.PlatinumTable': { prim: 'cylinder', glyph: 'gold', bars: 4 },
    'data.QualityPolicy': { prim: 'shield', glyph: 'shield', bars: 0, accentGlyph: true },
  };
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = DT_P(n), m = DT_MED_TIER[n.type] || [1, 'TABLE', '--um-cyan'];
    const tok = m[2], nota = medNota[n.type] || medNota['data.BronzeTable'];
    const d = {
      id, label: elName(n), type: n.type || 'data.BronzeTable', k: n.type === 'data.QualityPolicy' ? 'security' : 'database',
      shape: 'dt-card', prim: nota.prim, glyph: nota.glyph, refineBars: nota.bars, accentGlyph: !!nota.accentGlyph,
      tag: m[1], badge: p.onFail ? String(p.onFail).toUpperCase() : p.format ? String(p.format).toUpperCase() : '',
      sub: [p.rules, p.sla, p.owner].filter(DT_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 12%, var(--um-panel))`,
      aria: `${dtWord('Bronze Table', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-card'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Transforms', e), lbl = DT_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'data.Transforms', from: e.from, to: e.to,
      label: lbl,
      style: e.type === 'data.EnforcesQuality' ? 'added' : undefined,
      end: { from: 'none', to: 'arrow', ...(e.type === 'data.EnforcesQuality' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    dtLeg('<ellipse cx="14" cy="4.5" rx="9" ry="2.5" fill="var(--um-medallion-bronze-f)" stroke="var(--um-medallion-bronze)" stroke-width="1.4"/><path d="M5 4.5V12A9 2.5 0 0 0 23 12V4.5" fill="none" stroke="var(--um-medallion-bronze)" stroke-width="1.4"/>', 'Bronze', 'Raw ingested layer'),
    dtLeg('<ellipse cx="14" cy="4.5" rx="9" ry="2.5" fill="var(--um-medallion-silver-f)" stroke="var(--um-medallion-silver)" stroke-width="1.4"/><path d="M5 4.5V12A9 2.5 0 0 0 23 12V4.5" fill="none" stroke="var(--um-medallion-silver)" stroke-width="1.4"/>', 'Silver', 'Cleansed & conformed layer'),
    dtLeg('<ellipse cx="14" cy="4.5" rx="9" ry="2.5" fill="var(--um-medallion-gold-f)" stroke="var(--um-medallion-gold)" stroke-width="1.4"/><path d="M5 4.5V12A9 2.5 0 0 0 23 12V4.5" fill="none" stroke="var(--um-medallion-gold)" stroke-width="1.4"/>', 'Gold', 'Curated business aggregates'),
    dtLeg('<path d="M14 2L5 5V9C5 12 8.5 14 14 15C19.5 14 23 12 23 9V5Z" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Quality policy', 'Schema & expectation gate'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.medallion', {
  title: 'lakehouse medallion architecture',
  pack: 'data',
  untyped: 'Bronze Table',
  untypedLine: 'Transforms',
  elements: ['data.Zone', 'data.Source', 'data.BronzeTable', 'data.SilverTable', 'data.GoldTable', 'data.QualityPolicy'].map(type => ({ type, label: kindWord(type) })),
  lines: ['data.Ingests', 'data.Transforms', 'data.EnforcesQuality', 'data.Publishes'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'data.Zone': [{ key: 'tier', label: 'Tier', kind: 'enum', options: ['bronze', 'silver', 'gold'] }],
    'data.BronzeTable': [{ key: 'format', label: 'Format', kind: 'text' }, { key: 'owner', label: 'Owner', kind: 'text' }],
    'data.SilverTable': [{ key: 'format', label: 'Format', kind: 'text' }, { key: 'sla', label: 'SLA', kind: 'text' }],
    'data.GoldTable': [{ key: 'format', label: 'Format', kind: 'text' }, { key: 'sla', label: 'SLA', kind: 'text' }],
    'data.QualityPolicy': [{ key: 'rules', label: 'Rules', kind: 'text' }, { key: 'onFail', label: 'On Fail', kind: 'enum', options: ['quarantine', 'fail', 'warn'] }],
  },
  boxes: (model, view) => dtBuildBoxes(model, view, new Set(['data.Zone'])).boxes,
  flowRole: e => (!DT_OBJ(e) ? null : e.type === 'data.EnforcesQuality' ? 'dep' : 'branch'),
  zoneOf: x => (!DT_OBJ(x) ? null : x.type === 'data.Source' ? 'first' : x.type === 'data.GoldTable' ? 'last' : x.type === 'data.QualityPolicy' ? 'under' : null),
  layout: dtMedGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const hasIn = new Set();
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      hasIn.add(e.to);
      const a = DT_MED_TIER[I.at.get(e.from)?.type], b = DT_MED_TIER[I.at.get(e.to)?.type];
      if (a && b && e.type !== 'data.EnforcesQuality' && a[0] > b[0]) {
        out.push({ level: 'warning', rule: 'medallion-direction', path: `edges[${i}]`, ids: [e.id, e.from, e.to], message: `medallion-direction: "${elName(I.at.get(e.from))}" (${a[1]}) flows backwards to "${elName(I.at.get(e.to))}" (${b[1]})` });
      }
    });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if ((n.type === 'data.SilverTable' || n.type === 'data.GoldTable') && !hasIn.has(n.id)) {
        out.push({ level: 'warning', rule: 'medallion-quality', path: `nodes[${i}]`, ids: [n.id], message: `medallion-quality: "${elName(n)}" has no upstream transform or quality policy` });
      }
    });
    return out;
  },
  rules: DT_MED_RULES,
  word: dtWordHook('Bronze Table'),
  rows: dtRowsHook(['format', 'sla', 'owner', 'rules', 'onFail', 'tier']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a medallion lakehouse of ${dtPlural(ids.length, 'asset')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Bronze Table', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) { return dtM_enter(svg, opts, 460); },
    interact: dtM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = dtM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const tierWin = tp => tp === 'data.Source' ? [0.0, 0.25]
        : tp === 'data.BronzeTable' ? [0.16, 0.44]
        : tp === 'data.QualityPolicy' ? [0.36, 0.66]
        : tp === 'data.SilverTable' ? [0.46, 0.76]
        : [0.68, 0.96];
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset) {
          el.classList.remove('um-wave');
          dtM_sty(el, 'opacity', '1');
          return;
        }
        const [a, b] = tierWin(n ? n.type : '');
        const f = dtM_clamp01((u - a) / Math.max(0.05, b - a));
        const isGate = n && n.type === 'data.QualityPolicy';
        el.classList.toggle('um-wave', Boolean(isGate && u >= 0.34 && u <= 0.72));
        dtM_sty(el, 'opacity', String(r2(0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i], s = e && byId.get(e.from);
        if (reset) {
          el.classList.remove('um-wave');
          dtM_sty(el, 'opacity', '1');
          return;
        }
        const start = tierWin(s ? s.type : '')[0];
        const f = dtM_clamp01((u - start) / 0.35);
        el.classList.toggle('um-wave', Boolean(e && e.type === 'data.EnforcesQuality' && u >= 0.34 && u <= 0.72));
        dtM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
      // Batch burst pauses briefly at QualityPolicy gate window [0.42, 0.56]
      const gatePause = !reset && u > 0.42 && u < 0.56 ? 0.42 + (u - 0.42) * 0.25 : u;
      dtM_scrubPackets(svg, geo, gatePause);
    },
    story(model, viewId) {
      const I = dtIdx(model);
      const v = DT_ARR(model && model.views).find(x => x && x.id === viewId) || DT_ARR(model && model.views)[0];
      const nodes = DT_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const raw = nodes.filter(n => n.type === 'data.Source' || n.type === 'data.BronzeTable').map(n => n.id);
      const gates = nodes.filter(n => n.type === 'data.QualityPolicy').map(n => n.id);
      const curated = nodes.filter(n => n.type === 'data.SilverTable' || n.type === 'data.GoldTable' || n.type === 'data.PlatinumTable').map(n => n.id);
      const steps = [
        raw.length ? { focus: raw, title: 'Raw Ingestion (Source → Bronze)', caption: `${dtPlural(raw.length, 'source & bronze dataset')} capturing immutable raw batches.` } : null,
        gates.length ? { focus: gates, title: 'Quality Policy Gates', caption: `${dtPlural(gates.length, 'quality gate')} enforcing schema & SLA expectations.` } : null,
        curated.length ? { focus: curated, title: 'Curated Medallion Tiers (Silver → Gold)', caption: `${dtPlural(curated.length, 'curated table')} serving governed analytics.` } : null,
      ].filter(Boolean);
      if (!steps.length) return null;
      return { id: `${(v && v.id) || 'medallion'}-lineage`, title: `${labelOr(v && v.title, 'Medallion')} — Lineage`, steps };
    },
  },
  edits: dtEdits('data.BronzeTable', 'data.Transforms'),
});

/* ============================================================================
   12. data.dp-integration — Sources -> Core -> Consumers Integration Hub
   ============================================================================ */
const DT_DP_TOK = {
  'data.SourceSystem': '--um-slate', 'data.IngestionPipeline': '--um-orange', 'data.DataProduct': '--um-cyan',
  'data.Catalog': '--um-violet', 'data.Consumer': '--um-green',
};
const DT_DP_NOTA = {
  'data.SourceSystem': { prim: 'openStore', glyph: 'stream' },
  'data.IngestionPipeline': { prim: 'chevron', glyph: 'filter' },
  'data.DataProduct': { prim: 'hex', glyph: 'capability', hexPorts: true },
  'data.Catalog': { prim: 'doc', glyph: 'index' },
  'data.Consumer': { prim: 'win', glyph: 'interface' },
};
const DT_DP_RULES = {
  'dp-contract': 'every Data Product declares an owner or SLA',
  'dp-flow': 'sources and consumers connect to the integration hub',
};
function dtDpGeo({ model, view, pos, memo }) {
  const I = dtIdx(model), shown = [...new Set(DT_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = DT_P(n), tok = DT_DP_TOK[n.type] || '--um-cyan';
    const nota = DT_DP_NOTA[n.type] || DT_DP_NOTA['data.DataProduct'];
    const d = {
      id, label: elName(n), type: n.type || 'data.DataProduct', k: 'backend', shape: 'dt-card',
      prim: nota.prim, glyph: nota.glyph, hexPorts: !!nota.hexPorts,
      tag: kindWord(n.type || 'data.DataProduct'), badge: p.sla ? String(p.sla) : p.domain ? String(p.domain) : '',
      sub: [p.contract, p.owner].filter(DT_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${dtWord('Data Product', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-card'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Stream', e), lbl = DT_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'data.Stream', from: e.from, to: e.to,
      label: lbl,
      end: { from: 'none', to: 'arrow', ...(e.type === 'data.Contract' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = Object.entries(DT_DP_TOK).map(([t, tok]) => dtLeg(`<path d="M5 2H23L26 8L23 14H5L2 8Z" fill="color-mix(in srgb, var(${tok}) 16%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, kindWord(t), `Data integration role: ${kindWord(t)}`));
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.dp-integration', {
  title: 'data product integration hub',
  pack: 'data',
  untyped: 'Data Product',
  untypedLine: 'Stream',
  elements: Object.keys(DT_DP_TOK).map(type => ({ type, label: kindWord(type) })),
  lines: ['data.Stream', 'data.Batch', 'data.API', 'data.Contract'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'data.DataProduct': [{ key: 'domain', label: 'Domain', kind: 'text' }, { key: 'sla', label: 'SLA', kind: 'text' }, { key: 'owner', label: 'Owner', kind: 'text' }, { key: 'contract', label: 'Contract', kind: 'text' }],
    'data.SourceSystem': [{ key: 'owner', label: 'Owner', kind: 'text' }],
    'data.Consumer': [{ key: 'owner', label: 'Team', kind: 'text' }],
  },
  flowRole: e => (!DT_OBJ(e) ? null : e.type === 'data.Contract' ? 'dep' : 'branch'),
  zoneOf: x => (!DT_OBJ(x) ? null : x.type === 'data.SourceSystem' ? 'first' : x.type === 'data.Consumer' ? 'last' : x.type === 'data.Catalog' ? 'under' : null),
  layout: dtDpGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const connected = new Set();
    I.edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) { connected.add(e.from); connected.add(e.to); } });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = DT_P(n);
      if (n.type === 'data.DataProduct' && !DT_HAS(p.owner) && !DT_HAS(p.sla)) out.push({ level: 'warning', rule: 'dp-contract', path: `nodes[${i}].props`, ids: [n.id], message: `dp-contract: Data Product "${elName(n)}" has no owner or SLA` });
      if ((n.type === 'data.SourceSystem' || n.type === 'data.Consumer') && !connected.has(n.id)) out.push({ level: 'warning', rule: 'dp-flow', path: `nodes[${i}]`, ids: [n.id], message: `dp-flow: "${elName(n)}" has no integration connections` });
    });
    return out;
  },
  rules: DT_DP_RULES,
  word: dtWordHook('Data Product'),
  rows: dtRowsHook(['domain', 'sla', 'owner', 'contract']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a data product integration hub of ${dtPlural(ids.length, 'node')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Data Product', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) { return dtM_enter(svg, opts, 460); },
    interact: dtM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = dtM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : dtM_clamp01((u - p * 0.5) / 0.35);
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : dtM_clamp01((u - p * 0.5) / 0.35);
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
      dtM_scrubPackets(svg, geo, u);
    },
  },
  edits: dtEdits('data.DataProduct', 'data.Stream'),
});

/* ============================================================================
   13. data.db-schema — Physical SQL Tables, Types, Indexes, Constraints, FKs
   ============================================================================ */
Object.assign(ENDS, {
  'dt-one': [14, 6, 'M0 6H14M6 0V12M10 0V12', 'none'],
  'dt-many': [16, 7, 'M0 7H16M4 0V14M7 7L16 0M7 7L16 14', 'none'],
});
const DT_TBL = { pad: 10, head: 28, px: 11, rl: 16, minW: 184, maxW: 340 };
function dtSqlRows(n) {
  const members = DT_ARR(n.members).filter(m => DT_OBJ(m) && !isGone(m) && DT_HAS(m.type));
  const cols = [], idxs = [], cons = [];
  members.forEach(m => {
    const p = DT_P(m);
    if (m.type === 'data.Index') idxs.push({ id: m.id, kind: 'idx', marks: p.unique ? 'UQ' : 'IDX', name: elName(m), type: [p.method || 'btree', DT_ARR(p.columns).join(',')].filter(DT_HAS).join(' '), glyph: 'index' });
    else if (m.type === 'data.Constraint') cons.push({ id: m.id, kind: 'con', marks: p.kind || 'CHK', name: elName(m), type: String(p.expression || ''), glyph: 'shield' });
    else {
      const marks = [p.primaryKey && 'PK', p.foreignKey && 'FK', p.unique && 'UK', p.nullable === false && 'NN'].filter(Boolean).join(' ');
      cols.push({
        id: m.id, kind: 'col', marks, name: elName(m), type: String(p.dataType || ''),
        pk: !!p.primaryKey, fk: !!p.foreignKey, uk: !!p.unique, notNull: p.nullable === false,
        references: p.references || null,
        glyph: p.primaryKey ? 'pk' : p.foreignKey ? 'fk' : null,
      });
    }
  });
  return { cols, idxs, cons };
}
function dtTableParts(n) {
  const { cols, idxs, cons } = dtSqlRows(n);
  const all = [...cols, ...idxs, ...cons];
  const hasGlyph = all.some(r => r.glyph || r.kind === 'col');
  const leadIcon = hasGlyph ? 22 : 0;
  const mw = Math.max(0, widest(all, r => textW(r.marks, 8.5)));
  const nw = Math.max(48, widest(all, r => textW(r.name, DT_TBL.px)));
  const tw = Math.max(0, widest(all, r => textW(r.type, 10.5)));
  const lead = leadIcon + (mw ? mw + 6 : 0);
  const w = Math.ceil(Math.min(DT_TBL.maxW, Math.max(DT_TBL.minW, 2 * DT_TBL.pad + lead + nw + (tw ? 12 + tw : 0), textW(elName(n), 13) + 64)));
  const secH = list => (list.length ? 8 + list.length * DT_TBL.rl : 0);
  const h = DT_TBL.head + Math.max(18, secH(cols)) + secH(idxs) + secH(cons);
  return { cols, idxs, cons, leadIcon, mw, lead, nw, tw, w, h };
}
SHAPE['dt-table'] = {
  size: n => { const p = dtTableParts(n); return { w: p.w, h: p.h }; },
  out: boxOut(6),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const P = dtTableParts(n), { x, y, w, h } = n;
    const kindTag = n.tableKind === 'view' ? 'VIEW' : n.tableKind === 'matview' ? 'MV' : 'SQL';
    const out = [
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-mask"/>`,
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-body" fill="var(--um-panel)" stroke="var(--um-violet)"/>`,
      `<path d="${PRIMITIVES.splitBottomRound({ rx: 0 }).out({ x: x + 0.75, y: y + 0.75, w: w - 1.5, h: DT_TBL.head - 1 })}" fill="var(--um-violet-f)"/>`,
      `<circle cx="${r2(x + 10)}" cy="${r2(y + 14)}" r="2" fill="var(--um-violet)" opacity="0.6"/><circle cx="${r2(x + 16)}" cy="${r2(y + 14)}" r="2" fill="var(--um-violet)" opacity="0.4"/>`,
      `<path d="M${r2(x)} ${r2(y + DT_TBL.head)}H${r2(x + w)}" stroke="var(--um-violet)" stroke-width="1.3" class="n-accent"/>`,
      `<text x="${r2(x + 25)}" y="${r2(y + 18)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 12.5, w - 68))}</text>`,
      `<text x="${r2(x + w - DT_TBL.pad)}" y="${r2(y + 17.5)}" text-anchor="end" fill="var(--um-violet)" style="font:700 9px var(--um-mono, monospace)">${kindTag}</text>`,
    ];
    let top = y + DT_TBL.head;
    const drawSec = (list, divider) => {
      if (!list.length) return;
      if (divider) out.push(`<path d="M${r2(x)} ${r2(top)}H${r2(x + w)}" stroke="var(--um-border)" stroke-width="1" stroke-dasharray="3 2"/>`);
      const nx = x + DT_TBL.pad + P.lead, tx = x + w - DT_TBL.pad;
      list.forEach((r, j) => {
        const ry = top + 4 + j * DT_TBL.rl + 11.5;
        const cy = top + 4 + j * DT_TBL.rl + DT_TBL.rl / 2;
        if (r.glyph) {
          const gCol = r.pk ? 'var(--um-amber)' : r.fk ? 'var(--um-cyan)' : 'var(--um-violet)';
          out.push(drawPackGlyph(r.glyph, x + DT_TBL.pad - 1, cy - 5.5, 11, { color: gCol }));
        }
        if (r.kind === 'col') {
          const dotX = x + DT_TBL.pad + 14;
          out.push(r.notNull
            ? `<circle cx="${r2(dotX)}" cy="${r2(cy)}" r="2.3" fill="var(--um-text)"/>`
            : `<circle cx="${r2(dotX)}" cy="${r2(cy)}" r="2.3" fill="var(--um-panel)" stroke="var(--um-muted)" stroke-width="1"/>`);
        }
        if (r.marks) {
          const mCol = r.pk ? 'var(--um-amber)' : r.fk ? 'var(--um-cyan)' : 'var(--um-muted)';
          out.push(`<text x="${r2(x + DT_TBL.pad + P.leadIcon)}" y="${r2(ry)}" fill="${mCol}" style="font:700 8.5px var(--um-mono, monospace)">${esc(r.marks)}</text>`);
        }
        out.push(`<text x="${r2(nx)}" y="${r2(ry)}" class="c-row" fill="var(--um-text)" style="font:${r.pk ? 600 : 400} ${DT_TBL.px}px var(--um-mono, monospace)">${esc(fit(r.name, DT_TBL.px, Math.max(24, P.tw ? tx - nx - 54 : x + w - DT_TBL.pad - nx)))}</text>`);
        if (r.type) out.push(`<text x="${r2(tx)}" y="${r2(ry)}" text-anchor="end" fill="var(--um-muted)" style="font:400 10px var(--um-mono, monospace)">${esc(fit(r.type, 10, 96))}</text>`);
      });
      top += 8 + list.length * DT_TBL.rl;
    };
    drawSec(P.cols, false);
    drawSec(P.idxs, true);
    drawSec(P.cons, true);
    DT_ARR(n.rowPorts).forEach(py => {
      out.push(`<circle cx="${r2(py.x)}" cy="${r2(py.y)}" r="2.8" fill="var(--um-panel)" stroke="var(--um-violet)" stroke-width="1.3" class="n-accent"/>`);
    });
    return `<g class="node dt-table" data-id="${esc(n.id)}" data-shape="dt-table" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${out.join('')}</g>`;
  },
};
SHAPE['dt-table'].ports = (n, side, k = 1) => portsOn(SHAPE['dt-table'], n, side, k);

const DT_SQL_RULES = {
  'sql-pk': 'physical tables declare a primary key column',
  'sql-column-unique': 'column names are unique within a table',
  'sql-fk-target': 'foreign key references resolve to a known table or column',
};
function dtColRowY(tbl, colName, preferPk = false) {
  const { cols } = dtSqlRows(tbl);
  let idx = colName ? cols.findIndex(c => c.name === colName || c.id === colName || c.id === `${tbl.id}.${colName}`) : -1;
  if (idx < 0 && preferPk) idx = cols.findIndex(c => c.pk);
  if (idx < 0 && !preferPk) idx = cols.findIndex(c => c.fk);
  if (idx < 0) idx = 0;
  return r2(Math.min(tbl.y + tbl.h - 6, Math.max(tbl.y + DT_TBL.head + 6, tbl.y + DT_TBL.head + 4 + idx * DT_TBL.rl + DT_TBL.rl / 2)));
}
function dtDbGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = dtBuildBoxes(model, view, new Set(['data.Schema']), () => ({ strokeVar: 'var(--um-violet)', fillVar: 'var(--um-violet-f)' }));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id);
    const d = {
      id, label: elName(n), type: n.type || 'data.Table', k: 'database', shape: 'dt-table',
      tableKind: n.type === 'data.View' ? 'view' : n.type === 'data.MaterializedView' ? 'matview' : 'table',
      members: DT_ARR(n.members).filter(m => DT_OBJ(m) && !isGone(m) && DT_HAS(m.type)),
      aria: `${dtWord('Table', n)} ${elName(n)}, ${dtPlural(DT_ARR(n.members).filter(m => DT_OBJ(m) && !isGone(m) && DT_HAS(m.type)).length, 'member')}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-table'].size(d) };
  });
  const rawList = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const rawMeta = new Map(rawList.map(e => [e.id, DT_P(e)]));
  const edges = rawList.map(e => {
    const lw = dtLineWord('Foreign Key', e), ep = DT_P(e);
    const lbl = [DT_HAS(e.label) ? e.label : '', ep.fromColumn && ep.toColumn ? `${ep.fromColumn}→${ep.toColumn}` : ''].filter(DT_HAS).join(' ') || undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'data.ForeignKey', from: e.from, to: e.to,
      label: lbl,
      end: e.type === 'data.ViewSource' ? { from: 'none', to: 'open', dashed: true } : { from: 'dt-many', to: 'dt-one' },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 56, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  // Row-level port routing: attach FK/PK edges directly to column row Y coordinates
  // g may be the view's memo's own geometry, drawn from again: the ports are counted anew each time, never added to
  // the last draw's (a table grew a second circle at each port on every draw after the first)
  g.nodes.forEach(n => { delete n.rowPorts; });
  g.edges.forEach((e, idx) => {
    const s = g.byId[e.from], t = g.byId[e.to];
    if (!s || !t) return;
    const ep = rawMeta.get(e.id) || {};
    const y1 = dtColRowY(s, ep.fromColumn, true);
    const y2 = dtColRowY(t, ep.toColumn, false);
    let fs = 'R', ts = 'L', x1 = s.x + s.w, x2 = t.x, pts;
    if (s.x + s.w + 8 <= t.x) {
      fs = 'R'; ts = 'L'; x1 = s.x + s.w; x2 = t.x;
      const mx = r2((x1 + x2) / 2);
      pts = [[x1, y1], [mx, y1], [mx, y2], [x2, y2]];
    } else if (t.x + t.w + 8 <= s.x) {
      fs = 'L'; ts = 'R'; x1 = s.x; x2 = t.x + t.w;
      const mx = r2((x1 + x2) / 2);
      pts = [[x1, y1], [mx, y1], [mx, y2], [x2, y2]];
    } else {
      fs = 'R'; ts = 'R'; x1 = s.x + s.w; x2 = t.x + t.w;
      const bx = r2(Math.max(x1, x2) + 22 + (idx % 3) * 8);
      pts = [[x1, y1], [bx, y1], [bx, y2], [x2, y2]];
    }
    e.fs = fs; e.ts = ts; e.p1 = [x1, y1]; e.p2 = [x2, y2]; e.pts = pts;
    if (e.lbl && pts.length >= 4) {
      e.lbl = { ...e.lbl, x: r2(pts[1][0] - e.lbl.w / 2), y: r2((y1 + y2) / 2 - e.lbl.h / 2) };
    }
    s.rowPorts = [...(s.rowPorts || []), { x: x1, y: y1 }];
    t.rowPorts = [...(t.rowPorts || []), { x: x2, y: y2 }];
  });
  const legend = [
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.4"/>', 'SQL Table / View', 'Physical columns, indexes & constraints'),
    dtLeg('<path d="M2 8H24" stroke="var(--um-muted)" stroke-width="1.4"/><path d="M2 8L8 4M2 8L8 12" fill="none" stroke="var(--um-muted)" stroke-width="1.4"/>', 'Column FK', 'Row-level referential constraint'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.db-schema', {
  title: 'physical database schema',
  pack: 'data',
  untyped: 'Table',
  untypedLine: 'Foreign Key',
  elements: ['data.Schema', 'data.Table', 'data.View', 'data.MaterializedView'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'data.ForeignKey', label: 'Foreign Key' }, { type: 'data.ViewSource', label: 'View Source' }],
  props: {
    'data.Column': [{ key: 'dataType', label: 'SQL Type', kind: 'text' }, { key: 'primaryKey', label: 'Primary Key', kind: 'bool' }, { key: 'foreignKey', label: 'Foreign Key', kind: 'bool' }, { key: 'references', label: 'References', kind: 'text' }, { key: 'unique', label: 'Unique', kind: 'bool' }, { key: 'nullable', label: 'Nullable', kind: 'bool' }],
    'data.Index': [{ key: 'method', label: 'Method', kind: 'enum', options: ['btree', 'hash', 'gin', 'gist'] }, { key: 'unique', label: 'Unique', kind: 'bool' }],
    'data.Constraint': [{ key: 'kind', label: 'Kind', kind: 'enum', options: ['PK', 'FK', 'UK', 'CHECK'] }, { key: 'expression', label: 'Expression', kind: 'text' }],
    'data.ForeignKey': [{ key: 'fromColumn', label: 'From Column', kind: 'text' }, { key: 'toColumn', label: 'To Column', kind: 'text' }, { key: 'onDelete', label: 'On Delete', kind: 'enum', options: ['RESTRICT', 'CASCADE', 'SET NULL', 'NO ACTION'] }],
  },
  refs: { 'data.Column': { 'props.references': 'drop' } },
  boxes: (model, view) => dtBuildBoxes(model, view, new Set(['data.Schema'])).boxes,
  layout: dtDbGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const colIds = new Set();
    DT_ARR(model && model.nodes).forEach(n => { if (DT_OBJ(n)) DT_ARR(n.members).forEach(m => { if (DT_OBJ(m) && typeof m.id === 'string') colIds.add(m.id); }); });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'data.Table') return;
      const ms = DT_ARR(n.members).filter(m => DT_OBJ(m) && !isGone(m) && (!m.type || m.type === 'data.Column' || m.type === 'er.Column'));
      if (!ms.some(m => DT_P(m).primaryKey === true)) out.push({ level: 'warning', rule: 'sql-pk', path: `nodes[${i}]`, ids: [n.id], message: `sql-pk: table "${elName(n)}" has no primary key column` });
      const seen = new Map();
      ms.forEach((m, j) => {
        const nm = elName(m).toLowerCase();
        if (seen.has(nm)) out.push({ level: 'error', rule: 'sql-column-unique', path: `nodes[${i}].members[${j}]`, ids: [n.id, seen.get(nm), m.id], message: `sql-column-unique: duplicate column "${elName(m)}" in table "${elName(n)}"` });
        else seen.set(nm, m.id);
        const ref = DT_P(m).references;
        if (DT_HAS(ref) && !colIds.has(ref) && !I.at.has(ref)) out.push({ level: 'error', rule: 'sql-fk-target', path: `nodes[${i}].members[${j}].props.references`, ids: [m.id], message: `sql-fk-target: column "${elName(m)}" references unknown "${ref}"` });
      });
    });
    return out;
  },
  rules: DT_SQL_RULES,
  word: dtWordHook('Table'),
  rows(model, _view, id) {
    const n = dtIdx(model).at.get(id);
    if (!n) return null;
    const { cols, idxs, cons } = dtSqlRows(n);
    const fmt = r => [r.marks, r.name, r.type].filter(Boolean).join(' ');
    const list = [...cols, ...idxs, ...cons].map(fmt);
    return list.length ? list : null;
  },
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a physical database schema of ${dtPlural(ids.length, 'table')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Table', n)} ${elName(n)} (${dtPlural(DT_ARR(n.members).length, 'member')}).`; })].join('\n');
  },
  edits: {
    ...dtEdits('data.Table', 'data.ForeignKey'),
    member(model, _view, owner, id, text) {
      const parts = String(text ?? '').trim().split(/\s+/);
      if (!parts[0]) return { error: 'Column requires at least a name' };
      const label = parts[0], dataType = parts[1] && !['PK', 'FK', 'UK', 'NULL'].includes(parts[1].toUpperCase()) ? parts[1] : 'text';
      const upper = parts.map(p => p.toUpperCase());
      const props = { dataType, primaryKey: upper.includes('PK'), foreignKey: upper.includes('FK'), unique: upper.includes('UK'), nullable: upper.includes('NULL') };
      if (id == null) return [{ op: 'add', element: { id: dtFreeId(model, `${owner}-${label}`), type: 'data.Column', label, props }, owner }];
      return [{ op: 'set', id, path: 'label', value: label }, { op: 'set', id, path: 'props', value: props }];
    },
  },
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return dtM_enter(svg, opts, 420); },
    interact(svg, geo, targetId, active) {
      if (!svg) return;
      if (!active || !targetId) {
        svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
          el.classList.remove('um-wave');
          dtM_sty(el, 'opacity', '');
        });
        return;
      }
      const edges = (geo && geo.edges) || [];
      const nbrs = new Set([targetId]);
      edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), hit = nbrs.has(id);
        el.classList.toggle('um-wave', id === targetId);
        dtM_sty(el, 'opacity', hit ? '1' : '0.32');
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i], hit = e && (e.from === targetId || e.to === targetId);
        dtM_sty(el, 'opacity', hit ? '1' : '0.2');
      });
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = dtM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : dtM_clamp01((u - p * 0.45) / 0.35);
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.3 + 0.7 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : dtM_clamp01((u - 0.3 - p * 0.4) / 0.3);
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
});

/* ============================================================================
   14. data.event-modeling — Timeline + Commands + Events + Read Models + Views
   ============================================================================ */
const DT_EM_BANDS = {
  'em.UIView': [0, 'UI / View', '--um-slate'],
  'em.Trigger': [0, 'Trigger', '--um-slate'],
  'em.Command': [1, 'Command', '--um-cyan'],
  'em.Processor': [1, 'Processor', '--um-violet'],
  'em.Automation': [1, 'Automation', '--um-violet'],
  'em.Event': [2, 'Event', '--um-amber'],
  'em.ReadModel': [3, 'Read Model', '--um-green'],
};
const DT_EM_NOTA = {
  'em.UIView': { prim: 'win', glyph: 'interface' },
  'em.Trigger': { prim: 'win', glyph: 'play' },
  'em.Command': { prim: 'sharp', glyph: 'process' },
  'em.Processor': { prim: 'stadium', dualGear: true },
  'em.Automation': { prim: 'stadium', dualGear: true },
  'em.Event': { prim: 'doc', glyph: 'tag' },
  'em.ReadModel': { prim: 'openStore', glyph: 'index' },
};
const DT_EM_RULES = {
  'em-command-event': 'commands should produce at least one domain event',
  'em-event-lineage': 'events should be produced by a command/processor or projected to a read model',
};
function dtEmGeo({ model, view, pos }) {
  const I = dtIdx(model);
  const viewIds = [...new Set(DT_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const laneIds = viewIds.filter(id => I.at.get(id).type === 'em.Swimlane')
    .sort((a, b) => (Number(DT_P(I.at.get(a)).order) || 0) - (Number(DT_P(I.at.get(b)).order) || 0) || viewIds.indexOf(a) - viewIds.indexOf(b));
  const laneBand = new Map(laneIds.map((id, i) => [id, i]));
  const shown = viewIds.filter(id => I.at.get(id).type !== 'em.Swimlane');
  const shownSet = new Set(shown);
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const stepMap = new Map();
  shown.forEach((id, idx) => {
    const p = DT_P(I.at.get(id));
    if (Number.isFinite(p.step)) stepMap.set(id, p.step);
    else if (emHasPos(pos, id)) stepMap.set(id, pos[id][0]);
    else stepMap.set(id, idx);
  });
  function emHasPos(po, id) { return DT_OBJ(po) && Array.isArray(po[id]) && Number.isFinite(po[id][0]); }
  for (let pass = 0; pass < shown.length; pass++) {
    let changed = false;
    edges.forEach(e => {
      if (DT_P(I.at.get(e.to)).step == null && !emHasPos(pos, e.to)) {
        const next = (stepMap.get(e.from) ?? 0) + 1;
        if (next > (stepMap.get(e.to) ?? 0)) { stepMap.set(e.to, next); changed = true; }
      }
    });
    if (!changed) break;
  }
  const byBandCol = new Map();
  const nodes = [], order = [];
  const colW = 176, rowH = 92, startX = 128, startY = 24;
  const bandNames = ['UI / Triggers', 'Commands / Processors', 'Events (Timeline)', 'Read Models'];
  laneIds.forEach((lid, i) => { bandNames[i] = elName(I.at.get(lid)); });
  const sorted = [...shown].sort((a, b) => (stepMap.get(a) ?? 0) - (stepMap.get(b) ?? 0) || shown.indexOf(a) - shown.indexOf(b));
  const uniqueCols = [...new Set(sorted.map(id => Math.round(stepMap.get(id) ?? 0)))].sort((a, b) => a - b);
  const colIdx = new Map(uniqueCols.map((c, i) => [c, i]));

  sorted.forEach(id => {
    const n = I.at.get(id), meta = DT_EM_BANDS[n.type] || [1, kindWord(n.type || 'em.Command'), '--um-cyan'];
    const nota = DT_EM_NOTA[n.type] || DT_EM_NOTA['em.Command'];
    const band = n.parent && laneBand.has(n.parent) ? laneBand.get(n.parent) : meta[0], col = colIdx.get(Math.round(stepMap.get(id) ?? 0)) ?? 0;
    const key = `${band}|${col}`;
    const slot = byBandCol.get(key) || 0;
    byBandCol.set(key, slot + 1);
    const d = {
      id, label: elName(n), type: n.type || 'em.Command', k: 'queue', shape: 'dt-card',
      prim: nota.prim, glyph: nota.glyph, dualGear: !!nota.dualGear,
      tag: meta[1].toUpperCase(), badge: DT_P(n).step != null ? `#${DT_P(n).step}` : '',
      sub: DT_P(n).actor || DT_P(n).slice || '',
      strokeVar: `var(${meta[2]})`, accentVar: `var(${meta[2]})`, fillVar: `color-mix(in srgb, var(${meta[2]}) 13%, var(--um-panel))`,
      col, row: band,
      aria: `${dtWord('Command', n)} ${elName(n)}`,
    };
    const sz = SHAPE['dt-card'].size(d);
    const x = startX + col * colW + (slot % 2) * 14;
    const y = startY + band * rowH + Math.floor(slot / 2) * (sz.h + 8) + 10;
    nodes.push({ ...d, ...sz, x, y });
    order.push(id);
  });
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const a = nodes[i], b = nodes[j];
    if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) { resolveOverlaps(nodes, 8, { axis: 'x' }); i = nodes.length; break; }
  }
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const routedEdges = edges.map(e => {
    const s = byId[e.from], t = byId[e.to], lw = dtLineWord('Produces', e);
    const p1 = [s.x + s.w / 2, s.y < t.y ? s.y + s.h : s.y > t.y ? s.y : s.y + s.h / 2];
    const p2 = [t.x + t.w / 2, s.y < t.y ? t.y : s.y > t.y ? t.y + t.h : t.y + t.h / 2];
    const midY = r2((p1[1] + p2[1]) / 2);
    const pts = p1[0] === p2[0] ? [p1, p2] : [p1, [p1[0], midY], [p2[0], midY], p2];
    const lbl = DT_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'em.Produces', from: e.from, to: e.to, s, t,
      fs: s.y < t.y ? 'B' : 'T', ts: s.y < t.y ? 'T' : 'B', p1, p2, pts,
      label: lbl,
      end: { from: 'none', to: 'arrow' }, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(s)} to ${elName(t)}`,
    };
  });
  const maxX = Math.max(400, maxOf(nodes.map(n => n.x + n.w), 400)) + 24;
  const maxY = startY + bandNames.length * rowH + 16;
  const bands = bandNames.map((title, i) => ({ title, x: 16, y: startY + i * rowH, w: maxX - 16, h: rowH - 6 }));
  const bounds = { x: 0, y: 0, w: r2(maxX + 16), h: r2(maxY + 12) };
  const legend = [
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="0" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Command', 'Intent that changes state'),
    dtLeg('<path d="M3 2H19L24 6V14H3Z" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'Event', 'Immutable fact on timeline'),
    dtLeg('<path d="M25 2H3V14H25" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Read Model', 'Projected query view'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ nodes, edges: routedEdges, groups: [], families: [], lanes: [], byId, bounds, map: false, slots, legend, order: [...order, ...routedEdges.map(e => e.id)], em: { bands } }, dtGridVal(model, view));
}

registerDiagramType('data.event-modeling', {
  title: 'event modeling timeline',
  pack: 'data',
  untyped: 'Command',
  untypedLine: 'Produces',
  elements: ['em.UIView', 'em.Trigger', 'em.Command', 'em.Processor', 'em.Automation', 'em.Event', 'em.ReadModel', 'em.Swimlane'].map(type => ({ type, label: kindWord(type) })),
  lines: ['em.Triggers', 'em.Produces', 'em.Projects', 'em.Reads', 'em.Reacts'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'em.Command': [{ key: 'step', label: 'Timeline Step', kind: 'number' }, { key: 'slice', label: 'Slice', kind: 'text' }],
    'em.Event': [{ key: 'step', label: 'Timeline Step', kind: 'number' }, { key: 'slice', label: 'Slice', kind: 'text' }],
    'em.ReadModel': [{ key: 'step', label: 'Timeline Step', kind: 'number' }, { key: 'slice', label: 'Slice', kind: 'text' }],
    'em.UIView': [{ key: 'step', label: 'Timeline Step', kind: 'number' }, { key: 'actor', label: 'Actor', kind: 'text' }],
  },
  layout: dtEmGeo,
  draw(g) {
    if (!g.em) return { under: '', over: '' };
    const bands = g.em.bands.map((b, i) => `<rect x="${r2(b.x)}" y="${r2(b.y)}" width="${r2(b.w)}" height="${r2(b.h)}" rx="6" fill="${i === 2 ? 'var(--um-amber-f)' : 'var(--um-panel-2)'}" fill-opacity="0.45" stroke="var(--um-border)" stroke-width="1"/>`
      + `<text x="${r2(b.x + 10)}" y="${r2(b.y + b.h / 2 + 4)}" fill="var(--um-muted)" style="font:600 10px var(--um-mono, monospace)">${esc(b.title)}</text>`).join('');
    return { under: `<g class="em-bands">${bands}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const hasOut = new Set(), hasAny = new Set();
    I.edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) { hasOut.add(e.from); hasAny.add(e.from); hasAny.add(e.to); } });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if (n.type === 'em.Command' && !hasOut.has(n.id)) out.push({ level: 'warning', rule: 'em-command-event', path: `nodes[${i}]`, ids: [n.id], message: `em-command-event: command "${elName(n)}" produces no event` });
      if (n.type === 'em.Event' && !hasAny.has(n.id)) out.push({ level: 'warning', rule: 'em-event-lineage', path: `nodes[${i}]`, ids: [n.id], message: `em-event-lineage: event "${elName(n)}" has no producer or projection` });
    });
    return out;
  },
  rules: DT_EM_RULES,
  word: dtWordHook('Command'),
  rows: dtRowsHook(['step', 'slice', 'actor']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an event modeling timeline of ${dtPlural(ids.length, 'slice item')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Command', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'sequence-cascade',
    enter(svg, _geo, opts) { return dtM_enter(svg, opts, 460); },
    interact: dtM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = dtM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const maxCol = Math.max(1, maxOf(nodes.map(n => n.col || 0), 1));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset) {
          el.classList.remove('um-wave');
          dtM_sty(el, 'opacity', '1');
          return;
        }
        const col = n ? (n.col || 0) / maxCol : 0;
        const asyncOff = n && (n.type === 'em.Event' || n.type === 'em.ReadModel' || n.type === 'em.Processor') ? 0.08 : 0;
        const start = col * 0.65 + asyncOff;
        const f = dtM_clamp01((u - start) / 0.25);
        el.classList.toggle('um-wave', Boolean(asyncOff && u >= start && u <= start + 0.28));
        dtM_sty(el, 'opacity', String(r2(0.22 + 0.78 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i], s = e && byId.get(e.from);
        const start = s ? ((s.col || 0) / maxCol) * 0.65 : (i / Math.max(1, edges.length)) * 0.65;
        const f = reset ? 1 : dtM_clamp01((u - start) / 0.25);
        el.classList.toggle('um-wave', !reset && e && e.type !== 'em.Triggers' && u >= start && u <= start + 0.25);
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: dtEdits('em.Command', 'em.Produces'),
});

/* ============================================================================
   15. data.event-storming — Domain Events / Commands / Aggregates / Policies
   ============================================================================ */
const DT_ES_TOK = {
  'es.DomainEvent': ['EVENT', '--um-orange', '--um-sticky-orange'],
  'es.Command': ['COMMAND', '--um-cyan', '--um-sticky-blue'],
  'es.Aggregate': ['AGGREGATE', '--um-amber', '--um-sticky-yellow'],
  'es.Actor': ['ACTOR', '--um-slate', '--um-sticky-yellow'],
  'es.Policy': ['POLICY', '--um-violet', '--um-sticky-purple'],
  'es.ReadModel': ['READ MODEL', '--um-green', '--um-sticky-green'],
  'es.ExternalSystem': ['EXTERNAL', '--um-slate', '--um-sticky-pink'],
  'es.Hotspot': ['HOTSPOT', '--um-rose', '--um-rose-f'],
};
const DT_ES_RULES = {
  'es-hotspot-label': 'every hotspot sticky explains the question or risk',
  'es-policy-flow': 'every policy should connect a triggering event to a resulting command',
};
function dtEsGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = dtBuildBoxes(model, view, new Set(['es.BoundedContext']), () => ({ strokeVar: 'var(--um-violet)', dashed: true, fillVar: 'color-mix(in srgb, var(--um-violet) 5%, var(--um-panel))' }));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), m = DT_ES_TOK[n.type] || ['EVENT', '--um-orange', '--um-sticky-orange'], tok = m[1], bg = m[2];
    const isHot = n.type === 'es.Hotspot', isActor = n.type === 'es.Actor', isPol = n.type === 'es.Policy';
    const d = {
      id, label: elName(n), type: n.type || 'es.DomainEvent', k: 'queue', shape: 'dt-card',
      prim: isHot ? 'diamond' : isActor ? 'actor' : 'sticky',
      stickySquare: !isHot && !isActor,
      glyph: isHot ? 'alert' : isActor ? 'actor' : isPol ? 'auto' : null,
      accentGlyph: isHot || isPol,
      tag: m[0], sub: DT_P(n).notes ? String(DT_P(n).notes) : '',
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `var(${bg})`,
      aria: `${dtWord('Domain Event', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-card'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Flow', e), lbl = DT_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'es.Flow', from: e.from, to: e.to,
      label: lbl,
      end: { from: 'none', to: 'arrow' }, cut: 240,
      aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 48, rgap: 52, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = Object.entries(DT_ES_TOK).slice(0, 6).map(([t, [word, tok, bg]]) => dtLeg(`<path d="M3 2H25V10L21 14H3Z" fill="var(${bg})" stroke="var(${tok})" stroke-width="1.4"/>`, kindWord(t), `Sticky: ${word}`));
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.event-storming', {
  title: 'event storming workshop',
  pack: 'data',
  untyped: 'Domain Event',
  untypedLine: 'Flow',
  elements: ['es.BoundedContext', ...Object.keys(DT_ES_TOK)].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'es.Flow', label: 'Causal Flow' }],
  props: {
    ...Object.fromEntries(Object.keys(DT_ES_TOK).map(t => [t, [{ key: 'notes', label: 'Notes', kind: 'text' }]])),
  },
  boxes: (model, view) => dtBuildBoxes(model, view, new Set(['es.BoundedContext'])).boxes,
  flowRole: (e, model) => (!DT_OBJ(e) ? null : [e.from, e.to].some(id => dtIdx(model).at.get(id)?.type === 'es.ReadModel') ? 'dep' : 'branch'),
  zoneOf: x => (!DT_OBJ(x) ? null : x.type === 'es.Actor' ? 'first' : x.type === 'es.ReadModel' ? 'under' : x.type === 'es.ExternalSystem' ? 'last' : null),
  layout: dtEsGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const ins = new Set(), outs = new Set();
    I.edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) { outs.add(e.from); ins.add(e.to); } });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if (n.type === 'es.Hotspot' && !DT_HAS(n.label)) out.push({ level: 'warning', rule: 'es-hotspot-label', path: `nodes[${i}].label`, ids: [n.id], message: `es-hotspot-label: hotspot "${n.id}" needs a descriptive question` });
      if (n.type === 'es.Policy' && (!ins.has(n.id) || !outs.has(n.id))) out.push({ level: 'warning', rule: 'es-policy-flow', path: `nodes[${i}]`, ids: [n.id], message: `es-policy-flow: policy "${elName(n)}" should connect an event to a command` });
    });
    return out;
  },
  rules: DT_ES_RULES,
  word: dtWordHook('Domain Event'),
  rows: dtRowsHook(['notes']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an event storming model of ${dtPlural(ids.length, 'sticky note')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Domain Event', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'sequence-cascade',
    enter(svg, _geo, opts) { return dtM_enter(svg, opts, 460); },
    interact: dtM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = dtM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const minX = Math.min(0, minOf(nodes.map(n => n.x || 0), 0));
      const spanX = Math.max(1, maxOf(nodes.map(n => (n.x || 0) - minX), 1));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset) {
          el.classList.remove('um-wave');
          dtM_sty(el, 'opacity', '1');
          return;
        }
        const xProg = n ? ((n.x || 0) - minX) / spanX : 0;
        const isAsync = n && (n.type === 'es.DomainEvent' || n.type === 'es.Policy' || n.type === 'es.ReadModel');
        const start = xProg * 0.68 + (isAsync ? 0.05 : 0);
        const f = dtM_clamp01((u - start) / 0.25);
        el.classList.toggle('um-wave', Boolean(isAsync && u >= start && u <= start + 0.26));
        dtM_sty(el, 'opacity', String(r2(0.22 + 0.78 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : dtM_clamp01((u - p * 0.65) / 0.28);
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: dtEdits('es.DomainEvent', 'es.Flow'),
});

/* ============================================================================
   Phase 4 Additions (Pack 7: data — 6 new diagram types, DT_P4_* prefix)
   ============================================================================ */

const DT_P4_CLAMP = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const DT_P4_VIEW = (model, view) => (DT_OBJ(view) ? view : DT_ARR(model && model.views).find(v => DT_OBJ(v) && v.id === view)) || null;
const DT_P4_VAL_MEMBERS = n => DT_ARR(n && n.members).filter(m => DT_OBJ(m) && !isGone(m) && DT_HAS(m.type) && String(m.type).includes('.'));

function dtP4Edits(defaultNode, defaultLine) {
  const base = dtEdits(defaultNode, defaultLine);
  return {
    ...base,
    add(model, view, entry, label, at) {
      const V = DT_P4_VIEW(model, view);
      return base.add(model, V || { id: 'v' }, entry, label, at);
    },
    connect(model, view, from, to, at, line) {
      const V = DT_P4_VIEW(model, view);
      return base.connect(model, V || { id: 'v' }, from, to, at, line);
    },
    remove(model, view, ids, fromModel) {
      const V = DT_P4_VIEW(model, view);
      const raw = DT_ARR(ids).filter(Boolean);
      if (!V || !raw.length) return null;
      if (fromModel) return raw.map(id => ({ op: 'delete', id }));
      const edgeIds = Array.isArray(V.edges) ? null : new Set(DT_ARR(model && model.edges).map(e => e && e.id));
      const list = edgeIds ? raw.filter(id => !edgeIds.has(id)) : raw;
      return list.length ? list.map(id => ({ op: 'hide', id, view: V.id })) : null;
    },
    moveTo(model, view, id, at) {
      const V = DT_P4_VIEW(model, view);
      if (!V || !DT_OBJ(at)) return null;
      const cur = V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0];
      const next = Array.isArray(at.by)
        ? [cur[0] + at.by[0], cur[1] + at.by[1]]
        : Number.isFinite(at.col) ? [at.col, Number.isFinite(at.row) ? at.row : cur[1]] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

function dtP4MemberRows(n) {
  return DT_P4_VAL_MEMBERS(n).map(m => {
    const p = DT_P(m);
    const mark = p.primaryKey ? 'PK' : p.foreignKey ? 'FK' : p.hashKey ? 'HK' : p.measure ? 'M' : p.temporal ? 'TS' : '';
    const dtype = DT_HAS(p.dataType) ? String(p.dataType) : DT_HAS(p.agg) ? String(p.agg) : '';
    return { id: m.id, mark, name: elName(m), dtype, pk: !!p.primaryKey, fk: !!p.foreignKey, hk: !!p.hashKey, measure: !!p.measure };
  });
}

function dtP4ColPortY(node, colName, headH, rowH) {
  const rows = DT_ARR(node && node.colRows);
  let idx = colName ? rows.findIndex(r => r.name === colName || r.id === colName || r.id === `${node.id}.${colName}`) : -1;
  if (idx < 0) idx = 0;
  return r2(Math.min(node.y + node.h - 6, Math.max(node.y + headH + 6, node.y + headH + 4 + idx * rowH + rowH / 2)));
}

/* ============================================================================
   16. data.dimensional — Dimensional Star / Snowflake Schema
   ============================================================================ */
const DT_P4_DIM_TOK = {
  'data.FactTable': ['★ FACT', '--um-amber', 'chamfer'],
  'data.DimensionTable': ['◆ DIM', '--um-cyan', 'oct'],
  'data.OutriggerTable': ['◇ OUTRIGGER', '--um-violet', 'oct'],
  'data.BridgeTable': ['⋈ BRIDGE', '--um-green', 'chamfer'],
};
const DT_P4_DIM_RULES = {
  'dim-fact-present': 'dimensional schema should contain at least one Fact table',
  'dim-join-target': 'dimension and outrigger tables should connect into the star/snowflake schema',
};
const DT_P4_DIM_PRIM = {
  chamfer: PRIMITIVES.chamferRect({ ch: 8, corners: 'all' }),
  oct: PRIMITIVES.bevelOctagon({ ch: 8 }),
};
function dtP4DimParts(n) {
  const rows = dtP4MemberRows(n);
  const head = 32;
  const subH = DT_HAS(n.grain) ? 14 : 0;
  const rl = 16;
  const mw = Math.max(0, widest(rows, r => textW(r.mark, 8.5) * 1.2));
  const nw = Math.max(48, widest(rows, r => textW(r.name, 10.5) * 1.24));
  const tw = Math.max(0, widest(rows, r => textW(r.dtype, 9.5) * 1.24));
  const lead = mw ? mw + 8 : 0;
  const headW = textW(elName(n), 12) + textW(n.tag || '', 8.5) * 1.2 + 48;
  const bodyW = 28 + lead + nw + (tw ? 14 + tw : 0);
  const w = Math.ceil(DT_P4_CLAMP(Math.max(176, headW, bodyW, DT_HAS(n.grain) ? textW(n.grain, 9.5) * 1.2 + 32 : 0), 176, 360));
  const h = Math.ceil(head + subH + (rows.length ? 8 + rows.length * rl : 18));
  return { rows, head, subH, rl, mw, lead, tw, w, h };
}
SHAPE['dt-p4-dim'] = {
  size: n => { const p = dtP4DimParts(n); return { w: p.w, h: p.h }; },
  out: (n, d = 0) => (DT_P4_DIM_PRIM[n.prim] || DT_P4_DIM_PRIM.oct).out(n, d),
  face: n => (DT_P4_DIM_PRIM[n.prim] || DT_P4_DIM_PRIM.oct).face(n),
  inset: (n, s, t) => (DT_P4_DIM_PRIM[n.prim] || DT_P4_DIM_PRIM.oct).inset(n, s, t),
  draw(n) {
    const P = dtP4DimParts(n), { x, y, w, h } = n;
    const tok = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-cyan) 10%, var(--um-panel))';
    const out = SHAPE['dt-p4-dim'].out(n, 0);
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="var(--um-panel)" stroke="${tok}" stroke-width="${n.isFact ? '1.8' : '1.4'}"/>`,
      `<rect x="${r2(x + 8)}" y="${r2(y + 1)}" width="${r2(Math.max(12, w - 16))}" height="${r2(P.head - 2)}" rx="4" fill="${fill}"/>`,
      `<path d="M${r2(x + 6)} ${r2(y + P.head)}H${r2(x + w - 6)}" stroke="${tok}" stroke-width="1.3" class="n-accent"/>`,
      `<text x="${r2(x + 14)}" y="${r2(y + 19.5)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:700 12px var(--um-sans, sans-serif)">${esc(fit(elName(n), 12, w - 76))}</text>`,
      `<text x="${r2(x + w - 14)}" y="${r2(y + 19)}" text-anchor="end" fill="${tok}" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.tag || 'DIM')}</text>`,
    ];
    let top = y + P.head;
    if (DT_HAS(n.grain)) {
      parts.push(`<text x="${r2(x + 14)}" y="${r2(top + 10.5)}" class="c-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-mono, monospace)">${esc(fit(n.grain, 9.5, w - 28))}</text>`);
      top += P.subH;
    }
    P.rows.forEach((r, idx) => {
      const ry = top + 4 + idx * P.rl + 11.5;
      if (r.mark) {
        const mc = r.pk ? 'var(--um-amber)' : r.fk ? 'var(--um-cyan)' : r.measure ? 'var(--um-green)' : 'var(--um-muted)';
        parts.push(`<text x="${r2(x + 12)}" y="${r2(ry)}" fill="${mc}" style="font:700 8.5px var(--um-mono, monospace)">${esc(r.mark)}</text>`);
      }
      parts.push(`<text x="${r2(x + 12 + P.lead)}" y="${r2(ry)}" class="c-row" fill="var(--um-text)" style="font:${r.pk ? 600 : 400} 10.5px var(--um-mono, monospace)">${esc(fit(r.name, 10.5, Math.max(24, (w - 28 - P.lead - (P.tw ? P.tw + 14 : 0)) / 1.24)))}</text>`);
      if (r.dtype) {
        parts.push(`<text x="${r2(x + w - 12)}" y="${r2(ry)}" text-anchor="end" fill="var(--um-muted)" style="font:400 9.5px var(--um-mono, monospace)">${esc(fit(r.dtype, 9.5, 96 / 1.24))}</text>`);
      }
    });
    return `<g class="node dt-p4-dim" data-id="${esc(n.id)}" data-shape="dt-p4-dim" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['dt-p4-dim'].ports = (n, side, k = 1) => portsOn(SHAPE['dt-p4-dim'], n, side, k);

function dtP4DimGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = dtBuildBoxes(model, view, new Set(['data.Schema']), () => ({ strokeVar: 'var(--um-amber)', fillVar: 'var(--um-amber-f)' }));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = DT_P(n), m = DT_P4_DIM_TOK[n.type] || DT_P4_DIM_TOK['data.DimensionTable'];
    const ms = DT_P4_VAL_MEMBERS(n);
    const d = {
      id, label: elName(n), type: n.type || 'data.DimensionTable', k: 'database', shape: 'dt-p4-dim',
      prim: m[2], tag: m[0], isFact: n.type === 'data.FactTable',
      grain: DT_HAS(p.grain) ? `grain: ${p.grain}` : DT_HAS(p.scd) ? `SCD ${p.scd}` : '',
      members: ms,
      strokeVar: `var(${m[1]})`, fillVar: `color-mix(in srgb, var(${m[1]}) 11%, var(--um-panel))`,
      aria: `${dtWord('Dimension Table', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-p4-dim'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Fact Join', e), lbl = DT_HAS(e.label) ? String(e.label).trim() : undefined;
    const isSnow = e.type === 'data.SnowflakeJoin';
    return {
      id: e.id, _id: e.id, type: e.type || 'data.FactJoin', from: e.from, to: e.to, label: lbl,
      end: isSnow ? { from: 'dt-many', to: 'dt-one', dashed: true } : { from: 'dt-many', to: 'dt-one' },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 56, rgap: 52, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    dtLeg('<path d="M5 2H23L26 5V11L23 14H5L2 11V5Z" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'Fact Table', 'Central grain & measures'),
    dtLeg('<path d="M6 2H22L26 6V10L22 14H6L2 10V6Z" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Dimension', 'Descriptive conformed attributes'),
    dtLeg('<path d="M2 8H24" stroke="var(--um-muted)" stroke-width="1.4"/><path d="M2 8L8 4M2 8L8 12" fill="none" stroke="var(--um-muted)" stroke-width="1.4"/>', 'Star / Snowflake Join', 'Many-to-one PK/FK join'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.dimensional', {
  title: 'dimensional star & snowflake schema',
  pack: 'data',
  untyped: 'Dimension Table',
  untypedLine: 'Fact Join',
  elements: ['data.Schema', 'data.FactTable', 'data.DimensionTable', 'data.OutriggerTable', 'data.BridgeTable'].map(type => ({ type, label: kindWord(type) })),
  lines: ['data.FactJoin', 'data.SnowflakeJoin', 'data.BridgeJoin'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'data.FactTable': [{ key: 'grain', label: 'Grain', kind: 'text' }],
    'data.DimensionTable': [{ key: 'scd', label: 'SCD Type', kind: 'enum', options: ['1', '2', '3', '6'] }],
    'data.Column': [{ key: 'dataType', label: 'SQL Type', kind: 'text' }, { key: 'primaryKey', label: 'PK', kind: 'bool' }, { key: 'foreignKey', label: 'FK', kind: 'bool' }, { key: 'measure', label: 'Measure', kind: 'bool' }],
  },
  boxes: (model, view) => dtBuildBoxes(model, view, new Set(['data.Schema'])).boxes,
  flowRole: e => (!DT_OBJ(e) ? null : e.type === 'data.SnowflakeJoin' ? 'dep' : 'branch'),
  zoneOf: x => (!DT_OBJ(x) ? null : x.type === 'data.FactTable' ? 'first' : x.type === 'data.OutriggerTable' ? 'last' : null),
  layout: dtP4DimGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const shownNodes = DT_ARR(model && model.nodes).filter(n => DT_OBJ(n) && !isGone(n) && shown.has(n.id));
    if (!shownNodes.some(n => n.type === 'data.FactTable')) {
      out.push({ level: 'warning', rule: 'dim-fact-present', path: 'views[0].nodeIds', ids: [...shown], message: 'dim-fact-present: dimensional view has no FactTable' });
    }
    const connected = new Set();
    I.edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) { connected.add(e.from); connected.add(e.to); } });
    shownNodes.forEach((n, i) => {
      if ((n.type === 'data.DimensionTable' || n.type === 'data.OutriggerTable') && !connected.has(n.id)) {
        out.push({ level: 'warning', rule: 'dim-join-target', path: `nodes[${i}]`, ids: [n.id], message: `dim-join-target: "${elName(n)}" is not joined to the star/snowflake schema` });
      }
    });
    return out;
  },
  rules: DT_P4_DIM_RULES,
  word: dtWordHook('Dimension Table'),
  rows: dtP4RowsHook(['grain', 'scd']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a dimensional star/snowflake schema of ${dtPlural(ids.length, 'table')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Dimension Table', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return dtM_enter(svg, opts, 440); },
    interact: dtM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = dtM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset) { el.classList.remove('um-wave'); dtM_sty(el, 'opacity', '1'); return; }
        const start = n && n.type === 'data.FactTable' ? 0 : n && n.type === 'data.OutriggerTable' ? 0.45 : 0.2;
        const f = dtM_clamp01((u - start) / 0.35);
        el.classList.toggle('um-wave', Boolean(n && n.type === 'data.FactTable' && u < 0.45));
        dtM_sty(el, 'opacity', String(r2(0.24 + 0.76 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = 0.15 + (i / Math.max(1, edges.length)) * 0.4;
        const f = reset ? 1 : dtM_clamp01((u - p) / 0.3);
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const I = dtIdx(model);
      const v = DT_P4_VIEW(model, viewId) || DT_ARR(model && model.views)[0];
      const nodes = DT_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const facts = nodes.filter(n => n.type === 'data.FactTable').map(n => n.id);
      const dims = nodes.filter(n => n.type === 'data.DimensionTable' || n.type === 'data.BridgeTable').map(n => n.id);
      const out = nodes.filter(n => n.type === 'data.OutriggerTable').map(n => n.id);
      const steps = [
        facts.length ? { focus: facts, title: 'Central Fact Grain', caption: `${dtPlural(facts.length, 'fact table')} recording quantitative measures and foreign keys.` } : null,
        dims.length ? { focus: dims, title: 'Star Dimensions', caption: `${dtPlural(dims.length, 'dimension table')} providing conformed slicing attributes.` } : null,
        out.length ? { focus: out, title: 'Snowflake Outriggers', caption: `${dtPlural(out.length, 'normalized outrigger')} extending dimension hierarchies.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'dim'}-star`, title: `${labelOr(v && v.title, 'Dimensional')} — Star Joins`, steps } : null;
    },
  },
  edits: dtP4Edits('data.DimensionTable', 'data.FactJoin'),
});

/* ============================================================================
   17. data.lineage — Column-Level Data Lineage
   ============================================================================ */
const DT_P4_LIN_TOK = {
  'data.SourceDataset': ['SOURCE', '--um-slate', 'cylinder'],
  'data.TransformJob': ['TRANSFORM', '--um-orange', 'chevron'],
  'data.TargetDataset': ['TARGET', '--um-cyan', 'win'],
  'data.MetricAsset': ['METRIC', '--um-green', 'stadium'],
};
const DT_P4_LIN_RULES = {
  'lineage-column-ref': 'column-level lineage mappings reference known columns when columns are declared',
  'lineage-acyclic': 'data lineage pipeline forms an acyclic DAG',
};
function dtP4LinParts(n) {
  const rows = dtP4MemberRows(n);
  const head = 30, rl = 16;
  const nw = Math.max(56, widest(rows, r => textW(r.name, 10.5)));
  const tw = Math.max(0, widest(rows, r => textW(r.dtype, 9)));
  const headW = textW(elName(n), 12) + textW(n.tag || '', 8.5) + 46;
  const w = Math.ceil(DT_P4_CLAMP(Math.max(178, headW, 38 + nw + (tw ? 10 + tw : 0)), 178, 300));
  const h = Math.ceil(head + (rows.length ? 8 + rows.length * rl : 20));
  return { rows, head, rl, tw, w, h };
}
SHAPE['dt-p4-lineage'] = {
  size: n => { const p = dtP4LinParts(n); return { w: p.w, h: p.h }; },
  out: boxOut(7),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const P = dtP4LinParts(n), { x, y, w, h } = n;
    const tok = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-cyan) 10%, var(--um-panel))';
    const parts = [
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="7" class="n-mask"/>`,
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="7" class="n-body" fill="var(--um-panel)" stroke="${tok}" stroke-width="1.4"/>`,
      `<path d="${PRIMITIVES.splitBottomRound({ rx: 0 }).out({ x: x + 0.75, y: y + 0.75, w: w - 1.5, h: P.head - 1 })}" fill="${fill}"/>`,
      `<path d="M${r2(x)} ${r2(y + P.head)}H${r2(x + w)}" stroke="${tok}" stroke-width="1.2"/>`,
      `<rect x="${r2(x + 1)}" y="${r2(y + 5)}" width="3" height="${r2(P.head - 10)}" rx="1.5" fill="${tok}" class="n-accent"/>`,
      `<text x="${r2(x + 12)}" y="${r2(y + 19)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12px var(--um-sans, sans-serif)">${esc(fit(elName(n), 12, w - 76))}</text>`,
      `<text x="${r2(x + w - 10)}" y="${r2(y + 18.5)}" text-anchor="end" fill="${tok}" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.tag || 'TABLE')}</text>`,
    ];
    P.rows.forEach((r, idx) => {
      const cy = y + P.head + 4 + idx * P.rl + P.rl / 2;
      const ry = cy + 3.5;
      if (idx > 0) parts.push(`<path d="M${r2(x + 6)} ${r2(y + P.head + 4 + idx * P.rl)}H${r2(x + w - 6)}" stroke="var(--um-border)" stroke-width="0.6" opacity="0.6"/>`);
      parts.push(`<circle cx="${r2(x + 6)}" cy="${r2(cy)}" r="2.2" fill="var(--um-panel)" stroke="${tok}" stroke-width="1.1" class="dt-p4-col-port n-accent" data-col="${esc(r.name)}"/>`);
      parts.push(`<circle cx="${r2(x + w - 6)}" cy="${r2(cy)}" r="2.2" fill="var(--um-panel)" stroke="${tok}" stroke-width="1.1" class="dt-p4-col-port n-accent" data-col="${esc(r.name)}"/>`);
      parts.push(`<text x="${r2(x + 14)}" y="${r2(ry)}" class="c-row" fill="var(--um-text)" style="font:500 10.5px var(--um-mono, monospace)">${esc(fit(r.name, 10.5, Math.max(24, w - 28 - (P.tw ? P.tw + 12 : 0))))}</text>`);
      if (r.dtype) {
        parts.push(`<text x="${r2(x + w - 13)}" y="${r2(ry)}" text-anchor="end" fill="var(--um-muted)" style="font:400 9px var(--um-mono, monospace)">${esc(fit(r.dtype, 9, 76))}</text>`);
      }
    });
    if (!P.rows.length) {
      parts.push(`<circle cx="${r2(x + w - 12)}" cy="${r2(y + P.head + 10)}" r="3" fill="${tok}" class="n-accent"/>`);
      if (DT_HAS(n.sub)) parts.push(`<text x="${r2(x + 12)}" y="${r2(y + P.head + 14)}" class="c-sub" fill="var(--um-muted)" style="font:400 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, w - 34))}</text>`);
    }
    return `<g class="node dt-p4-lineage" data-id="${esc(n.id)}" data-shape="dt-p4-lineage" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['dt-p4-lineage'].ports = (n, side, k = 1) => portsOn(SHAPE['dt-p4-lineage'], n, side, k);

function dtP4LinGeo({ model, view, pos, memo }) {
  const I = dtIdx(model), shown = [...new Set(DT_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = DT_P(n), m = DT_P4_LIN_TOK[n.type] || DT_P4_LIN_TOK['data.TargetDataset'];
    const ms = DT_P4_VAL_MEMBERS(n);
    const colRows = ms.map(x => ({ id: x.id, name: elName(x) }));
    const d = {
      id, label: elName(n), type: n.type || 'data.TargetDataset', k: n.type === 'data.TransformJob' ? 'backend' : 'database',
      shape: 'dt-p4-lineage', tag: m[0], members: ms, colRows,
      sub: [p.engine, p.model].filter(DT_HAS).join(' · '),
      strokeVar: `var(${m[1]})`, fillVar: `color-mix(in srgb, var(${m[1]}) 11%, var(--um-panel))`,
      aria: `${dtWord('Target Dataset', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-p4-lineage'].size(d) };
  });
  const rawEdges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const metaMap = new Map(rawEdges.map(e => [e.id, DT_P(e)]));
  const edges = rawEdges.map(e => {
    const lw = dtLineWord('Column Lineage', e), lbl = DT_HAS(e.label) ? String(e.label).trim() : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'data.ColumnLineage', from: e.from, to: e.to, label: lbl,
      end: { from: 'none', to: 'arrow', ...(e.type === 'data.TableLineage' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 64, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const splines = [];
  g.edges.forEach((e, idx) => {
    const s = g.byId[e.from], t = g.byId[e.to];
    if (!s || !t) return;
    const ep = metaMap.get(e.id) || {};
    const maps = Array.isArray(ep.mappings) && ep.mappings.length
      ? ep.mappings
      : (DT_HAS(ep.fromColumn) || DT_HAS(ep.toColumn) ? [{ from: ep.fromColumn, to: ep.toColumn }] : []);
    maps.forEach((mp, mi) => {
      const y1 = dtP4ColPortY(s, mp.from, 30, 16);
      const y2 = dtP4ColPortY(t, mp.to, 30, 16);
      const goRight = s.x + s.w <= t.x;
      const x1 = goRight ? s.x + s.w - 6 : s.x + 6;
      const x2 = goRight ? t.x + 6 : t.x + t.w - 6;
      const dx = Math.max(24, Math.abs(x2 - x1) * 0.45);
      const cx1 = goRight ? x1 + dx : x1 - dx;
      const cx2 = goRight ? x2 - dx : x2 + dx;
      splines.push({
        id: `${e.id}:s${mi}`, from: e.from, to: e.to, fromCol: mp.from || '', toCol: mp.to || '',
        d: `M${r2(x1)} ${r2(y1)}C${r2(cx1)} ${r2(y1)} ${r2(cx2)} ${r2(y2)} ${r2(x2)} ${r2(y2)}`,
        x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2),
        tok: idx % 2 === 0 ? '--um-cyan' : '--um-orange',
      });
    });
  });
  const legend = [
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-slate-f)" stroke="var(--um-slate)" stroke-width="1.4"/>', 'Source / Target', 'Datasets with column-level ports'),
    dtLeg('<path d="M3 12C11 12 17 4 25 4" fill="none" stroke="var(--um-cyan)" stroke-width="1.8"/><circle cx="3" cy="12" r="2" fill="var(--um-cyan)"/><circle cx="25" cy="4" r="2" fill="var(--um-cyan)"/>', 'Column Spline', 'Curved column-to-column lineage'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)], dtP4Splines: splines }, dtGridVal(model, view));
}

registerDiagramType('data.lineage', {
  title: 'column-level data lineage',
  pack: 'data',
  untyped: 'Target Dataset',
  untypedLine: 'Column Lineage',
  elements: ['data.SourceDataset', 'data.TransformJob', 'data.TargetDataset', 'data.MetricAsset'].map(type => ({ type, label: kindWord(type) })),
  lines: ['data.ColumnLineage', 'data.TableLineage', 'data.MetricFeed'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'data.TransformJob': [{ key: 'engine', label: 'Engine', kind: 'text' }, { key: 'model', label: 'Model', kind: 'text' }],
    'data.ColumnLineage': [{ key: 'fromColumn', label: 'From Column', kind: 'text' }, { key: 'toColumn', label: 'To Column', kind: 'text' }],
  },
  flowRole: e => (!DT_OBJ(e) ? null : e.type === 'data.TableLineage' ? 'dep' : 'branch'),
  zoneOf: x => (!DT_OBJ(x) ? null : x.type === 'data.SourceDataset' ? 'first' : x.type === 'data.MetricAsset' ? 'last' : null),
  layout: dtP4LinGeo,
  draw(g) {
    const sp = DT_ARR(g.dtP4Splines);
    if (!sp.length) return { under: '', over: '' };
    const paths = sp.map(s => `<path d="${s.d}" class="dt-p4-lin-spline" data-from="${esc(s.from)}" data-to="${esc(s.to)}" fill="none" stroke="var(${s.tok})" stroke-width="1.6" stroke-opacity="0.72"/>`
      + `<circle cx="${s.x1}" cy="${s.y1}" r="2.6" fill="var(${s.tok})"/>`
      + `<circle cx="${s.x2}" cy="${s.y2}" r="2.6" fill="var(${s.tok})"/>`).join('');
    return { under: '', over: `<g class="dt-p4-splines" aria-hidden="true">${paths}</g>` };
  },
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const adj = new Map();
    const hasCol = (node, col) => !DT_HAS(col) || DT_P4_VAL_MEMBERS(node).some(m => elName(m) === col || m.id === col || m.id === `${node.id}.${col}`);
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      if (!adj.has(e.from)) adj.set(e.from, []);
      adj.get(e.from).push(e.to);
      const ep = DT_P(e), s = I.at.get(e.from), t = I.at.get(e.to);
      if (s && DT_P4_VAL_MEMBERS(s).length && !hasCol(s, ep.fromColumn)) {
        out.push({ level: 'warning', rule: 'lineage-column-ref', path: `edges[${i}].props.fromColumn`, ids: [e.id, s.id], message: `lineage-column-ref: unknown source column "${ep.fromColumn}" on "${elName(s)}"` });
      }
      if (t && DT_P4_VAL_MEMBERS(t).length && !hasCol(t, ep.toColumn)) {
        out.push({ level: 'warning', rule: 'lineage-column-ref', path: `edges[${i}].props.toColumn`, ids: [e.id, t.id], message: `lineage-column-ref: unknown target column "${ep.toColumn}" on "${elName(t)}"` });
      }
    });
    const st = new Map();
    const dfs = u => {
      st.set(u, 1);
      for (const v of (adj.get(u) || [])) {
        if (st.get(v) === 1) return true;
        if (!st.get(v) && dfs(v)) return true;
      }
      st.set(u, 2);
      return false;
    };
    for (const id of shown) {
      if (!st.get(id) && dfs(id)) {
        out.push({ level: 'warning', rule: 'lineage-acyclic', path: 'edges', ids: [id], message: `lineage-acyclic: lineage cycle detected involving "${elName(I.at.get(id) || { id })}"` });
        break;
      }
    }
    return out;
  },
  rules: DT_P4_LIN_RULES,
  word: dtWordHook('Target Dataset'),
  rows: dtP4RowsHook(['engine', 'model']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a column-level data lineage graph of ${dtPlural(ids.length, 'asset')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Target Dataset', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    controls: ['trace'],
    enter(svg, _geo, opts) { return dtM_enter(svg, opts, 440); },
    interact: dtM_focusInteract,
    simulate(svg, _geo, opts) {
      if (!svg) return;
      const on = opts === true || (DT_OBJ(opts) && opts.active === true && opts.mode !== 'off');
      svg.querySelectorAll('.edge-g,.dt-p4-lin-spline').forEach(el => {
        el.classList.toggle('um-trace-hot', on);
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        el.classList.toggle('um-wave', on);
      });
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = dtM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : dtM_clamp01((u - p * 0.55) / 0.3);
        el.classList.remove('um-wave');
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.24 + 0.76 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : dtM_clamp01((u - p * 0.5) / 0.3);
        el.classList.remove('um-trace-hot');
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.dt-p4-lin-spline').forEach((el, i, arr) => {
        const p = i / Math.max(1, arr.length);
        const f = reset ? 1 : dtM_clamp01((u - p * 0.5) / 0.35);
        el.classList.remove('um-trace-hot');
        dtM_sty(el, 'opacity', reset ? '' : String(r2(0.18 + 0.82 * f)));
      });
      dtM_scrubPackets(svg, geo, u);
    },
    story(model, viewId) {
      const I = dtIdx(model);
      const v = DT_P4_VIEW(model, viewId) || DT_ARR(model && model.views)[0];
      const nodes = DT_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const src = nodes.filter(n => n.type === 'data.SourceDataset').map(n => n.id);
      const tr = nodes.filter(n => n.type === 'data.TransformJob').map(n => n.id);
      const dst = nodes.filter(n => n.type === 'data.TargetDataset' || n.type === 'data.MetricAsset').map(n => n.id);
      const steps = [
        src.length ? { focus: src, title: 'Upstream Source Columns', caption: `${dtPlural(src.length, 'source dataset')} originating raw fields.` } : null,
        tr.length ? { focus: tr, title: 'SQL / dbt Transformations', caption: `${dtPlural(tr.length, 'transform job')} deriving mapped columns.` } : null,
        dst.length ? { focus: dst, title: 'Downstream BI & Metrics', caption: `${dtPlural(dst.length, 'target asset')} consuming traced columns.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'lineage'}-trace`, title: `${labelOr(v && v.title, 'Lineage')} — Column Trace`, steps } : null;
    },
  },
  edits: dtP4Edits('data.TargetDataset', 'data.ColumnLineage'),
});

/* ============================================================================
   18. data.ontology — Knowledge Graph / RDF / OWL Ontology
   ============================================================================ */
const DT_P4_ONTO_TOK = {
  'owl.Class': ['owl:Class', '--um-amber', 'stadium'],
  'owl.Individual': ['owl:NamedIndividual', '--um-cyan', 'round'],
  'owl.Datatype': ['rdfs:Datatype', '--um-green', 'diamond'],
  'owl.Literal': ['xsd:Literal', '--um-slate', 'diamond'],
  'owl.Restriction': ['owl:Restriction', '--um-violet', 'oct'],
};
const DT_P4_ONTO_RULES = {
  'onto-predicate-label': 'object and datatype property edges name their RDF predicate',
  'onto-subclass-acyclic': 'owl:SubClassOf hierarchy must be acyclic',
};
function dtP4OntoGeo({ model, view, pos, memo }) {
  const I = dtIdx(model), shown = [...new Set(DT_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = DT_P(n), m = DT_P4_ONTO_TOK[n.type] || DT_P4_ONTO_TOK['owl.Class'];
    const prim = m[2] === 'stadium' ? 'stadium' : m[2] === 'diamond' ? 'diamond' : m[2] === 'oct' ? null : 'win';
    const iri = DT_HAS(p.iri) ? String(p.iri) : DT_HAS(p.prefix) ? `${p.prefix}:${elName(n).replace(/\s+/g, '')}` : '';
    const d = {
      id, label: elName(n), type: n.type || 'owl.Class', k: 'database', shape: 'dt-card',
      prim, tag: DT_HAS(p.prefix) ? String(p.prefix).toUpperCase() : m[0],
      badge: p.cardinality ? String(p.cardinality) : '',
      sub: iri,
      strokeVar: `var(${m[1]})`, accentVar: `var(${m[1]})`, fillVar: `color-mix(in srgb, var(${m[1]}) 12%, var(--um-panel))`,
      aria: `${dtWord('Class', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-card'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Object Property', e), lbl = DT_HAS(e.label) ? String(e.label).trim() : (e.type === 'owl.SubClassOf' ? 'rdfs:subClassOf' : e.type === 'owl.RdfType' ? 'rdf:type' : undefined);
    const end = e.type === 'owl.SubClassOf'
      ? { from: 'none', to: 'triangle' }
      : e.type === 'owl.EquivalentClass'
        ? { from: 'triangle', to: 'triangle' }
        : e.type === 'owl.RdfType' || e.type === 'owl.DatatypeProperty'
          ? { from: 'none', to: 'open', dashed: true }
          : { from: 'none', to: 'arrow' };
    return {
      id: e.id, _id: e.id, type: e.type || 'owl.ObjectProperty', from: e.from, to: e.to, label: lbl, end, cut: 240,
      aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 56, rgap: 52, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="6" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'owl:Class', 'Semantic class concept'),
    dtLeg('<path d="M14 2L24 8L14 14L4 8Z" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Datatype / Literal', 'XSD literal value range'),
    dtLeg('<path d="M2 8H18" stroke="var(--um-muted)" stroke-width="1.4"/><path d="M18 4L25 8L18 12Z" fill="var(--um-stage-bg)" stroke="var(--um-muted)" stroke-width="1.4"/>', 'rdfs:subClassOf', 'Taxonomy inheritance'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.ontology', {
  title: 'knowledge graph & OWL ontology',
  pack: 'data',
  untyped: 'Class',
  untypedLine: 'Object Property',
  elements: Object.keys(DT_P4_ONTO_TOK).map(type => ({ type, label: kindWord(type) })),
  lines: ['owl.SubClassOf', 'owl.ObjectProperty', 'owl.DatatypeProperty', 'owl.RdfType', 'owl.EquivalentClass'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'owl.Class': [{ key: 'prefix', label: 'IRI Prefix', kind: 'text' }, { key: 'iri', label: 'IRI', kind: 'text' }],
    'owl.Restriction': [{ key: 'cardinality', label: 'Cardinality', kind: 'text' }],
  },
  layout: dtP4OntoGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const subAdj = new Map();
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      if ((e.type === 'owl.ObjectProperty' || e.type === 'owl.DatatypeProperty') && !DT_HAS(e.label)) {
        out.push({ level: 'warning', rule: 'onto-predicate-label', path: `edges[${i}].label`, ids: [e.id], message: `onto-predicate-label: property edge "${e.id}" should specify a predicate label` });
      }
      if (e.type === 'owl.SubClassOf') {
        if (!subAdj.has(e.from)) subAdj.set(e.from, []);
        subAdj.get(e.from).push(e.to);
      }
    });
    const st = new Map();
    const hasCycle = u => {
      st.set(u, 1);
      for (const v of (subAdj.get(u) || [])) {
        if (st.get(v) === 1) return true;
        if (!st.get(v) && hasCycle(v)) return true;
      }
      st.set(u, 2);
      return false;
    };
    for (const id of shown) {
      if (!st.get(id) && hasCycle(id)) {
        out.push({ level: 'warning', rule: 'onto-subclass-acyclic', path: 'edges', ids: [id], message: 'onto-subclass-acyclic: owl:SubClassOf cycle detected' });
        break;
      }
    }
    return out;
  },
  rules: DT_P4_ONTO_RULES,
  word: dtWordHook('Class'),
  rows: dtRowsHook(['prefix', 'iri', 'cardinality']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an RDF/OWL ontology of ${dtPlural(ids.length, 'term')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Class', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return dtM_enter(svg, opts, 440); },
    interact: dtM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = dtM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const p = i / Math.max(1, nodes.length);
        const f = reset ? 1 : dtM_clamp01((u - p * 0.5) / 0.35);
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : dtM_clamp01((u - p * 0.5) / 0.35);
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const I = dtIdx(model);
      const v = DT_P4_VIEW(model, viewId) || DT_ARR(model && model.views)[0];
      const nodes = DT_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const cls = nodes.filter(n => n.type === 'owl.Class' || n.type === 'owl.Restriction').map(n => n.id);
      const inst = nodes.filter(n => n.type === 'owl.Individual' || n.type === 'owl.Literal' || n.type === 'owl.Datatype').map(n => n.id);
      const steps = [
        cls.length ? { focus: cls, title: 'Ontology Classes & Restrictions', caption: `${dtPlural(cls.length, 'OWL class')} forming the semantic vocabulary.` } : null,
        inst.length ? { focus: inst, title: 'Individuals & Literal Ranges', caption: `${dtPlural(inst.length, 'instance & literal')} asserting semantic triples.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'onto'}-triples`, title: `${labelOr(v && v.title, 'Ontology')} — Triples`, steps } : null;
    },
  },
  edits: dtP4Edits('owl.Class', 'owl.ObjectProperty'),
});

/* ============================================================================
   19. data.chen-er — Classic Chen ER Notation
   ============================================================================ */
const DT_P4_CHEN_TOK = {
  'chen.Entity': ['--um-cyan', 'rect'],
  'chen.WeakEntity': ['--um-cyan', 'double-rect'],
  'chen.Relationship': ['--um-amber', 'diamond'],
  'chen.IdentifyingRelationship': ['--um-amber', 'double-diamond'],
  'chen.Attribute': ['--um-green', 'oval'],
  'chen.KeyAttribute': ['--um-green', 'key-oval'],
  'chen.MultivaluedAttribute': ['--um-violet', 'double-oval'],
  'chen.DerivedAttribute': ['--um-slate', 'dashed-oval'],
};
const DT_P4_CHEN_RULES = {
  'chen-entity-key': 'strong entities should link to at least one KeyAttribute when attributes are modeled',
  'chen-rel-degree': 'relationships should connect at least two entities or be reflexive',
};
const DT_P4_CHEN_DIAM = PRIMITIVES.diamond({ ch: 0 });
function dtP4ChenParts(n) {
  const kind = n.chenKind || 'rect';
  const isDiam = kind === 'diamond' || kind === 'double-diamond';
  const isOval = kind.includes('oval');
  if (isDiam) {
    const ls = dtWrap(elName(n), 10.5, 92, 2);
    return { ls, w: 146, h: 78, isDiam: true, isOval: false };
  }
  if (isOval) {
    const tw = textW(elName(n), 11);
    return { ls: [fit(elName(n), 11, 136)], w: Math.ceil(DT_P4_CLAMP(tw + 34, 108, 176)), h: 40, isDiam: false, isOval: true };
  }
  const tw = textW(elName(n), 12);
  return { ls: dtWrap(elName(n), 12, 160, 2), w: Math.ceil(DT_P4_CLAMP(tw + 32, 134, 210)), h: 48, isDiam: false, isOval: false };
}
SHAPE['dt-p4-chen'] = {
  size: n => { const p = dtP4ChenParts(n); return { w: p.w, h: p.h }; },
  out(n, d = 0) {
    const kind = n.chenKind || 'rect';
    if (kind === 'diamond' || kind === 'double-diamond') return DT_P4_CHEN_DIAM.out(n, d);
    if (kind.includes('oval')) return PRIMITIVES.stadium().out(n, d);
    return boxOut(0)(n, d);
  },
  face: n => [n.y, n.y + n.h],
  inset(n, s, t) {
    const kind = n.chenKind || 'rect';
    if (kind === 'diamond' || kind === 'double-diamond') return DT_P4_CHEN_DIAM.inset(n, s, t);
    if (kind.includes('oval')) return PRIMITIVES.stadium().inset(n, s, t);
    return 0;
  },
  draw(n) {
    const P = dtP4ChenParts(n), { x, y, w, h } = n;
    const kind = n.chenKind || 'rect';
    const tok = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-cyan) 10%, var(--um-panel))';
    const cx = r2(x + w / 2), cy = r2(y + h / 2);
    const parts = [];
    if (P.isDiam) {
      const out = DT_P4_CHEN_DIAM.out(n, 0);
      parts.push(`<path d="${out}" class="n-mask"/>`);
      parts.push(`<path d="${out}" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.5"/>`);
      if (kind === 'double-diamond') {
        const inner = DT_P4_CHEN_DIAM.out({ x: x + 5, y: y + 4, w: w - 10, h: h - 8 }, 0);
        parts.push(`<path d="${inner}" fill="none" stroke="${tok}" stroke-width="1.2" class="n-accent"/>`);
      } else {
        parts.push(accentRing(out, tok)); // its accent: its own outline, not painted at rest (it was a 2.2 px dot in the top corner, which Chen's notation has no mark for)
      }
      P.ls.forEach((l, i) => parts.push(`<text x="${cx}" y="${r2(cy + (P.ls.length > 1 ? (i - 0.5) * 13 + 4 : 4))}" text-anchor="middle" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 10.5px var(--um-sans, sans-serif)">${esc(l)}</text>`));
    } else if (P.isOval) {
      const rx = r2(w / 2), ry = r2(h / 2);
      const dash = kind === 'dashed-oval' ? ' stroke-dasharray="5 3"' : '';
      parts.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" class="n-mask"/>`);
      parts.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.4"${dash}/>`);
      if (kind === 'double-oval') {
        parts.push(`<ellipse cx="${cx}" cy="${cy}" rx="${r2(Math.max(4, rx - 4))}" ry="${r2(Math.max(4, ry - 4))}" fill="none" stroke="${tok}" stroke-width="1.1" class="n-accent"/>`);
      } else if (kind === 'key-oval') {
        const uw = Math.min(w - 28, Math.max(24, textW(P.ls[0], 11)));
        parts.push(`<path d="M${r2(cx - uw / 2)} ${r2(cy + 7)}H${r2(cx + uw / 2)}" stroke="${tok}" stroke-width="1.6" class="n-accent"/>`);
      } else {
        parts.push(accentRing(`M${r2(cx - rx)} ${cy}a${rx} ${ry} 0 1 0 ${r2(2 * rx)} 0a${rx} ${ry} 0 1 0 ${r2(-2 * rx)} 0Z`, tok)); // a plain attribute's accent: its outline, unpainted (it was a dot at its left end)
      }
      parts.push(`<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="c-name" fill="var(--um-text)"${kind === 'key-oval' ? ' text-decoration="underline"' : ''} data-o="${esc(n.id)}" style="font:${kind === 'key-oval' ? 700 : 500} 11px var(--um-sans, sans-serif)">${esc(P.ls[0])}</text>`);
    } else {
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="0" class="n-mask"/>`);
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="0" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="1.6"/>`);
      if (kind === 'double-rect') {
        parts.push(`<rect x="${r2(x + 4.5)}" y="${r2(y + 4.5)}" width="${r2(w - 9)}" height="${r2(h - 9)}" rx="0" fill="none" stroke="${tok}" stroke-width="1.2" class="n-accent"/>`);
      } else {
        parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="4" height="${r2(h)}" fill="${tok}" class="n-accent"/>`);
      }
      P.ls.forEach((l, i) => parts.push(`<text x="${cx}" y="${r2(cy + (P.ls.length > 1 ? (i - 0.5) * 14 + 4 : 4))}" text-anchor="middle" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:700 12px var(--um-sans, sans-serif)">${esc(l)}</text>`));
    }
    return `<g class="node dt-p4-chen" data-id="${esc(n.id)}" data-shape="dt-p4-chen" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['dt-p4-chen'].ports = (n, side, k = 1) => portsOn(SHAPE['dt-p4-chen'], n, side, k);

function dtP4ChenGeo({ model, view, pos, memo }) {
  const I = dtIdx(model), shown = [...new Set(DT_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), m = DT_P4_CHEN_TOK[n.type] || DT_P4_CHEN_TOK['chen.Entity'];
    const d = {
      id, label: elName(n), type: n.type || 'chen.Entity', k: 'database', shape: 'dt-p4-chen',
      chenKind: m[1], strokeVar: `var(${m[0]})`, fillVar: `color-mix(in srgb, var(${m[0]}) 11%, var(--um-panel))`,
      aria: `${dtWord('Entity', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-p4-chen'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Link', e), ep = DT_P(e);
    const lbl = DT_HAS(e.label) ? String(e.label).trim() : (DT_HAS(ep.cardinality) ? String(ep.cardinality) : undefined);
    const isTotal = e.type === 'chen.TotalParticipation';
    return {
      id: e.id, _id: e.id, type: e.type || 'chen.Link', from: e.from, to: e.to, label: lbl,
      style: isTotal ? 'emphasis' : undefined,
      end: { from: 'none', to: 'none' }, cut: 240,
      aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 48, rgap: 44, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    dtLeg('<rect x="3" y="2" width="22" height="12" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/><rect x="6" y="4.5" width="16" height="7" fill="none" stroke="var(--um-cyan)" stroke-width="1"/>', 'Entity / Weak', 'Single & double-border entity'),
    dtLeg('<path d="M14 2L25 8L14 14L3 8Z" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'Relationship', 'Diamond & cardinality link'),
    dtLeg('<ellipse cx="14" cy="8" rx="10" ry="6" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/><line x1="8" y1="10" x2="20" y2="10" stroke="var(--um-green)" stroke-width="1.2"/>', 'Key Attribute', 'Underlined key oval'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.chen-er', {
  title: 'classic Chen ER notation',
  pack: 'data',
  untyped: 'Entity',
  untypedLine: 'Link',
  elements: Object.keys(DT_P4_CHEN_TOK).map(type => ({ type, label: kindWord(type) })),
  lines: ['chen.Link', 'chen.TotalParticipation', 'chen.AttrLink'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'chen.Link': [{ key: 'cardinality', label: 'Cardinality', kind: 'enum', options: ['1', 'N', 'M'] }],
    'chen.TotalParticipation': [{ key: 'cardinality', label: 'Cardinality', kind: 'enum', options: ['1', 'N', 'M'] }],
  },
  layout: dtP4ChenGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const shownNodes = DT_ARR(model && model.nodes).filter(n => DT_OBJ(n) && !isGone(n) && shown.has(n.id));
    const hasAttrs = shownNodes.some(n => /Attribute$/.test(String(n.type || '')));
    const edges = I.edges.filter(e => !isGone(e) && shown.has(e.from) && shown.has(e.to));
    if (hasAttrs) {
      shownNodes.forEach((n, i) => {
        if (n.type !== 'chen.Entity') return;
        const nbrs = edges.flatMap(e => (e.from === n.id ? [e.to] : e.to === n.id ? [e.from] : [])).map(id => I.at.get(id)).filter(Boolean);
        if (nbrs.some(x => /Attribute$/.test(String(x.type || ''))) && !nbrs.some(x => x.type === 'chen.KeyAttribute')) {
          out.push({ level: 'warning', rule: 'chen-entity-key', path: `nodes[${i}]`, ids: [n.id], message: `chen-entity-key: entity "${elName(n)}" has attributes but no KeyAttribute` });
        }
      });
    }
    shownNodes.forEach((n, i) => {
      if (n.type !== 'chen.Relationship' && n.type !== 'chen.IdentifyingRelationship') return;
      const entNbrs = edges.flatMap(e => (e.from === n.id ? [e.to] : e.to === n.id ? [e.from] : []))
        .filter(id => { const t = I.at.get(id)?.type; return t === 'chen.Entity' || t === 'chen.WeakEntity'; });
      if (entNbrs.length < 2) {
        out.push({ level: 'warning', rule: 'chen-rel-degree', path: `nodes[${i}]`, ids: [n.id], message: `chen-rel-degree: relationship "${elName(n)}" connects fewer than two entities` });
      }
    });
    return out;
  },
  rules: DT_P4_CHEN_RULES,
  word: dtWordHook('Entity'),
  rows: dtRowsHook(['cardinality']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a classic Chen ER model of ${dtPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Entity', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return dtM_enter(svg, opts, 430); },
    interact: dtM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = dtM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset) { dtM_sty(el, 'opacity', '1'); return; }
        const start = n && /Entity$/.test(String(n.type || '')) ? 0 : n && /Relationship$/.test(String(n.type || '')) ? 0.25 : 0.45;
        const f = dtM_clamp01((u - start) / 0.35);
        dtM_sty(el, 'opacity', String(r2(0.24 + 0.76 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : dtM_clamp01((u - p * 0.5) / 0.35);
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const I = dtIdx(model);
      const v = DT_P4_VIEW(model, viewId) || DT_ARR(model && model.views)[0];
      const nodes = DT_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const ents = nodes.filter(n => n.type === 'chen.Entity' || n.type === 'chen.WeakEntity').map(n => n.id);
      const rels = nodes.filter(n => n.type === 'chen.Relationship' || n.type === 'chen.IdentifyingRelationship').map(n => n.id);
      const attrs = nodes.filter(n => /Attribute$/.test(String(n.type || ''))).map(n => n.id);
      const steps = [
        ents.length ? { focus: ents, title: 'Strong & Weak Entities', caption: `${dtPlural(ents.length, 'entity set')} in the conceptual model.` } : null,
        rels.length ? { focus: rels, title: 'Relationships & Cardinality', caption: `${dtPlural(rels.length, 'relationship diamond')} linking entities.` } : null,
        attrs.length ? { focus: attrs, title: 'Key & Descriptive Attributes', caption: `${dtPlural(attrs.length, 'attribute oval')} detailing keys and properties.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'chen'}-schema`, title: `${labelOr(v && v.title, 'Chen ER')} — Model`, steps } : null;
    },
  },
  edits: dtP4Edits('chen.Entity', 'chen.Link'),
});

/* ============================================================================
   20. data.vault — Data Vault 2.0 (Hub / Link / Satellite)
   ============================================================================ */
const DT_P4_VAULT_TOK = {
  'dv.Hub': ['H', 'HUB', '--um-cyan'],
  'dv.Link': ['L', 'LINK', '--um-orange'],
  'dv.Satellite': ['S', 'SAT', '--um-amber'],
  'dv.PointInTime': ['PIT', 'PIT', '--um-green'],
  'dv.Bridge': ['BRG', 'BRIDGE', '--um-violet'],
  'dv.Stage': ['STG', 'STAGE', '--um-slate'],
};
const DT_P4_VAULT_RULES = {
  'dv-hub-bk': 'Data Vault Hubs declare a business key or hash key member',
  'dv-sat-parent': 'Satellites attach to a Hub or Link ensemble',
};
function dtP4VaultParts(n) {
  const rows = dtP4MemberRows(n);
  const head = 32, rl = 16;
  const mw = Math.max(0, widest(rows, r => textW(r.mark, 8.5)));
  const nw = Math.max(52, widest(rows, r => textW(r.name, 10.5)));
  const tw = Math.max(0, widest(rows, r => textW(r.dtype, 9.5)));
  const lead = mw ? mw + 8 : 0;
  const headW = textW(elName(n), 12) + 64;
  const w = Math.ceil(DT_P4_CLAMP(Math.max(180, headW, 24 + lead + nw + (tw ? 10 + tw : 0)), 180, 310));
  const h = Math.ceil(head + (rows.length ? 8 + rows.length * rl : 20));
  return { rows, head, rl, mw, lead, tw, w, h };
}
const DT_P4_VAULT_LINK_PRIM = PRIMITIVES.chamferRect({ ch: 10, corners: 'all' });
const DT_P4_VAULT_LINK_HEAD = PRIMITIVES.chamferRect({ ch: 9, corners: ['tl', 'tr'] });
SHAPE['dt-p4-vault'] = {
  size: n => { const p = dtP4VaultParts(n); return { w: p.w, h: p.h }; },
  out: (n, d = 0) => (n.type === 'dv.Link' ? DT_P4_VAULT_LINK_PRIM.out({ x: n.x - d, y: n.y - d, w: n.w + 2 * d, h: n.h + 2 * d }) : boxOut(6)(n, d)),
  face: n => [n.y, n.y + n.h],
  inset: (n, s, t) => (n.type === 'dv.Link' ? DT_P4_VAULT_LINK_PRIM.inset(n, s, t) : 0),
  draw(n) {
    const P = dtP4VaultParts(n), { x, y, w, h } = n;
    const isLink = n.type === 'dv.Link';
    const tok = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-cyan) 12%, var(--um-panel))';
    const linkPath = isLink ? DT_P4_VAULT_LINK_PRIM.out({ x, y, w, h }) : '';
    const headPath = isLink
      ? DT_P4_VAULT_LINK_HEAD.out({ x: x + 0.75, y: y + 0.75, w: w - 1.5, h: P.head - 1 })
      : PRIMITIVES.splitBottomRound({ rx: 0 }).out({ x: x + 0.75, y: y + 0.75, w: w - 1.5, h: P.head - 1 });
    const badgeX = x + (isLink ? 12 : 8);
    const badgeW = Math.max(18, textW(n.dvCode || 'H', 8.5) + 10);
    const parts = [
      isLink
        ? `<path d="${linkPath}" class="n-mask"/>`
        : `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-mask"/>`,
      isLink
        ? `<path d="${linkPath}" class="n-body" fill="var(--um-panel)" stroke="${tok}" stroke-width="1.5"/>`
        : `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-body" fill="var(--um-panel)" stroke="${tok}" stroke-width="1.5"/>`,
      `<path d="${headPath}" fill="${fill}"/>`,
      `<path d="M${r2(x)} ${r2(y + P.head)}H${r2(x + w)}" stroke="${tok}" stroke-width="1.2"/>`,
      `<rect x="${r2(badgeX)}" y="${r2(y + 7)}" width="${r2(badgeW)}" height="16" rx="4" fill="${tok}" class="n-accent"/>`,
      `<text x="${r2(badgeX + badgeW / 2)}" y="${r2(y + 18)}" text-anchor="middle" fill="var(--um-accent-fg, var(--um-panel))" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.dvCode || 'H')}</text>`,
      `<text x="${r2(badgeX + 8 + badgeW)}" y="${r2(y + 19.5)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12px var(--um-sans, sans-serif)">${esc(fit(elName(n), 12, w - 58))}</text>`,
    ];
    P.rows.forEach((r, idx) => {
      const ry = y + P.head + 4 + idx * P.rl + 11.5;
      if (r.mark) {
        const mc = r.hk || r.pk ? 'var(--um-cyan)' : 'var(--um-amber)';
        parts.push(`<text x="${r2(x + 12)}" y="${r2(ry)}" fill="${mc}" style="font:700 8.5px var(--um-mono, monospace)">${esc(r.mark)}</text>`);
      }
      parts.push(`<text x="${r2(x + 12 + P.lead)}" y="${r2(ry)}" class="c-row" fill="var(--um-text)" style="font:500 10.5px var(--um-mono, monospace)">${esc(fit(r.name, 10.5, Math.max(24, w - 24 - P.lead - (P.tw ? P.tw + 10 : 0))))}</text>`);
      if (r.dtype) parts.push(`<text x="${r2(x + w - 12)}" y="${r2(ry)}" text-anchor="end" fill="var(--um-muted)" style="font:400 9.5px var(--um-mono, monospace)">${esc(fit(r.dtype, 9.5, 84))}</text>`);
    });
    return `<g class="node dt-p4-vault" data-id="${esc(n.id)}" data-shape="dt-p4-vault" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['dt-p4-vault'].ports = (n, side, k = 1) => portsOn(SHAPE['dt-p4-vault'], n, side, k);

function dtP4VaultGeo({ model, view, pos, memo }) {
  const I = dtIdx(model), shown = [...new Set(DT_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), m = DT_P4_VAULT_TOK[n.type] || DT_P4_VAULT_TOK['dv.Hub'];
    const ms = DT_P4_VAL_MEMBERS(n);
    const d = {
      id, label: elName(n), type: n.type || 'dv.Hub', k: 'database', shape: 'dt-p4-vault',
      dvCode: m[0], members: ms,
      strokeVar: `var(${m[2]})`, fillVar: `color-mix(in srgb, var(${m[2]}) 12%, var(--um-panel))`,
      aria: `${dtWord('Hub', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-p4-vault'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Hub Link', e), lbl = DT_HAS(e.label) ? String(e.label).trim() : undefined;
    const isSat = e.type === 'dv.SatelliteOf';
    return {
      id: e.id, _id: e.id, type: e.type || 'dv.HubLink', from: e.from, to: e.to, label: lbl,
      end: isSat ? { from: 'none', to: 'arrow', dashed: true } : { from: 'dt-one', to: 'dt-many' },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 54, rgap: 52, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Hub (H)', 'Core business keys'),
    dtLeg('<polygon points="6,2 22,2 25,5 25,11 22,14 6,14 3,11 3,5" fill="var(--um-orange-f)" stroke="var(--um-orange)" stroke-width="1.4"/>', 'Link (L)', 'Many-to-many key relationships'),
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'Satellite (S)', 'Temporal descriptive attributes'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.vault', {
  title: 'Data Vault 2.0 (Hub / Link / Satellite)',
  pack: 'data',
  untyped: 'Hub',
  untypedLine: 'Hub Link',
  elements: Object.keys(DT_P4_VAULT_TOK).map(type => ({ type, label: kindWord(type) })),
  lines: ['dv.HubLink', 'dv.SatelliteOf', 'dv.StageLoad'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'dv.Hub': [{ key: 'businessKey', label: 'Business Key', kind: 'text' }],
    'dv.Satellite': [{ key: 'temporal', label: 'Temporal Key', kind: 'text' }],
  },
  flowRole: e => (!DT_OBJ(e) ? null : e.type === 'dv.SatelliteOf' ? 'dep' : 'branch'),
  zoneOf: x => (!DT_OBJ(x) ? null : x.type === 'dv.Stage' ? 'first' : x.type === 'dv.Satellite' ? 'under' : null),
  layout: dtP4VaultGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const connected = new Set();
    I.edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) { connected.add(e.from); connected.add(e.to); } });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if (n.type === 'dv.Hub') {
        const ms = DT_P4_VAL_MEMBERS(n);
        if (!DT_HAS(DT_P(n).businessKey) && !ms.some(m => DT_P(m).hashKey || DT_P(m).primaryKey || /_hk$|_bk$/i.test(elName(m)))) {
          out.push({ level: 'warning', rule: 'dv-hub-bk', path: `nodes[${i}]`, ids: [n.id], message: `dv-hub-bk: Hub "${elName(n)}" declares no business key or hash key` });
        }
      }
      if (n.type === 'dv.Satellite' && !connected.has(n.id)) {
        out.push({ level: 'warning', rule: 'dv-sat-parent', path: `nodes[${i}]`, ids: [n.id], message: `dv-sat-parent: Satellite "${elName(n)}" is not attached to a Hub or Link` });
      }
    });
    return out;
  },
  rules: DT_P4_VAULT_RULES,
  word: dtWordHook('Hub'),
  rows: dtP4RowsHook(['businessKey', 'temporal']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Data Vault 2.0 ensemble of ${dtPlural(ids.length, 'table')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Hub', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return dtM_enter(svg, opts, 440); },
    interact: dtM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = dtM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset) { dtM_sty(el, 'opacity', '1'); return; }
        const start = n && n.type === 'dv.Hub' ? 0 : n && n.type === 'dv.Link' ? 0.25 : 0.45;
        const f = dtM_clamp01((u - start) / 0.35);
        dtM_sty(el, 'opacity', String(r2(0.24 + 0.76 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : dtM_clamp01((u - p * 0.5) / 0.35);
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const I = dtIdx(model);
      const v = DT_P4_VIEW(model, viewId) || DT_ARR(model && model.views)[0];
      const nodes = DT_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const hubs = nodes.filter(n => n.type === 'dv.Hub').map(n => n.id);
      const links = nodes.filter(n => n.type === 'dv.Link' || n.type === 'dv.Bridge').map(n => n.id);
      const sats = nodes.filter(n => n.type === 'dv.Satellite' || n.type === 'dv.PointInTime').map(n => n.id);
      const steps = [
        hubs.length ? { focus: hubs, title: 'Business Key Hubs', caption: `${dtPlural(hubs.length, 'hub')} anchoring immutable business keys.` } : null,
        links.length ? { focus: links, title: 'Transactional Links', caption: `${dtPlural(links.length, 'link')} capturing grain intersections.` } : null,
        sats.length ? { focus: sats, title: 'Temporal Satellites', caption: `${dtPlural(sats.length, 'satellite')} tracking descriptive history.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'dv'}-ensemble`, title: `${labelOr(v && v.title, 'Data Vault')} — Ensemble`, steps } : null;
    },
  },
  edits: dtP4Edits('dv.Hub', 'dv.HubLink'),
});

/* ============================================================================
   21. data.query-plan — SQL Physical Query Execution Plan
   ============================================================================ */
const DT_P4_QP_TOK = {
  'qp.SeqScan': ['SEQ SCAN', '--um-rose'],
  'qp.IndexScan': ['INDEX SCAN', '--um-green'],
  'qp.HashJoin': ['HASH JOIN', '--um-cyan'],
  'qp.MergeJoin': ['MERGE JOIN', '--um-cyan'],
  'qp.NestedLoop': ['NESTED LOOP', '--um-orange'],
  'qp.Sort': ['SORT', '--um-amber'],
  'qp.Aggregate': ['AGGREGATE', '--um-violet'],
  'qp.Limit': ['LIMIT', '--um-slate'],
  'qp.Exchange': ['EXCHANGE', '--um-fuchsia'],
};
const DT_P4_QP_RULES = {
  'qp-cost-nonneg': 'query plan operator cost and row estimates must be non-negative numbers',
  'qp-root-operator': 'query plan should connect operators into an execution tree',
};
SHAPE['dt-p4-qplan'] = {
  size(n) {
    const sub = DT_HAS(n.sub) ? 14 : 0;
    const topW = textW(n.tag || 'OP', 8.5) + (n.costLabel ? textW(n.costLabel, 8.5) + 18 : 0) + 28;
    const w = Math.ceil(DT_P4_CLAMP(Math.max(164, topW, textW(elName(n), 12) + 34, textW(n.sub || '', 10) + 30), 164, 320));
    return { w, h: 52 + sub + 12 };
  },
  out: boxOut(7),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n;
    const tok = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-cyan) 10%, var(--um-panel))';
    const pct = DT_P4_CLAMP(Number(n.costPct || 0), 0.04, 1);
    const barW = Math.max(8, (w - 24) * pct);
    const tagStr = n.tag || 'OP';
    const tagW = Math.ceil(textW(tagStr, 8.5));
    const costMaxW = Math.max(24, w - 28 - tagW - 8);
    const parts = [
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="7" class="n-mask"/>`,
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="7" class="n-body" fill="${fill}" stroke="${tok}" stroke-width="${n.isHot ? '2' : '1.4'}"/>`,
      `<text x="${r2(x + 12)}" y="${r2(y + 15)}" class="c-st" fill="${tok}" style="font:700 8.5px var(--um-mono, monospace)">${esc(tagStr)}</text>`,
      `<text x="${r2(x + w - 12)}" y="${r2(y + 15)}" text-anchor="end" fill="var(--um-muted)" style="font:600 8.5px var(--um-mono, monospace)">${esc(n.costLabel ? fit(n.costLabel, 8.5, costMaxW) : '')}</text>`,
      `<text x="${r2(x + 12)}" y="${r2(y + 32)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12px var(--um-sans, sans-serif)">${esc(fit(elName(n), 12, w - 24))}</text>`,
    ];
    if (DT_HAS(n.sub)) {
      parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 46)}" class="c-sub" fill="var(--um-muted)" style="font:400 10px var(--um-mono, monospace)">${esc(fit(n.sub, 10, w - 24))}</text>`);
    }
    const barY = y + h - 11;
    parts.push(`<rect x="${r2(x + 12)}" y="${r2(barY)}" width="${r2(w - 24)}" height="4.5" rx="2.25" fill="var(--um-border)"/>`);
    parts.push(`<rect x="${r2(x + 12)}" y="${r2(barY)}" width="${r2(barW)}" height="4.5" rx="2.25" fill="${tok}" class="n-accent"/>`);
    return `<g class="node dt-p4-qplan${n.isHot ? ' dt-p4-hot' : ''}" data-id="${esc(n.id)}" data-shape="dt-p4-qplan" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['dt-p4-qplan'].ports = (n, side, k = 1) => portsOn(SHAPE['dt-p4-qplan'], n, side, k);

function dtP4QpGeo({ model, view, pos, memo }) {
  const I = dtIdx(model), shown = [...new Set(DT_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const costs = shown.map(id => Math.max(0, Number(DT_P(I.at.get(id)).cost) || 0));
  const maxCost = Math.max(1, maxOf(costs, 1));
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = DT_P(n), m = DT_P4_QP_TOK[n.type] || DT_P4_QP_TOK['qp.SeqScan'];
    const cost = Math.max(0, Number(p.cost) || 0);
    const pct = cost / maxCost;
    const rowsTxt = p.rows != null ? `${p.rows} rows` : '';
    const costTxt = p.cost != null ? `cost=${p.cost}` : '';
    const d = {
      id, label: elName(n), type: n.type || 'qp.SeqScan', k: 'backend', shape: 'dt-p4-qplan',
      tag: m[0], costPct: pct, isHot: pct >= 0.75 && cost > 0,
      costLabel: [rowsTxt, costTxt].filter(Boolean).join(' · '),
      sub: [p.relation, p.filter].filter(DT_HAS).join(' · '),
      strokeVar: `var(${m[1]})`, fillVar: `color-mix(in srgb, var(${m[1]}) 11%, var(--um-panel))`,
      aria: `${dtWord('Seq Scan', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-p4-qplan'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Tuple Flow', e), ep = DT_P(e);
    const lbl = DT_HAS(e.label) ? String(e.label).trim() : (ep.rows != null ? `${ep.rows} rows` : undefined);
    return {
      id: e.id, _id: e.id, type: e.type || 'qp.TupleFlow', from: e.from, to: e.to, label: lbl,
      end: { from: 'none', to: 'arrow', ...(e.type === 'qp.Broadcast' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 50, rgap: 50, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/><rect x="6" y="10" width="16" height="2.5" fill="var(--um-rose)"/>', 'Costly Scan', 'Operator with proportional cost bar'),
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Join / Aggregate', 'Relational execution operator'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.query-plan', {
  title: 'SQL physical query execution plan',
  pack: 'data',
  untyped: 'Seq Scan',
  untypedLine: 'Tuple Flow',
  elements: Object.keys(DT_P4_QP_TOK).map(type => ({ type, label: kindWord(type) })),
  lines: ['qp.TupleFlow', 'qp.Broadcast'].map(type => ({ type, label: kindWord(type) })),
  props: Object.fromEntries(Object.keys(DT_P4_QP_TOK).map(t => [t, [
    { key: 'cost', label: 'Cost', kind: 'number' },
    { key: 'rows', label: 'Est Rows', kind: 'number' },
    { key: 'relation', label: 'Relation', kind: 'text' },
    { key: 'filter', label: 'Predicate', kind: 'text' },
  ]])),
  layout: dtP4QpGeo,
  validate(model, view) {
    const out = [], shown = new Set(DT_ARR(view && view.nodeIds));
    const connected = new Set();
    dtIdx(model).edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) { connected.add(e.from); connected.add(e.to); } });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = DT_P(n);
      if ((p.cost != null && (!Number.isFinite(Number(p.cost)) || Number(p.cost) < 0)) || (p.rows != null && (!Number.isFinite(Number(p.rows)) || Number(p.rows) < 0))) {
        out.push({ level: 'error', rule: 'qp-cost-nonneg', path: `nodes[${i}].props`, ids: [n.id], message: `qp-cost-nonneg: operator "${elName(n)}" has invalid negative or NaN cost/rows` });
      }
    });
    if (shown.size > 1 && !connected.size) {
      out.push({ level: 'warning', rule: 'qp-root-operator', path: 'edges', ids: [...shown], message: 'qp-root-operator: query plan operators have no tuple flow connections' });
    }
    return out;
  },
  rules: DT_P4_QP_RULES,
  word: dtWordHook('Seq Scan'),
  rows: dtRowsHook(['cost', 'rows', 'relation', 'filter']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a physical query execution plan of ${dtPlural(ids.length, 'operator')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Seq Scan', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    controls: ['trace'],
    enter(svg, _geo, opts) { return dtM_enter(svg, opts, 440); },
    interact: dtM_focusInteract,
    simulate(svg, geo, opts) {
      if (!svg) return;
      const on = opts === true || (DT_OBJ(opts) && opts.active === true && opts.mode !== 'off');
      const hotIds = new Set(((geo && geo.nodes) || []).filter(n => n.isHot).map(n => n.id));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const hit = hotIds.has(el.getAttribute('data-id'));
        el.classList.toggle('um-wave', on && (hit || !hotIds.size));
      });
      svg.querySelectorAll('.edge-g').forEach(el => el.classList.toggle('um-trace-hot', on));
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = dtM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : dtM_clamp01((u - p * 0.55) / 0.3);
        el.classList.remove('um-wave');
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.24 + 0.76 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : dtM_clamp01((u - p * 0.5) / 0.3);
        el.classList.remove('um-trace-hot');
        dtM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
      dtM_scrubPackets(svg, geo, u);
    },
    story(model, viewId) {
      const I = dtIdx(model);
      const v = DT_P4_VIEW(model, viewId) || DT_ARR(model && model.views)[0];
      const nodes = DT_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const scans = nodes.filter(n => n.type === 'qp.SeqScan' || n.type === 'qp.IndexScan').map(n => n.id);
      const joins = nodes.filter(n => n.type === 'qp.HashJoin' || n.type === 'qp.MergeJoin' || n.type === 'qp.NestedLoop').map(n => n.id);
      const root = nodes.filter(n => n.type === 'qp.Sort' || n.type === 'qp.Aggregate' || n.type === 'qp.Limit').map(n => n.id);
      const steps = [
        scans.length ? { focus: scans, title: 'Leaf Table & Index Scans', caption: `${dtPlural(scans.length, 'scan operator')} reading tuples from storage.` } : null,
        joins.length ? { focus: joins, title: 'Join Operators', caption: `${dtPlural(joins.length, 'join operator')} combining tuple streams.` } : null,
        root.length ? { focus: root, title: 'Sort, Aggregate & Limit', caption: `${dtPlural(root.length, 'root operator')} producing final query output.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'qp'}-plan`, title: `${labelOr(v && v.title, 'Query Plan')} — Execution`, steps } : null;
    },
  },
  edits: dtP4Edits('qp.SeqScan', 'qp.TupleFlow'),
});

export { DT_MED_TIER, DT_DP_TOK, DT_EM_BANDS, DT_ES_TOK, DT_P4_DIM_TOK, DT_P4_LIN_TOK, DT_P4_ONTO_TOK, DT_P4_CHEN_TOK, DT_P4_VAULT_TOK, DT_P4_QP_TOK };
