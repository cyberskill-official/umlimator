import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit } from '../core/text.js';
import { SHAPE, r2 } from '../draw/shapes.js';
import { TYPED_SHAPES, minOf, maxOf, safeNum, safePin } from '../typed/draw.js';

/* ---------- Extended Quantitative & BI Charts Pack (umlimator/charts2) ----------
   Registers 9 chart diagram types:
   - chart.ridgeline   Ridgeline / Joyplot Density Curves
   - chart.upset       UpSet Set-Intersection Matrix
   - chart.calendar    Calendar Heatmap Grid
   - chart.candlestick Financial OHLC Candlestick Chart
   - chart.parallel    Parallel Coordinates Multi-Variate Plot
   - chart.marimekko   Marimekko / Mosaic Variable-Width Chart
   - chart.alluvial    Alluvial Multi-Stage Flow Chart
   - chart.forest      Meta-Analysis Forest Plot
   - chart.hexmap      Hexbin / Tile Grid Map
   Zero literal colors: all styling uses CSS custom properties (var(--um-*)). */

const CH2_PACK = 'charts2';
const CH2_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const CH2_ARR = x => (Array.isArray(x) ? x : []);
const CH2_HAS = x => x != null && String(x).trim() !== '';
const CH2_P = x => (CH2_OBJ(x && x.props) ? x.props : {});
const CH2_NUM = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : Number.isFinite(Number(v)) && v !== '' && v !== null ? Number(v) : d);
const CH2_CLAMP = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const CH2_PALETTE = [
  'var(--um-chart-1, var(--um-cyan))',
  'var(--um-chart-2, var(--um-green))',
  'var(--um-chart-3, var(--um-violet))',
  'var(--um-chart-4, var(--um-amber))',
  'var(--um-chart-5, var(--um-rose))',
  'var(--um-chart-6, var(--um-orange))',
  'var(--um-chart-7, var(--um-fuchsia))',
  'var(--um-chart-8, var(--um-slate))',
];
const CH2_color = i => CH2_PALETTE[((i % CH2_PALETTE.length) + CH2_PALETTE.length) % CH2_PALETTE.length];
const CH2_plural = (k, w) => `${k} ${k === 1 ? w : w === 'series' ? 'series' : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;

const CH2_idx = model => {
  const at = new Map();
  const edges = [];
  CH2_ARR(model && model.nodes).forEach(n => {
    if (CH2_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n);
  });
  CH2_ARR(model && model.edges).forEach(e => {
    if (CH2_OBJ(e) && typeof e.id === 'string') edges.push(e);
  });
  return { at, edges };
};

const CH2_view = (model, view) => {
  if (CH2_OBJ(view)) return view;
  const vs = CH2_ARR(model && model.views);
  return vs.find(v => CH2_OBJ(v) && v.id === view) || vs[0] || null;
};

const CH2_edgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);

const CH2_word = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);

const CH2_wordHook = untyped => (model, id) => {
  const n = CH2_idx(model).at.get(id);
  return n ? CH2_word(untyped, n) : null;
};

const CH2_rowsHook = keys => (model, _view, id) => {
  const n = CH2_idx(model).at.get(id);
  if (!n) return null;
  const p = CH2_P(n);
  const rows = keys
    .filter(k => p[k] != null && String(p[k]).trim() !== '')
    .map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : CH2_OBJ(p[k]) ? JSON.stringify(p[k]) : p[k]}`);
  return rows.length ? rows : null;
};

const CH2_textHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...CH2_idx(model).edges];
  const e = edges.find(x => CH2_OBJ(x) && (x.id === id || x._id === id));
  if (!e) return null;
  const v = CH2_P(e).value;
  return CH2_HAS(e.label) ? String(e.label) : v != null ? String(v) : null;
};

const CH2_freeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'item').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'item';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};

const CH2_gridVal = (model, view) => (view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0);
const CH2_snap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));

function CH2_hit(a, b) {
  return a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
}

function CH2_applyPins(nodes, view, pos, bounds) {
  const layoutPins = CH2_OBJ(view && view.layout) ? view.layout : null;
  const posPins = CH2_OBJ(pos) ? pos : null;
  let changed = false;
  nodes.forEach((n, idx) => {
    const raw = (layoutPins && Object.hasOwn(layoutPins, n.id) ? layoutPins[n.id] : null)
      || (posPins && Object.hasOwn(posPins, n.id) ? posPins[n.id] : null);
    if (!raw) return;
    const sp0 = safePin(raw, -64, 64);
    if (!sp0) return;
    const sp = Array.isArray(sp0) ? sp0 : [sp0.x, sp0.y];
    const pc = sp[0], pr = sp[1];
    const baseCol = Number.isFinite(n.col) ? n.col : 0;
    const baseRow = Number.isFinite(n.row) ? n.row : idx;
    if (pc === baseCol && pr === baseRow) return;
    changed = true;
    const origX = n.x, origY = n.y;
    let nx = Math.max(16, r2(n.x + (pc - baseCol) * 44));
    let ny = Math.max(16, r2(n.y + (pr - baseRow) * 38));
    if (nx === origX && ny === origY) ny = origY + 38;
    const others = nodes.filter(o => o !== n);
    let guard = 0;
    while (others.some(o => CH2_hit({ x: nx, y: ny, w: n.w, h: n.h }, o)) && guard < 40) {
      ny = r2(ny + 36);
      guard++;
    }
    n.x = nx;
    n.y = ny;
    n.col = pc;
    n.row = pr;
  });
  if (!changed) return bounds;
  const maxX = Math.max(bounds.w, maxOf(nodes.map(n => n.x + n.w + 24), bounds.w));
  const maxY = Math.max(bounds.h, maxOf(nodes.map(n => n.y + n.h + 24), bounds.h));
  return { x: bounds.x, y: bounds.y, w: r2(maxX), h: r2(maxY) };
}

function CH2_snapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({
    ...n,
    x: CH2_snap(n.x, g),
    y: CH2_snap(n.y, g),
    w: Math.max(g, CH2_snap(n.w, g)),
    h: Math.max(g, CH2_snap(n.h, g)),
  }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = CH2_ARR(geo.families).map(f => ({
    ...f,
    x: CH2_snap(f.x, g),
    y: CH2_snap(f.y, g),
    w: Math.max(g, CH2_snap(f.w, g)),
    h: Math.max(g, CH2_snap(f.h, g)),
  }));
  const bounds = {
    x: CH2_snap(geo.bounds.x, g),
    y: CH2_snap(geo.bounds.y, g),
    w: Math.max(g, CH2_snap(geo.bounds.w, g)),
    h: Math.max(g, CH2_snap(geo.bounds.h, g)),
  };
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: CH2_snap(n.x + n.w / 2, g), y: CH2_snap(n.y + n.h / 2, g) }));
  return { ...geo, nodes, byId, families, bounds, slots };
}

const CH2_leg = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const CH2_ord = (shown, pos) => {
  const idx = new Map(shown.map((id, i) => [id, i]));
  return (a, b) => {
    const pa = CH2_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null;
    const pb = CH2_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[0] - pb[0]) || (pa[1] - pb[1]) || ((idx.get(a) ?? 0) - (idx.get(b) ?? 0));
    return (idx.get(a) ?? 0) - (idx.get(b) ?? 0);
  };
};

function CH2_edits(defaultNode, defaultProps, defaultLine = null) {
  return {
    add(model, view, entry, label) {
      const V = CH2_view(model, view);
      if (!V) return null;
      const type = (entry && entry.type) || defaultNode;
      const id = CH2_freeId(model, type.split('.').pop());
      const extra = CH2_OBJ(entry && entry.props) ? entry.props : {};
      return [{ op: 'add', element: { id, type, label: CH2_HAS(label) ? label : kindWord(type), props: { ...defaultProps, ...extra } }, view: V.id }];
    },
    connect(model, _view, from, to, _at, line) {
      if (!defaultLine) return null;
      if (from === to) return null;
      const I = CH2_idx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must exist' };
      return [{ op: 'add', element: { id: CH2_freeId(model, `${from}-${to}`), type: (line && line.type) || defaultLine, from, to, props: { value: 10 } } }];
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      return [{ op: 'set', id, path: 'label', value: s || id }];
    },
    remove(model, view, ids, fromModel) {
      const V = CH2_view(model, view);
      const raw = CH2_ARR(ids).filter(Boolean);
      if (!V || !raw.length) return null;
      if (fromModel) return raw.map(id => ({ op: 'delete', id }));
      const edgeIds = Array.isArray(V.edges) ? null : new Set(CH2_ARR(model && model.edges).map(e => e && e.id));
      const list = edgeIds ? raw.filter(id => !edgeIds.has(id)) : raw;
      return list.length ? list.map(id => ({ op: 'hide', id, view: V.id })) : null;
    },
    moveTo(model, view, id, at) {
      const V = CH2_view(model, view);
      if (!V || !CH2_OBJ(at)) return null;
      const cur = V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0];
      const next = Array.isArray(at.by)
        ? [cur[0] + at.by[0], cur[1] + at.by[1]]
        : Array.isArray(at.pt)
          ? [Math.round(at.pt[0] / 80), Math.round(at.pt[1] / 60)]
          : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

function CH2_rrect(x, y, w, h, r) {
  const [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r];
  const mx = Math.min(w / 2, h / 2);
  const ra = CH2_CLAMP(a, 0, mx), rb = CH2_CLAMP(b, 0, mx), rc = CH2_CLAMP(c, 0, mx), rd = CH2_CLAMP(d, 0, mx);
  const A = (q, X, Y) => (q > 0 ? `A${r2(q)} ${r2(q)} 0 0 1 ${r2(X)} ${r2(Y)}` : '');
  return `M${r2(x + ra)} ${r2(y)}H${r2(x + w - rb)}${A(rb, x + w, y + rb)}V${r2(y + h - rc)}${A(rc, x + w - rc, y + h)}H${r2(x + rd)}${A(rd, x, y + h - rd)}V${r2(y + ra)}${A(ra, x + ra, y)}Z`;
}

const CH2_mClamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const CH2_mSty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const CH2_mWaapi = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);

function CH2_mEnter(svg, opts, duration = 420) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.node,.family').forEach((el, i) => {
    const a = CH2_mWaapi(el, [{ opacity: 0, transform: 'scale(0.95)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 20, 320), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}

function CH2_mAmbient(svg, _geo, opts) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.node .n-accent').forEach((el, i) => {
    const a = CH2_mWaapi(el, [{ opacity: 0.72 }, { opacity: 1 }, { opacity: 0.72 }], { duration: 2400, delay: (i % 6) * 180, iterations: Infinity, easing: 'ease-in-out' });
    if (a) anims.push(a);
  });
  return anims;
}

function CH2_mSimulate(svg, geo, opts) {
  if (!svg) return;
  const active = Boolean(opts && opts.active);
  const mode = (opts && opts.mode) || 'trace';
  const nodes = (geo && geo.nodes) || [];
  svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
    el.classList.toggle('um-wave', active && (mode !== 'fault' || i === nodes.length - 1));
    CH2_mSty(el, 'opacity', active ? '1' : '');
  });
}

function CH2_mFocusInteract(svg, _geo, targetId, active) {
  if (!svg) return;
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', Boolean(active && targetId && id === targetId));
    CH2_mSty(el, 'opacity', !active || !targetId ? '' : (id === targetId ? '1' : '0.35'));
  });
}

/* ---------- Custom 3-Tier SVG Shapes (.n-mask, .n-body, .n-accent) ---------- */
SHAPE['ch2-rect'] = {
  draw(n) {
    const { x, y, w, h } = n;
    const col = n.colorVar || 'var(--um-accent)';
    const fill = n.fillVar || `color-mix(in srgb, ${col} 22%, var(--um-panel))`;
    const rSpec = n.barDir === 'up' ? [5, 5, 0, 0] : n.barDir === 'right' ? [0, 5, 5, 0] : (n.rx ?? 3);
    const bodyPath = Array.isArray(rSpec) ? CH2_rrect(x, y, w, h, rSpec) : null;
    const maskEl = bodyPath
      ? `<path d="${bodyPath}" class="n-mask"/>`
      : `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${rSpec}" class="n-mask"/>`;
    const bodyEl = bodyPath
      ? `<path d="${bodyPath}" class="n-body" fill="${fill}" stroke="${col}"/>`
      : `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${rSpec}" class="n-body" fill="${fill}" stroke="${col}"/>`;
    let accentEl = '';
    if (n.stageRail) {
      accentEl = n.stageRail === 'horiz'
        ? `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="4" rx="1.5" class="n-det n-accent" fill="${col}" stroke="none"/>`
        : `<rect x="${r2(x)}" y="${r2(y)}" width="4" height="${r2(h)}" rx="1.5" class="n-det n-accent" fill="${col}" stroke="none"/>`;
    } else if (n.barDir === 'up') {
      accentEl = `<path d="M${r2(x + 2)} ${r2(y + 1.5)}H${r2(x + w - 2)}" class="n-det n-accent" stroke="${col}" stroke-width="2.2"/>`;
    } else if (n.barDir === 'right') {
      accentEl = `<path d="M${r2(x + w - 1.5)} ${r2(y + 2)}V${r2(y + h - 2)}" class="n-det n-accent" stroke="${col}" stroke-width="2.2"/>`;
    } else if (n.calCell) {
      accentEl = n.peakDay
        ? `<circle cx="${r2(x + w - 4.5)}" cy="${r2(y + 4.5)}" r="2" class="n-det n-accent" fill="${col}" stroke="none"/>`
        : `<path d="M${r2(x + 2.5)} ${r2(y + 2)}H${r2(x + w - 2.5)}" class="n-det n-accent" stroke="${col}" stroke-width="1.3" opacity="0.65"/>`;
    } else if (n.tileTag) {
      accentEl = `<rect x="${r2(x + 1)}" y="${r2(y + 1)}" width="${r2(Math.max(2, w - 2))}" height="${r2(Math.min(4.5, h * 0.18))}" rx="1.2" class="n-det n-accent" fill="${col}" stroke="none" opacity="0.75"/>`;
    } else {
      accentEl = `<path d="M${r2(x + 3)} ${r2(y + 2)}H${r2(x + w - 3)}" class="n-det n-accent" stroke="${col}" stroke-width="1.6"/>`;
    }
    const subEl = n.subLabel && w >= 40 && h >= 30
      ? `<text x="${r2(n.tx ?? x + w / 2)}" y="${r2((n.ty ?? y + h / 2) + 12)}" text-anchor="${n.anchor || 'middle'}" class="n-sub" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${esc(fit(n.subLabel, 9, Math.max(12, w - 8)))}</text>`
      : '';
    const textY = n.subLabel && w >= 40 && h >= 30 ? (n.ty ?? y + h / 2) - 2 : (n.ty ?? y + h / 2 + 4);
    return `<g class="node ch2-rect" data-id="${esc(n.id)}" data-shape="ch2-rect" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + maskEl + bodyEl + accentEl
      + (n.innerSvg || '')
      + (n.showText !== false && w >= 26 && h >= 14 ? `<text x="${r2(n.tx ?? x + w / 2)}" y="${r2(textY)}" text-anchor="${n.anchor || 'middle'}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 ${n.px || 10.5}px var(--um-sans, sans-serif)">${esc(fit(labelOr(n.display, elName(n)), n.px || 10.5, Math.max(12, w - 8)))}</text>${subEl}` : '')
      + `</g>`;
  },
};

SHAPE['ch2-ridge'] = {
  draw(n) {
    const { x, y, w, h } = n;
    const col = n.colorVar || 'var(--um-accent)';
    const fill = `color-mix(in srgb, ${col} 26%, var(--um-panel))`;
    const lift = Number.isFinite(n.ridgeLift) ? n.ridgeLift : 18;
    const baseY = y + h;
    const pts = Array.isArray(n.pts) && n.pts.length >= 2 ? n.pts : [0.1, 0.35, 0.85, 1, 0.65, 0.25, 0.08];
    const crest = TYPED_SHAPES.sparkPath(pts, x, y - lift, w, h + lift - 2);
    const closed = `${crest}L${r2(x + w)} ${r2(baseY)}H${r2(x)}Z`;
    const peakX = n.peakX ?? x + w * 0.5;
    const peakY = n.peakY ?? y - lift + 2;
    return `<g class="node ch2-ridge" data-id="${esc(n.id)}" data-shape="ch2-ridge" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + `<path d="${closed}" class="n-mask"/>`
      + `<path d="${closed}" class="n-body" fill="${fill}" stroke="var(--um-border)"/>`
      + `<path d="${crest}" class="n-det n-accent" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
      + `<circle cx="${r2(peakX)}" cy="${r2(peakY)}" r="2.6" fill="${col}"/>`
      + `<line x1="${r2(x)}" y1="${r2(baseY)}" x2="${r2(x + w)}" y2="${r2(baseY)}" stroke="var(--um-border-2)" stroke-width="1"/>`
      + `<text x="${r2(x - 10)}" y="${r2(baseY - 4)}" text-anchor="end" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 10.5, 86))}</text>`
      + `</g>`;
  },
};

SHAPE['ch2-candle'] = {
  draw(n) {
    const { x, y, w, h } = n;
    const cx = x + w / 2;
    const bull = n.bull !== false;
    const col = bull ? 'var(--um-green)' : 'var(--um-rose)';
    const fill = bull ? `color-mix(in srgb, var(--um-green) 26%, var(--um-panel))` : `color-mix(in srgb, var(--um-rose) 65%, var(--um-panel))`;
    const bw = Math.max(8, w - 4);
    const bx = cx - bw / 2;
    const by = Number.isFinite(n.bodyY) ? n.bodyY : y + h * 0.25;
    const bh = Math.max(4, Number.isFinite(n.bodyH) ? n.bodyH : h * 0.5);
    const bodyPath = CH2_rrect(bx, by, bw, bh, 1.5);
    return `<g class="node ch2-candle" data-id="${esc(n.id)}" data-shape="ch2-candle" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + `<rect x="${r2(bx)}" y="${r2(y)}" width="${r2(bw)}" height="${r2(h)}" rx="2" class="n-mask"/>`
      + `<line x1="${r2(cx)}" y1="${r2(y)}" x2="${r2(cx)}" y2="${r2(by)}" class="n-det n-accent" stroke="${col}" stroke-width="1.8"/>`
      + `<line x1="${r2(cx)}" y1="${r2(by + bh)}" x2="${r2(cx)}" y2="${r2(y + h)}" class="n-det" stroke="${col}" stroke-width="1.8"/>`
      + `<path d="${bodyPath}" class="n-body" fill="${fill}" stroke="${col}" stroke-width="1.6"/>`
      + `</g>`;
  },
};

SHAPE['ch2-forest'] = {
  draw(n) {
    const { x, y, w, h } = n;
    const cy = y + h / 2;
    const col = n.colorVar || 'var(--um-accent)';
    const isSummary = Boolean(n.isSummary);
    const effX = Number.isFinite(n.effX) ? n.effX : x + w * 0.5;
    const loX = Number.isFinite(n.loX) ? n.loX : x + w * 0.25;
    const hiX = Number.isFinite(n.hiX) ? n.hiX : x + w * 0.75;
    const sz = CH2_CLAMP(Number(n.boxSz) || 10, 6, Math.min(18, h - 4));
    let bodyEl, accentEl;
    if (isSummary) {
      const dh = Math.max(7, sz * 0.65);
      const dPath = `M${r2(loX)} ${r2(cy)}L${r2(effX)} ${r2(cy - dh)}L${r2(hiX)} ${r2(cy)}L${r2(effX)} ${r2(cy + dh)}Z`;
      bodyEl = `<path d="${dPath}" class="n-body" fill="color-mix(in srgb, ${col} 35%, var(--um-panel))" stroke="${col}" stroke-width="1.8"/>`;
      accentEl = `<line x1="${r2(effX)}" y1="${r2(cy - dh)}" x2="${r2(effX)}" y2="${r2(cy + dh)}" class="n-det n-accent" stroke="${col}" stroke-width="1.6"/>`;
    } else {
      const half = sz / 2;
      bodyEl = `<rect x="${r2(effX - half)}" y="${r2(cy - half)}" width="${r2(sz)}" height="${r2(sz)}" rx="1.5" class="n-body" fill="color-mix(in srgb, ${col} 42%, var(--um-panel))" stroke="${col}" stroke-width="1.6"/>`;
      accentEl = `<path d="M${r2(loX)} ${r2(cy)}H${r2(hiX)}M${r2(loX)} ${r2(cy - 3.5)}V${r2(cy + 3.5)}M${r2(hiX)} ${r2(cy - 3.5)}V${r2(cy + 3.5)}" class="n-det n-accent" stroke="${col}" stroke-width="1.6"/>`;
    }
    return `<g class="node ch2-forest" data-id="${esc(n.id)}" data-shape="ch2-forest" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-mask"/>`
      + accentEl + bodyEl
      + `</g>`;
  },
};

function CH2_hexPath(cx, cy, r, flat = false) {
  const pts = [];
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 180) * (60 * k + (flat ? 0 : 30));
    pts.push(`${r2(cx + r * Math.cos(a))} ${r2(cy + r * Math.sin(a))}`);
  }
  return 'M' + pts.join('L') + 'Z';
}

SHAPE['ch2-hex'] = {
  draw(n) {
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
    const R = Number.isFinite(n.hexR) ? n.hexR : 28;
    const flat = Boolean(n.flatHex);
    const col = n.colorVar || 'var(--um-accent)';
    const fill = n.fillVar || `color-mix(in srgb, ${col} 24%, var(--um-panel))`;
    const outer = CH2_hexPath(cx, cy, R, flat);
    const inner = CH2_hexPath(cx, cy, Math.max(8, R - 4.5), flat);
    const code = n.code || elName(n);
    return `<g class="node ch2-hex" data-id="${esc(n.id)}" data-shape="ch2-hex" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + `<path d="${outer}" class="n-mask"/>`
      + `<path d="${outer}" class="n-body" fill="${fill}" stroke="${col}" stroke-width="1.6"/>`
      + `<path d="${inner}" class="n-det n-accent" fill="none" stroke="${col}" stroke-width="0.9" opacity="0.55"/>`
      + `<text x="${r2(cx)}" y="${r2(n.subLabel ? cy - 1 : cy + 3.5)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:700 10.5px var(--um-sans, sans-serif)">${esc(fit(code, 10.5, R * 1.4))}</text>`
      + (n.subLabel ? `<text x="${r2(cx)}" y="${r2(cy + 11)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:600 8.5px var(--um-mono, monospace)">${esc(fit(n.subLabel, 8.5, R * 1.4))}</text>` : '')
      + `</g>`;
  },
};

/* ============================================================================
   1. chart.ridgeline — Ridgeline / Joyplot Density Curves
   ============================================================================ */
function CH2_ridgelineGeo({ model, view, pos }) {
  const I = CH2_idx(model), shown = [...new Set(CH2_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(CH2_ord(shown, pos));
  const down = view && view.direction === 'down';
  const padL = 104, padT = 42, plotW = 380, rowH = 34, rowGap = down ? 18 : 10, lift = 22;
  const parsed = shown.map((id, i) => {
    const n = I.at.get(id), p = CH2_P(n);
    let vals = Array.isArray(p.values) ? p.values.map(v => CH2_NUM(v, 0)).filter(Number.isFinite) : [];
    if (vals.length < 2) {
      const peakPos = 0.25 + ((i % 5) * 0.14);
      vals = Array.from({ length: 15 }, (_, k) => {
        const u = k / 14;
        return r2(Math.exp(-Math.pow((u - peakPos) / 0.18, 2)) * (0.7 + (i % 3) * 0.15) + 0.04);
      });
    }
    const maxV = Math.max(1e-6, maxOf(vals, 1));
    const maxVal = maxOf(vals, 0);
    const maxIdx = vals.indexOf(maxVal);
    return { id, n, vals, maxV, maxIdx, peak: Number.isFinite(Number(p.peak)) ? Number(p.peak) : r2(maxVal), group: p.group };
  });
  const nodes = [];
  parsed.forEach((item, i) => {
    const y = padT + i * (rowH + rowGap);
    const col = CH2_color(i);
    const span = Math.max(1, item.vals.length - 1);
    const peakX = padL + (item.maxIdx / span) * plotW;
    const peakY = y - lift + 2;
    nodes.push({
      id: item.id, label: elName(item.n), type: item.n.type || 'chart.Ridge', k: 'backend', shape: 'ch2-ridge',
      colorVar: col, pts: item.vals, ridgeLift: lift, peakX, peakY,
      x: padL, y, w: plotW, h: rowH, col: 0, row: i,
      aria: `${CH2_word('Ridge', item.n)} ${elName(item.n)}, peak ${item.peak}`,
    });
  });
  const totalH = padT + Math.max(1, parsed.length) * (rowH + rowGap) + 34;
  const bounds = CH2_applyPins(nodes, view, pos, { x: 0, y: 0, w: r2(padL + plotW + 36), h: r2(totalH) });
  const legend = [CH2_leg('<path d="M2 13C7 13 9 3 14 3C19 3 21 13 26 13Z" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Density ridge', 'Smoothed distribution profile across domain')];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CH2_snapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, ridgeline: { padL, padT, plotW, totalH: bounds.h - 32 } }, CH2_gridVal(model, view));
}
CH2_ridgelineGeo.rank = false;

registerDiagramType('chart.ridgeline', {
  title: 'ridgeline density chart',
  pack: CH2_PACK,
  untyped: 'Ridge',
  untypedLine: null,
  elements: [{ type: 'chart.Ridge', label: 'Density Ridge' }],
  lines: [],
  props: {
    'chart.Ridge': [
      { key: 'values', label: 'Density Values', kind: 'array' },
      { key: 'peak', label: 'Peak Value', kind: 'number' },
      { key: 'group', label: 'Group', kind: 'text' },
    ],
  },
  layout: CH2_ridgelineGeo,
  draw(g) {
    if (!g.ridgeline) return { under: '', over: '' };
    const { padL, padT, plotW, totalH } = g.ridgeline;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f, idx) => {
      const tx = r2(padL + f * plotW);
      return `<line x1="${tx}" y1="${padT - 14}" x2="${tx}" y2="${totalH}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="3 3"/>`
        + `<text x="${tx}" y="${totalH + 16}" text-anchor="middle" fill="var(--um-muted)" style="font:500 9.5px var(--um-mono, monospace)">${idx * 25}%</text>`;
    }).join('');
    return { under: `<g class="ch2-ridge-grid">${ticks}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH2_ARR(view && view.nodeIds));
    CH2_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH2_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const v = CH2_P(n).values;
      if (v != null && (!Array.isArray(v) || v.length < 2 || v.some(x => typeof x !== 'number' || !Number.isFinite(x) || x < 0))) {
        out.push({ level: 'warning', rule: 'ridgeline-values', path: `nodes[${i}].props.values`, ids: [n.id], message: `ridgeline-values: "${elName(n)}" density values should be >= 2 non-negative finite numbers` });
      }
    });
    return out;
  },
  rules: { 'ridgeline-values': 'ridgeline series values should contain at least 2 non-negative finite numbers' },
  word: CH2_wordHook('Ridge'),
  rows: CH2_rowsHook(['peak', 'group']),
  text: CH2_textHook(),
  describe(model, viewId) {
    const v = CH2_ARR(model && model.views).find(x => CH2_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CH2_idx(model), ids = CH2_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a ridgeline density chart of ${CH2_plural(ids.length, 'series')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH2_P(n); return `${CH2_word('Ridge', n)} ${elName(n)}${p.group ? ` (${p.group})` : ''}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return CH2_mEnter(svg, opts, 440); },
    ambient: CH2_mAmbient,
    interact: CH2_mFocusInteract,
    simulate: CH2_mSimulate,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = CH2_mClamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const idxMap = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = byId.get(id);
        if (reset || !n) {
          CH2_mSty(el, 'opacity', '1');
          CH2_mSty(el, 'transform', '');
          CH2_mSty(el, 'transformOrigin', '');
          return;
        }
        const f = CH2_mClamp01((u - (idxMap.get(id) || 0) * 0.55) / 0.4);
        CH2_mSty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
        CH2_mSty(el, 'transformOrigin', `${r2(n.x + n.w / 2)}px ${r2(n.y + n.h)}px`);
        CH2_mSty(el, 'transform', `scaleY(${r2(0.08 + 0.92 * f)})`);
      });
    },
    story(model, viewId) {
      const I = CH2_idx(model), v = CH2_view(model, viewId);
      const ids = CH2_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const mid = ids[Math.floor(ids.length / 2)], last = ids[ids.length - 1];
      return {
        id: `${(v && v.id) || 'ridgeline'}-shift`,
        title: `${labelOr(v && v.title, 'Ridgeline')} — Distribution Shift`,
        steps: [
          { focus: [ids[0]], title: 'Baseline Cohort', caption: `Starting density profile for ${elName(I.at.get(ids[0]))}.` },
          ...(mid !== ids[0] ? [{ focus: [mid], title: 'Mid-Period Shift', caption: `Modal shift observed in ${elName(I.at.get(mid))}.` }] : []),
          ...(last !== ids[0] ? [{ focus: [last], title: 'Latest Distribution', caption: `Current distribution spread for ${elName(I.at.get(last))}.` }] : []),
        ],
      };
    },
  },
  edits: CH2_edits('chart.Ridge', { values: [0.1, 0.4, 0.9, 0.6, 0.2], peak: 0.9 }),
});

/* ============================================================================
   2. chart.upset — UpSet Set-Intersection Matrix
   ============================================================================ */
function CH2_upsetGeo({ model, view, pos }) {
  const I = CH2_idx(model), shown = [...new Set(CH2_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(CH2_ord(shown, pos));
  const setNodes = [], interNodes = [];
  shown.forEach(id => {
    const n = I.at.get(id), p = CH2_P(n);
    if (n.type === 'chart.Intersection' || Array.isArray(p.sets)) interNodes.push({ id, n, p });
    else setNodes.push({ id, n, p });
  });
  const setIds = new Set(setNodes.map(s => s.id));
  const maxSetSz = Math.max(1, maxOf(setNodes.map(s => Math.max(1, CH2_NUM(s.p.size ?? s.p.value, 10))), 1));
  const maxIntSz = Math.max(1, maxOf(interNodes.map(it => Math.max(1, CH2_NUM(it.p.size ?? it.p.value, 5))), 1));
  const setLabelW = 92, setBarMaxW = 110, colW = 44, rowH = 30, topBarMaxH = 128, padT = 36, padL = 16;
  const matrixLeft = padL + setLabelW + setBarMaxW + 18;
  const matrixTop = padT + topBarMaxH + 22;
  const nodes = [], matrixCols = [];

  setNodes.forEach((s, ri) => {
    const sz = Math.max(1, CH2_NUM(s.p.size ?? s.p.value, 10));
    const bw = Math.max(24, (sz / maxSetSz) * setBarMaxW);
    const x = matrixLeft - 18 - bw;
    const y = matrixTop + ri * rowH + 3;
    nodes.push({
      id: s.id, label: elName(s.n), type: s.n.type || 'chart.Set', k: 'backend', shape: 'ch2-rect',
      colorVar: CH2_color(ri), display: String(r2(sz)), showText: false, barDir: 'right',
      x: r2(x), y: r2(y), w: r2(bw), h: rowH - 6, col: 0, row: ri,
      aria: `${CH2_word('Set', s.n)} ${elName(s.n)}, size ${r2(sz)}`,
    });
  });

  interNodes.forEach((it, ci) => {
    const sz = Math.max(1, CH2_NUM(it.p.size ?? it.p.value, 5));
    const bh = Math.max(24, (sz / maxIntSz) * topBarMaxH);
    const x = matrixLeft + ci * colW + 6;
    const y = padT + topBarMaxH - bh;
    const members = CH2_ARR(it.p.sets).filter(sid => setIds.has(sid));
    nodes.push({
      id: it.id, label: elName(it.n), type: it.n.type || 'chart.Intersection', k: 'frontend', shape: 'ch2-rect',
      colorVar: CH2_color(ci + setNodes.length), display: String(r2(sz)), showText: false, barDir: 'up',
      x: r2(x), y: r2(y), w: colW - 12, h: r2(bh), col: ci + 1, row: 0,
      aria: `${CH2_word('Intersection', it.n)} ${elName(it.n)}, size ${r2(sz)}`,
    });
    const cx = r2(matrixLeft + ci * colW + colW / 2);
    const rowIdxs = members.map(sid => setNodes.findIndex(s => s.id === sid)).filter(r => r >= 0).sort((a, b) => a - b);
    matrixCols.push({ id: it.id, cx, sz: r2(sz), topY: r2(y), col: CH2_color(ci + setNodes.length), rowIdxs });
  });

  const matrixW = Math.max(140, interNodes.length * colW);
  const matrixH = Math.max(60, setNodes.length * rowH);
  const totalW = matrixLeft + matrixW + 28;
  const totalH = matrixTop + matrixH + 30;
  const bounds = CH2_applyPins(nodes, view, pos, { x: 0, y: 0, w: r2(totalW), h: r2(totalH) });
  const legend = [
    CH2_leg('<rect x="2" y="4" width="22" height="8" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.3"/>', 'Set size', 'Total members in each set'),
    CH2_leg('<circle cx="8" cy="8" r="3.2" fill="var(--um-violet)"/><line x1="8" y1="8" x2="20" y2="8" stroke="var(--um-violet)" stroke-width="2"/><circle cx="20" cy="8" r="3.2" fill="var(--um-violet)"/>', 'Intersection', 'Active set-membership column'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CH2_snapGeo({
    nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))),
    bounds, map: false, slots, legend, order: shown,
    upset: { setNodes: setNodes.map((s, ri) => ({ id: s.id, label: elName(s.n), sz: r2(CH2_NUM(s.p.size ?? s.p.value, 10)), cy: r2(matrixTop + ri * rowH + rowH / 2) })), matrixCols, matrixLeft, matrixTop, rowH, colW, setLabelW, padL },
  }, CH2_gridVal(model, view));
}
CH2_upsetGeo.rank = false;

registerDiagramType('chart.upset', {
  title: 'UpSet set-intersection chart',
  pack: CH2_PACK,
  untyped: 'Set',
  untypedLine: null,
  elements: [{ type: 'chart.Set', label: 'Set' }, { type: 'chart.Intersection', label: 'Intersection' }],
  lines: [],
  props: {
    'chart.Set': [{ key: 'size', label: 'Set Size', kind: 'number' }],
    'chart.Intersection': [{ key: 'sets', label: 'Member Sets', kind: 'array' }, { key: 'size', label: 'Intersection Size', kind: 'number' }],
  },
  layout: CH2_upsetGeo,
  draw(g) {
    if (!g.upset) return { under: '', over: '' };
    const { setNodes, matrixCols, matrixLeft, matrixTop, rowH, colW, padL } = g.upset;
    const rowsBg = setNodes.map((s, ri) => (ri % 2 === 0
      ? `<rect x="${r2(matrixLeft)}" y="${r2(matrixTop + ri * rowH)}" width="${r2(Math.max(40, matrixCols.length * colW))}" height="${rowH}" fill="color-mix(in srgb, var(--um-border) 22%, transparent)"/>`
      : '')
      + `<text x="${r2(padL)}" y="${r2(s.cy + 3.5)}" fill="var(--um-text)" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(s.label, 10, 86))}</text>`).join('');
    const dots = matrixCols.map(mc => {
      const inactive = setNodes.map((s, ri) => !mc.rowIdxs.includes(ri)
        ? `<circle cx="${mc.cx}" cy="${s.cy}" r="4.5" fill="var(--um-panel)" stroke="var(--um-border-2)" stroke-width="1.1"/>` : '').join('');
      const stem = mc.rowIdxs.length >= 2
        ? `<line x1="${mc.cx}" y1="${setNodes[mc.rowIdxs[0]].cy}" x2="${mc.cx}" y2="${setNodes[mc.rowIdxs[mc.rowIdxs.length - 1]].cy}" stroke="${mc.col}" stroke-width="2.6"/>`
        : '';
      const active = mc.rowIdxs.map(ri => `<circle cx="${mc.cx}" cy="${setNodes[ri].cy}" r="5.5" fill="${mc.col}" stroke="var(--um-stage-bg)" stroke-width="1.2"/>`).join('');
      const valTxt = `<text x="${mc.cx}" y="${r2(mc.topY - 6)}" text-anchor="middle" fill="var(--um-text)" style="font:600 9.5px var(--um-mono, monospace)">${esc(String(mc.sz))}</text>`;
      return `<g class="ch2-upset-col" data-col-id="${esc(mc.id)}">${inactive}${stem}${active}${valTxt}</g>`;
    }).join('');
    return { under: `<g class="ch2-upset-matrix">${rowsBg}${dots}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH2_ARR(view && view.nodeIds));
    const I = CH2_idx(model);
    CH2_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH2_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH2_P(n);
      const sz = p.size ?? p.value;
      if (sz != null && !(typeof sz === 'number' && Number.isFinite(sz) && sz >= 0)) {
        out.push({ level: 'error', rule: 'upset-sets', path: `nodes[${i}].props.size`, ids: [n.id], message: `upset-sets: "${elName(n)}" size must be >= 0` });
      }
      if (Array.isArray(p.sets)) {
        p.sets.forEach(sid => {
          if (!I.at.has(sid)) out.push({ level: 'error', rule: 'upset-sets', path: `nodes[${i}].props.sets`, ids: [n.id], message: `upset-sets: intersection "${elName(n)}" references unknown set "${sid}"` });
        });
      }
    });
    return out;
  },
  rules: { 'upset-sets': 'UpSet intersections must reference existing sets with non-negative sizes' },
  word: CH2_wordHook('Set'),
  rows: CH2_rowsHook(['size', 'sets']),
  text: CH2_textHook(),
  describe(model, viewId) {
    const v = CH2_ARR(model && model.views).find(x => CH2_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CH2_idx(model), ids = CH2_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an UpSet set-intersection chart with ${CH2_plural(ids.length, 'entry')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH2_P(n); return `${CH2_word('Set', n)} ${elName(n)} (size ${p.size ?? p.value ?? 0}).`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return CH2_mEnter(svg, opts, 420); },
    ambient: CH2_mAmbient,
    interact: CH2_mFocusInteract,
    simulate: CH2_mSimulate,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = CH2_mClamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const idxMap = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = byId.get(id);
        if (reset || !n) {
          CH2_mSty(el, 'opacity', '1');
          CH2_mSty(el, 'transform', '');
          CH2_mSty(el, 'transformOrigin', '');
          return;
        }
        const f = CH2_mClamp01((u - (idxMap.get(id) || 0) * 0.5) / 0.45);
        CH2_mSty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
        CH2_mSty(el, 'transformOrigin', `${r2(n.x + n.w / 2)}px ${r2(n.y + n.h)}px`);
        CH2_mSty(el, 'transform', `scale(${r2(0.3 + 0.7 * f)})`);
      });
      svg.querySelectorAll('.ch2-upset-col').forEach((el, i, arr) => {
        const f = reset ? 1 : CH2_mClamp01((u - (i / Math.max(1, arr.length)) * 0.5) / 0.45);
        CH2_mSty(el, 'opacity', reset ? '' : String(r2(0.15 + 0.85 * f)));
      });
    },
    story(model, viewId) {
      const I = CH2_idx(model), v = CH2_view(model, viewId);
      const ids = CH2_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      const sets = ids.filter(id => I.at.get(id).type !== 'chart.Intersection' && !Array.isArray(CH2_P(I.at.get(id)).sets));
      const inters = ids.filter(id => !sets.includes(id));
      const steps = [
        sets.length ? { focus: sets, title: 'Individual Sets', caption: `Marginal set sizes across ${CH2_plural(sets.length, 'set')}.` } : null,
        inters.length ? { focus: [inters[0]], title: 'Primary Intersection', caption: `Leading overlap: ${elName(I.at.get(inters[0]))}.` } : null,
        inters.length > 1 ? { focus: inters.slice(1), title: 'Multi-Set Overlaps', caption: `Secondary intersections across ${CH2_plural(inters.length - 1, 'combination')}.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'upset'}-intersections`, title: `${labelOr(v && v.title, 'UpSet')} — Set Intersections`, steps } : null;
    },
  },
  edits: (() => {
    const base = CH2_edits('chart.Set', { size: 20 });
    return {
      ...base,
      remove(model, view, ids, fromModel) {
        const V = CH2_view(model, view);
        const raw = CH2_ARR(ids).filter(Boolean);
        if (!V || !raw.length) return null;
        const idSet = new Set(raw);
        const deps = CH2_ARR(model && model.nodes)
          .filter(n => CH2_OBJ(n) && !isGone(n) && !idSet.has(n.id) && Array.isArray(CH2_P(n).sets) && CH2_P(n).sets.some(s => idSet.has(s)))
          .map(n => n.id);
        if (fromModel) return [...raw, ...deps].map(id => ({ op: 'delete', id }));
        const shown = new Set(CH2_ARR(V.nodeIds));
        const visDeps = deps.filter(id => shown.has(id));
        const edgeIds = Array.isArray(V.edges) ? null : new Set(CH2_ARR(model && model.edges).map(e => e && e.id));
        const list = [...new Set([...(edgeIds ? raw.filter(id => !edgeIds.has(id)) : raw), ...visDeps])];
        return list.length ? list.map(id => ({ op: 'hide', id, view: V.id })) : null;
      },
    };
  })(),
});

/* ============================================================================
   3. chart.calendar — Calendar Heatmap Grid
   ============================================================================ */
const CH2_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CH2_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function CH2_parseIsoDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  // Sakamoto weekday algorithm (0=Sun..6=Sat), purely deterministic
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  const yy = mo < 3 ? y - 1 : y;
  const dow = (yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) + t[mo - 1] + d) % 7;
  // Days since epoch civil conversion (Howard Hinnant)
  const era = Math.floor((mo <= 2 ? y - 1 : y) / 400);
  const yoe = (mo <= 2 ? y - 1 : y) - era * 400;
  const doy = Math.floor((153 * (mo + (mo > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  const days = era * 146097 + doe - 719468;
  return { y, mo, d, dow, days };
}

function CH2_calendarGeo({ model, view, pos }) {
  const I = CH2_idx(model), shown = [...new Set(CH2_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(CH2_ord(shown, pos));
  const parsed = shown.map((id, idx) => {
    const n = I.at.get(id), p = CH2_P(n);
    const dt = CH2_parseIsoDate(p.date);
    const val = CH2_NUM(p.value, 0);
    return { id, n, p, dt, val, idx };
  });
  const validDates = parsed.filter(x => x.dt);
  const minDay = validDates.length ? minOf(validDates.map(x => x.dt.days - x.dt.dow), 0) : 0;
  const vals = parsed.map(x => x.val);
  const minV = vals.length ? minOf(vals, 0) : 0, maxV = vals.length ? maxOf(vals, 1) : 1;
  const spanV = maxV - minV || 1;
  const cellSz = 26, gap = 4, padL = 50, padT = 38;
  const down = view && view.direction === 'down';
  const nodes = [], monthMarks = new Map();

  parsed.forEach(item => {
    const wk = Number.isFinite(Number(item.p.week)) ? Number(item.p.week) : item.dt ? Math.floor((item.dt.days - minDay) / 7) : Math.floor(item.idx / 7);
    const dow = Number.isFinite(Number(item.p.day)) ? CH2_CLAMP(Number(item.p.day), 0, 6) : item.dt ? item.dt.dow : (item.idx % 7);
    const colIdx = down ? dow : wk;
    const rowIdx = down ? wk : dow;
    const x = padL + colIdx * (cellSz + gap);
    const y = padT + rowIdx * (cellSz + gap);
    const ratio = maxV === minV ? 0.5 : (item.val - minV) / spanV;
    const pct = Math.round(10 + ratio * 65);
    const tok = ratio >= 0.75 ? 'var(--um-green)' : ratio >= 0.4 ? 'var(--um-cyan)' : 'var(--um-accent)';
    if (item.dt) {
      const mKey = `${item.dt.y}-${item.dt.mo}`;
      if (!monthMarks.has(mKey)) monthMarks.set(mKey, { label: CH2_MONTHS[item.dt.mo - 1], wk, x: down ? padL - 6 : x, y: down ? y + cellSz / 2 : padT - 10 });
    }
    nodes.push({
      id: item.id, label: elName(item.n), type: item.n.type || 'chart.Day', k: 'backend', shape: 'ch2-rect',
      colorVar: tok, fillVar: `color-mix(in srgb, ${tok} ${pct}%, var(--um-panel))`,
      calCell: true, peakDay: ratio >= 0.75, showText: false, rx: 4,
      x: r2(x), y: r2(y), w: cellSz, h: cellSz, col: colIdx, row: rowIdx,
      aria: `${CH2_word('Day', item.n)} ${elName(item.n)}${item.p.date ? ` (${item.p.date})` : ''}: ${item.val}`,
    });
  });

  const maxX = Math.max(240, maxOf(nodes.map(n => n.x + n.w), 240)) + 28;
  const maxY = Math.max(180, maxOf(nodes.map(n => n.y + n.h), 180)) + 28;
  const bounds = CH2_applyPins(nodes, view, pos, { x: 0, y: 0, w: r2(maxX), h: r2(maxY) });
  const legend = [
    CH2_leg('<rect x="3" y="2" width="12" height="12" rx="2" fill="color-mix(in srgb, var(--um-accent) 16%, var(--um-panel))" stroke="var(--um-accent)" stroke-width="1.2"/>', `Low (${r2(minV)})`, 'Baseline activity'),
    CH2_leg('<rect x="3" y="2" width="12" height="12" rx="2" fill="color-mix(in srgb, var(--um-green) 72%, var(--um-panel))" stroke="var(--um-green)" stroke-width="1.2"/>', `Peak (${r2(maxV)})`, 'Peak activity tier'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CH2_snapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, calendar: { padL, padT, cellSz, gap, down, monthMarks: [...monthMarks.values()] } }, CH2_gridVal(model, view));
}
CH2_calendarGeo.rank = false;

registerDiagramType('chart.calendar', {
  title: 'calendar heatmap grid',
  pack: CH2_PACK,
  untyped: 'Day',
  untypedLine: null,
  elements: [{ type: 'chart.Day', label: 'Day Cell' }],
  lines: [],
  props: {
    'chart.Day': [
      { key: 'date', label: 'Date (YYYY-MM-DD)', kind: 'text' },
      { key: 'value', label: 'Value', kind: 'number' },
      { key: 'week', label: 'Week', kind: 'number' },
      { key: 'day', label: 'Weekday (0-6)', kind: 'number' },
    ],
  },
  layout: CH2_calendarGeo,
  draw(g) {
    if (!g.calendar) return { under: '', over: '' };
    const { padL, padT, cellSz, gap, down, monthMarks } = g.calendar;
    const dLabels = CH2_DAYS.map((d, i) => (down
      ? `<text x="${r2(padL + i * (cellSz + gap) + cellSz / 2)}" y="${r2(padT - 10)}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9.5px var(--um-sans, sans-serif)">${d}</text>`
      : `<text x="${r2(padL - 8)}" y="${r2(padT + i * (cellSz + gap) + cellSz / 2 + 3.5)}" text-anchor="end" fill="var(--um-muted)" style="font:600 9.5px var(--um-sans, sans-serif)">${d}</text>`)).join('');
    const mLabels = monthMarks.map(m => `<text x="${r2(m.x)}" y="${r2(m.y)}" text-anchor="${down ? 'end' : 'start'}" fill="var(--um-text)" style="font:700 10px var(--um-sans, sans-serif)">${esc(m.label)}</text>`).join('');
    return { under: `<g class="ch2-cal-headers">${dLabels}${mLabels}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH2_ARR(view && view.nodeIds));
    CH2_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH2_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH2_P(n);
      if (p.date != null && String(p.date).trim() !== '' && !CH2_parseIsoDate(p.date)) {
        out.push({ level: 'warning', rule: 'calendar-date', path: `nodes[${i}].props.date`, ids: [n.id], message: `calendar-date: "${elName(n)}" date ${jsonText(p.date)} is not YYYY-MM-DD` });
      }
      if (p.value != null && !(typeof p.value === 'number' && Number.isFinite(p.value) && p.value >= 0)) {
        out.push({ level: 'error', rule: 'calendar-date', path: `nodes[${i}].props.value`, ids: [n.id], message: `calendar-date: "${elName(n)}" value must be a non-negative finite number` });
      }
    });
    return out;
  },
  rules: { 'calendar-date': 'calendar cells require valid YYYY-MM-DD dates and non-negative numeric values' },
  word: CH2_wordHook('Day'),
  rows: CH2_rowsHook(['date', 'value', 'week']),
  text: CH2_textHook(),
  describe(model, viewId) {
    const v = CH2_ARR(model && model.views).find(x => CH2_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CH2_idx(model), ids = CH2_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a calendar heatmap of ${CH2_plural(ids.length, 'day')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH2_P(n); return `${CH2_word('Day', n)} ${elName(n)}${p.date ? ` (${p.date})` : ''}: ${p.value ?? 0}.`; })].join('\n');
  },
  motion: {
    archetype: 'timeline-sweep',
    enter(svg, _geo, opts) { return CH2_mEnter(svg, opts, 380); },
    ambient: CH2_mAmbient,
    interact: CH2_mFocusInteract,
    simulate: CH2_mSimulate,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = CH2_mClamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const maxCol = Math.max(1, maxOf(nodes.map(n => n.col || 0), 1));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset || !n) {
          CH2_mSty(el, 'opacity', '1');
          CH2_mSty(el, 'transform', '');
          return;
        }
        const f = CH2_mClamp01((u - ((n.col || 0) / maxCol) * 0.65) / 0.32);
        CH2_mSty(el, 'opacity', String(r2(0.18 + 0.82 * f)));
        CH2_mSty(el, 'transform', `scale(${r2(0.75 + 0.25 * f)})`);
      });
    },
    story(model, viewId) {
      const I = CH2_idx(model), v = CH2_view(model, viewId);
      const ids = CH2_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const sorted = ids.slice().sort((a, b) => CH2_NUM(CH2_P(I.at.get(b)).value, 0) - CH2_NUM(CH2_P(I.at.get(a)).value, 0));
      return {
        id: `${(v && v.id) || 'calendar'}-peaks`,
        title: `${labelOr(v && v.title, 'Calendar')} — Seasonal Peaks`,
        steps: [
          { focus: [ids[0]], title: 'Period Start', caption: `Baseline intensity at ${elName(I.at.get(ids[0]))}.` },
          { focus: [sorted[0]], title: 'Peak Day', caption: `Highest activity recorded on ${elName(I.at.get(sorted[0]))}.` },
        ],
      };
    },
  },
  edits: CH2_edits('chart.Day', { date: '2026-01-15', value: 12 }),
});

/* ============================================================================
   4. chart.candlestick — Financial OHLC Candlestick Chart
   ============================================================================ */
function CH2_candlestickGeo({ model, view, pos }) {
  const I = CH2_idx(model), shown = [...new Set(CH2_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(CH2_ord(shown, pos));
  const candles = shown.map((id, i) => {
    const n = I.at.get(id), p = CH2_P(n);
    const open = CH2_NUM(p.open, 100 + i * 2);
    const close = CH2_NUM(p.close, open + (i % 2 === 0 ? 4 : -3));
    const high = CH2_NUM(p.high, Math.max(open, close) + 3);
    const low = CH2_NUM(p.low, Math.min(open, close) - 3);
    const vol = Math.max(0, CH2_NUM(p.volume, 0));
    return { id, n, open, high, low, close, vol, bull: close >= open };
  });
  const minLow = candles.length ? minOf(candles.map(c => c.low), 90) : 90;
  const maxHigh = candles.length ? maxOf(candles.map(c => c.high), 120) : 120;
  const span = maxHigh - minLow || 1;
  const hasVol = candles.some(c => c.vol > 0);
  const maxVol = Math.max(1, maxOf(candles.map(c => c.vol), 1));
  const padL = 56, padT = 28, plotH = 190, volH = hasVol ? 44 : 0, volGap = hasVol ? 24 : 0;
  const colStep = 44, bodyW = 24;
  const yOf = v => padT + plotH - ((v - minLow) / span) * plotH;
  const nodes = [], xTicks = [], volBars = [], maPts = [];

  candles.forEach((c, i) => {
    const x = padL + i * colStep + (colStep - bodyW) / 2;
    const yHi = yOf(c.high), yLo = yOf(c.low);
    const yOp = yOf(c.open), yCl = yOf(c.close);
    const bodyY = Math.min(yOp, yCl);
    const bodyH = Math.max(4, Math.abs(yCl - yOp));
    const h = Math.max(12, yLo - yHi);
    nodes.push({
      id: c.id, label: elName(c.n), type: c.n.type || 'chart.Candle', k: 'backend', shape: 'ch2-candle',
      bull: c.bull, bodyY: r2(bodyY), bodyH: r2(bodyH),
      x: r2(x), y: r2(yHi), w: bodyW, h: r2(h), col: i, row: 0,
      aria: `${CH2_word('Candle', c.n)} ${elName(c.n)} O:${c.open} H:${c.high} L:${c.low} C:${c.close}`,
    });
    xTicks.push({ x: r2(x + bodyW / 2), y: r2(padT + plotH + volGap + volH + 16), label: elName(c.n) });
    if (hasVol && c.vol > 0) {
      const vh = Math.max(3, (c.vol / maxVol) * volH);
      volBars.push({ x: r2(x + 2), y: r2(padT + plotH + volGap + volH - vh), w: bodyW - 4, h: r2(vh), col: c.bull ? 'var(--um-green)' : 'var(--um-rose)' });
    }
    const win = candles.slice(Math.max(0, i - 2), i + 1);
    const sma = win.reduce((s, k) => s + k.close, 0) / win.length;
    maPts.push([r2(x + bodyW / 2), r2(yOf(sma))]);
  });

  const plotW = Math.max(240, candles.length * colStep + 16);
  const bounds = CH2_applyPins(nodes, view, pos, { x: 0, y: 0, w: r2(padL + plotW + 28), h: r2(padT + plotH + volGap + volH + 36) });
  const maD = maPts.length >= 2 ? 'M' + maPts.map(p => `${p[0]} ${p[1]}`).join('L') : '';
  const legend = [
    CH2_leg('<line x1="14" y1="2" x2="14" y2="14" stroke="var(--um-green)" stroke-width="1.5"/><rect x="9" y="5" width="10" height="6" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.3"/>', 'Bullish', 'Close >= Open'),
    CH2_leg('<line x1="14" y1="2" x2="14" y2="14" stroke="var(--um-rose)" stroke-width="1.5"/><rect x="9" y="5" width="10" height="6" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.3"/>', 'Bearish', 'Close < Open'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CH2_snapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, candlestick: { padL, padT, plotW, plotH, minLow, maxHigh, volBars, maD, xTicks } }, CH2_gridVal(model, view));
}
CH2_candlestickGeo.rank = false;

registerDiagramType('chart.candlestick', {
  title: 'OHLC candlestick chart',
  pack: CH2_PACK,
  untyped: 'Candle',
  untypedLine: null,
  elements: [{ type: 'chart.Candle', label: 'OHLC Candle' }],
  lines: [],
  props: {
    'chart.Candle': [
      { key: 'open', label: 'Open', kind: 'number' },
      { key: 'high', label: 'High', kind: 'number' },
      { key: 'low', label: 'Low', kind: 'number' },
      { key: 'close', label: 'Close', kind: 'number' },
      { key: 'volume', label: 'Volume', kind: 'number' },
    ],
  },
  layout: CH2_candlestickGeo,
  draw(g) {
    if (!g.candlestick) return { under: '', over: '' };
    const { padL, padT, plotW, plotH, minLow, maxHigh, volBars, maD, xTicks } = g.candlestick;
    const grid = [0, 0.25, 0.5, 0.75, 1].map(f => {
      const y = r2(padT + (1 - f) * plotH);
      const val = r2(minLow + f * (maxHigh - minLow));
      return `<path d="M${padL} ${y}H${r2(padL + plotW)}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="3 3"/>`
        + `<text x="${padL - 8}" y="${r2(y + 3.5)}" text-anchor="end" fill="var(--um-muted)" style="font:500 9.5px var(--um-mono, monospace)">${val}</text>`;
    }).join('');
    const ax = `<path d="M${padL} ${padT}V${padT + plotH}H${r2(padL + plotW)}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`;
    const vols = volBars.map(v => `<rect x="${v.x}" y="${v.y}" width="${v.w}" height="${v.h}" rx="1" fill="color-mix(in srgb, ${v.col} 35%, transparent)" stroke="${v.col}" stroke-width="0.8"/>`).join('');
    const ma = maD ? `<path d="${maD}" class="ch2-candle-ma" fill="none" stroke="var(--um-amber)" stroke-width="1.6" stroke-dasharray="4 2"/>` : '';
    const tx = xTicks.map(t => `<text x="${t.x}" y="${t.y}" text-anchor="middle" fill="var(--um-muted)" style="font:500 9.5px var(--um-sans, sans-serif)">${esc(fit(t.label, 9.5, 42))}</text>`).join('');
    return { under: `<g class="ch2-candle-axes">${grid}${ax}${vols}${ma}</g>`, over: `<g class="ch2-candle-labels">${tx}</g>` };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH2_ARR(view && view.nodeIds));
    CH2_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH2_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH2_P(n);
      if (p.open != null && p.high != null && p.low != null && p.close != null) {
        const o = Number(p.open), h = Number(p.high), l = Number(p.low), c = Number(p.close);
        if ([o, h, l, c].some(x => !Number.isFinite(x)) || h < Math.max(o, c) || l > Math.min(o, c) || h < l) {
          out.push({ level: 'error', rule: 'candle-ohlc', path: `nodes[${i}].props`, ids: [n.id], message: `candle-ohlc: "${elName(n)}" violates low <= min(open,close) <= max(open,close) <= high` });
        }
      }
    });
    return out;
  },
  rules: { 'candle-ohlc': 'OHLC candles must satisfy low <= min(open, close) <= max(open, close) <= high' },
  word: CH2_wordHook('Candle'),
  rows: CH2_rowsHook(['open', 'high', 'low', 'close', 'volume']),
  text: CH2_textHook(),
  describe(model, viewId) {
    const v = CH2_ARR(model && model.views).find(x => CH2_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CH2_idx(model), ids = CH2_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an OHLC candlestick chart of ${CH2_plural(ids.length, 'session')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH2_P(n); return `${CH2_word('Candle', n)} ${elName(n)}: O=${p.open ?? 0} H=${p.high ?? 0} L=${p.low ?? 0} C=${p.close ?? 0}.`; })].join('\n');
  },
  motion: {
    archetype: 'timeline-sweep',
    enter(svg, _geo, opts) { return CH2_mEnter(svg, opts, 420); },
    ambient: CH2_mAmbient,
    interact: CH2_mFocusInteract,
    simulate: CH2_mSimulate,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = CH2_mClamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const idxMap = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = byId.get(id);
        if (reset || !n) {
          CH2_mSty(el, 'opacity', '1');
          CH2_mSty(el, 'transform', '');
          CH2_mSty(el, 'transformOrigin', '');
          return;
        }
        const f = CH2_mClamp01((u - (idxMap.get(id) || 0) * 0.6) / 0.35);
        CH2_mSty(el, 'opacity', String(r2(0.18 + 0.82 * f)));
        CH2_mSty(el, 'transformOrigin', `${r2(n.x + n.w / 2)}px ${r2(n.y + n.h / 2)}px`);
        CH2_mSty(el, 'transform', `scaleY(${r2(0.1 + 0.9 * f)})`);
      });
      svg.querySelectorAll('.ch2-candle-ma').forEach(p => {
        CH2_mSty(p, 'opacity', reset ? '' : String(r2(CH2_mClamp01((u - 0.25) / 0.6))));
      });
    },
    story(model, viewId) {
      const I = CH2_idx(model), v = CH2_view(model, viewId);
      const ids = CH2_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const last = ids[ids.length - 1];
      return {
        id: `${(v && v.id) || 'candlestick'}-action`,
        title: `${labelOr(v && v.title, 'Candlestick')} — Market Price Action`,
        steps: [
          { focus: [ids[0]], title: 'Opening Range', caption: `Initial OHLC session ${elName(I.at.get(ids[0]))}.` },
          ...(last !== ids[0] ? [{ focus: [last], title: 'Closing Session', caption: `Final session ${elName(I.at.get(last))} on trend.` }] : []),
        ],
      };
    },
  },
  edits: CH2_edits('chart.Candle', { open: 100, high: 108, low: 97, close: 105, volume: 1200 }),
});

/* ============================================================================
   5. chart.parallel — Parallel Coordinates Multi-Variate Plot
   ============================================================================ */
function CH2_parallelGeo({ model, view, pos }) {
  const I = CH2_idx(model), shown = [...new Set(CH2_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(CH2_ord(shown, pos));
  const axisNodes = [], seriesNodes = [];
  shown.forEach(id => {
    const n = I.at.get(id);
    if (n.type === 'chart.Axis') axisNodes.push(n);
    else seriesNodes.push(n);
  });
  const dimKeys = axisNodes.length >= 2
    ? axisNodes.map(a => ({ key: a.id, label: elName(a), min: Number.isFinite(Number(CH2_P(a).min)) ? Number(CH2_P(a).min) : null, max: Number.isFinite(Number(CH2_P(a).max)) ? Number(CH2_P(a).max) : null }))
    : (() => {
      const keys = new Set();
      seriesNodes.forEach(s => {
        const vals = CH2_P(s).values;
        if (CH2_OBJ(vals)) Object.keys(vals).forEach(k => keys.add(k));
      });
      if (keys.size < 2) return [{ key: 'd1', label: 'Dim 1', min: null, max: null }, { key: 'd2', label: 'Dim 2', min: null, max: null }, { key: 'd3', label: 'Dim 3', min: null, max: null }];
      return [...keys].map(k => ({ key: k, label: k, min: null, max: null }));
    })();

  const padL = 48, padT = 62, plotW = Math.max(240, (dimKeys.length - 1) * 110), plotH = 190;
  const axisXs = dimKeys.map((_, i) => r2(padL + (dimKeys.length > 1 ? (i / (dimKeys.length - 1)) * plotW : plotW / 2)));

  // Compute min/max per dimension across series
  const dimRanges = dimKeys.map((dk, di) => {
    const vals = seriesNodes.map(s => {
      const pv = CH2_P(s).values;
      if (Array.isArray(pv)) return CH2_NUM(pv[di], 0);
      if (CH2_OBJ(pv)) return CH2_NUM(pv[dk.key] ?? pv[dk.label], 0);
      return (di + 1) * 20;
    });
    const lo = dk.min != null ? dk.min : (vals.length ? Math.min(0, minOf(vals, 0)) : 0);
    const hi = dk.max != null ? dk.max : (vals.length ? Math.max(1, maxOf(vals, 1)) : 100);
    return { ...dk, lo, hi, span: hi - lo || 1 };
  });

  const nodes = [];
  axisNodes.forEach((a, i) => {
    const axW = 84, axH = 26;
    nodes.push({
      id: a.id, label: elName(a), type: a.type || 'chart.Axis', k: 'backend', shape: 'ch2-rect',
      colorVar: 'var(--um-border-2)', rx: 4, px: 10,
      x: r2(axisXs[i] - axW / 2), y: r2(padT - 38), w: axW, h: axH, col: i, row: 0,
      aria: `${CH2_word('Axis', a)} ${elName(a)}`,
    });
  });

  const cardX = padL + plotW + 32, cardW = 144, cardH = 34, cardGap = 8;
  const polylines = [];
  seriesNodes.forEach((s, si) => {
    const col = CH2_color(si);
    const pv = CH2_P(s).values;
    const pts = dimRanges.map((dr, di) => {
      const raw = Array.isArray(pv) ? CH2_NUM(pv[di], 0) : CH2_OBJ(pv) ? CH2_NUM(pv[dr.key] ?? pv[dr.label], 0) : (si + 1) * 18;
      const py = padT + plotH - ((raw - dr.lo) / dr.span) * plotH;
      return [axisXs[di], r2(CH2_CLAMP(py, padT, padT + plotH))];
    });
    const d = 'M' + pts.map(p => `${p[0]} ${p[1]}`).join('L');
    const highlight = Boolean(CH2_P(s).highlight);
    polylines.push({ id: s.id, col, d, pts, highlight, label: elName(s) });
    nodes.push({
      id: s.id, label: elName(s), type: s.type || 'chart.Series', k: 'frontend', shape: 'ch2-rect',
      colorVar: col, rx: 4, stageRail: 'vert', px: 10,
      x: r2(cardX), y: r2(padT + si * (cardH + cardGap)), w: cardW, h: cardH, col: dimKeys.length, row: si,
      aria: `${CH2_word('Series', s)} ${elName(s)}`,
    });
  });

  const totalH = Math.max(padT + plotH + 34, padT + seriesNodes.length * (cardH + cardGap) + 28);
  const bounds = CH2_applyPins(nodes, view, pos, { x: 0, y: 0, w: r2(cardX + cardW + 24), h: r2(totalH) });
  const legend = polylines.slice(0, 5).map(p => CH2_leg(`<path d="M2 12L10 4L18 10L26 3" fill="none" stroke="${p.col}" stroke-width="2"/>`, p.label, 'Series trajectory'));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CH2_snapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, parallel: { padT, plotH, axisXs, dimRanges, polylines, hasAxisNodes: axisNodes.length >= 2 } }, CH2_gridVal(model, view));
}
CH2_parallelGeo.rank = false;

registerDiagramType('chart.parallel', {
  title: 'parallel coordinates plot',
  pack: CH2_PACK,
  untyped: 'Series',
  untypedLine: null,
  elements: [{ type: 'chart.Axis', label: 'Dimension Axis' }, { type: 'chart.Series', label: 'Data Series' }],
  lines: [],
  props: {
    'chart.Axis': [{ key: 'min', label: 'Min', kind: 'number' }, { key: 'max', label: 'Max', kind: 'number' }, { key: 'unit', label: 'Unit', kind: 'text' }],
    'chart.Series': [{ key: 'values', label: 'Dimension Values', kind: 'object' }, { key: 'highlight', label: 'Highlight', kind: 'boolean' }],
  },
  layout: CH2_parallelGeo,
  draw(g) {
    if (!g.parallel) return { under: '', over: '' };
    const { padT, plotH, axisXs, dimRanges, polylines, hasAxisNodes } = g.parallel;
    const axes = dimRanges.map((dr, i) => {
      const x = axisXs[i];
      const hdr = hasAxisNodes ? '' : `<text x="${x}" y="${r2(padT - 10)}" text-anchor="middle" fill="var(--um-text)" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(dr.label, 10, 88))}</text>`;
      return `<line x1="${x}" y1="${padT}" x2="${x}" y2="${r2(padT + plotH)}" stroke="var(--um-border-2)" stroke-width="1.5"/>`
        + hdr
        + `<text x="${x}" y="${r2(padT + plotH + 14)}" text-anchor="middle" fill="var(--um-muted)" style="font:500 8.5px var(--um-mono, monospace)">${r2(dr.lo)}</text>`
        + `<text x="${x}" y="${r2(padT + 10)}" text-anchor="middle" fill="var(--um-muted)" style="font:500 8.5px var(--um-mono, monospace)">${r2(dr.hi)}</text>`;
    }).join('');
    const lines = polylines.map(p => `<path d="${p.d}" class="ch2-par-line" data-series="${esc(p.id)}" fill="none" stroke="${p.col}" stroke-width="${p.highlight ? 2.8 : 1.9}" stroke-linejoin="round" stroke-linecap="round" opacity="${p.highlight ? 1 : 0.82}"/>`
      + p.pts.map(([px, py]) => `<circle cx="${px}" cy="${py}" r="3" fill="var(--um-stage-bg)" stroke="${p.col}" stroke-width="1.5"/>`).join('')).join('');
    return { under: `<g class="ch2-parallel-plot">${axes}${lines}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH2_ARR(view && view.nodeIds));
    CH2_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH2_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'chart.Series') return;
      const v = CH2_P(n).values;
      const len = Array.isArray(v) ? v.length : CH2_OBJ(v) ? Object.keys(v).length : 0;
      if (v != null && len < 2) {
        out.push({ level: 'warning', rule: 'parallel-dims', path: `nodes[${i}].props.values`, ids: [n.id], message: `parallel-dims: "${elName(n)}" needs at least 2 dimension values` });
      }
    });
    return out;
  },
  rules: { 'parallel-dims': 'parallel coordinate series should specify values across at least 2 dimensions' },
  word: CH2_wordHook('Series'),
  rows: CH2_rowsHook(['min', 'max', 'unit', 'highlight']),
  text: CH2_textHook(),
  describe(model, viewId) {
    const v = CH2_ARR(model && model.views).find(x => CH2_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CH2_idx(model), ids = CH2_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a parallel coordinates plot with ${CH2_plural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${CH2_word('Series', n)} ${elName(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return CH2_mEnter(svg, opts, 420); },
    ambient: CH2_mAmbient,
    interact(svg, _geo, targetId, active) {
      CH2_mFocusInteract(svg, _geo, targetId, active);
      if (!svg) return;
      svg.querySelectorAll('.ch2-par-line').forEach(el => {
        const sid = el.getAttribute('data-series');
        CH2_mSty(el, 'opacity', !active || !targetId ? '' : (sid === targetId ? '1' : '0.18'));
      });
    },
    simulate: CH2_mSimulate,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = CH2_mClamp01(t), reset = u >= 0.999;
      svg.querySelectorAll('.ch2-par-line').forEach((p, i) => {
        if (reset) {
          CH2_mSty(p, 'strokeDasharray', '');
          CH2_mSty(p, 'strokeDashoffset', '');
          CH2_mSty(p, 'opacity', '');
          return;
        }
        const f = CH2_mClamp01((u - i * 0.1) / 0.7);
        if (typeof /** @type {any} */ (p).getTotalLength === 'function') {
          const len = /** @type {any} */ (p).getTotalLength() || 1;
          CH2_mSty(p, 'strokeDasharray', String(r2(len)));
          CH2_mSty(p, 'strokeDashoffset', String(r2(len * (1 - f))));
        } else {
          CH2_mSty(p, 'opacity', String(r2(0.15 + 0.85 * f)));
        }
      });
      svg.querySelectorAll('.node[data-id]').forEach((el, i, arr) => {
        const f = reset ? 1 : CH2_mClamp01((u - (i / Math.max(1, arr.length)) * 0.45) / 0.45);
        CH2_mSty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
    },
    story(model, viewId) {
      const I = CH2_idx(model), v = CH2_view(model, viewId);
      const ids = CH2_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      const series = ids.filter(id => I.at.get(id).type !== 'chart.Axis');
      if (!series.length) return null;
      return {
        id: `${(v && v.id) || 'parallel'}-tradeoff`,
        title: `${labelOr(v && v.title, 'Parallel Coordinates')} — Trade-off Paths`,
        steps: series.slice(0, 3).map((id, idx) => ({
          focus: [id],
          title: `Profile ${idx + 1}: ${elName(I.at.get(id))}`,
          caption: `Multi-dimensional trajectory for ${elName(I.at.get(id))}.`,
        })),
      };
    },
  },
  edits: CH2_edits('chart.Series', { values: { d1: 50, d2: 60, d3: 70 } }),
});

/* ============================================================================
   6. chart.marimekko — Marimekko / Mosaic Variable-Width Chart
   ============================================================================ */
function CH2_marimekkoGeo({ model, view, pos }) {
  const I = CH2_idx(model), shown = [...new Set(CH2_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(CH2_ord(shown, pos));
  const colNodes = shown.map(id => I.at.get(id)).filter(n => n && n.type === 'chart.Column');
  const colById = new Map(colNodes.map(n => [n.id, n]));
  const colByName = new Map(colNodes.map(n => [elName(n), n]));
  const tileIds = shown.filter(id => I.at.get(id)?.type !== 'chart.Column');
  const tiles = tileIds.map((id, idx) => {
    const n = I.at.get(id), p = CH2_P(n);
    let colKey;
    if (n.parent && colById.has(n.parent)) {
      colKey = n.parent;
    } else if (CH2_HAS(p.column)) {
      const colStr = String(p.column);
      const match = colByName.get(colStr) || colById.get(colStr);
      colKey = match ? match.id : `name:${colStr}`;
    } else {
      colKey = `name:Segment ${Math.floor(idx / 2) + 1}`;
    }
    const colName = colById.has(colKey) ? elName(colById.get(colKey)) : colKey.slice(5);
    const rowName = CH2_HAS(p.row) ? String(p.row) : elName(n);
    const val = safeNum(p.value, 20, 0.1, 1e6);
    return { id, n, colKey, colName, rowName, val };
  });
  const colOrder = [...new Set([...colNodes.map(c => c.id), ...tiles.map(t => t.colKey)])];
  const rowOrder = [...new Set(tiles.map(t => t.rowName))];
  const colTotals = new Map(colOrder.map(ck => {
    const sum = tiles.filter(t => t.colKey === ck).reduce((s, t) => s + t.val, 0);
    if (sum > 0) return [ck, sum];
    const cn = colById.get(ck);
    return [ck, safeNum(cn && CH2_P(cn).value, 20, 0.1, 1e6)];
  }));
  const grandTotal = Math.max(1e-6, Array.from(colTotals.values()).reduce((s, v) => s + v, 0));
  const down = view && view.direction === 'down';
  const hasColNodes = colNodes.length > 0;
  const padL = down && hasColNodes ? 112 : 32, padT = !down && hasColNodes ? 48 : 40, plotW = 440, plotH = 240, gap = 4;
  const nodes = [], colHeaders = [];
  let cursor = 0;

  colOrder.forEach((ck, ci) => {
    const colNode = colById.get(ck) || null;
    const cName = colNode ? elName(colNode) : ck.slice(5);
    const cTot = colTotals.get(ck) || 1;
    const cFrac = cTot / grandTotal;
    const minSpan = colNode ? 48 : 24;
    const cSpan = Math.max(minSpan, (down ? plotH : plotW) * cFrac - gap);
    const items = tiles.filter(t => t.colKey === ck);
    let innerCursor = 0;
    const colStart = (down ? padT : padL) + cursor;
    if (colNode) {
      nodes.push({
        id: colNode.id, label: cName, type: colNode.type || 'chart.Column', k: 'backend', shape: 'ch2-rect',
        colorVar: CH2_color(ci), stageRail: down ? 'vert' : 'horiz', display: cName, subLabel: `${Math.round(cFrac * 100)}%`, rx: 3,
        x: down ? 16 : r2(colStart), y: down ? r2(colStart) : 16, w: down ? 88 : r2(cSpan), h: down ? r2(cSpan) : 24,
        col: down ? 0 : ci, row: down ? ci : 0,
        aria: `${CH2_word('Column', colNode)} ${cName}: ${Math.round(cFrac * 100)}%`,
      });
    } else {
      colHeaders.push({
        label: cName,
        pct: `${Math.round(cFrac * 100)}%`,
        x: down ? padL - 6 : r2(colStart + cSpan / 2),
        y: down ? r2(colStart + cSpan / 2) : padT - 10,
        anchor: down ? 'end' : 'middle',
      });
    }
    items.forEach((it, ri) => {
      const rFrac = it.val / cTot;
      const rSpan = Math.max(18, (down ? plotW : plotH) * rFrac - gap);
      const x = down ? padL + innerCursor : colStart;
      const y = down ? colStart : padT + innerCursor;
      const w = down ? rSpan : cSpan;
      const h = down ? cSpan : rSpan;
      const rIdx = rowOrder.indexOf(it.rowName);
      const col = CH2_color(rIdx >= 0 ? rIdx : ri);
      const sharePct = Math.round(rFrac * 100);
      nodes.push({
        id: it.id, label: elName(it.n), type: it.n.type || 'chart.Tile', k: 'backend', shape: 'ch2-rect',
        colorVar: col, tileTag: true, display: elName(it.n), subLabel: `${sharePct}% · ${r2(it.val)}`, rx: 3,
        x: r2(x), y: r2(y), w: r2(w), h: r2(h), col: down ? ri : ci, row: down ? ci : ri,
        aria: `${CH2_word('Tile', it.n)} ${elName(it.n)} (${cName}): ${r2(it.val)} (${sharePct}%)`,
      });
      innerCursor += rSpan + gap;
    });
    cursor += cSpan + gap;
  });

  const baseBounds = {
    x: 0,
    y: 0,
    w: r2(Math.max(padL + plotW + 36, maxOf(nodes.map(n => n.x + n.w + 24), padL + plotW + 36))),
    h: r2(Math.max(padT + plotH + 34, maxOf(nodes.map(n => n.y + n.h + 24), padT + plotH + 34))),
  };
  const bounds = CH2_applyPins(nodes, view, pos, baseBounds);
  const legend = rowOrder.slice(0, 5).map((rName, i) => CH2_leg(`<rect x="3" y="2" width="22" height="12" rx="2" fill="color-mix(in srgb, ${CH2_color(i)} 25%, var(--um-panel))" stroke="${CH2_color(i)}" stroke-width="1.3"/>`, rName, 'Proportional segment share'));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CH2_snapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, marimekko: { colHeaders } }, CH2_gridVal(model, view));
}
CH2_marimekkoGeo.rank = false;

registerDiagramType('chart.marimekko', {
  title: 'Marimekko mosaic chart',
  pack: CH2_PACK,
  untyped: 'Tile',
  untypedLine: null,
  elements: [{ type: 'chart.Column', label: 'Column' }, { type: 'chart.Tile', label: 'Mosaic Tile' }],
  lines: [],
  props: {
    'chart.Tile': [
      { key: 'column', label: 'Column', kind: 'text' },
      { key: 'row', label: 'Segment / Series', kind: 'text' },
      { key: 'value', label: 'Value', kind: 'number' },
    ],
  },
  layout: CH2_marimekkoGeo,
  draw(g) {
    if (!g.marimekko) return { under: '', over: '' };
    const hdrs = g.marimekko.colHeaders.map(h => `<text x="${h.x}" y="${h.y}" text-anchor="${h.anchor}" fill="var(--um-text)" style="font:700 10px var(--um-sans, sans-serif)">${esc(fit(`${h.label} (${h.pct})`, 10, 120))}</text>`).join('');
    return { under: `<g class="ch2-mekko-headers">${hdrs}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH2_ARR(view && view.nodeIds));
    CH2_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH2_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const v = CH2_P(n).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v > 0)) {
        out.push({ level: 'error', rule: 'marimekko-positive', path: `nodes[${i}].props.value`, ids: [n.id], message: `marimekko-positive: "${elName(n)}" value must be > 0` });
      }
    });
    return out;
  },
  rules: { 'marimekko-positive': 'Marimekko mosaic tiles require positive finite numeric values' },
  word: CH2_wordHook('Tile'),
  rows: CH2_rowsHook(['column', 'row', 'value']),
  text: CH2_textHook(),
  describe(model, viewId) {
    const v = CH2_ARR(model && model.views).find(x => CH2_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CH2_idx(model), ids = CH2_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Marimekko mosaic chart of ${CH2_plural(ids.length, 'tile')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH2_P(n); return `${CH2_word('Tile', n)} ${elName(n)}${p.column ? ` [${p.column}]` : ''}: ${p.value ?? 0}.`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return CH2_mEnter(svg, opts, 420); },
    ambient: CH2_mAmbient,
    interact: CH2_mFocusInteract,
    simulate: CH2_mSimulate,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = CH2_mClamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const idxMap = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = byId.get(id);
        if (reset || !n) {
          CH2_mSty(el, 'opacity', '1');
          CH2_mSty(el, 'transform', '');
          CH2_mSty(el, 'transformOrigin', '');
          return;
        }
        const f = CH2_mClamp01((u - (idxMap.get(id) || 0) * 0.5) / 0.45);
        CH2_mSty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
        CH2_mSty(el, 'transformOrigin', `${r2(n.x)}px ${r2(n.y + n.h)}px`);
        CH2_mSty(el, 'transform', `scale(${r2(0.2 + 0.8 * f)})`);
      });
    },
    story(model, viewId) {
      const I = CH2_idx(model), v = CH2_view(model, viewId);
      const ids = CH2_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const top = ids.slice().sort((a, b) => CH2_NUM(CH2_P(I.at.get(b)).value, 0) - CH2_NUM(CH2_P(I.at.get(a)).value, 0))[0];
      return {
        id: `${(v && v.id) || 'marimekko'}-mosaic`,
        title: `${labelOr(v && v.title, 'Marimekko')} — Share Mosaic`,
        steps: [
          { focus: [ids[0]], title: 'Column Footprint', caption: `Width & height proportional share starting at ${elName(I.at.get(ids[0]))}.` },
          { focus: [top], title: 'Largest Tile', caption: `Dominant segment: ${elName(I.at.get(top))}.` },
        ],
      };
    },
  },
  edits: CH2_edits('chart.Tile', { column: 'Region A', row: 'Product', value: 30 }),
});

/* ============================================================================
   7. chart.alluvial — Alluvial Multi-Stage Flow Chart
   ============================================================================ */
function CH2_alluvialGeo({ model, view, pos }) {
  const I = CH2_idx(model), shown = [...new Set(CH2_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const flows = CH2_edgeList(model, view, I).filter(e => CH2_OBJ(e) && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const stepMap = new Map(shown.map(id => {
    const p = CH2_P(I.at.get(id));
    const st = Number.isFinite(Number(p.step ?? p.column)) ? Number(p.step ?? p.column) : 0;
    return [id, st];
  }));
  for (let pass = 0; pass < shown.length; pass++) {
    let ch = false;
    flows.forEach(e => {
      const tp = CH2_P(I.at.get(e.to));
      if (tp.step == null && tp.column == null) {
        const ns = (stepMap.get(e.from) ?? 0) + 1;
        if (ns > (stepMap.get(e.to) ?? 0)) { stepMap.set(e.to, ns); ch = true; }
      }
    });
    if (!ch) break;
  }
  const inSum = new Map(), outSum = new Map();
  flows.forEach(e => {
    const v = safeNum(Math.max(0.1, CH2_NUM(CH2_P(e).value, 1)), 1, 0.1, 1e9);
    outSum.set(e.from, (outSum.get(e.from) || 0) + v);
    inSum.set(e.to, (inSum.get(e.to) || 0) + v);
  });
  const valOf = id => Math.max(inSum.get(id) || 0, outSum.get(id) || 0, safeNum(Math.max(0.1, CH2_NUM(CH2_P(I.at.get(id)).value, 12)), 12, 0.1, 1e9));
  const steps = [...new Set(shown.map(id => stepMap.get(id) ?? 0))].sort((a, b) => a - b);
  const byStep = new Map(steps.map(s => [s, []]));
  shown.forEach(id => byStep.get(stepMap.get(id) ?? 0).push(id));
  const ord = CH2_ord(shown, pos);
  steps.forEach(s => byStep.get(s).sort(ord));

  const maxStepSum = Math.max(1, maxOf(steps.map(s => byStep.get(s).reduce((sum, id) => sum + valOf(id), 0)), 1));
  const down = view && view.direction === 'down';
  const spanPx = 250, scale = spanPx / maxStepSum, barThick = 24, stepDist = 176, pad = 34;
  const nodes = [], stepHeaders = [];

  steps.forEach((s, si) => {
    let cur = pad;
    stepHeaders.push({
      label: `Stage ${s + 1}`,
      x: down ? 18 : r2(pad + si * stepDist + barThick / 2),
      y: down ? r2(pad + si * (stepDist * 0.72) + barThick / 2) : 18,
      anchor: down ? 'start' : 'middle',
    });
    byStep.get(s).forEach((id, ri) => {
      const n = I.at.get(id), v = valOf(id), len = Math.max(22, Math.round(v * scale));
      const x = down ? cur + 58 : pad + si * stepDist;
      const y = down ? pad + si * (stepDist * 0.72) : cur;
      const w = down ? len : barThick, h = down ? barThick : len;
      nodes.push({
        id, label: elName(n), type: n.type || 'chart.Stage', k: 'backend', shape: 'ch2-rect',
        colorVar: CH2_color(si * 2 + ri), stageRail: down ? 'horiz' : 'vert', showText: false,
        x: r2(x), y: r2(y), w: r2(w), h: r2(h), col: down ? ri : si, row: down ? si : ri,
        aria: `${CH2_word('Stage', n)} ${elName(n)}, mass ${r2(v)}`,
      });
      cur += len + 16;
    });
  });

  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const outOff = new Map(nodes.map(n => [n.id, 0])), inOff = new Map(nodes.map(n => [n.id, 0]));
  const ribbons = flows.map(e => {
    const s = byId[e.from], t = byId[e.to], v = safeNum(Math.max(0.1, CH2_NUM(CH2_P(e).value, 1)), 1, 0.1, 1e9);
    const thick = Math.max(4, v * scale);
    const so = outOff.get(e.from) || 0, ti = inOff.get(e.to) || 0;
    outOff.set(e.from, so + thick); inOff.set(e.to, ti + thick);
    if (down) {
      const x1 = r2(s.x + Math.min(s.w - 2, so)), y1 = r2(s.y + s.h);
      const x2 = r2(t.x + Math.min(t.w - 2, ti)), y2 = r2(t.y);
      const t1 = r2(Math.min(s.w, thick)), t2 = r2(Math.min(t.w, thick));
      const my = r2((y1 + y2) / 2);
      const d = `M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}H${r2(x2 + t2)}C${r2(x2 + t2)} ${my} ${r2(x1 + t1)} ${my} ${r2(x1 + t1)} ${y1}Z`;
      return { d, col: s.colorVar, w: thick, valText: String(r2(v)), lx: r2((x1 + x2 + t1) / 2), ly: r2(y1 + t1 + 10), p1: [r2(x1 + t1 / 2), y1], p2: [r2(x2 + t2 / 2), y2], down: true };
    }
    const x1 = r2(s.x + s.w), y1 = r2(s.y + Math.min(s.h - 2, so));
    const x2 = r2(t.x), y2 = r2(t.y + Math.min(t.h - 2, ti));
    const t1 = r2(Math.min(s.h, thick)), t2 = r2(Math.min(t.h, thick));
    const mx = r2((x1 + x2) / 2);
    const d = `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}V${r2(y2 + t2)}C${mx} ${r2(y2 + t2)} ${mx} ${r2(y1 + t1)} ${x1} ${r2(y1 + t1)}Z`;
    return { d, col: s.colorVar, w: thick, valText: String(r2(v)), lx: r2(x1 + 20), ly: r2(y1 + t1 / 2), p1: [x1, r2(y1 + t1 / 2)], p2: [x2, r2(y2 + t2 / 2)], down: false };
  });

  const maxX = Math.max(360, maxOf(nodes.map(n => n.x + n.w), 360)) + 108;
  const maxY = Math.max(240, maxOf(nodes.map(n => n.y + n.h), 240)) + 36;
  const bounds = CH2_applyPins(nodes, view, pos, { x: 0, y: 0, w: r2(maxX), h: r2(maxY) });
  const legend = [CH2_leg('<path d="M2 5C10 5 18 11 26 11" fill="none" stroke="var(--um-violet)" stroke-width="5" opacity="0.5"/>', 'Alluvial band', 'Cohort mass preserved across stages')];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CH2_snapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, alluvial: { ribbons, stepHeaders, down } }, CH2_gridVal(model, view));
}
CH2_alluvialGeo.rank = false;

function CH2_syncAlluvialParticles(svg, ribbons, u, show) {
  if (!svg || !svg.ownerDocument || typeof svg.ownerDocument.createElementNS !== 'function') return;
  let layer = svg.querySelector('.ch2-alluvial-particles');
  if (!show) { if (layer && layer.parentNode) layer.parentNode.removeChild(layer); return; }
  const ns = 'http://www.w3.org/2000/svg';
  if (!layer) {
    layer = svg.ownerDocument.createElementNS(ns, 'g');
    layer.setAttribute('class', 'um-trip ch2-alluvial-particles');
    layer.setAttribute('aria-hidden', 'true');
    svg.appendChild(layer);
  }
  const want = ribbons.length * 2;
  while (layer.children.length < want) {
    const c = svg.ownerDocument.createElementNS(ns, 'circle');
    c.setAttribute('r', '2.8');
    c.setAttribute('fill', 'var(--um-accent)');
    layer.appendChild(c);
  }
  while (layer.children.length > want && layer.lastChild) layer.removeChild(layer.lastChild);
  for (let ri = 0; ri < ribbons.length; ri++) {
    const rib = ribbons[ri];
    for (let k = 0; k < 2; k++) {
      const c = layer.children[ri * 2 + k];
      const phase = (((u * 1.35 - k * 0.25 - (ri % 3) * 0.08) % 1) + 1) % 1;
      const [x0, y0] = rib.p1, [x3, y3] = rib.p2;
      const m = 1 - phase;
      const c1 = rib.down ? [x0, (y0 + y3) / 2] : [(x0 + x3) / 2, y0];
      const c2 = rib.down ? [x3, (y0 + y3) / 2] : [(x0 + x3) / 2, y3];
      const cx = m * m * m * x0 + 3 * m * m * phase * c1[0] + 3 * m * phase * phase * c2[0] + phase * phase * phase * x3;
      const cy = m * m * m * y0 + 3 * m * m * phase * c1[1] + 3 * m * phase * phase * c2[1] + phase * phase * phase * y3;
      c.setAttribute('cx', String(r2(cx)));
      c.setAttribute('cy', String(r2(cy)));
      CH2_mSty(c, 'opacity', String(r2(Math.sin(phase * Math.PI) * 0.85 + 0.15)));
    }
  }
}

registerDiagramType('chart.alluvial', {
  title: 'alluvial flow chart',
  pack: CH2_PACK,
  untyped: 'Stage',
  untypedLine: null,
  elements: [{ type: 'chart.Stage', label: 'Cohort Stage' }],
  lines: [{ type: 'chart.Flow', label: 'Cohort Flow', props: { value: 10 } }],
  props: {
    'chart.Stage': [{ key: 'step', label: 'Stage Step', kind: 'number' }, { key: 'cohort', label: 'Cohort', kind: 'text' }, { key: 'value', label: 'Value', kind: 'number' }],
    'chart.Flow': [{ key: 'value', label: 'Flow Value', kind: 'number' }],
  },
  layout: CH2_alluvialGeo,
  draw(g) {
    if (!g.alluvial) return { under: '', over: '' };
    const { ribbons, stepHeaders, down } = g.alluvial;
    const hdrs = stepHeaders.map(h => `<text x="${h.x}" y="${h.y}" text-anchor="${h.anchor}" fill="var(--um-muted)" style="font:700 10px var(--um-sans, sans-serif)">${esc(h.label)}</text>`).join('');
    const rSvg = ribbons.map(r => `<path d="${r.d}" fill="color-mix(in srgb, ${r.col} 30%, transparent)" stroke="color-mix(in srgb, ${r.col} 58%, transparent)" stroke-width="0.9"/>`
      + (r.w >= 14 ? `<text x="${r.lx}" y="${r2(r.ly + 3.5)}" text-anchor="middle" fill="var(--um-text)" style="font:600 9px var(--um-mono, monospace)" opacity="0.82">${esc(r.valText)}</text>` : '')).join('');
    const labels = g.nodes.map(n => down
      ? `<text x="${r2(n.x + n.w / 2)}" y="${r2(n.y - 6)}" text-anchor="middle" fill="var(--um-text)" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(elName(n), 10, 96))}</text>`
      : `<text x="${r2(n.x + n.w + 8)}" y="${r2(n.y + n.h / 2 + 3.5)}" fill="var(--um-text)" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(elName(n), 10, 96))}</text>`).join('');
    return { under: `<g class="ch2-alluvial-ribbons">${hdrs}${rSvg}</g>`, over: `<g class="ch2-alluvial-labels">${labels}</g>` };
  },
  validate(model, view) {
    const out = [], I = CH2_idx(model), shown = new Set(CH2_ARR(view && view.nodeIds));
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const v = CH2_P(e).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v > 0)) {
        out.push({ level: 'error', rule: 'alluvial-flow', path: `edges[${i}].props.value`, ids: [e.id], message: `alluvial-flow: flow "${e.id}" value ${jsonText(v)} must be > 0` });
      }
    });
    return out;
  },
  rules: { 'alluvial-flow': 'alluvial cohort flows must have positive finite numeric values' },
  word: CH2_wordHook('Stage'),
  rows: CH2_rowsHook(['step', 'cohort', 'value']),
  text: CH2_textHook(),
  describe(model, viewId) {
    const v = CH2_ARR(model && model.views).find(x => CH2_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CH2_idx(model), ids = CH2_ARR(v.nodeIds).filter(id => I.at.has(id));
    const fs = CH2_edgeList(model, v, I).filter(e => CH2_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: an alluvial chart of ${CH2_plural(ids.length, 'stage')} and ${CH2_plural(fs.length, 'flow')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${CH2_word('Stage', n)} ${elName(n)}.`; }),
      ...fs.map(e => `${elName(I.at.get(e.from))} -> ${elName(I.at.get(e.to))}: ${CH2_P(e).value ?? 1}.`)].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) { return CH2_mEnter(svg, opts, 440); },
    ambient: CH2_mAmbient,
    interact: CH2_mFocusInteract,
    simulate: CH2_mSimulate,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = CH2_mClamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], al = geo && geo.alluvial;
      const maxCol = Math.max(1, maxOf(nodes.map(n => n.col || 0), 1));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const f = reset || !n ? 1 : CH2_mClamp01((u - ((n.col || 0) / maxCol) * 0.55) / 0.35);
        CH2_mSty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.ch2-alluvial-ribbons path').forEach((p, i, arr) => {
        const f = reset ? 1 : CH2_mClamp01((u - (i / Math.max(1, arr.length)) * 0.35) / 0.45);
        CH2_mSty(p, 'opacity', reset ? '' : String(r2(0.15 + 0.85 * f)));
      });
      CH2_syncAlluvialParticles(svg, (al && al.ribbons) || [], u, !reset && u > 0.001);
    },
    story(model, viewId) {
      const I = CH2_idx(model), v = CH2_view(model, viewId);
      const ids = CH2_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      return {
        id: `${(v && v.id) || 'alluvial'}-cohorts`,
        title: `${labelOr(v && v.title, 'Alluvial')} — Cohort Transitions`,
        steps: [
          { focus: [ids[0]], title: 'Initial Cohort', caption: `Starting cohort mass at ${elName(I.at.get(ids[0]))}.` },
          ...(ids.length > 1 ? [{ focus: ids.slice(-Math.min(2, ids.length)), title: 'Terminal Outcomes', caption: `Final cohort distribution across downstream stages.` }] : []),
        ],
      };
    },
  },
  edits: CH2_edits('chart.Stage', { step: 0, value: 25 }, 'chart.Flow'),
});

/* ============================================================================
   8. chart.forest — Meta-Analysis Forest Plot
   ============================================================================ */
function CH2_forestGeo({ model, view, pos }) {
  const I = CH2_idx(model), shown = [...new Set(CH2_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(CH2_ord(shown, pos));
  const items = shown.map((id, idx) => {
    const n = I.at.get(id), p = CH2_P(n);
    const isSummary = n.type === 'chart.Summary';
    const eff = CH2_NUM(p.effect, isSummary ? 0.35 : 0.2 + (idx % 3) * 0.18);
    const lo = CH2_NUM(p.ciLow, eff - (isSummary ? 0.14 : 0.25));
    const hi = CH2_NUM(p.ciHigh, eff + (isSummary ? 0.14 : 0.25));
    const wt = Math.max(1, CH2_NUM(p.weight, isSummary ? 100 : 20));
    return { id, n, isSummary, eff, lo, hi, wt };
  });
  const nullVal = CH2_NUM(CH2_P(view).nullValue ?? view?.nullValue, 0);
  const allVals = [nullVal, ...items.flatMap(it => [it.lo, it.hi, it.eff])];
  const minX = minOf(allVals, -1), maxX = maxOf(allVals, 1);
  const padSpan = (maxX - minX) * 0.12 || 0.5;
  const domMin = minX - padSpan, domMax = maxX + padSpan, domSpan = domMax - domMin || 1;
  const padL = 136, plotW = 240, rightW = 148, padT = 36, rowH = 30, rowGap = 6;
  const xOf = val => padL + ((val - domMin) / domSpan) * plotW;
  const maxWt = Math.max(1, maxOf(items.filter(it => !it.isSummary).map(it => it.wt), 1));
  const nodes = [], rowsMeta = [];

  items.forEach((it, ri) => {
    const y = padT + ri * (rowH + rowGap);
    const effX = xOf(it.eff), loX = xOf(it.lo), hiX = xOf(it.hi);
    const boxSz = it.isSummary ? 16 : CH2_CLAMP(6 + (it.wt / maxWt) * 10, 6, 16);
    const col = it.isSummary ? 'var(--um-violet)' : CH2_color(ri % 4);
    nodes.push({
      id: it.id, label: elName(it.n), type: it.n.type || 'chart.Study', k: it.isSummary ? 'frontend' : 'backend', shape: 'ch2-forest',
      colorVar: col, isSummary: it.isSummary, effX: r2(effX), loX: r2(loX), hiX: r2(hiX), boxSz: r2(boxSz),
      x: padL, y: r2(y), w: plotW, h: rowH, col: 0, row: ri,
      aria: `${CH2_word('Study', it.n)} ${elName(it.n)}: ${r2(it.eff)} [${r2(it.lo)}, ${r2(it.hi)}]`,
    });
    rowsMeta.push({ y: r2(y + rowH / 2 + 3.5), name: elName(it.n), wt: it.isSummary ? '100%' : `${r2(it.wt)}%`, stat: `${r2(it.eff)} [${r2(it.lo)}, ${r2(it.hi)}]`, isSummary: it.isSummary });
  });

  const totalH = padT + Math.max(1, items.length) * (rowH + rowGap) + 32;
  const bounds = CH2_applyPins(nodes, view, pos, { x: 0, y: 0, w: r2(padL + plotW + rightW + 20), h: r2(totalH) });
  const legend = [
    CH2_leg('<line x1="3" y1="8" x2="25" y2="8" stroke="var(--um-cyan)" stroke-width="1.5"/><rect x="10" y="4" width="8" height="8" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.3"/>', 'Study CI', 'Effect square sized by weight + 95% CI'),
    CH2_leg('<path d="M4 8L14 3L24 8L14 13Z" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.4"/>', 'Pooled effect', 'Meta-analytic summary diamond'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CH2_snapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, forest: { padL, padT, plotW, totalH: bounds.h - 24, nullX: r2(xOf(nullVal)), nullVal, domMin, domMax, rowsMeta } }, CH2_gridVal(model, view));
}
CH2_forestGeo.rank = false;

registerDiagramType('chart.forest', {
  title: 'meta-analysis forest plot',
  pack: CH2_PACK,
  untyped: 'Study',
  untypedLine: null,
  elements: [{ type: 'chart.Study', label: 'Study' }, { type: 'chart.Summary', label: 'Pooled Summary' }],
  lines: [],
  props: {
    'chart.Study': [
      { key: 'effect', label: 'Effect Estimate', kind: 'number' },
      { key: 'ciLow', label: 'CI Lower', kind: 'number' },
      { key: 'ciHigh', label: 'CI Upper', kind: 'number' },
      { key: 'weight', label: 'Weight (%)', kind: 'number' },
    ],
    'chart.Summary': [
      { key: 'effect', label: 'Pooled Effect', kind: 'number' },
      { key: 'ciLow', label: 'CI Lower', kind: 'number' },
      { key: 'ciHigh', label: 'CI Upper', kind: 'number' },
    ],
  },
  layout: CH2_forestGeo,
  draw(g) {
    if (!g.forest) return { under: '', over: '' };
    const { padL, padT, plotW, totalH, nullX, nullVal, domMin, domMax, rowsMeta } = g.forest;
    const hdr = `<text x="16" y="${padT - 12}" fill="var(--um-muted)" style="font:700 9.5px var(--um-sans, sans-serif)">Study</text>`
      + `<text x="${r2(padL + plotW / 2)}" y="${padT - 12}" text-anchor="middle" fill="var(--um-muted)" style="font:700 9.5px var(--um-sans, sans-serif)">Effect (95% CI)</text>`
      + `<text x="${r2(padL + plotW + 14)}" y="${padT - 12}" fill="var(--um-muted)" style="font:700 9.5px var(--um-sans, sans-serif)">Est [CI]</text>`;
    const nullLine = `<line x1="${nullX}" y1="${padT - 4}" x2="${nullX}" y2="${totalH}" stroke="var(--um-border-2)" stroke-width="1.3" stroke-dasharray="4 3"/>`;
    const axis = `<line x1="${padL}" y1="${totalH}" x2="${r2(padL + plotW)}" y2="${totalH}" stroke="var(--um-border-2)" stroke-width="1.2"/>`
      + `<text x="${padL}" y="${totalH + 14}" text-anchor="middle" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${r2(domMin)}</text>`
      + `<text x="${nullX}" y="${totalH + 14}" text-anchor="middle" fill="var(--um-text)" style="font:600 9px var(--um-mono, monospace)">${r2(nullVal)}</text>`
      + `<text x="${r2(padL + plotW)}" y="${totalH + 14}" text-anchor="middle" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${r2(domMax)}</text>`;
    const rows = rowsMeta.map(r => `<text x="16" y="${r.y}" fill="var(--um-text)" style="font:${r.isSummary ? 700 : 500} 10px var(--um-sans, sans-serif)">${esc(fit(r.name, 10, padL - 26))}</text>`
      + `<text x="${r2(padL + plotW + 14)}" y="${r.y}" fill="var(--um-text)" style="font:${r.isSummary ? 700 : 500} 9.5px var(--um-mono, monospace)">${esc(r.stat)}</text>`).join('');
    return { under: `<g class="ch2-forest-grid">${hdr}${nullLine}${axis}</g>`, over: `<g class="ch2-forest-table">${rows}</g>` };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH2_ARR(view && view.nodeIds));
    CH2_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH2_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH2_P(n);
      if (p.ciLow != null && p.effect != null && p.ciHigh != null) {
        const l = Number(p.ciLow), e = Number(p.effect), h = Number(p.ciHigh);
        if ([l, e, h].some(x => !Number.isFinite(x)) || l > e || e > h) {
          out.push({ level: 'error', rule: 'forest-ci', path: `nodes[${i}].props`, ids: [n.id], message: `forest-ci: "${elName(n)}" must satisfy ciLow <= effect <= ciHigh` });
        }
      }
    });
    return out;
  },
  rules: { 'forest-ci': 'forest plot studies must satisfy ciLow <= effect <= ciHigh' },
  word: CH2_wordHook('Study'),
  rows: CH2_rowsHook(['effect', 'ciLow', 'ciHigh', 'weight']),
  text: CH2_textHook(),
  describe(model, viewId) {
    const v = CH2_ARR(model && model.views).find(x => CH2_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CH2_idx(model), ids = CH2_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a meta-analysis forest plot of ${CH2_plural(ids.length, 'row')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH2_P(n); return `${CH2_word('Study', n)} ${elName(n)}: ${p.effect ?? 0} [${p.ciLow ?? 0}, ${p.ciHigh ?? 0}].`; })].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return CH2_mEnter(svg, opts, 420); },
    ambient: CH2_mAmbient,
    interact: CH2_mFocusInteract,
    simulate: CH2_mSimulate,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = CH2_mClamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const idxMap = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = byId.get(id);
        if (reset || !n) {
          CH2_mSty(el, 'opacity', '1');
          CH2_mSty(el, 'transform', '');
          CH2_mSty(el, 'transformOrigin', '');
          return;
        }
        const f = CH2_mClamp01((u - (idxMap.get(id) || 0) * 0.6) / 0.35);
        CH2_mSty(el, 'opacity', String(r2(0.18 + 0.82 * f)));
        CH2_mSty(el, 'transformOrigin', `${r2(n.effX ?? n.x + n.w / 2)}px ${r2(n.y + n.h / 2)}px`);
        CH2_mSty(el, 'transform', `scaleX(${r2(0.15 + 0.85 * f)})`);
      });
    },
    story(model, viewId) {
      const I = CH2_idx(model), v = CH2_view(model, viewId);
      const ids = CH2_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      const studies = ids.filter(id => I.at.get(id).type !== 'chart.Summary');
      const summary = ids.find(id => I.at.get(id).type === 'chart.Summary');
      const steps = [
        studies.length ? { focus: studies, title: 'Individual Study CIs', caption: `Confidence intervals and weights across ${CH2_plural(studies.length, 'study')}.` } : null,
        summary ? { focus: [summary], title: 'Pooled Summary', caption: `Combined meta-analytic estimate: ${elName(I.at.get(summary))}.` } : null,
      ].filter(Boolean);
      return steps.length ? { id: `${(v && v.id) || 'forest'}-summary`, title: `${labelOr(v && v.title, 'Forest Plot')} — Effect Summary`, steps } : null;
    },
  },
  edits: CH2_edits('chart.Study', { effect: 0.25, ciLow: 0.05, ciHigh: 0.45, weight: 20 }),
});

/* ============================================================================
   9. chart.hexmap — Hexbin / Tile Grid Map
   ============================================================================ */
function CH2_hexmapGeo({ model, view, pos }) {
  const I = CH2_idx(model), shown = [...new Set(CH2_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(CH2_ord(shown, pos));
  const flat = view && view.direction === 'down';
  const items = shown.map((id, idx) => {
    const n = I.at.get(id), p = CH2_P(n);
    const q = safeNum(p.q, idx % 4, -50, 50);
    const r = safeNum(p.r, Math.floor(idx / 4), -50, 50);
    const val = safeNum(p.value, 50, -1e6, 1e6);
    return { id, n, p, q, r, val };
  });
  const vals = items.map(it => it.val);
  const minV = vals.length ? minOf(vals, 0) : 0, maxV = vals.length ? maxOf(vals, 1) : 1;
  const spanV = maxV - minV || 1;
  const dx = flat ? 48 : 56, dy = flat ? 56 : 48;
  const rawPts = items.map(it => {
    const px = flat ? dx * it.q : dx * (it.q + it.r * 0.5);
    const py = flat ? dy * (it.r + it.q * 0.5) : dy * it.r;
    return { ...it, px, py };
  });
  const minPx = rawPts.length ? minOf(rawPts.map(x => x.px), 0) : 0;
  const minPy = rawPts.length ? minOf(rawPts.map(x => x.py), 0) : 0;
  const pad = 48, boxW = 40, boxH = 32;
  const nodes = [];

  rawPts.forEach(it => {
    const cx = pad + (it.px - minPx);
    const cy = pad + (it.py - minPy);
    const ratio = maxV === minV ? 0.5 : (it.val - minV) / spanV;
    const tok = ratio >= 0.7 ? 'var(--um-rose)' : ratio >= 0.4 ? 'var(--um-amber)' : 'var(--um-cyan)';
    const pct = Math.round(14 + ratio * 38);
    nodes.push({
      id: it.id, label: elName(it.n), type: it.n.type || 'chart.Hex', k: 'backend', shape: 'ch2-hex',
      colorVar: tok, fillVar: `color-mix(in srgb, ${tok} ${pct}%, var(--um-panel))`,
      hexR: 30, flatHex: flat, code: it.p.code || elName(it.n), subLabel: it.p.value != null ? String(r2(it.val)) : '',
      x: r2(cx - boxW / 2), y: r2(cy - boxH / 2), w: boxW, h: boxH, col: it.q, row: it.r,
      aria: `${CH2_word('Hex', it.n)} ${elName(it.n)} (${it.q}, ${it.r}): ${it.val}`,
    });
  });

  const maxX = Math.max(240, maxOf(nodes.map(n => n.x + n.w), 240)) + 44;
  const maxY = Math.max(180, maxOf(nodes.map(n => n.y + n.h), 180)) + 44;
  const bounds = CH2_applyPins(nodes, view, pos, { x: 0, y: 0, w: r2(maxX), h: r2(maxY) });
  const legend = [
    CH2_leg('<polygon points="8,2 20,2 25,8 20,14 8,14 3,8" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.3"/>', `Low (${r2(minV)})`, 'Lower regional metric'),
    CH2_leg('<polygon points="8,2 20,2 25,8 20,14 8,14 3,8" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.3"/>', `High (${r2(maxV)})`, 'Hotspot hex tile'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return CH2_snapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown }, CH2_gridVal(model, view));
}
CH2_hexmapGeo.rank = false;

registerDiagramType('chart.hexmap', {
  title: 'hexbin tile grid map',
  pack: CH2_PACK,
  untyped: 'Hex',
  untypedLine: null,
  elements: [{ type: 'chart.Hex', label: 'Hex Tile' }],
  lines: [],
  props: {
    'chart.Hex': [
      { key: 'q', label: 'Axial Q', kind: 'number' },
      { key: 'r', label: 'Axial R', kind: 'number' },
      { key: 'code', label: 'Code', kind: 'text' },
      { key: 'value', label: 'Value', kind: 'number' },
      { key: 'cluster', label: 'Cluster', kind: 'text' },
    ],
  },
  layout: CH2_hexmapGeo,
  validate(model, view) {
    const out = [], shown = new Set(CH2_ARR(view && view.nodeIds)), seen = new Set();
    CH2_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH2_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH2_P(n);
      if (p.q != null && p.r != null) {
        const k = `${p.q}|${p.r}`;
        if (seen.has(k)) out.push({ level: 'warning', rule: 'hexmap-dup', path: `nodes[${i}]`, ids: [n.id], message: `hexmap-dup: duplicate hex coordinate (${p.q}, ${p.r})` });
        seen.add(k);
      }
    });
    return out;
  },
  rules: { 'hexmap-dup': 'hexmap tiles should use unique axial (q, r) coordinates' },
  word: CH2_wordHook('Hex'),
  rows: CH2_rowsHook(['q', 'r', 'code', 'value', 'cluster']),
  text: CH2_textHook(),
  describe(model, viewId) {
    const v = CH2_ARR(model && model.views).find(x => CH2_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CH2_idx(model), ids = CH2_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a hexbin tile map of ${CH2_plural(ids.length, 'tile')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH2_P(n); return `${CH2_word('Hex', n)} ${elName(n)} (${p.q ?? 0}, ${p.r ?? 0}): ${p.value ?? 0}.`; })].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return CH2_mEnter(svg, opts, 420); },
    ambient: CH2_mAmbient,
    interact: CH2_mFocusInteract,
    simulate: CH2_mSimulate,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = CH2_mClamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const idxMap = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id'), n = byId.get(id);
        if (reset || !n) {
          CH2_mSty(el, 'opacity', '1');
          CH2_mSty(el, 'transform', '');
          CH2_mSty(el, 'transformOrigin', '');
          return;
        }
        const f = CH2_mClamp01((u - (idxMap.get(id) || 0) * 0.55) / 0.4);
        CH2_mSty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
        CH2_mSty(el, 'transformOrigin', `${r2(n.x + n.w / 2)}px ${r2(n.y + n.h / 2)}px`);
        CH2_mSty(el, 'transform', `scale(${r2(0.7 + 0.3 * f)})`);
      });
    },
    story(model, viewId) {
      const I = CH2_idx(model), v = CH2_view(model, viewId);
      const ids = CH2_ARR(v && v.nodeIds).filter(id => I.at.has(id));
      if (!ids.length) return null;
      const peak = ids.slice().sort((a, b) => CH2_NUM(CH2_P(I.at.get(b)).value, 0) - CH2_NUM(CH2_P(I.at.get(a)).value, 0))[0];
      return {
        id: `${(v && v.id) || 'hexmap'}-grid`,
        title: `${labelOr(v && v.title, 'Hexmap')} — Regional Hex Grid`,
        steps: [
          { focus: [ids[0]], title: 'Grid Origin', caption: `Starting hex cell ${elName(I.at.get(ids[0]))}.` },
          { focus: [peak], title: 'Regional Hotspot', caption: `Peak intensity at hex ${elName(I.at.get(peak))}.` },
        ],
      };
    },
  },
  edits: CH2_edits('chart.Hex', { q: 2, r: 1, code: 'HX', value: 45 }),
});

export { CH2_PACK };
