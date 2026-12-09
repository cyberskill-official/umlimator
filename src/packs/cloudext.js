import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { brLines, PRIMITIVES, drawPackGlyph } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Extended Cloud & Facility Pack (umlimator/cloudext) ----------
   Registers 6 cloud & datacenter facility diagram types:
   - cloud.oci         Oracle Cloud Infrastructure (OCI) Tenancy/Compartment/VCN
   - cloud.cloudflare  Cloudflare Edge POP, Zero-Trust, Workers, R2/DO/D1 & Tunnel
   - cloud.alibaba     Alibaba Cloud Region/VPC/vSwitch/SLB/ECS/ACK/PolarDB
   - cloud.cncf        CNCF Cloud-Native Landscape Stack
   - cloud.hybrid      Hybrid & Multi-Cloud Interconnect & BGP/DNS Failover
   - infra.floorplan   Architectural Data Center Floorplan (Walls, Doors, Aisles, CRAC/PDU)
   Zero literal colors: all styling uses CSS custom properties (var(--um-*)). */

const CLX_PACK = 'cloudext';
const CLX_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const CLX_ARR = x => (Array.isArray(x) ? x : []);
const CLX_HAS = x => x != null && String(x).trim() !== '';
const CLX_P = x => (CLX_OBJ(x && x.props) ? x.props : {});
const CLX_plural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
const CLX_view = (model, view) => (CLX_OBJ(view) ? view : CLX_ARR(model && model.views).find(v => CLX_OBJ(v) && v.id === view)) || null;
const CLX_idx = model => {
  const at = new Map(), edges = [];
  CLX_ARR(model && model.nodes).forEach(n => { if (CLX_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  CLX_ARR(model && model.edges).forEach(e => { if (CLX_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const CLX_edgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const CLX_word = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const CLX_lineWord = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const CLX_wordHook = untyped => (model, id) => {
  const n = CLX_idx(model).at.get(id);
  return n ? CLX_word(untyped, n) : null;
};
const CLX_rowsHook = keys => (model, _view, id) => {
  const n = CLX_idx(model).at.get(id);
  if (!n) return null;
  const p = CLX_P(n);
  const rows = keys.filter(k => Object.hasOwn(p, k) && CLX_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return rows.length ? rows : null;
};
const CLX_textHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...CLX_idx(model).edges];
  const e = edges.find(x => CLX_OBJ(x) && (x.id === id || x._id === id));
  return e && CLX_HAS(e.label) ? String(e.label) : null;
};
const CLX_freeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'clx').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'clx';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const CLX_gridVal = (model, view) => (view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0);
const CLX_snap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function CLX_snapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: CLX_snap(n.x, g), y: CLX_snap(n.y, g), w: Math.max(g, CLX_snap(n.w, g)), h: Math.max(g, CLX_snap(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = CLX_ARR(geo.families).map(f => ({ ...f, x: CLX_snap(f.x, g), y: CLX_snap(f.y, g), w: Math.max(g, CLX_snap(f.w, g)), h: Math.max(g, CLX_snap(f.h, g)) }));
  const edges = CLX_ARR(geo.edges).map(e => ({
    ...e,
    s: Object.hasOwn(byId, e.from) ? byId[e.from] : e.s,
    t: Object.hasOwn(byId, e.to) ? byId[e.to] : e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [CLX_snap(x, g), CLX_snap(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: CLX_snap(e.lbl.x, g), y: CLX_snap(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: CLX_snap(geo.bounds.x, g), y: CLX_snap(geo.bounds.y, g), w: Math.max(g, CLX_snap(geo.bounds.w, g)), h: Math.max(g, CLX_snap(geo.bounds.h, g)) };
  return { ...geo, nodes, byId, families, edges, bounds };
}
const CLX_leg = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const CLX_wrap = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

/* ---- Motion Helpers ---- */
const CLX_mClamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const CLX_mSty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const CLX_mWaapi = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function CLX_mAlong(pts, u) {
  if (!pts || !pts.length) return null;
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
    segs.push(l); total += l;
  }
  if (!total) return pts[0];
  let d = CLX_mClamp01(u) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = segs[i] > 0 ? d / segs[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    }
    d -= segs[i];
  }
  return pts[pts.length - 1];
}
function CLX_mScrubPackets(svg, geo, t) {
  const edges = (geo && geo.edges) || [];
  const edgeByIdx = new Map(edges.map((e, i) => [String(i), e]));
  const reset = t >= 0.999 || t <= 0.001;
  svg.querySelectorAll('.flow-packets .tour-packet').forEach((pkt, pi) => {
    const idx = pkt.getAttribute('data-i');
    const e = idx != null ? edgeByIdx.get(idx) : edges[pi];
    const pts = e && (e.pts || (e.p1 && e.p2 ? [e.p1, e.p2] : null));
    if (reset || !pts) {
      CLX_mSty(pkt, 'opacity', '');
      pkt.removeAttribute('transform');
      return;
    }
    const phase = CLX_mClamp01((t * 1.4 - (pi % 4) * 0.08) % 1);
    const pt = CLX_mAlong(pts, phase);
    if (pt) {
      pkt.setAttribute('transform', `translate(${r2(pt[0])} ${r2(pt[1])})`);
      CLX_mSty(pkt, 'opacity', String(r2(Math.sin(phase * Math.PI) * 0.9 + 0.1)));
    }
  });
}
function CLX_mFlowEnter(svg, opts, duration = 450) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.family').forEach((el, i) => {
    const a = CLX_mWaapi(el, [{ opacity: 0 }, { opacity: 1 }], { duration: Math.round(duration * 0.8), delay: i * 35, fill: 'backwards' });
    if (a) anims.push(a);
  });
  svg.querySelectorAll('.node').forEach((el, i) => {
    const a = CLX_mWaapi(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 28, 360), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function CLX_mFlowScrub(svg, geo, t) {
  if (!svg) return;
  const u = CLX_mClamp01(t), reset = u >= 0.999;
  const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
  const nOrder = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
  svg.querySelectorAll('.family').forEach((el, i) => {
    const f = reset ? 1 : CLX_mClamp01((u - i * 0.06) / 0.4);
    CLX_mSty(el, 'opacity', String(r2(reset ? 1 : 0.4 + 0.6 * f)));
  });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    const p = nOrder.has(id) ? nOrder.get(id) : 0;
    const f = reset ? 1 : CLX_mClamp01((u - p * 0.48) / 0.34);
    el.classList.toggle('um-wave', !reset && u >= p * 0.48 && u <= p * 0.48 + 0.25);
    CLX_mSty(el, 'opacity', String(r2(reset ? 1 : 0.28 + 0.72 * f)));
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const p = i / Math.max(1, edges.length);
    const f = reset ? 1 : CLX_mClamp01((u - p * 0.5) / 0.34);
    CLX_mSty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
  });
  CLX_mScrubPackets(svg, geo, u);
}
function CLX_mTopoScrub(svg, geo, t) {
  if (!svg) return;
  const u = CLX_mClamp01(t), reset = u >= 0.999;
  const nodes = (geo && geo.nodes) || [];
  svg.querySelectorAll('.family').forEach((el, i) => {
    const f = reset ? 1 : CLX_mClamp01((u - i * 0.08) / 0.38);
    el.classList.toggle('um-wave', !reset && u >= i * 0.08 && u <= i * 0.08 + 0.28);
    CLX_mSty(el, 'opacity', String(r2(reset ? 1 : 0.35 + 0.65 * f)));
  });
  svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
    const p = i / Math.max(1, nodes.length);
    const f = reset ? 1 : CLX_mClamp01((u - p * 0.45) / 0.35);
    el.classList.toggle('um-wave', !reset && u >= p * 0.45 && u <= p * 0.45 + 0.24);
    CLX_mSty(el, 'opacity', String(r2(reset ? 1 : 0.3 + 0.7 * f)));
  });
  svg.querySelectorAll('.edge-g').forEach((el, i, arr) => {
    const p = i / Math.max(1, arr.length);
    const f = reset ? 1 : CLX_mClamp01((u - 0.15 - p * 0.45) / 0.32);
    CLX_mSty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
  });
  CLX_mScrubPackets(svg, geo, u);
}
function CLX_mFocusInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g,.family').forEach(el => {
      el.classList.remove('um-wave');
      CLX_mSty(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    CLX_mSty(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    CLX_mSty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}

/* ---- Shared 3-Tier Primitives & Card Shape ---- */
const CLX_PRIMS = Object.freeze(Object.assign(Object.create(null), {
  actor: PRIMITIVES.actorSilh(),
  shield: PRIMITIVES.shield({ apex: 15 }),
  hex: PRIMITIVES.elongatedHex({ point: 14 }),
  win: PRIMITIVES.wireframeWin({ barH: 15 }),
  cylinder: PRIMITIVES.cylinder({ ryRatio: 0.14 }),
  doc: PRIMITIVES.foldedDoc({ fold: 12 }),
  chamfer: PRIMITIVES.chamferRect({ ch: 10, corners: 'all' }),
  octagon: PRIMITIVES.bevelOctagon({ ch: 11 }),
  stadium: PRIMITIVES.stadium(),
  dwall: PRIMITIVES.doubleWall({ side: 5 }),
}));
const CLX_primOf = n => (n && n.prim && Object.hasOwn(CLX_PRIMS, n.prim) ? CLX_PRIMS[n.prim] : null);

const CLX_CARD = { px: 12, lh: 15, sub: 10, slh: 13, padX: 14, padY: 9, minW: 144, maxW: 256 };
function CLX_cardParts(n) {
  const extraX = (n.prim === 'hex' || n.prim === 'octagon' ? 20 : n.prim === 'stadium' ? 14 : n.prim === 'dwall' ? 8 : 0) + (n.glyph ? 16 : 0);
  const padTop = n.prim === 'win' ? 18 : n.prim === 'cylinder' ? 13 : n.prim === 'actor' ? 16 : n.prim === 'dwall' ? 11 : CLX_CARD.padY;
  const padBot = n.prim === 'cylinder' ? 12 : n.prim === 'shield' ? 14 : n.prim === 'dwall' ? 11 : CLX_CARD.padY;
  const max = CLX_CARD.maxW - 2 * CLX_CARD.padX - extraX;
  const ls = CLX_wrap(elName(n), CLX_CARD.px, Math.max(60, max), 2);
  const tag = CLX_HAS(n.tag) ? fit(String(n.tag), CLX_CARD.sub, Math.max(40, max)) : '';
  const sub = CLX_HAS(n.sub) ? fit(String(n.sub), CLX_CARD.sub, Math.max(40, max)) : '';
  const badge = CLX_HAS(n.badge) ? String(n.badge) : '';
  const bw = badge ? Math.ceil(textW(badge, 9) + 12) : 0;
  const tw = Math.max(widest(ls, l => textW(l, CLX_CARD.px)), tag ? textW(tag, CLX_CARD.sub) + (bw ? bw + 6 : 0) : bw, sub ? textW(sub, CLX_CARD.sub) : 0);
  const w = Math.ceil(Math.min(CLX_CARD.maxW + extraX, Math.max(CLX_CARD.minW, tw + 2 * CLX_CARD.padX + extraX)));
  const h = Math.ceil(padTop + padBot + (tag || badge ? CLX_CARD.slh + 2 : 0) + ls.length * CLX_CARD.lh + (sub ? CLX_CARD.slh + 2 : 0));
  return { ls, tag, sub, badge, bw, w, h, padTop, padBot, P0: CLX_primOf(n) };
}
const CLX_cardOut = (n, d = 0) => (CLX_primOf(n) ? CLX_primOf(n).out(n, d) : boxOut(8)(n, d));
const CLX_cardFace = n => (CLX_primOf(n) ? CLX_primOf(n).face(n) : [n.y, n.y + n.h]);
const CLX_cardInset = (n, s, t) => (CLX_primOf(n) ? CLX_primOf(n).inset(n, s, t) : SHAPE.box.inset(n, s, t));

SHAPE['clx-card'] = {
  size: n => { const p = CLX_cardParts(n); return { w: p.w, h: p.h }; },
  out: (n, d = 0) => CLX_cardOut(n, d),
  face: n => CLX_cardFace(n),
  inset: (n, s, t) => CLX_cardInset(n, s, t),
  draw(n) {
    const P = CLX_cardParts(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-border-2)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const dash = n.dashed ? ' stroke-dasharray="5 3"' : '';
    const out = CLX_cardOut(n, 0);
    const leftPad = CLX_CARD.padX + (n.prim === 'hex' ? 12 : n.prim === 'octagon' ? 8 : n.prim === 'stadium' ? 6 : n.prim === 'dwall' ? 5 : 0);
    const rightPad = CLX_CARD.padX + (n.prim === 'hex' ? 12 : n.prim === 'octagon' ? 8 : n.prim === 'stadium' ? 6 : n.prim === 'dwall' ? 5 : 0);
    const max = Math.max(40, w - leftPad - rightPad);
    let ty = y + P.padTop;
    const parts = [];
    parts.push(`<path d="${out}" class="n-mask"/>`);
    parts.push(`<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${dash}/>`);
    if (P.P0 && P.P0.det) parts.push(P.P0.det(n, stroke, fill));
    if (n.glyph) {
      const gx = x + w - rightPad - 10;
      const gy = y + (n.prim === 'win' ? 18 : n.prim === 'cylinder' ? 12 : 7);
      parts.push(`<g class="n-glyph">${drawPackGlyph(n.glyph, gx, gy, 13, { color: accent, className: n.accentGlyph ? 'n-accent' : '' })}</g>`);
    }
    if (!P.P0?.det && !n.accentGlyph && !n.badgeAccent) {
      parts.push(`<rect x="${r2(x + (n.prim === 'hex' ? 10 : 2))}" y="${r2(y + 6)}" width="3" height="${r2(Math.max(8, h - 12))}" rx="1.5" fill="${accent}" class="n-accent"/>`);
    }
    if (P.tag || P.badge) {
      const tagMax = max - (P.bw ? P.bw + 6 : 0) - (n.glyph ? 15 : 0);
      if (P.tag) parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 9.5)}" class="c-st" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(fit(P.tag, 9.5, Math.max(24, tagMax)))}</text>`);
      if (P.badge) {
        const bx = x + w - rightPad - P.bw - (n.glyph ? 15 : 0);
        parts.push(`<rect x="${r2(bx)}" y="${r2(ty - 1)}" width="${P.bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${accent}" stroke-width="1"${n.badgeAccent ? ' class="n-accent"' : ''}/>`);
        parts.push(`<text x="${r2(bx + P.bw / 2)}" y="${r2(ty + 8.5)}" text-anchor="middle" class="badge-tx" fill="${accent}" style="font:700 8.5px var(--um-mono, monospace)">${esc(P.badge)}</text>`);
      }
      ty += CLX_CARD.slh + 2;
    }
    P.ls.forEach((l, i) => {
      parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 11.5)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${CLX_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, CLX_CARD.px, max - (!P.tag && !P.badge && n.glyph ? 15 : 0)))}</text>`);
      ty += CLX_CARD.lh;
    });
    if (P.sub) parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 10.5)}" class="c-sub" fill="var(--um-muted)" style="font:400 ${CLX_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, CLX_CARD.sub, max))}</text>`);
    return `<g class="node clx-card" data-id="${esc(n.id)}" data-shape="clx-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['clx-card'].ports = (n, side, k = 1) => portsOn(SHAPE['clx-card'], n, side, k);

SHAPE['clx-boundary'] = {
  titleLh: 16,
  frame: f => {
    const stroke = f.strokeVar || 'var(--um-cyan)';
    const boxPath = f.wavy
      ? `<path class="family-box" d="${PRIMITIVES.wavyBoundary({ amp: 3 }).out(f, 0)}" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.28' : '0'}" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="${f.dashed !== false ? '7 4' : 'none'}"/>`
      : `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="8" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.28' : '0'}" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="${f.dashed !== false ? '7 4' : 'none'}"/>`;
    const innerWall = f.doubleWall
      ? `<rect x="${r2(f.x + 5)}" y="${r2(f.y + 5)}" width="${r2(Math.max(4, f.w - 10))}" height="${r2(Math.max(4, f.h - 10))}" rx="4" fill="none" stroke="${stroke}" stroke-width="1" opacity="0.65"/>`
      : '';
    const gSvg = f.glyph ? drawPackGlyph(f.glyph, f.x + f.w - 22, f.y + 7, 13, { color: stroke }) : '';
    return boxPath + innerWall + gSvg
      + brLines(labelOr(f.title, elName(f))).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="${f.titleVar || 'var(--um-text)'}" style="font:600 11.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11.5, Math.max(24, f.w - 38)))}</text>`).join('');
  },
};

function CLX_buildBoxes(model, view, boxTypes, boxShape = 'clx-boundary', extra = _n => ({})) {
  const I = CLX_idx(model), shown = [...new Set(CLX_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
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

function CLX_edits(defaultNode, defaultLine) {
  return {
    add(model, view, entry, label, at) {
      const V = CLX_view(model, view);
      if (!V) return null;
      const type = (entry && entry.type) || defaultNode;
      const id = CLX_freeId(model, type.split('.').pop());
      const sel = CLX_ARR(at && at.sel).find(Boolean);
      const I = CLX_idx(model);
      const parent = sel && I.at.has(sel) ? sel : undefined;
      return [{ op: 'add', element: { id, type, label: CLX_HAS(label) ? label : kindWord(type), ...(CLX_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      if (from === to) return null;
      const V = CLX_view(model, view);
      const I = CLX_idx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must exist' };
      const type = (line && line.type) || defaultLine;
      return [{ op: 'add', element: { id: CLX_freeId(model, `${from}-${to}`), type, from, to, ...(line && CLX_HAS(line.label) ? { label: line.label } : {}) }, ...(V ? { view: V.id } : {}) }];
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    remove(model, view, ids, fromModel) {
      const V = CLX_view(model, view);
      const raw = CLX_ARR(ids).filter(Boolean);
      if (!V || !raw.length) return null;
      if (fromModel) return raw.map(id => ({ op: 'delete', id }));
      const edgeIds = Array.isArray(V.edges) ? null : new Set(CLX_ARR(model && model.edges).map(e => e && e.id));
      const list = edgeIds ? raw.filter(id => !edgeIds.has(id)) : raw;
      return list.length ? list.map(id => ({ op: 'hide', id, view: V.id })) : null;
    },
    moveTo(model, view, id, at) {
      const V = CLX_view(model, view);
      if (!V || !CLX_OBJ(at)) return null;
      const cur = V.layout && Object.hasOwn(V.layout, id) && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0];
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]] : Array.isArray(at.pt) ? [Math.round(at.pt[0] / 80), Math.round(at.pt[1] / 60)] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

function CLX_edgesFor(model, view, I, shownSet, defaultLine, lineStyles) {
  return CLX_edgeList(model, view, I)
    .filter(e => CLX_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const lw = CLX_lineWord(defaultLine, e);
      const p = CLX_P(e);
      const extra = p.protocol || p.bandwidth || p.sla || p.port || '';
      const lbl = [CLX_HAS(e.label) ? e.label : '', CLX_HAS(extra) ? String(extra) : ''].filter(CLX_HAS).join(' ') || undefined;
      const st = lineStyles(e);
      return {
        id: e.id, _id: e.id, type: e.type || defaultLine, from: e.from, to: e.to,
        label: lbl, ...st, cut: 240,
        aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
}

/* ============================================================================
   1. cloud.oci — Oracle Cloud Infrastructure (OCI)
   ============================================================================ */
const CLX_OCI_BOXES = new Set(['oci.Tenancy', 'oci.Compartment', 'oci.VCN', 'oci.Subnet']);
const CLX_OCI_CIDR = /^\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}$/;
const CLX_OCI_RULES = {
  'oci-cidr': 'VCNs and Subnets should specify a valid IPv4 CIDR block',
  'oci-compartment': 'OCI workloads should belong inside a Compartment, VCN, or Subnet when containers exist',
};
const CLX_OCI_NOTA = Object.freeze(Object.assign(Object.create(null), {
  'oci.DRG': { prim: 'hex', glyph: 'router', accentGlyph: true },
  'oci.LoadBalancer': { prim: 'win', glyph: 'lb', accentGlyph: true },
  'oci.OKE': { prim: 'hex', glyph: 'pod', accentGlyph: true },
  'oci.AutonomousDB': { prim: 'cylinder', glyph: 'cloud.oci', accentGlyph: true },
  'oci.Compute': { prim: 'chamfer', glyph: 'cloud.oci' },
  'oci.ObjectStorage': { prim: 'cylinder', glyph: 'bronze' },
  'oci.Gateway': { prim: 'stadium', glyph: 'ingress', accentGlyph: true },
  'oci.Service': { prim: 'octagon', glyph: 'cloud.oci' },
}));

function CLX_ociGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = CLX_buildBoxes(model, view, CLX_OCI_BOXES, 'clx-boundary', n => {
    const p = CLX_P(n), tier = String(p.tier || '').toLowerCase();
    const tok = n.type === 'oci.Tenancy' ? '--um-border-2' : n.type === 'oci.Compartment' ? '--um-orange' : tier === 'public' ? '--um-green' : tier === 'db' ? '--um-violet' : '--um-cyan';
    return {
      title: `${elName(n)}${p.cidr ? ` (${p.cidr})` : ''}${tier ? ` [${tier}]` : ''}`,
      glyph: 'cloud.oci',
      strokeVar: `var(${tok})`,
      fillVar: `color-mix(in srgb, var(${tok}) 5%, var(--um-panel))`,
      dashed: n.type !== 'oci.Tenancy',
    };
  });
  const shownSet = new Set(shown), P = id => (CLX_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = CLX_P(n);
    const nota = (n.type && Object.hasOwn(CLX_OCI_NOTA, n.type) ? CLX_OCI_NOTA[n.type] : null) || { prim: 'chamfer', glyph: 'cloud.oci' };
    const tok = n.type === 'oci.AutonomousDB' || n.type === 'oci.ObjectStorage' ? '--um-violet' : n.type === 'oci.LoadBalancer' || n.type === 'oci.Gateway' ? '--um-green' : n.type === 'oci.DRG' ? '--um-amber' : '--um-orange';
    const badge = CLX_HAS(p.tier) ? String(p.tier).toUpperCase() : CLX_HAS(p.ad) ? String(p.ad) : CLX_HAS(p.shape) ? String(p.shape) : '';
    const d = {
      id, label: elName(n), type: n.type || 'oci.Service', k: 'cloud', shape: 'clx-card',
      prim: nota.prim, glyph: nota.glyph, accentGlyph: !!nota.accentGlyph, badgeAccent: Boolean(badge),
      tag: CLX_word('Service', n).toUpperCase(), badge, sub: [p.region, p.cidr, p.workload].filter(CLX_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${CLX_word('Service', n)} ${elName(n)}${p.region ? ` (${p.region})` : ''}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['clx-card'].size(d) };
  });
  const edges = CLX_edgesFor(model, view, I, shownSet, 'Routes To', e => ({
    style: e.type === 'oci.Peering' ? 'dashed' : undefined,
    end: { from: e.type === 'oci.Peering' ? 'open' : 'none', to: 'arrow', ...(e.type === 'oci.Peering' ? { dashed: true } : {}) },
  }));
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    CLX_leg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-orange-f)" stroke="var(--um-orange)" stroke-width="1.4" stroke-dasharray="3 2"/>', 'Compartment / VCN', 'OCI tenancy & network zone'),
    CLX_leg('<path d="M6 2H22L26 8L22 14H6L2 8Z" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'DRG / OKE', 'OCI routing & Kubernetes'),
    CLX_leg('<ellipse cx="14" cy="4.5" rx="9" ry="2.5" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.4"/><path d="M5 4.5V12A9 2.5 0 0 0 23 12V4.5" fill="none" stroke="var(--um-violet)" stroke-width="1.4"/>', 'Autonomous DB', 'Managed OCI database & storage'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CLX_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, CLX_gridVal(model, view));
}

registerDiagramType('cloud.oci', {
  title: 'Oracle Cloud (OCI) architecture',
  pack: CLX_PACK,
  untyped: 'Service',
  untypedLine: 'Routes To',
  elements: ['oci.Tenancy', 'oci.Compartment', 'oci.VCN', 'oci.Subnet', 'oci.DRG', 'oci.LoadBalancer', 'oci.OKE', 'oci.AutonomousDB', 'oci.Compute', 'oci.ObjectStorage', 'oci.Gateway', 'oci.Service'].map(type => ({ type, label: kindWord(type) })),
  lines: ['oci.RoutesTo', 'oci.Peering', 'oci.Connects', 'oci.Stores'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'oci.VCN': [{ key: 'cidr', label: 'CIDR', kind: 'text' }, { key: 'region', label: 'Region', kind: 'text' }],
    'oci.Subnet': [{ key: 'cidr', label: 'CIDR', kind: 'text' }, { key: 'tier', label: 'Tier', kind: 'enum', options: ['public', 'private', 'db'] }],
    'oci.Compute': [{ key: 'shape', label: 'Shape', kind: 'text' }, { key: 'ad', label: 'AD', kind: 'text' }],
    'oci.AutonomousDB': [{ key: 'workload', label: 'Workload', kind: 'enum', options: ['OLTP', 'DW', 'JSON'] }],
  },
  boxes: (model, view) => CLX_buildBoxes(model, view, CLX_OCI_BOXES).boxes,
  flowRole: e => (!CLX_OBJ(e) ? null : e.type === 'oci.Stores' || e.type === 'oci.Peering' ? 'dep' : 'branch'),
  zoneOf: x => (!CLX_OBJ(x) ? null : x.type === 'oci.LoadBalancer' || x.type === 'oci.Gateway' ? 'first' : ['oci.AutonomousDB', 'oci.ObjectStorage'].includes(x.type) ? 'under' : null),
  layout: CLX_ociGeo,
  validate(model, view) {
    const out = [], shown = new Set(CLX_ARR(view && view.nodeIds));
    const hasCompartment = [...shown].some(id => ['oci.Compartment', 'oci.VCN', 'oci.Subnet'].includes(CLX_idx(model).at.get(id)?.type));
    CLX_ARR(model && model.nodes).forEach((n, i) => {
      if (!CLX_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CLX_P(n);
      if ((n.type === 'oci.VCN' || n.type === 'oci.Subnet') && CLX_HAS(p.cidr) && !CLX_OCI_CIDR.test(String(p.cidr).trim())) {
        out.push({ level: 'warning', rule: 'oci-cidr', path: `nodes[${i}].props.cidr`, ids: [n.id], message: `oci-cidr: "${elName(n)}" CIDR ${jsonText(p.cidr)} is not valid IPv4 CIDR` });
      }
      if (hasCompartment && ['oci.OKE', 'oci.Compute', 'oci.AutonomousDB'].includes(n.type) && !n.parent) {
        out.push({ level: 'warning', rule: 'oci-compartment', path: `nodes[${i}].parent`, ids: [n.id], message: `oci-compartment: OCI workload "${elName(n)}" is outside a compartment or subnet` });
      }
    });
    return out;
  },
  rules: CLX_OCI_RULES,
  word: CLX_wordHook('Service'),
  rows: CLX_rowsHook(['cidr', 'tier', 'region', 'shape', 'ad', 'workload']),
  text: CLX_textHook(),
  describe(model, viewId) {
    const v = CLX_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CLX_idx(model), ids = CLX_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an OCI architecture of ${CLX_plural(ids.length, 'resource')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${CLX_word('Service', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter: (svg, _geo, opts) => CLX_mFlowEnter(svg, opts, 440),
    interact: CLX_mFocusInteract,
    scrub: CLX_mTopoScrub,
    story(model, viewId) {
      const I = CLX_idx(model), v = CLX_view(model, viewId) || CLX_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = CLX_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const ingress = nodes.filter(n => ['oci.LoadBalancer', 'oci.Gateway', 'oci.DRG'].includes(n.type)).map(n => n.id);
      const compute = nodes.filter(n => ['oci.OKE', 'oci.Compute', 'oci.Service'].includes(n.type)).map(n => n.id);
      const data = nodes.filter(n => ['oci.AutonomousDB', 'oci.ObjectStorage'].includes(n.type)).map(n => n.id);
      const steps = [
        ingress.length ? { view: vid, select: ingress[0], highlight: ingress, caption: `Edge & VCN Routing: Traffic enters through ${CLX_plural(ingress.length, 'OCI gateway')}.`, duration: 2800 } : null,
        compute.length ? { view: vid, select: compute[0], highlight: compute, caption: `Compute & OKE Tier: ${CLX_plural(compute.length, 'workload tier')} running inside OCI compartments.`, duration: 2800 } : null,
        data.length ? { view: vid, select: data[0], highlight: data, caption: `Autonomous Persistence: Data persisted in ${CLX_plural(data.length, 'managed store')}.`, duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `OCI Stack: ${CLX_plural(ids.length, 'resource')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'oci'}-stack-story`, title: `${labelOr(v && v.title, 'OCI')} — Stack`, steps } : null;
    },
  },
  edits: CLX_edits('oci.Service', 'oci.RoutesTo'),
});

/* ============================================================================
   2. cloud.cloudflare — Cloudflare Edge & Workers Architecture
   ============================================================================ */
const CLX_CF_BOXES = new Set(['cf.EdgePOP', 'cf.ZeroTrust']);
const CLX_CF_RULES = {
  'cf-tunnel-origin': 'Cloudflare Tunnel should route to a downstream Origin',
  'cf-worker-binding': 'Workers should declare a route or binding metadata',
};
const CLX_CF_NOTA = Object.freeze(Object.assign(Object.create(null), {
  'cf.Client': { prim: 'actor', glyph: 'actor' },
  'cf.WAF': { prim: 'shield', glyph: 'shield', accentGlyph: true },
  'cf.Worker': { prim: 'chamfer', glyph: 'cloud.cloudflare', accentGlyph: true },
  'cf.DurableObject': { prim: 'dwall', glyph: 'cloud.cloudflare', accentGlyph: true },
  'cf.KV': { prim: 'cylinder', glyph: 'bronze' },
  'cf.R2': { prim: 'cylinder', glyph: 'silver' },
  'cf.D1': { prim: 'cylinder', glyph: 'gold' },
  'cf.Queue': { prim: 'stadium', glyph: 'stream' },
  'cf.Tunnel': { prim: 'hex', glyph: 'lock', accentGlyph: true },
  'cf.Origin': { prim: 'win', glyph: 'rack' },
}));

function CLX_cfGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = CLX_buildBoxes(model, view, CLX_CF_BOXES, 'clx-boundary', n => ({
    title: `${elName(n)}${CLX_P(n).colo ? ` [${CLX_P(n).colo}]` : ''}`,
    wavy: n.type === 'cf.ZeroTrust',
    glyph: n.type === 'cf.ZeroTrust' ? 'shield' : 'cloud.cloudflare',
    strokeVar: n.type === 'cf.ZeroTrust' ? 'var(--um-green)' : 'var(--um-orange)',
    fillVar: `color-mix(in srgb, ${n.type === 'cf.ZeroTrust' ? 'var(--um-green)' : 'var(--um-orange)'} 5%, var(--um-panel))`,
  }));
  const shownSet = new Set(shown), P = id => (CLX_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = CLX_P(n);
    const nota = (n.type && Object.hasOwn(CLX_CF_NOTA, n.type) ? CLX_CF_NOTA[n.type] : null) || { prim: 'chamfer', glyph: 'cloud.cloudflare' };
    const tok = n.type === 'cf.WAF' ? '--um-green' : n.type === 'cf.Tunnel' ? '--um-violet' : n.type === 'cf.KV' || n.type === 'cf.R2' || n.type === 'cf.D1' ? '--um-cyan' : n.type === 'cf.Origin' || n.type === 'cf.Client' ? '--um-slate' : '--um-orange';
    const badge = CLX_HAS(p.colo) ? String(p.colo).toUpperCase() : CLX_HAS(p.binding) ? String(p.binding) : '';
    const d = {
      id, label: elName(n), type: n.type || 'cf.Worker', k: 'cloud', shape: 'clx-card',
      prim: nota.prim, glyph: nota.glyph, accentGlyph: !!nota.accentGlyph, badgeAccent: Boolean(badge),
      tag: CLX_word('Worker', n).toUpperCase(), badge, sub: [p.route, p.tier].filter(CLX_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      dashed: n.type === 'cf.Client' || n.type === 'cf.Origin',
      aria: `${CLX_word('Worker', n)} ${elName(n)}${p.colo ? ` at ${p.colo}` : ''}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['clx-card'].size(d) };
  });
  const edges = CLX_edgesFor(model, view, I, shownSet, 'Routes', e => ({
    style: e.type === 'cf.TunnelsTo' ? 'dashed' : undefined,
    end: { from: 'none', to: 'arrow', ...(e.type === 'cf.TunnelsTo' || e.type === 'cf.Reads' ? { dashed: true } : {}) },
  }));
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    CLX_leg('<path d="M14 2L5 5V9C5 12 8.5 14 14 15C19.5 14 23 12 23 9V5Z" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'WAF / Zero Trust', 'Edge security & Access'),
    CLX_leg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-orange-f)" stroke="var(--um-orange)" stroke-width="1.4"/>', 'Worker / DO', 'Edge compute & Durable Objects'),
    CLX_leg('<ellipse cx="14" cy="4.5" rx="9" ry="2.5" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/><path d="M5 4.5V12A9 2.5 0 0 0 23 12V4.5" fill="none" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'KV / R2 / D1', 'Edge state & object storage'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CLX_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, CLX_gridVal(model, view));
}

registerDiagramType('cloud.cloudflare', {
  title: 'Cloudflare Edge & Workers',
  pack: CLX_PACK,
  untyped: 'Worker',
  untypedLine: 'Routes',
  elements: ['cf.EdgePOP', 'cf.ZeroTrust', 'cf.WAF', 'cf.Worker', 'cf.DurableObject', 'cf.KV', 'cf.R2', 'cf.D1', 'cf.Queue', 'cf.Tunnel', 'cf.Origin', 'cf.Client'].map(type => ({ type, label: kindWord(type) })),
  lines: ['cf.Routes', 'cf.Invokes', 'cf.Reads', 'cf.Writes', 'cf.TunnelsTo'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'cf.EdgePOP': [{ key: 'colo', label: 'Edge POP', kind: 'text' }],
    'cf.Worker': [{ key: 'route', label: 'Route', kind: 'text' }, { key: 'binding', label: 'Binding', kind: 'text' }, { key: 'colo', label: 'Colo', kind: 'text' }],
    'cf.DurableObject': [{ key: 'binding', label: 'Namespace', kind: 'text' }],
    'cf.Origin': [{ key: 'tier', label: 'Origin Tier', kind: 'text' }],
  },
  boxes: (model, view) => CLX_buildBoxes(model, view, CLX_CF_BOXES).boxes,
  flowRole: e => (!CLX_OBJ(e) ? null : ['cf.Reads', 'cf.Writes'].includes(e.type) ? 'dep' : 'branch'),
  zoneOf: x => (!CLX_OBJ(x) ? null : ['cf.Client', 'cf.WAF'].includes(x.type) ? 'first' : ['cf.KV', 'cf.R2', 'cf.D1'].includes(x.type) ? 'under' : null),
  layout: CLX_cfGeo,
  validate(model, view) {
    const out = [], I = CLX_idx(model), shown = new Set(CLX_ARR(view && view.nodeIds));
    const tunnelOut = new Set(I.edges.filter(e => !isGone(e) && shown.has(e.from) && shown.has(e.to)).map(e => e.from));
    CLX_ARR(model && model.nodes).forEach((n, i) => {
      if (!CLX_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if (n.type === 'cf.Tunnel' && !tunnelOut.has(n.id)) {
        out.push({ level: 'warning', rule: 'cf-tunnel-origin', path: `nodes[${i}]`, ids: [n.id], message: `cf-tunnel-origin: tunnel "${elName(n)}" has no outgoing link to an origin` });
      }
    });
    return out;
  },
  rules: CLX_CF_RULES,
  word: CLX_wordHook('Worker'),
  rows: CLX_rowsHook(['colo', 'route', 'binding', 'tier']),
  text: CLX_textHook(),
  describe(model, viewId) {
    const v = CLX_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CLX_idx(model), ids = CLX_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Cloudflare edge architecture of ${CLX_plural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${CLX_word('Worker', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter: (svg, _geo, opts) => CLX_mFlowEnter(svg, opts, 440),
    interact: CLX_mFocusInteract,
    scrub: CLX_mFlowScrub,
    story(model, viewId) {
      const I = CLX_idx(model), v = CLX_view(model, viewId) || CLX_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = CLX_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const edge = nodes.filter(n => ['cf.Client', 'cf.WAF', 'cf.Worker'].includes(n.type)).map(n => n.id);
      const store = nodes.filter(n => ['cf.DurableObject', 'cf.KV', 'cf.R2', 'cf.D1'].includes(n.type)).map(n => n.id);
      const origin = nodes.filter(n => ['cf.Tunnel', 'cf.Origin'].includes(n.type)).map(n => n.id);
      const steps = [
        edge.length ? { view: vid, select: edge[0], highlight: edge, caption: 'Global Edge & WAF: Requests hit nearest Cloudflare POP, WAF, and Worker runtime.', duration: 2800 } : null,
        store.length ? { view: vid, select: store[0], highlight: store, caption: 'Edge State & Storage: Workers read/write Durable Objects, KV, R2, and D1 at the edge.', duration: 2800 } : null,
        origin.length ? { view: vid, select: origin[0], highlight: origin, caption: 'Zero-Trust Origin Tunnel: Authenticated fallback traffic traverses Cloudflare Tunnel to origin.', duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `Cloudflare Edge: ${CLX_plural(ids.length, 'element')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'cf'}-edge-story`, title: `${labelOr(v && v.title, 'Cloudflare')} — Edge Flow`, steps } : null;
    },
  },
  edits: CLX_edits('cf.Worker', 'cf.Routes'),
});

/* ============================================================================
   3. cloud.alibaba — Alibaba Cloud Architecture
   ============================================================================ */
const CLX_ALI_BOXES = new Set(['ali.Region', 'ali.VPC', 'ali.VSwitch']);
const CLX_ALI_RULES = {
  'ali-cidr': 'VPC and vSwitch blocks should specify a valid IPv4 CIDR',
  'ali-vswitch-vpc': 'vSwitch zones should belong inside a VPC when VPCs exist',
};
const CLX_ALI_NOTA = Object.freeze(Object.assign(Object.create(null), {
  'ali.SLB': { prim: 'win', glyph: 'lb', accentGlyph: true },
  'ali.ECS': { prim: 'chamfer', glyph: 'cloud.alibaba', accentGlyph: true },
  'ali.ACK': { prim: 'hex', glyph: 'pod', accentGlyph: true },
  'ali.PolarDB': { prim: 'cylinder', glyph: 'gold', accentGlyph: true },
  'ali.OSS': { prim: 'cylinder', glyph: 'bronze' },
  'ali.RocketMQ': { prim: 'stadium', glyph: 'stream', accentGlyph: true },
  'ali.NAT': { prim: 'octagon', glyph: 'router' },
  'ali.Service': { prim: 'chamfer', glyph: 'cloud.alibaba' },
}));

function CLX_aliGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = CLX_buildBoxes(model, view, CLX_ALI_BOXES, 'clx-boundary', n => {
    const p = CLX_P(n), tok = n.type === 'ali.Region' ? '--um-border-2' : n.type === 'ali.VPC' ? '--um-orange' : '--um-cyan';
    return {
      title: `${elName(n)}${p.cidr ? ` (${p.cidr})` : ''}${p.zone ? ` [${p.zone}]` : ''}`,
      glyph: 'cloud.alibaba',
      strokeVar: `var(${tok})`,
      fillVar: `color-mix(in srgb, var(${tok}) 5%, var(--um-panel))`,
      dashed: n.type !== 'ali.Region',
    };
  });
  const shownSet = new Set(shown), P = id => (CLX_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = CLX_P(n);
    const nota = (n.type && Object.hasOwn(CLX_ALI_NOTA, n.type) ? CLX_ALI_NOTA[n.type] : null) || { prim: 'chamfer', glyph: 'cloud.alibaba' };
    const tok = n.type === 'ali.PolarDB' || n.type === 'ali.OSS' ? '--um-violet' : n.type === 'ali.SLB' ? '--um-green' : n.type === 'ali.RocketMQ' ? '--um-amber' : '--um-orange';
    const d = {
      id, label: elName(n), type: n.type || 'ali.Service', k: 'cloud', shape: 'clx-card',
      prim: nota.prim, glyph: nota.glyph, accentGlyph: !!nota.accentGlyph, badgeAccent: CLX_HAS(p.zone),
      tag: CLX_word('Service', n).toUpperCase(), badge: CLX_HAS(p.zone) ? String(p.zone) : '',
      sub: [p.spec, p.region, p.cidr].filter(CLX_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${CLX_word('Service', n)} ${elName(n)}${p.zone ? ` (${p.zone})` : ''}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['clx-card'].size(d) };
  });
  const edges = CLX_edgesFor(model, view, I, shownSet, 'Routes To', e => ({
    style: e.type === 'ali.Publishes' ? 'async' : undefined,
    end: { from: 'none', to: 'arrow', ...(e.type === 'ali.Publishes' || e.type === 'ali.Stores' ? { dashed: true } : {}) },
  }));
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    CLX_leg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-orange-f)" stroke="var(--um-orange)" stroke-width="1.4"/>', 'ECS / ACK', 'Compute & Kubernetes containers'),
    CLX_leg('<ellipse cx="14" cy="4.5" rx="9" ry="2.5" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.4"/><path d="M5 4.5V12A9 2.5 0 0 0 23 12V4.5" fill="none" stroke="var(--um-violet)" stroke-width="1.4"/>', 'PolarDB / OSS', 'Cloud database & object storage'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CLX_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, CLX_gridVal(model, view));
}

registerDiagramType('cloud.alibaba', {
  title: 'Alibaba Cloud architecture',
  pack: CLX_PACK,
  untyped: 'Service',
  untypedLine: 'Routes To',
  elements: ['ali.Region', 'ali.VPC', 'ali.VSwitch', 'ali.SLB', 'ali.ECS', 'ali.ACK', 'ali.PolarDB', 'ali.OSS', 'ali.RocketMQ', 'ali.NAT', 'ali.Service'].map(type => ({ type, label: kindWord(type) })),
  lines: ['ali.RoutesTo', 'ali.Connects', 'ali.Publishes', 'ali.Stores'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'ali.VPC': [{ key: 'cidr', label: 'CIDR', kind: 'text' }, { key: 'region', label: 'Region', kind: 'text' }],
    'ali.VSwitch': [{ key: 'cidr', label: 'CIDR', kind: 'text' }, { key: 'zone', label: 'Availability Zone', kind: 'text' }],
    'ali.ECS': [{ key: 'spec', label: 'Instance Spec', kind: 'text' }, { key: 'zone', label: 'Zone', kind: 'text' }],
    'ali.PolarDB': [{ key: 'spec', label: 'Cluster Spec', kind: 'text' }],
  },
  boxes: (model, view) => CLX_buildBoxes(model, view, CLX_ALI_BOXES).boxes,
  flowRole: e => (!CLX_OBJ(e) ? null : e.type === 'ali.Stores' ? 'dep' : 'branch'),
  zoneOf: x => (!CLX_OBJ(x) ? null : x.type === 'ali.SLB' || x.type === 'ali.NAT' ? 'first' : ['ali.PolarDB', 'ali.OSS'].includes(x.type) ? 'under' : null),
  layout: CLX_aliGeo,
  validate(model, view) {
    const out = [], I = CLX_idx(model), shown = new Set(CLX_ARR(view && view.nodeIds));
    const hasVpc = [...shown].some(id => I.at.get(id)?.type === 'ali.VPC');
    CLX_ARR(model && model.nodes).forEach((n, i) => {
      if (!CLX_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CLX_P(n);
      if ((n.type === 'ali.VPC' || n.type === 'ali.VSwitch') && CLX_HAS(p.cidr) && !CLX_OCI_CIDR.test(String(p.cidr).trim())) {
        out.push({ level: 'warning', rule: 'ali-cidr', path: `nodes[${i}].props.cidr`, ids: [n.id], message: `ali-cidr: "${elName(n)}" CIDR ${jsonText(p.cidr)} is not valid IPv4 CIDR` });
      }
      if (hasVpc && n.type === 'ali.VSwitch' && !n.parent) {
        out.push({ level: 'warning', rule: 'ali-vswitch-vpc', path: `nodes[${i}].parent`, ids: [n.id], message: `ali-vswitch-vpc: vSwitch "${elName(n)}" has no parent VPC` });
      }
    });
    return out;
  },
  rules: CLX_ALI_RULES,
  word: CLX_wordHook('Service'),
  rows: CLX_rowsHook(['region', 'zone', 'cidr', 'spec']),
  text: CLX_textHook(),
  describe(model, viewId) {
    const v = CLX_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CLX_idx(model), ids = CLX_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an Alibaba Cloud architecture of ${CLX_plural(ids.length, 'resource')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${CLX_word('Service', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter: (svg, _geo, opts) => CLX_mFlowEnter(svg, opts, 440),
    interact: CLX_mFocusInteract,
    scrub: CLX_mTopoScrub,
    story(model, viewId) {
      const I = CLX_idx(model), v = CLX_view(model, viewId) || CLX_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = CLX_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const edge = nodes.filter(n => ['ali.SLB', 'ali.NAT'].includes(n.type)).map(n => n.id);
      const app = nodes.filter(n => ['ali.ECS', 'ali.ACK', 'ali.RocketMQ'].includes(n.type)).map(n => n.id);
      const data = nodes.filter(n => ['ali.PolarDB', 'ali.OSS'].includes(n.type)).map(n => n.id);
      const steps = [
        edge.length ? { view: vid, select: edge[0], highlight: edge, caption: 'SLB & NAT Ingress: Traffic enters via Server Load Balancer.', duration: 2800 } : null,
        app.length ? { view: vid, select: app[0], highlight: app, caption: 'Compute & Messaging: ECS/ACK workloads process requests and emit RocketMQ events.', duration: 2800 } : null,
        data.length ? { view: vid, select: data[0], highlight: data, caption: 'PolarDB & OSS Storage: State persists to PolarDB and OSS buckets.', duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `Alibaba Cloud Topology: ${CLX_plural(ids.length, 'resource')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'ali'}-story`, title: `${labelOr(v && v.title, 'Alibaba Cloud')} — Topology`, steps } : null;
    },
  },
  edits: CLX_edits('ali.Service', 'ali.RoutesTo'),
});

/* ============================================================================
   4. cloud.cncf — CNCF Cloud-Native Landscape Stack
   ============================================================================ */
const CLX_CNCF_BOXES = new Set(['cncf.Layer', 'cncf.Cluster']);
const CLX_CNCF_MAT = ['graduated', 'incubating', 'sandbox'];
const CLX_CNCF_RULES = {
  'cncf-maturity': 'CNCF project maturity should be graduated, incubating, or sandbox',
};
const CLX_CNCF_NOTA = Object.freeze(Object.assign(Object.create(null), {
  'cncf.Ingress': { prim: 'win', glyph: 'ingress', accentGlyph: true },
  'cncf.Mesh': { prim: 'hex', glyph: 'cloud.cncf', accentGlyph: true },
  'cncf.Runtime': { prim: 'chamfer', glyph: 'pod', accentGlyph: true },
  'cncf.Observability': { prim: 'octagon', glyph: 'auto', accentGlyph: true },
  'cncf.Storage': { prim: 'cylinder', glyph: 'bronze' },
  'cncf.Messaging': { prim: 'stadium', glyph: 'stream' },
  'cncf.GitOps': { prim: 'doc', glyph: 'branch' },
  'cncf.Project': { prim: 'chamfer', glyph: 'cloud.cncf' },
}));

function CLX_cncfGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = CLX_buildBoxes(model, view, CLX_CNCF_BOXES, 'clx-boundary', n => ({
    title: `${elName(n)}${CLX_P(n).layer ? ` [${CLX_P(n).layer}]` : ''}`,
    glyph: 'cloud.cncf',
    strokeVar: n.type === 'cncf.Cluster' ? 'var(--um-border-2)' : 'var(--um-cyan)',
    fillVar: 'color-mix(in srgb, var(--um-cyan) 5%, var(--um-panel))',
  }));
  const shownSet = new Set(shown), P = id => (CLX_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = CLX_P(n);
    const nota = (n.type && Object.hasOwn(CLX_CNCF_NOTA, n.type) ? CLX_CNCF_NOTA[n.type] : null) || { prim: 'chamfer', glyph: 'cloud.cncf' };
    const mat = String(p.maturity || '').toLowerCase();
    const tok = mat === 'graduated' ? '--um-cyan' : mat === 'incubating' ? '--um-green' : mat === 'sandbox' ? '--um-amber' : '--um-violet';
    const badge = CLX_HAS(p.maturity) ? String(p.maturity).toUpperCase().slice(0, 4) : CLX_HAS(p.layer) ? String(p.layer).toUpperCase().slice(0, 6) : '';
    const d = {
      id, label: elName(n), type: n.type || 'cncf.Project', k: 'cloud', shape: 'clx-card',
      prim: nota.prim, glyph: nota.glyph, accentGlyph: !!nota.accentGlyph, badgeAccent: Boolean(badge),
      tag: CLX_word('Project', n).toUpperCase(), badge, sub: [p.project, p.layer].filter(CLX_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${CLX_word('Project', n)} ${elName(n)}${p.maturity ? ` (${p.maturity})` : ''}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['clx-card'].size(d) };
  });
  const edges = CLX_edgesFor(model, view, I, shownSet, 'Routes To', e => ({
    style: e.type === 'cncf.Scrapes' || e.type === 'cncf.Deploys' ? 'dashed' : undefined,
    end: { from: 'none', to: 'arrow', ...(e.type === 'cncf.Scrapes' || e.type === 'cncf.Deploys' ? { dashed: true } : {}) },
  }));
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 50, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    CLX_leg('<path d="M6 2H22L26 8L22 14H6L2 8Z" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Graduated', 'CNCF Graduated project'),
    CLX_leg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Incubating', 'CNCF Incubating project'),
    CLX_leg('<ellipse cx="14" cy="4.5" rx="9" ry="2.5" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.4"/><path d="M5 4.5V12A9 2.5 0 0 0 23 12V4.5" fill="none" stroke="var(--um-violet)" stroke-width="1.4"/>', 'Storage', 'etcd / CSI / Object layer'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CLX_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, CLX_gridVal(model, view));
}

registerDiagramType('cloud.cncf', {
  title: 'CNCF cloud-native stack',
  pack: CLX_PACK,
  untyped: 'Project',
  untypedLine: 'Routes To',
  elements: ['cncf.Layer', 'cncf.Cluster', 'cncf.Ingress', 'cncf.Mesh', 'cncf.Runtime', 'cncf.Observability', 'cncf.Storage', 'cncf.Messaging', 'cncf.GitOps', 'cncf.Project'].map(type => ({ type, label: kindWord(type) })),
  lines: ['cncf.RoutesTo', 'cncf.Scrapes', 'cncf.Schedules', 'cncf.Deploys', 'cncf.Persists'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'cncf.Project': [{ key: 'maturity', label: 'Maturity', kind: 'enum', options: CLX_CNCF_MAT }, { key: 'project', label: 'Project', kind: 'text' }, { key: 'layer', label: 'Layer', kind: 'text' }],
    'cncf.Layer': [{ key: 'layer', label: 'Stack Layer', kind: 'text' }],
  },
  boxes: (model, view) => CLX_buildBoxes(model, view, CLX_CNCF_BOXES).boxes,
  flowRole: e => (!CLX_OBJ(e) ? null : ['cncf.Scrapes', 'cncf.Persists', 'cncf.Deploys'].includes(e.type) ? 'dep' : 'branch'),
  zoneOf: x => (!CLX_OBJ(x) ? null : x.type === 'cncf.Ingress' ? 'first' : ['cncf.Storage', 'cncf.Observability'].includes(x.type) ? 'under' : null),
  layout: CLX_cncfGeo,
  validate(model, view) {
    const out = [], shown = new Set(CLX_ARR(view && view.nodeIds));
    CLX_ARR(model && model.nodes).forEach((n, i) => {
      if (!CLX_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const mat = CLX_P(n).maturity;
      if (CLX_HAS(mat) && !CLX_CNCF_MAT.includes(String(mat).toLowerCase())) {
        out.push({ level: 'warning', rule: 'cncf-maturity', path: `nodes[${i}].props.maturity`, ids: [n.id], message: `cncf-maturity: "${elName(n)}" maturity ${jsonText(mat)} is not graduated/incubating/sandbox` });
      }
    });
    return out;
  },
  rules: CLX_CNCF_RULES,
  word: CLX_wordHook('Project'),
  rows: CLX_rowsHook(['maturity', 'project', 'layer']),
  text: CLX_textHook(),
  describe(model, viewId) {
    const v = CLX_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CLX_idx(model), ids = CLX_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a CNCF cloud-native stack of ${CLX_plural(ids.length, 'component')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${CLX_word('Project', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter: (svg, _geo, opts) => CLX_mFlowEnter(svg, opts, 440),
    interact: CLX_mFocusInteract,
    scrub: CLX_mTopoScrub,
    story(model, viewId) {
      const I = CLX_idx(model), v = CLX_view(model, viewId) || CLX_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = CLX_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const mesh = nodes.filter(n => ['cncf.Ingress', 'cncf.Mesh'].includes(n.type)).map(n => n.id);
      const run = nodes.filter(n => ['cncf.Runtime', 'cncf.GitOps', 'cncf.Messaging'].includes(n.type)).map(n => n.id);
      const obs = nodes.filter(n => ['cncf.Observability', 'cncf.Storage'].includes(n.type)).map(n => n.id);
      const steps = [
        mesh.length ? { view: vid, select: mesh[0], highlight: mesh, caption: 'Ingress & Service Mesh: Envoy/Ingress routes L7 traffic with mTLS.', duration: 2800 } : null,
        run.length ? { view: vid, select: run[0], highlight: run, caption: 'Runtime & GitOps Delivery: Container runtime and Argo/Helm reconcile declarative state.', duration: 2800 } : null,
        obs.length ? { view: vid, select: obs[0], highlight: obs, caption: 'Observability & Storage: Prometheus/Fluentd scrape metrics while etcd/storage persist state.', duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `CNCF Stack: ${CLX_plural(ids.length, 'component')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'cncf'}-stack-story`, title: `${labelOr(v && v.title, 'CNCF')} — Stack`, steps } : null;
    },
  },
  edits: CLX_edits('cncf.Project', 'cncf.RoutesTo'),
});

/* ============================================================================
   5. cloud.hybrid — Hybrid & Multi-Cloud Interconnect
   ============================================================================ */
const CLX_HYB_BOXES = new Set(['hybrid.OnPremDC', 'hybrid.CloudZone']);
const CLX_HYB_RULES = {
  'hybrid-asn': 'BGP peers should specify a positive integer ASN',
  'hybrid-redundancy': 'Direct interconnect links should specify redundancy or SLA',
};
const CLX_HYB_NOTA = Object.freeze(Object.assign(Object.create(null), {
  'hybrid.Interconnect': { prim: 'hex', glyph: 'router', accentGlyph: true },
  'hybrid.BGPPeer': { prim: 'octagon', glyph: 'router', accentGlyph: true },
  'hybrid.DNS': { prim: 'stadium', glyph: 'ingress', accentGlyph: true },
  'hybrid.Gateway': { prim: 'win', glyph: 'lb', accentGlyph: true },
  'hybrid.Workload': { prim: 'chamfer', glyph: 'auto' },
  'hybrid.Database': { prim: 'cylinder', glyph: 'silver' },
}));

function CLX_hybGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = CLX_buildBoxes(model, view, CLX_HYB_BOXES, 'clx-boundary', n => {
    const isPrem = n.type === 'hybrid.OnPremDC';
    const tok = isPrem ? '--um-slate' : '--um-cyan';
    return {
      title: `${elName(n)}${CLX_P(n).provider ? ` [${CLX_P(n).provider}]` : ''}`,
      doubleWall: isPrem,
      glyph: isPrem ? 'rack' : 'cloud.cncf',
      strokeVar: `var(${tok})`,
      fillVar: `color-mix(in srgb, var(${tok}) 5%, var(--um-panel))`,
    };
  });
  const shownSet = new Set(shown), P = id => (CLX_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = CLX_P(n);
    const nota = (n.type && Object.hasOwn(CLX_HYB_NOTA, n.type) ? CLX_HYB_NOTA[n.type] : null) || { prim: 'chamfer', glyph: 'auto' };
    const tok = n.type === 'hybrid.Interconnect' || n.type === 'hybrid.BGPPeer' ? '--um-amber' : n.type === 'hybrid.DNS' ? '--um-green' : n.type === 'hybrid.Database' ? '--um-violet' : '--um-cyan';
    const badge = CLX_HAS(p.sla) ? String(p.sla) : CLX_HAS(p.bandwidth) ? String(p.bandwidth) : p.asn != null ? `AS${p.asn}` : '';
    const d = {
      id, label: elName(n), type: n.type || 'hybrid.Workload', k: 'cloud', shape: 'clx-card',
      prim: nota.prim, glyph: nota.glyph, accentGlyph: !!nota.accentGlyph, badgeAccent: Boolean(badge),
      tag: CLX_word('Workload', n).toUpperCase(), badge, sub: [p.provider, p.bandwidth, p.redundant ? 'HA active-active' : ''].filter(CLX_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${CLX_word('Workload', n)} ${elName(n)}${p.provider ? ` (${p.provider})` : ''}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['clx-card'].size(d) };
  });
  const edges = CLX_edgesFor(model, view, I, shownSet, 'Direct Link', e => ({
    style: e.type === 'hybrid.Failover' ? 'security' : e.type === 'hybrid.BGP' ? 'dashed' : undefined,
    end: { from: e.type === 'hybrid.DirectLink' || e.type === 'hybrid.BGP' ? 'open' : 'none', to: 'arrow', ...(e.type === 'hybrid.Failover' || e.type === 'hybrid.BGP' ? { dashed: true } : {}) },
    redundant: e.type === 'hybrid.DirectLink' || Boolean(CLX_P(e).redundant),
  }));
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 54, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    CLX_leg('<path d="M2 6H26M2 10H26" stroke="var(--um-amber)" stroke-width="1.5"/>', 'Direct Interconnect', 'Redundant Direct Connect / ExpressRoute'),
    CLX_leg('<path d="M2 8H24" stroke="var(--um-violet)" stroke-width="1.4" stroke-dasharray="3 2"/>', 'BGP / Failover', 'Dynamic BGP peering & DR failover'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CLX_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)], hybridLinks: true }, CLX_gridVal(model, view));
}

registerDiagramType('cloud.hybrid', {
  title: 'Hybrid & multi-cloud interconnect',
  pack: CLX_PACK,
  untyped: 'Workload',
  untypedLine: 'Direct Link',
  elements: ['hybrid.OnPremDC', 'hybrid.CloudZone', 'hybrid.Interconnect', 'hybrid.BGPPeer', 'hybrid.DNS', 'hybrid.Gateway', 'hybrid.Workload', 'hybrid.Database'].map(type => ({ type, label: kindWord(type) })),
  lines: ['hybrid.DirectLink', 'hybrid.Replicates', 'hybrid.BGP', 'hybrid.Failover', 'hybrid.RoutesTo'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'hybrid.OnPremDC': [{ key: 'provider', label: 'Facility', kind: 'text' }],
    'hybrid.CloudZone': [{ key: 'provider', label: 'Cloud Provider', kind: 'text' }],
    'hybrid.Interconnect': [{ key: 'bandwidth', label: 'Bandwidth', kind: 'text' }, { key: 'sla', label: 'SLA', kind: 'text' }, { key: 'redundant', label: 'Redundant', kind: 'bool' }],
    'hybrid.BGPPeer': [{ key: 'asn', label: 'ASN', kind: 'number' }],
  },
  boxes: (model, view) => CLX_buildBoxes(model, view, CLX_HYB_BOXES).boxes,
  flowRole: e => (!CLX_OBJ(e) ? null : ['hybrid.BGP', 'hybrid.Failover'].includes(e.type) ? 'dep' : 'branch'),
  zoneOf: x => (!CLX_OBJ(x) ? null : x.type === 'hybrid.DNS' ? 'first' : x.type === 'hybrid.Database' ? 'under' : null),
  layout: CLX_hybGeo,
  draw(g) {
    if (!g.hybridLinks) return { under: '', over: '' };
    const rails = (g.edges || []).filter(e => e.redundant && Array.isArray(e.pts) && e.pts.length >= 2).map(e => {
      const d = 'M' + e.pts.map(([x, y]) => `${r2(x)} ${r2(y + 3)}`).join('L');
      return `<path d="${d}" fill="none" stroke="var(--um-amber)" stroke-width="1.2" opacity="0.55" stroke-dasharray="6 3"/>`;
    }).join('');
    return { under: rails ? `<g class="hybrid-rails">${rails}</g>` : '', over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CLX_ARR(view && view.nodeIds));
    CLX_ARR(model && model.nodes).forEach((n, i) => {
      if (!CLX_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const asn = CLX_P(n).asn;
      if (n.type === 'hybrid.BGPPeer' && asn != null && (!Number.isInteger(asn) || asn <= 0)) {
        out.push({ level: 'warning', rule: 'hybrid-asn', path: `nodes[${i}].props.asn`, ids: [n.id], message: `hybrid-asn: BGP peer "${elName(n)}" ASN ${jsonText(asn)} must be a positive integer` });
      }
    });
    return out;
  },
  rules: CLX_HYB_RULES,
  word: CLX_wordHook('Workload'),
  rows: CLX_rowsHook(['provider', 'bandwidth', 'sla', 'asn', 'redundant']),
  text: CLX_textHook(),
  describe(model, viewId) {
    const v = CLX_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CLX_idx(model), ids = CLX_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a hybrid multi-cloud topology of ${CLX_plural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${CLX_word('Workload', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter: (svg, _geo, opts) => CLX_mFlowEnter(svg, opts, 450),
    interact: CLX_mFocusInteract,
    scrub: CLX_mFlowScrub,
    story(model, viewId) {
      const I = CLX_idx(model), v = CLX_view(model, viewId) || CLX_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = CLX_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const onprem = nodes.filter(n => n.type === 'hybrid.OnPremDC' || CLX_P(n).provider === 'on-prem').map(n => n.id);
      const link = nodes.filter(n => ['hybrid.Interconnect', 'hybrid.BGPPeer', 'hybrid.DNS'].includes(n.type)).map(n => n.id);
      const cloud = nodes.filter(n => ['hybrid.CloudZone', 'hybrid.Gateway', 'hybrid.Workload', 'hybrid.Database'].includes(n.type)).map(n => n.id);
      const steps = [
        onprem.length ? { view: vid, select: onprem[0], highlight: onprem, caption: 'On-Premises Core: Enterprise workloads originate in the on-prem data center.', duration: 2800 } : null,
        link.length ? { view: vid, select: link[0], highlight: link, caption: 'Redundant Interconnect & BGP: Dedicated dual circuits and BGP route traffic across clouds.', duration: 2800 } : null,
        cloud.length ? { view: vid, select: cloud[0], highlight: cloud, caption: 'Multi-Cloud Workloads: Cloud regions serve active-active compute and replication.', duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `Hybrid Cloud Interconnect: ${CLX_plural(ids.length, 'element')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'hybrid'}-story`, title: `${labelOr(v && v.title, 'Hybrid Cloud')} — Interconnect`, steps } : null;
    },
  },
  edits: CLX_edits('hybrid.Workload', 'hybrid.DirectLink'),
});

/* ============================================================================
   6. infra.floorplan — Facility / Data Center Floorplan
   ============================================================================ */
const CLX_FP_RULES = {
  'floorplan-cooling': 'Floorplan layouts with rack rows should include at least one CRAC cooling unit',
  'floorplan-power': 'Floorplan layouts with racks should include PDU or UPS power distribution',
};
const CLX_FP_TOK = Object.freeze(Object.assign(Object.create(null), {
  'dc.Room': '--um-border-2',
  'dc.Aisle': '--um-cyan',
  'dc.RackRow': '--um-accent',
  'dc.Rack': '--um-accent',
  'dc.CRAC': '--um-green',
  'dc.PDU': '--um-amber',
  'dc.UPS': '--um-orange',
  'dc.Door': '--um-muted',
}));

SHAPE['clx-floor-unit'] = {
  size: n => ({ w: Math.max(88, n.w || 148), h: Math.max(44, n.h || 62) }),
  out: (n, d = 0) => boxOut(4)(n, d),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n;
    const tok = n.accentVar || 'var(--um-cyan)';
    const fill = n.fillVar || `color-mix(in srgb, ${tok} 11%, var(--um-panel))`;
    const parts = [];
    if (n.fpKind === 'door') {
      const r = Math.min(w - 14, h - 10, 32);
      const hx = x + 10, hy = y + h - 8;
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-mask"/>`);
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-body" fill="var(--um-panel-2)" stroke="${tok}" stroke-dasharray="3 2"/>`);
      parts.push(`<path d="M${r2(hx)} ${r2(hy)}V${r2(hy - r)}A${r2(r)} ${r2(r)} 0 0 1 ${r2(hx + r)} ${r2(hy)}" fill="none" stroke="${tok}" stroke-width="1.3" stroke-dasharray="3 2" class="n-accent"/>`);
      parts.push(`<path d="M${r2(hx)} ${r2(hy)}V${r2(hy - r)}" stroke="var(--um-text)" stroke-width="2"/>`);
      parts.push(`<text x="${r2(hx + r + 8)}" y="${r2(y + h / 2 + 4)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11px var(--um-sans, sans-serif)">${esc(fit(elName(n), 11, Math.max(24, w - r - 22)))}</text>`);
      return `<g class="node clx-floor-unit" data-id="${esc(n.id)}" data-shape="clx-floor-unit" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
    }
    if (n.fpKind === 'aisle') {
      const isHot = n.aisle === 'hot';
      const atok = isHot ? 'var(--um-rose)' : 'var(--um-cyan)';
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-mask"/>`);
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-body" fill="color-mix(in srgb, ${atok} 10%, var(--um-panel))" stroke="${atok}" stroke-dasharray="5 3"/>`);
      parts.push(`<path d="M${r2(x + 12)} ${r2(y + h - 10)}H${r2(x + w - 16)}M${r2(x + w - 21)} ${r2(y + h - 14)}L${r2(x + w - 14)} ${r2(y + h - 10)}L${r2(x + w - 21)} ${r2(y + h - 6)}" fill="none" stroke="${atok}" stroke-width="1.4" class="n-accent"/>`);
    } else if (n.fpKind === 'crac') {
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-mask"/>`);
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-body" fill="${fill}" stroke="${tok}"/>`);
      const cx = x + w - 20, cy = y + h / 2;
      parts.push(`<circle cx="${r2(cx)}" cy="${r2(cy)}" r="10" fill="var(--um-panel-2)" stroke="${tok}" stroke-width="1.2" class="n-accent"/>`);
      parts.push(`<path d="M${r2(cx - 5)} ${r2(cy)}H${r2(cx + 5)}M${r2(cx)} ${r2(cy - 5)}V${r2(cy + 5)}" stroke="${tok}" stroke-width="1.3"/>`);
    } else if (n.fpKind === 'power') {
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-mask"/>`);
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-body" fill="${fill}" stroke="${tok}"/>`);
      const bx = x + w - 22, by = y + h / 2;
      parts.push(`<path d="M${r2(bx + 2)} ${r2(by - 8)}L${r2(bx - 4)} ${r2(by + 1)}H${r2(bx + 1)}L${r2(bx - 2)} ${r2(by + 8)}L${r2(bx + 6)} ${r2(by - 1)}H${r2(bx + 1)}Z" fill="${tok}" class="n-accent"/>`);
    } else {
      // RackRow / Rack / Room fallback with architectural rack bay partitions
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-mask"/>`);
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-body" fill="${fill}" stroke="${tok}"/>`);
      if (n.fpKind === 'room') {
        parts.push(`<rect x="${r2(x + 4)}" y="${r2(y + 4)}" width="${r2(Math.max(4, w - 8))}" height="${r2(Math.max(4, h - 8))}" rx="2" fill="none" stroke="${tok}" stroke-width="1" class="n-accent"/>`);
      } else {
        const bays = Math.max(3, Math.min(6, Math.floor((w - 20) / 22)));
        const bw = (w - 16) / bays;
        for (let i = 1; i < bays; i++) {
          parts.push(`<path d="M${r2(x + 8 + i * bw)} ${r2(y + 4)}V${r2(y + 12)}" stroke="${tok}" stroke-width="0.9" opacity="0.5"/>`);
        }
        parts.push(`<rect x="${r2(x + 4)}" y="${r2(y + h - 6)}" width="${r2(w - 8)}" height="3" rx="1.5" fill="${tok}" class="n-accent"/>`);
      }
    }
    const textMax = Math.max(40, w - (n.fpKind === 'crac' || n.fpKind === 'power' ? 40 : 20));
    parts.push(`<text x="${r2(x + 10)}" y="${r2(y + 18)}" class="c-st" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${esc(fit(n.tag || '', 9, textMax))}</text>`);
    parts.push(`<text x="${r2(x + 10)}" y="${r2(y + 34)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 11.5, textMax))}</text>`);
    if (n.sub) parts.push(`<text x="${r2(x + 10)}" y="${r2(y + 48)}" class="c-sub" fill="var(--um-muted)" style="font:400 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, textMax))}</text>`);
    return `<g class="node clx-floor-unit" data-id="${esc(n.id)}" data-shape="clx-floor-unit" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['clx-floor-unit'].ports = (n, side, k = 1) => portsOn(SHAPE['clx-floor-unit'], n, side, k);

function CLX_floorplanGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = CLX_buildBoxes(model, view, new Set(['dc.Room']), 'clx-boundary', n => {
    const p = CLX_P(n);
    const dims = p.widthM && p.depthM ? ` (${p.widthM}m × ${p.depthM}m)` : '';
    return {
      title: `${elName(n)}${dims}`,
      doubleWall: true,
      dashed: false,
      strokeVar: 'var(--um-border-2)',
      fillVar: 'color-mix(in srgb, var(--um-panel-2) 60%, var(--um-stage-bg))',
    };
  });
  const shownSet = new Set(shown), P = id => (CLX_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = CLX_P(n);
    const nt = n.type || 'dc.RackRow';
    const fpKind = nt === 'dc.Door' ? 'door' : nt === 'dc.Aisle' ? 'aisle' : nt === 'dc.CRAC' ? 'crac' : nt === 'dc.PDU' || nt === 'dc.UPS' ? 'power' : nt === 'dc.Room' ? 'room' : 'rack';
    const tok = nt === 'dc.Aisle' && String(p.aisle || '').toLowerCase() === 'hot' ? '--um-rose' : (Object.hasOwn(CLX_FP_TOK, nt) ? CLX_FP_TOK[nt] : '--um-cyan');
    const sub = [
      p.aisle ? `${p.aisle} aisle` : '',
      p.racks ? `${p.racks} racks` : '',
      p.kw ? `${p.kw}kW` : '',
      p.tons ? `${p.tons}T` : '',
      p.widthM && p.depthM ? `${p.widthM}×${p.depthM}m` : '',
    ].filter(CLX_HAS).join(' · ');
    const w = Math.max(124, Math.min(220, Math.ceil(Math.max(textW(elName(n), 11.5), textW(sub, 9.5)) + (fpKind === 'crac' || fpKind === 'power' ? 52 : 34))));
    const h = fpKind === 'door' ? 52 : sub ? 60 : 50;
    return {
      id, label: elName(n), type: nt, k: 'cloud', shape: 'clx-floor-unit', fpKind,
      aisle: String(p.aisle || '').toLowerCase(),
      tag: CLX_word('Rack Row', n).toUpperCase(), sub,
      accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      w, h, col: P(id)[0], row: P(id)[1],
      aria: `${CLX_word('Rack Row', n)} ${elName(n)}${sub ? `, ${sub}` : ''}`,
    };
  });
  const edges = CLX_edgesFor(model, view, I, shownSet, 'Airflow', e => ({
    style: e.type === 'dc.Airflow' ? 'async' : e.type === 'dc.PowerFeed' ? 'emphasis' : undefined,
    end: { from: 'none', to: 'arrow', ...(e.type === 'dc.Airflow' ? { dashed: true } : {}) },
  }));
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 48, rgap: 50, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    CLX_leg('<rect x="2" y="2" width="24" height="12" fill="none" stroke="var(--um-border-2)" stroke-width="1.4"/><rect x="5" y="5" width="18" height="6" fill="none" stroke="var(--um-border-2)" stroke-width="0.9"/>', 'Double Wall', 'Data center room perimeter'),
    CLX_leg('<path d="M5 13V4A9 9 0 0 1 14 13" fill="none" stroke="var(--um-muted)" stroke-width="1.3" stroke-dasharray="2 2"/><path d="M5 13V4" stroke="var(--um-text)" stroke-width="1.8"/>', 'Door Swing', 'Access door clearance arc'),
    CLX_leg('<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4" stroke-dasharray="3 2"/>', 'Cold / Hot Aisle', 'Containment & CRAC airflow'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CLX_snapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)], floorplan: { boxes: g.families } }, CLX_gridVal(model, view));
}

registerDiagramType('infra.floorplan', {
  title: 'facility & datacenter floorplan',
  pack: CLX_PACK,
  untyped: 'Rack Row',
  untypedLine: 'Airflow',
  elements: ['dc.Room', 'dc.Aisle', 'dc.RackRow', 'dc.Rack', 'dc.CRAC', 'dc.PDU', 'dc.UPS', 'dc.Door'].map(type => ({ type, label: kindWord(type) })),
  lines: ['dc.Airflow', 'dc.PowerFeed', 'dc.FiberTrunk'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'dc.Room': [{ key: 'widthM', label: 'Width (m)', kind: 'number' }, { key: 'depthM', label: 'Depth (m)', kind: 'number' }],
    'dc.Aisle': [{ key: 'aisle', label: 'Thermal Kind', kind: 'enum', options: ['cold', 'hot'] }],
    'dc.RackRow': [{ key: 'racks', label: 'Racks', kind: 'number' }, { key: 'kw', label: 'Load (kW)', kind: 'number' }],
    'dc.CRAC': [{ key: 'tons', label: 'Cooling (Tons)', kind: 'number' }],
    'dc.PDU': [{ key: 'kw', label: 'Capacity (kW)', kind: 'number' }],
  },
  boxes: (model, view) => CLX_buildBoxes(model, view, new Set(['dc.Room'])).boxes,
  flowRole: e => (!CLX_OBJ(e) ? null : e.type === 'dc.PowerFeed' ? 'dep' : 'branch'),
  zoneOf: x => (!CLX_OBJ(x) ? null : x.type === 'dc.CRAC' || x.type === 'dc.Door' ? 'first' : ['dc.PDU', 'dc.UPS'].includes(x.type) ? 'under' : null),
  layout: CLX_floorplanGeo,
  draw(g) {
    if (!g.floorplan) return { under: '', over: '' };
    const ticks = (g.floorplan.boxes || []).map(f => {
      const dim = `<path d="M${r2(f.x)} ${r2(f.y - 6)}H${r2(f.x + f.w)}M${r2(f.x)} ${r2(f.y - 9)}V${r2(f.y - 3)}M${r2(f.x + f.w)} ${r2(f.y - 9)}V${r2(f.y - 3)}" stroke="var(--um-dim)" stroke-width="0.9"/>`;
      return dim;
    }).join('');
    return { under: ticks ? `<g class="fp-dims">${ticks}</g>` : '', over: '' };
  },
  validate(model, view) {
    const out = [], I = CLX_idx(model), shown = CLX_ARR(view && view.nodeIds).filter(id => I.at.has(id));
    const types = shown.map(id => I.at.get(id).type);
    const hasRacks = types.some(t => t === 'dc.RackRow' || t === 'dc.Rack');
    if (hasRacks && !types.includes('dc.CRAC')) {
      const rackId = shown.find(id => ['dc.RackRow', 'dc.Rack'].includes(I.at.get(id).type));
      out.push({ level: 'warning', rule: 'floorplan-cooling', path: 'nodes', ids: [rackId], message: 'floorplan-cooling: floorplan with racks has no CRAC cooling unit' });
    }
    if (hasRacks && !types.some(t => t === 'dc.PDU' || t === 'dc.UPS')) {
      const rackId = shown.find(id => ['dc.RackRow', 'dc.Rack'].includes(I.at.get(id).type));
      out.push({ level: 'warning', rule: 'floorplan-power', path: 'nodes', ids: [rackId], message: 'floorplan-power: floorplan with racks has no PDU or UPS power distribution' });
    }
    return out;
  },
  rules: CLX_FP_RULES,
  word: CLX_wordHook('Rack Row'),
  rows: CLX_rowsHook(['aisle', 'racks', 'kw', 'tons', 'widthM', 'depthM']),
  text: CLX_textHook(),
  describe(model, viewId) {
    const v = CLX_view(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CLX_idx(model), ids = CLX_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a datacenter floorplan of ${CLX_plural(ids.length, 'facility element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${CLX_word('Rack Row', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter: (svg, _geo, opts) => CLX_mFlowEnter(svg, opts, 440),
    interact: CLX_mFocusInteract,
    scrub: CLX_mTopoScrub,
    story(model, viewId) {
      const I = CLX_idx(model), v = CLX_view(model, viewId) || CLX_ARR(model && model.views)[0];
      const vid = (v && v.id) || viewId;
      const nodes = CLX_ARR(v && v.nodeIds).map(id => I.at.get(id)).filter(Boolean);
      const cool = nodes.filter(n => ['dc.CRAC', 'dc.Aisle'].includes(n.type)).map(n => n.id);
      const racks = nodes.filter(n => ['dc.RackRow', 'dc.Rack'].includes(n.type)).map(n => n.id);
      const pwr = nodes.filter(n => ['dc.UPS', 'dc.PDU'].includes(n.type)).map(n => n.id);
      const steps = [
        cool.length ? { view: vid, select: cool[0], highlight: cool, caption: 'CRAC & Cold-Aisle Airflow: CRAC units push chilled air into contained cold aisles.', duration: 2800 } : null,
        racks.length ? { view: vid, select: racks[0], highlight: racks, caption: 'Compute Rack Rows: Server rack rows draw cold intake across front bays.', duration: 2800 } : null,
        pwr.length ? { view: vid, select: pwr[0], highlight: pwr, caption: 'UPS & PDU Redundancy: Redundant A/B power buses feed rack PDUs.', duration: 2800 } : null,
      ].filter(Boolean);
      if (!steps.length && nodes.length) {
        const ids = nodes.map(n => n.id);
        steps.push({ view: vid, select: ids[0], highlight: ids, caption: `DC Floorplan: ${CLX_plural(ids.length, 'facility element')}.`, duration: 2800 });
      }
      return steps.length ? { id: `${vid || 'floorplan'}-story`, title: `${labelOr(v && v.title, 'DC Floorplan')} — Walkthrough`, steps } : null;
    },
  },
  edits: CLX_edits('dc.RackRow', 'dc.Airflow'),
});

export { CLX_PACK };
