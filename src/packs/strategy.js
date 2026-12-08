import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';

/* ---------- Strategy & Product Pack (umlimator/strategy) ----------
   Seven semantic diagram types:
   - strat.wardley (Value Chain Y-axis vs Evolution X-axis + Movement Arrows)
   - strat.quadrant (2x2 Matrix / BCG / McKinsey Quadrant)
   - strat.radar (Multi-axis Radar / Spider Chart)
   - strat.polar (Polar / Radial Lollipop Chart)
   - strat.journey (User Journey + Emotion Curve + Pain Points)
   - strat.story-map (Backbone + Release Cut Lines)
   - strat.loop-venn-pyramid (loop/Flywheel, venn, pyramid/Funnel unified semantic pack)
   Zero literal colors; all styling uses --um-* CSS custom properties. */

const S_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const S_ARR = x => (Array.isArray(x) ? x : []);
const S_HAS = x => x != null && String(x).trim() !== '';
const S_P = x => (S_OBJ(x && x.props) ? x.props : {});
const S_NUM = (x, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const S_CLAMP = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sName = elName;
const sPlural = (k, w) => `${k} ${k === 1 ? w : w === 'axis' ? 'axes' : w === 'series' ? 'series' : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;
const sNKind = n => (n && n.type ? kindWord(n.type) : 'Element');
const sEKind = e => (e && e.type ? kindWord(e.type) : 'Line');
const sEAria = (e, sL, tL) => {
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${sEKind(e)}${lbl} from ${sL} to ${tL}`;
};

const PALETTE = [
  'var(--um-chart-1, var(--um-cyan))',
  'var(--um-chart-2, var(--um-green))',
  'var(--um-chart-3, var(--um-violet))',
  'var(--um-chart-4, var(--um-amber))',
  'var(--um-chart-5, var(--um-rose))',
  'var(--um-chart-6, var(--um-orange))',
];

const sTone = (t, i = 0) => {
  if (typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)) return `var(--um-${t})`;
  return PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length];
};

const sLegend = (name, says, svg) =>
  `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const sGrid = (model, view) => {
  const vg = S_OBJ(view) && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = S_OBJ(model) && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};
const sSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
const sSnapBox = (b, g) => {
  if (!g) return b;
  return {
    ...b,
    x: sSnap(b.x, g),
    y: sSnap(b.y, g),
    w: Math.max(g, sSnap(b.w, g)),
    h: Math.max(g, sSnap(b.h, g)),
  };
};
const sSnapGeo = (geo, g) => {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => sSnapBox(n, g));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = geo.edges.map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    pts: (e.pts || []).map(([px, py]) => [sSnap(px, g), sSnap(py, g)]),
    ...(e.lbl ? { lbl: sSnapBox(e.lbl, g) } : {}),
  }));
  const families = (geo.families || []).map(f => sSnapBox(f, g));
  const bounds = sSnapBox(geo.bounds, g);
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: sSnap(n.x + n.w / 2, g), y: sSnap(n.y + n.h / 2, g) }));
  return { ...geo, nodes, edges, families, byId, bounds, slots };
};

const sNewId = (model, base) => {
  const used = usedIds(model, new Set());
  let k = 1;
  while (used.has(`${base}-${k}`)) k++;
  return `${base}-${k}`;
};

const sView = (model, view) =>
  (S_OBJ(view) ? view : S_ARR(model && model.views).find(v => S_OBJ(v) && v.id === view)) || null;

function sIndex(model, view, allowedTypes) {
  const N = new Map();
  const E = new Map();
  const path = new Map();
  S_ARR(model && model.nodes).forEach((n, i) => {
    if (S_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) {
      N.set(n.id, n);
      path.set(n.id, `nodes[${i}]`);
    }
  });
  S_ARR(view && view.nodes).forEach((n, j) => {
    if (S_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) {
      N.set(n.id, n);
      path.set(n.id, `view.nodes[${j}]`);
    }
  });
  S_ARR(model && model.edges).forEach((e, i) => {
    if (S_OBJ(e) && typeof e.id === 'string' && !E.has(e.id)) {
      E.set(e.id, e);
      path.set(e.id, `edges[${i}]`);
    }
  });
  const ids = view
    ? [...new Set(S_ARR(view.nodeIds).filter(id => N.has(id)))]
    : [...N.keys()].filter(id => !allowedTypes || allowedTypes.includes(N.get(id).type));
  const on = new Set(ids);
  const rawEdges = view && Array.isArray(view.edges)
    ? [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))]
    : [...E.values()];
  const lines = rawEdges.filter(e => S_OBJ(e) && typeof e.id === 'string' && on.has(e.from) && on.has(e.to));
  return { N, E, path, ids, on, lines };
}

function sLinePts(a, b) {
  const ax = a.x + a.w / 2, ay = a.y + a.h / 2;
  const bx = b.x + b.w / 2, by = b.y + b.h / 2;
  if (Math.abs(ax - bx) < 1 && Math.abs(ay - by) < 1) {
    return [[ax, ay], [ax + 24, ay - 24], [ax + 24, ay]];
  }
  const dx = bx - ax, dy = by - ay;
  const clip = (n, ux, uy) => {
    const hw = Math.max(1, n.w / 2), hh = Math.max(1, n.h / 2);
    const sx = Math.abs(ux) > 1e-6 ? hw / Math.abs(ux) : Infinity;
    const sy = Math.abs(uy) > 1e-6 ? hh / Math.abs(uy) : Infinity;
    const t = Math.min(sx, sy);
    return [r2(n.x + hw + ux * t), r2(n.y + hh + uy * t)];
  };
  const len = Math.hypot(dx, dy) || 1;
  return [clip(a, dx / len, dy / len), clip(b, -dx / len, -dy / len)];
}

function sFinishGeo(nodes, rawEdges, model, view, extra = {}) {
  const grid = sGrid(model, view);
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = rawEdges
    .filter(e => byId[e.from] && byId[e.to])
    .map(e => {
      const s = byId[e.from], t = byId[e.to];
      const pts = Array.isArray(e.pts) && e.pts.length >= 2 ? e.pts : sLinePts(s, t);
      const p1 = pts[0], p2 = pts[pts.length - 1];
      const fs = Math.abs(p2[0] - p1[0]) >= Math.abs(p2[1] - p1[1]) ? (p2[0] >= p1[0] ? 'R' : 'L') : (p2[1] >= p1[1] ? 'B' : 'T');
      const ts = fs === 'R' ? 'L' : fs === 'L' ? 'R' : fs === 'B' ? 'T' : 'B';
      const lbl = S_HAS(e.label)
        ? { x: r2((p1[0] + p2[0]) / 2 - textW(e.label, 10) / 2 - 4), y: r2((p1[1] + p2[1]) / 2 - 9), w: Math.ceil(textW(e.label, 10) + 8), h: 18, text: String(e.label) }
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
        aria: e.aria || sEAria(e, s.label, t.label),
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
    ? { x: r2(x0 - pad), y: r2(y0 - pad), w: r2(Math.max(120, x1 - x0 + 2 * pad)), h: r2(Math.max(80, y1 - y0 + 2 * pad)) }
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
  return sSnapGeo(geo, grid);
}

/* ---- Shared Strategy Shapes ---- */
const STRAT_SHAPES = {
  'strat-pill': {
    size: n => ({ w: Math.max(84, Math.min(200, Math.ceil(textW(n.label, 11.5) + 28))), h: 34 }),
    out: (n, d = 0) => boxOut(17)(n, d),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-accent)';
      const bg = `color-mix(in srgb, ${tone} 14%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2 + 4);
      const inertia = n.inertia ? `<path d="M${r2(n.x + n.w + 4)} ${r2(n.y + 4)}V${r2(n.y + n.h - 4)}" stroke="var(--um-rose)" stroke-width="3" stroke-linecap="round"/>` : '';
      return `<g class="node strat-pill" data-id="${esc(n.id)}" data-shape="strat-pill" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${r2(n.h / 2)}" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${r2(n.h / 2)}" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + `${inertia}<text x="${cx}" y="${cy}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 18))}</text></g>`;
    },
  },
  'strat-dot': {
    size: n => ({ w: Math.max(96, Math.min(180, Math.ceil(textW(n.label, 11) + 26))), h: 32 }),
    out: boxOut(8),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-accent)';
      const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
      const r = S_CLAMP(S_NUM(n.radius, 6), 4, 14);
      const cx = r2(n.x + r + 8), cy = r2(n.y + n.h / 2);
      return `<g class="node strat-dot" data-id="${esc(n.id)}" data-shape="strat-dot" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${tone}"/>`
        + `<text x="${r2(cx + r + 6)}" y="${r2(cy + 4)}" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - 2 * r - 20))}</text></g>`;
    },
  },
  'strat-card': {
    size: n => ({
      w: Math.max(120, Math.min(220, Math.ceil(Math.max(textW(n.label, 12), textW(n.sub || '', 10)) + 24))),
      h: n.sub ? 52 : 38,
    }),
    out: boxOut(8),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2);
      const sub = n.sub ? `<text x="${cx}" y="${r2(n.y + 39)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 10px var(--um-sans, sans-serif)">${esc(fit(n.sub, 10, n.w - 16))}</text>` : '';
      return `<g class="node strat-card" data-id="${esc(n.id)}" data-shape="strat-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + `<text x="${cx}" y="${r2(n.y + (n.sub ? 22 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 16))}</text>${sub}</g>`;
    },
  },
};
for (const [k, S] of Object.entries(STRAT_SHAPES)) {
  S.ports = (n, side, c = 1) => portsOn(S, n, side, c);
  SHAPE[k] = S;
}

/* ---- Shared Edits Factory ---- */
function makeStrategyEdits(defaultNodeType, defaultLineType, extraProps = () => ({})) {
  return {
    add(model, view, entry, label) {
      const V = sView(model, view);
      if (!V || !S_OBJ(entry)) return null;
      const text = String(label ?? '').trim() || entry.label || 'Item';
      const type = entry.type || defaultNodeType;
      return [{ op: 'add', element: { id: sNewId(model, type.split('.').pop().toLowerCase()), type, label: text, ...extraProps(type) }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = sView(model, view);
      if (!V) return null;
      const type = S_OBJ(line) && line.type ? line.type : defaultLineType;
      return [{ op: 'add', element: { id: sNewId(model, 'link'), type, from, to }, view: V.id }];
    },
    remove(model, view, ids, fromModel) {
      const V = sView(model, view);
      if (!V || !S_ARR(ids).length || !fromModel) return null;
      return ids.map(id => ({ op: 'delete', id }));
    },
    rename(model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    moveTo(model, view, id, at) {
      const V = sView(model, view);
      if (!V || !S_OBJ(at)) return null;
      const cur = (V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]] : Array.isArray(at.pt) ? [Math.round(at.pt[0] / 80), Math.round(at.pt[1] / 60)] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

/* ============================================================================
   1. strat.wardley — Wardley Map (Value Chain Y vs Evolution X + Movement)
   ============================================================================ */
const WARDLEY_STAGES = [
  ['Genesis', 0, 0.25],
  ['Custom Built', 0.25, 0.5],
  ['Product', 0.5, 0.75],
  ['Commodity', 0.75, 1.0],
];
const WARDLEY_RULES = {
  'wardley-range': 'evolution and visibility must be numbers between 0 and 1',
  'wardley-ends': 'dependencies connect elements present on the map',
  'wardley-self': 'a component should not depend on itself',
};

function wardleyLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const padL = 64, padT = 48, W = 720, H = 420;
  const nodes = I.ids.map((id, idx) => {
    const n = I.N.get(id), p = S_P(n);
    const pin = Array.isArray(pos[id]) ? pos[id] : null;
    const ev = S_CLAMP(pin ? ((pin[0] % 4) * 0.25 + 0.125) : S_NUM(p.evolution, ((idx % 4) * 0.22 + 0.15)), 0.02, 0.98);
    const vis = S_CLAMP(pin ? (1 - ((pin[1] % 5) * 0.2 + 0.1)) : S_NUM(p.visibility, n.type === 'strat.UserNeed' || n.type === 'strat.Anchor' ? 0.94 : 0.8 - Math.floor(idx / 4) * 0.22), 0.04, 0.98);
    const px = down ? padL + (1 - vis) * W : padL + ev * W;
    const py = down ? padT + ev * H : padT + (1 - vis) * H;
    const base = {
      id,
      label: sName(n),
      type: n.type || 'strat.Component',
      k: 'file',
      shape: 'strat-pill',
      tone: n.type === 'strat.UserNeed' || n.type === 'strat.Anchor' ? 'var(--um-violet)' : sTone(p.tone, idx),
      inertia: p.inertia === true,
      evolution: ev,
      visibility: vis,
      col: Math.floor(ev * 4),
      row: Math.floor((1 - vis) * 4),
      aria: `${sNKind(n)} ${sName(n)}, evolution ${Math.round(ev * 100)}%, visibility ${Math.round(vis * 100)}%`,
    };
    const sz = SHAPE['strat-pill'].size(base);
    return { ...base, ...sz, x: r2(px - sz.w / 2), y: r2(py - sz.h / 2) };
  });
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
  const rawEdges = I.lines.map(e => {
    const evo = e.type === 'strat.Evolution';
    return {
      id: e.id,
      type: e.type || 'strat.Dependency',
      from: e.from,
      to: e.to,
      label: S_HAS(e.label) ? String(e.label) : undefined,
      style: evo ? 'added' : e.style,
      end: evo ? { from: 'none', to: 'arrow', dashed: true } : { from: 'none', to: 'arrow' },
      aria: sEAria(e, sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
    };
  });
  // Synthetic evolution movement arrows when props.evolveTo is set
  nodes.forEach(n => {
    const raw = I.N.get(n.id), evoTo = S_P(raw).evolveTo;
    if (typeof evoTo === 'number' && Number.isFinite(evoTo) && evoTo > n.evolution && !down) {
      const tx = r2(padL + S_CLAMP(evoTo, 0.02, 0.98) * W), cy = r2(n.y + n.h / 2);
      rawEdges.push({
        id: `${n.id}->evolve`,
        type: 'strat.Evolution',
        from: n.id,
        to: n.id,
        pts: [[r2(n.x + n.w), cy], [tx, cy]],
        end: { from: 'none', to: 'arrow', dashed: true },
        style: 'added',
        aria: `${n.label} evolves to ${Math.round(evoTo * 100)}%`,
      });
    }
  });
  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: padL, y: padT, w: W, h: H },
    legend: [
      sLegend('Component', 'value chain node', '<rect x="3" y="3" width="22" height="10" rx="5" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      sLegend('Dependency', 'value chain dependency', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-muted)" stroke-width="1.5"/>'),
      sLegend('Evolution', 'movement toward commodity', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-green)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
    ],
    data: { wardley: { padL, padT, W, H, down, stages: WARDLEY_STAGES, nodesCount: Object.keys(byId).length } },
  });
}

function wardleyDraw(g) {
  const wd = g.wardley;
  if (!wd) return { under: '', over: '' };
  const { padL, padT, W, H, down } = wd;
  const cols = WARDLEY_STAGES.map(([name, a, b]) => {
    const x = down ? padL : padL + a * W, y = down ? padT + a * H : padT;
    const w = down ? W : (b - a) * W, h = down ? (b - a) * H : H;
    const div = a > 0 ? (down ? `<line x1="${padL}" y1="${r2(y)}" x2="${padL + W}" y2="${r2(y)}" stroke="var(--um-border-2)" stroke-dasharray="4 4"/>`
      : `<line x1="${r2(x)}" y1="${padT}" x2="${r2(x)}" y2="${padT + H}" stroke="var(--um-border-2)" stroke-dasharray="4 4"/>`) : '';
    const tx = down ? padL + 10 : r2(x + w / 2), ty = down ? r2(y + 18) : padT + H + 20;
    const anchor = down ? 'start' : 'middle';
    return `${div}<text x="${tx}" y="${ty}" text-anchor="${anchor}" fill="var(--um-muted)" style="font:600 11px var(--um-sans, sans-serif)">${esc(name)}</text>`;
  }).join('');
  const axes = `<rect x="${padL}" y="${padT}" width="${W}" height="${H}" fill="var(--um-panel-2)" fill-opacity="0.35" stroke="var(--um-border)"/>`
    + `<text x="${padL - 12}" y="${r2(padT + H / 2)}" text-anchor="middle" transform="rotate(-90 ${padL - 12} ${r2(padT + H / 2)})" fill="var(--um-muted)" style="font:600 11px var(--um-sans, sans-serif)">${down ? 'Evolution →' : 'Visibility (Value Chain) ↑'}</text>`;
  return { under: `<g class="wardley-grid">${axes}${cols}</g>`, over: '' };
}

function wardleyValidate(model, view) {
  const out = [], I = sIndex(model, view);
  const say = (level, rule, path, ids, msg) => out.push({ level, rule, path, ids, message: `${rule}: ${msg}` });
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.evolution != null && (typeof p.evolution !== 'number' || p.evolution < 0 || p.evolution > 1)) {
      say('error', 'wardley-range', `${at}.props.evolution`, [id], `${sName(n)} evolution ${jsonText(p.evolution)} must be in [0, 1]`);
    }
    if (p.visibility != null && (typeof p.visibility !== 'number' || p.visibility < 0 || p.visibility > 1)) {
      say('error', 'wardley-range', `${at}.props.visibility`, [id], `${sName(n)} visibility ${jsonText(p.visibility)} must be in [0, 1]`);
    }
  });
  I.lines.forEach(e => {
    const at = I.path.get(e.id) || 'edge';
    if (e.from === e.to) say('warning', 'wardley-self', at, [e.id], `dependency ${e.id} points to itself`);
  });
  return out;
}

const STRAT_WARDLEY = registerDiagramType('strat.wardley', {
  title: 'Wardley map',
  pack: 'strategy',
  elements: [
    { type: 'strat.UserNeed', label: 'User need' },
    { type: 'strat.Component', label: 'Component' },
    { type: 'strat.Anchor', label: 'Anchor' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'strat.Dependency', label: 'Dependency' },
    { type: 'strat.Evolution', label: 'Evolution' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'strat.Component': [
      { key: 'evolution', label: 'Evolution (0..1)', kind: 'number' },
      { key: 'visibility', label: 'Visibility (0..1)', kind: 'number' },
      { key: 'inertia', label: 'Inertia', kind: 'bool' },
      { key: 'evolveTo', label: 'Evolve to (0..1)', kind: 'number' },
    ],
    'strat.UserNeed': [{ key: 'evolution', label: 'Evolution (0..1)', kind: 'number' }, { key: 'visibility', label: 'Visibility (0..1)', kind: 'number' }],
    'strat.Dependency': [],
    'strat.Evolution': [],
  },
  layout: { run: wardleyLayout, rank: false },
  draw: wardleyDraw,
  validate: wardleyValidate,
  rules: WARDLEY_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    const stageOf = ev => (WARDLEY_STAGES.find(([, a, b]) => ev >= a && ev <= b) || WARDLEY_STAGES[0])[0];
    return [
      `${labelOr(V.title, V.id)}: a Wardley map of ${sPlural(I.ids.length, 'component')} and ${sPlural(I.lines.length, 'dependency')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id), p = S_P(n), ev = S_NUM(p.evolution, 0.5), vis = S_NUM(p.visibility, 0.5);
        return `${sName(n)} (${sNKind(n).toLowerCase()}, ${stageOf(ev)}, visibility ${Math.round(vis * 100)}%${p.inertia ? ', inertia' : ''}).`;
      }),
    ].join('\n');
  },
  rows: (model, view, id) => {
    const V = sView(model, view);
    const I = sIndex(model, V);
    const n = I.N.get(id);
    if (!n) return [];
    const p = S_P(n);
    return [`Evolution: ${Math.round(S_NUM(p.evolution, 0.5) * 100)}%`, `Visibility: ${Math.round(S_NUM(p.visibility, 0.5) * 100)}%`];
  },
  text: (model, view, id) => {
    const I = sIndex(model, sView(model, view));
    const e = I.E.get(id);
    return e ? `${sName(I.N.get(e.from) || { id: e.from })} -> ${sName(I.N.get(e.to) || { id: e.to })}` : '';
  },
  edits: makeStrategyEdits('strat.Component', 'strat.Dependency', () => ({ props: { evolution: 0.5, visibility: 0.5 } })),
});

/* ============================================================================
   2. strat.quadrant — 2x2 Matrix / BCG / McKinsey Quadrant
   ============================================================================ */
const QUAD_NAMES = { q1: [0.75, 0.75], q2: [0.25, 0.75], q3: [0.25, 0.25], q4: [0.75, 0.25], topRight: [0.75, 0.75], topLeft: [0.25, 0.75], bottomLeft: [0.25, 0.25], bottomRight: [0.75, 0.25] };
const QUAD_RULES = {
  'quadrant-range': 'item coordinates x and y must be numbers in [0, 1]',
  'quadrant-ends': 'movement lines must connect shown items',
};

function quadrantLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const padL = 56, padT = 48, W = 520, H = 520;
  const vp = S_P(view), qs = S_OBJ(view.quadrants) ? view.quadrants : S_OBJ(vp.quadrants) ? vp.quadrants : {};
  const qLabels = {
    tl: labelOr(qs.topLeft, 'Invest / High-Low'),
    tr: labelOr(qs.topRight, 'Leaders / Stars'),
    bl: labelOr(qs.bottomLeft, 'Divest / Dogs'),
    br: labelOr(qs.bottomRight, 'Niche / Cash Cows'),
  };
  const nodes = I.ids.map((id, idx) => {
    const n = I.N.get(id), p = S_P(n), pin = Array.isArray(pos[id]) ? pos[id] : null;
    const q = QUAD_NAMES[p.quadrant];
    const vx = S_CLAMP(pin ? ((pin[0] % 4) * 0.22 + 0.16) : S_NUM(p.x, q ? q[0] : ((idx % 4) * 0.22 + 0.16)), 0.04, 0.96);
    const vy = S_CLAMP(pin ? (1 - ((pin[1] % 4) * 0.22 + 0.16)) : S_NUM(p.y, q ? q[1] : (0.82 - Math.floor(idx / 4) * 0.22)), 0.04, 0.96);
    const px = down ? padL + (1 - vy) * W : padL + vx * W;
    const py = down ? padT + vx * H : padT + (1 - vy) * H;
    const base = {
      id,
      label: sName(n),
      type: n.type || 'strat.Item',
      k: 'file',
      shape: 'strat-dot',
      tone: sTone(p.tone, idx),
      radius: S_NUM(p.size, 6),
      qx: vx,
      qy: vy,
      col: vx >= 0.5 ? 1 : 0,
      row: vy >= 0.5 ? 0 : 1,
      aria: `${sNKind(n)} ${sName(n)} at (${Math.round(vx * 100)}%, ${Math.round(vy * 100)}%)`,
    };
    const sz = SHAPE['strat-dot'].size(base);
    return { ...base, ...sz, x: r2(px - sz.w / 2), y: r2(py - sz.h / 2) };
  });
  const rawEdges = I.lines.map(e => ({
    id: e.id,
    type: e.type || 'strat.Move',
    from: e.from,
    to: e.to,
    label: S_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'arrow', dashed: e.type === 'uml.CommentLink' },
    aria: sEAria(e, sName(I.N.get(e.from) || { id: e.from }), sName(I.N.get(e.to) || { id: e.to })),
  }));
  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: padL, y: padT, w: W, h: H },
    legend: [
      sLegend('Item', 'positioned in 2x2 matrix', '<circle cx="14" cy="8" r="5" fill="var(--um-cyan)"/>'),
      sLegend('Move', 'strategic movement', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-muted)" stroke-width="1.5"/>'),
    ],
    data: { quadrant: { padL, padT, W, H, qLabels, xLabel: labelOr(vp.xLabel, 'Completeness / Market Share →'), yLabel: labelOr(vp.yLabel, 'Ability / Growth ↑') } },
  });
}

function quadrantDraw(g) {
  const q = g.quadrant;
  if (!q) return { under: '', over: '' };
  const { padL, padT, W, H, qLabels, xLabel, yLabel } = q;
  const mx = r2(padL + W / 2), my = r2(padT + H / 2);
  const cells = [
    [padL, padT, 'var(--um-cyan)', qLabels.tl],
    [mx, padT, 'var(--um-green)', qLabels.tr],
    [padL, my, 'var(--um-slate)', qLabels.bl],
    [mx, my, 'var(--um-amber)', qLabels.br],
  ].map(([x, y, c, lbl]) =>
    `<rect x="${x}" y="${y}" width="${r2(W / 2)}" height="${r2(H / 2)}" fill="color-mix(in srgb, ${c} 7%, var(--um-panel))" stroke="var(--um-border)"/>`
    + `<text x="${r2(x + 12)}" y="${r2(y + 20)}" fill="var(--um-muted)" style="font:700 11px var(--um-sans, sans-serif)">${esc(lbl)}</text>`
  ).join('');
  return {
    under: `<g class="quadrant-grid">${cells}`
      + `<line x1="${mx}" y1="${padT}" x2="${mx}" y2="${padT + H}" stroke="var(--um-border-2)" stroke-width="1.5"/>`
      + `<line x1="${padL}" y1="${my}" x2="${padL + W}" y2="${my}" stroke="var(--um-border-2)" stroke-width="1.5"/>`
      + `<text x="${mx}" y="${padT + H + 22}" text-anchor="middle" fill="var(--um-muted)" style="font:600 11px var(--um-sans, sans-serif)">${esc(xLabel)}</text>`
      + `<text x="${padL - 14}" y="${my}" text-anchor="middle" transform="rotate(-90 ${padL - 14} ${my})" fill="var(--um-muted)" style="font:600 11px var(--um-sans, sans-serif)">${esc(yLabel)}</text></g>`,
    over: '',
  };
}

function quadrantValidate(model, view) {
  const out = [], I = sIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    ['x', 'y'].forEach(k => {
      if (p[k] != null && (typeof p[k] !== 'number' || p[k] < 0 || p[k] > 1)) {
        out.push({ level: 'error', rule: 'quadrant-range', path: `${at}.props.${k}`, ids: [id], message: `quadrant-range: ${sName(n)} ${k}=${jsonText(p[k])} must be in [0, 1]` });
      }
    });
  });
  return out;
}

const STRAT_QUADRANT = registerDiagramType('strat.quadrant', {
  title: '2x2 quadrant matrix',
  pack: 'strategy',
  elements: [
    { type: 'strat.Item', label: 'Item' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'strat.Move', label: 'Move' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'strat.Item': [
      { key: 'x', label: 'X (0..1)', kind: 'number' },
      { key: 'y', label: 'Y (0..1)', kind: 'number' },
      { key: 'size', label: 'Size', kind: 'number' },
    ],
  },
  layout: { run: quadrantLayout, rank: false },
  draw: quadrantDraw,
  validate: quadrantValidate,
  rules: QUAD_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: a 2x2 quadrant matrix of ${sPlural(I.ids.length, 'item')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id), p = S_P(n);
        return `${sName(n)} (${sNKind(n).toLowerCase()}) at (${Math.round(S_NUM(p.x, 0.5) * 100)}%, ${Math.round(S_NUM(p.y, 0.5) * 100)}%).`;
      }),
    ].join('\n');
  },
  rows: (model, view, id) => {
    const n = sIndex(model, sView(model, view)).N.get(id);
    if (!n) return [];
    const p = S_P(n);
    return [`X: ${Math.round(S_NUM(p.x, 0.5) * 100)}%`, `Y: ${Math.round(S_NUM(p.y, 0.5) * 100)}%`];
  },
  text: () => '',
  edits: makeStrategyEdits('strat.Item', 'strat.Move', () => ({ props: { x: 0.5, y: 0.5 } })),
});

/* ============================================================================
   3. strat.radar — Multi-axis Radar / Spider Chart
   ============================================================================ */
const RADAR_RULES = {
  'radar-axes': 'a radar chart needs at least 3 axes to form a polygon',
  'radar-values': 'series values must be finite numbers within [0, max]',
};

function radarLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const cx = 320, cy = 260, R = 175;
  const axes = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Axis');
  const series = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Series' || (n.type !== 'strat.Axis' && n.type !== 'uml.Comment'));
  const axisList = axes.length ? axes : ['Speed', 'Reliability', 'Security', 'Cost', 'UX'].map((label, i) => ({ id: `axis-${i}`, label, props: { max: 100 } }));
  const N = Math.max(3, axisList.length);
  const rot = down ? 0 : -Math.PI / 2;
  const nodes = [];
  axes.forEach((ax, i) => {
    const ang = rot + (2 * Math.PI * i) / N;
    const pin = Array.isArray(pos[ax.id]) ? pos[ax.id] : null;
    const base = {
      id: ax.id, label: sName(ax), type: ax.type, k: 'file', shape: 'strat-pill',
      tone: 'var(--um-muted)', col: pin ? pin[0] : i, row: pin ? pin[1] : 0,
      aria: `${sNKind(ax)} ${sName(ax)}, max ${S_NUM(S_P(ax).max, 100)}`,
    };
    const sz = SHAPE['strat-pill'].size(base);
    const lx = r2(cx + Math.cos(ang) * (R + 42) - sz.w / 2 + (pin ? pin[0] * 24 : 0));
    const ly = r2(cy + Math.sin(ang) * (R + 30) - sz.h / 2 + (pin ? pin[1] * 24 : 0));
    nodes.push({ ...base, ...sz, x: lx, y: ly });
  });
  const polys = [];
  series.forEach((sr, idx) => {
    const p = S_P(sr), vals = S_OBJ(p.values) ? p.values : {};
    const pin = Array.isArray(pos[sr.id]) ? pos[sr.id] : null;
    const tone = sTone(p.tone, idx);
    const pts = axisList.map((ax, i) => {
      const ang = rot + (2 * Math.PI * i) / N;
      const max = Math.max(1e-6, S_NUM(S_P(ax).max, 100));
      const raw = vals[ax.id] ?? vals[sName(ax)] ?? S_NUM(p.value, 60);
      const frac = S_CLAMP(S_NUM(raw, 0) / max, 0, 1);
      return [r2(cx + Math.cos(ang) * R * frac), r2(cy + Math.sin(ang) * R * frac)];
    });
    polys.push({ id: sr.id, label: sName(sr), tone, pts });
    const base = {
      id: sr.id, label: sName(sr), type: sr.type || 'strat.Series', k: 'file', shape: 'strat-dot',
      tone, col: pin ? pin[0] : idx, row: pin ? pin[1] : 1, aria: `${sNKind(sr)} ${sName(sr)}`,
    };
    const sz = SHAPE['strat-dot'].size(base);
    nodes.push({ ...base, ...sz, x: r2(cx + R + 70 + (pin ? pin[0] * 24 : 0)), y: r2(80 + idx * 42 + (pin ? pin[1] * 24 : 0)) });
  });
  I.ids.map(id => I.N.get(id)).filter(n => n.type === 'uml.Comment').forEach((c, idx) => {
    nodes.push({ id: c.id, label: sName(c), type: c.type, k: 'file', shape: 'strat-card', tone: 'var(--um-slate)', w: 140, h: 42, x: 24, y: 24 + idx * 54, col: 0, row: 0, aria: `${sNKind(c)} ${sName(c)}` });
  });
  const rawEdges = I.lines.map(e => ({ id: e.id, type: e.type, from: e.from, to: e.to, label: e.label }));
  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: cx - R - 80, y: cy - R - 50, w: 2 * R + 240, h: 2 * R + 100 },
    legend: polys.map(p => sLegend(p.label, 'radar series', `<polygon points="4,12 10,3 20,5 24,13 12,14" fill="color-mix(in srgb, ${p.tone} 25%, transparent)" stroke="${p.tone}"/>`)),
    data: { radar: { cx, cy, R, N, rot, axes: axisList.map(a => sName(a)), polys } },
  });
}

function radarDraw(g) {
  const rd = g.radar;
  if (!rd) return { under: '', over: '' };
  const { cx, cy, R, N, rot, axes, polys } = rd;
  const rings = [0.25, 0.5, 0.75, 1].map(f => {
    const pts = Array.from({ length: N }, (_, i) => {
      const a = rot + (2 * Math.PI * i) / N;
      return `${r2(cx + Math.cos(a) * R * f)},${r2(cy + Math.sin(a) * R * f)}`;
    }).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="var(--um-border)"/>`;
  }).join('');
  const spokes = axes.map((_, i) => {
    const a = rot + (2 * Math.PI * i) / N;
    return `<line x1="${cx}" y1="${cy}" x2="${r2(cx + Math.cos(a) * R)}" y2="${r2(cy + Math.sin(a) * R)}" stroke="var(--um-border-2)"/>`;
  }).join('');
  const shapes = polys.map(p => {
    const d = p.pts.map(([x, y]) => `${x},${y}`).join(' ');
    const dots = p.pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="${p.tone}"/>`).join('');
    return `<polygon points="${d}" fill="color-mix(in srgb, ${p.tone} 20%, transparent)" stroke="${p.tone}" stroke-width="2"/>${dots}`;
  }).join('');
  return { under: `<g class="radar-chart">${rings}${spokes}${shapes}</g>`, over: '' };
}

function radarValidate(model, view) {
  const out = [], I = sIndex(model, view);
  const axes = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Axis');
  if (axes.length > 0 && axes.length < 3) {
    out.push({ level: 'warning', rule: 'radar-axes', path: 'view.nodeIds', ids: axes.map(a => a.id), message: `radar-axes: only ${axes.length} axes defined (3+ recommended)` });
  }
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (n.type === 'strat.Series' && S_OBJ(p.values)) {
      Object.entries(p.values).forEach(([k, v]) => {
        if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
          out.push({ level: 'error', rule: 'radar-values', path: `${at}.props.values.${k}`, ids: [id], message: `radar-values: ${sName(n)} value for ${k} (${jsonText(v)}) must be a non-negative number` });
        }
      });
    }
  });
  return out;
}

const STRAT_RADAR = registerDiagramType('strat.radar', {
  title: 'radar / spider chart',
  pack: 'strategy',
  elements: [
    { type: 'strat.Axis', label: 'Axis' },
    { type: 'strat.Series', label: 'Series' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Compare', label: 'Compare' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Axis': [{ key: 'max', label: 'Max value', kind: 'number' }],
    'strat.Series': [{ key: 'tone', label: 'Tone', kind: 'text' }],
  },
  layout: { run: radarLayout, rank: false },
  draw: radarDraw,
  validate: radarValidate,
  rules: RADAR_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    const axes = I.ids.filter(id => I.N.get(id).type === 'strat.Axis');
    const series = I.ids.filter(id => I.N.get(id).type === 'strat.Series');
    return [
      `${labelOr(V.title, V.id)}: a radar chart with ${sPlural(axes.length, 'axis')} and ${sPlural(series.length, 'series')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${sNKind(I.N.get(id)).toLowerCase()}).`),
    ].join('\n');
  },
  rows: (model, view, id) => {
    const n = sIndex(model, sView(model, view)).N.get(id);
    if (!n) return [];
    const p = S_P(n);
    if (n.type === 'strat.Axis') return [`Max: ${S_NUM(p.max, 100)}`];
    return Object.entries(S_OBJ(p.values) ? p.values : {}).map(([k, v]) => `${k}: ${v}`);
  },
  text: () => '',
  edits: makeStrategyEdits('strat.Series', 'strat.Compare'),
});

/* ============================================================================
   4. strat.polar — Polar / Radial Lollipop Chart
   ============================================================================ */
const POLAR_RULES = {
  'polar-value': 'polar spoke values must be finite non-negative numbers',
};

function polarLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const cx = 320, cy = 260, R = 170;
  const items = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const maxVal = Math.max(1, ...items.map(n => S_NUM(S_P(n).max, S_NUM(S_P(n).value, 100))));
  const N = Math.max(1, items.length);
  const rot = down ? 0 : -Math.PI / 2;
  const stems = [];
  const nodes = items.map((n, i) => {
    const p = S_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
    const val = S_CLAMP(S_NUM(p.value, 50), 0, maxVal);
    const ang = p.angle != null && Number.isFinite(p.angle) ? (p.angle * Math.PI) / 180 + rot : rot + (2 * Math.PI * i) / N;
    const rad = 28 + (val / maxVal) * (R - 28);
    const hx = r2(cx + Math.cos(ang) * rad + (pin ? pin[0] * 24 : 0));
    const hy = r2(cy + Math.sin(ang) * rad + (pin ? pin[1] * 24 : 0));
    const tone = sTone(p.tone, i);
    stems.push({ x1: cx, y1: cy, x2: hx, y2: hy, tone });
    const base = {
      id: n.id, label: sName(n), type: n.type || 'strat.Spoke', k: 'file', shape: 'strat-dot',
      tone, radius: 6, col: pin ? pin[0] : i, row: pin ? pin[1] : 0, aria: `${sNKind(n)} ${sName(n)}: ${val} of ${maxVal}`,
    };
    const sz = SHAPE['strat-dot'].size(base);
    return { ...base, ...sz, x: r2(hx - sz.w / 2), y: r2(hy - sz.h / 2) };
  });
  I.ids.map(id => I.N.get(id)).filter(n => n.type === 'uml.Comment').forEach((c, idx) => {
    nodes.push({ id: c.id, label: sName(c), type: c.type, k: 'file', shape: 'strat-card', tone: 'var(--um-slate)', w: 140, h: 40, x: 20, y: 20 + idx * 50, col: 0, row: 0, aria: `${sNKind(c)} ${sName(c)}` });
  });
  return sFinishGeo(nodes, I.lines.map(e => ({ id: e.id, type: e.type, from: e.from, to: e.to, label: e.label })), model, view, {
    bounds: { x: cx - R - 70, y: cy - R - 40, w: 2 * R + 140, h: 2 * R + 80 },
    legend: [sLegend('Spoke', 'radial magnitude lollipop', '<line x1="4" y1="8" x2="20" y2="8" stroke="var(--um-cyan)" stroke-width="2"/><circle cx="20" cy="8" r="4" fill="var(--um-cyan)"/>')],
    data: { polar: { cx, cy, R, stems } },
  });
}

function polarDraw(g) {
  const pl = g.polar;
  if (!pl) return { under: '', over: '' };
  const { cx, cy, R, stems } = pl;
  const rings = [0.25, 0.5, 0.75, 1].map(f => `<circle cx="${cx}" cy="${cy}" r="${r2(R * f)}" fill="none" stroke="var(--um-border)" stroke-dasharray="3 3"/>`).join('');
  const lines = stems.map(s => `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${s.tone}" stroke-width="2.2"/>`).join('');
  return { under: `<g class="polar-chart">${rings}${lines}</g>`, over: '' };
}

function polarValidate(model, view) {
  const out = [], I = sIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.value != null && (typeof p.value !== 'number' || !Number.isFinite(p.value) || p.value < 0)) {
      out.push({ level: 'error', rule: 'polar-value', path: `${at}.props.value`, ids: [id], message: `polar-value: ${sName(n)} value ${jsonText(p.value)} must be >= 0` });
    }
  });
  return out;
}

const STRAT_POLAR = registerDiagramType('strat.polar', {
  title: 'polar / radial lollipop chart',
  pack: 'strategy',
  elements: [{ type: 'strat.Spoke', label: 'Spoke' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'strat.Relation', label: 'Relation' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Spoke': [{ key: 'value', label: 'Value', kind: 'number' }, { key: 'angle', label: 'Angle (deg)', kind: 'number' }],
  },
  layout: { run: polarLayout, rank: false },
  draw: polarDraw,
  validate: polarValidate,
  rules: POLAR_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a polar lollipop chart of ${sPlural(I.ids.length, 'spoke')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${sNKind(I.N.get(id)).toLowerCase()}): ${S_NUM(S_P(I.N.get(id)).value, 0)}.`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = sIndex(model, sView(model, view)).N.get(id);
    return n ? [`Value: ${S_NUM(S_P(n).value, 0)}`] : [];
  },
  text: () => '',
  edits: makeStrategyEdits('strat.Spoke', 'strat.Relation', () => ({ props: { value: 50 } })),
});

/* ============================================================================
   5. strat.journey — User Journey + Emotion Curve + Pain Points
   ============================================================================ */
const JOURNEY_RULES = {
  'journey-score': 'journey step emotion score must be a number in [-5, 5]',
  'journey-pain': 'steps with negative emotion score should flag painPoint or mitigation',
};

function journeyLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const stages = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Stage');
  const steps = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'strat.Stage' && n.type !== 'uml.Comment');
  const stepPitch = 164, baseX = 48, baseY = 48, curveBase = 240, amp = 46;
  const nodes = [];
  const families = [];
  const curvePts = [];
  const pains = [];
  const stageIdx = new Map(stages.map((s, i) => [s.id, i]));
  const orderedSteps = [...steps].sort((a, b) => {
    const sa = stageIdx.get(S_P(a).stage ?? a.parent) ?? 999;
    const sb = stageIdx.get(S_P(b).stage ?? b.parent) ?? 999;
    return sa - sb;
  });
  orderedSteps.forEach((st, i) => {
    const p = S_P(st), pin = Array.isArray(pos[st.id]) ? pos[st.id] : null;
    const score = S_CLAMP(S_NUM(p.score, 1), -5, 5);
    const pain = p.painPoint === true || st.type === 'strat.PainPoint' || score <= -2;
    const tone = pain ? 'var(--um-rose)' : score >= 2 ? 'var(--um-green)' : 'var(--um-cyan)';
    const col = pin ? pin[0] : i;
    const base = {
      id: st.id, label: sName(st), sub: S_HAS(p.actor) ? `${p.actor} · ${score >= 0 ? '+' : ''}${score}` : `Score: ${score >= 0 ? '+' : ''}${score}`,
      type: st.type || 'strat.Step', k: 'file', shape: 'strat-card', tone, col, row: 0,
      aria: `${sNKind(st)} ${sName(st)}, score ${score}${pain ? ', pain point' : ''}`,
    };
    const sz = SHAPE['strat-card'].size(base);
    const x = down ? baseX + 180 : baseX + col * stepPitch;
    const y = down ? baseY + col * 110 : baseY + 44;
    nodes.push({ ...base, ...sz, x: r2(x), y: r2(y) });
    const cx = down ? r2(baseX + 90 + (score / 5) * amp) : r2(x + sz.w / 2);
    const cy = down ? r2(y + sz.h / 2) : r2(curveBase - (score / 5) * amp);
    curvePts.push([cx, cy, pain, tone]);
    if (pain) pains.push({ x: cx, y: cy, label: sName(st) });
  });
  // Group stage boxes around steps when stages exist
  stages.forEach((sg, i) => {
    const kids = nodes.filter(n => {
      const raw = I.N.get(n.id);
      return (S_P(raw).stage === sg.id || raw.parent === sg.id);
    });
    const x = kids.length ? Math.min(...kids.map(k => k.x)) - 10 : baseX + i * stepPitch;
    const y = kids.length ? Math.min(...kids.map(k => k.y)) - 30 : baseY;
    const maxX = kids.length ? Math.max(...kids.map(k => k.x + k.w)) + 10 : x + 150;
    const maxY = kids.length ? Math.max(...kids.map(k => k.y + k.h)) + 10 : y + 90;
    families.push({ id: sg.id, label: sName(sg), title: sName(sg), nodeIds: kids.map(k => k.id), x: r2(x), y: r2(y), w: r2(maxX - x), h: r2(maxY - y) });
  });
  const rawEdges = I.lines.length
    ? I.lines.map(e => ({ id: e.id, type: e.type, from: e.from, to: e.to, label: e.label }))
    : orderedSteps.slice(1).map((st, i) => ({ id: `j-${i}`, type: 'strat.Flow', from: orderedSteps[i].id, to: st.id }));
  return sFinishGeo(nodes, rawEdges, model, view, {
    families,
    bounds: down
      ? { x: baseX, y: baseY, w: 420, h: Math.max(240, orderedSteps.length * 110 + 40) }
      : { x: baseX, y: baseY, w: Math.max(360, orderedSteps.length * stepPitch), h: curveBase + amp + 36 },
    legend: [
      sLegend('Step', 'journey touchpoint', '<rect x="3" y="3" width="22" height="10" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      sLegend('Pain point', 'negative emotion hotspot', '<circle cx="14" cy="8" r="5" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="2"/>'),
      sLegend('Emotion curve', 'sentiment across stages', '<path d="M2 12Q10 2 16 9T26 5" fill="none" stroke="var(--um-accent)" stroke-width="1.8"/>'),
    ],
    data: { journey: { curvePts, pains, curveBase, down, minX: baseX, maxX: Math.max(baseX + 300, baseX + orderedSteps.length * stepPitch - 20) } },
  });
}

function journeyDraw(g) {
  const j = g.journey;
  if (!j || !j.curvePts.length) return { under: '', over: '' };
  const pts = j.curvePts;
  const baseline = j.down
    ? `<line x1="${r2(g.bounds.x + 90)}" y1="${g.bounds.y + 20}" x2="${r2(g.bounds.x + 90)}" y2="${g.bounds.y + g.bounds.h - 20}" stroke="var(--um-border)" stroke-dasharray="4 4"/>`
    : `<line x1="${j.minX}" y1="${j.curveBase}" x2="${j.maxX}" y2="${j.curveBase}" stroke="var(--um-border)" stroke-dasharray="4 4"/>`;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const mx = r2((x0 + x1) / 2), my = r2((y0 + y1) / 2);
    d += j.down ? ` C${x0} ${my} ${x1} ${my} ${x1} ${y1}` : ` C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`;
  }
  const dots = pts.map(([x, y, pain, tone]) =>
    `<circle cx="${x}" cy="${y}" r="${pain ? 7 : 5}" fill="${pain ? 'var(--um-rose-f)' : 'var(--um-panel)'}" stroke="${tone}" stroke-width="2.2"/>`
  ).join('');
  return { under: `<g class="journey-curve">${baseline}<path d="${d}" fill="none" stroke="var(--um-accent)" stroke-width="2.4"/>${dots}</g>`, over: '' };
}

function journeyValidate(model, view) {
  const out = [], I = sIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (p.score != null && (typeof p.score !== 'number' || p.score < -5 || p.score > 5)) {
      out.push({ level: 'error', rule: 'journey-score', path: `${at}.props.score`, ids: [id], message: `journey-score: ${sName(n)} score ${jsonText(p.score)} must be in [-5, 5]` });
    } else if (typeof p.score === 'number' && p.score <= -2 && p.painPoint !== true && !S_HAS(p.mitigation)) {
      out.push({ level: 'warning', rule: 'journey-pain', path: at, ids: [id], message: `journey-pain: ${sName(n)} has low score ${p.score}; mark painPoint: true or add mitigation` });
    }
  });
  return out;
}

const STRAT_JOURNEY = registerDiagramType('strat.journey', {
  title: 'user journey map',
  pack: 'strategy',
  elements: [
    { type: 'strat.Stage', label: 'Stage' },
    { type: 'strat.Step', label: 'Step' },
    { type: 'strat.PainPoint', label: 'Pain point' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Flow', label: 'Flow' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Step': [{ key: 'score', label: 'Emotion (-5..5)', kind: 'number' }, { key: 'painPoint', label: 'Pain point', kind: 'bool' }, { key: 'actor', label: 'Actor', kind: 'text' }],
  },
  layout: { run: journeyLayout, rank: false },
  draw: journeyDraw,
  validate: journeyValidate,
  rules: JOURNEY_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a user journey map of ${sPlural(I.ids.length, 'element')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id), p = S_P(n);
        return `${sName(n)} (${sNKind(n).toLowerCase()})${p.score != null ? ` (emotion ${p.score})` : ''}${p.painPoint ? ' [pain point]' : ''}.`;
      })].join('\n');
  },
  rows: (model, view, id) => {
    const n = sIndex(model, sView(model, view)).N.get(id);
    if (!n) return [];
    const p = S_P(n);
    return [p.score != null ? `Score: ${p.score}` : '', p.painPoint ? 'Pain point' : ''].filter(Boolean);
  },
  text: () => '',
  edits: makeStrategyEdits('strat.Step', 'strat.Flow', () => ({ props: { score: 1 } })),
});

/* ============================================================================
   6. strat.story-map — User Story Map (Backbone + Release Cut Lines)
   ============================================================================ */
const STORY_RULES = {
  'story-orphan': 'stories should belong to a parent task or activity',
  'story-release': 'story release should name a declared release when releases are listed',
};

function storyMapLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const down = view.direction === 'down';
  const acts = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Activity');
  const tasks = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Task');
  const stories = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Story' || (!['strat.Activity', 'strat.Task', 'strat.Release', 'uml.Comment'].includes(n.type)));
  const relNames = [...new Set([
    ...I.ids.map(id => I.N.get(id)).filter(n => n.type === 'strat.Release').map(r => sName(r)),
    ...stories.map(s => S_P(s).release || 'Release 1'),
  ])];
  if (!relNames.length) relNames.push('Release 1');
  const colW = 166, rowH = 64, padX = 110, padY = 36;
  const cols = tasks.length ? tasks : acts.length ? acts : stories.slice(0, 1);
  const colIdx = new Map(cols.map((c, i) => [c.id, i]));
  const nodes = [];
  acts.forEach((a, i) => {
    const pin = Array.isArray(pos[a.id]) ? pos[a.id] : null;
    const kids = tasks.filter(t => t.parent === a.id);
    const c0 = pin ? pin[0] : (kids.length ? Math.min(...kids.map(k => colIdx.get(k.id) ?? i)) : i);
    const span = Math.max(1, kids.length);
    const w = span * colW - 14, h = 40;
    const x = down ? padX : padX + c0 * colW, y = down ? padY + c0 * rowH : padY;
    nodes.push({ id: a.id, label: sName(a), type: a.type, k: 'file', shape: 'strat-card', tone: 'var(--um-violet)', w, h, x: r2(x), y: r2(y), col: c0, row: 0, aria: `${sNKind(a)} ${sName(a)}` });
  });
  tasks.forEach((t, i) => {
    const pin = Array.isArray(pos[t.id]) ? pos[t.id] : null;
    const c = pin ? pin[0] : i;
    const x = down ? padX + 180 : padX + c * colW, y = down ? padY + c * rowH : padY + 54;
    nodes.push({ id: t.id, label: sName(t), type: t.type, k: 'file', shape: 'strat-card', tone: 'var(--um-cyan)', w: colW - 14, h: 40, x: r2(x), y: r2(y), col: c, row: 1, aria: `${sNKind(t)} ${sName(t)}` });
  });
  const releaseY = new Map();
  let curY = padY + (acts.length ? 54 : 0) + (tasks.length ? 54 : 0) + 16;
  const cutLines = [];
  relNames.forEach((rName, ri) => {
    releaseY.set(rName, curY);
    cutLines.push({ name: rName, y: curY - 10, ri });
    const inRel = stories.filter(s => (S_P(s).release || 'Release 1') === rName);
    const maxPerCol = Math.max(1, ...cols.map(c => inRel.filter(s => (s.parent || S_P(s).task) === c.id).length));
    const slotCounts = new Map();
    inRel.forEach((s, si) => {
      const pin = Array.isArray(pos[s.id]) ? pos[s.id] : null;
      const pid = s.parent || S_P(s).task;
      const ci = pin ? pin[0] : (colIdx.has(pid) ? colIdx.get(pid) : si % Math.max(1, cols.length));
      const slot = pin ? pin[1] : (slotCounts.get(ci) || 0);
      if (!pin) slotCounts.set(ci, slot + 1);
      const x = down ? padX + 360 + ri * colW : padX + ci * colW;
      const y = down ? padY + (ci + slot) * rowH : curY + slot * rowH;
      const pts = S_P(s).points != null ? `${S_P(s).points} pts` : undefined;
      nodes.push({ id: s.id, label: sName(s), sub: pts, type: s.type || 'strat.Story', k: 'file', shape: 'strat-card', tone: sTone(S_P(s).tone, ri), w: colW - 14, h: pts ? 50 : 40, x: r2(x), y: r2(y), col: ci, row: 2 + ri, aria: `${sNKind(s)} ${sName(s)} (${rName})` });
    });
    curY += maxPerCol * rowH + 20;
  });
  return sFinishGeo(nodes, I.lines.map(e => ({ id: e.id, type: e.type, from: e.from, to: e.to, label: e.label })), model, view, {
    bounds: { x: 20, y: padY - 10, w: Math.max(400, padX + cols.length * colW), h: Math.max(240, curY - padY + 20) },
    legend: [
      sLegend('Activity', 'backbone goal', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-violet-f)" stroke="var(--um-violet)"/>'),
      sLegend('Task', 'backbone step', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      sLegend('Release cut', 'scope slice divider', '<line x1="2" y1="8" x2="26" y2="8" stroke="var(--um-rose)" stroke-dasharray="4 3" stroke-width="1.6"/>'),
    ],
    data: { storyMap: { cutLines, down, minX: 20, maxX: Math.max(420, padX + cols.length * colW + 20) } },
  });
}

function storyMapDraw(g) {
  const sm = g.storyMap;
  if (!sm) return { under: '', over: '' };
  const cuts = sm.cutLines.map(c =>
    `<line x1="${sm.minX}" y1="${r2(c.y)}" x2="${sm.maxX}" y2="${r2(c.y)}" stroke="var(--um-rose)" stroke-dasharray="6 4" stroke-width="1.4"/>`
    + `<text x="${sm.minX + 6}" y="${r2(c.y + 16)}" fill="var(--um-rose)" style="font:700 10px var(--um-mono, monospace)">${esc(c.name)}</text>`
  ).join('');
  return { under: `<g class="story-cuts">${cuts}</g>`, over: '' };
}

function storyMapValidate(model, view) {
  const out = [], I = sIndex(model, view);
  const parents = new Set(I.ids.filter(id => ['strat.Activity', 'strat.Task'].includes(I.N.get(id).type)));
  const rels = new Set(I.ids.filter(id => I.N.get(id).type === 'strat.Release').map(id => sName(I.N.get(id))));
  I.ids.forEach(id => {
    const n = I.N.get(id), p = S_P(n), at = I.path.get(id) || 'node';
    if (n.type === 'strat.Story') {
      const pid = n.parent || p.task;
      if (!pid || !parents.has(pid)) {
        out.push({ level: 'warning', rule: 'story-orphan', path: at, ids: [id], message: `story-orphan: story ${sName(n)} is not attached to a shown task` });
      }
      if (rels.size && p.release && !rels.has(p.release)) {
        out.push({ level: 'warning', rule: 'story-release', path: `${at}.props.release`, ids: [id], message: `story-release: release ${jsonText(p.release)} is not listed` });
      }
    }
  });
  return out;
}

const STRAT_STORY_MAP = registerDiagramType('strat.story-map', {
  title: 'user story map',
  pack: 'strategy',
  elements: [
    { type: 'strat.Activity', label: 'Activity' },
    { type: 'strat.Task', label: 'Task' },
    { type: 'strat.Story', label: 'Story' },
    { type: 'strat.Release', label: 'Release' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Dependency', label: 'Dependency' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Story': [{ key: 'release', label: 'Release', kind: 'text' }, { key: 'points', label: 'Points', kind: 'number' }],
  },
  layout: { run: storyMapLayout, rank: false },
  draw: storyMapDraw,
  validate: storyMapValidate,
  rules: STORY_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a user story map of ${sPlural(I.ids.length, 'item')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${sNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = sIndex(model, sView(model, view)).N.get(id);
    if (!n) return [];
    const p = S_P(n);
    return [p.release ? `Release: ${p.release}` : '', p.points != null ? `Points: ${p.points}` : ''].filter(Boolean);
  },
  text: () => '',
  edits: makeStrategyEdits('strat.Story', 'strat.Dependency', () => ({ props: { release: 'Release 1' } })),
});

/* ============================================================================
   7. strat.loop-venn-pyramid — Loop / Flywheel, Venn, Pyramid / Funnel
   ============================================================================ */
const LVP_MODES = ['loop', 'venn', 'pyramid', 'funnel'];
const LVP_RULES = {
  'lvp-mode': 'mode must be one of loop, venn, pyramid or funnel',
  'lvp-items': 'diagram should contain at least 2 elements',
};

function lvpLayout(model, view, { pos = {} } = {}) {
  const I = sIndex(model, view);
  const mode = String(view.mode || view.notation || S_P(view).mode || 'loop').toLowerCase();
  const down = view.direction === 'down';
  const items = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const cx = 320, cy = 240, N = Math.max(1, items.length);
  const nodes = [];
  const bg = { mode, circles: [], tiers: [], arcs: [], cx, cy };

  if (mode === 'venn') {
    const r = 115, spread = N <= 2 ? 75 : 70;
    const rot = down ? 0 : -Math.PI / 2;
    items.forEach((n, i) => {
      const pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const ang = (2 * Math.PI * i) / N + rot;
      const x0 = cx + (N === 1 ? 0 : Math.cos(ang) * spread) + (pin ? pin[0] * 24 : 0);
      const y0 = cy + (N === 1 ? 0 : Math.sin(ang) * spread) + (pin ? pin[1] * 24 : 0);
      const tone = sTone(S_P(n).tone, i);
      bg.circles.push({ x: r2(x0), y: r2(y0), r, tone });
      const base = { id: n.id, label: sName(n), type: n.type || 'strat.Set', k: 'file', shape: 'strat-pill', tone, col: pin ? pin[0] : i, row: pin ? pin[1] : 0, aria: `${sNKind(n)} ${sName(n)}` };
      const sz = SHAPE['strat-pill'].size(base);
      nodes.push({ ...base, ...sz, x: r2(x0 - sz.w / 2), y: r2(y0 - sz.h / 2) });
    });
  } else if (mode === 'pyramid' || mode === 'funnel') {
    const maxW = 420, minW = 130, tierH = 48, gap = 8;
    const topY = 48;
    items.forEach((n, i) => {
      const pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const t = N <= 1 ? 0.5 : i / (N - 1);
      const wTop = mode === 'funnel' ? maxW - t * (maxW - minW) : minW + t * (maxW - minW);
      const wBot = mode === 'funnel' ? maxW - ((i + 0.85) / Math.max(1, N)) * (maxW - minW) : minW + ((i + 0.85) / Math.max(1, N)) * (maxW - minW);
      const y = topY + i * (tierH + gap) + (pin ? pin[1] * 24 : 0);
      const tone = sTone(S_P(n).tone, i);
      bg.tiers.push({ cx, y, h: tierH, wTop: r2(wTop), wBot: r2(wBot), tone });
      const base = { id: n.id, label: sName(n), type: n.type || 'strat.Tier', k: 'file', shape: 'strat-pill', tone, col: pin ? pin[0] : 0, row: pin ? pin[1] : i, aria: `${sNKind(n)} ${sName(n)} (tier ${i + 1})` };
      const sz = SHAPE['strat-pill'].size(base);
      nodes.push({ ...base, ...sz, x: r2(cx - sz.w / 2 + (pin ? pin[0] * 24 : 0)), y: r2(y + (tierH - sz.h) / 2) });
    });
  } else {
    // loop / flywheel
    const rx = down ? 135 : 185, ry = down ? 165 : 125;
    items.forEach((n, i) => {
      const pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const ang = (2 * Math.PI * i) / N - Math.PI / 2;
      const nx = cx + Math.cos(ang) * rx + (pin ? pin[0] * 24 : 0);
      const ny = cy + Math.sin(ang) * ry + (pin ? pin[1] * 24 : 0);
      const tone = sTone(S_P(n).tone, i);
      const base = { id: n.id, label: sName(n), type: n.type || 'strat.Stage', k: 'file', shape: 'strat-card', tone, col: pin ? pin[0] : i, row: pin ? pin[1] : 0, aria: `${sNKind(n)} ${sName(n)}` };
      const sz = SHAPE['strat-card'].size(base);
      nodes.push({ ...base, ...sz, x: r2(nx - sz.w / 2), y: r2(ny - sz.h / 2) });
    });
    bg.rx = rx; bg.ry = ry;
  }

  const rawEdges = I.lines.length
    ? I.lines.map(e => ({ id: e.id, type: e.type, from: e.from, to: e.to, label: e.label }))
    : (mode === 'loop' && items.length >= 2)
      ? items.map((n, i) => ({ id: `loop-${i}`, type: 'strat.Reinforce', from: n.id, to: items[(i + 1) % items.length].id }))
      : [];

  return sFinishGeo(nodes, rawEdges, model, view, {
    bounds: { x: 40, y: 30, w: 560, h: Math.max(380, items.length * 58 + 60) },
    legend: [
      sLegend(mode === 'venn' ? 'Set' : mode === 'pyramid' ? 'Tier' : mode === 'funnel' ? 'Stage' : 'Flywheel', `${mode} element`, '<circle cx="14" cy="8" r="6" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
    ],
    data: { lvp: bg },
  });
}

function lvpDraw(g) {
  const d = g.lvp;
  if (!d) return { under: '', over: '' };
  if (d.mode === 'venn') {
    const cs = d.circles.map(c => `<circle cx="${c.x}" cy="${c.y}" r="${c.r}" fill="color-mix(in srgb, ${c.tone} 16%, transparent)" stroke="${c.tone}" stroke-width="2"/>`).join('');
    return { under: `<g class="venn-sets">${cs}</g>`, over: '' };
  }
  if (d.mode === 'pyramid' || d.mode === 'funnel') {
    const ts = d.tiers.map(t => {
      const p = `${r2(d.cx - t.wTop / 2)},${t.y} ${r2(d.cx + t.wTop / 2)},${t.y} ${r2(d.cx + t.wBot / 2)},${t.y + t.h} ${r2(d.cx - t.wBot / 2)},${t.y + t.h}`;
      return `<polygon points="${p}" fill="color-mix(in srgb, ${t.tone} 15%, var(--um-panel))" stroke="${t.tone}" stroke-width="1.8"/>`;
    }).join('');
    return { under: `<g class="pyramid-tiers">${ts}</g>`, over: '' };
  }
  return {
    under: `<g class="flywheel-ring"><ellipse cx="${d.cx}" cy="${d.cy}" rx="${d.rx}" ry="${d.ry}" fill="none" stroke="var(--um-border-2)" stroke-dasharray="6 4" stroke-width="1.8"/></g>`,
    over: '',
  };
}

function lvpValidate(model, view) {
  const out = [], I = sIndex(model, view);
  const mode = String((view && (view.mode || view.notation || S_P(view).mode)) || 'loop').toLowerCase();
  if (!LVP_MODES.includes(mode)) {
    out.push({ level: 'warning', rule: 'lvp-mode', path: 'view.mode', ids: [], message: `lvp-mode: mode ${jsonText(mode)} is not loop, venn, pyramid or funnel` });
  }
  if (I.ids.length < 2) {
    out.push({ level: 'warning', rule: 'lvp-items', path: 'view.nodeIds', ids: I.ids, message: `lvp-items: expected at least 2 elements, found ${I.ids.length}` });
  }
  return out;
}

const STRAT_LVP = registerDiagramType('strat.loop-venn-pyramid', {
  title: 'loop / venn / pyramid diagram',
  pack: 'strategy',
  elements: [
    { type: 'strat.Node', label: 'Node' },
    { type: 'strat.Stage', label: 'Stage' },
    { type: 'strat.Set', label: 'Set' },
    { type: 'strat.Tier', label: 'Tier' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'strat.Reinforce', label: 'Reinforce' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'strat.Node': [{ key: 'tone', label: 'Tone', kind: 'text' }, { key: 'weight', label: 'Weight', kind: 'number' }],
  },
  layout: { run: lvpLayout, rank: false },
  draw: lvpDraw,
  validate: lvpValidate,
  rules: LVP_RULES,
  describe: (model, viewId) => {
    const V = sView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = sIndex(model, V);
    const mode = V.mode || V.notation || S_P(V).mode || 'loop';
    return [`${labelOr(V.title, V.id)}: a ${mode} diagram of ${sPlural(I.ids.length, 'element')}.`,
      ...I.ids.map(id => `${sName(I.N.get(id))} (${sNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = sIndex(model, sView(model, view)).N.get(id);
    return n && S_P(n).weight != null ? [`Weight: ${S_P(n).weight}`] : [];
  },
  text: () => '',
  edits: makeStrategyEdits('strat.Node', 'strat.Reinforce'),
});

export {
  STRAT_WARDLEY,
  STRAT_QUADRANT,
  STRAT_RADAR,
  STRAT_POLAR,
  STRAT_JOURNEY,
  STRAT_STORY_MAP,
  STRAT_LVP,
};
