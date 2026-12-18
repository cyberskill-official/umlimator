import { registerDiagramType, idTable, kindWord, countOf } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { brLines, PRIMITIVES, drawPackGlyph } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Financial & Corporate Structure Pack (umlimator/fin) ----------
   Registers 2 financial diagram types:
   - fin.entity-tree   Corporate Ownership & Legal Entity Tree
   - fin.fund-flow     Payment Clearing & Fund Flow
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

const FIN_PACK = 'fin';
const FIN_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const FIN_ARR = x => (Array.isArray(x) ? x : []);
const FIN_HAS = x => x != null && String(x).trim() !== '';
const FIN_P = x => (FIN_OBJ(x && x.props) ? x.props : {});
const FIN_CLAMP = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const FIN_PLURAL = (k, w) => countOf(k, w);

const FIN_IDX = model => {
  const at = new Map(), edges = [];
  FIN_ARR(model && model.nodes).forEach(n => { if (FIN_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  FIN_ARR(model && model.edges).forEach(e => { if (FIN_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};

const FIN_EDGE_LIST = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);

const FIN_WORD = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const FIN_LINE_WORD = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));

const FIN_WORD_HOOK = untyped => (model, id) => {
  const n = FIN_IDX(model).at.get(id);
  return n ? FIN_WORD(untyped, n) : null;
};

const FIN_ROWS_HOOK = keys => (model, _view, id) => {
  const n = FIN_IDX(model).at.get(id);
  if (!n) return null;
  const p = FIN_P(n);
  const rows = keys.filter(k => FIN_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : FIN_OBJ(p[k]) ? JSON.stringify(p[k]) : p[k]}`);
  return rows.length ? rows : null;
};

const FIN_TEXT_HOOK = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...FIN_IDX(model).edges];
  const e = edges.find(x => FIN_OBJ(x) && (x.id === id || x._id === id));
  return e && FIN_HAS(e.label) ? String(e.label) : null;
};

const FIN_VIEW = (model, view) => (FIN_OBJ(view) ? view : FIN_ARR(model && model.views).find(v => FIN_OBJ(v) && v.id === view)) || null;

const FIN_FREE_ID = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'el').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'el';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};

const FIN_GRID_VAL = (model, view) => {
  const vg = view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};

const FIN_SNAP = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));

function FIN_SNAP_GEO(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: FIN_SNAP(n.x, g), y: FIN_SNAP(n.y, g), w: Math.max(g, FIN_SNAP(n.w, g)), h: Math.max(g, FIN_SNAP(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = FIN_ARR(geo.families).map(f => ({ ...f, x: FIN_SNAP(f.x, g), y: FIN_SNAP(f.y, g), w: Math.max(g, FIN_SNAP(f.w, g)), h: Math.max(g, FIN_SNAP(f.h, g)) }));
  const edges = FIN_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [FIN_SNAP(x, g), FIN_SNAP(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: FIN_SNAP(e.lbl.x, g), y: FIN_SNAP(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: FIN_SNAP(geo.bounds.x, g), y: FIN_SNAP(geo.bounds.y, g), w: Math.max(g, FIN_SNAP(geo.bounds.w, g)), h: Math.max(g, FIN_SNAP(geo.bounds.h, g)) };
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: FIN_SNAP(n.x + n.w / 2, g), y: FIN_SNAP(n.y + n.h / 2, g) }));
  return { ...geo, nodes, byId, families, edges, bounds, slots };
}

const FIN_LEG = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const FIN_WRAP = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

const FIN_PRIMS = Object.freeze(Object.assign(Object.create(null), {
  chamfer: PRIMITIVES.chamferRect({ ch: 10, corners: 'all' }),
  octagon: PRIMITIVES.bevelOctagon({ ch: 10 }),
  dwall: PRIMITIVES.doubleWall({ side: 5 }),
  doc: PRIMITIVES.foldedDoc({ fold: 12 }),
  actor: PRIMITIVES.actorSilh(),
  stadium: PRIMITIVES.stadium(),
}));
const FIN_PRIM_OF = n => (n && n.prim && Object.hasOwn(FIN_PRIMS, n.prim) ? FIN_PRIMS[n.prim] : null);

const FIN_CARD = { px: 12, lh: 15, sub: 10, slh: 13, padX: 14, padY: 9, minW: 144, maxW: 258 };

function FIN_CARD_PARTS(n) {
  const P0 = FIN_PRIM_OF(n);
  const extraX = (n.prim === 'dwall' ? 10 : n.prim === 'octagon' ? 12 : 0) + (n.glyph ? 14 : 0);
  const padTop = n.prim === 'actor' ? 16 : n.prim === 'dwall' ? 11 : FIN_CARD.padY;
  const padBot = n.prim === 'dwall' ? 11 : FIN_CARD.padY;
  const max = FIN_CARD.maxW - 2 * FIN_CARD.padX - extraX;
  const ls = FIN_WRAP(elName(n), FIN_CARD.px, Math.max(60, max), 2);
  const tag = FIN_HAS(n.tag) ? fit(String(n.tag), FIN_CARD.sub, Math.max(40, max)) : '';
  const sub = FIN_HAS(n.sub) ? fit(String(n.sub), FIN_CARD.sub, Math.max(40, max)) : '';
  const badge = FIN_HAS(n.badge) ? String(n.badge) : '';
  const bw = badge ? Math.ceil(textW(badge, 9) + 12) : 0;
  const tw = Math.max(widest(ls, l => textW(l, FIN_CARD.px)), tag ? textW(tag, FIN_CARD.sub) + (bw ? bw + 6 : 0) : bw, sub ? textW(sub, FIN_CARD.sub) : 0);
  const w = Math.ceil(Math.min(FIN_CARD.maxW + extraX, Math.max(FIN_CARD.minW, tw + 2 * FIN_CARD.padX + extraX)));
  const h = Math.ceil(padTop + padBot + (tag || badge ? FIN_CARD.slh + 2 : 0) + ls.length * FIN_CARD.lh + (sub ? FIN_CARD.slh + 2 : 0));
  return { ls, tag, sub, badge, bw, w, h, padTop, padBot, P0 };
}

function FIN_CARD_OUT(n, d = 0) {
  const P0 = FIN_PRIM_OF(n);
  return P0 ? P0.out(n, d) : boxOut(7)(n, d);
}

SHAPE['fin-card'] = {
  size: n => { const p = FIN_CARD_PARTS(n); return { w: p.w, h: p.h }; },
  out: (n, d = 0) => FIN_CARD_OUT(n, d),
  face: n => { const P0 = FIN_PRIM_OF(n); return P0 ? P0.face(n) : [n.y, n.y + n.h]; },
  inset: (n, s, t) => { const P0 = FIN_PRIM_OF(n); return P0 ? P0.inset(n, s, t) : SHAPE.box.inset(n, s, t); },
  draw(n) {
    const P = FIN_CARD_PARTS(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-border-2)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const dash = n.dashed ? ' stroke-dasharray="5 3"' : '';
    const out = FIN_CARD_OUT(n, 0);
    const leftPad = FIN_CARD.padX + (n.prim === 'dwall' ? 5 : 0);
    const rightPad = FIN_CARD.padX + (n.prim === 'dwall' ? 5 : 0);
    const max = Math.max(40, w - leftPad - rightPad);
    let ty = y + P.padTop;
    const parts = [`<path d="${out}" class="n-mask"/>`];
    parts.push(`<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${dash}/>`);
    if (P.P0 && P.P0.det) parts.push(P.P0.det(n, stroke, fill));
    if (!P.P0?.det) {
      parts.push(`<rect x="${r2(x + 2)}" y="${r2(y + 6)}" width="3" height="${r2(Math.max(8, h - 12))}" rx="1.5" fill="${accent}" class="n-accent"/>`);
    }
    if (n.glyph) {
      const gx = x + w - rightPad + 2 - (P.bw ? 0 : 2);
      const gy = y + (n.prim === 'actor' ? 14 : 7);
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
      ty += FIN_CARD.slh + 2;
    }
    P.ls.forEach((l, i) => {
      parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 11.5)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${FIN_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, FIN_CARD.px, max - (!P.tag && !P.badge && n.glyph ? 14 : 0)))}</text>`);
      ty += FIN_CARD.lh;
    });
    if (P.sub) parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 10.5)}" class="c-sub" fill="var(--um-muted)" style="font:400 ${FIN_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, FIN_CARD.sub, max))}</text>`);
    return `<g class="node fin-card" data-id="${esc(n.id)}" data-shape="fin-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['fin-card'].ports = (n, side, k = 1) => portsOn(SHAPE['fin-card'], n, side, k);

SHAPE['fin-group'] = {
  titleLh: 16,
  frame: f => {
    const stroke = f.strokeVar || 'var(--um-border-2)';
    const fill = f.fillVar || 'none';
    const rect = `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="9" fill="${fill}" fill-opacity="${f.fillVar ? '0.35' : '0'}" stroke="${stroke}" stroke-dasharray="${f.dashed ? '6 4' : 'none'}"/>`;
    const accent = `<path d="M${r2(f.x + 12)} ${r2(f.y + 1.5)}H${r2(f.x + Math.min(f.w - 12, 84))}" class="n-det n-accent" stroke="${stroke}" stroke-width="2.4"/>`;
    const glyphSvg = f.glyph ? drawPackGlyph(f.glyph, f.x + f.w - 22, f.y + 7, 13, { color: f.strokeVar || 'var(--um-muted)' }) : '';
    return rect + accent + glyphSvg
      + brLines(labelOr(f.title, elName(f))).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11.5, Math.max(24, f.w - 38)))}</text>`).join('');
  },
};

function FIN_BUILD_BOXES(model, view, boxTypes) {
  const I = FIN_IDX(model), shown = [...new Set(FIN_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), boxes = [], open = new Set(), children = new Map();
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
      shape: 'fin-group',
      dashed: true,
      strokeVar: 'var(--um-accent)',
      fillVar: 'color-mix(in srgb, var(--um-accent) 6%, var(--um-panel))',
      aria: `${kindWord(n.type)} ${elName(n)}`,
    });
  });
  return { I, shown, boxes, open };
}

function FIN_MAKE_EDITS(defaultNodeType, defaultLineType) {
  return {
    add(model, view, entry, label, at) {
      const V = FIN_VIEW(model, view);
      if (!V) return null;
      const type = entry && entry.type ? entry.type : defaultNodeType;
      const id = FIN_FREE_ID(model, type.split('.').pop());
      const sel = FIN_ARR(at && at.sel).find(Boolean);
      const I = FIN_IDX(model);
      const parent = sel && I.at.has(sel) ? sel : undefined;
      return [{
        op: 'add',
        element: {
          id,
          type,
          ...(FIN_HAS(label) ? { label } : { label: kindWord(type) }),
          ...(FIN_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}),
          ...(parent ? { parent } : {}),
        },
        view: V.id,
      }];
    },
    connect(model, view, from, to, _at, line) {
      const V = FIN_VIEW(model, view);
      if (!V || from === to) return null;
      const I = FIN_IDX(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must be elements of the model' };
      const type = (line && line.type) || defaultLineType;
      const id = FIN_FREE_ID(model, `${from}-${to}`);
      return [{ op: 'add', element: { id, type, from, to, ...(line && line.label ? { label: line.label } : {}) }, view: V.id }];
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    remove(model, view, ids, fromModel) {
      const V = FIN_VIEW(model, view);
      const raw = FIN_ARR(ids).filter(Boolean);
      if (!V || !raw.length) return null;
      if (fromModel) return raw.map(id => ({ op: 'delete', id }));
      const edgeIds = Array.isArray(V.edges) ? null : new Set(FIN_ARR(model && model.edges).map(e => e && e.id));
      const list = edgeIds ? raw.filter(id => !edgeIds.has(id)) : raw;
      return list.length ? list.map(id => ({ op: 'hide', id, view: V.id })) : null;
    },
    moveTo(model, view, id, at) {
      const V = FIN_VIEW(model, view);
      if (!V || !FIN_OBJ(at)) return null;
      const cur = V.layout && Object.hasOwn(V.layout, id) && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0];
      const next = Array.isArray(at.by)
        ? [cur[0] + at.by[0], cur[1] + at.by[1]]
        : Number.isFinite(at.col) ? [at.col, cur[1]] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

const FIN_M_STY = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };

function FIN_M_ALONG(pts, dist) {
  let rem = Math.max(0, dist);
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], seg = Math.hypot(bx - ax, by - ay);
    if (seg >= rem && seg > 0) { const f = rem / seg; return [ax + (bx - ax) * f, ay + (by - ay) * f]; }
    rem -= seg;
  }
  return pts[pts.length - 1] || [0, 0];
}

function FIN_M_CLEAN_REST(svg) {
  if (!svg) return;
  svg.querySelectorAll('.um-wave, .um-trace-hot, .um-attack-edge').forEach(el => {
    el.classList.remove('um-wave', 'um-trace-hot', 'um-attack-edge');
  });
  svg.querySelectorAll('.fin-flow-packets, .um-playhead-layer').forEach(el => { if (el.parentNode) el.parentNode.removeChild(el); });
  svg.querySelectorAll('.node, .edge-g, .family').forEach(el => {
    FIN_M_STY(el, 'opacity', '1');
    FIN_M_STY(el, 'transform', '');
  });
}

function FIN_M_ENTER(svg, opts, dy = 5, scaleFrom = 1) {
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

function FIN_M_INTERACT(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id], .edge-g, .family').forEach(el => {
      el.classList.remove('um-wave');
      FIN_M_STY(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    FIN_M_STY(el, 'opacity', nbrs.has(id) ? '1' : '0.34');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    FIN_M_STY(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.24');
  });
}

/* ============================================================================
   1. fin.entity-tree — Corporate Ownership & Legal Entity Tree
   ============================================================================ */
const FIN_ENTITY_SPEC = Object.freeze(Object.assign(Object.create(null), {
  'fin.HoldCo': { prim: 'chamfer', glyph: 'capability', tok: '--um-violet', tag: 'HOLDCO' },
  'fin.OpCo': { prim: 'octagon', glyph: 'component', tok: '--um-cyan', tag: 'OPCO' },
  'fin.Subsidiary': { prim: 'octagon', glyph: 'component', tok: '--um-green', tag: 'SUBSIDIARY' },
  'fin.SPV': { prim: 'dwall', glyph: 'lock', tok: '--um-amber', tag: 'SPV' },
  'fin.Trust': { prim: 'dwall', glyph: 'shield', tok: '--um-amber', tag: 'TRUST' },
  'fin.Branch': { prim: 'doc', glyph: 'pin', tok: '--um-slate', tag: 'BRANCH' },
}));
const FIN_ENTITY_RULES = {
  'entity-ownership-pct': 'ownership percentage on fin.Owns edges must be between 0 and 100, and total equity into an entity should not exceed 100%',
  'entity-cycle': 'corporate ownership tree must be acyclic',
};

function FIN_ENTITY_GEO({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = FIN_BUILD_BOXES(model, view, new Set(['fin.Jurisdiction']));
  const shownSet = new Set(shown), P = id => (FIN_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const incomingPct = new Map();
  const rawEdges = FIN_EDGE_LIST(model, view, I)
    .filter(e => FIN_OBJ(e) && typeof e.id === 'string' && (shownSet.has(e.from) || boxes.some(b => b.id === e.from)) && (shownSet.has(e.to) || boxes.some(b => b.id === e.to)) && e.from !== e.to);
  rawEdges.forEach(e => {
    const pct = FIN_P(e).pct ?? FIN_P(e).equity;
    if (typeof pct === 'number' && Number.isFinite(pct) && !incomingPct.has(e.to)) incomingPct.set(e.to, `${pct}%`);
  });
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = FIN_P(n), w = FIN_WORD('Legal Entity', n);
    const meta = Object.hasOwn(FIN_ENTITY_SPEC, n.type) ? FIN_ENTITY_SPEC[n.type] : FIN_ENTITY_SPEC['fin.Subsidiary'];
    const badge = FIN_HAS(p.equity) ? `${p.equity}%` : incomingPct.get(id) || (FIN_HAS(p.jurisdiction) ? String(p.jurisdiction).toUpperCase() : '');
    const sub = [p.jurisdiction, p.entityForm, p.taxId].filter(FIN_HAS).join(' · ');
    const d = {
      id, label: elName(n), type: n.type || 'fin.Subsidiary', k: 'backend',
      shape: 'fin-card', prim: meta.prim, glyph: meta.glyph,
      tag: meta.tag, badge, sub,
      strokeVar: `var(${meta.tok})`, accentVar: `var(${meta.tok})`, fillVar: `color-mix(in srgb, var(${meta.tok}) 11%, var(--um-panel))`,
      aria: `${w} ${elName(n)}${badge ? ` (${badge})` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['fin-card'].size(d) };
  });
  const edges = rawEdges.map(e => {
    const ep = FIN_P(e), lw = FIN_LINE_WORD('Owns', e);
    const pct = ep.pct ?? ep.equity;
    const lbl = FIN_HAS(e.label) ? String(e.label) : typeof pct === 'number' ? `${pct}% equity` : undefined;
    const isCtrl = e.type === 'fin.Controls' || e.type === 'fin.Fiduciary';
    return {
      id: e.id, _id: e.id, type: e.type || 'fin.Owns', from: e.from, to: e.to,
      label: lbl,
      end: { from: isCtrl ? 'none' : 'filled-diamond', to: 'arrow', ...(isCtrl ? { dashed: true } : {}) },
      cut: 240,
      aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({
    nodes, edges, ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'right' ? 'right' : 'down',
    gap: 54, rgap: 56, labelGaps: true, repair: false, reroute: false,
  }, memo);
  const legend = [
    FIN_LEG('<path d="M4 2H24L26 5V13L24 14H4L2 13V5Z" fill="color-mix(in srgb, var(--um-violet) 16%, var(--um-panel))" stroke="var(--um-violet)" stroke-width="1.3"/>', 'HoldCo', 'Parent holding company'),
    FIN_LEG('<path d="M5 2H23L26 5V11L23 14H5L2 11V5Z" fill="color-mix(in srgb, var(--um-cyan) 16%, var(--um-panel))" stroke="var(--um-cyan)" stroke-width="1.3"/>', 'OpCo / Sub', 'Operating company or subsidiary'),
    FIN_LEG('<rect x="2" y="2" width="24" height="12" rx="3" fill="color-mix(in srgb, var(--um-amber) 14%, var(--um-panel))" stroke="var(--um-amber)" stroke-width="1.3"/><rect x="5" y="5" width="18" height="6" rx="1.5" fill="none" stroke="var(--um-amber)" stroke-width="1"/>', 'SPV / Trust', 'Ring-fenced vehicle or trust'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return FIN_SNAP_GEO({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, FIN_GRID_VAL(model, view));
}

const FIN_ENTITY_TREE = registerDiagramType('fin.entity-tree', {
  title: 'corporate ownership & legal entity tree',
  pack: FIN_PACK,
  untyped: 'Legal Entity',
  untypedLine: 'Owns',
  elements: [...Object.keys(FIN_ENTITY_SPEC), 'fin.Jurisdiction'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'fin.Owns', label: 'Owns' }, { type: 'fin.Controls', label: 'Controls' }, { type: 'fin.Fiduciary', label: 'Fiduciary' }],
  props: {
    ...Object.fromEntries(Object.keys(FIN_ENTITY_SPEC).map(t => [t, [{ key: 'jurisdiction', label: 'Jurisdiction', kind: 'text' }, { key: 'equity', label: 'Equity %', kind: 'number' }, { key: 'entityForm', label: 'Entity Form', kind: 'text' }]])),
    'fin.Jurisdiction': [],
    'fin.Owns': [{ key: 'pct', label: 'Ownership %', kind: 'number' }, { key: 'votingPct', label: 'Voting %', kind: 'number' }],
  },
  boxes: (model, view) => FIN_BUILD_BOXES(model, view, new Set(['fin.Jurisdiction'])).boxes,
  layout: FIN_ENTITY_GEO,
  validate(model, view) {
    const out = [], I = FIN_IDX(model), shown = new Set(FIN_ARR(view && view.nodeIds));
    const totalPct = new Map(), adj = new Map();
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const pct = FIN_P(e).pct ?? FIN_P(e).equity;
      if (pct != null) {
        if (!(typeof pct === 'number' && Number.isFinite(pct) && pct >= 0 && pct <= 100)) {
          out.push({ level: 'error', rule: 'entity-ownership-pct', path: `edges[${i}].props.pct`, ids: [e.id], message: `entity-ownership-pct: ownership ${jsonText(pct)}% must be in 0..100` });
        } else {
          totalPct.set(e.to, (totalPct.get(e.to) || 0) + pct);
        }
      }
      if (!adj.has(e.from)) adj.set(e.from, []);
      adj.get(e.from).push(e);
    });
    totalPct.forEach((sum, id) => {
      if (sum > 100.001) out.push({ level: 'error', rule: 'entity-ownership-pct', path: 'edges', ids: [id], message: `entity-ownership-pct: total ownership into "${elName(I.at.get(id) || { id })}" (${sum}%) exceeds 100%` });
    });
    const st = new Map();
    for (const id of shown) {
      if (st.has(id)) continue;
      const stack = [[id, 0]];
      st.set(id, 1);
      while (stack.length) {
        const top = stack[stack.length - 1], list = adj.get(top[0]) || [];
        if (top[1] >= list.length) { st.set(top[0], 2); stack.pop(); continue; }
        const e = list[top[1]++];
        if (st.get(e.to) === 1) out.push({ level: 'error', rule: 'entity-cycle', path: (k => (k < 0 ? 'edges' : `edges[${k}]`))((Array.isArray(model && model.edges) ? model.edges : []).indexOf(e)), ids: [e.id], message: `entity-cycle: circular ownership at "${e.to}"` });
        else if (!st.has(e.to)) { st.set(e.to, 1); stack.push([e.to, 0]); }
      }
    }
    return out;
  },
  rules: FIN_ENTITY_RULES,
  word: FIN_WORD_HOOK('Legal Entity'),
  rows: FIN_ROWS_HOOK(['jurisdiction', 'equity', 'entityForm']),
  text: FIN_TEXT_HOOK(),
  describe(model, viewId) {
    const v = FIN_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = FIN_IDX(model), ids = FIN_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = FIN_EDGE_LIST(model, v, I).filter(e => FIN_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: a corporate entity tree of ${FIN_PLURAL(ids.length, 'entity')} and ${FIN_PLURAL(es.length, 'holding')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${FIN_WORD('Legal Entity', n)} ${elName(n)}.`; }),
      ...es.map(e => `${FIN_LINE_WORD('Owns', e)} from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}${FIN_HAS(e.label) ? ': ' + e.label : ''}.`)].join('\n');
  },
  edits: FIN_MAKE_EDITS('fin.Subsidiary', 'fin.Owns'),
  motion: {
    archetype: 'hierarchy-unfold',
    controls: [],
    enter: (svg, _geo, opts) => FIN_M_ENTER(svg, opts, 0, 0.96),
    interact: FIN_M_INTERACT,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = FIN_CLAMP(Number(t) || 0, 0, 1);
      if (u >= 0.999) { FIN_M_CLEAN_REST(svg); return; }
      const nodes = [...svg.querySelectorAll('.node')];
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, idx) => FIN_M_STY(el, 'opacity', idx < cut ? '1' : '0.28'));
      const edges = [...svg.querySelectorAll('.edge-g')];
      const eCut = Math.max(1, Math.ceil(u * Math.max(1, edges.length)));
      edges.forEach((el, idx) => FIN_M_STY(el, 'opacity', idx < eCut ? '1' : '0.22'));
    },
    story(model, viewId) {
      const v = FIN_VIEW(model, viewId);
      if (!v) return null;
      const I = FIN_IDX(model), ids = FIN_ARR(v.nodeIds).filter(id => I.at.has(id));
      const steps = ids.map((id, idx) => ({
        view: viewId, select: id, highlight: [id],
        caption: `${idx + 1}. ${FIN_WORD('Legal Entity', I.at.get(id))}: ${elName(I.at.get(id))}.`, duration: 2900,
      }));
      return steps.length ? { id: `entity-tree-${viewId}`, title: `${labelOr(v.title, viewId)}: ownership chain`, steps } : null;
    },
  },
});

/* ============================================================================
   2. fin.fund-flow — Payment Clearing & Fund Flow
   ============================================================================ */
const FIN_FUND_SPEC = Object.freeze(Object.assign(Object.create(null), {
  'fin.Payer': { prim: 'actor', glyph: 'actor', tok: '--um-slate', tag: 'PAYER' },
  'fin.Merchant': { prim: 'actor', glyph: 'stakeholder', tok: '--um-green', tag: 'MERCHANT' },
  'fin.PSP': { prim: 'stadium', glyph: 'service', tok: '--um-cyan', tag: 'PSP / GATEWAY' },
  'fin.Escrow': { prim: 'dwall', glyph: 'lock', tok: '--um-amber', tag: 'ESCROW' },
  'fin.Ledger': { prim: 'dwall', glyph: 'gold', tok: '--um-violet', tag: 'LEDGER' },
  'fin.ClearingHouse': { prim: 'chamfer', glyph: 'gate', tok: '--um-orange', tag: 'CLEARING' },
  'fin.Bank': { prim: 'chamfer', glyph: 'capability', tok: '--um-cyan', tag: 'SETTLEMENT BANK' },
}));
const FIN_FUND_RULES = {
  'fund-amount': 'payment amount and fee must be non-negative finite numbers',
  'fund-currency': 'currency code should be a 3-letter ISO-4217 code (e.g. USD, EUR)',
};

function FIN_FUND_GEO({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = FIN_BUILD_BOXES(model, view, new Set(['fin.Rail']));
  const shownSet = new Set(shown), P = id => (FIN_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = FIN_P(n), w = FIN_WORD('Participant', n);
    const meta = Object.hasOwn(FIN_FUND_SPEC, n.type) ? FIN_FUND_SPEC[n.type] : FIN_FUND_SPEC['fin.PSP'];
    const badge = FIN_HAS(p.rail) ? String(p.rail).toUpperCase() : FIN_HAS(p.currency) ? String(p.currency).toUpperCase() : '';
    const sub = [p.account, p.settlement, p.country].filter(FIN_HAS).join(' · ');
    const d = {
      id, label: elName(n), type: n.type || 'fin.PSP', k: n.type === 'fin.Ledger' || n.type === 'fin.Escrow' ? 'database' : 'backend',
      shape: 'fin-card', prim: meta.prim, glyph: meta.glyph,
      tag: meta.tag, badge, sub,
      strokeVar: `var(${meta.tok})`, accentVar: `var(${meta.tok})`, fillVar: `color-mix(in srgb, var(${meta.tok}) 11%, var(--um-panel))`,
      aria: `${w} ${elName(n)}${badge ? ` (${badge})` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['fin-card'].size(d) };
  });
  const boxIds = new Set(boxes.map(b => b.id));
  const edges = FIN_EDGE_LIST(model, view, I)
    .filter(e => FIN_OBJ(e) && typeof e.id === 'string' && (shownSet.has(e.from) || boxIds.has(e.from)) && (shownSet.has(e.to) || boxIds.has(e.to)) && e.from !== e.to)
    .map(e => {
      const ep = FIN_P(e), lw = FIN_LINE_WORD('Payment', e);
      const amt = typeof ep.amount === 'number' ? `${ep.currency ? ep.currency + ' ' : ''}${ep.amount}` : '';
      const fee = FIN_HAS(ep.fee) ? `fee ${ep.fee}` : '';
      const autoLbl = [amt, fee].filter(Boolean).join(' · ');
      const lbl = FIN_HAS(e.label) ? String(e.label) : autoLbl || undefined;
      const isFee = e.type === 'fin.FeeSplit' || e.type === 'fin.Reconcile';
      return {
        id: e.id, _id: e.id, type: e.type || 'fin.Payment', from: e.from, to: e.to,
        label: lbl,
        style: isFee ? 'dashed' : undefined,
        end: { from: 'none', to: 'arrow', ...(isFee ? { dashed: true } : {}) },
        cut: 240,
        aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({
    nodes, edges, ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 54, rgap: 56, labelGaps: true, repair: false, reroute: false,
  }, memo);
  const legend = [
    FIN_LEG('<rect x="2" y="3" width="24" height="10" rx="5" fill="color-mix(in srgb, var(--um-cyan) 16%, var(--um-panel))" stroke="var(--um-cyan)" stroke-width="1.3"/>', 'PSP / Gateway', 'Authorization & routing'),
    FIN_LEG('<rect x="2" y="2" width="24" height="12" rx="3" fill="color-mix(in srgb, var(--um-amber) 14%, var(--um-panel))" stroke="var(--um-amber)" stroke-width="1.3"/><rect x="5" y="5" width="18" height="6" rx="1.5" fill="none" stroke="var(--um-amber)" stroke-width="1"/>', 'Escrow / Ledger', 'Double-entry custody & hold'),
    FIN_LEG('<path d="M4 2H24L26 5V13L24 14H4L2 13V5Z" fill="color-mix(in srgb, var(--um-orange) 16%, var(--um-panel))" stroke="var(--um-orange)" stroke-width="1.3"/>', 'Clearing House', 'Net settlement rail (ACH/FedNow/SEPA)'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return FIN_SNAP_GEO({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, FIN_GRID_VAL(model, view));
}

const FIN_FUND_FLOW = registerDiagramType('fin.fund-flow', {
  title: 'payment clearing & fund flow',
  pack: FIN_PACK,
  untyped: 'Participant',
  untypedLine: 'Payment',
  elements: [...Object.keys(FIN_FUND_SPEC), 'fin.Rail'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'fin.Payment', label: 'Payment' }, { type: 'fin.Settlement', label: 'Settlement' }, { type: 'fin.FeeSplit', label: 'Fee Split' }, { type: 'fin.Reconcile', label: 'Reconcile' }],
  props: {
    ...Object.fromEntries(Object.keys(FIN_FUND_SPEC).map(t => [t, [{ key: 'rail', label: 'Rail', kind: 'text' }, { key: 'currency', label: 'Currency', kind: 'text' }, { key: 'settlement', label: 'Settlement', kind: 'text' }]])),
    'fin.Rail': [],
    'fin.Payment': [{ key: 'amount', label: 'Amount', kind: 'number' }, { key: 'currency', label: 'Currency', kind: 'text' }, { key: 'fee', label: 'Fee', kind: 'text' }],
  },
  boxes: (model, view) => FIN_BUILD_BOXES(model, view, new Set(['fin.Rail'])).boxes,
  layout: FIN_FUND_GEO,
  validate(model, view) {
    const out = [], shown = new Set(FIN_ARR(view && view.nodeIds));
    FIN_ARR(model && model.edges).forEach((e, i) => {
      if (!FIN_OBJ(e) || isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const p = FIN_P(e);
      if (p.amount != null && !(typeof p.amount === 'number' && Number.isFinite(p.amount) && p.amount >= 0)) {
        out.push({ level: 'error', rule: 'fund-amount', path: `edges[${i}].props.amount`, ids: [e.id], message: `fund-amount: amount ${jsonText(p.amount)} must be >= 0` });
      }
      if (p.currency != null && !/^[A-Z]{3}$/.test(String(p.currency))) {
        out.push({ level: 'warning', rule: 'fund-currency', path: `edges[${i}].props.currency`, ids: [e.id], message: `fund-currency: currency ${jsonText(p.currency)} should be a 3-letter ISO code` });
      }
    });
    return out;
  },
  rules: FIN_FUND_RULES,
  word: FIN_WORD_HOOK('Participant'),
  rows: FIN_ROWS_HOOK(['rail', 'currency', 'settlement']),
  text: FIN_TEXT_HOOK(),
  describe(model, viewId) {
    const v = FIN_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = FIN_IDX(model), ids = FIN_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = FIN_EDGE_LIST(model, v, I).filter(e => FIN_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: a payment clearing fund flow of ${FIN_PLURAL(ids.length, 'participant')} and ${FIN_PLURAL(es.length, 'transfer')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${FIN_WORD('Participant', n)} ${elName(n)}.`; }),
      ...es.map(e => `${FIN_LINE_WORD('Payment', e)} from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}${FIN_HAS(e.label) ? ': ' + e.label : ''}.`)].join('\n');
  },
  edits: FIN_MAKE_EDITS('fin.PSP', 'fin.Payment'),
  motion: {
    archetype: 'packet-flow',
    controls: ['trace'],
    enter: (svg, _geo, opts) => FIN_M_ENTER(svg, opts, 5, 1),
    interact: FIN_M_INTERACT,
    simulate(svg, _geo, state) {
      if (!svg) return;
      const active = Boolean(state && state.active);
      svg.querySelectorAll('.edge-g, .node').forEach(el => el.classList.toggle('um-trace-hot', active));
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = FIN_CLAMP(Number(t) || 0, 0, 1);
      if (u >= 0.999) { FIN_M_CLEAN_REST(svg); return; }
      const nodes = [...svg.querySelectorAll('.node')];
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, idx) => FIN_M_STY(el, 'opacity', idx < cut ? '1' : '0.32'));
      const edges = (geo && geo.edges) || [];
      if (svg.ownerDocument && typeof svg.ownerDocument.createElementNS === 'function' && edges.length) {
        const ns = 'http://www.w3.org/2000/svg';
        let layer = svg.querySelector('.fin-flow-packets');
        if (!layer) {
          layer = svg.ownerDocument.createElementNS(ns, 'g');
          layer.setAttribute('class', 'um-trip fin-flow-packets');
          layer.setAttribute('aria-hidden', 'true');
          svg.appendChild(layer);
        }
        const usable = edges.filter(e => Array.isArray(e.pts) && e.pts.length >= 2).slice(0, 14);
        while (layer.children.length < usable.length) {
          const c = svg.ownerDocument.createElementNS(ns, 'circle');
          c.setAttribute('r', '3.2');
          c.setAttribute('fill', 'var(--um-green)');
          layer.appendChild(c);
        }
        while (layer.children.length > usable.length && layer.lastChild) layer.removeChild(layer.lastChild);
        usable.forEach((ge, idx) => {
          const dot = layer.children[idx];
          let total = 0;
          for (let i = 1; i < ge.pts.length; i++) total += Math.hypot(ge.pts[i][0] - ge.pts[i - 1][0], ge.pts[i][1] - ge.pts[i - 1][1]);
          const phase = (u * 1.5 + (idx % 4) * 0.2) % 1;
          const [px, py] = FIN_M_ALONG(ge.pts, total * phase);
          dot.setAttribute('cx', String(r2(px)));
          dot.setAttribute('cy', String(r2(py)));
        });
      }
    },
    story(model, viewId) {
      const v = FIN_VIEW(model, viewId);
      if (!v) return null;
      const I = FIN_IDX(model), ids = FIN_ARR(v.nodeIds).filter(id => I.at.has(id));
      const steps = ids.map((id, idx) => ({
        view: viewId, select: id, highlight: [id],
        caption: `${idx + 1}. ${FIN_WORD('Participant', I.at.get(id))}: ${elName(I.at.get(id))}.`, duration: 2900,
      }));
      return steps.length ? { id: `fund-flow-${viewId}`, title: `${labelOr(v.title, viewId)}: payment clearing path`, steps } : null;
    },
  },
});

export { FIN_PACK, FIN_ENTITY_TREE, FIN_FUND_FLOW };
