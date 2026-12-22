import { registerDiagramType, idTable, kindWord, countOf } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2, accentRing } from '../draw/shapes.js';
import { PRIMITIVES, ENDS, drawPackGlyph, TYPED_SHAPES, minOf, maxOf, safeNum, safePin, placeEdgeLabel, resolveOverlaps } from '../typed/draw.js';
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
const cPlural = (k, w) => countOf(k, w);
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
          + accentRing(`M${sx} ${sy}h14v14h-14Z`, tone) + '</g>'; // SBGN's process node is an empty square: its accent is its own outline, unpainted (a filled square inside it is no SBGN glyph)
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
    size: n => ({ w: Math.max(132, Math.min(240, Math.ceil(textW(n.label, 11.5) + (n.hasFastener ? 72 : 54)))), h: 48 }),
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
  const cFixOverlaps = (list, pad = 10) => {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) { resolveOverlaps(list, pad); return; }
    }
  };
  const nodes = items.map((n, i) => {
    const p = C_P(n), pin = safePin(pos[n.id], -50, 50);
    const ix = safeNum(p.ix, Array.isArray(pin) ? pin[0] : (i % 2) * 1.4, -20, 20);
    const iy = safeNum(p.iy, Array.isArray(pin) ? pin[1] : 0, -20, 20);
    const iz = safeNum(p.iz ?? p.elevation ?? p.tier, Math.floor(i / 2), -20, 20);
    const px = (down ? cx + isoX(ix, iy) : cx + iz * 224 + isoX(ix, iy) * 0.5) + (!Array.isArray(pin) && pin ? pin.x : 0);
    const py = (down ? baseY + isoY(ix, iy, iz) : 200 + isoY(ix, iy, 0)) + (!Array.isArray(pin) && pin ? pin.y : 0);
    const w = safeNum(p.width, 156, 60, 480), h = safeNum(p.height, 64, 32, 320);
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
  cFixOverlaps(nodes, 10);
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
  edges.forEach(e => placeEdgeLabel(e, nodes, edges, bounds));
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
  layout: { run: axoLayout, rank: false, pins: false }, // pins: false: a block's place is its ix, iy and iz; a pin was read as ix and iy, which no drop on the projected picture names (a drag is put back)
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
      const maxRow = Math.max(1, maxOf(nodes.map(n => n.row || 0), 1));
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
  const dxStep = down ? 40 : 172, dyStep = down ? 96 : -36;
  const fastenerIds = new Set(I.lines.filter(e => e.type === 'sci.Fastener').flatMap(e => [e.from, e.to]));
  const nodes = parts.map((n, i) => {
    const p = C_P(n), pin = safePin(pos[n.id], -50, 50);
    const off = Array.isArray(pin) ? pin[0] : safeNum(p.offset, i, -30, 30);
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
      row: Array.isArray(pin) ? pin[1] : 0,
      aria: `${cNKind(n)} ${cName(n)} (part ${i + 1})`,
    };
    const sz = SHAPE['sci-part'].size(d);
    const x = baseX + off * dxStep + (!Array.isArray(pin) && pin ? pin.x : 0);
    const y = baseY + off * dyStep + (down ? 0 : 120) + (Array.isArray(pin) ? pin[1] * 24 : pin ? pin.y : 0);
    return { ...d, ...sz, x: r2(x), y: r2(y) };
  });
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const a = nodes[i], b = nodes[j];
    if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) { resolveOverlaps(nodes, 10); i = nodes.length; break; }
  }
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
  edges.forEach(e => placeEdgeLabel(e, nodes, edges, bounds));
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

/* ============================================================================
   Phase 4 Additions to umlimator/sci (+6 types, all prefixed SCI_P4_)
   - sci.network-graph  Weighted Network / Force-Graph Analysis
   - sci.phylo          Phylogenetic Cladogram / Evolutionary Tree
   - math.markov        Markov Chain Transition Graph
   - sci.chem           Chemical Reaction & Lab Process Flow
   - sci.math-plot      Mathematical Coordinate Plot & Vector Field
   - sci.genogram       Family / Clinical Genogram
   ============================================================================ */

const SCI_P4_PALETTE = [
  'var(--um-cyan)',
  'var(--um-green)',
  'var(--um-violet)',
  'var(--um-amber)',
  'var(--um-orange)',
  'var(--um-rose)',
  'var(--um-fuchsia)',
];
const SCI_P4_tone = (t, i = 0) =>
  typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)
    ? `var(--um-${t})`
    : SCI_P4_PALETTE[((i % SCI_P4_PALETTE.length) + SCI_P4_PALETTE.length) % SCI_P4_PALETTE.length];

const SCI_P4_word = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const SCI_P4_lineWord = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const SCI_P4_eAria = (untypedL, e, sL, tL) => {
  const lbl = C_HAS(e && e.label) ? ` ${String(e.label).trim()}` : '';
  return `${SCI_P4_lineWord(untypedL, e)}${lbl} from ${sL} to ${tL}`;
};
const SCI_P4_wordHook = untyped => (model, id) => {
  const n = cIndex(model).N.get(id);
  return n ? SCI_P4_word(untyped, n) : null;
};
const SCI_P4_rowsHook = keys => (model, view, id) => {
  const n = cIndex(model, cView(model, view)).N.get(id);
  if (!n) return [];
  const p = C_P(n);
  const out = keys
    .filter(k => p[k] != null && String(p[k]).trim() !== '')
    .map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return out.length ? out : [`Kind: ${SCI_P4_word('Element', n)}`];
};
const SCI_P4_textHook = () => (model, view, id) => {
  const V = cView(model, view);
  const I = cIndex(model, V);
  const e = I.E.get(id) || (V && Array.isArray(V.edges) ? V.edges.find(x => C_OBJ(x) && x.id === id) : null);
  return e && C_HAS(e.label) ? String(e.label).trim() : '';
};

function SCI_P4_edits(defaultNodeType, defaultLineType, defaultProps = {}) {
  const base = makeSciEdits(defaultNodeType, defaultLineType);
  return {
    ...base,
    add(model, view, entry, label) {
      const V = cView(model, view);
      if (!V || !C_OBJ(entry)) return null;
      const text = String(label ?? '').trim() || entry.label || kindWord(entry.type || defaultNodeType);
      const type = entry.type || defaultNodeType;
      const props = { ...defaultProps, ...(C_OBJ(entry.props) ? entry.props : {}) };
      return [{ op: 'add', element: { id: cNewId(model, type.split('.').pop().toLowerCase()), type, label: text, ...(Object.keys(props).length ? { props } : {}) }, view: V.id }];
    },
    moveTo(model, view, id, at) {
      const V = cView(model, view);
      if (!V || !at) return null;
      const cur = (V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
      const next = Array.isArray(at)
        ? [C_NUM(at[0], cur[0]), C_NUM(at[1], cur[1])]
        : C_OBJ(at) && Array.isArray(at.by)
          ? [cur[0] + C_NUM(at.by[0], 0), cur[1] + C_NUM(at.by[1], 0)]
          : C_OBJ(at) && Array.isArray(at.cell)
            ? [C_NUM(at.cell[0], cur[0]), C_NUM(at.cell[1], cur[1])]
            : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

function SCI_P4_lblBox(pts, text) {
  if (!C_HAS(text) || !pts || pts.length < 2) return null;
  const s = String(text).trim();
  const mid = sciM_along(pts, 0.5) || pts[0];
  const w = Math.ceil(textW(s, 10) + 12);
  const h = 18;
  return { x: r2(mid[0] - w / 2), y: r2(mid[1] - h / 2 - 11), w, h, text: s };
}

function SCI_P4_circleTrim(s, t, padS = 0, padT = 0) {
  const sx = s.x + s.w / 2, sy = s.y + s.h / 2;
  const tx = t.x + t.w / 2, ty = t.y + t.h / 2;
  const dx = tx - sx, dy = ty - sy, len = Math.hypot(dx, dy) || 1;
  const rs = Math.min(s.w, s.h) / 2 + padS, rt = Math.min(t.w, t.h) / 2 + padT;
  const ux = dx / len, uy = dy / len;
  return [[r2(sx + ux * rs), r2(sy + uy * rs)], [r2(tx - ux * rt), r2(ty - uy * rt)]];
}

function SCI_P4_ambientPulse(svg, selector, opts, durMs = 2400) {
  if (!svg || (opts && opts.still)) return [];
  const dur = Math.round(durMs / Math.max(0.25, (opts && opts.speed) || 1));
  const anims = [];
  svg.querySelectorAll(selector).forEach((el, i) => {
    const a = sciM_waapi(el, [{ opacity: 0.72 }, { opacity: 1 }, { opacity: 0.72 }], { duration: dur, delay: (i % 6) * 140, iterations: Infinity });
    if (a) anims.push(a);
  });
  return anims;
}

function SCI_P4_resetMotion(svg) {
  if (!svg) return;
  svg.querySelectorAll('.um-wave,.um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
  svg.querySelectorAll('.node[data-id],.edge-g,.family').forEach(el => {
    sciM_sty(el, 'opacity', '1');
    sciM_sty(el, 'transform', '');
  });
  svg.querySelectorAll('.flow-packets .tour-packet').forEach(pkt => {
    sciM_sty(pkt, 'opacity', '');
    pkt.removeAttribute('transform');
  });
}

function SCI_P4_storySteps(model, viewId, titlePrefix, pickLabel) {
  const V = cView(model, viewId);
  if (!V) return [];
  const I = cIndex(model, V);
  const steps = I.ids.slice(0, 6).map((id, idx) => {
    const n = I.N.get(id);
    const inc = I.lines.filter(e => e.from === id || e.to === id).map(e => e.id);
    return {
      view: V.id,
      select: id,
      highlight: [id, ...inc],
      tour: idx > 0 ? [I.ids[idx - 1], id] : [id],
      caption: pickLabel(n, idx, I),
      duration: 1200,
    };
  });
  return steps.length ? [{ id: `${V.id}-tour`, title: `${labelOr(V.title, V.id)}: ${titlePrefix}`, steps }] : [];
}

/* ---- Phase 4 Custom 3-Tier Shapes ---- */
const SCI_P4_CHAMFER = PRIMITIVES.chamferRect({ ch: 8, corners: ['tr', 'bl'] });
const SCI_P4_STADIUM = PRIMITIVES.stadium();
const SCI_P4_HEX = PRIMITIVES.elongatedHex({ point: 10 });

const SCI_P4_SHAPES = {
  'sci-p4-hull': {
    frame: f => {
      const tone = f.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 7%, var(--um-panel))`;
      const path = f.hullPath || `M${r2(f.x + 14)} ${r2(f.y)}H${r2(f.x + f.w - 14)}A14 14 0 0 1 ${r2(f.x + f.w)} ${r2(f.y + 14)}V${r2(f.y + f.h - 14)}A14 14 0 0 1 ${r2(f.x + f.w - 14)} ${r2(f.y + f.h)}H${r2(f.x + 14)}A14 14 0 0 1 ${r2(f.x)} ${r2(f.y + f.h - 14)}V${r2(f.y + 14)}A14 14 0 0 1 ${r2(f.x + 14)} ${r2(f.y)}Z`;
      return `<path class="family-box" d="${path}" fill="${bg}" stroke="${tone}" stroke-width="1.5" stroke-dasharray="6 4"/>`
        + `<text class="family-title" x="${r2(f.x + 14)}" y="${r2(f.y + 18)}" fill="${tone}" style="font:700 10.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(f.title || f.label || f.id, 10.5, Math.max(24, f.w - 28)))}</text>`;
    },
  },
  'sci-p4-net-node': {
    size: n => {
      const r = C_NUM(n.radius, 28);
      return { w: r * 2, h: r * 2 };
    },
    out: (n, d = 0) => {
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, rad = Math.max(6, Math.min(n.w, n.h) / 2 + d);
      return `M${r2(cx - rad)} ${r2(cy)}A${r2(rad)} ${r2(rad)} 0 1 0 ${r2(cx + rad)} ${r2(cy)}A${r2(rad)} ${r2(rad)} 0 1 0 ${r2(cx - rad)} ${r2(cy)}Z`;
    },
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => {
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, rad = Math.min(n.w, n.h) / 2;
      if (side === 'L' || side === 'R') {
        const dy = Math.abs(t - cy);
        return dy >= rad ? rad : Math.max(0, rad - Math.sqrt(Math.max(0, rad * rad - dy * dy)));
      }
      const dx = Math.abs(t - cx);
      return dx >= rad ? rad : Math.max(0, rad - Math.sqrt(Math.max(0, rad * rad - dx * dx)));
    },
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 14%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2), rad = r2(Math.min(n.w, n.h) / 2);
      const cent = Math.max(0, Math.min(1, C_NUM(n.centrality, 0.5)));
      const halo = cent >= 0.6
        ? `<circle cx="${cx}" cy="${cy}" r="${r2(rad + 4.5)}" fill="none" stroke="${tone}" stroke-width="1.2" stroke-dasharray="3 2" opacity="0.55"/>`
        : '';
      const arcAngle = -Math.PI / 2 + cent * Math.PI * 1.999;
      const ring = TYPED_SHAPES.arcSlice(cx, cy, Math.max(4, rad - 5), Math.max(5.5, rad - 2), -Math.PI / 2, arcAngle);
      const badge = n.centralityText
        ? `<text x="${cx}" y="${r2(cy + 13)}" text-anchor="middle" fill="var(--um-muted)" style="font:600 8.5px var(--um-mono, monospace)">${esc(n.centralityText)}</text>`
        : '';
      return `<g class="node sci-p4-net-node" data-id="${esc(n.id)}" data-shape="sci-p4-net-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + halo
        + `<circle cx="${cx}" cy="${cy}" r="${rad}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${rad}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="${cent >= 0.7 ? '2' : '1.4'}"/>`
        + `<path d="${ring}" class="n-accent" fill="${tone}" opacity="0.8"/>`
        + `<text x="${cx}" y="${r2(cy + (n.centralityText ? 1 : 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 10.5, n.w - 14))}</text>`
        + badge + `</g>`;
    },
  },
  'sci-p4-phylo-node': {
    size: n => (n.isClade
      ? { w: 28, h: 24 }
      : { w: Math.max(108, Math.min(200, Math.ceil(textW(n.label, 11.5) + 34))), h: 32 }),
    out: (n, d = 0) => (n.isClade ? SCI_P4_HEX.out(n, d) : SCI_P4_STADIUM.out(n, d)),
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => (n.isClade ? SCI_P4_HEX.inset(n, side, t) : SCI_P4_STADIUM.inset(n, side, t)),
    draw(n) {
      const tone = n.tone || 'var(--um-green)';
      const bg = `color-mix(in srgb, ${tone} 13%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2);
      if (n.isClade) {
        const dOut = SCI_P4_HEX.out(n, 0);
        const boot = n.bootstrap != null ? String(n.bootstrap) : '•';
        return `<g class="node sci-p4-phylo-node" data-id="${esc(n.id)}" data-shape="sci-p4-phylo-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.5"/>`
          + `<circle cx="${cx}" cy="${cy}" r="9" class="n-accent" fill="color-mix(in srgb, ${tone} 20%, var(--um-panel))" stroke="none"/>`
          + `<text x="${cx}" y="${r2(cy + 3.2)}" text-anchor="middle" class="n-label" fill="${tone}" style="font:700 8.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(boot)}</text></g>`;
      }
      const dOut = SCI_P4_STADIUM.out(n, 0);
      return `<g class="node sci-p4-phylo-node" data-id="${esc(n.id)}" data-shape="sci-p4-phylo-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.4"/>`
        + `<circle cx="${r2(n.x + 12)}" cy="${cy}" r="4" class="n-accent" fill="${tone}"/>`
        + `<text x="${r2(n.x + 21)}" y="${r2(cy + 4)}" class="n-label" fill="var(--um-text)" style="font:italic 600 11px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - 30))}</text></g>`;
    },
  },
  'sci-p4-markov': {
    size: () => ({ w: 68, h: 68 }),
    out: (n, d = 0) => {
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, rad = Math.max(8, Math.min(n.w, n.h) / 2 + d);
      return `M${r2(cx - rad)} ${r2(cy)}A${r2(rad)} ${r2(rad)} 0 1 0 ${r2(cx + rad)} ${r2(cy)}A${r2(rad)} ${r2(rad)} 0 1 0 ${r2(cx - rad)} ${r2(cy)}Z`;
    },
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => {
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, rad = Math.min(n.w, n.h) / 2;
      if (side === 'L' || side === 'R') {
        const dy = Math.abs(t - cy);
        return dy >= rad ? rad : Math.max(0, rad - Math.sqrt(Math.max(0, rad * rad - dy * dy)));
      }
      const dx = Math.abs(t - cx);
      return dx >= rad ? rad : Math.max(0, rad - Math.sqrt(Math.max(0, rad * rad - dx * dx)));
    },
    draw(n) {
      const tone = n.tone || 'var(--um-violet)';
      const bg = `color-mix(in srgb, ${tone} 13%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2), rad = r2(Math.min(n.w, n.h) / 2);
      const pi = Math.max(0, Math.min(1, C_NUM(n.stationary, 0)));
      const arc = pi > 0.001 ? TYPED_SHAPES.arcSlice(cx, cy, Math.max(4, rad - 5), Math.max(5.5, rad - 1.5), -Math.PI / 2, -Math.PI / 2 + pi * Math.PI * 1.999) : '';
      const absRing = n.absorbing
        ? `<circle cx="${cx}" cy="${cy}" r="${r2(Math.max(6, rad - 5))}" fill="none" stroke="${tone}" stroke-width="1.3"/>`
        : '';
      const initTri = n.initial
        ? `<path d="M${r2(n.x - 10)} ${r2(cy - 5)}L${r2(n.x - 1)} ${cy}L${r2(n.x - 10)} ${r2(cy + 5)}Z" fill="${tone}"/>`
        : '';
      const barW = Math.round(28 * pi);
      const piBadge = `<rect x="${r2(cx - 16)}" y="${r2(cy + 10)}" width="32" height="5" rx="2.5" fill="color-mix(in srgb, ${tone} 16%, var(--um-panel))" stroke="${tone}" stroke-width="0.6"/>`
        + (barW > 0 ? `<rect x="${r2(cx - 15)}" y="${r2(cy + 11)}" width="${barW}" height="3" rx="1.5" fill="${tone}"/>` : '');
      const accent = arc
        ? `<path d="${arc}" class="n-accent" fill="${tone}" opacity="0.85"/>`
        : `<circle cx="${cx}" cy="${cy}" r="${r2(Math.max(4, rad - 3))}" class="n-det n-accent" fill="none" stroke="${tone}" opacity="0.45"/>`;
      return `<g class="node sci-p4-markov" data-id="${esc(n.id)}" data-shape="sci-p4-markov" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + initTri
        + `<circle cx="${cx}" cy="${cy}" r="${rad}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${rad}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
        + absRing + accent + piBadge
        + `<text x="${cx}" y="${r2(cy + 2)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 10.5, n.w - 16))}</text></g>`;
    },
  },
  'sci-p4-chem': {
    size: n => {
      const w = Math.max(118, Math.min(184, Math.ceil(textW(n.label, 11) + 40)));
      return { w, h: n.hasRing ? 82 : 52 };
    },
    out: (n, d = 0) => SCI_P4_CHAMFER.out(n, d),
    face: n => SCI_P4_CHAMFER.face(n),
    inset: (n, side, t) => SCI_P4_CHAMFER.inset(n, side, t),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const dOut = SCI_P4_CHAMFER.out(n, 0);
      const cx = r2(n.x + n.w / 2);
      let molSvg = '';
      if (n.ring === 'benzene' || n.ring === 'cyclohexane') {
        const ry = n.y + 30, rr = 17;
        const pts = [0, 1, 2, 3, 4, 5].map(k => {
          const a = (Math.PI / 3) * k - Math.PI / 2;
          return [r2(cx + rr * Math.cos(a)), r2(ry + rr * Math.sin(a))];
        });
        molSvg = `<polygon points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${tone}" stroke-width="1.5"/>`
          + (n.ring === 'benzene' ? `<circle cx="${cx}" cy="${ry}" r="9.5" fill="none" stroke="${tone}" stroke-width="1.2" stroke-dasharray="3 1.5"/>` : '')
          + `<path d="M${pts[0][0]} ${pts[0][1]}L${pts[0][0]} ${r2(pts[0][1] - 7)}M${pts[1][0]} ${pts[1][1]}L${r2(pts[1][0] + 6)} ${r2(pts[1][1] - 3)}" stroke="${tone}" stroke-width="1.3"/>`;
      } else if (n.ring === 'cyclopentane' || n.ring === 'furan') {
        const ry = n.y + 30, rr = 16;
        const pts = [0, 1, 2, 3, 4].map(k => {
          const a = ((Math.PI * 2) / 5) * k - Math.PI / 2;
          return [r2(cx + rr * Math.cos(a)), r2(ry + rr * Math.sin(a))];
        });
        molSvg = `<polygon points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${tone}" stroke-width="1.5"/>`
          + (n.ring === 'furan' ? `<circle cx="${cx}" cy="${r2(ry - rr + 2)}" r="5" fill="var(--um-panel)" stroke="none"/><text x="${cx}" y="${r2(ry - rr + 5)}" text-anchor="middle" fill="${tone}" style="font:700 8.5px var(--um-mono, monospace)">O</text>` : '');
      } else if (n.ring === 'chain') {
        const ry = n.y + 30, x0 = cx - 22;
        molSvg = `<path d="M${x0} ${r2(ry + 5)}L${r2(x0 + 11)} ${r2(ry - 6)}L${r2(x0 + 22)} ${r2(ry + 5)}L${r2(x0 + 33)} ${r2(ry - 6)}L${r2(x0 + 44)} ${r2(ry + 5)}" fill="none" stroke="${tone}" stroke-width="1.6" stroke-linejoin="round"/>`;
      } else {
        molSvg = drawPackGlyph('catalyst', n.x + 10, n.y + 10, 15, { color: tone });
      }
      const stoich = n.stoich != null ? `${n.stoich}×` : (n.formula || 'mol');
      const bw = Math.max(24, Math.ceil(textW(stoich, 8.5) + 10));
      const badge = `<rect x="${r2(n.x + 8)}" y="${r2(n.y - 7)}" width="${bw}" height="14" rx="7" class="n-det n-accent" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.1"/>`
        + `<text x="${r2(n.x + 8 + bw / 2)}" y="${r2(n.y + 3)}" text-anchor="middle" fill="${tone}" style="font:700 8.5px var(--um-mono, monospace)">${esc(stoich)}</text>`;
      const labelY = n.hasRing ? r2(n.y + n.h - 11) : r2(n.y + 32);
      const subFormula = n.hasRing && n.formula ? `<text x="${r2(cx + 26)}" y="${r2(n.y + 33)}" fill="var(--um-muted)" style="font:600 8.5px var(--um-mono, monospace)">${esc(fit(n.formula, 8.5, 42))}</text>` : '';
      return `<g class="node sci-p4-chem" data-id="${esc(n.id)}" data-shape="sci-p4-chem" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.5"/>`
        + badge + molSvg + subFormula
        + `<text x="${n.hasRing ? cx : r2(n.x + 30)}" y="${labelY}" text-anchor="${n.hasRing ? 'middle' : 'start'}" class="n-label" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 10.5, n.w - (n.hasRing ? 16 : 38)))}</text></g>`;
    },
  },
  'sci-p4-plot-node': {
    size: n => (n.isPoint ? { w: 24, h: 24 } : { w: Math.max(126, Math.min(184, Math.ceil(textW(n.label, 10.5) + 42))), h: 32 }),
    out: (n, d = 0) => {
      if (n.isPoint) {
        const cx = n.x + n.w / 2, cy = n.y + n.h / 2, rad = Math.max(4, Math.min(n.w, n.h) / 2 - 4 + d);
        return `M${r2(cx - rad)} ${r2(cy)}A${r2(rad)} ${r2(rad)} 0 1 0 ${r2(cx + rad)} ${r2(cy)}A${r2(rad)} ${r2(rad)} 0 1 0 ${r2(cx - rad)} ${r2(cy)}Z`;
      }
      return SCI_P4_STADIUM.out(n, d);
    },
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => (n.isPoint ? 4 : SCI_P4_STADIUM.inset(n, side, t)),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 14%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2);
      if (n.isPoint) {
        const rad = 7;
        const asym = n.pointKind === 'asymptote'
          ? `<line x1="${cx}" y1="${r2(cy - 18)}" x2="${cx}" y2="${r2(cy + 18)}" class="n-det n-accent" stroke="${tone}" stroke-width="1.3" stroke-dasharray="3 2"/>`
          : `<circle cx="${cx}" cy="${cy}" r="11" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.2" opacity="0.55"/>`;
        return `<g class="node sci-p4-plot-node" data-id="${esc(n.id)}" data-shape="sci-p4-plot-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + asym
          + `<circle cx="${cx}" cy="${cy}" r="${rad}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${rad}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.8"/>`
          + `<circle cx="${cx}" cy="${cy}" r="2.8" fill="${tone}"/>`
          + `<text x="${r2(cx + 12)}" y="${r2(cy - 8)}" class="n-label" fill="var(--um-text)" style="font:600 9.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 9.5, 88))}</text></g>`;
      }
      const dOut = SCI_P4_STADIUM.out(n, 0);
      const mini = n.isVector
        ? `<path d="M${r2(n.x + 10)} ${r2(cy + 4)}L${r2(n.x + 22)} ${r2(cy - 4)}M${r2(n.x + 18)} ${r2(cy - 4)}H${r2(n.x + 22)}V${r2(cy)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.5"/>`
        : `<path d="M${r2(n.x + 9)} ${r2(cy + 3)}Q${r2(n.x + 14)} ${r2(cy - 7)} ${r2(n.x + 19)} ${r2(cy)}T${r2(n.x + 26)} ${r2(cy - 2)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.7"/>`;
      return `<g class="node sci-p4-plot-node" data-id="${esc(n.id)}" data-shape="sci-p4-plot-node" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.5"/>`
        + mini
        + `<text x="${r2(n.x + 32)}" y="${r2(cy + 3.5)}" class="n-label" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 10.5, n.w - 40))}</text></g>`;
    },
  },
  'sci-p4-geno': {
    size: n => ({ w: Math.max(76, Math.min(132, Math.ceil(textW(n.label, 10.5) + 20))), h: 66 }),
    out: (n, d = 0) => boxOut(n.sex === 'F' ? 22 : 2)(n, d),
    face: n => [n.y, n.y + 44],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), sy = r2(n.y), s = 40, hs = 20, scy = r2(sy + hs);
      const sx = r2(cx - hs);
      const quads = Math.max(0, Math.min(4, C_NUM(n.affectedCount, 0)));
      const qFill = `color-mix(in srgb, ${tone} 65%, var(--um-panel))`;
      let symMask = '', symBody = '', qSvg = '', symOwn = '';
      if (n.sex === 'F') {
        symOwn = `M${r2(cx - hs)} ${scy}a${hs} ${hs} 0 1 0 ${2 * hs} 0a${hs} ${hs} 0 1 0 ${-2 * hs} 0Z`;
        symMask = `<circle cx="${cx}" cy="${scy}" r="${hs}" class="n-mask"/>`;
        symBody = `<circle cx="${cx}" cy="${scy}" r="${hs}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`;
        const qArcs = [
          `M${cx} ${scy}H${r2(cx - hs)}A${hs} ${hs} 0 0 1 ${cx} ${sy}Z`,
          `M${cx} ${scy}V${sy}A${hs} ${hs} 0 0 1 ${r2(cx + hs)} ${scy}Z`,
          `M${cx} ${scy}H${r2(cx + hs)}A${hs} ${hs} 0 0 1 ${cx} ${r2(sy + s)}Z`,
          `M${cx} ${scy}V${r2(sy + s)}A${hs} ${hs} 0 0 1 ${r2(cx - hs)} ${scy}Z`,
        ];
        qSvg = qArcs.slice(0, quads).map(d => `<path d="${d}" fill="${qFill}" stroke="none"/>`).join('');
      } else if (n.sex === 'P') {
        const tri = `M${cx} ${sy}L${r2(cx + hs)} ${r2(sy + s)}H${r2(cx - hs)}Z`; symOwn = tri;
        symMask = `<path d="${tri}" class="n-mask"/>`;
        symBody = `<path d="${tri}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`;
        if (quads > 0) qSvg = `<path d="M${cx} ${r2(sy + 14)}L${r2(cx + 12)} ${r2(sy + s - 1)}H${r2(cx - 12)}Z" fill="${qFill}" stroke="none"/>`;
      } else if (n.sex === 'U') {
        const dia = `M${cx} ${sy}L${r2(cx + hs)} ${scy}L${cx} ${r2(sy + s)}L${r2(cx - hs)} ${scy}Z`; symOwn = dia;
        symMask = `<path d="${dia}" class="n-mask"/>`;
        symBody = `<path d="${dia}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`;
        if (quads > 0) qSvg = `<path d="M${cx} ${sy}L${r2(cx + hs)} ${scy}H${cx}Z" fill="${qFill}" stroke="none"/>`;
      } else {
        symOwn = `M${sx} ${sy}h${s}v${s}h${-s}Z`;
        symMask = `<rect x="${sx}" y="${sy}" width="${s}" height="${s}" rx="2" class="n-mask"/>`;
        symBody = `<rect x="${sx}" y="${sy}" width="${s}" height="${s}" rx="2" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`;
        const qRects = [
          [sx + 1, sy + 1, hs - 1, hs - 1],
          [cx, sy + 1, hs - 1, hs - 1],
          [cx, scy, hs - 1, hs - 1],
          [sx + 1, scy, hs - 1, hs - 1],
        ];
        qSvg = qRects.slice(0, quads).map(([qx, qy, qw, qh]) => `<rect x="${r2(qx)}" y="${r2(qy)}" width="${r2(qw)}" height="${r2(qh)}" fill="${qFill}" stroke="none"/>`).join('');
      }
      // the shaded quarters are drawn on the symbol's body and its outline once more on them (they were drawn under the
      // body, whose fill is opaque: no person of any genogram was seen as affected)
      const symEdge = qSvg ? symBody.replace(' class="n-body"', '').replace(`fill="${bg}"`, 'fill="none"') : '';
      const strike = n.deceased
        ? `<line x1="${r2(cx - hs - 5)}" y1="${r2(sy + s + 4)}" x2="${r2(cx + hs + 5)}" y2="${r2(sy - 4)}" stroke="var(--um-rose)" stroke-width="1.8" stroke-linecap="round"/>`
        : '';
      const accent = n.proband
        ? `<path d="M${r2(cx - hs - 14)} ${r2(sy + s + 8)}L${r2(cx - hs - 2)} ${r2(sy + s - 2)}M${r2(cx - hs - 8)} ${r2(sy + s - 2)}H${r2(cx - hs - 2)}V${r2(sy + s + 4)}" class="n-det n-accent" fill="none" stroke="var(--um-accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
        : accentRing(symOwn, tone); // a person's symbol carries meaning in what is inside it (the shaded quarters): the accent is the symbol's own outline, unpainted (it was a dot in the corner, outside a circle's)
      const ageTx = n.age != null
        ? `<text x="${cx}" y="${r2(scy + 3.5)}" text-anchor="middle" fill="var(--um-text)" style="font:700 9.5px var(--um-mono, monospace)">${esc(String(n.age))}</text>`
        : '';
      return `<g class="node sci-p4-geno" data-id="${esc(n.id)}" data-shape="sci-p4-geno" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + symMask + symBody + qSvg + symEdge + strike + accent + ageTx
        + `<text x="${cx}" y="${r2(sy + s + 15)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 10.5, n.w - 4))}</text>`
        + (n.condition ? `<text x="${cx}" y="${r2(sy + s + 25)}" text-anchor="middle" fill="var(--um-muted)" style="font:500 8.5px var(--um-sans, sans-serif)">${esc(fit(n.condition, 8.5, n.w - 4))}</text>` : '')
        + `</g>`;
    },
  },
};
SHAPE['sci-p4-hull'] = SCI_P4_SHAPES['sci-p4-hull'];
for (const [SCI_P4_k, SCI_P4_S] of Object.entries(SCI_P4_SHAPES)) {
  if (!SCI_P4_S.frame) {
    SCI_P4_S.ports = (n, side, c = 1) => portsOn(SCI_P4_S, n, side, c);
  }
  SHAPE[SCI_P4_k] = SCI_P4_S;
}

/* ============================================================================
   4. sci.network-graph — Weighted Network / Force-Graph Analysis
   ============================================================================ */
const SCI_P4_NET_RULES = {
  'net-weight': 'edge weight must be a positive finite number',
  'net-centrality': 'node centrality must be between 0 and 1',
};

function SCI_P4_netBoxes(model, view) {
  const I = cIndex(model, view);
  const clusters = new Set(I.ids.filter(id => I.N.get(id).type === 'sci.Cluster'));
  const kids = new Map([...clusters].map(c => [c, []]));
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if (n.parent && clusters.has(n.parent) && id !== n.parent) kids.get(n.parent).push(id);
  });
  return [...clusters].filter(c => kids.get(c).length > 0).map((c, idx) => {
    const cn = I.N.get(c);
    return {
      id: c,
      label: cName(cn),
      title: cName(cn),
      shape: 'sci-p4-hull',
      tone: SCI_P4_tone(C_P(cn).tone, idx),
      nodeIds: kids.get(c),
      aria: `${SCI_P4_word('Community', cn)} ${cName(cn)}`,
    };
  });
}

function SCI_P4_netLayout(model, view, { pos = {} } = {}) {
  const I = cIndex(model, view);
  const boxes = SCI_P4_netBoxes(model, view);
  const boxIds = new Set(boxes.map(b => b.id));
  const rawNodes = I.ids.filter(id => !boxIds.has(id)).map(id => I.N.get(id));
  const down = view.direction === 'down';

  // Compute weighted degree for centrality fallback
  const deg = new Map(rawNodes.map(n => [n.id, 0]));
  I.lines.forEach(e => {
    const w = Math.max(0.5, C_NUM(C_P(e).weight, 1));
    if (deg.has(e.from)) deg.set(e.from, deg.get(e.from) + w);
    if (deg.has(e.to)) deg.set(e.to, deg.get(e.to) + w);
  });
  const maxDeg = Math.max(1, maxOf(Array.from(deg.values()), 1));

  // Group nodes into communities by parent cluster or props.cluster
  const commOrder = [];
  const commMap = new Map();
  rawNodes.forEach(n => {
    const ck = n.parent && boxIds.has(n.parent) ? n.parent : (C_HAS(C_P(n).cluster) ? String(C_P(n).cluster) : '__default');
    if (!commMap.has(ck)) { commMap.set(ck, []); commOrder.push(ck); }
    commMap.get(ck).push(n);
  });

  const nodes = [];
  const basePad = 60;
  const commSpecs = commOrder.map(ck => {
    const members = commMap.get(ck).slice().sort((a, b) => {
      const ca = C_NUM(C_P(a).centrality, deg.get(a.id) / maxDeg);
      const cb = C_NUM(C_P(b).centrality, deg.get(b.id) / maxDeg);
      return cb - ca || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    const radii = members.map(n => {
      const cent = Math.max(0, Math.min(1, C_NUM(C_P(n).centrality, deg.get(n.id) / maxDeg)));
      return Math.round(24 + cent * 14);
    });
    const maxDiam = radii.length ? maxOf(radii, 34) * 2 : 68;
    const gap = 18;
    const ringN = members.length > 2 ? members.length - 1 : Math.max(1, members.length);
    const fullCircle = members.length > 5;
    const span = fullCircle ? Math.PI * 2 : Math.PI * 1.4;
    const dTheta = ringN > 1 ? span / ringN : Math.PI;
    const minRingR = ringN > 1
      ? ((maxDiam + gap) * Math.SQRT2) / (2 * Math.sin(Math.min(Math.PI / 2, dTheta / 2)))
      : 68;
    const baseR = members.length > 2 ? 96 : 68;
    const orbitR = Math.ceil(Math.max(baseR, minRingR, members.length > 2 ? maxDiam + gap + (fullCircle ? 0 : 28) : 68));
    const commR = orbitR + maxDiam / 2 + 28;
    return { ck, members, radii, fullCircle, span, ringN, orbitR, commR };
  });
  const maxCommR = commSpecs.length ? Math.max(140, maxOf(commSpecs.map(c => c.commR), 140)) : 140;
  let commCursor = basePad;
  commSpecs.forEach((spec, ci) => {
    const { ck, members, radii, fullCircle, span, ringN, orbitR, commR } = spec;
    const gx = down ? basePad + maxCommR : commCursor + commR;
    const gy = down ? commCursor + commR : basePad + maxCommR;
    commCursor += commR * 2 + 44;
    members.forEach((n, mi) => {
      const p = C_P(n);
      const cent = Math.max(0, Math.min(1, C_NUM(p.centrality, deg.get(n.id) / maxDeg)));
      const rad = radii[mi];
      const pin = C_OBJ(pos) && Array.isArray(pos[n.id]) ? pos[n.id] : null;
      let cx, cy;
      if (pin) {
        cx = basePad + pin[0] * 124 + 40;
        cy = basePad + pin[1] * 108 + 40;
      } else if (mi === 0 && members.length > 2) {
        cx = fullCircle ? gx : gx - 28;
        cy = gy;
      } else {
        const ringIdx = members.length > 2 ? mi - 1 : mi;
        const angle = (ringIdx / ringN) * span - (fullCircle ? Math.PI / 2 : Math.PI * 0.45);
        cx = gx + Math.cos(angle) * orbitR;
        cy = gy + Math.sin(angle) * orbitR;
      }
      const d = {
        id: n.id,
        label: cName(n),
        type: n.type || 'sci.NetNode',
        k: 'backend',
        shape: 'sci-p4-net-node',
        tone: SCI_P4_tone(p.tone, ci),
        radius: rad,
        centrality: cent,
        centralityText: p.centrality != null ? `${Math.round(cent * 100)}%` : undefined,
        clusterKey: ck,
        col: pin ? pin[0] : ci,
        row: pin ? pin[1] : mi,
        x: r2(cx - rad),
        y: r2(cy - rad),
        w: rad * 2,
        h: rad * 2,
        aria: `${SCI_P4_word('Network node', n)} ${cName(n)}`,
      };
      nodes.push(d);
    });
  });

  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });

  const families = boxes.map((b, bi) => {
    const kids = b.nodeIds.map(id => byId[id]).filter(Boolean);
    if (!kids.length) return { ...b, x: 24, y: 24, w: 120, h: 90 };
    const x0 = minOf(kids.map(k => k.x), 24) - 22;
    const y0 = minOf(kids.map(k => k.y), 24) - 30;
    const x1 = maxOf(kids.map(k => k.x + k.w), 120) + 22;
    const y1 = maxOf(kids.map(k => k.y + k.h), 90) + 20;
    return { ...b, tone: SCI_P4_tone(C_P(I.N.get(b.id)).tone, bi), x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) };
  });

  // Implicit hulls for props.cluster communities that don't have a sci.Cluster box
  const extraHulls = [];
  commOrder.forEach((ck, ci) => {
    if (ck === '__default' || boxIds.has(ck)) return;
    const kids = nodes.filter(n => n.clusterKey === ck);
    if (kids.length < 2) return;
    const x0 = minOf(kids.map(k => k.x), 24) - 18;
    const y0 = minOf(kids.map(k => k.y), 24) - 26;
    const x1 = maxOf(kids.map(k => k.x + k.w), 120) + 18;
    const y1 = maxOf(kids.map(k => k.y + k.h), 90) + 16;
    extraHulls.push({ id: ck, label: ck, tone: SCI_P4_tone(null, ci), x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) });
  });

  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to], ep = C_P(e);
    const weight = Math.max(1, Math.min(3, Math.round(C_NUM(ep.weight, 1))));
    const pts = SCI_P4_circleTrim(s, t, 1, 1);
    const lblText = C_HAS(e.label) ? String(e.label).trim() : (ep.weight != null ? `w=${ep.weight}` : undefined);
    const dir = ep.directed === true;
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
      weight,
      label: lblText,
      lbl: SCI_P4_lblBox(pts, lblText),
      style: ep.shortestPath ? 'emphasis' : undefined,
      end: { from: 'none', to: dir ? 'arrow' : 'none' },
      aria: SCI_P4_eAria('Weighted edge', e, s.label, t.label),
    };
  });

  const allBoxes = [...nodes, ...families, ...extraHulls];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  allBoxes.forEach(b => { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });
  const bounds = allBoxes.length ? { x: r2(x0 - 28), y: r2(y0 - 28), w: r2(x1 - x0 + 56), h: r2(y1 - y0 + 56) } : { x: 0, y: 0, w: 360, h: 240 };

  return cSnapGeo({
    nodes,
    edges,
    groups: [],
    families,
    byId,
    bounds,
    map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      cLegend('Hub node', 'size & ring scaled by centrality', '<circle cx="14" cy="8" r="6" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.6"/>'),
      cLegend('Community hull', 'clustered subgraph boundary', '<rect x="3" y="2" width="22" height="12" rx="4" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-dasharray="3 2"/>'),
    ],
    netHulls: extraHulls,
  }, cGrid(model, view));
}

registerDiagramType('sci.network-graph', {
  title: 'weighted network graph',
  pack: 'sci',
  untyped: 'Network node',
  untypedLine: 'Weighted edge',
  elements: [
    { type: 'sci.Cluster', label: 'Community' },
    { type: 'sci.NetNode', label: 'Network node' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'sci.WeightedEdge', label: 'Weighted edge' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'sci.Cluster': [{ key: 'tone', label: 'Tone', kind: 'text' }],
    'sci.NetNode': [{ key: 'centrality', label: 'Centrality (0..1)', kind: 'number' }, { key: 'cluster', label: 'Cluster', kind: 'text' }],
    'sci.WeightedEdge': [{ key: 'weight', label: 'Weight', kind: 'number' }, { key: 'directed', label: 'Directed', kind: 'boolean' }],
  },
  boxes: SCI_P4_netBoxes,
  layout: { run: SCI_P4_netLayout, rank: false },
  draw(g) {
    const hulls = (g && g.netHulls) || [];
    if (!hulls.length) return { under: '', over: '' };
    const svg = hulls.map(h =>
      `<rect x="${h.x}" y="${h.y}" width="${h.w}" height="${h.h}" rx="16" fill="color-mix(in srgb, ${h.tone} 7%, var(--um-panel))" stroke="${h.tone}" stroke-width="1.4" stroke-dasharray="6 4"/>`
      + `<text x="${r2(h.x + 12)}" y="${r2(h.y + 17)}" fill="${h.tone}" style="font:700 10.5px var(--um-sans, sans-serif)">${esc(fit(h.label, 10.5, Math.max(24, h.w - 24)))}</text>`
    ).join('');
    return { under: `<g class="sci-p4-net-hulls">${svg}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = cIndex(model, view);
    I.ids.forEach(id => {
      const n = I.N.get(id);
      if (isGone(n)) return;
      const c = C_P(n).centrality;
      if (c != null && (typeof c !== 'number' || !Number.isFinite(c) || c < 0 || c > 1)) {
        out.push({ level: 'error', rule: 'net-centrality', path: `${I.path.get(id) || 'node'}.props.centrality`, ids: [id], message: `net-centrality: ${cName(n)} centrality ${jsonText(c)} must be in [0, 1]` });
      }
    });
    I.lines.forEach(e => {
      if (isGone(e)) return;
      const w = C_P(e).weight;
      if (w != null && (typeof w !== 'number' || !Number.isFinite(w) || w <= 0)) {
        out.push({ level: 'error', rule: 'net-weight', path: `${I.path.get(e.id) || 'edge'}.props.weight`, ids: [e.id], message: `net-weight: edge ${e.id} weight ${jsonText(w)} must be > 0` });
      }
    });
    return out;
  },
  rules: SCI_P4_NET_RULES,
  word: SCI_P4_wordHook('Network node'),
  rows: SCI_P4_rowsHook(['centrality', 'cluster']),
  text: SCI_P4_textHook(),
  describe: (model, viewId) => {
    const V = cView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = cIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a weighted network graph of ${cPlural(I.ids.length, 'node')} and ${cPlural(I.lines.length, 'weighted edge')}.`,
      ...I.ids.map(id => `${SCI_P4_word('Network node', I.N.get(id))} ${cName(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return sciM_enter(svg, opts, 420); },
    ambient(svg, _geo, opts) { return SCI_P4_ambientPulse(svg, '.node .n-accent', opts, 2400); },
    interact: sciM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = sciM_clamp01(t), reset = u >= 0.999;
      if (reset) { SCI_P4_resetMotion(svg); return; }
      const nodes = (geo && geo.nodes) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const n = byId.get(el.getAttribute('data-id'));
        const cent = n ? C_NUM(n.centrality, 0.5) : 0.5;
        const start = (1 - cent) * 0.45 + (i % 3) * 0.06;
        const f = sciM_clamp01((u - start) / 0.35);
        el.classList.toggle('um-wave', cent >= 0.65 && u > 0.15 && u < 0.88);
        sciM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i, arr) => {
        const f = sciM_clamp01((u - 0.15 - (i / Math.max(1, arr.length)) * 0.4) / 0.35);
        sciM_sty(el, 'opacity', String(r2(0.18 + 0.82 * f)));
      });
    },
    story: (model, viewId) => SCI_P4_storySteps(model, viewId, 'Hub communities', n => `Inspect ${cName(n)} and its weighted neighborhood.`),
  },
  edits: SCI_P4_edits('sci.NetNode', 'sci.WeightedEdge', { centrality: 0.5 }),
});

/* ============================================================================
   5. sci.phylo — Phylogenetic Cladogram / Evolutionary Tree
   ============================================================================ */
const SCI_P4_PHYLO_RULES = {
  'phylo-branch': 'branchLength must be a non-negative finite number',
  'phylo-bootstrap': 'bootstrap support must be between 0 and 100',
  'phylo-acyclic': 'phylogenetic tree must be acyclic',
};

function SCI_P4_phyloLayout(model, view, { pos = {} } = {}) {
  const I = cIndex(model, view);
  const down = view.direction === 'down';
  const items = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const childrenOf = new Map(items.map(n => [n.id, []]));
  const hasParent = new Set();
  I.lines.forEach(e => {
    if (childrenOf.has(e.from) && childrenOf.has(e.to) && e.from !== e.to) {
      childrenOf.get(e.from).push(e.to);
      hasParent.add(e.to);
    }
  });
  const roots = items.filter(n => !hasParent.has(n.id)).map(n => n.id);
  if (!roots.length && items.length) roots.push(items[0].id);

  // Depth & cumulative branch length via DFS without cycles
  const depthMap = new Map(), distMap = new Map(), leafOrder = [], spanMap = new Map();
  const visiting = new Set();
  const walk = (id, d, dist) => {
    if (visiting.has(id) || depthMap.has(id)) return [0, 0];
    visiting.add(id);
    depthMap.set(id, d);
    distMap.set(id, dist);
    const kids = (childrenOf.get(id) || []).filter(k => !visiting.has(k) && !depthMap.has(k));
    if (!kids.length) {
      const idx = leafOrder.length;
      leafOrder.push(id);
      spanMap.set(id, [idx, idx]);
      visiting.delete(id);
      return [idx, idx];
    }
    let lo = Infinity, hi = -Infinity;
    kids.forEach(k => {
      const kn = I.N.get(k);
      const bl = safeNum(C_P(kn).branchLength, 0.2, 0.05, 100);
      const [a, b] = walk(k, d + 1, dist + bl);
      lo = Math.min(lo, a);
      hi = Math.max(hi, b);
    });
    spanMap.set(id, [lo, hi]);
    visiting.delete(id);
    return [lo, hi];
  };
  roots.forEach(r => walk(r, 0, 0));
  items.forEach(n => { if (!depthMap.has(n.id)) walk(n.id, 0, 0); });

  const maxDist = Math.max(0.2, maxOf(Array.from(distMap.values()), 0.2));
  const pxScale = Math.round(340 / maxDist);
  const leafGap = down ? 136 : 54;
  const baseX = 56, baseY = 48;

  const nodes = items.map(n => {
    const p = C_P(n);
    const kids = childrenOf.get(n.id) || [];
    const isClade = n.type === 'sci.Clade' || (n.type !== 'sci.Taxon' && kids.length > 0);
    const [lo, hi] = spanMap.get(n.id) || [0, 0];
    const midSlot = (lo + hi) / 2;
    const d = depthMap.get(n.id) || 0;
    const dist = distMap.get(n.id) || 0;
    const pin = C_OBJ(pos) ? safePin(pos[n.id], -200, 200) : null;
    const dim = {
      id: n.id,
      label: cName(n),
      type: n.type || (isClade ? 'sci.Clade' : 'sci.Taxon'),
      k: isClade ? 'cloud' : 'backend',
      shape: 'sci-p4-phylo-node',
      isClade,
      bootstrap: p.bootstrap,
      depth: d,
      tone: SCI_P4_tone(p.tone, d),
      aria: `${SCI_P4_word(isClade ? 'Clade' : 'Taxon', n)} ${cName(n)}`,
    };
    const sz = SHAPE['sci-p4-phylo-node'].size(dim);
    const x = Array.isArray(pin)
      ? baseX + pin[0] * 120
      : down
        ? baseX + midSlot * leafGap
        : baseX + Math.max(d * 88, dist * pxScale);
    const y = Array.isArray(pin)
      ? baseY + pin[1] * 64
      : down
        ? baseY + Math.max(d * 88, dist * pxScale)
        : baseY + midSlot * leafGap;
    return { ...dim, ...sz, x: r2(x), y: r2(y), col: Array.isArray(pin) ? pin[0] : d, row: Array.isArray(pin) ? pin[1] : Math.round(midSlot) };
  });

  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });

  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const pts = down
      ? [[r2(s.x + s.w / 2), r2(s.y + s.h)], [r2(s.x + s.w / 2), r2((s.y + s.h + t.y) / 2)], [r2(t.x + t.w / 2), r2((s.y + s.h + t.y) / 2)], [r2(t.x + t.w / 2), r2(t.y)]]
      : [[r2(s.x + s.w), r2(s.y + s.h / 2)], [r2(s.x + s.w), r2(t.y + t.h / 2)], [r2(t.x), r2(t.y + t.h / 2)]];
    const lblText = C_HAS(e.label) ? String(e.label).trim() : undefined;
    return {
      ...e,
      _id: e.id,
      s,
      t,
      p1: pts[0],
      p2: pts[pts.length - 1],
      fs: down ? 'B' : 'R',
      ts: down ? 'T' : 'L',
      pts,
      fixed: true,
      label: lblText,
      lbl: SCI_P4_lblBox(pts, lblText),
      end: { from: 'none', to: 'none' },
      aria: SCI_P4_eAria('Evolution', e, s.label, t.label),
    };
  });

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  const barW = Math.max(56, Math.round(0.1 * pxScale));
  const barX = nodes.length ? x0 : 32;
  const barY = nodes.length ? y1 + 26 : 160;
  const bounds = nodes.length
    ? { x: r2(x0 - 28), y: r2(y0 - 24), w: r2(x1 - x0 + 56), h: r2(y1 - y0 + 78) }
    : { x: 0, y: 0, w: 360, h: 220 };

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
      cLegend('Clade node', 'ancestral divergence + bootstrap %', '<polygon points="6,2 22,2 26,8 22,14 6,14 2,8" fill="var(--um-panel)" stroke="var(--um-cyan)"/>'),
      cLegend('Scale bar', 'substitutions per site', '<path d="M4 10H24M4 7V13M24 7V13" stroke="var(--um-muted)" stroke-width="1.5"/>'),
    ],
    phyloScale: { x: r2(barX), y: r2(barY), w: barW, label: '0.1 subst/site' },
  }, cGrid(model, view));
}

registerDiagramType('sci.phylo', {
  title: 'phylogenetic cladogram',
  pack: 'sci',
  untyped: 'Taxon',
  untypedLine: 'Evolution',
  elements: [
    { type: 'sci.Clade', label: 'Clade' },
    { type: 'sci.Taxon', label: 'Taxon' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'sci.Evolution', label: 'Evolutionary branch' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'sci.Clade': [{ key: 'branchLength', label: 'Branch length', kind: 'number' }, { key: 'bootstrap', label: 'Bootstrap %', kind: 'number' }],
    'sci.Taxon': [{ key: 'branchLength', label: 'Branch length', kind: 'number' }, { key: 'group', label: 'Group', kind: 'text' }],
  },
  layout: { run: SCI_P4_phyloLayout, rank: false },
  draw(g) {
    const sc = g && g.phyloScale;
    if (!sc) return { under: '', over: '' };
    const x1 = r2(sc.x + sc.w);
    const bar = `<g class="sci-p4-phylo-scale">`
      + `<path d="M${sc.x} ${sc.y}H${x1}M${sc.x} ${r2(sc.y - 4)}V${r2(sc.y + 4)}M${x1} ${r2(sc.y - 4)}V${r2(sc.y + 4)}" stroke="var(--um-muted)" stroke-width="1.6"/>`
      + `<text x="${r2(sc.x + sc.w / 2)}" y="${r2(sc.y + 14)}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(sc.label)}</text></g>`;
    return { under: '', over: bar };
  },
  validate(model, view) {
    const out = [], I = cIndex(model, view);
    const adj = new Map();
    I.ids.forEach(id => {
      const n = I.N.get(id);
      if (isGone(n)) return;
      adj.set(id, []);
      const p = C_P(n), at = I.path.get(id) || 'node';
      if (p.branchLength != null && (typeof p.branchLength !== 'number' || !Number.isFinite(p.branchLength) || p.branchLength < 0)) {
        out.push({ level: 'error', rule: 'phylo-branch', path: `${at}.props.branchLength`, ids: [id], message: `phylo-branch: ${cName(n)} branchLength ${jsonText(p.branchLength)} must be >= 0` });
      }
      if (p.bootstrap != null && (typeof p.bootstrap !== 'number' || !Number.isFinite(p.bootstrap) || p.bootstrap < 0 || p.bootstrap > 100)) {
        out.push({ level: 'error', rule: 'phylo-bootstrap', path: `${at}.props.bootstrap`, ids: [id], message: `phylo-bootstrap: ${cName(n)} bootstrap ${jsonText(p.bootstrap)} must be in 0..100` });
      }
    });
    I.lines.forEach(e => {
      if (!isGone(e) && adj.has(e.from) && adj.has(e.to)) adj.get(e.from).push(e.to);
    });
    const state = new Map();
    const dfs = u => {
      state.set(u, 1);
      for (const v of adj.get(u) || []) {
        if (state.get(v) === 1) return true;
        if (!state.get(v) && dfs(v)) return true;
      }
      state.set(u, 2);
      return false;
    };
    for (const id of adj.keys()) {
      if (!state.get(id) && dfs(id)) {
        out.push({ level: 'error', rule: 'phylo-acyclic', path: 'edges', ids: [id], message: `phylo-acyclic: cycle detected in phylogenetic tree at ${id}` });
        break;
      }
    }
    return out;
  },
  rules: SCI_P4_PHYLO_RULES,
  word: SCI_P4_wordHook('Taxon'),
  rows: SCI_P4_rowsHook(['branchLength', 'bootstrap', 'group']),
  text: SCI_P4_textHook(),
  describe: (model, viewId) => {
    const V = cView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = cIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a phylogenetic cladogram of ${cPlural(I.ids.length, 'taxon/clade')} and ${cPlural(I.lines.length, 'branch')}.`,
      ...I.ids.map(id => `${SCI_P4_word('Taxon', I.N.get(id))} ${cName(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return sciM_enter(svg, opts, 420); },
    interact: sciM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = sciM_clamp01(t), reset = u >= 0.999;
      if (reset) { SCI_P4_resetMotion(svg); return; }
      const nodes = (geo && geo.nodes) || [];
      const maxD = Math.max(1, maxOf(nodes.map(n => n.depth || 0), 1));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const p = n ? (n.depth || 0) / maxD : 0;
        const f = sciM_clamp01((u - p * 0.55) / 0.35);
        sciM_sty(el, 'opacity', String(r2(0.18 + 0.82 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i, arr) => {
        const f = sciM_clamp01((u - (i / Math.max(1, arr.length)) * 0.45) / 0.4);
        sciM_sty(el, 'opacity', String(r2(0.18 + 0.82 * f)));
      });
    },
    story: (model, viewId) => SCI_P4_storySteps(model, viewId, 'Clade divergence', n => `Trace evolutionary divergence at ${cName(n)}.`),
  },
  edits: SCI_P4_edits('sci.Taxon', 'sci.Evolution', { branchLength: 0.2 }),
});

/* ============================================================================
   6. math.markov — Markov Chain Transition Graph
   ============================================================================ */
const SCI_P4_MARKOV_RULES = {
  'markov-prob': 'transition probability must be in [0, 1]',
  'markov-row-sum': 'outgoing transition probabilities from a state should sum to 1.0',
};

function SCI_P4_markovLayout(model, view, { pos = {} } = {}) {
  const I = cIndex(model, view);
  const down = view.direction === 'down';
  const items = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const nCount = Math.max(1, items.length);
  const minRingR = nCount > 2
    ? ((68 + 20) * Math.SQRT2) / (2 * Math.sin(Math.PI / nCount))
    : 105;
  const ringR = items.length <= 2 ? 105 : Math.ceil(Math.max(95 + items.length * 18, minRingR));
  const cxCenter = Math.max(240, ringR + 90), cyCenter = Math.max(180, ringR + 80);

  const nodes = items.map((n, i) => {
    const p = C_P(n);
    const pin = C_OBJ(pos) && Array.isArray(pos[n.id]) ? pos[n.id] : null;
    const angle = (i / nCount) * Math.PI * 2 - (down ? Math.PI / 2 : Math.PI);
    const cx = pin ? 80 + pin[0] * 124 : (nCount === 1 ? cxCenter : cxCenter + Math.cos(angle) * ringR);
    const cy = pin ? 80 + pin[1] * 116 : (nCount === 1 ? cyCenter : cyCenter + Math.sin(angle) * ringR);
    const stat = C_NUM(p.stationary, r2(1 / nCount));
    const dim = {
      id: n.id,
      label: cName(n),
      type: n.type || 'math.MarkovState',
      k: 'database',
      shape: 'sci-p4-markov',
      tone: SCI_P4_tone(p.tone, i),
      stationary: stat,
      initial: p.initial === true,
      absorbing: p.absorbing === true,
      col: pin ? pin[0] : i,
      row: pin ? pin[1] : 0,
      aria: `${SCI_P4_word('Markov state', n)} ${cName(n)}`,
    };
    const sz = SHAPE['sci-p4-markov'].size();
    return { ...dim, ...sz, x: r2(cx - sz.w / 2), y: r2(cy - sz.h / 2) };
  });

  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });

  const pairCount = new Map();
  I.lines.forEach(e => {
    const key = [e.from, e.to].sort().join('::');
    pairCount.set(key, (pairCount.get(key) || 0) + 1);
  });

  const selfLoops = [];
  const edges = [];
  I.lines.filter(e => byId[e.from] && byId[e.to]).forEach(e => {
    const s = byId[e.from], t = byId[e.to], ep = C_P(e);
    const prob = ep.prob ?? ep.p;
    const lblText = C_HAS(e.label) ? String(e.label).trim() : (prob != null ? `p=${prob}` : undefined);
    const weight = prob != null && Number.isFinite(Number(prob)) ? (Number(prob) >= 0.5 ? 2 : 1) : 1;

    if (e.from === e.to) {
      const cx = s.x + s.w / 2, cy = s.y + s.h / 2, rad = s.w / 2;
      const outAngle = nodes.length > 1 ? Math.atan2(cy - cyCenter, cx - cxCenter) : -Math.PI / 2;
      const ux = Math.cos(outAngle), uy = Math.sin(outAngle);
      const px = -uy, py = ux;
      const p0 = [r2(cx + ux * (rad - 2) + px * 11), r2(cy + uy * (rad - 2) + py * 11)];
      const p1 = [r2(cx + ux * (rad + 22) + px * 18), r2(cy + uy * (rad + 22) + py * 18)];
      const p2 = [r2(cx + ux * (rad + 32)), r2(cy + uy * (rad + 32))];
      const p3 = [r2(cx + ux * (rad + 22) - px * 18), r2(cy + uy * (rad + 22) - py * 18)];
      const p4 = [r2(cx + ux * (rad - 2) - px * 11), r2(cy + uy * (rad - 2) - py * 11)];
      const pts = [p0, p1, p2, p3, p4];
      const lw = lblText ? Math.ceil(textW(lblText, 10) + 12) : 0;
      const lbl = lblText ? { x: r2(p2[0] + ux * 16 - lw / 2), y: r2(p2[1] + uy * 14 - 9), w: lw, h: 18, text: lblText } : null;
      selfLoops.push({ id: e.id, cx, cy, label: lblText });
      edges.push({
        ...e, _id: e.id, s, t, p1: pts[0], p2: pts[pts.length - 1], fs: 'T', ts: 'T', pts, fixed: true,
        weight, label: lblText, lbl, prob: prob != null ? Number(prob) : undefined,
        end: { from: 'none', to: 'arrow' },
        aria: SCI_P4_eAria('Transition', e, s.label, t.label),
      });
      return;
    }

    const sx = s.x + s.w / 2, sy = s.y + s.h / 2;
    const tx = t.x + t.w / 2, ty = t.y + t.h / 2;
    const dx = tx - sx, dy = ty - sy, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const key = [e.from, e.to].sort().join('::');
    const bow = (pairCount.get(key) || 1) > 1 ? 26 : 0;
    const mx = (sx + tx) / 2 + nx * bow, my = (sy + ty) / 2 + ny * bow;
    const trimmed = SCI_P4_circleTrim(s, t, 1, 2);
    const pts = bow ? [trimmed[0], [r2(mx), r2(my)], trimmed[1]] : trimmed;
    let lbl = null;
    if (lblText) {
      const lw = Math.ceil(textW(lblText, 10) + 12), lh = 18;
      const lx = bow ? mx + nx * 16 : (trimmed[0][0] + trimmed[1][0]) / 2 + nx * 14;
      const ly = bow ? my + ny * 16 : (trimmed[0][1] + trimmed[1][1]) / 2 + ny * 14;
      lbl = { x: r2(lx - lw / 2), y: r2(ly - lh / 2), w: lw, h: lh, text: lblText };
    }
    edges.push({
      ...e, _id: e.id, s, t, p1: pts[0], p2: pts[pts.length - 1], fs: 'R', ts: 'L', pts,
      weight, label: lblText, lbl, prob: prob != null ? Number(prob) : undefined,
      end: { from: 'none', to: 'arrow' },
      aria: SCI_P4_eAria('Transition', e, s.label, t.label),
    });
  });

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  if (selfLoops.length) { x0 -= 36; x1 += 36; y0 -= 44; y1 += 36; }
  const barPanel = nodes.length ? { x: r2(x0), y: r2(y1 + 26), w: Math.max(220, r2(x1 - x0)), h: 36 } : null;
  const bounds = nodes.length
    ? { x: r2(x0 - 32), y: r2(y0 - 24), w: Math.max(280, r2(x1 - x0 + 64)), h: r2(y1 - y0 + 92) }
    : { x: 0, y: 0, w: 360, h: 240 };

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
      cLegend('Markov state', 'steady-state π arc + bar', '<circle cx="14" cy="8" r="6" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.5"/>'),
      cLegend('Transition', 'probability p(i→j)', '<path d="M2 10Q14 2 24 10" fill="none" stroke="var(--um-muted)" stroke-width="1.4"/>'),
    ],
    markovMeta: { barPanel, stats: nodes.map(n => ({ id: n.id, label: n.label, pi: n.stationary, tone: n.tone })) },
  }, cGrid(model, view));
}

registerDiagramType('math.markov', {
  title: 'Markov chain transition graph',
  pack: 'sci',
  untyped: 'Markov state',
  untypedLine: 'Transition',
  elements: [
    { type: 'math.MarkovState', label: 'Markov state' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'math.Transition', label: 'Transition' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'math.MarkovState': [{ key: 'stationary', label: 'Stationary π', kind: 'number' }, { key: 'initial', label: 'Initial', kind: 'boolean' }, { key: 'absorbing', label: 'Absorbing', kind: 'boolean' }],
    'math.Transition': [{ key: 'prob', label: 'Probability', kind: 'number' }],
  },
  layout: { run: SCI_P4_markovLayout, rank: false, pins: false }, // pins: false: the states are on a ring in their order, and a pin was a cell of another grid than the one a drop names (a drag is put back)
  draw(g) {
    const mm = g && g.markovMeta;
    if (!mm || !mm.barPanel || !mm.stats.length) return { under: '', over: '' };
    const p = mm.barPanel;
    const colW = Math.max(48, Math.floor((p.w - 16) / mm.stats.length));
    const bars = mm.stats.map((st, idx) => {
      const bx = r2(p.x + 8 + idx * colW);
      const pct = Math.round(Math.max(0, Math.min(1, st.pi)) * 100);
      const fillW = Math.max(2, Math.round((colW - 14) * Math.max(0, Math.min(1, st.pi))));
      return `<text x="${bx}" y="${r2(p.y + 12)}" fill="var(--um-muted)" style="font:600 9px var(--um-sans, sans-serif)">${esc(fit(`${st.label} ${pct}%`, 9, colW - 8))}</text>`
        + `<rect x="${bx}" y="${r2(p.y + 16)}" width="${r2(colW - 14)}" height="6" rx="3" fill="color-mix(in srgb, ${st.tone} 15%, var(--um-panel))" stroke="${st.tone}" stroke-width="0.6"/>`
        + `<rect x="${bx}" y="${r2(p.y + 16)}" width="${fillW}" height="6" rx="3" fill="${st.tone}"/>`;
    }).join('');
    return {
      under: `<g class="sci-p4-markov-dist"><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="8" fill="var(--um-panel)" stroke="var(--um-border)" stroke-width="1"/>${bars}</g>`,
      over: '',
    };
  },
  validate(model, view) {
    const out = [], I = cIndex(model, view);
    const outSum = new Map(I.ids.map(id => [id, 0]));
    const outCnt = new Map(I.ids.map(id => [id, 0]));
    I.lines.forEach(e => {
      if (isGone(e)) return;
      const ep = C_P(e), p = ep.prob ?? ep.p;
      if (p != null) {
        if (typeof p !== 'number' || !Number.isFinite(p) || p < 0 || p > 1) {
          out.push({ level: 'error', rule: 'markov-prob', path: `${I.path.get(e.id) || 'edge'}.props.${ep.prob != null ? 'prob' : 'p'}`, ids: [e.id], message: `markov-prob: transition ${e.id} probability ${jsonText(p)} must be in [0, 1]` });
        } else if (outSum.has(e.from)) {
          outSum.set(e.from, outSum.get(e.from) + p);
          outCnt.set(e.from, outCnt.get(e.from) + 1);
        }
      }
    });
    I.ids.forEach(id => {
      if ((outCnt.get(id) || 0) > 0) {
        const s = outSum.get(id);
        if (s < 0.99 || s > 1.01) {
          out.push({ level: 'warning', rule: 'markov-row-sum', path: I.path.get(id) || 'node', ids: [id], message: `markov-row-sum: outgoing probabilities from ${cName(I.N.get(id))} sum to ${r2(s)}, expected 1.0` });
        }
      }
    });
    return out;
  },
  rules: SCI_P4_MARKOV_RULES,
  word: SCI_P4_wordHook('Markov state'),
  rows: SCI_P4_rowsHook(['stationary', 'initial', 'absorbing']),
  text: SCI_P4_textHook(),
  describe: (model, viewId) => {
    const V = cView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = cIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a Markov chain with ${cPlural(I.ids.length, 'state')} and ${cPlural(I.lines.length, 'transition')}.`,
      ...I.ids.map(id => `${SCI_P4_word('Markov state', I.N.get(id))} ${cName(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'state-transition',
    controls: ['trace'],
    enter(svg, _geo, opts) { return sciM_enter(svg, opts, 420); },
    ambient(svg, _geo, opts) { return SCI_P4_ambientPulse(svg, '.node .n-accent', opts, 2600); },
    interact: sciM_focusInteract,
    simulate(svg, geo, arg) {
      if (!svg) return null;
      const active = C_OBJ(arg) ? arg.active !== false : Boolean(arg);
      if (!active) {
        svg.querySelectorAll('.um-trace-hot,.um-wave').forEach(el => el.classList.remove('um-trace-hot', 'um-wave'));
        svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => sciM_sty(el, 'opacity', ''));
        return null;
      }
      const edges = (geo && geo.edges) || [];
      const bestOut = new Map();
      edges.forEach((e, i) => {
        const p = C_NUM(e.prob, 0.5);
        const cur = bestOut.get(e.from);
        if (!cur || p > cur.p) bestOut.set(e.from, { idx: i, p, to: e.to });
      });
      const hotIdx = new Set([...bestOut.values()].map(v => v.idx));
      const hotNodes = new Set([...bestOut.keys(), ...[...bestOut.values()].map(v => v.to)]);
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const hit = hotIdx.has(i) || !hotIdx.size;
        el.classList.toggle('um-trace-hot', hit);
        sciM_sty(el, 'opacity', hit ? '1' : '0.3');
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id');
        const hit = hotNodes.has(id) || !hotNodes.size;
        el.classList.toggle('um-wave', hit);
        sciM_sty(el, 'opacity', hit ? '1' : '0.45');
      });
      return {
        cancel() {
          svg.querySelectorAll('.um-trace-hot,.um-wave').forEach(el => el.classList.remove('um-trace-hot', 'um-wave'));
          svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => sciM_sty(el, 'opacity', ''));
        },
      };
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = sciM_clamp01(t), reset = u >= 0.999;
      if (reset) { SCI_P4_resetMotion(svg); return; }
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const activeIdx = Math.min(nodes.length - 1, Math.floor(u * Math.max(1, nodes.length)));
      const activeId = nodes[activeIdx] ? nodes[activeIdx].id : '';
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id');
        const isHit = id === activeId;
        el.classList.toggle('um-wave', isHit);
        sciM_sty(el, 'opacity', isHit ? '1' : '0.45');
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        const isOut = Boolean(e && e.from === activeId);
        el.classList.toggle('um-trace-hot', isOut);
        sciM_sty(el, 'opacity', isOut ? '1' : '0.28');
      });
    },
    story: (model, viewId) => SCI_P4_storySteps(model, viewId, 'Chain transitions', (n, _i, I) => {
      const outs = I.lines.filter(e => e.from === n.id);
      return `State ${cName(n)} transitions along ${outs.length} outgoing edge(s).`;
    }),
  },
  edits: SCI_P4_edits('math.MarkovState', 'math.Transition', { stationary: 0.25 }),
});

/* ============================================================================
   7. sci.chem — Chemical Reaction & Lab Process Flow (Self-Contained)
   ============================================================================ */
const SCI_P4_CHEM_RULES = {
  'chem-yield': 'reaction yield must be between 0 and 100%',
  'chem-stoich': 'stoichiometric coefficient must be a positive finite number',
};

function SCI_P4_chemLayout({ model, view, pos, memo }) {
  const I = cIndex(model, view);
  const P = id => (C_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids.map((id, i) => {
    const n = I.N.get(id), p = C_P(n);
    const ring = p.ring || (n.type === 'sci.Molecule' ? 'benzene' : 'none');
    const hasRing = n.type === 'sci.Molecule' || ['benzene', 'cyclohexane', 'cyclopentane', 'furan', 'chain'].includes(ring);
    const d = {
      id,
      label: cName(n),
      type: n.type || 'sci.Molecule',
      k: n.type === 'sci.Reagent' ? 'queue' : n.type === 'sci.LabStep' ? 'cloud' : 'frontend',
      shape: 'sci-p4-chem',
      tone: SCI_P4_tone(p.tone, i),
      ring,
      hasRing,
      formula: p.formula,
      stoich: p.stoich,
      col: P(id)[0],
      row: P(id)[1],
      aria: `${SCI_P4_word('Molecule', n)} ${cName(n)}`,
    };
    return { ...d, ...SHAPE['sci-p4-chem'].size(d) };
  });

  const condAnnotations = [];
  const edges = I.lines.map(e => {
    const ep = C_P(e);
    const cat = C_HAS(ep.catalyst) ? String(ep.catalyst).trim() : '';
    const cond = [ep.temp, ep.solvent].filter(C_HAS).map(String).join(', ');
    const yld = ep.yield != null ? `${ep.yield}%` : '';
    const lblText = C_HAS(e.label) ? String(e.label).trim() : (cat || (yld ? `Yield ${yld}` : undefined));
    condAnnotations.push({ id: e.id, cat, cond, yld });
    return {
      id: e.id,
      _id: e.id,
      type: e.type || 'sci.Reaction',
      from: e.from,
      to: e.to,
      label: lblText,
      style: e.type === 'sci.SideProduct' ? 'dashed' : undefined,
      end: { from: ep.reversible ? 'open' : 'none', to: 'arrow', dashed: e.type === 'sci.SideProduct' },
      aria: SCI_P4_eAria('Reaction', e, cName(I.N.get(e.from) || { id: e.from }), cName(I.N.get(e.to) || { id: e.to })),
    };
  });

  const g = layoutTyped({
    nodes,
    edges,
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 88,
    rgap: 56,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);

  const condMeta = [];
  g.edges.forEach((ge, idx) => {
    const meta = condAnnotations[idx];
    if (!meta || (!meta.cond && !meta.yld)) return;
    const mid = sciM_along(ge.pts, 0.5);
    if (mid) condMeta.push({ x: r2(mid[0]), y: r2(mid[1] + 18), cond: meta.cond, yld: meta.yld });
  });

  return cSnapGeo({
    ...g,
    groups: [],
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      cLegend('Skeletal ring', 'molecular structure + stoich', '<polygon points="10,2 18,2 22,8 18,14 10,14 6,8" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      cLegend('Reaction', 'catalyst, temp & yield %', '<path d="M2 8H22" stroke="var(--um-muted)" stroke-width="1.5"/><path d="M18 5L23 8L18 11" fill="none" stroke="var(--um-muted)"/>'),
    ],
    chemConds: condMeta,
  }, cGrid(model, view));
}

registerDiagramType('sci.chem', {
  title: 'chemical reaction flow',
  pack: 'sci',
  untyped: 'Molecule',
  untypedLine: 'Reaction',
  elements: [
    { type: 'sci.Molecule', label: 'Molecule' },
    { type: 'sci.Reagent', label: 'Reagent / Catalyst' },
    { type: 'sci.LabStep', label: 'Lab operation' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'sci.Reaction', label: 'Reaction' },
    { type: 'sci.SideProduct', label: 'Byproduct' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'sci.Molecule': [{ key: 'formula', label: 'Formula', kind: 'text' }, { key: 'ring', label: 'Ring', kind: 'text' }, { key: 'stoich', label: 'Stoich', kind: 'number' }],
    'sci.Reaction': [{ key: 'catalyst', label: 'Catalyst', kind: 'text' }, { key: 'temp', label: 'Temperature', kind: 'text' }, { key: 'yield', label: 'Yield %', kind: 'number' }],
  },
  layout: SCI_P4_chemLayout,
  draw(g) {
    const conds = (g && g.chemConds) || [];
    if (!conds.length) return { under: '', over: '' };
    const over = conds.map(c => {
      let s = '';
      if (c.cond) s += `<text x="${c.x}" y="${c.y}" text-anchor="middle" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${esc(fit(c.cond, 9, 108))}</text>`;
      if (c.yld) {
        const yStr = `Yield ${c.yld}`;
        const pw = Math.ceil(textW(yStr, 8.5) + 10);
        const py = c.y + (c.cond ? 6 : -6);
        s += `<rect x="${r2(c.x - pw / 2)}" y="${r2(py)}" width="${pw}" height="14" rx="7" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1"/>`
          + `<text x="${c.x}" y="${r2(py + 10)}" text-anchor="middle" fill="var(--um-green)" style="font:700 8.5px var(--um-mono, monospace)">${esc(yStr)}</text>`;
      }
      return s;
    }).join('');
    return { under: '', over: `<g class="sci-p4-chem-conds">${over}</g>` };
  },
  validate(model, view) {
    const out = [], I = cIndex(model, view);
    I.ids.forEach(id => {
      const n = I.N.get(id);
      if (isGone(n)) return;
      const st = C_P(n).stoich;
      if (st != null && (typeof st !== 'number' || !Number.isFinite(st) || st <= 0)) {
        out.push({ level: 'error', rule: 'chem-stoich', path: `${I.path.get(id) || 'node'}.props.stoich`, ids: [id], message: `chem-stoich: ${cName(n)} stoich ${jsonText(st)} must be > 0` });
      }
    });
    I.lines.forEach(e => {
      if (isGone(e)) return;
      const y = C_P(e).yield;
      if (y != null && (typeof y !== 'number' || !Number.isFinite(y) || y < 0 || y > 100)) {
        out.push({ level: 'error', rule: 'chem-yield', path: `${I.path.get(e.id) || 'edge'}.props.yield`, ids: [e.id], message: `chem-yield: reaction ${e.id} yield ${jsonText(y)} must be in 0..100` });
      }
    });
    return out;
  },
  rules: SCI_P4_CHEM_RULES,
  word: SCI_P4_wordHook('Molecule'),
  rows: SCI_P4_rowsHook(['formula', 'ring', 'stoich']),
  text: SCI_P4_textHook(),
  describe: (model, viewId) => {
    const V = cView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = cIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a chemical reaction flow of ${cPlural(I.ids.length, 'species/step')} and ${cPlural(I.lines.length, 'reaction')}.`,
      ...I.ids.map(id => `${SCI_P4_word('Molecule', I.N.get(id))} ${cName(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) { return sciM_enter(svg, opts, 420); },
    ambient(svg, _geo, opts) { return SCI_P4_ambientPulse(svg, '.node .n-accent', opts, 2400); },
    interact: sciM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = sciM_clamp01(t), reset = u >= 0.999;
      if (reset) { SCI_P4_resetMotion(svg); return; }
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      svg.querySelectorAll('.node[data-id]').forEach((el, i) => {
        const f = sciM_clamp01((u - (i / Math.max(1, nodes.length)) * 0.45) / 0.4);
        sciM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const f = sciM_clamp01((u - (i / Math.max(1, edges.length)) * 0.45) / 0.4);
        el.classList.toggle('um-trace-hot', u > 0.1 && u < 0.9);
        sciM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
    },
    story: (model, viewId) => SCI_P4_storySteps(model, viewId, 'Reaction pathway', n => `Convert through ${cName(n)}.`),
  },
  edits: SCI_P4_edits('sci.Molecule', 'sci.Reaction', { ring: 'benzene', stoich: 1 }),
});

/* ============================================================================
   8. sci.math-plot — Mathematical Coordinate Plot & Vector Field
   ============================================================================ */
const SCI_P4_PLOT_RULES = {
  'plot-domain': 'domain [min, max] must have finite min < max',
  'plot-coord': 'plot point coordinates (x, y) must be finite numbers',
};

function SCI_P4_evalFn(fn, x, amp = 1, freq = 1, shift = 0) {
  const k = String(fn || 'sin').toLowerCase();
  if (k === 'cos') return amp * Math.cos(freq * x) + shift;
  if (k === 'quad' || k === 'x2') return amp * x * x + shift;
  if (k === 'cubic' || k === 'x3') return amp * x * x * x + shift;
  if (k === 'exp') return amp * Math.exp(Math.max(-3, Math.min(3, freq * x))) + shift;
  if (k === 'gauss' || k === 'gaussian') return amp * Math.exp(-freq * x * x) + shift;
  if (k === 'linear') return amp * x + shift;
  return amp * Math.sin(freq * x) + shift;
}

function SCI_P4_mathPlotLayout(model, view, { pos = {} } = {}) {
  const I = cIndex(model, view);
  const vp = C_P(view);
  const xDom = Array.isArray(vp.xDomain) && vp.xDomain.length === 2 ? vp.xDomain : [-4, 4];
  const yDom = Array.isArray(vp.yDomain) && vp.yDomain.length === 2 ? vp.yDomain : [-2.5, 2.5];
  const xMin = safeNum(xDom[0], -4, -1e4, 1e4), xMax = Math.max(xMin + 1e-3, safeNum(xDom[1], 4, -1e4, 1e4));
  const yMin = safeNum(yDom[0], -2.5, -1e4, 1e4), yMax = Math.max(yMin + 1e-3, safeNum(yDom[1], 2.5, -1e4, 1e4));
  const plotX = 56, plotY = 32, plotW = 360, plotH = 240;
  const mapX = vx => plotX + ((vx - xMin) / Math.max(1e-6, xMax - xMin)) * plotW;
  const mapY = vy => plotY + plotH - ((vy - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

  const nodes = [];
  const curves = [];
  const vectors = [];
  let legendIdx = 0;

  I.ids.forEach((id, i) => {
    const n = I.N.get(id), p = C_P(n);
    if (n.type === 'uml.Comment') return;
    const tone = SCI_P4_tone(p.tone, i);
    const pin0 = C_OBJ(pos) ? safePin(pos[id], -64, 64) : null;
    const pin = !pin0 ? null : Array.isArray(pin0) ? pin0 : [pin0.x, pin0.y];
    if (n.type === 'sci.PlotPoint') {
      const vx = safeNum(p.x, 0, -1e4, 1e4), vy = safeNum(p.y, 0, -1e4, 1e4);
      const d = {
        id, label: cName(n), type: 'sci.PlotPoint', k: 'frontend', shape: 'sci-p4-plot-node',
        isPoint: true, pointKind: p.kind || 'root', tone,
        col: pin ? pin[0] : Math.round(vx), row: pin ? pin[1] : Math.round(vy),
        aria: `${SCI_P4_word('Plot point', n)} ${cName(n)}`,
      };
      const sz = SHAPE['sci-p4-plot-node'].size(d);
      const rawPx = pin ? plotX + pin[0] * 80 : mapX(vx);
      const rawPy = pin ? plotY + pin[1] * 60 : mapY(vy);
      const px = Math.max(plotX - 24, Math.min(plotX + plotW + 24, rawPx));
      const py = Math.max(plotY - 24, Math.min(plotY + plotH + 24, rawPy));
      nodes.push({ ...d, ...sz, x: r2(px - sz.w / 2), y: r2(py - sz.h / 2) });
      return;
    }

    const isVec = n.type === 'sci.VectorField';
    if (isVec) {
      const fKind = String(p.field || 'rotation').toLowerCase();
      for (let gx = 0; gx < 6; gx++) {
        for (let gy = 0; gy < 4; gy++) {
          const xv = xMin + ((gx + 0.5) / 6) * (xMax - xMin);
          const yv = yMin + ((gy + 0.5) / 4) * (yMax - yMin);
          let dx = -yv, dy = xv;
          if (fKind === 'saddle') { dx = xv; dy = -yv; }
          else if (fKind === 'sink') { dx = -xv; dy = -yv; }
          else if (fKind === 'gradient') { dx = 1; dy = Math.cos(xv); }
          const len = Math.hypot(dx, dy) || 1;
          const sx = r2(mapX(xv)), sy = r2(mapY(yv));
          vectors.push({ x1: sx, y1: sy, x2: r2(sx + (dx / len) * 16), y2: r2(sy - (dy / len) * 16), tone });
        }
      }
    } else {
      const samples = [];
      const steps = 48;
      const amp = safeNum(p.amp, 1, -100, 100), freq = safeNum(p.freq, 1, -100, 100), shift = safeNum(p.shift, 0, -1e4, 1e4);
      for (let s = 0; s <= steps; s++) {
        const xv = xMin + (s / steps) * (xMax - xMin);
        const yv = SCI_P4_evalFn(p.fn, xv, amp, freq, shift);
        if (Number.isFinite(yv)) {
          const clampedY = Math.max(yMin, Math.min(yMax, yv));
          samples.push([r2(mapX(xv)), r2(mapY(clampedY)), xv, yv]);
        }
      }
      const pathD = samples.length ? 'M' + samples.map(pt => `${pt[0]} ${pt[1]}`).join('L') : '';
      let shadeD = '';
      if (p.shadeIntegral && samples.length >= 2) {
        const iDom = Array.isArray(p.shadeIntegral) ? p.shadeIntegral : [0, 2];
        const sub = samples.filter(pt => pt[2] >= iDom[0] && pt[2] <= iDom[1]);
        if (sub.length >= 2) {
          const zy = r2(Math.max(plotY, Math.min(plotY + plotH, mapY(0))));
          shadeD = `M${sub[0][0]} ${zy}L` + sub.map(pt => `${pt[0]} ${pt[1]}`).join('L') + `L${sub[sub.length - 1][0]} ${zy}Z`;
        }
      }
      curves.push({ id, pathD, shadeD, tone, label: cName(n) });
    }

    const d = {
      id, label: cName(n), type: n.type || 'sci.FunctionCurve', k: isVec ? 'cloud' : 'backend',
      shape: 'sci-p4-plot-node', isPoint: false, isVector: isVec, tone,
      col: pin ? pin[0] : 4, row: pin ? pin[1] : legendIdx,
      aria: `${SCI_P4_word('Plot point', n)} ${cName(n)}`,
    };
    const sz = SHAPE['sci-p4-plot-node'].size(d);
    const lx = pin ? plotX + pin[0] * 110 : plotX + plotW + 44;
    const ly = pin ? plotY + pin[1] * 50 : plotY + legendIdx * 42;
    legendIdx++;
    nodes.push({ ...d, ...sz, x: r2(lx), y: r2(ly) });
  });
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const a = nodes[i], b = nodes[j];
    if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) { resolveOverlaps(nodes, 10); i = nodes.length; break; }
  }

  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const pts = [[r2(s.x + s.w / 2), r2(s.y + s.h / 2)], [r2(t.x + t.w / 2), r2(t.y + t.h / 2)]];
    const lblText = C_HAS(e.label) ? String(e.label).trim() : undefined;
    return {
      ...e, _id: e.id, s, t, p1: pts[0], p2: pts[1], fs: 'R', ts: 'L', pts,
      label: lblText, lbl: SCI_P4_lblBox(pts, lblText),
      style: 'dashed', end: { from: 'none', to: 'arrow', dashed: true },
      aria: SCI_P4_eAria('Tangent', e, s.label, t.label),
    };
  });

  const rightEdge = Math.max(plotX + plotW + 24, maxOf(nodes.map(n => n.x + n.w + 24), plotX + plotW + 24));
  const botEdge = Math.max(plotY + plotH + 36, maxOf(nodes.map(n => n.y + n.h + 24), plotY + plotH + 36));
  const bounds = { x: 0, y: 0, w: r2(rightEdge), h: r2(botEdge) };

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
      cLegend('f(x) curve', 'analytical curve & integral', '<path d="M2 12Q9 2 14 8T26 4" fill="none" stroke="var(--um-cyan)" stroke-width="1.8"/>'),
      cLegend('Vector field', 'directional slope arrows', '<path d="M4 12L12 4M9 4H12V7M16 12L24 4M21 4H24V7" fill="none" stroke="var(--um-violet)" stroke-width="1.3"/>'),
    ],
    mathPlot: {
      plotX, plotY, plotW, plotH, xMin, xMax, yMin, yMax,
      ox: r2(Math.max(plotX, Math.min(plotX + plotW, mapX(0)))),
      oy: r2(Math.max(plotY, Math.min(plotY + plotH, mapY(0)))),
      curves, vectors,
    },
  }, cGrid(model, view));
}

registerDiagramType('sci.math-plot', {
  title: 'mathematical plot & vector field',
  pack: 'sci',
  untyped: 'Plot point',
  untypedLine: 'Tangent',
  elements: [
    { type: 'sci.FunctionCurve', label: 'Function f(x)' },
    { type: 'sci.PlotPoint', label: 'Root / Extremum' },
    { type: 'sci.VectorField', label: 'Vector field' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'sci.Tangent', label: 'Tangent / Secant' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'sci.FunctionCurve': [{ key: 'fn', label: 'Function (sin/cos/quad/gauss)', kind: 'text' }, { key: 'amp', label: 'Amplitude', kind: 'number' }, { key: 'freq', label: 'Frequency', kind: 'number' }],
    'sci.PlotPoint': [{ key: 'x', label: 'X', kind: 'number' }, { key: 'y', label: 'Y', kind: 'number' }, { key: 'kind', label: 'Kind', kind: 'text' }],
    'sci.VectorField': [{ key: 'field', label: 'Field (rotation/saddle/sink)', kind: 'text' }],
  },
  layout: { run: SCI_P4_mathPlotLayout, rank: false, pins: false }, // pins: false: a point is drawn at its x and y; a pin drew it off its values (a drag is put back)
  draw(g) {
    const mp = g && g.mathPlot;
    if (!mp) return { under: '', over: '' };
    const { plotX, plotY, plotW, plotH, xMin, xMax, yMin, yMax, ox, oy, curves, vectors } = mp;
    const gridLines = [0.25, 0.5, 0.75].map(f =>
      `<line x1="${r2(plotX + f * plotW)}" y1="${plotY}" x2="${r2(plotX + f * plotW)}" y2="${r2(plotY + plotH)}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="3 3"/>`
      + `<line x1="${plotX}" y1="${r2(plotY + f * plotH)}" x2="${r2(plotX + plotW)}" y2="${r2(plotY + f * plotH)}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="3 3"/>`
    ).join('');
    const xTicks = [0, 0.25, 0.5, 0.75, 1].map(f => {
      const tx = r2(plotX + f * plotW), v = r2(xMin + f * (xMax - xMin));
      return `<line x1="${tx}" y1="${r2(oy - 3)}" x2="${tx}" y2="${r2(oy + 3)}" stroke="var(--um-border-2)" stroke-width="1"/>`
        + `<text x="${tx}" y="${r2(plotY + plotH + 14)}" text-anchor="middle" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${v}</text>`;
    }).join('');
    const yTicks = [0, 0.5, 1].map(f => {
      const ty = r2(plotY + (1 - f) * plotH), v = r2(yMin + f * (yMax - yMin));
      return `<line x1="${r2(ox - 3)}" y1="${ty}" x2="${r2(ox + 3)}" y2="${ty}" stroke="var(--um-border-2)" stroke-width="1"/>`
        + `<text x="${r2(plotX - 8)}" y="${r2(ty + 3)}" text-anchor="end" fill="var(--um-muted)" style="font:500 9px var(--um-mono, monospace)">${v}</text>`;
    }).join('');
    const axes = `<rect x="${plotX}" y="${plotY}" width="${plotW}" height="${plotH}" rx="4" fill="var(--um-panel)" stroke="var(--um-border)"/>`
      + gridLines
      + `<line x1="${plotX}" y1="${oy}" x2="${r2(plotX + plotW)}" y2="${oy}" stroke="var(--um-border-2)" stroke-width="1.3"/>`
      + `<line x1="${ox}" y1="${plotY}" x2="${ox}" y2="${r2(plotY + plotH)}" stroke="var(--um-border-2)" stroke-width="1.3"/>`
      + xTicks + yTicks;
    const vecSvg = vectors.map(v => {
      const dx = v.x2 - v.x1, dy = v.y2 - v.y1, l = Math.hypot(dx, dy) || 1;
      const ux = dx / l, uy = dy / l;
      const hx = r2(v.x2 - ux * 4.5 - uy * 2.5), hy = r2(v.y2 - uy * 4.5 + ux * 2.5);
      const kx = r2(v.x2 - ux * 4.5 + uy * 2.5), ky = r2(v.y2 - uy * 4.5 - ux * 2.5);
      return `<path d="M${v.x1} ${v.y1}L${v.x2} ${v.y2}M${hx} ${hy}L${v.x2} ${v.y2}L${kx} ${ky}" fill="none" stroke="${v.tone}" stroke-width="1.2" opacity="0.6"/>`;
    }).join('');
    const curveSvg = curves.map(c =>
      (c.shadeD ? `<path class="sci-p4-integral" d="${c.shadeD}" fill="color-mix(in srgb, ${c.tone} 18%, transparent)" stroke="none"/>` : '')
      + (c.pathD ? `<path class="sci-p4-curve" d="${c.pathD}" fill="none" stroke="${c.tone}" stroke-width="2.2" stroke-linecap="round"/>` : '')
    ).join('');
    return { under: `<g class="sci-p4-plot">${axes}${vecSvg}${curveSvg}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = cIndex(model, view);
    const V = cView(model, view);
    const vp = C_P(V);
    if (vp.xDomain != null && (!Array.isArray(vp.xDomain) || vp.xDomain.length !== 2 || typeof vp.xDomain[0] !== 'number' || typeof vp.xDomain[1] !== 'number' || !Number.isFinite(vp.xDomain[0]) || !Number.isFinite(vp.xDomain[1]) || vp.xDomain[0] >= vp.xDomain[1])) {
      out.push({ level: 'error', rule: 'plot-domain', path: 'view.props.xDomain', ids: [], message: `plot-domain: xDomain ${jsonText(vp.xDomain)} must be [min, max] with min < max` });
    }
    if (vp.yDomain != null && (!Array.isArray(vp.yDomain) || vp.yDomain.length !== 2 || typeof vp.yDomain[0] !== 'number' || typeof vp.yDomain[1] !== 'number' || !Number.isFinite(vp.yDomain[0]) || !Number.isFinite(vp.yDomain[1]) || vp.yDomain[0] >= vp.yDomain[1])) {
      out.push({ level: 'error', rule: 'plot-domain', path: 'view.props.yDomain', ids: [], message: `plot-domain: yDomain ${jsonText(vp.yDomain)} must be [min, max] with min < max` });
    }
    I.ids.forEach(id => {
      const n = I.N.get(id);
      if (isGone(n)) return;
      if (n.type === 'sci.PlotPoint') {
        const p = C_P(n), at = I.path.get(id) || 'node';
        if ((p.x != null && (typeof p.x !== 'number' || !Number.isFinite(p.x))) || (p.y != null && (typeof p.y !== 'number' || !Number.isFinite(p.y)))) {
          out.push({ level: 'error', rule: 'plot-coord', path: `${at}.props`, ids: [id], message: `plot-coord: ${cName(n)} coordinates must be finite numbers` });
        }
      }
    });
    return out;
  },
  rules: SCI_P4_PLOT_RULES,
  word: SCI_P4_wordHook('Plot point'),
  rows: SCI_P4_rowsHook(['fn', 'x', 'y', 'field']),
  text: SCI_P4_textHook(),
  describe: (model, viewId) => {
    const V = cView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = cIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a mathematical plot with ${cPlural(I.ids.length, 'series/point')}.`,
      ...I.ids.map(id => `${SCI_P4_word('Plot point', I.N.get(id))} ${cName(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'data-morph',
    enter(svg, _geo, opts) { return sciM_enter(svg, opts, 420); },
    ambient(svg, _geo, opts) { return SCI_P4_ambientPulse(svg, '.node .n-accent', opts, 2600); },
    interact: sciM_focusInteract,
    scrub(svg, _geo, t) {
      if (!svg) return;
      const u = sciM_clamp01(t), reset = u >= 0.999;
      svg.querySelectorAll('.sci-p4-curve').forEach(p => {
        if (reset) { sciM_sty(p, 'strokeDasharray', ''); sciM_sty(p, 'strokeDashoffset', ''); sciM_sty(p, 'opacity', ''); return; }
        if (typeof /** @type {any} */ (p).getTotalLength === 'function') {
          const len = /** @type {any} */ (p).getTotalLength() || 100;
          sciM_sty(p, 'strokeDasharray', String(r2(len)));
          sciM_sty(p, 'strokeDashoffset', String(r2(len * (1 - u))));
        }
      });
      svg.querySelectorAll('.sci-p4-integral').forEach(p => sciM_sty(p, 'opacity', reset ? '' : String(r2(sciM_clamp01((u - 0.25) / 0.65)))));
      svg.querySelectorAll('.node[data-id]').forEach((el, i, arr) => {
        if (reset) { sciM_sty(el, 'opacity', '1'); return; }
        const f = sciM_clamp01((u - (i / Math.max(1, arr.length)) * 0.45) / 0.4);
        sciM_sty(el, 'opacity', String(r2(0.2 + 0.8 * f)));
      });
    },
    story: (model, viewId) => SCI_P4_storySteps(model, viewId, 'Curve & points', n => `Examine ${cName(n)} on the coordinate plane.`),
  },
  edits: SCI_P4_edits('sci.PlotPoint', 'sci.Tangent', { x: 1, y: 1 }),
});

/* ============================================================================
   9. sci.genogram — Family / Clinical Genogram
   ============================================================================ */
const SCI_P4_GENO_RULES = {
  'geno-sex': 'person sex must be M, F, U, or P',
  'geno-age': 'age must be a non-negative finite number',
};

function SCI_P4_genoLayout(model, view, { pos = {} } = {}) {
  const I = cIndex(model, view);
  const down = view.direction === 'down';
  const people = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const unions = I.lines.filter(e => e.type === 'sci.Union' && I.on.has(e.from) && I.on.has(e.to));
  const pcLines = I.lines.filter(e => e.type === 'sci.ParentChild' && I.on.has(e.from) && I.on.has(e.to));

  // Infer generation index deterministically
  const gen = new Map();
  people.forEach(n => {
    const g = C_P(n).generation;
    if (typeof g === 'number' && Number.isFinite(g)) gen.set(n.id, Math.round(g));
  });
  for (let pass = 0; pass < people.length + 2; pass++) {
    let changed = false;
    pcLines.forEach(e => {
      const gf = gen.has(e.from) ? gen.get(e.from) : 0;
      if (!gen.has(e.from)) { gen.set(e.from, gf); changed = true; }
      const target = gf + 1;
      if (!gen.has(e.to) || gen.get(e.to) < target) { gen.set(e.to, target); changed = true; }
    });
    unions.forEach(e => {
      const ga = gen.get(e.from), gb = gen.get(e.to);
      if (ga != null && gb == null) { gen.set(e.to, ga); changed = true; }
      else if (gb != null && ga == null) { gen.set(e.from, gb); changed = true; }
    });
    if (!changed) break;
  }
  people.forEach(n => { if (!gen.has(n.id)) gen.set(n.id, 0); });

  // Group by generation and keep union partners adjacent
  const byGen = new Map();
  people.forEach(n => {
    const g = gen.get(n.id) || 0;
    if (!byGen.has(g)) byGen.set(g, []);
    byGen.get(g).push(n);
  });
  const partnerOf = new Map();
  unions.forEach(u => { partnerOf.set(u.from, u.to); partnerOf.set(u.to, u.from); });

  const gensSorted = [...byGen.keys()].sort((a, b) => a - b);
  const nodes = [];
  const colStep = 132, rowStep = 122, baseX = 48, baseY = 44;

  gensSorted.forEach((gIdx, rIdx) => {
    const row = byGen.get(gIdx);
    const ordered = [];
    const placed = new Set();
    row.forEach(n => {
      if (placed.has(n.id)) return;
      ordered.push(n);
      placed.add(n.id);
      const pid = partnerOf.get(n.id);
      if (pid) {
        const pn = row.find(x => x.id === pid);
        if (pn && !placed.has(pn.id)) { ordered.push(pn); placed.add(pn.id); }
      }
    });
    ordered.forEach((n, cIdx) => {
      const p = C_P(n);
      const sex = n.type === 'sci.Pregnancy' ? 'P' : String(p.sex || 'U').toUpperCase();
      const aff = Array.isArray(p.affected) ? p.affected.length : C_NUM(p.affected, 0);
      const pin = C_OBJ(pos) && Array.isArray(pos[n.id]) ? pos[n.id] : null;
      const dim = {
        id: n.id,
        label: cName(n),
        type: n.type || 'sci.Person',
        k: sex === 'F' ? 'database' : sex === 'P' ? 'queue' : 'frontend',
        shape: 'sci-p4-geno',
        sex,
        age: p.age,
        deceased: p.deceased === true,
        proband: p.proband === true,
        affectedCount: aff,
        condition: p.condition,
        generation: gIdx,
        tone: SCI_P4_tone(p.tone, gIdx),
        aria: `${SCI_P4_word('Person', n)} ${cName(n)}`,
      };
      const sz = SHAPE['sci-p4-geno'].size(dim);
      const col = pin ? pin[0] : cIdx;
      const rw = pin ? pin[1] : rIdx;
      const x = down ? baseX + rw * colStep : baseX + col * colStep;
      const y = down ? baseY + col * rowStep : baseY + rw * rowStep;
      nodes.push({ ...dim, ...sz, x: r2(x), y: r2(y), col, row: rw });
    });
  });

  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });

  const unionByParent = new Map();
  unions.forEach(u => {
    const a = byId[u.from], b = byId[u.to];
    if (a && b) {
      const mx = r2((a.x + a.w / 2 + b.x + b.w / 2) / 2);
      const my = r2(a.y + 20);
      const info = { mx, my, status: C_P(u).status || 'married', a, b };
      unionByParent.set(u.from, info);
      unionByParent.set(u.to, info);
    }
  });

  const divorceMarks = [];
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to], ep = C_P(e);
    if (e.type === 'sci.Union') {
      const left = s.x <= t.x ? s : t;
      const right = s.x <= t.x ? t : s;
      const sy = r2(left.y + 20);
      const pts = [[r2(left.x + left.w / 2 + 20), sy], [r2(right.x + right.w / 2 - 20), sy]];
      const st = String(ep.status || 'married').toLowerCase();
      if (st === 'divorced' || st === 'separated') {
        divorceMarks.push({ cx: r2((pts[0][0] + pts[1][0]) / 2), cy: sy, dbl: st === 'divorced' });
      }
      const lblText = C_HAS(e.label) ? String(e.label).trim() : (ep.year ? String(ep.year) : undefined);
      return {
        ...e, _id: e.id, s, t, p1: pts[0], p2: pts[1], fs: 'R', ts: 'L', pts, fixed: true,
        label: lblText, lbl: SCI_P4_lblBox(pts, lblText),
        style: st === 'cohabiting' ? 'dashed' : undefined,
        end: { from: 'none', to: 'none', dashed: st === 'cohabiting' },
        aria: SCI_P4_eAria('Union', e, s.label, t.label),
      };
    }
    const uInfo = unionByParent.get(e.from);
    const startX = uInfo ? uInfo.mx : r2(s.x + s.w / 2);
    const startY = uInfo ? uInfo.my : r2(s.y + 40);
    const endX = r2(t.x + t.w / 2);
    const endY = r2(t.y);
    const midY = r2(startY + (endY - startY) * 0.55);
    const pts = [[startX, startY], [startX, midY], [endX, midY], [endX, endY]];
    const lblText = C_HAS(e.label) ? String(e.label).trim() : undefined;
    return {
      ...e, _id: e.id, s, t, p1: pts[0], p2: pts[pts.length - 1], fs: 'B', ts: 'T', pts, fixed: true,
      label: lblText, lbl: SCI_P4_lblBox(pts, lblText),
      style: ep.adopted ? 'dashed' : undefined,
      end: { from: 'none', to: 'none', dashed: ep.adopted === true },
      aria: SCI_P4_eAria('Parent child', e, s.label, t.label),
    };
  });

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  const bounds = nodes.length ? { x: r2(x0 - 32), y: r2(y0 - 24), w: r2(x1 - x0 + 64), h: r2(y1 - y0 + 56) } : { x: 0, y: 0, w: 360, h: 240 };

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
      cLegend('Male / Female', 'square / circle + quadrants', '<rect x="3" y="3" width="10" height="10" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><circle cx="21" cy="8" r="5" fill="var(--um-violet-f)" stroke="var(--um-violet)"/>'),
      cLegend('Union / Divorce', 'marriage bar & divorce slashes', '<path d="M2 8H26M12 4L10 12M16 4L14 12" stroke="var(--um-muted)" stroke-width="1.4"/>'),
    ],
    genoMarks: divorceMarks,
  }, cGrid(model, view));
}

registerDiagramType('sci.genogram', {
  title: 'clinical family genogram',
  pack: 'sci',
  untyped: 'Person',
  untypedLine: 'Parent child',
  elements: [
    { type: 'sci.Person', label: 'Person' },
    { type: 'sci.Pregnancy', label: 'Pregnancy' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'sci.Union', label: 'Marriage / Partnership' },
    { type: 'sci.ParentChild', label: 'Parent-child' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'sci.Person': [
      { key: 'sex', label: 'Sex (M/F/U)', kind: 'text' },
      { key: 'age', label: 'Age', kind: 'number' },
      { key: 'deceased', label: 'Deceased', kind: 'boolean' },
      { key: 'proband', label: 'Proband', kind: 'boolean' },
      { key: 'condition', label: 'Condition', kind: 'text' },
    ],
    'sci.Union': [{ key: 'status', label: 'Status (married/divorced)', kind: 'text' }],
  },
  layout: { run: SCI_P4_genoLayout, rank: false },
  draw(g) {
    const marks = (g && g.genoMarks) || [];
    if (!marks.length) return { under: '', over: '' };
    const over = marks.map(m =>
      `<line x1="${r2(m.cx - 4)}" y1="${r2(m.cy + 6)}" x2="${r2(m.cx + 1)}" y2="${r2(m.cy - 6)}" stroke="var(--um-rose)" stroke-width="1.8" stroke-linecap="round"/>`
      + (m.dbl ? `<line x1="${r2(m.cx + 1)}" y1="${r2(m.cy + 6)}" x2="${r2(m.cx + 6)}" y2="${r2(m.cy - 6)}" stroke="var(--um-rose)" stroke-width="1.8" stroke-linecap="round"/>` : '')
    ).join('');
    return { under: '', over: `<g class="sci-p4-geno-marks">${over}</g>` };
  },
  validate(model, view) {
    const out = [], I = cIndex(model, view);
    I.ids.forEach(id => {
      const n = I.N.get(id);
      if (isGone(n)) return;
      const p = C_P(n), at = I.path.get(id) || 'node';
      if (p.sex != null && !['M', 'F', 'U', 'P'].includes(String(p.sex).toUpperCase())) {
        out.push({ level: 'error', rule: 'geno-sex', path: `${at}.props.sex`, ids: [id], message: `geno-sex: ${cName(n)} sex ${jsonText(p.sex)} must be M, F, U, or P` });
      }
      if (p.age != null && (typeof p.age !== 'number' || !Number.isFinite(p.age) || p.age < 0)) {
        out.push({ level: 'error', rule: 'geno-age', path: `${at}.props.age`, ids: [id], message: `geno-age: ${cName(n)} age ${jsonText(p.age)} must be >= 0` });
      }
    });
    return out;
  },
  rules: SCI_P4_GENO_RULES,
  word: SCI_P4_wordHook('Person'),
  rows: SCI_P4_rowsHook(['sex', 'age', 'condition', 'generation']),
  text: SCI_P4_textHook(),
  describe: (model, viewId) => {
    const V = cView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = cIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a clinical genogram of ${cPlural(I.ids.length, 'individual')} and ${cPlural(I.lines.length, 'family link')}.`,
      ...I.ids.map(id => `${SCI_P4_word('Person', I.N.get(id))} ${cName(I.N.get(id))}.`)].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return sciM_enter(svg, opts, 420); },
    ambient(svg, _geo, opts) { return SCI_P4_ambientPulse(svg, '.node .n-accent', opts, 2600); },
    interact: sciM_focusInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = sciM_clamp01(t), reset = u >= 0.999;
      if (reset) { SCI_P4_resetMotion(svg); return; }
      const nodes = (geo && geo.nodes) || [];
      const maxG = Math.max(1, maxOf(nodes.map(n => n.generation || 0), 1));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const gFrac = n ? (n.generation || 0) / maxG : 0;
        const f = sciM_clamp01((u - gFrac * 0.55) / 0.35);
        sciM_sty(el, 'opacity', String(r2(0.18 + 0.82 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i, arr) => {
        const f = sciM_clamp01((u - (i / Math.max(1, arr.length)) * 0.45) / 0.4);
        sciM_sty(el, 'opacity', String(r2(0.18 + 0.82 * f)));
      });
    },
    story: (model, viewId) => SCI_P4_storySteps(model, viewId, 'Pedigree lineage', n => `Follow generation lineage through ${cName(n)}.`),
  },
  edits: SCI_P4_edits('sci.Person', 'sci.ParentChild', { sex: 'F', generation: 1 }),
});

export { SCI_SBGN, SCI_AXONOMETRIC, SCI_EXPLODED };
