import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { PRIMITIVES, drawPackGlyph, maxOf } from '../typed/draw.js';

/* ---------- UX & Information Architecture Pack (umlimator/ux) ----------
   Two semantic diagram types:
   - ux.wireframe (Low-Fidelity UI Wireframe & Screen Flow)
   - ux.sitemap   (Information Architecture / Sitemap)
   Zero literal colors; all styling uses --um-* CSS custom properties. */

const UX_PACK = 'ux';

const UX_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const UX_ARR = x => (Array.isArray(x) ? x : []);
const UX_HAS = x => x != null && String(x).trim() !== '';
const UX_P = x => (UX_OBJ(x && x.props) ? x.props : {});
const UX_CLAMP = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const uxName = elName;
const uxPlural = (k, w) => `${k} ${k === 1 ? w : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;
const uxNKind = (n, fb) => (n && typeof n.type === 'string' && n.type.includes('.') ? kindWord(n.type) : fb);
const uxEKind = (e, fb) => (e && typeof e.type === 'string' && e.type.includes('.') ? kindWord(e.type) : fb);
const uxEAria = (e, fb, sL, tL) => {
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${uxEKind(e, fb)}${lbl} from ${sL} to ${tL}`;
};

const UX_PALETTE = [
  'var(--um-cyan)',
  'var(--um-violet)',
  'var(--um-green)',
  'var(--um-amber)',
  'var(--um-rose)',
  'var(--um-slate)',
];
const uxTone = (t, i = 0) =>
  typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)
    ? `var(--um-${t})`
    : UX_PALETTE[((i % UX_PALETTE.length) + UX_PALETTE.length) % UX_PALETTE.length];

const uxLegend = (name, says, svg) =>
  `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const uxGrid = (model, view) => {
  const vg = UX_OBJ(view) && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = UX_OBJ(model) && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};
const uxSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
const uxSnapBox = (b, g) => (!g ? b : { ...b, x: uxSnap(b.x, g), y: uxSnap(b.y, g), w: Math.max(g, uxSnap(b.w, g)), h: Math.max(g, uxSnap(b.h, g)) });
const uxSnapGeo = (geo, g) => {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => uxSnapBox(n, g));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = geo.edges.map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    pts: (e.pts || []).map(([px, py]) => [uxSnap(px, g), uxSnap(py, g)]),
    ...(e.lbl ? { lbl: uxSnapBox(e.lbl, g) } : {}),
  }));
  const families = (geo.families || []).map(f => uxSnapBox(f, g));
  const bounds = uxSnapBox(geo.bounds, g);
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: uxSnap(n.x + n.w / 2, g), y: uxSnap(n.y + n.h / 2, g) }));
  return { ...geo, nodes, edges, families, byId, bounds, slots };
};

const uxView = (model, view) =>
  (UX_OBJ(view) ? view : UX_ARR(model && model.views).find(v => UX_OBJ(v) && v.id === view)) || null;

const uxNewId = (model, base) => {
  const used = usedIds(model, new Set());
  let k = 1;
  while (used.has(`${base}-${k}`)) k++;
  return `${base}-${k}`;
};

function uxIndex(model, view) {
  const N = new Map(), E = new Map(), path = new Map();
  UX_ARR(model && model.nodes).forEach((n, i) => {
    if (UX_OBJ(n) && typeof n.id === 'string' && !isGone(n) && !N.has(n.id)) {
      N.set(n.id, n);
      path.set(n.id, `nodes[${i}]`);
    }
  });
  UX_ARR(view && view.nodes).forEach((n, j) => {
    if (UX_OBJ(n) && typeof n.id === 'string' && !isGone(n) && !N.has(n.id)) {
      N.set(n.id, n);
      path.set(n.id, `view.nodes[${j}]`);
    }
  });
  UX_ARR(model && model.edges).forEach((e, i) => {
    if (UX_OBJ(e) && typeof e.id === 'string' && !isGone(e) && !E.has(e.id)) {
      E.set(e.id, e);
      path.set(e.id, `edges[${i}]`);
    }
  });
  const ids = view
    ? [...new Set(UX_ARR(view.nodeIds).filter(id => N.has(id)))]
    : [...N.keys()];
  const on = new Set(ids);
  const list = view && Array.isArray(view.edges)
    ? [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))]
    : [...E.values()];
  const lines = list.filter(e => UX_OBJ(e) && typeof e.id === 'string' && !isGone(e) && on.has(e.from) && on.has(e.to));
  return { N, E, path, ids, on, lines };
}

function uxLinePts(a, b) {
  const ax = a.x + a.w / 2, ay = a.y + a.h / 2;
  const bx = b.x + b.w / 2, by = b.y + b.h / 2;
  if (Math.abs(ax - bx) < 1 && Math.abs(ay - by) < 1) {
    return [[ax, ay], [ax + 24, ay - 24], [ax + 24, ay]];
  }
  const dx = bx - ax, dy = by - ay;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const sx = dx >= 0 ? a.x + a.w : a.x;
    const tx = dx >= 0 ? b.x : b.x + b.w;
    if (Math.abs(ay - by) < 2) return [[r2(sx), r2(ay)], [r2(tx), r2(by)]];
    const mx = r2((sx + tx) / 2);
    return [[r2(sx), r2(ay)], [mx, r2(ay)], [mx, r2(by)], [r2(tx), r2(by)]];
  }
  const sy = dy >= 0 ? a.y + a.h : a.y;
  const ty = dy >= 0 ? b.y : b.y + b.h;
  if (Math.abs(ax - bx) < 2) return [[r2(ax), r2(sy)], [r2(bx), r2(ty)]];
  const my = r2((sy + ty) / 2);
  return [[r2(ax), r2(sy)], [r2(ax), my], [r2(bx), my], [r2(bx), r2(ty)]];
}

function uxFinishGeo(nodes, rawEdges, model, view, extra = {}) {
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = rawEdges
    .filter(e => byId[e.from] && byId[e.to])
    .map(e => {
      const s = byId[e.from], t = byId[e.to];
      const pts = Array.isArray(e.pts) && e.pts.length >= 2 ? e.pts : uxLinePts(s, t);
      const p1 = pts[0], p2 = pts[pts.length - 1];
      const fs = Math.abs(p2[0] - p1[0]) >= Math.abs(p2[1] - p1[1]) ? (p2[0] >= p1[0] ? 'R' : 'L') : (p2[1] >= p1[1] ? 'B' : 'T');
      const ts = fs === 'R' ? 'L' : fs === 'L' ? 'R' : fs === 'B' ? 'T' : 'B';
      const midIdx = Math.floor(pts.length / 2);
      const ma = pts[Math.max(0, midIdx - 1)], mb = pts[midIdx];
      const lbl = UX_HAS(e.label)
        ? { x: r2((ma[0] + mb[0]) / 2 - textW(e.label, 10) / 2 - 4), y: r2((ma[1] + mb[1]) / 2 - 9), w: Math.ceil(textW(e.label, 10) + 8), h: 18, text: String(e.label) }
        : undefined;
      return {
        ...e,
        _id: e.id,
        s,
        t,
        p1,
        p2,
        fs,
        ts,
        pts,
        ...(lbl ? { lbl } : {}),
        end: e.end || { from: 'none', to: 'arrow' },
        aria: e.aria || uxEAria(e, extra.defaultEdgeKind || 'Link', s.label, t.label),
      };
    });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y, w, h) => {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h);
  };
  nodes.forEach(n => grow(n.x, n.y, n.w, n.h));
  (extra.families || []).forEach(f => grow(f.x, f.y, f.w, f.h));
  if (extra.bounds) grow(extra.bounds.x, extra.bounds.y, extra.bounds.w, extra.bounds.h);
  const pad = extra.pad ?? 28;
  const bounds = Number.isFinite(x0)
    ? { x: r2(x0 - pad), y: r2(y0 - pad), w: r2(Math.max(160, x1 - x0 + 2 * pad)), h: r2(Math.max(100, y1 - y0 + 2 * pad)) }
    : { x: 0, y: 0, w: 480, h: 320 };
  const geo = {
    nodes,
    edges,
    groups: [],
    families: extra.families || [],
    byId,
    bounds,
    map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: extra.legend || [],
    ...extra.data,
  };
  return uxSnapGeo(geo, uxGrid(model, view));
}

const UX_M_STY = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const UX_M_WAAPI = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function uxM_enter(svg, opts, duration = 420) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.node,.family').forEach((el, i) => {
    const a = UX_M_WAAPI(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 28, 340), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function uxM_focusInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
      el.classList.remove('um-wave');
      UX_M_STY(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    UX_M_STY(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    UX_M_STY(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}

function uxMakeEdits(defaultNodeType, defaultLineType, extraProps = () => ({})) {
  return {
    add(model, view, entry, label, at) {
      const V = uxView(model, view);
      if (!V || !UX_OBJ(entry)) return null;
      const text = String(label ?? '').trim() || entry.label || kindWord(entry.type || defaultNodeType);
      const type = entry.type || defaultNodeType;
      const sel = UX_ARR(at && at.sel).find(id => id != null);
      return [{ op: 'add', element: { id: uxNewId(model, type.split('.').pop().toLowerCase()), type, label: text, ...(sel ? { parent: sel } : {}), ...extraProps(type) }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = uxView(model, view);
      if (!V) return null;
      if (from === to) return { error: 'Cannot connect an element to itself' };
      const type = UX_OBJ(line) && line.type ? line.type : defaultLineType;
      return [{ op: 'add', element: { id: uxNewId(model, 'link'), type, from, to }, view: V.id }];
    },
    remove(model, view, ids, fromModel) {
      const V = uxView(model, view);
      if (!V || !UX_ARR(ids).length || !fromModel) return null;
      return ids.map(id => ({ op: 'delete', id }));
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    moveTo(model, view, id, at) {
      const V = uxView(model, view);
      if (!V || !UX_OBJ(at)) return null;
      const cur = (V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]] : Array.isArray(at.pt) ? [Math.round(at.pt[0] / 80), Math.round(at.pt[1] / 60)] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

const UX_WIN = PRIMITIVES.wireframeWin({ barH: 18 });
const UX_CHAMFER = PRIMITIVES.chamferRect({ ch: 8, corners: ['tr'] });
const UX_STADIUM = PRIMITIVES.stadium();

const UX_SHAPES = {
  'ux-wireframe': {
    size: n => {
      const blocks = UX_ARR(n.blocks);
      const rows = Math.max(2, Math.min(5, blocks.length || 3));
      const minW = Math.max(176, Math.min(260, Math.ceil(Math.max(textW(n.label, 12), textW(n.url || '', 9.5)) + 58)));
      return { w: minW, h: 46 + rows * 20 + (n.cta ? 26 : 0) };
    },
    out: (n, d = 0) => UX_WIN.out(n, d),
    face: n => UX_WIN.face(n),
    inset: (n, side, t) => UX_WIN.inset(n, side, t),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = 'var(--um-panel)';
      const dOut = UX_WIN.out(n, 0);
      const det = UX_WIN.det(n, tone, bg);
      const isModal = n.type === 'ux.Modal' || n.type === 'ux.Drawer';
      const glyphSvg = drawPackGlyph('ux.browser', n.x + n.w - 22, n.y + 2, 14, { color: tone });
      const titleX = r2(n.x + 28);
      const urlTxt = n.url ? fit(n.url, 9, n.w - 58) : '';
      const headLbl = urlTxt || fit(n.label, 10, n.w - 58);
      const blocks = UX_ARR(n.blocks);
      let sy = n.y + 24;
      const skel = [];
      skel.push(`<text x="${r2(n.x + 10)}" y="${r2(sy + 11)}" class="n-label" fill="var(--um-text)" style="font:700 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 20))}</text>`);
      sy += 18;
      const items = blocks.length ? blocks.slice(0, 4) : ['header', 'content', 'list'];
      items.forEach((b, idx) => {
        const bw = n.w - 20;
        const kind = typeof b === 'string' ? b.toLowerCase() : 'block';
        if (/nav|header|tabs/.test(kind)) {
          skel.push(`<rect x="${r2(n.x + 10)}" y="${r2(sy)}" width="${bw}" height="12" rx="3" fill="color-mix(in srgb, ${tone} 14%, var(--um-panel))" stroke="var(--um-border)"/>`);
        } else if (/input|form|search/.test(kind)) {
          skel.push(`<rect x="${r2(n.x + 10)}" y="${r2(sy)}" width="${bw}" height="14" rx="4" fill="var(--um-stage-bg)" stroke="var(--um-border-2)"/>`);
          skel.push(`<text x="${r2(n.x + 15)}" y="${r2(sy + 10)}" fill="var(--um-muted)" style="font:500 8.5px var(--um-sans, sans-serif)">${esc(fit(typeof b === 'string' ? b : 'Input', 8.5, bw - 10))}</text>`);
        } else {
          const w1 = r2(bw * (idx % 2 === 0 ? 0.62 : 0.84));
          skel.push(`<rect x="${r2(n.x + 10)}" y="${r2(sy + 2)}" width="${w1}" height="8" rx="4" fill="color-mix(in srgb, var(--um-muted) 22%, transparent)"/>`);
          skel.push(`<rect x="${r2(n.x + 10)}" y="${r2(sy + 12)}" width="${r2(bw * 0.48)}" height="5" rx="2.5" fill="color-mix(in srgb, var(--um-muted) 14%, transparent)"/>`);
        }
        sy += 19;
      });
      if (n.cta) {
        const cw = Math.min(n.w - 20, Math.max(64, Math.ceil(textW(n.cta, 9.5) + 18)));
        const cy = r2(n.y + n.h - 24);
        skel.push(`<rect x="${r2(n.x + n.w - cw - 10)}" y="${cy}" width="${cw}" height="17" rx="5" class="n-det n-accent" fill="${tone}" stroke="none"/>`);
        skel.push(`<text x="${r2(n.x + n.w - cw / 2 - 10)}" y="${r2(cy + 11.5)}" text-anchor="middle" fill="var(--um-panel)" style="font:700 9px var(--um-sans, sans-serif)">${esc(fit(n.cta, 9, cw - 8))}</text>`);
      } else {
        skel.push(`<rect x="${r2(n.x + 10)}" y="${r2(n.y + n.h - 10)}" width="${r2(Math.max(24, n.w - 20))}" height="3" rx="1.5" class="n-det n-accent" fill="${tone}"/>`);
      }
      return `<g class="node ux-wireframe" data-id="${esc(n.id)}" data-shape="ux-wireframe" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"${isModal ? ' stroke-dasharray="5 3"' : ''}/>`
        + det + glyphSvg
        + `<text x="${titleX}" y="${r2(n.y + 12)}" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${esc(headLbl)}</text>`
        + skel.join('') + `</g>`;
    },
  },
  'ux-page': {
    size: n => ({
      w: Math.max(132, Math.min(220, Math.ceil(Math.max(textW(n.label, 12), textW(n.slug || '', 9.5)) + (n.auth ? 44 : 28)))),
      h: n.slug ? 52 : 40,
    }),
    out: (n, d = 0) => {
      if (n.pageKind === 'home') return UX_STADIUM.out(n, d);
      if (n.pageKind === 'section' || n.pageKind === 'redirect') return UX_CHAMFER.out(n, d);
      return boxOut(8)(n, d);
    },
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => {
      if (n.pageKind === 'home') return UX_STADIUM.inset(n, side, t);
      if (n.pageKind === 'section' || n.pageKind === 'redirect') return UX_CHAMFER.inset(n, side, t);
      return 0;
    },
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const dOut = UX_SHAPES['ux-page'].out(n, 0);
      const isModal = n.pageKind === 'modal';
      const cx = r2(n.x + n.w / 2);
      const lock = n.auth ? drawPackGlyph('lock', n.x + n.w - 20, n.y + 6, 13, { color: 'var(--um-amber)', className: 'n-det n-accent' }) : '';
      const accent = n.pageKind === 'home'
        ? `<path d="M${r2(n.x + 16)} ${r2(n.y + 2.5)}H${r2(n.x + n.w - 16)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.6"/>`
        : `<rect x="${r2(n.x + 4)}" y="${r2(n.y + 6)}" width="3.5" height="${r2(Math.max(8, n.h - 12))}" rx="1.75" class="n-det n-accent" fill="${tone}" stroke="none"/>`;
      const slugEl = n.slug
        ? `<text x="${cx}" y="${r2(n.y + 39)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-mono, monospace)">${esc(fit(n.slug, 9.5, n.w - 20))}</text>`
        : '';
      return `<g class="node ux-page" data-id="${esc(n.id)}" data-shape="ux-page" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="${n.pageKind === 'home' ? '2' : '1.5'}"${isModal ? ' stroke-dasharray="5 3"' : ''}/>`
        + accent + lock
        + `<text x="${cx}" y="${r2(n.y + (n.slug ? 22 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - (n.auth ? 38 : 20)))}</text>`
        + slugEl + `</g>`;
    },
  },
};
for (const [k, S] of Object.entries(UX_SHAPES)) {
  S.ports = (n, side, c = 1) => portsOn(S, n, side, c);
  SHAPE[k] = S;
}

/* ============================================================================
   1. ux.wireframe — Low-Fidelity UI Wireframe & Screen Flow
   ============================================================================ */
const UX_WIREFRAME_RULES = {
  'wireframe-flow': 'transitions should connect screens included in the wireframe view',
  'wireframe-cta': 'screens with outgoing transitions should specify a CTA or trigger label',
};

function uxWireframeLayout(model, view, { pos = {} } = {}) {
  const I = uxIndex(model, view);
  const down = view.direction === 'down';
  const adj = new Map(I.ids.map(id => [id, []]));
  const indeg = new Map(I.ids.map(id => [id, 0]));
  I.lines.forEach(e => {
    if (e.from !== e.to && adj.has(e.from) && adj.has(e.to)) {
      adj.get(e.from).push(e.to);
      indeg.set(e.to, (indeg.get(e.to) || 0) + 1);
    }
  });
  const rank = new Map();
  const q = I.ids.filter(id => (indeg.get(id) || 0) === 0);
  if (!q.length && I.ids.length) q.push(I.ids[0]);
  q.forEach(id => rank.set(id, 0));
  for (let i = 0; i < q.length; i++) {
    const u = q[i], r = rank.get(u) || 0;
    (adj.get(u) || []).forEach(v => {
      if (!rank.has(v)) { rank.set(v, r + 1); q.push(v); }
    });
  }
  I.ids.forEach((id, i) => { if (!rank.has(id)) rank.set(id, i); });

  const byRank = new Map();
  I.ids.forEach(id => {
    const pin = Array.isArray(pos[id]) ? pos[id] : null;
    const rk = pin ? (down ? pin[1] : pin[0]) : rank.get(id);
    if (!byRank.has(rk)) byRank.set(rk, []);
    byRank.get(rk).push(id);
  });
  const sortedRanks = [...byRank.keys()].sort((a, b) => a - b);
  sortedRanks.forEach(rk => {
    byRank.get(rk).sort((a, b) => {
      const pa = Array.isArray(pos[a]) ? pos[a] : null;
      const pb = Array.isArray(pos[b]) ? pos[b] : null;
      if (pa && pb) return down ? pa[0] - pb[0] : pa[1] - pb[1];
      return I.ids.indexOf(a) - I.ids.indexOf(b);
    });
  });

  const gapX = 68, gapY = 48;
  const sized = new Map();
  I.ids.forEach((id, idx) => {
    const n = I.N.get(id), p = UX_P(n);
    const kind = uxNKind(n, 'Screen');
    const base = {
      id,
      label: uxName(n),
      type: n.type || 'ux.Screen',
      k: 'file',
      shape: 'ux-wireframe',
      tone: uxTone(p.tone, idx),
      url: UX_HAS(p.url) ? String(p.url) : undefined,
      cta: UX_HAS(p.cta) ? String(p.cta) : undefined,
      blocks: UX_ARR(p.blocks),
      aria: `${kind} ${uxName(n)}${UX_HAS(p.cta) ? `, CTA ${p.cta}` : ''}`,
    };
    sized.set(id, { ...base, ...SHAPE['ux-wireframe'].size(base) });
  });

  const nodes = [];
  let cursorMain = 40;
  sortedRanks.forEach((rk, ri) => {
    const ids = byRank.get(rk);
    const maxW = maxOf(ids.map(id => sized.get(id).w), 120);
    const maxH = maxOf(ids.map(id => sized.get(id).h), 60);
    let cursorCross = 40;
    ids.forEach((id, ci) => {
      const s = sized.get(id);
      const pin = Array.isArray(pos[id]) ? pos[id] : null;
      const x = down ? cursorCross + (pin ? pin[0] * 24 : 0) : cursorMain + (pin ? pin[0] * 24 : 0);
      const y = down ? cursorMain + (pin ? pin[1] * 24 : 0) : cursorCross + (pin ? pin[1] * 24 : 0);
      nodes.push({ ...s, x: r2(x), y: r2(y), col: down ? ci : ri, row: down ? ri : ci });
      cursorCross += (down ? s.w + gapX : s.h + gapY);
    });
    cursorMain += (down ? maxH + gapY : maxW + gapX);
  });

  const rawEdges = I.lines.map(e => ({
    id: e.id,
    type: e.type || 'ux.Transition',
    from: e.from,
    to: e.to,
    label: UX_HAS(e.label) ? String(e.label).trim() : undefined,
    end: e.type === 'uml.CommentLink' ? { from: 'none', to: 'none', dashed: true } : { from: 'none', to: 'arrow', dashed: e.type === 'ux.Redirect' },
    aria: uxEAria(e, 'Transition', uxName(I.N.get(e.from) || { id: e.from }), uxName(I.N.get(e.to) || { id: e.to })),
  }));

  return uxFinishGeo(nodes, rawEdges, model, view, {
    defaultEdgeKind: 'Transition',
    legend: [
      uxLegend('Screen', 'wireframe frame with CTA hotspot', '<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-panel)" stroke="var(--um-cyan)"/><rect x="14" y="9" width="8" height="3" rx="1" fill="var(--um-cyan)"/>'),
      uxLegend('Transition', 'user click or route flow', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-muted)" stroke-width="1.5"/>'),
    ],
  });
}

function uxWireframeValidate(model, view) {
  const out = [], I = uxIndex(model, view);
  const hasOut = new Set(I.lines.map(e => e.from));
  I.ids.forEach(id => {
    const n = I.N.get(id), p = UX_P(n), at = I.path.get(id) || 'node';
    if (hasOut.has(id) && !UX_HAS(p.cta) && !I.lines.some(e => e.from === id && UX_HAS(e.label))) {
      out.push({ level: 'warning', rule: 'wireframe-cta', path: at, ids: [id], message: `wireframe-cta: ${uxName(n)} has outgoing transitions without a CTA or action label` });
    }
  });
  return out;
}

const UX_WIREFRAME = registerDiagramType('ux.wireframe', {
  title: 'UI wireframe & screen flow',
  pack: UX_PACK,
  untyped: 'Screen',
  untypedLine: 'Transition',
  elements: [
    { type: 'ux.Screen', label: 'Screen' },
    { type: 'ux.Modal', label: 'Modal' },
    { type: 'ux.Drawer', label: 'Drawer' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'ux.Transition', label: 'Transition' },
    { type: 'ux.Click', label: 'Click action' },
    { type: 'ux.Redirect', label: 'Redirect' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'ux.Screen': [{ key: 'url', label: 'URL', kind: 'text' }, { key: 'cta', label: 'CTA label', kind: 'text' }],
    'ux.Modal': [{ key: 'cta', label: 'CTA label', kind: 'text' }],
  },
  layout: { run: uxWireframeLayout, rank: false },
  validate: uxWireframeValidate,
  rules: UX_WIREFRAME_RULES,
  word: (model, id) => {
    const n = uxIndex(model, null).N.get(id);
    return n ? uxNKind(n, 'Screen') : null;
  },
  rows: (model, view, id) => {
    const n = uxIndex(model, uxView(model, view)).N.get(id);
    if (!n) return [];
    const p = UX_P(n);
    return [p.url ? `URL: ${p.url}` : '', p.cta ? `CTA: ${p.cta}` : ''].filter(Boolean);
  },
  text: (model, view, id) => {
    const I = uxIndex(model, uxView(model, view));
    const e = I.E.get(id);
    return e ? `${uxName(I.N.get(e.from) || { id: e.from })} -> ${uxName(I.N.get(e.to) || { id: e.to })}` : '';
  },
  describe: (model, viewId) => {
    const V = uxView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = uxIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: a UI wireframe screen flow of ${uxPlural(I.ids.length, 'screen')} and ${uxPlural(I.lines.length, 'transition')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id), p = UX_P(n);
        return `${uxName(n)} (${uxNKind(n, 'Screen').toLowerCase()}${UX_HAS(p.url) ? `, ${p.url}` : ''}).`;
      }),
    ].join('\n');
  },
  motion: {
    archetype: 'sequence-cascade',
    enter(svg, _geo, opts) { return uxM_enter(svg, opts, 420); },
    interact: uxM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = UX_CLAMP(t, 0, 1), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id');
        const p = byId.get(id) ?? 0;
        const f = reset ? 1 : UX_CLAMP((u - p * 0.65) / 0.3, 0, 1);
        UX_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
        el.classList.toggle('um-wave', !reset && u > 0.02 && Math.abs(u - p) < 0.18);
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const p = i / Math.max(1, edges.length);
        const f = reset ? 1 : UX_CLAMP((u - p * 0.6) / 0.35, 0, 1);
        UX_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const V = uxView(model, viewId);
      if (!V) return null;
      const I = uxIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `wireframe-${V.id}`,
        title: `${labelOr(V.title, V.id)}: screen flow`,
        steps: I.ids.map((id, idx) => ({
          view: V.id,
          select: id,
          highlight: [id],
          caption: `${idx + 1}. ${uxName(I.N.get(id))}${UX_HAS(UX_P(I.N.get(id)).cta) ? ` — click "${UX_P(I.N.get(id)).cta}"` : ''}.`,
          duration: 900,
        })),
      }];
    },
  },
  edits: uxMakeEdits('ux.Screen', 'ux.Transition', () => ({ props: { blocks: ['header', 'content'] } })),
});

/* ============================================================================
   2. ux.sitemap — Information Architecture / Sitemap
   ============================================================================ */
const UX_SITEMAP_RULES = {
  'sitemap-cycle': 'sitemap page hierarchy must not contain cycles',
  'sitemap-slug': 'page URL slugs should start with "/" when specified',
};

function uxSitemapLayout(model, view, { pos = {} } = {}) {
  const I = uxIndex(model, view);
  const down = view.direction !== 'right';
  const children = new Map(I.ids.map(id => [id, []]));
  const hasParent = new Set();
  I.ids.forEach(id => {
    const p = I.N.get(id).parent;
    if (p && I.on.has(p) && p !== id) {
      children.get(p).push(id);
      hasParent.add(id);
    }
  });
  I.lines.forEach(e => {
    if (e.type !== 'uml.CommentLink' && e.from !== e.to && !hasParent.has(e.to)) {
      children.get(e.from).push(e.to);
      hasParent.add(e.to);
    }
  });
  const roots = I.ids.filter(id => !hasParent.has(id));
  if (!roots.length && I.ids.length) roots.push(I.ids[0]);

  const sized = new Map();
  I.ids.forEach((id, idx) => {
    const n = I.N.get(id), p = UX_P(n);
    const kind = uxNKind(n, 'Page');
    const pageKind = n.type === 'ux.Home' ? 'home' : n.type === 'ux.Section' ? 'section' : n.type === 'ux.Modal' ? 'modal' : n.type === 'ux.Redirect' ? 'redirect' : 'page';
    const d = {
      id,
      label: uxName(n),
      slug: UX_HAS(p.slug) ? String(p.slug) : UX_HAS(p.url) ? String(p.url) : undefined,
      auth: p.auth === true || p.protected === true,
      pageKind,
      type: n.type || 'ux.Page',
      k: 'file',
      shape: 'ux-page',
      tone: pageKind === 'home' ? 'var(--um-violet)' : uxTone(p.tone, idx),
      aria: `${kind} ${uxName(n)}${UX_HAS(p.slug) ? `, ${p.slug}` : ''}${p.auth ? ', authenticated' : ''}`,
    };
    sized.set(id, { ...d, ...SHAPE['ux-page'].size(d) });
  });

  const gx = 26, gy = 48;
  const seen = new Set(), span = new Map();
  const measure = (id, depth) => {
    seen.add(id);
    const n = sized.get(id);
    n.depth = depth;
    if (n.pageKind === 'page' && depth === 0 && roots.length === 1) n.pageKind = 'home';
    n.tone = uxTone(UX_P(I.N.get(id)).tone, depth);
    const kids = (children.get(id) || []).filter(k => !seen.has(k));
    kids.forEach(k => measure(k, depth + 1));
    const selfSpan = down ? n.w : n.h;
    const kidsSpan = kids.length ? kids.reduce((s, k, i) => s + span.get(k) + (i ? gx : 0), 0) : 0;
    span.set(id, Math.max(selfSpan, kidsSpan));
    n._kids = kids;
  };
  roots.forEach(r => { if (!seen.has(r)) measure(r, 0); });
  I.ids.forEach(id => { if (!seen.has(id)) measure(id, 0); });

  const nodes = [], treeEdges = [];
  let cursor = 36;
  const place = (id, bandStart, levelOffset) => {
    const n = sized.get(id);
    const pin = Array.isArray(pos[id]) ? pos[id] : null;
    const mySpan = span.get(id);
    const mid = bandStart + mySpan / 2;
    const x = down ? mid - n.w / 2 + (pin ? pin[0] * 32 : 0) : levelOffset + (pin ? pin[0] * 32 : 0);
    const y = down ? levelOffset + (pin ? pin[1] * 32 : 0) : mid - n.h / 2 + (pin ? pin[1] * 32 : 0);
    const placed = { ...n, x: r2(x), y: r2(y), col: down ? Math.round(x / 120) : n.depth, row: down ? n.depth : Math.round(y / 60) };
    nodes.push(placed);
    let kStart = bandStart + Math.max(0, (mySpan - n._kids.reduce((s, k, i) => s + span.get(k) + (i ? gx : 0), 0)) / 2);
    const nextLvl = levelOffset + (down ? n.h + gy : n.w + gy);
    n._kids.forEach(k => {
      const child = place(k, kStart, nextLvl);
      const pts = down
        ? [[r2(placed.x + placed.w / 2), r2(placed.y + placed.h)], [r2(placed.x + placed.w / 2), r2(placed.y + placed.h + gy / 2)], [r2(child.x + child.w / 2), r2(placed.y + placed.h + gy / 2)], [r2(child.x + child.w / 2), r2(child.y)]]
        : [[r2(placed.x + placed.w), r2(placed.y + placed.h / 2)], [r2(placed.x + placed.w + gy / 2), r2(placed.y + placed.h / 2)], [r2(placed.x + placed.w + gy / 2), r2(child.y + child.h / 2)], [r2(child.x), r2(child.y + child.h / 2)]];
      treeEdges.push({ id: `${id}->${k}`, type: 'ux.NavLink', from: id, to: k, pts, fixed: pts, end: { from: 'none', to: 'arrow' } });
      kStart += span.get(k) + gx;
    });
    return placed;
  };
  roots.forEach(r => {
    if (nodes.some(n => n.id === r)) return;
    place(r, cursor, 36);
    cursor += span.get(r) + 44;
  });
  I.ids.filter(id => !nodes.some(n => n.id === id)).forEach(id => {
    place(id, cursor, 36);
    cursor += span.get(id) + 44;
  });

  const lineByPair = new Map();
  I.lines.forEach(e => { lineByPair.set(`${e.from}->${e.to}`, e); });
  const usedLines = new Set();
  const rawEdges = treeEdges.map(e => {
    const m = lineByPair.get(`${e.from}->${e.to}`);
    if (m) usedLines.add(m.id);
    return m
      ? { ...e, id: m.id, type: m.type || e.type, label: UX_HAS(m.label) ? String(m.label).trim() : undefined }
      : e;
  });
  I.lines.forEach(e => {
    if (!usedLines.has(e.id)) {
      rawEdges.push({ id: e.id, type: e.type || 'ux.NavLink', from: e.from, to: e.to, label: UX_HAS(e.label) ? String(e.label).trim() : undefined, end: { from: 'none', to: 'arrow', dashed: e.type === 'ux.Redirect' || e.type === 'uml.CommentLink' } });
    }
  });

  return uxFinishGeo(nodes, rawEdges, model, view, {
    defaultEdgeKind: 'Nav link',
    legend: [
      uxLegend('Home / Section', 'top-level IA node', '<rect x="3" y="3" width="22" height="10" rx="5" fill="var(--um-violet-f)" stroke="var(--um-violet)"/>'),
      uxLegend('Page', 'routed page with URL slug', '<rect x="3" y="3" width="22" height="10" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      uxLegend('Auth required', 'protected route', '<rect x="8" y="6" width="12" height="8" rx="1.5" fill="none" stroke="var(--um-amber)" stroke-width="1.4"/>'),
    ],
  });
}

function uxSitemapValidate(model, view) {
  const out = [], I = uxIndex(model, view);
  const visited = new Set();
  I.ids.forEach(id => {
    const n = I.N.get(id), p = UX_P(n), at = I.path.get(id) || 'node';
    if (UX_HAS(p.slug) && !String(p.slug).trim().startsWith('/')) {
      out.push({ level: 'warning', rule: 'sitemap-slug', path: `${at}.props.slug`, ids: [id], message: `sitemap-slug: ${uxName(n)} slug ${jsonText(p.slug)} should start with "/"` });
    }
    const chain = new Set();
    let cur = id;
    while (cur && I.on.has(cur)) {
      if (chain.has(cur)) {
        if (!visited.has(cur)) {
          visited.add(cur);
          out.push({ level: 'error', rule: 'sitemap-cycle', path: I.path.get(cur) || 'node', ids: [...chain], message: `sitemap-cycle: cycle detected at ${uxName(I.N.get(cur))}` });
        }
        break;
      }
      chain.add(cur);
      cur = I.N.get(cur).parent;
    }
  });
  return out;
}

const UX_SITEMAP = registerDiagramType('ux.sitemap', {
  title: 'IA sitemap',
  pack: UX_PACK,
  untyped: 'Page',
  untypedLine: 'Nav link',
  elements: [
    { type: 'ux.Home', label: 'Home' },
    { type: 'ux.Section', label: 'Section' },
    { type: 'ux.Page', label: 'Page' },
    { type: 'ux.Modal', label: 'Modal' },
    { type: 'ux.Redirect', label: 'Redirect' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'ux.NavLink', label: 'Nav link' },
    { type: 'ux.Redirect', label: 'Redirect' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'ux.Home': [{ key: 'slug', label: 'URL slug', kind: 'text' }],
    'ux.Section': [{ key: 'slug', label: 'URL slug', kind: 'text' }, { key: 'auth', label: 'Auth required', kind: 'bool' }],
    'ux.Page': [{ key: 'slug', label: 'URL slug', kind: 'text' }, { key: 'auth', label: 'Auth required', kind: 'bool' }],
  },
  layout: { run: uxSitemapLayout, rank: false },
  validate: uxSitemapValidate,
  rules: UX_SITEMAP_RULES,
  word: (model, id) => {
    const n = uxIndex(model, null).N.get(id);
    return n ? uxNKind(n, 'Page') : null;
  },
  rows: (model, view, id) => {
    const n = uxIndex(model, uxView(model, view)).N.get(id);
    if (!n) return [];
    const p = UX_P(n);
    return [p.slug ? `Slug: ${p.slug}` : '', p.auth ? 'Auth required' : ''].filter(Boolean);
  },
  text: (model, view, id) => {
    const I = uxIndex(model, uxView(model, view));
    const e = I.E.get(id);
    return e ? `${uxName(I.N.get(e.from) || { id: e.from })} -> ${uxName(I.N.get(e.to) || { id: e.to })}` : '';
  },
  describe: (model, viewId) => {
    const V = uxView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = uxIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: an information architecture sitemap of ${uxPlural(I.ids.length, 'page')} and ${uxPlural(I.lines.length, 'link')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id), p = UX_P(n);
        return `${uxName(n)} (${uxNKind(n, 'Page').toLowerCase()}${UX_HAS(p.slug) ? `, ${p.slug}` : ''}).`;
      }),
    ].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return uxM_enter(svg, opts, 440); },
    interact: uxM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = UX_CLAMP(t, 0, 1), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const maxD = Math.max(1, maxOf(nodes.map(n => n.depth || 0), 1));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const d = n ? (n.depth || 0) / maxD : 0;
        const f = reset ? 1 : UX_CLAMP((u - d * 0.6) / 0.35, 0, 1);
        UX_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i], s = e && byId.get(e.from);
        const d = s ? (s.depth || 0) / maxD : i / Math.max(1, edges.length);
        const f = reset ? 1 : UX_CLAMP((u - d * 0.6) / 0.35, 0, 1);
        UX_M_STY(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const V = uxView(model, viewId);
      if (!V) return null;
      const I = uxIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `sitemap-${V.id}`,
        title: `${labelOr(V.title, V.id)}: IA hierarchy`,
        steps: I.ids.map((id, idx) => ({
          view: V.id,
          select: id,
          highlight: [id],
          caption: `${idx + 1}. ${uxName(I.N.get(id))}${UX_HAS(UX_P(I.N.get(id)).slug) ? ` (${UX_P(I.N.get(id)).slug})` : ''}.`,
          duration: 850,
        })),
      }];
    },
  },
  edits: uxMakeEdits('ux.Page', 'ux.NavLink', () => ({ props: { slug: '/page' } })),
});

export { UX_PACK, UX_WIREFRAME, UX_SITEMAP };
