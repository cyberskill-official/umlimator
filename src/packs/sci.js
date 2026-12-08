import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { PRIMITIVES, ENDS, drawPackGlyph } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Scientific & Engineering Pack (umlimator/sci) ----------
   Three semantic diagram types:
   - sci.sbgn (Systems Biology Graphical Notation: PD / AF / ER)
   - sci.axonometric (Isometric / Axonometric Stack)
   - sci.exploded (Exploded Subsystem View)
   Zero literal colors; all styling uses --um-* CSS custom properties. */

const C_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const C_ARR = x => (Array.isArray(x) ? x : []);
const C_HAS = x => x != null && String(x).trim() !== '';
const C_P = x => (C_OBJ(x && x.props) ? x.props : {});
const C_NUM = (x, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const cName = elName;
const cPlural = (k, w) => `${k} ${k === 1 ? w : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;
const cNKind = n => (n && n.type ? kindWord(n.type) : 'Element');
const cEKind = e => (e && e.type ? kindWord(e.type) : 'Line');
const cEAria = (e, sL, tL) => {
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${cEKind(e)}${lbl} from ${sL} to ${tL}`;
};

const SCI_TONES = ['var(--um-cyan)', 'var(--um-green)', 'var(--um-violet)', 'var(--um-amber)', 'var(--um-orange)'];
const cTone = (t, i = 0) =>
  typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)
    ? `var(--um-${t})`
    : SCI_TONES[((i % SCI_TONES.length) + SCI_TONES.length) % SCI_TONES.length];

const cLegend = (name, says, svg) =>
  `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const cGrid = (model, view) => {
  const vg = C_OBJ(view) && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = C_OBJ(model) && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};
const cSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
const cSnapBox = (b, g) => (!g ? b : { ...b, x: cSnap(b.x, g), y: cSnap(b.y, g), w: Math.max(g, cSnap(b.w, g)), h: Math.max(g, cSnap(b.h, g)) });
const cSnapGeo = (geo, g) => {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => cSnapBox(n, g));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = geo.edges.map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    pts: (e.pts || []).map(([px, py]) => [cSnap(px, g), cSnap(py, g)]),
    ...(e.lbl ? { lbl: cSnapBox(e.lbl, g) } : {}),
  }));
  const families = (geo.families || []).map(f => cSnapBox(f, g));
  const bounds = cSnapBox(geo.bounds, g);
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: cSnap(n.x + n.w / 2, g), y: cSnap(n.y + n.h / 2, g) }));
  return { ...geo, nodes, edges, families, byId, bounds, slots };
};

const sciM_clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const sciM_sty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const sciM_waapi = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function sciM_enter(svg, opts, duration = 440) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.node,.family').forEach((el, i) => {
    const a = sciM_waapi(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 28, 360), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function sciM_along(pts, u) {
  if (!pts || !pts.length) return null;
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
    segs.push(l); total += l;
  }
  if (!total) return pts[0];
  let d = sciM_clamp01(u) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = segs[i] > 0 ? d / segs[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    }
    d -= segs[i];
  }
  return pts[pts.length - 1];
}
function sciM_focusInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
      el.classList.remove('um-wave');
      sciM_sty(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    sciM_sty(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    sciM_sty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}

const cView = (model, view) =>
  (C_OBJ(view) ? view : C_ARR(model && model.views).find(v => C_OBJ(v) && v.id === view)) || null;

const cNewId = (model, base) => {
  const used = usedIds(model, new Set());
  let k = 1;
  while (used.has(`${base}-${k}`)) k++;
  return `${base}-${k}`;
};

function cIndex(model, view) {
  const N = new Map(), E = new Map(), path = new Map();
  C_ARR(model && model.nodes).forEach((n, i) => {
    if (C_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `nodes[${i}]`); }
  });
  C_ARR(view && view.nodes).forEach((n, j) => {
    if (C_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `view.nodes[${j}]`); }
  });
  C_ARR(model && model.edges).forEach((e, i) => {
    if (C_OBJ(e) && typeof e.id === 'string' && !E.has(e.id)) { E.set(e.id, e); path.set(e.id, `edges[${i}]`); }
  });
  const ids = view ? [...new Set(C_ARR(view.nodeIds).filter(id => N.has(id)))] : [...N.keys()];
  const on = new Set(ids);
  const list = view && Array.isArray(view.edges)
    ? [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))]
    : [...E.values()];
  const lines = list.filter(e => C_OBJ(e) && typeof e.id === 'string' && on.has(e.from) && on.has(e.to));
  return { N, E, path, ids, on, lines };
}

/* ---- SBGN Custom Markers ---- */
Object.assign(ENDS, {
  'sbgn-cat': [10, 5, 'M0 5A5 5 0 1 0 10 5A5 5 0 1 0 0 5Z', 'hollow'],
  'sbgn-inh': [6, 6, 'M6 0V12', 'none'],
  'sbgn-mod': [12, 5, 'M0 5L6 0L12 5L6 10Z', 'hollow'],
});

const SCI_OCT = PRIMITIVES.bevelOctagon({ ch: 10 });
const SCI_NUC = PRIMITIVES.splitBottomRound({ rx: 10 });
const SCI_HEX = PRIMITIVES.elongatedHex({ point: 14 });
const SCI_DW = PRIMITIVES.doubleWall({ side: 6 });
const SCI_CUBE = PRIMITIVES.isoCube({ dx: 14, dy: 10 });
const SCI_PART_CUBE = PRIMITIVES.isoCube({ dx: 12, dy: 8 });

/* ---- Sci Shapes ---- */
const SCI_SHAPES = {
  'sci-sbgn': {
    size: n => {
      if (n.kindGlyph === 'process') return { w: 28, h: 28 };
      if (n.kindGlyph === 'chemical') return { w: 54, h: 54 };
      return { w: Math.max(116, Math.min(216, Math.ceil(textW(n.label, 11.5) + 32))), h: 44 };
    },
    out: (n, d = 0) => {
      if (n.kindGlyph === 'complex') return SCI_OCT.out(n, d);
      if (n.kindGlyph === 'nucleic') return SCI_NUC.out(n, d);
      if (n.kindGlyph === 'phenotype') return SCI_HEX.out(n, d);
      return boxOut(n.kindGlyph === 'chemical' ? n.w / 2 : n.kindGlyph === 'process' ? 2 : 10)(n, d);
    },
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => {
      if (n.kindGlyph === 'complex') return SCI_OCT.inset(n, side, t);
      if (n.kindGlyph === 'nucleic') return SCI_NUC.inset(n, side, t);
      if (n.kindGlyph === 'phenotype') return SCI_HEX.inset(n, side, t);
      return 0;
    },
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2);
      if (n.kindGlyph === 'chemical') {
        const rad = r2(Math.min(n.w, n.h) / 2);
        return `<g class="node sci-sbgn" data-id="${esc(n.id)}" data-shape="sci-sbgn" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${cx}" cy="${cy}" r="${rad}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${rad}" class="n-body" fill="${bg}" stroke="${tone}"/>`
          + `<circle cx="${cx}" cy="${cy}" r="${r2(Math.max(4, rad - 4))}" class="n-det n-accent" fill="none" stroke="${tone}" opacity="0.45"/>`
          + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 10.5, n.w - 12))}</text></g>`;
      }
      if (n.kindGlyph === 'process') {
        const sx = r2(cx - 7), sy = r2(cy - 7);
        const stubs = n.down
          ? `<path d="M${cx} ${n.y}V${sy}M${cx} ${r2(sy + 14)}V${r2(n.y + n.h)}" stroke="${tone}" stroke-width="1.5"/>`
          : `<path d="M${n.x} ${cy}H${sx}M${r2(sx + 14)} ${cy}H${r2(n.x + n.w)}" stroke="${tone}" stroke-width="1.5"/>`;
        return `<g class="node sci-sbgn" data-id="${esc(n.id)}" data-shape="sci-sbgn" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + stubs
          + `<rect x="${sx}" y="${sy}" width="14" height="14" rx="1" class="n-mask"/><rect x="${sx}" y="${sy}" width="14" height="14" rx="1" class="n-body" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.6"/>`
          + `<rect x="${r2(cx - 3)}" y="${r2(cy - 3)}" width="6" height="6" class="n-det n-accent" fill="${tone}" stroke="none"/></g>`;
      }
      if (n.kindGlyph === 'complex' || n.kindGlyph === 'nucleic' || n.kindGlyph === 'phenotype') {
        const prim = n.kindGlyph === 'complex' ? SCI_OCT : n.kindGlyph === 'nucleic' ? SCI_NUC : SCI_HEX;
        const dOut = prim.out(n, 0);
        const accent = n.kindGlyph === 'nucleic'
          ? `<path d="M${r2(n.x + 2)} ${r2(n.y + 3)}H${r2(n.x + n.w - 2)}" class="n-det n-accent" stroke="${tone}" stroke-width="2"/>`
          : `<path d="${prim.out({ x: n.x + 4, y: n.y + 4, w: Math.max(8, n.w - 8), h: Math.max(8, n.h - 8) }, 0)}" class="n-det n-accent" fill="none" stroke="${tone}" opacity="0.4"/>`;
        return `<g class="node sci-sbgn" data-id="${esc(n.id)}" data-shape="sci-sbgn" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}"/>${accent}`
          + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 24))}</text></g>`;
      }
      // Macromolecule: rounded rect + optional bottom clone bar + boundary state pill
      const cloneBar = n.cloned
        ? `<path d="M${r2(n.x + 8)} ${r2(n.y + n.h - 8)}H${r2(n.x + n.w - 8)}V${r2(n.y + n.h - 1)}A8 8 0 0 1 ${r2(n.x + n.w - 10)} ${r2(n.y + n.h)}H${r2(n.x + 10)}A8 8 0 0 1 ${r2(n.x + 8)} ${r2(n.y + n.h - 1)}Z" fill="color-mix(in srgb, ${tone} 28%, var(--um-panel))"/>`
        : `<path d="M${r2(n.x + 12)} ${r2(n.y + n.h - 5)}H${r2(n.x + n.w - 12)}" class="n-det n-accent" stroke="${tone}" stroke-width="2" opacity="0.55"/>`;
      const statePill = n.stateVar
        ? `<ellipse cx="${r2(n.x + n.w - 16)}" cy="${r2(n.y)}" rx="12" ry="6.5" class="n-det n-accent" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.2"/><text x="${r2(n.x + n.w - 16)}" y="${r2(n.y + 3)}" text-anchor="middle" fill="${tone}" style="font:700 8px var(--um-mono, monospace)">${esc(fit(String(n.stateVar), 8, 20))}</text>`
        : `<ellipse cx="${r2(n.x + 18)}" cy="${r2(n.y)}" rx="9" ry="5" class="n-det n-accent" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.2"/>`;
      return `<g class="node sci-sbgn" data-id="${esc(n.id)}" data-shape="sci-sbgn" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + cloneBar + statePill
        + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 18))}</text></g>`;
    },
  },
  'sci-sbgn-box': {
    frame: f => {
      const tone = f.tone || 'var(--um-slate)';
      if (f.boxKind === 'complex') {
        const d = SCI_OCT.out(f, 0);
        return `<path class="family-box" d="${d}" fill="color-mix(in srgb, ${tone} 8%, var(--um-panel))" stroke="${tone}" stroke-width="1.6"/>`
          + `<path d="${SCI_OCT.out({ x: f.x + 4, y: f.y + 4, w: Math.max(8, f.w - 8), h: Math.max(8, f.h - 8) }, 0)}" class="n-det n-accent" fill="none" stroke="${tone}" opacity="0.4"/>`
          + `<text class="family-title" x="${r2(f.x + 16)}" y="${r2(f.y + 18)}" fill="${tone}" style="font:700 10.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(f.title || f.label || f.id, 10.5, Math.max(16, f.w - 32)))}</text>`;
      }
      const d = SCI_DW.out(f, 0);
      return `<path class="family-box" d="${d}" fill="color-mix(in srgb, ${tone} 6%, var(--um-panel))" stroke="${tone}" stroke-width="1.6"/>`
        + SCI_DW.det(f, tone, 'var(--um-panel)')
        + `<text class="family-title" x="${r2(f.x + 14)}" y="${r2(f.y + 20)}" fill="${tone}" style="font:700 10.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(f.title || f.label || f.id, 10.5, Math.max(16, f.w - 28)))}</text>`;
    },
  },
  'sci-iso': {
    size: n => ({ w: Math.max(128, n.w || 156), h: Math.max(52, n.h || 64) }),
    out: (n, d = 0) => SCI_CUBE.out(n, d),
    face: n => SCI_CUBE.face(n),
    inset: (n, side, t) => SCI_CUBE.inset(n, side, t),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 13%, var(--um-panel))`;
      const dOut = SCI_CUBE.out(n, 0);
      const det = SCI_CUBE.det(n, tone, bg);
      const [fy0, fy1] = SCI_CUBE.face(n);
      return `<g class="node sci-iso" data-id="${esc(n.id)}" data-shape="sci-iso" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}"/>${det}`
        + `<text x="${r2(n.x + (n.w - 14) / 2)}" y="${r2((fy0 + fy1) / 2 + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 26))}</text></g>`;
    },
  },
  'sci-part': {
    size: n => ({ w: Math.max(132, Math.min(220, Math.ceil(textW(n.label, 11.5) + 52))), h: 48 }),
    out: (n, d = 0) => SCI_PART_CUBE.out(n, d),
    face: n => SCI_PART_CUBE.face(n),
    inset: (n, side, t) => SCI_PART_CUBE.inset(n, side, t),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
      const dOut = SCI_PART_CUBE.out(n, 0);
      const det = SCI_PART_CUBE.det(n, tone, bg);
      const [fy0, fy1] = SCI_PART_CUBE.face(n);
      const cy = r2((fy0 + fy1) / 2);
      const callout = n.index != null
        ? `<circle cx="${r2(n.x + 17)}" cy="${cy}" r="9.5" fill="${tone}" stroke="var(--um-panel)" stroke-width="1.2"/><text x="${r2(n.x + 17)}" y="${r2(cy + 3.5)}" text-anchor="middle" fill="var(--um-accent-fg, var(--um-panel))" style="font:700 9.5px var(--um-mono, monospace)">${n.index}</text>`
        : '';
      const fastGlyph = n.hasFastener ? drawPackGlyph('fastener', n.x + n.w - 30, cy - 8, 15, { color: tone }) : '';
      return `<g class="node sci-part" data-id="${esc(n.id)}" data-shape="sci-part" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}"/>${det}${callout}${fastGlyph}`
        + `<text x="${r2(n.x + (n.index != null ? 32 : 12))}" y="${r2(cy + 4)}" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - (n.hasFastener ? 66 : 48)))}</text></g>`;
    },
  },
};
SHAPE['sci-sbgn-box'] = SCI_SHAPES['sci-sbgn-box'];
for (const [k, S] of Object.entries(SCI_SHAPES)) {
  S.ports = (n, side, c = 1) => portsOn(S, n, side, c);
  SHAPE[k] = S;
}

function makeSciEdits(defaultNodeType, defaultLineType) {
  return {
    add(model, view, entry, label) {
      const V = cView(model, view);
      if (!V || !C_OBJ(entry)) return null;
      const text = String(label ?? '').trim() || entry.label || 'Element';
      const type = entry.type || defaultNodeType;
      return [{ op: 'add', element: { id: cNewId(model, type.split('.').pop().toLowerCase()), type, label: text }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = cView(model, view);
      if (!V) return null;
      const type = C_OBJ(line) && line.type ? line.type : defaultLineType;
      return [{ op: 'add', element: { id: cNewId(model, 'arc'), type, from, to }, view: V.id }];
    },
    remove(model, view, ids, fromModel) {
      const V = cView(model, view);
      if (!V || !C_ARR(ids).length || !fromModel) return null;
      return ids.map(id => ({ op: 'delete', id }));
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    moveTo(model, view, id, at) {
      const V = cView(model, view);
      if (!V || !C_OBJ(at)) return null;
      const cur = (V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

/* ============================================================================
   1. sci.sbgn — Systems Biology Graphical Notation (PD / AF / ER)
   ============================================================================ */
const SBGN_RULES = {
  'sbgn-process': 'each SBGN process node should have consumption and production arcs',
  'sbgn-catalysis': 'catalysis arcs in PD mode should target a Process node',
};

const SBGN_GLYPH = {
  'sci.Macromolecule': ['macromolecule', 'var(--um-cyan)'],
  'sci.SimpleChemical': ['chemical', 'var(--um-green)'],
  'sci.Process': ['process', 'var(--um-slate)'],
  'sci.Complex': ['complex', 'var(--um-violet)'],
  'sci.NucleicAcidFeature': ['nucleic', 'var(--um-amber)'],
  'sci.Phenotype': ['phenotype', 'var(--um-orange)'],
};

function sbgnBoxes(model, view) {
  const I = cIndex(model, view);
  const comps = new Set(I.ids.filter(id => ['sci.Compartment', 'sci.Complex'].includes(I.N.get(id).type)));
  const kids = new Map([...comps].map(c => [c, []]));
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if (n.parent && comps.has(n.parent) && id !== n.parent) kids.get(n.parent).push(id);
  });
  return [...comps].filter(c => kids.get(c).length > 0).map(c => {
    const cn = I.N.get(c);
    return {
      id: c, label: cName(cn), title: cName(cn),
      shape: 'sci-sbgn-box',
      boxKind: cn.type === 'sci.Complex' ? 'complex' : 'compartment',
      tone: cn.type === 'sci.Complex' ? 'var(--um-violet)' : 'var(--um-slate)',
      nodeIds: kids.get(c).filter(k => !comps.has(k) || kids.get(k).length === 0),
    };
  });
}

function sbgnLayout({ model, view, pos, memo }) {
  const I = cIndex(model, view);
  const boxes = sbgnBoxes(model, view);
  const boxIds = new Set(boxes.map(b => b.id));
  const P = id => (C_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const down = view.direction === 'down';
  const nodes = I.ids.filter(id => !boxIds.has(id)).map(id => {
    const n = I.N.get(id), p = C_P(n);
    const [kindGlyph, tone] = SBGN_GLYPH[n.type] || ['macromolecule', 'var(--um-cyan)'];
    const d = {
      id,
      label: cName(n),
      type: n.type || 'sci.Macromolecule',
      kind: 'file',
      shape: 'sci-sbgn',
      kindGlyph,
      tone,
      cloned: p.cloned === true,
      stateVar: p.state ?? p.stateVariable,
      down,
      col: P(id)[0],
      row: P(id)[1],
      aria: `${cNKind(n)} ${cName(n)}`,
    };
    return { ...d, ...SHAPE['sci-sbgn'].size(d) };
  });
  const SBGN_ENDS = {
    'sci.Consumption': { from: 'none', to: 'none' },
    'sci.Production': { from: 'none', to: 'arrow' },
    'sci.Catalysis': { from: 'none', to: 'sbgn-cat' },
    'sci.Inhibition': { from: 'none', to: 'sbgn-inh' },
    'sci.Modulation': { from: 'none', to: 'sbgn-mod' },
    'sci.Stimulation': { from: 'none', to: 'open' },
    'uml.CommentLink': { from: 'none', to: 'none', dashed: true },
  };
  const edges = I.lines.map(e => ({
    id: e.id,
    _id: e.id,
    type: e.type || 'sci.Production',
    from: e.from,
    to: e.to,
    label: C_HAS(e.label) ? String(e.label).trim() : undefined,
    end: SBGN_ENDS[e.type] || { from: 'none', to: 'arrow' },
    aria: cEAria(e, cName(I.N.get(e.from) || { id: e.from }), cName(I.N.get(e.to) || { id: e.to })),
  }));
  const g = layoutTyped({
    nodes,
    edges,
    ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 48,
    rgap: 48,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  return cSnapGeo({
    ...g,
    groups: [],
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      cLegend('Macromolecule', 'protein / polymer', '<rect x="3" y="3" width="22" height="10" rx="4" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      cLegend('Simple chemical', 'small metabolite', '<circle cx="14" cy="8" r="5" fill="var(--um-green-f)" stroke="var(--um-green)"/>'),
      cLegend('Catalysis', 'enzymatic catalysis', '<path d="M2 8H19" stroke="var(--um-muted)" stroke-width="1.4"/><circle cx="22" cy="8" r="3.5" fill="var(--um-panel)" stroke="var(--um-muted)"/>'),
      cLegend('Inhibition', 'inhibitory arc', '<path d="M2 8H22M22 3V13" stroke="var(--um-muted)" stroke-width="1.5"/>'),
    ],
  }, cGrid(model, view));
}

function sbgnValidate(model, view) {
  const out = [], I = cIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if (n.type === 'sci.Process') {
      const ins = I.lines.filter(e => e.to === id);
      const outs = I.lines.filter(e => e.from === id);
      if (!ins.length || !outs.length) {
        out.push({ level: 'warning', rule: 'sbgn-process', path: I.path.get(id) || 'node', ids: [id], message: `sbgn-process: process ${cName(n)} should have both inputs and outputs` });
      }
    }
  });
  I.lines.forEach(e => {
    if (e.type === 'sci.Catalysis') {
      const tgt = I.N.get(e.to);
      if (tgt && tgt.type !== 'sci.Process') {
        out.push({ level: 'warning', rule: 'sbgn-catalysis', path: I.path.get(e.id) || 'edge', ids: [e.id, e.to], message: `sbgn-catalysis: catalysis ${e.id} targets ${tgt.type}, expected sci.Process` });
      }
    }
  });
  return out;
}

const SCI_SBGN = registerDiagramType('sci.sbgn', {
  title: 'SBGN biological pathway',
  pack: 'sci',
  elements: [
    { type: 'sci.Macromolecule', label: 'Macromolecule' },
    { type: 'sci.SimpleChemical', label: 'Simple chemical' },
    { type: 'sci.Process', label: 'Process' },
    { type: 'sci.Complex', label: 'Complex' },
    { type: 'sci.Compartment', label: 'Compartment' },
    { type: 'sci.NucleicAcidFeature', label: 'Nucleic acid' },
    { type: 'sci.Phenotype', label: 'Phenotype' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'sci.Consumption', label: 'Consumption' },
    { type: 'sci.Production', label: 'Production' },
    { type: 'sci.Catalysis', label: 'Catalysis' },
    { type: 'sci.Inhibition', label: 'Inhibition' },
    { type: 'sci.Modulation', label: 'Modulation' },
    { type: 'sci.Stimulation', label: 'Stimulation' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: { 'sci.Compartment': [{ key: 'notation', label: 'SBGN sublanguage (PD/AF/ER)', kind: 'text' }] },
  boxes: sbgnBoxes,
  layout: sbgnLayout,
  validate: sbgnValidate,
  rules: SBGN_RULES,
  describe: (model, viewId) => {
    const V = cView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = cIndex(model, V);
    return [`${labelOr(V.title, V.id)}: an SBGN pathway diagram of ${cPlural(I.ids.length, 'entity')} and ${cPlural(I.lines.length, 'arc')}.`,
      ...I.ids.map(id => `${cName(I.N.get(id))} (${cNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = cIndex(model, cView(model, view)).N.get(id);
    return n ? [`Kind: ${(n.type || 'sci.Macromolecule').split('.').pop()}`] : [];
  },
  text: () => '',
  motion: {
    archetype: 'loop-circulation',
    enter(svg, _geo, opts) { return sciM_enter(svg, opts, 440); },
    interact: sciM_focusInteract,
    ambient(svg, geo, opts) {
      if (!svg || (opts && opts.still)) return [];
      const edges = (geo && geo.edges) || [];
      const hasInhib = edges.some(e => e.type === 'sci.Inhibition');
      const hasCat = edges.some(e => e.type === 'sci.Catalysis' || e.type === 'sci.Stimulation');
      const rateMul = hasInhib && !hasCat ? 0.65 : hasCat ? 1.35 : 1;
      const dur = Math.round(2200 / Math.max(0.25, ((opts && opts.speed) || 1) * rateMul));
      const anims = [];
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const a = sciM_waapi(el, [{ opacity: 0.78 }, { opacity: 1 }, { opacity: 0.78 }], { duration: dur, delay: (i % 6) * 140, iterations: Infinity });
        if (a) anims.push(a);
      });
      return anims;
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = sciM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const inhibSet = new Set(edges.filter(e => e.type === 'sci.Inhibition').map(e => e.to));
      const catSet = new Set(edges.filter(e => e.type === 'sci.Catalysis' || e.type === 'sci.Stimulation').map(e => e.to));
      const byId = new Map(nodes.map(n => [n.id, n]));
      const edgeByIdx = new Map(edges.map((e, i) => [String(i), e]));
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset) { el.classList.remove('um-wave'); sciM_sty(el, 'opacity', '1'); return; }
        const id = n ? n.id : '';
        const rate = inhibSet.has(id) ? 0.6 : catSet.has(id) ? 1.35 : 1;
        const f = sciM_clamp01((u * rate - (i / Math.max(1, nodes.length)) * 0.4) / 0.4);
        el.classList.toggle('um-wave', catSet.has(id) && u > 0.25 && u < 0.88);
        sciM_sty(el, 'opacity', String(r2(0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        if (reset) { el.classList.remove('um-wave'); sciM_sty(el, 'opacity', '1'); return; }
        const f = sciM_clamp01((u - (i / Math.max(1, edges.length)) * 0.45) / 0.4);
        el.classList.toggle('um-wave', Boolean(e && (e.type === 'sci.Catalysis' || e.type === 'sci.Inhibition') && u > 0.25 && u < 0.85));
        sciM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.flow-packets .tour-packet').forEach((pkt, pi) => {
        const idx = pkt.getAttribute('data-i');
        const e = idx != null ? edgeByIdx.get(idx) : edges[pi];
        const pts = e && (e.pts || (e.p1 && e.p2 ? [e.p1, e.p2] : null));
        if (reset || u <= 0.001 || !pts) { sciM_sty(pkt, 'opacity', ''); pkt.removeAttribute('transform'); return; }
        const rate = e && inhibSet.has(e.to) ? 0.65 : e && catSet.has(e.to) ? 1.45 : 1.05;
        const phase = sciM_clamp01((u * rate - (pi % 4) * 0.08) % 1);
        const pt = sciM_along(pts, phase);
        if (pt) {
          pkt.setAttribute('transform', `translate(${r2(pt[0])} ${r2(pt[1])})`);
          sciM_sty(pkt, 'opacity', String(r2(Math.sin(phase * Math.PI) * 0.85 + 0.15)));
        }
      });
    },
  },
  edits: makeSciEdits('sci.Macromolecule', 'sci.Production'),
});

/* ============================================================================
   2. sci.axonometric — Isometric / Axonometric Stack
   ============================================================================ */
const AXO_RULES = {
  'axo-layer': 'elevation / tier must be a finite number',
};

function axoLayout(model, view, { pos = {} } = {}) {
  const I = cIndex(model, view);
  const down = view.direction === 'down';
  const items = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const cx = 320, baseY = 340, layerPitch = 84;
  const isoX = (ix, iy) => (ix - iy) * 76;
  const isoY = (ix, iy, iz) => (ix + iy) * 38 - iz * layerPitch;
  const nodes = items.map((n, i) => {
    const p = C_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
    const ix = C_NUM(p.ix, pin ? pin[0] : (i % 2) * 1.4);
    const iy = C_NUM(p.iy, pin ? pin[1] : 0);
    const iz = C_NUM(p.iz ?? p.elevation ?? p.tier, Math.floor(i / 2));
    const px = down ? cx + isoX(ix, iy) : cx + iz * 224 + isoX(ix, iy) * 0.5;
    const py = down ? baseY + isoY(ix, iy, iz) : 200 + isoY(ix, iy, 0);
    const w = C_NUM(p.width, 156), h = C_NUM(p.height, 64);
    return {
      id: n.id,
      label: cName(n),
      type: n.type || 'sci.Layer',
      k: 'file',
      shape: 'sci-iso',
      tone: cTone(p.tone, Math.round(iz)),
      w,
      h,
      x: r2(px - w / 2),
      y: r2(py - h / 2),
      col: Math.round(ix),
      row: Math.round(iz),
      aria: `${cNKind(n)} ${cName(n)} at tier ${iz}`,
    };
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const pts = [[r2(s.x + s.w / 2), r2(s.y + s.h / 2)], [r2(t.x + t.w / 2), r2(t.y + t.h / 2)]];
    return { ...e, _id: e.id, s, t, p1: pts[0], p2: pts[1], fs: 'T', ts: 'B', pts, label: C_HAS(e.label) ? String(e.label).trim() : undefined, end: { from: 'none', to: 'arrow', dashed: e.type === 'sci.VerticalLink' }, aria: cEAria(e, s.label, t.label) };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  const bounds = nodes.length ? { x: r2(x0 - 32), y: r2(y0 - 32), w: r2(x1 - x0 + 64), h: r2(y1 - y0 + 78) } : { x: 0, y: 0, w: 360, h: 280 };
  const shadow = nodes.length
    ? { x: r2(x0 - 6), y: r2(y1 - 8), w: r2(x1 - x0 + 12), h: 22 }
    : null;
  return cSnapGeo({
    nodes,
    edges,
    groups: [],
    families: [],
    byId,
    bounds,
    map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [cLegend('Isometric block', '2.5D axonometric layer', '<polygon points="14,2 25,7 14,12 3,7" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>')],
    axo: { shadow, down },
  }, cGrid(model, view));
}

function axoDraw(g) {
  const ax = g.axo;
  if (!ax || !ax.shadow) return { under: '', over: '' };
  const s = ax.shadow;
  const p = `M${r2(s.x)} ${r2(s.y + s.h / 2)}L${r2(s.x + 14)} ${r2(s.y)}H${r2(s.x + s.w)}L${r2(s.x + s.w - 14)} ${r2(s.y + s.h / 2)}Z`;
  return {
    under: `<g class="sci-axo-shadow"><path d="${p}" fill="color-mix(in srgb, var(--um-text) 7%, transparent)" stroke="var(--um-border)" stroke-dasharray="3 3"/></g>`,
    over: '',
  };
}

function axoValidate(model, view) {
  const out = [], I = cIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = C_P(n), at = I.path.get(id) || 'node';
    const z = p.iz ?? p.elevation ?? p.tier;
    if (z != null && (typeof z !== 'number' || !Number.isFinite(z))) {
      out.push({ level: 'error', rule: 'axo-layer', path: `${at}.props.tier`, ids: [id], message: `axo-layer: ${cName(n)} tier ${jsonText(z)} must be a finite number` });
    }
  });
  return out;
}

const SCI_AXONOMETRIC = registerDiagramType('sci.axonometric', {
  title: 'axonometric isometric stack',
  pack: 'sci',
  elements: [{ type: 'sci.Layer', label: 'Layer' }, { type: 'sci.Block', label: 'Block' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'sci.VerticalLink', label: 'Vertical link' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'sci.Layer': [{ key: 'tier', label: 'Tier / Z', kind: 'number' }, { key: 'ix', label: 'Iso X', kind: 'number' }, { key: 'iy', label: 'Iso Y', kind: 'number' }],
    'sci.Block': [{ key: 'tier', label: 'Tier / Z', kind: 'number' }, { key: 'ix', label: 'Iso X', kind: 'number' }, { key: 'iy', label: 'Iso Y', kind: 'number' }],
  },
  layout: { run: axoLayout, rank: false },
  draw: axoDraw,
  validate: axoValidate,
  rules: AXO_RULES,
  describe: (model, viewId) => {
    const V = cView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = cIndex(model, V);
    return [`${labelOr(V.title, V.id)}: an axonometric isometric stack of ${cPlural(I.ids.length, 'element')}.`,
      ...I.ids.map(id => `${cName(I.N.get(id))} (${cNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = cIndex(model, cView(model, view)).N.get(id);
    if (!n) return [];
    const p = C_P(n);
    return [`Tier: ${C_NUM(p.iz ?? p.elevation ?? p.tier, 0)}`];
  },
  text: () => '',
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return sciM_enter(svg, opts, 440); },
    interact(svg, geo, targetId, active) {
      if (!svg) return;
      if (!active || !targetId) {
        svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
          el.classList.remove('um-wave');
          sciM_sty(el, 'opacity', '');
          sciM_sty(el, 'transform', '');
        });
        return;
      }
      const nodes = (geo && geo.nodes) || [];
      const hit = nodes.find(n => n.id === targetId);
      const hitRow = hit ? (hit.row || 0) : 0;
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (!n) return;
        const dz = (n.row || 0) - hitRow;
        const dy = n.id === targetId ? -14 : dz > 0 ? -20 : 8;
        el.classList.toggle('um-wave', n.id === targetId);
        sciM_sty(el, 'transform', `translateY(${dy}px)`);
        sciM_sty(el, 'opacity', n.id === targetId ? '1' : '0.68');
      });
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = sciM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const maxRow = Math.max(1, ...nodes.map(n => n.row || 0));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset || !n) { sciM_sty(el, 'opacity', '1'); sciM_sty(el, 'transform', ''); return; }
        const p = (n.row || 0) / maxRow;
        const f = sciM_clamp01((u - p * 0.55) / 0.4);
        sciM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
        sciM_sty(el, 'transform', `translateY(${r2((1 - f) * -14)}px)`);
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = reset ? 1 : sciM_clamp01((u - (i / Math.max(1, edges.length)) * 0.5) / 0.45);
        sciM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
  edits: makeSciEdits('sci.Layer', 'sci.VerticalLink'),
});

/* ============================================================================
   3. sci.exploded — Exploded Subsystem View
   ============================================================================ */
const EXPLODED_RULES = {
  'exploded-offset': 'part explosion offset must be a finite number',
};

function explodedLayout(model, view, { pos = {} } = {}) {
  const I = cIndex(model, view);
  const down = view.direction === 'down';
  const parts = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const baseX = 64, baseY = 140;
  const dxStep = down ? 40 : 156, dyStep = down ? 96 : -36;
  const fastenerIds = new Set(I.lines.filter(e => e.type === 'sci.Fastener').flatMap(e => [e.from, e.to]));
  const nodes = parts.map((n, i) => {
    const p = C_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
    const off = pin ? pin[0] : C_NUM(p.offset, i);
    const d = {
      id: n.id,
      label: cName(n),
      index: i + 1,
      hasFastener: fastenerIds.has(n.id),
      type: n.type || 'sci.Part',
      k: 'file',
      shape: 'sci-part',
      tone: cTone(p.tone, i),
      col: off,
      row: pin ? pin[1] : 0,
      aria: `${cNKind(n)} ${cName(n)} (part ${i + 1})`,
    };
    const sz = SHAPE['sci-part'].size(d);
    const x = baseX + off * dxStep;
    const y = baseY + off * dyStep + (down ? 0 : 120) + (pin ? pin[1] * 24 : 0);
    return { ...d, ...sz, x: r2(x), y: r2(y) };
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const rawEdges = I.lines.length
    ? I.lines
    : parts.slice(1).map((pt, i) => ({ id: `exp-${i}`, type: 'sci.ExplodeAxis', from: parts[i].id, to: pt.id }));
  const edges = rawEdges.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const pts = [[r2(s.x + s.w / 2), r2(s.y + s.h / 2)], [r2(t.x + t.w / 2), r2(t.y + t.h / 2)]];
    return {
      ...e,
      _id: e.id,
      s,
      t,
      p1: pts[0],
      p2: pts[1],
      fs: 'R',
      ts: 'L',
      pts,
      label: C_HAS(e.label) ? String(e.label).trim() : undefined,
      style: 'dashed',
      end: { from: 'none', to: 'arrow', dashed: true },
      aria: cEAria(e, s.label, t.label),
    };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  const bounds = nodes.length ? { x: r2(x0 - 28), y: r2(y0 - 28), w: r2(x1 - x0 + 56), h: r2(y1 - y0 + 56) } : { x: 0, y: 0, w: 360, h: 240 };
  const axisLine = nodes.length >= 2
    ? { x1: r2(nodes[0].x + nodes[0].w / 2), y1: r2(nodes[0].y + nodes[0].h / 2), x2: r2(nodes[nodes.length - 1].x + nodes[nodes.length - 1].w / 2), y2: r2(nodes[nodes.length - 1].y + nodes[nodes.length - 1].h / 2) }
    : null;
  return cSnapGeo({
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
      cLegend('Subsystem part', 'numbered assembly part', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      cLegend('Explode axis', 'alignment centerline', '<path d="M2 8H26" stroke="var(--um-violet)" stroke-dasharray="10 4 2 4" stroke-width="1.5"/>'),
    ],
    explodedAxis: axisLine,
  }, cGrid(model, view));
}

function explodedDraw(g) {
  const ax = g.explodedAxis;
  if (!ax) return { under: '', over: '' };
  return {
    under: `<g class="sci-exploded-axis"><line x1="${ax.x1}" y1="${ax.y1}" x2="${ax.x2}" y2="${ax.y2}" stroke="var(--um-violet)" stroke-width="1.5" stroke-dasharray="10 4 2 4" opacity="0.65"/></g>`,
    over: '',
  };
}

function explodedValidate(model, view) {
  const out = [], I = cIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = C_P(n), at = I.path.get(id) || 'node';
    if (p.offset != null && (typeof p.offset !== 'number' || !Number.isFinite(p.offset))) {
      out.push({ level: 'error', rule: 'exploded-offset', path: `${at}.props.offset`, ids: [id], message: `exploded-offset: ${cName(n)} offset ${jsonText(p.offset)} must be a finite number` });
    }
  });
  return out;
}

const SCI_EXPLODED = registerDiagramType('sci.exploded', {
  title: 'exploded subsystem view',
  pack: 'sci',
  elements: [{ type: 'sci.Assembly', label: 'Assembly' }, { type: 'sci.Part', label: 'Part' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'sci.ExplodeAxis', label: 'Explode axis' }, { type: 'sci.Fastener', label: 'Fastener' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'sci.Part': [{ key: 'offset', label: 'Explosion offset', kind: 'number' }] },
  layout: { run: explodedLayout, rank: false },
  draw: explodedDraw,
  validate: explodedValidate,
  rules: EXPLODED_RULES,
  describe: (model, viewId) => {
    const V = cView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = cIndex(model, V);
    return [`${labelOr(V.title, V.id)}: an exploded view of ${cPlural(I.ids.length, 'part')}.`,
      ...I.ids.map((id, i) => `${i + 1}. ${cName(I.N.get(id))} (${cNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = cIndex(model, cView(model, view)).N.get(id);
    return n && C_P(n).offset != null ? [`Offset: ${C_P(n).offset}`] : [];
  },
  text: () => '',
  motion: {
    archetype: 'topology-pulse',
    controls: ['explode'],
    enter(svg, _geo, opts) { return sciM_enter(svg, opts, 440); },
    interact: sciM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = sciM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const ax = geo && geo.explodedAxis;
      const cx = ax ? (ax.x1 + ax.x2) / 2 : (nodes.length ? nodes[0].x + nodes[0].w / 2 : 0);
      const cy = ax ? (ax.y1 + ax.y2) / 2 : (nodes.length ? nodes[0].y + nodes[0].h / 2 : 0);
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        if (reset || !n) { sciM_sty(el, 'transform', ''); sciM_sty(el, 'opacity', '1'); return; }
        const nx = n.x + n.w / 2, ny = n.y + n.h / 2;
        const dx = (cx - nx) * (1 - u), dy = (cy - ny) * (1 - u);
        sciM_sty(el, 'transform', `translate(${r2(dx)}px, ${r2(dy)}px)`);
        sciM_sty(el, 'opacity', '1');
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = reset ? 1 : sciM_clamp01((u - 0.15 - (i / Math.max(1, edges.length)) * 0.2) / 0.55);
        sciM_sty(el, 'opacity', String(r2(reset ? 1 : f)));
      });
      svg.querySelectorAll('.sci-exploded-axis line').forEach(el => {
        sciM_sty(el, 'opacity', reset ? '' : String(r2(0.2 + 0.65 * u)));
      });
    },
  },
  edits: makeSciEdits('sci.Part', 'sci.ExplodeAxis'),
});

export { SCI_SBGN, SCI_AXONOMETRIC, SCI_EXPLODED };
