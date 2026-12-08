import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { PRIMITIVES } from '../typed/draw.js';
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
const yPlural = (k, w) => `${k} ${k === 1 ? w : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;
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

const Y_STICKY_MAP = {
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
};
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
    size: n => ({
      w: Math.max(132, n.w || Math.min(224, Math.ceil(Math.max(textW(n.label, 12), textW(n.sub || '', 10)) + 28))),
      h: Math.max(38, n.h || (n.sub ? 54 : 40)),
    }),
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
    size: n => ({ w: Math.max(114, n.w || 156), h: Math.max(66, n.h || 84) }),
    out: (n, d = 0) => Y_STICKY.out(n, d),
    face: n => Y_STICKY.face(n),
    inset: (n, side, t) => Y_STICKY.inset(n, side, t),
    draw(n) {
      const [bg, stroke] = Y_STICKY_MAP[n.stickyTone] || Y_STICKY_CYCLE[(n.stickyIdx || 0) % Y_STICKY_CYCLE.length];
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
      const w = Math.max(154, Math.min(268, Math.ceil(Math.max(textW(n.label, 12.5), textW(n.st || '', 10), textW(n.kerml || '', 9.5)) + 30)));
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
      const cur = (V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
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
    const p = Y_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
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
  const spineStart = 180, spineY = 230, spineX = 320, ribGap = 175, spineEnd = spineStart + pairs * ribGap + 60;
  const nodes = [];
  const ribs = [];

  if (effect) {
    const d = { id: effect.id, label: yName(effect), type: effect.type || 'ed.Effect', k: 'file', shape: 'ed-card', edKind: 'effect', tone: 'var(--um-rose)', col: down ? 1 : pairs, row: down ? pairs : 1, aria: `${yNKind(effect)} ${yName(effect)}` };
    const sz = { ...SHAPE['ed-card'].size(d), h: 48 };
    const ax = down ? r2(spineX - sz.w / 2) : spineEnd;
    const ay = down ? spineEnd : r2(spineY - sz.h / 2);
    const pin = pos[effect.id];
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
    const pin = pos[cat.id];
    const px = Array.isArray(pin) ? ax + (pin[0] || 0) * 24 : pin && Number.isFinite(pin.x) ? pin.x : ax;
    const py = Array.isArray(pin) ? ay + (pin[1] || 0) * 18 : pin && Number.isFinite(pin.y) ? pin.y : ay;
    nodes.push({ ...d, ...sz, x: r2(px), y: r2(py) });

    const myCauses = causes.filter(c => c.parent === cat.id || Y_P(c).category === cat.id);
    myCauses.forEach((c, ci) => {
      const frac = (ci + 1) / (myCauses.length + 1);
      const rx = r2(tipX + (anchorX - tipX) * frac), ry = r2(tipY + (anchorY - tipY) * frac);
      const cd = { id: c.id, label: yName(c), type: c.type || 'ed.Cause', k: 'file', shape: 'ed-card', edKind: 'cause', tone, col: down ? (sideA ? 0 : 2) : slot, row: down ? slot : (sideA ? 0 : 2), aria: `${yNKind(c)} ${yName(c)}` };
      const csz = { w: Math.max(96, Math.min(180, Math.ceil(textW(yName(c), 11) + 24))), h: 28 };
      const cPin = pos[c.id];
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
    const pin = pos[c.id];
    const ax = down ? spineX + 195 : r2(spineStart + ci * 150);
    const ay = down ? r2(spineStart + ci * 64) : spineY + 195;
    const px = Array.isArray(pin) ? ax + (pin[0] || 0) * 24 : pin && Number.isFinite(pin.x) ? pin.x : ax;
    const py = Array.isArray(pin) ? ay + (pin[1] || 0) * 18 : pin && Number.isFinite(pin.y) ? pin.y : ay;
    nodes.push({ ...d, ...sz, x: r2(px), y: r2(py) });
  });

  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const pts = [[r2(s.x + s.w / 2), r2(s.y + s.h / 2)], [r2(t.x + t.w / 2), r2(t.y + t.h / 2)]];
    return { ...e, _id: e.id, s, t, p1: pts[0], p2: pts[1], fs: 'R', ts: 'L', pts, label: Y_HAS(e.label) ? String(e.label).trim() : undefined, end: { from: 'none', to: 'arrow' }, aria: yEAria(e, s.label, t.label) };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  const bounds = nodes.length ? { x: r2(x0 - 24), y: r2(y0 - 24), w: r2(x1 - x0 + 48), h: r2(y1 - y0 + 48) } : { x: 0, y: 0, w: 480, h: 320 };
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
    const n = I.N.get(id), p = Y_P(n), pin = Array.isArray(pos[id]) ? pos[id] : null;
    const isCard = n.type === 'ed.Card';
    const shape = isCard ? 'ed-card' : 'ed-sticky';
    const d = {
      id, label: yName(n), type: n.type || 'ed.Sticky', k: 'file', shape,
      ...(isCard ? { edKind: 'window' } : { stickyTone: p.tone, stickyIdx: i }),
      tone: yTone(p.tone, i), w: p.w, h: p.h, aria: `${yNKind(n)} ${yName(n)}`,
    };
    const sz = SHAPE[shape].size(d);
    const col = pin ? pin[0] : (down ? Math.floor(i / 3) : i % 3);
    const row = pin ? pin[1] : (down ? i % 3 : Math.floor(i / 3));
    const x = pin ? Y_NUM(p.x, 40) + (pin[0] || 0) * 24 : Y_NUM(p.x, 40 + col * 190);
    const y = pin ? Y_NUM(p.y, 40) + (pin[1] || 0) * 24 : Y_NUM(p.y, 40 + row * 120);
    return { ...d, ...sz, x: r2(x), y: r2(y), col, row };
  });
  const families = frames.map((fid, i) => {
    const f = I.N.get(fid), kids = nodes.filter(n => I.N.get(n.id).parent === fid);
    const x = kids.length ? Math.min(...kids.map(k => k.x)) - 16 : 24 + i * 220;
    const y = kids.length ? Math.min(...kids.map(k => k.y)) - 32 : 24;
    const maxX = kids.length ? Math.max(...kids.map(k => k.x + k.w)) + 16 : x + 200;
    const maxY = kids.length ? Math.max(...kids.map(k => k.y + k.h)) + 16 : y + 160;
    return { id: fid, label: yName(f), title: yName(f), shape: 'ed-frame', nodeIds: kids.map(k => k.id), x: r2(x), y: r2(y), w: r2(maxX - x), h: r2(maxY - y) };
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  families.forEach(f => { byId[f.id] = f; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const pts = [[r2(s.x + s.w / 2), r2(s.y + s.h / 2)], [r2(t.x + t.w / 2), r2(t.y + t.h / 2)]];
    return { ...e, _id: e.id, s, t, p1: pts[0], p2: pts[1], fs: 'R', ts: 'L', pts, label: Y_HAS(e.label) ? String(e.label).trim() : undefined, end: { from: 'none', to: 'arrow' }, aria: yEAria(e, s.label, t.label) };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  [...nodes, ...families].forEach(b => { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });
  const bounds = Number.isFinite(x0) ? { x: r2(x0 - 24), y: r2(y0 - 24), w: r2(x1 - x0 + 48), h: r2(y1 - y0 + 48) } : { x: 0, y: 0, w: 420, h: 280 };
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

const SYSML2_KW = {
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
};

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
  const P = id => (Y_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids.filter(id => !boxIds.has(id)).map(id => {
    const n = I.N.get(id), p = Y_P(n), t = n.type || 'sysml2.PartDef';
    const [kw, tone] = SYSML2_KW[t] || ['part', 'var(--um-cyan)'];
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

export { ED_TIMELINE, ED_FISHBONE, ED_FREEFORM, SYSML_V2 };
