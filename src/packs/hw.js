import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { drawPackGlyph, TYPED_SHAPES, maxOf } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Hardware, Circuits & Industrial Automation Pack (umlimator/hw) ----------
   Five semantic diagram types:
   - hw.logic-gates  Digital Logic Circuit Diagram (IEEE/ANSI gates + Flip-Flops)
   - hw.schematic    Electronic Circuit Schematic (R, C, L, Diode, IC, VCC/GND)
   - ind.pid         P&ID (ISA-5.1 Piping & Instrumentation Diagram)
   - ind.ladder      PLC Ladder Logic Diagram (Rails, NO/NC Contacts, Timers, Coils)
   - ind.fluid       Hydraulic & Pneumatic Circuit (ISO 1219 Spool Valves & Cylinders)
   Zero literal colors; all styling uses --um-* CSS custom properties. */

const HW_PACK = 'hw';

const HWP_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const HWP_ARR = x => (Array.isArray(x) ? x : []);
const HWP_HAS = x => x != null && String(x).trim() !== '';
const HWP_P = x => (HWP_OBJ(x && x.props) ? x.props : {});
const HWP_NUM = (x, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const HWP_NAME = elName;
const HWP_PLURAL = (k, w) => `${k} ${k === 1 ? w : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;
const HWP_WORD = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const HWP_LINE_WORD = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const HWP_EAria = (untypedL, e, sL, tL) => {
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${HWP_LINE_WORD(untypedL, e)}${lbl} from ${sL} to ${tL}`;
};

const HWP_TONES = [
  'var(--um-chart-1, var(--um-cyan))',
  'var(--um-chart-2, var(--um-green))',
  'var(--um-chart-3, var(--um-violet))',
  'var(--um-chart-4, var(--um-amber))',
  'var(--um-chart-5, var(--um-rose))',
  'var(--um-chart-6, var(--um-orange))',
];
const HWP_TONE = (t, i = 0) =>
  typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)
    ? `var(--um-${t})`
    : HWP_TONES[((i % HWP_TONES.length) + HWP_TONES.length) % HWP_TONES.length];

const HWP_LEGEND = (name, says, svg) =>
  `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const HWP_GRID = (model, view) => {
  const vg = HWP_OBJ(view) && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = HWP_OBJ(model) && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};
const HWP_SNAP = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
const HWP_SNAP_BOX = (b, g) => (!g ? b : { ...b, x: HWP_SNAP(b.x, g), y: HWP_SNAP(b.y, g), w: Math.max(g, HWP_SNAP(b.w, g)), h: Math.max(g, HWP_SNAP(b.h, g)) });
const HWP_SNAP_GEO = (geo, g) => {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => HWP_SNAP_BOX(n, g));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = geo.edges.map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    pts: (e.pts || []).map(([px, py]) => [HWP_SNAP(px, g), HWP_SNAP(py, g)]),
    ...(e.lbl ? { lbl: HWP_SNAP_BOX(e.lbl, g) } : {}),
  }));
  const families = (geo.families || []).map(f => HWP_SNAP_BOX(f, g));
  const bounds = HWP_SNAP_BOX(geo.bounds, g);
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: HWP_SNAP(n.x + n.w / 2, g), y: HWP_SNAP(n.y + n.h / 2, g) }));
  return { ...geo, nodes, edges, families, byId, bounds, slots };
};

const HWP_VIEW = (model, view) =>
  (HWP_OBJ(view) ? view : HWP_ARR(model && model.views).find(v => HWP_OBJ(v) && v.id === view)) || null;

const HWP_NEW_ID = (model, base) => {
  const used = usedIds(model, new Set());
  let k = 1;
  while (used.has(`${base}-${k}`)) k++;
  return `${base}-${k}`;
};

function HWP_INDEX(model, view) {
  const N = new Map(), E = new Map(), path = new Map();
  HWP_ARR(model && model.nodes).forEach((n, i) => {
    if (HWP_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `nodes[${i}]`); }
  });
  HWP_ARR(view && view.nodes).forEach((n, j) => {
    if (HWP_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `view.nodes[${j}]`); }
  });
  HWP_ARR(model && model.edges).forEach((e, i) => {
    if (HWP_OBJ(e) && typeof e.id === 'string' && !E.has(e.id)) { E.set(e.id, e); path.set(e.id, `edges[${i}]`); }
  });
  const ids = view ? [...new Set(HWP_ARR(view.nodeIds).filter(id => N.has(id)))] : [...N.keys()];
  const on = new Set(ids);
  const list = view && Array.isArray(view.edges)
    ? [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))]
    : [...E.values()];
  const lines = list.filter(e => HWP_OBJ(e) && typeof e.id === 'string' && on.has(e.from) && on.has(e.to));
  return { N, E, path, ids, on, lines };
}

const HWP_WORD_HOOK = untyped => (model, id) => {
  const n = HWP_ARR(model && model.nodes).find(x => HWP_OBJ(x) && x.id === id);
  return n ? HWP_WORD(untyped, n) : null;
};
const HWP_ROWS_HOOK = keys => (model, view, id) => {
  const n = HWP_INDEX(model, HWP_VIEW(model, view)).N.get(id);
  if (!n) return null;
  const p = HWP_P(n);
  const out = keys.filter(k => HWP_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return out.length ? out : null;
};
const HWP_TEXT_HOOK = () => (model, view, id) => {
  const V = HWP_VIEW(model, view);
  const all = [...HWP_ARR(V && V.edges), ...HWP_ARR(model && model.edges)];
  const e = all.find(x => HWP_OBJ(x) && (x.id === id || x._id === id));
  return e && HWP_HAS(e.label) ? String(e.label) : '';
};

function HWP_MAKE_EDITS(defaultNodeType, defaultLineType) {
  return {
    add(model, view, entry, label) {
      const V = HWP_VIEW(model, view);
      if (!V || !HWP_OBJ(entry)) return null;
      const text = String(label ?? '').trim() || entry.label || kindWord(entry.type || defaultNodeType);
      const type = entry.type || defaultNodeType;
      return [{ op: 'add', element: { id: HWP_NEW_ID(model, type.split('.').pop().toLowerCase()), type, label: text }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = HWP_VIEW(model, view);
      if (!V) return null;
      const type = HWP_OBJ(line) && line.type ? line.type : defaultLineType;
      return [{ op: 'add', element: { id: HWP_NEW_ID(model, 'wire'), type, from, to }, view: V.id }];
    },
    remove(model, view, ids, fromModel) {
      const V = HWP_VIEW(model, view);
      if (!V || !HWP_ARR(ids).length || !fromModel) return null;
      return ids.map(id => ({ op: 'delete', id }));
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    moveTo(model, view, id, at) {
      const V = HWP_VIEW(model, view);
      if (!V || !HWP_OBJ(at)) return null;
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

function HWP_BOUNDS_OF(nodes, families = [], pad = 28) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  families.forEach(f => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x + f.w); y1 = Math.max(y1, f.y + f.h); });
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 320, h: 180 };
  return { x: r2(x0 - pad), y: r2(y0 - pad), w: r2(x1 - x0 + 2 * pad), h: r2(y1 - y0 + 2 * pad) };
}

/* ---- Shared Motion Helpers ---- */
const HWP_M_CLAMP01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const HWP_M_STY = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const HWP_M_WAAPI = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function HWP_M_ENTER(svg, opts, duration = 420) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.node,.family').forEach((el, i) => {
    const a = HWP_M_WAAPI(el, [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 26, 340), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function HWP_M_NBR_INTERACT(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
      el.classList.remove('um-wave', 'um-trace-hot');
      HWP_M_STY(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    HWP_M_STY(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    const hit = Boolean(e && (e.from === targetId || e.to === targetId));
    el.classList.toggle('um-trace-hot', hit);
    HWP_M_STY(el, 'opacity', hit ? '1' : '0.22');
  });
}
function HWP_M_SCRUB_RESET(svg) {
  svg.querySelectorAll('.node[data-id],.edge-g,.family').forEach(el => {
    el.classList.remove('um-wave', 'um-trace-hot', 'um-attack-edge');
    HWP_M_STY(el, 'opacity', '');
    HWP_M_STY(el, 'transform', '');
  });
  svg.querySelectorAll('.um-token-layer, .um-playhead-layer').forEach(el => {
    if (el && el.parentNode) el.parentNode.removeChild(el);
  });
}
function HWP_M_SIM_CLEAR(svg) {
  if (!svg) return;
  svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
    el.classList.remove('um-wave', 'um-trace-hot', 'um-attack-edge');
    HWP_M_STY(el, 'opacity', '');
  });
}

/* ---- HW / IND Shapes (3-Tier Geometry: .n-mask, .n-body, .n-accent) ---- */
const HWP_SHAPES = {
  'hw-gate': {
    size: n => {
      if (n.gateKind === 'IO') return { w: Math.max(72, Math.ceil(textW(n.label, 11) + 32)), h: 32 };
      if (n.gateKind === 'FF') return { w: 88, h: 68 };
      return { w: 72, h: 48 };
    },
    out: (n, d = 0) => (n.gateKind === 'IO' || n.gateKind === 'FF' ? boxOut(4)(n, d) : TYPED_SHAPES.gatePath(n.gateKind, n.x - d, n.y - d, n.w + 2 * d, n.h + 2 * d)),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2);
      const lvlBadge = n.level != null
        ? `<circle cx="${r2(n.x + n.w - 7)}" cy="${r2(n.y + 7)}" r="6" class="n-det n-accent" fill="${String(n.level) === '1' ? 'var(--um-green)' : 'var(--um-panel)'}" stroke="${tone}" stroke-width="1"/><text x="${r2(n.x + n.w - 7)}" y="${r2(n.y + 10)}" text-anchor="middle" fill="${String(n.level) === '1' ? 'var(--um-accent-fg, var(--um-panel))' : tone}" style="font:700 8px var(--um-mono, monospace)">${esc(String(n.level))}</text>`
        : `<circle cx="${r2(n.x + 8)}" cy="${r2(n.y + 8)}" r="2.8" class="n-det n-accent" fill="${tone}"/>`;
      if (n.gateKind === 'IO') {
        const pt = n.isOut
          ? `M${r2(n.x + 8)} ${n.y}H${r2(n.x + n.w)}V${r2(n.y + n.h)}H${r2(n.x + 8)}L${n.x} ${cy}Z`
          : `M${n.x} ${n.y}H${r2(n.x + n.w - 8)}L${r2(n.x + n.w)} ${cy}L${r2(n.x + n.w - 8)} ${r2(n.y + n.h)}H${n.x}Z`;
        return `<g class="node hw-io" data-id="${esc(n.id)}" data-shape="hw-gate" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<path d="${pt}" class="n-mask"/><path d="${pt}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
          + lvlBadge
          + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 11px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - 22))}</text></g>`;
      }
      if (n.gateKind === 'FF') {
        const clkY = r2(n.y + n.h - 16);
        const clkTri = `<path d="M${n.x} ${r2(clkY - 4)}L${r2(n.x + 7)} ${clkY}L${n.x} ${r2(clkY + 4)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.6"/>`;
        return `<g class="node hw-ff" data-id="${esc(n.id)}" data-shape="hw-gate" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="4" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="4" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
          + clkTri
          + `<text x="${r2(n.x + 10)}" y="${r2(n.y + 18)}" fill="var(--um-muted)" style="font:700 9.5px var(--um-mono, monospace)">D</text>`
          + `<text x="${r2(n.x + n.w - 10)}" y="${r2(n.y + 18)}" text-anchor="end" fill="var(--um-muted)" style="font:700 9.5px var(--um-mono, monospace)">Q</text>`
          + `<text x="${r2(n.x + n.w - 10)}" y="${r2(clkY + 3)}" text-anchor="end" fill="var(--um-muted)" style="font:700 9.5px var(--um-mono, monospace)">Q'</text>`
          + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 11px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - 24))}</text></g>`;
      }
      const d = TYPED_SHAPES.gatePath(n.gateKind, n.x, n.y, n.w, n.h);
      const glyphTag = n.gateKind === 'AND' ? 'hw.andGate' : n.gateKind === 'OR' ? 'hw.orGate' : '';
      const gx = glyphTag ? drawPackGlyph(glyphTag, n.x + 6, n.y + 4, 12, { color: tone }) : '';
      return `<g class="node hw-gate" data-id="${esc(n.id)}" data-shape="hw-gate" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${d}" class="n-mask"/><path d="${d}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.8"/>`
        + lvlBadge + gx
        + `<text x="${r2(cx - 2)}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 10.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 10.5, n.w - 20))}</text></g>`;
    },
  },
  'hw-schematic-part': {
    size: n => (n.schKind === 'ic' ? { w: 108, h: 68 } : n.schKind === 'vcc' || n.schKind === 'gnd' ? { w: 68, h: 48 } : { w: 96, h: 50 }),
    out: boxOut(4),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 8%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2 - 4);
      let sym = '';
      if (n.schKind === 'resistor') {
        sym = `<path d="M${r2(n.x + 12)} ${cy}H${r2(cx - 20)}L${r2(cx - 15)} ${r2(cy - 6)}L${r2(cx - 7)} ${r2(cy + 6)}L${r2(cx + 1)} ${r2(cy - 6)}L${r2(cx + 9)} ${r2(cy + 6)}L${r2(cx + 17)} ${r2(cy - 6)}L${r2(cx + 21)} ${cy}H${r2(n.x + n.w - 12)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.8"/>`;
      } else if (n.schKind === 'capacitor') {
        sym = `<path d="M${r2(n.x + 12)} ${cy}H${r2(cx - 4)}M${r2(cx - 4)} ${r2(cy - 10)}V${r2(cy + 10)}M${r2(cx + 4)} ${r2(cy - 10)}V${r2(cy + 10)}M${r2(cx + 4)} ${cy}H${r2(n.x + n.w - 12)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="2"/>`;
      } else if (n.schKind === 'inductor') {
        sym = `<path d="M${r2(n.x + 12)} ${cy}H${r2(cx - 18)}A4.5 4.5 0 0 1 ${r2(cx - 9)} ${cy}A4.5 4.5 0 0 1 ${cx} ${cy}A4.5 4.5 0 0 1 ${r2(cx + 9)} ${cy}A4.5 4.5 0 0 1 ${r2(cx + 18)} ${cy}H${r2(n.x + n.w - 12)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.8"/>`;
      } else if (n.schKind === 'diode') {
        sym = `<path d="M${r2(n.x + 12)} ${cy}H${r2(cx - 8)}M${r2(cx - 8)} ${r2(cy - 8)}L${r2(cx + 8)} ${cy}L${r2(cx - 8)} ${r2(cy + 8)}Z M${r2(cx + 8)} ${r2(cy - 8)}V${r2(cy + 8)}M${r2(cx + 8)} ${cy}H${r2(n.x + n.w - 12)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.8"/>`;
      } else if (n.schKind === 'vcc') {
        sym = `<path d="M${cx} ${r2(n.y + n.h - 14)}V${r2(n.y + 10)}M${r2(cx - 12)} ${r2(n.y + 10)}H${r2(cx + 12)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="2"/>`;
      } else if (n.schKind === 'gnd') {
        sym = `<path d="M${cx} ${r2(n.y + 6)}V${r2(n.y + 18)}M${r2(cx - 14)} ${r2(n.y + 18)}H${r2(cx + 14)}M${r2(cx - 9)} ${r2(n.y + 23)}H${r2(cx + 9)}M${r2(cx - 4)} ${r2(n.y + 28)}H${r2(cx + 4)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.8"/>`;
      } else {
        const pins = [16, 30, 44].map(dy => `<line x1="${r2(n.x - 4)}" y1="${r2(n.y + dy)}" x2="${r2(n.x + 4)}" y2="${r2(n.y + dy)}" stroke="${tone}" stroke-width="1.6"/><line x1="${r2(n.x + n.w - 4)}" y1="${r2(n.y + dy)}" x2="${r2(n.x + n.w + 4)}" y2="${r2(n.y + dy)}" stroke="${tone}" stroke-width="1.6"/>`).join('');
        sym = `${pins}<path d="M${r2(cx - 8)} ${r2(n.y + 2)}A8 8 0 0 0 ${r2(cx + 8)} ${r2(n.y + 2)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.6"/>`;
      }
      const lblY = n.schKind === 'ic' ? r2(n.y + n.h / 2 + 4) : r2(n.y + n.h - 7);
      const valTag = n.val ? ` ${n.val}` : '';
      return `<g class="node hw-sch" data-id="${esc(n.id)}" data-shape="hw-schematic-part" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="4" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="4" class="n-body" fill="${bg}" stroke="var(--um-border-2)"/>`
        + sym
        + `<text x="${cx}" y="${lblY}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 10px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label + valTag, 10, n.w - 10))}</text></g>`;
    },
  },
  'ind-pid-node': {
    size: n => (n.pidKind === 'vessel' ? { w: 72, h: 86 } : { w: 72, h: 68 }),
    out: boxOut(6),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2 - 7);
      const symPath = TYPED_SHAPES.pidSymbol(n.pidKind, cx, cy, 17);
      const glyphId = n.pidKind === 'valve' ? 'ind.valve' : n.pidKind === 'pump' ? 'ind.pump' : '';
      const badge = glyphId ? drawPackGlyph(glyphId, n.x + n.w - 15, n.y + 3, 12, { color: tone }) : '';
      return `<g class="node ind-pid" data-id="${esc(n.id)}" data-shape="ind-pid-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="6" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="6" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.4"/>`
        + `<path d="${symPath}" class="n-det n-accent" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.6"/>`
        + badge
        + `<text x="${cx}" y="${r2(n.y + n.h - 7)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 10px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.tag || n.label, 10, n.w - 10))}</text></g>`;
    },
  },
  'ind-ladder-elem': {
    size: n => ({ w: Math.max(84, Math.ceil(textW(n.label, 10.5) + 24)), h: 48 }),
    out: boxOut(3),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 10%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2 + 5);
      let sym = '';
      if (n.ladKind === 'timer') {
        sym = `<rect x="${r2(cx - 22)}" y="${r2(cy - 10)}" width="44" height="20" rx="2" class="n-det n-accent" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.6"/><text x="${cx}" y="${r2(cy + 3)}" text-anchor="middle" fill="${tone}" style="font:700 9px var(--um-mono, monospace)">TON</text>`;
      } else if (n.ladKind === 'coil' || n.ladKind === 'reset') {
        sym = `<path d="M${r2(cx - 8)} ${r2(cy - 9)}A9 11 0 0 0 ${r2(cx - 8)} ${r2(cy + 9)}M${r2(cx + 8)} ${r2(cy - 9)}A9 11 0 0 1 ${r2(cx + 8)} ${r2(cy + 9)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="2"/>`
          + (n.ladKind === 'reset' ? `<text x="${cx}" y="${r2(cy + 3.5)}" text-anchor="middle" fill="${tone}" style="font:700 9px var(--um-mono, monospace)">R</text>` : '');
      } else {
        const slash = n.ladKind === 'nc' ? `<path d="M${r2(cx - 8)} ${r2(cy + 9)}L${r2(cx + 8)} ${r2(cy - 9)}" stroke="${tone}" stroke-width="1.8"/>` : '';
        sym = `<path d="M${r2(n.x + 6)} ${cy}H${r2(cx - 6)}M${r2(cx - 6)} ${r2(cy - 9)}V${r2(cy + 9)}M${r2(cx + 6)} ${r2(cy - 9)}V${r2(cy + 9)}M${r2(cx + 6)} ${cy}H${r2(n.x + n.w - 6)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.8"/>${slash}`;
      }
      return `<g class="node ind-ladder" data-id="${esc(n.id)}" data-shape="ind-ladder-elem" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="3" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="3" class="n-body" fill="${bg}" stroke="var(--um-border-2)"/>`
        + sym
        + `<text x="${cx}" y="${r2(n.y + 12)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 9.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.addr || n.label, 9.5, n.w - 10))}</text></g>`;
    },
  },
  'ind-fluid-part': {
    size: n => (n.fluidKind === 'spool' ? { w: 108, h: 52 } : n.fluidKind === 'cylinder' ? { w: 112, h: 48 } : { w: 80, h: 52 }),
    out: boxOut(4),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2 - 4);
      let sym = '';
      if (n.fluidKind === 'spool') {
        const bx = r2(cx - 26), by = r2(cy - 12);
        sym = `<rect x="${bx}" y="${by}" width="26" height="24" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.5"/>`
          + `<rect x="${r2(bx + 26)}" y="${by}" width="26" height="24" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.5"/>`
          + `<path d="M${r2(bx + 7)} ${r2(by + 20)}V${r2(by + 4)}M${r2(bx + 19)} ${r2(by + 4)}V${r2(by + 20)}M${r2(bx + 32)} ${r2(by + 20)}L${r2(bx + 46)} ${r2(by + 4)}M${r2(bx + 32)} ${r2(by + 4)}L${r2(bx + 46)} ${r2(by + 20)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.4"/>`
          + `<rect x="${r2(bx - 10)}" y="${r2(by + 5)}" width="10" height="14" fill="none" stroke="${tone}" stroke-width="1.3"/>`;
      } else if (n.fluidKind === 'cylinder') {
        const bx = r2(n.x + 12), by = r2(cy - 10);
        sym = `<rect x="${bx}" y="${by}" width="54" height="20" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.6"/>`
          + `<rect x="${r2(bx + 16)}" y="${by}" width="6" height="20" class="n-det n-accent" fill="${tone}"/>`
          + `<line x1="${r2(bx + 22)}" y1="${cy}" x2="${r2(n.x + n.w - 8)}" y2="${cy}" stroke="${tone}" stroke-width="2.4"/>`;
      } else if (n.fluidKind === 'reservoir') {
        sym = `<path d="M${r2(cx - 14)} ${r2(cy - 8)}V${r2(cy + 8)}H${r2(cx + 14)}V${r2(cy - 8)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="2"/>`;
      } else {
        sym = `<circle cx="${cx}" cy="${cy}" r="14" class="n-det n-accent" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.6"/><polygon points="${cx},${r2(cy - 11)} ${r2(cx - 5)},${r2(cy - 3)} ${r2(cx + 5)},${r2(cy - 3)}" fill="${tone}"/>`;
      }
      return `<g class="node ind-fluid" data-id="${esc(n.id)}" data-shape="ind-fluid-part" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="4" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="4" class="n-body" fill="${bg}" stroke="var(--um-border-2)"/>`
        + sym
        + `<text x="${cx}" y="${r2(n.y + n.h - 6)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 9.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 9.5, n.w - 10))}</text></g>`;
    },
  },
};
for (const [k, S] of Object.entries(HWP_SHAPES)) {
  S.ports = (n, side, c = 1) => portsOn(S, n, side, c);
  SHAPE[k] = S;
}

/* ============================================================================
   1. hw.logic-gates — Digital Logic Circuit Diagram
   ============================================================================ */
const HW_GATE_RULES = {
  'logic-level': 'signal logic level must be 0, 1, or X',
};

function hwLogicLayout({ model, view, pos, memo }) {
  const I = HWP_INDEX(model, view);
  const P = id => (HWP_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const KIND_MAP = {
    'hw.AndGate': 'AND', 'hw.OrGate': 'OR', 'hw.NandGate': 'NAND',
    'hw.NorGate': 'NOR', 'hw.XorGate': 'XOR', 'hw.NotGate': 'NOT',
    'hw.FlipFlop': 'FF', 'hw.Input': 'IO', 'hw.Output': 'IO',
  };
  const nodes = I.ids.map((id, i) => {
    const n = I.N.get(id), p = HWP_P(n);
    const gateKind = p.kind ? String(p.kind).toUpperCase() : (KIND_MAP[n.type] || 'AND');
    const d = {
      id, label: HWP_NAME(n), type: n.type || 'hw.AndGate', k: 'file', kind: 'file', shape: 'hw-gate', gateKind,
      isOut: n.type === 'hw.Output', level: p.level,
      tone: HWP_TONE(p.tone, i), col: P(id)[0], row: P(id)[1],
      aria: `${HWP_WORD('Gate', n)} ${HWP_NAME(n)}`,
    };
    return { ...d, ...SHAPE['hw-gate'].size(d) };
  });
  const edges = I.lines.map(e => ({
    id: e.id, _id: e.id, type: e.type || 'hw.Wire', from: e.from, to: e.to,
    label: HWP_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'arrow', dashed: e.type === 'hw.Clock' },
    aria: HWP_EAria('Wire', e, HWP_NAME(I.N.get(e.from) || { id: e.from }), HWP_NAME(I.N.get(e.to) || { id: e.to })),
  }));
  const g = layoutTyped({
    nodes, edges, direction: view.direction === 'down' ? 'down' : 'right',
    gap: 64, rgap: 52, labelGaps: true, repair: false, reroute: false,
  }, memo);
  return HWP_SNAP_GEO({
    ...g, groups: [], order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      HWP_LEGEND('Logic gate', 'IEEE/ANSI combinational gate', `<path d="${TYPED_SHAPES.gatePath('AND', 4, 2, 20, 12)}" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.3"/>`),
    ],
  }, HWP_GRID(model, view));
}

function hwLogicValidate(model, view) {
  const out = [], I = HWP_INDEX(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = HWP_P(n);
    if (p.level != null && !/^[01xX]$/.test(String(p.level))) {
      out.push({ level: 'error', rule: 'logic-level', path: `${I.path.get(id) || 'node'}.props.level`, ids: [id], message: `logic-level: invalid logic level ${jsonText(p.level)}` });
    }
  });
  return out;
}

const HW_LOGIC_GATES = registerDiagramType('hw.logic-gates', {
  title: 'digital logic circuit',
  pack: HW_PACK,
  untyped: 'Gate',
  untypedLine: 'Wire',
  elements: [
    { type: 'hw.Input', label: 'Input pin' },
    { type: 'hw.AndGate', label: 'AND gate' },
    { type: 'hw.OrGate', label: 'OR gate' },
    { type: 'hw.NandGate', label: 'NAND gate' },
    { type: 'hw.NorGate', label: 'NOR gate' },
    { type: 'hw.XorGate', label: 'XOR gate' },
    { type: 'hw.NotGate', label: 'NOT gate' },
    { type: 'hw.FlipFlop', label: 'D Flip-Flop' },
    { type: 'hw.Output', label: 'Output pin' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'hw.Wire', label: 'Wire' },
    { type: 'hw.Bus', label: 'Bus' },
    { type: 'hw.Clock', label: 'Clock' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'hw.AndGate': [{ key: 'level', label: 'Output level', kind: 'text' }],
    'hw.Input': [{ key: 'level', label: 'Logic level', kind: 'text' }],
  },
  layout: hwLogicLayout,
  validate: hwLogicValidate,
  rules: HW_GATE_RULES,
  word: HWP_WORD_HOOK('Gate'),
  rows: HWP_ROWS_HOOK(['level', 'kind']),
  text: HWP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = HWP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = HWP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: a digital logic circuit of ${HWP_PLURAL(I.ids.length, 'component')} and ${HWP_PLURAL(I.lines.length, 'wire')}.`,
      ...I.ids.map(id => `${HWP_WORD('Gate', I.N.get(id))} ${HWP_NAME(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter: (svg, _geo, opts) => HWP_M_ENTER(svg, opts, 400),
    interact: HWP_M_NBR_INTERACT,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = HWP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { HWP_M_SCRUB_RESET(svg); return; }
      const nodes = [...svg.querySelectorAll('.node[data-id]')];
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, i) => {
        el.classList.toggle('um-wave', i === cut - 1);
        HWP_M_STY(el, 'opacity', i < cut ? '1' : '0.32');
      });
    },
    story(model, viewId) {
      const V = HWP_VIEW(model, viewId), I = HWP_INDEX(model, V);
      if (!I.ids.length) return null;
      return {
        id: `logic-${viewId}`, title: `${labelOr(V?.title, viewId)}: signal propagation`,
        steps: I.ids.slice(0, 6).map((id, i) => ({ view: viewId, select: id, highlight: [id], caption: `${i + 1}. Stage ${HWP_NAME(I.N.get(id))}.`, duration: 2800 })),
      };
    },
  },
  edits: HWP_MAKE_EDITS('hw.AndGate', 'hw.Wire'),
});

/* ============================================================================
   2. hw.schematic — Electronic Circuit Schematic
   ============================================================================ */
const HW_SCH_RULES = {
  'schematic-value': 'passive electronic components should specify a component value',
};

function hwSchematicLayout({ model, view, pos, memo }) {
  const I = HWP_INDEX(model, view);
  const P = id => (HWP_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const KIND_MAP = {
    'hw.Resistor': 'resistor', 'hw.Capacitor': 'capacitor', 'hw.Inductor': 'inductor',
    'hw.Diode': 'diode', 'hw.IC': 'ic', 'hw.VCC': 'vcc', 'hw.GND': 'gnd',
  };
  const nodes = I.ids.map((id, i) => {
    const n = I.N.get(id), p = HWP_P(n);
    const schKind = KIND_MAP[n.type] || 'resistor';
    const d = {
      id, label: HWP_NAME(n), type: n.type || 'hw.Resistor', k: 'file', kind: 'file', shape: 'hw-schematic-part', schKind,
      val: HWP_HAS(p.value) ? String(p.value) : '',
      tone: HWP_TONE(p.tone, schKind === 'vcc' ? 4 : schKind === 'gnd' ? 1 : i),
      col: P(id)[0], row: P(id)[1],
      aria: `${HWP_WORD('Component', n)} ${HWP_NAME(n)}${HWP_HAS(p.value) ? `, ${p.value}` : ''}`,
    };
    return { ...d, ...SHAPE['hw-schematic-part'].size(d) };
  });
  const edges = I.lines.map(e => ({
    id: e.id, _id: e.id, type: e.type || 'hw.Net', from: e.from, to: e.to,
    label: HWP_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'none' },
    aria: HWP_EAria('Net', e, HWP_NAME(I.N.get(e.from) || { id: e.from }), HWP_NAME(I.N.get(e.to) || { id: e.to })),
  }));
  const g = layoutTyped({
    nodes, edges, direction: view.direction === 'down' ? 'down' : 'right',
    gap: 58, rgap: 52, labelGaps: true, repair: false, reroute: false,
  }, memo);
  return HWP_SNAP_GEO({
    ...g, groups: [], order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      HWP_LEGEND('Passive', 'R / C / L / Diode symbol', '<path d="M2 8H7L9 4L13 12L17 4L21 12L23 8H26" fill="none" stroke="var(--um-cyan)" stroke-width="1.4"/>'),
    ],
  }, HWP_GRID(model, view));
}

function hwSchematicValidate(model, view) {
  const out = [], I = HWP_INDEX(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = HWP_P(n);
    if ((n.type === 'hw.Resistor' || n.type === 'hw.Capacitor' || n.type === 'hw.Inductor') && !HWP_HAS(p.value)) {
      out.push({ level: 'warning', rule: 'schematic-value', path: I.path.get(id) || 'node', ids: [id], message: `schematic-value: ${HWP_NAME(n)} missing component value` });
    }
  });
  return out;
}

const HW_SCHEMATIC = registerDiagramType('hw.schematic', {
  title: 'electronic circuit schematic',
  pack: HW_PACK,
  untyped: 'Component',
  untypedLine: 'Net',
  elements: [
    { type: 'hw.VCC', label: 'VCC rail' },
    { type: 'hw.Resistor', label: 'Resistor' },
    { type: 'hw.Capacitor', label: 'Capacitor' },
    { type: 'hw.Inductor', label: 'Inductor' },
    { type: 'hw.Diode', label: 'Diode' },
    { type: 'hw.IC', label: 'IC chip' },
    { type: 'hw.GND', label: 'Ground' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'hw.Net', label: 'Net wire' }, { type: 'hw.PowerNet', label: 'Power net' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'hw.Resistor': [{ key: 'value', label: 'Value', kind: 'text' }], 'hw.Capacitor': [{ key: 'value', label: 'Value', kind: 'text' }] },
  layout: hwSchematicLayout,
  validate: hwSchematicValidate,
  rules: HW_SCH_RULES,
  word: HWP_WORD_HOOK('Component'),
  rows: HWP_ROWS_HOOK(['value']),
  text: HWP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = HWP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = HWP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: an electronic schematic of ${HWP_PLURAL(I.ids.length, 'component')} and ${HWP_PLURAL(I.lines.length, 'net')}.`,
      ...I.ids.map(id => `${HWP_WORD('Component', I.N.get(id))} ${HWP_NAME(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter: (svg, _geo, opts) => HWP_M_ENTER(svg, opts, 400),
    interact: HWP_M_NBR_INTERACT,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = HWP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { HWP_M_SCRUB_RESET(svg); return; }
      const nodes = [...svg.querySelectorAll('.node[data-id]')];
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, i) => HWP_M_STY(el, 'opacity', i < cut ? '1' : '0.32'));
    },
    story(model, viewId) {
      const V = HWP_VIEW(model, viewId), I = HWP_INDEX(model, V);
      if (!I.ids.length) return null;
      return {
        id: `sch-${viewId}`, title: `${labelOr(V?.title, viewId)}: current path`,
        steps: I.ids.slice(0, 6).map((id, i) => ({ view: viewId, select: id, highlight: [id], caption: `${i + 1}. Component ${HWP_NAME(I.N.get(id))}.`, duration: 2800 })),
      };
    },
  },
  edits: HWP_MAKE_EDITS('hw.Resistor', 'hw.Net'),
});

/* ============================================================================
   3. ind.pid — P&ID (ISA-5.1 Piping & Instrumentation Diagram)
   ============================================================================ */
const IND_PID_RULES = {
  'pid-tag': 'P&ID instruments and valves should specify an ISA-5.1 loop tag',
};

function indPidLayout({ model, view, pos, memo }) {
  const I = HWP_INDEX(model, view);
  const P = id => (HWP_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const KIND_MAP = {
    'ind.Vessel': 'vessel', 'ind.Pump': 'centrifugal-pump', 'ind.Valve': 'valve',
    'ind.HeatExchanger': 'heat-exchanger', 'ind.Instrument': 'transmitter', 'ind.Sensor': 'sensor',
  };
  const nodes = I.ids.map((id, i) => {
    const n = I.N.get(id), p = HWP_P(n);
    const pidKind = KIND_MAP[n.type] || 'vessel';
    const d = {
      id, label: HWP_NAME(n), type: n.type || 'ind.Vessel', k: 'file', kind: 'file', shape: 'ind-pid-node', pidKind,
      tag: HWP_HAS(p.tag) ? String(p.tag) : '',
      tone: HWP_TONE(p.tone, pidKind === 'transmitter' ? 3 : i),
      col: P(id)[0], row: P(id)[1],
      aria: `${HWP_WORD('Equipment', n)} ${HWP_NAME(n)}${HWP_HAS(p.tag) ? ` (${p.tag})` : ''}`,
    };
    return { ...d, ...SHAPE['ind-pid-node'].size(d) };
  });
  const edges = I.lines.map(e => {
    const sig = e.type === 'ind.SignalLine' || e.type === 'ind.PneumaticLine';
    return {
      id: e.id, _id: e.id, type: e.type || 'ind.ProcessPipe', from: e.from, to: e.to,
      label: HWP_HAS(e.label) ? String(e.label).trim() : undefined,
      end: { from: 'none', to: 'arrow', dashed: sig },
      aria: HWP_EAria('ProcessPipe', e, HWP_NAME(I.N.get(e.from) || { id: e.from }), HWP_NAME(I.N.get(e.to) || { id: e.to })),
    };
  });
  const g = layoutTyped({
    nodes, edges, direction: view.direction === 'down' ? 'down' : 'right',
    gap: 64, rgap: 56, labelGaps: true, repair: false, reroute: false,
  }, memo);
  return HWP_SNAP_GEO({
    ...g, groups: [], order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      HWP_LEGEND('ISA-5.1', 'valve / pump / transmitter', `<path d="${TYPED_SHAPES.pidSymbol('valve', 14, 8, 6)}" fill="none" stroke="var(--um-cyan)" stroke-width="1.3"/>`),
    ],
  }, HWP_GRID(model, view));
}

function indPidValidate(model, view) {
  const out = [], I = HWP_INDEX(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = HWP_P(n);
    if ((n.type === 'ind.Instrument' || n.type === 'ind.Valve') && !HWP_HAS(p.tag) && !HWP_HAS(n.label)) {
      out.push({ level: 'warning', rule: 'pid-tag', path: I.path.get(id) || 'node', ids: [id], message: `pid-tag: ${id} missing ISA-5.1 tag` });
    }
  });
  return out;
}

const IND_PID = registerDiagramType('ind.pid', {
  title: 'P&ID (piping & instrumentation)',
  pack: HW_PACK,
  untyped: 'Equipment',
  untypedLine: 'ProcessPipe',
  elements: [
    { type: 'ind.Vessel', label: 'Vessel / Tank' },
    { type: 'ind.Pump', label: 'Centrifugal pump' },
    { type: 'ind.Valve', label: 'Control valve' },
    { type: 'ind.HeatExchanger', label: 'Heat exchanger' },
    { type: 'ind.Instrument', label: 'Instrument / Controller' },
    { type: 'ind.Sensor', label: 'Sensor' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'ind.ProcessPipe', label: 'Process pipe' },
    { type: 'ind.SignalLine', label: 'Signal line' },
    { type: 'ind.PneumaticLine', label: 'Pneumatic line' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: { 'ind.Instrument': [{ key: 'tag', label: 'ISA tag', kind: 'text' }], 'ind.Valve': [{ key: 'tag', label: 'ISA tag', kind: 'text' }] },
  layout: indPidLayout,
  validate: indPidValidate,
  rules: IND_PID_RULES,
  word: HWP_WORD_HOOK('Equipment'),
  rows: HWP_ROWS_HOOK(['tag']),
  text: HWP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = HWP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = HWP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: an ISA-5.1 P&ID of ${HWP_PLURAL(I.ids.length, 'unit')} and ${HWP_PLURAL(I.lines.length, 'line')}.`,
      ...I.ids.map(id => `${HWP_WORD('Equipment', I.N.get(id))} ${HWP_NAME(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    controls: ['fault'],
    enter: (svg, _geo, opts) => HWP_M_ENTER(svg, opts, 420),
    interact: HWP_M_NBR_INTERACT,
    simulate(svg, geo, arg) {
      if (!svg) return;
      const active = typeof arg === 'boolean' ? arg : Boolean(arg && arg.active);
      if (!active) { HWP_M_SIM_CLEAR(svg); return; }
      const nodes = (geo && geo.nodes) || [];
      const alarmIds = new Set(nodes.filter(n => n.pidKind === 'transmitter' || n.pidKind === 'valve').map(n => n.id));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        el.classList.toggle('um-wave', alarmIds.has(el.getAttribute('data-id')));
      });
      svg.querySelectorAll('.edge-g').forEach(el => el.classList.add('um-attack-edge'));
    },
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = HWP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { HWP_M_SCRUB_RESET(svg); return; }
      const nodes = [...svg.querySelectorAll('.node[data-id]')];
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, i) => {
        el.classList.toggle('um-wave', i === cut - 1);
        HWP_M_STY(el, 'opacity', i < cut ? '1' : '0.32');
      });
    },
    story(model, viewId) {
      const V = HWP_VIEW(model, viewId), I = HWP_INDEX(model, V);
      if (!I.ids.length) return null;
      return {
        id: `pid-${viewId}`, title: `${labelOr(V?.title, viewId)}: control loop`,
        steps: I.ids.slice(0, 6).map((id, i) => ({ view: viewId, select: id, highlight: [id], caption: `${i + 1}. Unit ${HWP_NAME(I.N.get(id))}.`, duration: 2900 })),
      };
    },
  },
  edits: HWP_MAKE_EDITS('ind.Valve', 'ind.ProcessPipe'),
});

/* ============================================================================
   4. ind.ladder — PLC Ladder Logic Diagram
   ============================================================================ */
const IND_LAD_RULES = {
  'ladder-coil': 'ladder rung should terminate in an output coil',
};

function indLadderLayout(model, view, { pos = {} } = {}) {
  const I = HWP_INDEX(model, view);
  const down = view?.direction === 'down';
  const rungs = new Map();
  I.ids.forEach((id, idx) => {
    const n = I.N.get(id), p = HWP_P(n);
    const r = Math.max(0, Math.round(HWP_NUM(p.rung, Math.floor(idx / 3))));
    if (!rungs.has(r)) rungs.set(r, []);
    rungs.get(r).push(id);
  });
  const rungKeys = [...rungs.keys()].sort((a, b) => a - b);
  const padX = 76, padY = 48, gapX = 44, pitchX = 128, pitchY = 76;
  const colMaxW = new Map();
  const rungMaxW = new Map();
  const sizedRows = rungKeys.map((rk, ri) => {
    const list = rungs.get(rk);
    return list.map((id, ci) => {
      const n = I.N.get(id), p = HWP_P(n);
      const ladKind = n.type === 'ind.NCContact' ? 'nc' : n.type === 'ind.Timer' ? 'timer' : n.type === 'ind.Coil' ? 'coil' : n.type === 'ind.ResetCoil' ? 'reset' : 'no';
      const d = {
        id, label: HWP_NAME(n), type: n.type || 'ind.NOContact', k: 'file', kind: 'file', shape: 'ind-ladder-elem', ladKind,
        addr: HWP_HAS(p.address) ? String(p.address) : '',
        tone: HWP_TONE(p.tone, ladKind === 'coil' ? 1 : ladKind === 'nc' ? 4 : 0),
        aria: `${HWP_WORD('Contact', n)} ${HWP_NAME(n)}`,
      };
      const sz = SHAPE['ind-ladder-elem'].size(d);
      colMaxW.set(ci, Math.max(colMaxW.get(ci) || 0, sz.w));
      rungMaxW.set(ri, Math.max(rungMaxW.get(ri) || 0, sz.w));
      return { id, d, sz, ci, ri };
    });
  });
  const colX = [];
  if (!down) {
    let curX = padX;
    const maxCols = maxOf(sizedRows.map(r => r.length), 0);
    for (let c = 0; c < maxCols; c++) {
      colX.push(curX);
      curX += (colMaxW.get(c) || 84) + gapX;
    }
  }
  const rungX = [];
  if (down) {
    let curX = padX;
    for (let r = 0; r < rungKeys.length; r++) {
      rungX.push(curX);
      curX += (rungMaxW.get(r) || 84) + gapX;
    }
  }
  const nodes = [];
  sizedRows.forEach(row => {
    row.forEach(({ id, d, sz, ci, ri }) => {
      const pin = pos[id];
      const autoX = down ? rungX[ri] : colX[ci];
      const autoY = down ? padY + ci * 74 : padY + ri * pitchY;
      const x = Array.isArray(pin) ? padX + pin[0] * Math.max(pitchX, sz.w + gapX) : autoX;
      const y = Array.isArray(pin) ? padY + pin[1] * pitchY : autoY;
      nodes.push({ ...d, ...sz, x: r2(x), y: r2(y), col: down ? ri : ci, row: down ? ci : ri, rungIdx: ri });
    });
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const sx = down ? r2(s.x + s.w / 2) : r2(s.x + s.w), sy = down ? r2(s.y + s.h) : r2(s.y + s.h / 2);
    const tx = down ? r2(t.x + t.w / 2) : r2(t.x), ty = down ? r2(t.y) : r2(t.y + t.h / 2);
    const pts = (Math.abs(sy - ty) < 1 || Math.abs(sx - tx) < 1)
      ? [[sx, sy], [tx, ty]]
      : down ? [[sx, sy], [sx, r2((sy + ty) / 2)], [tx, r2((sy + ty) / 2)], [tx, ty]] : [[sx, sy], [r2((sx + tx) / 2), sy], [r2((sx + tx) / 2), ty], [tx, ty]];
    const lblText = HWP_HAS(e.label) ? String(e.label).trim() : undefined;
    const lw = lblText ? Math.ceil(textW(lblText, 10) + 10) : 0;
    const midPt = pts.length >= 4 ? [r2((pts[1][0] + pts[2][0]) / 2), r2((pts[1][1] + pts[2][1]) / 2)] : [r2((sx + tx) / 2), r2((sy + ty) / 2)];
    const lbl = lblText ? { x: r2(midPt[0] - lw / 2), y: r2(midPt[1] - 8), w: lw, h: 16, text: lblText } : undefined;
    return {
      ...e, _id: e.id, s, t, p1: pts[0], p2: pts[pts.length - 1], fs: down ? 'B' : 'R', ts: down ? 'T' : 'L', pts,
      label: lblText, ...(lbl ? { lbl } : {}),
      end: { from: 'none', to: 'none' },
      aria: HWP_EAria('RungWire', e, s.label, t.label),
    };
  });
  const bounds = HWP_BOUNDS_OF(nodes, [], 42);
  return HWP_SNAP_GEO({
    nodes, edges, groups: [], families: [], byId, bounds, map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      HWP_LEGEND('NO / NC', 'ladder logic contact', '<path d="M2 8H10M10 3V13M18 3V13M18 8H26" fill="none" stroke="var(--um-cyan)" stroke-width="1.5"/>'),
      HWP_LEGEND('Coil', 'PLC output coil', '<path d="M10 3A6 7 0 0 0 10 13M18 3A6 7 0 0 1 18 13" fill="none" stroke="var(--um-green)" stroke-width="1.6"/>'),
    ],
    ladder: { xL: bounds.x + 18, xR: bounds.x + bounds.w - 18, y0: bounds.y + 18, y1: bounds.y + bounds.h - 18, down },
  }, HWP_GRID(model, view));
}

function indLadderDraw(g) {
  const ld = g.ladder;
  if (!ld) return { under: '', over: '' };
  if (ld.down) {
    const rails = `<line x1="${ld.xL}" y1="${ld.y0}" x2="${ld.xR}" y2="${ld.y0}" stroke="var(--um-text)" stroke-width="2.6"/>`
      + `<line x1="${ld.xL}" y1="${ld.y1}" x2="${ld.xR}" y2="${ld.y1}" stroke="var(--um-text)" stroke-width="2.6"/>`
      + `<text x="${r2(ld.xL - 8)}" y="${r2(ld.y0 + 3)}" text-anchor="end" fill="var(--um-muted)" style="font:700 9px var(--um-mono, monospace)">L1</text>`
      + `<text x="${r2(ld.xL - 8)}" y="${r2(ld.y1 + 3)}" text-anchor="end" fill="var(--um-muted)" style="font:700 9px var(--um-mono, monospace)">L2</text>`;
    return { under: `<g class="ladder-rails">${rails}</g>`, over: '' };
  }
  const rails = `<line x1="${ld.xL}" y1="${ld.y0}" x2="${ld.xL}" y2="${ld.y1}" stroke="var(--um-text)" stroke-width="2.6"/>`
    + `<line x1="${ld.xR}" y1="${ld.y0}" x2="${ld.xR}" y2="${ld.y1}" stroke="var(--um-text)" stroke-width="2.6"/>`
    + `<text x="${ld.xL}" y="${ld.y0 - 5}" text-anchor="middle" fill="var(--um-muted)" style="font:700 9px var(--um-mono, monospace)">L1</text>`
    + `<text x="${ld.xR}" y="${ld.y0 - 5}" text-anchor="middle" fill="var(--um-muted)" style="font:700 9px var(--um-mono, monospace)">L2</text>`;
  return { under: `<g class="ladder-rails">${rails}</g>`, over: '' };
}

function indLadderValidate(model, view) {
  const out = [], I = HWP_INDEX(model, view);
  if (I.ids.length && !I.ids.some(id => { const t = I.N.get(id)?.type; return t === 'ind.Coil' || t === 'ind.ResetCoil'; })) {
    out.push({ level: 'warning', rule: 'ladder-coil', path: 'nodes', ids: I.ids.slice(-1), message: 'ladder-coil: no output coil present on ladder rungs' });
  }
  return out;
}

const IND_LADDER = registerDiagramType('ind.ladder', {
  title: 'PLC ladder logic',
  pack: HW_PACK,
  untyped: 'Contact',
  untypedLine: 'RungWire',
  elements: [
    { type: 'ind.NOContact', label: 'NO contact' },
    { type: 'ind.NCContact', label: 'NC contact' },
    { type: 'ind.Timer', label: 'Timer (TON)' },
    { type: 'ind.Coil', label: 'Output coil' },
    { type: 'ind.ResetCoil', label: 'Reset coil' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'ind.RungWire', label: 'Rung wire' }, { type: 'ind.BranchWire', label: 'Branch wire' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'ind.NOContact': [{ key: 'rung', label: 'Rung', kind: 'number' }, { key: 'address', label: 'Address', kind: 'text' }] },
  layout: { run: indLadderLayout, rank: false },
  draw: indLadderDraw,
  validate: indLadderValidate,
  rules: IND_LAD_RULES,
  word: HWP_WORD_HOOK('Contact'),
  rows: HWP_ROWS_HOOK(['rung', 'address']),
  text: HWP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = HWP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = HWP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: a PLC ladder logic diagram of ${HWP_PLURAL(I.ids.length, 'element')} and ${HWP_PLURAL(I.lines.length, 'wire')}.`,
      ...I.ids.map(id => `${HWP_WORD('Contact', I.N.get(id))} ${HWP_NAME(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'state-transition',
    enter: (svg, _geo, opts) => HWP_M_ENTER(svg, opts, 400),
    interact: HWP_M_NBR_INTERACT,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = HWP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { HWP_M_SCRUB_RESET(svg); return; }
      const nodes = [...svg.querySelectorAll('.node[data-id]')];
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, i) => {
        el.classList.toggle('um-wave', i === cut - 1);
        HWP_M_STY(el, 'opacity', i < cut ? '1' : '0.32');
      });
    },
    story(model, viewId) {
      const V = HWP_VIEW(model, viewId), I = HWP_INDEX(model, V);
      if (!I.ids.length) return null;
      return {
        id: `lad-${viewId}`, title: `${labelOr(V?.title, viewId)}: PLC scan cycle`,
        steps: I.ids.slice(0, 6).map((id, i) => ({ view: viewId, select: id, highlight: [id], caption: `${i + 1}. Scan ${HWP_NAME(I.N.get(id))}.`, duration: 2800 })),
      };
    },
  },
  edits: HWP_MAKE_EDITS('ind.NOContact', 'ind.RungWire'),
});

/* ============================================================================
   5. ind.fluid — Hydraulic & Pneumatic Circuit (ISO 1219)
   ============================================================================ */
const IND_FLUID_RULES = {
  'fluid-source': 'fluid circuit should include a pump or compressor source',
};

function indFluidLayout({ model, view, pos, memo }) {
  const I = HWP_INDEX(model, view);
  const P = id => (HWP_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const KIND_MAP = {
    'ind.PumpSource': 'pump', 'ind.Reservoir': 'reservoir', 'ind.SpoolValve': 'spool',
    'ind.Cylinder': 'cylinder', 'ind.ReliefValve': 'pump',
  };
  const nodes = I.ids.map((id, i) => {
    const n = I.N.get(id), p = HWP_P(n);
    const fluidKind = KIND_MAP[n.type] || 'spool';
    const d = {
      id, label: HWP_NAME(n), type: n.type || 'ind.SpoolValve', k: 'file', kind: 'file', shape: 'ind-fluid-part', fluidKind,
      tone: HWP_TONE(p.tone, i), col: P(id)[0], row: P(id)[1],
      aria: `${HWP_WORD('Component', n)} ${HWP_NAME(n)}`,
    };
    return { ...d, ...SHAPE['ind-fluid-part'].size(d) };
  });
  const edges = I.lines.map(e => ({
    id: e.id, _id: e.id, type: e.type || 'ind.SupplyLine', from: e.from, to: e.to,
    label: HWP_HAS(e.label) ? String(e.label).trim() : undefined,
    end: { from: 'none', to: 'arrow', dashed: e.type === 'ind.PilotLine' },
    aria: HWP_EAria('FluidLine', e, HWP_NAME(I.N.get(e.from) || { id: e.from }), HWP_NAME(I.N.get(e.to) || { id: e.to })),
  }));
  const g = layoutTyped({
    nodes, edges, direction: view.direction === 'down' ? 'down' : 'right',
    gap: 64, rgap: 56, labelGaps: true, repair: false, reroute: false,
  }, memo);
  return HWP_SNAP_GEO({
    ...g, groups: [], order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      HWP_LEGEND('Spool valve', 'ISO 1219 directional valve', '<rect x="3" y="3" width="11" height="10" fill="none" stroke="var(--um-cyan)"/><rect x="14" y="3" width="11" height="10" fill="none" stroke="var(--um-cyan)"/>'),
      HWP_LEGEND('Cylinder', 'linear piston actuator', '<rect x="3" y="4" width="14" height="8" fill="none" stroke="var(--um-green)"/><line x1="17" y1="8" x2="25" y2="8" stroke="var(--um-green)" stroke-width="2"/>'),
    ],
  }, HWP_GRID(model, view));
}

function indFluidValidate(model, view) {
  const out = [], I = HWP_INDEX(model, view);
  if (I.ids.length && !I.ids.some(id => I.N.get(id)?.type === 'ind.PumpSource')) {
    out.push({ level: 'warning', rule: 'fluid-source', path: 'nodes', ids: I.ids.slice(0, 1), message: 'fluid-source: circuit has no pump or compressor source' });
  }
  return out;
}

const IND_FLUID = registerDiagramType('ind.fluid', {
  title: 'hydraulic & pneumatic circuit',
  pack: HW_PACK,
  untyped: 'Component',
  untypedLine: 'FluidLine',
  elements: [
    { type: 'ind.PumpSource', label: 'Pump / Compressor' },
    { type: 'ind.Reservoir', label: 'Reservoir / Exhaust' },
    { type: 'ind.SpoolValve', label: 'Directional spool valve' },
    { type: 'ind.ReliefValve', label: 'Relief valve' },
    { type: 'ind.Cylinder', label: 'Actuator cylinder' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'ind.SupplyLine', label: 'Supply line' },
    { type: 'ind.ReturnLine', label: 'Return line' },
    { type: 'ind.PilotLine', label: 'Pilot line' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'ind.SpoolValve': [{ key: 'ports', label: 'Valve ports', kind: 'text' }],
    'ind.PumpSource': [{ key: 'pressure', label: 'Pressure', kind: 'text' }],
  },
  layout: indFluidLayout,
  validate: indFluidValidate,
  rules: IND_FLUID_RULES,
  word: HWP_WORD_HOOK('Component'),
  rows: HWP_ROWS_HOOK(['ports', 'pressure']),
  text: HWP_TEXT_HOOK(),
  describe: (model, viewId) => {
    const V = HWP_VIEW(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = HWP_INDEX(model, V);
    return [`${labelOr(V.title, V.id)}: an ISO 1219 fluid circuit of ${HWP_PLURAL(I.ids.length, 'component')} and ${HWP_PLURAL(I.lines.length, 'line')}.`,
      ...I.ids.map(id => `${HWP_WORD('Component', I.N.get(id))} ${HWP_NAME(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    controls: ['fault'],
    enter: (svg, _geo, opts) => HWP_M_ENTER(svg, opts, 420),
    interact: HWP_M_NBR_INTERACT,
    simulate(svg, geo, arg) {
      if (!svg) return;
      const active = typeof arg === 'boolean' ? arg : Boolean(arg && arg.active);
      if (!active) { HWP_M_SIM_CLEAR(svg); return; }
      const nodes = (geo && geo.nodes) || [];
      const relief = new Set(nodes.filter(n => n.type === 'ind.ReliefValve' || n.fluidKind === 'reservoir').map(n => n.id));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        el.classList.toggle('um-wave', relief.has(el.getAttribute('data-id')));
      });
      svg.querySelectorAll('.edge-g').forEach(el => el.classList.add('um-attack-edge'));
    },
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = HWP_M_CLAMP01(t), reset = u >= 0.999;
      if (reset) { HWP_M_SCRUB_RESET(svg); return; }
      const nodes = [...svg.querySelectorAll('.node[data-id]')];
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, i) => {
        el.classList.toggle('um-wave', i === cut - 1);
        HWP_M_STY(el, 'opacity', i < cut ? '1' : '0.32');
      });
    },
    story(model, viewId) {
      const V = HWP_VIEW(model, viewId), I = HWP_INDEX(model, V);
      if (!I.ids.length) return null;
      return {
        id: `fluid-${viewId}`, title: `${labelOr(V?.title, viewId)}: actuator cycle`,
        steps: I.ids.slice(0, 6).map((id, i) => ({ view: viewId, select: id, highlight: [id], caption: `${i + 1}. Fluid stage ${HWP_NAME(I.N.get(id))}.`, duration: 2900 })),
      };
    },
  },
  edits: HWP_MAKE_EDITS('ind.SpoolValve', 'ind.SupplyLine'),
});

export { HW_PACK, HW_LOGIC_GATES, HW_SCHEMATIC, IND_PID, IND_LADDER, IND_FLUID };
