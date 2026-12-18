import { registerDiagramType, idTable, kindWord, countOf } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { brLines, PRIMITIVES, drawPackGlyph, maxOf, safePin } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- AI & ML Systems Pack (umlimator/ai) ----------
   Registers 6 AI diagram types:
   - ai.agent-graph     Multi-Agent Orchestration Graph
   - ai.rag-pipeline    RAG & Vector Retrieval Pipeline
   - ai.nn-arch         Neural Network / Transformer Architecture
   - ai.mlops           MLOps Training & Deployment Pipeline
   - ai.context-budget  Context Window & Token Budget
   - ai.eval-chart      LLM Evaluation Benchmark Matrix
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

const AI_PACK = 'ai';
const AI_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const AI_ARR = x => (Array.isArray(x) ? x : []);
const AI_HAS = x => x != null && String(x).trim() !== '';
const AI_P = x => (AI_OBJ(x && x.props) ? x.props : {});
const AI_NUM = (x, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const AI_CLAMP = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const AI_PLURAL = (k, w) => countOf(k, w);

const AI_PALETTE = [
  'var(--um-chart-1, var(--um-cyan))',
  'var(--um-chart-2, var(--um-green))',
  'var(--um-chart-3, var(--um-violet))',
  'var(--um-chart-4, var(--um-amber))',
  'var(--um-chart-5, var(--um-rose))',
  'var(--um-chart-6, var(--um-orange))',
  'var(--um-chart-7, var(--um-fuchsia))',
  'var(--um-chart-8, var(--um-slate))',
];
const AI_COLOR = i => AI_PALETTE[((i % AI_PALETTE.length) + AI_PALETTE.length) % AI_PALETTE.length];

const AI_IDX = model => {
  const at = new Map(), edges = [];
  AI_ARR(model && model.nodes).forEach(n => { if (AI_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  AI_ARR(model && model.edges).forEach(e => { if (AI_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};

const AI_EDGE_LIST = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);

const AI_WORD = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const AI_LINE_WORD = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));

const AI_WORD_HOOK = untyped => (model, id) => {
  const n = AI_IDX(model).at.get(id);
  return n ? AI_WORD(untyped, n) : null;
};

const AI_ROWS_HOOK = keys => (model, _view, id) => {
  const n = AI_IDX(model).at.get(id);
  if (!n) return null;
  const p = AI_P(n);
  const rows = keys.filter(k => AI_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : AI_OBJ(p[k]) ? JSON.stringify(p[k]) : p[k]}`);
  return rows.length ? rows : null;
};

const AI_TEXT_HOOK = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...AI_IDX(model).edges];
  const e = edges.find(x => AI_OBJ(x) && (x.id === id || x._id === id));
  return e && AI_HAS(e.label) ? String(e.label) : null;
};

const AI_VIEW = (model, view) => (AI_OBJ(view) ? view : AI_ARR(model && model.views).find(v => AI_OBJ(v) && v.id === view)) || null;

const AI_FREE_ID = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'el').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'el';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};

const AI_GRID_VAL = (model, view) => {
  const vg = view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};

const AI_SNAP = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));

function AI_SNAP_GEO(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: AI_SNAP(n.x, g), y: AI_SNAP(n.y, g), w: Math.max(g, AI_SNAP(n.w, g)), h: Math.max(g, AI_SNAP(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = AI_ARR(geo.families).map(f => ({ ...f, x: AI_SNAP(f.x, g), y: AI_SNAP(f.y, g), w: Math.max(g, AI_SNAP(f.w, g)), h: Math.max(g, AI_SNAP(f.h, g)) }));
  const edges = AI_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [AI_SNAP(x, g), AI_SNAP(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: AI_SNAP(e.lbl.x, g), y: AI_SNAP(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: AI_SNAP(geo.bounds.x, g), y: AI_SNAP(geo.bounds.y, g), w: Math.max(g, AI_SNAP(geo.bounds.w, g)), h: Math.max(g, AI_SNAP(geo.bounds.h, g)) };
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: AI_SNAP(n.x + n.w / 2, g), y: AI_SNAP(n.y + n.h / 2, g) }));
  return { ...geo, nodes, byId, families, edges, bounds, slots };
}

const AI_LEG = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const AI_WRAP = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

const AI_ORD = (shown, pos) => {
  const idx = new Map(shown.map((id, i) => [id, i]));
  return (a, b) => {
    const pa = AI_OBJ(pos) && Object.hasOwn(pos, a) && Array.isArray(pos[a]) ? pos[a] : null;
    const pb = AI_OBJ(pos) && Object.hasOwn(pos, b) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[0] - pb[0]) || (pa[1] - pb[1]) || ((idx.get(a) ?? 0) - (idx.get(b) ?? 0));
    return (idx.get(a) ?? 0) - (idx.get(b) ?? 0);
  };
};

/* ---- Shared Primitives & 3-Tier Domain Shapes ---- */
const AI_PRIMS = Object.freeze(Object.assign(Object.create(null), {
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
  dwall: PRIMITIVES.doubleWall({ side: 5 }),
  wavy: PRIMITIVES.wavyBoundary({ amp: 3 }),
  diamond: PRIMITIVES.diamond({ ch: 4 }),
  openStore: PRIMITIVES.openStore(),
}));
const AI_PRIM_OF = n => (n && n.prim && Object.hasOwn(AI_PRIMS, n.prim) ? AI_PRIMS[n.prim] : null);

const AI_CARD = { px: 12, lh: 15, sub: 10, slh: 13, padX: 14, padY: 9, minW: 142, maxW: 258 };

function AI_CARD_PARTS(n) {
  const P0 = AI_PRIM_OF(n);
  const extraX = (n.prim === 'chevron' || n.prim === 'hex' ? 20 : n.prim === 'cube' ? 12 : n.prim === 'dwall' ? 8 : n.prim === 'diamond' ? 24 : 0) + (n.glyph ? 14 : 0);
  const padTop = n.prim === 'win' ? 18 : n.prim === 'cylinder' ? 13 : n.prim === 'cube' ? 12 : n.prim === 'dwall' ? 11 : AI_CARD.padY;
  const padBot = n.prim === 'cylinder' ? 12 : n.prim === 'shield' ? 14 : AI_CARD.padY;
  const max = AI_CARD.maxW - 2 * AI_CARD.padX - extraX;
  const ls = AI_WRAP(elName(n), AI_CARD.px, Math.max(60, max), 2);
  const tag = AI_HAS(n.tag) ? fit(String(n.tag), AI_CARD.sub, Math.max(40, max)) : '';
  const sub = AI_HAS(n.sub) ? fit(String(n.sub), AI_CARD.sub, Math.max(40, max)) : '';
  const badge = AI_HAS(n.badge) ? String(n.badge) : '';
  const bw = badge ? Math.ceil(textW(badge, 9) + 12) : 0;
  const tw = Math.max(widest(ls, l => textW(l, AI_CARD.px)), tag ? textW(tag, AI_CARD.sub) + (bw ? bw + 6 : 0) : bw, sub ? textW(sub, AI_CARD.sub) : 0);
  const w = Math.ceil(Math.min(AI_CARD.maxW + extraX, Math.max(AI_CARD.minW, tw + 2 * AI_CARD.padX + extraX)));
  const h = Math.ceil(padTop + padBot + (tag || badge ? AI_CARD.slh + 2 : 0) + ls.length * AI_CARD.lh + (sub ? AI_CARD.slh + 2 : 0));
  return { ls, tag, sub, badge, bw, w, h, padTop, padBot, P0 };
}

function AI_CARD_OUT(n, d = 0) {
  const P0 = AI_PRIM_OF(n);
  return P0 ? P0.out(n, d) : boxOut(7)(n, d);
}

SHAPE['ai-card'] = {
  size: n => { const p = AI_CARD_PARTS(n); return { w: p.w, h: p.h }; },
  out: (n, d = 0) => AI_CARD_OUT(n, d),
  face: n => { const P0 = AI_PRIM_OF(n); return P0 ? P0.face(n) : [n.y, n.y + n.h]; },
  inset: (n, s, t) => { const P0 = AI_PRIM_OF(n); return P0 ? P0.inset(n, s, t) : SHAPE.box.inset(n, s, t); },
  draw(n) {
    const P = AI_CARD_PARTS(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-border-2)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const dash = n.dashed ? ' stroke-dasharray="5 3"' : '';
    const out = AI_CARD_OUT(n, 0);
    const leftPad = AI_CARD.padX + (n.prim === 'chevron' || n.prim === 'hex' ? 12 : n.prim === 'dwall' ? 5 : n.prim === 'diamond' ? 12 : 0);
    const rightPad = AI_CARD.padX + (n.prim === 'chevron' || n.prim === 'hex' ? 12 : n.prim === 'cube' ? 10 : n.prim === 'dwall' ? 5 : n.prim === 'diamond' ? 12 : 0);
    const max = Math.max(40, w - leftPad - rightPad);
    let ty = y + P.padTop;
    const parts = [`<path d="${out}" class="n-mask"/>`];
    parts.push(`<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${dash}/>`);
    if (P.P0 && P.P0.det) parts.push(P.P0.det(n, stroke, fill));
    if (n.supervisorRing) {
      parts.push(`<path d="${AI_CARD_OUT(n, 3)}" fill="none" stroke="${accent}" stroke-width="1.1" stroke-dasharray="4 3" opacity="0.55" class="n-accent"/>`);
    }
    if (!P.P0?.det) {
      parts.push(`<rect x="${r2(x + (n.prim === 'chevron' ? 11 : n.prim === 'diamond' ? w / 2 - 14 : 2))}" y="${r2(n.prim === 'diamond' ? y + 4 : y + 6)}" width="${n.prim === 'diamond' ? 28 : 3}" height="${r2(n.prim === 'diamond' ? 3 : Math.max(8, h - 12))}" rx="1.5" fill="${accent}" class="n-accent"/>`);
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
      ty += AI_CARD.slh + 2;
    }
    P.ls.forEach((l, i) => {
      parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 11.5)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${AI_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, AI_CARD.px, max - (!P.tag && !P.badge && n.glyph ? 14 : 0)))}</text>`);
      ty += AI_CARD.lh;
    });
    if (P.sub) parts.push(`<text x="${r2(x + leftPad)}" y="${r2(ty + 10.5)}" class="c-sub" fill="var(--um-muted)" style="font:400 ${AI_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, AI_CARD.sub, max))}</text>`);
    return `<g class="node ai-card" data-id="${esc(n.id)}" data-shape="ai-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['ai-card'].ports = (n, side, k = 1) => portsOn(SHAPE['ai-card'], n, side, k);

SHAPE['ai-group'] = {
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

SHAPE['ai-tensor'] = {
  size: n => {
    const ls = AI_WRAP(elName(n), 12, 176, 2);
    const shapeTxt = AI_HAS(n.tensorShape) ? String(n.tensorShape) : '';
    const subTxt = AI_HAS(n.sub) ? String(n.sub) : '';
    const w = Math.ceil(Math.max(152, Math.min(248, Math.max(widest(ls, l => textW(l, 12)), textW(shapeTxt, 9.5) + 34, textW(subTxt, 9.5)) + 42)));
    const h = Math.ceil(28 + ls.length * 15 + (shapeTxt ? 18 : 0) + (subTxt ? 13 : 0));
    return { w, h };
  },
  out: (n, d = 0) => AI_PRIMS.cube.out(n, d),
  face: n => AI_PRIMS.cube.face(n),
  inset: (n, s, t) => AI_PRIMS.cube.inset(n, s, t),
  draw(n) {
    const { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-violet)';
    const fill = n.fillVar || 'color-mix(in srgb, var(--um-violet) 12%, var(--um-panel))';
    const out = AI_PRIMS.cube.out(n, 0);
    const det = AI_PRIMS.cube.det(n, stroke, fill);
    const ls = AI_WRAP(elName(n), 12, Math.max(60, w - 42), 2);
    const tag = AI_HAS(n.tag) ? fit(String(n.tag), 9, Math.max(30, w - 46)) : 'LAYER';
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"/>`,
      det,
    ];
    // Multi-head attention split/merge arcs or tensor grid detail
    if (n.heads > 1) {
      const hx = r2(x + w - 26), hy = r2(y + h / 2 + 2);
      parts.push(`<path d="M${hx - 14} ${hy}Q${hx - 7} ${hy - 7} ${hx} ${hy - 5}M${hx - 14} ${hy}Q${hx - 7} ${hy + 7} ${hx} ${hy + 5}" fill="none" stroke="${stroke}" stroke-width="1.2" opacity="0.75"/>`);
      parts.push(`<circle cx="${hx - 14}" cy="${hy}" r="1.8" fill="${stroke}"/><circle cx="${hx}" cy="${hy - 5}" r="1.8" fill="${stroke}"/><circle cx="${hx}" cy="${hy + 5}" r="1.8" fill="${stroke}"/>`);
    }
    parts.push(`<g style="color:${stroke}" class="n-glyph">${drawPackGlyph('ai.tensor', x + w - 28, y + 12, 13, { color: stroke })}</g>`);
    let ty = y + 14;
    parts.push(`<text x="${r2(x + 12)}" y="${r2(ty + 8)}" class="c-st" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${esc(tag)}</text>`);
    ty += 14;
    ls.forEach((l, i) => {
      parts.push(`<text x="${r2(x + 12)}" y="${r2(ty + 11)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 12px var(--um-sans, sans-serif)">${esc(fit(l, 12, Math.max(40, w - 46)))}</text>`);
      ty += 15;
    });
    if (AI_HAS(n.tensorShape)) {
      const sw = Math.min(w - 28, Math.ceil(textW(String(n.tensorShape), 9) + 12));
      parts.push(`<rect x="${r2(x + 12)}" y="${r2(ty + 1)}" width="${sw}" height="14" rx="4" fill="var(--um-panel-2)" stroke="${stroke}" stroke-width="1" class="n-accent"/>`);
      parts.push(`<text x="${r2(x + 12 + sw / 2)}" y="${r2(ty + 11)}" text-anchor="middle" fill="${stroke}" style="font:700 8.8px var(--um-mono, monospace)">${esc(fit(String(n.tensorShape), 8.8, sw - 6))}</text>`);
      ty += 16;
    }
    if (AI_HAS(n.sub)) {
      parts.push(`<text x="${r2(x + 12)}" y="${r2(ty + 10)}" class="c-sub" fill="var(--um-muted)" style="font:400 9.5px var(--um-sans, sans-serif)">${esc(fit(String(n.sub), 9.5, Math.max(30, w - 26)))}</text>`);
    }
    return `<g class="node ai-tensor" data-id="${esc(n.id)}" data-shape="ai-tensor" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['ai-tensor'].ports = (n, side, k = 1) => portsOn(SHAPE['ai-tensor'], n, side, k);

SHAPE['ai-budget'] = {
  size: n => ({ w: n.w || 120, h: n.h || 72 }),
  out: (n, d = 0) => boxOut(6)(n, d),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n;
    const col = n.colorVar || 'var(--um-cyan)';
    const fill = `color-mix(in srgb, ${col} ${n.overflow ? '26%' : '18%'}, var(--um-panel))`;
    const pctTxt = `${r2(n.pct || 0)}%`;
    const tokTxt = n.tokLabel || '';
    const horiz = n.horiz !== false;
    const parts = [
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-mask"/>`,
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-body" fill="${fill}" stroke="${col}" stroke-width="1.6"/>`,
      horiz
        ? `<rect x="${r2(x + 2)}" y="${r2(y + 2)}" width="${r2(Math.max(4, w - 4))}" height="5" rx="2.5" fill="${col}" class="n-det n-accent"/>`
        : `<rect x="${r2(x + 2)}" y="${r2(y + 2)}" width="5" height="${r2(Math.max(4, h - 4))}" rx="2.5" fill="${col}" class="n-det n-accent"/>`,
    ];
    if (w >= 46 && h >= 34) {
      const tx = r2(x + (horiz ? w / 2 : 14));
      const anchor = horiz ? 'middle' : 'start';
      const maxW = Math.max(16, w - (horiz ? 10 : 22));
      const subTxt = (horiz && w < 74) ? (tokTxt || pctTxt) : (tokTxt ? `${tokTxt} · ${pctTxt}` : pctTxt);
      parts.push(`<text x="${tx}" y="${r2(y + h / 2 - 4)}" text-anchor="${anchor}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:700 11px var(--um-sans, sans-serif)">${esc(fit(elName(n), 11, maxW))}</text>`);
      parts.push(`<text x="${tx}" y="${r2(y + h / 2 + 12)}" text-anchor="${anchor}" class="c-sub" fill="${col}" style="font:700 10px var(--um-mono, monospace)">${esc(fit(subTxt, 10, maxW))}</text>`);
    } else if (w >= 20 && h >= 18) {
      parts.push(`<text x="${r2(x + w / 2)}" y="${r2(y + h / 2 + 4)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:700 9.5px var(--um-mono, monospace)">${esc(fit(pctTxt, 9.5, w - 6))}</text>`);
    }
    return `<g class="node ai-budget" data-id="${esc(n.id)}" data-shape="ai-budget" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['ai-budget'].ports = (n, side, k = 1) => portsOn(SHAPE['ai-budget'], n, side, k);

SHAPE['ai-eval'] = {
  size: n => ({ w: n.w || 156, h: n.h || 54 }),
  out: (n, d = 0) => boxOut(6)(n, d),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n;
    const col = n.colorVar || 'var(--um-cyan)';
    const fill = `color-mix(in srgb, ${col} ${n.isBest ? '18%' : '9%'}, var(--um-panel))`;
    const ratio = AI_CLAMP(Number(n.ratio) || 0, 0, 1);
    const barW = Math.max(8, w - 24);
    const fillW = Math.max(3, barW * ratio);
    const barY = y + h - 13;
    const parts = [
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-mask"/>`,
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-body" fill="${fill}" stroke="${col}" stroke-width="${n.isBest ? 1.8 : 1.2}"/>`,
      `<rect x="${r2(x + 12)}" y="${r2(barY)}" width="${r2(barW)}" height="5" rx="2.5" fill="var(--um-border)" opacity="0.5"/>`,
      `<rect x="${r2(x + 12)}" y="${r2(barY)}" width="${r2(fillW)}" height="5" rx="2.5" fill="${col}" class="n-det n-accent" data-full-w="${r2(fillW)}"/>`,
    ];
    // Confidence interval whisker
    if (n.ciLowRatio != null && n.ciHighRatio != null) {
      const xL = x + 12 + barW * AI_CLAMP(n.ciLowRatio, 0, 1);
      const xH = x + 12 + barW * AI_CLAMP(n.ciHighRatio, 0, 1);
      const wy = barY + 2.5;
      parts.push(`<path d="M${r2(xL)} ${r2(wy - 3)}V${r2(wy + 3)}M${r2(xL)} ${r2(wy)}H${r2(xH)}M${r2(xH)} ${r2(wy - 3)}V${r2(wy + 3)}" stroke="var(--um-text)" stroke-width="1.1" opacity="0.7"/>`);
    }
    if (n.isBest) {
      parts.push(`<circle cx="${r2(x + w - 12)}" cy="${r2(y + 11)}" r="4" fill="${col}"/><text x="${r2(x + w - 12)}" y="${r2(y + 14)}" text-anchor="middle" fill="var(--um-panel)" style="font:800 7px var(--um-sans, sans-serif)">★</text>`);
    } else {
      parts.push(`<g style="color:${col}" class="n-glyph">${drawPackGlyph('ai.eval', x + w - 22, y + 6, 12, { color: col })}</g>`);
    }
    const title = fit(elName(n), 11, Math.max(24, w - 34));
    const valTxt = n.scoreText || '';
    parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 18)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11px var(--um-sans, sans-serif)">${esc(title)}</text>`);
    if (valTxt) {
      parts.push(`<text x="${r2(x + 12)}" y="${r2(y + 32)}" class="c-sub" fill="${col}" style="font:700 10px var(--um-mono, monospace)">${esc(fit(valTxt, 10, Math.max(24, w - 24)))}</text>`);
    }
    return `<g class="node ai-eval" data-id="${esc(n.id)}" data-shape="ai-eval" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['ai-eval'].ports = (n, side, k = 1) => portsOn(SHAPE['ai-eval'], n, side, k);

/* ---- Shared Container, Edits & Motion Helpers ---- */
function AI_BUILD_BOXES(model, view, boxTypes) {
  const I = AI_IDX(model), shown = [...new Set(AI_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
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
      shape: 'ai-group',
      dashed: true,
      strokeVar: 'var(--um-accent)',
      fillVar: 'color-mix(in srgb, var(--um-accent) 6%, var(--um-panel))',
      aria: `${kindWord(n.type)} ${elName(n)}`,
    });
  });
  return { I, shown, boxes, open };
}

function AI_MAKE_EDITS(defaultNodeType, defaultLineType, allowedLines = null) {
  return {
    add(model, view, entry, label, at) {
      const V = AI_VIEW(model, view);
      if (!V) return null;
      const type = entry && entry.type ? entry.type : defaultNodeType;
      const id = AI_FREE_ID(model, type.split('.').pop());
      const sel = AI_ARR(at && at.sel).find(Boolean);
      const I = AI_IDX(model);
      const parent = sel && I.at.has(sel) ? sel : undefined;
      return [{
        op: 'add',
        element: {
          id,
          type,
          ...(AI_HAS(label) ? { label } : { label: kindWord(type) }),
          ...(AI_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}),
          ...(parent ? { parent } : {}),
        },
        view: V.id,
      }];
    },
    connect(model, view, from, to, _at, line) {
      const V = AI_VIEW(model, view);
      if (!V || from === to) return null;
      const I = AI_IDX(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must be elements of the model' };
      if (allowedLines && line && line.type && !allowedLines.has(line.type)) return { error: `${line.type} is not valid in this diagram` };
      const type = (line && line.type) || defaultLineType;
      const id = AI_FREE_ID(model, `${from}-${to}`);
      return [{ op: 'add', element: { id, type, from, to, ...(line && line.label ? { label: line.label } : {}) }, view: V.id }];
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    remove(model, view, ids, fromModel) {
      const V = AI_VIEW(model, view);
      const raw = AI_ARR(ids).filter(Boolean);
      if (!V || !raw.length) return null;
      if (fromModel) return raw.map(id => ({ op: 'delete', id }));
      const edgeIds = Array.isArray(V.edges) ? null : new Set(AI_ARR(model && model.edges).map(e => e && e.id));
      const list = edgeIds ? raw.filter(id => !edgeIds.has(id)) : raw;
      return list.length ? list.map(id => ({ op: 'hide', id, view: V.id })) : null;
    },
    moveTo(model, view, id, at) {
      const V = AI_VIEW(model, view);
      if (!V || !AI_OBJ(at)) return null;
      const cur = V.layout && Object.hasOwn(V.layout, id) && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0];
      const next = Array.isArray(at.by)
        ? [cur[0] + at.by[0], cur[1] + at.by[1]]
        : Number.isFinite(at.col) ? [at.col, cur[1]] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

function AI_BOUNDS_OF(nodes, families = [], pad = 24) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  families.forEach(f => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x + f.w); y1 = Math.max(y1, f.y + f.h); });
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 320, h: 180 };
  return { x: r2(x0 - pad), y: r2(y0 - pad), w: r2(x1 - x0 + 2 * pad), h: r2(y1 - y0 + 2 * pad) };
}

const AI_M_STY = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };

function AI_M_ALONG(pts, dist) {
  let rem = Math.max(0, dist);
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], seg = Math.hypot(bx - ax, by - ay);
    if (seg >= rem && seg > 0) { const f = rem / seg; return [ax + (bx - ax) * f, ay + (by - ay) * f]; }
    rem -= seg;
  }
  return pts[pts.length - 1] || [0, 0];
}

function AI_M_SYNC_PACKETS(svg, geo, u, show) {
  if (!svg || !svg.ownerDocument || typeof svg.ownerDocument.createElementNS !== 'function') return;
  let layer = svg.querySelector('.ai-flow-packets');
  if (!show) { if (layer && layer.parentNode) layer.parentNode.removeChild(layer); return; }
  const edges = (geo && geo.edges) || [];
  if (!edges.length) return;
  const ns = 'http://www.w3.org/2000/svg';
  if (!layer) {
    layer = svg.ownerDocument.createElementNS(ns, 'g');
    layer.setAttribute('class', 'um-trip ai-flow-packets');
    layer.setAttribute('aria-hidden', 'true');
    svg.appendChild(layer);
  }
  const usable = edges.filter(e => Array.isArray(e.pts) && e.pts.length >= 2).slice(0, 16);
  while (layer.children.length < usable.length) {
    const c = svg.ownerDocument.createElementNS(ns, 'circle');
    c.setAttribute('r', '3.2');
    c.setAttribute('fill', 'var(--um-accent)');
    layer.appendChild(c);
  }
  while (layer.children.length > usable.length && layer.lastChild) layer.removeChild(layer.lastChild);
  usable.forEach((ge, idx) => {
    const dot = layer.children[idx];
    let total = 0;
    for (let i = 1; i < ge.pts.length; i++) total += Math.hypot(ge.pts[i][0] - ge.pts[i - 1][0], ge.pts[i][1] - ge.pts[i - 1][1]);
    const phase = (u * 1.6 + (idx % 5) * 0.19) % 1;
    const [px, py] = AI_M_ALONG(ge.pts, total * phase);
    dot.setAttribute('cx', String(r2(px)));
    dot.setAttribute('cy', String(r2(py)));
  });
}

function AI_M_CLEAN_REST(svg) {
  if (!svg) return;
  svg.querySelectorAll('.um-wave, .um-trace-hot, .um-attack-edge, .um-rc-hot, .um-cell-hot').forEach(el => {
    el.classList.remove('um-wave', 'um-trace-hot', 'um-attack-edge', 'um-rc-hot', 'um-cell-hot');
  });
  svg.querySelectorAll('.ai-flow-packets, .um-playhead-layer').forEach(el => { if (el.parentNode) el.parentNode.removeChild(el); });
  svg.querySelectorAll('.node, .edge-g, .family').forEach(el => {
    AI_M_STY(el, 'opacity', '1');
    AI_M_STY(el, 'transform', '');
  });
}

function AI_M_ENTER(svg, opts, dy = 5, scaleFrom = 1) {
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

function AI_M_INTERACT(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id], .edge-g, .family').forEach(el => {
      el.classList.remove('um-wave');
      AI_M_STY(el, 'opacity', '');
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
    AI_M_STY(el, 'opacity', nbrs.has(id) ? '1' : '0.34');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    AI_M_STY(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.24');
  });
}

function AI_M_TRACE_SIM(svg, _geo, state) {
  if (!svg) return;
  const active = Boolean(state && state.active);
  svg.querySelectorAll('.edge-g, .node').forEach(el => el.classList.toggle('um-trace-hot', active));
}

function AI_M_REVEAL_SCRUB(svg, rawT, floor = 0.32, sel = '.node') {
  if (!svg) return;
  const t = AI_CLAMP(Number(rawT) || 0, 0, 1);
  const els = [...svg.querySelectorAll(sel)];
  if (t >= 0.999) { els.forEach(el => AI_M_STY(el, 'opacity', '1')); return; }
  const cut = Math.max(1, Math.ceil(t * Math.max(1, els.length)));
  els.forEach((el, idx) => AI_M_STY(el, 'opacity', idx < cut ? '1' : String(floor)));
}

/* ============================================================================
   1. ai.agent-graph — Multi-Agent Orchestration Graph
   ============================================================================ */
const AI_AGENT_SPEC = Object.freeze(Object.assign(Object.create(null), {
  'ai.Supervisor': { prim: 'chamfer', glyph: 'ai.agent', tok: '--um-violet', tag: 'SUPERVISOR', ring: true },
  'ai.Agent': { prim: 'stadium', glyph: 'ai.agent', tok: '--um-cyan', tag: 'AGENT' },
  'ai.Tool': { prim: 'hex', glyph: 'auto', tok: '--um-green', tag: 'TOOL' },
  'ai.Memory': { prim: 'cylinder', glyph: 'ai.vector', tok: '--um-amber', tag: 'MEMORY' },
  'ai.Guardrail': { prim: 'wavy', glyph: 'shield', tok: '--um-rose', tag: 'GUARDRAIL' },
  'ai.Router': { prim: 'octagon', glyph: 'lb', tok: '--um-orange', tag: 'ROUTER' },
}));
const AI_AGENT_LINES = Object.freeze(Object.assign(Object.create(null), {
  'ai.Delegate': { from: 'none', to: 'arrow', dashed: true },
  'ai.ToolCall': { from: 'none', to: 'arrow' },
  'ai.MemoryRead': { from: 'none', to: 'open', dashed: true },
  'ai.GuardCheck': { from: 'none', to: 'open', dashed: true },
  'ai.Handoff': { from: 'none', to: 'arrow' },
}));
const AI_AGENT_RULES = {
  'agent-self-loop': 'agents should not delegate directly to themselves',
  'agent-guardrail': 'guardrails should link to at least one supervised agent or tool',
};

function AI_AGENT_GEO({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = AI_BUILD_BOXES(model, view, new Set(['ai.Crew']));
  const shownSet = new Set(shown), P = id => (AI_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = AI_P(n), w = AI_WORD('Agent', n);
    const meta = Object.hasOwn(AI_AGENT_SPEC, n.type) ? AI_AGENT_SPEC[n.type] : AI_AGENT_SPEC['ai.Agent'];
    const d = {
      id, label: elName(n), type: n.type || 'ai.Agent', k: n.type === 'ai.Memory' ? 'database' : 'backend',
      shape: 'ai-card', prim: meta.prim, glyph: meta.glyph, supervisorRing: !!meta.ring,
      tag: AI_HAS(p.role) ? String(p.role).toUpperCase() : meta.tag,
      badge: AI_HAS(p.model) ? String(p.model) : AI_HAS(p.mode) ? String(p.mode) : '',
      sub: AI_HAS(p.scope) ? String(p.scope) : AI_HAS(p.provider) ? String(p.provider) : '',
      strokeVar: `var(${meta.tok})`, accentVar: `var(${meta.tok})`, fillVar: `color-mix(in srgb, var(${meta.tok}) 11%, var(--um-panel))`,
      dashed: n.type === 'ai.Guardrail',
      aria: `${w} ${elName(n)}${AI_HAS(p.model) ? ` (${p.model})` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['ai-card'].size(d) };
  });
  const boxIds = new Set(boxes.map(b => b.id));
  const edges = AI_EDGE_LIST(model, view, I)
    .filter(e => AI_OBJ(e) && typeof e.id === 'string' && (shownSet.has(e.from) || boxIds.has(e.from)) && (shownSet.has(e.to) || boxIds.has(e.to)) && e.from !== e.to)
    .map(e => {
      const lw = AI_LINE_WORD('Delegate', e);
      return {
        id: e.id, _id: e.id, type: e.type || 'ai.Delegate', from: e.from, to: e.to,
        label: AI_HAS(e.label) ? String(e.label) : undefined,
        end: Object.hasOwn(AI_AGENT_LINES, e.type) ? AI_AGENT_LINES[e.type] : AI_AGENT_LINES['ai.Delegate'],
        cut: 240,
        aria: `${lw}${AI_HAS(e.label) ? ' ' + e.label : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({
    nodes, edges, ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 54, rgap: 56, labelGaps: true, repair: false, reroute: false,
  }, memo);
  const legend = [
    AI_LEG('<path d="M4 2H24L26 5V13L24 14H4L2 13V5Z" fill="color-mix(in srgb, var(--um-violet) 16%, var(--um-panel))" stroke="var(--um-violet)" stroke-width="1.4"/>', 'Supervisor', 'Orchestrator planning & delegation'),
    AI_LEG('<rect x="2" y="3" width="24" height="10" rx="5" fill="color-mix(in srgb, var(--um-cyan) 16%, var(--um-panel))" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Sub-Agent', 'Specialized worker agent'),
    AI_LEG('<path d="M6 3H22L26 8L22 13H6L2 8Z" fill="color-mix(in srgb, var(--um-green) 16%, var(--um-panel))" stroke="var(--um-green)" stroke-width="1.4"/>', 'Tool / API', 'External function or MCP tool'),
    AI_LEG('<ellipse cx="14" cy="4" rx="10" ry="2.2" fill="color-mix(in srgb, var(--um-amber) 18%, var(--um-panel))" stroke="var(--um-amber)" stroke-width="1.3"/><path d="M4 4V12A10 2.2 0 0 0 24 12V4" fill="none" stroke="var(--um-amber)" stroke-width="1.3"/>', 'Memory', 'Shared episodic or vector state'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return AI_SNAP_GEO({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, AI_GRID_VAL(model, view));
}

const AI_AGENT_GRAPH = registerDiagramType('ai.agent-graph', {
  title: 'multi-agent orchestration graph',
  pack: AI_PACK,
  untyped: 'Agent',
  untypedLine: 'Delegate',
  elements: [...Object.keys(AI_AGENT_SPEC), 'ai.Crew'].map(type => ({ type, label: kindWord(type) })),
  lines: Object.keys(AI_AGENT_LINES).map(type => ({ type, label: kindWord(type) })),
  props: {
    ...Object.fromEntries(Object.keys(AI_AGENT_SPEC).map(t => [t, [{ key: 'role', label: 'Role', kind: 'text' }, { key: 'model', label: 'Model', kind: 'text' }, { key: 'scope', label: 'Scope', kind: 'text' }]])),
    'ai.Crew': [],
    ...Object.fromEntries(Object.keys(AI_AGENT_LINES).map(t => [t, []])),
  },
  boxes: (model, view) => AI_BUILD_BOXES(model, view, new Set(['ai.Crew'])).boxes,
  layout: AI_AGENT_GEO,
  validate(model, view) {
    const out = [], I = AI_IDX(model), shown = new Set(AI_ARR(view && view.nodeIds));
    const touched = new Set();
    AI_ARR(model && model.edges).forEach((e, i) => {
      if (!AI_OBJ(e) || isGone(e)) return;
      if (!shown.has(e.from) && !shown.has(e.to)) return;
      touched.add(e.from); touched.add(e.to);
      if (e.from === e.to) out.push({ level: 'error', rule: 'agent-self-loop', path: `edges[${i}]`, ids: [e.id], message: `agent-self-loop: agent "${e.from}" delegates to itself` });
    });
    if (I.edges.length) {
      AI_ARR(model && model.nodes).forEach((n, i) => {
        if (!AI_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
        if (n.type === 'ai.Guardrail' && !touched.has(n.id)) {
          out.push({ level: 'warning', rule: 'agent-guardrail', path: `nodes[${i}]`, ids: [n.id], message: `agent-guardrail: guardrail "${elName(n)}" is detached from the agent flow` });
        }
      });
    }
    return out;
  },
  rules: AI_AGENT_RULES,
  word: AI_WORD_HOOK('Agent'),
  rows: AI_ROWS_HOOK(['role', 'model', 'scope']),
  text: AI_TEXT_HOOK(),
  describe(model, viewId) {
    const v = AI_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = AI_EDGE_LIST(model, v, I).filter(e => AI_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: a multi-agent orchestration graph of ${AI_PLURAL(ids.length, 'element')} and ${AI_PLURAL(es.length, 'link')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${AI_WORD('Agent', n)} ${elName(n)}.`; }),
      ...es.map(e => `${AI_LINE_WORD('Delegate', e)} from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}${AI_HAS(e.label) ? ': ' + e.label : ''}.`)].join('\n');
  },
  edits: AI_MAKE_EDITS('ai.Agent', 'ai.Delegate'),
  motion: {
    archetype: 'packet-flow',
    controls: ['trace'],
    enter: (svg, _geo, opts) => AI_M_ENTER(svg, opts, 5, 1),
    interact: AI_M_INTERACT,
    simulate: AI_M_TRACE_SIM,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = AI_CLAMP(Number(t) || 0, 0, 1);
      if (u >= 0.999) { AI_M_CLEAN_REST(svg); return; }
      AI_M_REVEAL_SCRUB(svg, u, 0.35, '.node');
      AI_M_REVEAL_SCRUB(svg, u, 0.25, '.edge-g');
      AI_M_SYNC_PACKETS(svg, geo, u, u > 0.01);
    },
    story(model, viewId) {
      const v = AI_VIEW(model, viewId);
      if (!v) return null;
      const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
      const es = AI_EDGE_LIST(model, v, I).filter(e => AI_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
      const sup = ids.filter(id => I.at.get(id)?.type === 'ai.Supervisor');
      const agents = ids.filter(id => ['ai.Agent', 'ai.Router'].includes(I.at.get(id)?.type));
      const tools = ids.filter(id => ['ai.Tool', 'ai.Memory', 'ai.Guardrail'].includes(I.at.get(id)?.type));
      const steps = [];
      if (sup.length) steps.push({ view: viewId, select: sup[0], highlight: [...sup, ...es.filter(e => sup.includes(e.from)).map(e => e.id)], caption: `1. Orchestration: ${elName(I.at.get(sup[0]))} plans tasks and dispatches work.`, duration: 3200 });
      if (agents.length) steps.push({ view: viewId, select: agents[0], highlight: agents, caption: `2. Sub-Agents: ${agents.map(id => elName(I.at.get(id))).join(', ')} execute specialized steps.`, duration: 3200 });
      if (tools.length) steps.push({ view: viewId, select: tools[0], highlight: [...tools, ...es.filter(e => tools.includes(e.to)).map(e => e.id)], caption: `3. Tools & Memory: ${tools.map(id => elName(I.at.get(id))).join(', ')} supply ground truth and guardrails.`, duration: 3200 });
      if (!steps.length && ids.length) steps.push({ view: viewId, select: ids[0], highlight: ids, caption: `1. Agent network: ${ids.map(id => elName(I.at.get(id))).join(', ')}.`, duration: 3000 });
      return steps.length ? { id: `agent-graph-${viewId}`, title: `${labelOr(v.title, viewId)}: delegation tour`, steps } : null;
    },
  },
});

/* ============================================================================
   2. ai.rag-pipeline — RAG & Vector Retrieval Pipeline
   ============================================================================ */
const AI_RAG_SPEC = Object.freeze(Object.assign(Object.create(null), {
  'ai.Source': { prim: 'doc', glyph: 'artifact', tok: '--um-slate', tag: 'SOURCE' },
  'ai.Chunker': { prim: 'chevron', glyph: 'filter', tok: '--um-amber', tag: 'CHUNKER' },
  'ai.Embedder': { prim: 'chevron', glyph: 'ai.tensor', tok: '--um-violet', tag: 'EMBEDDER' },
  'ai.VectorDB': { prim: 'cylinder', glyph: 'ai.vector', tok: '--um-cyan', tag: 'VECTOR DB' },
  'ai.Reranker': { prim: 'octagon', glyph: 'ai.eval', tok: '--um-orange', tag: 'RERANKER' },
  'ai.LLM': { prim: 'stadium', glyph: 'ai.agent', tok: '--um-green', tag: 'GENERATOR' },
  'ai.Cache': { prim: 'openStore', glyph: 'silver', tok: '--um-slate', tag: 'CACHE' },
}));
const AI_RAG_LINES = Object.freeze(Object.assign(Object.create(null), {
  'ai.Ingest': { from: 'none', to: 'arrow' },
  'ai.Embed': { from: 'none', to: 'arrow' },
  'ai.Retrieve': { from: 'none', to: 'arrow', dashed: true },
  'ai.Rerank': { from: 'none', to: 'arrow' },
  'ai.Prompt': { from: 'none', to: 'arrow' },
  'ai.Flow': { from: 'none', to: 'open' },
}));
const AI_RAG_RULES = {
  'rag-dim': 'embedding dimensions, chunkSize and topK must be positive integers',
  'rag-index': 'vector store should connect to an upstream embedder or downstream retriever',
};

function AI_RAG_GEO({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = AI_BUILD_BOXES(model, view, new Set(['ai.PipelineStage']));
  const shownSet = new Set(shown), P = id => (AI_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = AI_P(n), w = AI_WORD('Stage', n);
    const meta = Object.hasOwn(AI_RAG_SPEC, n.type) ? AI_RAG_SPEC[n.type] : AI_RAG_SPEC['ai.Chunker'];
    const badge = AI_HAS(p.topK) ? `k=${p.topK}` : AI_HAS(p.dim) ? `${p.dim}d` : AI_HAS(p.chunkSize) ? `${p.chunkSize}tok` : AI_HAS(p.model) ? String(p.model) : '';
    const sub = [p.metric, p.index, p.format].filter(AI_HAS).join(' · ');
    const d = {
      id, label: elName(n), type: n.type || 'ai.Chunker', k: n.type === 'ai.VectorDB' ? 'database' : 'backend',
      shape: 'ai-card', prim: meta.prim, glyph: meta.glyph,
      tag: meta.tag, badge, sub,
      strokeVar: `var(${meta.tok})`, accentVar: `var(${meta.tok})`, fillVar: `color-mix(in srgb, var(${meta.tok}) 11%, var(--um-panel))`,
      aria: `${w} ${elName(n)}${badge ? ` (${badge})` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['ai-card'].size(d) };
  });
  const boxIds = new Set(boxes.map(b => b.id));
  const edges = AI_EDGE_LIST(model, view, I)
    .filter(e => AI_OBJ(e) && typeof e.id === 'string' && (shownSet.has(e.from) || boxIds.has(e.from)) && (shownSet.has(e.to) || boxIds.has(e.to)) && e.from !== e.to)
    .map(e => {
      const lw = AI_LINE_WORD('Flow', e);
      return {
        id: e.id, _id: e.id, type: e.type || 'ai.Flow', from: e.from, to: e.to,
        label: AI_HAS(e.label) ? String(e.label) : undefined,
        end: Object.hasOwn(AI_RAG_LINES, e.type) ? AI_RAG_LINES[e.type] : AI_RAG_LINES['ai.Flow'],
        cut: 240,
        aria: `${lw}${AI_HAS(e.label) ? ' ' + e.label : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({
    nodes, edges, ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 50, rgap: 54, labelGaps: true, repair: false, reroute: false,
  }, memo);
  const legend = [
    AI_LEG('<path d="M4 2H18L24 8V14H4Z" fill="color-mix(in srgb, var(--um-slate) 16%, var(--um-panel))" stroke="var(--um-slate)" stroke-width="1.3"/>', 'Source', 'Corpus documents & feeds'),
    AI_LEG('<path d="M2 3H20L26 8L20 13H2L8 8Z" fill="color-mix(in srgb, var(--um-violet) 16%, var(--um-panel))" stroke="var(--um-violet)" stroke-width="1.3"/>', 'Chunk / Embed', 'Chunking & dense vector encoding'),
    AI_LEG('<ellipse cx="14" cy="4" rx="10" ry="2.2" fill="color-mix(in srgb, var(--um-cyan) 18%, var(--um-panel))" stroke="var(--um-cyan)" stroke-width="1.3"/><path d="M4 4V12A10 2.2 0 0 0 24 12V4" fill="none" stroke="var(--um-cyan)" stroke-width="1.3"/>', 'Vector DB', 'ANN index & hybrid retrieval'),
    AI_LEG('<rect x="2" y="3" width="24" height="10" rx="5" fill="color-mix(in srgb, var(--um-green) 16%, var(--um-panel))" stroke="var(--um-green)" stroke-width="1.3"/>', 'LLM', 'Grounded answer synthesis'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return AI_SNAP_GEO({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, AI_GRID_VAL(model, view));
}

const AI_RAG_PIPELINE = registerDiagramType('ai.rag-pipeline', {
  title: 'RAG & vector retrieval pipeline',
  pack: AI_PACK,
  untyped: 'Stage',
  untypedLine: 'Flow',
  elements: [...Object.keys(AI_RAG_SPEC), 'ai.PipelineStage'].map(type => ({ type, label: kindWord(type) })),
  lines: Object.keys(AI_RAG_LINES).map(type => ({ type, label: kindWord(type) })),
  props: {
    ...Object.fromEntries(Object.keys(AI_RAG_SPEC).map(t => [t, [
      { key: 'dim', label: 'Vector Dim', kind: 'number' },
      { key: 'topK', label: 'Top-K', kind: 'number' },
      { key: 'chunkSize', label: 'Chunk Size', kind: 'number' },
      { key: 'model', label: 'Model', kind: 'text' },
    ]])),
    'ai.PipelineStage': [],
  },
  boxes: (model, view) => AI_BUILD_BOXES(model, view, new Set(['ai.PipelineStage'])).boxes,
  layout: AI_RAG_GEO,
  validate(model, view) {
    const out = [], I = AI_IDX(model), shown = new Set(AI_ARR(view && view.nodeIds));
    const connected = new Set();
    I.edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) { connected.add(e.from); connected.add(e.to); } });
    AI_ARR(model && model.nodes).forEach((n, i) => {
      if (!AI_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = AI_P(n);
      for (const k of ['dim', 'topK', 'chunkSize']) {
        if (p[k] != null && !(typeof p[k] === 'number' && Number.isFinite(p[k]) && p[k] > 0)) {
          out.push({ level: 'error', rule: 'rag-dim', path: `nodes[${i}].props.${k}`, ids: [n.id], message: `rag-dim: "${elName(n)}" ${k} ${jsonText(p[k])} must be > 0` });
        }
      }
      if (I.edges.length && n.type === 'ai.VectorDB' && !connected.has(n.id)) {
        out.push({ level: 'warning', rule: 'rag-index', path: `nodes[${i}]`, ids: [n.id], message: `rag-index: vector store "${elName(n)}" has no ingest or retrieval edges` });
      }
    });
    return out;
  },
  rules: AI_RAG_RULES,
  word: AI_WORD_HOOK('Stage'),
  rows: AI_ROWS_HOOK(['dim', 'topK', 'chunkSize', 'model', 'metric']),
  text: AI_TEXT_HOOK(),
  describe(model, viewId) {
    const v = AI_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = AI_EDGE_LIST(model, v, I).filter(e => AI_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: a RAG pipeline of ${AI_PLURAL(ids.length, 'stage')} and ${AI_PLURAL(es.length, 'flow')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${AI_WORD('Stage', n)} ${elName(n)}.`; }),
      ...es.map(e => `${AI_LINE_WORD('Flow', e)} from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}${AI_HAS(e.label) ? ': ' + e.label : ''}.`)].join('\n');
  },
  edits: AI_MAKE_EDITS('ai.Chunker', 'ai.Flow'),
  motion: {
    archetype: 'packet-flow',
    controls: ['trace'],
    enter: (svg, _geo, opts) => AI_M_ENTER(svg, opts, 5, 1),
    interact: AI_M_INTERACT,
    simulate: AI_M_TRACE_SIM,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = AI_CLAMP(Number(t) || 0, 0, 1);
      if (u >= 0.999) { AI_M_CLEAN_REST(svg); return; }
      AI_M_REVEAL_SCRUB(svg, u, 0.35, '.node');
      AI_M_REVEAL_SCRUB(svg, u, 0.25, '.edge-g');
      AI_M_SYNC_PACKETS(svg, geo, u, u > 0.01);
    },
    story(model, viewId) {
      const v = AI_VIEW(model, viewId);
      if (!v) return null;
      const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
      const steps = ids.map((id, idx) => ({
        view: viewId, select: id, highlight: [id],
        caption: `${idx + 1}. ${AI_WORD('Stage', I.at.get(id))}: ${elName(I.at.get(id))}.`, duration: 2800,
      }));
      return steps.length ? { id: `rag-${viewId}`, title: `${labelOr(v.title, viewId)}: query trace`, steps } : null;
    },
  },
});

/* ============================================================================
   3. ai.nn-arch — Neural Network / Transformer Architecture
   ============================================================================ */
const AI_NN_SPEC = Object.freeze(Object.assign(Object.create(null), {
  'ai.InputTensor': { tok: '--um-slate', tag: 'INPUT' },
  'ai.Embedding': { tok: '--um-cyan', tag: 'EMBED' },
  'ai.Attention': { tok: '--um-violet', tag: 'ATTENTION' },
  'ai.MLP': { tok: '--um-amber', tag: 'FFN / MLP' },
  'ai.Norm': { tok: '--um-green', tag: 'NORM' },
  'ai.Residual': { tok: '--um-orange', tag: 'ADD' },
  'ai.OutputHead': { tok: '--um-rose', tag: 'OUTPUT' },
}));
const AI_NN_RULES = {
  'nn-heads': 'attention heads count must be a positive integer',
  'nn-cycle': 'forward architecture graph must be acyclic',
};

function AI_NN_GEO({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = AI_BUILD_BOXES(model, view, new Set(['ai.Block']));
  const shownSet = new Set(shown), P = id => (AI_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = AI_P(n), w = AI_WORD('Tensor Layer', n);
    const meta = Object.hasOwn(AI_NN_SPEC, n.type) ? AI_NN_SPEC[n.type] : AI_NN_SPEC['ai.MLP'];
    const heads = Number(p.heads) || 0;
    const d = {
      id, label: elName(n), type: n.type || 'ai.MLP', k: 'backend', shape: 'ai-tensor',
      tag: meta.tag, tensorShape: AI_HAS(p.shape) ? String(p.shape) : '',
      heads, sub: heads > 0 ? `${heads} heads${p.params ? ` · ${p.params}` : ''}` : (AI_HAS(p.params) ? String(p.params) : ''),
      strokeVar: `var(${meta.tok})`, fillVar: `color-mix(in srgb, var(${meta.tok}) 12%, var(--um-panel))`,
      aria: `${w} ${elName(n)}${AI_HAS(p.shape) ? ` ${p.shape}` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['ai-tensor'].size(d) };
  });
  const boxIds = new Set(boxes.map(b => b.id));
  const edges = AI_EDGE_LIST(model, view, I)
    .filter(e => AI_OBJ(e) && typeof e.id === 'string' && (shownSet.has(e.from) || boxIds.has(e.from)) && (shownSet.has(e.to) || boxIds.has(e.to)) && e.from !== e.to)
    .map(e => {
      const skip = e.type === 'ai.ResidualSkip', lw = AI_LINE_WORD('Tensor Flow', e);
      return {
        id: e.id, _id: e.id, type: e.type || 'ai.TensorFlow', from: e.from, to: e.to,
        label: AI_HAS(e.label) ? String(e.label) : undefined,
        style: skip ? 'dashed' : undefined,
        end: { from: 'none', to: 'arrow', ...(skip ? { dashed: true } : {}) },
        cut: 220,
        aria: `${lw}${AI_HAS(e.label) ? ' ' + e.label : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({
    nodes, edges, ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 54, rgap: 56, labelGaps: true, repair: false, reroute: false,
  }, memo);
  const legend = [
    AI_LEG('<path d="M4 5L8 2H24V11L20 14H4Z" fill="color-mix(in srgb, var(--um-violet) 16%, var(--um-panel))" stroke="var(--um-violet)" stroke-width="1.3"/>', 'Tensor Slab', 'Layer activation shape [B,L,D]'),
    AI_LEG('<path d="M2 10Q14 2 25 10" fill="none" stroke="var(--um-violet)" stroke-dasharray="3 2" stroke-width="1.4"/>', 'Residual Skip', 'Identity / skip connection'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return AI_SNAP_GEO({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, AI_GRID_VAL(model, view));
}

const AI_NN_ARCH = registerDiagramType('ai.nn-arch', {
  title: 'neural network architecture',
  pack: AI_PACK,
  untyped: 'Tensor Layer',
  untypedLine: 'Tensor Flow',
  elements: [...Object.keys(AI_NN_SPEC), 'ai.Block'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'ai.TensorFlow', label: 'Tensor Flow' }, { type: 'ai.ResidualSkip', label: 'Residual Skip' }, { type: 'ai.HeadSplit', label: 'Head Split' }],
  props: {
    ...Object.fromEntries(Object.keys(AI_NN_SPEC).map(t => [t, [{ key: 'shape', label: 'Tensor Shape', kind: 'text' }, { key: 'heads', label: 'Heads', kind: 'number' }, { key: 'params', label: 'Params', kind: 'text' }]])),
    'ai.Block': [],
  },
  boxes: (model, view) => AI_BUILD_BOXES(model, view, new Set(['ai.Block'])).boxes,
  layout: AI_NN_GEO,
  validate(model, view) {
    const out = [], I = AI_IDX(model), shown = new Set(AI_ARR(view && view.nodeIds));
    const adj = new Map();
    AI_ARR(model && model.nodes).forEach((n, i) => {
      if (!AI_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const h = AI_P(n).heads;
      if (h != null && !(typeof h === 'number' && Number.isFinite(h) && h > 0)) {
        out.push({ level: 'error', rule: 'nn-heads', path: `nodes[${i}].props.heads`, ids: [n.id], message: `nn-heads: "${elName(n)}" heads must be > 0` });
      }
    });
    I.edges.forEach(e => {
      if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) {
        if (!adj.has(e.from)) adj.set(e.from, []);
        adj.get(e.from).push(e);
      }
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
        if (st.get(e.to) === 1) out.push({ level: 'error', rule: 'nn-cycle', path: (k => (k < 0 ? 'edges' : `edges[${k}]`))((Array.isArray(model && model.edges) ? model.edges : []).indexOf(e)), ids: [e.id], message: `nn-cycle: forward graph cycle at "${e.to}"` });
        else if (!st.has(e.to)) { st.set(e.to, 1); stack.push([e.to, 0]); }
      }
    }
    return out;
  },
  rules: AI_NN_RULES,
  word: AI_WORD_HOOK('Tensor Layer'),
  rows: AI_ROWS_HOOK(['shape', 'heads', 'params']),
  text: AI_TEXT_HOOK(),
  describe(model, viewId) {
    const v = AI_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = AI_EDGE_LIST(model, v, I).filter(e => AI_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: a neural architecture of ${AI_PLURAL(ids.length, 'layer')} and ${AI_PLURAL(es.length, 'connection')}.`,
      ...ids.map(id => { const n = I.at.get(id), sh = AI_P(n).shape; return `${AI_WORD('Tensor Layer', n)} ${elName(n)}${sh ? ` ${sh}` : ''}.`; })].join('\n');
  },
  edits: AI_MAKE_EDITS('ai.MLP', 'ai.TensorFlow'),
  motion: {
    archetype: 'sequence-cascade',
    controls: [],
    enter: (svg, _geo, opts) => AI_M_ENTER(svg, opts, 6, 1),
    interact: AI_M_INTERACT,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = AI_CLAMP(Number(t) || 0, 0, 1);
      if (u >= 0.999) { AI_M_CLEAN_REST(svg); return; }
      const nodes = [...svg.querySelectorAll('.node')];
      const hotIdx = Math.min(nodes.length - 1, Math.floor(u * nodes.length));
      nodes.forEach((el, i) => {
        el.classList.toggle('um-wave', i === hotIdx);
        AI_M_STY(el, 'opacity', i <= hotIdx ? '1' : '0.3');
      });
      AI_M_REVEAL_SCRUB(svg, u, 0.25, '.edge-g');
    },
    story(model, viewId) {
      const v = AI_VIEW(model, viewId);
      if (!v) return null;
      const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
      const steps = ids.map((id, idx) => {
        const n = I.at.get(id), sh = AI_P(n).shape;
        return { view: viewId, select: id, highlight: [id], caption: `${idx + 1}. Forward pass: ${elName(n)}${sh ? ` (${sh})` : ''}.`, duration: 2800 };
      });
      return steps.length ? { id: `nn-arch-${viewId}`, title: `${labelOr(v.title, viewId)}: forward pass`, steps } : null;
    },
  },
});

/* ============================================================================
   4. ai.mlops — MLOps Training & Deployment Pipeline
   ============================================================================ */
const AI_MLOPS_SPEC = Object.freeze(Object.assign(Object.create(null), {
  'ai.FeatureStore': { prim: 'cylinder', glyph: 'gold', tok: '--um-amber', tag: 'FEATURES' },
  'ai.Dataset': { prim: 'cylinder', glyph: 'bronze', tok: '--um-slate', tag: 'DATASET' },
  'ai.TrainStage': { prim: 'chevron', glyph: 'devops.pipeline', tok: '--um-cyan', tag: 'TRAIN' },
  'ai.EvalStage': { prim: 'chevron', glyph: 'ai.eval', tok: '--um-violet', tag: 'EVAL' },
  'ai.ModelGate': { prim: 'diamond', glyph: 'gate', tok: '--um-amber', tag: 'GATE' },
  'ai.Registry': { prim: 'openStore', glyph: 'tag', tok: '--um-cyan', tag: 'REGISTRY' },
  'ai.ServingEndpoint': { prim: 'chamfer', glyph: 'service', tok: '--um-green', tag: 'SERVING' },
  'ai.Monitor': { prim: 'win', glyph: 'alert', tok: '--um-rose', tag: 'DRIFT MONITOR' },
}));
const AI_MLOPS_RULES = {
  'mlops-metric': 'stage threshold or metric score must be finite',
  'mlops-promote': 'deployment pipeline should avoid unvalidated negative thresholds',
};

function AI_MLOPS_GEO({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = AI_BUILD_BOXES(model, view, new Set(['ai.StageGroup']));
  const shownSet = new Set(shown), P = id => (AI_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = AI_P(n), w = AI_WORD('Pipeline Stage', n);
    const meta = Object.hasOwn(AI_MLOPS_SPEC, n.type) ? AI_MLOPS_SPEC[n.type] : AI_MLOPS_SPEC['ai.TrainStage'];
    const badge = AI_HAS(p.metric) ? String(p.metric) : AI_HAS(p.version) ? String(p.version) : AI_HAS(p.slo) ? String(p.slo) : '';
    const sub = [p.cadence, p.framework, p.env].filter(AI_HAS).join(' · ');
    const d = {
      id, label: elName(n), type: n.type || 'ai.TrainStage', k: n.type === 'ai.FeatureStore' || n.type === 'ai.Dataset' ? 'database' : 'backend',
      shape: 'ai-card', prim: meta.prim, glyph: meta.glyph,
      tag: meta.tag, badge, sub,
      strokeVar: `var(${meta.tok})`, accentVar: `var(${meta.tok})`, fillVar: `color-mix(in srgb, var(${meta.tok}) 11%, var(--um-panel))`,
      aria: `${w} ${elName(n)}${badge ? ` (${badge})` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['ai-card'].size(d) };
  });
  const boxIds = new Set(boxes.map(b => b.id));
  const edges = AI_EDGE_LIST(model, view, I)
    .filter(e => AI_OBJ(e) && typeof e.id === 'string' && (shownSet.has(e.from) || boxIds.has(e.from)) && (shownSet.has(e.to) || boxIds.has(e.to)) && e.from !== e.to)
    .map(e => {
      const drift = e.type === 'ai.DriftFeedback', lw = AI_LINE_WORD('Pipeline Edge', e);
      const downDir = view.direction === 'down';
      return {
        id: e.id, _id: e.id, type: e.type || 'ai.PipelineEdge', from: e.from, to: e.to,
        label: AI_HAS(e.label) ? String(e.label) : undefined,
        style: drift ? 'dashed' : undefined,
        ...(drift ? { back: true, fromSide: downDir ? 'left' : 'bottom', toSide: downDir ? 'left' : 'bottom' } : {}),
        end: { from: 'none', to: 'arrow', ...(drift ? { dashed: true } : {}) },
        cut: 240,
        aria: `${lw}${AI_HAS(e.label) ? ' ' + e.label : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({
    nodes, edges, ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 50, rgap: 54, labelGaps: true, repair: false, reroute: false,
  }, memo);
  const legend = [
    AI_LEG('<path d="M2 3H20L26 8L20 13H2L8 8Z" fill="color-mix(in srgb, var(--um-cyan) 16%, var(--um-panel))" stroke="var(--um-cyan)" stroke-width="1.3"/>', 'CI / CT Stage', 'Train & benchmark evaluation'),
    AI_LEG('<path d="M14 2L26 8L14 14L2 8Z" fill="color-mix(in srgb, var(--um-amber) 16%, var(--um-panel))" stroke="var(--um-amber)" stroke-width="1.3"/>', 'Model Gate', 'Promotion & quality gate'),
    AI_LEG('<path d="M2 8H24" stroke="var(--um-rose)" stroke-dasharray="3 2" stroke-width="1.4"/>', 'Drift Feedback', 'Retrain trigger on data/concept drift'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return AI_SNAP_GEO({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, AI_GRID_VAL(model, view));
}

const AI_MLOPS = registerDiagramType('ai.mlops', {
  title: 'MLOps training & deployment pipeline',
  pack: AI_PACK,
  untyped: 'Pipeline Stage',
  untypedLine: 'Pipeline Edge',
  elements: [...Object.keys(AI_MLOPS_SPEC), 'ai.StageGroup'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'ai.PipelineEdge', label: 'Pipeline Edge' }, { type: 'ai.Promote', label: 'Promote' }, { type: 'ai.DriftFeedback', label: 'Drift Feedback' }],
  props: {
    ...Object.fromEntries(Object.keys(AI_MLOPS_SPEC).map(t => [t, [{ key: 'metric', label: 'Metric', kind: 'text' }, { key: 'threshold', label: 'Threshold', kind: 'number' }, { key: 'version', label: 'Version', kind: 'text' }]])),
    'ai.StageGroup': [],
  },
  boxes: (model, view) => AI_BUILD_BOXES(model, view, new Set(['ai.StageGroup'])).boxes,
  layout: AI_MLOPS_GEO,
  validate(model, view) {
    const out = [], shown = new Set(AI_ARR(view && view.nodeIds));
    AI_ARR(model && model.nodes).forEach((n, i) => {
      if (!AI_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const th = AI_P(n).threshold;
      if (th != null) {
        if (!(typeof th === 'number' && Number.isFinite(th))) {
          out.push({ level: 'error', rule: 'mlops-metric', path: `nodes[${i}].props.threshold`, ids: [n.id], message: `mlops-metric: "${elName(n)}" threshold must be finite` });
        } else if (th < 0) {
          out.push({ level: 'warning', rule: 'mlops-promote', path: `nodes[${i}].props.threshold`, ids: [n.id], message: `mlops-promote: "${elName(n)}" negative threshold ${th}` });
        }
      }
    });
    return out;
  },
  rules: AI_MLOPS_RULES,
  word: AI_WORD_HOOK('Pipeline Stage'),
  rows: AI_ROWS_HOOK(['metric', 'threshold', 'version', 'slo']),
  text: AI_TEXT_HOOK(),
  describe(model, viewId) {
    const v = AI_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = AI_EDGE_LIST(model, v, I).filter(e => AI_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: an MLOps pipeline of ${AI_PLURAL(ids.length, 'stage')} and ${AI_PLURAL(es.length, 'transition')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${AI_WORD('Pipeline Stage', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: AI_MAKE_EDITS('ai.TrainStage', 'ai.PipelineEdge'),
  motion: {
    archetype: 'timeline-sweep',
    controls: [],
    enter: (svg, _geo, opts) => AI_M_ENTER(svg, opts, -5, 1),
    interact: AI_M_INTERACT,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = AI_CLAMP(Number(t) || 0, 0, 1);
      if (u >= 0.999) { AI_M_CLEAN_REST(svg); return; }
      AI_M_REVEAL_SCRUB(svg, u, 0.3, '.node');
      AI_M_REVEAL_SCRUB(svg, u, 0.25, '.edge-g');
      AI_M_SYNC_PACKETS(svg, geo, u, u > 0.01);
    },
    story(model, viewId) {
      const v = AI_VIEW(model, viewId);
      if (!v) return null;
      const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
      const steps = ids.map((id, idx) => ({
        view: viewId, select: id, highlight: [id],
        caption: `${idx + 1}. ${AI_WORD('Pipeline Stage', I.at.get(id))}: ${elName(I.at.get(id))}.`, duration: 2900,
      }));
      return steps.length ? { id: `mlops-${viewId}`, title: `${labelOr(v.title, viewId)}: train-to-serve`, steps } : null;
    },
  },
});

/* ============================================================================
   5. ai.context-budget — Context Window & Token Budget
   ============================================================================ */
const AI_BUDGET_CAT_TOK = Object.freeze(Object.assign(Object.create(null), {
  system: 'var(--um-cyan)',
  rag: 'var(--um-violet)',
  tools: 'var(--um-amber)',
  history: 'var(--um-orange)',
  output: 'var(--um-green)',
  free: 'var(--um-slate)',
}));
const AI_BUDGET_RULES = {
  'budget-tokens': 'budget segment token counts must be non-negative finite numbers',
  'budget-overflow': 'allocated tokens should not exceed context window capacity',
};

function AI_FMT_TOK(n) {
  if (n >= 1000) return `${r2(n / 1000)}k`;
  return String(Math.round(n));
}

function AI_BUDGET_GEO({ model, view, pos }) {
  const I = AI_IDX(model), shown = [...new Set(AI_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(AI_ORD(shown, pos));
  const vp = AI_P(view);
  const items = shown.map((id, i) => {
    const n = I.at.get(id), p = AI_P(n);
    const tokens = Number.isFinite(Number(p.tokens ?? p.value)) ? Math.max(0, Number(p.tokens ?? p.value)) : 1000;
    const beforeTokens = Number.isFinite(Number(p.beforeTokens)) ? Math.max(0, Number(p.beforeTokens)) : Math.round(tokens * 0.7);
    const cat = String(p.category || 'system').toLowerCase();
    const col = Object.hasOwn(AI_BUDGET_CAT_TOK, cat) ? AI_BUDGET_CAT_TOK[cat] : AI_COLOR(i);
    return { id, n, tokens, beforeTokens, cat, col };
  });
  const totalTok = items.reduce((s, it) => s + it.tokens, 0);
  const limit = Number.isFinite(Number(vp.limit ?? vp.maxTokens)) && Number(vp.limit ?? vp.maxTokens) > 0
    ? Number(vp.limit ?? vp.maxTokens)
    : Math.max(1, totalTok);
  const denom = Math.max(limit, totalTok, 1);
  const down = view.direction === 'down';
  const gVal = AI_GRID_VAL(model, view);
  const segGap = gVal > 0 ? Math.max(4, gVal) : 4;
  const padX = 40, padY = 56;
  const barLen = Math.max(540, shown.length * 98);
  const barThick = down ? 184 : 84;
  const avail = Math.max(120, barLen - Math.max(0, items.length - 1) * segGap);
  let cursor = down ? padY : padX;
  const nodes = [], order = [];
  items.forEach((it, i) => {
    const share = it.tokens / denom;
    const beforeShare = it.beforeTokens / denom;
    const pct = (it.tokens / Math.max(1, limit)) * 100;
    const span = Math.max(36, Math.round(share * avail));
    const beforeSpan = Math.max(24, Math.round(beforeShare * avail));
    const x = down ? padX : cursor;
    const y = down ? cursor : padY;
    const w = down ? barThick : span;
    const h = down ? span : barThick;
    nodes.push({
      id: it.id, label: elName(it.n), type: it.n.type || 'ai.BudgetSegment', k: 'backend', shape: 'ai-budget',
      colorVar: it.col, pct, tokLabel: AI_FMT_TOK(it.tokens), horiz: !down,
      overflow: totalTok > limit && i === items.length - 1,
      tokens: it.tokens, beforeTokens: it.beforeTokens, beforeSpan, fullSpan: span,
      x, y, w, h, col: down ? 0 : i, row: down ? i : 0,
      aria: `${AI_WORD('Budget Segment', it.n)} ${elName(it.n)}: ${AI_FMT_TOK(it.tokens)} tokens (${r2(pct)}%)`,
    });
    order.push(it.id);
    cursor += span + segGap;
  });
  const endPos = cursor - segGap;
  const limitPos = (down ? padY : padX) + (limit / denom) * avail;
  const bounds = down
    ? { x: 0, y: 0, w: r2(padX + barThick + 120), h: r2(Math.max(endPos, limitPos) + 48) }
    : { x: 0, y: 0, w: r2(Math.max(endPos, limitPos) + 48), h: r2(padY + barThick + 68) };
  const legend = Object.entries({ system: '--um-cyan', rag: '--um-violet', tools: '--um-amber', history: '--um-orange', output: '--um-green' })
    .map(([k, tok]) => AI_LEG(`<rect x="3" y="3" width="22" height="10" rx="3" fill="color-mix(in srgb, var(${tok}) 24%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.3"/>`, k.toUpperCase(), `Context ${k} slice`));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return AI_SNAP_GEO({
    nodes, edges: [], groups: [], families: [], lanes: [],
    byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))),
    bounds, map: false, slots, legend, order,
    budget: { down, padX, padY, barThick, endPos, limitPos, limit, totalTok, overflow: totalTok > limit },
  }, gVal);
}

const AI_CONTEXT_BUDGET = registerDiagramType('ai.context-budget', {
  title: 'context window & token budget',
  pack: AI_PACK,
  untyped: 'Budget Segment',
  untypedLine: null,
  elements: [{ type: 'ai.BudgetSegment', label: 'Budget Segment' }],
  lines: [],
  props: {
    'ai.BudgetSegment': [
      { key: 'category', label: 'Category', kind: 'enum', options: ['system', 'rag', 'tools', 'history', 'output', 'free'] },
      { key: 'tokens', label: 'Tokens', kind: 'number' },
      { key: 'beforeTokens', label: 'Before Tokens', kind: 'number' },
    ],
  },
  layout: AI_BUDGET_GEO,
  draw(g) {
    const b = g.budget;
    if (!b) return { under: '', over: '' };
    const hdr = `<text x="${b.padX}" y="26" fill="var(--um-text)" style="font:700 11.5px var(--um-mono, monospace)">${esc(`CONTEXT BUDGET: ${AI_FMT_TOK(b.totalTok)} / ${AI_FMT_TOK(b.limit)} TOKENS`)}</text>`;
    const ceilColor = b.overflow ? 'var(--um-rose)' : 'var(--um-accent)';
    const ceilLine = b.down
      ? `<path d="M${b.padX - 8} ${r2(b.limitPos)}H${b.padX + b.barThick + 12}" stroke="${ceilColor}" stroke-width="1.6" stroke-dasharray="4 3"/><text x="${b.padX + b.barThick + 18}" y="${r2(b.limitPos + 4)}" fill="${ceilColor}" style="font:700 9.5px var(--um-mono, monospace)">${esc(`LIMIT ${AI_FMT_TOK(b.limit)}`)}</text>`
      : `<path d="M${r2(b.limitPos)} ${b.padY - 12}V${b.padY + b.barThick + 14}" stroke="${ceilColor}" stroke-width="1.6" stroke-dasharray="4 3"/><text x="${r2(b.limitPos)}" y="${b.padY + b.barThick + 28}" text-anchor="middle" fill="${ceilColor}" style="font:700 9.5px var(--um-mono, monospace)">${esc(`CEILING ${AI_FMT_TOK(b.limit)}`)}</text>`;
    return { under: `<g class="ai-budget-frame">${hdr}</g>`, over: `<g class="ai-budget-ceiling">${ceilLine}</g>` };
  },
  validate(model, view) {
    const out = [], shown = new Set(AI_ARR(view && view.nodeIds));
    let sum = 0;
    AI_ARR(model && model.nodes).forEach((n, i) => {
      if (!AI_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const tok = AI_P(n).tokens ?? AI_P(n).value;
      if (tok != null && !(typeof tok === 'number' && Number.isFinite(tok) && tok >= 0)) {
        out.push({ level: 'error', rule: 'budget-tokens', path: `nodes[${i}].props.tokens`, ids: [n.id], message: `budget-tokens: "${elName(n)}" tokens must be >= 0` });
      } else if (typeof tok === 'number') {
        sum += tok;
      }
    });
    const lim = AI_P(view).limit ?? AI_P(view).maxTokens;
    if (typeof lim === 'number' && Number.isFinite(lim) && lim > 0 && sum > lim) {
      out.push({ level: 'warning', rule: 'budget-overflow', path: 'views[0].props.limit', ids: [...shown], message: `budget-overflow: allocated ${sum} tokens exceeds limit ${lim}` });
    }
    return out;
  },
  rules: AI_BUDGET_RULES,
  word: AI_WORD_HOOK('Budget Segment'),
  rows: AI_ROWS_HOOK(['category', 'tokens', 'beforeTokens']),
  text: AI_TEXT_HOOK(),
  describe(model, viewId) {
    const v = AI_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a token budget breakdown across ${AI_PLURAL(ids.length, 'segment')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${AI_WORD('Budget Segment', n)} ${elName(n)}: ${AI_P(n).tokens ?? 0} tokens.`; })].join('\n');
  },
  edits: AI_MAKE_EDITS('ai.BudgetSegment', 'ai.Allocates'),
  motion: {
    archetype: 'data-morph',
    controls: ['compare'],
    enter: (svg, _geo, opts) => AI_M_ENTER(svg, opts, 0, 0.96),
    interact: AI_M_INTERACT,
    simulate(svg, geo, state) {
      if (!svg || !geo) return;
      const mode = String((state && state.mode) || 'after').toLowerCase();
      this.scrub(svg, geo, mode === 'before' ? 0 : 1);
    },
    scrub(svg, geo, rawT) {
      if (!svg) return;
      const u = AI_CLAMP(Number(rawT) || 0, 0, 1);
      if (u >= 0.999) { AI_M_CLEAN_REST(svg); return; }
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const horiz = !(geo && geo.budget && geo.budget.down);
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (!n) return;
        const ratio = n.fullSpan > 0 ? AI_CLAMP((n.beforeSpan + (n.fullSpan - n.beforeSpan) * u) / n.fullSpan, 0.25, 1) : 1;
        AI_M_STY(el, 'opacity', String(r2(0.55 + 0.45 * u)));
        AI_M_STY(el, 'transformOrigin', `${r2(n.x)}px ${r2(n.y)}px`);
        AI_M_STY(el, 'transform', horiz ? `scaleX(${r2(ratio)})` : `scaleY(${r2(ratio)})`);
      });
    },
    story(model, viewId) {
      const v = AI_VIEW(model, viewId);
      if (!v) return null;
      const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
      const steps = ids.map((id, idx) => ({
        view: viewId, select: id, highlight: [id],
        caption: `${idx + 1}. ${elName(I.at.get(id))}: ${AI_FMT_TOK(Number(AI_P(I.at.get(id)).tokens) || 0)} tokens.`, duration: 2800,
      }));
      return steps.length ? { id: `budget-${viewId}`, title: `${labelOr(v.title, viewId)}: budget breakdown`, steps } : null;
    },
  },
});

/* ============================================================================
   6. ai.eval-chart — LLM Evaluation Benchmark Matrix
   ============================================================================ */
const AI_EVAL_RULES = {
  'eval-score-range': 'evaluation score must be a finite number with ciLow <= score <= ciHigh',
};

function AI_EVAL_GEO({ model, view, pos }) {
  const I = AI_IDX(model), shown = [...new Set(AI_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(AI_ORD(shown, pos));
  const down = view.direction === 'down';
  const gVal = AI_GRID_VAL(model, view);
  const cellNodes = shown.map((id, idx) => {
    const n = I.at.get(id), p = AI_P(n);
    const mod = AI_HAS(p.model) ? String(p.model) : (n.type === 'ai.EvalModel' ? elName(n) : 'Model');
    const bench = AI_HAS(p.benchmark) ? String(p.benchmark) : (n.type === 'ai.EvalBenchmark' ? elName(n) : `Metric ${idx + 1}`);
    const score = Number.isFinite(Number(p.score ?? p.value)) ? Number(p.score ?? p.value) : 50;
    const maxScore = Number.isFinite(Number(p.maxScore)) && Number(p.maxScore) > 0 ? Number(p.maxScore) : (score <= 1 ? 1 : 100);
    const ciLow = Number.isFinite(Number(p.ciLow)) ? Number(p.ciLow) : null;
    const ciHigh = Number.isFinite(Number(p.ciHigh)) ? Number(p.ciHigh) : null;
    return { id, n, p, mod, bench, score, maxScore, ciLow, ciHigh };
  });
  const models = [...new Set(cellNodes.map(c => c.mod))];
  const benches = [...new Set(cellNodes.map(c => c.bench))];
  const bestByBench = new Map();
  benches.forEach(b => {
    const scores = cellNodes.filter(c => c.bench === b).map(c => c.score);
    bestByBench.set(b, scores.length ? maxOf(scores, 0) : 0);
  });
  const padL = 136, padT = 56, cellW = 152, cellH = 58, gapX = 12, gapY = 12;
  const occ = new Set(), nodes = [], order = [];
  cellNodes.forEach((c, idx) => {
    const mi = models.indexOf(c.mod), bi = benches.indexOf(c.bench);
    const sp = AI_OBJ(pos) && Object.hasOwn(pos, c.id) ? safePin(pos[c.id], -64, 64) : null;
    const pin = sp ? (Array.isArray(sp) ? sp : [sp.x, sp.y]) : null;
    let col = pin ? Math.max(0, Math.round(pin[0])) : (down ? mi : bi);
    let row = pin ? Math.max(0, Math.round(pin[1])) : (down ? bi : mi);
    while (occ.has(`${col}:${row}`)) row++;
    occ.add(`${col}:${row}`);
    const x = padL + col * (cellW + gapX);
    const y = padT + row * (cellH + gapY);
    const ratio = AI_CLAMP(c.score / c.maxScore, 0, 1);
    const isBest = c.score >= (bestByBench.get(c.bench) ?? Infinity) && cellNodes.filter(k => k.bench === c.bench).length > 1;
    const scoreText = `${r2(c.score)}${c.maxScore === 100 ? '%' : ''}${AI_HAS(c.p.passAtK) ? ` · ${c.p.passAtK}` : ''}`;
    nodes.push({
      id: c.id, label: elName(c.n), type: c.n.type || 'ai.EvalScore', k: 'backend', shape: 'ai-eval',
      colorVar: AI_COLOR(down ? col : row),
      ratio, isBest, scoreText,
      ciLowRatio: c.ciLow != null ? c.ciLow / c.maxScore : null,
      ciHighRatio: c.ciHigh != null ? c.ciHigh / c.maxScore : null,
      x, y, w: cellW, h: cellH, col, row,
      aria: `${AI_WORD('Eval Score', c.n)} ${elName(c.n)}: ${scoreText}${isBest ? ' (best)' : ''}`,
    });
    order.push(c.id);
    if (idx < 0) order.push(''); // unreachable guard for static check
  });
  const colHeaders = (down ? models : benches).map((lbl, i) => ({
    label: lbl, x: r2(padL + i * (cellW + gapX) + cellW / 2), y: r2(padT - 14),
  }));
  const rowHeaders = (down ? benches : models).map((lbl, i) => ({
    label: lbl, x: r2(padL - 12), y: r2(padT + i * (cellH + gapY) + cellH / 2 + 4),
  }));
  const bnds = AI_BOUNDS_OF(nodes, [], 28);
  const bounds = { x: 0, y: 0, w: Math.max(bnds.x + bnds.w, padL + colHeaders.length * (cellW + gapX) + 24), h: Math.max(bnds.y + bnds.h, padT + rowHeaders.length * (cellH + gapY) + 24) };
  const legend = [
    AI_LEG('<rect x="3" y="4" width="22" height="8" rx="3" fill="color-mix(in srgb, var(--um-cyan) 22%, var(--um-panel))" stroke="var(--um-cyan)" stroke-width="1.3"/>', 'Eval Score', 'Score bar + 95% CI whisker'),
    AI_LEG('<circle cx="14" cy="8" r="5" fill="var(--um-amber)"/>', 'Best in Benchmark', 'Top score in benchmark column'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return AI_SNAP_GEO({
    nodes, edges: [], groups: [], families: [], lanes: [],
    byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))),
    bounds, map: false, slots, legend, order,
    evalMatrix: { colHeaders, rowHeaders, padL, padT },
  }, gVal);
}
AI_EVAL_GEO.rank = false;

const AI_EVAL_CHART = registerDiagramType('ai.eval-chart', {
  title: 'LLM evaluation benchmark matrix',
  pack: AI_PACK,
  untyped: 'Eval Score',
  untypedLine: null,
  elements: [{ type: 'ai.EvalScore', label: 'Eval Score' }, { type: 'ai.EvalModel', label: 'Eval Model' }, { type: 'ai.EvalBenchmark', label: 'Eval Benchmark' }],
  lines: [],
  props: {
    'ai.EvalScore': [
      { key: 'model', label: 'Model', kind: 'text' },
      { key: 'benchmark', label: 'Benchmark', kind: 'text' },
      { key: 'score', label: 'Score', kind: 'number' },
      { key: 'ciLow', label: 'CI Low', kind: 'number' },
      { key: 'ciHigh', label: 'CI High', kind: 'number' },
      { key: 'passAtK', label: 'Pass@k', kind: 'text' },
    ],
  },
  layout: AI_EVAL_GEO,
  draw(g) {
    const em = g.evalMatrix;
    if (!em) return { under: '', over: '' };
    const ch = em.colHeaders.map(h => `<text x="${h.x}" y="${h.y}" text-anchor="middle" fill="var(--um-muted)" style="font:700 10.5px var(--um-mono, monospace)">${esc(fit(h.label, 10.5, 144))}</text>`).join('');
    const rh = em.rowHeaders.map(h => `<text x="${h.x}" y="${h.y}" text-anchor="end" fill="var(--um-text)" style="font:600 11px var(--um-sans, sans-serif)">${esc(fit(h.label, 11, 120))}</text>`).join('');
    return { under: `<g class="ai-eval-headers">${ch}${rh}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(AI_ARR(view && view.nodeIds));
    AI_ARR(model && model.nodes).forEach((n, i) => {
      if (!AI_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = AI_P(n), sc = p.score ?? p.value;
      if (sc != null && !(typeof sc === 'number' && Number.isFinite(sc))) {
        out.push({ level: 'error', rule: 'eval-score-range', path: `nodes[${i}].props.score`, ids: [n.id], message: `eval-score-range: "${elName(n)}" score must be finite` });
      } else if (typeof sc === 'number') {
        if ((typeof p.ciLow === 'number' && p.ciLow > sc) || (typeof p.ciHigh === 'number' && p.ciHigh < sc)) {
          out.push({ level: 'error', rule: 'eval-score-range', path: `nodes[${i}].props`, ids: [n.id], message: `eval-score-range: "${elName(n)}" confidence interval must bound score` });
        }
      }
    });
    return out;
  },
  rules: AI_EVAL_RULES,
  word: AI_WORD_HOOK('Eval Score'),
  rows: AI_ROWS_HOOK(['model', 'benchmark', 'score', 'passAtK']),
  text: AI_TEXT_HOOK(),
  describe(model, viewId) {
    const v = AI_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an LLM evaluation benchmark matrix of ${AI_PLURAL(ids.length, 'score')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${AI_WORD('Eval Score', n)} ${elName(n)}: ${AI_P(n).score ?? AI_P(n).value ?? 0}.`; })].join('\n');
  },
  edits: AI_MAKE_EDITS('ai.EvalScore', 'ai.Compares'),
  motion: {
    archetype: 'data-morph',
    controls: ['compare'],
    enter: (svg, _geo, opts) => AI_M_ENTER(svg, opts, 0, 0.96),
    interact: AI_M_INTERACT,
    simulate(svg, geo, state) {
      if (!svg || !geo) return;
      const mode = String((state && state.mode) || 'after').toLowerCase();
      this.scrub(svg, geo, mode === 'before' ? 0.2 : 1);
    },
    scrub(svg, geo, rawT) {
      if (!svg) return;
      const u = AI_CLAMP(Number(rawT) || 0, 0, 1);
      if (u >= 0.999) {
        AI_M_CLEAN_REST(svg);
        svg.querySelectorAll('.ai-eval .n-accent[data-full-w]').forEach(bar => {
          const fw = bar.getAttribute('data-full-w');
          if (fw) bar.setAttribute('width', fw);
        });
        return;
      }
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        AI_M_STY(el, 'opacity', String(r2(0.4 + 0.6 * u)));
        const bar = el.querySelector('.n-accent[data-full-w]');
        if (bar && n) {
          const fw = Number(bar.getAttribute('data-full-w')) || 8;
          bar.setAttribute('width', String(r2(Math.max(2, fw * (0.15 + 0.85 * u)))));
        }
      });
    },
    story(model, viewId) {
      const v = AI_VIEW(model, viewId);
      if (!v) return null;
      const I = AI_IDX(model), ids = AI_ARR(v.nodeIds).filter(id => I.at.has(id));
      const steps = ids.slice(0, 6).map((id, idx) => ({
        view: viewId, select: id, highlight: [id],
        caption: `${idx + 1}. ${elName(I.at.get(id))}: score ${AI_P(I.at.get(id)).score ?? 0}.`, duration: 2600,
      }));
      return steps.length ? { id: `eval-${viewId}`, title: `${labelOr(v.title, viewId)}: model benchmark tour`, steps } : null;
    },
  },
});

export { AI_PACK, AI_AGENT_GRAPH, AI_RAG_PIPELINE, AI_NN_ARCH, AI_MLOPS, AI_CONTEXT_BUDGET, AI_EVAL_CHART };
