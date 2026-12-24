import { registerDiagramType, idTable, kindWord, countOf } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName } from '../core/model.js';
import { brLines, esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2, accentRing } from '../draw/shapes.js';
import { PRIMITIVES, minOf, maxOf, safeNum, safePin } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Computer Science & Formal Methods Pack (umlimator/cs) ----------
   Seven semantic diagram types:
   - cs.automata    Finite Automata (DFA / NFA / PDA / Turing)
   - cs.railroad    Railroad Syntax / EBNF Grammar Diagram
   - cs.memory      Memory Layout (Stack, Heap & Struct Alignment)
   - cs.data-struct Data Structures (Linked List / B-Tree / Trie / Heap)
   - cs.ast         Abstract Syntax Tree (AST)
   - cs.kmap        Karnaugh Map (2/3/4-Var Truth Table)
   - cs.statechart  Harel Statechart (Orthogonal & History Regions)
   Zero literal colors; all styling uses --um-* CSS custom properties. */

const CS_PACK = 'cs';

const CSP_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const CSP_ARR = x => (Array.isArray(x) ? x : []);
const CSP_HAS = x => x != null && String(x).trim() !== '';
const CSP_P = x => (CSP_OBJ(x && x.props) ? x.props : {});
const CSP_NUM = (x, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const CSP_NAME = elName;
const CSP_PLURAL = (k, w) => countOf(k, w);
const CSP_WORD = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const CSP_LINE_WORD = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const CSP_EAria = (untypedL, e, sL, tL) => {
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${CSP_LINE_WORD(untypedL, e)}${lbl} from ${sL} to ${tL}`;
};

const CSP_TONES = [
  'var(--um-chart-1, var(--um-cyan))',
  'var(--um-chart-2, var(--um-green))',
  'var(--um-chart-3, var(--um-violet))',
  'var(--um-chart-4, var(--um-amber))',
  'var(--um-chart-5, var(--um-rose))',
  'var(--um-chart-6, var(--um-orange))',
];
const CSP_TONE = (t, i = 0) =>
  typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)
    ? `var(--um-${t})`
    : CSP_TONES[((i % CSP_TONES.length) + CSP_TONES.length) % CSP_TONES.length];

const CSP_LEGEND = (name, says, svg) =>
  `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const CSP_GRID = (model, view) => {
  const vg = CSP_OBJ(view) && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = CSP_OBJ(model) && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};
const CSP_SNAP = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
const CSP_SNAP_BOX = (b, g) => (!g ? b : { ...b, x: CSP_SNAP(b.x, g), y: CSP_SNAP(b.y, g), w: Math.max(g, CSP_SNAP(b.w, g)), h: Math.max(g, CSP_SNAP(b.h, g)) });
const CSP_SNAP_GEO = (geo, g) => {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => CSP_SNAP_BOX(n, g));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = geo.edges.map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    pts: (e.pts || []).map(([px, py]) => [CSP_SNAP(px, g), CSP_SNAP(py, g)]),
    ...(e.lbl ? { lbl: CSP_SNAP_BOX(e.lbl, g) } : {}),
  }));
  const families = (geo.families || []).map(f => CSP_SNAP_BOX(f, g));
  const bounds = CSP_SNAP_BOX(geo.bounds, g);
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: CSP_SNAP(n.x + n.w / 2, g), y: CSP_SNAP(n.y + n.h / 2, g) }));
  return { ...geo, nodes, edges, families, byId, bounds, slots };
};

const CSP_VIEW = (model, view) =>
  (CSP_OBJ(view) ? view : CSP_ARR(model && model.views).find(v => CSP_OBJ(v) && v.id === view)) || null;

const CSP_NEW_ID = (model, base) => {
  const used = usedIds(model, new Set());
  let k = 1;
  while (used.has(`${base}-${k}`)) k++;
  return `${base}-${k}`;
};

function CSP_INDEX(model, view) {
  const N = new Map(), E = new Map(), path = new Map();
  CSP_ARR(model && model.nodes).forEach((n, i) => {
    if (CSP_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `nodes[${i}]`); }
  });
  CSP_ARR(view && view.nodes).forEach((n, j) => {
    if (CSP_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `view.nodes[${j}]`); }
  });
  CSP_ARR(model && model.edges).forEach((e, i) => {
    if (CSP_OBJ(e) && typeof e.id === 'string' && !E.has(e.id)) { E.set(e.id, e); path.set(e.id, `edges[${i}]`); }
  });
  const ids = view ? [...new Set(CSP_ARR(view.nodeIds).filter(id => N.has(id)))] : [...N.keys()];
  const on = new Set(ids);
  const list = view && Array.isArray(view.edges)
    ? [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))]
    : [...E.values()];
  const lines = list.filter(e => CSP_OBJ(e) && typeof e.id === 'string' && on.has(e.from) && on.has(e.to));
  return { N, E, path, ids, on, lines };
}

const CSP_WORD_HOOK = untyped => (model, id) => {
  const n = CSP_ARR(model && model.nodes).find(x => CSP_OBJ(x) && x.id === id);
  return n ? CSP_WORD(untyped, n) : null;
};
const CSP_ROWS_HOOK = keys => (model, view, id) => {
  const n = CSP_INDEX(model, CSP_VIEW(model, view)).N.get(id);
  if (!n) return null;
  const p = CSP_P(n);
  const out = keys.filter(k => CSP_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return out.length ? out : null;
};
const CSP_TEXT_HOOK = () => (model, view, id) => {
  const V = CSP_VIEW(model, view);
  const all = [...CSP_ARR(V && V.edges), ...CSP_ARR(model && model.edges)];
  const e = all.find(x => CSP_OBJ(x) && (x.id === id || x._id === id));
  return e && CSP_HAS(e.label) ? String(e.label) : '';
};

function CSP_MAKE_EDITS(defaultNodeType, defaultLineType) {
  return {
    add(model, view, entry, label) {
      const V = CSP_VIEW(model, view);
      if (!V || !CSP_OBJ(entry)) return null;
      const text = String(label ?? '').trim() || entry.label || kindWord(entry.type || defaultNodeType);
      const type = entry.type || defaultNodeType;
      return [{ op: 'add', element: { id: CSP_NEW_ID(model, type.split('.').pop().toLowerCase()), type, label: text }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = CSP_VIEW(model, view);
      if (!V) return null;
      const type = CSP_OBJ(line) && line.type ? line.type : defaultLineType;
      return [{ op: 'add', element: { id: CSP_NEW_ID(model, 'edge'), type, from, to }, view: V.id }];
    },
    remove(model, view, ids, fromModel) {
      const V = CSP_VIEW(model, view);
      if (!V || !CSP_ARR(ids).length || !fromModel) return null;
      return ids.map(id => ({ op: 'delete', id }));
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    moveTo(model, view, id, at) {
      const V = CSP_VIEW(model, view);
      if (!V || !CSP_OBJ(at)) return null;
      const cur = (V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
      const next = Array.isArray(at.by)
        ? [cur[0] + at.by[0], cur[1] + at.by[1]]
        : Number.isFinite(at.col) && Number.isFinite(at.row)
          ? [at.col, at.row]
          : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

function CSP_BOUNDS_OF(nodes, families = [], pad = 28) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  families.forEach(f => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x + f.w); y1 = Math.max(y1, f.y + f.h); });
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 320, h: 180 };
  return { x: r2(x0 - pad), y: r2(y0 - pad), w: r2(x1 - x0 + 2 * pad), h: r2(y1 - y0 + 2 * pad) };
}

/* ---- Shared Motion Helpers ---- */
const CSP_M_CLAMP01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const CSP_M_STY = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const CSP_M_WAAPI = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function CSP_M_ENTER(svg, opts, duration = 420) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.node,.family').forEach((el, i) => {
    const a = CSP_M_WAAPI(el, [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 26, 340), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function CSP_M_NBR_INTERACT(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
      el.classList.remove('um-wave', 'um-trace-hot');
      CSP_M_STY(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    CSP_M_STY(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    const hit = Boolean(e && (e.from === targetId || e.to === targetId));
    el.classList.toggle('um-trace-hot', hit);
    CSP_M_STY(el, 'opacity', hit ? '1' : '0.22');
  });
}
function CSP_M_SCRUB_RESET(svg) {
  svg.querySelectorAll('.node[data-id],.edge-g,.family').forEach(el => {
    el.classList.remove('um-wave', 'um-trace-hot', 'um-attack-edge');
    CSP_M_STY(el, 'opacity', '');
    CSP_M_STY(el, 'transform', '');
  });
  svg.querySelectorAll('.kmap-loops rect').forEach(r => CSP_M_STY(r, 'opacity', ''));
  svg.querySelectorAll('.um-token-layer, .um-playhead-layer').forEach(el => {
    if (el && el.parentNode) el.parentNode.removeChild(el);
  });
}
function CSP_M_SIM_CLEAR(svg) {
  if (!svg) return;
  svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
    el.classList.remove('um-wave', 'um-trace-hot', 'um-attack-edge');
    CSP_M_STY(el, 'opacity', '');
  });
}

/* ---- CS Shapes (3-Tier Geometry: .n-mask, .n-body, .n-accent) ---- */
const CSP_STADIUM = PRIMITIVES.stadium();
const CSP_CHAMFER = PRIMITIVES.chamferRect({ ch: 8, corners: 'all' });

const CSP_SHAPES = {
  'cs-automata-state': {
    size: n => {
      const d = Math.max(58, Math.min(82, Math.ceil(textW(n.label, 11.5) + 28)));
      return { w: d, h: d };
    },
    out: (n, d = 0) => {
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, r = Math.max(8, Math.min(n.w, n.h) / 2 + d);
      return `M${r2(cx - r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx + r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx - r)} ${r2(cy)}Z`;
    },
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => {
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, r = Math.min(n.w, n.h) / 2;
      if (side === 'L' || side === 'R') {
        const dy = Math.abs(t - cy);
        return dy >= r ? r : r2(r - Math.sqrt(Math.max(0, r * r - dy * dy)));
      }
      const dx = Math.abs(t - cx);
      return dx >= r ? r : r2(r - Math.sqrt(Math.max(0, r * r - dx * dx)));
    },
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} ${n.rejecting ? 8 : 13}%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2);
      const r = r2(Math.min(n.w, n.h) / 2);
      const dash = n.rejecting ? ' stroke-dasharray="4 3"' : '';
      const ring = n.accepting
        ? `<circle cx="${cx}" cy="${cy}" r="${r2(Math.max(4, r - 5))}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.6"/>`
        : `<circle cx="${cx}" cy="${cy}" r="${r2(Math.max(4, r - 3))}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.2" opacity="0.35"/>`;
      const startArrow = n.initial
        ? `<path d="M${r2(n.x - 22)} ${cy}H${r2(n.x - 2)}M${r2(n.x - 8)} ${r2(cy - 4)}L${r2(n.x - 2)} ${cy}L${r2(n.x - 8)} ${r2(cy + 4)}" fill="none" stroke="${tone}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
        : '';
      return `<g class="node cs-state" data-id="${esc(n.id)}" data-shape="cs-automata-state" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + startArrow
        + `<circle cx="${cx}" cy="${cy}" r="${r}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${r}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.8"${dash}/>`
        + ring
        + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 11.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 14))}</text></g>`;
    },
  },
  'cs-railroad-node': {
    size: n => {
      if (n.rrKind === 'start' || n.rrKind === 'end') return { w: 22, h: 32 };
      return { w: Math.max(76, Math.min(200, Math.ceil(textW(n.label, 11.5) + 28))), h: 34 };
    },
    out: (n, d = 0) => (n.rrKind === 'terminal' ? CSP_STADIUM.out(n, d) : boxOut(n.rrKind === 'nonterminal' ? 2 : 6)(n, d)),
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => (n.rrKind === 'terminal' ? CSP_STADIUM.inset(n, side, t) : 0),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2);
      if (n.rrKind === 'start' || n.rrKind === 'end') {
        const xA = r2(cx - 3), xB = r2(cx + 3);
        return `<g class="node cs-rr-mark" data-id="${esc(n.id)}" data-shape="cs-railroad-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="4" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="4" class="n-body" fill="var(--um-panel)" stroke="${tone}"/>`
          + `<path d="M${xA} ${r2(n.y + 6)}V${r2(n.y + n.h - 6)}M${xB} ${r2(n.y + 6)}V${r2(n.y + n.h - 6)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.2"/>`
          + `</g>`;
      }
      if (n.rrKind === 'terminal') {
        const dOut = CSP_STADIUM.out(n, 0);
        return `<g class="node cs-rr-term" data-id="${esc(n.id)}" data-shape="cs-railroad-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.8"/>`
          + `<path d="M${r2(n.x + 12)} ${r2(n.y + 2)}H${r2(n.x + n.w - 12)}" class="n-det n-accent" stroke="${tone}" stroke-width="2"/>`
          + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 11px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - 20))}</text></g>`;
      }
      return `<g class="node cs-rr-nonterm" data-id="${esc(n.id)}" data-shape="cs-railroad-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="2" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="2" class="n-body" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.6"/>`
        + `<rect x="${r2(n.x + 2)}" y="${r2(n.y + 3)}" width="3" height="${r2(n.h - 6)}" rx="1" class="n-accent" fill="${tone}"/>`
        + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:italic 600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 18))}</text></g>`;
    },
  },
  'cs-mem-cell': {
    size: n => ({ w: Math.max(96, n.w || 180), h: Math.max(28, n.h || 36) }),
    out: boxOut(2),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = n.padding ? 'url(#cs-mem-hatch)' : `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const cy = r2(n.y + n.h / 2);
      const byteTag = n.sizeBytes != null ? `${n.sizeBytes}B` : '';
      const bw = byteTag ? Math.max(22, Math.ceil(textW(byteTag, 9) + 10)) : 0;
      const addrTag = n.addr ? `<text x="${r2(n.x - 10)}" y="${r2(n.y + 11)}" text-anchor="end" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(n.addr)}</text>` : '';
      const accent = n.isPtr
        ? `<circle cx="${r2(n.x + n.w - 10)}" cy="${cy}" r="3.8" class="n-accent" fill="${tone}"/>`
        : `<rect x="${r2(n.x + 1.5)}" y="${r2(n.y + 2)}" width="3" height="${r2(n.h - 4)}" class="n-accent" fill="${tone}"/>`;
      const spanBadge = byteTag && n.w >= 88
        ? `<rect x="${r2(n.x + n.w - bw - (n.isPtr ? 20 : 6))}" y="${r2(cy - 8)}" width="${bw}" height="16" rx="3" fill="var(--um-panel)" stroke="${tone}" stroke-width="0.9"/><text x="${r2(n.x + n.w - bw / 2 - (n.isPtr ? 20 : 6))}" y="${r2(cy + 3)}" text-anchor="middle" fill="${tone}" style="font:700 8.5px var(--um-mono, monospace)">${esc(byteTag)}</text>`
        : '';
      return `<g class="node cs-mem-cell" data-id="${esc(n.id)}" data-shape="cs-mem-cell" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + addrTag
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="2" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="2" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.5"${n.padding ? ' stroke-dasharray="3 2"' : ''}/>`
        + accent + spanBadge
        + `<text x="${r2(n.x + 12)}" y="${r2(cy + 4)}" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, Math.max(24, n.w - bw - 34)))}</text></g>`;
    },
  },
  'cs-ds-node': {
    size: n => {
      if (n.dsKind === 'trie') return { w: 46, h: 46 };
      if (n.dsKind === 'btree') {
        const keys = CSP_ARR(n.keys).length ? CSP_ARR(n.keys) : [n.label];
        return { w: Math.max(96, keys.length * 36 + 18), h: 42 };
      }
      if (n.dsKind === 'null') return { w: 32, h: 32 };
      return { w: Math.max(108, Math.min(184, Math.ceil(textW(n.label, 11.5) + 46))), h: 40 };
    },
    out: (n, d = 0) => (n.dsKind === 'trie'
      ? CSP_SHAPES['cs-automata-state'].out(n, d)
      : boxOut(n.dsKind === 'btree' ? 4 : 5)(n, d)),
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => (n.dsKind === 'trie' ? CSP_SHAPES['cs-automata-state'].inset(n, side, t) : 0),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2);
      if (n.dsKind === 'null') {
        return `<g class="node cs-ds-null" data-id="${esc(n.id)}" data-shape="cs-ds-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="3" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="3" class="n-body" fill="var(--um-panel)" stroke="${tone}"/>`
          + `<path d="M${r2(n.x + 6)} ${r2(n.y + n.h - 6)}L${r2(n.x + n.w - 6)} ${r2(n.y + 6)}" class="n-det n-accent" stroke="${tone}" stroke-width="1.8"/></g>`;
      }
      if (n.dsKind === 'trie') {
        const r = r2(Math.min(n.w, n.h) / 2);
        return `<g class="node cs-ds-trie" data-id="${esc(n.id)}" data-shape="cs-ds-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${cx}" cy="${cy}" r="${r}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${r}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
          + `<circle cx="${cx}" cy="${cy}" r="${r2(Math.max(4, r - 4))}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="${n.terminal ? 1.6 : 1}" opacity="${n.terminal ? 0.95 : 0.35}"/>`
          + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 11.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 12))}</text></g>`;
      }
      if (n.dsKind === 'btree') {
        const keys = CSP_ARR(n.keys).length ? CSP_ARR(n.keys) : [n.label];
        const cw = n.w / keys.length;
        const cells = keys.map((k, idx) => {
          const kx = r2(n.x + idx * cw);
          const div = idx > 0 ? `<line x1="${kx}" y1="${n.y}" x2="${kx}" y2="${r2(n.y + n.h - 10)}" stroke="${tone}" stroke-width="1.1"/>` : '';
          return div + `<text x="${r2(kx + cw / 2)}" y="${r2(n.y + 19)}" text-anchor="middle" class="${idx === 0 ? 'n-label' : 'n-sub'}" fill="var(--um-text)" style="font:700 10.5px var(--um-mono, monospace)"${idx === 0 ? ` data-o="${esc(n.id)}"` : ''}>${esc(fit(String(k), 10.5, cw - 6))}</text>`;
        }).join('');
        const slots = Array.from({ length: keys.length + 1 }, (_, idx) => {
          const sx = r2(n.x + (idx + 0.5) * (n.w / (keys.length + 1)));
          return `<circle cx="${sx}" cy="${r2(n.y + n.h - 5)}" r="2.2" fill="${tone}"${idx === 0 ? ' class="n-accent"' : ''}/>`;
        }).join('');
        return `<g class="node cs-ds-btree" data-id="${esc(n.id)}" data-shape="cs-ds-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="4" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="4" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
          + `<line x1="${n.x}" y1="${r2(n.y + n.h - 10)}" x2="${r2(n.x + n.w)}" y2="${r2(n.y + n.h - 10)}" stroke="${tone}" stroke-width="1"/>`
          + cells + slots + `</g>`;
      }
      // Split linked-list / heap cell: [ val | next ]
      const splitX = r2(n.x + n.w - 28);
      const nextMark = n.nextNull
        ? `<path d="M${r2(splitX + 5)} ${r2(n.y + n.h - 6)}L${r2(n.x + n.w - 5)} ${r2(n.y + 6)}" class="n-det n-accent" stroke="${tone}" stroke-width="1.6"/>`
        : `<circle cx="${r2(splitX + 14)}" cy="${cy}" r="3.4" class="n-accent" fill="${tone}"/>`;
      const idxBadge = n.heapIdx != null
        ? `<text x="${r2(n.x + 8)}" y="${r2(n.y + 11)}" fill="${tone}" style="font:700 8px var(--um-mono, monospace)">[${esc(String(n.heapIdx))}]</text>` : '';
      return `<g class="node cs-ds-list" data-id="${esc(n.id)}" data-shape="cs-ds-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="5" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="5" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
        + `<line x1="${splitX}" y1="${n.y}" x2="${splitX}" y2="${r2(n.y + n.h)}" stroke="${tone}" stroke-width="1.2"/>`
        + nextMark + idxBadge
        + `<text x="${r2((n.x + splitX) / 2)}" y="${r2(cy + (n.heapIdx != null ? 6 : 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, splitX - n.x - 10))}</text></g>`;
    },
  },
  'cs-ast-node': {
    size: n => {
      if (n.astKind === 'op') return { w: 46, h: 46 };
      const sw = n.span ? textW(n.span, 8.5) + 10 : 0;
      return { w: Math.max(74, Math.min(180, Math.ceil(Math.max(textW(n.label, 11.5), sw) + 24))), h: n.span ? 44 : 34 };
    },
    out: (n, d = 0) => (n.astKind === 'op'
      ? CSP_SHAPES['cs-automata-state'].out(n, d)
      : n.astKind === 'leaf'
        ? CSP_STADIUM.out(n, d)
        : CSP_CHAMFER.out(n, d)),
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => (n.astKind === 'op'
      ? CSP_SHAPES['cs-automata-state'].inset(n, side, t)
      : n.astKind === 'leaf'
        ? CSP_STADIUM.inset(n, side, t)
        : CSP_CHAMFER.inset(n, side, t)),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2);
      if (n.astKind === 'op') {
        const r = r2(Math.min(n.w, n.h) / 2);
        return `<g class="node cs-ast-op" data-id="${esc(n.id)}" data-shape="cs-ast-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${cx}" cy="${cy}" r="${r}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${r}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.8"/>`
          + `<circle cx="${cx}" cy="${cy}" r="${r2(r - 3.5)}" class="n-det n-accent" fill="none" stroke="${tone}" opacity="0.35"/>`
          + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 12px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 12))}</text></g>`;
      }
      const dOut = n.astKind === 'leaf' ? CSP_STADIUM.out(n, 0) : CSP_CHAMFER.out(n, 0);
      const spanEl = n.span ? `<text x="${cx}" y="${r2(n.y + n.h - 7)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:600 8.5px var(--um-mono, monospace)">${esc(fit(n.span, 8.5, n.w - 16))}</text>` : '';
      return `<g class="node cs-ast-box" data-id="${esc(n.id)}" data-shape="cs-ast-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.5"/>`
        + `<path d="M${r2(n.x + 10)} ${r2(n.y + 2)}H${r2(n.x + n.w - 10)}" class="n-det n-accent" stroke="${tone}" stroke-width="2"/>`
        + `<text x="${cx}" y="${r2(n.y + (n.span ? 20 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 18))}</text>${spanEl}</g>`;
    },
  },
  'cs-kmap-cell': {
    size: n => (n.isImplicant ? { w: Math.max(108, Math.ceil(textW(n.label, 11) + 28)), h: 32 } : { w: 54, h: 46 }),
    out: boxOut(4),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      if (n.isImplicant) {
        const bg = `color-mix(in srgb, ${tone} 14%, var(--um-panel))`;
        return `<g class="node cs-kmap-imp" data-id="${esc(n.id)}" data-shape="cs-kmap-cell" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="12" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="12" class="n-body" fill="${bg}" stroke="${tone}" stroke-dasharray="5 3" stroke-width="1.6"/>`
          + `<circle cx="${r2(n.x + 12)}" cy="${r2(n.y + n.h / 2)}" r="4" class="n-accent" fill="${tone}"/>`
          + `<text x="${r2(n.x + 22)}" y="${r2(n.y + n.h / 2 + 4)}" class="n-label" fill="var(--um-text)" style="font:700 11px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - 28))}</text></g>`;
      }
      const val = String(n.val ?? '0');
      const hot = val === '1';
      const bg = hot ? `color-mix(in srgb, ${tone} 14%, var(--um-panel))` : 'var(--um-panel)';
      const mTag = n.minterm != null ? `<text x="${r2(n.x + 5)}" y="${r2(n.y + 11)}" fill="var(--um-muted)" style="font:500 8px var(--um-mono, monospace)">m${esc(String(n.minterm))}</text>` : '';
      return `<g class="node cs-kmap-cell" data-id="${esc(n.id)}" data-shape="cs-kmap-cell" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="3" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="3" class="n-body" fill="${bg}" stroke="var(--um-border-2)"/>`
        + `<rect x="${r2(n.x + n.w - 6)}" y="${r2(n.y + 3)}" width="3" height="8" rx="1" class="n-accent" fill="${hot ? tone : 'var(--um-border)'}"/>`
        + mTag
        + `<text x="${r2(n.x + n.w / 2)}" y="${r2(n.y + n.h / 2 + 6)}" text-anchor="middle" class="n-label" fill="${hot ? tone : 'var(--um-text)'}" style="font:700 14px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(val)}</text></g>`;
    },
  },
  'cs-statechart-node': {
    size: n => {
      if (n.scKind === 'initial' || n.scKind === 'final' || n.scKind === 'history' || n.scKind === 'deepHistory') return { w: 32, h: 32 };
      const lines = [n.entry, n.doAct, n.exit].filter(Boolean);
      const maxW = Math.max(textW(n.label, 12), ...lines.map(l => textW(l, 9.5)));
      return { w: Math.max(106, Math.min(206, Math.ceil(maxW + 26))), h: 36 + lines.length * 14 + (lines.length ? 8 : 0) };
    },
    out: (n, d = 0) => (n.scKind === 'initial' || n.scKind === 'final' || n.scKind === 'history' || n.scKind === 'deepHistory'
      ? CSP_SHAPES['cs-automata-state'].out(n, d)
      : boxOut(10)(n, d)),
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => (n.scKind === 'initial' || n.scKind === 'final' || n.scKind === 'history' || n.scKind === 'deepHistory'
      ? CSP_SHAPES['cs-automata-state'].inset(n, side, t)
      : 0),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2);
      if (n.scKind === 'initial') {
        return `<g class="node cs-sc-init" data-id="${esc(n.id)}" data-shape="cs-statechart-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${cx}" cy="${cy}" r="11" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="11" class="n-body" fill="${tone}" stroke="${tone}"/>`
          + accentRing(`M${r2(cx - 11)} ${cy}a11 11 0 1 0 22 0a11 11 0 1 0 -22 0Z`, tone) + '</g>'; // the initial state is a filled disc: its accent is its own outline, unpainted (a panel dot in its middle made it a ring)
      }
      if (n.scKind === 'final') {
        return `<g class="node cs-sc-final" data-id="${esc(n.id)}" data-shape="cs-statechart-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${cx}" cy="${cy}" r="13" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="13" class="n-body" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.8"/>`
          + `<circle cx="${cx}" cy="${cy}" r="7.5" class="n-accent" fill="${tone}"/></g>`;
      }
      if (n.scKind === 'history' || n.scKind === 'deepHistory') {
        const tag = n.scKind === 'deepHistory' ? 'H*' : 'H';
        return `<g class="node cs-sc-hist" data-id="${esc(n.id)}" data-shape="cs-statechart-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${cx}" cy="${cy}" r="14" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="14" class="n-body" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.8"/>`
          + `<circle cx="${cx}" cy="${cy}" r="11" class="n-det n-accent" fill="none" stroke="${tone}" opacity="0.4"/>`
          + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="${tone}" style="font:700 10.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${tag}</text></g>`;
      }
      const lines = [n.entry, n.doAct, n.exit].filter(Boolean);
      const actSvg = lines.length
        ? `<line x1="${n.x}" y1="${r2(n.y + 28)}" x2="${r2(n.x + n.w)}" y2="${r2(n.y + 28)}" stroke="${tone}" stroke-opacity="0.45"/>`
          + lines.map((l, i) => `<text x="${r2(n.x + 10)}" y="${r2(n.y + 42 + i * 14)}" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-mono, monospace)">${esc(fit(l, 9.5, n.w - 20))}</text>`).join('')
        : '';
      return `<g class="node cs-sc-state" data-id="${esc(n.id)}" data-shape="cs-statechart-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
        + `<path d="M${r2(n.x + 10)} ${r2(n.y + 2)}H${r2(n.x + n.w - 10)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.2"/>`
        + `<text x="${cx}" y="${r2(n.y + (lines.length ? 19 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 20))}</text>${actSvg}</g>`;
    },
  },
  'cs-statechart-box': {
    titleLh: 16,
    frame: f => {
      const tone = f.tone || 'var(--um-violet)';
      const isRegion = f.scRegion;
      const dash = isRegion ? ' stroke-dasharray="6 4"' : '';
      return `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="${isRegion ? 6 : 12}" fill="color-mix(in srgb, ${tone} ${isRegion ? 3 : 6}%, var(--um-panel))" stroke="${tone}" stroke-width="${isRegion ? 1.3 : 1.8}"${dash}/>`
        + (!isRegion ? `<path d="M${r2(f.x)} ${r2(f.y + 24)}H${r2(f.x + f.w)}" stroke="${tone}" stroke-opacity="0.45"/>` : '')
        + brLines(labelOr(f.title, f.label || f.id)).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 17 + i * 16)}" fill="${tone}" style="font:700 11px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11, Math.max(24, f.w - 24)))}</text>`).join('');
    },
  },
};
for (const [k, S] of Object.entries(CSP_SHAPES)) {
  if (S.size) S.ports = (n, side, c = 1) => portsOn(S, n, side, c);
  SHAPE[k] = S;
}

/* ============================================================================
   1. cs.automata — Finite Automata (DFA / NFA / PDA / Turing)
   ============================================================================ */
const CS_AUTO_RULES = {
  'automata-start': 'finite automaton should designate at least one initial state',
  'automata-accept': 'finite automaton should designate at least one accepting state',
  'automata-symbol': 'transition edges should carry an input symbol or tape rule',
};

function csAutoLayout({ model, view, pos, memo }) {
  const I = CSP_INDEX(model, view);
  const P = id => (CSP_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids.map((id, i) => {
    const n = I.N.get(id), p = CSP_P(n);
    const initial = p.initial === true || n.type === 'cs.StartState';
    const accepting = p.accepting === true || n.type === 'cs.AcceptState';
    const rejecting = p.rejecting === true || n.type === 'cs.RejectState';
    const d = {
      id,
      label: CSP_NAME(n),
      type: n.type || 'cs.State',
      k: 'file', kind: 'file',
      shape: 'cs-automata-state',
      initial,
      accepting,
      rejecting,
      tone: CSP_TONE(p.tone, accepting ? 1 : initial ? 0 : i),
      col: P(id)[0],
      row: P(id)[1],
      aria: `${CSP_WORD('State', n)} ${CSP_NAME(n)}${initial ? ', initial' : ''}${accepting ? ', accepting' : ''}`,
    };
    return { ...d, ...SHAPE['cs-automata-state'].size(d) };
  });
  const edges = I.lines.map(e => {
    const ep = CSP_P(e);
    const sym = CSP_HAS(e.label) ? String(e.label).trim() : CSP_HAS(ep.symbol) ? String(ep.symbol) : e.type === 'cs.EpsilonTransition' ? 'ε' : undefined;
    return {
      id: e.id,
      _id: e.id,
      type: e.type || 'cs.Transition',
      from: e.from,
      to: e.to,
      label: sym,
      end: { from: 'none', to: 'arrow', dashed: e.type === 'cs.EpsilonTransition' },
      aria: CSP_EAria('Transition', e, CSP_NAME(I.N.get(e.from) || { id: e.from }), CSP_NAME(I.N.get(e.to) || { id: e.to })),
    };
  });
  const g = layoutTyped({
    nodes,
    edges,
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 88,
    rgap: 68,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  return CSP_SNAP_GEO({
    ...g,
    groups: [],
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      CSP_LEGEND('State', 'automaton state', '<circle cx="14" cy="8" r="6" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.5"/>'),
      CSP_LEGEND('Accepting', 'double-ring final state', '<circle cx="14" cy="8" r="6" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/><circle cx="14" cy="8" r="3.6" fill="none" stroke="var(--um-green)"/>'),
    ],
  }, CSP_GRID(model, view));
}

function csAutoValidate(model, view) {
  const out = [], I = CSP_INDEX(model, view);
  if (I.ids.length && !I.ids.some(id => { const n = I.N.get(id); return CSP_P(n).initial === true || n.type === 'cs.StartState'; })) {
    out.push({ level: 'warning', rule: 'automata-start', path: 'nodes', ids: I.ids.slice(0, 1), message: 'automata-start: no initial state designated' });
  }
  if (I.ids.length && !I.ids.some(id => { const n = I.N.get(id); return CSP_P(n).accepting === true || n.type === 'cs.AcceptState'; })) {
    out.push({ level: 'warning', rule: 'automata-accept', path: 'nodes', ids: I.ids.slice(0, 1), message: 'automata-accept: no accepting state designated' });
  }
  I.lines.forEach(e => {
    if (e.type && e.type !== 'uml.CommentLink' && !CSP_HAS(e.label) && !CSP_HAS(CSP_P(e).symbol) && e.type !== 'cs.EpsilonTransition') {
      out.push({ level: 'warning', rule: 'automata-symbol', path: I.path.get(e.id) || 'edge', ids: [e.id], message: `automata-symbol: transition ${e.id} has no symbol` });
    }
  });
  return out;
}

const CS_AUTOMATA = registerDiagramType('cs.automata', {
  title: 'finite automata (DFA/NFA)',
  pack: CS_PACK,
  untyped: 'State',
  untypedLine: 'Transition',
  elements: [
    { type: 'cs.StartState', label: 'Start state' },
    { type: 'cs.State', label: 'State' },
    { type: 'cs.AcceptState', label: 'Accept state' },
    { type: 'cs.RejectState', label: 'Reject state' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'cs.Transition', label: 'Transition' },
    { type: 'cs.EpsilonTransition', label: 'Epsilon transition' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'cs.State': [{ key: 'initial', label: 'Initial', kind: 'boolean' }, { key: 'accepting', label: 'Accepting', kind: 'boolean' }],
    'cs.Transition': [{ key: 'symbol', label: 'Symbol', kind: 'text' }],
  },
  layout: csAutoLayout,
  validate: csAutoValidate,
  rules: CS_AUTO_RULES,
  word: CSP_WORD_HOOK('State'),
  rows: CSP_ROWS_HOOK(['initial', 'accepting']),
  text: CSP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = CSP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CSP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: a finite automaton of ${CSP_PLURAL(I.ids.length, 'state')} and ${CSP_PLURAL(I.lines.length, 'transition')}.`,
      ...I.ids.map(id => { const n = I.N.get(id); return `${CSP_WORD('State', n)} ${CSP_NAME(n)}.`; })].join('\n');
  },
  motion: {
    archetype: 'state-transition',
    controls: ['trace'],
    enter: (svg, _geo, opts) => CSP_M_ENTER(svg, opts, 420),
    interact: CSP_M_NBR_INTERACT,
    simulate(svg, geo, arg) {
      if (!svg) return;
      const active = typeof arg === 'boolean' ? arg : Boolean(arg && arg.active);
      if (!active) { CSP_M_SIM_CLEAR(svg); return; }
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const acc = new Set(nodes.filter(n => n.accepting).map(n => n.id));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id');
        el.classList.toggle('um-wave', acc.has(id) || nodes[0]?.id === id);
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        el.classList.toggle('um-trace-hot', Boolean(e));
      });
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = CSP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { CSP_M_SCRUB_RESET(svg); return; }
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const k = Math.min(nodes.length - 1, Math.floor(u * Math.max(1, nodes.length)));
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        el.classList.toggle('um-wave', i === k);
        CSP_M_STY(el, 'opacity', i <= k ? '1' : '0.35');
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        const hit = Boolean(e && (e.from === nodes[k]?.id || e.to === nodes[k]?.id));
        el.classList.toggle('um-trace-hot', hit);
        CSP_M_STY(el, 'opacity', hit ? '1' : '0.3');
      });
    },
    story(model, viewId) {
      const V = CSP_VIEW(model, viewId), I = CSP_INDEX(model, V);
      if (!I.ids.length) return null;
      const steps = I.ids.slice(0, 6).map((id, i) => ({
        view: viewId, select: id, highlight: [id, ...I.lines.filter(e => e.from === id || e.to === id).map(e => e.id).slice(0, 3)],
        caption: `${i + 1}. State ${CSP_NAME(I.N.get(id))}.`, duration: 3000,
      }));
      return { id: `auto-${viewId}`, title: `${labelOr(V?.title, viewId)}: state acceptance`, steps };
    },
  },
  edits: CSP_MAKE_EDITS('cs.State', 'cs.Transition'),
});

/* ============================================================================
   2. cs.railroad — Railroad Syntax / EBNF Grammar Diagram
   ============================================================================ */
const CS_RR_RULES = {
  'railroad-empty': 'grammar diagram must contain at least one terminal or non-terminal token',
};

function csRailroadArcPath(pts, r = 9) {
  if (!Array.isArray(pts) || pts.length < 2) return '';
  let d = `M${r2(pts[0][0])} ${r2(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1];
    const v1x = x - px, v1y = y - py, l1 = Math.hypot(v1x, v1y);
    const v2x = nx - x, v2y = ny - y, l2 = Math.hypot(v2x, v2y);
    const rad = Math.min(r, l1 / 2, l2 / 2);
    const cross = v1x * v2y - v1y * v2x;
    if (rad < 1 || Math.abs(cross) < 1e-3) { d += `L${r2(x)} ${r2(y)}`; continue; }
    const ax = x - (v1x / l1) * rad, ay = y - (v1y / l1) * rad;
    const bx = x + (v2x / l2) * rad, by = y + (v2y / l2) * rad;
    const sweep = cross > 0 ? 1 : 0;
    d += `L${r2(ax)} ${r2(ay)}A${r2(rad)} ${r2(rad)} 0 0 ${sweep} ${r2(bx)} ${r2(by)}`;
  }
  const last = pts[pts.length - 1];
  return `${d}L${r2(last[0])} ${r2(last[1])}`;
}

function csRailroadLayout(model, view, { pos = {} } = {}) {
  const I = CSP_INDEX(model, view);
  const down = view?.direction === 'down';
  const padX = 48, padY = 54, gap = 42;
  let cursor = down ? padY : padX;
  const nodes = I.ids.map((id, idx) => {
    const n = I.N.get(id), p = CSP_P(n);
    const rrKind = n.type === 'cs.Start' ? 'start' : n.type === 'cs.End' ? 'end' : n.type === 'cs.NonTerminal' ? 'nonterminal' : 'terminal';
    const d = {
      id, label: CSP_NAME(n), type: n.type || 'cs.Terminal', k: 'file', kind: 'file', shape: 'cs-railroad-node', rrKind,
      tone: CSP_TONE(p.tone, rrKind === 'terminal' ? 0 : rrKind === 'nonterminal' ? 2 : 1),
      aria: `${CSP_WORD('Terminal', n)} ${CSP_NAME(n)}`,
    };
    const sz = SHAPE['cs-railroad-node'].size(d);
    const pin = safePin(pos[id], -200, 200);
    const lane = safeNum(p.lane, 0, -20, 20);
    const autoX = down ? padX + lane * 140 : cursor;
    const autoY = down ? cursor : padY + lane * 68;
    const x = Array.isArray(pin) ? padX + pin[0] * 120 : pin ? pin.x : autoX;
    const y = Array.isArray(pin) ? padY + pin[1] * 64 : pin ? pin.y : autoY;
    cursor += (down ? sz.h : sz.w) + gap;
    return { ...d, ...sz, x: r2(x), y: r2(y), col: down ? lane : idx, row: down ? idx : lane };
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const rawEdges = I.lines.length ? I.lines : nodes.slice(1).map((n, i) => ({ id: `rr-${i}`, type: 'cs.Sequence', from: nodes[i].id, to: n.id }));
  const edges = rawEdges.filter(e => byId[e.from] && byId[e.to]).map((e, i) => {
    const s = byId[e.from], t = byId[e.to];
    const isLoop = e.type === 'cs.Loop', isBranch = e.type === 'cs.Branch';
    const sx = down ? r2(s.x + s.w / 2) : r2(s.x + s.w);
    const sy = down ? r2(s.y + s.h) : r2(s.y + s.h / 2);
    const tx = down ? r2(t.x + t.w / 2) : r2(t.x);
    const ty = down ? r2(t.y) : r2(t.y + t.h / 2);
    let pts, fs = down ? 'B' : 'R', ts = down ? 'T' : 'L';
    if (isLoop) {
      if (down) {
        const dropX = r2(Math.max(s.x + s.w, t.x + t.w) + 22 + (i % 2) * 14);
        pts = [[r2(s.x + s.w), r2(s.y + s.h / 2)], [dropX, r2(s.y + s.h / 2)], [dropX, r2(t.y + t.h / 2)], [r2(t.x + t.w), r2(t.y + t.h / 2)]];
        fs = 'R'; ts = 'R';
      } else {
        const dropY = r2(Math.max(s.y + s.h, t.y + t.h) + 22 + (i % 2) * 14);
        pts = [[r2(s.x + s.w / 2), r2(s.y + s.h)], [r2(s.x + s.w / 2), dropY], [r2(t.x + t.w / 2), dropY], [r2(t.x + t.w / 2), r2(t.y + t.h)]];
        fs = 'B'; ts = 'B';
      }
    } else if (Math.abs(sy - ty) > 2 && !down) {
      const mx = r2((sx + tx) / 2);
      pts = [[sx, sy], [mx, sy], [mx, ty], [tx, ty]];
    } else if (Math.abs(sx - tx) > 2 && down) {
      const my = r2((sy + ty) / 2);
      pts = [[sx, sy], [sx, my], [tx, my], [tx, ty]];
    } else {
      pts = [[sx, sy], [tx, ty]];
    }
    const lblText = CSP_HAS(e.label) ? String(e.label).trim() : undefined;
    const lw = lblText ? Math.ceil(textW(lblText, 10) + 10) : 0;
    const midPt = pts.length >= 4 ? [r2((pts[1][0] + pts[2][0]) / 2), r2((pts[1][1] + pts[2][1]) / 2)] : [r2((sx + tx) / 2), r2((sy + ty) / 2)];
    const lbl = lblText ? { x: r2(midPt[0] - lw / 2), y: r2(midPt[1] - 8), w: lw, h: 16, text: lblText } : undefined;
    return {
      ...e, _id: e.id, s, t, p1: pts[0], p2: pts[pts.length - 1], fs, ts, pts,
      label: lblText, ...(lbl ? { lbl } : {}),
      end: { from: 'none', to: isLoop ? 'arrow' : 'none', dashed: isBranch },
      aria: CSP_EAria('Sequence', e, s.label, t.label),
    };
  });
  const bounds = CSP_BOUNDS_OF(nodes, [], 44);
  const snapped = CSP_SNAP_GEO({
    nodes, edges, groups: [], families: [], byId, bounds, map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      CSP_LEGEND('Terminal', 'literal grammar token', '<rect x="3" y="3" width="22" height="10" rx="5" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      CSP_LEGEND('Non-terminal', 'rule reference', '<rect x="3" y="3" width="22" height="10" rx="1" fill="var(--um-panel)" stroke="var(--um-violet)"/>'),
    ],
  }, CSP_GRID(model, view));
  snapped.rrTurns = snapped.edges.filter(e => e.pts && e.pts.length >= 3).map(e => csRailroadArcPath(e.pts, 9));
  return snapped;
}

function csRailroadDraw(g) {
  const turns = CSP_ARR(g.rrTurns);
  if (!turns.length) return { under: '', over: '' };
  const svg = turns.map(d => `<path d="${d}" fill="none" stroke="var(--um-muted)" stroke-width="1.4" stroke-opacity="0.45"/>`).join('');
  return { under: `<g class="cs-railroad-tracks">${svg}</g>`, over: '' };
}

function csRailroadValidate(model, view) {
  const out = [], I = CSP_INDEX(model, view);
  if (!I.ids.some(id => { const t = I.N.get(id)?.type; return t !== 'cs.Start' && t !== 'cs.End' && t !== 'uml.Comment'; })) {
    out.push({ level: 'warning', rule: 'railroad-empty', path: 'nodes', ids: [], message: 'railroad-empty: grammar diagram has no tokens' });
  }
  return out;
}

const CS_RAILROAD = registerDiagramType('cs.railroad', {
  title: 'railroad syntax diagram',
  pack: CS_PACK,
  untyped: 'Terminal',
  untypedLine: 'Sequence',
  elements: [
    { type: 'cs.Start', label: 'Start' },
    { type: 'cs.Terminal', label: 'Terminal' },
    { type: 'cs.NonTerminal', label: 'Non-terminal' },
    { type: 'cs.End', label: 'End' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'cs.Sequence', label: 'Sequence' },
    { type: 'cs.Branch', label: 'Branch' },
    { type: 'cs.Loop', label: 'Loop' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: { 'cs.Terminal': [{ key: 'lane', label: 'Track lane', kind: 'number' }] },
  layout: { run: csRailroadLayout, rank: false },
  draw: csRailroadDraw,
  validate: csRailroadValidate,
  rules: CS_RR_RULES,
  word: CSP_WORD_HOOK('Terminal'),
  rows: CSP_ROWS_HOOK(['lane']),
  text: CSP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = CSP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CSP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: an EBNF railroad grammar of ${CSP_PLURAL(I.ids.length, 'element')}.`,
      ...I.ids.map(id => `${CSP_WORD('Terminal', I.N.get(id))} ${CSP_NAME(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    controls: ['trace'],
    enter: (svg, _geo, opts) => CSP_M_ENTER(svg, opts, 400),
    interact: CSP_M_NBR_INTERACT,
    simulate(svg, _geo, arg) {
      if (!svg) return;
      const active = typeof arg === 'boolean' ? arg : Boolean(arg && arg.active);
      if (!active) { CSP_M_SIM_CLEAR(svg); return; }
      svg.querySelectorAll('.node[data-id]').forEach(el => el.classList.add('um-wave'));
      svg.querySelectorAll('.edge-g').forEach(el => el.classList.add('um-trace-hot'));
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = CSP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { CSP_M_SCRUB_RESET(svg); return; }
      const nodes = (geo && geo.nodes) || [];
      const k = Math.min(nodes.length - 1, Math.floor(u * Math.max(1, nodes.length)));
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        el.classList.toggle('um-wave', i === k);
        CSP_M_STY(el, 'opacity', i <= k ? '1' : '0.3');
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        el.classList.toggle('um-trace-hot', i === Math.max(0, k - 1));
      });
    },
    story(model, viewId) {
      const V = CSP_VIEW(model, viewId), I = CSP_INDEX(model, V);
      if (!I.ids.length) return null;
      return {
        id: `rr-${viewId}`, title: `${labelOr(V?.title, viewId)}: parse path`,
        steps: I.ids.slice(0, 6).map((id, i) => ({ view: viewId, select: id, highlight: [id], caption: `${i + 1}. Parse token ${CSP_NAME(I.N.get(id))}.`, duration: 2800 })),
      };
    },
  },
  edits: CSP_MAKE_EDITS('cs.Terminal', 'cs.Sequence'),
});

/* ============================================================================
   3. cs.memory — Memory Layout (Stack, Heap & Struct Alignment)
   ============================================================================ */
const CS_MEM_RULES = {
  'memory-size': 'memory field size must be a positive byte count',
  'memory-overlap': 'explicit byte offsets within the same region must not overlap',
};

function csMemoryLayout(model, view, { pos = {} } = {}) {
  const I = CSP_INDEX(model, view);
  const down = view?.direction === 'down';
  const regions = new Set(I.ids.filter(id => I.N.get(id).type === 'cs.Region' || I.N.get(id).type === 'cs.Frame'));
  const kidsOf = new Map([...regions].map(r => [r, []]));
  const items = [];
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if (regions.has(id)) return;
    const pId = n.parent && regions.has(n.parent) ? n.parent : null;
    if (pId) kidsOf.get(pId).push(id);
    items.push(id);
  });
  const regionList = [...regions];
  const slotPitch = 40, regGap = 168, padX = 96, padY = 56, cellW = 196;
  const nodes = [];
  const placed = new Set();
  const placeItem = (id, colIdx, rowIdx, byteOff, idx) => {
    const n = I.N.get(id), p = CSP_P(n);
    const sizeBytes = Math.max(1, Math.round(CSP_NUM(p.size, 4)));
    const isPad = n.type === 'cs.Padding';
    const isPtr = n.type === 'cs.HeapBlock' || p.pointer === true || I.lines.some(e => e.from === id);
    const addr = CSP_HAS(p.address) ? String(p.address) : `0x${byteOff.toString(16).padStart(2, '0')}`;
    const pin = pos[id];
    const autoX = down ? padX + rowIdx * (cellW + 44) : padX + colIdx * (cellW + regGap);
    const autoY = down ? padY + colIdx * 180 : padY + rowIdx * slotPitch;
    const x = Array.isArray(pin) ? padX + pin[0] * 220 : autoX;
    const y = Array.isArray(pin) ? padY + pin[1] * slotPitch : autoY;
    const h = Math.min(54, Math.max(32, 24 + Math.min(4, Math.ceil(sizeBytes / 4)) * 4));
    nodes.push({
      id, label: CSP_NAME(n), type: n.type || 'cs.Field', k: 'file', kind: 'file', shape: 'cs-mem-cell',
      sizeBytes, addr, padding: isPad, isPtr, w: cellW, h, x: r2(x), y: r2(y),
      col: colIdx, row: rowIdx, tone: isPad ? 'var(--um-slate)' : CSP_TONE(p.tone, colIdx + (idx % 3)),
      aria: `${CSP_WORD('Field', n)} ${CSP_NAME(n)} at ${addr}, ${sizeBytes} bytes`,
    });
    placed.add(id);
    return byteOff + sizeBytes;
  };
  const families = [];
  regionList.forEach((rid, ci) => {
    const r = I.N.get(rid), kids = kidsOf.get(rid) || [];
    let byteOff = CSP_NUM(CSP_P(r).baseAddress, ci * 0x100);
    const startIdx = nodes.length;
    kids.forEach((kid, ri) => { byteOff = placeItem(kid, ci, ri, byteOff, ri); });
    const regNodes = nodes.slice(startIdx);
    if (regNodes.length) {
      const bx0 = minOf(regNodes.map(x => x.x), 64) - 64;
      const by0 = minOf(regNodes.map(x => x.y), 30) - 30;
      const bx1 = maxOf(regNodes.map(x => x.x + x.w), 200) + 16;
      const by1 = maxOf(regNodes.map(x => x.y + x.h), 120) + 16;
      families.push({ id: rid, label: CSP_NAME(r), title: CSP_NAME(r), nodeIds: kids, x: r2(bx0), y: r2(by0), w: r2(bx1 - bx0), h: r2(by1 - by0), aria: `${CSP_WORD('Region', r)} ${CSP_NAME(r)}` });
    }
  });
  let freeOff = 0;
  items.filter(id => !placed.has(id)).forEach((id, ri) => {
    freeOff = placeItem(id, regionList.length, ri, freeOff, ri);
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map((e, i) => {
    const s = byId[e.from], t = byId[e.to];
    const goRight = s.x + s.w <= t.x;
    const sx = goRight ? r2(s.x + s.w) : r2(s.x), sy = r2(s.y + s.h / 2);
    const tx = goRight ? r2(t.x) : r2(t.x + t.w), ty = goRight ? r2(t.y + Math.max(22, t.h - 10)) : r2(t.y + t.h / 2);
    const mx = r2((sx + tx) / 2 + (i % 2 ? 12 : -12));
    const pts = Math.abs(sy - ty) < 1 ? [[sx, sy], [tx, ty]] : [[sx, sy], [mx, sy], [mx, ty], [tx, ty]];
    const lblText = CSP_HAS(e.label) ? String(e.label).trim() : undefined;
    const lw = lblText ? Math.ceil(textW(lblText, 10) + 10) : 0;
    const midPt = pts.length >= 4 ? [r2(pts[1][0]), r2((pts[1][1] + pts[2][1]) / 2)] : [r2((sx + tx) / 2), r2((sy + ty) / 2)];
    const lbl = lblText ? { x: r2(midPt[0] - lw / 2), y: r2(midPt[1] - 8), w: lw, h: 16, text: lblText } : undefined;
    return {
      ...e, _id: e.id, s, t, p1: pts[0], p2: pts[pts.length - 1], fs: goRight ? 'R' : 'L', ts: goRight ? 'L' : 'R', pts,
      label: lblText, ...(lbl ? { lbl } : {}),
      end: { from: 'none', to: 'arrow' },
      aria: CSP_EAria('Pointer', e, s.label, t.label),
    };
  });
  const bounds = CSP_BOUNDS_OF(nodes, families, 28);
  return CSP_SNAP_GEO({
    nodes, edges, groups: [], families, byId, bounds, map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      CSP_LEGEND('Field', 'aligned memory slot', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      CSP_LEGEND('Padding', 'alignment slack bytes', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-panel)" stroke="var(--um-slate)" stroke-dasharray="2 2"/>'),
    ],
  }, CSP_GRID(model, view));
}

function csMemoryDraw() {
  return {
    under: '<defs><pattern id="cs-mem-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="var(--um-muted)" stroke-width="1.3" opacity="0.45"/></pattern></defs>',
    over: '',
  };
}

function csMemoryValidate(model, view) {
  const out = [], I = CSP_INDEX(model, view);
  const byParent = new Map();
  I.ids.forEach(id => {
    const n = I.N.get(id), p = CSP_P(n), at = I.path.get(id) || 'node';
    if (p.size != null && (!Number.isFinite(p.size) || p.size <= 0)) {
      out.push({ level: 'error', rule: 'memory-size', path: `${at}.props.size`, ids: [id], message: `memory-size: ${CSP_NAME(n)} size must be positive` });
    }
    if (typeof p.offset === 'number' && Number.isFinite(p.offset) && typeof p.size === 'number' && p.size > 0) {
      const k = n.parent || '_root';
      const used = byParent.get(k) || [];
      const a = p.offset, b = p.offset + p.size;
      const hit = used.find(u => a < u.b && u.a < b);
      if (hit) out.push({ level: 'error', rule: 'memory-overlap', path: `${at}.props.offset`, ids: [id, hit.id], message: `memory-overlap: ${CSP_NAME(n)} overlaps ${CSP_NAME(I.N.get(hit.id))}` });
      used.push({ id, a, b });
      byParent.set(k, used);
    }
  });
  return out;
}

const CS_MEMORY = registerDiagramType('cs.memory', {
  title: 'memory layout & alignment',
  pack: CS_PACK,
  untyped: 'Field',
  untypedLine: 'Pointer',
  elements: [
    { type: 'cs.Region', label: 'Memory region' },
    { type: 'cs.Frame', label: 'Stack frame' },
    { type: 'cs.Field', label: 'Field' },
    { type: 'cs.Padding', label: 'Padding' },
    { type: 'cs.HeapBlock', label: 'Heap block' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'cs.Pointer', label: 'Pointer' },
    { type: 'cs.References', label: 'References' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'cs.Field': [{ key: 'size', label: 'Size (bytes)', kind: 'number' }, { key: 'address', label: 'Hex address', kind: 'text' }],
  },
  layout: { run: csMemoryLayout, rank: false },
  draw: csMemoryDraw,
  validate: csMemoryValidate,
  rules: CS_MEM_RULES,
  word: CSP_WORD_HOOK('Field'),
  rows: CSP_ROWS_HOOK(['address', 'size']),
  text: CSP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = CSP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CSP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: a memory layout of ${CSP_PLURAL(I.ids.length, 'block')} and ${CSP_PLURAL(I.lines.length, 'pointer')}.`,
      ...I.ids.map(id => `${CSP_WORD('Field', I.N.get(id))} ${CSP_NAME(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter: (svg, _geo, opts) => CSP_M_ENTER(svg, opts, 420),
    interact: CSP_M_NBR_INTERACT,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = CSP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { CSP_M_SCRUB_RESET(svg); return; }
      const nodes = [...svg.querySelectorAll('.node[data-id]')];
      const k = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, i) => CSP_M_STY(el, 'opacity', i < k ? '1' : '0.28'));
      svg.querySelectorAll('.edge-g').forEach(el => el.classList.toggle('um-trace-hot', u > 0.35));
    },
    story(model, viewId) {
      const V = CSP_VIEW(model, viewId), I = CSP_INDEX(model, V);
      if (!I.ids.length) return null;
      return {
        id: `mem-${viewId}`, title: `${labelOr(V?.title, viewId)}: stack & heap`,
        steps: I.ids.filter(id => I.N.get(id)?.type !== 'cs.Region').slice(0, 6).map((id, i) => ({
          view: viewId, select: id, highlight: [id], caption: `${i + 1}. Slot ${CSP_NAME(I.N.get(id))}.`, duration: 2800,
        })),
      };
    },
  },
  edits: CSP_MAKE_EDITS('cs.Field', 'cs.Pointer'),
});

/* ============================================================================
   4. cs.data-struct — Data Structures (Linked List / B-Tree / Trie / Heap)
   ============================================================================ */
const CS_DS_RULES = {
  'ds-btree-sorted': 'B-tree node keys must be sorted in ascending order',
};

function csDataStructLayout({ model, view, pos, memo }) {
  const I = CSP_INDEX(model, view);
  const P = id => (CSP_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids.map((id, i) => {
    const n = I.N.get(id), p = CSP_P(n);
    const dsKind = n.type === 'cs.BTreeNode' ? 'btree' : n.type === 'cs.TrieNode' ? 'trie' : n.type === 'cs.NullPtr' ? 'null' : 'list';
    const d = {
      id, label: CSP_NAME(n), type: n.type || 'cs.ListNode', k: 'file', kind: 'file', shape: 'cs-ds-node', dsKind,
      keys: CSP_ARR(p.keys), nextNull: p.nextNull === true, terminal: p.terminal === true, heapIdx: p.index,
      tone: CSP_TONE(p.tone, i), col: P(id)[0], row: P(id)[1],
      aria: `${CSP_WORD('ListNode', n)} ${CSP_NAME(n)}`,
    };
    return { ...d, ...SHAPE['cs-ds-node'].size(d) };
  });
  const edges = I.lines.map(e => ({
    id: e.id, _id: e.id, type: e.type || 'cs.Pointer', from: e.from, to: e.to,
    label: CSP_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'arrow' },
    aria: CSP_EAria('Pointer', e, CSP_NAME(I.N.get(e.from) || { id: e.from }), CSP_NAME(I.N.get(e.to) || { id: e.to })),
  }));
  const g = layoutTyped({
    nodes, edges, direction: view.direction === 'down' ? 'down' : 'right',
    gap: 64, rgap: 56, labelGaps: true, repair: false, reroute: false,
  }, memo);
  return CSP_SNAP_GEO({
    ...g, groups: [], order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      CSP_LEGEND('Cell / Node', 'partitioned value & pointer', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><line x1="17" y1="3" x2="17" y2="13" stroke="var(--um-cyan)"/>'),
    ],
  }, CSP_GRID(model, view));
}

function csDataStructValidate(model, view) {
  const out = [], I = CSP_INDEX(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = CSP_P(n);
    if (n.type === 'cs.BTreeNode' && Array.isArray(p.keys)) {
      for (let i = 1; i < p.keys.length; i++) {
        if (Number(p.keys[i]) < Number(p.keys[i - 1])) {
          out.push({ level: 'error', rule: 'ds-btree-sorted', path: `${I.path.get(id) || 'node'}.props.keys`, ids: [id], message: `ds-btree-sorted: ${CSP_NAME(n)} keys are not ascending` });
          break;
        }
      }
    }
  });
  return out;
}

const CS_DATA_STRUCT = registerDiagramType('cs.data-struct', {
  title: 'data structure nodes',
  pack: CS_PACK,
  untyped: 'ListNode',
  untypedLine: 'Pointer',
  elements: [
    { type: 'cs.ListNode', label: 'List node' },
    { type: 'cs.BTreeNode', label: 'B-tree node' },
    { type: 'cs.TrieNode', label: 'Trie node' },
    { type: 'cs.NullPtr', label: 'Null pointer' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'cs.Pointer', label: 'Pointer' },
    { type: 'cs.Child', label: 'Child' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'cs.ListNode': [{ key: 'nextNull', label: 'Null next', kind: 'boolean' }],
    'cs.BTreeNode': [{ key: 'keys', label: 'Sorted keys', kind: 'list' }],
  },
  layout: csDataStructLayout,
  validate: csDataStructValidate,
  rules: CS_DS_RULES,
  word: CSP_WORD_HOOK('ListNode'),
  rows: CSP_ROWS_HOOK(['keys', 'index']),
  text: CSP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = CSP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CSP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: a data structure diagram of ${CSP_PLURAL(I.ids.length, 'node')} and ${CSP_PLURAL(I.lines.length, 'pointer')}.`,
      ...I.ids.map(id => `${CSP_WORD('ListNode', I.N.get(id))} ${CSP_NAME(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter: (svg, _geo, opts) => CSP_M_ENTER(svg, opts, 420),
    interact: CSP_M_NBR_INTERACT,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = CSP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { CSP_M_SCRUB_RESET(svg); return; }
      const nodes = [...svg.querySelectorAll('.node[data-id]')];
      const k = Math.min(nodes.length - 1, Math.floor(u * Math.max(1, nodes.length)));
      nodes.forEach((el, i) => {
        el.classList.toggle('um-wave', i === k);
        CSP_M_STY(el, 'opacity', i <= k ? '1' : '0.32');
      });
    },
    story(model, viewId) {
      const V = CSP_VIEW(model, viewId), I = CSP_INDEX(model, V);
      if (!I.ids.length) return null;
      return {
        id: `ds-${viewId}`, title: `${labelOr(V?.title, viewId)}: node traversal`,
        steps: I.ids.slice(0, 6).map((id, i) => ({ view: viewId, select: id, highlight: [id], caption: `${i + 1}. Visit ${CSP_NAME(I.N.get(id))}.`, duration: 2800 })),
      };
    },
  },
  edits: CSP_MAKE_EDITS('cs.ListNode', 'cs.Pointer'),
});

/* ============================================================================
   5. cs.ast — Abstract Syntax Tree (Balanced Reingold-Tilford Tree Layout)
   ============================================================================ */
const CS_AST_RULES = {
  'ast-cycle': 'abstract syntax tree must be acyclic',
};

function csAstLayout(model, view, { pos = {} } = {}) {
  const I = CSP_INDEX(model, view);
  const rightDir = view?.direction === 'right';
  const children = new Map(I.ids.map(id => [id, []]));
  const hasParent = new Set();
  I.lines.forEach(e => {
    if (children.has(e.from) && children.has(e.to) && e.from !== e.to && !hasParent.has(e.to)) {
      children.get(e.from).push(e.to);
      hasParent.add(e.to);
    }
  });
  const roots = I.ids.filter(id => !hasParent.has(id));
  if (!roots.length && I.ids.length) roots.push(I.ids[0]);
  const nodeMeta = new Map();
  I.ids.forEach((id, i) => {
    const n = I.N.get(id), p = CSP_P(n);
    const astKind = n.type === 'cs.Operator' ? 'op' : (n.type === 'cs.Identifier' || n.type === 'cs.Literal') ? 'leaf' : 'stmt';
    const d = {
      id, label: CSP_NAME(n), type: n.type || 'cs.Expression', k: 'file', kind: 'file', shape: 'cs-ast-node', astKind,
      span: CSP_HAS(p.span) ? String(p.span) : undefined,
      tone: CSP_TONE(p.tone, astKind === 'op' ? 2 : astKind === 'leaf' ? 1 : i),
      aria: `${CSP_WORD('AstNode', n)} ${CSP_NAME(n)}`,
    };
    nodeMeta.set(id, { ...d, ...SHAPE['cs-ast-node'].size(d) });
  });
  const hGap = 28, vGap = 62, padX = 36, padY = 36;
  const subW = new Map(), seen = new Set();
  const measureSub = id => {
    if (seen.has(id)) return nodeMeta.get(id).w;
    seen.add(id);
    const kids = children.get(id) || [], nm = nodeMeta.get(id);
    const own = rightDir ? nm.h : nm.w;
    if (!kids.length) { subW.set(id, own); return own; }
    const sum = kids.reduce((a, k) => a + measureSub(k), 0) + hGap * (kids.length - 1);
    const w = Math.max(own, sum);
    subW.set(id, w);
    return w;
  };
  roots.forEach(r => measureSub(r));
  const placed = new Set(), nodes = [];
  const placeSub = (id, startCross, depth) => {
    if (placed.has(id)) return;
    placed.add(id);
    const nm = nodeMeta.get(id), sw = subW.get(id) || (rightDir ? nm.h : nm.w);
    const pin = pos[id];
    const autoX = rightDir ? padX + depth * 144 : startCross + (sw - nm.w) / 2;
    const autoY = rightDir ? startCross + (sw - nm.h) / 2 : padY + depth * (46 + vGap);
    const x = Array.isArray(pin) ? padX + pin[0] * 120 : autoX;
    const y = Array.isArray(pin) ? padY + pin[1] * 84 : autoY;
    nodes.push({ ...nm, x: r2(x), y: r2(y), col: rightDir ? depth : nodes.length, row: rightDir ? nodes.length : depth });
    let cur = startCross;
    (children.get(id) || []).forEach(kid => {
      const kw = subW.get(kid) || 80;
      placeSub(kid, cur, depth + 1);
      cur += kw + hGap;
    });
  };
  let curRoot = rightDir ? padY : padX;
  roots.forEach(r => {
    const rw = subW.get(r) || 100;
    placeSub(r, curRoot, 0);
    curRoot += rw + hGap * 1.4;
  });
  I.ids.filter(id => !placed.has(id)).forEach(id => placeSub(id, curRoot, 0));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const sibs = (children.get(e.from) || []).filter(k => byId[k]);
    const si = Math.max(0, sibs.indexOf(e.to));
    const spread = sibs.length > 1 ? (si - (sibs.length - 1) / 2) * 14 : 0;
    const sx = rightDir ? r2(s.x + s.w) : r2(s.x + s.w / 2 + spread);
    const sy = rightDir ? r2(s.y + s.h / 2 + spread) : r2(s.y + s.h);
    const tx = rightDir ? r2(t.x) : r2(t.x + t.w / 2), ty = rightDir ? r2(t.y + t.h / 2) : r2(t.y);
    const midOff = sibs.length > 1 ? (si - (sibs.length - 1) / 2) * 8 : 0;
    const pts = rightDir
      ? [[sx, sy], [r2((sx + tx) / 2 + midOff), sy], [r2((sx + tx) / 2 + midOff), ty], [tx, ty]]
      : [[sx, sy], [sx, r2((sy + ty) / 2 + midOff)], [tx, r2((sy + ty) / 2 + midOff)], [tx, ty]];
    const lblText = CSP_HAS(e.label) ? String(e.label).trim() : undefined;
    const lw = lblText ? Math.ceil(textW(lblText, 10) + 10) : 0;
    const lbl = lblText ? { x: r2((pts[1][0] + pts[2][0]) / 2 - lw / 2), y: r2((pts[1][1] + pts[2][1]) / 2 - 8), w: lw, h: 16, text: lblText } : undefined;
    return {
      ...e, _id: e.id, s, t, p1: pts[0], p2: pts[pts.length - 1], fs: rightDir ? 'R' : 'B', ts: rightDir ? 'L' : 'T', pts,
      label: lblText, ...(lbl ? { lbl } : {}),
      end: { from: 'none', to: 'arrow' },
      aria: CSP_EAria('Child', e, s.label, t.label),
    };
  });
  const bounds = CSP_BOUNDS_OF(nodes, [], 28);
  return CSP_SNAP_GEO({
    nodes, edges, groups: [], families: [], byId, bounds, map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      CSP_LEGEND('Operator', 'AST operator circle', '<circle cx="14" cy="8" r="6" fill="var(--um-violet-f)" stroke="var(--um-violet)"/>'),
      CSP_LEGEND('Leaf', 'identifier or literal', '<rect x="3" y="3" width="22" height="10" rx="5" fill="var(--um-green-f)" stroke="var(--um-green)"/>'),
    ],
  }, CSP_GRID(model, view));
}

function csAstValidate(model, view) {
  const out = [], I = CSP_INDEX(model, view);
  const adj = new Map(I.ids.map(id => [id, []]));
  I.lines.forEach(e => { if (adj.has(e.from) && adj.has(e.to)) adj.get(e.from).push(e); });
  const st = new Map();
  for (const id of I.ids) {
    if (st.has(id)) continue;
    const stack = [[id, 0]];
    st.set(id, 1);
    while (stack.length) {
      const top = stack[stack.length - 1], list = adj.get(top[0]) || [];
      if (top[1] >= list.length) { st.set(top[0], 2); stack.pop(); continue; }
      const e = list[top[1]++];
      if (st.get(e.to) === 1) out.push({ level: 'error', rule: 'ast-cycle', path: I.path.get(e.id) || 'edge', ids: [e.id], message: `ast-cycle: cycle at ${e.to}` });
      else if (!st.has(e.to)) { st.set(e.to, 1); stack.push([e.to, 0]); }
    }
  }
  return out;
}

const CS_AST = registerDiagramType('cs.ast', {
  title: 'abstract syntax tree',
  pack: CS_PACK,
  untyped: 'AstNode',
  untypedLine: 'Child',
  elements: [
    { type: 'cs.Statement', label: 'Statement' },
    { type: 'cs.Expression', label: 'Expression' },
    { type: 'cs.Operator', label: 'Operator' },
    { type: 'cs.Identifier', label: 'Identifier' },
    { type: 'cs.Literal', label: 'Literal' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'cs.Child', label: 'Child' },
    { type: 'cs.Left', label: 'Left operand' },
    { type: 'cs.Right', label: 'Right operand' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'cs.Operator': [{ key: 'span', label: 'Source span', kind: 'text' }],
    'cs.Identifier': [{ key: 'span', label: 'Source span', kind: 'text' }],
  },
  layout: { run: csAstLayout, rank: false, pins: false }, // pins: false: a node's place is its depth and its order among its parent's children; a pin drew it off both (a drag is put back)
  validate: csAstValidate,
  rules: CS_AST_RULES,
  word: CSP_WORD_HOOK('AstNode'),
  rows: CSP_ROWS_HOOK(['span']),
  text: CSP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = CSP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CSP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: an abstract syntax tree of ${CSP_PLURAL(I.ids.length, 'node')} and ${CSP_PLURAL(I.lines.length, 'edge')}.`,
      ...I.ids.map(id => `${CSP_WORD('AstNode', I.N.get(id))} ${CSP_NAME(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter: (svg, _geo, opts) => CSP_M_ENTER(svg, opts, 420),
    interact: CSP_M_NBR_INTERACT,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = CSP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { CSP_M_SCRUB_RESET(svg); return; }
      const nodes = [...svg.querySelectorAll('.node[data-id]')];
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, i) => {
        el.classList.toggle('um-wave', i === cut - 1);
        CSP_M_STY(el, 'opacity', i < cut ? '1' : '0.26');
      });
    },
    story(model, viewId) {
      const V = CSP_VIEW(model, viewId), I = CSP_INDEX(model, V);
      if (!I.ids.length) return null;
      return {
        id: `ast-${viewId}`, title: `${labelOr(V?.title, viewId)}: AST evaluation`,
        steps: I.ids.slice(0, 6).map((id, i) => ({ view: viewId, select: id, highlight: [id], caption: `${i + 1}. Node ${CSP_NAME(I.N.get(id))}.`, duration: 2800 })),
      };
    },
  },
  edits: CSP_MAKE_EDITS('cs.Operator', 'cs.Child'),
});

/* ============================================================================
   6. cs.kmap — Karnaugh Map (2/3/4-Var Truth Table)
   ============================================================================ */
const CS_KMAP_RULES = {
  'kmap-value': 'K-map cell value must be 0, 1, or X',
};
const CS_GRAY = ['00', '01', '11', '10'];

function csKmapLayout(model, view, { pos = {} } = {}) {
  const I = CSP_INDEX(model, view);
  const down = view?.direction === 'down';
  const cellNodes = [], impNodes = [];
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if (n.type === 'cs.Implicant') impNodes.push(id);
    else cellNodes.push(id);
  });
  const maxRow = Math.max(1, maxOf(cellNodes.map(id => safeNum(CSP_P(I.N.get(id)).row, 0, 0, 15)), 1));
  const maxCol = Math.max(1, maxOf(cellNodes.map(id => safeNum(CSP_P(I.N.get(id)).col, 0, 0, 15)), 1));
  const rows = (maxRow >= 2 || cellNodes.length > 8) ? 4 : 2;
  const cols = (maxCol >= 2 || cellNodes.length > 4) ? 4 : 2;
  const cw = 54, ch = 46, gap = 4, padX = 76, padY = 64;
  const nodes = [];
  const cellMap = new Map();
  cellNodes.forEach((id, idx) => {
    const n = I.N.get(id), p = CSP_P(n);
    const r = Math.max(0, Math.min(3, Math.round(CSP_NUM(p.row, Math.floor(idx / cols)))));
    const c = Math.max(0, Math.min(3, Math.round(CSP_NUM(p.col, idx % cols))));
    const pin = pos[id];
    const x = Array.isArray(pin) ? padX + pin[0] * (cw + gap) : padX + (down ? r : c) * (cw + gap);
    const y = Array.isArray(pin) ? padY + pin[1] * (ch + gap) : padY + (down ? c : r) * (ch + gap);
    const val = p.value != null ? String(p.value) : CSP_NAME(n);
    const d = {
      id, label: CSP_NAME(n), val, minterm: p.minterm, type: n.type || 'cs.Cell', k: 'file', kind: 'file',
      shape: 'cs-kmap-cell', w: cw, h: ch, x: r2(x), y: r2(y), col: c, row: r,
      tone: CSP_TONE(p.tone, val === '1' ? 0 : 3),
      aria: `${CSP_WORD('Cell', n)} ${CSP_NAME(n)} (${val})`,
    };
    nodes.push(d);
    cellMap.set(id, d);
    cellMap.set(`${r},${c}`, d);
  });
  const gridRight = padX + (down ? rows : cols) * (cw + gap);
  const gridBot = padY + (down ? cols : rows) * (ch + gap);
  const loops = [];
  impNodes.forEach((id, idx) => {
    const n = I.N.get(id), p = CSP_P(n), tone = CSP_TONE(p.tone, idx + 1);
    const d0 = { id, label: CSP_NAME(n), type: 'cs.Implicant', k: 'file', kind: 'file', shape: 'cs-kmap-cell', isImplicant: true, tone, aria: `${CSP_WORD('Implicant', n)} ${CSP_NAME(n)}` };
    const sz = SHAPE['cs-kmap-cell'].size(d0);
    const pin = pos[id];
    const x = Array.isArray(pin) ? padX + pin[0] * 120 : down ? padX + idx * (sz.w + 10) : gridRight + 28;
    const y = Array.isArray(pin) ? padY + pin[1] * 42 : down ? gridBot + 24 : padY + idx * 42;
    nodes.push({ ...d0, ...sz, x: r2(x), y: r2(y), col: down ? idx : cols + 1, row: down ? rows + 1 : idx });
    const cov = CSP_ARR(p.cells).map(ref => (Array.isArray(ref) ? cellMap.get(`${ref[0]},${ref[1]}`) : cellMap.get(String(ref)))).filter(Boolean);
    if (cov.length) {
      const lx0 = minOf(cov.map(z => z.x), 0) + 3 + (idx % 2) * 2;
      const ly0 = minOf(cov.map(z => z.y), 0) + 3 + (idx % 2) * 2;
      const lx1 = maxOf(cov.map(z => z.x + z.w), 40) - 3 - (idx % 2) * 2;
      const ly1 = maxOf(cov.map(z => z.y + z.h), 40) - 3 - (idx % 2) * 2;
      loops.push({ x: r2(lx0), y: r2(ly0), w: r2(lx1 - lx0), h: r2(ly1 - ly0), tone });
    }
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const pts = [[r2(s.x), r2(s.y + s.h / 2)], [r2(t.x + t.w), r2(t.y + t.h / 2)]];
    return { ...e, _id: e.id, s, t, p1: pts[0], p2: pts[1], fs: 'L', ts: 'R', pts, end: { from: 'none', to: 'arrow', dashed: true }, aria: CSP_EAria('Implicant', e, s.label, t.label) };
  });
  const bounds = CSP_BOUNDS_OF(nodes, [], 34);
  const vars = CSP_ARR(CSP_P(view).vars).length ? CSP_ARR(CSP_P(view).vars) : ['A', 'B', 'C', 'D'];
  return CSP_SNAP_GEO({
    nodes, edges, groups: [], families: [], byId, bounds, map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      CSP_LEGEND('Cell (1)', 'minterm covered', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      CSP_LEGEND('Implicant', 'prime implicant group', '<rect x="3" y="3" width="22" height="10" rx="5" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-dasharray="3 2"/>'),
    ],
    kmap: { rows: down ? cols : rows, cols: down ? rows : cols, cw, ch, gap, padX, padY, vars, loops },
  }, CSP_GRID(model, view));
}

function csKmapDraw(g) {
  const km = g.kmap;
  if (!km) return { under: '', over: '' };
  const colHdr = Array.from({ length: km.cols }, (_, c) => {
    const code = km.cols === 2 ? String(c) : CS_GRAY[c];
    return `<text x="${r2(km.padX + c * (km.cw + km.gap) + km.cw / 2)}" y="${r2(km.padY - 12)}" text-anchor="middle" fill="var(--um-muted)" style="font:700 10.5px var(--um-mono, monospace)">${code}</text>`;
  }).join('');
  const rowHdr = Array.from({ length: km.rows }, (_, r) => {
    const code = km.rows === 2 ? String(r) : CS_GRAY[r];
    return `<text x="${r2(km.padX - 12)}" y="${r2(km.padY + r * (km.ch + km.gap) + km.ch / 2 + 4)}" text-anchor="end" fill="var(--um-muted)" style="font:700 10.5px var(--um-mono, monospace)">${code}</text>`;
  }).join('');
  const diag = `<line x1="${r2(km.padX - 36)}" y1="${r2(km.padY - 28)}" x2="${r2(km.padX - 2)}" y2="${r2(km.padY - 2)}" stroke="var(--um-border-2)" stroke-width="1.2"/>`
    + `<text x="${r2(km.padX - 10)}" y="${r2(km.padY - 22)}" text-anchor="end" fill="var(--um-text)" style="font:700 9.5px var(--um-mono, monospace)">${esc(km.vars.slice(2, 4).join('') || 'CD')}</text>`
    + `<text x="${r2(km.padX - 34)}" y="${r2(km.padY - 6)}" fill="var(--um-text)" style="font:700 9.5px var(--um-mono, monospace)">${esc(km.vars.slice(0, 2).join('') || 'AB')}</text>`;
  const loops = km.loops.map(l =>
    `<rect x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" rx="12" fill="color-mix(in srgb, ${l.tone} 8%, transparent)" stroke="${l.tone}" stroke-width="2" stroke-dasharray="5 3"/>`
  ).join('');
  return { under: `<g class="kmap-axes">${diag}${colHdr}${rowHdr}</g>`, over: `<g class="kmap-loops">${loops}</g>` };
}

function csKmapValidate(model, view) {
  const out = [], I = CSP_INDEX(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = CSP_P(n);
    if (n.type !== 'cs.Implicant' && p.value != null && !/^[01xX]$/.test(String(p.value))) {
      out.push({ level: 'error', rule: 'kmap-value', path: `${I.path.get(id) || 'node'}.props.value`, ids: [id], message: `kmap-value: invalid cell value ${jsonText(p.value)}` });
    }
  });
  return out;
}

const CS_KMAP = registerDiagramType('cs.kmap', {
  title: 'Karnaugh map (K-map)',
  pack: CS_PACK,
  untyped: 'Cell',
  untypedLine: 'Implicant',
  elements: [
    { type: 'cs.Cell', label: 'Truth cell' },
    { type: 'cs.Implicant', label: 'Prime implicant' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'cs.Covers', label: 'Covers' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'cs.Cell': [{ key: 'value', label: 'Value (0/1/X)', kind: 'text' }, { key: 'row', label: 'Row', kind: 'number' }, { key: 'col', label: 'Column', kind: 'number' }],
  },
  layout: { run: csKmapLayout, rank: false },
  draw: csKmapDraw,
  validate: csKmapValidate,
  rules: CS_KMAP_RULES,
  word: CSP_WORD_HOOK('Cell'),
  rows: CSP_ROWS_HOOK(['value', 'minterm']),
  text: CSP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = CSP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CSP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: a Karnaugh map of ${CSP_PLURAL(I.ids.length, 'entry')}.`,
      ...I.ids.map(id => `${CSP_WORD('Cell', I.N.get(id))} ${CSP_NAME(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter: (svg, _geo, opts) => CSP_M_ENTER(svg, opts, 380),
    interact: CSP_M_NBR_INTERACT,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = CSP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { CSP_M_SCRUB_RESET(svg); return; }
      const nodes = [...svg.querySelectorAll('.node[data-id]')];
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, i) => CSP_M_STY(el, 'opacity', i < cut ? '1' : '0.32'));
      svg.querySelectorAll('.kmap-loops rect').forEach((r, i) => {
        CSP_M_STY(r, 'opacity', u > (i + 1) / (svg.querySelectorAll('.kmap-loops rect').length + 1) ? '1' : '0.2');
      });
    },
    story(model, viewId) {
      const V = CSP_VIEW(model, viewId), I = CSP_INDEX(model, V);
      const imps = I.ids.filter(id => I.N.get(id)?.type === 'cs.Implicant');
      const pick = imps.length ? imps : I.ids.slice(0, 4);
      if (!pick.length) return null;
      return {
        id: `kmap-${viewId}`, title: `${labelOr(V?.title, viewId)}: prime implicants`,
        steps: pick.map((id, i) => ({ view: viewId, select: id, highlight: [id], caption: `${i + 1}. Implicant ${CSP_NAME(I.N.get(id))}.`, duration: 2800 })),
      };
    },
  },
  edits: CSP_MAKE_EDITS('cs.Cell', 'cs.Covers'),
});

/* ============================================================================
   7. cs.statechart — Harel Statechart (Orthogonal & History Regions)
   ============================================================================ */
const CS_SC_RULES = {
  'statechart-history': 'history pseudostate should connect to a target state',
};

function csStatechartBoxes(model, view) {
  const I = CSP_INDEX(model, view);
  const boxTypes = new Set(['cs.Superstate', 'cs.Region']);
  const kids = new Map();
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if (n.parent && I.on.has(n.parent) && boxTypes.has(I.N.get(n.parent)?.type)) {
      const arr = kids.get(n.parent) || [];
      arr.push(id);
      kids.set(n.parent, arr);
    }
  });
  return I.ids.filter(id => boxTypes.has(I.N.get(id).type) && (kids.get(id) || []).length > 0).map(id => {
    const n = I.N.get(id);
    const parent = n.parent && boxTypes.has(I.N.get(n.parent)?.type) && (kids.get(n.parent) || []).length ? n.parent : undefined;
    return {
      id, label: CSP_NAME(n), title: CSP_NAME(n),
      nodeIds: (kids.get(id) || []).filter(k => !boxTypes.has(I.N.get(k)?.type) || !(kids.get(k) || []).length),
      ...(parent ? { parent } : {}),
      shape: 'cs-statechart-box',
      scRegion: n.type === 'cs.Region',
      tone: CSP_TONE(CSP_P(n).tone, n.type === 'cs.Region' ? 0 : 2),
      aria: `${CSP_WORD('Superstate', n)} ${CSP_NAME(n)}`,
    };
  });
}

function csStatechartLayout({ model, view, pos, memo }) {
  const I = CSP_INDEX(model, view);
  const boxes = csStatechartBoxes(model, view);
  const boxIds = new Set(boxes.map(b => b.id));
  const P = id => (CSP_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids.filter(id => !boxIds.has(id)).map((id, i) => {
    const n = I.N.get(id), p = CSP_P(n);
    const scKind = n.type === 'cs.Initial' ? 'initial' : n.type === 'cs.Final' ? 'final' : n.type === 'cs.ShallowHistory' ? 'history' : n.type === 'cs.DeepHistory' ? 'deepHistory' : 'state';
    const d = {
      id, label: CSP_NAME(n), type: n.type || 'cs.State', k: 'file', kind: 'file', shape: 'cs-statechart-node', scKind,
      entry: CSP_HAS(p.entry) ? `entry / ${p.entry}` : '',
      doAct: CSP_HAS(p.do) ? `do / ${p.do}` : '',
      exit: CSP_HAS(p.exit) ? `exit / ${p.exit}` : '',
      tone: CSP_TONE(p.tone, i), col: P(id)[0], row: P(id)[1],
      aria: `${CSP_WORD('State', n)} ${CSP_NAME(n)}`,
    };
    return { ...d, ...SHAPE['cs-statechart-node'].size(d) };
  });
  const edges = I.lines.map(e => ({
    id: e.id, _id: e.id, type: e.type || 'cs.Transition', from: e.from, to: e.to,
    label: CSP_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'arrow' },
    aria: CSP_EAria('Transition', e, CSP_NAME(I.N.get(e.from) || { id: e.from }), CSP_NAME(I.N.get(e.to) || { id: e.to })),
  }));
  const g = layoutTyped({
    nodes, edges, ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 64, rgap: 56, labelGaps: true, repair: false, reroute: false,
  }, memo);
  return CSP_SNAP_GEO({
    ...g, groups: [], order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      CSP_LEGEND('Orthogonal', 'dashed parallel regions', '<rect x="3" y="3" width="22" height="10" rx="2" fill="none" stroke="var(--um-violet)" stroke-dasharray="3 2"/>'),
      CSP_LEGEND('History (H)', 'shallow or deep history', '<circle cx="14" cy="8" r="6" fill="var(--um-panel)" stroke="var(--um-cyan)"/><text x="14" y="10.5" text-anchor="middle" font-size="7" fill="var(--um-cyan)">H</text>'),
    ],
  }, CSP_GRID(model, view));
}

function csStatechartValidate(model, view) {
  const out = [], I = CSP_INDEX(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if ((n.type === 'cs.ShallowHistory' || n.type === 'cs.DeepHistory') && !I.lines.some(e => e.from === id || e.to === id)) {
      out.push({ level: 'warning', rule: 'statechart-history', path: I.path.get(id) || 'node', ids: [id], message: `statechart-history: ${CSP_NAME(n)} has no transition` });
    }
  });
  return out;
}

const CS_STATECHART = registerDiagramType('cs.statechart', {
  title: 'Harel statechart',
  pack: CS_PACK,
  untyped: 'State',
  untypedLine: 'Transition',
  elements: [
    { type: 'cs.Superstate', label: 'Superstate' },
    { type: 'cs.Region', label: 'Parallel region' },
    { type: 'cs.State', label: 'State' },
    { type: 'cs.Initial', label: 'Initial' },
    { type: 'cs.ShallowHistory', label: 'Shallow history (H)' },
    { type: 'cs.DeepHistory', label: 'Deep history (H*)' },
    { type: 'cs.Final', label: 'Final' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'cs.Transition', label: 'Transition' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'cs.State': [{ key: 'entry', label: 'Entry action', kind: 'text' }, { key: 'do', label: 'Do activity', kind: 'text' }, { key: 'exit', label: 'Exit action', kind: 'text' }],
  },
  boxes: csStatechartBoxes,
  layout: csStatechartLayout,
  validate: csStatechartValidate,
  rules: CS_SC_RULES,
  word: CSP_WORD_HOOK('State'),
  rows: CSP_ROWS_HOOK(['entry', 'do', 'exit']),
  text: CSP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = CSP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = CSP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: a Harel statechart of ${CSP_PLURAL(I.ids.length, 'element')} and ${CSP_PLURAL(I.lines.length, 'transition')}.`,
      ...I.ids.map(id => `${CSP_WORD('State', I.N.get(id))} ${CSP_NAME(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'state-transition',
    enter: (svg, _geo, opts) => CSP_M_ENTER(svg, opts, 420),
    interact: CSP_M_NBR_INTERACT,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = CSP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { CSP_M_SCRUB_RESET(svg); return; }
      const nodes = [...svg.querySelectorAll('.node[data-id]')];
      const k = Math.min(nodes.length - 1, Math.floor(u * Math.max(1, nodes.length)));
      nodes.forEach((el, i) => {
        el.classList.toggle('um-wave', i === k);
        CSP_M_STY(el, 'opacity', i <= k ? '1' : '0.35');
      });
    },
    story(model, viewId) {
      const V = CSP_VIEW(model, viewId), I = CSP_INDEX(model, V);
      const states = I.ids.filter(id => I.N.get(id)?.type !== 'cs.Superstate' && I.N.get(id)?.type !== 'cs.Region');
      if (!states.length) return null;
      return {
        id: `sc-${viewId}`, title: `${labelOr(V?.title, viewId)}: parallel regions`,
        steps: states.slice(0, 6).map((id, i) => ({ view: viewId, select: id, highlight: [id], caption: `${i + 1}. Region state ${CSP_NAME(I.N.get(id))}.`, duration: 2900 })),
      };
    },
  },
  edits: CSP_MAKE_EDITS('cs.State', 'cs.Transition'),
});

export { CS_PACK, CS_AUTOMATA, CS_RAILROAD, CS_MEMORY, CS_DATA_STRUCT, CS_AST, CS_KMAP, CS_STATECHART };
