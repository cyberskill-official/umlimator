import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { brLines, PRIMITIVES, drawPackGlyph } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Enterprise Architecture Pack (umlimator/ea) ----------
   Registers 6 EA diagram types:
   - ea.archimate      ArchiMate 3.2 layered architecture & relationships
   - ea.capability-map TOGAF Business Capability Heatmap
   - ea.it-state       IT Current-State Landscape (TIME lifecycle)
   - ea.arch-delta     Before/After Modernization Delta
   - ea.control-stack  Governance / Security Control Layer Stack
   - ea.rbac-matrix    Security / Data-Plane RBAC Access Matrix
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

const EA_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const EA_ARR = x => (Array.isArray(x) ? x : []);
const EA_HAS = x => x != null && String(x).trim() !== '';
const EA_P = x => (EA_OBJ(x && x.props) ? x.props : {});
const eaPlural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
const eaIdx = model => {
  const at = new Map(), edges = [];
  EA_ARR(model && model.nodes).forEach(n => { if (EA_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  EA_ARR(model && model.edges).forEach(e => { if (EA_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const eaEdgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const eaWord = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const eaLineWord = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const eaWordHook = untyped => (model, id) => {
  const n = eaIdx(model).at.get(id);
  return n ? eaWord(untyped, n) : null;
};
const eaRowsHook = keys => (model, _view, id) => {
  const n = eaIdx(model).at.get(id);
  if (!n) return null;
  const p = EA_P(n);
  const rows = keys.filter(k => EA_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return rows.length ? rows : null;
};
const eaTextHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...eaIdx(model).edges];
  const e = edges.find(x => EA_OBJ(x) && (x.id === id || x._id === id));
  return e && EA_HAS(e.label) ? String(e.label) : null;
};
const eaFreeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'el').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'el';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const eaGridVal = (model, view) => {
  const g = view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return g;
};
const eaSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function eaSnapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: eaSnap(n.x, g), y: eaSnap(n.y, g), w: Math.max(g, eaSnap(n.w, g)), h: Math.max(g, eaSnap(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = EA_ARR(geo.families).map(f => ({ ...f, x: eaSnap(f.x, g), y: eaSnap(f.y, g), w: Math.max(g, eaSnap(f.w, g)), h: Math.max(g, eaSnap(f.h, g)) }));
  const edges = EA_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [eaSnap(x, g), eaSnap(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: eaSnap(e.lbl.x, g), y: eaSnap(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: eaSnap(geo.bounds.x, g), y: eaSnap(geo.bounds.y, g), w: Math.max(g, eaSnap(geo.bounds.w, g)), h: Math.max(g, eaSnap(geo.bounds.h, g)) };
  return { ...geo, nodes, byId, families, edges, bounds };
}
const eaLegItem = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const eaWrap = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

/* ---- Shared Primitive Dispatch & Domain Card Shape ---- */
const EA_PRIMS = {
  chamfer: PRIMITIVES.chamferRect({ ch: 10, corners: 'all' }),
  chamferTr: PRIMITIVES.chamferRect({ ch: 10, corners: 'tr' }),
  octagon: PRIMITIVES.bevelOctagon({ ch: 10 }),
  hex: PRIMITIVES.elongatedHex({ point: 14 }),
  stadium: PRIMITIVES.stadium(),
  chevron: PRIMITIVES.chevron({ tip: 13 }),
  doc: PRIMITIVES.foldedDoc({ fold: 12 }),
  cylinder: PRIMITIVES.cylinder({ ryRatio: 0.14 }),
  cube: PRIMITIVES.isoCube({ dx: 10, dy: 8 }),
  shield: PRIMITIVES.shield({ apex: 14 }),
  win: PRIMITIVES.wireframeWin({ barH: 15 }),
  actor: PRIMITIVES.actorSilh(),
  dwall: PRIMITIVES.doubleWall({ side: 5 }),
  split: PRIMITIVES.splitBottomRound({ rx: 9 }),
};
const eaPrimOf = n => (n && n.prim && EA_PRIMS[n.prim]) || null;

const EA_CARD = { px: 12, lh: 15, sub: 10, slh: 13, padX: 14, padY: 9, minW: 142, maxW: 256 };
function eaCardParts(n) {
  const P0 = eaPrimOf(n);
  const extraX = (n.prim === 'chevron' || n.prim === 'hex' ? 20 : n.prim === 'cube' ? 12 : n.prim === 'dwall' ? 8 : 0) + (n.umlTab ? 8 : 0) + (n.glyph ? 14 : 0);
  const padTop = n.prim === 'win' ? 18 : n.prim === 'cylinder' ? 13 : n.prim === 'actor' ? 16 : n.prim === 'cube' ? 12 : n.prim === 'dwall' ? 11 : EA_CARD.padY;
  const padBot = n.prim === 'cylinder' ? 12 : n.prim === 'shield' ? 14 : EA_CARD.padY;
  const max = EA_CARD.maxW - 2 * EA_CARD.padX - extraX;
  const ls = eaWrap(elName(n), EA_CARD.px, Math.max(60, max), 2);
  const tag = EA_HAS(n.tag) ? fit(String(n.tag), EA_CARD.sub, Math.max(40, max)) : '';
  const sub = EA_HAS(n.sub) ? fit(String(n.sub), EA_CARD.sub, Math.max(40, max)) : '';
  const badge = EA_HAS(n.badge) ? String(n.badge) : '';
  const bw = badge ? Math.ceil(textW(badge, 9) + 12) : 0;
  const tw = Math.max(widest(ls, l => textW(l, EA_CARD.px)), tag ? textW(tag, EA_CARD.sub) + (bw ? bw + 6 : 0) : bw, sub ? textW(sub, EA_CARD.sub) : 0);
  const w = Math.ceil(Math.min(EA_CARD.maxW + extraX, Math.max(EA_CARD.minW, tw + 2 * EA_CARD.padX + extraX)));
  const h = Math.ceil(padTop + padBot + (tag || badge ? EA_CARD.slh + 2 : 0) + ls.length * EA_CARD.lh + (sub ? EA_CARD.slh + 2 : 0) + (n.maturity != null ? 12 : 0));
  return { ls, tag, sub, badge, bw, w, h, padTop, padBot, P0 };
}

function eaCardOutline(n, d = 0) {
  const P0 = eaPrimOf(n);
  return P0 ? P0.out(n, d) : boxOut(7)(n, d);
}
function eaCardFace(n) {
  const P0 = eaPrimOf(n);
  return P0 ? P0.face(n) : [n.y, n.y + n.h];
}
function eaCardInset(n, s, t) {
  const P0 = eaPrimOf(n);
  return P0 ? P0.inset(n, s, t) : SHAPE.box.inset(n, s, t);
}

SHAPE['ea-card'] = {
  size: n => { const p = eaCardParts(n); return { w: p.w, h: p.h }; },
  out: (n, d = 0) => eaCardOutline(n, d),
  face: n => eaCardFace(n),
  inset: (n, s, t) => eaCardInset(n, s, t),
  draw(n) {
    const P = eaCardParts(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-border-2)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const dash = n.dashed ? ' stroke-dasharray="5 3"' : '';
    const out = eaCardOutline(n, 0);
    const leftPad = EA_CARD.padX + (n.prim === 'chevron' || n.prim === 'hex' ? 12 : n.prim === 'dwall' ? 5 : 0) + (n.umlTab ? 7 : 0);
    const rightPad = EA_CARD.padX + (n.prim === 'chevron' || n.prim === 'hex' ? 12 : n.prim === 'cube' ? 10 : n.prim === 'dwall' ? 5 : 0);
    const max = Math.max(40, w - leftPad - rightPad);
    let ty = y + P.padTop;
    const parts = [`<path d="${out}" class="n-mask"/>`];
    if (n.deltaState === 'introduce') {
      parts.push(`<path d="${eaCardOutline(n, 3)}" fill="none" stroke="${accent}" stroke-width="1.2" opacity="0.55" class="n-accent"/>`);
    }
    parts.push(`<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${dash}/>`);
    if (P.P0 && P.P0.det) parts.push(P.P0.det(n, stroke, fill));
    if (n.deltaState === 'decommission') {
      parts.push(`<path d="M${r2(x + 6)} ${r2(y + h - 6)}L${r2(x + w - 6)} ${r2(y + 6)}M${r2(x + 14)} ${r2(y + h - 6)}L${r2(x + w - 6)} ${r2(y + 14)}" stroke="${accent}" stroke-width="0.9" stroke-dasharray="3 3" opacity="0.45" class="n-accent"/>`);
    }
    if (n.topBar) {
      parts.push(`<path d="M${r2(x + 1)} ${r2(y + 12)}H${r2(x + w - 1)}" stroke="${accent}" stroke-width="1.2" class="n-accent"/>`);
    }
    if (n.umlTab) {
      parts.push(`<rect x="${r2(x - 3)}" y="${r2(y + 9)}" width="8" height="5" rx="1" fill="var(--um-panel)" stroke="${accent}" stroke-width="1.2" class="n-accent"/>`);
      parts.push(`<rect x="${r2(x - 3)}" y="${r2(y + 18)}" width="8" height="5" rx="1" fill="var(--um-panel)" stroke="${accent}" stroke-width="1.2"/>`);
    }
    if (n.lollipop) {
      parts.push(`<path d="M${r2(x + w - 16)} ${r2(y + h / 2)}H${r2(x + w - 8)}" stroke="${accent}" stroke-width="1.4" class="n-accent"/><circle cx="${r2(x + w - 5)}" cy="${r2(y + h / 2)}" r="3.2" fill="var(--um-panel)" stroke="${accent}" stroke-width="1.4"/>`);
    }
    if (n.roleBadge) {
      parts.push(`<ellipse cx="${r2(x + w - 13)}" cy="${r2(y + 10)}" rx="5" ry="2.2" fill="none" stroke="${accent}" stroke-width="1.2" class="n-accent"/><path d="M${r2(x + w - 18)} ${r2(y + 10)}v5a5 2.2 0 0 0 10 0v-5" fill="none" stroke="${accent}" stroke-width="1.2"/>`);
    }
    if (n.hexPorts) {
      parts.push(`<circle cx="${r2(x + 4)}" cy="${r2(y + h / 2)}" r="3" fill="var(--um-panel)" stroke="${accent}" stroke-width="1.4" class="n-accent"/><circle cx="${r2(x + w - 4)}" cy="${r2(y + h / 2)}" r="3" fill="var(--um-panel)" stroke="${accent}" stroke-width="1.4" class="n-accent"/>`);
    }
    if (n.legacyPip) {
      parts.push(`<circle cx="${r2(x + w - 10)}" cy="${r2(y + 10)}" r="4" fill="var(--um-amber)" class="n-accent"/>`);
    }
    if (n.complianceDot) {
      parts.push(`<circle cx="${r2(x + 10)}" cy="${r2(y + h - 10)}" r="3.5" fill="${accent}" class="n-accent"/>`);
    }
    if (n.accentStripe !== false && !P.P0?.det) {
      parts.push(`<rect x="${r2(x + (n.prim === 'chevron' ? 11 : 1))}" y="${r2(y + 6)}" width="3" height="${r2(Math.max(8, h - 12))}" rx="1.5" fill="${accent}" class="n-accent"/>`);
    }
    if (n.glyph) {
      const gx = x + w - rightPad + 2 - (P.bw ? 0 : 2);
      const gy = y + (n.prim === 'win' ? 18 : n.prim === 'cylinder' ? 12 : 7);
      parts.push(`<g style="color:${accent}" class="n-glyph">${drawPackGlyph(n.glyph, gx - 11, gy, 13, { color: accent })}</g>`);
    }
    if (P.tag || P.badge) {
      const tagMax = max - (P.bw ? P.bw + 6 : 0) - (n.glyph ? 14 : 0);
      if (P.tag) parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 9.5)}" class="c-st" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(fit(P.tag, 9.5, Math.max(24, tagMax)))}</text>`);
      if (P.badge) {
        const bx = x + w - rightPad - P.bw - (n.glyph ? 14 : 0);
        parts.push(`<rect x="${r2(bx)}" y="${r2(ty - 1)}" width="${P.bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${accent}" stroke-width="1" class="n-accent"/>`);
        parts.push(`<text x="${r2(bx + P.bw / 2)}" y="${r2(ty + 8.5)}" text-anchor="middle" class="badge-tx" fill="${accent}" style="font:700 8.5px var(--um-mono, monospace)">${esc(P.badge)}</text>`);
      }
      ty += EA_CARD.slh + 2;
    }
    P.ls.forEach((l, i) => {
      parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 11.5)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${EA_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, EA_CARD.px, max - (!P.tag && !P.badge && n.glyph ? 14 : 0)))}</text>`);
      ty += EA_CARD.lh;
    });
    if (P.sub) parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 10.5)}" class="c-sub" fill="var(--um-muted)" style="font:400 ${EA_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, EA_CARD.sub, max))}</text>`);
    if (n.maturity != null) {
      const m = Math.max(0, Math.min(5, Math.round(Number(n.maturity) || 0)));
      const my = y + h - 10, sw = Math.max(10, Math.floor((max - 16) / 5));
      for (let s = 0; s < 5; s++) {
        parts.push(`<rect x="${r2(x + leftPad + s * (sw + 3))}" y="${r2(my)}" width="${sw}" height="4" rx="2" fill="${s < m ? accent : 'var(--um-border)'}"${s === m - 1 ? ' class="n-accent"' : ''}/>`);
      }
    }
    return `<g class="node ea-card" data-id="${esc(n.id)}" data-shape="ea-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['ea-card'].ports = (n, side, k = 1) => portsOn(SHAPE['ea-card'], n, side, k);

SHAPE['ea-group'] = {
  titleLh: 16,
  frame: f => {
    const out = f.doubleWall
      ? PRIMITIVES.doubleWall({ side: 5 }).out(f, 0)
      : `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="8" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.35' : '0'}" stroke="${f.strokeVar || 'var(--um-border-2)'}" stroke-dasharray="${f.dashed ? '6 4' : 'none'}"/>`;
    const frameSvg = f.doubleWall
      ? `<path class="family-box" d="${out}" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.35' : '0'}" stroke="${f.strokeVar || 'var(--um-border-2)'}"/>${PRIMITIVES.doubleWall({ side: 5 }).det(f, f.strokeVar || 'var(--um-border-2)')}`
      : out;
    const glyphSvg = f.glyph ? drawPackGlyph(f.glyph, f.x + f.w - 22, f.y + 7, 13, { color: f.strokeVar || 'var(--um-muted)' }) : '';
    return frameSvg
      + glyphSvg
      + brLines(labelOr(f.title, elName(f))).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11.5, Math.max(24, f.w - 38)))}</text>`).join('');
  },
};

/* ---- Shared container & edit helpers ---- */
function eaBuildBoxes(model, view, boxTypes, boxShape = 'ea-group', extraProps = _n => ({})) {
  const I = eaIdx(model), shown = [...new Set(EA_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), boxes = [], open = new Set();
  const children = new Map();
  shown.forEach(id => {
    const n = I.at.get(id), p = n && n.parent;
    if (p != null && p !== id && shownSet.has(p)) {
      let arr = children.get(p);
      if (!arr) children.set(p, arr = []);
      arr.push(id);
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
      id,
      label: elName(n),
      title: `${elName(n)} [${kindWord(n.type)}]`,
      nodeIds: kids.filter(k => !boxTypes.has(I.at.get(k)?.type) || !(children.get(k) || []).length),
      ...(p ? { parent: p } : {}),
      shape: boxShape,
      aria: `${kindWord(n.type)} ${elName(n)}`,
      ...extraProps(n),
    });
  });
  return { I, shown, boxes, open };
}

function eaDefaultEdits(defaultNodeType, defaultLineType, allowedNodes, allowedLines) {
  return {
    add(model, _view, entry, label, at) {
      const type = entry && entry.type ? entry.type : defaultNodeType;
      const id = eaFreeId(model, type.split('.').pop());
      const sel = EA_ARR(at && at.sel).find(Boolean);
      const I = eaIdx(model);
      const parent = sel && I.at.has(sel) && (!allowedNodes || allowedNodes.has(I.at.get(sel).type)) ? sel : undefined;
      return [{ op: 'add', element: { id, type, ...(EA_HAS(label) ? { label } : { label: kindWord(type) }), ...(EA_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: _view.id }];
    },
    connect(model, _view, from, to, _at, line) {
      if (from === to) return null;
      const I = eaIdx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must be elements of the model' };
      if (allowedLines && line && line.type && !allowedLines.has(line.type)) return { error: `${line.type} is not valid in this diagram` };
      const type = (line && line.type) || defaultLineType;
      const id = eaFreeId(model, `${from}-${to}`);
      return [{ op: 'add', element: { id, type, from, to, ...(line && line.label ? { label: line.label } : {}) } }];
    },
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
  };
}

function eaBoundsOf(nodes, families = [], pad = 24) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  families.forEach(f => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x + f.w); y1 = Math.max(y1, f.y + f.h); });
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 320, h: 180 };
  return { x: r2(x0 - pad), y: r2(y0 - pad), w: r2(x1 - x0 + 2 * pad), h: r2(y1 - y0 + 2 * pad) };
}

const eaM_clamp01 = t => Math.max(0, Math.min(1, Number(t) || 0));
const eaM_sty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
function eaM_along(pts, dist) {
  let rem = Math.max(0, dist);
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], seg = Math.hypot(bx - ax, by - ay);
    if (seg >= rem && seg > 0) { const f = rem / seg; return [ax + (bx - ax) * f, ay + (by - ay) * f]; }
    rem -= seg;
  }
  return pts[pts.length - 1] || [0, 0];
}
function eaM_scrubPackets(svg, geo, rawT) {
  const t = eaM_clamp01(rawT), pkts = svg ? [...svg.querySelectorAll('.flow-packets .tour-packet')] : [];
  pkts.forEach((dot, idx) => {
    const ei = Number(dot.getAttribute('data-i')), ge = geo && geo.edges && geo.edges[ei];
    if (!ge || !Array.isArray(ge.pts) || ge.pts.length < 2) return;
    let total = 0;
    for (let i = 1; i < ge.pts.length; i++) total += Math.hypot(ge.pts[i][0] - ge.pts[i - 1][0], ge.pts[i][1] - ge.pts[i - 1][1]);
    const phase = (t * 2 + (idx % 6) * 0.17) % 1;
    const [px, py] = eaM_along(ge.pts, total * phase);
    dot.setAttribute('cx', r2(px)); dot.setAttribute('cy', r2(py));
  });
}
function eaM_waapiEnter(svg, opts, dy = 5, scaleFrom = 1) {
  if (!svg || opts?.still || opts?.seekMode) return [];
  const anims = [], nodes = [...svg.querySelectorAll('.node')].slice(0, 32), spd = Number(opts?.speed) || 1;
  nodes.forEach((el, i) => {
    if (typeof el.animate !== 'function') return;
    try {
      const fromT = scaleFrom !== 1 ? `scale(${scaleFrom})` : `translateY(${dy}px)`;
      const toT = scaleFrom !== 1 ? 'scale(1)' : 'translateY(0)';
      anims.push(el.animate([{ opacity: 0, transform: fromT }, { opacity: 1, transform: toT }], { duration: Math.max(80, 280 / spd), delay: (i * 22) / spd, fill: 'backwards', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }));
    } catch { /* no-op */ }
  });
  return anims;
}
function eaM_revealScrub(svg, rawT, floor = 0.35, sel = '.node') {
  if (!svg) return;
  const t = eaM_clamp01(rawT), els = [...svg.querySelectorAll(sel)];
  if (t >= 0.999) { els.forEach(el => eaM_sty(el, 'opacity', '1')); return; }
  const cut = Math.max(1, Math.ceil(t * Math.max(1, els.length)));
  els.forEach((el, idx) => eaM_sty(el, 'opacity', idx < cut ? '1' : String(floor)));
}
function eaM_focusInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id], .edge-g, .family').forEach(el => {
      el.classList.remove('um-wave');
      eaM_sty(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [], fams = (geo && geo.families) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  fams.forEach(f => {
    if (f.id === targetId && Array.isArray(f.nodeIds)) f.nodeIds.forEach(id => nbrs.add(id));
    else if (Array.isArray(f.nodeIds) && f.nodeIds.includes(targetId)) nbrs.add(f.id);
  });
  svg.querySelectorAll('.node[data-id], .family[data-family]').forEach(el => {
    const id = el.getAttribute('data-id') || el.getAttribute('data-family');
    el.classList.toggle('um-wave', id === targetId);
    eaM_sty(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    eaM_sty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}

/* ============================================================================
   1. ea.archimate — ArchiMate 3.2 Layered Architecture
   ============================================================================ */
const EA_ARCHI_LAYERS = {
  'ea.Stakeholder': ['motivation', 'Stakeholder', '--um-layer-4, var(--um-violet)'],
  'ea.Driver': ['motivation', 'Driver', '--um-layer-4, var(--um-violet)'],
  'ea.Goal': ['motivation', 'Goal', '--um-layer-4, var(--um-violet)'],
  'ea.Requirement': ['motivation', 'Requirement', '--um-layer-4, var(--um-violet)'],
  'ea.Constraint': ['motivation', 'Constraint', '--um-layer-4, var(--um-violet)'],
  'ea.Capability': ['strategy', 'Capability', '--um-layer-1, var(--um-orange)'],
  'ea.ValueStream': ['strategy', 'Value Stream', '--um-layer-1, var(--um-orange)'],
  'ea.CourseOfAction': ['strategy', 'Course of Action', '--um-layer-1, var(--um-orange)'],
  'ea.Resource': ['strategy', 'Resource', '--um-layer-1, var(--um-orange)'],
  'ea.BusinessActor': ['business', 'Business Actor', '--um-layer-business, var(--um-amber)'],
  'ea.BusinessRole': ['business', 'Business Role', '--um-layer-business, var(--um-amber)'],
  'ea.BusinessProcess': ['business', 'Business Process', '--um-layer-business, var(--um-amber)'],
  'ea.BusinessService': ['business', 'Business Service', '--um-layer-business, var(--um-amber)'],
  'ea.BusinessObject': ['business', 'Business Object', '--um-layer-business, var(--um-amber)'],
  'ea.ApplicationComponent': ['application', 'App Component', '--um-layer-app, var(--um-cyan)'],
  'ea.ApplicationService': ['application', 'App Service', '--um-layer-app, var(--um-cyan)'],
  'ea.ApplicationInterface': ['application', 'App Interface', '--um-layer-app, var(--um-cyan)'],
  'ea.DataObject': ['application', 'Data Object', '--um-layer-app, var(--um-cyan)'],
  'ea.Node': ['technology', 'Tech Node', '--um-layer-tech, var(--um-green)'],
  'ea.Device': ['technology', 'Device', '--um-layer-tech, var(--um-green)'],
  'ea.SystemSoftware': ['technology', 'System Software', '--um-layer-tech, var(--um-green)'],
  'ea.TechnologyService': ['technology', 'Tech Service', '--um-layer-tech, var(--um-green)'],
  'ea.Artifact': ['technology', 'Artifact', '--um-layer-tech, var(--um-green)'],
  'ea.Equipment': ['physical', 'Equipment', '--um-layer-infra, var(--um-green)'],
  'ea.Facility': ['physical', 'Facility', '--um-layer-infra, var(--um-green)'],
  'ea.Grouping': ['composite', 'Grouping', '--um-slate'],
  'ea.Location': ['composite', 'Location', '--um-slate'],
};
const EA_ARCHI_NOTATION = {
  'ea.Stakeholder': { prim: 'chamfer', glyph: 'stakeholder' },
  'ea.Driver': { prim: 'chamfer', glyph: 'driver' },
  'ea.Goal': { prim: 'chamfer', glyph: 'goal' },
  'ea.Requirement': { prim: 'chamfer', glyph: 'principle' },
  'ea.Constraint': { prim: 'chamfer', glyph: 'principle' },
  'ea.Capability': { prim: 'chamferTr', glyph: 'capability' },
  'ea.ValueStream': { prim: 'chevron', glyph: 'process' },
  'ea.CourseOfAction': { prim: 'stadium', glyph: 'goal' },
  'ea.Resource': { prim: 'chamferTr', glyph: 'node' },
  'ea.BusinessActor': { prim: 'actor', glyph: 'actor' },
  'ea.BusinessRole': { prim: 'split', glyph: 'stakeholder', roleBadge: true },
  'ea.BusinessProcess': { prim: 'stadium', glyph: 'process' },
  'ea.BusinessService': { prim: 'stadium', glyph: 'service' },
  'ea.BusinessObject': { prim: 'split', glyph: 'artifact', topBar: true },
  'ea.ApplicationComponent': { prim: 'split', glyph: 'component', umlTab: true },
  'ea.ApplicationService': { prim: 'stadium', glyph: 'service' },
  'ea.ApplicationInterface': { prim: 'stadium', glyph: 'interface', lollipop: true },
  'ea.DataObject': { prim: 'split', glyph: 'artifact', topBar: true },
  'ea.Node': { prim: 'cube', glyph: 'node' },
  'ea.Device': { prim: 'cube', glyph: 'rack' },
  'ea.SystemSoftware': { prim: 'cube', glyph: 'auto' },
  'ea.TechnologyService': { prim: 'stadium', glyph: 'service' },
  'ea.Artifact': { prim: 'doc', glyph: 'artifact' },
  'ea.Equipment': { prim: 'cube', glyph: 'rack' },
  'ea.Facility': { prim: 'cube', glyph: 'node' },
  'ea.Grouping': { prim: 'chamferTr', glyph: 'capability' },
  'ea.Location': { prim: 'chamferTr', glyph: 'pin' },
};
const EA_ARCHI_GROUPS = new Set(['ea.Grouping', 'ea.Location']);
const EA_ARCHI_RELS = {
  'ea.Serving': { from: 'none', to: 'open' },
  'ea.Realization': { from: 'none', to: 'triangle', dashed: true },
  'ea.Assignment': { from: 'filled-triangle', to: 'open' },
  'ea.Composition': { from: 'filled-diamond', to: 'none' },
  'ea.Aggregation': { from: 'diamond', to: 'none' },
  'ea.Access': { from: 'none', to: 'open', dashed: true },
  'ea.Flow': { from: 'none', to: 'arrow', dashed: true },
  'ea.Triggering': { from: 'none', to: 'arrow' },
  'ea.Influence': { from: 'none', to: 'open', dashed: true },
  'ea.Association': { from: 'none', to: 'none' },
};
const EA_ARCHI_RULES = {
  'archimate-element': 'every element uses a valid ArchiMate 3.2 element kind',
  'archimate-relationship': 'every relationship uses a valid ArchiMate 3.2 relationship kind and joins distinct elements for structural containment',
  'archimate-label': 'every ArchiMate element has a readable label',
};

function eaArchiGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = eaBuildBoxes(model, view, EA_ARCHI_GROUPS, 'ea-group', n => ({ dashed: n.type === 'ea.Grouping', strokeVar: 'var(--um-muted)', glyph: n.type === 'ea.Location' ? 'pin' : 'capability' }));
  const shownSet = new Set(shown), P = id => (EA_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), w = eaWord('Application Component', n);
    const meta = EA_ARCHI_LAYERS[n.type] || ['application', w, '--um-layer-app, var(--um-cyan)'];
    const nota = EA_ARCHI_NOTATION[n.type] || EA_ARCHI_NOTATION['ea.ApplicationComponent'];
    const p = EA_P(n), [layer, tag, tok] = meta;
    const d = {
      id,
      label: elName(n),
      type: n.type || 'ea.ApplicationComponent',
      k: 'backend',
      shape: 'ea-card',
      prim: nota.prim,
      glyph: nota.glyph,
      umlTab: !!nota.umlTab,
      lollipop: !!nota.lollipop,
      roleBadge: !!nota.roleBadge,
      topBar: !!nota.topBar,
      tag,
      sub: EA_HAS(p.stereotype) ? `«${p.stereotype}»` : EA_HAS(p.description) ? String(p.description) : '',
      badge: layer.slice(0, 4).toUpperCase(),
      strokeVar: `var(${tok})`,
      accentVar: `var(${tok})`,
      fillVar: `color-mix(in srgb, var(${tok}) 12%, var(--um-panel))`,
      dashed: n.type === 'ea.Grouping',
      aria: `${w} ${elName(n)} (${layer} layer)`,
      col: P(id)[0],
      row: P(id)[1],
    };
    return { ...d, ...SHAPE['ea-card'].size(d) };
  });
  const boxIds = new Set(boxes.map(b => b.id));
  const rawEdges = eaEdgeList(model, view, I);
  const edges = rawEdges
    .filter(e => EA_OBJ(e) && typeof e.id === 'string' && (shownSet.has(e.from) || boxIds.has(e.from)) && (shownSet.has(e.to) || boxIds.has(e.to)) && e.from !== e.to)
    .map(e => {
      const lw = eaLineWord('Serving', e);
      return {
        id: e.id,
        _id: e.id,
        type: e.type || 'ea.Serving',
        from: e.from,
        to: e.to,
        label: EA_HAS(e.label) ? String(e.label) : undefined,
        end: EA_ARCHI_RELS[e.type] || EA_ARCHI_RELS['ea.Serving'],
        cut: 240,
        aria: `${lw}${EA_HAS(e.label) ? ' ' + e.label : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({
    nodes,
    edges,
    ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 54,
    rgap: 56,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  const layersUsed = [...new Set(nodes.map(n => (EA_ARCHI_LAYERS[n.type] || ['application'])[0]))];
  const legend = [
    ...layersUsed.map(l => {
      const m = Object.values(EA_ARCHI_LAYERS).find(x => x[0] === l) || [l, l, '--um-cyan'];
      return eaLegItem(`<path d="M4 2H24L26 4V14H2V4Z" fill="color-mix(in srgb, var(${m[2]}) 16%, var(--um-panel))" stroke="var(${m[2]})" stroke-width="1.4"/>`, `${l[0].toUpperCase() + l.slice(1)} layer`, `ArchiMate ${l} elements`);
    }),
    ...([...new Set(edges.map(e => e.type))].slice(0, 4).map(t => eaLegItem('<path d="M2 8H24" stroke="var(--um-muted)" stroke-width="1.4"/><path d="M18 4L25 8L18 12" fill="none" stroke="var(--um-muted)" stroke-width="1.4"/>', kindWord(t), 'ArchiMate relationship'))),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return eaSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, eaGridVal(model, view));
}

function eaArchiValidate(model, view) {
  const out = [], say = (level, rule, path, ids, msg) => out.push({ level, rule, path, ids, message: `${rule}: ${msg}` });
  const shown = new Set(EA_ARR(view && view.nodeIds));
  EA_ARR(model && model.nodes).forEach((n, i) => {
    if (!EA_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
    if (n.type && !Object.hasOwn(EA_ARCHI_LAYERS, n.type)) say('warning', 'archimate-element', `nodes[${i}].type`, [n.id], `"${elName(n)}" uses non-ArchiMate type ${jsonText(n.type)}`);
    if (!EA_HAS(n.label)) say('warning', 'archimate-label', `nodes[${i}].label`, [n.id], `ArchiMate element "${n.id}" has no label`);
  });
  EA_ARR(model && model.edges).forEach((e, i) => {
    if (!EA_OBJ(e) || isGone(e)) return;
    if (!shown.has(e.from) && !shown.has(e.to)) return;
    if (e.type && !Object.hasOwn(EA_ARCHI_RELS, e.type)) say('warning', 'archimate-relationship', `edges[${i}].type`, [e.id], `relationship "${e.id}" uses unknown ArchiMate type ${jsonText(e.type)}`);
    if ((e.type === 'ea.Composition' || e.type === 'ea.Aggregation') && e.from === e.to) say('error', 'archimate-relationship', `edges[${i}]`, [e.id], `${e.type} cannot target itself`);
  });
  return out;
}

registerDiagramType('ea.archimate', {
  title: 'ArchiMate 3.2 diagram',
  pack: 'ea',
  untyped: 'Application Component',
  untypedLine: 'Serving',
  elements: Object.entries(EA_ARCHI_LAYERS).map(([type, [, label]]) => ({ type, label })),
  lines: Object.keys(EA_ARCHI_RELS).map(type => ({ type, label: kindWord(type) })),
  props: {
    ...Object.fromEntries(Object.keys(EA_ARCHI_LAYERS).map(t => [t, [{ key: 'stereotype', label: 'Stereotype', kind: 'text' }, { key: 'description', label: 'Description', kind: 'text' }]])),
    ...Object.fromEntries(Object.keys(EA_ARCHI_RELS).map(t => [t, []])),
  },
  boxes: (model, view) => eaBuildBoxes(model, view, EA_ARCHI_GROUPS).boxes,
  layout: eaArchiGeo,
  validate: eaArchiValidate,
  rules: EA_ARCHI_RULES,
  word: eaWordHook('Application Component'),
  rows: eaRowsHook(['stereotype', 'description']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = eaEdgeList(model, v, I).filter(e => EA_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: an ArchiMate 3.2 diagram of ${eaPlural(ids.length, 'element')} and ${eaPlural(es.length, 'relationship')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${eaWord('Application Component', n)} ${elName(n)}.`; }),
      ...es.map(e => `${eaLineWord('Serving', e)} from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}${EA_HAS(e.label) ? ': ' + e.label : ''}.`)].join('\n');
  },
  edits: eaDefaultEdits('ea.ApplicationComponent', 'ea.Serving'),
  motion: {
    archetype: 'packet-flow',
    controls: [],
    enter: (svg, _geo, opts) => eaM_waapiEnter(svg, opts, 6, 1),
    interact: eaM_focusInteract,
    scrub(svg, geo, t) {
      eaM_scrubPackets(svg, geo, t);
      eaM_revealScrub(svg, t, 0.45, '.node');
    },
    story(model, viewId) {
      const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
      if (!v) return null;
      const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
      const es = eaEdgeList(model, v, I).filter(e => EA_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
      const groups = [
        { key: 'motivation', title: 'Motivation & Strategy', match: l => l === 'motivation' || l === 'strategy' },
        { key: 'business', title: 'Business Layer', match: l => l === 'business' },
        { key: 'application', title: 'Application Layer', match: l => l === 'application' },
        { key: 'technology', title: 'Technology & Physical', match: l => l === 'technology' || l === 'physical' },
      ];
      const steps = groups.map((g, idx) => {
        const gIds = ids.filter(id => {
          const meta = EA_ARCHI_LAYERS[I.at.get(id)?.type] || ['application'];
          return g.match(meta[0]);
        });
        if (!gIds.length) return null;
        const gSet = new Set(gIds);
        const relEdges = es.filter(e => gSet.has(e.from) || gSet.has(e.to)).map(e => e.id).slice(0, 4);
        return {
          view: viewId,
          select: gIds[0],
          highlight: [...gIds, ...relEdges],
          caption: `${idx + 1}. ${g.title}: ${gIds.slice(0, 4).map(id => elName(I.at.get(id))).join(', ')}.`,
          duration: 3400,
        };
      }).filter(Boolean);
      return steps.length ? { id: `archimate-${viewId}`, title: `${labelOr(v.title, viewId)}: layered flow`, steps } : null;
    },
  },
});

/* ============================================================================
   2. ea.capability-map — TOGAF Business Capability Heatmap
   ============================================================================ */
const EA_HEAT_TOK = { low: '--um-green', medium: '--um-amber', high: '--um-orange', critical: '--um-rose' };
const EA_CAP_RULES = {
  'capability-maturity': 'capability maturity is between 1 and 5',
  'capability-heat': 'capability heat/criticality is low, medium, high or critical (or 0..1)',
  'capability-unique': 'sibling capability names under the same parent are unique',
};
function eaCapHeat(n) {
  const p = EA_P(n), h = p.heat ?? p.criticality;
  if (typeof h === 'number' && Number.isFinite(h)) return h >= 0.75 ? 'critical' : h >= 0.5 ? 'high' : h >= 0.25 ? 'medium' : 'low';
  const s = String(h || 'medium').toLowerCase();
  return Object.hasOwn(EA_HEAT_TOK, s) ? s : 'medium';
}
function eaCapStrategicMark(p, heat) {
  const st = String(p.status || '').toLowerCase();
  if (st === 'invest' || st === 'target' || heat === 'critical') return '★';
  if (st === 'retire' || heat === 'low') return '○';
  return '●';
}
function eaCapGeo({ model, view, pos }) {
  const I = eaIdx(model), shown = [...new Set(EA_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const children = new Map(), roots = [];
  shown.forEach(id => {
    const n = I.at.get(id), p = n.parent != null && n.parent !== id && shownSet.has(n.parent) ? n.parent : null;
    if (p) { let a = children.get(p); if (!a) children.set(p, a = []); a.push(id); }
    else roots.push(id);
  });
  const ord = (a, b) => {
    const pa = EA_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null;
    const pb = EA_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[0] - pb[0]) || (pa[1] - pb[1]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  roots.sort(ord);
  const down = view.direction === 'down';
  const pad = 14, headH = 30, tileW = 176, tileH = 74, gap = 12, outerGap = 22;
  const nodes = [], families = [], order = [];
  let cursor = 24;
  roots.forEach((rid, ri) => {
    const rn = I.at.get(rid), kids = (children.get(rid) || []).slice().sort(ord);
    if (!kids.length) {
      const heat = eaCapHeat(rn), tok = EA_HEAT_TOK[heat], p = EA_P(rn);
      const x = down ? 24 : cursor, y = down ? cursor : 24;
      const mat = Number.isFinite(p.maturity) ? p.maturity : heat === 'critical' ? 2 : heat === 'high' ? 3 : heat === 'medium' ? 3 : 4;
      const strat = eaCapStrategicMark(p, heat);
      const node = {
        id: rid, label: elName(rn), type: rn.type || 'ea.Capability', k: 'backend', shape: 'ea-card',
        prim: 'chamferTr', glyph: 'capability', maturity: mat,
        tag: `${strat} ${p.level || 'L1'}`, badge: p.maturity ? `M${p.maturity}` : heat.toUpperCase(),
        sub: EA_HAS(p.owner) ? String(p.owner) : heat,
        strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 15%, var(--um-panel))`,
        x, y, w: tileW, h: tileH, col: down ? 0 : ri, row: down ? ri : 0,
        aria: `${eaWord('Capability', rn)} ${elName(rn)}, heat ${heat}${p.maturity ? `, maturity ${p.maturity}` : ''}`,
      };
      nodes.push(node); order.push(rid);
      cursor += (down ? tileH : tileW) + outerGap;
      return;
    }
    const cols = down ? Math.min(4, Math.max(1, Math.ceil(Math.sqrt(kids.length)))) : Math.min(2, kids.length);
    const rows = Math.ceil(kids.length / cols);
    const fw = pad * 2 + cols * tileW + Math.max(0, cols - 1) * gap;
    const fh = headH + pad + rows * tileH + Math.max(0, rows - 1) * gap + pad;
    const fx = down ? 24 : cursor, fy = down ? cursor : 24;
    const hTok = EA_HEAT_TOK[eaCapHeat(rn)];
    families.push({
      id: rid, label: elName(rn), title: `${elName(rn)}${EA_P(rn).owner ? ` (${EA_P(rn).owner})` : ''}`,
      nodeIds: kids, shape: 'ea-group', glyph: 'capability', strokeVar: `var(${hTok})`, fillVar: `color-mix(in srgb, var(${hTok}) 7%, var(--um-panel))`,
      x: fx, y: fy, w: fw, h: fh, aria: `${eaWord('Capability', rn)} domain ${elName(rn)}, ${eaPlural(kids.length, 'capability')}`,
    });
    order.push(rid);
    kids.forEach((kid, ki) => {
      const kn = I.at.get(kid), kp = EA_P(kn), heat = eaCapHeat(kn), tok = EA_HEAT_TOK[heat];
      const c = ki % cols, r = Math.floor(ki / cols);
      const kx = fx + pad + c * (tileW + gap), ky = fy + headH + pad + r * (tileH + gap);
      const mat = Number.isFinite(kp.maturity) ? kp.maturity : heat === 'critical' ? 2 : heat === 'high' ? 3 : heat === 'medium' ? 3 : 4;
      const strat = eaCapStrategicMark(kp, heat);
      const knode = {
        id: kid, parent: rid, label: elName(kn), type: kn.type || 'ea.Capability', k: 'backend', shape: 'ea-card',
        prim: 'chamferTr', glyph: 'capability', maturity: mat,
        tag: `${strat} ${kp.level || 'L2'}`, badge: kp.maturity ? `M${kp.maturity}` : heat.toUpperCase(),
        sub: EA_HAS(kp.status) ? String(kp.status) : EA_HAS(kp.owner) ? String(kp.owner) : heat,
        strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 16%, var(--um-panel))`,
        x: kx, y: ky, w: tileW, h: tileH, col: down ? c : ri * cols + c, row: down ? ri * rows + r : r,
        aria: `${eaWord('Capability', kn)} ${elName(kn)} in ${elName(rn)}, heat ${heat}${kp.maturity ? `, maturity ${kp.maturity}` : ''}`,
      };
      nodes.push(knode); order.push(kid);
    });
    cursor += (down ? fh : fw) + outerGap;
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const bounds = eaBoundsOf(nodes, families);
  const slots = [...nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })), ...families.map(f => ({ after: f.id, parent: f.id, x: r2(f.x + f.w / 2), y: r2(f.y + 18) }))];
  const legend = Object.entries(EA_HEAT_TOK).map(([k, tok]) => eaLegItem(`<path d="M2 2H22L26 6V14H2Z" fill="color-mix(in srgb, var(${tok}) 18%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, `${k[0].toUpperCase() + k.slice(1)} heat`, `Capability criticality/gap: ${k}`));
  return eaSnapGeo({ nodes, edges: [], groups: [], families, lanes: [], byId, bounds, map: false, slots, legend, order }, eaGridVal(model, view));
}

function eaCapValidate(model, view) {
  const out = [], say = (level, rule, path, ids, msg) => out.push({ level, rule, path, ids, message: `${rule}: ${msg}` });
  const shown = new Set(EA_ARR(view && view.nodeIds));
  const sibs = new Map();
  EA_ARR(model && model.nodes).forEach((n, i) => {
    if (!EA_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
    const p = EA_P(n);
    if (p.maturity != null && !(typeof p.maturity === 'number' && p.maturity >= 1 && p.maturity <= 5)) say('warning', 'capability-maturity', `nodes[${i}].props.maturity`, [n.id], `"${elName(n)}" maturity ${jsonText(p.maturity)} should be 1..5`);
    if (p.heat != null && typeof p.heat === 'string' && !Object.hasOwn(EA_HEAT_TOK, p.heat.toLowerCase())) say('warning', 'capability-heat', `nodes[${i}].props.heat`, [n.id], `"${elName(n)}" heat ${jsonText(p.heat)} is not low/medium/high/critical`);
    const pk = String(n.parent ?? '');
    let m = sibs.get(pk); if (!m) sibs.set(pk, m = new Map());
    const nm = elName(n).toLowerCase();
    if (m.has(nm)) say('warning', 'capability-unique', `nodes[${i}].label`, [m.get(nm), n.id], `duplicate sibling capability name ${jsonText(elName(n))}`);
    else m.set(nm, n.id);
  });
  return out;
}

registerDiagramType('ea.capability-map', {
  title: 'capability heatmap',
  pack: 'ea',
  untyped: 'Capability',
  untypedLine: null,
  elements: [{ type: 'ea.CapabilityGroup', label: 'Capability Domain' }, { type: 'ea.Capability', label: 'Capability' }],
  lines: [{ type: 'ea.Dependency', label: 'Dependency' }],
  props: {
    'ea.CapabilityGroup': [{ key: 'owner', label: 'Owner', kind: 'text' }],
    'ea.Capability': [
      { key: 'level', label: 'Level', kind: 'enum', options: ['L1', 'L2', 'L3'] },
      { key: 'maturity', label: 'Maturity (1-5)', kind: 'number' },
      { key: 'heat', label: 'Heat', kind: 'enum', options: ['low', 'medium', 'high', 'critical'] },
      { key: 'status', label: 'Disposition', kind: 'enum', options: ['invest', 'maintain', 'target', 'retire'] },
      { key: 'owner', label: 'Owner', kind: 'text' },
    ],
    'ea.Dependency': [],
  },
  boxes: (model, view) => eaBuildBoxes(model, view, new Set(['ea.CapabilityGroup'])).boxes,
  layout: eaCapGeo,
  validate: eaCapValidate,
  rules: EA_CAP_RULES,
  word: eaWordHook('Capability'),
  rows: eaRowsHook(['level', 'maturity', 'heat', 'status', 'owner']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a capability heatmap of ${eaPlural(ids.length, 'capability')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = EA_P(n); return `${eaWord('Capability', n)} ${elName(n)} (heat: ${eaCapHeat(n)}${p.maturity ? `, maturity: ${p.maturity}` : ''}).`; })].join('\n');
  },
  edits: eaDefaultEdits('ea.Capability', 'ea.Dependency'),
  motion: {
    archetype: 'hierarchy-unfold',
    controls: [],
    enter: (svg, _geo, opts) => eaM_waapiEnter(svg, opts, 0, 0.96),
    interact(svg, geo, targetId, active) {
      if (!svg) return;
      svg.querySelectorAll('.um-rc-hot, .um-cell-hot').forEach(el => el.classList.remove('um-rc-hot', 'um-cell-hot'));
      if (!active || !targetId) return;
      const fams = (geo && geo.families) || [], nodes = (geo && geo.nodes) || [];
      const hotKids = new Set();
      fams.forEach(f => { if (f.id === targetId && Array.isArray(f.nodeIds)) f.nodeIds.forEach(id => hotKids.add(id)); });
      nodes.forEach(n => { if (n.parent === targetId) hotKids.add(n.id); });
      svg.querySelectorAll('.node, .family').forEach(el => {
        const id = el.getAttribute('data-id') || el.getAttribute('data-family');
        if (id === targetId) el.classList.add('um-cell-hot');
        else if (id && hotKids.has(id)) el.classList.add('um-rc-hot');
      });
    },
    scrub(svg, _geo, t) {
      eaM_revealScrub(svg, t, 0.25, '.family');
      eaM_revealScrub(svg, t, 0.3, '.node');
    },
  },
});

/* ============================================================================
   3. ea.it-state — IT Current-State Landscape (TIME lifecycle)
   ============================================================================ */
const EA_TIME_TOK = { invest: '--um-green', tolerate: '--um-amber', migrate: '--um-orange', eliminate: '--um-rose' };
const EA_IT_RULES = {
  'it-lifecycle': 'application lifecycle uses TIME values (invest, tolerate, migrate, eliminate)',
  'it-legacy-owner': 'legacy or eliminate-tier systems name an owner',
};
function eaItGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = eaBuildBoxes(model, view, new Set(['ea.Domain']), 'ea-group', () => ({ dashed: true, strokeVar: 'var(--um-border-2)', glyph: 'capability' }));
  const shownSet = new Set(shown), P = id => (EA_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const kindTok = { 'ea.Application': '--um-cyan', 'ea.Platform': '--um-violet', 'ea.Database': '--um-violet', 'ea.Integration': '--um-amber', 'ea.ExternalSystem': '--um-slate', 'ea.LegacySystem': '--um-rose' };
  const kindPrim = {
    'ea.Application': { prim: 'win', glyph: 'component' },
    'ea.Platform': { prim: 'win', glyph: 'node' },
    'ea.Database': { prim: 'cylinder', glyph: 'bronze' },
    'ea.Integration': { prim: 'hex', glyph: 'process', hexPorts: true },
    'ea.ExternalSystem': { prim: 'stadium', glyph: 'interface' },
    'ea.LegacySystem': { prim: 'chamfer', glyph: 'alert', legacyPip: true },
  };
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = EA_P(n), life = String(p.lifecycle || '').toLowerCase();
    const tok = EA_TIME_TOK[life] || kindTok[n.type] || '--um-cyan';
    const nota = kindPrim[n.type] || kindPrim['ea.Application'];
    const w = eaWord('Application', n);
    const d = {
      id, label: elName(n), type: n.type || 'ea.Application', k: n.type === 'ea.Database' ? 'database' : n.type === 'ea.ExternalSystem' ? 'external' : 'backend',
      shape: 'ea-card', prim: nota.prim, glyph: nota.glyph,
      hexPorts: !!nota.hexPorts, legacyPip: !!nota.legacyPip,
      tag: kindWord(n.type || 'ea.Application'),
      badge: life ? life.toUpperCase() : '',
      sub: [p.tech, p.owner].filter(EA_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 10%, var(--um-panel))`,
      dashed: n.type === 'ea.ExternalSystem' || n.type === 'ea.LegacySystem',
      aria: `${w} ${elName(n)}${life ? `, lifecycle ${life}` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['ea-card'].size(d) };
  });
  const edges = eaEdgeList(model, view, I)
    .filter(e => EA_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const lw = eaLineWord('Integration Flow', e);
      const lbl = [EA_HAS(e.label) ? e.label : '', EA_P(e).protocol].filter(EA_HAS).join(' ') || undefined;
      return {
        id: e.id, _id: e.id, type: e.type || 'ea.IntegrationFlow', from: e.from, to: e.to,
        label: lbl,
        end: { from: 'none', to: 'open', ...(e.type === 'ea.DataFeed' ? { dashed: true } : {}) },
        cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({
    nodes, edges, ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 56, labelGaps: true, repair: false, reroute: false,
  }, memo);
  const legend = Object.entries(EA_TIME_TOK).map(([k, tok]) => eaLegItem(`<rect x="3" y="2" width="22" height="12" rx="3" fill="color-mix(in srgb, var(${tok}) 15%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, `TIME: ${k}`, `Lifecycle disposition: ${k}`));
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return eaSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, eaGridVal(model, view));
}

registerDiagramType('ea.it-state', {
  title: 'IT current-state landscape',
  pack: 'ea',
  untyped: 'Application',
  untypedLine: 'Integration Flow',
  elements: ['ea.Domain', 'ea.Application', 'ea.Platform', 'ea.Database', 'ea.Integration', 'ea.ExternalSystem', 'ea.LegacySystem'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'ea.IntegrationFlow', label: 'Integration Flow' }, { type: 'ea.DataFeed', label: 'Data Feed' }],
  props: {
    'ea.Domain': [{ key: 'owner', label: 'Domain Owner', kind: 'text' }],
    'ea.Application': [{ key: 'lifecycle', label: 'TIME Lifecycle', kind: 'enum', options: ['invest', 'tolerate', 'migrate', 'eliminate'] }, { key: 'tech', label: 'Technology', kind: 'text' }, { key: 'owner', label: 'Owner', kind: 'text' }],
    'ea.Platform': [{ key: 'lifecycle', label: 'TIME Lifecycle', kind: 'enum', options: ['invest', 'tolerate', 'migrate', 'eliminate'] }, { key: 'tech', label: 'Technology', kind: 'text' }],
    'ea.Database': [{ key: 'lifecycle', label: 'TIME Lifecycle', kind: 'enum', options: ['invest', 'tolerate', 'migrate', 'eliminate'] }, { key: 'tech', label: 'Engine', kind: 'text' }],
    'ea.Integration': [{ key: 'tech', label: 'Middleware', kind: 'text' }],
    'ea.ExternalSystem': [{ key: 'owner', label: 'Vendor', kind: 'text' }],
    'ea.LegacySystem': [{ key: 'lifecycle', label: 'TIME Lifecycle', kind: 'enum', options: ['tolerate', 'migrate', 'eliminate'] }, { key: 'owner', label: 'Owner', kind: 'text' }],
    'ea.IntegrationFlow': [{ key: 'protocol', label: 'Protocol', kind: 'text' }],
    'ea.DataFeed': [{ key: 'protocol', label: 'Format', kind: 'text' }],
  },
  boxes: (model, view) => eaBuildBoxes(model, view, new Set(['ea.Domain'])).boxes,
  flowRole: (e, model) => {
    if (!EA_OBJ(e)) return null;
    const I = eaIdx(model);
    return [e.from, e.to].some(id => I.at.get(id)?.type === 'ea.Database') || e.type === 'ea.DataFeed' ? 'dep' : 'branch';
  },
  zoneOf: (x) => (!EA_OBJ(x) ? null : x.type === 'ea.ExternalSystem' ? 'first' : x.type === 'ea.Database' ? 'under' : null),
  layout: eaItGeo,
  validate(model, view) {
    const out = [], shown = new Set(EA_ARR(view && view.nodeIds));
    EA_ARR(model && model.nodes).forEach((n, i) => {
      if (!EA_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = EA_P(n), life = p.lifecycle ? String(p.lifecycle).toLowerCase() : '';
      if (life && !Object.hasOwn(EA_TIME_TOK, life)) out.push({ level: 'warning', rule: 'it-lifecycle', path: `nodes[${i}].props.lifecycle`, ids: [n.id], message: `it-lifecycle: "${elName(n)}" lifecycle ${jsonText(p.lifecycle)} is not invest/tolerate/migrate/eliminate` });
      if ((n.type === 'ea.LegacySystem' || life === 'eliminate') && !EA_HAS(p.owner)) out.push({ level: 'warning', rule: 'it-legacy-owner', path: `nodes[${i}].props.owner`, ids: [n.id], message: `it-legacy-owner: legacy/eliminate system "${elName(n)}" has no owner` });
    });
    return out;
  },
  rules: EA_IT_RULES,
  word: eaWordHook('Application'),
  rows: eaRowsHook(['lifecycle', 'tech', 'owner']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = eaEdgeList(model, v, I).filter(e => EA_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: an IT landscape of ${eaPlural(ids.length, 'system')}.`,
      ...ids.map(id => { const n = I.at.get(id), life = EA_P(n).lifecycle; return `${eaWord('Application', n)} ${elName(n)}${life ? ` [${life}]` : ''}.`; }),
      ...es.map(e => `${eaLineWord('Integration Flow', e)} from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}${EA_HAS(e.label) ? ': ' + e.label : ''}.`)].join('\n');
  },
  edits: eaDefaultEdits('ea.Application', 'ea.IntegrationFlow'),
  motion: {
    archetype: 'packet-flow',
    controls: [],
    enter: (svg, _geo, opts) => eaM_waapiEnter(svg, opts, 5, 1),
    interact: eaM_focusInteract,
    scrub(svg, geo, t) {
      eaM_scrubPackets(svg, geo, t);
      eaM_revealScrub(svg, t, 0.45, '.node');
    },
  },
});

/* ============================================================================
   4. ea.arch-delta — Before/After Modernization Delta
   ============================================================================ */
const EA_DELTA_TOK = { retain: '--um-slate', keep: '--um-slate', modernize: '--um-amber', reroute: '--um-amber', introduce: '--um-green', decommission: '--um-rose' };
const EA_DELTA_RULES = {
  'delta-state': 'delta state is retain, modernize, introduce or decommission',
  'delta-retired-flow': 'a decommissioned node does not originate new flows',
};
function eaDeltaGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = eaBuildBoxes(model, view, new Set(['ea.Zone']), 'ea-group', n => ({ dashed: EA_P(n).state === 'decommission', strokeVar: `var(${EA_DELTA_TOK[String(EA_P(n).state || 'retain').toLowerCase()] || '--um-border-2'})` }));
  const shownSet = new Set(shown), P = id => (EA_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const deltaPrim = {
    'ea.SystemNode': { prim: 'cube', glyph: 'node' },
    'ea.ServiceNode': { prim: 'stadium', glyph: 'service' },
    'ea.DataNode': { prim: 'cylinder', glyph: 'gold' },
  };
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = EA_P(n), st = String(p.state || (n.change === 'added' ? 'introduce' : n.change === 'removed' ? 'decommission' : n.change === 'changed' ? 'modernize' : 'retain')).toLowerCase();
    const tok = EA_DELTA_TOK[st] || '--um-slate';
    const nota = deltaPrim[n.type] || deltaPrim['ea.SystemNode'];
    const sym = st === 'introduce' ? '+' : st === 'decommission' ? '−' : st === 'modernize' || st === 'reroute' ? '⇄' : '•';
    const w = eaWord('System Node', n);
    const d = {
      id, label: elName(n), type: n.type || 'ea.SystemNode', k: 'backend', shape: 'ea-card',
      prim: nota.prim, glyph: nota.glyph, deltaState: st,
      tag: EA_HAS(p.phase) ? String(p.phase).toUpperCase() : kindWord(n.type || 'ea.SystemNode'),
      badge: `${sym} ${st.toUpperCase()}`,
      sub: EA_HAS(p.target) ? `→ ${p.target}` : EA_HAS(p.notes) ? String(p.notes) : '',
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 12%, var(--um-panel))`,
      dashed: st === 'decommission',
      aria: `${w} ${elName(n)}, delta ${st}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['ea-card'].size(d) };
  });
  const edges = eaEdgeList(model, view, I).filter(e => EA_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const st = String(EA_P(e).state || 'retain').toLowerCase(), lw = eaLineWord('Delta Flow', e);
    return {
      id: e.id, _id: e.id, type: e.type || 'ea.DeltaFlow', from: e.from, to: e.to, deltaState: st,
      label: EA_HAS(e.label) ? String(e.label) : undefined,
      style: st === 'new' ? 'added' : st === 'retired' ? 'removed' : st === 'rerouted' || st === 'reroute' ? 'dashed' : undefined,
      end: { from: 'none', to: 'arrow', ...(st === 'retired' || st === 'rerouted' || st === 'reroute' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${EA_HAS(e.label) ? ' ' + e.label : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })} (${st})`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = Object.entries({ retain: '--um-slate', modernize: '--um-amber', introduce: '--um-green', decommission: '--um-rose' }).map(([k, tok]) => eaLegItem(`<rect x="3" y="2" width="22" height="12" rx="3" fill="color-mix(in srgb, var(${tok}) 14%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, k[0].toUpperCase() + k.slice(1), `Modernization disposition: ${k}`));
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return eaSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, eaGridVal(model, view));
}

registerDiagramType('ea.arch-delta', {
  title: 'architecture modernization delta',
  pack: 'ea',
  untyped: 'System Node',
  untypedLine: 'Delta Flow',
  elements: ['ea.Zone', 'ea.SystemNode', 'ea.ServiceNode', 'ea.DataNode'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'ea.DeltaFlow', label: 'Delta Flow' }],
  props: {
    'ea.Zone': [{ key: 'state', label: 'Delta State', kind: 'enum', options: ['retain', 'modernize', 'introduce', 'decommission'] }],
    'ea.SystemNode': [{ key: 'state', label: 'Delta State', kind: 'enum', options: ['retain', 'modernize', 'introduce', 'decommission'] }, { key: 'phase', label: 'Phase', kind: 'enum', options: ['before', 'transition', 'after'] }, { key: 'target', label: 'Target', kind: 'text' }],
    'ea.ServiceNode': [{ key: 'state', label: 'Delta State', kind: 'enum', options: ['retain', 'modernize', 'introduce', 'decommission'] }, { key: 'phase', label: 'Phase', kind: 'enum', options: ['before', 'transition', 'after'] }, { key: 'target', label: 'Target', kind: 'text' }],
    'ea.DataNode': [{ key: 'state', label: 'Delta State', kind: 'enum', options: ['retain', 'modernize', 'introduce', 'decommission'] }, { key: 'phase', label: 'Phase', kind: 'enum', options: ['before', 'transition', 'after'] }],
    'ea.DeltaFlow': [{ key: 'state', label: 'Flow Delta', kind: 'enum', options: ['retain', 'new', 'retired', 'rerouted'] }],
  },
  boxes: (model, view) => eaBuildBoxes(model, view, new Set(['ea.Zone'])).boxes,
  flowRole: e => (!EA_OBJ(e) ? null : EA_P(e).state === 'retired' ? 'dep' : 'branch'),
  zoneOf: x => (!EA_OBJ(x) ? null : EA_P(x).phase === 'before' ? 'first' : EA_P(x).phase === 'after' ? 'last' : x.type === 'ea.DataNode' ? 'under' : null),
  layout: eaDeltaGeo,
  validate(model, view) {
    const out = [], I = eaIdx(model), shown = new Set(EA_ARR(view && view.nodeIds));
    EA_ARR(model && model.nodes).forEach((n, i) => {
      if (!EA_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const st = EA_P(n).state ? String(EA_P(n).state).toLowerCase() : '';
      if (st && !Object.hasOwn(EA_DELTA_TOK, st)) out.push({ level: 'warning', rule: 'delta-state', path: `nodes[${i}].props.state`, ids: [n.id], message: `delta-state: "${elName(n)}" state ${jsonText(EA_P(n).state)} is invalid` });
    });
    EA_ARR(model && model.edges).forEach((e, i) => {
      if (!EA_OBJ(e) || isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const fn = I.at.get(e.from);
      if (fn && EA_P(fn).state === 'decommission' && EA_P(e).state === 'new') out.push({ level: 'warning', rule: 'delta-retired-flow', path: `edges[${i}]`, ids: [e.id, e.from], message: `delta-retired-flow: decommissioned "${elName(fn)}" originates a new flow` });
    });
    return out;
  },
  rules: EA_DELTA_RULES,
  word: eaWordHook('System Node'),
  rows: eaRowsHook(['state', 'phase', 'target']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = eaEdgeList(model, v, I).filter(e => EA_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: a modernization delta of ${eaPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id), st = EA_P(n).state || 'retain'; return `${eaWord('System Node', n)} ${elName(n)} [${st}].`; }),
      ...es.map(e => `${eaLineWord('Delta Flow', e)} from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}${EA_HAS(e.label) ? ': ' + e.label : ''}.`)].join('\n');
  },
  edits: eaDefaultEdits('ea.SystemNode', 'ea.DeltaFlow'),
  motion: {
    archetype: 'timeline-sweep',
    controls: ['arch-delta'],
    enter: (svg, _geo, opts) => eaM_waapiEnter(svg, opts, -6, 1),
    simulate(svg, geo, state) {
      if (!svg || !geo) return;
      const mode = String((state && state.mode) || 'transition').toLowerCase();
      const t = mode === 'before' ? 0 : mode === 'after' ? 1 : state && typeof state.t === 'number' ? state.t : 0.5;
      if (this.scrub) this.scrub(svg, geo, t);
    },
    scrub(svg, geo, rawT) {
      if (!svg) return;
      const t = eaM_clamp01(rawT);
      eaM_scrubPackets(svg, geo, t);
      svg.querySelectorAll('.node').forEach(el => {
        const nid = el.getAttribute('data-id'), gn = geo && geo.byId && nid ? geo.byId[nid] : null;
        const st = String((gn && gn.deltaState) || '').toLowerCase();
        const accents = [...el.querySelectorAll('.n-accent')];
        if (/decommission|retire|remove/.test(st)) {
          eaM_sty(el, 'opacity', String(r2(Math.max(0.22, 1 - t * 0.78))));
          accents.forEach(a => eaM_sty(a, 'opacity', String(r2(0.25 + t * 0.7))));
          eaM_sty(el, 'transform', t > 0.25 && t < 0.75 ? 'scale(0.98)' : '');
        } else if (/introduce|add/.test(st)) {
          eaM_sty(el, 'opacity', String(r2(t >= 0.999 ? 1 : 0.18 + t * 0.82)));
          accents.forEach(a => eaM_sty(a, 'opacity', String(r2(t >= 0.999 ? 0.65 : t > 0.2 ? 0.95 : 0.15))));
          eaM_sty(el, 'transform', t > 0.2 && t < 0.85 ? 'translateY(-2px)' : '');
        } else if (/modernize|reroute|change/.test(st)) {
          eaM_sty(el, 'opacity', String(r2(t >= 0.999 ? 1 : 0.65 + 0.35 * Math.sin(Math.PI * Math.min(1, t + 0.15)))));
          eaM_sty(el, 'transform', t > 0.25 && t < 0.75 ? 'translateY(-2px)' : '');
        } else {
          eaM_sty(el, 'opacity', '1');
          eaM_sty(el, 'transform', '');
        }
      });
      svg.querySelectorAll('.edge-g').forEach(eg => {
        const ei = Number(eg.getAttribute('data-i')), ge = geo && geo.edges && geo.edges[ei];
        const st = String((ge && ge.deltaState) || ge?.style || '').toLowerCase();
        const fl = eg.querySelector('.flowline');
        if (st === 'retired' || st === 'removed') {
          eaM_sty(eg, 'opacity', String(r2(Math.max(0.2, 1 - t * 0.8))));
        } else if (st === 'new' || st === 'added') {
          eaM_sty(eg, 'opacity', String(r2(t >= 0.999 ? 1 : 0.18 + t * 0.82)));
        } else if (st === 'rerouted' || st === 'reroute' || st === 'dashed') {
          eaM_sty(eg, 'opacity', '1');
          if (fl) eaM_sty(fl, 'strokeDashoffset', String(r2(-t * 80)));
        } else {
          eaM_sty(eg, 'opacity', '1');
        }
      });
    },
    story(model, viewId) {
      const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
      if (!v) return null;
      const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
      const es = eaEdgeList(model, v, I).filter(e => EA_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
      const stateOf = id => String(EA_P(I.at.get(id)).state || 'retain').toLowerCase();
      const beforeIds = ids.filter(id => ['decommission', 'retire', 'remove', 'retain', 'keep'].includes(stateOf(id)));
      const transIds = ids.filter(id => ['modernize', 'reroute', 'introduce', 'add'].includes(stateOf(id)));
      const afterIds = ids.filter(id => !['decommission', 'retire', 'remove'].includes(stateOf(id)));
      const steps = [];
      if (beforeIds.length) steps.push({ view: viewId, select: beforeIds[0], highlight: beforeIds, caption: '1. Before state: baseline systems and workloads slated for decommission.', duration: 3600 });
      if (transIds.length) steps.push({ view: viewId, select: transIds[0], highlight: [...transIds, ...es.filter(e => ['new', 'rerouted', 'reroute'].includes(String(EA_P(e).state || '').toLowerCase())).map(e => e.id)], caption: '2. Transition state: introducing replacements and rerouting integration flows.', duration: 3600 });
      if (afterIds.length) steps.push({ view: viewId, select: afterIds[0], highlight: afterIds, caption: '3. After state: target architecture following cutover and retirement.', duration: 3600 });
      const rerouteEdges = es.filter(e => ['rerouted', 'reroute', 'new'].includes(String(EA_P(e).state || '').toLowerCase()));
      const chapters = rerouteEdges.length && steps.length >= 2 ? [{
        id: `delta-reroute-${viewId}`,
        title: 'Rerouted flows',
        at: Math.min(1, steps.length - 1),
        steps: rerouteEdges.slice(0, 4).map((e, i) => ({
          view: viewId,
          select: e.id,
          highlight: [e.id, e.from, e.to],
          tour: [e.from, e.to],
          caption: `2.${i + 1}. Flow ${elName(I.at.get(e.from))} -> ${elName(I.at.get(e.to))} (${EA_P(e).state || 'rerouted'}).`,
          duration: 3000,
        })),
      }] : [];
      return steps.length ? { id: `arch-delta-${viewId}`, title: `${labelOr(v.title, viewId)}: Before / Transition / After`, steps, ...(chapters.length ? { chapters } : {}) } : null;
    },
  },
});

/* ============================================================================
   5. ea.control-stack — Governance / Security Layer Stack
   ============================================================================ */
const EA_COV_TOK = { full: '--um-green', partial: '--um-amber', planned: '--um-cyan' };
const EA_CTRL_RULES = {
  'control-coverage': 'control coverage is full, partial or planned',
  'control-layer': 'every control sits inside a control layer when layers exist',
};
function eaCtrlGeo({ model, view, pos }) {
  const I = eaIdx(model), shown = [...new Set(EA_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const layers = shown.filter(id => I.at.get(id).type === 'ea.ControlLayer');
  const ctrls = shown.filter(id => I.at.get(id).type !== 'ea.ControlLayer');
  const ord = (a, b) => {
    const oa = EA_P(I.at.get(a)).order, ob = EA_P(I.at.get(b)).order;
    if (Number.isFinite(oa) && Number.isFinite(ob) && oa !== ob) return oa - ob;
    const pa = EA_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null, pb = EA_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[1] - pb[1]) || (pa[0] - pb[0]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  layers.sort(ord);
  const byLayer = new Map(layers.map(id => [id, []]));
  const orphans = [];
  ctrls.forEach(id => {
    const p = I.at.get(id).parent;
    if (p != null && byLayer.has(p)) byLayer.get(p).push(id);
    else orphans.push(id);
  });
  if (orphans.length && !layers.length) byLayer.set('__default', orphans);
  else if (orphans.length) byLayer.set('__unassigned', orphans);

  const down = view.direction === 'down';
  const cardW = 184, cardH = 68, gap = 12, pad = 16, head = 32, layerGap = 16;
  const nodes = [], families = [], order = [];
  const layerList = [...byLayer.entries()];
  let maxSpan = 0;
  layerList.forEach(([, list]) => {
    list.sort(ord);
    const span = Math.max(1, list.length) * (down ? cardH : cardW) + Math.max(0, list.length - 1) * gap + 2 * pad + (down ? head : 0);
    if (span > maxSpan) maxSpan = span;
  });
  let cursor = 24;
  layerList.forEach(([lid, list], li) => {
    const ln = lid.startsWith('__') ? null : I.at.get(lid);
    const fw = down ? (pad * 2 + cardW) : Math.max(320, maxSpan);
    const fh = down ? Math.max(220, maxSpan) : (head + pad + cardH + pad);
    const fx = down ? cursor : 24, fy = down ? 24 : cursor;
    if (ln) {
      families.push({
        id: lid, label: elName(ln), title: `${elName(ln)}${EA_P(ln).domain ? ` [${EA_P(ln).domain}]` : ''}`,
        nodeIds: list, shape: 'ea-group', doubleWall: true, glyph: 'shield', strokeVar: 'var(--um-accent)', fillVar: 'color-mix(in srgb, var(--um-accent) 6%, var(--um-panel))',
        x: fx, y: fy, w: fw, h: fh, aria: `Control layer ${elName(ln)}, ${eaPlural(list.length, 'control')}`,
      });
      order.push(lid);
    }
    list.forEach((cid, ci) => {
      const cn = I.at.get(cid), cp = EA_P(cn), cov = String(cp.coverage || 'full').toLowerCase();
      const tok = EA_COV_TOK[cov] || '--um-accent';
      const nx = down ? fx + pad : fx + pad + ci * (cardW + gap);
      const ny = down ? fy + head + pad + ci * (cardH + gap) : fy + head + pad;
      const gName = cn.type === 'ea.Policy' ? 'lock' : cp.automated ? 'auto' : cov === 'partial' ? 'index' : 'shield';
      nodes.push({
        id: cid, label: elName(cn), type: cn.type || 'ea.Control', k: 'security', shape: 'ea-card',
        prim: cn.type === 'ea.Policy' ? 'chamfer' : 'shield', glyph: gName, complianceDot: true,
        tag: cp.controlId || cp.framework || 'CONTROL', badge: cp.automated ? 'AUTO' : cov.toUpperCase(),
        sub: [cp.framework, cov].filter(EA_HAS).join(' · '),
        strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
        x: nx, y: ny, w: cardW, h: cardH, col: down ? li : ci, row: down ? ci : li,
        aria: `${eaWord('Control', cn)} ${elName(cn)}, coverage ${cov}`,
      });
      order.push(cid);
    });
    cursor += (down ? fw : fh) + layerGap;
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const bounds = eaBoundsOf(nodes, families);
  const legend = Object.entries(EA_COV_TOK).map(([k, tok]) => eaLegItem(`<path d="M14 2L5 5V9C5 12 8.5 14 14 15C19.5 14 23 12 23 9V5Z" fill="color-mix(in srgb, var(${tok}) 16%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, `Coverage: ${k}`, `Control coverage state: ${k}`));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return eaSnapGeo({ nodes, edges: [], groups: [], families, lanes: [], byId, bounds, map: false, slots, legend, order }, eaGridVal(model, view));
}

registerDiagramType('ea.control-stack', {
  title: 'governance & security control stack',
  pack: 'ea',
  untyped: 'Control',
  untypedLine: null,
  elements: [{ type: 'ea.ControlLayer', label: 'Control Layer' }, { type: 'ea.Control', label: 'Control' }, { type: 'ea.Policy', label: 'Policy' }],
  lines: [{ type: 'ea.Enforces', label: 'Enforces' }, { type: 'ea.Mitigates', label: 'Mitigates' }],
  props: {
    'ea.ControlLayer': [{ key: 'order', label: 'Order', kind: 'number' }, { key: 'domain', label: 'Domain', kind: 'text' }],
    'ea.Control': [
      { key: 'controlId', label: 'Control ID', kind: 'text' },
      { key: 'framework', label: 'Framework', kind: 'text' },
      { key: 'coverage', label: 'Coverage', kind: 'enum', options: ['full', 'partial', 'planned'] },
      { key: 'automated', label: 'Automated', kind: 'bool' },
    ],
    'ea.Policy': [{ key: 'framework', label: 'Framework', kind: 'text' }, { key: 'coverage', label: 'Coverage', kind: 'enum', options: ['full', 'partial', 'planned'] }],
    'ea.Enforces': [],
    'ea.Mitigates': [],
  },
  boxes: (model, view) => eaBuildBoxes(model, view, new Set(['ea.ControlLayer'])).boxes,
  layout: eaCtrlGeo,
  validate(model, view) {
    const out = [], I = eaIdx(model), shown = new Set(EA_ARR(view && view.nodeIds));
    const hasLayers = [...shown].some(id => I.at.get(id)?.type === 'ea.ControlLayer');
    EA_ARR(model && model.nodes).forEach((n, i) => {
      if (!EA_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type === 'ea.ControlLayer') return;
      const cov = EA_P(n).coverage ? String(EA_P(n).coverage).toLowerCase() : '';
      if (cov && !Object.hasOwn(EA_COV_TOK, cov)) out.push({ level: 'warning', rule: 'control-coverage', path: `nodes[${i}].props.coverage`, ids: [n.id], message: `control-coverage: "${elName(n)}" coverage ${jsonText(EA_P(n).coverage)} is invalid` });
      if (hasLayers && (!n.parent || !shown.has(n.parent))) out.push({ level: 'warning', rule: 'control-layer', path: `nodes[${i}].parent`, ids: [n.id], message: `control-layer: "${elName(n)}" is not assigned to a control layer` });
    });
    return out;
  },
  rules: EA_CTRL_RULES,
  word: eaWordHook('Control'),
  rows: eaRowsHook(['controlId', 'framework', 'coverage', 'automated']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a control stack of ${eaPlural(ids.length, 'item')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${eaWord('Control', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: eaDefaultEdits('ea.Control', 'ea.Enforces'),
  motion: {
    archetype: 'hierarchy-unfold',
    controls: [],
    enter: (svg, _geo, opts) => eaM_waapiEnter(svg, opts, 0, 0.96),
    interact: eaM_focusInteract,
    scrub(svg, _geo, t) {
      eaM_revealScrub(svg, t, 0.25, '.family');
      eaM_revealScrub(svg, t, 0.3, '.node');
    },
  },
});

/* ============================================================================
   6. ea.rbac-matrix — Security / Data-Plane Access Matrix
   ============================================================================ */
const EA_RBAC_RULES = {
  'rbac-effect': 'permission effect is allow or deny',
  'rbac-ends': 'permissions run from a subject/role to a resource',
};

function eaRbacHeaderDraw(n) {
  const { x, y, w } = n;
  const isRole = n.rbacRole === true;
  const P0 = isRole ? EA_PRIMS.actor : EA_PRIMS.win;
  const stroke = n.strokeVar || 'var(--um-border-2)';
  const fill = n.fillVar || 'var(--um-panel)';
  const accent = n.accentVar || stroke;
  const out = P0.out(n, 0);
  const gName = isRole ? 'actor' : (n.glyph || 'key');
  const padT = isRole ? 16 : 18;
  const tx = x + 12, maxW = Math.max(32, w - 34);
  const parts = [
    `<path d="${out}" class="n-mask"/>`,
    `<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"/>`,
    P0.det ? P0.det(n, stroke, fill) : '',
    `<g class="n-glyph">${drawPackGlyph(gName, x + w - 20, y + (isRole ? 14 : 18), 12, { color: accent })}</g>`,
    `<text x="${r2(tx)}" y="${r2(y + padT + 9)}" class="c-st" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${esc(fit(n.tag || '', 9, maxW))}</text>`,
    `<text x="${r2(tx)}" y="${r2(y + padT + 24)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 11.5, maxW))}</text>`,
  ];
  const attrs = `${n.col != null ? ` data-col="${n.col}"` : ''}${n.row != null ? ` data-row="${n.row}"` : ''}`;
  return `<g class="node ea-rbac-hdr" data-id="${esc(n.id)}" data-shape="ea-rbac-hdr"${attrs} tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
}
SHAPE['ea-rbac-hdr'] = {
  size: n => ({ w: n.w || 160, h: n.h || 54 }),
  out: (n, d = 0) => (n.rbacRole ? EA_PRIMS.actor.out(n, d) : EA_PRIMS.win.out(n, d)),
  face: n => (n.rbacRole ? EA_PRIMS.actor.face(n) : EA_PRIMS.win.face(n)),
  inset: (n, s, t) => (n.rbacRole ? EA_PRIMS.actor.inset(n, s, t) : EA_PRIMS.win.inset(n, s, t)),
  draw: eaRbacHeaderDraw,
};
SHAPE['ea-rbac-hdr'].ports = (n, side, k = 1) => portsOn(SHAPE['ea-rbac-hdr'], n, side, k);

function eaHarveyBall(cx, cy, r, quarters, col) {
  if (quarters < 0) {
    const d = r * 0.55;
    return `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r)}" fill="color-mix(in srgb, ${col} 18%, var(--um-panel))" stroke="${col}" stroke-width="1.3"/>`
      + `<path d="M${r2(cx - d)} ${r2(cy - d)}L${r2(cx + d)} ${r2(cy + d)}M${r2(cx + d)} ${r2(cy - d)}L${r2(cx - d)} ${r2(cy + d)}" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/>`;
  }
  const ring = `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r)}" fill="var(--um-panel)" stroke="${col}" stroke-width="1.3"/>`;
  if (!quarters) return ring;
  if (quarters >= 4) return `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r)}" fill="${col}" stroke="${col}" stroke-width="1.3"/>`;
  const a = -Math.PI / 2, b = a + (quarters * Math.PI) / 2;
  const x1 = cx + r * Math.cos(a), y1 = cy + r * Math.sin(a), x2 = cx + r * Math.cos(b), y2 = cy + r * Math.sin(b);
  const large = quarters > 2 ? 1 : 0;
  return `${ring}<path d="M${r2(cx)} ${r2(cy)}L${r2(x1)} ${r2(y1)}A${r2(r)} ${r2(r)} 0 ${large} 1 ${r2(x2)} ${r2(y2)}Z" fill="${col}"/>`;
}

function eaRbacGeo({ model, view, pos }) {
  const I = eaIdx(model), shown = [...new Set(EA_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const subjects = shown.filter(id => I.at.get(id).type !== 'ea.Resource');
  const resources = shown.filter(id => I.at.get(id).type === 'ea.Resource');
  const ord = (a, b) => {
    const pa = EA_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null, pb = EA_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[0] - pb[0]) || (pa[1] - pb[1]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  subjects.sort(ord); resources.sort(ord);

  const rowH = 48, colW = 148, resW = 188, roleH = 56, gap = 8, startX = 24, startY = 24;
  const nodes = [], order = [];
  subjects.forEach((sid, c) => {
    const sn = I.at.get(sid);
    nodes.push({
      id: sid, label: elName(sn), type: sn.type || 'ea.Subject', k: 'security', shape: 'ea-rbac-hdr',
      rbacRole: true, tag: EA_P(sn).scope ? String(EA_P(sn).scope).toUpperCase() : 'ROLE',
      strokeVar: 'var(--um-cyan)', accentVar: 'var(--um-cyan)', fillVar: 'var(--um-cyan-f)',
      x: startX + resW + gap + c * (colW + gap), y: startY, w: colW, h: roleH, col: c + 1, row: 0,
      aria: `${eaWord('Subject', sn)} ${elName(sn)}`,
    });
    order.push(sid);
  });
  resources.forEach((rid, r) => {
    const rn = I.at.get(rid), cls = String(EA_P(rn).classification || '').toLowerCase();
    const gName = cls.includes('restrict') || cls.includes('secret') ? 'key' : cls.includes('pii') || cls.includes('db') ? 'bronze' : 'pod';
    nodes.push({
      id: rid, label: elName(rn), type: rn.type || 'ea.Resource', k: 'database', shape: 'ea-rbac-hdr',
      rbacRole: false, glyph: gName, tag: EA_P(rn).classification || 'RESOURCE',
      strokeVar: 'var(--um-violet)', accentVar: 'var(--um-violet)', fillVar: 'var(--um-violet-f)',
      x: startX, y: startY + roleH + gap + r * (rowH + gap), w: resW, h: rowH, col: 0, row: r + 1,
      aria: `${eaWord('Resource', rn)} ${elName(rn)}`,
    });
    order.push(rid);
  });
  const cells = [];
  const perms = eaEdgeList(model, view, I).filter(e => EA_OBJ(e) && shownSet.has(e.from) && shownSet.has(e.to));
  resources.forEach((rid, r) => {
    subjects.forEach((sid, c) => {
      const matches = perms.filter(e => e.from === sid && e.to === rid);
      const x = startX + resW + gap + c * (colW + gap);
      const y = startY + roleH + gap + r * (rowH + gap);
      const deny = matches.some(e => String(EA_P(e).effect || '').toLowerCase() === 'deny');
      const allow = !deny && matches.length > 0;
      const acts = matches.flatMap(e => {
        const a = EA_P(e).actions;
        return Array.isArray(a) ? a : EA_HAS(a) ? [a] : EA_HAS(e.label) ? [e.label] : [deny ? 'DENY' : 'R'];
      });
      const joined = acts.join(',').toUpperCase();
      let quarters = 0, sym = '—', tok = '--um-dim';
      if (deny) { quarters = -1; sym = '✕'; tok = '--um-rose'; }
      else if (allow) {
        if (/\b(A|ADMIN|ALL|FULL|\*)\b/.test(joined) || acts.length >= 3) { quarters = 4; sym = 'A'; tok = '--um-accent'; }
        else if (/\b(W|WRITE|UPDATE|DELETE)\b/.test(joined) || acts.length === 2) { quarters = 2; sym = 'W'; tok = '--um-amber'; }
        else { quarters = 1; sym = 'R'; tok = '--um-green'; }
      }
      cells.push({ x, y, w: colW, h: rowH, row: r + 1, col: c + 1, subject: sid, resource: rid, deny, allow, quarters, sym, tok, text: acts.join(', ') || '—' });
    });
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const maxX = startX + resW + gap + Math.max(1, subjects.length) * (colW + gap);
  const maxY = startY + roleH + gap + Math.max(1, resources.length) * (rowH + gap);
  const bounds = { x: 0, y: 0, w: r2(maxX + 24), h: r2(maxY + 24) };
  const legend = [
    eaLegItem(eaHarveyBall(14, 8, 6, 4, 'var(--um-accent)'), 'Admin (A)', 'Full administrative access'),
    eaLegItem(eaHarveyBall(14, 8, 6, 2, 'var(--um-amber)'), 'Write (W)', 'Read & write permissions'),
    eaLegItem(eaHarveyBall(14, 8, 6, 1, 'var(--um-green)'), 'Read (R)', 'Read-only access'),
    eaLegItem(eaHarveyBall(14, 8, 6, -1, 'var(--um-rose)'), 'Deny (✕)', 'Explicit deny rule overrides allow'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return eaSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId, bounds, map: false, slots, legend, order, rbac: { cells } }, eaGridVal(model, view));
}

registerDiagramType('ea.rbac-matrix', {
  title: 'RBAC access matrix',
  pack: 'ea',
  untyped: 'Subject',
  untypedLine: null,
  elements: [{ type: 'ea.Subject', label: 'Subject / Role' }, { type: 'ea.Resource', label: 'Resource' }],
  lines: [{ type: 'ea.Permission', label: 'Permission', props: { effect: 'allow', actions: ['read'] } }],
  props: {
    'ea.Subject': [{ key: 'scope', label: 'Scope', kind: 'text' }],
    'ea.Resource': [{ key: 'classification', label: 'Classification', kind: 'text' }],
    'ea.Permission': [{ key: 'effect', label: 'Effect', kind: 'enum', options: ['allow', 'deny'] }, { key: 'actions', label: 'Actions', kind: 'text' }],
  },
  layout: eaRbacGeo,
  draw(g) {
    if (!g.rbac) return { under: '', over: '' };
    const rects = g.rbac.cells.map(c => {
      const col = `var(${c.tok})`;
      const fill = c.deny ? 'var(--um-rose-f)' : c.allow ? `color-mix(in srgb, ${col} 10%, var(--um-panel))` : 'var(--um-panel-2)';
      const stroke = c.deny || c.allow ? col : 'var(--um-border)';
      const bx = c.x + 22, cy = c.y + c.h / 2;
      return `<g class="rbac-cell" data-row="${c.row}" data-col="${c.col}" data-subject="${esc(c.subject)}" data-resource="${esc(c.resource)}">`
        + `<rect x="${r2(c.x)}" y="${r2(c.y)}" width="${r2(c.w)}" height="${r2(c.h)}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`
        + eaHarveyBall(bx, cy, 8, c.quarters, col)
        + `<text x="${r2(bx + 16)}" y="${r2(cy + 4)}" fill="${c.allow || c.deny ? 'var(--um-text)' : 'var(--um-dim)'}" style="font:600 10.5px var(--um-mono, monospace)">${esc(fit(`${c.sym}${c.text !== '—' && c.text !== c.sym ? ' · ' + c.text : ''}`, 10.5, c.w - 44))}</text>`
        + `</g>`;
    }).join('');
    return { under: `<g class="ea-rbac-grid">${rects}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = eaIdx(model), shown = new Set(EA_ARR(view && view.nodeIds));
    EA_ARR(model && model.edges).forEach((e, i) => {
      if (!EA_OBJ(e) || isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const eff = EA_P(e).effect;
      if (eff != null && !['allow', 'deny'].includes(String(eff).toLowerCase())) out.push({ level: 'warning', rule: 'rbac-effect', path: `edges[${i}].props.effect`, ids: [e.id], message: `rbac-effect: permission effect ${jsonText(eff)} is not allow or deny` });
      const fn = I.at.get(e.from), tn = I.at.get(e.to);
      if (fn && fn.type === 'ea.Resource') out.push({ level: 'warning', rule: 'rbac-ends', path: `edges[${i}].from`, ids: [e.id, e.from], message: `rbac-ends: permission "${e.id}" starts from resource "${elName(fn)}" rather than a subject` });
      if (tn && tn.type === 'ea.Subject') out.push({ level: 'warning', rule: 'rbac-ends', path: `edges[${i}].to`, ids: [e.id, e.to], message: `rbac-ends: permission "${e.id}" targets subject "${elName(tn)}" rather than a resource` });
    });
    return out;
  },
  rules: EA_RBAC_RULES,
  word: eaWordHook('Subject'),
  rows: eaRowsHook(['scope', 'classification']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    const perms = eaEdgeList(model, v, I).filter(e => EA_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: an RBAC access matrix of ${eaPlural(ids.length, 'principal/resource')} and ${eaPlural(perms.length, 'permission')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${eaWord('Subject', n)} ${elName(n)}.`; }),
      ...perms.map(e => `${elName(I.at.get(e.from))} ${EA_P(e).effect || 'allow'} [${[].concat(EA_P(e).actions || (EA_HAS(e.label) ? e.label : null) || 'access').join(', ')}] on ${elName(I.at.get(e.to))}.`)].join('\n');
  },
  edits: eaDefaultEdits('ea.Subject', 'ea.Permission'),
  motion: {
    archetype: 'data-morph',
    controls: ['crosshair'],
    enter: (svg, _geo, opts) => eaM_waapiEnter(svg, opts, 0, 0.96),
    interact(svg, _geo, targetId, active) {
      if (!svg) return;
      svg.classList.remove('um-has-crosshair');
      svg.querySelectorAll('.um-rc-hot, .um-cell-hot').forEach(el => el.classList.remove('um-rc-hot', 'um-cell-hot'));
      if (!active || !targetId) return;
      const hit = [...svg.querySelectorAll('[data-id], .rbac-cell')].find(el =>
        el.getAttribute('data-id') === targetId || el.getAttribute('data-subject') === targetId || el.getAttribute('data-resource') === targetId
      );
      if (!hit) return;
      const row = hit.getAttribute('data-row'), col = hit.getAttribute('data-col');
      const isHdr = hit.classList.contains('ea-rbac-hdr');
      svg.classList.add('um-has-crosshair');
      hit.classList.add('um-cell-hot');
      svg.querySelectorAll('[data-row], [data-col], .rbac-cell').forEach(el => {
        const r = el.getAttribute('data-row'), c = el.getAttribute('data-col');
        const sub = el.getAttribute('data-subject'), res = el.getAttribute('data-resource');
        if (isHdr) {
          if (sub === targetId || res === targetId || (col && col !== '0' && c === col) || (row && row !== '0' && r === row)) el.classList.add('um-rc-hot');
        } else if ((row != null && r === row) || (col != null && c === col)) {
          el.classList.add('um-rc-hot');
        }
      });
    },
    scrub(svg, _geo, t) {
      eaM_revealScrub(svg, t, 0.35, '.rbac-cell');
      eaM_revealScrub(svg, t, 0.5, '.node');
    },
  },
});

export { EA_ARCHI_LAYERS, EA_HEAT_TOK, EA_TIME_TOK, EA_DELTA_TOK, EA_COV_TOK };
