import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { ENDS, brLines, PRIMITIVES, drawPackGlyph } from '../typed/draw.js';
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
const dtPlural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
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
  return { ...geo, nodes, byId, families, edges, bounds };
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
    const leftPad = isDiamond ? x + w / 2 : DT_CARD.padX + (n.prim === 'hex' || n.prim === 'chevron' ? 12 : n.prim === 'stadium' ? 6 : 0);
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
      const tagX = n.stickySquare ? x + 12 : leftPad;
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
      const tx = isDiamond ? x + w / 2 : n.stickySquare ? x + 12 : leftPad;
      const anchor = isDiamond ? ' text-anchor="middle"' : '';
      parts.push(`<text x="${r2(tx)}" y="${r2(ty + 11.5)}"${anchor} class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${n.stickySquare ? 11.5 : DT_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, n.stickySquare ? 11.5 : DT_CARD.px, max - (!isDiamond && !P.tag && !P.badge && n.glyph ? 14 : 0)))}</text>`);
      ty += n.stickySquare ? 14 : DT_CARD.lh;
    });
    if (P.sub) {
      const sx = isDiamond ? x + w / 2 : n.stickySquare ? x + 12 : leftPad;
      parts.push(`<text x="${r2(sx)}" y="${r2(ty + 10.5)}"${isDiamond ? ' text-anchor="middle"' : ''} class="c-sub" fill="var(--um-muted)" style="font:400 ${DT_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, DT_CARD.sub, max))}</text>`);
    }
    if (n.refineBars) {
      const by = y + h - 13;
      for (let b = 0; b < n.refineBars; b++) {
        parts.push(`<rect x="${r2(leftPad + b * 14)}" y="${r2(by)}" width="10" height="3.5" rx="1.75" fill="${accent}" class="n-accent"/>`);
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
      return [{ op: 'add', element: { id, type, label: DT_HAS(label) ? label : kindWord(type), ...(DT_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: view.id }];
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
  const maxX = Math.max(400, ...nodes.map(n => n.x + n.w)) + 24;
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
      const maxCol = Math.max(1, ...nodes.map(n => n.col || 0));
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
      const minX = Math.min(0, ...nodes.map(n => n.x || 0));
      const spanX = Math.max(1, ...nodes.map(n => (n.x || 0) - minX));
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

export { DT_MED_TIER, DT_DP_TOK, DT_EM_BANDS, DT_ES_TOK };
