import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { ENDS } from '../typed/draw.js';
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

/* ---- Sci Shapes ---- */
const SCI_SHAPES = {
  'sci-sbgn': {
    size: n => {
      if (n.kindGlyph === 'process') return { w: 28, h: 28 };
      if (n.kindGlyph === 'chemical') return { w: 54, h: 54 };
      return { w: Math.max(112, Math.min(210, Math.ceil(textW(n.label, 11.5) + 26))), h: 42 };
    },
    out: (n, d = 0) => boxOut(n.kindGlyph === 'chemical' ? n.w / 2 : n.kindGlyph === 'process' ? 2 : 10)(n, d),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2), cy = r2(n.y + n.h / 2);
      if (n.kindGlyph === 'chemical') {
        const rad = r2(Math.min(n.w, n.h) / 2);
        return `<g class="node sci-sbgn" data-id="${esc(n.id)}" data-shape="sci-sbgn" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${cx}" cy="${cy}" r="${rad}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${rad}" class="n-body" fill="${bg}" stroke="${tone}"/>`
          + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 10.5, n.w - 10))}</text></g>`;
      }
      if (n.kindGlyph === 'process') {
        return `<g class="node sci-sbgn" data-id="${esc(n.id)}" data-shape="sci-sbgn" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="2" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="2" class="n-body" fill="var(--um-panel)" stroke="${tone}"/></g>`;
      }
      const rx = n.kindGlyph === 'phenotype' ? 4 : 10;
      return `<g class="node sci-sbgn" data-id="${esc(n.id)}" data-shape="sci-sbgn" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + `<text x="${cx}" y="${r2(cy + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 16))}</text></g>`;
    },
  },
  'sci-iso': {
    size: n => ({ w: Math.max(120, n.w || 140), h: Math.max(46, n.h || 56) }),
    out: boxOut(6),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const topFill = `color-mix(in srgb, ${tone} 16%, var(--um-panel))`;
      const sideFill = `color-mix(in srgb, ${tone} 26%, var(--um-panel))`;
      const { x, y, w, h } = n;
      const d = 14;
      const topPts = `${r2(x + w / 2)},${y} ${x + w},${r2(y + (h - d) / 2)} ${r2(x + w / 2)},${r2(y + h - d)} ${x},${r2(y + (h - d) / 2)}`;
      const leftPts = `${x},${r2(y + (h - d) / 2)} ${r2(x + w / 2)},${r2(y + h - d)} ${r2(x + w / 2)},${y + h} ${x},${r2(y + (h - d) / 2 + d)}`;
      const rightPts = `${r2(x + w / 2)},${r2(y + h - d)} ${x + w},${r2(y + (h - d) / 2)} ${x + w},${r2(y + (h - d) / 2 + d)} ${r2(x + w / 2)},${y + h}`;
      return `<g class="node sci-iso" data-id="${esc(n.id)}" data-shape="sci-iso" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<polygon points="${topPts}" class="n-body" fill="${topFill}" stroke="${tone}"/>`
        + `<polygon points="${leftPts}" fill="${sideFill}" stroke="${tone}"/>`
        + `<polygon points="${rightPts}" fill="${topFill}" stroke="${tone}"/>`
        + `<text x="${r2(x + w / 2)}" y="${r2(y + (h - d) / 2 + 4)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, w - 28))}</text></g>`;
    },
  },
  'sci-part': {
    size: n => ({ w: Math.max(116, Math.min(200, Math.ceil(textW(n.label, 11.5) + 36))), h: 42 }),
    out: boxOut(6),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const callout = n.index != null
        ? `<circle cx="${r2(n.x + 16)}" cy="${r2(n.y + n.h / 2)}" r="9" fill="${tone}"/><text x="${r2(n.x + 16)}" y="${r2(n.y + n.h / 2 + 3.5)}" text-anchor="middle" fill="var(--um-panel)" style="font:700 10px var(--um-mono, monospace)">${n.index}</text>`
        : '';
      return `<g class="node sci-part" data-id="${esc(n.id)}" data-shape="sci-part" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="6" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="6" class="n-body" fill="${bg}" stroke="${tone}"/>${callout}`
        + `<text x="${r2(n.x + (n.index != null ? 32 : 12))}" y="${r2(n.y + n.h / 2 + 4)}" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 40))}</text></g>`;
    },
  },
};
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
  return [...comps].filter(c => kids.get(c).length > 0).map(c => ({
    id: c, label: cName(I.N.get(c)), title: cName(I.N.get(c)),
    nodeIds: kids.get(c).filter(k => !comps.has(k) || kids.get(k).length === 0),
  }));
}

function sbgnLayout({ model, view, pos, memo }) {
  const I = cIndex(model, view);
  const boxes = sbgnBoxes(model, view);
  const boxIds = new Set(boxes.map(b => b.id));
  const P = id => (C_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids.filter(id => !boxIds.has(id)).map(id => {
    const n = I.N.get(id);
    const [kindGlyph, tone] = SBGN_GLYPH[n.type] || ['macromolecule', 'var(--um-cyan)'];
    const d = {
      id,
      label: cName(n),
      type: n.type || 'sci.Macromolecule',
      kind: 'file',
      shape: 'sci-sbgn',
      kindGlyph,
      tone,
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
    const px = down ? cx + isoX(ix, iy) : cx + iz * 110 + isoX(ix, iy) * 0.5;
    const py = down ? baseY + isoY(ix, iy, iz) : 200 + isoY(ix, iy, 0);
    const w = C_NUM(p.width, 150), h = C_NUM(p.height, 64);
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
  const bounds = nodes.length ? { x: r2(x0 - 32), y: r2(y0 - 32), w: r2(x1 - x0 + 64), h: r2(y1 - y0 + 64) } : { x: 0, y: 0, w: 360, h: 280 };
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
  }, cGrid(model, view));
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
  const nodes = parts.map((n, i) => {
    const p = C_P(n), pin = Array.isArray(pos[n.id]) ? pos[n.id] : null;
    const off = pin ? pin[0] : C_NUM(p.offset, i);
    const d = {
      id: n.id,
      label: cName(n),
      index: i + 1,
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
      end: { from: 'none', to: e.type === 'sci.ExplodeAxis' ? 'none' : 'arrow', dashed: true },
      aria: cEAria(e, s.label, t.label),
    };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  const bounds = nodes.length ? { x: r2(x0 - 28), y: r2(y0 - 28), w: r2(x1 - x0 + 56), h: r2(y1 - y0 + 56) } : { x: 0, y: 0, w: 360, h: 240 };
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
      cLegend('Explode axis', 'alignment centerline', '<path d="M2 8H26" stroke="var(--um-violet)" stroke-dasharray="4 3" stroke-width="1.5"/>'),
    ],
  }, cGrid(model, view));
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
  edits: makeSciEdits('sci.Part', 'sci.ExplodeAxis'),
});

export { SCI_SBGN, SCI_AXONOMETRIC, SCI_EXPLODED };
