import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { brLines, PRIMITIVES, drawPackGlyph, TYPED_SHAPES, maxOf, safeNum, safePin, placeEdgeLabel } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Security & Cloud Infrastructure Pack (umlimator/sec) ----------
   Registers 4 security & infrastructure diagram types:
   - sec.threat-model  STRIDE + Trust Boundaries + Attack Paths
   - infra.k8s         Kubernetes Pods/Ingress/Services/Namespaces/HPA/PVC
   - infra.network     VPC/Subnets/Routing/Firewall/Peering
   - infra.rack        Physical Datacenter Rack & Hardware Topology
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

const SEC_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const SEC_ARR = x => (Array.isArray(x) ? x : []);
const SEC_HAS = x => x != null && String(x).trim() !== '';
const SEC_P = x => (SEC_OBJ(x && x.props) ? x.props : {});
const secPlural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
const secIdx = model => {
  const at = new Map(), edges = [];
  SEC_ARR(model && model.nodes).forEach(n => { if (SEC_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  SEC_ARR(model && model.edges).forEach(e => { if (SEC_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const secEdgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const secWord = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const secLineWord = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const secWordHook = untyped => (model, id) => {
  const n = secIdx(model).at.get(id);
  return n ? secWord(untyped, n) : null;
};
const secRowsHook = keys => (model, _view, id) => {
  const n = secIdx(model).at.get(id);
  if (!n) return null;
  const p = SEC_P(n);
  const rows = keys.filter(k => SEC_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return rows.length ? rows : null;
};
const secTextHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...secIdx(model).edges];
  const e = edges.find(x => SEC_OBJ(x) && (x.id === id || x._id === id));
  return e && SEC_HAS(e.label) ? String(e.label) : null;
};
const secFreeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'sec').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'sec';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const secGridVal = (model, view) => {
  const g = view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return g;
};
const secSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function secSnapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: secSnap(n.x, g), y: secSnap(n.y, g), w: Math.max(g, secSnap(n.w, g)), h: Math.max(g, secSnap(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = SEC_ARR(geo.families).map(f => ({ ...f, x: secSnap(f.x, g), y: secSnap(f.y, g), w: Math.max(g, secSnap(f.w, g)), h: Math.max(g, secSnap(f.h, g)) }));
  const edges = SEC_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [secSnap(x, g), secSnap(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: secSnap(e.lbl.x, g), y: secSnap(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: secSnap(geo.bounds.x, g), y: secSnap(geo.bounds.y, g), w: Math.max(g, secSnap(geo.bounds.w, g)), h: Math.max(g, secSnap(geo.bounds.h, g)) };
  return { ...geo, nodes, byId, families, edges, bounds };
}
const secLeg = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const secWrap = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

const secM_clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const secM_sty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const secM_waapi = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function secM_along(pts, u) {
  if (!pts || !pts.length) return null;
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
    segs.push(l); total += l;
  }
  if (!total) return pts[0];
  let d = secM_clamp01(u) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = segs[i] > 0 ? d / segs[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    }
    d -= segs[i];
  }
  return pts[pts.length - 1];
}
function secM_scrubPackets(svg, geo, t, filterFn) {
  const edges = (geo && geo.edges) || [];
  const edgeByIdx = new Map(edges.map((e, i) => [String(i), e]));
  const reset = t >= 0.999 || t <= 0.001;
  svg.querySelectorAll('.flow-packets .tour-packet').forEach((pkt, pi) => {
    const idx = pkt.getAttribute('data-i');
    const e = idx != null ? edgeByIdx.get(idx) : edges[pi];
    const pts = e && (e.pts || (e.p1 && e.p2 ? [e.p1, e.p2] : null));
    if (reset || !pts || (filterFn && !filterFn(e))) {
      secM_sty(pkt, 'opacity', '');
      pkt.removeAttribute('transform');
      return;
    }
    const phase = secM_clamp01((t * 1.4 - (pi % 4) * 0.08) % 1);
    const pt = secM_along(pts, phase);
    if (pt) {
      pkt.setAttribute('transform', `translate(${r2(pt[0])} ${r2(pt[1])})`);
      secM_sty(pkt, 'opacity', String(r2(Math.sin(phase * Math.PI) * 0.9 + 0.1)));
    }
  });
}
function secM_flowEnter(svg, opts, duration = 480) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.family').forEach((el, i) => {
    const a = secM_waapi(el, [{ opacity: 0 }, { opacity: 1 }], { duration: Math.round(duration * 0.8), delay: i * 35, fill: 'backwards' });
    if (a) anims.push(a);
  });
  svg.querySelectorAll('.node').forEach((el, i) => {
    const a = secM_waapi(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 30, 360), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function secM_flowScrub(svg, geo, t) {
  if (!svg) return;
  const u = secM_clamp01(t), reset = u >= 0.999;
  const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
  const nOrder = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    const p = nOrder.has(id) ? nOrder.get(id) : 0;
    const f = reset ? 1 : secM_clamp01((u - p * 0.45) / 0.35);
    secM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const p = i / Math.max(1, edges.length);
    const f = reset ? 1 : secM_clamp01((u - p * 0.5) / 0.35);
    secM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
  });
  secM_scrubPackets(svg, geo, u);
}
function secM_focusInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
      el.classList.remove('um-wave');
      secM_sty(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    secM_sty(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    secM_sty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}

const SEC_PRIMS = {
  actor: PRIMITIVES.actorSilh(),
  openStore: PRIMITIVES.openStore(),
  shield: PRIMITIVES.shield({ apex: 15 }),
  hex: PRIMITIVES.elongatedHex({ point: 14 }),
  win: PRIMITIVES.wireframeWin({ barH: 15 }),
  cylinder: PRIMITIVES.cylinder({ ryRatio: 0.14 }),
  doc: PRIMITIVES.foldedDoc({ fold: 12 }),
  chamfer: PRIMITIVES.chamferRect({ ch: 10, corners: 'all' }),
  stadium: PRIMITIVES.stadium(),
  circle: {
    out: ({ x, y, w, h }, d = 0) => {
      const rx = Math.max(1, w / 2 + d), ry = Math.max(1, h / 2 + d), cx = x + w / 2, cy = y + h / 2;
      return `M${r2(cx - rx)} ${r2(cy)}A${r2(rx)} ${r2(ry)} 0 1 0 ${r2(cx + rx)} ${r2(cy)}A${r2(rx)} ${r2(ry)} 0 1 0 ${r2(cx - rx)} ${r2(cy)}Z`;
    },
    inset: ({ x, y, w, h }, side, t) => {
      const rx = w / 2, ry = h / 2;
      if (side === 'L' || side === 'R') {
        const u = Math.min(1, Math.abs(t - y - ry) / Math.max(1, ry));
        return rx * (1 - Math.sqrt(Math.max(0, 1 - u * u)));
      }
      const u = Math.min(1, Math.abs(t - x - rx) / Math.max(1, rx));
      return ry * (1 - Math.sqrt(Math.max(0, 1 - u * u)));
    },
    face: ({ y, h }) => [y + 6, y + h - 6],
    det: ({ x, y, w, h }, stroke) => {
      const rx = Math.max(4, w / 2 - 4), ry = Math.max(4, h / 2 - 4);
      return `<ellipse cx="${r2(x + w / 2)}" cy="${r2(y + h / 2)}" rx="${r2(rx)}" ry="${r2(ry)}" fill="none" stroke="${stroke}" stroke-width="1" opacity="0.55" class="n-det n-accent"/>`;
    },
  },
};
const secPrimOf = n => (n && n.prim && SEC_PRIMS[n.prim]) || null;

const SEC_CARD = { px: 12, lh: 15, sub: 10, slh: 13, padX: 14, padY: 9, minW: 142, maxW: 256 };
function secCardParts(n) {
  const extraX = (n.prim === 'hex' || n.prim === 'circle' ? 22 : n.prim === 'stadium' ? 14 : 0) + (n.glyph ? 14 : 0);
  const padTop = n.prim === 'win' ? 18 : n.prim === 'cylinder' ? 13 : n.prim === 'actor' ? 16 : n.prim === 'circle' ? 12 : SEC_CARD.padY;
  const padBot = n.prim === 'cylinder' ? 12 : n.prim === 'shield' ? 15 : n.prim === 'circle' ? 12 : SEC_CARD.padY;
  const max = SEC_CARD.maxW - 2 * SEC_CARD.padX - extraX;
  const ls = secWrap(elName(n), SEC_CARD.px, Math.max(60, max), 2);
  const tag = SEC_HAS(n.tag) ? fit(String(n.tag), SEC_CARD.sub, Math.max(40, max)) : '';
  const sub = SEC_HAS(n.sub) ? fit(String(n.sub), SEC_CARD.sub, Math.max(40, max)) : '';
  const badge = SEC_HAS(n.badge) ? String(n.badge) : '';
  const bw = badge ? Math.ceil(textW(badge, 9) + 12) : 0;
  const tw = Math.max(widest(ls, l => textW(l, SEC_CARD.px)), tag ? textW(tag, SEC_CARD.sub) + (bw ? bw + 6 : 0) : bw, sub ? textW(sub, SEC_CARD.sub) : 0);
  const w = Math.ceil(Math.min(SEC_CARD.maxW + extraX, Math.max(SEC_CARD.minW, tw + 2 * SEC_CARD.padX + extraX)));
  const h = Math.ceil(padTop + padBot + (tag || badge ? SEC_CARD.slh + 2 : 0) + ls.length * SEC_CARD.lh + (sub ? SEC_CARD.slh + 2 : 0));
  return { ls, tag, sub, badge, bw, w, h, padTop, padBot, P0: secPrimOf(n) };
}
function secCardOut(n, d = 0) {
  const P0 = secPrimOf(n);
  return P0 ? P0.out(n, d) : boxOut(8)(n, d);
}
function secCardFace(n) {
  const P0 = secPrimOf(n);
  return P0 ? P0.face(n) : [n.y, n.y + n.h];
}
function secCardInset(n, s, t) {
  const P0 = secPrimOf(n);
  return P0 ? P0.inset(n, s, t) : SHAPE.box.inset(n, s, t);
}

SHAPE['sec-card'] = {
  size: n => { const p = secCardParts(n); return { w: p.w, h: p.h }; },
  out: (n, d = 0) => secCardOut(n, d),
  face: n => secCardFace(n),
  inset: (n, s, t) => secCardInset(n, s, t),
  draw(n) {
    const P = secCardParts(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-border-2)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const dash = n.dashed ? ' stroke-dasharray="5 3"' : '';
    const out = secCardOut(n, 0);
    const leftPad = SEC_CARD.padX + (n.prim === 'hex' || n.prim === 'circle' ? 12 : n.prim === 'stadium' ? 6 : 0);
    const rightPad = SEC_CARD.padX + (n.prim === 'hex' || n.prim === 'circle' ? 12 : n.prim === 'stadium' ? 6 : 0);
    const max = Math.max(40, w - leftPad - rightPad);
    let ty = y + P.padTop;
    const parts = [];
    if (n.stacked) {
      parts.push(`<path d="${secCardOut({ ...n, x: x + 4, y: y + 4 }, 0)}" class="n-stack" stroke="${stroke}"/>`);
    }
    parts.push(`<path d="${out}" class="n-mask"/>`);
    if (n.prim === 'openStore') {
      parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" fill="${fill}"/>`);
      parts.push(`<path d="${out}" class="n-body" fill="none" stroke="${stroke}"${dash}/>`);
    } else {
      parts.push(`<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${dash}/>`);
    }
    if (P.P0 && P.P0.det) parts.push(P.P0.det(n, stroke, fill));
    if (n.jaggedThreat) {
      const sx = x + w - 14, sy = y + 12;
      parts.push(`<path d="M${r2(sx)} ${r2(sy - 7)}L${r2(sx + 2.2)} ${r2(sy - 2.2)}L${r2(sx + 7)} ${r2(sy)}L${r2(sx + 2.2)} ${r2(sy + 2.2)}L${r2(sx)} ${r2(sy + 7)}L${r2(sx - 2.2)} ${r2(sy + 2.2)}L${r2(sx - 7)} ${r2(sy)}L${r2(sx - 2.2)} ${r2(sy - 2.2)}Z" fill="color-mix(in srgb, ${accent} 25%, var(--um-panel))" stroke="${accent}" stroke-width="1.2" class="n-accent"/>`);
    }
    if (n.flameAccent) {
      const fx = x + 12, fy = y + h - 10;
      parts.push(`<path d="M${r2(fx)} ${r2(fy + 3)}c-2.8 0-4.2-2-3.4-4.6c.4-1.3 1.4-2.1 2-3.4c.5 1 .4 2 1.2 2.4c.2-1.5 1-2.8 2.2-3.8c.2 1.8 1.6 3.1 1.6 5.2c0 2.3-1.4 4.2-3.6 4.2Z" fill="color-mix(in srgb, ${accent} 25%, var(--um-panel))" stroke="${accent}" stroke-width="1.2" class="n-accent"/>`);
    }
    if (n.glyph) {
      const gx = x + w - rightPad - 10 - (n.jaggedThreat ? 14 : 0);
      const gy = y + (n.prim === 'win' ? 18 : n.prim === 'cylinder' ? 12 : 7);
      parts.push(`<g class="n-glyph">${drawPackGlyph(n.glyph, gx, gy, 13, { color: accent, className: n.accentGlyph ? 'n-accent' : '' })}</g>`);
    }
    if (!P.P0?.det && !n.jaggedThreat && !n.flameAccent && !n.accentGlyph) {
      parts.push(`<rect x="${r2(x + (n.prim === 'hex' ? 10 : 1))}" y="${r2(y + 6)}" width="3" height="${r2(Math.max(8, h - 12))}" rx="1.5" fill="${accent}" class="n-accent"/>`);
    }
    if (P.tag || P.badge) {
      const tagMax = max - (P.bw ? P.bw + 6 : 0) - (n.glyph ? 14 : 0);
      if (P.tag) parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 9.5)}" class="c-st" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(fit(P.tag, 9.5, Math.max(24, tagMax)))}</text>`);
      if (P.badge) {
        const bx = x + w - rightPad - P.bw - (n.glyph ? 14 : 0) - (n.jaggedThreat ? 14 : 0);
        parts.push(`<rect x="${r2(bx)}" y="${r2(ty - 1)}" width="${P.bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${accent}" stroke-width="1"${n.badgeAccent ? ' class="n-accent"' : ''}/>`);
        parts.push(`<text x="${r2(bx + P.bw / 2)}" y="${r2(ty + 8.5)}" text-anchor="middle" class="badge-tx" fill="${accent}" style="font:700 8.5px var(--um-mono, monospace)">${esc(P.badge)}</text>`);
      }
      ty += SEC_CARD.slh + 2;
    }
    P.ls.forEach((l, i) => {
      parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 11.5)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${SEC_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, SEC_CARD.px, max - (!P.tag && !P.badge && n.glyph ? 14 : 0)))}</text>`);
      ty += SEC_CARD.lh;
    });
    if (P.sub) parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 10.5)}" class="c-sub" fill="var(--um-muted)" style="font:400 ${SEC_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, SEC_CARD.sub, max))}</text>`);
    return `<g class="node sec-card" data-id="${esc(n.id)}" data-shape="sec-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['sec-card'].ports = (n, side, k = 1) => portsOn(SHAPE['sec-card'], n, side, k);

SHAPE['sec-boundary'] = {
  titleLh: 16,
  frame: f => {
    const stroke = f.strokeVar || 'var(--um-rose)';
    const boxPath = f.wavy
      ? `<path class="family-box" d="${PRIMITIVES.wavyBoundary({ amp: 3 }).out(f, 0)}" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.3' : '0'}" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="${f.dashed !== false ? '7 4' : 'none'}"/>`
      : `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="8" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.3' : '0'}" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="${f.dashed !== false ? '7 4' : 'none'}"/>`;
    const gSvg = f.glyph ? drawPackGlyph(f.glyph, f.x + f.w - 22, f.y + 7, 13, { color: stroke }) : '';
    return boxPath + gSvg
      + brLines(labelOr(f.title, elName(f))).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="${f.titleVar || 'var(--um-text)'}" style="font:600 11.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11.5, Math.max(24, f.w - 38)))}</text>`).join('');
  },
};

function secBuildBoxes(model, view, boxTypes, boxShape = 'sec-boundary', extra = _n => ({})) {
  const I = secIdx(model), shown = [...new Set(SEC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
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

function secEdits(defaultNode, defaultLine) {
  return {
    add(model, view, entry, label, at) {
      const type = (entry && entry.type) || defaultNode;
      const id = secFreeId(model, type.split('.').pop());
      const sel = SEC_ARR(at && at.sel).find(Boolean);
      const I = secIdx(model);
      const parent = sel && I.at.has(sel) ? sel : undefined;
      const vid = SEC_OBJ(view) ? view.id : (typeof view === 'string' ? view : undefined);
      return [{ op: 'add', element: { id, type, label: SEC_HAS(label) ? label : kindWord(type), ...(SEC_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: vid }];
    },
    connect(model, _view, from, to, _at, line) {
      if (from === to) return null;
      const I = secIdx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must be elements of the model' };
      const type = (line && line.type) || defaultLine;
      return [{ op: 'add', element: { id: secFreeId(model, `${from}-${to}`), type, from, to, ...(line && line.label ? { label: line.label } : {}) } }];
    },
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
  };
}

/* ============================================================================
   7. sec.threat-model — STRIDE + Trust Boundaries + Attack Paths
   ============================================================================ */
const SEC_STRIDE = ['S', 'T', 'R', 'I', 'D', 'E', 'SPOOFING', 'TAMPERING', 'REPUDIATION', 'INFORMATION DISCLOSURE', 'DENIAL OF SERVICE', 'ELEVATION OF PRIVILEGE'];
const SEC_SEV_TOK = { critical: '--um-rose', high: '--um-orange', medium: '--um-amber', low: '--um-green' };
const SEC_TM_RULES = {
  'stride-category': 'threats specify a valid STRIDE category (S/T/R/I/D/E)',
  'trust-boundary-crossing': 'data flows crossing trust boundaries should be encrypted and authenticated',
  'unmitigated-threat': 'critical/high threats should link to a mitigation or be marked mitigated',
};
function secTmGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = secBuildBoxes(model, view, new Set(['sec.TrustBoundary']), 'sec-boundary', n => ({
    title: `${elName(n)}${SEC_P(n).zone ? ` [${SEC_P(n).zone}]` : ' [Trust Boundary]'}`,
    wavy: true,
    glyph: 'lock',
    strokeVar: 'var(--um-rose)',
    fillVar: 'color-mix(in srgb, var(--um-rose) 5%, var(--um-panel))',
  }));
  const shownSet = new Set(shown), P = id => (SEC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = SEC_P(n), sev = String(p.severity || '').toLowerCase();
    const isThreat = n.type === 'sec.Threat', isMit = n.type === 'sec.Mitigation', isStore = n.type === 'sec.DataStore' || n.type === 'sec.Asset';
    const isActor = n.type === 'sec.Actor', isProc = !isThreat && !isMit && !isStore && !isActor;
    const tok = isThreat ? (SEC_SEV_TOK[sev] || '--um-rose') : isMit ? '--um-green' : isStore ? '--um-violet' : isActor ? '--um-slate' : '--um-cyan';
    const badge = isThreat ? (p.stride ? String(p.stride).toUpperCase().slice(0, 3) : 'THR') : isMit ? 'CTRL' : sev ? sev.toUpperCase() : '';
    const prim = isActor ? 'actor' : isStore ? 'openStore' : isMit ? 'shield' : isThreat ? 'chamfer' : isProc ? 'circle' : undefined;
    const glyph = isActor ? 'actor' : isThreat ? 'skull' : isMit ? 'shield' : isStore ? 'bronze' : 'auto';
    const d = {
      id, label: elName(n), type: n.type || 'sec.Process', k: isThreat ? 'security' : isStore ? 'database' : 'backend',
      shape: 'sec-card', prim, glyph, jaggedThreat: isThreat, accentGlyph: isMit || isThreat,
      tag: kindWord(n.type || 'sec.Process'), badge,
      sub: isThreat ? [sev || 'high', p.mitigated ? 'mitigated' : 'open'].join(' · ') : SEC_HAS(p.zone) ? String(p.zone) : '',
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      dashed: isActor || (isThreat && !p.mitigated),
      aria: `${secWord('Process', n)} ${elName(n)}${p.stride ? `, STRIDE ${p.stride}` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['sec-card'].size(d) };
  });
  const edges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const atk = e.type === 'sec.AttackPath', mit = e.type === 'sec.Mitigates', lw = secLineWord('Data Flow', e);
    const lbl = [SEC_HAS(e.label) ? e.label : '', SEC_P(e).protocol].filter(SEC_HAS).join(' ') || undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'sec.DataFlow', from: e.from, to: e.to,
      label: lbl,
      style: atk ? 'security' : mit ? 'added' : undefined,
      end: { from: 'none', to: atk ? 'arrow' : 'open', ...(atk || mit ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 56, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    secLeg('<path d="M2 8Q6 4 10 8T18 8T26 8" fill="none" stroke="var(--um-rose)" stroke-width="1.4" stroke-dasharray="3 2"/>', 'Trust boundary', 'Privilege or network trust zone'),
    secLeg('<path d="M14 2L5 5V9C5 12 8.5 14 14 15C19.5 14 23 12 23 9V5Z" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Mitigation shield', 'Security control interrupting threat'),
    secLeg('<path d="M2 8H19" stroke="var(--um-rose)" stroke-width="1.4" stroke-dasharray="3 2"/><path d="M18 4L25 8L18 12Z" fill="var(--um-rose)"/>', 'Attack path', 'Adversary exploitation path'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, secGridVal(model, view));
}

registerDiagramType('sec.threat-model', {
  title: 'STRIDE threat model',
  pack: 'sec',
  untyped: 'Process',
  untypedLine: 'Data Flow',
  elements: ['sec.TrustBoundary', 'sec.Actor', 'sec.Process', 'sec.DataStore', 'sec.Asset', 'sec.Threat', 'sec.Mitigation'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'sec.DataFlow', label: 'Data Flow' }, { type: 'sec.AttackPath', label: 'Attack Path' }, { type: 'sec.Mitigates', label: 'Mitigates' }],
  props: {
    'sec.TrustBoundary': [{ key: 'zone', label: 'Zone', kind: 'enum', options: ['internet', 'dmz', 'internal', 'restricted'] }],
    'sec.Threat': [
      { key: 'stride', label: 'STRIDE', kind: 'enum', options: ['S', 'T', 'R', 'I', 'D', 'E'] },
      { key: 'severity', label: 'Severity', kind: 'enum', options: ['critical', 'high', 'medium', 'low'] },
      { key: 'mitigated', label: 'Mitigated', kind: 'bool' },
    ],
    'sec.DataFlow': [{ key: 'protocol', label: 'Protocol', kind: 'text' }, { key: 'encrypted', label: 'Encrypted', kind: 'bool' }, { key: 'authenticated', label: 'Authenticated', kind: 'bool' }],
    'sec.AttackPath': [],
    'sec.Mitigates': [],
  },
  boxes: (model, view) => secBuildBoxes(model, view, new Set(['sec.TrustBoundary'])).boxes,
  flowRole: (e, model) => (!SEC_OBJ(e) ? null : e.type === 'sec.Mitigates' || [e.from, e.to].some(id => secIdx(model).at.get(id)?.type === 'sec.DataStore') ? 'dep' : 'branch'),
  zoneOf: x => (!SEC_OBJ(x) ? null : x.type === 'sec.Actor' ? 'first' : x.type === 'sec.DataStore' ? 'under' : null),
  layout: secTmGeo,
  validate(model, view) {
    const out = [], I = secIdx(model), shown = new Set(SEC_ARR(view && view.nodeIds));
    const mitTargets = new Set(I.edges.filter(e => !isGone(e) && e.type === 'sec.Mitigates').map(e => e.to));
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'sec.Threat') return;
      const p = SEC_P(n), st = String(p.stride || '').toUpperCase();
      if (p.stride != null && !SEC_STRIDE.includes(st)) out.push({ level: 'warning', rule: 'stride-category', path: `nodes[${i}].props.stride`, ids: [n.id], message: `stride-category: threat "${elName(n)}" STRIDE ${jsonText(p.stride)} is not S/T/R/I/D/E` });
      const sev = String(p.severity || 'high').toLowerCase();
      if ((sev === 'critical' || sev === 'high') && p.mitigated !== true && !mitTargets.has(n.id)) out.push({ level: 'warning', rule: 'unmitigated-threat', path: `nodes[${i}]`, ids: [n.id], message: `unmitigated-threat: ${sev} threat "${elName(n)}" has no mitigation` });
    });
    SEC_ARR(model && model.edges).forEach((e, i) => {
      if (!SEC_OBJ(e) || isGone(e) || !shown.has(e.from) || !shown.has(e.to) || e.type !== 'sec.DataFlow') return;
      const fn = I.at.get(e.from), tn = I.at.get(e.to), p = SEC_P(e);
      if (fn && tn && fn.parent !== tn.parent && (p.encrypted === false || p.authenticated === false)) {
        out.push({ level: 'warning', rule: 'trust-boundary-crossing', path: `edges[${i}]`, ids: [e.id, e.from, e.to], message: `trust-boundary-crossing: flow "${e.id}" crosses trust boundary unencrypted or unauthenticated` });
      }
    });
    return out;
  },
  rules: SEC_TM_RULES,
  word: secWordHook('Process'),
  rows: secRowsHook(['stride', 'severity', 'mitigated', 'zone']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a STRIDE threat model of ${secPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Process', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    controls: ['attack-sim'],
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 460); },
    interact: secM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = secM_clamp01(t), reset = u >= 0.999;
      const byId = new Map(((geo && geo.nodes) || []).map(n => [n.id, n]));
      const edges = (geo && geo.edges) || [];
      const mitIds = new Set([...byId.values()].filter(n => n.type === 'sec.Mitigation').map(n => n.id));
      const mitigatedTargets = new Set(edges.filter(e => e.type === 'sec.Mitigates' && (mitIds.has(e.from) || mitIds.has(e.to))).flatMap(e => [e.from, e.to]));
      svg.querySelectorAll('.family').forEach(el => {
        el.classList.toggle('um-wave', !reset && u >= 0.18 && u <= 0.65);
        secM_sty(el, 'opacity', String(reset ? 1 : r2(0.45 + 0.55 * secM_clamp01(u / 0.35))));
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = byId.get(id);
        if (reset) {
          el.classList.remove('um-wave', 'um-trip');
          secM_sty(el, 'opacity', '1');
          return;
        }
        const nt = n ? n.type : '';
        const win = nt === 'sec.Actor' || nt === 'sec.Threat' ? [0.0, 0.35]
          : nt === 'sec.Mitigation' ? [0.42, 0.78]
          : nt === 'sec.DataStore' || nt === 'sec.Asset' ? [0.55, 0.92]
          : [0.22, 0.62];
        const f = secM_clamp01((u - win[0]) / Math.max(0.05, win[1] - win[0]));
        const hot = u >= win[0] && u <= win[1] + 0.16;
        const deflected = nt === 'sec.Mitigation' || mitigatedTargets.has(id);
        el.classList.toggle('um-wave', hot && !deflected);
        secM_sty(el, 'opacity', String(r2(0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        const isAtk = e && e.type === 'sec.AttackPath';
        const isMit = e && e.type === 'sec.Mitigates';
        if (reset) {
          el.classList.remove('um-attack-edge', 'um-wave');
          secM_sty(el, 'opacity', '1');
          return;
        }
        const f = isMit ? secM_clamp01((u - 0.45) / 0.35) : secM_clamp01((u - 0.12) / 0.55);
        el.classList.toggle('um-attack-edge', Boolean(isAtk && u > 0.1 && u < 0.88));
        el.classList.toggle('um-wave', Boolean(isMit && u > 0.45 && u < 0.92));
        secM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
      secM_scrubPackets(svg, geo, u);
    },
    simulate(svg, geo, on, opts) {
      if (!svg) return null;
      if (!on) {
        svg.querySelectorAll('.um-attack-edge,.um-wave').forEach(el => el.classList.remove('um-attack-edge', 'um-wave'));
        svg.querySelectorAll('.node[data-id],.edge-g,.family').forEach(el => secM_sty(el, 'opacity', ''));
        return null;
      }
      const edges = (geo && geo.edges) || [];
      const anims = [];
      const dur = Math.round(2200 / Math.max(0.25, (opts && opts.speed) || 1));
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        if (!e) return;
        if (e.type === 'sec.AttackPath') el.classList.add('um-attack-edge');
        const path = el.querySelector('.edge');
        if (path && typeof path.animate === 'function' && (!opts || !opts.still)) {
          anims.push(path.animate([{ strokeDashoffset: '24' }, { strokeDashoffset: '0' }], { duration: dur, iterations: Infinity }));
        }
      });
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const a = (!opts || !opts.still) ? secM_waapi(el, [{ opacity: 0.72 }, { opacity: 1 }, { opacity: 0.72 }], { duration: dur, delay: (i % 5) * 140, iterations: Infinity }) : null;
        if (a) anims.push(a);
      });
      return { cancel() { anims.forEach(a => a && a.cancel && a.cancel()); svg.querySelectorAll('.um-attack-edge').forEach(el => el.classList.remove('um-attack-edge')); } };
    },
    story(model, viewId) {
      const I = secIdx(model);
      const v = SEC_ARR(model && model.views).find(x => x && x.id === viewId) || SEC_ARR(model && model.views)[0];
      const shown = new Set(SEC_ARR(v && v.nodeIds));
      const nodes = [...shown].map(id => I.at.get(id)).filter(Boolean);
      const actors = nodes.filter(n => n.type === 'sec.Actor' || n.type === 'sec.Threat').map(n => n.id);
      const bounds = nodes.filter(n => n.type === 'sec.TrustBoundary').map(n => n.id);
      const mits = nodes.filter(n => n.type === 'sec.Mitigation').map(n => n.id);
      const assets = nodes.filter(n => n.type === 'sec.DataStore' || n.type === 'sec.Asset' || n.type === 'sec.Process').map(n => n.id);
      const steps = [
        actors.length ? { focus: actors, title: 'Threat Entry & Actors', caption: `${secPlural(actors.length, 'threat vector')} initiating attack surface probes.` } : null,
        bounds.length ? { focus: [...actors, ...bounds], title: 'Trust Boundary Crossing', caption: `Flows cross ${secPlural(bounds.length, 'trust boundary')} requiring auth & encryption.` } : null,
        (mits.length || assets.length) ? { focus: [...mits, ...assets], title: 'Mitigation & Asset Protection', caption: `${mits.length ? `${secPlural(mits.length, 'control')} deflect threats` : 'Target assets'} across the data store perimeter.` } : null,
      ].filter(Boolean);
      if (!steps.length) return null;
      return { id: `${(v && v.id) || 'threat'}-attack-story`, title: `${labelOr(v && v.title, 'Threat Model')} — Attack Path`, steps };
    },
  },
  edits: secEdits('sec.Process', 'sec.DataFlow'),
});

/* ============================================================================
   8. infra.k8s — Kubernetes Topology
   ============================================================================ */
const SEC_K8S_BOXES = new Set(['k8s.Cluster', 'k8s.Namespace']);
const SEC_K8S_TOK = {
  'k8s.Ingress': '--um-green', 'k8s.Service': '--um-cyan', 'k8s.Deployment': '--um-accent',
  'k8s.StatefulSet': '--um-accent', 'k8s.Pod': '--um-cyan', 'k8s.ConfigMap': '--um-amber',
  'k8s.Secret': '--um-rose', 'k8s.PVC': '--um-violet', 'k8s.HPA': '--um-orange',
};
const SEC_K8S_NOTA = {
  'k8s.Ingress': { prim: 'win', glyph: 'ingress' },
  'k8s.Service': { prim: 'hex', glyph: 'lb' },
  'k8s.Deployment': { prim: 'chamfer', glyph: 'auto' },
  'k8s.StatefulSet': { prim: 'chamfer', glyph: 'pod', stacked: true },
  'k8s.Pod': { prim: 'hex', glyph: 'pod' },
  'k8s.PVC': { prim: 'cylinder', glyph: 'bronze' },
  'k8s.ConfigMap': { prim: 'doc', glyph: 'artifact' },
  'k8s.Secret': { prim: 'doc', glyph: 'secret' },
  'k8s.HPA': { prim: 'stadium', glyph: 'hpa', accentGlyph: true },
};
const SEC_K8S_RULES = {
  'k8s-hpa-bounds': 'HPA minReplicas must not exceed maxReplicas',
  'k8s-namespace': 'workload pods/deployments belong in a namespace when namespaces are present',
};
function secK8sGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = secBuildBoxes(model, view, SEC_K8S_BOXES, 'sec-boundary', n => ({
    glyph: n.type === 'k8s.Cluster' ? 'rack' : 'pod',
    strokeVar: n.type === 'k8s.Cluster' ? 'var(--um-border-2)' : 'var(--um-cyan)',
    fillVar: 'color-mix(in srgb, var(--um-cyan) 4%, var(--um-panel))',
  }));
  const shownSet = new Set(shown), P = id => (SEC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = SEC_P(n), tok = SEC_K8S_TOK[n.type] || '--um-cyan';
    const nota = SEC_K8S_NOTA[n.type] || SEC_K8S_NOTA['k8s.Pod'];
    const badge = n.type === 'k8s.HPA' && p.maxReplicas ? `${p.minReplicas ?? 1}..${p.maxReplicas}` : n.type === 'k8s.StatefulSet' ? '0-1-2' : p.replicas ? `${p.replicas}x` : '';
    const sub = n.type === 'k8s.Service' ? (p.serviceType || 'ClusterIP') : n.type === 'k8s.PVC' ? (p.size || 'PersistentVolume') : (p.image || p.host || '');
    const d = {
      id, label: elName(n), type: n.type || 'k8s.Pod', k: 'cloud', shape: 'sec-card',
      prim: nota.prim, glyph: nota.glyph, stacked: !!nota.stacked, accentGlyph: !!nota.accentGlyph,
      badgeAccent: n.type === 'k8s.HPA',
      tag: kindWord(n.type || 'k8s.Pod').toUpperCase(), badge, sub,
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${secWord('Pod', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['sec-card'].size(d) };
  });
  const edges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = secLineWord('Routes To', e), lbl = secEdgeLbl(e);
    return {
      id: e.id, _id: e.id, type: e.type || 'k8s.RoutesTo', from: e.from, to: e.to,
      label: lbl,
      end: { from: 'none', to: e.type === 'k8s.Mounts' || e.type === 'k8s.Reads' ? 'open' : 'arrow', ...(e.type === 'k8s.Scales' || e.type === 'k8s.Reads' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  function secEdgeLbl(e) { const p = SEC_P(e); return [SEC_HAS(e.label) ? e.label : '', p.port ? `:${p.port}` : ''].filter(SEC_HAS).join(' ') || undefined; }
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 50, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    secLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Ingress', 'Cluster ingress gateway'),
    secLeg('<path d="M6 2H22L26 8L22 14H6L2 8Z" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Service / Pod', 'CNCF Kubernetes workload hex'),
    secLeg('<ellipse cx="14" cy="4.5" rx="9" ry="2.5" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.4"/><path d="M5 4.5V12A9 2.5 0 0 0 23 12V4.5" fill="none" stroke="var(--um-violet)" stroke-width="1.4"/>', 'PVC / Storage', 'Persistent storage claim'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, secGridVal(model, view));
}

registerDiagramType('infra.k8s', {
  title: 'Kubernetes architecture',
  pack: 'sec',
  untyped: 'Pod',
  untypedLine: 'Routes To',
  elements: ['k8s.Cluster', 'k8s.Namespace', 'k8s.Ingress', 'k8s.Service', 'k8s.Deployment', 'k8s.StatefulSet', 'k8s.Pod', 'k8s.HPA', 'k8s.PVC', 'k8s.ConfigMap', 'k8s.Secret'].map(type => ({ type, label: kindWord(type) })),
  lines: ['k8s.RoutesTo', 'k8s.Selects', 'k8s.Mounts', 'k8s.Scales', 'k8s.Reads'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'k8s.Service': [{ key: 'serviceType', label: 'Service Type', kind: 'enum', options: ['ClusterIP', 'NodePort', 'LoadBalancer'] }],
    'k8s.Deployment': [{ key: 'replicas', label: 'Replicas', kind: 'number' }, { key: 'image', label: 'Image', kind: 'text' }],
    'k8s.HPA': [{ key: 'minReplicas', label: 'Min Replicas', kind: 'number' }, { key: 'maxReplicas', label: 'Max Replicas', kind: 'number' }],
    'k8s.PVC': [{ key: 'size', label: 'Storage Size', kind: 'text' }],
    'k8s.RoutesTo': [{ key: 'port', label: 'Port', kind: 'number' }],
  },
  boxes: (model, view) => secBuildBoxes(model, view, SEC_K8S_BOXES).boxes,
  flowRole: e => (!SEC_OBJ(e) ? null : ['k8s.Mounts', 'k8s.Reads', 'k8s.Scales'].includes(e.type) ? 'dep' : 'branch'),
  zoneOf: x => (!SEC_OBJ(x) ? null : x.type === 'k8s.Ingress' ? 'first' : ['k8s.PVC', 'k8s.ConfigMap', 'k8s.Secret', 'k8s.HPA'].includes(x.type) ? 'under' : null),
  layout: secK8sGeo,
  validate(model, view) {
    const out = [], I = secIdx(model), shown = new Set(SEC_ARR(view && view.nodeIds));
    const hasNs = [...shown].some(id => I.at.get(id)?.type === 'k8s.Namespace');
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = SEC_P(n);
      if (n.type === 'k8s.HPA' && Number.isFinite(p.minReplicas) && Number.isFinite(p.maxReplicas) && p.minReplicas > p.maxReplicas) {
        out.push({ level: 'error', rule: 'k8s-hpa-bounds', path: `nodes[${i}].props`, ids: [n.id], message: `k8s-hpa-bounds: HPA "${elName(n)}" minReplicas (${p.minReplicas}) > maxReplicas (${p.maxReplicas})` });
      }
      if (hasNs && ['k8s.Pod', 'k8s.Deployment', 'k8s.StatefulSet'].includes(n.type) && !n.parent) {
        out.push({ level: 'warning', rule: 'k8s-namespace', path: `nodes[${i}].parent`, ids: [n.id], message: `k8s-namespace: workload "${elName(n)}" has no namespace` });
      }
    });
    return out;
  },
  rules: SEC_K8S_RULES,
  word: secWordHook('Pod'),
  rows: secRowsHook(['serviceType', 'replicas', 'image', 'minReplicas', 'maxReplicas', 'size']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Kubernetes topology of ${secPlural(ids.length, 'resource')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Pod', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 460); },
    interact: secM_focusInteract,
    scrub: secM_flowScrub,
  },
  edits: secEdits('k8s.Pod', 'k8s.RoutesTo'),
});

/* ============================================================================
   9. infra.network — VPC / Subnets / Routing / Firewall / Peering
   ============================================================================ */
const SEC_NET_BOXES = new Set(['net.Region', 'net.VPC', 'net.Subnet']);
const SEC_CIDR_RE = /^\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}$/;
const SEC_NET_RULES = {
  'net-cidr': 'VPCs and subnets declare a valid IPv4 CIDR block',
  'net-subnet-tier': 'subnet tier is public, private or isolated',
};
const SEC_NET_NOTA = {
  'net.Firewall': { prim: 'chamfer', glyph: 'firewall', flameAccent: true },
  'net.Router': { prim: 'circle', glyph: 'router', accentGlyph: true },
  'net.LoadBalancer': { prim: 'hex', glyph: 'lb', accentGlyph: true },
  'net.Gateway': { prim: 'stadium', glyph: 'ingress', accentGlyph: true },
  'net.Endpoint': { prim: 'win', glyph: 'rack' },
};
function secNetGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = secBuildBoxes(model, view, SEC_NET_BOXES, 'sec-boundary', n => {
    const p = SEC_P(n), tier = String(p.tier || '').toLowerCase();
    const tok = tier === 'public' ? '--um-green' : tier === 'isolated' ? '--um-rose' : n.type === 'net.VPC' ? '--um-zone-vpc, var(--um-cyan)' : '--um-amber';
    return {
      title: `${elName(n)}${p.cidr ? ` (${p.cidr})` : ''}${tier ? ` [${tier}]` : ''}`,
      wavy: n.type === 'net.VPC' || tier === 'isolated',
      glyph: n.type === 'net.VPC' ? 'lock' : 'router',
      strokeVar: `var(${tok})`,
      fillVar: `color-mix(in srgb, var(${tok}) 5%, var(--um-panel))`,
      dashed: n.type === 'net.Subnet' || n.type === 'net.Region' || n.type === 'net.VPC',
    };
  });
  const shownSet = new Set(shown), P = id => (SEC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = SEC_P(n);
    const tok = n.type === 'net.Firewall' ? '--um-rose' : n.type === 'net.Gateway' || n.type === 'net.LoadBalancer' ? '--um-green' : n.type === 'net.Router' ? '--um-amber' : '--um-cyan';
    const nota = SEC_NET_NOTA[n.type] || SEC_NET_NOTA['net.Endpoint'];
    const d = {
      id, label: elName(n), type: n.type || 'net.Endpoint', k: n.type === 'net.Firewall' ? 'security' : 'cloud', shape: 'sec-card',
      prim: nota.prim, glyph: nota.glyph, flameAccent: !!nota.flameAccent, accentGlyph: !!nota.accentGlyph,
      tag: kindWord(n.type || 'net.Endpoint'), badge: p.cidr ? String(p.cidr) : '', sub: [p.az, p.nextHop].filter(SEC_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${secWord('Endpoint', n)} ${elName(n)}${p.cidr ? ` ${p.cidr}` : ''}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['sec-card'].size(d) };
  });
  const edges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const p = SEC_P(e), block = e.type === 'net.Blocks', lw = secLineWord('Route', e);
    const lbl = [SEC_HAS(e.label) ? e.label : '', p.cidr].filter(SEC_HAS).join(' ') || undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'net.Route', from: e.from, to: e.to,
      label: lbl,
      style: block ? 'security' : e.type === 'net.Peering' || e.type === 'net.Tunnel' ? 'dashed' : undefined,
      end: { from: e.type === 'net.Peering' ? 'open' : 'none', to: 'open', ...(e.type === 'net.Peering' || e.type === 'net.Tunnel' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    secLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4" stroke-dasharray="3 2"/>', 'VPC / Subnet', 'Network boundary with CIDR'),
    secLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/><path d="M3 6H25M3 10H25M10 2V6M18 6V10M10 10V14" stroke="var(--um-rose)" stroke-width="1"/>', 'Firewall / NACL', 'Traffic inspection & filtering'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, secGridVal(model, view));
}

registerDiagramType('infra.network', {
  title: 'network & VPC topology',
  pack: 'sec',
  untyped: 'Endpoint',
  untypedLine: 'Route',
  elements: ['net.Region', 'net.VPC', 'net.Subnet', 'net.Gateway', 'net.Firewall', 'net.LoadBalancer', 'net.Router', 'net.Endpoint'].map(type => ({ type, label: kindWord(type) })),
  lines: ['net.Route', 'net.Peering', 'net.Tunnel', 'net.Allows', 'net.Blocks'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'net.VPC': [{ key: 'cidr', label: 'CIDR', kind: 'text' }],
    'net.Subnet': [{ key: 'cidr', label: 'CIDR', kind: 'text' }, { key: 'tier', label: 'Tier', kind: 'enum', options: ['public', 'private', 'isolated'] }, { key: 'az', label: 'AZ', kind: 'text' }],
    'net.Firewall': [{ key: 'rules', label: 'Rules Summary', kind: 'text' }],
    'net.Route': [{ key: 'cidr', label: 'Destination CIDR', kind: 'text' }],
  },
  boxes: (model, view) => secBuildBoxes(model, view, SEC_NET_BOXES).boxes,
  flowRole: e => (!SEC_OBJ(e) ? null : e.type === 'net.Peering' ? 'dep' : 'branch'),
  zoneOf: x => (!SEC_OBJ(x) ? null : x.type === 'net.Gateway' ? 'first' : x.type === 'net.Router' ? 'under' : null),
  layout: secNetGeo,
  validate(model, view) {
    const out = [], shown = new Set(SEC_ARR(view && view.nodeIds));
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = SEC_P(n);
      if ((n.type === 'net.VPC' || n.type === 'net.Subnet') && p.cidr != null && !SEC_CIDR_RE.test(String(p.cidr).trim())) {
        out.push({ level: 'warning', rule: 'net-cidr', path: `nodes[${i}].props.cidr`, ids: [n.id], message: `net-cidr: "${elName(n)}" CIDR ${jsonText(p.cidr)} is not valid IPv4 CIDR` });
      }
      if (n.type === 'net.Subnet' && p.tier != null && !['public', 'private', 'isolated'].includes(String(p.tier).toLowerCase())) {
        out.push({ level: 'warning', rule: 'net-subnet-tier', path: `nodes[${i}].props.tier`, ids: [n.id], message: `net-subnet-tier: subnet "${elName(n)}" tier ${jsonText(p.tier)} should be public, private or isolated` });
      }
    });
    return out;
  },
  rules: SEC_NET_RULES,
  word: secWordHook('Endpoint'),
  rows: secRowsHook(['cidr', 'tier', 'az', 'rules']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a network topology of ${secPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id), cidr = SEC_P(n).cidr; return `${secWord('Endpoint', n)} ${elName(n)}${cidr ? ` (${cidr})` : ''}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 460); },
    interact: secM_focusInteract,
    scrub: secM_flowScrub,
  },
  edits: secEdits('net.Endpoint', 'net.Route'),
});

/* ============================================================================
   10. infra.rack — Physical Datacenter Rack & Hardware Topology
   ============================================================================ */
const SEC_RACK_TOK = { switch: '--um-cyan', router: '--um-green', firewall: '--um-rose', storage: '--um-violet', ups: '--um-amber', pdu: '--um-orange', server: '--um-accent' };
const SEC_RACK_RULES = {
  'rack-u-bounds': 'rack device U range fits within cabinet totalU (1..totalU)',
  'rack-u-overlap': 'two devices in the same rack cabinet cannot occupy overlapping U slots',
};

function secRackHardwareFace(n, tok) {
  const { x, y, w, h } = n, dt = n.deviceType || 'server';
  const cy = y + h / 2, rx = x + w - 82;
  const parts = [];
  if (dt === 'switch') {
    const cnt = Math.min(8, Math.max(4, Math.floor((w - 140) / 9)));
    for (let i = 0; i < cnt; i++) {
      const px = rx - 6 - i * 8;
      if (px > x + 96) parts.push(`<rect x="${r2(px)}" y="${r2(cy - 4)}" width="6" height="8" rx="1" fill="var(--um-stage-bg)" stroke="${tok}" stroke-width="0.9"/>`);
    }
    parts.push(`<circle cx="${r2(x + 10)}" cy="${r2(cy)}" r="2.2" fill="var(--um-green)" class="n-accent"/>`);
  } else if (dt === 'server') {
    for (let i = 0; i < 4; i++) {
      const bx = x + w - 76 - i * 14;
      if (bx > x + 100) parts.push(`<rect x="${r2(bx)}" y="${r2(cy - 5)}" width="11" height="10" rx="1.2" fill="var(--um-panel-2)" stroke="var(--um-border-2)" stroke-width="0.8"/><path d="M${r2(bx + 2)} ${r2(cy)}H${r2(bx + 9)}" stroke="var(--um-muted)" stroke-width="0.8"/>`);
    }
    parts.push(`<circle cx="${r2(x + 11)}" cy="${r2(cy - 3.5)}" r="1.7" fill="var(--um-green)" class="n-accent"/>`);
    parts.push(`<circle cx="${r2(x + 11)}" cy="${r2(cy)}" r="1.7" fill="${tok}" class="n-accent"/>`);
    parts.push(`<circle cx="${r2(x + 11)}" cy="${r2(cy + 3.5)}" r="1.7" fill="var(--um-amber)" class="n-accent"/>`);
  } else if (dt === 'storage') {
    for (let i = 0; i < 6; i++) {
      const bx = x + w - 66 - i * 9;
      if (bx > x + 100) parts.push(`<rect x="${r2(bx)}" y="${r2(cy - 6)}" width="6.5" height="12" rx="1" fill="var(--um-panel-2)" stroke="${tok}" stroke-width="0.8"/>`);
    }
    parts.push(`<circle cx="${r2(x + 10)}" cy="${r2(cy)}" r="2.2" fill="${tok}" class="n-accent"/>`);
  } else if (dt === 'ups') {
    const bw = 34, bx = x + w - 82;
    parts.push(`<rect x="${r2(bx)}" y="${r2(cy - 4.5)}" width="${bw}" height="9" rx="2" fill="var(--um-stage-bg)" stroke="${tok}" stroke-width="1"/>`);
    parts.push(`<rect x="${r2(bx + 1.5)}" y="${r2(cy - 3)}" width="${r2(bw * 0.72)}" height="6" rx="1" fill="${tok}" class="n-accent"/>`);
  } else if (dt === 'pdu') {
    for (let i = 0; i < 5; i++) {
      const ox = x + w - 70 - i * 11;
      if (ox > x + 100) parts.push(`<rect x="${r2(ox)}" y="${r2(cy - 3.5)}" width="7" height="7" rx="1" fill="var(--um-stage-bg)" stroke="${tok}" stroke-width="0.9"/>`);
    }
    parts.push(`<circle cx="${r2(x + 10)}" cy="${r2(cy)}" r="2.2" fill="${tok}" class="n-accent"/>`);
  } else {
    parts.push(`<circle cx="${r2(x + 10)}" cy="${r2(cy)}" r="2.2" fill="${tok}" class="n-accent"/>`);
  }
  return parts.join('');
}

SHAPE['rack-unit'] = {
  draw(n) {
    const { x, y, w, h } = n;
    const tok = n.accentVar || 'var(--um-accent)';
    return `<g class="node rack-unit" data-id="${esc(n.id)}" data-shape="rack-unit" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-mask"/>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-body" fill="color-mix(in srgb, ${tok} 14%, var(--um-panel))" stroke="${tok}"/>`
      + `<rect x="${r2(x + 3)}" y="${r2(y + 3)}" width="3" height="${r2(Math.max(4, h - 6))}" rx="1.5" fill="${tok}"/>`
      + secRackHardwareFace(n, tok)
      + `<text x="${r2(x + 19)}" y="${r2(y + h / 2 + 4)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11px var(--um-mono, monospace)">${esc(fit(elName(n), 11, w - 105))}</text>`
      + `<text x="${r2(x + w - 8)}" y="${r2(y + h / 2 + 3.5)}" text-anchor="end" class="c-st" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(n.uTag || '')}</text>`
      + `</g>`;
  },
};
function secRackGeo({ model, view, pos }) {
  const I = secIdx(model), shown = [...new Set(SEC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const cabinets = shown.filter(id => I.at.get(id).type === 'rack.Cabinet');
  const devices = shown.filter(id => I.at.get(id).type !== 'rack.Cabinet');
  const ord = (a, b) => {
    const pa = SEC_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null, pb = SEC_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[0] - pb[0]) || (pa[1] - pb[1]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  cabinets.sort(ord);
  const cabList = cabinets.length ? cabinets : ['__rack'];
  const byCab = new Map(cabList.map(c => [c, []]));
  devices.forEach(did => {
    const d = I.at.get(did), p = d.parent;
    if (p && byCab.has(p)) byCab.get(p).push(did);
    else byCab.get(cabList[0]).push(did);
  });
  const unitH = 18, cabW = 248, padX = 24, headH = 30, cabGap = 52, down = view.direction === 'down';
  const nodes = [], families = [], order = [], rails = [];
  let cursor = 24;
  cabList.forEach((cid, ci) => {
    const cn = cid === '__rack' ? null : I.at.get(cid);
    const totalU = cn && Number.isFinite(Number(SEC_P(cn).totalU)) && Number(SEC_P(cn).totalU) > 0 ? Math.round(safeNum(SEC_P(cn).totalU, 16, 4, 48)) : 16;
    const devs = byCab.get(cid) || [];
    const usedU = new Set();
    let nextAutoU = 1;
    const devPlacements = devs.map((did, di) => {
      const dn = I.at.get(did), dp = SEC_P(dn);
      const uh = Math.round(safeNum(dp.uHeight, 2, 1, 16));
      let uStart = Math.round(safeNum(dp.uStart, nextAutoU, 1, 64));
      const isFree = u0 => {
        for (let u = u0; u < u0 + uh; u++) if (usedU.has(u)) return false;
        return true;
      };
      while (!isFree(uStart) && uStart + uh - 1 < 80) uStart++;
      for (let u = uStart; u < uStart + uh; u++) usedU.add(u);
      nextAutoU = Math.max(nextAutoU, uStart + uh);
      return { did, di, dn, dp, uh, uStart };
    });
    const maxNeedU = devPlacements.reduce((m, d) => Math.max(m, d.uStart + d.uh - 1), 0);
    const uCount = Math.min(80, Math.max(totalU, maxNeedU));
    const fx = down ? 24 : cursor, fy = down ? cursor : 24;
    const fw = cabW + 2 * padX, fh = headH + uCount * unitH + 14;
    if (cn) {
      families.push({
        id: cid, label: elName(cn), title: `${elName(cn)} (${uCount}U)`,
        nodeIds: devs, shape: 'sec-boundary', glyph: 'rack', strokeVar: 'var(--um-border-2)', dashed: false,
        fillVar: 'var(--um-panel-2)', x: fx, y: fy, w: fw, h: fh,
        aria: `Rack cabinet ${elName(cn)}, ${uCount}U`,
      });
      order.push(cid);
    }
    rails.push({ x: fx + padX, y: fy + headH, w: cabW, h: uCount * unitH, uCount, unitH });
    devPlacements.forEach(({ did, di, dn, dp, uh, uStart }) => {
      // U1 is bottom-most in standard EIA-310 rack elevation
      const topSlot = uCount - (uStart + uh - 1);
      const ny = fy + headH + Math.max(0, topSlot) * unitH + 1;
      const nh = Math.max(14, uh * unitH - 2);
      const dt = String(dp.deviceType || 'server').toLowerCase();
      const tok = `var(${SEC_RACK_TOK[dt] || '--um-accent'})`;
      nodes.push({
        id: did, label: elName(dn), type: dn.type || 'rack.Device', k: 'cloud', shape: 'rack-unit',
        deviceType: dt,
        uTag: `U${uStart}${uh > 1 ? `..${uStart + uh - 1}` : ''}`, accentVar: tok,
        x: fx + padX + 4, y: ny, w: cabW - 8, h: nh, col: down ? 0 : ci, row: down ? ci * uCount + di : di,
        aria: `${secWord('Device', dn)} ${elName(dn)} at U${uStart} (${uh}U, ${dt})`,
      });
      order.push(did);
    });
    cursor += (down ? fh : fw) + cabGap;
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const cabRight = families.length ? maxOf(families.map(f => f.x + f.w), 0) : 0;
  const links = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && byId[e.from] && byId[e.to] && e.from !== e.to).map((e, i) => {
    const s = byId[e.from], t = byId[e.to], xR = Math.max(s.x + s.w, t.x + t.w, cabRight) + 46 + (i % 4) * 12;
    const lw = secLineWord('Rack Link', e);
    const rawLbl = SEC_HAS(e.label) ? String(e.label).trim() : '';
    const spd = SEC_HAS(SEC_P(e).speed) ? String(SEC_P(e).speed).trim() : '';
    const lbl = rawLbl && spd && rawLbl.toLowerCase().includes(spd.toLowerCase())
      ? rawLbl
      : [rawLbl, spd].filter(Boolean).join(' ') || undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'rack.Link', from: e.from, to: e.to, s, t, fs: 'R', ts: 'R',
      p1: [s.x + s.w, s.y + s.h / 2], p2: [t.x + t.w, t.y + t.h / 2],
      pts: [[s.x + s.w, s.y + s.h / 2], [xR, s.y + s.h / 2], [xR, t.y + t.h / 2], [t.x + t.w, t.y + t.h / 2]],
      label: lbl,
      end: { from: 'none', to: 'none' }, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(s)} to ${elName(t)}`,
    };
  });
  const maxLinkX = links.length ? maxOf(links.flatMap(l => (l.pts || []).map(p => p[0])), 0) + 28 : 0;
  const bounds = { x: 0, y: 0, w: r2(Math.max((down ? cabW + 2 * padX + 56 : cursor) + 36, maxLinkX)), h: r2((down ? cursor : Math.max(240, maxOf(rails.map(r => r.y + r.h + 24), 240)))) };
  const cabObstacles = families.map(f => ({ ...f, shape: 'rack-cab' }));
  links.forEach(e => placeEdgeLabel(e, [...nodes, ...cabObstacles], links, bounds));
  const legend = Object.entries(SEC_RACK_TOK).slice(0, 5).map(([k, tok]) => secLeg(`<rect x="3" y="3" width="22" height="10" rx="2" fill="color-mix(in srgb, var(${tok}) 18%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, k[0].toUpperCase() + k.slice(1), `Rack hardware: ${k}`));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ nodes, edges: links, groups: [], families, lanes: [], byId, bounds, map: false, slots, legend, order: [...order, ...links.map(l => l.id)], rack: { rails } }, secGridVal(model, view));
}

registerDiagramType('infra.rack', {
  title: 'datacenter rack elevation',
  pack: 'sec',
  untyped: 'Device',
  untypedLine: 'Rack Link',
  elements: [{ type: 'rack.Cabinet', label: 'Rack Cabinet' }, { type: 'rack.Device', label: 'Rack Device' }],
  lines: [{ type: 'rack.Link', label: 'Physical Link' }],
  props: {
    'rack.Cabinet': [{ key: 'totalU', label: 'Total U', kind: 'number' }, { key: 'location', label: 'Location', kind: 'text' }],
    'rack.Device': [
      { key: 'deviceType', label: 'Hardware Kind', kind: 'enum', options: ['server', 'switch', 'router', 'storage', 'firewall', 'ups', 'pdu'] },
      { key: 'uStart', label: 'Start U', kind: 'number' },
      { key: 'uHeight', label: 'Height (U)', kind: 'number' },
      { key: 'powerW', label: 'Power (W)', kind: 'number' },
    ],
    'rack.Link': [{ key: 'speed', label: 'Speed', kind: 'text' }, { key: 'media', label: 'Media', kind: 'enum', options: ['fiber', 'copper', 'power'] }],
  },
  boxes: (model, view) => secBuildBoxes(model, view, new Set(['rack.Cabinet'])).boxes,
  layout: secRackGeo,
  draw(g) {
    if (!g.rack) return { under: '', over: '' };
    const lines = g.rack.rails.map(r => {
      const ticks = [];
      for (let u = 0; u <= r.uCount; u++) {
        const yy = r2(r.y + u * r.unitH);
        ticks.push(`<path d="M${r2(r.x)} ${yy}H${r2(r.x + r.w)}" stroke="var(--um-border)" stroke-width="0.6" stroke-dasharray="2 3"/>`);
        if (u < r.uCount) {
          const uNum = r.uCount - u;
          ticks.push(`<circle cx="${r2(r.x + 2.5)}" cy="${r2(yy + r.unitH / 2)}" r="1" fill="var(--um-dim)"/>`);
          ticks.push(`<circle cx="${r2(r.x + r.w - 2.5)}" cy="${r2(yy + r.unitH / 2)}" r="1" fill="var(--um-dim)"/>`);
          if (uNum % 2 === 0 || uNum === 1) {
            ticks.push(`<text x="${r2(r.x - 4)}" y="${r2(yy + r.unitH * 0.72)}" text-anchor="end" fill="var(--um-dim)" style="font:500 8px var(--um-mono, monospace)">${uNum}</text>`);
            ticks.push(`<text x="${r2(r.x + r.w + 4)}" y="${r2(yy + r.unitH * 0.72)}" fill="var(--um-dim)" style="font:500 8px var(--um-mono, monospace)">${uNum}</text>`);
          }
        }
      }
      const trayX = r2(r.x + r.w + 16);
      const tray = `<rect x="${trayX}" y="${r2(r.y)}" width="12" height="${r2(r.h)}" rx="3" fill="var(--um-panel-2)" stroke="var(--um-border)" stroke-width="0.8" stroke-dasharray="3 2"/>`;
      return `<rect x="${r2(r.x)}" y="${r2(r.y)}" width="${r2(r.w)}" height="${r2(r.h)}" fill="var(--um-stage-bg)" stroke="var(--um-border-2)" stroke-width="1"/>${ticks.join('')}${tray}`;
    }).join('');
    const curves = (g.edges || []).map(e => {
      if (!e.p1 || !e.p2) return '';
      const x0 = e.p1[0], y0 = e.p1[1], x1 = e.p2[0], y1 = e.p2[1];
      const cx = Math.max(x0, x1) + 26;
      return `<path d="M${r2(x0)} ${r2(y0)}C${r2(cx)} ${r2(y0)} ${r2(cx)} ${r2(y1)} ${r2(x1)} ${r2(y1)}" fill="none" stroke="var(--um-cyan)" stroke-width="1" stroke-dasharray="2 3" opacity="0.4"/>`;
    }).join('');
    return { under: `<g class="rack-rails">${lines}${curves}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = secIdx(model), shown = new Set(SEC_ARR(view && view.nodeIds));
    const slotsByCab = new Map();
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'rack.Device') return;
      const p = SEC_P(n), u0 = p.uStart, uh = Number.isFinite(p.uHeight) ? p.uHeight : 1;
      if (u0 == null) return;
      const cab = I.at.get(n.parent), maxU = cab && Number.isFinite(SEC_P(cab).totalU) ? SEC_P(cab).totalU : 42;
      if (!Number.isFinite(u0) || u0 < 1 || u0 + uh - 1 > maxU) {
        out.push({ level: 'error', rule: 'rack-u-bounds', path: `nodes[${i}].props.uStart`, ids: [n.id], message: `rack-u-bounds: "${elName(n)}" U${u0}..U${u0 + uh - 1} exceeds 1..${maxU}` });
        return;
      }
      const key = n.parent || '__root';
      let used = slotsByCab.get(key); if (!used) slotsByCab.set(key, used = new Map());
      for (let u = u0; u < u0 + uh; u++) {
        if (used.has(u)) {
          out.push({ level: 'error', rule: 'rack-u-overlap', path: `nodes[${i}].props.uStart`, ids: [n.id, used.get(u)], message: `rack-u-overlap: "${elName(n)}" collides at U${u} with "${elName(I.at.get(used.get(u)))}"` });
          break;
        }
        used.set(u, n.id);
      }
    });
    return out;
  },
  rules: SEC_RACK_RULES,
  word: secWordHook('Device'),
  rows: secRowsHook(['deviceType', 'uStart', 'uHeight', 'powerW', 'totalU', 'location']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a rack topology of ${secPlural(ids.length, 'component')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = SEC_P(n); return `${secWord('Device', n)} ${elName(n)}${p.uStart ? ` at U${p.uStart}` : ''}.`; })].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 420); },
    ambient(svg, _geo, opts) {
      if (!svg || (opts && opts.still)) return [];
      const anims = [];
      const speed = Math.max(0.25, (opts && opts.speed) || 1);
      svg.querySelectorAll('.node[data-id] .n-accent').forEach((led, i) => {
        const a = secM_waapi(led, [{ opacity: 0.35 }, { opacity: 1 }, { opacity: 0.35 }], { duration: Math.round(1400 / speed), delay: (i % 6) * 180, iterations: Infinity });
        if (a) anims.push(a);
      });
      svg.querySelectorAll('.rack-rails path[stroke="var(--um-cyan)"]').forEach((cable, i) => {
        const a = secM_waapi(cable, [{ opacity: 0.25, strokeDashoffset: '10' }, { opacity: 0.85, strokeDashoffset: '0' }], { duration: Math.round(1800 / speed), delay: (i % 4) * 200, iterations: Infinity });
        if (a) anims.push(a);
      });
      return anims;
    },
    interact: secM_focusInteract,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = secM_clamp01(t), reset = u >= 0.999;
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const f = reset ? 1 : secM_clamp01((u - (i * 0.04)) / 0.35);
        secM_sty(el, 'opacity', String(r2(reset ? 1 : 0.3 + 0.7 * f)));
        const led = el.querySelector('.n-accent');
        if (led) {
          secM_sty(led, 'opacity', reset ? '' : String(r2(0.3 + 0.7 * (0.5 + 0.5 * Math.sin((u * 6 + i * 0.9) * Math.PI)))));
        }
      });
      svg.querySelectorAll('.rack-rails path[stroke="var(--um-cyan)"]').forEach((cable, i) => {
        if (reset) {
          secM_sty(cable, 'opacity', '');
          secM_sty(cable, 'strokeDashoffset', '');
        } else {
          secM_sty(cable, 'opacity', String(r2(0.35 + 0.55 * (0.5 + 0.5 * Math.sin((u * 4 + i * 0.7) * Math.PI)))));
          secM_sty(cable, 'strokeDashoffset', String(r2((1 - u) * 24)));
        }
      });
    },
  },
  edits: secEdits('rack.Device', 'rack.Link'),
});

/* ============================================================================
   Phase 4 Extensions (pack: 'sec', +8 types)
   - sec.attack-tree     AND / OR Threat Decomposition
   - sec.attack-matrix   MITRE ATT&CK Matrix Coverage
   - rel.fault-tree      IEC 61025 Fault Tree Analysis (FTA)
   - sec.bowtie          Bow-Tie Risk & Barrier Analysis
   - sec.auth-flow       Auth / OAuth2 / OIDC / SAML Protocol Flow
   - rel.event-tree      Event Tree Analysis (ETA)
   - sec.privacy-flow    Privacy & PII Data Flow / GDPR
   - sec.compliance-map  Compliance Control Crosswalk
   ============================================================================ */

const SEC_P4_GATE_KINDS = new Set(['AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR', 'INHIBIT', 'PRIORITY-AND', 'PAND', 'NOT']);
const SEC_P4_COV_TOK = { covered: '--um-green', partial: '--um-amber', gap: '--um-rose', detected: '--um-cyan' };
const SEC_P4_SEV_TOK = { critical: '--um-rose', catastrophic: '--um-rose', high: '--um-orange', major: '--um-orange', medium: '--um-amber', moderate: '--um-amber', low: '--um-green', minor: '--um-green', safe: '--um-green' };

function SEC_P4_viewObj(model, view) {
  if (SEC_OBJ(view)) return view;
  const vs = SEC_ARR(model && model.views);
  return vs.find(v => SEC_OBJ(v) && v.id === view) || vs[0] || null;
}

function SEC_P4_pinOf(view, pos, id) {
  const raw = (SEC_OBJ(view && view.layout) && Object.hasOwn(view.layout, id) && view.layout[id])
    || (SEC_OBJ(pos) && Object.hasOwn(pos, id) && pos[id]);
  if (!raw) return null;
  const sp = safePin(raw, -64, 64);
  if (!sp) return null;
  return Array.isArray(sp) ? sp : [sp.x, sp.y];
}

function SEC_P4_hasCycle(nodeIds, edges) {
  const adj = new Map(nodeIds.map(id => [id, []]));
  edges.forEach(e => {
    if (e && adj.has(e.from) && adj.has(e.to)) adj.get(e.from).push(e.to);
  });
  const st = new Map();
  const dfs = u => {
    st.set(u, 1);
    for (const v of (adj.get(u) || [])) {
      const sv = st.get(v) || 0;
      if (sv === 1) return true;
      if (sv === 0 && dfs(v)) return true;
    }
    st.set(u, 2);
    return false;
  };
  for (const id of nodeIds) {
    if (!st.get(id) && dfs(id)) return true;
  }
  return false;
}

function SEC_P4_edgeLbl(pts, text, dy = -12) {
  if (!SEC_HAS(text) || !Array.isArray(pts) || pts.length < 2) return undefined;
  const s = String(text).trim();
  const w = Math.ceil(textW(s, 10) + 12), h = 18;
  const midIdx = Math.floor((pts.length - 1) / 2);
  const a = pts[midIdx], b = pts[midIdx + 1] || a;
  const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
  return { x: r2(cx - w / 2), y: r2(cy + dy - h / 2), w, h, text: s };
}

function SEC_P4_edits(defaultNode, defaultLine, boxTypes = null) {
  return {
    add(model, view, entry, label, at) {
      const V = SEC_P4_viewObj(model, view);
      if (!V) return null;
      const type = (entry && entry.type) || defaultNode;
      const id = secFreeId(model, type.split('.').pop());
      const sel = SEC_ARR(at && at.sel).find(Boolean);
      const I = secIdx(model);
      const parent = sel && I.at.has(sel) && (!boxTypes || boxTypes.has(I.at.get(sel).type)) ? sel : undefined;
      return [{ op: 'add', element: { id, type, label: SEC_HAS(label) ? label : kindWord(type), ...(SEC_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = SEC_P4_viewObj(model, view);
      if (!V || from === to) return null;
      const I = secIdx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must be elements of the model' };
      const type = (line && line.type) || defaultLine;
      return [{ op: 'add', element: { id: secFreeId(model, `${from}-${to}`), type, from, to, ...(line && line.label ? { label: line.label } : {}) } }];
    },
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
    remove(model, view, ids, fromModel) {
      const V = SEC_P4_viewObj(model, view);
      if (!V || !SEC_ARR(ids).length || !fromModel) return null;
      return ids.map(id => ({ op: 'delete', id }));
    },
    moveTo(model, view, id, at) {
      const V = SEC_P4_viewObj(model, view);
      if (!V || !SEC_OBJ(at)) return null;
      const cur = (V.layout && Array.isArray(V.layout[id])) ? V.layout[id] : [0, 0];
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]]
        : Number.isFinite(at.col) ? [at.col, cur[1]] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

function SEC_P4_mClear(svg) {
  if (!svg) return;
  svg.querySelectorAll('.um-attack-edge,.um-trace-hot,.um-wave,.um-rc-hot,.um-cell-hot').forEach(el => {
    el.classList.remove('um-attack-edge', 'um-trace-hot', 'um-wave', 'um-rc-hot', 'um-cell-hot');
  });
  svg.querySelectorAll('.node[data-id],.edge-g,.family').forEach(el => secM_sty(el, 'opacity', ''));
  svg.querySelectorAll('.flow-packets .tour-packet').forEach(pkt => {
    secM_sty(pkt, 'opacity', '');
    pkt.removeAttribute('transform');
  });
}

function SEC_P4_mSim(svg, geo, arg, opts, defaultMode, applyFn) {
  if (!svg) return null;
  const isObj = SEC_OBJ(arg);
  const active = isObj ? Boolean(arg.active) : Boolean(arg);
  const mode = isObj && typeof arg.mode === 'string' ? arg.mode : defaultMode;
  SEC_P4_mClear(svg);
  if (!active) return null;
  const anims = applyFn(svg, geo, mode, opts) || [];
  return {
    cancel() {
      anims.forEach(a => a && typeof a.cancel === 'function' && a.cancel());
      SEC_P4_mClear(svg);
    },
  };
}

function SEC_P4_mTreeScrub(svg, geo, t, hotPred) {
  if (!svg) return;
  const u = secM_clamp01(t), reset = u >= 0.999;
  const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
  const byId = new Map(nodes.map(n => [n.id, n]));
  const depth = new Map(nodes.map(n => [n.id, 0]));
  for (let k = 0; k < nodes.length; k++) {
    let ch = false;
    edges.forEach(e => {
      const nd = (depth.get(e.from) || 0) + 1;
      if (nd > (depth.get(e.to) || 0)) { depth.set(e.to, nd); ch = true; }
    });
    if (!ch) break;
  }
  const maxD = Math.max(1, maxOf(Array.from(depth.values()), 1));
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id'), n = byId.get(id);
    if (reset) {
      el.classList.remove('um-wave', 'um-trace-hot');
      secM_sty(el, 'opacity', '1');
      return;
    }
    const p = (depth.get(id) || 0) / maxD;
    const f = secM_clamp01((u - p * 0.55) / 0.35);
    const hot = u >= p * 0.55 && u <= p * 0.55 + 0.35 && (!hotPred || hotPred(n));
    el.classList.toggle('um-wave', Boolean(hot));
    secM_sty(el, 'opacity', String(r2(0.22 + 0.78 * f)));
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    if (reset) {
      el.classList.remove('um-trace-hot', 'um-attack-edge', 'um-wave');
      secM_sty(el, 'opacity', '1');
      return;
    }
    const p = e ? (depth.get(e.from) || 0) / maxD : i / Math.max(1, edges.length);
    const f = secM_clamp01((u - p * 0.55) / 0.35);
    el.classList.toggle('um-trace-hot', u > p * 0.55 && u < p * 0.55 + 0.4);
    secM_sty(el, 'opacity', String(r2(0.18 + 0.82 * f)));
  });
  secM_scrubPackets(svg, geo, u);
}

/* ---- Shared 3-Tier Custom Shapes for Phase 4 Security & Reliability Types ---- */

function SEC_P4_gateParts(n) {
  const name = elName(n);
  const gate = String(n.gateKind || 'AND').toUpperCase();
  const sub = SEC_HAS(n.sub) ? fit(String(n.sub), 9.5, 112) : '';
  const w = Math.max(108, Math.min(184, Math.ceil(Math.max(textW(gate, 9.5), textW(name, 10.5), sub ? textW(sub, 9.5) : 0) + 46)));
  const h = sub ? 70 : 58;
  return { name, gate, sub, w, h };
}

SHAPE['sec-p4-gate'] = {
  size: n => { const p = SEC_P4_gateParts(n); return { w: p.w, h: p.h }; },
  out: (n, d = 0) => TYPED_SHAPES.gatePath(n.gateKind || 'AND', n.x - d, n.y - d, n.w + 2 * d, n.h + 2 * d),
  face: n => [n.y + 4, n.y + n.h - 4],
  inset: (n, side, t) => {
    const { x, y, w, h } = n;
    if (side === 'R') {
      const u = Math.min(1, Math.abs(t - y - h / 2) / Math.max(1, h / 2));
      return w * 0.25 * u;
    }
    if (side === 'L') {
      const k = String(n.gateKind || 'AND').toUpperCase();
      if (k === 'OR' || k === 'NOR' || k === 'XOR' || k === 'XNOR') {
        const u = Math.min(1, 1 - Math.abs(t - y - h / 2) / Math.max(1, h / 2));
        return w * 0.16 * u;
      }
      return 0;
    }
    return t > x + w * 0.65 ? (t - (x + w * 0.65)) * 0.35 : 0;
  },
  draw(n) {
    const P = SEC_P4_gateParts(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-amber)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const out = TYPED_SHAPES.gatePath(P.gate, x, y, w, h);
    const inner = TYPED_SHAPES.gatePath(P.gate, x + 4, y + 4, Math.max(12, w - 8), Math.max(12, h - 8));
    const cx = r2(x + w * 0.44);
    const gateY = r2(P.sub ? y + 19 : y + 22);
    const nameY = r2(P.sub ? y + 38 : y + 41);
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"/>`,
      `<path d="${inner}" class="n-accent" fill="none" stroke="${accent}" stroke-width="1.2" opacity="0.65"/>`,
      `<text x="${cx}" y="${gateY}" text-anchor="middle" class="c-st" fill="${accent}" style="font:700 9.5px var(--um-mono, monospace)">${esc(P.gate)}</text>`,
    ];
    if (P.name && P.name !== P.gate && P.name !== n.id) {
      parts.push(`<text x="${cx}" y="${nameY}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10.5px var(--um-sans, sans-serif)">${esc(fit(P.name, 10.5, w - 34))}</text>`);
    } else {
      parts.push(`<text x="${cx}" y="${nameY}" text-anchor="middle" class="c-name" fill="var(--um-muted)" data-o="${esc(n.id)}" style="font:500 9px var(--um-mono, monospace)">${esc(fit(P.name, 9, w - 34))}</text>`);
    }
    if (P.sub) {
      parts.push(`<text x="${cx}" y="${r2(y + h - 9)}" text-anchor="middle" class="c-sub" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${esc(P.sub)}</text>`);
    }
    return `<g class="node sec-p4-gate" data-id="${esc(n.id)}" data-shape="sec-p4-gate" tabindex="-1" role="img" aria-label="${esc(n.aria || P.name)}">${parts.join('')}</g>`;
  },
};
SHAPE['sec-p4-gate'].ports = (n, side, k = 1) => portsOn(SHAPE['sec-p4-gate'], n, side, k);

function SEC_P4_ftaLeafParts(n) {
  const kind = n.leafKind || 'basic';
  const name = elName(n);
  const sub = SEC_HAS(n.sub) ? fit(String(n.sub), 9.5, 110) : '';
  const ls = secWrap(name, 11, 104, 2);
  if (kind === 'basic') {
    const d = Math.max(72, Math.min(108, Math.ceil(Math.max(widest(ls, l => textW(l, 11)), sub ? textW(sub, 9.5) : 0) + 26)));
    return { kind, ls, sub, w: d, h: d };
  }
  if (kind === 'undeveloped') {
    const w = Math.max(122, Math.ceil(widest(ls, l => textW(l, 10.5)) + 54));
    const h = Math.max(66, 36 + ls.length * 13 + (sub ? 12 : 0));
    return { kind, ls, sub, w, h };
  }
  const w = Math.max(116, Math.ceil(Math.max(widest(ls, l => textW(l, 11)), sub ? textW(sub, 9.5) : 0) + 32));
  const h = Math.max(62, 30 + ls.length * 14 + (sub ? 13 : 0));
  return { kind, ls, sub, w, h };
}

SHAPE['sec-p4-fta-leaf'] = {
  size: n => { const p = SEC_P4_ftaLeafParts(n); return { w: p.w, h: p.h }; },
  out(n, d = 0) {
    const { x, y, w, h } = n, kind = n.leafKind || 'basic';
    if (kind === 'basic') return SEC_PRIMS.circle.out(n, d);
    if (kind === 'undeveloped') return PRIMITIVES.diamond({ ch: 0 }).out(n, d);
    const roof = 14, bx = x - d, by = y - d, bw = w + 2 * d, bh = h + 2 * d;
    return `M${r2(bx)} ${r2(by + roof)}L${r2(bx + bw / 2)} ${r2(by)}L${r2(bx + bw)} ${r2(by + roof)}V${r2(by + bh)}H${r2(bx)}Z`;
  },
  face: n => [n.y + 8, n.y + n.h - 6],
  inset(n, side, t) {
    const kind = n.leafKind || 'basic';
    if (kind === 'basic') return SEC_PRIMS.circle.inset(n, side, t);
    if (kind === 'undeveloped') return PRIMITIVES.diamond({ ch: 0 }).inset(n, side, t);
    const roof = 14, { x, y, w } = n;
    if (side === 'T') return roof * Math.min(1, Math.abs(t - x - w / 2) / Math.max(1, w / 2));
    if ((side === 'L' || side === 'R') && t < y + roof) return (w / 2) * (y + roof - t) / roof;
    return 0;
  },
  draw(n) {
    const P = SEC_P4_ftaLeafParts(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const out = SHAPE['sec-p4-fta-leaf'].out(n, 0);
    const cx = r2(x + w / 2);
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"/>`,
    ];
    if (P.kind === 'basic') {
      parts.push(`<ellipse cx="${cx}" cy="${r2(y + h / 2)}" rx="${r2(Math.max(4, w / 2 - 4))}" ry="${r2(Math.max(4, h / 2 - 4))}" fill="none" stroke="${accent}" stroke-width="1.1" opacity="0.65" class="n-accent"/>`);
    } else if (P.kind === 'undeveloped') {
      const inner = PRIMITIVES.diamond({ ch: 0 }).out({ x: x + 5, y: y + 4, w: Math.max(10, w - 10), h: Math.max(10, h - 8) }, 0);
      parts.push(`<path d="${inner}" fill="none" stroke="${accent}" stroke-width="1" opacity="0.65" class="n-accent"/>`);
    } else {
      parts.push(`<path d="M${r2(x + 2)} ${r2(y + 15)}H${r2(x + w - 2)}" stroke="${accent}" stroke-width="1.8" class="n-accent"/>`);
    }
    const maxW = P.kind === 'undeveloped' ? w - 42 : w - 20;
    const totH = P.ls.length * 13 + (P.sub ? 12 : 0);
    let ty = y + (P.kind === 'house' ? 12 : 0) + Math.max(12, (h - (P.kind === 'house' ? 12 : 0) - totH) / 2);
    P.ls.forEach((l, i) => {
      parts.push(`<text x="${cx}" y="${r2(ty + 10)}" text-anchor="middle" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 10.5px var(--um-sans, sans-serif)">${esc(fit(l, 10.5, maxW))}</text>`);
      ty += 13;
    });
    if (P.sub) {
      parts.push(`<text x="${cx}" y="${r2(ty + 9)}" text-anchor="middle" class="c-sub" fill="${accent}" style="font:600 9px var(--um-mono, monospace)">${esc(fit(P.sub, 9, maxW))}</text>`);
    }
    return `<g class="node sec-p4-fta-leaf" data-id="${esc(n.id)}" data-shape="sec-p4-fta-leaf" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['sec-p4-fta-leaf'].ports = (n, side, k = 1) => portsOn(SHAPE['sec-p4-fta-leaf'], n, side, k);

SHAPE['sec-p4-mitre'] = {
  size: n => ({ w: n.w || 184, h: n.h || (n.isTactic ? 48 : 54) }),
  out: (n, d = 0) => (n.isTactic ? PRIMITIVES.chamferRect({ ch: 8, corners: ['tr'] }).out(n, d) : boxOut(6)(n, d)),
  face: n => [n.y, n.y + n.h],
  inset: (n, side, t) => (n.isTactic ? PRIMITIVES.chamferRect({ ch: 8, corners: ['tr'] }).inset(n, side, t) : SHAPE.box.inset(n, side, t)),
  draw(n) {
    const { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const out = SHAPE['sec-p4-mitre'].out(n, 0);
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${n.dashed ? ' stroke-dasharray="4 3"' : ''}/>`,
    ];
    if (n.isTactic) {
      parts.push(`<rect x="${r2(x + 1)}" y="${r2(y + 1)}" width="${r2(Math.max(4, w - 10))}" height="3.5" rx="1.5" fill="${accent}" class="n-accent"/>`);
      parts.push(drawPackGlyph('sec.mitre', x + w - 21, y + 9, 13, { color: accent }));
      if (n.tag) parts.push(`<text x="${r2(x + 10)}" y="${r2(y + 18)}" class="c-st" fill="var(--um-muted)" style="font:700 9px var(--um-mono, monospace)">${esc(fit(n.tag, 9, w - 38))}</text>`);
      parts.push(`<text x="${r2(x + 10)}" y="${r2(y + 34)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:700 11.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 11.5, w - 22))}</text>`);
    } else {
      parts.push(`<circle cx="${r2(x + w - 12)}" cy="${r2(y + 13)}" r="4" fill="${accent}" class="n-accent"/>`);
      parts.push(drawPackGlyph('sec.mitre', x + 9, y + 8, 12, { color: accent }));
      if (n.tag) parts.push(`<text x="${r2(x + 25)}" y="${r2(y + 17)}" class="c-st" fill="${accent}" style="font:700 9px var(--um-mono, monospace)">${esc(fit(n.tag, 9, w - 46))}</text>`);
      parts.push(`<text x="${r2(x + 10)}" y="${r2(y + 33)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11px var(--um-sans, sans-serif)">${esc(fit(elName(n), 11, w - 20))}</text>`);
      if (n.sub) parts.push(`<text x="${r2(x + 10)}" y="${r2(y + 46)}" class="c-sub" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${esc(fit(n.sub, 9, w - 20))}</text>`);
    }
    return `<g class="node sec-p4-mitre" data-id="${esc(n.id)}" data-shape="sec-p4-mitre" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['sec-p4-mitre'].ports = (n, side, k = 1) => portsOn(SHAPE['sec-p4-mitre'], n, side, k);

SHAPE['sec-p4-bowtie'] = {
  size: n => ({ w: n.w || 156, h: n.h || 62 }),
  out(n, d = 0) {
    if (n.btKind === 'hazard') return PRIMITIVES.bevelOctagon({ ch: 14 }).out(n, d);
    if (n.btKind === 'barrier') return boxOut(4)(n, d);
    return PRIMITIVES.chamferRect({ ch: 9, corners: 'all' }).out(n, d);
  },
  face: n => [n.y, n.y + n.h],
  inset(n, side, t) {
    if (n.btKind === 'hazard') return PRIMITIVES.bevelOctagon({ ch: 14 }).inset(n, side, t);
    if (n.btKind === 'barrier') return SHAPE.box.inset(n, side, t);
    return PRIMITIVES.chamferRect({ ch: 9, corners: 'all' }).inset(n, side, t);
  },
  draw(n) {
    const { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const out = SHAPE['sec-p4-bowtie'].out(n, 0);
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${n.dashed ? ' stroke-dasharray="4 3"' : ''}/>`,
    ];
    if (n.btKind === 'hazard') {
      const inner = PRIMITIVES.bevelOctagon({ ch: 11 }).out({ x: x + 5, y: y + 5, w: Math.max(10, w - 10), h: Math.max(10, h - 10) }, 0);
      parts.push(`<path d="${inner}" fill="none" stroke="${accent}" stroke-width="1.5" class="n-accent"/>`);
      parts.push(drawPackGlyph('alert', x + w / 2 - 6.5, y + 10, 13, { color: accent }));
      parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + 34)}" text-anchor="middle" class="c-st" fill="${accent}" style="font:700 9px var(--um-mono, monospace)">${esc(fit(n.tag || 'HAZARD', 9, w - 24))}</text>`);
      parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + 49)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:700 11.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 11.5, w - 22))}</text>`);
      if (n.sub) parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + 62)}" text-anchor="middle" class="c-sub" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${esc(fit(n.sub, 9, w - 22))}</text>`);
    } else if (n.btKind === 'barrier') {
      const pct = Number.isFinite(n.eff) ? Math.max(0.08, Math.min(1, n.eff)) : 0.85;
      const barW = Math.max(12, w - 18);
      parts.push(`<rect x="${r2(x + 9)}" y="${r2(y + h - 10)}" width="${r2(barW)}" height="4" rx="2" fill="var(--um-border)"/>`);
      parts.push(`<rect x="${r2(x + 9)}" y="${r2(y + h - 10)}" width="${r2(barW * pct)}" height="4" rx="2" fill="${accent}" class="n-accent"/>`);
      parts.push(drawPackGlyph('shield', x + w - 20, y + 7, 12, { color: accent }));
      if (n.tag) parts.push(`<text x="${r2(x + 9)}" y="${r2(y + 16)}" class="c-st" fill="var(--um-muted)" style="font:600 8.5px var(--um-mono, monospace)">${esc(fit(n.tag, 8.5, w - 34))}</text>`);
      parts.push(`<text x="${r2(x + 9)}" y="${r2(y + 31)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11px var(--um-sans, sans-serif)">${esc(fit(elName(n), 11, w - 18))}</text>`);
      if (n.sub) parts.push(`<text x="${r2(x + 9)}" y="${r2(y + 43)}" class="c-sub" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${esc(fit(n.sub, 9, w - 18))}</text>`);
    } else {
      parts.push(`<rect x="${r2(x + 1)}" y="${r2(y + 8)}" width="3" height="${r2(Math.max(8, h - 16))}" rx="1.5" fill="${accent}" class="n-accent"/>`);
      if (n.glyph) parts.push(drawPackGlyph(n.glyph, x + w - 21, y + 8, 12, { color: accent }));
      if (n.tag) parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 17)}" class="c-st" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${esc(fit(n.tag, 9, w - 36))}</text>`);
      parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 33)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 11.5, w - 24))}</text>`);
      if (n.sub) parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 46)}" class="c-sub" fill="var(--um-muted)" style="font:400 9.5px var(--um-sans, sans-serif)">${esc(fit(n.sub, 9.5, w - 24))}</text>`);
    }
    return `<g class="node sec-p4-bowtie" data-id="${esc(n.id)}" data-shape="sec-p4-bowtie" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['sec-p4-bowtie'].ports = (n, side, k = 1) => portsOn(SHAPE['sec-p4-bowtie'], n, side, k);

SHAPE['sec-p4-eta'] = {
  size: n => ({ w: n.w || 150, h: n.h || 54 }),
  out(n, d = 0) {
    if (n.etaKind === 'branch') return PRIMITIVES.diamond({ ch: 0 }).out(n, d);
    if (n.etaKind === 'outcome') return PRIMITIVES.stadium().out(n, d);
    return PRIMITIVES.chamferRect({ ch: 9, corners: 'all' }).out(n, d);
  },
  face: n => [n.y, n.y + n.h],
  inset(n, side, t) {
    if (n.etaKind === 'branch') return PRIMITIVES.diamond({ ch: 0 }).inset(n, side, t);
    if (n.etaKind === 'outcome') return PRIMITIVES.stadium().inset(n, side, t);
    return PRIMITIVES.chamferRect({ ch: 9, corners: 'all' }).inset(n, side, t);
  },
  draw(n) {
    const { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-cyan)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const out = SHAPE['sec-p4-eta'].out(n, 0);
    const cx = r2(x + w / 2);
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"/>`,
    ];
    if (n.etaKind === 'branch') {
      const inner = PRIMITIVES.diamond({ ch: 0 }).out({ x: x + 6, y: y + 4, w: Math.max(10, w - 12), h: Math.max(10, h - 8) }, 0);
      parts.push(`<path d="${inner}" fill="none" stroke="${accent}" stroke-width="1" opacity="0.7" class="n-accent"/>`);
      parts.push(`<text x="${cx}" y="${r2(y + h / 2 + 1)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(elName(n), 10, w - 44))}</text>`);
      if (n.sub) parts.push(`<text x="${cx}" y="${r2(y + h / 2 + 12)}" text-anchor="middle" class="c-sub" fill="${accent}" style="font:600 8.5px var(--um-mono, monospace)">${esc(fit(n.sub, 8.5, w - 46))}</text>`);
    } else {
      parts.push(`<circle cx="${r2(x + (n.etaKind === 'outcome' ? 16 : 12))}" cy="${r2(y + h / 2)}" r="3.5" fill="${accent}" class="n-accent"/>`);
      const tx = x + (n.etaKind === 'outcome' ? 25 : 22);
      const maxW = w - (n.etaKind === 'outcome' ? 38 : 32);
      if (n.tag) parts.push(`<text x="${r2(tx)}" y="${r2(y + 17)}" class="c-st" fill="${accent}" style="font:700 8.5px var(--um-mono, monospace)">${esc(fit(n.tag, 8.5, maxW))}</text>`);
      parts.push(`<text x="${r2(tx)}" y="${r2(y + (n.tag ? 32 : 26))}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11px var(--um-sans, sans-serif)">${esc(fit(elName(n), 11, maxW))}</text>`);
      if (n.sub) parts.push(`<text x="${r2(tx)}" y="${r2(y + h - 9)}" class="c-sub" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${esc(fit(n.sub, 9, maxW))}</text>`);
    }
    return `<g class="node sec-p4-eta" data-id="${esc(n.id)}" data-shape="sec-p4-eta" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['sec-p4-eta'].ports = (n, side, k = 1) => portsOn(SHAPE['sec-p4-eta'], n, side, k);

/* ============================================================================
   11. sec.attack-tree — Attack Tree (AND / OR Threat Decomposition)
   ============================================================================ */
const SEC_P4_ATTACK_TREE_RULES = {
  'attack-tree-cycle': 'attack tree decomposition cannot contain cycles',
  'attack-tree-likelihood': 'likelihood must be low, medium, high, or critical when specified',
  'attack-tree-gate-children': 'AND/OR attack gates should decompose into at least 2 child nodes',
};

function SEC_P4_attackTreeGeo({ model, view, pos, memo }) {
  const I = secIdx(model), shown = [...new Set(SEC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (SEC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = SEC_P(n), nt = n.type || 'sec.AttackStep';
    const isAnd = nt === 'sec.AndGate', isOr = nt === 'sec.OrGate', isGate = isAnd || isOr;
    const isRoot = nt === 'sec.ThreatGoal', isMit = nt === 'sec.Countermeasure';
    const lik = String(p.likelihood || '').toLowerCase();
    const tok = isRoot ? '--um-rose' : isMit ? '--um-green' : isGate ? '--um-amber' : (SEC_P4_SEV_TOK[lik] || '--um-orange');
    if (isGate) {
      const gateKind = isAnd ? 'AND' : 'OR';
      const sub = [lik ? `L:${lik}` : '', SEC_HAS(p.cost) ? `$${p.cost}` : ''].filter(SEC_HAS).join(' · ');
      const d = {
        id, label: elName(n), type: nt, k: 'security', shape: 'sec-p4-gate', gateKind, sub,
        strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 13%, var(--um-panel))`,
        aria: `${secWord('Attack Step', n)} ${elName(n)} (${gateKind})`, col: P(id)[0], row: P(id)[1],
      };
      return { ...d, ...SHAPE['sec-p4-gate'].size(d) };
    }
    const prim = isRoot ? 'shield' : isMit ? 'chamfer' : 'chamfer';
    const glyph = isRoot ? 'skull' : isMit ? 'shield' : 'alert';
    const badge = isRoot ? 'GOAL' : isMit ? 'CTRL' : SEC_HAS(p.cost) ? String(p.cost) : lik ? lik.toUpperCase() : '';
    const sub = [lik ? `L:${lik}` : '', p.feasible === false ? 'blocked' : p.mitigated ? 'mitigated' : ''].filter(SEC_HAS).join(' · ');
    const d = {
      id, label: elName(n), type: nt, k: isMit ? 'backend' : 'security', shape: 'sec-card',
      prim, glyph, jaggedThreat: isRoot, accentGlyph: isRoot || isMit,
      tag: kindWord(nt), badge, sub,
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      dashed: isMit,
      aria: `${secWord('Attack Step', n)} ${elName(n)}${lik ? `, likelihood ${lik}` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['sec-card'].size(d) };
  });
  const edges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const mit = e.type === 'sec.Mitigates', req = e.type === 'sec.Requires', lw = secLineWord('Decomposes', e);
    const lbl = SEC_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'sec.Decomposes', from: e.from, to: e.to, label: lbl,
      style: mit ? 'added' : req ? 'security' : undefined,
      end: { from: 'none', to: mit ? 'open' : 'arrow', ...(mit || req ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'right' ? 'right' : 'down', gap: 54, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    secLeg(`<path d="${TYPED_SHAPES.gatePath('AND', 3, 2, 22, 12)}" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.3"/>`, 'AND / OR Gate', 'Boolean attack combinator'),
    secLeg('<path d="M14 2L5 5V9C5 12 8.5 14 14 15C19.5 14 23 12 23 9V5Z" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', 'Threat Goal', 'Root adversary objective'),
    secLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.3" stroke-dasharray="3 2"/>', 'Countermeasure', 'Mitigating security control'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, secGridVal(model, view));
}

registerDiagramType('sec.attack-tree', {
  title: 'attack tree',
  pack: 'sec',
  untyped: 'Attack Step',
  untypedLine: 'Decomposes',
  elements: ['sec.ThreatGoal', 'sec.AndGate', 'sec.OrGate', 'sec.AttackStep', 'sec.Countermeasure'].map(type => ({ type, label: kindWord(type) })),
  lines: ['sec.Decomposes', 'sec.Requires', 'sec.Mitigates'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'sec.ThreatGoal': [{ key: 'likelihood', label: 'Likelihood', kind: 'enum', options: ['low', 'medium', 'high', 'critical'] }],
    'sec.AttackStep': [{ key: 'likelihood', label: 'Likelihood', kind: 'enum', options: ['low', 'medium', 'high', 'critical'] }, { key: 'cost', label: 'Cost', kind: 'text' }, { key: 'feasible', label: 'Feasible', kind: 'bool' }],
  },
  flowRole: e => (!SEC_OBJ(e) ? null : e.type === 'sec.Mitigates' ? 'dep' : 'branch'),
  zoneOf: x => (!SEC_OBJ(x) ? null : x.type === 'sec.ThreatGoal' ? 'first' : x.type === 'sec.Countermeasure' ? 'under' : null),
  layout: SEC_P4_attackTreeGeo,
  validate(model, view) {
    const out = [], I = secIdx(model), shown = new Set(SEC_ARR(view && view.nodeIds));
    const childCount = new Map();
    const treeEdges = I.edges.filter(e => !isGone(e) && shown.has(e.from) && shown.has(e.to) && e.type !== 'sec.Mitigates');
    treeEdges.forEach(e => { childCount.set(e.from, (childCount.get(e.from) || 0) + 1); });
    if (SEC_P4_hasCycle([...shown], treeEdges)) {
      out.push({ level: 'error', rule: 'attack-tree-cycle', path: 'edges', ids: [...shown], message: 'attack-tree-cycle: attack tree contains a decomposition cycle' });
    }
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = SEC_P(n);
      if (p.likelihood != null && !['low', 'medium', 'high', 'critical'].includes(String(p.likelihood).toLowerCase())) {
        out.push({ level: 'error', rule: 'attack-tree-likelihood', path: `nodes[${i}].props.likelihood`, ids: [n.id], message: `attack-tree-likelihood: "${elName(n)}" likelihood ${jsonText(p.likelihood)} is invalid` });
      }
      if ((n.type === 'sec.AndGate' || n.type === 'sec.OrGate') && (childCount.get(n.id) || 0) < 2) {
        out.push({ level: 'warning', rule: 'attack-tree-gate-children', path: `nodes[${i}]`, ids: [n.id], message: `attack-tree-gate-children: gate "${elName(n)}" has fewer than 2 child steps` });
      }
    });
    return out;
  },
  rules: SEC_P4_ATTACK_TREE_RULES,
  word: secWordHook('Attack Step'),
  rows: secRowsHook(['likelihood', 'cost', 'feasible']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an attack tree of ${secPlural(ids.length, 'node')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Attack Step', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    controls: ['trace'],
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 440); },
    interact: secM_focusInteract,
    scrub(svg, geo, t) {
      SEC_P4_mTreeScrub(svg, geo, t, n => n && (n.type === 'sec.ThreatGoal' || n.type === 'sec.AttackStep'));
    },
    simulate(svg, geo, arg, opts) {
      return SEC_P4_mSim(svg, geo, arg, opts, 'trace', (s, g) => {
        const anims = [];
        const nodes = (g && g.nodes) || [], edges = (g && g.edges) || [];
        const mitSet = new Set(nodes.filter(n => n.type === 'sec.Countermeasure').map(n => n.id));
        s.querySelectorAll('.edge-g').forEach((el, i) => {
          const e = edges[i];
          if (e && e.type !== 'sec.Mitigates') {
            el.classList.add('um-trace-hot');
            if (e.type === 'sec.Requires') el.classList.add('um-attack-edge');
          }
        });
        s.querySelectorAll('.node[data-id]').forEach((el, i) => {
          const id = el.getAttribute('data-id');
          if (!mitSet.has(id)) {
            el.classList.add('um-wave');
            if (!opts || !opts.still) {
              const a = secM_waapi(el, [{ opacity: 0.72 }, { opacity: 1 }, { opacity: 0.72 }], { duration: 1800, delay: (i % 5) * 120, iterations: Infinity });
              if (a) anims.push(a);
            }
          }
        });
        return anims;
      });
    },
    story(model, viewId) {
      const I = secIdx(model), v = SEC_P4_viewObj(model, viewId);
      const shown = new Set(SEC_ARR(v && v.nodeIds));
      const nodes = [...shown].map(id => I.at.get(id)).filter(Boolean);
      const goals = nodes.filter(n => n.type === 'sec.ThreatGoal').map(n => n.id);
      const gates = nodes.filter(n => n.type === 'sec.AndGate' || n.type === 'sec.OrGate').map(n => n.id);
      const steps = nodes.filter(n => n.type === 'sec.AttackStep').map(n => n.id);
      const mits = nodes.filter(n => n.type === 'sec.Countermeasure').map(n => n.id);
      const out = [
        goals.length ? { focus: goals, title: 'Root Threat Goal', caption: 'Primary adversary objective at the root of the attack tree.' } : null,
        gates.length ? { focus: gates, title: 'AND / OR Gate Logic', caption: 'Combinator gates decompose threat feasibility across sub-paths.' } : null,
        steps.length ? { focus: [...steps, ...mits], title: 'Exploit Leaves & Controls', caption: 'Leaf exploit steps evaluated against active countermeasures.' } : null,
      ].filter(Boolean);
      return out.length ? { id: `${(v && v.id) || 'at'}-story`, title: `${labelOr(v && v.title, 'Attack Tree')} — Attack Path`, steps: out } : null;
    },
  },
  edits: SEC_P4_edits('sec.AttackStep', 'sec.Decomposes'),
});

/* ============================================================================
   12. sec.attack-matrix — MITRE ATT&CK Matrix Coverage
   ============================================================================ */
const SEC_P4_MATRIX_RULES = {
  'mitre-coverage': 'technique coverage must be covered, partial, or gap',
  'mitre-technique-id': 'techniqueId should follow MITRE ATT&CK format (T1xxx or T1xxx.xxx)',
};
const SEC_P4_TECH_ID_RE = /^T\d{4}(?:\.\d{3})?$/i;

function SEC_P4_attackMatrixGeo({ model, view, pos }) {
  const I = secIdx(model), shown = [...new Set(SEC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const tactics = shown.filter(id => I.at.get(id).type === 'sec.Tactic');
  const rest = shown.filter(id => I.at.get(id).type !== 'sec.Tactic');
  tactics.sort((a, b) => (Number(SEC_P(I.at.get(a)).order) || 0) - (Number(SEC_P(I.at.get(b)).order) || 0) || shown.indexOf(a) - shown.indexOf(b));
  const colIds = tactics.length ? tactics : ['__unassigned'];
  const byCol = new Map(colIds.map(c => [c, []]));
  rest.forEach(id => {
    const n = I.at.get(id), p = n.parent;
    if (p && byCol.has(p)) byCol.get(p).push(id);
    else byCol.get(colIds[0]).push(id);
  });
  const down = view.direction === 'down';
  const rawEdges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const maxEdgeLblW = maxOf(rawEdges.map(e => (SEC_HAS(e.label) ? textW(String(e.label), 10) : 0)), 0);
  const cellW = 188, headH = 48, cellH = 56, colGap = Math.max(48, Math.min(140, Math.ceil(maxEdgeLblW + 24))), rowGap = 14, padX = 28, padY = 28;
  const nodes = [], order = [];
  const basePos = new Map();
  colIds.forEach((cid, ci) => {
    const tn = cid === '__unassigned' ? null : I.at.get(cid);
    const items = byCol.get(cid) || [];
    if (tn) {
      const p = SEC_P(tn);
      const ax = down ? padX : padX + ci * (cellW + colGap);
      const ay = down ? padY + ci * (cellH + rowGap) : padY;
      basePos.set(cid, { col: down ? 0 : ci, row: down ? ci : 0, x: ax, y: ay, w: cellW, h: headH, isTactic: true, n: tn, p });
    }
    items.forEach((tid, ri) => {
      const n = I.at.get(tid), p = SEC_P(n);
      const rowOffset = tn ? ri + 1 : ri;
      const ax = down ? padX + rowOffset * (cellW + colGap) : padX + ci * (cellW + colGap);
      const ay = down ? padY + ci * (cellH + rowGap) : padY + (tn ? headH + rowGap : 0) + ri * (cellH + rowGap);
      basePos.set(tid, { col: down ? rowOffset : ci, row: down ? ci : rowOffset, x: ax, y: ay, w: cellW, h: cellH, isTactic: false, n, p });
    });
  });
  const occupied = new Set();
  for (const id of shown) {
    const b = basePos.get(id);
    if (!b) continue;
    const pin = SEC_P4_pinOf(view, pos, id);
    let col = b.col, row = b.row, x = b.x, y = b.y;
    if (pin) {
      col = pin[0]; row = pin[1];
      x = r2(b.x + (col - b.col) * (cellW + colGap));
      y = r2(b.y + (row - b.row) * (cellH + rowGap));
      let occGuard = 0;
      while (occupied.has(`${x},${y}`) && occGuard++ < 200) { y += cellH + rowGap; }
    }
    occupied.add(`${x},${y}`);
    const p = b.p, n = b.n;
    const cov = String(p.coverage || 'partial').toLowerCase();
    const tok = b.isTactic ? '--um-accent' : (SEC_P4_COV_TOK[cov] || '--um-amber');
    const det = Number.isFinite(p.detections) ? `${p.detections} rules` : cov;
    const tag = b.isTactic ? (p.tacticId || 'TACTIC') : (p.techniqueId || (n.type === 'sec.SubTechnique' ? 'SUB' : 'TECH'));
    nodes.push({
      id, label: elName(n), type: n.type || 'sec.Technique', k: 'security', shape: 'sec-p4-mitre',
      isTactic: b.isTactic, tag, sub: b.isTactic ? `${(byCol.get(id) || []).length} techniques` : `${cov} · ${det}`,
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) ${b.isTactic ? 14 : 12}%, var(--um-panel))`,
      dashed: !b.isTactic && cov === 'gap',
      x, y, w: b.w, h: b.h, col, row,
      aria: `${secWord('Technique', n)} ${elName(n)}${p.techniqueId ? ` (${p.techniqueId})` : ''}${!b.isTactic ? `, ${cov}` : ''}`,
    });
    order.push(id);
  }
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const edges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to && byId[e.from] && byId[e.to]).map((e, ei) => {
    const s = byId[e.from], t = byId[e.to];
    const lw = secLineWord('Kill Chain', e);
    const lbl = SEC_HAS(e.label) ? String(e.label) : undefined;
    const sx = s.x + s.w, sy = r2(s.y + s.h / 2), tx = t.x, ty = r2(t.y + t.h / 2);
    const gapX = r2(Math.abs(tx - sx) > 12 ? (sx + tx) / 2 : sx + 18 + (ei % 3) * 6);
    const pts = Math.abs(sy - ty) < 2 && tx >= sx ? [[sx, sy], [tx, ty]] : [[sx, sy], [gapX, sy], [gapX, ty], [tx, ty]];
    const lblBox = SEC_P4_edgeLbl(pts, lbl, -12);
    return {
      id: e.id, _id: e.id, type: e.type || 'sec.KillChain', from: e.from, to: e.to, s, t, fs: 'R', ts: 'L',
      pts, p1: pts[0], p2: pts[pts.length - 1], label: lbl, ...(lblBox ? { lbl: lblBox } : {}),
      style: e.type === 'sec.Detects' ? 'added' : 'security',
      end: { from: 'none', to: 'arrow', dashed: e.type === 'sec.Detects' },
      aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(s)} to ${elName(t)}`,
    };
  });
  let maxX = 320, maxY = 200;
  nodes.forEach(n => { maxX = Math.max(maxX, n.x + n.w + padX); maxY = Math.max(maxY, n.y + n.h + padY); });
  edges.forEach(e => { (e.pts || []).forEach(([px, py]) => { maxX = Math.max(maxX, px + 24); maxY = Math.max(maxY, py + 24); }); });
  const legend = [
    secLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.3"/>', 'Covered', 'Full ATT&CK telemetry coverage'),
    secLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.3"/>', 'Partial', 'Partial rule detection'),
    secLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.3" stroke-dasharray="3 2"/>', 'Gap', 'Uncovered technique'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({
    nodes, edges, groups: [], families: [], lanes: [], byId,
    bounds: { x: 0, y: 0, w: r2(maxX), h: r2(maxY) }, map: false, legend, slots,
    order: [...order, ...edges.map(e => e.id)],
  }, secGridVal(model, view));
}

registerDiagramType('sec.attack-matrix', {
  title: 'MITRE ATT&CK matrix',
  pack: 'sec',
  untyped: 'Technique',
  untypedLine: 'Kill Chain',
  elements: ['sec.Tactic', 'sec.Technique', 'sec.SubTechnique'].map(type => ({ type, label: kindWord(type) })),
  lines: ['sec.KillChain', 'sec.Detects'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'sec.Tactic': [{ key: 'tacticId', label: 'Tactic ID', kind: 'text' }, { key: 'order', label: 'Order', kind: 'number' }],
    'sec.Technique': [{ key: 'techniqueId', label: 'Technique ID', kind: 'text' }, { key: 'coverage', label: 'Coverage', kind: 'enum', options: ['covered', 'partial', 'gap'] }, { key: 'detections', label: 'Detections', kind: 'number' }],
  },
  layout: { run: (model, view, opts) => SEC_P4_attackMatrixGeo({ model, view, pos: (opts && opts.pos) || {} }), rank: false },
  validate(model, view) {
    const out = [], shown = new Set(SEC_ARR(view && view.nodeIds));
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = SEC_P(n);
      if ((n.type === 'sec.Technique' || n.type === 'sec.SubTechnique') && p.coverage != null && !['covered', 'partial', 'gap'].includes(String(p.coverage).toLowerCase())) {
        out.push({ level: 'error', rule: 'mitre-coverage', path: `nodes[${i}].props.coverage`, ids: [n.id], message: `mitre-coverage: "${elName(n)}" coverage ${jsonText(p.coverage)} must be covered, partial, or gap` });
      }
      if (p.techniqueId != null && !SEC_P4_TECH_ID_RE.test(String(p.techniqueId).trim())) {
        out.push({ level: 'warning', rule: 'mitre-technique-id', path: `nodes[${i}].props.techniqueId`, ids: [n.id], message: `mitre-technique-id: "${elName(n)}" ID ${jsonText(p.techniqueId)} does not match T1xxx` });
      }
    });
    return out;
  },
  rules: SEC_P4_MATRIX_RULES,
  word: secWordHook('Technique'),
  rows: secRowsHook(['tacticId', 'techniqueId', 'coverage', 'detections']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a MITRE ATT&CK matrix of ${secPlural(ids.length, 'entry')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Technique', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    controls: ['trace'],
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 420); },
    interact: secM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = secM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const maxC = Math.max(1, maxOf(nodes.map(n => n.col || 0), 1));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset) { el.classList.remove('um-wave', 'um-cell-hot'); secM_sty(el, 'opacity', '1'); return; }
        const p = n ? (n.col || 0) / maxC : 0;
        const f = secM_clamp01((u - p * 0.6) / 0.35);
        el.classList.toggle('um-cell-hot', u >= p * 0.6 && u <= p * 0.6 + 0.35);
        secM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        if (reset) { el.classList.remove('um-trace-hot'); secM_sty(el, 'opacity', '1'); return; }
        const p = i / Math.max(1, edges.length);
        const f = secM_clamp01((u - p * 0.55) / 0.35);
        el.classList.toggle('um-trace-hot', u > p * 0.55 && u < p * 0.55 + 0.4);
        secM_sty(el, 'opacity', String(r2(0.18 + 0.82 * f)));
      });
    },
    simulate(svg, geo, arg, opts) {
      return SEC_P4_mSim(svg, geo, arg, opts, 'trace', (s, g) => {
        const anims = [];
        const edges = (g && g.edges) || [];
        const hotIds = new Set(edges.flatMap(e => [e.from, e.to]));
        s.querySelectorAll('.edge-g').forEach(el => el.classList.add('um-trace-hot', 'um-attack-edge'));
        s.querySelectorAll('.node[data-id]').forEach((el, i) => {
          if (!hotIds.size || hotIds.has(el.getAttribute('data-id'))) {
            el.classList.add('um-wave');
            if (!opts || !opts.still) {
              const a = secM_waapi(el, [{ opacity: 0.7 }, { opacity: 1 }, { opacity: 0.7 }], { duration: 1700, delay: (i % 4) * 140, iterations: Infinity });
              if (a) anims.push(a);
            }
          }
        });
        return anims;
      });
    },
    story(model, viewId) {
      const I = secIdx(model), v = SEC_P4_viewObj(model, viewId);
      const shown = new Set(SEC_ARR(v && v.nodeIds));
      const nodes = [...shown].map(id => I.at.get(id)).filter(Boolean);
      const tactics = nodes.filter(n => n.type === 'sec.Tactic').map(n => n.id);
      const gaps = nodes.filter(n => SEC_P(n).coverage === 'gap').map(n => n.id);
      const covered = nodes.filter(n => SEC_P(n).coverage === 'covered').map(n => n.id);
      const out = [
        tactics.length ? { focus: tactics, title: 'ATT&CK Tactic Columns', caption: 'Adversary kill-chain tactics ordered from initial access onward.' } : null,
        covered.length ? { focus: covered, title: 'Covered Techniques', caption: 'Techniques protected by active SIEM/EDR detection rules.' } : null,
        gaps.length ? { focus: gaps, title: 'Detection Gaps', caption: 'Uncovered ATT&CK techniques prioritized for telemetry engineering.' } : null,
      ].filter(Boolean);
      return out.length ? { id: `${(v && v.id) || 'mitre'}-story`, title: `${labelOr(v && v.title, 'ATT&CK Matrix')} — Kill Chain`, steps: out } : null;
    },
  },
  edits: SEC_P4_edits('sec.Technique', 'sec.KillChain', new Set(['sec.Tactic'])),
});

/* ============================================================================
   13. rel.fault-tree — Fault Tree Analysis (FTA, IEC 61025)
   ============================================================================ */
const SEC_P4_FTA_RULES = {
  'fta-probability': 'event failure probability p must be between 0 and 1',
  'fta-gate-kind': 'gate must be a valid IEC 61025 kind (AND, OR, NAND, NOR, XOR, INHIBIT, PRIORITY-AND)',
  'fta-acyclic': 'fault tree cannot contain cycles',
};

function SEC_P4_ftaGeo({ model, view, pos, memo }) {
  const I = secIdx(model), shown = [...new Set(SEC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (SEC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = SEC_P(n), nt = n.type || 'rel.IntermediateEvent';
    const isGate = nt === 'rel.Gate';
    const isBasic = nt === 'rel.BasicEvent', isUndev = nt === 'rel.UndevelopedEvent', isHouse = nt === 'rel.HouseEvent';
    const isTop = nt === 'rel.TopEvent';
    const prob = p.p != null ? `p=${p.p}` : '';
    if (isGate) {
      const gateKind = String(p.gate || 'OR').toUpperCase();
      const d = {
        id, label: elName(n), type: nt, k: 'security', shape: 'sec-p4-gate', gateKind, sub: prob,
        strokeVar: 'var(--um-amber)', accentVar: 'var(--um-amber)', fillVar: 'color-mix(in srgb, var(--um-amber) 13%, var(--um-panel))',
        aria: `${secWord('Gate', n)} ${elName(n)} (${gateKind})`, col: P(id)[0], row: P(id)[1],
      };
      return { ...d, ...SHAPE['sec-p4-gate'].size(d) };
    }
    if (isBasic || isUndev || isHouse) {
      const leafKind = isBasic ? 'basic' : isUndev ? 'undeveloped' : 'house';
      const tok = isBasic ? '--um-cyan' : isUndev ? '--um-violet' : '--um-green';
      const sub = isHouse && SEC_HAS(p.state) ? String(p.state).toUpperCase() : prob;
      const d = {
        id, label: elName(n), type: nt, k: 'backend', shape: 'sec-p4-fta-leaf', leafKind, sub,
        strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 12%, var(--um-panel))`,
        aria: `${secWord('Event', n)} ${elName(n)}${prob ? `, ${prob}` : ''}`, col: P(id)[0], row: P(id)[1],
      };
      return { ...d, ...SHAPE['sec-p4-fta-leaf'].size(d) };
    }
    const tok = isTop ? '--um-rose' : '--um-orange';
    const d = {
      id, label: elName(n), type: nt, k: 'security', shape: 'sec-card',
      prim: isTop ? 'chamfer' : undefined, glyph: isTop ? 'alert' : 'rel.orGate', jaggedThreat: isTop,
      tag: kindWord(nt), badge: prob, sub: SEC_HAS(p.cutSet) ? `MCS ${p.cutSet}` : '',
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 12%, var(--um-panel))`,
      aria: `${secWord('Event', n)} ${elName(n)}${prob ? `, ${prob}` : ''}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['sec-card'].size(d) };
  });
  const edges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const cond = e.type === 'rel.Conditioning', lw = secLineWord('Fault Input', e);
    const lbl = SEC_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'rel.FaultInput', from: e.from, to: e.to, label: lbl,
      style: cond ? 'dashed' : undefined,
      end: { from: 'none', to: 'arrow', ...(cond ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'right' ? 'right' : 'down', gap: 52, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    secLeg(`<path d="${TYPED_SHAPES.gatePath('AND', 3, 2, 22, 12)}" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.3"/>`, 'IEC 61025 Gate', 'AND / OR / INHIBIT gate'),
    secLeg('<circle cx="14" cy="8" r="6" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.3"/>', 'Basic Event', 'Leaf failure with probability p'),
    secLeg('<path d="M14 2L24 8L14 14L4 8Z" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.3"/>', 'Undeveloped', 'Unexpanded external fault'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, secGridVal(model, view));
}

registerDiagramType('rel.fault-tree', {
  title: 'fault tree analysis (FTA)',
  pack: 'sec',
  untyped: 'Event',
  untypedLine: 'Fault Input',
  elements: ['rel.TopEvent', 'rel.IntermediateEvent', 'rel.Gate', 'rel.BasicEvent', 'rel.UndevelopedEvent', 'rel.HouseEvent'].map(type => ({ type, label: kindWord(type) })),
  lines: ['rel.FaultInput', 'rel.Conditioning'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'rel.Gate': [{ key: 'gate', label: 'Gate Kind', kind: 'enum', options: ['AND', 'OR', 'NAND', 'NOR', 'XOR', 'INHIBIT', 'PRIORITY-AND'] }],
    'rel.BasicEvent': [{ key: 'p', label: 'Probability', kind: 'number' }],
    'rel.TopEvent': [{ key: 'p', label: 'Probability', kind: 'number' }],
    'rel.HouseEvent': [{ key: 'state', label: 'House State', kind: 'enum', options: ['TRUE', 'FALSE'] }],
  },
  flowRole: e => (!SEC_OBJ(e) ? null : e.type === 'rel.Conditioning' ? 'dep' : 'branch'),
  zoneOf: x => (!SEC_OBJ(x) ? null : x.type === 'rel.TopEvent' ? 'first' : ['rel.BasicEvent', 'rel.UndevelopedEvent', 'rel.HouseEvent'].includes(x.type) ? 'under' : null),
  layout: SEC_P4_ftaGeo,
  validate(model, view) {
    const out = [], I = secIdx(model), shown = new Set(SEC_ARR(view && view.nodeIds));
    const treeEdges = I.edges.filter(e => !isGone(e) && shown.has(e.from) && shown.has(e.to));
    if (SEC_P4_hasCycle([...shown], treeEdges)) {
      out.push({ level: 'error', rule: 'fta-acyclic', path: 'edges', ids: [...shown], message: 'fta-acyclic: fault tree contains a cycle' });
    }
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = SEC_P(n);
      if (p.p != null && (typeof p.p !== 'number' || !Number.isFinite(p.p) || p.p < 0 || p.p > 1)) {
        out.push({ level: 'error', rule: 'fta-probability', path: `nodes[${i}].props.p`, ids: [n.id], message: `fta-probability: "${elName(n)}" probability ${jsonText(p.p)} must be in [0, 1]` });
      }
      if (n.type === 'rel.Gate' && p.gate != null && !SEC_P4_GATE_KINDS.has(String(p.gate).trim().toUpperCase().replace(/[_\s]+/g, '-'))) {
        out.push({ level: 'error', rule: 'fta-gate-kind', path: `nodes[${i}].props.gate`, ids: [n.id], message: `fta-gate-kind: gate "${elName(n)}" kind ${jsonText(p.gate)} is not a valid IEC 61025 gate` });
      }
    });
    return out;
  },
  rules: SEC_P4_FTA_RULES,
  word: secWordHook('Event'),
  rows: secRowsHook(['gate', 'p', 'state']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a fault tree analysis of ${secPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Event', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    controls: ['fault'],
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 440); },
    interact: secM_focusInteract,
    scrub(svg, geo, t) {
      SEC_P4_mTreeScrub(svg, geo, t, n => n && (n.type === 'rel.TopEvent' || n.type === 'rel.BasicEvent'));
    },
    simulate(svg, geo, arg, opts) {
      return SEC_P4_mSim(svg, geo, arg, opts, 'fault', (s, g) => {
        const anims = [];
        const nodes = (g && g.nodes) || [], edges = (g && g.edges) || [];
        const cutSet = new Set(nodes.filter(n => n.type === 'rel.TopEvent' || n.type === 'rel.BasicEvent' || n.type === 'rel.Gate').map(n => n.id));
        s.querySelectorAll('.edge-g').forEach((el, i) => {
          const e = edges[i];
          if (e && e.type !== 'rel.Conditioning') el.classList.add('um-attack-edge');
        });
        s.querySelectorAll('.node[data-id]').forEach((el, i) => {
          if (cutSet.has(el.getAttribute('data-id'))) {
            el.classList.add('um-wave');
            if (!opts || !opts.still) {
              const a = secM_waapi(el, [{ opacity: 0.7 }, { opacity: 1 }, { opacity: 0.7 }], { duration: 1600, delay: (i % 4) * 140, iterations: Infinity });
              if (a) anims.push(a);
            }
          }
        });
        return anims;
      });
    },
    story(model, viewId) {
      const I = secIdx(model), v = SEC_P4_viewObj(model, viewId);
      const shown = new Set(SEC_ARR(v && v.nodeIds));
      const nodes = [...shown].map(id => I.at.get(id)).filter(Boolean);
      const basics = nodes.filter(n => n.type === 'rel.BasicEvent' || n.type === 'rel.HouseEvent').map(n => n.id);
      const gates = nodes.filter(n => n.type === 'rel.Gate').map(n => n.id);
      const tops = nodes.filter(n => n.type === 'rel.TopEvent').map(n => n.id);
      const out = [
        basics.length ? { focus: basics, title: 'Basic & External Events', caption: 'Independent component faults and external conditions initiating cut sets.' } : null,
        gates.length ? { focus: gates, title: 'Boolean Fault Gates', caption: 'AND/OR/INHIBIT logic combines basic events upward.' } : null,
        tops.length ? { focus: tops, title: 'Top Event Hazard', caption: 'System-level failure probability derived from minimal cut sets.' } : null,
      ].filter(Boolean);
      return out.length ? { id: `${(v && v.id) || 'fta'}-story`, title: `${labelOr(v && v.title, 'Fault Tree')} — Minimal Cut Set`, steps: out } : null;
    },
  },
  edits: SEC_P4_edits('rel.BasicEvent', 'rel.FaultInput'),
});

/* ============================================================================
   14. sec.bowtie — Bow-Tie Risk & Barrier Analysis
   ============================================================================ */
const SEC_P4_BOWTIE_RULES = {
  'bowtie-hazard': 'Bow-Tie diagram should include a central HazardKnot top event',
  'bowtie-effectiveness': 'barrier effectiveness must be between 0 and 1 (or 0..100)',
};

function SEC_P4_bowtieGeo({ model, view, pos }) {
  const I = secIdx(model), shown = [...new Set(SEC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const stageOf = n => {
    const t = n.type || '';
    if (t === 'sec.ThreatSource') return 0;
    if (t === 'sec.PreventiveBarrier') return 1;
    if (t === 'sec.HazardKnot') return 2;
    if (t === 'sec.RecoveryBarrier') return 3;
    if (t === 'sec.Consequence') return 4;
    return 0;
  };
  const cols = [[], [], [], [], []];
  shown.forEach(id => { cols[stageOf(I.at.get(id))].push(id); });
  const down = view.direction === 'down';
  const stageW = [164, 138, 152, 138, 164], stageH = [58, 60, 74, 60, 58];
  const colGap = 48, rowGap = 22, padX = 28, padY = 28;
  const maxRows = Math.max(1, maxOf(cols.map(c => c.length), 1));
  const spanH = maxRows * 68 + Math.max(0, maxRows - 1) * rowGap;
  const colX = [];
  let cx = padX;
  for (let c = 0; c < 5; c++) { colX.push(cx); cx += stageW[c] + colGap; }
  const nodes = [], order = [];
  const occupied = new Set();
  cols.forEach((ids, ci) => {
    const cnt = ids.length;
    if (!cnt) return;
    const h = stageH[ci], w = stageW[ci];
    const totalH = cnt * h + (cnt - 1) * rowGap;
    const startY = padY + (spanH - totalH) / 2;
    ids.forEach((id, ri) => {
      const n = I.at.get(id), p = SEC_P(n);
      const autoCol = down ? ri : ci, autoRow = down ? ci : ri;
      const ax = down ? startY + ri * (w + rowGap) : colX[ci];
      const ay = down ? colX[ci] : startY + ri * (h + rowGap);
      const pin = SEC_P4_pinOf(view, pos, id);
      let col = autoCol, row = autoRow, x = r2(ax), y = r2(ay);
      if (pin) {
        col = pin[0]; row = pin[1];
        x = r2(ax + (col - autoCol) * 44);
        y = r2(ay + (row - autoRow) * (h + rowGap));
        let occGuard = 0;
        while (occupied.has(`${x},${y}`) && occGuard++ < 200) { y += h + rowGap; }
      }
      occupied.add(`${x},${y}`);
      const effRaw = typeof p.effectiveness === 'number' ? p.effectiveness : 0.85;
      const eff = effRaw > 1 ? effRaw / 100 : effRaw;
      const isHazard = ci === 2, isBar = ci === 1 || ci === 3, isThreat = ci === 0;
      const sev = String(p.severity || p.likelihood || '').toLowerCase();
      const tok = isHazard ? '--um-rose'
        : isBar ? (eff >= 0.8 ? '--um-green' : eff >= 0.5 ? '--um-amber' : '--um-rose')
        : isThreat ? (SEC_P4_SEV_TOK[sev] || '--um-orange')
        : (SEC_P4_SEV_TOK[sev] || '--um-rose');
      const btKind = isHazard ? 'hazard' : isBar ? 'barrier' : 'wing';
      const sub = isBar ? `eff ${Math.round(eff * 100)}%` : sev ? sev : SEC_HAS(p.rate) ? String(p.rate) : '';
      nodes.push({
        id, label: elName(n), type: n.type || 'sec.ThreatSource', k: 'security', shape: 'sec-p4-bowtie',
        btKind, eff, glyph: isThreat ? 'skull' : ci === 4 ? 'alert' : 'shield',
        tag: isHazard ? 'TOP EVENT' : kindWord(n.type || 'sec.ThreatSource'), sub,
        strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) ${isHazard ? 16 : 11}%, var(--um-panel))`,
        dashed: isBar && eff < 0.5,
        x, y, w, h, col, row,
        aria: `${secWord('Threat Source', n)} ${elName(n)}${sub ? `, ${sub}` : ''}`,
      });
      order.push(id);
    });
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const rawEdges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to && byId[e.from] && byId[e.to]);
  const outList = new Map(), inList = new Map();
  rawEdges.forEach(e => {
    if (!outList.has(e.from)) outList.set(e.from, []);
    outList.get(e.from).push(e.id);
    if (!inList.has(e.to)) inList.set(e.to, []);
    inList.get(e.to).push(e.id);
  });
  outList.forEach(arr => arr.sort((a, b) => {
    const ea = rawEdges.find(x => x.id === a), eb = rawEdges.find(x => x.id === b);
    return (byId[ea.to].y - byId[eb.to].y) || (byId[ea.to].x - byId[eb.to].x);
  }));
  inList.forEach(arr => arr.sort((a, b) => {
    const ea = rawEdges.find(x => x.id === a), eb = rawEdges.find(x => x.id === b);
    return (byId[ea.from].y - byId[eb.from].y) || (byId[ea.from].x - byId[eb.from].x);
  }));
  const edges = rawEdges.map((e, ei) => {
    const s = byId[e.from], t = byId[e.to];
    const lw = secLineWord('Escalation Path', e);
    const lbl = SEC_HAS(e.label) ? String(e.label) : undefined;
    const isConseq = e.type === 'sec.ConsequencePath' || (s.col >= 2 && t.col > 2);
    const oi = (outList.get(e.from) || []).indexOf(e.id), oc = (outList.get(e.from) || []).length || 1;
    const ii = (inList.get(e.to) || []).indexOf(e.id), ic = (inList.get(e.to) || []).length || 1;
    const frac = (k, cnt) => (cnt <= 1 ? 0.5 : 0.25 + (0.5 * k) / (cnt - 1));
    let pts, fs, ts;
    if (down) {
      fs = 'B'; ts = 'T';
      const sx = r2(s.x + s.w * frac(oi, oc)), sy = r2(s.y + s.h);
      const tx = r2(t.x + t.w * frac(ii, ic)), ty = r2(t.y);
      const midY = r2((sy + ty) / 2 + ((ei % 3) - 1) * 5);
      pts = Math.abs(sx - tx) < 2 ? [[sx, sy], [tx, ty]] : [[sx, sy], [sx, midY], [tx, midY], [tx, ty]];
    } else {
      fs = 'R'; ts = 'L';
      const sx = r2(s.x + s.w), sy = r2(s.y + s.h * frac(oi, oc));
      const tx = r2(t.x), ty = r2(t.y + t.h * frac(ii, ic));
      const midX = r2((sx + tx) / 2 + ((ei % 3) - 1) * 5);
      pts = Math.abs(sy - ty) < 2 ? [[sx, sy], [tx, ty]] : [[sx, sy], [midX, sy], [midX, ty], [tx, ty]];
    }
    const lblBox = SEC_P4_edgeLbl(pts, lbl, -11);
    return {
      id: e.id, _id: e.id, type: e.type || 'sec.EscalationPath', from: e.from, to: e.to, s, t, fs, ts,
      pts, p1: pts[0], p2: pts[pts.length - 1], label: lbl, ...(lblBox ? { lbl: lblBox } : {}),
      style: isConseq ? 'security' : undefined,
      end: { from: 'none', to: 'arrow' },
      aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(s)} to ${elName(t)}`,
    };
  });
  let maxX = 480, maxY = 240;
  nodes.forEach(n => { maxX = Math.max(maxX, n.x + n.w + padX); maxY = Math.max(maxY, n.y + n.h + padY); });
  const knot = nodes.find(n => n.btKind === 'hazard') || null;
  const legend = [
    secLeg('<path d="M2 3L12 8L2 13Z M26 3L16 8L26 13Z" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.3"/>', 'Bow-Tie Wings', 'Threats left, consequences right'),
    secLeg('<rect x="8" y="2" width="12" height="12" rx="2" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.3"/>', 'Barrier', 'Preventive or recovery control'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({
    nodes, edges, groups: [], families: [], lanes: [], byId,
    bounds: { x: 0, y: 0, w: r2(maxX), h: r2(maxY) }, map: false, legend, slots,
    order: [...order, ...edges.map(e => e.id)],
    bowtie: knot ? { cx: r2(knot.x + knot.w / 2), cy: r2(knot.y + knot.h / 2), w: r2(maxX - padX), h: r2(maxY - padY), padX, padY, down } : null,
  }, secGridVal(model, view));
}

function SEC_P4_bowtieDraw(g) {
  const bt = g && g.bowtie;
  if (!bt || bt.down) return { under: '', over: '' };
  const lw = `M${r2(bt.padX)} ${r2(bt.padY)}L${r2(bt.cx)} ${r2(bt.cy)}L${r2(bt.padX)} ${r2(bt.h)}Z`;
  const rw = `M${r2(bt.w)} ${r2(bt.padY)}L${r2(bt.cx)} ${r2(bt.cy)}L${r2(bt.w)} ${r2(bt.h)}Z`;
  return {
    under: `<g class="bowtie-wings" aria-hidden="true"><path d="${lw}" fill="var(--um-amber)" opacity="0.04"/><path d="${rw}" fill="var(--um-rose)" opacity="0.04"/></g>`,
    over: '',
  };
}

registerDiagramType('sec.bowtie', {
  title: 'Bow-Tie risk analysis',
  pack: 'sec',
  untyped: 'Threat Source',
  untypedLine: 'Escalation Path',
  elements: ['sec.ThreatSource', 'sec.PreventiveBarrier', 'sec.HazardKnot', 'sec.RecoveryBarrier', 'sec.Consequence'].map(type => ({ type, label: kindWord(type) })),
  lines: ['sec.EscalationPath', 'sec.ConsequencePath'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'sec.PreventiveBarrier': [{ key: 'effectiveness', label: 'Effectiveness', kind: 'number' }],
    'sec.RecoveryBarrier': [{ key: 'effectiveness', label: 'Effectiveness', kind: 'number' }],
    'sec.ThreatSource': [{ key: 'likelihood', label: 'Likelihood', kind: 'enum', options: ['low', 'medium', 'high', 'critical'] }],
    'sec.Consequence': [{ key: 'severity', label: 'Severity', kind: 'enum', options: ['low', 'medium', 'high', 'critical'] }],
  },
  layout: { run: (model, view, opts) => SEC_P4_bowtieGeo({ model, view, pos: (opts && opts.pos) || {} }), rank: false },
  draw: SEC_P4_bowtieDraw,
  validate(model, view) {
    const out = [], I = secIdx(model), shown = new Set(SEC_ARR(view && view.nodeIds));
    const hasKnot = [...shown].some(id => I.at.get(id)?.type === 'sec.HazardKnot');
    if (shown.size >= 3 && !hasKnot) {
      out.push({ level: 'warning', rule: 'bowtie-hazard', path: 'nodes', ids: [...shown], message: 'bowtie-hazard: Bow-Tie diagram should include a central sec.HazardKnot' });
    }
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = SEC_P(n);
      if ((n.type === 'sec.PreventiveBarrier' || n.type === 'sec.RecoveryBarrier') && p.effectiveness != null && (typeof p.effectiveness !== 'number' || p.effectiveness < 0 || p.effectiveness > 100)) {
        out.push({ level: 'error', rule: 'bowtie-effectiveness', path: `nodes[${i}].props.effectiveness`, ids: [n.id], message: `bowtie-effectiveness: barrier "${elName(n)}" effectiveness ${jsonText(p.effectiveness)} out of range` });
      }
    });
    return out;
  },
  rules: SEC_P4_BOWTIE_RULES,
  word: secWordHook('Threat Source'),
  rows: secRowsHook(['effectiveness', 'likelihood', 'severity', 'rate']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Bow-Tie risk model of ${secPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Threat Source', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    controls: ['fault'],
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 440); },
    interact: secM_focusInteract,
    scrub: secM_flowScrub,
    simulate(svg, geo, arg, opts) {
      return SEC_P4_mSim(svg, geo, arg, opts, 'fault', (s, g) => {
        const anims = [];
        const nodes = (g && g.nodes) || [];
        const breach = new Set(nodes.filter(n => n.btKind === 'hazard' || (n.btKind === 'barrier' && n.eff < 0.75) || n.type === 'sec.Consequence').map(n => n.id));
        s.querySelectorAll('.edge-g').forEach(el => el.classList.add('um-attack-edge'));
        s.querySelectorAll('.node[data-id]').forEach((el, i) => {
          const id = el.getAttribute('data-id');
          if (breach.has(id) || i === 0) {
            el.classList.add('um-wave');
            if (!opts || !opts.still) {
              const a = secM_waapi(el, [{ opacity: 0.7 }, { opacity: 1 }, { opacity: 0.7 }], { duration: 1500, delay: (i % 4) * 120, iterations: Infinity });
              if (a) anims.push(a);
            }
          }
        });
        return anims;
      });
    },
    story(model, viewId) {
      const I = secIdx(model), v = SEC_P4_viewObj(model, viewId);
      const shown = new Set(SEC_ARR(v && v.nodeIds));
      const nodes = [...shown].map(id => I.at.get(id)).filter(Boolean);
      const left = nodes.filter(n => n.type === 'sec.ThreatSource' || n.type === 'sec.PreventiveBarrier').map(n => n.id);
      const knot = nodes.filter(n => n.type === 'sec.HazardKnot').map(n => n.id);
      const right = nodes.filter(n => n.type === 'sec.RecoveryBarrier' || n.type === 'sec.Consequence').map(n => n.id);
      const out = [
        left.length ? { focus: left, title: 'Threats & Preventive Barriers', caption: 'Left-wing hazard causes intercepted by preventive controls.' } : null,
        knot.length ? { focus: knot, title: 'Central Hazard Knot', caption: 'Loss-of-control top event where preventive failures converge.' } : null,
        right.length ? { focus: right, title: 'Recovery Barriers & Consequences', caption: 'Right-wing mitigation controls limiting downstream consequence severity.' } : null,
      ].filter(Boolean);
      return out.length ? { id: `${(v && v.id) || 'bowtie'}-story`, title: `${labelOr(v && v.title, 'Bow-Tie')} — Risk Barriers`, steps: out } : null;
    },
  },
  edits: SEC_P4_edits('sec.PreventiveBarrier', 'sec.EscalationPath'),
});

/* ============================================================================
   15. sec.auth-flow — Auth / OAuth2 / OIDC / SAML Protocol Flow
   ============================================================================ */
const SEC_P4_AUTH_RULES = {
  'auth-pkce': 'public OAuth2/OIDC clients should enable PKCE (pkce !== false)',
  'auth-tls': 'token exchanges and auth redirects must use TLS (tls !== false)',
};

function SEC_P4_authFlowGeo({ model, view, pos }) {
  const I = secIdx(model), shown = [...new Set(SEC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const headW = 152, headH = 62, colGap = 52, padX = 32, padY = 24, msgStep = 46;
  const down = view.direction === 'down';
  const nodes = [], order = [];
  const occupied = new Set();
  let curX = padX;
  shown.forEach((id, ci) => {
    const n = I.at.get(id), p = SEC_P(n), nt = n.type || 'sec.ClientApp';
    const isUser = nt === 'sec.UserAgent', isIdp = nt === 'sec.AuthServer', isRes = nt === 'sec.ResourceAPI';
    const prim = isUser ? 'actor' : isIdp ? 'shield' : isRes ? 'cylinder' : 'chamfer';
    const glyph = isUser ? 'actor' : isIdp ? 'lock' : isRes ? 'key' : 'ux.browser';
    const tok = isUser ? '--um-slate' : isIdp ? '--um-green' : isRes ? '--um-violet' : '--um-cyan';
    const badge = SEC_HAS(p.grant) ? String(p.grant) : p.pkce ? 'PKCE' : '';
    const autoCol = down ? 0 : ci, autoRow = down ? ci : 0;
    const d = {
      id, label: elName(n), type: nt, k: isRes ? 'database' : 'backend', shape: 'sec-card',
      prim, glyph, accentGlyph: true, badgeAccent: Boolean(badge),
      tag: kindWord(nt), badge, sub: SEC_HAS(p.protocol) ? String(p.protocol) : '',
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${secWord('Client App', n)} ${elName(n)}${badge ? `, ${badge}` : ''}`,
    };
    const sz = SHAPE['sec-card'].size(d);
    const w = Math.max(headW, sz.w), h = Math.max(headH, sz.h);
    const ax = curX, ay = padY;
    const pin = SEC_P4_pinOf(view, pos, id);
    let col = autoCol, row = autoRow, x = r2(ax), y = r2(ay);
    if (pin) {
      col = pin[0]; row = pin[1];
      x = r2(ax + (col - autoCol) * 44);
      y = r2(ay + (row - autoRow) * 18);
      let occGuard = 0;
      while (occupied.has(`${x},${y}`) && occGuard++ < 200) { x += w + colGap; }
    }
    occupied.add(`${x},${y}`);
    curX = r2(ax + w + colGap);
    nodes.push({ ...d, w, h, x, y, col, row });
    order.push(id);
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const maxHeadBot = Math.max(padY + headH, maxOf(nodes.map(n => n.y + n.h), padY + headH));
  const stemStartY = maxHeadBot + 10;
  const rawEdges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && byId[e.from] && byId[e.to]);
  const edges = rawEdges.map((e, idx) => {
    const s = byId[e.from], t = byId[e.to], p = SEC_P(e);
    const lw = secLineWord('Auth Message', e);
    const baseLbl = SEC_HAS(e.label) ? String(e.label) : '';
    const lbl = baseLbl ? `${idx + 1}. ${baseLbl}` : undefined;
    const my = r2(stemStartY + 34 + idx * msgStep);
    const sx = r2(s.x + s.w / 2), tx = r2(t.x + t.w / 2);
    const self = e.from === e.to;
    const pts = self ? [[sx, my], [sx + 34, my], [sx + 34, my + 20], [sx, my + 20]] : [[sx, my], [tx, my]];
    const lblBox = lbl ? SEC_P4_edgeLbl(pts, lbl, -12) : undefined;
    const isToken = e.type === 'sec.TokenExchange', isRedir = e.type === 'sec.Redirect';
    return {
      id: e.id, _id: e.id, type: e.type || 'sec.AuthMessage', from: e.from, to: e.to, s, t, fs: sx <= tx ? 'R' : 'L', ts: sx <= tx ? 'L' : 'R',
      pts, p1: pts[0], p2: pts[pts.length - 1], label: lbl, ...(lblBox ? { lbl: lblBox } : {}),
      style: isToken ? 'added' : isRedir ? 'dashed' : undefined,
      end: { from: 'none', to: isRedir ? 'open' : 'arrow', ...(isRedir ? { dashed: true } : {}) },
      msgY: my, isToken, scope: p.scope,
      aria: `${lw}${baseLbl ? ' ' + baseLbl : ''} from ${elName(s)} to ${elName(t)}`,
    };
  });
  const stemEndY = stemStartY + Math.max(60, rawEdges.length * msgStep + 34);
  const stems = nodes.map(n => ({ id: n.id, x: r2(n.x + n.w / 2), y1: r2(n.y + n.h), y2: r2(stemEndY), tok: n.accentVar || 'var(--um-border-2)' }));
  const maxX = Math.max(420, maxOf(nodes.map(n => n.x + n.w + padX), 420), maxOf(edges.flatMap(e => e.pts.map(pt => pt[0] + 40)), 420));
  const legend = [
    secLeg('<path d="M2 8H20" stroke="var(--um-green)" stroke-width="1.5"/><path d="M18 4L25 8L18 12Z" fill="var(--um-green)"/>', 'Token Exchange', 'Signed OAuth2 / OIDC / SAML token grant'),
    secLeg('<path d="M2 8H20" stroke="var(--um-violet)" stroke-width="1.4" stroke-dasharray="3 2"/><path d="M18 4L25 8L18 12" fill="none" stroke="var(--um-violet)" stroke-width="1.4"/>', 'Redirect', 'HTTP 302 user-agent redirect'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({
    nodes, edges, groups: [], families: [], lanes: [], byId,
    bounds: { x: 0, y: 0, w: r2(maxX), h: r2(stemEndY + 24) }, map: false, legend, slots,
    order: [...order, ...edges.map(e => e.id)],
    authStems: { stems, edges: edges.map(e => ({ x1: e.pts[0][0], x2: e.pts[e.pts.length - 1][0], y: e.msgY, isToken: e.isToken })) },
  }, secGridVal(model, view));
}

function SEC_P4_authFlowDraw(g) {
  const au = g && g.authStems;
  if (!au) return { under: '', over: '' };
  const stems = au.stems.map(st => `<line x1="${st.x}" y1="${st.y1}" x2="${st.x}" y2="${st.y2}" stroke="${st.tok}" stroke-width="1.3" stroke-dasharray="5 4" opacity="0.65"/>`).join('');
  const acts = au.edges.map(e => `<rect x="${r2(e.x2 - 4)}" y="${r2(e.y - 6)}" width="8" height="22" rx="2" fill="var(--um-panel-2)" stroke="${e.isToken ? 'var(--um-green)' : 'var(--um-border-2)'}" stroke-width="1"/>`).join('');
  return { under: `<g class="auth-stems" aria-hidden="true">${stems}${acts}</g>`, over: '' };
}

registerDiagramType('sec.auth-flow', {
  title: 'auth / OAuth2 / OIDC protocol flow',
  pack: 'sec',
  untyped: 'Client App',
  untypedLine: 'Auth Message',
  elements: ['sec.UserAgent', 'sec.ClientApp', 'sec.AuthServer', 'sec.ResourceAPI'].map(type => ({ type, label: kindWord(type) })),
  lines: ['sec.AuthMessage', 'sec.TokenExchange', 'sec.Redirect'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'sec.ClientApp': [{ key: 'clientType', label: 'Client Type', kind: 'enum', options: ['public', 'confidential'] }, { key: 'pkce', label: 'PKCE', kind: 'bool' }, { key: 'grant', label: 'Grant', kind: 'text' }],
    'sec.AuthServer': [{ key: 'protocol', label: 'Protocol', kind: 'enum', options: ['OIDC', 'OAuth2', 'SAML'] }],
    'sec.TokenExchange': [{ key: 'tls', label: 'TLS', kind: 'bool' }, { key: 'scope', label: 'Scope', kind: 'text' }],
  },
  layout: { run: (model, view, opts) => SEC_P4_authFlowGeo({ model, view, pos: (opts && opts.pos) || {} }), rank: false },
  draw: SEC_P4_authFlowDraw,
  validate(model, view) {
    const out = [], I = secIdx(model), shown = new Set(SEC_ARR(view && view.nodeIds));
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'sec.ClientApp') return;
      const p = SEC_P(n);
      if (String(p.clientType || '').toLowerCase() === 'public' && p.pkce === false) {
        out.push({ level: 'warning', rule: 'auth-pkce', path: `nodes[${i}].props.pkce`, ids: [n.id], message: `auth-pkce: public client "${elName(n)}" should enable PKCE` });
      }
    });
    SEC_ARR(model && model.edges).forEach((e, i) => {
      if (!SEC_OBJ(e) || isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      if ((e.type === 'sec.TokenExchange' || e.type === 'sec.Redirect') && SEC_P(e).tls === false) {
        out.push({ level: 'error', rule: 'auth-tls', path: `edges[${i}].props.tls`, ids: [e.id], message: `auth-tls: "${e.id}" must use TLS` });
      }
    });
    return out;
  },
  rules: SEC_P4_AUTH_RULES,
  word: secWordHook('Client App'),
  rows: secRowsHook(['clientType', 'pkce', 'grant', 'protocol', 'scope']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an authentication protocol flow of ${secPlural(ids.length, 'participant')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Client App', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'sequence-cascade',
    controls: ['trace'],
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 420); },
    interact: secM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = secM_clamp01(t), reset = u >= 0.999;
      const edges = (geo && geo.edges) || [];
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        if (reset) { el.classList.remove('um-wave'); secM_sty(el, 'opacity', '1'); return; }
        secM_sty(el, 'opacity', String(r2(0.45 + 0.55 * secM_clamp01(u / 0.25))));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        if (reset) { el.classList.remove('um-trace-hot'); secM_sty(el, 'opacity', '1'); return; }
        const p = i / Math.max(1, edges.length);
        const f = secM_clamp01((u - p * 0.65) / 0.25);
        el.classList.toggle('um-trace-hot', u >= p * 0.65 && u <= p * 0.65 + 0.3);
        secM_sty(el, 'opacity', String(r2(0.15 + 0.85 * f)));
      });
    },
    simulate(svg, geo, arg, opts) {
      return SEC_P4_mSim(svg, geo, arg, opts, 'trace', (s, g) => {
        const anims = [];
        const edges = (g && g.edges) || [];
        s.querySelectorAll('.edge-g').forEach((el, i) => {
          el.classList.add('um-trace-hot');
          const path = el.querySelector('.edge');
          if (path && typeof path.animate === 'function' && (!opts || !opts.still) && edges[i]) {
            anims.push(path.animate([{ strokeDashoffset: '20' }, { strokeDashoffset: '0' }], { duration: 1500, delay: i * 160, iterations: Infinity }));
          }
        });
        s.querySelectorAll('.node[data-id]').forEach((el, i) => {
          el.classList.add('um-wave');
          if (!opts || !opts.still) {
            const a = secM_waapi(el, [{ opacity: 0.78 }, { opacity: 1 }, { opacity: 0.78 }], { duration: 1600, delay: i * 150, iterations: Infinity });
            if (a) anims.push(a);
          }
        });
        return anims;
      });
    },
    story(model, viewId) {
      const I = secIdx(model), v = SEC_P4_viewObj(model, viewId);
      const shown = new Set(SEC_ARR(v && v.nodeIds));
      const nodes = [...shown].map(id => I.at.get(id)).filter(Boolean);
      const agents = nodes.filter(n => n.type === 'sec.UserAgent' || n.type === 'sec.ClientApp').map(n => n.id);
      const idps = nodes.filter(n => n.type === 'sec.AuthServer').map(n => n.id);
      const apis = nodes.filter(n => n.type === 'sec.ResourceAPI').map(n => n.id);
      const out = [
        agents.length ? { focus: agents, title: 'Authorization Request & PKCE', caption: 'User-Agent and Client initiate authorization code + PKCE challenge.' } : null,
        idps.length ? { focus: idps, title: 'IdP Consent & Token Grant', caption: 'Authorization Server verifies PKCE verifier and issues signed tokens.' } : null,
        apis.length ? { focus: apis, title: 'Bearer Resource Access', caption: 'Client presents JWT access token to the protected Resource API.' } : null,
      ].filter(Boolean);
      return out.length ? { id: `${(v && v.id) || 'auth'}-story`, title: `${labelOr(v && v.title, 'Auth Flow')} — Token Exchange`, steps: out } : null;
    },
  },
  edits: SEC_P4_edits('sec.ClientApp', 'sec.AuthMessage'),
});

/* ============================================================================
   16. rel.event-tree — Event Tree Analysis (ETA)
   ============================================================================ */
const SEC_P4_ETA_RULES = {
  'eta-prob-range': 'branch probability prob must be a number in [0, 1]',
  'eta-branch-sum': 'outgoing branch probabilities from one node should sum to at most 1.0',
};

function SEC_P4_eventTreeGeo({ model, view, pos }) {
  const I = secIdx(model), shown = [...new Set(SEC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const rawEdges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const children = new Map(shown.map(id => [id, []]));
  const inDeg = new Map(shown.map(id => [id, 0]));
  rawEdges.forEach(e => {
    children.get(e.from).push({ id: e.to, e });
    inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1);
  });
  children.forEach(list => list.sort((a, b) => {
    const ba = String(SEC_P(a.e).branch || '').toLowerCase() === 'failure' ? 1 : 0;
    const bb = String(SEC_P(b.e).branch || '').toLowerCase() === 'failure' ? 1 : 0;
    return ba - bb;
  }));
  const depth = new Map(shown.map(id => [id, 0]));
  for (let k = 0; k < shown.length; k++) {
    let ch = false;
    rawEdges.forEach(e => {
      const nd = (depth.get(e.from) || 0) + 1;
      if (nd > (depth.get(e.to) || 0)) { depth.set(e.to, nd); ch = true; }
    });
    if (!ch) break;
  }
  const roots = shown.filter(id => (inDeg.get(id) || 0) === 0);
  const orderRoots = roots.length ? roots : shown.slice(0, 1);
  const leafSlot = new Map();
  let leafIdx = 0;
  const visited = new Set();
  const assignY = id => {
    if (visited.has(id)) return leafSlot.get(id) ?? 0;
    visited.add(id);
    const kids = children.get(id) || [];
    if (!kids.length) {
      const y = leafIdx++;
      leafSlot.set(id, y);
      return y;
    }
    const ys = kids.map(k => assignY(k.id));
    const mid = ys.reduce((a, b) => a + b, 0) / ys.length;
    leafSlot.set(id, mid);
    return mid;
  };
  orderRoots.forEach(assignY);
  shown.forEach(id => { if (!visited.has(id)) assignY(id); });
  const down = view.direction === 'down';
  let maxLblW = 0;
  rawEdges.forEach(e => {
    const p = SEC_P(e);
    const lt = [SEC_HAS(e.label) ? e.label : '', p.prob != null ? `(${p.prob})` : ''].filter(SEC_HAS).join(' ');
    if (lt) maxLblW = Math.max(maxLblW, textW(lt, 10) + 12);
  });
  const nodeW = Math.max(156, Math.min(208, Math.ceil(maxOf(shown.map(id => textW(elName(I.at.get(id)), 11) + 40), 156))));
  const nodeH = 54, colGap = Math.max(96, Math.ceil(maxLblW + 28)), rowGap = 28, padX = 28, padY = 48;
  const nodes = [], order = [];
  const occupied = new Set();
  shown.forEach(id => {
    const n = I.at.get(id), p = SEC_P(n), nt = n.type || 'rel.BarrierBranch';
    const d0 = depth.get(id) || 0, r0 = leafSlot.get(id) || 0;
    const autoCol = down ? Math.round(r0) : d0, autoRow = down ? d0 : Math.round(r0);
    const ax = down ? padX + r0 * (nodeW + 24) : padX + d0 * (nodeW + colGap);
    const ay = down ? padY + d0 * (nodeH + colGap) : padY + r0 * (nodeH + rowGap);
    const pin = SEC_P4_pinOf(view, pos, id);
    let col = autoCol, row = autoRow, x = r2(ax), y = r2(ay);
    if (pin) {
      col = pin[0]; row = pin[1];
      x = r2(ax + (col - autoCol) * 44);
      y = r2(ay + (row - autoRow) * (nodeH + rowGap));
      let occGuard = 0;
      while (occupied.has(`${x},${y}`) && occGuard++ < 200) { y += nodeH + rowGap; }
    }
    occupied.add(`${x},${y}`);
    const etaKind = nt === 'rel.Outcome' ? 'outcome' : nt === 'rel.InitiatingEvent' ? 'init' : 'branch';
    const sev = String(p.severity || '').toLowerCase();
    const tok = etaKind === 'init' ? '--um-amber'
      : etaKind === 'branch' ? '--um-cyan'
      : (SEC_P4_SEV_TOK[sev] || '--um-rose');
    const sub = p.prob != null ? `p=${p.prob}` : SEC_HAS(p.freq) ? String(p.freq) : '';
    const tag = etaKind === 'outcome' ? (sev ? sev.toUpperCase() : 'OUTCOME') : etaKind === 'init' ? 'INIT' : '';
    nodes.push({
      id, label: elName(n), type: nt, k: 'security', shape: 'sec-p4-eta',
      etaKind, tag, sub,
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 12%, var(--um-panel))`,
      x, y, w: nodeW, h: nodeH, col, row,
      aria: `${secWord('Barrier Branch', n)} ${elName(n)}${sub ? `, ${sub}` : ''}`,
    });
    order.push(id);
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const etaOut = new Map();
  rawEdges.forEach(e => {
    if (!etaOut.has(e.from)) etaOut.set(e.from, []);
    etaOut.get(e.from).push(e.id);
  });
  etaOut.forEach(arr => arr.sort((a, b) => {
    const ea = rawEdges.find(x => x.id === a), eb = rawEdges.find(x => x.id === b);
    return (byId[ea.to].y - byId[eb.to].y) || (byId[ea.to].x - byId[eb.to].x);
  }));
  const edges = rawEdges.map((e, ei) => {
    const s = byId[e.from], t = byId[e.to], p = SEC_P(e);
    const br = String(p.branch || '').toLowerCase(), isFail = br === 'failure';
    const lw = secLineWord('Branch Path', e);
    const lblText = [SEC_HAS(e.label) ? e.label : '', p.prob != null ? `(${p.prob})` : ''].filter(SEC_HAS).join(' ') || undefined;
    const oi = (etaOut.get(e.from) || []).indexOf(e.id), oc = (etaOut.get(e.from) || []).length || 1;
    const frac = oc <= 1 ? 0.5 : 0.32 + (0.36 * oi) / (oc - 1);
    let pts, fs, ts;
    if (down) {
      fs = 'B'; ts = 'T';
      const sx = r2(s.x + s.w * frac), sy = r2(s.y + s.h), tx = r2(t.x + t.w / 2), ty = r2(t.y);
      const midY = r2(sy + (ty - sy) * (0.4 + (oi % 3) * 0.08));
      pts = Math.abs(sx - tx) < 2 ? [[sx, sy], [tx, ty]] : [[sx, sy], [sx, midY], [tx, midY], [tx, ty]];
    } else {
      fs = 'R'; ts = 'L';
      const sx = r2(s.x + s.w), sy = r2(s.y + s.h * frac), tx = r2(t.x), ty = r2(t.y + t.h / 2);
      const midX = r2(sx + Math.max(16, (tx - sx) * (0.28 + (oi % 3) * 0.07)) + (ei % 2) * 2);
      pts = Math.abs(sy - ty) < 2 ? [[sx, sy], [tx, ty]] : [[sx, sy], [midX, sy], [midX, ty], [tx, ty]];
    }
    const lblBox = lblText ? (() => {
      const lw2 = Math.ceil(textW(lblText, 10) + 12), lh2 = 18;
      const last = pts[pts.length - 1], prev = pts[pts.length - 2];
      const cx = down ? last[0] : (prev[0] + last[0]) / 2;
      const cy = down ? (prev[1] + last[1]) / 2 : last[1] - 13;
      const lx = down ? r2(cx - lw2 / 2) : r2(Math.min(Math.max(prev[0] + 6, cx - lw2 / 2), t.x - lw2 - 8));
      return { x: lx, y: r2(cy - lh2 / 2), w: lw2, h: lh2, text: lblText };
    })() : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'rel.BranchPath', from: e.from, to: e.to, s, t, fs, ts,
      pts, p1: pts[0], p2: pts[pts.length - 1], label: lblText, ...(lblBox ? { lbl: lblBox } : {}),
      style: isFail ? 'security' : br === 'success' ? 'added' : undefined,
      end: { from: 'none', to: 'open', dashed: isFail },
      branchKind: br,
      aria: `${lw}${lblText ? ' ' + lblText : ''} from ${elName(s)} to ${elName(t)}`,
    };
  });
  let maxX = 420, maxY = 220;
  nodes.forEach(n => { maxX = Math.max(maxX, n.x + n.w + padX); maxY = Math.max(maxY, n.y + n.h + 28); });
  const maxD = Math.max(0, maxOf(Array.from(depth.values()), 0));
  const headers = [];
  if (!down) {
    for (let d = 0; d <= maxD; d++) {
      const colNodes = nodes.filter(n => (depth.get(n.id) || 0) === d);
      if (colNodes.length) {
        const cx = r2(colNodes[0].x + colNodes[0].w / 2);
        const title = d === 0 ? 'Initiating Event' : d === maxD && colNodes.every(n => n.etaKind === 'outcome') ? 'Outcome' : `Barrier ${d}`;
        headers.push({ x: cx, y: 24, title });
      }
    }
  }
  const legend = [
    secLeg('<path d="M2 8H10V3H25" fill="none" stroke="var(--um-green)" stroke-width="1.4"/>', 'Success Branch', 'Upper branch — safety barrier succeeds'),
    secLeg('<path d="M2 8H10V13H25" fill="none" stroke="var(--um-rose)" stroke-width="1.4" stroke-dasharray="3 2"/>', 'Failure Branch', 'Lower branch — safety barrier fails'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({
    nodes, edges, groups: [], families: [], lanes: [], byId,
    bounds: { x: 0, y: 0, w: r2(maxX), h: r2(maxY) }, map: false, legend, slots,
    order: [...order, ...edges.map(e => e.id)],
    etaHeaders: { headers, maxY: r2(maxY - 12) },
  }, secGridVal(model, view));
}

function SEC_P4_eventTreeDraw(g) {
  const eh = g && g.etaHeaders;
  if (!eh || !eh.headers.length) return { under: '', over: '' };
  const svg = eh.headers.map(h => `<line x1="${h.x}" y1="32" x2="${h.x}" y2="${eh.maxY}" stroke="var(--um-border)" stroke-width="0.8" stroke-dasharray="3 4" opacity="0.5"/><text x="${h.x}" y="${h.y}" text-anchor="middle" fill="var(--um-muted)" style="font:700 10px var(--um-mono, monospace)">${esc(h.title)}</text>`).join('');
  return { under: `<g class="eta-headers" aria-hidden="true">${svg}</g>`, over: '' };
}

registerDiagramType('rel.event-tree', {
  title: 'event tree analysis (ETA)',
  pack: 'sec',
  untyped: 'Barrier Branch',
  untypedLine: 'Branch Path',
  elements: ['rel.InitiatingEvent', 'rel.BarrierBranch', 'rel.Outcome'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'rel.BranchPath', label: 'Branch Path' }],
  props: {
    'rel.InitiatingEvent': [{ key: 'freq', label: 'Frequency', kind: 'text' }],
    'rel.Outcome': [{ key: 'severity', label: 'Severity', kind: 'enum', options: ['safe', 'minor', 'major', 'catastrophic'] }, { key: 'prob', label: 'Path Probability', kind: 'number' }],
    'rel.BranchPath': [{ key: 'branch', label: 'Branch', kind: 'enum', options: ['success', 'failure'] }, { key: 'prob', label: 'Probability', kind: 'number' }],
  },
  layout: { run: (model, view, opts) => SEC_P4_eventTreeGeo({ model, view, pos: (opts && opts.pos) || {} }), rank: false },
  draw: SEC_P4_eventTreeDraw,
  validate(model, view) {
    const out = [], shown = new Set(SEC_ARR(view && view.nodeIds));
    const sumByFrom = new Map();
    SEC_ARR(model && model.edges).forEach((e, i) => {
      if (!SEC_OBJ(e) || isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const pr = SEC_P(e).prob;
      if (pr != null) {
        if (typeof pr !== 'number' || !Number.isFinite(pr) || pr < 0 || pr > 1) {
          out.push({ level: 'error', rule: 'eta-prob-range', path: `edges[${i}].props.prob`, ids: [e.id], message: `eta-prob-range: branch "${e.id}" prob ${jsonText(pr)} must be in [0, 1]` });
        } else {
          sumByFrom.set(e.from, (sumByFrom.get(e.from) || 0) + pr);
        }
      }
    });
    sumByFrom.forEach((tot, fromId) => {
      if (tot > 1.001) {
        out.push({ level: 'warning', rule: 'eta-branch-sum', path: 'edges', ids: [fromId], message: `eta-branch-sum: branches from "${fromId}" sum to ${r2(tot)} (> 1.0)` });
      }
    });
    return out;
  },
  rules: SEC_P4_ETA_RULES,
  word: secWordHook('Barrier Branch'),
  rows: secRowsHook(['freq', 'severity', 'prob', 'branch']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an event tree analysis of ${secPlural(ids.length, 'node')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Barrier Branch', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    controls: ['fault'],
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 440); },
    interact: secM_focusInteract,
    scrub(svg, geo, t) {
      SEC_P4_mTreeScrub(svg, geo, t, n => n && (n.etaKind === 'init' || n.etaKind === 'outcome'));
    },
    simulate(svg, geo, arg, opts) {
      return SEC_P4_mSim(svg, geo, arg, opts, 'fault', (s, g) => {
        const anims = [];
        const edges = (g && g.edges) || [], nodes = (g && g.nodes) || [];
        const failNodes = new Set(nodes.filter(n => n.etaKind === 'init').map(n => n.id));
        edges.forEach((e, i) => {
          if (e.branchKind === 'failure') {
            failNodes.add(e.from); failNodes.add(e.to);
            const el = s.querySelector(`.edge-g[data-i="${i}"]`);
            if (el) el.classList.add('um-attack-edge');
          }
        });
        s.querySelectorAll('.node[data-id]').forEach((el, i) => {
          if (failNodes.has(el.getAttribute('data-id'))) {
            el.classList.add('um-wave');
            if (!opts || !opts.still) {
              const a = secM_waapi(el, [{ opacity: 0.7 }, { opacity: 1 }, { opacity: 0.7 }], { duration: 1500, delay: (i % 4) * 120, iterations: Infinity });
              if (a) anims.push(a);
            }
          }
        });
        return anims;
      });
    },
    story(model, viewId) {
      const I = secIdx(model), v = SEC_P4_viewObj(model, viewId);
      const shown = new Set(SEC_ARR(v && v.nodeIds));
      const nodes = [...shown].map(id => I.at.get(id)).filter(Boolean);
      const init = nodes.filter(n => n.type === 'rel.InitiatingEvent').map(n => n.id);
      const br = nodes.filter(n => n.type === 'rel.BarrierBranch').map(n => n.id);
      const outc = nodes.filter(n => n.type === 'rel.Outcome').map(n => n.id);
      const out = [
        init.length ? { focus: init, title: 'Initiating Event', caption: 'Fault trigger with baseline annual occurrence frequency.' } : null,
        br.length ? { focus: br, title: 'Safety Barrier Decisions', caption: 'Binary success (upper) and failure (lower) safety barrier branches.' } : null,
        outc.length ? { focus: outc, title: 'Consequence Outcomes', caption: 'End-state scenarios ranked by severity and path probability.' } : null,
      ].filter(Boolean);
      return out.length ? { id: `${(v && v.id) || 'eta'}-story`, title: `${labelOr(v && v.title, 'Event Tree')} — Consequence Cascade`, steps: out } : null;
    },
  },
  edits: SEC_P4_edits('rel.Outcome', 'rel.BranchPath'),
});

/* ============================================================================
   17. sec.privacy-flow — Privacy & PII Data Flow / GDPR
   ============================================================================ */
const SEC_P4_PRIVACY_RULES = {
  'privacy-lawful-basis': 'personal data flows (pii/special) must declare a GDPR lawfulBasis',
  'privacy-cross-border': 'cross-border PII transfers must specify a safeguard (SCC/Adequacy/BCR) and encryption',
};
const SEC_P4_PRIV_BOXES = new Set(['sec.ResidencyZone', 'sec.RetentionZone']);

function SEC_P4_privacyFlowGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = secBuildBoxes(model, view, SEC_P4_PRIV_BOXES, 'sec-boundary', n => {
    const p = SEC_P(n), meta = [p.region, p.retention].filter(SEC_HAS).join(' · ');
    return {
      title: `${elName(n)}${meta ? ` [${meta}]` : ''}`,
      wavy: true, glyph: 'lock', strokeVar: 'var(--um-violet)',
      fillVar: 'color-mix(in srgb, var(--um-violet) 5%, var(--um-panel))',
    };
  });
  const shownSet = new Set(shown), P = id => (SEC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = SEC_P(n), nt = n.type || 'sec.Processor';
    const isSub = nt === 'sec.DataSubject', isCon = nt === 'sec.ConsentGate', isAnon = nt === 'sec.Anonymizer', isVault = nt === 'sec.PIIVault';
    const tok = isSub ? '--um-slate' : isCon ? '--um-amber' : isAnon ? '--um-green' : isVault ? '--um-violet' : '--um-cyan';
    const prim = isSub ? 'actor' : isCon ? 'chamfer' : isAnon ? 'hex' : isVault ? 'cylinder' : 'win';
    const glyph = isSub ? 'actor' : isCon ? 'shield' : isAnon ? 'filter' : isVault ? 'lock' : 'auto';
    const sens = String(p.piiClass || '').toUpperCase();
    const badge = sens || (SEC_HAS(p.basis) ? String(p.basis).slice(0, 8) : SEC_HAS(p.retention) ? String(p.retention) : '');
    const sub = [p.purpose, p.technique, p.region].filter(SEC_HAS).join(' · ');
    const d = {
      id, label: elName(n), type: nt, k: isVault ? 'database' : 'backend', shape: 'sec-card',
      prim, glyph, accentGlyph: isCon || isAnon, badgeAccent: Boolean(sens),
      tag: kindWord(nt), badge, sub,
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      dashed: isSub,
      aria: `${secWord('Processor', n)} ${elName(n)}${sens ? `, ${sens}` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['sec-card'].size(d) };
  });
  const edges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const p = SEC_P(e), lw = secLineWord('PII Flow', e);
    const isAnon = e.type === 'sec.AnonymizedFlow', isXfer = e.type === 'sec.CrossBorderTransfer';
    const lbl = [SEC_HAS(e.label) ? e.label : '', p.lawfulBasis, p.safeguard].filter(SEC_HAS).join(' · ') || undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'sec.PIIFlow', from: e.from, to: e.to, label: lbl,
      style: isAnon ? 'added' : isXfer ? 'security' : undefined,
      end: { from: 'none', to: 'arrow', dashed: isAnon || isXfer },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 54, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    secLeg('<path d="M2 8Q6 4 10 8T18 8T26 8" fill="none" stroke="var(--um-violet)" stroke-width="1.4" stroke-dasharray="3 2"/>', 'Residency Zone', 'GDPR data residency / retention boundary'),
    secLeg('<path d="M2 8H20" stroke="var(--um-green)" stroke-width="1.4" stroke-dasharray="3 2"/><path d="M18 4L25 8L18 12Z" fill="var(--um-green)"/>', 'Anonymized Flow', 'De-identified non-PII stream'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, secGridVal(model, view));
}

registerDiagramType('sec.privacy-flow', {
  title: 'privacy & PII data flow',
  pack: 'sec',
  untyped: 'Processor',
  untypedLine: 'PII Flow',
  elements: ['sec.ResidencyZone', 'sec.RetentionZone', 'sec.DataSubject', 'sec.ConsentGate', 'sec.Processor', 'sec.Anonymizer', 'sec.PIIVault'].map(type => ({ type, label: kindWord(type) })),
  lines: ['sec.PIIFlow', 'sec.AnonymizedFlow', 'sec.CrossBorderTransfer'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'sec.ResidencyZone': [{ key: 'region', label: 'Region', kind: 'text' }, { key: 'retention', label: 'Retention', kind: 'text' }],
    'sec.Processor': [{ key: 'piiClass', label: 'PII Class', kind: 'enum', options: ['special', 'pii', 'anon'] }, { key: 'purpose', label: 'Purpose', kind: 'text' }],
    'sec.PIIFlow': [{ key: 'piiClass', label: 'PII Class', kind: 'enum', options: ['special', 'pii', 'anon'] }, { key: 'lawfulBasis', label: 'Lawful Basis', kind: 'text' }],
    'sec.CrossBorderTransfer': [{ key: 'safeguard', label: 'Safeguard', kind: 'enum', options: ['SCC', 'Adequacy', 'BCR'] }, { key: 'encrypted', label: 'Encrypted', kind: 'bool' }],
  },
  boxes: (model, view) => secBuildBoxes(model, view, SEC_P4_PRIV_BOXES).boxes,
  flowRole: e => (!SEC_OBJ(e) ? null : e.type === 'sec.AnonymizedFlow' ? 'dep' : 'branch'),
  zoneOf: x => (!SEC_OBJ(x) ? null : x.type === 'sec.DataSubject' ? 'first' : x.type === 'sec.PIIVault' ? 'under' : null),
  layout: SEC_P4_privacyFlowGeo,
  validate(model, view) {
    const out = [], shown = new Set(SEC_ARR(view && view.nodeIds));
    SEC_ARR(model && model.edges).forEach((e, i) => {
      if (!SEC_OBJ(e) || isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const p = SEC_P(e);
      if (e.type === 'sec.PIIFlow' && String(p.piiClass || '').toLowerCase() !== 'anon' && !SEC_HAS(p.lawfulBasis)) {
        out.push({ level: 'warning', rule: 'privacy-lawful-basis', path: `edges[${i}].props.lawfulBasis`, ids: [e.id], message: `privacy-lawful-basis: PII flow "${e.id}" should specify a GDPR lawfulBasis` });
      }
      if (e.type === 'sec.CrossBorderTransfer' && (!SEC_HAS(p.safeguard) || p.encrypted === false)) {
        out.push({ level: 'error', rule: 'privacy-cross-border', path: `edges[${i}].props`, ids: [e.id], message: `privacy-cross-border: cross-border transfer "${e.id}" requires a safeguard and encryption` });
      }
    });
    return out;
  },
  rules: SEC_P4_PRIVACY_RULES,
  word: secWordHook('Processor'),
  rows: secRowsHook(['region', 'retention', 'piiClass', 'purpose', 'lawfulBasis', 'safeguard']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a GDPR privacy & PII data flow of ${secPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Processor', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    controls: ['trace'],
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 440); },
    interact: secM_focusInteract,
    scrub: secM_flowScrub,
    simulate(svg, geo, arg, opts) {
      return SEC_P4_mSim(svg, geo, arg, opts, 'trace', (s, g) => {
        const anims = [];
        const edges = (g && g.edges) || [];
        s.querySelectorAll('.edge-g').forEach((el, i) => {
          el.classList.add('um-trace-hot');
          const path = el.querySelector('.edge');
          if (path && typeof path.animate === 'function' && (!opts || !opts.still) && edges[i]) {
            anims.push(path.animate([{ strokeDashoffset: '20' }, { strokeDashoffset: '0' }], { duration: 1700, delay: i * 110, iterations: Infinity }));
          }
        });
        s.querySelectorAll('.node[data-id]').forEach(el => el.classList.add('um-wave'));
        return anims;
      });
    },
    story(model, viewId) {
      const I = secIdx(model), v = SEC_P4_viewObj(model, viewId);
      const shown = new Set(SEC_ARR(v && v.nodeIds));
      const nodes = [...shown].map(id => I.at.get(id)).filter(Boolean);
      const subj = nodes.filter(n => n.type === 'sec.DataSubject' || n.type === 'sec.ConsentGate').map(n => n.id);
      const proc = nodes.filter(n => n.type === 'sec.Processor' || n.type === 'sec.Anonymizer').map(n => n.id);
      const vault = nodes.filter(n => n.type === 'sec.PIIVault' || n.type === 'sec.ResidencyZone').map(n => n.id);
      const out = [
        subj.length ? { focus: subj, title: 'Data Subject & Consent Gate', caption: 'Collection point establishing GDPR lawful basis before PII ingestion.' } : null,
        proc.length ? { focus: proc, title: 'Processing & Anonymization', caption: 'Pseudonymization and k-anonymity applied prior to analytics.' } : null,
        vault.length ? { focus: vault, title: 'Residency & Retention Vault', caption: 'Encrypted PII stored within regional residency and retention bounds.' } : null,
      ].filter(Boolean);
      return out.length ? { id: `${(v && v.id) || 'priv'}-story`, title: `${labelOr(v && v.title, 'Privacy Flow')} — PII Lifecycle`, steps: out } : null;
    },
  },
  edits: SEC_P4_edits('sec.Processor', 'sec.PIIFlow', SEC_P4_PRIV_BOXES),
});

/* ============================================================================
   18. sec.compliance-map — Compliance Control Crosswalk
   ============================================================================ */
const SEC_P4_COMPLIANCE_RULES = {
  'compliance-status': 'normalized control status must be verified, in-progress, or gap',
  'compliance-evidence': 'verified normalized controls should link to at least one sec.Evidence artifact',
};
const SEC_P4_COMP_BOXES = new Set(['sec.Framework']);
const SEC_P4_STAT_TOK = { verified: '--um-green', 'in-progress': '--um-amber', gap: '--um-rose' };

function SEC_P4_complianceMapGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = secBuildBoxes(model, view, SEC_P4_COMP_BOXES, 'sec-boundary', n => ({
    title: `${elName(n)}${SEC_P(n).version ? ` (${SEC_P(n).version})` : ''}`,
    glyph: 'shield', strokeVar: 'var(--um-cyan)',
    fillVar: 'color-mix(in srgb, var(--um-cyan) 4%, var(--um-panel))',
  }));
  const shownSet = new Set(shown), P = id => (SEC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = SEC_P(n), nt = n.type || 'sec.NormalizedControl';
    const isNorm = nt === 'sec.NormalizedControl', isEv = nt === 'sec.Evidence', isFw = nt === 'sec.FrameworkControl';
    const stat = String(p.status || 'verified').toLowerCase();
    const tok = isNorm ? (SEC_P4_STAT_TOK[stat] || '--um-green') : isEv ? '--um-violet' : '--um-cyan';
    const prim = isEv ? 'doc' : isNorm ? 'chamfer' : 'stadium';
    const glyph = isEv ? 'artifact' : isNorm ? 'shield' : 'gate';
    const badge = isNorm ? stat.toUpperCase() : isFw ? (p.controlId || '') : (p.artifactType || 'EVID');
    const sub = [p.owner, p.controlId && isNorm ? p.controlId : '', p.collectedAt].filter(SEC_HAS).join(' · ');
    const d = {
      id, label: elName(n), type: nt, k: isEv ? 'file' : 'backend', shape: 'sec-card',
      prim, glyph, accentGlyph: isNorm, badgeAccent: isNorm,
      tag: kindWord(nt), badge, sub,
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      dashed: isNorm && stat === 'gap',
      aria: `${secWord('Normalized Control', n)} ${elName(n)}${badge ? `, ${badge}` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['sec-card'].size(d) };
  });
  const edges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const isEv = e.type === 'sec.Evidences', lw = secLineWord('Maps To', e);
    const lbl = SEC_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'sec.MapsTo', from: e.from, to: e.to, label: lbl,
      style: isEv ? 'added' : undefined,
      end: { from: 'none', to: isEv ? 'open' : 'arrow', dashed: isEv },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 56, rgap: 52, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    secLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.3" stroke-dasharray="3 2"/>', 'Framework', 'Compliance standard (SOC 2, ISO 27001, NIST)'),
    secLeg('<path d="M5 2H23L26 5V11L23 14H5L2 11V5Z" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.3"/>', 'Normalized Control', 'Unified control with audit status'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, secGridVal(model, view));
}

registerDiagramType('sec.compliance-map', {
  title: 'compliance control crosswalk',
  pack: 'sec',
  untyped: 'Normalized Control',
  untypedLine: 'Maps To',
  elements: ['sec.Framework', 'sec.FrameworkControl', 'sec.NormalizedControl', 'sec.Evidence'].map(type => ({ type, label: kindWord(type) })),
  lines: ['sec.MapsTo', 'sec.Evidences'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'sec.Framework': [{ key: 'version', label: 'Version', kind: 'text' }],
    'sec.FrameworkControl': [{ key: 'controlId', label: 'Control ID', kind: 'text' }],
    'sec.NormalizedControl': [{ key: 'status', label: 'Audit Status', kind: 'enum', options: ['verified', 'in-progress', 'gap'] }, { key: 'owner', label: 'Owner', kind: 'text' }],
    'sec.Evidence': [{ key: 'artifactType', label: 'Artifact Type', kind: 'text' }, { key: 'collectedAt', label: 'Collected At', kind: 'text' }],
  },
  boxes: (model, view) => secBuildBoxes(model, view, SEC_P4_COMP_BOXES).boxes,
  flowRole: e => (!SEC_OBJ(e) ? null : e.type === 'sec.Evidences' ? 'dep' : 'branch'),
  zoneOf: x => (!SEC_OBJ(x) ? null : x.type === 'sec.FrameworkControl' ? 'first' : x.type === 'sec.Evidence' ? 'under' : null),
  layout: SEC_P4_complianceMapGeo,
  validate(model, view) {
    const out = [], I = secIdx(model), shown = new Set(SEC_ARR(view && view.nodeIds));
    const evidenced = new Set(I.edges.filter(e => !isGone(e) && e.type === 'sec.Evidences').flatMap(e => [e.from, e.to]));
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'sec.NormalizedControl') return;
      const p = SEC_P(n), st = String(p.status || 'verified').toLowerCase();
      if (p.status != null && !['verified', 'in-progress', 'gap'].includes(st)) {
        out.push({ level: 'error', rule: 'compliance-status', path: `nodes[${i}].props.status`, ids: [n.id], message: `compliance-status: "${elName(n)}" status ${jsonText(p.status)} must be verified, in-progress, or gap` });
      }
      if (st === 'verified' && !evidenced.has(n.id)) {
        out.push({ level: 'warning', rule: 'compliance-evidence', path: `nodes[${i}]`, ids: [n.id], message: `compliance-evidence: verified control "${elName(n)}" has no linked sec.Evidence` });
      }
    });
    return out;
  },
  rules: SEC_P4_COMPLIANCE_RULES,
  word: secWordHook('Normalized Control'),
  rows: secRowsHook(['version', 'controlId', 'status', 'owner', 'artifactType']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a compliance crosswalk of ${secPlural(ids.length, 'control')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Normalized Control', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return secM_flowEnter(svg, opts, 440); },
    interact: secM_focusInteract,
    scrub(svg, geo, t) { SEC_P4_mTreeScrub(svg, geo, t); },
    story(model, viewId) {
      const I = secIdx(model), v = SEC_P4_viewObj(model, viewId);
      const shown = new Set(SEC_ARR(v && v.nodeIds));
      const nodes = [...shown].map(id => I.at.get(id)).filter(Boolean);
      const fw = nodes.filter(n => n.type === 'sec.Framework' || n.type === 'sec.FrameworkControl').map(n => n.id);
      const norm = nodes.filter(n => n.type === 'sec.NormalizedControl').map(n => n.id);
      const evid = nodes.filter(n => n.type === 'sec.Evidence').map(n => n.id);
      const out = [
        fw.length ? { focus: fw, title: 'Framework Requirements', caption: 'SOC 2, ISO 27001, and NIST CSF clauses mapped into the crosswalk.' } : null,
        norm.length ? { focus: norm, title: 'Normalized Controls', caption: 'Unified internal security controls deduplicating overlapping audits.' } : null,
        evid.length ? { focus: evid, title: 'Audit Evidence Artifacts', caption: 'Automated evidence records verifying continuous compliance.' } : null,
      ].filter(Boolean);
      return out.length ? { id: `${(v && v.id) || 'comp'}-story`, title: `${labelOr(v && v.title, 'Compliance Crosswalk')} — Control Mapping`, steps: out } : null;
    },
  },
  edits: SEC_P4_edits('sec.NormalizedControl', 'sec.MapsTo', SEC_P4_COMP_BOXES),
});

export { SEC_STRIDE, SEC_SEV_TOK, SEC_K8S_TOK, SEC_RACK_TOK };
