import { registerDiagramType, idTable, kindWord, countOf } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, wrap2 } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { PRIMITIVES, drawPackGlyph, TYPED_SHAPES, minOf, maxOf, safeNum, safePin, placeEdgeLabel, resolveOverlaps } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Analysis & SysML v2 Pack (umlimator/sysml2) ----------
   Four semantic diagram types:
   - ed.timeline (Editorial Chronological Timeline)
   - ed.fishbone (Ishikawa 6M Root Cause)
   - ed.freeform (Canvas Sketch / Whiteboard Mode)
   - sysml.v2 (SysML v2 KerML Text/Graphical Alignment & Requirement Traceability Matrix)
   Zero literal colors; all styling uses --um-* CSS custom properties. */

const Y_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const Y_ARR = x => (Array.isArray(x) ? x : []);
const Y_HAS = x => x != null && String(x).trim() !== '';
const Y_P = x => (Y_OBJ(x && x.props) ? x.props : {});
const Y_NUM = (x, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const yName = elName;
const yPlural = (k, w) => countOf(k, w);
const yNKind = n => (n && n.type ? kindWord(n.type) : 'Element');
const yEKind = e => (e && e.type ? kindWord(e.type) : 'Line');
const yEAria = (e, sL, tL) => {
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${yEKind(e)}${lbl} from ${sL} to ${tL}`;
};

const Y_TONES = ['var(--um-cyan)', 'var(--um-green)', 'var(--um-violet)', 'var(--um-amber)', 'var(--um-rose)', 'var(--um-orange)'];
const yTone = (t, i = 0) =>
  typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)
    ? `var(--um-${t})`
    : Y_TONES[((i % Y_TONES.length) + Y_TONES.length) % Y_TONES.length];

const yLegend = (name, says, svg) =>
  `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const yGrid = (model, view) => {
  const vg = Y_OBJ(view) && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = Y_OBJ(model) && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};
const ySnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
const ySnapBox = (b, g) => (!g ? b : { ...b, x: ySnap(b.x, g), y: ySnap(b.y, g), w: Math.max(g, ySnap(b.w, g)), h: Math.max(g, ySnap(b.h, g)) });
const ySnapGeo = (geo, g) => {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ySnapBox(n, g));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = geo.edges.map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    pts: (e.pts || []).map(([px, py]) => [ySnap(px, g), ySnap(py, g)]),
    ...(e.lbl ? { lbl: ySnapBox(e.lbl, g) } : {}),
  }));
  const families = (geo.families || []).map(f => ySnapBox(f, g));
  const bounds = ySnapBox(geo.bounds, g);
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: ySnap(n.x + n.w / 2, g), y: ySnap(n.y + n.h / 2, g) }));
  return { ...geo, nodes, edges, families, byId, bounds, slots };
};

const yM_clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const yM_sty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const yM_waapi = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function yM_enter(svg, opts, duration = 440) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.family,.node').forEach((el, i) => {
    const a = yM_waapi(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 26, 360), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function yM_focusInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
      el.classList.remove('um-wave');
      yM_sty(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    yM_sty(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    yM_sty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}
function yM_setPlayhead(svg, x1, y1, x2, y2, show) {
  if (!svg || !svg.ownerDocument || typeof svg.ownerDocument.createElementNS !== 'function') return;
  let layer = svg.querySelector('.um-playhead-layer');
  if (!show) { if (layer && layer.parentNode) layer.parentNode.removeChild(layer); return; }
  const ns = 'http://www.w3.org/2000/svg';
  if (!layer) {
    layer = svg.ownerDocument.createElementNS(ns, 'g');
    layer.setAttribute('class', 'um-trip um-playhead-layer');
    layer.setAttribute('aria-hidden', 'true');
    const line = svg.ownerDocument.createElementNS(ns, 'line');
    line.setAttribute('class', 'um-playhead');
    const cap = svg.ownerDocument.createElementNS(ns, 'circle');
    cap.setAttribute('class', 'um-playhead-cap');
    cap.setAttribute('r', '4');
    layer.appendChild(line);
    layer.appendChild(cap);
    svg.appendChild(layer);
  }
  const line = layer.querySelector('.um-playhead'), cap = layer.querySelector('.um-playhead-cap');
  if (line) { line.setAttribute('x1', String(r2(x1))); line.setAttribute('x2', String(r2(x2))); line.setAttribute('y1', String(r2(y1))); line.setAttribute('y2', String(r2(y2))); }
  if (cap) { cap.setAttribute('cx', String(r2(x1))); cap.setAttribute('cy', String(r2(y1))); }
}

const yView = (model, view) =>
  (Y_OBJ(view) ? view : Y_ARR(model && model.views).find(v => Y_OBJ(v) && v.id === view)) || null;

const yNewId = (model, base) => {
  const used = usedIds(model, new Set());
  let k = 1;
  while (used.has(`${base}-${k}`)) k++;
  return `${base}-${k}`;
};

function yIndex(model, view) {
  const N = new Map(), E = new Map(), path = new Map();
  Y_ARR(model && model.nodes).forEach((n, i) => {
    if (Y_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `nodes[${i}]`); }
  });
  Y_ARR(view && view.nodes).forEach((n, j) => {
    if (Y_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `view.nodes[${j}]`); }
  });
  Y_ARR(model && model.edges).forEach((e, i) => {
    if (Y_OBJ(e) && typeof e.id === 'string' && !E.has(e.id)) { E.set(e.id, e); path.set(e.id, `edges[${i}]`); }
  });
  const ids = view ? [...new Set(Y_ARR(view.nodeIds).filter(id => N.has(id)))] : [...N.keys()];
  const on = new Set(ids);
  const list = view && Array.isArray(view.edges)
    ? [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))]
    : [...E.values()];
  const lines = list.filter(e => Y_OBJ(e) && typeof e.id === 'string' && on.has(e.from) && on.has(e.to));
  return { N, E, path, ids, on, lines };
}

const Y_STICKY_MAP = Object.freeze(Object.assign(Object.create(null), {
  amber: ['var(--um-sticky-yellow)', 'var(--um-sticky-1)'],
  yellow: ['var(--um-sticky-yellow)', 'var(--um-sticky-1)'],
  cyan: ['var(--um-sticky-blue)', 'var(--um-sticky-2)'],
  blue: ['var(--um-sticky-blue)', 'var(--um-sticky-2)'],
  green: ['var(--um-sticky-green)', 'var(--um-sticky-3)'],
  rose: ['var(--um-sticky-pink)', 'var(--um-sticky-4)'],
  pink: ['var(--um-sticky-pink)', 'var(--um-sticky-4)'],
  violet: ['var(--um-sticky-purple)', 'var(--um-sticky-5)'],
  purple: ['var(--um-sticky-purple)', 'var(--um-sticky-5)'],
  orange: ['var(--um-sticky-orange)', 'var(--um-sticky-6)'],
}));
const Y_STICKY_CYCLE = [
  ['var(--um-sticky-yellow)', 'var(--um-sticky-1)'],
  ['var(--um-sticky-blue)', 'var(--um-sticky-2)'],
  ['var(--um-sticky-green)', 'var(--um-sticky-3)'],
  ['var(--um-sticky-pink)', 'var(--um-sticky-4)'],
  ['var(--um-sticky-purple)', 'var(--um-sticky-5)'],
  ['var(--um-sticky-orange)', 'var(--um-sticky-6)'],
];

const Y_SPLIT = PRIMITIVES.splitBottomRound({ rx: 8 });
const Y_CHEVRON = PRIMITIVES.chevron({ tip: 16 });
const Y_STICKY = PRIMITIVES.stickyNote({ curl: 14 });
const Y_WIN = PRIMITIVES.wireframeWin({ barH: 16 });
const Y_STADIUM = PRIMITIVES.stadium();
const Y_DIAMOND = PRIMITIVES.diamond();

/* ---- Shared Shapes ---- */
const Y_SHAPES = {
  'ed-card': {
    size: n => {
      const defW = Math.min(224, Math.ceil(Math.max(textW(n.label, 12), textW(n.sub || '', 10)) + 28));
      const defH = n.sub ? 54 : 40;
      return {
        w: Math.max(132, safeNum(n.w, defW, 132, 640)),
        h: Math.max(38, safeNum(n.h, defH, 38, 480)),
      };
    },
    out: (n, d = 0) => {
      if (n.edKind === 'effect') return Y_CHEVRON.out(n, d);
      if (n.edKind === 'timeline') return Y_SPLIT.out(n, d);
      if (n.edKind === 'window') return Y_WIN.out(n, d);
      return boxOut(8)(n, d);
    },
    face: n => (n.edKind === 'window' ? Y_WIN.face(n) : [n.y, n.y + n.h]),
    inset: (n, side, t) => {
      if (n.edKind === 'effect') return Y_CHEVRON.inset(n, side, t);
      if (n.edKind === 'timeline') return Y_SPLIT.inset(n, side, t);
      if (n.edKind === 'window') return Y_WIN.inset(n, side, t);
      return 0;
    },
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2);
      if (n.edKind === 'effect') {
        const dOut = Y_CHEVRON.out(n, 0);
        return `<g class="node ed-card ed-effect" data-id="${esc(n.id)}" data-shape="ed-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="2"/>`
          + `<path d="M${r2(n.x + 14)} ${r2(n.y + 4)}V${r2(n.y + n.h - 4)}" class="n-det n-accent" stroke="${tone}" stroke-width="3"/>`
          + `<text x="${r2(cx + 4)}" y="${r2(n.y + n.h / 2 + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 34))}</text></g>`;
      }
      if (n.edKind === 'category') {
        const ribY = r2(n.y + n.h - 3);
        return `<g class="node ed-card ed-cat" data-id="${esc(n.id)}" data-shape="ed-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<rect x="${r2(n.x + 4)}" y="${r2(n.y + 4)}" width="${r2(n.w - 8)}" height="${r2(n.h - 10)}" rx="12" class="n-mask"/><rect x="${r2(n.x + 4)}" y="${r2(n.y + 4)}" width="${r2(n.w - 8)}" height="${r2(n.h - 10)}" rx="12" class="n-body" fill="${bg}" stroke="${tone}"/>`
          + `<path d="M${r2(n.x + 8)} ${ribY}H${r2(n.x + n.w - 8)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.6"/>`
          + `<text x="${cx}" y="${r2(n.y + n.h / 2 + 2)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 22))}</text></g>`;
      }
      if (n.edKind === 'cause') {
        const twigY = r2(n.y + n.h - 6);
        const dotX = r2(n.x + 8);
        return `<g class="node ed-card ed-cause" data-id="${esc(n.id)}" data-shape="ed-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${dotX}" cy="${twigY}" r="4.5" class="n-mask"/><circle cx="${dotX}" cy="${twigY}" r="4.5" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.5"/>`
          + `<path d="M${r2(dotX + 4.5)} ${twigY}H${r2(n.x + n.w - 2)}" class="n-det n-accent" stroke="${tone}" stroke-width="1.5"/>`
          + `<text x="${r2(n.x + 16)}" y="${r2(twigY - 5)}" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - 20))}</text></g>`;
      }
      if (n.edKind === 'timeline') {
        const dOut = Y_SPLIT.out(n, 0);
        const chipW = Math.min(n.w - 16, Math.max(54, Math.ceil(textW(n.sub || '', 9.5) + 14)));
        return `<g class="node ed-card ed-tl" data-id="${esc(n.id)}" data-shape="ed-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}"/>`
          + `<path d="M${r2(n.x)} ${r2(n.y + 1.5)}H${r2(n.x + n.w)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.6"/>`
          + (n.sub ? `<rect x="${r2(cx - chipW / 2)}" y="${r2(n.y + 6)}" width="${chipW}" height="15" rx="3" fill="color-mix(in srgb, ${tone} 18%, var(--um-panel))" stroke="${tone}" stroke-width="0.9"/><text x="${cx}" y="${r2(n.y + 16.5)}" text-anchor="middle" class="n-sub" fill="${tone}" style="font:700 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, chipW - 8))}</text>` : '')
          + `<text x="${cx}" y="${r2(n.y + (n.sub ? 39 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 16))}</text></g>`;
      }
      if (n.edKind === 'window') {
        const dOut = Y_WIN.out(n, 0);
        const det = Y_WIN.det(n, tone, bg);
        return `<g class="node ed-card ed-win" data-id="${esc(n.id)}" data-shape="ed-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}"/>${det}`
          + `<text x="${cx}" y="${r2(n.y + 16 + (n.h - 16) / 2 + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 18))}</text></g>`;
      }
      const sub = n.sub ? `<text x="${cx}" y="${r2(n.y + 40)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 10px var(--um-mono, monospace)">${esc(fit(n.sub, 10, n.w - 16))}</text>` : '';
      return `<g class="node ed-card" data-id="${esc(n.id)}" data-shape="ed-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + `<path d="M${r2(n.x + 6)} ${r2(n.y + 2)}H${r2(n.x + n.w - 6)}" class="n-det n-accent" stroke="${tone}" stroke-width="1.8"/>`
        + `<text x="${cx}" y="${r2(n.y + (n.sub ? 22 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 16))}</text>${sub}</g>`;
    },
  },
  'ed-sticky': {
    size: n => ({ w: Math.max(114, safeNum(n.w, 156, 114, 640)), h: Math.max(66, safeNum(n.h, 84, 66, 480)) }),
    out: (n, d = 0) => Y_STICKY.out(n, d),
    face: n => Y_STICKY.face(n),
    inset: (n, side, t) => Y_STICKY.inset(n, side, t),
    draw(n) {
      const [bg, stroke] = Object.hasOwn(Y_STICKY_MAP, n.stickyTone) ? Y_STICKY_MAP[n.stickyTone] : Y_STICKY_CYCLE[(n.stickyIdx || 0) % Y_STICKY_CYCLE.length];
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2 + 4);
      const dOut = Y_STICKY.out(n, 0);
      const det = Y_STICKY.det(n, stroke, bg);
      return `<g class="node ed-sticky" data-id="${esc(n.id)}" data-shape="ed-sticky" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${stroke}"/>${det}`
        + `<text x="${cx}" y="${cy}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 22))}</text></g>`;
    },
  },
  'ed-frame': {
    frame: f => {
      const pid = `ed-dot-${String(f.id).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
      return `<defs><pattern id="${esc(pid)}" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="1.1" fill="var(--um-dot)"/></pattern></defs>`
        + `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="12" fill="url(#${esc(pid)})" stroke="var(--um-border-2)" stroke-width="1.5"/>`
        + `<rect x="${r2(f.x + 8)}" y="${r2(f.y + 6)}" width="4" height="14" rx="2" class="n-det n-accent" fill="var(--um-accent)" stroke="none"/>`
        + `<text class="family-title" x="${r2(f.x + 18)}" y="${r2(f.y + 17)}" fill="var(--um-muted)" style="font:700 11px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(f.title || f.label || f.id, 11, Math.max(16, f.w - 30)))}</text>`;
    },
  },
  'sysml2-pkg': {
    frame: f => {
      const tw = Math.min(86, Math.max(44, Math.round(textW(f.title || f.label || f.id, 10.5) + 18))), th = 16;
      const d = `M${r2(f.x)} ${r2(f.y + th)}V${r2(f.y + 3)}A3 3 0 0 1 ${r2(f.x + 3)} ${r2(f.y)}H${r2(f.x + tw - 4)}L${r2(f.x + tw + 4)} ${r2(f.y + th)}H${r2(f.x + f.w - 4)}A4 4 0 0 1 ${r2(f.x + f.w)} ${r2(f.y + th + 4)}V${r2(f.y + f.h - 4)}A4 4 0 0 1 ${r2(f.x + f.w - 4)} ${r2(f.y + f.h)}H${r2(f.x + 4)}A4 4 0 0 1 ${r2(f.x)} ${r2(f.y + f.h - 4)}Z`;
      return `<path class="family-box" d="${d}" fill="color-mix(in srgb, var(--um-slate) 7%, var(--um-panel))" stroke="var(--um-border-2)" stroke-width="1.5"/>`
        + `<path d="M${r2(f.x)} ${r2(f.y + th)}H${r2(f.x + tw + 4)}" class="n-det n-accent" stroke="var(--um-slate)" stroke-width="1.4"/>`
        + `<text class="family-title" x="${r2(f.x + 10)}" y="${r2(f.y + th + 16)}" fill="var(--um-text)" style="font:700 11px var(--um-mono, monospace)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(f.title || f.label || f.id, 11, Math.max(16, f.w - 20)))}</text>`;
    },
  },
  'sysml2-block': {
    size: n => {
      const kerml = n.kerml ? 16 : 0;
      const w = Math.max(154, Math.min(310, Math.ceil(Math.max(textW(n.label, 12.5), textW(n.st || '', 10) * 1.16, textW(n.kerml || '', 9.5) * 1.24) + 32)));
      return { w, h: 48 + kerml };
    },
    out: (n, d = 0) => (n.sysmlKind === 'action-usage' ? Y_STADIUM.out(n, d) : boxOut(n.isDef ? 0 : 12)(n, d)),
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => (n.sysmlKind === 'action-usage' ? Y_STADIUM.inset(n, side, t) : 0),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 9%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2);
      const rx = n.isDef ? 0 : 12;
      const body = n.sysmlKind === 'action-usage'
        ? `<path d="${Y_STADIUM.out(n, 0)}" class="n-mask"/><path d="${Y_STADIUM.out(n, 0)}" class="n-body" fill="${bg}" stroke="${tone}"/>`
        : `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" class="n-body" fill="${bg}" stroke="${tone}"/>`;
      const accentBar = n.sysmlKind === 'action-usage'
        ? `<path d="M${r2(n.x + 14)} ${r2(n.y + 3)}H${r2(n.x + n.w - 14)}" class="n-det n-accent" stroke="${tone}" stroke-width="2"/>`
        : `<path d="M${r2(n.x)} ${r2(n.y + 2)}H${r2(n.x + n.w)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.4"/>`;
      const portSquare = n.sysmlKind === 'port'
        ? `<rect x="${r2(n.x - 6)}" y="${r2(n.y + n.h / 2 - 6)}" width="12" height="12" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.5"/><path d="M${r2(n.x - 3)} ${r2(n.y + n.h / 2)}H${r2(n.x + 3)}" stroke="${tone}" stroke-width="1.3"/>`
        : '';
      const constraintCorner = n.sysmlKind === 'constraint'
        ? `<text x="${r2(n.x + n.w - 10)}" y="${r2(n.y + 14)}" text-anchor="end" fill="${tone}" style="font:700 9.5px var(--um-mono, monospace)">{...}</text>`
        : '';
      const st = n.st ? `<text x="${cx}" y="${r2(n.y + 16)}" text-anchor="middle" class="c-st" fill="var(--um-muted)" style="font:500 10px var(--um-mono, monospace)">${esc(fit(n.st, 10, n.w - 18))}</text>` : '';
      const km = n.kerml ? `<line x1="${n.x}" y1="${r2(n.y + 42)}" x2="${n.x + n.w}" y2="${r2(n.y + 42)}" stroke="${tone}" stroke-opacity="0.45"/><text x="${r2(n.x + 10)}" y="${r2(n.y + 57)}" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-mono, monospace)">${esc(fit(n.kerml, 9.5, n.w - 20))}</text>` : '';
      return `<g class="node sysml2-block" data-id="${esc(n.id)}" data-shape="sysml2-block" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + body + accentBar + portSquare + constraintCorner
        + `${st}<text x="${cx}" y="${r2(n.y + (n.st ? 32 : 26))}" text-anchor="middle" class="c-name" fill="var(--um-text)" style="font:600 12.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12.5, n.w - 20))}</text>${km}</g>`;
    },
  },
};
SHAPE['ed-frame'] = Y_SHAPES['ed-frame'];
SHAPE['sysml2-pkg'] = Y_SHAPES['sysml2-pkg'];
for (const [k, S] of Object.entries(Y_SHAPES)) {
  S.ports = (n, side, c = 1) => portsOn(S, n, side, c);
  SHAPE[k] = S;
}

function makeYEdits(defaultNodeType, defaultLineType) {
  return {
    add(model, view, entry, label) {
      const V = yView(model, view);
      if (!V || !Y_OBJ(entry)) return null;
      const text = String(label ?? '').trim() || entry.label || 'Item';
      const type = entry.type || defaultNodeType;
      return [{ op: 'add', element: { id: yNewId(model, type.split('.').pop().toLowerCase()), type, label: text }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = yView(model, view);
      if (!V) return null;
      const type = Y_OBJ(line) && line.type ? line.type : defaultLineType;
      return [{ op: 'add', element: { id: yNewId(model, 'rel'), type, from, to }, view: V.id }];
    },
    remove(model, view, ids, fromModel) {
      const V = yView(model, view);
      if (!V || !Y_ARR(ids).length || !fromModel) return null;
      return ids.map(id => ({ op: 'delete', id }));
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    moveTo(model, view, id, at) {
      const V = yView(model, view);
      if (!V || !Y_OBJ(at)) return null;
      const cur = (V.layout && Object.hasOwn(V.layout, id) && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

/* ============================================================================
   1. ed.timeline — Editorial Chronological Timeline
   ============================================================================ */
const TIMELINE_RULES = {
  'timeline-date': 'milestone should provide a parseable date or numeric timestamp',
  'timeline-order': 'causal link should progress forward in chronological order',
};

function parseTimeVal(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    if (/^-?\d+(\.\d+)?$/.test(raw.trim())) return Number(raw.trim());
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

function timelineLayout(model, view, { pos = {} } = {}) {
  const I = yIndex(model, view);
  const down = view.direction === 'down';
  const items = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const sorted = [...items].sort((a, b) => {
    const ta = parseTimeVal(Y_P(a).date ?? Y_P(a).at), tb = parseTimeVal(Y_P(b).date ?? Y_P(b).at);
    if (ta != null && tb != null && ta !== tb) return ta - tb;
    if (ta != null && tb == null) return -1;
    if (ta == null && tb != null) return 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  const stepPitch = 166, axisPos = 220, padStart = 60;
  const ticks = [];
  const eras = [];
  const nodes = sorted.map((n, i) => {
    const p = Y_P(n), pin = Y_OBJ(pos) && Object.hasOwn(pos, n.id) && Array.isArray(pos[n.id]) ? pos[n.id] : null;
    const rawDate = p.date ?? p.at;
    const sub = Y_HAS(rawDate) ? String(rawDate) : `#${i + 1}`;
    const side = i % 2 === 0 ? -1 : 1;
    const col = pin ? pin[0] : i;
    const d = {
      id: n.id, label: yName(n), sub, type: n.type || 'ed.Milestone', k: 'file', shape: 'ed-card', edKind: 'timeline',
      tone: yTone(p.tone, i), col, row: side < 0 ? 0 : 1,
      aria: `${yNKind(n)} ${yName(n)} (${sub})`,
    };
    const sz = SHAPE['ed-card'].size(d);
    const x = down ? axisPos + side * 120 - (side < 0 ? sz.w : 0) : padStart + col * stepPitch;
    const y = down ? padStart + col * 92 : axisPos + side * 64 - (side < 0 ? sz.h : 0);
    const tx = down ? axisPos : r2(x + sz.w / 2);
    const ty = down ? r2(y + sz.h / 2) : axisPos;
    ticks.push({ tx, ty, cx: r2(x + sz.w / 2), cy: r2(y + (side < 0 ? sz.h : 0)), tone: d.tone, label: sub, isEra: n.type === 'ed.Era' });
    if (n.type === 'ed.Era') {
      eras.push({ label: yName(n), tone: d.tone, pos: down ? y - 16 : x - 16, idx: i });
    }
    return { ...d, ...sz, x: r2(x), y: r2(y) };
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const sx = s.x <= t.x ? s.x + s.w : s.x, tx = s.x <= t.x ? t.x : t.x + t.w;
    const pts = down
      ? [[r2(s.x + s.w / 2), r2(s.y + s.h)], [r2(t.x + t.w / 2), r2(t.y)]]
      : [[r2(sx), r2(s.y + s.h / 2)], [r2(tx), r2(t.y + t.h / 2)]];
    return { ...e, _id: e.id, s, t, p1: pts[0], p2: pts[1], fs: 'R', ts: 'L', pts, label: Y_HAS(e.label) ? String(e.label).trim() : undefined, end: { from: 'none', to: 'arrow' }, aria: yEAria(e, s.label, t.label) };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  const bounds = nodes.length
    ? { x: r2(Math.min(20, x0 - 24)), y: r2(Math.min(20, y0 - 24)), w: r2(Math.max(360, x1 - Math.min(20, x0 - 24) + 32)), h: r2(Math.max(260, y1 - Math.min(20, y0 - 24) + 32)) }
    : { x: 0, y: 0, w: 420, h: 280 };
  edges.forEach(e => placeEdgeLabel(e, nodes, edges, bounds));
  return ySnapGeo({
    nodes,
    edges,
    groups: [],
    families: [],
    byId,
    bounds,
    map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [yLegend('Milestone', 'chronological event', '<polygon points="14,3 19,8 14,13 9,8" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><line x1="2" y1="8" x2="26" y2="8" stroke="var(--um-border-2)"/>')],
    timelineData: { down, axisPos, ticks, eras, bounds },
  }, yGrid(model, view));
}

function timelineDraw(g) {
  const tl = g.timelineData;
  if (!tl) return { under: '', over: '' };
  const b = g.bounds;
  const eraBands = (tl.eras || []).map((er, i) => {
    const next = tl.eras[i + 1];
    const start = Math.max(tl.down ? b.y + 8 : b.x + 8, er.pos);
    const end = next ? next.pos : (tl.down ? b.y + b.h - 8 : b.x + b.w - 8);
    const span = Math.max(48, end - start);
    if (tl.down) {
      return `<rect x="${r2(b.x + 8)}" y="${r2(start)}" width="${r2(b.w - 16)}" height="${r2(span)}" rx="6" fill="color-mix(in srgb, ${er.tone} 7%, transparent)" stroke="color-mix(in srgb, ${er.tone} 25%, transparent)" stroke-dasharray="4 4"/>`
        + `<text x="${r2(b.x + 16)}" y="${r2(start + 15)}" fill="${er.tone}" style="font:700 9.5px var(--um-mono, monospace)">${esc(er.label.toUpperCase())}</text>`;
    }
    return `<rect x="${r2(start)}" y="${r2(b.y + 8)}" width="${r2(span)}" height="${r2(b.h - 16)}" rx="6" fill="color-mix(in srgb, ${er.tone} 7%, transparent)" stroke="color-mix(in srgb, ${er.tone} 25%, transparent)" stroke-dasharray="4 4"/>`
      + `<text x="${r2(start + 10)}" y="${r2(b.y + 22)}" fill="${er.tone}" style="font:700 9.5px var(--um-mono, monospace)">${esc(er.label.toUpperCase())}</text>`;
  }).join('');
  const spine = tl.down
    ? `<line x1="${tl.axisPos}" y1="${b.y + 18}" x2="${tl.axisPos}" y2="${b.y + b.h - 18}" stroke="var(--um-border-2)" stroke-width="2.5"/>`
    : `<line x1="${b.x + 18}" y1="${tl.axisPos}" x2="${b.x + b.w - 18}" y2="${tl.axisPos}" stroke="var(--um-border-2)" stroke-width="2.5"/>`;
  const marks = tl.ticks.map(t => {
    const dm = Y_DIAMOND.out({ x: t.tx - 6, y: t.ty - 6, w: 12, h: 12 }, 0);
    return `<line x1="${t.tx}" y1="${t.ty}" x2="${t.cx}" y2="${t.cy}" stroke="${t.tone}" stroke-dasharray="3 2"/>`
      + `<path d="${dm}" fill="var(--um-panel)" stroke="${t.tone}" stroke-width="2"/>`
      + (t.isEra ? `<circle cx="${t.tx}" cy="${t.ty}" r="9" fill="none" stroke="${t.tone}" stroke-width="1" stroke-dasharray="2 2"/>` : '');
  }).join('');
  return { under: `<g class="ed-timeline">${eraBands}${spine}${marks}</g>`, over: '' };
}

function timelineValidate(model, view) {
  const out = [], I = yIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = Y_P(n), at = I.path.get(id) || 'node';
    if ((n.type === 'ed.Milestone' || n.type === 'ed.Event') && parseTimeVal(p.date ?? p.at) == null) {
      out.push({ level: 'warning', rule: 'timeline-date', path: at, ids: [id], message: `timeline-date: ${yName(n)} has no parseable date/at` });
    }
  });
  I.lines.forEach(e => {
    const a = I.N.get(e.from), b = I.N.get(e.to);
    const ta = a && parseTimeVal(Y_P(a).date ?? Y_P(a).at), tb = b && parseTimeVal(Y_P(b).date ?? Y_P(b).at);
    if (ta != null && tb != null && ta > tb) {
      out.push({ level: 'warning', rule: 'timeline-order', path: I.path.get(e.id) || 'edge', ids: [e.id, e.from, e.to], message: `timeline-order: ${yName(a)} occurs after ${yName(b)}` });
    }
  });
  return out;
}

const ED_TIMELINE = registerDiagramType('ed.timeline', {
  title: 'editorial timeline',
  pack: 'sysml2',
  elements: [{ type: 'ed.Milestone', label: 'Milestone' }, { type: 'ed.Era', label: 'Era' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'ed.Follows', label: 'Follows' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'ed.Milestone': [{ key: 'date', label: 'Date / Time', kind: 'text' }] },
  layout: { run: timelineLayout, rank: false },
  draw: timelineDraw,
  validate: timelineValidate,
  rules: TIMELINE_RULES,
  describe: (model, viewId) => {
    const V = yView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = yIndex(model, V);
    return [`${labelOr(V.title, V.id)}: an editorial timeline of ${yPlural(I.ids.length, 'milestone')}.`,
      ...I.ids.map(id => `${yName(I.N.get(id))} (${yNKind(I.N.get(id)).toLowerCase()}${Y_HAS(Y_P(I.N.get(id)).date ?? Y_P(I.N.get(id)).at) ? `, ${Y_P(I.N.get(id)).date ?? Y_P(I.N.get(id)).at}` : ''}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = yIndex(model, yView(model, view)).N.get(id);
    const d = n && (Y_P(n).date ?? Y_P(n).at);
    return d != null ? [`Date: ${d}`] : [];
  },
  text: () => '',
  motion: {
    archetype: 'timeline-sweep',
    controls: ['playhead'],
    enter(svg, _geo, opts) { return yM_enter(svg, opts, 440); },
    interact: yM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = yM_clamp01(t), reset = u >= 0.999;
      const tl = geo && geo.timelineData, b = (geo && geo.bounds) || { x: 0, y: 0, w: 420, h: 280 };
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const down = Boolean(tl && tl.down);
      const start = (down ? b.y : b.x) + 18, end = (down ? b.y + b.h : b.x + b.w) - 18;
      const playPos = start + u * Math.max(1, end - start);
      if (down) yM_setPlayhead(svg, b.x + 12, playPos, b.x + b.w - 12, playPos, !reset && u > 0.001);
      else yM_setPlayhead(svg, playPos, b.y + 12, playPos, b.y + b.h - 12, !reset && u > 0.001);
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset || !n) { yM_sty(el, 'opacity', '1'); return; }
        const center = down ? (n.y + n.h / 2) : (n.x + n.w / 2);
        const f = yM_clamp01((playPos - center + 36) / 36);
        yM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = reset ? 1 : yM_clamp01((u - (i / Math.max(1, edges.length)) * 0.65) / 0.3);
        yM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: makeYEdits('ed.Milestone', 'ed.Follows'),
});

/* ============================================================================
   2. ed.fishbone — Ishikawa 6M Root Cause Diagram
   ============================================================================ */
const FISHBONE_RULES = {
  'fishbone-effect': 'fishbone diagram should define an Effect (problem statement) head',
  'fishbone-cycle': 'cause hierarchy must not contain cycles',
};

function fishboneLayout(model, view, { pos = {} } = {}) {
  const I = yIndex(model, view);
  const down = view?.direction === 'down';
  const effect = I.ids.map(id => I.N.get(id)).find(n => n.type === 'ed.Effect') || I.ids.map(id => I.N.get(id))[0];
  const cats = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'ed.Category');
  const causes = I.ids.map(id => I.N.get(id)).filter(n => n !== effect && n.type !== 'ed.Category' && n.type !== 'uml.Comment');
  const pairs = Math.max(1, Math.ceil(cats.length / 2));
  const maxCauseW = maxOf(causes.map(c => textW(yName(c), 11) + 48), 175);
  const spineStart = 180, spineY = 230, spineX = 320, ribGap = Math.max(175, Math.min(240, maxCauseW)), spineEnd = spineStart + pairs * ribGap + 60;
  const nodes = [];
  const ribs = [];

  const pinOf = id => (Y_OBJ(pos) && Object.hasOwn(pos, id) ? safePin(pos[id], -200, 200) : null);
  if (effect) {
    const d = { id: effect.id, label: yName(effect), type: effect.type || 'ed.Effect', k: 'file', shape: 'ed-card', edKind: 'effect', tone: 'var(--um-rose)', col: down ? 1 : pairs, row: down ? pairs : 1, aria: `${yNKind(effect)} ${yName(effect)}` };
    const baseSz = SHAPE['ed-card'].size(d);
    const sz = { ...baseSz, w: Math.max(baseSz.w, Math.ceil(textW(d.label, 12) + 46)), h: 48 };
    const ax = down ? r2(spineX - sz.w / 2) : spineEnd;
    const ay = down ? spineEnd : r2(spineY - sz.h / 2);
    const pin = pinOf(effect.id);
    const px = Array.isArray(pin) ? ax + (pin[0] || 0) * 24 : pin && Number.isFinite(pin.x) ? pin.x : ax;
    const py = Array.isArray(pin) ? ay + (pin[1] || 0) * 18 : pin && Number.isFinite(pin.y) ? pin.y : ay;
    nodes.push({ ...d, ...sz, x: r2(px), y: r2(py) });
  }
  cats.forEach((cat, idx) => {
    const sideA = idx % 2 === 0;
    const slot = Math.floor(idx / 2);
    const tone = yTone(Y_P(cat).tone, idx);
    let anchorX, anchorY, tipX, tipY;
    if (down) {
      anchorX = spineX;
      anchorY = spineStart + (slot + 0.65) * ribGap;
      tipX = sideA ? spineX - 138 : spineX + 138;
      tipY = anchorY - 80;
      ribs.push({ x1: r2(tipX), y1: r2(tipY), x2: r2(anchorX), y2: r2(anchorY), tone });
    } else {
      anchorX = spineStart + (slot + 0.65) * ribGap;
      anchorY = spineY;
      tipX = anchorX - 80;
      tipY = sideA ? spineY - 138 : spineY + 138;
      ribs.push({ x1: r2(tipX), y1: r2(tipY), x2: r2(anchorX), y2: r2(anchorY), tone });
    }
    const d = { id: cat.id, label: yName(cat), type: 'ed.Category', k: 'file', shape: 'ed-card', edKind: 'category', tone, col: down ? (sideA ? 0 : 2) : slot, row: down ? slot : (sideA ? 0 : 2), aria: `${yNKind(cat)} ${yName(cat)}` };
    const sz = SHAPE['ed-card'].size(d);
    const ax = down ? r2(sideA ? tipX - sz.w - 6 : tipX + 6) : r2(tipX - sz.w / 2);
    const ay = down ? r2(tipY - sz.h / 2) : r2(sideA ? tipY - sz.h - 4 : tipY + 4);
    const pin = pinOf(cat.id);
    const px = Array.isArray(pin) ? ax + (pin[0] || 0) * 24 : pin && Number.isFinite(pin.x) ? pin.x : ax;
    const py = Array.isArray(pin) ? ay + (pin[1] || 0) * 18 : pin && Number.isFinite(pin.y) ? pin.y : ay;
    nodes.push({ ...d, ...sz, x: r2(px), y: r2(py) });

    const myCauses = causes.filter(c => c.parent === cat.id || Y_P(c).category === cat.id);
    myCauses.forEach((c, ci) => {
      const frac = (ci + 1) / (myCauses.length + 1);
      const rx = r2(tipX + (anchorX - tipX) * frac), ry = r2(tipY + (anchorY - tipY) * frac);
      const cd = { id: c.id, label: yName(c), type: c.type || 'ed.Cause', k: 'file', shape: 'ed-card', edKind: 'cause', tone, col: down ? (sideA ? 0 : 2) : slot, row: down ? slot : (sideA ? 0 : 2), aria: `${yNKind(c)} ${yName(c)}` };
      const csz = { w: Math.max(96, Math.min(180, Math.ceil(textW(yName(c), 11) + 24))), h: 28 };
      const cPin = pinOf(c.id);
      const baseCx = down ? r2(sideA ? rx - csz.w - 14 : rx + 14) : r2(rx - csz.w - 18);
      const baseCy = r2(ry - csz.h + 6);
      const cx = Array.isArray(cPin) ? r2(baseCx + (cPin[0] || 0) * 24) : cPin && Number.isFinite(cPin.x) ? cPin.x : baseCx;
      const cy = Array.isArray(cPin) ? r2(baseCy + (cPin[1] || 0) * 18) : cPin && Number.isFinite(cPin.y) ? cPin.y : baseCy;
      ribs.push({ x1: down ? (sideA ? r2(cx + csz.w) : cx) : r2(cx + csz.w), y1: ry, x2: rx, y2: ry, tone });
      nodes.push({ ...cd, ...csz, x: cx, y: cy });
    });
  });
  // Unattached causes
  causes.filter(c => !nodes.some(n => n.id === c.id)).forEach((c, ci) => {
    const d = { id: c.id, label: yName(c), type: c.type || 'ed.Cause', k: 'file', shape: 'ed-card', edKind: 'cause', tone: 'var(--um-slate)', col: ci, row: 3, aria: `${yNKind(c)} ${yName(c)}` };
    const sz = { w: Math.max(96, Math.min(180, Math.ceil(textW(yName(c), 11) + 24))), h: 28 };
    const pin = pinOf(c.id);
    const ax = down ? spineX + 195 : r2(spineStart + ci * 150);
    const ay = down ? r2(spineStart + ci * 64) : spineY + 195;
    const px = Array.isArray(pin) ? ax + (pin[0] || 0) * 24 : pin && Number.isFinite(pin.x) ? pin.x : ax;
    const py = Array.isArray(pin) ? ay + (pin[1] || 0) * 18 : pin && Number.isFinite(pin.y) ? pin.y : ay;
    nodes.push({ ...d, ...sz, x: r2(px), y: r2(py) });
  });

  const hasOverlap = list => {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) return true;
    }
    return false;
  };
  if (hasOverlap(nodes)) resolveOverlaps(nodes, 8, { axis: 'y' });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const segHitsBox = (a, b, r, pad = 3) => {
    const rx0 = r.x - pad, ry0 = r.y - pad, rx1 = r.x + r.w + pad, ry1 = r.y + r.h + pad;
    if (Math.max(a[0], b[0]) <= rx0 || Math.min(a[0], b[0]) >= rx1 || Math.max(a[1], b[1]) <= ry0 || Math.min(a[1], b[1]) >= ry1) return false;
    if (Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6) return true;
    let t0 = 0, t1 = 1;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    for (const [p, q] of [[-dx, a[0] - rx0], [dx, rx1 - a[0]], [-dy, a[1] - ry0], [dy, ry1 - a[1]]]) {
      const t = q / p;
      if (p < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
    }
    return t0 < t1;
  };
  const hitsOther = (pts, s, t) => {
    for (const o of nodes) {
      if (o === s || o === t) continue;
      for (let i = 1; i < pts.length; i++) {
        if (segHitsBox(pts[i - 1], pts[i], o, 3)) return true;
      }
    }
    return false;
  };
  const validLines = I.lines.filter(e => byId[e.from] && byId[e.to]);
  const inTo = new Map();
  validLines.forEach(e => {
    if (!inTo.has(e.to)) inTo.set(e.to, []);
    inTo.get(e.to).push(e.id);
  });
  inTo.forEach((arr, tid) => {
    const t = byId[tid], tCx = t.x + t.w / 2, tCy = t.y + t.h / 2;
    arr.sort((a, b) => {
      const ea = validLines.find(x => x.id === a), eb = validLines.find(x => x.id === b);
      const sa = byId[ea.from], sb = byId[eb.from];
      if (!down) {
        const aTop = sa.y + sa.h / 2 < tCy, bTop = sb.y + sb.h / 2 < tCy;
        if (aTop !== bTop) return aTop ? -1 : 1;
        return aTop ? ((sb.x + sb.w / 2) - (sa.x + sa.w / 2)) : ((sa.x + sa.w / 2) - (sb.x + sb.w / 2));
      }
      const aLeft = sa.x + sa.w / 2 < tCx, bLeft = sb.x + sb.w / 2 < tCx;
      if (aLeft !== bLeft) return aLeft ? -1 : 1;
      return aLeft ? ((sb.y + sb.h / 2) - (sa.y + sa.h / 2)) : ((sa.y + sa.h / 2) - (sb.y + sb.h / 2));
    });
  });
  const nMinY = minOf(nodes.map(n => n.y), 40), nMaxY = maxOf(nodes.map(n => n.y + n.h), 320);
  const nMinX = minOf(nodes.map(n => n.x), 40), nMaxX = maxOf(nodes.map(n => n.x + n.w), 500);
  const edges = validLines.map((e, ei) => {
    const s = byId[e.from], t = byId[e.to];
    const inList = inTo.get(e.to) || [e.id];
    const slotIdx = Math.max(0, inList.indexOf(e.id));
    const slotFrac = (slotIdx + 1) / (inList.length + 1);
    const candidates = [];
    if (!down) {
      const sCx = r2(s.x + s.w / 2);
      const tEntryY = r2(t.y + 8 + slotFrac * Math.max(8, t.h - 16));
      const syFace = s.y + s.h <= t.y ? r2(s.y + s.h) : s.y >= t.y + t.h ? r2(s.y) : r2(s.y + s.h / 2);
      const goRight = sCx <= t.x;
      const txFace = goRight ? r2(t.x) : r2(t.x + t.w);
      // 1) Spine corridor directly into target face
      if (syFace !== r2(s.y + s.h / 2)) {
        candidates.push([[sCx, syFace], [sCx, tEntryY], [txFace, tEntryY]]);
      } else {
        const mx = r2(s.x + s.w + 14 + (ei % 4) * 8);
        candidates.push([[r2(s.x + s.w), syFace], [mx, syFace], [mx, tEntryY], [txFace, tEntryY]]);
      }
      // 2) Outer top/bottom detour corridors
      const topY = r2(nMinY - 22 - ei * 14);
      const botY = r2(nMaxY + 22 + ei * 14);
      const xIn = goRight ? r2(t.x - 16 - (ei % 3) * 8) : r2(t.x + t.w + 16 + (ei % 3) * 8);
      candidates.push([[sCx, r2(s.y)], [sCx, topY], [xIn, topY], [xIn, tEntryY], [txFace, tEntryY]]);
      candidates.push([[sCx, r2(s.y + s.h)], [sCx, botY], [xIn, botY], [xIn, tEntryY], [txFace, tEntryY]]);
    } else {
      const sCy = r2(s.y + s.h / 2);
      const tEntryX = r2(t.x + 8 + slotFrac * Math.max(8, t.w - 16));
      const sxFace = s.x + s.w <= t.x ? r2(s.x + s.w) : s.x >= t.x + t.w ? r2(s.x) : r2(s.x + s.w / 2);
      const goDown = sCy <= t.y;
      const tyFace = goDown ? r2(t.y) : r2(t.y + t.h);
      if (sxFace !== r2(s.x + s.w / 2)) {
        candidates.push([[sxFace, sCy], [tEntryX, sCy], [tEntryX, tyFace]]);
      }
      const leftX = r2(nMinX - 22 - ei * 14);
      const rightX = r2(nMaxX + 22 + ei * 14);
      const yIn = goDown ? r2(t.y - 16 - (ei % 3) * 8) : r2(t.y + t.h + 16 + (ei % 3) * 8);
      candidates.push([[r2(s.x), sCy], [leftX, sCy], [leftX, yIn], [tEntryX, yIn], [tEntryX, tyFace]]);
      candidates.push([[r2(s.x + s.w), sCy], [rightX, sCy], [rightX, yIn], [tEntryX, yIn], [tEntryX, tyFace]]);
    }
    const pts = candidates.find(c => !hitsOther(c, s, t)) || candidates[candidates.length - 1] || [[r2(s.x + s.w / 2), r2(s.y + s.h / 2)], [r2(t.x + t.w / 2), r2(t.y + t.h / 2)]];
    const p1 = pts[0], p2 = pts[pts.length - 1];
    return { ...e, _id: e.id, s, t, p1, p2, fs: down ? 'B' : 'R', ts: down ? 'T' : 'L', pts, label: Y_HAS(e.label) ? String(e.label).trim() : undefined, end: { from: 'none', to: 'arrow' }, aria: yEAria(e, s.label, t.label) };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  edges.forEach(e => (e.pts || []).forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }));
  const bounds = nodes.length ? { x: r2(x0 - 24), y: r2(y0 - 24), w: r2(x1 - x0 + 48), h: r2(y1 - y0 + 48) } : { x: 0, y: 0, w: 480, h: 320 };
  edges.forEach(e => placeEdgeLabel(e, nodes, edges, bounds));
  const spine = down ? { x1: spineX, y1: spineStart, x2: spineX, y2: spineEnd } : { x1: spineStart, y1: spineY, x2: spineEnd, y2: spineY };
  return ySnapGeo({
    nodes,
    edges,
    groups: [],
    families: [],
    byId,
    bounds,
    map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      yLegend('Effect', 'root problem head', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-rose-f)" stroke="var(--um-rose)"/>'),
      yLegend('Category', 'Ishikawa 6M rib', '<line x1="4" y1="2" x2="22" y2="14" stroke="var(--um-cyan)" stroke-width="1.6"/>'),
    ],
    fishbone: { ...spine, ribs },
  }, yGrid(model, view));
}

function fishboneDraw(g) {
  const fb = g.fishbone;
  if (!fb) return { under: '', over: '' };
  const spine = `<line x1="${fb.x1}" y1="${fb.y1}" x2="${fb.x2}" y2="${fb.y2}" stroke="var(--um-text)" stroke-width="2.6"/>`;
  const ribs = fb.ribs.map(r => `<line x1="${r.x1}" y1="${r.y1}" x2="${r.x2}" y2="${r.y2}" stroke="${r.tone}" stroke-width="1.6"/>`).join('');
  return { under: `<g class="ed-fishbone">${spine}${ribs}</g>`, over: '' };
}

function fishboneValidate(model, view) {
  const out = [], I = yIndex(model, view);
  if (!I.ids.some(id => I.N.get(id).type === 'ed.Effect')) {
    out.push({ level: 'warning', rule: 'fishbone-effect', path: 'view.nodeIds', ids: I.ids, message: 'fishbone-effect: no ed.Effect head node present' });
  }
  return out;
}

const ED_FISHBONE = registerDiagramType('ed.fishbone', {
  title: 'Ishikawa fishbone diagram',
  pack: 'sysml2',
  elements: [
    { type: 'ed.Effect', label: 'Effect' },
    { type: 'ed.Category', label: 'Category' },
    { type: 'ed.Cause', label: 'Cause' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'ed.Causes', label: 'Causes' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'ed.Cause': [{ key: 'category', label: 'Category id', kind: 'text' }] },
  layout: { run: fishboneLayout, rank: false },
  draw: fishboneDraw,
  validate: fishboneValidate,
  rules: FISHBONE_RULES,
  describe: (model, viewId) => {
    const V = yView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = yIndex(model, V);
    return [`${labelOr(V.title, V.id)}: an Ishikawa fishbone diagram of ${yPlural(I.ids.length, 'element')}.`,
      ...I.ids.map(id => `${yName(I.N.get(id))} (${yNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = yIndex(model, yView(model, view)).N.get(id);
    return n && n.parent ? [`Parent: ${n.parent}`] : [];
  },
  text: () => '',
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return yM_enter(svg, opts, 440); },
    interact: yM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = yM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.ed-fishbone line').forEach((el, i) => {
        const f = reset ? 1 : yM_clamp01((u - (i === 0 ? 0 : 0.15 + i * 0.05)) / 0.35);
        yM_sty(el, 'opacity', reset ? '' : String(r2(0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const n = byId.get(el.getAttribute('data-id'));
        const w = n && n.type === 'ed.Effect' ? 0 : n && n.type === 'ed.Category' ? 0.22 : 0.42 + (i / Math.max(1, nodes.length)) * 0.25;
        const f = reset ? 1 : yM_clamp01((u - w) / 0.35);
        yM_sty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = reset ? 1 : yM_clamp01((u - 0.3 - (i / Math.max(1, edges.length)) * 0.35) / 0.3);
        yM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: makeYEdits('ed.Cause', 'ed.Causes'),
});

/* ============================================================================
   3. ed.freeform — Canvas Sketch / Whiteboard Mode
   ============================================================================ */
const FREEFORM_RULES = {
  'freeform-bounds': 'whiteboard node x, y, w, h must be finite numbers when provided',
};

function freeformLayout(model, view, { pos = {} } = {}) {
  const I = yIndex(model, view);
  const down = view.direction === 'down';
  const frames = I.ids.filter(id => I.N.get(id).type === 'ed.Frame');
  const frameSet = new Set(frames);
  const items = I.ids.filter(id => !frameSet.has(id));
  const nodes = items.map((id, i) => {
    const n = I.N.get(id), p = Y_P(n), pin = Y_OBJ(pos) && Object.hasOwn(pos, id) ? safePin(pos[id], -200, 200) : null;
    const isCard = n.type === 'ed.Card';
    const shape = isCard ? 'ed-card' : 'ed-sticky';
    const d = {
      id, label: yName(n), type: n.type || 'ed.Sticky', k: 'file', shape,
      ...(isCard ? { edKind: 'window' } : { stickyTone: p.tone, stickyIdx: i }),
      tone: yTone(p.tone, i), w: safeNum(p.w, undefined, 96, 600), h: safeNum(p.h, undefined, 48, 480), aria: `${yNKind(n)} ${yName(n)}`,
    };
    const sz = SHAPE[shape].size(d);
    const col = Array.isArray(pin) ? pin[0] : (down ? Math.floor(i / 3) : i % 3);
    const row = Array.isArray(pin) ? pin[1] : (down ? i % 3 : Math.floor(i / 3));
    const px = safeNum(p.x, undefined, -1e4, 1e4);
    const py = safeNum(p.y, undefined, -1e4, 1e4);
    const x = Array.isArray(pin) ? (px ?? 40) + pin[0] * 24 : (pin ? pin.x : (px ?? 40 + col * 190));
    const y = Array.isArray(pin) ? (py ?? 40) + pin[1] * 24 : (pin ? pin.y : (py ?? 40 + row * 120));
    return { ...d, ...sz, x: r2(x), y: r2(y), col, row };
  });
  const hasFFOverlap = list => {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) return true;
    }
    return false;
  };
  if (hasFFOverlap(nodes)) resolveOverlaps(nodes, 10);
  const families = frames.map((fid, i) => {
    const f = I.N.get(fid), kids = nodes.filter(n => I.N.get(n.id).parent === fid);
    const x = kids.length ? minOf(kids.map(k => k.x), 24) - 16 : 24 + i * 220;
    const y = kids.length ? minOf(kids.map(k => k.y), 24) - 32 : 24;
    const maxX = kids.length ? maxOf(kids.map(k => k.x + k.w), x + 200) + 16 : x + 200;
    const maxY = kids.length ? maxOf(kids.map(k => k.y + k.h), y + 160) + 16 : y + 160;
    return { id: fid, label: yName(f), title: yName(f), shape: 'ed-frame', nodeIds: kids.map(k => k.id), x: r2(x), y: r2(y), w: r2(maxX - x), h: r2(maxY - y) };
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  families.forEach(f => { byId[f.id] = f; });
  const clipBox = (n, ux, uy) => {
    const hw = Math.max(1, n.w / 2), hh = Math.max(1, n.h / 2);
    const sx = Math.abs(ux) > 1e-6 ? hw / Math.abs(ux) : Infinity;
    const sy = Math.abs(uy) > 1e-6 ? hh / Math.abs(uy) : Infinity;
    const k = Math.min(sx, sy);
    return [r2(n.x + hw + ux * k), r2(n.y + hh + uy * k)];
  };
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const ax = s.x + s.w / 2, ay = s.y + s.h / 2, bx = t.x + t.w / 2, by = t.y + t.h / 2;
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const ux = (bx - ax) / len, uy = (by - ay) / len;
    const pts = s === t ? [[r2(s.x + s.w), r2(ay)], [r2(s.x + s.w + 22), r2(ay)], [r2(s.x + s.w + 22), r2(s.y - 16)], [r2(ax), r2(s.y)]] : [clipBox(s, ux, uy), clipBox(t, -ux, -uy)];
    const fs = Math.abs(ux) >= Math.abs(uy) ? (ux >= 0 ? 'R' : 'L') : (uy >= 0 ? 'B' : 'T');
    const ts = fs === 'R' ? 'L' : fs === 'L' ? 'R' : fs === 'B' ? 'T' : 'B';
    return { ...e, _id: e.id, s, t, p1: pts[0], p2: pts[pts.length - 1], fs, ts, pts, label: Y_HAS(e.label) ? String(e.label).trim() : undefined, end: { from: 'none', to: 'arrow' }, aria: yEAria(e, s.label, t.label) };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  [...nodes, ...families].forEach(b => { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });
  const bounds = Number.isFinite(x0) ? { x: r2(x0 - 24), y: r2(y0 - 24), w: r2(x1 - x0 + 48), h: r2(y1 - y0 + 48) } : { x: 0, y: 0, w: 420, h: 280 };
  edges.forEach(e => placeEdgeLabel(e, nodes, edges, bounds));
  return ySnapGeo({
    nodes,
    edges,
    groups: [],
    families,
    byId,
    bounds,
    map: false,
    order: [...families.map(f => f.id), ...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [yLegend('Sticky note', 'freeform whiteboard note', '<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-amber-f)" stroke="var(--um-amber)"/>')],
  }, yGrid(model, view));
}

function freeformValidate(model, view) {
  const out = [], I = yIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = Y_P(n), at = I.path.get(id) || 'node';
    ['x', 'y', 'w', 'h'].forEach(k => {
      if (p[k] != null && (typeof p[k] !== 'number' || !Number.isFinite(p[k]))) {
        out.push({ level: 'error', rule: 'freeform-bounds', path: `${at}.props.${k}`, ids: [id], message: `freeform-bounds: ${yName(n)} ${k} must be a finite number` });
      }
    });
  });
  return out;
}

const ED_FREEFORM = registerDiagramType('ed.freeform', {
  title: 'freeform whiteboard',
  pack: 'sysml2',
  elements: [
    { type: 'ed.Sticky', label: 'Sticky' },
    { type: 'ed.Card', label: 'Card' },
    { type: 'ed.Frame', label: 'Frame' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'ed.Connector', label: 'Connector' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'ed.Sticky': [{ key: 'x', label: 'X', kind: 'number' }, { key: 'y', label: 'Y', kind: 'number' }, { key: 'tone', label: 'Tone', kind: 'text' }],
  },
  layout: { run: freeformLayout, rank: false },
  validate: freeformValidate,
  rules: FREEFORM_RULES,
  describe: (model, viewId) => {
    const V = yView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = yIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a freeform whiteboard of ${yPlural(I.ids.length, 'item')}.`,
      ...I.ids.map(id => `${yName(I.N.get(id))} (${yNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = yIndex(model, yView(model, view)).N.get(id);
    const p = n ? Y_P(n) : {};
    return p.x != null || p.y != null ? [`Position: (${Y_NUM(p.x, 0)}, ${Y_NUM(p.y, 0)})`] : [];
  },
  text: () => '',
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return yM_enter(svg, opts, 420); },
    interact: yM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = yM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : yM_clamp01((u - p * 0.55) / 0.35);
        yM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = reset ? 1 : yM_clamp01((u - (i / Math.max(1, edges.length)) * 0.5) / 0.4);
        yM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: makeYEdits('ed.Sticky', 'ed.Connector'),
});

/* ============================================================================
   4. sysml.v2 — SysML v2 KerML Alignment & Requirement Traceability Matrix
   ============================================================================ */
const SYSML2_RULES = {
  'sysml2-kerml': 'KerML textual snippet should align with a valid SysML v2 keyword (part/requirement/action/port/constraint/package/satisfy/verify)',
  'sysml2-satisfy': 'sysml2.Satisfy must target a RequirementDef or RequirementUsage',
  'sysml2-verify': 'sysml2.Verify must target a RequirementDef or RequirementUsage',
  'sysml2-specialize-cycle': 'specialization (:>) hierarchy must not form a cycle',
  'sysml2-req-id': 'requirement reqId values must be unique',
};

const SYSML2_KW = Object.freeze(Object.assign(Object.create(null), {
  'sysml2.PartDef': ['part def', 'var(--um-cyan)'],
  'sysml2.PartUsage': ['part', 'var(--um-cyan)'],
  'sysml2.RequirementDef': ['requirement def', 'var(--um-violet)'],
  'sysml2.RequirementUsage': ['requirement', 'var(--um-violet)'],
  'sysml2.ActionDef': ['action def', 'var(--um-green)'],
  'sysml2.ActionUsage': ['action', 'var(--um-green)'],
  'sysml2.Action': ['action', 'var(--um-green)'],
  'sysml2.PortDef': ['port def', 'var(--um-amber)'],
  'sysml2.PortUsage': ['port', 'var(--um-amber)'],
  'sysml2.Port': ['port', 'var(--um-amber)'],
  'sysml2.ConstraintDef': ['constraint def', 'var(--um-orange)'],
  'sysml2.ConstraintUsage': ['constraint', 'var(--um-orange)'],
  'sysml2.Constraint': ['constraint', 'var(--um-orange)'],
  'sysml2.VerificationCase': ['verification def', 'var(--um-green)'],
  'sysml2.Package': ['package', 'var(--um-slate)'],
}));

function sysml2Boxes(model, view) {
  const I = yIndex(model, view);
  const pkgs = new Set(I.ids.filter(id => I.N.get(id).type === 'sysml2.Package'));
  const kids = new Map([...pkgs].map(p => [p, []]));
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if (n.parent && pkgs.has(n.parent) && id !== n.parent) kids.get(n.parent).push(id);
  });
  return [...pkgs].filter(p => kids.get(p).length > 0).map(p => ({
    id: p, label: yName(I.N.get(p)), title: `package ${yName(I.N.get(p))}`, shape: 'sysml2-pkg', head: 16,
    nodeIds: kids.get(p).filter(k => !pkgs.has(k) || kids.get(k).length === 0),
  }));
}

function sysml2Layout({ model, view, pos, memo }) {
  const I = yIndex(model, view);
  const boxes = sysml2Boxes(model, view);
  const boxIds = new Set(boxes.map(b => b.id));
  const P = id => (Y_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids.filter(id => !boxIds.has(id)).map(id => {
    const n = I.N.get(id), p = Y_P(n), t = n.type || 'sysml2.PartDef';
    const [kw, tone] = Object.hasOwn(SYSML2_KW, t) ? SYSML2_KW[t] : ['part', 'var(--um-cyan)'];
    const kerml = Y_HAS(p.kerml) ? String(p.kerml) : `${kw} ${yName(n)}${Y_HAS(p.reqId) ? ` <${p.reqId}>` : ''}`;
    const isDef = /Def$|VerificationCase$/.test(t);
    const sysmlKind = t === 'sysml2.ActionUsage' || t === 'sysml2.Action'
      ? 'action-usage'
      : /Port/.test(t)
        ? 'port'
        : /Constraint/.test(t)
          ? 'constraint'
          : 'part';
    const d = {
      id,
      label: yName(n),
      st: `«${kw}»`,
      kerml,
      type: t,
      isDef,
      sysmlKind,
      kind: 'file',
      shape: 'sysml2-block',
      tone,
      col: P(id)[0],
      row: P(id)[1],
      aria: `${yNKind(n)} ${yName(n)}${Y_HAS(p.reqId) ? `, ${p.reqId}` : ''}`,
    };
    return { ...d, ...SHAPE['sysml2-block'].size(d) };
  });
  const edges = I.lines.map(e => {
    const isSpec = e.type === 'sysml2.Specialize' || e.type === 'sysml2.Redefine';
    const isTrace = e.type === 'sysml2.Satisfy' || e.type === 'sysml2.Verify';
    return {
      id: e.id,
      _id: e.id,
      type: e.type || 'sysml2.Connect',
      from: e.from,
      to: e.to,
      label: Y_HAS(e.label) ? String(e.label).trim() : isTrace ? `«${e.type.split('.').pop().toLowerCase()}»` : isSpec ? ':>' : undefined,
      end: isSpec ? { from: 'none', to: 'triangle' } : isTrace ? { from: 'none', to: 'open', dashed: true } : { from: 'none', to: 'arrow' },
      aria: yEAria(e, yName(I.N.get(e.from) || { id: e.from }), yName(I.N.get(e.to) || { id: e.to })),
    };
  });
  const g = layoutTyped({
    nodes,
    edges,
    ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 56,
    rgap: 56,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  // Build traceability matrix rows for draw.over/under
  const reqs = I.ids.map(id => I.N.get(id)).filter(n => n.type === 'sysml2.RequirementDef' || n.type === 'sysml2.RequirementUsage');
  const matrixRows = reqs.map(r => {
    const satisfiedBy = I.lines.filter(e => e.type === 'sysml2.Satisfy' && e.to === r.id).map(e => yName(I.N.get(e.from) || { id: e.from }));
    const verifiedBy = I.lines.filter(e => e.type === 'sysml2.Verify' && e.to === r.id).map(e => yName(I.N.get(e.from) || { id: e.from }));
    return { req: yName(r), reqId: Y_P(r).reqId || r.id, satisfiedBy, verifiedBy };
  });
  const matrixH = matrixRows.length ? 36 + matrixRows.length * 20 : 0;
  const bounds = { ...g.bounds, h: r2(g.bounds.h + matrixH) };
  return ySnapGeo({
    ...g,
    bounds,
    groups: [],
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      yLegend('Part / Action', 'SysML v2 structural/behavioral def', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      yLegend('Requirement', 'SysML v2 requirement', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-violet-f)" stroke="var(--um-violet)"/>'),
      yLegend('Satisfy / Verify', 'traceability link', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-muted)" stroke-dasharray="3 2" stroke-width="1.4"/>'),
    ],
    sysml2Matrix: { rows: matrixRows, y: r2(g.bounds.y + g.bounds.h + 8), x: g.bounds.x + 12, w: Math.max(320, g.bounds.w - 24) },
  }, yGrid(model, view));
}

function sysml2Draw(g) {
  const mx = g.sysml2Matrix;
  if (!mx || !mx.rows.length) return { under: '', over: '' };
  const h = 28 + mx.rows.length * 20;
  const rows = mx.rows.map((r, i) => {
    const ry = r2(mx.y + 34 + i * 20);
    const sat = r.satisfiedBy.length ? r.satisfiedBy.join(', ') : '—';
    const ver = r.verifiedBy.length ? r.verifiedBy.join(', ') : '—';
    return `<text x="${mx.x + 10}" y="${ry}" fill="var(--um-text)" style="font:600 10px var(--um-mono, monospace)">${esc(`${r.reqId}: ${r.req}`)}</text>`
      + `<text x="${r2(mx.x + mx.w * 0.48)}" y="${ry}" fill="var(--um-cyan)" style="font:500 10px var(--um-mono, monospace)">${esc(`sat: ${sat}`)}</text>`
      + `<text x="${r2(mx.x + mx.w * 0.74)}" y="${ry}" fill="var(--um-green)" style="font:500 10px var(--um-mono, monospace)">${esc(`ver: ${ver}`)}</text>`;
  }).join('');
  return {
    under: `<g class="sysml2-matrix"><rect x="${mx.x}" y="${mx.y}" width="${mx.w}" height="${h}" rx="6" fill="var(--um-panel-2)" stroke="var(--um-border)"/>`
      + `<text x="${mx.x + 10}" y="${mx.y + 16}" fill="var(--um-muted)" style="font:700 10px var(--um-mono, monospace)">TRACEABILITY MATRIX (KerML)</text>${rows}</g>`,
    over: '',
  };
}

function sysml2Validate(model, view) {
  const out = [], I = yIndex(model, view);
  const reqIds = new Map(), adj = new Map();
  const isReq = n => n && (n.type === 'sysml2.RequirementDef' || n.type === 'sysml2.RequirementUsage');
  I.ids.forEach(id => {
    const n = I.N.get(id), p = Y_P(n), at = I.path.get(id) || 'node';
    if (Y_HAS(p.kerml) && !/^\s*(part|requirement|action|port|constraint|verification|package|attribute|item|flow|connect|satisfy|verify)\b/.test(String(p.kerml))) {
      out.push({ level: 'warning', rule: 'sysml2-kerml', path: `${at}.props.kerml`, ids: [id], message: `sysml2-kerml: KerML text ${jsonText(p.kerml)} does not start with a recognized SysML v2 keyword` });
    }
    if (isReq(n) && Y_HAS(p.reqId)) {
      const k = String(p.reqId).trim();
      if (reqIds.has(k)) out.push({ level: 'warning', rule: 'sysml2-req-id', path: `${at}.props.reqId`, ids: [id, reqIds.get(k)], message: `sysml2-req-id: duplicate reqId ${jsonText(k)}` });
      else reqIds.set(k, id);
    }
  });
  I.lines.forEach(e => {
    const at = I.path.get(e.id) || 'edge', tgt = I.N.get(e.to);
    if (e.type === 'sysml2.Satisfy' && !isReq(tgt)) {
      out.push({ level: 'error', rule: 'sysml2-satisfy', path: at, ids: [e.id, e.to], message: `sysml2-satisfy: satisfy target ${yName(tgt || { id: e.to })} is not a requirement` });
    }
    if (e.type === 'sysml2.Verify' && !isReq(tgt)) {
      out.push({ level: 'error', rule: 'sysml2-verify', path: at, ids: [e.id, e.to], message: `sysml2-verify: verify target ${yName(tgt || { id: e.to })} is not a requirement` });
    }
    if (e.type === 'sysml2.Specialize') {
      if (!adj.has(e.from)) adj.set(e.from, []);
      adj.get(e.from).push(e);
    }
  });
  const st = new Map();
  for (const id of I.ids) {
    if (st.has(id)) continue;
    const stack = [[id, 0]];
    st.set(id, 1);
    while (stack.length) {
      const top = stack[stack.length - 1], list = adj.get(top[0]) || [];
      if (top[1] >= list.length) { st.set(top[0], 2); stack.pop(); continue; }
      const e = list[top[1]++];
      if (st.get(e.to) === 1) {
        out.push({ level: 'error', rule: 'sysml2-specialize-cycle', path: I.path.get(e.id) || 'edge', ids: [e.id, top[0], e.to], message: `sysml2-specialize-cycle: specialization cycle at ${yName(I.N.get(e.to))}` });
      } else if (!st.has(e.to)) {
        st.set(e.to, 1);
        stack.push([e.to, 0]);
      }
    }
  }
  return out;
}

const SYSML_V2 = registerDiagramType('sysml.v2', {
  title: 'SysML v2 KerML & traceability',
  pack: 'sysml2',
  elements: [
    { type: 'sysml2.PartDef', label: 'Part def' },
    { type: 'sysml2.PartUsage', label: 'Part usage' },
    { type: 'sysml2.RequirementDef', label: 'Requirement def' },
    { type: 'sysml2.RequirementUsage', label: 'Requirement usage' },
    { type: 'sysml2.ActionDef', label: 'Action def' },
    { type: 'sysml2.PortDef', label: 'Port def' },
    { type: 'sysml2.ConstraintDef', label: 'Constraint def' },
    { type: 'sysml2.VerificationCase', label: 'Verification case' },
    { type: 'sysml2.Package', label: 'Package' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'sysml2.Satisfy', label: 'Satisfy' },
    { type: 'sysml2.Verify', label: 'Verify' },
    { type: 'sysml2.Specialize', label: 'Specialize (:>)' },
    { type: 'sysml2.Redefine', label: 'Redefine (:>>)' },
    { type: 'sysml2.Connect', label: 'Connect' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'sysml2.RequirementDef': [{ key: 'reqId', label: 'Req ID', kind: 'text' }, { key: 'kerml', label: 'KerML text', kind: 'text' }],
    'sysml2.PartDef': [{ key: 'kerml', label: 'KerML text', kind: 'text' }],
  },
  boxes: sysml2Boxes,
  layout: sysml2Layout,
  draw: sysml2Draw,
  validate: sysml2Validate,
  rules: SYSML2_RULES,
  describe: (model, viewId) => {
    const V = yView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = yIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a SysML v2 KerML diagram of ${yPlural(I.ids.length, 'element')} and ${yPlural(I.lines.length, 'relationship')}.`,
      ...I.ids.map(id => `${yName(I.N.get(id))} (${yNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = yIndex(model, yView(model, view)).N.get(id);
    if (!n) return [];
    const p = Y_P(n);
    return [p.reqId ? `reqId: ${p.reqId}` : '', p.kerml ? `kerml: ${p.kerml}` : ''].filter(Boolean);
  },
  text: () => '',
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return yM_enter(svg, opts, 450); },
    interact(svg, geo, targetId, active) {
      if (!svg) return;
      if (!active || !targetId) {
        svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
          el.classList.remove('um-wave');
          yM_sty(el, 'opacity', '');
        });
        return;
      }
      const edges = (geo && geo.edges) || [];
      const nbrs = new Set([targetId]);
      edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id');
        el.classList.toggle('um-wave', id === targetId);
        yM_sty(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        yM_sty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.2');
      });
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = yM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.family').forEach((el, i) => {
        const f = reset ? 1 : yM_clamp01((u - i * 0.08) / 0.45);
        yM_sty(el, 'opacity', String(r2(reset ? 1 : 0.28 + 0.72 * f)));
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : yM_clamp01((u - p * 0.55) / 0.35);
        yM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = reset ? 1 : yM_clamp01((u - 0.25 - (i / Math.max(1, edges.length)) * 0.45) / 0.3);
        yM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: makeYEdits('sysml2.PartDef', 'sysml2.Connect'),
});

/* ============================================================================
   Phase 4 Additions (+9 types: sysml2.* & sys.*)
   All top-level identifiers strictly use prefix SYSML2_P4_.
   Zero literal colors; deterministic layout/motion; zero network calls.
   ============================================================================ */

const SYSML2_P4_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const SYSML2_P4_ARR = x => (Array.isArray(x) ? x : []);
const SYSML2_P4_HAS = x => x != null && String(x).trim() !== '';
const SYSML2_P4_P = x => (SYSML2_P4_OBJ(x && x.props) ? x.props : {});
const SYSML2_P4_NUM = (x, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
// a node's path in the model, as validate() reports it: nodes[i] and the field, else 'nodes' for one that is no model node
const SYSML2_NODE_PATH = (model, id, tail = '') => { const i = (Array.isArray(model && model.nodes) ? model.nodes : []).findIndex(n => n && n.id === id); return i < 0 ? 'nodes' : `nodes[${i}]${tail}`; };
const SYSML2_P4_PLURAL = (k, w) => countOf(k, w);
const SYSML2_P4_TONES = ['var(--um-cyan)', 'var(--um-green)', 'var(--um-violet)', 'var(--um-amber)', 'var(--um-rose)', 'var(--um-orange)'];
const SYSML2_P4_TONE = (t, i = 0) =>
  typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)
    ? `var(--um-${t})`
    : SYSML2_P4_TONES[((i % SYSML2_P4_TONES.length) + SYSML2_P4_TONES.length) % SYSML2_P4_TONES.length];

const SYSML2_P4_IDX = model => {
  const at = new Map(), edges = [];
  SYSML2_P4_ARR(model && model.nodes).forEach(n => { if (SYSML2_P4_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  SYSML2_P4_ARR(model && model.edges).forEach(e => { if (SYSML2_P4_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const SYSML2_P4_VIEW = (model, view) =>
  (SYSML2_P4_OBJ(view) ? view : SYSML2_P4_ARR(model && model.views).find(v => SYSML2_P4_OBJ(v) && v.id === view)) || null;
const SYSML2_P4_EDGELIST = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const SYSML2_P4_WORD = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const SYSML2_P4_LINEWORD = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const SYSML2_P4_WORDHOOK = untyped => (model, id) => {
  const n = SYSML2_P4_IDX(model).at.get(id);
  return n ? SYSML2_P4_WORD(untyped, n) : null;
};
const SYSML2_P4_ROWSHOOK = keys => (model, _view, id) => {
  const n = SYSML2_P4_IDX(model).at.get(id);
  if (!n) return null;
  const p = SYSML2_P4_P(n);
  const rows = keys.filter(k => p[k] != null && String(p[k]).trim() !== '').map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return rows.length ? rows : null;
};
const SYSML2_P4_TEXTHOOK = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...SYSML2_P4_IDX(model).edges];
  const e = edges.find(x => SYSML2_P4_OBJ(x) && (x.id === id || x._id === id));
  return e && SYSML2_P4_HAS(e.label) ? String(e.label).trim() : null;
};
const SYSML2_P4_FREEID = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'item').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'item';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const SYSML2_P4_GRIDVAL = (model, view) => (view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0);
const SYSML2_P4_SNAP = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
const SYSML2_P4_SNAPBOX = (b, g) => (!g ? b : { ...b, x: SYSML2_P4_SNAP(b.x, g), y: SYSML2_P4_SNAP(b.y, g), w: Math.max(g, SYSML2_P4_SNAP(b.w, g)), h: Math.max(g, SYSML2_P4_SNAP(b.h, g)) });
const SYSML2_P4_SNAPGEO = (geo, g) => {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => SYSML2_P4_SNAPBOX(n, g));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const families = SYSML2_P4_ARR(geo.families).map(f => SYSML2_P4_SNAPBOX(f, g));
  const edges = SYSML2_P4_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [SYSML2_P4_SNAP(x, g), SYSML2_P4_SNAP(y, g)]) } : {}),
    ...(e.lbl ? { lbl: SYSML2_P4_SNAPBOX(e.lbl, g) } : {}),
  }));
  const bounds = SYSML2_P4_SNAPBOX(geo.bounds, g);
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: SYSML2_P4_SNAP(n.x + n.w / 2, g), y: SYSML2_P4_SNAP(n.y + n.h / 2, g) }));
  return { ...geo, nodes, byId, families, edges, bounds, slots };
};
const SYSML2_P4_MIRRORGEO = (geo, dir) => {
  if (dir !== 'left' && dir !== 'up') return geo;
  const b = geo.bounds || { x: 0, y: 0, w: 400, h: 300 };
  const fx = dir === 'left';
  const mx = (x, w = 0) => (fx ? r2(b.x + (b.x + b.w - (x + w))) : x);
  const my = (y, h = 0) => (!fx ? r2(b.y + (b.y + b.h - (y + h))) : y);
  const swapS = s => (fx ? (s === 'L' ? 'R' : s === 'R' ? 'L' : s) : (s === 'T' ? 'B' : s === 'B' ? 'T' : s));
  const nodes = geo.nodes.map(n => ({ ...n, x: mx(n.x, n.w), y: my(n.y, n.h) }));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const families = SYSML2_P4_ARR(geo.families).map(f => ({ ...f, x: mx(f.x, f.w), y: my(f.y, f.h) }));
  const edges = SYSML2_P4_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    fs: swapS(e.fs),
    ts: swapS(e.ts),
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [mx(x, 0), my(y, 0)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: mx(e.lbl.x, e.lbl.w), y: my(e.lbl.y, e.lbl.h) } } : {}),
  }));
  return { ...geo, nodes, byId, families, edges };
};
const SYSML2_P4_LEG = (svg, name, says) =>
  `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const SYSML2_P4_BOUNDS = (nodes, families = [], pad = 24) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  families.forEach(f => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x + f.w); y1 = Math.max(y1, f.y + f.h); });
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 360, h: 220 };
  return { x: r2(x0 - pad), y: r2(y0 - pad), w: r2(x1 - x0 + 2 * pad), h: r2(y1 - y0 + 2 * pad) };
};
const SYSML2_P4_EARIA = (untypedL, e, sNode, tNode) => {
  const lw = SYSML2_P4_LINEWORD(untypedL, e);
  const lbl = SYSML2_P4_HAS(e && e.label) ? ` ${String(e.label).trim()}` : '';
  return `${lw}${lbl} from ${elName(sNode || { id: e.from })} to ${elName(tNode || { id: e.to })}`;
};

function SYSML2_P4_EDITS(defaultNodeType, defaultLineType, allowedNodes = null) {
  return {
    add(model, view, entry, label, at) {
      const V = SYSML2_P4_VIEW(model, view);
      if (!V || !SYSML2_P4_OBJ(entry)) return null;
      const type = entry.type || defaultNodeType;
      const id = SYSML2_P4_FREEID(model, type.split('.').pop());
      const text = SYSML2_P4_HAS(label) ? String(label).trim() : (entry.label || kindWord(type));
      const sel = SYSML2_P4_ARR(at && at.sel).find(Boolean);
      const I = SYSML2_P4_IDX(model);
      const parent = sel && I.at.has(sel) && (!allowedNodes || allowedNodes.has(I.at.get(sel).type)) ? sel : undefined;
      return [{ op: 'add', element: { id, type, label: text, ...(SYSML2_P4_OBJ(entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = SYSML2_P4_VIEW(model, view);
      if (!V) return null;
      const I = SYSML2_P4_IDX(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must exist in the model' };
      const type = SYSML2_P4_OBJ(line) && line.type ? line.type : defaultLineType;
      const id = SYSML2_P4_FREEID(model, `${from}-${to}`);
      return [{ op: 'add', element: { id, type, from, to, ...(SYSML2_P4_OBJ(line) && SYSML2_P4_HAS(line.label) ? { label: line.label } : {}) }, view: V.id }];
    },
    remove(model, view, ids, fromModel) {
      const V = SYSML2_P4_VIEW(model, view);
      const raw = SYSML2_P4_ARR(ids).filter(Boolean);
      if (!V || !raw.length) return null;
      if (fromModel) return raw.map(id => ({ op: 'delete', id }));
      const edgeIds = Array.isArray(V.edges) ? null : new Set(SYSML2_P4_ARR(model && model.edges).map(e => e && e.id));
      const list = edgeIds ? raw.filter(id => !edgeIds.has(id)) : raw;
      return list.length ? list.map(id => ({ op: 'hide', id, view: V.id })) : null;
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    moveTo(model, view, id, at) {
      const V = SYSML2_P4_VIEW(model, view);
      if (!V || !SYSML2_P4_OBJ(at)) return null;
      const cur = V.layout && Object.hasOwn(V.layout, id) && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0];
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]] : Number.isFinite(at.col) ? [at.col, cur[1]] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

/* ---- Motion helpers ---- */
const SYSML2_P4_CLAMP01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const SYSML2_P4_STY = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const SYSML2_P4_WAAPI = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function SYSML2_P4_ENTER(svg, opts, duration = 420) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.family,.node').forEach((el, i) => {
    const a = SYSML2_P4_WAAPI(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 24, 340), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function SYSML2_P4_ALONG(pts, u) {
  if (!pts || !pts.length) return null;
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
    segs.push(l); total += l;
  }
  if (!total) return pts[0];
  let d = SYSML2_P4_CLAMP01(u) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = segs[i] > 0 ? d / segs[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    }
    d -= segs[i];
  }
  return pts[pts.length - 1];
}
function SYSML2_P4_SCRUB_DOTS(svg, geo, u, show, tone = 'var(--um-accent)') {
  if (!svg || !svg.ownerDocument || typeof svg.ownerDocument.createElementNS !== 'function') return;
  let layer = svg.querySelector('.sysml2-p4-packets');
  if (!show) { if (layer && layer.parentNode) layer.parentNode.removeChild(layer); return; }
  const edges = (geo && geo.edges) || [];
  if (!edges.length) { if (layer && layer.parentNode) layer.parentNode.removeChild(layer); return; }
  const ns = 'http://www.w3.org/2000/svg';
  if (!layer) {
    layer = svg.ownerDocument.createElementNS(ns, 'g');
    layer.setAttribute('class', 'um-trip sysml2-p4-packets');
    layer.setAttribute('aria-hidden', 'true');
    svg.appendChild(layer);
  }
  while (layer.children.length < edges.length) {
    const c = svg.ownerDocument.createElementNS(ns, 'circle');
    c.setAttribute('r', '3.4');
    c.setAttribute('fill', tone);
    layer.appendChild(c);
  }
  while (layer.children.length > edges.length && layer.lastChild) layer.removeChild(layer.lastChild);
  edges.forEach((e, i) => {
    const c = layer.children[i];
    const pts = e && (e.pts || (e.p1 && e.p2 ? [e.p1, e.p2] : null));
    if (!pts || !pts.length) { SYSML2_P4_STY(c, 'opacity', '0'); return; }
    const phase = ((u * 1.4 - (i % 4) * 0.12) % 1 + 1) % 1;
    const pt = SYSML2_P4_ALONG(pts, phase);
    if (pt) {
      c.setAttribute('cx', String(r2(pt[0])));
      c.setAttribute('cy', String(r2(pt[1])));
      SYSML2_P4_STY(c, 'opacity', String(r2(0.25 + 0.75 * Math.sin(phase * Math.PI))));
    }
  });
}
function SYSML2_P4_FOCUS_INTERACT(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g,.family').forEach(el => {
      el.classList.remove('um-wave');
      SYSML2_P4_STY(el, 'opacity', '');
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
  svg.querySelectorAll('.node[data-id],.family[data-family]').forEach(el => {
    const id = el.getAttribute('data-id') || el.getAttribute('data-family');
    el.classList.toggle('um-wave', id === targetId);
    SYSML2_P4_STY(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    SYSML2_P4_STY(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}
function SYSML2_P4_FLOW_SCRUB(svg, geo, t, opts = {}) {
  if (!svg) return;
  const u = SYSML2_P4_CLAMP01(t), reset = u >= 0.999;
  const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
  const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
  svg.querySelectorAll('.family').forEach((el, i) => {
    const f = reset ? 1 : SYSML2_P4_CLAMP01((u - i * 0.08) / 0.4);
    SYSML2_P4_STY(el, 'opacity', reset ? '1' : String(r2(0.35 + 0.65 * f)));
  });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    const p = order.has(id) ? order.get(id) : 0;
    const f = reset ? 1 : SYSML2_P4_CLAMP01((u - p * 0.5) / 0.35);
    SYSML2_P4_STY(el, 'opacity', reset ? '1' : String(r2(0.28 + 0.72 * f)));
    if (opts.waveActive) el.classList.toggle('um-wave', !reset && u > 0.01 && Math.abs(u - p) < 0.22);
    else el.classList.remove('um-wave');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const f = reset ? 1 : SYSML2_P4_CLAMP01((u - (i / Math.max(1, edges.length)) * 0.5) / 0.35);
    SYSML2_P4_STY(el, 'opacity', reset ? '1' : String(r2(0.22 + 0.78 * f)));
  });
  if (opts.packets) SYSML2_P4_SCRUB_DOTS(svg, geo, u, !reset && u > 0.001, opts.packetTone || 'var(--um-accent)');
}

/* ---- Shared Primitives & Shapes ---- */
const SYSML2_P4_PRIM_OCT = PRIMITIVES.bevelOctagon({ ch: 10 });
const SYSML2_P4_PRIM_STADIUM = PRIMITIVES.stadium();
const SYSML2_P4_PRIM_DIAMOND = PRIMITIVES.diamond();
const SYSML2_P4_PRIM_CHEVRON = PRIMITIVES.chevron({ tip: 14 });
const SYSML2_P4_PRIM_DWALL = PRIMITIVES.doubleWall({ side: 5 });
const SYSML2_P4_PRIM_WAVY = PRIMITIVES.wavyBoundary({ amp: 3.5 });
const SYSML2_P4_PRIM_ACTOR = PRIMITIVES.actorSilh();

const SYSML2_P4_CIRC_OUT = ({ x, y, w, h }, d = 0) => {
  const rx = Math.max(1, w / 2 + d), ry = Math.max(1, h / 2 + d), cx = x + w / 2, cy = y + h / 2;
  return `M${r2(cx - rx)} ${r2(cy)}A${r2(rx)} ${r2(ry)} 0 1 0 ${r2(cx + rx)} ${r2(cy)}A${r2(rx)} ${r2(ry)} 0 1 0 ${r2(cx - rx)} ${r2(cy)}Z`;
};
const SYSML2_P4_CIRC_INSET = ({ x, y, w, h }, side, t) => {
  const rx = w / 2, ry = h / 2;
  if (side === 'L' || side === 'R') {
    const u = Math.min(1, Math.abs(t - y - ry) / Math.max(1, ry));
    return rx * (1 - Math.sqrt(Math.max(0, 1 - u * u)));
  }
  const u = Math.min(1, Math.abs(t - x - rx) / Math.max(1, rx));
  return ry * (1 - Math.sqrt(Math.max(0, 1 - u * u)));
};

/* ---- 1. sysml2-p4-gen (General View compartments) ---- */
SHAPE['sysml2-p4-gen'] = {
  size: n => {
    const rows = SYSML2_P4_ARR(n.compRows);
    const maxLine = Math.max(textW(n.label, 12.5), textW(n.st || '', 9.5), textW(n.badge || '', 9) + 28, ...rows.map(r => textW(r, 10)));
    const w = Math.max(152, Math.min(272, Math.ceil(maxLine + 30)));
    const h = 48 + (n.sub ? 14 : 0) + (rows.length ? 10 + rows.length * 15 : 0);
    return { w, h };
  },
  out: (n, d = 0) => (n.isDef ? boxOut(0)(n, d) : boxOut(10)(n, d)),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n, tone = n.tone || 'var(--um-cyan)';
    const bg = `color-mix(in srgb, ${tone} 10%, var(--um-panel))`;
    const rx = n.isDef ? 0 : 10, cx = r2(x + w / 2);
    const rows = SYSML2_P4_ARR(n.compRows);
    const body = `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${rx}" class="n-mask"/><rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${rx}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="${n.isDef ? 1.8 : 1.5}"/>`;
    const accent = `<path d="M${r2(x + (rx ? 6 : 0))} ${r2(y + 2)}H${r2(x + w - (rx ? 6 : 0))}" class="n-det n-accent" stroke="${tone}" stroke-width="2.6"/>`;
    const badge = n.badge
      ? `<rect x="${r2(x + w - 42)}" y="${r2(y + 6)}" width="34" height="13" rx="3" fill="color-mix(in srgb, ${tone} 18%, var(--um-panel))" stroke="${tone}" stroke-width="0.9"/><text x="${r2(x + w - 25)}" y="${r2(y + 15.5)}" text-anchor="middle" fill="${tone}" style="font:700 8px var(--um-mono, monospace)">${esc(fit(n.badge, 8, 30))}</text>`
      : '';
    const portSq = n.genKind === 'port'
      ? `<rect x="${r2(x - 6)}" y="${r2(y + h / 2 - 6)}" width="12" height="12" rx="2" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.5"/><path d="M${r2(x - 2)} ${r2(y + h / 2)}H${r2(x + 3)}" stroke="${tone}" stroke-width="1.4"/>`
      : '';
    const st = n.st ? `<text x="${n.badge ? r2(x + 12) : cx}" y="${r2(y + 16)}" text-anchor="${n.badge ? 'start' : 'middle'}" class="c-st" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(fit(n.st, 9.5, w - (n.badge ? 58 : 20)))}</text>` : '';
    const sub = n.sub ? `<text x="${cx}" y="${r2(y + 47)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, w - 20))}</text>` : '';
    const divY = y + 46 + (n.sub ? 14 : 0);
    const comp = rows.length
      ? `<line x1="${r2(x)}" y1="${r2(divY)}" x2="${r2(x + w)}" y2="${r2(divY)}" stroke="${tone}" stroke-opacity="0.45"/>`
        + rows.map((r, i) => `<text x="${r2(x + 10)}" y="${r2(divY + 14 + i * 15)}" class="c-row" fill="var(--um-text)" style="font:500 10px var(--um-mono, monospace)">${esc(fit(r, 10, w - 20))}</text>`).join('')
      : '';
    return `<g class="node sysml2-p4-gen" data-id="${esc(n.id)}" data-shape="sysml2-p4-gen" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>${body}${accent}${badge}${portSq}${st}<text x="${cx}" y="${r2(y + (n.st ? 33 : 26))}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12.5px var(--um-sans, sans-serif)">${esc(fit(n.label, 12.5, w - 20))}</text>${sub}${comp}</g>`;
  },
};
SHAPE['sysml2-p4-gen'].ports = (n, side, c = 1) => portsOn(SHAPE['sysml2-p4-gen'], n, side, c);

/* ---- 2. sysml2-p4-ic & sysml2-p4-frame (Interconnection View) ---- */
SHAPE['sysml2-p4-frame'] = {
  titleLh: 16,
  frame: f => {
    const tone = f.strokeVar || 'var(--um-cyan)';
    const tagW = Math.min(f.w - 16, Math.max(68, Math.round(textW(f.title || f.label || f.id, 10.5) + 22)));
    return `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="6" fill="color-mix(in srgb, ${tone} 6%, var(--um-panel))" stroke="${tone}" stroke-width="1.5"/>`
      + `<path d="M${r2(f.x)} ${r2(f.y + 22)}H${r2(f.x + tagW)}L${r2(f.x + tagW + 8)} ${r2(f.y)}H${r2(f.x)}" class="n-det n-accent" fill="color-mix(in srgb, ${tone} 14%, var(--um-panel))" stroke="${tone}" stroke-width="1.2"/>`
      + `<text class="family-title" x="${r2(f.x + 10)}" y="${r2(f.y + 15)}" fill="var(--um-text)" style="font:700 10.5px var(--um-mono, monospace)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(f.title || f.label || f.id, 10.5, Math.max(20, f.w - 20)))}</text>`;
  },
};
SHAPE['sysml2-p4-ic'] = {
  size: n => {
    if (n.icKind === 'port') return { w: Math.max(122, Math.min(200, Math.ceil(textW(n.label, 11) + 46))), h: 42 };
    if (n.icKind === 'item') return { w: Math.max(118, Math.min(200, Math.ceil(textW(n.label, 11) + 36))), h: 38 };
    const w = Math.max(152, Math.min(256, Math.ceil(Math.max(textW(n.label, 12.5), textW(n.sub || '', 9.5)) + 44)));
    return { w, h: n.sub ? 62 : 50 };
  },
  out: (n, d = 0) => (n.icKind === 'interface' ? SYSML2_P4_PRIM_OCT.out(n, d) : n.icKind === 'item' ? SYSML2_P4_PRIM_STADIUM.out(n, d) : boxOut(n.icKind === 'port' ? 4 : 6)(n, d)),
  face: n => [n.y, n.y + n.h],
  inset: (n, s, t) => (n.icKind === 'interface' ? SYSML2_P4_PRIM_OCT.inset(n, s, t) : n.icKind === 'item' ? SYSML2_P4_PRIM_STADIUM.inset(n, s, t) : 0),
  draw(n) {
    const { x, y, w, h } = n, tone = n.tone || 'var(--um-cyan)';
    const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
    const out = SHAPE['sysml2-p4-ic'].out(n, 0);
    const cy = r2(y + h / 2), cx = r2(x + w / 2);
    let accent = `<path d="M${r2(x + 8)} ${r2(y + 2)}H${r2(x + w - 8)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.4"/>`;
    if (n.icKind === 'port') {
      const dir = String(n.portDir || 'inout').toLowerCase();
      const arrow = dir === 'in' ? '→' : dir === 'out' ? '←' : '↔';
      accent = `<rect x="${r2(x + 6)}" y="${r2(cy - 8)}" width="16" height="16" rx="2" class="n-det n-accent" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.5"/>`
        + `<text x="${r2(x + 14)}" y="${r2(cy + 3.5)}" text-anchor="middle" fill="${tone}" style="font:700 10px var(--um-mono, monospace)">${arrow}</text>`;
      return `<g class="node sysml2-p4-ic" data-id="${esc(n.id)}" data-shape="sysml2-p4-ic" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>${accent}`
        + `<text x="${r2(x + 28)}" y="${r2(y + 15)}" class="c-st" fill="${tone}" style="font:700 8.5px var(--um-mono, monospace)">${esc(`«port ${dir}»`)}</text>`
        + `<text x="${r2(x + 28)}" y="${r2(y + 31)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11.5px var(--um-sans, sans-serif)">${esc(fit(n.label, 11.5, w - 36))}</text></g>`;
    }
    const portLeft = n.icKind === 'part' ? `<rect x="${r2(x - 5)}" y="${r2(cy - 5)}" width="10" height="10" rx="1.5" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.4"/><rect x="${r2(x + w - 5)}" y="${r2(cy - 5)}" width="10" height="10" rx="1.5" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.4"/>` : '';
    return `<g class="node sysml2-p4-ic" data-id="${esc(n.id)}" data-shape="sysml2-p4-ic" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
      + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>${accent}${portLeft}`
      + `<text x="${cx}" y="${r2(y + 16)}" text-anchor="middle" class="c-st" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${esc(fit(n.st || '«part»', 9, w - 20))}</text>`
      + `<text x="${cx}" y="${r2(y + 33)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12.5px var(--um-sans, sans-serif)">${esc(fit(n.label, 12.5, w - 24))}</text>`
      + (n.sub ? `<text x="${cx}" y="${r2(y + 49)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, w - 24))}</text>` : '')
      + `</g>`;
  },
};
SHAPE['sysml2-p4-ic'].ports = (n, side, c = 1) => portsOn(SHAPE['sysml2-p4-ic'], n, side, c);

/* ---- 3. sysml2-p4-sd (System Dynamics Stock & Flow) ---- */
SHAPE['sysml2-p4-sd'] = {
  size: n => {
    if (n.sdKind === 'valve') return { w: Math.max(108, Math.min(180, Math.ceil(textW(n.label, 11) + 40))), h: 52 };
    if (n.sdKind === 'loop') return { w: 72, h: 72 };
    if (n.sdKind === 'aux') return { w: Math.max(96, Math.min(168, Math.ceil(textW(n.label, 11) + 34))), h: 58 };
    if (n.sdKind === 'cloud') return { w: Math.max(122, Math.min(196, Math.ceil(textW(n.label, 11) + 36))), h: 52 };
    return { w: Math.max(142, Math.min(236, Math.ceil(Math.max(textW(n.label, 12.5), textW(n.sub || '', 9.5)) + 36))), h: n.sub ? 64 : 52 };
  },
  out: (n, d = 0) => {
    if (n.sdKind === 'aux' || n.sdKind === 'loop') return SYSML2_P4_CIRC_OUT(n, d);
    if (n.sdKind === 'cloud') return SYSML2_P4_PRIM_WAVY.out(n, d);
    if (n.sdKind === 'valve') return SYSML2_P4_PRIM_OCT.out(n, d);
    return SYSML2_P4_PRIM_DWALL.out(n, d);
  },
  face: n => (n.sdKind === 'aux' || n.sdKind === 'loop' ? [n.y + 6, n.y + n.h - 6] : [n.y, n.y + n.h]),
  inset: (n, s, t) => {
    if (n.sdKind === 'aux' || n.sdKind === 'loop') return SYSML2_P4_CIRC_INSET(n, s, t);
    if (n.sdKind === 'valve') return SYSML2_P4_PRIM_OCT.inset(n, s, t);
    if (n.sdKind === 'cloud') return SYSML2_P4_PRIM_WAVY.inset(n, s, t);
    return SYSML2_P4_PRIM_DWALL.inset(n, s, t);
  },
  draw(n) {
    const { x, y, w, h } = n, tone = n.tone || 'var(--um-cyan)', cx = r2(x + w / 2), cy = r2(y + h / 2);
    const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
    if (n.sdKind === 'valve') {
      const vw = 28, vh = 18, vx = cx - vw / 2, vy = y + 7;
      const hg = `M${r2(vx)} ${r2(vy)}L${r2(vx + vw)} ${r2(vy + vh)}H${r2(vx)}L${r2(vx + vw)} ${r2(vy)}Z`;
      return `<g class="node sysml2-p4-sd sysml2-p4-valve" data-id="${esc(n.id)}" data-shape="sysml2-p4-sd" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${hg}" class="n-mask"/><path d="${hg}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.8"/>`
        + `<path d="M${cx} ${r2(vy + vh / 2)}V${r2(vy - 4)}M${r2(cx - 7)} ${r2(vy - 4)}H${r2(cx + 7)}" class="n-det n-accent" stroke="${tone}" stroke-width="2"/>`
        + `<text x="${cx}" y="${r2(y + h - 8)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11px var(--um-sans, sans-serif)">${esc(fit(n.label, 11, w - 12))}</text></g>`;
    }
    if (n.sdKind === 'loop') {
      const r = Math.min(w, h) / 2 - 2;
      const out = SYSML2_P4_CIRC_OUT(n, 0);
      const arc = TYPED_SHAPES.arcSlice(cx, cy, r - 6, r - 3, -Math.PI * 0.75, Math.PI * 0.65);
      return `<g class="node sysml2-p4-sd sysml2-p4-loop" data-id="${esc(n.id)}" data-shape="sysml2-p4-sd" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
        + `<path d="${arc}" class="n-det n-accent" fill="${tone}" opacity="0.65"/>`
        + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="c-name" fill="${tone}" data-o="${esc(n.id)}" style="font:700 13px var(--um-mono, monospace)">${esc(fit(n.pol || n.label, 13, w - 16))}</text></g>`;
    }
    if (n.sdKind === 'aux') {
      const out = SYSML2_P4_CIRC_OUT(n, 0);
      return `<g class="node sysml2-p4-sd sysml2-p4-aux" data-id="${esc(n.id)}" data-shape="sysml2-p4-sd" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
        + `<ellipse cx="${cx}" cy="${cy}" rx="${r2(Math.max(4, w / 2 - 4))}" ry="${r2(Math.max(4, h / 2 - 4))}" fill="none" stroke="${tone}" stroke-dasharray="3 2" opacity="0.55" class="n-det n-accent"/>`
        + `<text x="${cx}" y="${r2(cy + (n.sub ? 0 : 4))}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11px var(--um-sans, sans-serif)">${esc(fit(n.label, 11, w - 20))}</text>`
        + (n.sub ? `<text x="${cx}" y="${r2(cy + 13)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${esc(fit(n.sub, 9, w - 22))}</text>` : '')
        + `</g>`;
    }
    if (n.sdKind === 'cloud') {
      const out = SYSML2_P4_PRIM_WAVY.out(n, 0);
      return `<g class="node sysml2-p4-sd sysml2-p4-cloud" data-id="${esc(n.id)}" data-shape="sysml2-p4-sd" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.5"/>`
        + SYSML2_P4_PRIM_WAVY.det(n, tone, bg)
        + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11px var(--um-sans, sans-serif)">${esc(fit(n.label, 11, w - 22))}</text></g>`;
    }
    const out = SYSML2_P4_PRIM_DWALL.out(n, 0);
    const lvl = Math.max(0.08, Math.min(1, SYSML2_P4_NUM(n.level, 0.58)));
    const barW = Math.max(12, Math.round((w - 28) * lvl));
    return `<g class="node sysml2-p4-sd sysml2-p4-stock" data-id="${esc(n.id)}" data-shape="sysml2-p4-sd" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
      + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.8"/>`
      + SYSML2_P4_PRIM_DWALL.det(n, tone, bg)
      + `<rect x="${r2(x + 14)}" y="${r2(y + h - 13)}" width="${r2(w - 28)}" height="4" rx="2" fill="var(--um-border)"/><rect x="${r2(x + 14)}" y="${r2(y + h - 13)}" width="${r2(barW)}" height="4" rx="2" fill="${tone}"/>`
      + `<text x="${cx}" y="${r2(y + (n.sub ? 25 : 29))}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12.5px var(--um-sans, sans-serif)">${esc(fit(n.label, 12.5, w - 26))}</text>`
      + (n.sub ? `<text x="${cx}" y="${r2(y + 40)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, w - 26))}</text>` : '')
      + `</g>`;
  },
};
SHAPE['sysml2-p4-sd'].ports = (n, side, c = 1) => portsOn(SHAPE['sysml2-p4-sd'], n, side, c);

/* ---- 4. sysml2-p4-act (Action Flow View) ---- */
// a decision's question, in the 9.5 px mono it is drawn in: whole on one row to 108 px (19 letters), on two rows of up to
// 132 px past that (the second cut where it is longer still), and the diamond as wide as its rows need (it was 54 px
// whatever it asked, and "TTC < 1.5s?" was drawn "TTC < ...")
const SYSML2_P4_DEC_W = s => Math.max(textW(s, 9.5), [...String(s)].length * 5.75);
const SYSML2_P4_DEC = label => { const s = String(label ?? ''), ls = SYSML2_P4_DEC_W(s) <= 108 ? [s] : wrap2(s, 9.5, 132, true) || [fit(s, 9.5, 132, true)], W = maxOf(ls.map(SYSML2_P4_DEC_W), 0);
  return { ls, w: W <= 40 ? 54 : Math.ceil(ls.length > 1 ? W * 1.75 + 10 : W * 1.25 + 24), h: ls.length > 1 ? 60 : 48 }; };
SHAPE['sysml2-p4-act'] = {
  size: n => {
    if (n.actKind === 'start' || n.actKind === 'done') return { w: 36, h: 36 };
    if (n.actKind === 'decision') { const d = SYSML2_P4_DEC(n.label); return { w: d.w, h: d.h }; }
    if (n.actKind === 'fork') return n.down ? { w: 72, h: 16 } : { w: 16, h: 72 };
    if (n.actKind === 'pin') return { w: Math.max(96, Math.min(168, Math.ceil(textW(n.label, 10.5) + 28))), h: 36 };
    const w = Math.max(146, Math.min(244, Math.ceil(Math.max(textW(n.label, 12), textW(n.sub || '', 9.5)) + 38)));
    return { w, h: n.sub ? 58 : 46 };
  },
  out: (n, d = 0) => {
    if (n.actKind === 'start' || n.actKind === 'done') return SYSML2_P4_CIRC_OUT(n, d);
    if (n.actKind === 'decision') return SYSML2_P4_PRIM_DIAMOND.out(n, d);
    if (n.actKind === 'fork' || n.actKind === 'pin') return boxOut(3)(n, d);
    return SYSML2_P4_PRIM_STADIUM.out(n, d);
  },
  face: n => [n.y, n.y + n.h],
  inset: (n, s, t) => {
    if (n.actKind === 'start' || n.actKind === 'done') return SYSML2_P4_CIRC_INSET(n, s, t);
    if (n.actKind === 'decision') return SYSML2_P4_PRIM_DIAMOND.inset(n, s, t);
    if (n.actKind === 'fork' || n.actKind === 'pin') return 0;
    return SYSML2_P4_PRIM_STADIUM.inset(n, s, t);
  },
  draw(n) {
    const { x, y, w, h } = n, tone = n.tone || 'var(--um-green)', cx = r2(x + w / 2), cy = r2(y + h / 2);
    const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
    const out = SHAPE['sysml2-p4-act'].out(n, 0);
    if (n.actKind === 'start') {
      const r = Math.min(w, h) / 2 - 2;
      return `<g class="node sysml2-p4-act" data-id="${esc(n.id)}" data-shape="sysml2-p4-act" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        // the start node: one filled disc (a ring round a disc is the done node's mark)
        + `<circle cx="${cx}" cy="${cy}" r="${r2(r)}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${r2(r)}" class="n-body" fill="${tone}" stroke="${tone}" stroke-width="1.6"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${r2(r * 0.56)}" class="n-accent" fill="${tone}" stroke="none"/></g>`; // no n-det: the page's .n-det is fill: none, and the disc was not painted
    }
    if (n.actKind === 'done') {
      const r = Math.min(w, h) / 2 - 2;
      return `<g class="node sysml2-p4-act" data-id="${esc(n.id)}" data-shape="sysml2-p4-act" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<circle cx="${cx}" cy="${cy}" r="${r2(r)}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${r2(r)}" class="n-body" fill="var(--um-panel)" stroke="${tone}" stroke-width="2"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${r2(r * 0.48)}" class="n-accent" fill="${tone}" stroke="none"/></g>`;
    }
    if (n.actKind === 'decision') {
      return `<g class="node sysml2-p4-act" data-id="${esc(n.id)}" data-shape="sysml2-p4-act" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.7"/>`
        + `<path d="${SYSML2_P4_PRIM_DIAMOND.out({ x: x + 6, y: y + 6, w: w - 12, h: h - 12 }, 0)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1"/>`
        + SYSML2_P4_DEC(n.label).ls.map((l, i, a) => `<text x="${cx}" y="${r2(cy + 3.5 + (i - (a.length - 1) / 2) * 12)}" text-anchor="middle" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:700 9.5px var(--um-mono, monospace)">${esc(l)}</text>`).join('') + '</g>';
    }
    if (n.actKind === 'fork') {
      return `<g class="node sysml2-p4-act" data-id="${esc(n.id)}" data-shape="sysml2-p4-act" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-mask"/>`
        + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-body" fill="var(--um-text)" stroke="${tone}" stroke-width="1.5"/>`
        + `<rect x="${r2(x + 2)}" y="${r2(y + 2)}" width="${r2(Math.max(2, w - 4))}" height="${r2(Math.max(2, h - 4))}" rx="1.5" class="n-det n-accent" fill="${tone}" opacity="0.55" stroke="none"/></g>`;
    }
    if (n.actKind === 'pin') {
      return `<g class="node sysml2-p4-act" data-id="${esc(n.id)}" data-shape="sysml2-p4-act" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-mask"/><rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.5"/>`
        + `<rect x="${r2(x + 4)}" y="${r2(cy - 4)}" width="8" height="8" rx="1" class="n-det n-accent" fill="${tone}" stroke="none"/>`
        + `<text x="${r2(x + 17)}" y="${r2(cy + 4)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10.5px var(--um-mono, monospace)">${esc(fit(n.label, 10.5, w - 24))}</text></g>`;
    }
    const pins = `<rect x="${r2(x + 5)}" y="${r2(cy - 4)}" width="7" height="8" rx="1" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.2"/><rect x="${r2(x + w - 12)}" y="${r2(cy - 4)}" width="7" height="8" rx="1" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.2"/>`;
    return `<g class="node sysml2-p4-act" data-id="${esc(n.id)}" data-shape="sysml2-p4-act" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
      + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
      + `<path d="M${r2(x + 14)} ${r2(y + 2.5)}H${r2(x + w - 14)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.2"/>${pins}`
      + `<text x="${cx}" y="${r2(n.sub ? y + 23 : cy + 4)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12px var(--um-sans, sans-serif)">${esc(fit(n.label, 12, w - 34))}</text>`
      + (n.sub ? `<text x="${cx}" y="${r2(y + 40)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, w - 32))}</text>` : '')
      + `</g>`;
  },
};
SHAPE['sysml2-p4-act'].ports = (n, side, c = 1) => portsOn(SHAPE['sysml2-p4-act'], n, side, c);

/* ---- 5. sysml2-p4-st (State Transition View) ---- */
SHAPE['sysml2-p4-st'] = {
  size: n => {
    if (n.stKind === 'initial' || n.stKind === 'final') return { w: 36, h: 36 };
    if (n.stKind === 'decision') return { w: 52, h: 46 };
    const rows = SYSML2_P4_ARR(n.compRows);
    const maxLine = Math.max(textW(n.label, 12.5), textW('«state»', 9.5) * 1.2, ...rows.map(r => textW(r, 10) * 1.24));
    return { w: Math.max(146, Math.min(290, Math.ceil(maxLine + 28))), h: 46 + (rows.length ? 10 + rows.length * 15 : 0) };
  },
  out: (n, d = 0) => (n.stKind === 'initial' || n.stKind === 'final' ? SYSML2_P4_CIRC_OUT(n, d) : n.stKind === 'decision' ? SYSML2_P4_PRIM_DIAMOND.out(n, d) : boxOut(14)(n, d)),
  face: n => [n.y, n.y + n.h],
  inset: (n, s, t) => (n.stKind === 'initial' || n.stKind === 'final' ? SYSML2_P4_CIRC_INSET(n, s, t) : n.stKind === 'decision' ? SYSML2_P4_PRIM_DIAMOND.inset(n, s, t) : 0),
  draw(n) {
    const { x, y, w, h } = n, tone = n.tone || 'var(--um-violet)', cx = r2(x + w / 2), cy = r2(y + h / 2);
    const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
    if (n.stKind === 'initial' || n.stKind === 'final') {
      const r = Math.min(w, h) / 2 - 2;
      const fill = n.stKind === 'final' ? 'var(--um-panel)' : tone; // the initial state: one filled disc; the final: a ring round a disc
      return `<g class="node sysml2-p4-st" data-id="${esc(n.id)}" data-shape="sysml2-p4-st" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<circle cx="${cx}" cy="${cy}" r="${r2(r)}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${r2(r)}" class="n-body" fill="${fill}" stroke="${tone}" stroke-width="2"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${r2(r * 0.52)}" class="n-accent" fill="${tone}" stroke="none"/></g>`;
    }
    if (n.stKind === 'decision') {
      const out = SYSML2_P4_PRIM_DIAMOND.out(n, 0);
      return `<g class="node sysml2-p4-st" data-id="${esc(n.id)}" data-shape="sysml2-p4-st" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
        + `<circle cx="${cx}" cy="${cy}" r="3.2" class="n-accent" fill="${tone}" stroke="none"/></g>`;
    }
    const rows = SYSML2_P4_ARR(n.compRows);
    const divY = y + 42;
    const comp = rows.length
      ? `<line x1="${r2(x)}" y1="${r2(divY)}" x2="${r2(x + w)}" y2="${r2(divY)}" stroke="${tone}" stroke-opacity="0.45"/>`
        + rows.map((r, i) => `<text x="${r2(x + 12)}" y="${r2(divY + 14 + i * 15)}" class="c-row" fill="var(--um-text)" style="font:500 10px var(--um-mono, monospace)">${esc(fit(r, 10, w - 24))}</text>`).join('')
      : '';
    return `<g class="node sysml2-p4-st" data-id="${esc(n.id)}" data-shape="sysml2-p4-st" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="14" class="n-mask"/>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="14" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
      + `<path d="M${r2(x + 14)} ${r2(y + 2.5)}H${r2(x + w - 14)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.4"/>`
      + `<text x="${cx}" y="${r2(y + 15.5)}" text-anchor="middle" class="c-st" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">«state»</text>`
      + `<text x="${cx}" y="${r2(y + 32)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12.5px var(--um-sans, sans-serif)">${esc(fit(n.label, 12.5, w - 22))}</text>${comp}</g>`;
  },
};
SHAPE['sysml2-p4-st'].ports = (n, side, c = 1) => portsOn(SHAPE['sysml2-p4-st'], n, side, c);

/* ---- 6. sysml2-p4-seq & sysml2-p4-frag (Sequence View) ---- */
SHAPE['sysml2-p4-frag'] = {
  titleLh: 16,
  frame: f => {
    const tone = f.strokeVar || 'var(--um-violet)';
    const op = String(f.operator || 'loop');
    const lbl = f.title || f.label || op;
    const tw = Math.max(46, Math.round(textW(op, 10) + 18));
    return `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="4" fill="color-mix(in srgb, ${tone} 5%, transparent)" stroke="${tone}" stroke-width="1.4" stroke-dasharray="5 3"/>`
      + `<path d="M${r2(f.x)} ${r2(f.y)}H${r2(f.x + tw + 6)}V${r2(f.y + 14)}L${r2(f.x + tw)} ${r2(f.y + 20)}H${r2(f.x)}Z" class="n-det n-accent" fill="color-mix(in srgb, ${tone} 18%, var(--um-panel))" stroke="${tone}" stroke-width="1.2"/>`
      + `<text class="family-title" x="${r2(f.x + 8)}" y="${r2(f.y + 13.5)}" fill="${tone}" style="font:700 10px var(--um-mono, monospace)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(lbl, 10, Math.max(20, f.w - 16)))}</text>`;
  },
};
SHAPE['sysml2-p4-seq'] = {
  size: n => ({ w: Math.max(124, Math.min(200, Math.ceil(textW(n.label, 12) + 32))), h: n.isActor ? 52 : 46 }),
  out: (n, d = 0) => (n.isActor ? SYSML2_P4_PRIM_ACTOR.out(n, d) : boxOut(6)(n, d)),
  face: n => [n.y, n.y + n.h],
  inset: (n, s, t) => (n.isActor ? SYSML2_P4_PRIM_ACTOR.inset(n, s, t) : 0),
  draw(n) {
    const { x, y, w, h } = n, tone = n.tone || 'var(--um-cyan)', cx = r2(x + w / 2);
    const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
    const out = SHAPE['sysml2-p4-seq'].out(n, 0);
    const det = n.isActor
      ? SYSML2_P4_PRIM_ACTOR.det(n, tone, bg)
      : `<path d="M${r2(x + 6)} ${r2(y + 2.5)}H${r2(x + w - 6)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.4"/>`;
    return `<g class="node sysml2-p4-seq" data-id="${esc(n.id)}" data-shape="sysml2-p4-seq" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
      + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>${det}`
      + `<text x="${cx}" y="${r2(y + (n.isActor ? 22 : 16))}" text-anchor="middle" class="c-st" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${esc(n.st || '«part»')}</text>`
      + `<text x="${cx}" y="${r2(y + (n.isActor ? 38 : 33))}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12px var(--um-sans, sans-serif)">${esc(fit(n.label, 12, w - 18))}</text></g>`;
  },
};
SHAPE['sysml2-p4-seq'].ports = (n, side, c = 1) => portsOn(SHAPE['sysml2-p4-seq'], n, side, c);

/* ---- 7. sysml2-p4-gridhdr (Grid / Matrix View) ---- */
SHAPE['sysml2-p4-gridhdr'] = {
  size: n => ({ w: n.w || 156, h: n.h || 46 }),
  out: (n, d = 0) => boxOut(6)(n, d),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n, tone = n.tone || 'var(--um-cyan)';
    const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
    const attrs = `${n.row != null ? ` data-row="${n.row}"` : ''}${n.col != null ? ` data-col="${n.col}"` : ''}`;
    return `<g class="node sysml2-p4-gridhdr" data-id="${esc(n.id)}" data-shape="sysml2-p4-gridhdr"${attrs} tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-mask"/>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.5"/>`
      + `<rect x="${r2(x + 2)}" y="${r2(y + 6)}" width="3.5" height="${r2(Math.max(8, h - 12))}" rx="1.75" class="n-det n-accent" fill="${tone}" stroke="none"/>`
      + `<text x="${r2(x + 12)}" y="${r2(y + 16)}" class="c-st" fill="${tone}" style="font:700 8.5px var(--um-mono, monospace)">${esc(fit(n.st || '', 8.5, w - 20))}</text>`
      + `<text x="${r2(x + 12)}" y="${r2(y + 33)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11.5px var(--um-sans, sans-serif)">${esc(fit(n.label, 11.5, w - 20))}</text></g>`;
  },
};
SHAPE['sysml2-p4-gridhdr'].ports = (n, side, c = 1) => portsOn(SHAPE['sysml2-p4-gridhdr'], n, side, c);

/* ---- 8. sysml2-p4-tree (Model Tree Browser) ---- */
SHAPE['sysml2-p4-tree'] = {
  size: n => ({ w: n.w || 256, h: n.h || 34 }),
  out: (n, d = 0) => boxOut(6)(n, d),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n, tone = n.tone || 'var(--um-cyan)', cy = r2(y + h / 2);
    const bg = `color-mix(in srgb, ${tone} 9%, var(--um-panel))`;
    const pillW = Math.max(46, Math.ceil(textW(n.st || 'part', 8.5) + 12));
    const iconSvg = n.glyph ? drawPackGlyph(n.glyph, x + 10, cy - 6.5, 13, { color: tone }) : `<rect x="${r2(x + 10)}" y="${r2(cy - 5)}" width="10" height="10" rx="${n.isDef ? 0 : 2.5}" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.4"/>`;
    const nameX = x + 26;
    const tagText = n.sub ? String(n.sub) : '';
    const tagW = tagText ? Math.min(96, Math.ceil(textW(tagText, 9) + 12)) : 0;
    const maxNameW = Math.max(40, w - 34 - pillW - (tagW ? tagW + 8 : 0));
    return `<g class="node sysml2-p4-tree" data-id="${esc(n.id)}" data-shape="sysml2-p4-tree" data-depth="${n.depth || 0}" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-mask"/>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.3"/>`
      + `<rect x="${r2(x + 1.5)}" y="${r2(y + 5)}" width="3" height="${r2(Math.max(8, h - 10))}" rx="1.5" class="n-det n-accent" fill="${tone}" stroke="none"/>`
      + iconSvg
      + `<text x="${r2(nameX)}" y="${r2(cy + 4)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11.5px var(--um-sans, sans-serif)">${esc(fit(n.label, 11.5, maxNameW))}</text>`
      + (tagText ? `<text x="${r2(x + w - pillW - 14)}" y="${r2(cy + 3.5)}" text-anchor="end" class="n-sub" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${esc(fit(tagText, 9, tagW))}</text>` : '')
      + `<rect x="${r2(x + w - pillW - 6)}" y="${r2(cy - 7.5)}" width="${pillW}" height="15" rx="7.5" fill="color-mix(in srgb, ${tone} 16%, var(--um-panel))" stroke="${tone}" stroke-width="0.9"/><text x="${r2(x + w - pillW / 2 - 6)}" y="${r2(cy + 3)}" text-anchor="middle" fill="${tone}" style="font:700 8.5px var(--um-mono, monospace)">${esc(n.st || 'part')}</text></g>`;
  },
};
SHAPE['sysml2-p4-tree'].ports = (n, side, c = 1) => portsOn(SHAPE['sysml2-p4-tree'], n, side, c);

/* ---- 9. sysml2-p4-queue (M/M/c Queuing Network) ---- */
SHAPE['sysml2-p4-queue'] = {
  size: n => {
    if (n.qKind === 'server') return { w: 76, h: 76 };
    if (n.qKind === 'router') return { w: 66, h: 58 };
    if (n.qKind === 'arrival' || n.qKind === 'sink') return { w: Math.max(122, Math.min(188, Math.ceil(textW(n.label, 11.5) + 42))), h: 48 };
    return { w: Math.max(146, Math.min(220, Math.ceil(Math.max(textW(n.label, 12), textW(n.sub || '', 9.5)) + 36))), h: 56 };
  },
  out: (n, d = 0) => {
    if (n.qKind === 'server') return SYSML2_P4_CIRC_OUT(n, d);
    if (n.qKind === 'router') return SYSML2_P4_PRIM_DIAMOND.out(n, d);
    if (n.qKind === 'arrival') return SYSML2_P4_PRIM_CHEVRON.out(n, d);
    if (n.qKind === 'sink') return SYSML2_P4_PRIM_OCT.out(n, d);
    return boxOut(6)(n, d);
  },
  face: n => (n.qKind === 'server' ? [n.y + 6, n.y + n.h - 6] : [n.y, n.y + n.h]),
  inset: (n, s, t) => {
    if (n.qKind === 'server') return SYSML2_P4_CIRC_INSET(n, s, t);
    if (n.qKind === 'router') return SYSML2_P4_PRIM_DIAMOND.inset(n, s, t);
    if (n.qKind === 'arrival') return SYSML2_P4_PRIM_CHEVRON.inset(n, s, t);
    if (n.qKind === 'sink') return SYSML2_P4_PRIM_OCT.inset(n, s, t);
    return 0;
  },
  draw(n) {
    const { x, y, w, h } = n, tone = n.tone || 'var(--um-cyan)', cx = r2(x + w / 2), cy = r2(y + h / 2);
    const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
    const rho = Math.max(0.05, Math.min(1, SYSML2_P4_NUM(n.rho, 0.5)));
    if (n.qKind === 'server') {
      const r = Math.min(w, h) / 2 - 2;
      const out = SYSML2_P4_CIRC_OUT(n, 0);
      const gauge = TYPED_SHAPES.arcSlice(cx, cy, r - 6, r - 2, -Math.PI / 2, -Math.PI / 2 + rho * Math.PI * 1.98);
      return `<g class="node sysml2-p4-queue sysml2-p4-srv" data-id="${esc(n.id)}" data-shape="sysml2-p4-queue" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.8"/>`
        + `<path d="${gauge}" class="n-det n-accent" fill="${tone}" opacity="0.72"/>`
        + `<text x="${cx}" y="${r2(cy - 1)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:700 10.5px var(--um-sans, sans-serif)">${esc(fit(n.label, 10.5, w - 20))}</text>`
        + `<text x="${cx}" y="${r2(cy + 13)}" text-anchor="middle" class="n-sub" fill="${tone}" style="font:700 9px var(--um-mono, monospace)">${esc(fit(n.sub || '(μ)', 9, w - 20))}</text></g>`;
    }
    if (n.qKind === 'router') {
      const out = SYSML2_P4_PRIM_DIAMOND.out(n, 0);
      return `<g class="node sysml2-p4-queue" data-id="${esc(n.id)}" data-shape="sysml2-p4-queue" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
        + `<circle cx="${cx}" cy="${cy - 10}" r="2.5" class="n-det n-accent" fill="${tone}" stroke="none"/>`
        + `<text x="${cx}" y="${r2(cy + 5)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(n.label, 10, w - 16))}</text></g>`;
    }
    if (n.qKind === 'arrival' || n.qKind === 'sink') {
      const out = SHAPE['sysml2-p4-queue'].out(n, 0);
      return `<g class="node sysml2-p4-queue" data-id="${esc(n.id)}" data-shape="sysml2-p4-queue" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${out}" class="n-mask"/><path d="${out}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
        + `<path d="M${r2(x + 16)} ${r2(y + 2.5)}H${r2(x + w - 16)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.2"/>`
        + `<text x="${cx}" y="${r2(n.sub ? y + 21 : cy + 4)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11.5px var(--um-sans, sans-serif)">${esc(fit(n.label, 11.5, w - 34))}</text>`
        + (n.sub ? `<text x="${cx}" y="${r2(y + 36)}" text-anchor="middle" class="n-sub" fill="${tone}" style="font:600 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, w - 34))}</text>` : '')
        + `</g>`;
    }
    // Open-fronted buffered queue with vertical slot bars + utilization gauge bar
    const trayPath = `M${r2(x)} ${r2(y)}H${r2(x + w - 4)}A4 4 0 0 1 ${r2(x + w)} ${r2(y + 4)}V${r2(y + h - 4)}A4 4 0 0 1 ${r2(x + w - 4)} ${r2(y + h)}H${r2(x)}`;
    const slots = [0.22, 0.42, 0.62, 0.82].map(f => `<line x1="${r2(x + w * f)}" y1="${r2(y + 4)}" x2="${r2(x + w * f)}" y2="${r2(y + h - 14)}" stroke="${tone}" stroke-opacity="0.35" stroke-width="1.2"/>`).join('');
    const gw = Math.max(8, Math.round((w - 20) * rho));
    return `<g class="node sysml2-p4-queue sysml2-p4-qbuf" data-id="${esc(n.id)}" data-shape="sysml2-p4-queue" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" class="n-mask"/>`
      + `<path d="${trayPath}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.8"/>${slots}`
      + `<rect x="${r2(x + 10)}" y="${r2(y + h - 10)}" width="${r2(w - 20)}" height="4.5" rx="2" fill="var(--um-border)"/><rect x="${r2(x + 10)}" y="${r2(y + h - 10)}" width="${r2(gw)}" height="4.5" rx="2" class="n-det n-accent" fill="${tone}"/>`
      + `<text x="${cx}" y="${r2(y + 19)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11.5px var(--um-sans, sans-serif)">${esc(fit(n.label, 11.5, w - 18))}</text>`
      + (n.sub ? `<text x="${cx}" y="${r2(y + 34)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${esc(fit(n.sub, 9, w - 18))}</text>` : '')
      + `</g>`;
  },
};
SHAPE['sysml2-p4-queue'].ports = (n, side, c = 1) => portsOn(SHAPE['sysml2-p4-queue'], n, side, c);

/* ============================================================================
   5. sysml2.general — SysML v2 General View
   ============================================================================ */
const SYSML2_P4_GEN_TYPES = Object.freeze(Object.assign(Object.create(null), {
  'sysml2.PartDef': ['part def', true, 'DEF', '--um-cyan'],
  'sysml2.PartUsage': ['part', false, 'PART', '--um-cyan'],
  'sysml2.Attribute': ['attribute', false, 'ATTR', '--um-amber'],
  'sysml2.Port': ['port', false, 'PORT', '--um-violet'],
  'sysml2.Requirement': ['requirement', false, 'REQ', '--um-rose'],
  'sysml2.ActionDef': ['action def', true, 'ACT', '--um-green'],
  'sysml2.ItemDef': ['item def', true, 'ITEM', '--um-violet'],
  'sysml2.Package': ['package', true, 'PKG', '--um-slate'],
}));
const SYSML2_P4_GEN_RULES = {
  'general-cycle': 'specialization (:>) and subsetting (:>) relationships must not form cycles',
  'general-req-id': 'requirement reqId values must be unique within the view',
};

function SYSML2_P4_GEN_BOXES(model, view) {
  const I = SYSML2_P4_IDX(model), shown = SYSML2_P4_ARR(view && view.nodeIds).filter(id => I.at.has(id));
  const pkgs = new Set(shown.filter(id => I.at.get(id).type === 'sysml2.Package'));
  const kids = new Map([...pkgs].map(p => [p, []]));
  shown.forEach(id => {
    const n = I.at.get(id);
    if (n.parent && pkgs.has(n.parent) && id !== n.parent) kids.get(n.parent).push(id);
  });
  return [...pkgs].filter(p => kids.get(p).length > 0).map(p => ({
    id: p, label: elName(I.at.get(p)), title: `package ${elName(I.at.get(p))}`, shape: 'sysml2-pkg', head: 16,
    nodeIds: kids.get(p).filter(k => !pkgs.has(k) || kids.get(k).length === 0),
  }));
}

function SYSML2_P4_GEN_LAYOUT({ model, view, pos, memo }) {
  const I = SYSML2_P4_IDX(model);
  const shown = [...new Set(SYSML2_P4_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const boxes = SYSML2_P4_GEN_BOXES(model, view);
  const boxIds = new Set(boxes.map(b => b.id));
  const P = id => (SYSML2_P4_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !boxIds.has(id)).map(id => {
    const n = I.at.get(id), p = SYSML2_P4_P(n), t = n.type || '';
    const [kw, isDef, badge, tok] = Object.hasOwn(SYSML2_P4_GEN_TYPES, t) ? SYSML2_P4_GEN_TYPES[t] : ['part def', true, 'DEF', '--um-cyan'];
    const compRows = [];
    if (SYSML2_P4_ARR(n.members).length) {
      n.members.forEach(m => {
        if (SYSML2_P4_OBJ(m) && !isGone(m) && typeof m.type === 'string' && m.type.includes('.')) {
          const mp = SYSML2_P4_P(m);
          compRows.push(`${elName(m)}${SYSML2_P4_HAS(mp.valueType) ? ` : ${mp.valueType}` : ''}`);
        }
      });
    }
    if (SYSML2_P4_ARR(p.attributes).length) {
      p.attributes.forEach(a => { if (SYSML2_P4_HAS(a)) compRows.push(String(a)); });
    }
    const sub = SYSML2_P4_HAS(p.reqId) ? String(p.reqId) : SYSML2_P4_HAS(p.valueType) ? `: ${p.valueType}` : '';
    const w = SYSML2_P4_WORD('Part Def', n);
    const d = {
      id, label: elName(n), st: `«${kw}»`, isDef, badge, genKind: t === 'sysml2.Port' ? 'port' : 'def',
      type: t || 'sysml2.PartDef', tone: `var(${tok})`, sub, compRows,
      shape: 'sysml2-p4-gen', col: P(id)[0], row: P(id)[1],
      aria: `${w} ${elName(n)}${SYSML2_P4_HAS(p.reqId) ? `, ${p.reqId}` : ''}`,
    };
    return { ...d, ...SHAPE['sysml2-p4-gen'].size(d) };
  });
  const edges = SYSML2_P4_EDGELIST(model, view, I)
    .filter(e => SYSML2_P4_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const t = e.type || 'sysml2.Specialize';
      const end = t === 'sysml2.Specialize' ? { from: 'none', to: 'triangle' }
        : t === 'sysml2.Redefine' ? { from: 'none', to: 'triangle', dashed: true }
        : t === 'sysml2.Composite' ? { from: 'filled-diamond', to: 'none' }
        : t === 'sysml2.Satisfy' || t === 'uml.CommentLink' ? { from: 'none', to: 'open', dashed: true }
        : { from: 'none', to: 'open' };
      const defLbl = t === 'sysml2.Specialize' ? ':>' : t === 'sysml2.Redefine' ? ':>>' : t === 'sysml2.Subset' ? 'subsets' : t === 'sysml2.Satisfy' ? '«satisfy»' : undefined;
      return {
        id: e.id, _id: e.id, type: t, from: e.from, to: e.to,
        label: SYSML2_P4_HAS(e.label) ? String(e.label).trim() : defLbl,
        end, aria: SYSML2_P4_EARIA('Specialize', e, I.at.get(e.from), I.at.get(e.to)),
      };
    });
  const dir = view.direction === 'down' || view.direction === 'up' ? 'down' : 'right';
  const g0 = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: dir, gap: 56, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const g = SYSML2_P4_MIRRORGEO(g0, view.direction);
  const legend = [
    SYSML2_P4_LEG('<rect x="3" y="2" width="22" height="12" rx="0" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>', 'Definition', 'Sharp corners for KerML defs'),
    SYSML2_P4_LEG('<rect x="3" y="2" width="22" height="12" rx="5" fill="var(--um-amber-f)" stroke="var(--um-amber)"/>', 'Usage / Attr', 'Rounded corners for usages'),
    SYSML2_P4_LEG('<path d="M2 8H18M18 3L25 8L18 13Z" fill="var(--um-panel)" stroke="var(--um-muted)"/>', 'Specialize (:>)', 'Generalization / subsetting'),
  ];
  return SYSML2_P4_SNAPGEO({
    ...g, map: false, legend,
    order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
  }, SYSML2_P4_GRIDVAL(model, view));
}

const SYSML2_P4_GENERAL = registerDiagramType('sysml2.general', {
  title: 'SysML v2 general view',
  pack: 'sysml2',
  untyped: 'Part Def',
  untypedLine: 'Specialize',
  elements: [
    { type: 'sysml2.PartDef', label: 'Part Def' },
    { type: 'sysml2.PartUsage', label: 'Part Usage' },
    { type: 'sysml2.Attribute', label: 'Attribute' },
    { type: 'sysml2.Port', label: 'Port' },
    { type: 'sysml2.Requirement', label: 'Requirement' },
    { type: 'sysml2.ActionDef', label: 'Action Def' },
    { type: 'sysml2.ItemDef', label: 'Item Def' },
    { type: 'sysml2.Package', label: 'Package' },
  ],
  lines: [
    { type: 'sysml2.Specialize', label: 'Specialize (:>)' },
    { type: 'sysml2.Subset', label: 'Subset' },
    { type: 'sysml2.Redefine', label: 'Redefine (:>>)' },
    { type: 'sysml2.Composite', label: 'Composite' },
    { type: 'sysml2.Satisfy', label: 'Satisfy' },
  ],
  props: {
    'sysml2.PartDef': [{ key: 'attributes', label: 'Attributes', kind: 'list' }],
    'sysml2.Attribute': [{ key: 'valueType', label: 'Value Type', kind: 'text' }],
    'sysml2.Requirement': [{ key: 'reqId', label: 'Requirement ID', kind: 'text' }],
  },
  boxes: SYSML2_P4_GEN_BOXES,
  layout: SYSML2_P4_GEN_LAYOUT,
  validate(model, view) {
    const out = [], I = SYSML2_P4_IDX(model), shown = new Set(SYSML2_P4_ARR(view && view.nodeIds));
    const reqIds = new Map(), adj = new Map();
    shown.forEach(id => {
      const n = I.at.get(id), p = SYSML2_P4_P(n);
      if (n && n.type === 'sysml2.Requirement' && SYSML2_P4_HAS(p.reqId)) {
        const k = String(p.reqId).trim();
        if (reqIds.has(k)) out.push({ level: 'warning', rule: 'general-req-id', path: `nodes`, ids: [id, reqIds.get(k)], message: `general-req-id: duplicate reqId ${jsonText(k)}` });
        else reqIds.set(k, id);
      }
    });
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      if (e.type === 'sysml2.Specialize' || e.type === 'sysml2.Subset' || e.type === 'sysml2.Redefine') {
        if (!adj.has(e.from)) adj.set(e.from, []);
        adj.get(e.from).push([e, i]);
      }
    });
    const st = new Map();
    for (const id of shown) {
      if (st.has(id)) continue;
      const stk = [[id, 0]];
      st.set(id, 1);
      while (stk.length) {
        const top = stk[stk.length - 1], list = adj.get(top[0]) || [];
        if (top[1] >= list.length) { st.set(top[0], 2); stk.pop(); continue; }
        const [e, idx] = list[top[1]++];
        if (st.get(e.to) === 1) out.push({ level: 'error', rule: 'general-cycle', path: `edges[${idx}]`, ids: [e.id, e.from, e.to], message: `general-cycle: specialization cycle at ${elName(I.at.get(e.to) || { id: e.to })}` });
        else if (!st.has(e.to)) { st.set(e.to, 1); stk.push([e.to, 0]); }
      }
    }
    return out;
  },
  rules: SYSML2_P4_GEN_RULES,
  word: SYSML2_P4_WORDHOOK('Part Def'),
  rows: SYSML2_P4_ROWSHOOK(['reqId', 'valueType', 'attributes']),
  text: SYSML2_P4_TEXTHOOK(),
  describe(model, viewId) {
    const v = SYSML2_P4_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: a SysML v2 general view of ${SYSML2_P4_PLURAL(ids.length, 'element')} and ${SYSML2_P4_PLURAL(es.length, 'relationship')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${SYSML2_P4_WORD('Part Def', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: SYSML2_P4_EDITS('sysml2.PartDef', 'sysml2.Specialize', new Set(['sysml2.Package'])),
  motion: {
    archetype: 'hierarchy-unfold',
    controls: [],
    enter: (svg, _geo, opts) => SYSML2_P4_ENTER(svg, opts, 430),
    interact: SYSML2_P4_FOCUS_INTERACT,
    scrub: (svg, geo, t) => SYSML2_P4_FLOW_SCRUB(svg, geo, t),
    story(model, viewId) {
      const v = SYSML2_P4_VIEW(model, viewId);
      if (!v) return null;
      const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
      const defs = ids.filter(id => /Def$|Requirement$/.test(I.at.get(id)?.type || ''));
      const usages = ids.filter(id => !defs.includes(id) && I.at.get(id)?.type !== 'sysml2.Package');
      const steps = [];
      if (defs.length) steps.push({ view: viewId, select: defs[0], highlight: defs, caption: `1. Definitions: ${defs.map(id => elName(I.at.get(id))).join(', ')}.`, duration: 3200 });
      if (usages.length) steps.push({ view: viewId, select: usages[0], highlight: usages, caption: `2. Usages & attributes: ${usages.map(id => elName(I.at.get(id))).join(', ')}.`, duration: 3200 });
      return steps.length ? { id: `general-${viewId}`, title: `${labelOr(v.title, viewId)}: definition hierarchy`, steps } : null;
    },
  },
});

/* ============================================================================
   6. sysml2.interconnection — SysML v2 Interconnection View
   ============================================================================ */
const SYSML2_P4_IC_RULES = {
  'ic-port-dir': 'port direction must be in, out, or inout when specified',
};

function SYSML2_P4_IC_BOXES(model, view) {
  const I = SYSML2_P4_IDX(model), shown = SYSML2_P4_ARR(view && view.nodeIds).filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const frames = new Set(shown.filter(id => I.at.get(id).type === 'sysml2.Package' || I.at.get(id).type === 'sysml2.Part'));
  const kids = new Map([...frames].map(f => [f, []]));
  shown.forEach(id => {
    const n = I.at.get(id);
    if (n.parent && frames.has(n.parent) && id !== n.parent && shownSet.has(n.parent)) kids.get(n.parent).push(id);
  });
  return [...frames].filter(f => kids.get(f).length > 0).map(f => {
    const n = I.at.get(f);
    const kw = n.type === 'sysml2.Package' ? 'package' : 'part';
    return {
      id: f, label: elName(n), title: `«${kw}» ${elName(n)}`, shape: 'sysml2-p4-frame', head: 24,
      strokeVar: kw === 'package' ? 'var(--um-slate)' : 'var(--um-cyan)',
      nodeIds: kids.get(f).filter(k => !frames.has(k) || kids.get(k).length === 0),
    };
  });
}

function SYSML2_P4_IC_LAYOUT({ model, view, pos, memo }) {
  const I = SYSML2_P4_IDX(model), shown = [...new Set(SYSML2_P4_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), boxes = SYSML2_P4_IC_BOXES(model, view), boxIds = new Set(boxes.map(b => b.id));
  const P = id => (SYSML2_P4_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !boxIds.has(id)).map(id => {
    const n = I.at.get(id), p = SYSML2_P4_P(n), t = n.type || '';
    const icKind = t === 'sysml2.Port' ? 'port' : t === 'sysml2.Interface' ? 'interface' : t === 'sysml2.Item' ? 'item' : 'part';
    const tone = icKind === 'port' ? 'var(--um-violet)' : icKind === 'interface' ? 'var(--um-amber)' : icKind === 'item' ? 'var(--um-green)' : 'var(--um-cyan)';
    const portDir = SYSML2_P4_HAS(p.dir) ? String(p.dir).toLowerCase() : 'inout';
    const st = icKind === 'port' ? `«port ${portDir}»` : icKind === 'interface' ? '«interface»' : icKind === 'item' ? '«item»' : '«part»';
    const sub = SYSML2_P4_HAS(p.item) ? String(p.item) : SYSML2_P4_HAS(p.type) ? `: ${p.type}` : '';
    const d = {
      id, label: elName(n), type: t || 'sysml2.Part', icKind, portDir, st, sub, tone,
      shape: 'sysml2-p4-ic', col: P(id)[0], row: P(id)[1],
      aria: `${SYSML2_P4_WORD('Part', n)} ${elName(n)}${icKind === 'port' ? `, ${portDir} port` : ''}`,
    };
    return { ...d, ...SHAPE['sysml2-p4-ic'].size(d) };
  });
  const edges = SYSML2_P4_EDGELIST(model, view, I)
    .filter(e => SYSML2_P4_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const t = e.type || 'sysml2.Flow';
      const end = t === 'sysml2.Binding' ? { from: 'none', to: 'none' }
        : t === 'sysml2.Allocation' ? { from: 'none', to: 'open', dashed: true }
        : t === 'sysml2.InterfaceConn' ? { from: 'none', to: 'open' }
        : { from: 'none', to: 'arrow' };
      return {
        id: e.id, _id: e.id, type: t, from: e.from, to: e.to,
        label: SYSML2_P4_HAS(e.label) ? String(e.label).trim() : (t === 'sysml2.Binding' ? '=' : undefined),
        end, aria: SYSML2_P4_EARIA('Flow', e, I.at.get(e.from), I.at.get(e.to)),
      };
    });
  const dir = view.direction === 'down' || view.direction === 'up' ? 'down' : 'right';
  const g0 = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: dir, gap: 58, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const g = SYSML2_P4_MIRRORGEO(g0, view.direction);
  const legend = [
    SYSML2_P4_LEG('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><rect x="1" y="6" width="4" height="4" fill="var(--um-panel)" stroke="var(--um-cyan)"/>', 'Part & Ports', 'Interconnected part boundary'),
    SYSML2_P4_LEG('<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-cyan)" stroke-width="1.6"/>', 'Item Flow', 'Directed signal/energy/material flow'),
  ];
  return SYSML2_P4_SNAPGEO({
    ...g, map: false, legend,
    order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
  }, SYSML2_P4_GRIDVAL(model, view));
}

const SYSML2_P4_INTERCONNECTION = registerDiagramType('sysml2.interconnection', {
  title: 'SysML v2 interconnection view',
  pack: 'sysml2',
  untyped: 'Part',
  untypedLine: 'Flow',
  elements: [
    { type: 'sysml2.Part', label: 'Part' },
    { type: 'sysml2.Port', label: 'Boundary Port' },
    { type: 'sysml2.Interface', label: 'Interface' },
    { type: 'sysml2.Item', label: 'Flow Item' },
    { type: 'sysml2.Package', label: 'Package' },
  ],
  lines: [
    { type: 'sysml2.Flow', label: 'Flow' },
    { type: 'sysml2.Binding', label: 'Binding (=)' },
    { type: 'sysml2.InterfaceConn', label: 'Interface Connector' },
    { type: 'sysml2.Allocation', label: 'Allocation' },
  ],
  props: {
    'sysml2.Port': [{ key: 'dir', label: 'Direction', kind: 'enum', options: ['in', 'out', 'inout'] }, { key: 'item', label: 'Flow Item', kind: 'text' }],
    'sysml2.Part': [{ key: 'type', label: 'Part Def', kind: 'text' }],
  },
  boxes: SYSML2_P4_IC_BOXES,
  layout: SYSML2_P4_IC_LAYOUT,
  validate(model, view) {
    const out = [], I = SYSML2_P4_IDX(model), shown = new Set(SYSML2_P4_ARR(view && view.nodeIds));
    shown.forEach(id => {
      const n = I.at.get(id), p = SYSML2_P4_P(n);
      if (n && n.type === 'sysml2.Port' && SYSML2_P4_HAS(p.dir) && !['in', 'out', 'inout'].includes(String(p.dir).toLowerCase())) {
        out.push({ level: 'error', rule: 'ic-port-dir', path: SYSML2_NODE_PATH(model, id, '.props.dir'), ids: [id], message: `ic-port-dir: invalid port direction ${jsonText(p.dir)}` });
      }
    });
    return out;
  },
  rules: SYSML2_P4_IC_RULES,
  word: SYSML2_P4_WORDHOOK('Part'),
  rows: SYSML2_P4_ROWSHOOK(['dir', 'item', 'type']),
  text: SYSML2_P4_TEXTHOOK(),
  describe(model, viewId) {
    const v = SYSML2_P4_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: a SysML v2 interconnection view of ${SYSML2_P4_PLURAL(ids.length, 'element')} and ${SYSML2_P4_PLURAL(es.length, 'connector')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${SYSML2_P4_WORD('Part', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: SYSML2_P4_EDITS('sysml2.Part', 'sysml2.Flow', new Set(['sysml2.Part', 'sysml2.Package'])),
  motion: {
    archetype: 'packet-flow',
    controls: [],
    enter: (svg, _geo, opts) => SYSML2_P4_ENTER(svg, opts, 440),
    interact: SYSML2_P4_FOCUS_INTERACT,
    scrub: (svg, geo, t) => SYSML2_P4_FLOW_SCRUB(svg, geo, t, { packets: true, packetTone: 'var(--um-cyan)' }),
    story(model, viewId) {
      const v = SYSML2_P4_VIEW(model, viewId);
      if (!v) return null;
      const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
      const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
      const steps = es.slice(0, 5).map((e, i) => ({
        view: viewId, select: e.from, highlight: [e.from, e.to, e.id], tour: [e.from, e.to],
        caption: `${i + 1}. ${elName(I.at.get(e.from))} transfers ${SYSML2_P4_HAS(e.label) ? e.label : 'signal'} to ${elName(I.at.get(e.to))}.`, duration: 3000,
      }));
      return steps.length ? { id: `ic-${viewId}`, title: `${labelOr(v.title, viewId)}: interface flow`, steps } : null;
    },
  },
});

/* ============================================================================
   7. sys.stock-flow — System Dynamics Stock & Flow
   ============================================================================ */
const SYSML2_P4_SD_RULES = {
  'sd-polarity': 'info link polarity must be + or - when specified',
};

function SYSML2_P4_SD_LAYOUT({ model, view, pos, memo }) {
  const I = SYSML2_P4_IDX(model), shown = [...new Set(SYSML2_P4_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (SYSML2_P4_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = SYSML2_P4_P(n), t = n.type || '';
    const sdKind = t === 'sys.FlowValve' ? 'valve' : t === 'sys.Auxiliary' ? 'aux' : t === 'sys.SourceSink' ? 'cloud' : t === 'sys.LoopMarker' ? 'loop' : 'stock';
    const tone = sdKind === 'stock' ? 'var(--um-cyan)' : sdKind === 'valve' ? 'var(--um-amber)' : sdKind === 'cloud' ? 'var(--um-slate)' : sdKind === 'loop' ? (String(p.polarity || '').toUpperCase().startsWith('B') ? 'var(--um-rose)' : 'var(--um-green)') : 'var(--um-violet)';
    const sub = SYSML2_P4_HAS(p.initial) ? `${p.initial}${SYSML2_P4_HAS(p.unit) ? ' ' + p.unit : ''}` : SYSML2_P4_HAS(p.rate) ? String(p.rate) : '';
    const d = {
      id, label: elName(n), type: t || 'sys.Stock', sdKind, tone, sub,
      level: SYSML2_P4_NUM(p.level, 0.58), pol: SYSML2_P4_HAS(p.polarity) ? String(p.polarity) : elName(n),
      shape: 'sysml2-p4-sd', col: P(id)[0], row: P(id)[1],
      aria: `${SYSML2_P4_WORD('Stock', n)} ${elName(n)}${sub ? `, ${sub}` : ''}`,
    };
    return { ...d, ...SHAPE['sysml2-p4-sd'].size(d) };
  });
  const edges = SYSML2_P4_EDGELIST(model, view, I)
    .filter(e => SYSML2_P4_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const t = e.type || 'sys.MaterialFlow', p = SYSML2_P4_P(e);
      const isInfo = t === 'sys.InfoLink' || t === 'sys.DelayLink';
      const pol = SYSML2_P4_HAS(p.polarity) ? String(p.polarity).trim() : '';
      const lbl = SYSML2_P4_HAS(e.label) ? String(e.label).trim() : pol || undefined;
      return {
        id: e.id, _id: e.id, type: t, from: e.from, to: e.to, label: lbl,
        weight: isInfo ? 1 : 2,
        end: isInfo ? { from: 'none', to: 'open', dashed: t === 'sys.DelayLink' ? 'dot' : true } : { from: 'none', to: 'arrow' },
        aria: SYSML2_P4_EARIA('Material Flow', e, I.at.get(e.from), I.at.get(e.to)),
      };
    });
  const dir = view.direction === 'down' || view.direction === 'up' ? 'down' : 'right';
  const g0 = layoutTyped({ nodes, edges, direction: dir, gap: 58, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const g = SYSML2_P4_MIRRORGEO(g0, view.direction);
  const legend = [
    SYSML2_P4_LEG('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><rect x="5" y="4" width="18" height="8" rx="1" fill="none" stroke="var(--um-cyan)"/>', 'Stock', 'Double-walled accumulation reservoir'),
    SYSML2_P4_LEG('<path d="M6 3L22 13H6L22 3Z" fill="var(--um-amber-f)" stroke="var(--um-amber)"/>', 'Flow Valve', 'Hourglass flow rate regulator'),
    SYSML2_P4_LEG('<path d="M2 8H24" stroke="var(--um-violet)" stroke-dasharray="4 3" stroke-width="1.4"/>', 'Info Link', 'Causal feedback (+/-)'),
  ];
  return SYSML2_P4_SNAPGEO({
    ...g, map: false, legend,
    order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
  }, SYSML2_P4_GRIDVAL(model, view));
}

const SYSML2_P4_STOCK_FLOW = registerDiagramType('sys.stock-flow', {
  title: 'System Dynamics stock & flow',
  pack: 'sysml2',
  untyped: 'Stock',
  untypedLine: 'Material Flow',
  elements: [
    { type: 'sys.Stock', label: 'Stock Reservoir' },
    { type: 'sys.FlowValve', label: 'Flow Valve' },
    { type: 'sys.Auxiliary', label: 'Auxiliary Variable' },
    { type: 'sys.SourceSink', label: 'Source / Sink' },
    { type: 'sys.LoopMarker', label: 'R / B Loop Marker' },
  ],
  lines: [
    { type: 'sys.MaterialFlow', label: 'Material Flow' },
    { type: 'sys.InfoLink', label: 'Causal Info Link' },
    { type: 'sys.DelayLink', label: 'Delay Link' },
  ],
  props: {
    'sys.Stock': [{ key: 'initial', label: 'Initial Value', kind: 'text' }, { key: 'unit', label: 'Unit', kind: 'text' }, { key: 'level', label: 'Fill Level (0..1)', kind: 'number' }],
    'sys.FlowValve': [{ key: 'rate', label: 'Rate', kind: 'text' }],
    'sys.LoopMarker': [{ key: 'polarity', label: 'Polarity (R/B)', kind: 'text' }],
    'sys.InfoLink': [{ key: 'polarity', label: 'Polarity (+/-)', kind: 'enum', options: ['+', '-'] }],
  },
  layout: SYSML2_P4_SD_LAYOUT,
  validate(model, view) {
    const out = [], I = SYSML2_P4_IDX(model), shown = new Set(SYSML2_P4_ARR(view && view.nodeIds));
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const pol = SYSML2_P4_P(e).polarity;
      if (e.type === 'sys.InfoLink' && SYSML2_P4_HAS(pol) && !['+', '-'].includes(String(pol).trim())) {
        out.push({ level: 'error', rule: 'sd-polarity', path: `edges[${i}].props.polarity`, ids: [e.id], message: `sd-polarity: info link polarity ${jsonText(pol)} must be + or -` });
      }
    });
    return out;
  },
  rules: SYSML2_P4_SD_RULES,
  word: SYSML2_P4_WORDHOOK('Stock'),
  rows: SYSML2_P4_ROWSHOOK(['initial', 'unit', 'rate', 'polarity']),
  text: SYSML2_P4_TEXTHOOK(),
  describe(model, viewId) {
    const v = SYSML2_P4_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: a System Dynamics stock & flow model of ${SYSML2_P4_PLURAL(ids.length, 'element')} and ${SYSML2_P4_PLURAL(es.length, 'link')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${SYSML2_P4_WORD('Stock', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: SYSML2_P4_EDITS('sys.Stock', 'sys.MaterialFlow'),
  motion: {
    archetype: 'loop-circulation',
    controls: [],
    enter: (svg, _geo, opts) => SYSML2_P4_ENTER(svg, opts, 440),
    interact: SYSML2_P4_FOCUS_INTERACT,
    scrub: (svg, geo, t) => SYSML2_P4_FLOW_SCRUB(svg, geo, t, { packets: true, waveActive: true, packetTone: 'var(--um-amber)' }),
    story(model, viewId) {
      const v = SYSML2_P4_VIEW(model, viewId);
      if (!v) return null;
      const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
      const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
      const steps = es.slice(0, 5).map((e, i) => ({
        view: viewId, select: e.from, highlight: [e.from, e.to, e.id], tour: [e.from, e.to],
        caption: `${i + 1}. ${elName(I.at.get(e.from))} drives ${elName(I.at.get(e.to))}${SYSML2_P4_HAS(e.label) ? ` (${e.label})` : ''}.`, duration: 3100,
      }));
      return steps.length ? { id: `sd-${viewId}`, title: `${labelOr(v.title, viewId)}: feedback loop`, steps } : null;
    },
  },
});

/* ============================================================================
   8. sysml2.action-flow — SysML v2 Action Flow View
   ============================================================================ */
const SYSML2_P4_ACT_RULES = {
  'action-self-control': 'start, done, and fork/join nodes cannot self-loop',
};

function SYSML2_P4_ACT_BOXES(model, view) {
  const I = SYSML2_P4_IDX(model), shown = SYSML2_P4_ARR(view && view.nodeIds).filter(id => I.at.has(id));
  const parts = new Set(shown.filter(id => I.at.get(id).type === 'sysml2.Partition'));
  const kids = new Map([...parts].map(p => [p, []]));
  shown.forEach(id => {
    const n = I.at.get(id);
    if (n.parent && parts.has(n.parent) && id !== n.parent) kids.get(n.parent).push(id);
  });
  return [...parts].filter(p => kids.get(p).length > 0).map(p => ({
    id: p, label: elName(I.at.get(p)), title: `«partition» ${elName(I.at.get(p))}`, shape: 'sysml2-p4-frame', head: 24,
    strokeVar: 'var(--um-green)',
    nodeIds: kids.get(p).filter(k => !parts.has(k) || kids.get(k).length === 0),
  }));
}

function SYSML2_P4_ACT_LAYOUT({ model, view, pos, memo }) {
  const I = SYSML2_P4_IDX(model), shown = [...new Set(SYSML2_P4_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), boxes = SYSML2_P4_ACT_BOXES(model, view), boxIds = new Set(boxes.map(b => b.id));
  const down = view.direction === 'down' || view.direction === 'up';
  const P = id => (SYSML2_P4_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !boxIds.has(id)).map(id => {
    const n = I.at.get(id), p = SYSML2_P4_P(n), t = n.type || '';
    const actKind = t === 'sysml2.StartNode' ? 'start' : t === 'sysml2.DoneNode' ? 'done' : t === 'sysml2.Decision' ? 'decision' : t === 'sysml2.ForkJoin' ? 'fork' : t === 'sysml2.Pin' ? 'pin' : 'action';
    const tone = actKind === 'decision' ? 'var(--um-amber)' : actKind === 'pin' ? 'var(--um-violet)' : actKind === 'done' ? 'var(--um-rose)' : 'var(--um-green)';
    const sub = SYSML2_P4_HAS(p.guard) ? `[${p.guard}]` : SYSML2_P4_HAS(p.duration) ? String(p.duration) : '';
    const d = {
      id, label: elName(n), type: t || 'sysml2.Action', actKind, down, tone, sub,
      shape: 'sysml2-p4-act', col: P(id)[0], row: P(id)[1],
      aria: `${SYSML2_P4_WORD('Action', n)} ${elName(n)}`,
    };
    return { ...d, ...SHAPE['sysml2-p4-act'].size(d) };
  });
  const edges = SYSML2_P4_EDGELIST(model, view, I)
    .filter(e => SYSML2_P4_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const t = e.type || 'sysml2.Succession';
      const isItem = t === 'sysml2.ItemFlow';
      return {
        id: e.id, _id: e.id, type: t, from: e.from, to: e.to,
        label: SYSML2_P4_HAS(e.label) ? String(e.label).trim() : undefined,
        end: isItem ? { from: 'none', to: 'open', dashed: true } : { from: 'none', to: 'arrow' },
        aria: SYSML2_P4_EARIA('Succession', e, I.at.get(e.from), I.at.get(e.to)),
      };
    });
  const g0 = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: down ? 'down' : 'right', gap: 54, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const g = SYSML2_P4_MIRRORGEO(g0, view.direction);
  const legend = [
    SYSML2_P4_LEG('<rect x="3" y="2" width="22" height="12" rx="6" fill="var(--um-green-f)" stroke="var(--um-green)"/>', 'Action', 'SysML v2 executable action'),
    SYSML2_P4_LEG('<rect x="11" y="2" width="5" height="12" rx="1" fill="var(--um-text)"/>', 'Fork / Join', 'Parallel concurrency bar'),
    SYSML2_P4_LEG('<polygon points="14,2 22,8 14,14 6,8" fill="var(--um-amber-f)" stroke="var(--um-amber)"/>', 'Decision', 'Guarded branch gateway'),
  ];
  return SYSML2_P4_SNAPGEO({
    ...g, map: false, legend,
    order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
  }, SYSML2_P4_GRIDVAL(model, view));
}

const SYSML2_P4_ACTION_FLOW = registerDiagramType('sysml2.action-flow', {
  title: 'SysML v2 action flow view',
  pack: 'sysml2',
  untyped: 'Action',
  untypedLine: 'Succession',
  elements: [
    { type: 'sysml2.StartNode', label: 'Start' },
    { type: 'sysml2.Action', label: 'Action' },
    { type: 'sysml2.Decision', label: 'Decision' },
    { type: 'sysml2.ForkJoin', label: 'Fork / Join' },
    { type: 'sysml2.Pin', label: 'Parameter Pin' },
    { type: 'sysml2.DoneNode', label: 'Done' },
    { type: 'sysml2.Partition', label: 'Partition' },
  ],
  lines: [
    { type: 'sysml2.Succession', label: 'Succession (then)' },
    { type: 'sysml2.ItemFlow', label: 'Item Flow' },
    { type: 'sysml2.ControlFlow', label: 'Control Flow' },
  ],
  props: {
    'sysml2.Action': [{ key: 'duration', label: 'Duration', kind: 'text' }, { key: 'guard', label: 'Guard', kind: 'text' }],
  },
  boxes: SYSML2_P4_ACT_BOXES,
  layout: SYSML2_P4_ACT_LAYOUT,
  validate(model, view) {
    const out = [], I = SYSML2_P4_IDX(model), shown = new Set(SYSML2_P4_ARR(view && view.nodeIds));
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const fn = I.at.get(e.from);
      if (e.from === e.to && fn && ['sysml2.StartNode', 'sysml2.DoneNode', 'sysml2.ForkJoin'].includes(fn.type)) {
        out.push({ level: 'error', rule: 'action-self-control', path: `edges[${i}]`, ids: [e.id], message: `action-self-control: ${elName(fn)} cannot self-loop` });
      }
    });
    return out;
  },
  rules: SYSML2_P4_ACT_RULES,
  word: SYSML2_P4_WORDHOOK('Action'),
  rows: SYSML2_P4_ROWSHOOK(['duration', 'guard']),
  text: SYSML2_P4_TEXTHOOK(),
  describe(model, viewId) {
    const v = SYSML2_P4_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: a SysML v2 action flow of ${SYSML2_P4_PLURAL(ids.length, 'step')} and ${SYSML2_P4_PLURAL(es.length, 'flow')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${SYSML2_P4_WORD('Action', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: SYSML2_P4_EDITS('sysml2.Action', 'sysml2.Succession', new Set(['sysml2.Partition'])),
  motion: {
    archetype: 'packet-flow',
    controls: [],
    enter: (svg, _geo, opts) => SYSML2_P4_ENTER(svg, opts, 420),
    interact: SYSML2_P4_FOCUS_INTERACT,
    scrub: (svg, geo, t) => SYSML2_P4_FLOW_SCRUB(svg, geo, t, { packets: true, waveActive: true, packetTone: 'var(--um-green)' }),
    story(model, viewId) {
      const v = SYSML2_P4_VIEW(model, viewId);
      if (!v) return null;
      const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
      const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
      const steps = es.slice(0, 6).map((e, i) => ({
        view: viewId, select: e.to, highlight: [e.from, e.to, e.id], tour: [e.from, e.to],
        caption: `${i + 1}. Token advances from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}.`, duration: 2900,
      }));
      return steps.length ? { id: `act-${viewId}`, title: `${labelOr(v.title, viewId)}: action execution`, steps } : null;
    },
  },
});

/* ============================================================================
   9. sysml2.state-transition — SysML v2 State Transition View
   ============================================================================ */
const SYSML2_P4_ST_RULES = {
  'state-initial-in': 'initial state pseudostate cannot have incoming transitions',
};

function SYSML2_P4_ST_BOXES(model, view) {
  const I = SYSML2_P4_IDX(model), shown = SYSML2_P4_ARR(view && view.nodeIds).filter(id => I.at.has(id));
  const comps = new Set(shown.filter(id => I.at.get(id).type === 'sysml2.CompositeState'));
  const kids = new Map([...comps].map(c => [c, []]));
  shown.forEach(id => {
    const n = I.at.get(id);
    if (n.parent && comps.has(n.parent) && id !== n.parent) kids.get(n.parent).push(id);
  });
  return [...comps].filter(c => kids.get(c).length > 0).map(c => ({
    id: c, label: elName(I.at.get(c)), title: `«state» ${elName(I.at.get(c))}`, shape: 'sysml2-p4-frame', head: 24,
    strokeVar: 'var(--um-violet)',
    nodeIds: kids.get(c).filter(k => !comps.has(k) || kids.get(k).length === 0),
  }));
}

function SYSML2_P4_ST_LAYOUT({ model, view, pos, memo }) {
  const I = SYSML2_P4_IDX(model), shown = [...new Set(SYSML2_P4_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), boxes = SYSML2_P4_ST_BOXES(model, view), boxIds = new Set(boxes.map(b => b.id));
  const P = id => (SYSML2_P4_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !boxIds.has(id)).map(id => {
    const n = I.at.get(id), p = SYSML2_P4_P(n), t = n.type || '';
    const stKind = t === 'sysml2.InitialState' ? 'initial' : t === 'sysml2.FinalState' ? 'final' : t === 'sysml2.Decision' ? 'decision' : 'state';
    const compRows = [];
    if (SYSML2_P4_HAS(p.entry)) compRows.push(`entry / ${p.entry}`);
    if (SYSML2_P4_HAS(p.do)) compRows.push(`do / ${p.do}`);
    if (SYSML2_P4_HAS(p.exit)) compRows.push(`exit / ${p.exit}`);
    const tone = stKind === 'final' ? 'var(--um-rose)' : stKind === 'decision' ? 'var(--um-amber)' : 'var(--um-violet)';
    const d = {
      id, label: elName(n), type: t || 'sysml2.State', stKind, compRows, tone,
      shape: 'sysml2-p4-st', col: P(id)[0], row: P(id)[1],
      aria: `${SYSML2_P4_WORD('State', n)} ${elName(n)}`,
    };
    return { ...d, ...SHAPE['sysml2-p4-st'].size(d) };
  });
  const edges = SYSML2_P4_EDGELIST(model, view, I)
    .filter(e => SYSML2_P4_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const p = SYSML2_P4_P(e), t = e.type || 'sysml2.Transition';
      const parts = [SYSML2_P4_HAS(p.trigger) ? String(p.trigger) : '', SYSML2_P4_HAS(p.guard) ? `[${p.guard}]` : '', SYSML2_P4_HAS(p.effect) ? `/ ${p.effect}` : ''].filter(Boolean);
      const lbl = SYSML2_P4_HAS(e.label) ? String(e.label).trim() : parts.length ? parts.join(' ') : undefined;
      return {
        id: e.id, _id: e.id, type: t, from: e.from, to: e.to, label: lbl,
        end: t === 'sysml2.Exhibits' ? { from: 'none', to: 'open', dashed: true } : { from: 'none', to: 'arrow' },
        aria: SYSML2_P4_EARIA('Transition', e, I.at.get(e.from), I.at.get(e.to)),
      };
    });
  const dir = view.direction === 'down' || view.direction === 'up' ? 'down' : 'right';
  const g0 = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: dir, gap: 58, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const g = SYSML2_P4_MIRRORGEO(g0, view.direction);
  const legend = [
    SYSML2_P4_LEG('<rect x="3" y="2" width="22" height="12" rx="5" fill="var(--um-violet-f)" stroke="var(--um-violet)"/>', 'State', 'entry / do / exit compartments'),
    SYSML2_P4_LEG('<circle cx="14" cy="8" r="5" fill="var(--um-violet)"/><circle cx="24" cy="8" r="5" fill="var(--um-panel)" stroke="var(--um-rose)"/><circle cx="24" cy="8" r="2.5" fill="var(--um-rose)"/>', 'Initial / Final', 'Pseudostate markers'),
  ];
  return SYSML2_P4_SNAPGEO({
    ...g, map: false, legend,
    order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
  }, SYSML2_P4_GRIDVAL(model, view));
}

const SYSML2_P4_STATE_TRANSITION = registerDiagramType('sysml2.state-transition', {
  title: 'SysML v2 state transition view',
  pack: 'sysml2',
  untyped: 'State',
  untypedLine: 'Transition',
  elements: [
    { type: 'sysml2.InitialState', label: 'Initial' },
    { type: 'sysml2.State', label: 'State' },
    { type: 'sysml2.CompositeState', label: 'Composite State' },
    { type: 'sysml2.Decision', label: 'Choice' },
    { type: 'sysml2.FinalState', label: 'Final' },
  ],
  lines: [
    { type: 'sysml2.Transition', label: 'Transition' },
    { type: 'sysml2.Exhibits', label: 'Exhibits' },
  ],
  props: {
    'sysml2.State': [{ key: 'entry', label: 'Entry Action', kind: 'text' }, { key: 'do', label: 'Do Action', kind: 'text' }, { key: 'exit', label: 'Exit Action', kind: 'text' }],
    'sysml2.Transition': [{ key: 'trigger', label: 'Trigger', kind: 'text' }, { key: 'guard', label: 'Guard', kind: 'text' }, { key: 'effect', label: 'Effect', kind: 'text' }],
  },
  boxes: SYSML2_P4_ST_BOXES,
  layout: SYSML2_P4_ST_LAYOUT,
  validate(model, view) {
    const out = [], I = SYSML2_P4_IDX(model), shown = new Set(SYSML2_P4_ARR(view && view.nodeIds));
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const tn = I.at.get(e.to);
      if (tn && tn.type === 'sysml2.InitialState') {
        out.push({ level: 'error', rule: 'state-initial-in', path: `edges[${i}]`, ids: [e.id, e.to], message: `state-initial-in: initial state ${elName(tn)} cannot have incoming transition` });
      }
    });
    return out;
  },
  rules: SYSML2_P4_ST_RULES,
  word: SYSML2_P4_WORDHOOK('State'),
  rows: SYSML2_P4_ROWSHOOK(['entry', 'do', 'exit']),
  text: SYSML2_P4_TEXTHOOK(),
  describe(model, viewId) {
    const v = SYSML2_P4_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: a SysML v2 state transition view of ${SYSML2_P4_PLURAL(ids.length, 'state')} and ${SYSML2_P4_PLURAL(es.length, 'transition')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${SYSML2_P4_WORD('State', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: SYSML2_P4_EDITS('sysml2.State', 'sysml2.Transition', new Set(['sysml2.CompositeState'])),
  motion: {
    archetype: 'state-transition',
    controls: [],
    enter: (svg, _geo, opts) => SYSML2_P4_ENTER(svg, opts, 440),
    interact: SYSML2_P4_FOCUS_INTERACT,
    scrub: (svg, geo, t) => SYSML2_P4_FLOW_SCRUB(svg, geo, t, { waveActive: true }),
    story(model, viewId) {
      const v = SYSML2_P4_VIEW(model, viewId);
      if (!v) return null;
      const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
      const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
      const steps = es.slice(0, 5).map((e, i) => ({
        view: viewId, select: e.to, highlight: [e.from, e.to, e.id], tour: [e.from, e.to],
        caption: `${i + 1}. Transition ${elName(I.at.get(e.from))} -> ${elName(I.at.get(e.to))}${SYSML2_P4_HAS(e.label) ? ` (${e.label})` : ''}.`, duration: 3000,
      }));
      return steps.length ? { id: `st-${viewId}`, title: `${labelOr(v.title, viewId)}: state lifecycle`, steps } : null;
    },
  },
});

/* ============================================================================
   10. sysml2.sequence — SysML v2 Sequence View
   ============================================================================ */
const SYSML2_P4_SEQ_RULES = {
  'seq-message-ends': 'every sequence message must connect two lifelines in the view',
  'seq-sort': 'message sort must be sync, async, reply, or event',
};

function SYSML2_P4_SEQ_BOXES(model, view) {
  const I = SYSML2_P4_IDX(model), shown = SYSML2_P4_ARR(view && view.nodeIds).filter(id => I.at.has(id));
  return shown.filter(id => I.at.get(id).type === 'sysml2.CombinedFragment').map(id => {
    const n = I.at.get(id), p = SYSML2_P4_P(n);
    const op = SYSML2_P4_HAS(p.operator) ? String(p.operator) : 'loop';
    return {
      id, label: elName(n), title: `${op}${SYSML2_P4_HAS(p.guard) ? ` [${p.guard}]` : ''}`, operator: op,
      shape: 'sysml2-p4-frag', nodeIds: [],
    };
  });
}

function SYSML2_P4_SEQ_LAYOUT(model, view, { pos = {} } = {}) {
  const I = SYSML2_P4_IDX(model), shown = [...new Set(SYSML2_P4_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const frags = shown.filter(id => I.at.get(id).type === 'sysml2.CombinedFragment');
  const fragSet = new Set(frags);
  const lifelines = shown.filter(id => !fragSet.has(id));
  const down = view.direction === 'down';
  const P = id => {
    const raw = SYSML2_P4_OBJ(pos) && Object.hasOwn(pos, id) ? safePin(pos[id], -200, 200) : null;
    return !raw ? null : Array.isArray(raw) ? raw : [raw.x, raw.y];
  };
  lifelines.sort((a, b) => {
    const pa = P(a), pb = P(b);
    if (pa && pb && pa[0] !== pb[0]) return pa[0] - pb[0];
    return shown.indexOf(a) - shown.indexOf(b);
  });
  const baseStep = down ? 210 : 184, minGap = down ? 48 : 36, startX = 48, topY = 28, msgStep = 56;
  const esAll = SYSML2_P4_EDGELIST(model, view, I).filter(e => SYSML2_P4_OBJ(e) && lifelines.includes(e.from) && lifelines.includes(e.to));
  const msgSpanH = Math.max(2, esAll.length) * msgStep + 38;
  let cursorX = startX;
  const nodes = lifelines.map((id, i) => {
    const n = I.at.get(id), pin = P(id), isActor = n.type === 'sysml2.ActorLifeline';
    const d = {
      id, label: elName(n), type: n.type || 'sysml2.PartLifeline', isActor,
      st: isActor ? '«actor»' : '«part»', tone: SYSML2_P4_TONE(SYSML2_P4_P(n).tone, i),
      shape: 'sysml2-p4-seq', k: 'file', col: pin ? pin[0] : i, row: pin ? pin[1] : 0,
      aria: `${SYSML2_P4_WORD('Part Lifeline', n)} ${elName(n)}`,
    };
    const sz = SHAPE['sysml2-p4-seq'].size(d);
    const x = cursorX, y = topY + (pin && pin[1] ? pin[1] * 12 : 0);
    cursorX += Math.max(baseStep, sz.w + minGap);
    return { ...d, ...sz, x: r2(x), y: r2(y) };
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const maxHeadBot = nodes.length ? maxOf(nodes.map(n => n.y + n.h), topY + 48) : topY + 48;
  const firstMsgY = maxHeadBot + 36;
  const stems = nodes.map(n => ({
    id: n.id, x: r2(n.x + n.w / 2), y1: r2(n.y + n.h), y2: r2(firstMsgY + msgSpanH), tone: n.tone,
  }));
  const activations = [];
  const edges = esAll.map((e, i) => {
    const s = byId[e.from], t = byId[e.to], p = SYSML2_P4_P(e);
    const sort = String(p.sort || 'sync').toLowerCase();
    const my = r2(firstMsgY + i * msgStep);
    const sx = r2(s.x + s.w / 2), tx = r2(t.x + t.w / 2);
    const self = s === t;
    const pts = self
      ? [[sx, my], [r2(sx + 34), my], [r2(sx + 34), r2(my + 20)], [sx, r2(my + 20)]]
      : [[sx, my], [tx, my]];
    const lblText = SYSML2_P4_HAS(e.label) ? String(e.label).trim() : undefined;
    const lw = lblText ? Math.max(36, Math.ceil(textW(lblText, 10) + 12)) : 0;
    const lx = self ? r2(sx + 38) : r2((sx + tx) / 2 - lw / 2);
    const ly = self ? r2(my + 2) : r2(my - 18);
    if (!self) {
      activations.push({ x: r2(tx - 5), y: r2(my - 4), w: 10, h: 24, tone: t.tone });
    }
    return {
      id: e.id, _id: e.id, type: e.type || 'sysml2.Message', from: e.from, to: e.to, s, t,
      p1: pts[0], p2: pts[pts.length - 1], fs: sx <= tx ? 'R' : 'L', ts: sx <= tx ? 'L' : 'R', pts,
      label: lblText, ...(lblText ? { lbl: { x: lx, y: ly, w: lw, h: 15 } } : {}),
      end: sort === 'reply' ? { from: 'none', to: 'open', dashed: true } : sort === 'async' ? { from: 'none', to: 'open' } : { from: 'none', to: 'arrow' },
      aria: SYSML2_P4_EARIA('Message', e, I.at.get(e.from), I.at.get(e.to)),
    };
  });
  const families = frags.map((fid, idx) => {
    const fn = I.at.get(fid), fp = SYSML2_P4_P(fn);
    const cov = SYSML2_P4_ARR(fp.covers).filter(id => byId[id]).map(id => byId[id]);
    const targets = cov.length ? cov : nodes;
    const fx = targets.length ? minOf(targets.map(n => n.x), 24) - 14 : 24;
    const fx2 = targets.length ? maxOf(targets.map(n => n.x + n.w), 360) + 14 : 360;
    const m0 = Math.round(safeNum(fp.fromMsg, 0, 0, Math.max(0, edges.length)));
    const m1 = Math.max(m0, Math.round(safeNum(fp.toMsg, Math.max(0, edges.length - 1), m0, Math.max(m0, edges.length))));
    const fy = r2(firstMsgY + m0 * msgStep - 28 - idx * 4);
    const fy2 = r2(firstMsgY + m1 * msgStep + 20 + idx * 4);
    const op = SYSML2_P4_HAS(fp.operator) ? String(fp.operator) : 'loop';
    return {
      id: fid, label: elName(fn), title: `${op} ${elName(fn)}`, operator: op,
      shape: 'sysml2-p4-frag', nodeIds: [],
      x: r2(fx), y: fy, w: r2(Math.max(180, fx2 - fx)), h: r2(Math.max(64, fy2 - fy)),
      strokeVar: 'var(--um-violet)',
    };
  });
  families.forEach(f => { byId[f.id] = f; });
  const bounds = SYSML2_P4_BOUNDS([...nodes, ...stems.map(s => ({ x: s.x - 10, y: s.y1, w: 20, h: s.y2 - s.y1 }))], families, 24);
  const legend = [
    SYSML2_P4_LEG('<line x1="14" y1="2" x2="14" y2="14" stroke="var(--um-muted)" stroke-dasharray="3 2" stroke-width="1.5"/>', 'Lifeline', 'Part/Actor vertical execution axis'),
    SYSML2_P4_LEG('<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-cyan)" stroke-width="1.5"/>', 'Message', 'Sync / async / reply interaction'),
  ];
  return SYSML2_P4_SNAPGEO(SYSML2_P4_MIRRORGEO({
    nodes, edges, groups: [], families, byId, bounds, map: false, legend,
    order: [...families.map(f => f.id), ...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    sysml2Seq: { stems, activations },
  }, view.direction === 'left' || view.direction === 'up' ? view.direction : 'right'), SYSML2_P4_GRIDVAL(model, view));
}

const SYSML2_P4_SEQUENCE = registerDiagramType('sysml2.sequence', {
  title: 'SysML v2 sequence view',
  pack: 'sysml2',
  untyped: 'Part Lifeline',
  untypedLine: 'Message',
  elements: [
    { type: 'sysml2.PartLifeline', label: 'Part Lifeline' },
    { type: 'sysml2.ActorLifeline', label: 'Actor Lifeline' },
    { type: 'sysml2.CombinedFragment', label: 'Combined Fragment' },
  ],
  lines: [{ type: 'sysml2.Message', label: 'Message' }],
  props: {
    'sysml2.Message': [{ key: 'sort', label: 'Sort', kind: 'enum', options: ['sync', 'async', 'reply', 'event'] }],
    'sysml2.CombinedFragment': [{ key: 'operator', label: 'Operator', kind: 'enum', options: ['loop', 'alt', 'opt', 'par'] }],
  },
  boxes: SYSML2_P4_SEQ_BOXES,
  layout: { run: SYSML2_P4_SEQ_LAYOUT, rank: false },
  draw(g) {
    const seq = g.sysml2Seq;
    if (!seq) return { under: '', over: '' };
    const stems = seq.stems.map(s => `<line x1="${s.x}" y1="${s.y1}" x2="${s.x}" y2="${s.y2}" class="sysml2-lifeline-stem" stroke="var(--um-border-2)" stroke-width="1.4" stroke-dasharray="5 4"/>`).join('');
    const acts = seq.activations.map(a => `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="2" class="sysml2-activation" fill="color-mix(in srgb, ${a.tone} 22%, var(--um-panel))" stroke="${a.tone}" stroke-width="1.2"/>`).join('');
    return { under: `<g class="sysml2-p4-seq-layer">${stems}${acts}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = SYSML2_P4_IDX(model), shown = new Set(SYSML2_P4_ARR(view && view.nodeIds));
    const explicitEdges = Array.isArray(view && view.edges);
    const edgeList = explicitEdges ? SYSML2_P4_EDGELIST(model, view, I) : I.edges;
    edgeList.forEach((e, i) => {
      if (!SYSML2_P4_OBJ(e) || isGone(e)) return;
      const badModelEnd = !I.at.has(e.from) || !I.at.has(e.to);
      if (explicitEdges) {
        if (!shown.has(e.from) || !shown.has(e.to)) {
          out.push({ level: 'error', rule: 'seq-message-ends', path: `views.edges[${i}]`, ids: [e.id], message: `seq-message-ends: message "${e.id}" endpoint missing from view` });
        }
      } else if (badModelEnd || (shown.has(e.from) && shown.has(e.to))) {
        if (!shown.has(e.from) || !shown.has(e.to)) {
          out.push({ level: 'error', rule: 'seq-message-ends', path: `edges[${i}]`, ids: [e.id], message: `seq-message-ends: message "${e.id}" endpoint missing from view` });
        }
      }
      const sort = SYSML2_P4_P(e).sort;
      if (SYSML2_P4_HAS(sort) && !['sync', 'async', 'reply', 'event'].includes(String(sort).toLowerCase())) {
        out.push({ level: 'warning', rule: 'seq-sort', path: `edges[${i}].props.sort`, ids: [e.id], message: `seq-sort: unknown message sort ${jsonText(sort)}` });
      }
    });
    return out;
  },
  rules: SYSML2_P4_SEQ_RULES,
  word: SYSML2_P4_WORDHOOK('Part Lifeline'),
  rows: SYSML2_P4_ROWSHOOK(['operator']),
  text: SYSML2_P4_TEXTHOOK(),
  describe(model, viewId) {
    const v = SYSML2_P4_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: a SysML v2 sequence view of ${SYSML2_P4_PLURAL(ids.length, 'participant')} and ${SYSML2_P4_PLURAL(es.length, 'message')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${SYSML2_P4_WORD('Part Lifeline', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: (() => {
    const base = SYSML2_P4_EDITS('sysml2.PartLifeline', 'sysml2.Message');
    return {
      ...base,
      remove(model, view, ids, fromModel) {
        const V = SYSML2_P4_VIEW(model, view);
        const raw = SYSML2_P4_ARR(ids).filter(Boolean);
        if (!V || !raw.length) return null;
        if (fromModel) return raw.map(id => ({ op: 'delete', id }));
        if (!Array.isArray(V.edges)) return base.remove(model, view, ids, false);
        const idSet = new Set(raw);
        const I = SYSML2_P4_IDX(model);
        const depEdges = SYSML2_P4_EDGELIST(model, V, I)
          .filter(e => SYSML2_P4_OBJ(e) && !idSet.has(e.id) && (idSet.has(e.from) || idSet.has(e.to)))
          .map(e => e.id);
        return [...new Set([...raw, ...depEdges])].map(id => ({ op: 'hide', id, view: V.id }));
      },
    };
  })(),
  motion: {
    archetype: 'sequence-cascade',
    controls: [],
    enter: (svg, _geo, opts) => SYSML2_P4_ENTER(svg, opts, 420),
    interact: SYSML2_P4_FOCUS_INTERACT,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = SYSML2_P4_CLAMP01(t), reset = u >= 0.999;
      const edges = (geo && geo.edges) || [];
      svg.querySelectorAll('.node[data-id],.family').forEach(el => SYSML2_P4_STY(el, 'opacity', '1'));
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = reset ? 1 : SYSML2_P4_CLAMP01((u - (i / Math.max(1, edges.length)) * 0.65) / 0.25);
        SYSML2_P4_STY(el, 'opacity', reset ? '1' : String(r2(0.18 + 0.82 * f)));
      });
      svg.querySelectorAll('.sysml2-activation').forEach((el, i) => {
        const f = reset ? 1 : SYSML2_P4_CLAMP01((u - (i / Math.max(1, edges.length)) * 0.65) / 0.25);
        SYSML2_P4_STY(el, 'opacity', reset ? '1' : String(r2(0.2 + 0.8 * f)));
      });
    },
    story(model, viewId) {
      const v = SYSML2_P4_VIEW(model, viewId);
      if (!v) return null;
      const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
      const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
      const steps = es.slice(0, 6).map((e, i) => ({
        view: viewId, select: e.from, highlight: [e.from, e.to, e.id], tour: [e.from, e.to],
        caption: `${i + 1}. ${elName(I.at.get(e.from))} sends ${SYSML2_P4_HAS(e.label) ? e.label : 'message'} to ${elName(I.at.get(e.to))}.`, duration: 2800,
      }));
      return steps.length ? { id: `seq-${viewId}`, title: `${labelOr(v.title, viewId)}: interaction trace`, steps } : null;
    },
  },
});

/* ============================================================================
   11. sysml2.grid — SysML v2 Grid / Matrix View
   ============================================================================ */
const SYSML2_P4_GRID_RULES = {
  'grid-rel-type': 'matrix relationship should use sysml2.Satisfy, sysml2.Verify, or sysml2.Allocate',
};

function SYSML2_P4_GRID_LAYOUT(model, view, { pos = {} } = {}) {
  const I = SYSML2_P4_IDX(model), shown = [...new Set(SYSML2_P4_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const rowsList = shown.filter(id => I.at.get(id).type !== 'sysml2.ColItem');
  const colsList = shown.filter(id => I.at.get(id).type === 'sysml2.ColItem');
  const down = view.direction === 'down';
  const P = id => {
    const raw = SYSML2_P4_OBJ(pos) && Object.hasOwn(pos, id) ? safePin(pos[id], -200, 200) : null;
    return !raw ? null : Array.isArray(raw) ? raw : [raw.x, raw.y];
  };
  const ord = (a, b) => {
    const pa = P(a), pb = P(b);
    if (pa && pb) return (pa[1] - pb[1]) || (pa[0] - pb[0]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  rowsList.sort(ord); colsList.sort(ord);

  const rowH = 44, colW = 132, hdrW = 188, hdrH = 52, gap = 8, startX = 24, startY = 24;
  const nodes = [], order = [];
  colsList.forEach((cid, c) => {
    const cn = I.at.get(cid), cp = SYSML2_P4_P(cn);
    const pin = P(cid);
    nodes.push({
      id: cid, label: elName(cn), type: cn.type || 'sysml2.ColItem', st: `«${cp.kind || 'part'}»`,
      tone: 'var(--um-cyan)', shape: 'sysml2-p4-gridhdr', k: 'file',
      x: down ? startX : startX + hdrW + gap + c * (colW + gap),
      y: down ? startY + hdrH + gap + c * (rowH + gap) : startY,
      w: down ? hdrW : colW, h: down ? rowH : hdrH, col: pin ? pin[0] : (down ? 0 : c + 1), row: pin ? pin[1] : (down ? c + 1 : 0),
      aria: `${SYSML2_P4_WORD('Col Item', cn)} ${elName(cn)}`,
    });
    order.push(cid);
  });
  rowsList.forEach((rid, r) => {
    const rn = I.at.get(rid), rp = SYSML2_P4_P(rn);
    const pin = P(rid);
    nodes.push({
      id: rid, label: elName(rn), type: rn.type || 'sysml2.RowItem', st: `«${rp.kind || 'req'}»${SYSML2_P4_HAS(rp.reqId) ? ' ' + rp.reqId : ''}`,
      tone: 'var(--um-violet)', shape: 'sysml2-p4-gridhdr', k: 'file',
      x: down ? startX + hdrW + gap + r * (colW + gap) : startX,
      y: down ? startY : startY + hdrH + gap + r * (rowH + gap),
      w: down ? colW : hdrW, h: down ? hdrH : rowH, col: pin ? pin[0] : (down ? r + 1 : 0), row: pin ? pin[1] : (down ? 0 : r + 1),
      aria: `${SYSML2_P4_WORD('Row Item', rn)} ${elName(rn)}`,
    });
    order.push(rid);
  });
  const rels = SYSML2_P4_EDGELIST(model, view, I).filter(e => SYSML2_P4_OBJ(e) && shownSet.has(e.from) && shownSet.has(e.to));
  const cells = [];
  rowsList.forEach((rid, r) => {
    colsList.forEach((cid, c) => {
      const hit = rels.find(e => (e.from === rid && e.to === cid) || (e.from === cid && e.to === rid));
      const x = down ? startX + hdrW + gap + r * (colW + gap) : startX + hdrW + gap + c * (colW + gap);
      const y = down ? startY + hdrH + gap + c * (rowH + gap) : startY + hdrH + gap + r * (rowH + gap);
      const t = hit ? (hit.type || 'sysml2.Satisfy') : '';
      const sym = t === 'sysml2.Verify' ? '●' : t === 'sysml2.Allocate' ? '→' : hit ? '✓' : '—';
      const code = t === 'sysml2.Verify' ? 'verify' : t === 'sysml2.Allocate' ? 'alloc' : hit ? 'satisfy' : '';
      const tok = t === 'sysml2.Verify' ? '--um-green' : t === 'sysml2.Allocate' ? '--um-violet' : hit ? '--um-cyan' : '--um-border';
      cells.push({ x, y, w: down ? colW : colW, h: rowH, row: (down ? c : r) + 1, col: (down ? r : c) + 1, from: rid, to: cid, hit: !!hit, sym, code, tok });
    });
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const bounds = SYSML2_P4_BOUNDS([...nodes, ...cells], [], 24);
  const legend = [
    SYSML2_P4_LEG('<circle cx="14" cy="8" r="5" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>', 'Satisfy (✓)', 'Requirement satisfied by part'),
    SYSML2_P4_LEG('<circle cx="14" cy="8" r="5" fill="var(--um-green-f)" stroke="var(--um-green)"/>', 'Verify (●)', 'Verified by test case'),
    SYSML2_P4_LEG('<path d="M4 8H24M18 4L24 8L18 12" fill="none" stroke="var(--um-violet)" stroke-width="1.5"/>', 'Allocate (→)', 'Function/behavior allocation'),
  ];
  return SYSML2_P4_SNAPGEO({
    nodes, edges: [], groups: [], families: [], byId, bounds, map: false, legend, order,
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    sysml2Grid: { cells },
  }, SYSML2_P4_GRIDVAL(model, view));
}

const SYSML2_P4_GRID = registerDiagramType('sysml2.grid', {
  title: 'SysML v2 grid / matrix view',
  pack: 'sysml2',
  untyped: 'Row Item',
  untypedLine: null,
  elements: [
    { type: 'sysml2.RowItem', label: 'Row Item' },
    { type: 'sysml2.ColItem', label: 'Column Item' },
  ],
  lines: [
    { type: 'sysml2.Satisfy', label: 'Satisfy' },
    { type: 'sysml2.Verify', label: 'Verify' },
    { type: 'sysml2.Allocate', label: 'Allocate' },
  ],
  props: {
    'sysml2.RowItem': [{ key: 'kind', label: 'Kind', kind: 'text' }, { key: 'reqId', label: 'Req ID', kind: 'text' }],
    'sysml2.ColItem': [{ key: 'kind', label: 'Kind', kind: 'text' }],
  },
  layout: { run: SYSML2_P4_GRID_LAYOUT, rank: false, pins: false },
  draw(g) {
    const gr = g.sysml2Grid;
    if (!gr) return { under: '', over: '' };
    const cells = gr.cells.map(c => {
      const col = `var(${c.tok})`;
      const fill = c.hit ? `color-mix(in srgb, ${col} 13%, var(--um-panel))` : 'var(--um-panel-2)';
      const cx = r2(c.x + c.w / 2), cy = r2(c.y + c.h / 2);
      return `<g class="sysml2-grid-cell" data-row="${c.row}" data-col="${c.col}" data-from="${esc(c.from)}" data-to="${esc(c.to)}">`
        + `<rect x="${r2(c.x)}" y="${r2(c.y)}" width="${r2(c.w)}" height="${r2(c.h)}" rx="5" fill="${fill}" stroke="${col}" stroke-width="${c.hit ? 1.4 : 1}"/>`
        + (c.hit ? `<circle cx="${r2(c.x + 22)}" cy="${cy}" r="8" class="n-accent" fill="color-mix(in srgb, ${col} 22%, var(--um-panel))" stroke="${col}" stroke-width="1.2"/><text x="${r2(c.x + 22)}" y="${r2(cy + 3.5)}" text-anchor="middle" fill="${col}" style="font:700 10px var(--um-mono, monospace)">${esc(c.sym)}</text><text x="${r2(c.x + 36)}" y="${r2(cy + 3.5)}" fill="var(--um-text)" style="font:600 10px var(--um-mono, monospace)">${esc(c.code)}</text>` : `<text x="${cx}" y="${r2(cy + 3.5)}" text-anchor="middle" fill="var(--um-dim)" style="font:500 10px var(--um-mono, monospace)">—</text>`)
        + `</g>`;
    }).join('');
    return { under: `<g class="sysml2-p4-grid-cells">${cells}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = SYSML2_P4_IDX(model), shown = new Set(SYSML2_P4_ARR(view && view.nodeIds));
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      if (e.type && !['sysml2.Satisfy', 'sysml2.Verify', 'sysml2.Allocate'].includes(e.type)) {
        out.push({ level: 'warning', rule: 'grid-rel-type', path: `edges[${i}].type`, ids: [e.id], message: `grid-rel-type: unknown matrix relation ${jsonText(e.type)}` });
      }
    });
    return out;
  },
  rules: SYSML2_P4_GRID_RULES,
  word: SYSML2_P4_WORDHOOK('Row Item'),
  rows: SYSML2_P4_ROWSHOOK(['kind', 'reqId']),
  text: SYSML2_P4_TEXTHOOK(),
  describe(model, viewId) {
    const v = SYSML2_P4_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: a SysML v2 traceability grid of ${SYSML2_P4_PLURAL(ids.length, 'header')} and ${SYSML2_P4_PLURAL(es.length, 'mapping')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${SYSML2_P4_WORD('Row Item', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: SYSML2_P4_EDITS('sysml2.RowItem', 'sysml2.Satisfy'),
  motion: {
    archetype: 'data-morph',
    controls: [],
    enter: (svg, _geo, opts) => SYSML2_P4_ENTER(svg, opts, 400),
    interact(svg, _geo, targetId, active) {
      if (!svg) return;
      svg.classList.remove('um-has-crosshair');
      svg.querySelectorAll('.um-rc-hot, .um-cell-hot').forEach(el => el.classList.remove('um-rc-hot', 'um-cell-hot'));
      if (!active || !targetId) return;
      const hit = [...svg.querySelectorAll('[data-id], .sysml2-grid-cell')].find(el =>
        el.getAttribute('data-id') === targetId || el.getAttribute('data-from') === targetId || el.getAttribute('data-to') === targetId
      );
      if (!hit) return;
      const row = hit.getAttribute('data-row'), col = hit.getAttribute('data-col');
      svg.classList.add('um-has-crosshair');
      hit.classList.add('um-cell-hot');
      svg.querySelectorAll('[data-row], [data-col], .sysml2-grid-cell').forEach(el => {
        const r = el.getAttribute('data-row'), c = el.getAttribute('data-col');
        if (el.getAttribute('data-from') === targetId || el.getAttribute('data-to') === targetId || (row && r === row) || (col && c === col)) el.classList.add('um-rc-hot');
      });
    },
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = SYSML2_P4_CLAMP01(t), reset = u >= 0.999;
      const cells = [...svg.querySelectorAll('.sysml2-grid-cell')];
      cells.forEach((el, i) => {
        const f = reset ? 1 : SYSML2_P4_CLAMP01((u - (i / Math.max(1, cells.length)) * 0.65) / 0.28);
        SYSML2_P4_STY(el, 'opacity', reset ? '1' : String(r2(0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => SYSML2_P4_STY(el, 'opacity', '1'));
    },
    story(model, viewId) {
      const v = SYSML2_P4_VIEW(model, viewId);
      if (!v) return null;
      const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
      const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
      const steps = es.slice(0, 5).map((e, i) => ({
        view: viewId, select: e.from, highlight: [e.from, e.to],
        caption: `${i + 1}. ${elName(I.at.get(e.from))} maps to ${elName(I.at.get(e.to))} (${kindWord(e.type || 'sysml2.Satisfy')}).`, duration: 2900,
      }));
      return steps.length ? { id: `grid-${viewId}`, title: `${labelOr(v.title, viewId)}: allocation matrix`, steps } : null;
    },
  },
});

/* ============================================================================
   12. sysml2.browser — SysML v2 Model Tree Browser
   ============================================================================ */
const SYSML2_P4_BR_META = Object.freeze(Object.assign(Object.create(null), {
  'sysml2.Package': ['pkg', 'capability', '--um-slate', true],
  'sysml2.PartDef': ['part def', 'component', '--um-cyan', true],
  'sysml2.PartUsage': ['part', 'node', '--um-cyan', false],
  'sysml2.Port': ['port', 'interface', '--um-violet', false],
  'sysml2.Attribute': ['attr', 'tag', '--um-amber', false],
  'sysml2.Action': ['action', 'process', '--um-green', false],
  'sysml2.Requirement': ['req', 'shield', '--um-rose', false],
}));
const SYSML2_P4_BR_RULES = {
  'browser-cycle': 'model browser parent hierarchy must not contain cycles',
};

function SYSML2_P4_BR_LAYOUT(model, view, { pos = {} } = {}) {
  const I = SYSML2_P4_IDX(model), shown = [...new Set(SYSML2_P4_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const children = new Map(shown.map(id => [id, []]));
  const parentOf = new Map();
  shown.forEach(id => {
    const n = I.at.get(id);
    if (n.parent && n.parent !== id && shownSet.has(n.parent)) {
      children.get(n.parent).push(id);
      parentOf.set(id, n.parent);
    }
  });
  SYSML2_P4_EDGELIST(model, view, I).forEach(e => {
    if (e.type === 'sysml2.Contains' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to && !parentOf.has(e.to)) {
      children.get(e.from).push(e.to);
      parentOf.set(e.to, e.from);
    }
  });
  const P = id => {
    const raw = SYSML2_P4_OBJ(pos) && Object.hasOwn(pos, id) ? safePin(pos[id], -200, 200) : null;
    return !raw ? null : Array.isArray(raw) ? raw : [raw.x, raw.y];
  };
  const ord = (a, b) => {
    const pa = P(a), pb = P(b);
    if (pa && pb) return (pa[1] - pb[1]) || (pa[0] - pb[0]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  const roots = shown.filter(id => !parentOf.has(id)).sort(ord);
  children.forEach(list => list.sort(ord));
  const flat = [], visited = new Set();
  const walk = (id, depth, pId) => {
    if (visited.has(id)) return;
    visited.add(id);
    flat.push({ id, depth, parentId: pId });
    (children.get(id) || []).forEach(c => walk(c, depth + 1, id));
  };
  roots.forEach(r => walk(r, 0, null));
  shown.forEach(id => { if (!visited.has(id)) walk(id, 0, null); });

  const down = view.direction === 'down';
  const rowH = down ? 38 : 34, rowGap = down ? 10 : 8, indentW = 24, baseX = 32, baseY = 54, rowW = 276;
  const nodes = [], elbows = [];
  const rowMap = new Map();
  flat.forEach((item, idx) => {
    const n = I.at.get(item.id), p = SYSML2_P4_P(n), t = n.type || '';
    const [st, glyph, tok, isDef] = Object.hasOwn(SYSML2_P4_BR_META, t) ? SYSML2_P4_BR_META[t] : ['pkg', 'capability', '--um-cyan', false];
    const pin = P(item.id);
    const indent = pin ? Math.max(0, Math.min(12, pin[0])) : item.depth;
    const x = r2(baseX + indent * indentW);
    const y = r2(baseY + idx * (rowH + rowGap));
    const sub = SYSML2_P4_HAS(p.reqId) ? String(p.reqId) : SYSML2_P4_HAS(p.type) ? `: ${p.type}` : SYSML2_P4_HAS(p.mult) ? `[${p.mult}]` : '';
    const node = {
      id: item.id, label: elName(n), type: t || 'sysml2.Package', st, glyph, isDef, tone: `var(${tok})`, sub,
      depth: item.depth, shape: 'sysml2-p4-tree', k: 'file', x, y, w: rowW, h: rowH, col: item.depth, row: idx,
      aria: `${SYSML2_P4_WORD('Package', n)} ${elName(n)}`,
    };
    nodes.push(node);
    rowMap.set(item.id, node);
    if (item.parentId && rowMap.has(item.parentId)) {
      const pn = rowMap.get(item.parentId);
      const px = r2(pn.x + 12), py = r2(pn.y + pn.h), cy = r2(node.y + node.h / 2);
      elbows.push({ x1: px, y1: py, x2: r2(node.x), y2: cy, tone: pn.tone });
    }
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const maxX = nodes.length ? maxOf(nodes.map(n => n.x + n.w), baseX + rowW) : baseX + rowW;
  const maxY = nodes.length ? maxOf(nodes.map(n => n.y + n.h), baseY + rowH) : baseY + rowH;
  const frame = { x: 16, y: 16, w: r2(maxX + 16 - 16), h: r2(maxY + 16 - 16), title: labelOr(view.title, 'Model Browser') };
  const bounds = { x: 0, y: 0, w: r2(frame.x + frame.w + 16), h: r2(frame.y + frame.h + 16) };
  const legend = [
    SYSML2_P4_LEG('<rect x="3" y="2" width="12" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><path d="M9 12V15H24" fill="none" stroke="var(--um-muted)"/>', 'Containment', 'Indented KerML model tree'),
  ];
  return SYSML2_P4_SNAPGEO({
    nodes, edges: [], groups: [], families: [], byId, bounds, map: false, legend,
    order: nodes.map(n => n.id),
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    sysml2Browser: { frame, elbows },
  }, SYSML2_P4_GRIDVAL(model, view));
}

const SYSML2_P4_BROWSER = registerDiagramType('sysml2.browser', {
  title: 'SysML v2 model tree browser',
  pack: 'sysml2',
  untyped: 'Package',
  untypedLine: null,
  elements: [
    { type: 'sysml2.Package', label: 'Package' },
    { type: 'sysml2.PartDef', label: 'Part Def' },
    { type: 'sysml2.PartUsage', label: 'Part Usage' },
    { type: 'sysml2.Port', label: 'Port' },
    { type: 'sysml2.Attribute', label: 'Attribute' },
    { type: 'sysml2.Action', label: 'Action' },
    { type: 'sysml2.Requirement', label: 'Requirement' },
  ],
  lines: [{ type: 'sysml2.Contains', label: 'Contains' }],
  props: {
    'sysml2.PartUsage': [{ key: 'type', label: 'Part Def', kind: 'text' }, { key: 'mult', label: 'Multiplicity', kind: 'text' }],
    'sysml2.Requirement': [{ key: 'reqId', label: 'Req ID', kind: 'text' }],
  },
  layout: { run: SYSML2_P4_BR_LAYOUT, rank: false },
  draw(g) {
    const br = g.sysml2Browser;
    if (!br) return { under: '', over: '' };
    const f = br.frame;
    const hdr = `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="8" fill="var(--um-panel-2)" stroke="var(--um-border-2)" stroke-width="1.4"/>`
      + `<path d="M${f.x} ${r2(f.y + 28)}H${r2(f.x + f.w)}" stroke="var(--um-border)" stroke-width="1.1"/>`
      + `<text x="${r2(f.x + 14)}" y="${r2(f.y + 18)}" fill="var(--um-muted)" style="font:700 10px var(--um-mono, monospace)">${esc(fit(f.title.toUpperCase(), 10, Math.max(40, f.w - 28)))}</text>`;
    const lines = br.elbows.map(e => `<path d="M${e.x1} ${e.y1}V${e.y2}H${e.x2}" fill="none" stroke="var(--um-border-2)" stroke-width="1.3"/>`).join('');
    return { under: `<g class="sysml2-p4-browser-bg">${hdr}${lines}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = SYSML2_P4_IDX(model), shown = new Set(SYSML2_P4_ARR(view && view.nodeIds));
    for (const id of shown) {
      const seen = new Set();
      let cur = I.at.get(id);
      while (cur && cur.parent && shown.has(cur.parent)) {
        if (seen.has(cur.id)) {
          out.push({ level: 'error', rule: 'browser-cycle', path: SYSML2_NODE_PATH(model, id, '.parent'), ids: [id], message: `browser-cycle: containment cycle involving ${elName(I.at.get(id))}` });
          break;
        }
        seen.add(cur.id);
        cur = I.at.get(cur.parent);
      }
    }
    return out;
  },
  rules: SYSML2_P4_BR_RULES,
  word: SYSML2_P4_WORDHOOK('Package'),
  rows: SYSML2_P4_ROWSHOOK(['type', 'mult', 'reqId']),
  text: SYSML2_P4_TEXTHOOK(),
  describe(model, viewId) {
    const v = SYSML2_P4_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a SysML v2 model browser tree of ${SYSML2_P4_PLURAL(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${SYSML2_P4_WORD('Package', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: SYSML2_P4_EDITS('sysml2.PartUsage', 'sysml2.Contains', new Set(['sysml2.Package', 'sysml2.PartDef', 'sysml2.PartUsage'])),
  motion: {
    archetype: 'hierarchy-unfold',
    controls: [],
    enter: (svg, _geo, opts) => SYSML2_P4_ENTER(svg, opts, 400),
    interact: SYSML2_P4_FOCUS_INTERACT,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = SYSML2_P4_CLAMP01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const maxD = Math.max(1, maxOf(nodes.map(n => n.depth || 0), 1));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const d = n ? (n.depth || 0) / maxD : 0;
        const f = reset ? 1 : SYSML2_P4_CLAMP01((u - d * 0.6) / 0.35);
        SYSML2_P4_STY(el, 'opacity', reset ? '1' : String(r2(0.22 + 0.78 * f)));
      });
    },
    story(model, viewId) {
      const v = SYSML2_P4_VIEW(model, viewId);
      if (!v) return null;
      const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
      const steps = ids.slice(0, 5).map((id, i) => ({
        view: viewId, select: id, highlight: [id],
        caption: `${i + 1}. Inspect ${SYSML2_P4_WORD('Package', I.at.get(id)).toLowerCase()} ${elName(I.at.get(id))}.`, duration: 2600,
      }));
      return steps.length ? { id: `browser-${viewId}`, title: `${labelOr(v.title, viewId)}: model tree`, steps } : null;
    },
  },
});

/* ============================================================================
   13. sys.queuing — Queuing Network (M/M/c)
   ============================================================================ */
const SYSML2_P4_Q_RULES = {
  'queuing-rate': 'arrival rate, service rate (mu), and utilization (rho) must be positive finite numbers',
};

function SYSML2_P4_Q_LAYOUT({ model, view, pos, memo }) {
  const I = SYSML2_P4_IDX(model), shown = [...new Set(SYSML2_P4_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (SYSML2_P4_OBJ(pos) && Object.hasOwn(pos, id) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = SYSML2_P4_P(n), t = n.type || '';
    const qKind = t === 'sys.Server' ? 'server' : t === 'sys.Router' ? 'router' : t === 'sys.Arrival' ? 'arrival' : t === 'sys.Sink' ? 'sink' : 'queue';
    const rho = SYSML2_P4_NUM(p.rho, qKind === 'server' ? 0.65 : 0.55);
    const tone = rho >= 0.85 ? 'var(--um-rose)' : qKind === 'server' ? 'var(--um-green)' : qKind === 'router' ? 'var(--um-amber)' : qKind === 'sink' ? 'var(--um-slate)' : 'var(--um-cyan)';
    const sub = qKind === 'arrival' && SYSML2_P4_HAS(p.rate) ? `λ=${p.rate}`
      : qKind === 'server' && SYSML2_P4_HAS(p.mu) ? `μ=${p.mu}${SYSML2_P4_HAS(p.servers) ? ` c=${p.servers}` : ''}`
      : qKind === 'queue' && SYSML2_P4_HAS(p.rho) ? `ρ=${p.rho}${SYSML2_P4_HAS(p.discipline) ? ' ' + p.discipline : ''}`
      : SYSML2_P4_HAS(p.discipline) ? String(p.discipline) : '';
    const d = {
      id, label: elName(n), type: t || 'sys.Queue', qKind, rho, tone, sub,
      shape: 'sysml2-p4-queue', col: P(id)[0], row: P(id)[1],
      aria: `${SYSML2_P4_WORD('Queue', n)} ${elName(n)}${sub ? `, ${sub}` : ''}`,
    };
    return { ...d, ...SHAPE['sysml2-p4-queue'].size(d) };
  });
  const edges = SYSML2_P4_EDGELIST(model, view, I)
    .filter(e => SYSML2_P4_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const t = e.type || 'sys.ServiceFlow', p = SYSML2_P4_P(e);
      const isFb = t === 'sys.FeedbackFlow';
      const lbl = SYSML2_P4_HAS(e.label) ? String(e.label).trim() : SYSML2_P4_HAS(p.prob) ? `p=${p.prob}` : undefined;
      return {
        id: e.id, _id: e.id, type: t, from: e.from, to: e.to, label: lbl,
        end: isFb ? { from: 'none', to: 'open', dashed: true } : { from: 'none', to: 'arrow' },
        aria: SYSML2_P4_EARIA('Service Flow', e, I.at.get(e.from), I.at.get(e.to)),
      };
    });
  const dir = view.direction === 'down' || view.direction === 'up' ? 'down' : 'right';
  const g0 = layoutTyped({ nodes, edges, direction: dir, gap: 56, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const g = SYSML2_P4_MIRRORGEO(g0, view.direction);
  const legend = [
    SYSML2_P4_LEG('<path d="M22 3H6V13H22M11 3V13M16 3V13" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>', 'Queue Buffer', 'Open-fronted M/M/c waiting buffer'),
    SYSML2_P4_LEG('<circle cx="14" cy="8" r="6" fill="var(--um-green-f)" stroke="var(--um-green)"/>', 'Server (μ)', 'Service station with utilization arc'),
  ];
  return SYSML2_P4_SNAPGEO({
    ...g, map: false, legend,
    order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
  }, SYSML2_P4_GRIDVAL(model, view));
}

const SYSML2_P4_QUEUING = registerDiagramType('sys.queuing', {
  title: 'Queuing network (M/M/c)',
  pack: 'sysml2',
  untyped: 'Queue',
  untypedLine: 'Service Flow',
  elements: [
    { type: 'sys.Arrival', label: 'Arrival Source (λ)' },
    { type: 'sys.Queue', label: 'Buffered Queue' },
    { type: 'sys.Server', label: 'Server (μ)' },
    { type: 'sys.Router', label: 'Router' },
    { type: 'sys.Sink', label: 'Departure Sink' },
  ],
  lines: [
    { type: 'sys.ArrivalFlow', label: 'Arrival Flow' },
    { type: 'sys.ServiceFlow', label: 'Service Flow' },
    { type: 'sys.RouteFlow', label: 'Route Flow' },
    { type: 'sys.FeedbackFlow', label: 'Feedback Flow' },
  ],
  props: {
    'sys.Arrival': [{ key: 'rate', label: 'Arrival Rate (λ)', kind: 'number' }],
    'sys.Queue': [{ key: 'rho', label: 'Utilization (ρ)', kind: 'number' }, { key: 'discipline', label: 'Discipline', kind: 'text' }],
    'sys.Server': [{ key: 'mu', label: 'Service Rate (μ)', kind: 'number' }, { key: 'servers', label: 'Servers (c)', kind: 'number' }, { key: 'rho', label: 'Utilization (ρ)', kind: 'number' }],
    'sys.RouteFlow': [{ key: 'prob', label: 'Probability', kind: 'number' }],
  },
  layout: SYSML2_P4_Q_LAYOUT,
  validate(model, view) {
    const out = [], I = SYSML2_P4_IDX(model), shown = new Set(SYSML2_P4_ARR(view && view.nodeIds));
    shown.forEach(id => {
      const n = I.at.get(id), p = SYSML2_P4_P(n);
      if (!n) return;
      ['rate', 'mu', 'rho'].forEach(k => {
        if (p[k] != null && (typeof p[k] !== 'number' || !Number.isFinite(p[k]) || p[k] <= 0)) {
          out.push({ level: 'error', rule: 'queuing-rate', path: SYSML2_NODE_PATH(model, id, `.props.${k}`), ids: [id], message: `queuing-rate: ${elName(n)} ${k} must be a positive finite number` });
        }
      });
    });
    return out;
  },
  rules: SYSML2_P4_Q_RULES,
  word: SYSML2_P4_WORDHOOK('Queue'),
  rows: SYSML2_P4_ROWSHOOK(['rate', 'mu', 'servers', 'rho', 'discipline']),
  text: SYSML2_P4_TEXTHOOK(),
  describe(model, viewId) {
    const v = SYSML2_P4_VIEW(model, viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: a queuing network of ${SYSML2_P4_PLURAL(ids.length, 'stage')} and ${SYSML2_P4_PLURAL(es.length, 'flow')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${SYSML2_P4_WORD('Queue', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: SYSML2_P4_EDITS('sys.Queue', 'sys.ServiceFlow'),
  motion: {
    archetype: 'packet-flow',
    controls: ['fault'],
    enter: (svg, _geo, opts) => SYSML2_P4_ENTER(svg, opts, 420),
    interact: SYSML2_P4_FOCUS_INTERACT,
    simulate(svg, geo, state) {
      if (!svg) return;
      const on = Boolean(state && state.active && state.mode === 'fault');
      const nodes = (geo && geo.nodes) || [];
      const hot = new Set(nodes.filter(n => n.rho >= 0.75 || n.qKind === 'queue').map(n => n.id));
      if (!hot.size && nodes.length) hot.add(nodes[Math.floor(nodes.length / 2)].id);
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        el.classList.toggle('um-wave', on && hot.has(el.getAttribute('data-id')));
      });
      svg.querySelectorAll('.edge-g').forEach(eg => {
        const hit = hot.has(eg.getAttribute('data-from')) || hot.has(eg.getAttribute('data-to'));
        eg.classList.toggle('um-attack-edge', on && hit);
      });
    },
    scrub: (svg, geo, t) => SYSML2_P4_FLOW_SCRUB(svg, geo, t, { packets: true, packetTone: 'var(--um-cyan)' }),
    story(model, viewId) {
      const v = SYSML2_P4_VIEW(model, viewId);
      if (!v) return null;
      const I = SYSML2_P4_IDX(model), ids = SYSML2_P4_ARR(v.nodeIds).filter(id => I.at.has(id));
      const es = SYSML2_P4_EDGELIST(model, v, I).filter(e => SYSML2_P4_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
      const steps = es.slice(0, 5).map((e, i) => ({
        view: viewId, select: e.to, highlight: [e.from, e.to, e.id], tour: [e.from, e.to],
        caption: `${i + 1}. Requests move from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}.`, duration: 2900,
      }));
      return steps.length ? { id: `queuing-${viewId}`, title: `${labelOr(v.title, viewId)}: queue bottleneck`, steps } : null;
    },
  },
});

export { ED_TIMELINE, ED_FISHBONE, ED_FREEFORM, SYSML_V2, SYSML2_P4_GENERAL, SYSML2_P4_INTERCONNECTION, SYSML2_P4_STOCK_FLOW, SYSML2_P4_ACTION_FLOW, SYSML2_P4_STATE_TRANSITION, SYSML2_P4_SEQUENCE, SYSML2_P4_GRID, SYSML2_P4_BROWSER, SYSML2_P4_QUEUING };
