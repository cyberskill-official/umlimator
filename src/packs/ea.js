import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { brLines } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Enterprise Architecture Pack (umlimator/ea) ----------
   Registers 6 EA diagram types:
   - ea.archimate      ArchiMate 3.2 layered architecture & relationships
   - ea.capability-map TOGAF Business Capability Heatmap
   - ea.it-state       IT Current-State Landscape (TIME lifecycle)
   - ea.arch-delta     Before/After Modernization Delta
   - ea.control-stack  Governance / Security Control Layer Stack
   - ea.rbac-matrix    Security / Data-Plane RBAC Access Matrix
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

const EA_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const EA_ARR = x => (Array.isArray(x) ? x : []);
const EA_HAS = x => x != null && String(x).trim() !== '';
const EA_P = x => (EA_OBJ(x && x.props) ? x.props : {});
const eaPlural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
const eaIdx = model => {
  const at = new Map(), edges = [];
  EA_ARR(model && model.nodes).forEach(n => { if (EA_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  EA_ARR(model && model.edges).forEach(e => { if (EA_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const eaEdgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const eaWord = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const eaLineWord = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const eaWordHook = untyped => (model, id) => {
  const n = eaIdx(model).at.get(id);
  return n ? eaWord(untyped, n) : null;
};
const eaRowsHook = keys => (model, _view, id) => {
  const n = eaIdx(model).at.get(id);
  if (!n) return null;
  const p = EA_P(n);
  const rows = keys.filter(k => EA_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return rows.length ? rows : null;
};
const eaTextHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...eaIdx(model).edges];
  const e = edges.find(x => EA_OBJ(x) && (x.id === id || x._id === id));
  return e && EA_HAS(e.label) ? String(e.label) : null;
};
const eaFreeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'el').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'el';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const eaGridVal = (model, view) => {
  const g = view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return g;
};
const eaSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function eaSnapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: eaSnap(n.x, g), y: eaSnap(n.y, g), w: Math.max(g, eaSnap(n.w, g)), h: Math.max(g, eaSnap(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = EA_ARR(geo.families).map(f => ({ ...f, x: eaSnap(f.x, g), y: eaSnap(f.y, g), w: Math.max(g, eaSnap(f.w, g)), h: Math.max(g, eaSnap(f.h, g)) }));
  const edges = EA_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [eaSnap(x, g), eaSnap(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: eaSnap(e.lbl.x, g), y: eaSnap(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: eaSnap(geo.bounds.x, g), y: eaSnap(geo.bounds.y, g), w: Math.max(g, eaSnap(geo.bounds.w, g)), h: Math.max(g, eaSnap(geo.bounds.h, g)) };
  return { ...geo, nodes, byId, families, edges, bounds };
}
const eaLegItem = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const eaWrap = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

/* ---- Shared EA Card Shape ---- */
const EA_CARD = { px: 12, lh: 15, sub: 10, slh: 13, padX: 12, padY: 9, minW: 132, maxW: 250 };
function eaCardParts(n) {
  const max = EA_CARD.maxW - 2 * EA_CARD.padX;
  const ls = eaWrap(elName(n), EA_CARD.px, max, 2);
  const tag = EA_HAS(n.tag) ? fit(String(n.tag), EA_CARD.sub, max) : '';
  const sub = EA_HAS(n.sub) ? fit(String(n.sub), EA_CARD.sub, max) : '';
  const badge = EA_HAS(n.badge) ? String(n.badge) : '';
  const bw = badge ? Math.ceil(textW(badge, 9) + 12) : 0;
  const tw = Math.max(widest(ls, l => textW(l, EA_CARD.px)), tag ? textW(tag, EA_CARD.sub) + (bw ? bw + 6 : 0) : bw, sub ? textW(sub, EA_CARD.sub) : 0);
  const w = Math.ceil(Math.min(EA_CARD.maxW, Math.max(EA_CARD.minW, tw + 2 * EA_CARD.padX)));
  const h = Math.ceil(2 * EA_CARD.padY + (tag || badge ? EA_CARD.slh + 2 : 0) + ls.length * EA_CARD.lh + (sub ? EA_CARD.slh + 2 : 0));
  return { ls, tag, sub, badge, bw, w, h };
}
SHAPE['ea-card'] = {
  size: n => { const p = eaCardParts(n); return { w: p.w, h: p.h }; },
  out: boxOut(7),
  face: n => [n.y, n.y + n.h],
  inset: (n, s, t) => SHAPE.box.inset(n, s, t),
  draw(n) {
    const P = eaCardParts(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-border-2)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const dash = n.dashed ? ' stroke-dasharray="5 3"' : '';
    const out = SHAPE['ea-card'].out(n);
    const max = w - 2 * EA_CARD.padX;
    let ty = y + EA_CARD.padY;
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${dash}/>`,
      `<rect x="${r2(x)}" y="${r2(y + 4)}" width="3.5" height="${r2(Math.max(8, h - 8))}" rx="1.75" fill="${accent}"/>`,
    ];
    if (P.tag || P.badge) {
      if (P.tag) parts.push(`<text x="${r2(x + EA_CARD.padX)}" y="${r2(ty + 9.5)}" class="c-st" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(fit(P.tag, 9.5, max - (P.bw ? P.bw + 6 : 0)))}</text>`);
      if (P.badge) {
        const bx = x + w - EA_CARD.padX - P.bw;
        parts.push(`<rect x="${r2(bx)}" y="${r2(ty - 1)}" width="${P.bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${accent}" stroke-width="1"/>`);
        parts.push(`<text x="${r2(bx + P.bw / 2)}" y="${r2(ty + 8.5)}" text-anchor="middle" class="badge-tx" fill="${accent}" style="font:700 8.5px var(--um-mono, monospace)">${esc(P.badge)}</text>`);
      }
      ty += EA_CARD.slh + 2;
    }
    P.ls.forEach((l, i) => {
      parts.push(`<text x="${r2(x + EA_CARD.padX)}" y="${r2(ty + 11.5)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${EA_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, EA_CARD.px, max))}</text>`);
      ty += EA_CARD.lh;
    });
    if (P.sub) parts.push(`<text x="${r2(x + EA_CARD.padX)}" y="${r2(ty + 10.5)}" class="c-sub" fill="var(--um-muted)" style="font:400 ${EA_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, EA_CARD.sub, max))}</text>`);
    return `<g class="node ea-card" data-id="${esc(n.id)}" data-shape="ea-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['ea-card'].ports = (n, side, k = 1) => portsOn(SHAPE['ea-card'], n, side, k);

SHAPE['ea-group'] = {
  titleLh: 16,
  frame: f => `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="8" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.35' : '0'}" stroke="${f.strokeVar || 'var(--um-border-2)'}" stroke-dasharray="${f.dashed ? '6 4' : 'none'}"/>`
    + brLines(labelOr(f.title, elName(f))).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11.5, Math.max(24, f.w - 24)))}</text>`).join(''),
};

/* ---- Shared container & edit helpers ---- */
function eaBuildBoxes(model, view, boxTypes, boxShape = 'ea-group', extraProps = () => ({})) {
  const I = eaIdx(model), shown = [...new Set(EA_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), boxes = [], open = new Set();
  const children = new Map();
  shown.forEach(id => {
    const n = I.at.get(id), p = n && n.parent;
    if (p != null && p !== id && shownSet.has(p)) {
      let arr = children.get(p);
      if (!arr) children.set(p, arr = []);
      arr.push(id);
    }
  });
  shown.forEach(id => {
    const n = I.at.get(id);
    if (!n || !boxTypes.has(n.type)) return;
    const kids = children.get(id) || [];
    if (!kids.length) return;
    open.add(id);
    const p = n.parent != null && shownSet.has(n.parent) && boxTypes.has(I.at.get(n.parent)?.type) ? n.parent : undefined;
    boxes.push({
      id,
      label: elName(n),
      title: `${elName(n)} [${kindWord(n.type)}]`,
      nodeIds: kids.filter(k => !boxTypes.has(I.at.get(k)?.type) || !(children.get(k) || []).length),
      ...(p ? { parent: p } : {}),
      shape: boxShape,
      aria: `${kindWord(n.type)} ${elName(n)}`,
      ...extraProps(n),
    });
  });
  return { I, shown, boxes, open };
}

function eaDefaultEdits(defaultNodeType, defaultLineType, allowedNodes, allowedLines) {
  return {
    add(model, _view, entry, label, at) {
      const type = entry && entry.type ? entry.type : defaultNodeType;
      const id = eaFreeId(model, type.split('.').pop());
      const sel = EA_ARR(at && at.sel).find(Boolean);
      const I = eaIdx(model);
      const parent = sel && I.at.has(sel) && (!allowedNodes || allowedNodes.has(I.at.get(sel).type)) ? sel : undefined;
      return [{ op: 'add', element: { id, type, ...(EA_HAS(label) ? { label } : { label: kindWord(type) }), ...(EA_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: _view.id }];
    },
    connect(model, _view, from, to, _at, line) {
      if (from === to) return null;
      const I = eaIdx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must be elements of the model' };
      if (allowedLines && line && line.type && !allowedLines.has(line.type)) return { error: `${line.type} is not valid in this diagram` };
      const type = (line && line.type) || defaultLineType;
      const id = eaFreeId(model, `${from}-${to}`);
      return [{ op: 'add', element: { id, type, from, to, ...(line && line.label ? { label: line.label } : {}) } }];
    },
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
  };
}

function eaBoundsOf(nodes, families = [], pad = 24) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  families.forEach(f => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x + f.w); y1 = Math.max(y1, f.y + f.h); });
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 320, h: 180 };
  return { x: r2(x0 - pad), y: r2(y0 - pad), w: r2(x1 - x0 + 2 * pad), h: r2(y1 - y0 + 2 * pad) };
}

/* ============================================================================
   1. ea.archimate — ArchiMate 3.2 Layered Architecture
   ============================================================================ */
const EA_ARCHI_LAYERS = {
  'ea.Stakeholder': ['motivation', 'Stakeholder', '--um-layer-motivation, var(--um-violet)'],
  'ea.Driver': ['motivation', 'Driver', '--um-layer-motivation, var(--um-violet)'],
  'ea.Goal': ['motivation', 'Goal', '--um-layer-motivation, var(--um-violet)'],
  'ea.Requirement': ['motivation', 'Requirement', '--um-layer-motivation, var(--um-violet)'],
  'ea.Constraint': ['motivation', 'Constraint', '--um-layer-motivation, var(--um-violet)'],
  'ea.Capability': ['strategy', 'Capability', '--um-layer-strategy, var(--um-orange)'],
  'ea.ValueStream': ['strategy', 'Value Stream', '--um-layer-strategy, var(--um-orange)'],
  'ea.CourseOfAction': ['strategy', 'Course of Action', '--um-layer-strategy, var(--um-orange)'],
  'ea.Resource': ['strategy', 'Resource', '--um-layer-strategy, var(--um-orange)'],
  'ea.BusinessActor': ['business', 'Business Actor', '--um-layer-business, var(--um-amber)'],
  'ea.BusinessRole': ['business', 'Business Role', '--um-layer-business, var(--um-amber)'],
  'ea.BusinessProcess': ['business', 'Business Process', '--um-layer-business, var(--um-amber)'],
  'ea.BusinessService': ['business', 'Business Service', '--um-layer-business, var(--um-amber)'],
  'ea.BusinessObject': ['business', 'Business Object', '--um-layer-business, var(--um-amber)'],
  'ea.ApplicationComponent': ['application', 'App Component', '--um-layer-application, var(--um-cyan)'],
  'ea.ApplicationService': ['application', 'App Service', '--um-layer-application, var(--um-cyan)'],
  'ea.ApplicationInterface': ['application', 'App Interface', '--um-layer-application, var(--um-cyan)'],
  'ea.DataObject': ['application', 'Data Object', '--um-layer-application, var(--um-cyan)'],
  'ea.Node': ['technology', 'Tech Node', '--um-layer-technology, var(--um-green)'],
  'ea.Device': ['technology', 'Device', '--um-layer-technology, var(--um-green)'],
  'ea.SystemSoftware': ['technology', 'System Software', '--um-layer-technology, var(--um-green)'],
  'ea.TechnologyService': ['technology', 'Tech Service', '--um-layer-technology, var(--um-green)'],
  'ea.Artifact': ['technology', 'Artifact', '--um-layer-technology, var(--um-green)'],
  'ea.Equipment': ['physical', 'Equipment', '--um-layer-physical, var(--um-green)'],
  'ea.Facility': ['physical', 'Facility', '--um-layer-physical, var(--um-green)'],
  'ea.Grouping': ['composite', 'Grouping', '--um-slate'],
  'ea.Location': ['composite', 'Location', '--um-slate'],
};
const EA_ARCHI_GROUPS = new Set(['ea.Grouping', 'ea.Location']);
const EA_ARCHI_RELS = {
  'ea.Serving': { from: 'none', to: 'open' },
  'ea.Realization': { from: 'none', to: 'triangle', dashed: true },
  'ea.Assignment': { from: 'filled-triangle', to: 'open' },
  'ea.Composition': { from: 'filled-diamond', to: 'none' },
  'ea.Aggregation': { from: 'diamond', to: 'none' },
  'ea.Access': { from: 'none', to: 'open', dashed: true },
  'ea.Flow': { from: 'none', to: 'arrow', dashed: true },
  'ea.Triggering': { from: 'none', to: 'arrow' },
  'ea.Influence': { from: 'none', to: 'open', dashed: true },
  'ea.Association': { from: 'none', to: 'none' },
};
const EA_ARCHI_RULES = {
  'archimate-element': 'every element uses a valid ArchiMate 3.2 element kind',
  'archimate-relationship': 'every relationship uses a valid ArchiMate 3.2 relationship kind and joins distinct elements for structural containment',
  'archimate-label': 'every ArchiMate element has a readable label',
};

function eaArchiGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = eaBuildBoxes(model, view, EA_ARCHI_GROUPS, 'ea-group', () => ({ dashed: true, strokeVar: 'var(--um-muted)' }));
  const shownSet = new Set(shown), P = id => (EA_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), w = eaWord('Application Component', n);
    const meta = EA_ARCHI_LAYERS[n.type] || ['application', w, '--um-cyan'];
    const p = EA_P(n), [layer, tag, tok] = meta;
    const d = {
      id,
      label: elName(n),
      type: n.type || 'ea.ApplicationComponent',
      k: 'backend',
      shape: 'ea-card',
      tag,
      sub: EA_HAS(p.stereotype) ? `«${p.stereotype}»` : EA_HAS(p.description) ? String(p.description) : '',
      badge: layer.slice(0, 4).toUpperCase(),
      strokeVar: `var(${tok})`,
      accentVar: `var(${tok})`,
      fillVar: `color-mix(in srgb, var(${tok}) 10%, var(--um-panel))`,
      dashed: n.type === 'ea.Grouping',
      aria: `${w} ${elName(n)} (${layer} layer)`,
      col: P(id)[0],
      row: P(id)[1],
    };
    return { ...d, ...SHAPE['ea-card'].size(d) };
  });
  const boxIds = new Set(boxes.map(b => b.id));
  const rawEdges = eaEdgeList(model, view, I);
  const edges = rawEdges
    .filter(e => EA_OBJ(e) && typeof e.id === 'string' && (shownSet.has(e.from) || boxIds.has(e.from)) && (shownSet.has(e.to) || boxIds.has(e.to)) && e.from !== e.to)
    .map(e => {
      const lw = eaLineWord('Serving', e);
      return {
        id: e.id,
        _id: e.id,
        type: e.type || 'ea.Serving',
        from: e.from,
        to: e.to,
        label: EA_HAS(e.label) ? String(e.label) : undefined,
        end: EA_ARCHI_RELS[e.type] || EA_ARCHI_RELS['ea.Serving'],
        cut: 240,
        aria: `${lw}${EA_HAS(e.label) ? ' ' + e.label : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({
    nodes,
    edges,
    ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 52,
    rgap: 56,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  const layersUsed = [...new Set(nodes.map(n => (EA_ARCHI_LAYERS[n.type] || ['application'])[0]))];
  const legend = [
    ...layersUsed.map(l => {
      const m = Object.values(EA_ARCHI_LAYERS).find(x => x[0] === l) || [l, l, '--um-cyan'];
      return eaLegItem(`<rect x="3" y="2" width="22" height="12" rx="3" fill="color-mix(in srgb, var(${m[2]}) 14%, var(--um-panel))" stroke="var(${m[2]})" stroke-width="1.4"/>`, `${l[0].toUpperCase() + l.slice(1)} layer`, `ArchiMate ${l} elements`);
    }),
    ...([...new Set(edges.map(e => e.type))].slice(0, 4).map(t => eaLegItem('<path d="M2 8H24" stroke="var(--um-muted)" stroke-width="1.4"/><path d="M18 4L25 8L18 12" fill="none" stroke="var(--um-muted)" stroke-width="1.4"/>', kindWord(t), 'ArchiMate relationship'))),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return eaSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, eaGridVal(model, view));
}

function eaArchiValidate(model, view) {
  const out = [], I = eaIdx(model), say = (level, rule, path, ids, msg) => out.push({ level, rule, path, ids, message: `${rule}: ${msg}` });
  const shown = new Set(EA_ARR(view && view.nodeIds));
  EA_ARR(model && model.nodes).forEach((n, i) => {
    if (!EA_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
    if (n.type && !Object.hasOwn(EA_ARCHI_LAYERS, n.type)) say('warning', 'archimate-element', `nodes[${i}].type`, [n.id], `"${elName(n)}" uses non-ArchiMate type ${jsonText(n.type)}`);
    if (!EA_HAS(n.label)) say('warning', 'archimate-label', `nodes[${i}].label`, [n.id], `ArchiMate element "${n.id}" has no label`);
  });
  EA_ARR(model && model.edges).forEach((e, i) => {
    if (!EA_OBJ(e) || isGone(e)) return;
    if (!shown.has(e.from) && !shown.has(e.to)) return;
    if (e.type && !Object.hasOwn(EA_ARCHI_RELS, e.type)) say('warning', 'archimate-relationship', `edges[${i}].type`, [e.id], `relationship "${e.id}" uses unknown ArchiMate type ${jsonText(e.type)}`);
    if ((e.type === 'ea.Composition' || e.type === 'ea.Aggregation') && e.from === e.to) say('error', 'archimate-relationship', `edges[${i}]`, [e.id], `${e.type} cannot target itself`);
  });
  return out;
}

registerDiagramType('ea.archimate', {
  title: 'ArchiMate 3.2 diagram',
  pack: 'ea',
  untyped: 'Application Component',
  untypedLine: 'Serving',
  elements: Object.entries(EA_ARCHI_LAYERS).map(([type, [, label]]) => ({ type, label })),
  lines: Object.keys(EA_ARCHI_RELS).map(type => ({ type, label: kindWord(type) })),
  props: {
    ...Object.fromEntries(Object.keys(EA_ARCHI_LAYERS).map(t => [t, [{ key: 'stereotype', label: 'Stereotype', kind: 'text' }, { key: 'description', label: 'Description', kind: 'text' }]])),
    ...Object.fromEntries(Object.keys(EA_ARCHI_RELS).map(t => [t, []])),
  },
  boxes: (model, view) => eaBuildBoxes(model, view, EA_ARCHI_GROUPS).boxes,
  layout: eaArchiGeo,
  validate: eaArchiValidate,
  rules: EA_ARCHI_RULES,
  word: eaWordHook('Application Component'),
  rows: eaRowsHook(['stereotype', 'description']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = eaEdgeList(model, v, I).filter(e => EA_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: an ArchiMate 3.2 diagram of ${eaPlural(ids.length, 'element')} and ${eaPlural(es.length, 'relationship')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${eaWord('Application Component', n)} ${elName(n)}.`; }),
      ...es.map(e => `${eaLineWord('Serving', e)} from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}${EA_HAS(e.label) ? ': ' + e.label : ''}.`)].join('\n');
  },
  edits: eaDefaultEdits('ea.ApplicationComponent', 'ea.Serving'),
});

/* ============================================================================
   2. ea.capability-map — TOGAF Business Capability Heatmap
   ============================================================================ */
const EA_HEAT_TOK = { low: '--um-green', medium: '--um-amber', high: '--um-orange', critical: '--um-rose' };
const EA_CAP_RULES = {
  'capability-maturity': 'capability maturity is between 1 and 5',
  'capability-heat': 'capability heat/criticality is low, medium, high or critical (or 0..1)',
  'capability-unique': 'sibling capability names under the same parent are unique',
};
function eaCapHeat(n) {
  const p = EA_P(n), h = p.heat ?? p.criticality;
  if (typeof h === 'number' && Number.isFinite(h)) return h >= 0.75 ? 'critical' : h >= 0.5 ? 'high' : h >= 0.25 ? 'medium' : 'low';
  const s = String(h || 'medium').toLowerCase();
  return Object.hasOwn(EA_HEAT_TOK, s) ? s : 'medium';
}
function eaCapGeo({ model, view, pos }) {
  const I = eaIdx(model), shown = [...new Set(EA_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const children = new Map(), roots = [];
  shown.forEach(id => {
    const n = I.at.get(id), p = n.parent != null && n.parent !== id && shownSet.has(n.parent) ? n.parent : null;
    if (p) { let a = children.get(p); if (!a) children.set(p, a = []); a.push(id); }
    else roots.push(id);
  });
  const ord = (a, b) => {
    const pa = EA_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null;
    const pb = EA_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[0] - pb[0]) || (pa[1] - pb[1]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  roots.sort(ord);
  const down = view.direction === 'down';
  const pad = 14, headH = 28, tileW = 160, tileH = 62, gap = 12, outerGap = 22;
  const nodes = [], families = [], order = [];
  let cursor = 24;
  roots.forEach((rid, ri) => {
    const rn = I.at.get(rid), kids = (children.get(rid) || []).slice().sort(ord);
    if (!kids.length) {
      const heat = eaCapHeat(rn), tok = EA_HEAT_TOK[heat], p = EA_P(rn);
      const x = down ? 24 : cursor, y = down ? cursor : 24;
      const node = {
        id: rid, label: elName(rn), type: rn.type || 'ea.Capability', k: 'backend', shape: 'ea-card',
        tag: p.level || 'L1', badge: p.maturity ? `M${p.maturity}` : heat.toUpperCase(),
        sub: EA_HAS(p.owner) ? String(p.owner) : heat,
        strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 14%, var(--um-panel))`,
        x, y, w: tileW, h: tileH, col: down ? 0 : ri, row: down ? ri : 0,
        aria: `${eaWord('Capability', rn)} ${elName(rn)}, heat ${heat}${p.maturity ? `, maturity ${p.maturity}` : ''}`,
      };
      nodes.push(node); order.push(rid);
      cursor += (down ? tileH : tileW) + outerGap;
      return;
    }
    const cols = down ? Math.min(4, Math.max(1, Math.ceil(Math.sqrt(kids.length)))) : Math.min(2, kids.length);
    const rows = Math.ceil(kids.length / cols);
    const fw = pad * 2 + cols * tileW + Math.max(0, cols - 1) * gap;
    const fh = headH + pad + rows * tileH + Math.max(0, rows - 1) * gap + pad;
    const fx = down ? 24 : cursor, fy = down ? cursor : 24;
    const hTok = EA_HEAT_TOK[eaCapHeat(rn)];
    families.push({
      id: rid, label: elName(rn), title: `${elName(rn)}${EA_P(rn).owner ? ` (${EA_P(rn).owner})` : ''}`,
      nodeIds: kids, shape: 'ea-group', strokeVar: `var(${hTok})`, fillVar: `color-mix(in srgb, var(${hTok}) 6%, var(--um-panel))`,
      x: fx, y: fy, w: fw, h: fh, aria: `${eaWord('Capability', rn)} domain ${elName(rn)}, ${eaPlural(kids.length, 'capability')}`,
    });
    order.push(rid);
    kids.forEach((kid, ki) => {
      const kn = I.at.get(kid), kp = EA_P(kn), heat = eaCapHeat(kn), tok = EA_HEAT_TOK[heat];
      const c = ki % cols, r = Math.floor(ki / cols);
      const kx = fx + pad + c * (tileW + gap), ky = fy + headH + pad + r * (tileH + gap);
      const knode = {
        id: kid, label: elName(kn), type: kn.type || 'ea.Capability', k: 'backend', shape: 'ea-card',
        tag: kp.level || 'L2', badge: kp.maturity ? `M${kp.maturity}` : heat.toUpperCase(),
        sub: EA_HAS(kp.status) ? String(kp.status) : EA_HAS(kp.owner) ? String(kp.owner) : heat,
        strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 15%, var(--um-panel))`,
        x: kx, y: ky, w: tileW, h: tileH, col: down ? c : ri * cols + c, row: down ? ri * rows + r : r,
        aria: `${eaWord('Capability', kn)} ${elName(kn)} in ${elName(rn)}, heat ${heat}${kp.maturity ? `, maturity ${kp.maturity}` : ''}`,
      };
      nodes.push(knode); order.push(kid);
    });
    cursor += (down ? fh : fw) + outerGap;
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const bounds = eaBoundsOf(nodes, families);
  const slots = [...nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })), ...families.map(f => ({ after: f.id, parent: f.id, x: r2(f.x + f.w / 2), y: r2(f.y + 18) }))];
  const legend = Object.entries(EA_HEAT_TOK).map(([k, tok]) => eaLegItem(`<rect x="3" y="2" width="22" height="12" rx="3" fill="color-mix(in srgb, var(${tok}) 18%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, `${k[0].toUpperCase() + k.slice(1)} heat`, `Capability criticality/gap: ${k}`));
  return eaSnapGeo({ nodes, edges: [], groups: [], families, lanes: [], byId, bounds, map: false, slots, legend, order }, eaGridVal(model, view));
}

function eaCapValidate(model, view) {
  const out = [], I = eaIdx(model), shown = new Set(EA_ARR(view && view.nodeIds));
  const say = (level, rule, path, ids, msg) => out.push({ level, rule, path, ids, message: `${rule}: ${msg}` });
  const sibs = new Map();
  EA_ARR(model && model.nodes).forEach((n, i) => {
    if (!EA_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
    const p = EA_P(n);
    if (p.maturity != null && !(typeof p.maturity === 'number' && p.maturity >= 1 && p.maturity <= 5)) say('warning', 'capability-maturity', `nodes[${i}].props.maturity`, [n.id], `"${elName(n)}" maturity ${jsonText(p.maturity)} should be 1..5`);
    if (p.heat != null && typeof p.heat === 'string' && !Object.hasOwn(EA_HEAT_TOK, p.heat.toLowerCase())) say('warning', 'capability-heat', `nodes[${i}].props.heat`, [n.id], `"${elName(n)}" heat ${jsonText(p.heat)} is not low/medium/high/critical`);
    const pk = String(n.parent ?? '');
    let m = sibs.get(pk); if (!m) sibs.set(pk, m = new Map());
    const nm = elName(n).toLowerCase();
    if (m.has(nm)) say('warning', 'capability-unique', `nodes[${i}].label`, [m.get(nm), n.id], `duplicate sibling capability name ${jsonText(elName(n))}`);
    else m.set(nm, n.id);
  });
  return out;
}

registerDiagramType('ea.capability-map', {
  title: 'capability heatmap',
  pack: 'ea',
  untyped: 'Capability',
  untypedLine: null,
  elements: [{ type: 'ea.CapabilityGroup', label: 'Capability Domain' }, { type: 'ea.Capability', label: 'Capability' }],
  lines: [{ type: 'ea.Dependency', label: 'Dependency' }],
  props: {
    'ea.CapabilityGroup': [{ key: 'owner', label: 'Owner', kind: 'text' }],
    'ea.Capability': [
      { key: 'level', label: 'Level', kind: 'enum', options: ['L1', 'L2', 'L3'] },
      { key: 'maturity', label: 'Maturity (1-5)', kind: 'number' },
      { key: 'heat', label: 'Heat', kind: 'enum', options: ['low', 'medium', 'high', 'critical'] },
      { key: 'status', label: 'Disposition', kind: 'enum', options: ['invest', 'maintain', 'target', 'retire'] },
      { key: 'owner', label: 'Owner', kind: 'text' },
    ],
    'ea.Dependency': [],
  },
  boxes: (model, view) => eaBuildBoxes(model, view, new Set(['ea.CapabilityGroup'])).boxes,
  layout: eaCapGeo,
  validate: eaCapValidate,
  rules: EA_CAP_RULES,
  word: eaWordHook('Capability'),
  rows: eaRowsHook(['level', 'maturity', 'heat', 'status', 'owner']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a capability heatmap of ${eaPlural(ids.length, 'capability')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = EA_P(n); return `${eaWord('Capability', n)} ${elName(n)} (heat: ${eaCapHeat(n)}${p.maturity ? `, maturity: ${p.maturity}` : ''}).`; })].join('\n');
  },
  edits: eaDefaultEdits('ea.Capability', 'ea.Dependency'),
});

/* ============================================================================
   3. ea.it-state — IT Current-State Landscape (TIME lifecycle)
   ============================================================================ */
const EA_TIME_TOK = { invest: '--um-green', tolerate: '--um-amber', migrate: '--um-orange', eliminate: '--um-rose' };
const EA_IT_RULES = {
  'it-lifecycle': 'application lifecycle uses TIME values (invest, tolerate, migrate, eliminate)',
  'it-legacy-owner': 'legacy or eliminate-tier systems name an owner',
};
function eaItGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = eaBuildBoxes(model, view, new Set(['ea.Domain']), 'ea-group', () => ({ dashed: true, strokeVar: 'var(--um-border-2)' }));
  const shownSet = new Set(shown), P = id => (EA_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const kindTok = { 'ea.Application': '--um-cyan', 'ea.Platform': '--um-violet', 'ea.Database': '--um-violet', 'ea.Integration': '--um-amber', 'ea.ExternalSystem': '--um-slate', 'ea.LegacySystem': '--um-rose' };
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = EA_P(n), life = String(p.lifecycle || '').toLowerCase();
    const tok = EA_TIME_TOK[life] || kindTok[n.type] || '--um-cyan';
    const w = eaWord('Application', n);
    const d = {
      id, label: elName(n), type: n.type || 'ea.Application', k: n.type === 'ea.Database' ? 'database' : n.type === 'ea.ExternalSystem' ? 'external' : 'backend',
      shape: 'ea-card', tag: kindWord(n.type || 'ea.Application'),
      badge: life ? life.toUpperCase() : '',
      sub: [p.tech, p.owner].filter(EA_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 9%, var(--um-panel))`,
      dashed: n.type === 'ea.ExternalSystem',
      aria: `${w} ${elName(n)}${life ? `, lifecycle ${life}` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['ea-card'].size(d) };
  });
  const edges = eaEdgeList(model, view, I)
    .filter(e => EA_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to)
    .map(e => {
      const lw = eaLineWord('Integration Flow', e);
      const lbl = [EA_HAS(e.label) ? e.label : '', EA_P(e).protocol].filter(EA_HAS).join(' ') || undefined;
      return {
        id: e.id, _id: e.id, type: e.type || 'ea.IntegrationFlow', from: e.from, to: e.to,
        label: lbl,
        end: { from: 'none', to: 'open', ...(e.type === 'ea.DataFeed' ? { dashed: true } : {}) },
        cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
      };
    });
  const g = layoutTyped({
    nodes, edges, ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 56, labelGaps: true, repair: false, reroute: false,
  }, memo);
  const legend = Object.entries(EA_TIME_TOK).map(([k, tok]) => eaLegItem(`<rect x="3" y="2" width="22" height="12" rx="3" fill="color-mix(in srgb, var(${tok}) 15%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, `TIME: ${k}`, `Lifecycle disposition: ${k}`));
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return eaSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, eaGridVal(model, view));
}

registerDiagramType('ea.it-state', {
  title: 'IT current-state landscape',
  pack: 'ea',
  untyped: 'Application',
  untypedLine: 'Integration Flow',
  elements: ['ea.Domain', 'ea.Application', 'ea.Platform', 'ea.Database', 'ea.Integration', 'ea.ExternalSystem', 'ea.LegacySystem'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'ea.IntegrationFlow', label: 'Integration Flow' }, { type: 'ea.DataFeed', label: 'Data Feed' }],
  props: {
    'ea.Domain': [{ key: 'owner', label: 'Domain Owner', kind: 'text' }],
    'ea.Application': [{ key: 'lifecycle', label: 'TIME Lifecycle', kind: 'enum', options: ['invest', 'tolerate', 'migrate', 'eliminate'] }, { key: 'tech', label: 'Technology', kind: 'text' }, { key: 'owner', label: 'Owner', kind: 'text' }],
    'ea.Platform': [{ key: 'lifecycle', label: 'TIME Lifecycle', kind: 'enum', options: ['invest', 'tolerate', 'migrate', 'eliminate'] }, { key: 'tech', label: 'Technology', kind: 'text' }],
    'ea.Database': [{ key: 'lifecycle', label: 'TIME Lifecycle', kind: 'enum', options: ['invest', 'tolerate', 'migrate', 'eliminate'] }, { key: 'tech', label: 'Engine', kind: 'text' }],
    'ea.Integration': [{ key: 'tech', label: 'Middleware', kind: 'text' }],
    'ea.ExternalSystem': [{ key: 'owner', label: 'Vendor', kind: 'text' }],
    'ea.LegacySystem': [{ key: 'lifecycle', label: 'TIME Lifecycle', kind: 'enum', options: ['tolerate', 'migrate', 'eliminate'] }, { key: 'owner', label: 'Owner', kind: 'text' }],
    'ea.IntegrationFlow': [{ key: 'protocol', label: 'Protocol', kind: 'text' }],
    'ea.DataFeed': [{ key: 'protocol', label: 'Format', kind: 'text' }],
  },
  boxes: (model, view) => eaBuildBoxes(model, view, new Set(['ea.Domain'])).boxes,
  flowRole: (e, model) => {
    if (!EA_OBJ(e)) return null;
    const I = eaIdx(model);
    return [e.from, e.to].some(id => I.at.get(id)?.type === 'ea.Database') || e.type === 'ea.DataFeed' ? 'dep' : 'branch';
  },
  zoneOf: (x) => (!EA_OBJ(x) ? null : x.type === 'ea.ExternalSystem' ? 'first' : x.type === 'ea.Database' ? 'under' : null),
  layout: eaItGeo,
  validate(model, view) {
    const out = [], shown = new Set(EA_ARR(view && view.nodeIds));
    EA_ARR(model && model.nodes).forEach((n, i) => {
      if (!EA_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = EA_P(n), life = p.lifecycle ? String(p.lifecycle).toLowerCase() : '';
      if (life && !Object.hasOwn(EA_TIME_TOK, life)) out.push({ level: 'warning', rule: 'it-lifecycle', path: `nodes[${i}].props.lifecycle`, ids: [n.id], message: `it-lifecycle: "${elName(n)}" lifecycle ${jsonText(p.lifecycle)} is not invest/tolerate/migrate/eliminate` });
      if ((n.type === 'ea.LegacySystem' || life === 'eliminate') && !EA_HAS(p.owner)) out.push({ level: 'warning', rule: 'it-legacy-owner', path: `nodes[${i}].props.owner`, ids: [n.id], message: `it-legacy-owner: legacy/eliminate system "${elName(n)}" has no owner` });
    });
    return out;
  },
  rules: EA_IT_RULES,
  word: eaWordHook('Application'),
  rows: eaRowsHook(['lifecycle', 'tech', 'owner']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = eaEdgeList(model, v, I).filter(e => EA_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: an IT landscape of ${eaPlural(ids.length, 'system')}.`,
      ...ids.map(id => { const n = I.at.get(id), life = EA_P(n).lifecycle; return `${eaWord('Application', n)} ${elName(n)}${life ? ` [${life}]` : ''}.`; }),
      ...es.map(e => `${eaLineWord('Integration Flow', e)} from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}${EA_HAS(e.label) ? ': ' + e.label : ''}.`)].join('\n');
  },
  edits: eaDefaultEdits('ea.Application', 'ea.IntegrationFlow'),
});

/* ============================================================================
   4. ea.arch-delta — Before/After Modernization Delta
   ============================================================================ */
const EA_DELTA_TOK = { retain: '--um-slate', modernize: '--um-amber', introduce: '--um-green', decommission: '--um-rose' };
const EA_DELTA_RULES = {
  'delta-state': 'delta state is retain, modernize, introduce or decommission',
  'delta-retired-flow': 'a decommissioned node does not originate new flows',
};
function eaDeltaGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = eaBuildBoxes(model, view, new Set(['ea.Zone']), 'ea-group', n => ({ dashed: EA_P(n).state === 'decommission', strokeVar: `var(${EA_DELTA_TOK[String(EA_P(n).state || 'retain').toLowerCase()] || '--um-border-2'})` }));
  const shownSet = new Set(shown), P = id => (EA_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = EA_P(n), st = String(p.state || (n.change === 'added' ? 'introduce' : n.change === 'removed' ? 'decommission' : n.change === 'changed' ? 'modernize' : 'retain')).toLowerCase();
    const tok = EA_DELTA_TOK[st] || '--um-slate';
    const w = eaWord('System Node', n);
    const d = {
      id, label: elName(n), type: n.type || 'ea.SystemNode', k: 'backend', shape: 'ea-card',
      tag: EA_HAS(p.phase) ? String(p.phase).toUpperCase() : kindWord(n.type || 'ea.SystemNode'),
      badge: st.toUpperCase(),
      sub: EA_HAS(p.target) ? `→ ${p.target}` : EA_HAS(p.notes) ? String(p.notes) : '',
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      dashed: st === 'decommission' || st === 'introduce',
      aria: `${w} ${elName(n)}, delta ${st}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['ea-card'].size(d) };
  });
  const edges = eaEdgeList(model, view, I).filter(e => EA_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const st = String(EA_P(e).state || 'retain').toLowerCase(), lw = eaLineWord('Delta Flow', e);
    return {
      id: e.id, _id: e.id, type: e.type || 'ea.DeltaFlow', from: e.from, to: e.to,
      label: EA_HAS(e.label) ? String(e.label) : undefined,
      style: st === 'new' ? 'added' : st === 'retired' ? 'removed' : st === 'rerouted' ? 'dashed' : undefined,
      end: { from: 'none', to: 'arrow', ...(st === 'retired' || st === 'rerouted' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${EA_HAS(e.label) ? ' ' + e.label : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })} (${st})`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = Object.entries(EA_DELTA_TOK).map(([k, tok]) => eaLegItem(`<rect x="3" y="2" width="22" height="12" rx="3" fill="color-mix(in srgb, var(${tok}) 14%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, k[0].toUpperCase() + k.slice(1), `Modernization disposition: ${k}`));
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return eaSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, eaGridVal(model, view));
}

registerDiagramType('ea.arch-delta', {
  title: 'architecture modernization delta',
  pack: 'ea',
  untyped: 'System Node',
  untypedLine: 'Delta Flow',
  elements: ['ea.Zone', 'ea.SystemNode', 'ea.ServiceNode', 'ea.DataNode'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'ea.DeltaFlow', label: 'Delta Flow' }],
  props: {
    'ea.Zone': [{ key: 'state', label: 'Delta State', kind: 'enum', options: ['retain', 'modernize', 'introduce', 'decommission'] }],
    'ea.SystemNode': [{ key: 'state', label: 'Delta State', kind: 'enum', options: ['retain', 'modernize', 'introduce', 'decommission'] }, { key: 'phase', label: 'Phase', kind: 'enum', options: ['before', 'transition', 'after'] }, { key: 'target', label: 'Target', kind: 'text' }],
    'ea.ServiceNode': [{ key: 'state', label: 'Delta State', kind: 'enum', options: ['retain', 'modernize', 'introduce', 'decommission'] }, { key: 'phase', label: 'Phase', kind: 'enum', options: ['before', 'transition', 'after'] }, { key: 'target', label: 'Target', kind: 'text' }],
    'ea.DataNode': [{ key: 'state', label: 'Delta State', kind: 'enum', options: ['retain', 'modernize', 'introduce', 'decommission'] }, { key: 'phase', label: 'Phase', kind: 'enum', options: ['before', 'transition', 'after'] }],
    'ea.DeltaFlow': [{ key: 'state', label: 'Flow Delta', kind: 'enum', options: ['retain', 'new', 'retired', 'rerouted'] }],
  },
  boxes: (model, view) => eaBuildBoxes(model, view, new Set(['ea.Zone'])).boxes,
  flowRole: e => (!EA_OBJ(e) ? null : EA_P(e).state === 'retired' ? 'dep' : 'branch'),
  zoneOf: x => (!EA_OBJ(x) ? null : EA_P(x).phase === 'before' ? 'first' : EA_P(x).phase === 'after' ? 'last' : x.type === 'ea.DataNode' ? 'under' : null),
  layout: eaDeltaGeo,
  validate(model, view) {
    const out = [], I = eaIdx(model), shown = new Set(EA_ARR(view && view.nodeIds));
    EA_ARR(model && model.nodes).forEach((n, i) => {
      if (!EA_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const st = EA_P(n).state ? String(EA_P(n).state).toLowerCase() : '';
      if (st && !Object.hasOwn(EA_DELTA_TOK, st)) out.push({ level: 'warning', rule: 'delta-state', path: `nodes[${i}].props.state`, ids: [n.id], message: `delta-state: "${elName(n)}" state ${jsonText(EA_P(n).state)} is invalid` });
    });
    EA_ARR(model && model.edges).forEach((e, i) => {
      if (!EA_OBJ(e) || isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const fn = I.at.get(e.from);
      if (fn && EA_P(fn).state === 'decommission' && EA_P(e).state === 'new') out.push({ level: 'warning', rule: 'delta-retired-flow', path: `edges[${i}]`, ids: [e.id, e.from], message: `delta-retired-flow: decommissioned "${elName(fn)}" originates a new flow` });
    });
    return out;
  },
  rules: EA_DELTA_RULES,
  word: eaWordHook('System Node'),
  rows: eaRowsHook(['state', 'phase', 'target']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    const es = eaEdgeList(model, v, I).filter(e => EA_OBJ(e) && ids.includes(e.from) && ids.includes(e.to) && e.from !== e.to);
    return [`${labelOr(v.title, v.id)}: a modernization delta of ${eaPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id), st = EA_P(n).state || 'retain'; return `${eaWord('System Node', n)} ${elName(n)} [${st}].`; }),
      ...es.map(e => `${eaLineWord('Delta Flow', e)} from ${elName(I.at.get(e.from))} to ${elName(I.at.get(e.to))}${EA_HAS(e.label) ? ': ' + e.label : ''}.`)].join('\n');
  },
  edits: eaDefaultEdits('ea.SystemNode', 'ea.DeltaFlow'),
});

/* ============================================================================
   5. ea.control-stack — Governance / Security Layer Stack
   ============================================================================ */
const EA_COV_TOK = { full: '--um-green', partial: '--um-amber', planned: '--um-cyan' };
const EA_CTRL_RULES = {
  'control-coverage': 'control coverage is full, partial or planned',
  'control-layer': 'every control sits inside a control layer when layers exist',
};
function eaCtrlGeo({ model, view, pos }) {
  const I = eaIdx(model), shown = [...new Set(EA_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const layers = shown.filter(id => I.at.get(id).type === 'ea.ControlLayer');
  const ctrls = shown.filter(id => I.at.get(id).type !== 'ea.ControlLayer');
  const ord = (a, b) => {
    const oa = EA_P(I.at.get(a)).order, ob = EA_P(I.at.get(b)).order;
    if (Number.isFinite(oa) && Number.isFinite(ob) && oa !== ob) return oa - ob;
    const pa = EA_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null, pb = EA_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[1] - pb[1]) || (pa[0] - pb[0]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  layers.sort(ord);
  const byLayer = new Map(layers.map(id => [id, []]));
  const orphans = [];
  ctrls.forEach(id => {
    const p = I.at.get(id).parent;
    if (p != null && byLayer.has(p)) byLayer.get(p).push(id);
    else orphans.push(id);
  });
  if (orphans.length && !layers.length) byLayer.set('__default', orphans);
  else if (orphans.length) byLayer.set('__unassigned', orphans);

  const down = view.direction === 'down';
  const cardW = 168, cardH = 56, gap = 12, pad = 14, head = 28, layerGap = 16;
  const nodes = [], families = [], order = [];
  const layerList = [...byLayer.entries()];
  let maxSpan = 0;
  layerList.forEach(([, list]) => {
    list.sort(ord);
    const span = Math.max(1, list.length) * (down ? cardH : cardW) + Math.max(0, list.length - 1) * gap + 2 * pad + (down ? head : 0);
    if (span > maxSpan) maxSpan = span;
  });
  let cursor = 24;
  layerList.forEach(([lid, list], li) => {
    const ln = lid.startsWith('__') ? null : I.at.get(lid);
    const fw = down ? (pad * 2 + cardW) : Math.max(320, maxSpan);
    const fh = down ? Math.max(220, maxSpan) : (head + pad + cardH + pad);
    const fx = down ? cursor : 24, fy = down ? 24 : cursor;
    if (ln) {
      families.push({
        id: lid, label: elName(ln), title: `${elName(ln)}${EA_P(ln).domain ? ` [${EA_P(ln).domain}]` : ''}`,
        nodeIds: list, shape: 'ea-group', strokeVar: 'var(--um-accent)', fillVar: 'color-mix(in srgb, var(--um-accent) 6%, var(--um-panel))',
        x: fx, y: fy, w: fw, h: fh, aria: `Control layer ${elName(ln)}, ${eaPlural(list.length, 'control')}`,
      });
      order.push(lid);
    }
    list.forEach((cid, ci) => {
      const cn = I.at.get(cid), cp = EA_P(cn), cov = String(cp.coverage || 'full').toLowerCase();
      const tok = EA_COV_TOK[cov] || '--um-accent';
      const nx = down ? fx + pad : fx + pad + ci * (cardW + gap);
      const ny = down ? fy + head + pad + ci * (cardH + gap) : fy + head + pad;
      nodes.push({
        id: cid, label: elName(cn), type: cn.type || 'ea.Control', k: 'security', shape: 'ea-card',
        tag: cp.controlId || cp.framework || 'CONTROL', badge: cp.automated ? 'AUTO' : cov.toUpperCase(),
        sub: [cp.framework, cov].filter(EA_HAS).join(' · '),
        strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 10%, var(--um-panel))`,
        x: nx, y: ny, w: cardW, h: cardH, col: down ? li : ci, row: down ? ci : li,
        aria: `${eaWord('Control', cn)} ${elName(cn)}, coverage ${cov}`,
      });
      order.push(cid);
    });
    cursor += (down ? fw : fh) + layerGap;
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const bounds = eaBoundsOf(nodes, families);
  const legend = Object.entries(EA_COV_TOK).map(([k, tok]) => eaLegItem(`<rect x="3" y="2" width="22" height="12" rx="3" fill="color-mix(in srgb, var(${tok}) 14%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, `Coverage: ${k}`, `Control coverage state: ${k}`));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return eaSnapGeo({ nodes, edges: [], groups: [], families, lanes: [], byId, bounds, map: false, slots, legend, order }, eaGridVal(model, view));
}

registerDiagramType('ea.control-stack', {
  title: 'governance & security control stack',
  pack: 'ea',
  untyped: 'Control',
  untypedLine: null,
  elements: [{ type: 'ea.ControlLayer', label: 'Control Layer' }, { type: 'ea.Control', label: 'Control' }, { type: 'ea.Policy', label: 'Policy' }],
  lines: [{ type: 'ea.Enforces', label: 'Enforces' }, { type: 'ea.Mitigates', label: 'Mitigates' }],
  props: {
    'ea.ControlLayer': [{ key: 'order', label: 'Order', kind: 'number' }, { key: 'domain', label: 'Domain', kind: 'text' }],
    'ea.Control': [
      { key: 'controlId', label: 'Control ID', kind: 'text' },
      { key: 'framework', label: 'Framework', kind: 'text' },
      { key: 'coverage', label: 'Coverage', kind: 'enum', options: ['full', 'partial', 'planned'] },
      { key: 'automated', label: 'Automated', kind: 'bool' },
    ],
    'ea.Policy': [{ key: 'framework', label: 'Framework', kind: 'text' }, { key: 'coverage', label: 'Coverage', kind: 'enum', options: ['full', 'partial', 'planned'] }],
    'ea.Enforces': [],
    'ea.Mitigates': [],
  },
  boxes: (model, view) => eaBuildBoxes(model, view, new Set(['ea.ControlLayer'])).boxes,
  layout: eaCtrlGeo,
  validate(model, view) {
    const out = [], I = eaIdx(model), shown = new Set(EA_ARR(view && view.nodeIds));
    const hasLayers = [...shown].some(id => I.at.get(id)?.type === 'ea.ControlLayer');
    EA_ARR(model && model.nodes).forEach((n, i) => {
      if (!EA_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type === 'ea.ControlLayer') return;
      const cov = EA_P(n).coverage ? String(EA_P(n).coverage).toLowerCase() : '';
      if (cov && !Object.hasOwn(EA_COV_TOK, cov)) out.push({ level: 'warning', rule: 'control-coverage', path: `nodes[${i}].props.coverage`, ids: [n.id], message: `control-coverage: "${elName(n)}" coverage ${jsonText(EA_P(n).coverage)} is invalid` });
      if (hasLayers && (!n.parent || !shown.has(n.parent))) out.push({ level: 'warning', rule: 'control-layer', path: `nodes[${i}].parent`, ids: [n.id], message: `control-layer: "${elName(n)}" is not assigned to a control layer` });
    });
    return out;
  },
  rules: EA_CTRL_RULES,
  word: eaWordHook('Control'),
  rows: eaRowsHook(['controlId', 'framework', 'coverage', 'automated']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a control stack of ${eaPlural(ids.length, 'item')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${eaWord('Control', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: eaDefaultEdits('ea.Control', 'ea.Enforces'),
});

/* ============================================================================
   6. ea.rbac-matrix — Security / Data-Plane Access Matrix
   ============================================================================ */
const EA_RBAC_RULES = {
  'rbac-effect': 'permission effect is allow or deny',
  'rbac-ends': 'permissions run from a subject/role to a resource',
};
function eaRbacGeo({ model, view, pos }) {
  const I = eaIdx(model), shown = [...new Set(EA_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const subjects = shown.filter(id => I.at.get(id).type !== 'ea.Resource');
  const resources = shown.filter(id => I.at.get(id).type === 'ea.Resource');
  const ord = (a, b) => {
    const pa = EA_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null, pb = EA_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[0] - pb[0]) || (pa[1] - pb[1]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  subjects.sort(ord); resources.sort(ord);

  const rowH = 44, colW = 128, subjW = 180, resH = 48, gap = 8, startX = 24, startY = 24;
  const nodes = [], order = [];
  subjects.forEach((sid, r) => {
    const sn = I.at.get(sid);
    nodes.push({
      id: sid, label: elName(sn), type: sn.type || 'ea.Subject', k: 'security', shape: 'ea-card',
      tag: 'SUBJECT', badge: EA_P(sn).scope ? String(EA_P(sn).scope).toUpperCase() : '',
      strokeVar: 'var(--um-cyan)', accentVar: 'var(--um-cyan)', fillVar: 'var(--um-cyan-f)',
      x: startX, y: startY + resH + gap + r * (rowH + gap), w: subjW, h: rowH, col: 0, row: r + 1,
      aria: `${eaWord('Subject', sn)} ${elName(sn)}`,
    });
    order.push(sid);
  });
  resources.forEach((rid, c) => {
    const rn = I.at.get(rid);
    nodes.push({
      id: rid, label: elName(rn), type: rn.type || 'ea.Resource', k: 'database', shape: 'ea-card',
      tag: EA_P(rn).classification || 'RESOURCE',
      strokeVar: 'var(--um-violet)', accentVar: 'var(--um-violet)', fillVar: 'var(--um-violet-f)',
      x: startX + subjW + gap + c * (colW + gap), y: startY, w: colW, h: resH, col: c + 1, row: 0,
      aria: `${eaWord('Subject', rn)} ${elName(rn)}`,
    });
    order.push(rid);
  });
  const cells = [];
  const perms = eaEdgeList(model, view, I).filter(e => EA_OBJ(e) && shownSet.has(e.from) && shownSet.has(e.to));
  subjects.forEach((sid, r) => {
    resources.forEach((rid, c) => {
      const matches = perms.filter(e => e.from === sid && e.to === rid);
      const x = startX + subjW + gap + c * (colW + gap);
      const y = startY + resH + gap + r * (rowH + gap);
      const deny = matches.some(e => String(EA_P(e).effect || '').toLowerCase() === 'deny');
      const allow = !deny && matches.length > 0;
      const acts = matches.flatMap(e => {
        const a = EA_P(e).actions;
        return Array.isArray(a) ? a : EA_HAS(a) ? [a] : EA_HAS(e.label) ? [e.label] : [deny ? 'DENY' : 'ALLOW'];
      });
      cells.push({ x, y, w: colW, h: rowH, deny, allow, text: acts.join(', ') || '—' });
    });
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const maxX = startX + subjW + gap + Math.max(1, resources.length) * (colW + gap);
  const maxY = startY + resH + gap + Math.max(1, subjects.length) * (rowH + gap);
  const bounds = { x: 0, y: 0, w: r2(maxX + 24), h: r2(maxY + 24) };
  const legend = [
    eaLegItem('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Allow', 'Subject has granted actions on resource'),
    eaLegItem('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', 'Deny', 'Explicit deny rule overrides allow'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return eaSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId, bounds, map: false, slots, legend, order, rbac: { cells } }, eaGridVal(model, view));
}

registerDiagramType('ea.rbac-matrix', {
  title: 'RBAC access matrix',
  pack: 'ea',
  untyped: 'Subject',
  untypedLine: null,
  elements: [{ type: 'ea.Subject', label: 'Subject / Role' }, { type: 'ea.Resource', label: 'Resource' }],
  lines: [{ type: 'ea.Permission', label: 'Permission', props: { effect: 'allow', actions: ['read'] } }],
  props: {
    'ea.Subject': [{ key: 'scope', label: 'Scope', kind: 'text' }],
    'ea.Resource': [{ key: 'classification', label: 'Classification', kind: 'text' }],
    'ea.Permission': [{ key: 'effect', label: 'Effect', kind: 'enum', options: ['allow', 'deny'] }, { key: 'actions', label: 'Actions', kind: 'text' }],
  },
  layout: eaRbacGeo,
  draw(g) {
    if (!g.rbac) return { under: '', over: '' };
    const rects = g.rbac.cells.map(c => {
      const stroke = c.deny ? 'var(--um-rose)' : c.allow ? 'var(--um-green)' : 'var(--um-border)';
      const fill = c.deny ? 'var(--um-rose-f)' : c.allow ? 'var(--um-green-f)' : 'var(--um-panel-2)';
      const txCol = c.deny ? 'var(--um-rose)' : c.allow ? 'var(--um-green)' : 'var(--um-dim)';
      return `<rect x="${r2(c.x)}" y="${r2(c.y)}" width="${r2(c.w)}" height="${r2(c.h)}" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`
        + `<text x="${r2(c.x + c.w / 2)}" y="${r2(c.y + c.h / 2 + 4)}" text-anchor="middle" fill="${txCol}" style="font:600 10.5px var(--um-mono, monospace)">${esc(fit(c.text, 10.5, c.w - 12))}</text>`;
    }).join('');
    return { under: `<g class="ea-rbac-grid">${rects}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = eaIdx(model), shown = new Set(EA_ARR(view && view.nodeIds));
    EA_ARR(model && model.edges).forEach((e, i) => {
      if (!EA_OBJ(e) || isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const eff = EA_P(e).effect;
      if (eff != null && !['allow', 'deny'].includes(String(eff).toLowerCase())) out.push({ level: 'warning', rule: 'rbac-effect', path: `edges[${i}].props.effect`, ids: [e.id], message: `rbac-effect: permission effect ${jsonText(eff)} is not allow or deny` });
      const fn = I.at.get(e.from), tn = I.at.get(e.to);
      if (fn && fn.type === 'ea.Resource') out.push({ level: 'warning', rule: 'rbac-ends', path: `edges[${i}].from`, ids: [e.id, e.from], message: `rbac-ends: permission "${e.id}" starts from resource "${elName(fn)}" rather than a subject` });
      if (tn && tn.type === 'ea.Subject') out.push({ level: 'warning', rule: 'rbac-ends', path: `edges[${i}].to`, ids: [e.id, e.to], message: `rbac-ends: permission "${e.id}" targets subject "${elName(tn)}" rather than a resource` });
    });
    return out;
  },
  rules: EA_RBAC_RULES,
  word: eaWordHook('Subject'),
  rows: eaRowsHook(['scope', 'classification']),
  text: eaTextHook(),
  describe(model, viewId) {
    const v = EA_ARR(model && model.views).find(x => EA_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = eaIdx(model), ids = EA_ARR(v.nodeIds).filter(id => I.at.has(id));
    const perms = eaEdgeList(model, v, I).filter(e => EA_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: an RBAC access matrix of ${eaPlural(ids.length, 'principal/resource')} and ${eaPlural(perms.length, 'permission')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${eaWord('Subject', n)} ${elName(n)}.`; }),
      ...perms.map(e => `${elName(I.at.get(e.from))} ${EA_P(e).effect || 'allow'} [${[].concat(EA_P(e).actions || (EA_HAS(e.label) ? e.label : null) || 'access').join(', ')}] on ${elName(I.at.get(e.to))}.`)].join('\n');
  },
  edits: eaDefaultEdits('ea.Subject', 'ea.Permission'),
});

export { EA_ARCHI_LAYERS, EA_HEAT_TOK, EA_TIME_TOK, EA_DELTA_TOK, EA_COV_TOK };
