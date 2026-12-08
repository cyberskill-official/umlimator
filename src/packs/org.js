import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Org & Hierarchy Pack (umlimator/org) ----------
   Three semantic diagram types:
   - org.chart (Reporting + Escalation + Dotted-line Matrix)
   - org.tree (N-ary Balanced Tree)
   - org.nested (Concentric Scope / Containment)
   Zero literal colors; all styling uses --um-* CSS custom properties. */

const O_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const O_ARR = x => (Array.isArray(x) ? x : []);
const O_HAS = x => x != null && String(x).trim() !== '';
const O_P = x => (O_OBJ(x && x.props) ? x.props : {});
const oName = elName;
const oPlural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
const oNKind = n => (n && n.type ? kindWord(n.type) : 'Element');
const oEKind = e => (e && e.type ? kindWord(e.type) : 'Line');
const oEAria = (e, sL, tL) => {
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${oEKind(e)}${lbl} from ${sL} to ${tL}`;
};

const ORG_TONES = ['var(--um-cyan)', 'var(--um-green)', 'var(--um-violet)', 'var(--um-amber)', 'var(--um-slate)'];
const oTone = (t, d = 0) =>
  typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)
    ? `var(--um-${t})`
    : ORG_TONES[((d % ORG_TONES.length) + ORG_TONES.length) % ORG_TONES.length];

const oLegend = (name, says, svg) =>
  `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const oGrid = (model, view) => {
  const vg = O_OBJ(view) && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = O_OBJ(model) && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};
const oSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
const oSnapBox = (b, g) => (!g ? b : { ...b, x: oSnap(b.x, g), y: oSnap(b.y, g), w: Math.max(g, oSnap(b.w, g)), h: Math.max(g, oSnap(b.h, g)) });
const oSnapGeo = (geo, g) => {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => oSnapBox(n, g));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = geo.edges.map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    pts: (e.pts || []).map(([px, py]) => [oSnap(px, g), oSnap(py, g)]),
    ...(e.lbl ? { lbl: oSnapBox(e.lbl, g) } : {}),
  }));
  const families = (geo.families || []).map(f => oSnapBox(f, g));
  const bounds = oSnapBox(geo.bounds, g);
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: oSnap(n.x + n.w / 2, g), y: oSnap(n.y + n.h / 2, g) }));
  return { ...geo, nodes, edges, families, byId, bounds, slots };
};

const oView = (model, view) =>
  (O_OBJ(view) ? view : O_ARR(model && model.views).find(v => O_OBJ(v) && v.id === view)) || null;

const oNewId = (model, base) => {
  const used = usedIds(model, new Set());
  let k = 1;
  while (used.has(`${base}-${k}`)) k++;
  return `${base}-${k}`;
};

function oIndex(model, view) {
  const N = new Map(), E = new Map(), path = new Map();
  O_ARR(model && model.nodes).forEach((n, i) => {
    if (O_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `nodes[${i}]`); }
  });
  O_ARR(view && view.nodes).forEach((n, j) => {
    if (O_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `view.nodes[${j}]`); }
  });
  O_ARR(model && model.edges).forEach((e, i) => {
    if (O_OBJ(e) && typeof e.id === 'string' && !E.has(e.id)) { E.set(e.id, e); path.set(e.id, `edges[${i}]`); }
  });
  const ids = view ? [...new Set(O_ARR(view.nodeIds).filter(id => N.has(id)))] : [...N.keys()];
  const on = new Set(ids);
  const list = view && Array.isArray(view.edges)
    ? [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))]
    : [...E.values()];
  const lines = list.filter(e => O_OBJ(e) && typeof e.id === 'string' && on.has(e.from) && on.has(e.to));
  return { N, E, path, ids, on, lines };
}

/* ---- Org Shapes ---- */
const ORG_SHAPES = {
  'org-card': {
    size: n => ({
      w: Math.max(132, Math.min(230, Math.ceil(Math.max(textW(n.label, 12.5), textW(n.role || '', 10.5)) + 26))),
      h: n.role ? 54 : 40,
    }),
    out: boxOut(8),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2);
      const role = n.role ? `<text x="${cx}" y="${r2(n.y + 40)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 10.5px var(--um-sans, sans-serif)">${esc(fit(n.role, 10.5, n.w - 16))}</text>` : '';
      return `<g class="node org-card" data-id="${esc(n.id)}" data-shape="org-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + `<text x="${cx}" y="${r2(n.y + (n.role ? 22 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 12.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12.5, n.w - 16))}</text>${role}</g>`;
    },
  },
  'org-scope': {
    frame: f => {
      const tone = f.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} ${Math.min(18, 6 + (f.depth || 0) * 3)}%, var(--um-panel))`;
      return `<rect class="family-box" x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="14" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
        + `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18)}" fill="${tone}" style="font:700 11px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(f.title || f.label || f.id, 11, f.w - 24))}</text>`;
    },
  },
};
ORG_SHAPES['org-card'].ports = (n, side, c = 1) => portsOn(ORG_SHAPES['org-card'], n, side, c);
SHAPE['org-card'] = ORG_SHAPES['org-card'];
SHAPE['org-scope'] = ORG_SHAPES['org-scope'];

function makeOrgEdits(defaultNodeType, defaultLineType) {
  return {
    add(model, view, entry, label, at) {
      const V = oView(model, view);
      if (!V || !O_OBJ(entry)) return null;
      const text = String(label ?? '').trim() || entry.label || 'Member';
      const type = entry.type || defaultNodeType;
      const sel = O_ARR(at && at.sel).find(id => id != null);
      return [{ op: 'add', element: { id: oNewId(model, type.split('.').pop().toLowerCase()), type, label: text, ...(sel ? { parent: sel } : {}) }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = oView(model, view);
      if (!V) return null;
      if (from === to) return { error: 'Cannot connect an org node to itself' };
      const type = O_OBJ(line) && line.type ? line.type : defaultLineType;
      return [{ op: 'add', element: { id: oNewId(model, 'rel'), type, from, to }, view: V.id }];
    },
    remove(model, view, ids, fromModel) {
      const V = oView(model, view);
      if (!V || !O_ARR(ids).length || !fromModel) return null;
      return ids.map(id => ({ op: 'delete', id }));
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Name cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    moveTo(model, view, id, at) {
      const V = oView(model, view);
      if (!V || !O_OBJ(at)) return null;
      const cur = (V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

/* ============================================================================
   1. org.chart — Reporting + Escalation + Dotted-line Matrix
   ============================================================================ */
const ORG_CHART_RULES = {
  'org-cycle': 'solid reporting hierarchy (org.ReportsTo) must not form a cycle',
  'org-multi-manager': 'a person should have at most one primary solid-line manager',
};

function orgBoxes(model, view) {
  const I = oIndex(model, view);
  const units = new Set(I.ids.filter(id => I.N.get(id).type === 'org.Unit'));
  const kids = new Map([...units].map(u => [u, []]));
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if (n.parent && units.has(n.parent) && id !== n.parent) kids.get(n.parent).push(id);
  });
  return [...units]
    .filter(u => kids.get(u).length > 0)
    .map(u => {
      const n = I.N.get(u);
      return { id: u, label: oName(n), title: oName(n), nodeIds: kids.get(u).filter(k => !units.has(k) || kids.get(k).length === 0), ...(n.parent && units.has(n.parent) ? { parent: n.parent } : {}) };
    });
}

function orgChartLayout({ model, view, pos, memo }) {
  const I = oIndex(model, view);
  const boxes = orgBoxes(model, view);
  const boxIds = new Set(boxes.map(b => b.id));
  const P = id => (O_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids
    .filter(id => !boxIds.has(id))
    .map((id, i) => {
      const n = I.N.get(id), p = O_P(n);
      const tone = n.type === 'org.Unit' ? 'var(--um-violet)' : p.assistant ? 'var(--um-amber)' : oTone(p.tone, i);
      const d = {
        id,
        label: oName(n),
        role: O_HAS(p.title) ? String(p.title) : O_HAS(p.department) ? String(p.department) : undefined,
        type: n.type || 'org.Person',
        kind: 'file',
        shape: 'org-card',
        tone,
        col: P(id)[0],
        row: P(id)[1],
        aria: `${oNKind(n)} ${oName(n)}${O_HAS(p.title) ? ', ' + p.title : ''}`,
      };
      return { ...d, ...SHAPE['org-card'].size(d) };
    });
  const edges = I.lines.map(e => {
    const dotted = e.type === 'org.DottedLine';
    const escLine = e.type === 'org.EscalatesTo';
    const end = e.type === 'uml.CommentLink'
      ? { from: 'none', to: 'none', dashed: true }
      : dotted
        ? { from: 'none', to: 'open', dashed: true }
        : escLine
          ? { from: 'none', to: 'arrow', dashed: true }
          : { from: 'none', to: 'arrow' };
    return {
      id: e.id,
      _id: e.id,
      type: e.type || 'org.ReportsTo',
      from: e.from,
      to: e.to,
      label: O_HAS(e.label) ? String(e.label).trim() : escLine ? 'escalates' : undefined,
      style: escLine ? 'security' : e.style,
      end,
      aria: oEAria(e, oName(I.N.get(e.from) || { id: e.from }), oName(I.N.get(e.to) || { id: e.to })),
    };
  });
  const g = layoutTyped({
    nodes,
    edges,
    ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'right' ? 'right' : 'down',
    gap: 44,
    rgap: 56,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  const grid = oGrid(model, view);
  const out = {
    ...g,
    groups: [],
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      oLegend('Reporting', 'direct manager line', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-muted)" stroke-width="1.5"/>'),
      oLegend('Dotted line', 'matrix / functional', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-muted)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
      oLegend('Escalation', 'escalation path', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-rose)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
    ],
  };
  return oSnapGeo(out, grid);
}

function orgChartValidate(model, view) {
  const out = [], I = oIndex(model, view);
  const adj = new Map(), managers = new Map();
  I.lines.forEach(e => {
    if (e.type === 'org.ReportsTo' || !e.type) {
      if (!adj.has(e.from)) adj.set(e.from, []);
      adj.get(e.from).push([e.to, e]);
      managers.set(e.to, (managers.get(e.to) || 0) + 1);
    }
  });
  managers.forEach((cnt, id) => {
    if (cnt > 1) out.push({ level: 'warning', rule: 'org-multi-manager', path: I.path.get(id) || 'node', ids: [id], message: `org-multi-manager: ${oName(I.N.get(id))} has ${cnt} solid-line managers` });
  });
  const st = new Map();
  for (const id of I.ids) {
    if (st.has(id)) continue;
    const stack = [[id, 0]];
    st.set(id, 1);
    while (stack.length) {
      const top = stack[stack.length - 1], list = adj.get(top[0]) || [];
      if (top[1] >= list.length) { st.set(top[0], 2); stack.pop(); continue; }
      const [nxt, e] = list[top[1]++];
      if (st.get(nxt) === 1) {
        out.push({ level: 'error', rule: 'org-cycle', path: I.path.get(e.id) || 'edge', ids: [e.id, top[0], nxt], message: `org-cycle: reporting cycle detected through ${oName(I.N.get(nxt))}` });
      } else if (!st.has(nxt)) {
        st.set(nxt, 1);
        stack.push([nxt, 0]);
      }
    }
  }
  return out;
}

const ORG_CHART = registerDiagramType('org.chart', {
  title: 'org chart',
  pack: 'org',
  elements: [
    { type: 'org.Person', label: 'Person' },
    { type: 'org.Role', label: 'Role' },
    { type: 'org.Unit', label: 'Unit' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'org.ReportsTo', label: 'Reports to' },
    { type: 'org.DottedLine', label: 'Dotted line' },
    { type: 'org.EscalatesTo', label: 'Escalates to' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'org.Person': [{ key: 'title', label: 'Title', kind: 'text' }, { key: 'department', label: 'Department', kind: 'text' }, { key: 'assistant', label: 'Assistant', kind: 'bool' }],
    'org.Role': [{ key: 'title', label: 'Title', kind: 'text' }],
  },
  boxes: orgBoxes,
  layout: orgChartLayout,
  validate: orgChartValidate,
  rules: ORG_CHART_RULES,
  describe: (model, viewId) => {
    const V = oView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = oIndex(model, V);
    return [`${labelOr(V.title, V.id)}: an org chart of ${oPlural(I.ids.length, 'member')} and ${oPlural(I.lines.length, 'line')}.`,
      ...I.ids.map(id => `${oName(I.N.get(id))} (${oNKind(I.N.get(id)).toLowerCase()}${O_HAS(O_P(I.N.get(id)).title) ? `, ${O_P(I.N.get(id)).title}` : ''}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = oIndex(model, oView(model, view)).N.get(id);
    if (!n) return [];
    const p = O_P(n);
    return [p.title ? `Title: ${p.title}` : '', p.department ? `Dept: ${p.department}` : ''].filter(Boolean);
  },
  text: (model, view, id) => {
    const I = oIndex(model, oView(model, view));
    const e = I.E.get(id);
    return e ? `${oName(I.N.get(e.from) || { id: e.from })} -> ${oName(I.N.get(e.to) || { id: e.to })}` : '';
  },
  edits: makeOrgEdits('org.Person', 'org.ReportsTo'),
});

/* ============================================================================
   2. org.tree — N-ary Balanced Tree
   ============================================================================ */
const TREE_RULES = {
  'tree-cycle': 'a tree must not contain cycles',
  'tree-root': 'multiple disconnected roots drawn as separate trees',
};

function orgTreeLayout(model, view, { pos = {} } = {}) {
  const I = oIndex(model, view);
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
    const n = I.N.get(id), p = O_P(n);
    const d = { id, label: oName(n), role: O_HAS(p.subtitle) ? String(p.subtitle) : undefined, type: n.type || 'org.Node', k: 'file', shape: 'org-card', tone: oTone(p.tone, idx), aria: `${oNKind(n)} ${oName(n)}` };
    sized.set(id, { ...d, ...SHAPE['org-card'].size(d) });
  });
  const gx = 28, gy = 48;
  const seen = new Set();
  const span = new Map();
  const measure = (id, depth) => {
    seen.add(id);
    const n = sized.get(id);
    n.depth = depth;
    n.tone = oTone(O_P(I.N.get(id)).tone, depth);
    const kids = (children.get(id) || []).filter(k => !seen.has(k));
    kids.forEach(k => measure(k, depth + 1));
    const selfSpan = down ? n.w : n.h;
    const kidsSpan = kids.length ? kids.reduce((s, k, i) => s + span.get(k) + (i ? gx : 0), 0) : 0;
    span.set(id, Math.max(selfSpan, kidsSpan));
    n._kids = kids;
  };
  roots.forEach(r => { if (!seen.has(r)) measure(r, 0); });
  I.ids.forEach(id => { if (!seen.has(id)) measure(id, 0); });

  const nodes = [];
  const edges = [];
  let cursor = 36;
  const place = (id, bandStart, levelOffset) => {
    const n = sized.get(id);
    const pin = Array.isArray(pos[id]) ? pos[id] : null;
    const mySpan = span.get(id);
    const mid = bandStart + mySpan / 2;
    const x = down ? mid - n.w / 2 + (pin ? pin[0] * 40 : 0) : levelOffset + (pin ? pin[0] * 40 : 0);
    const y = down ? levelOffset + (pin ? pin[1] * 40 : 0) : mid - n.h / 2 + (pin ? pin[1] * 40 : 0);
    const placed = { ...n, x: r2(x), y: r2(y), col: down ? Math.round(x / 120) : n.depth, row: down ? n.depth : Math.round(y / 60) };
    nodes.push(placed);
    let kStart = bandStart + Math.max(0, (mySpan - n._kids.reduce((s, k, i) => s + span.get(k) + (i ? gx : 0), 0)) / 2);
    const nextLvl = levelOffset + (down ? n.h + gy : n.w + gy);
    n._kids.forEach(k => {
      const child = place(k, kStart, nextLvl);
      const pts = down
        ? [[r2(placed.x + placed.w / 2), r2(placed.y + placed.h)], [r2(placed.x + placed.w / 2), r2(placed.y + placed.h + gy / 2)], [r2(child.x + child.w / 2), r2(placed.y + placed.h + gy / 2)], [r2(child.x + child.w / 2), r2(child.y)]]
        : [[r2(placed.x + placed.w), r2(placed.y + placed.h / 2)], [r2(placed.x + placed.w + gy / 2), r2(placed.y + placed.h / 2)], [r2(placed.x + placed.w + gy / 2), r2(child.y + child.h / 2)], [r2(child.x), r2(child.y + child.h / 2)]];
      edges.push({ id: `${id}->${k}`, type: 'org.Branch', from: id, to: k, pts, end: { from: 'none', to: 'arrow' } });
      kStart += span.get(k) + gx;
    });
    return placed;
  };
  roots.forEach(r => {
    if (nodes.some(n => n.id === r)) return;
    place(r, cursor, 36);
    cursor += span.get(r) + 48;
  });
  I.ids.filter(id => !nodes.some(n => n.id === id)).forEach(id => {
    place(id, cursor, 36);
    cursor += span.get(id) + 48;
  });

  const grid = oGrid(model, view);
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const lineByPair = new Map();
  I.lines.forEach(e => { lineByPair.set(`${e.from}->${e.to}`, e); });
  const usedLines = new Set();
  const finalEdges = edges.map(e => {
    const m = lineByPair.get(`${e.from}->${e.to}`);
    if (m) usedLines.add(m.id);
    const s = byId[e.from], t = byId[e.to];
    return {
      ...e,
      ...(m ? { id: m.id, _id: m.id, type: m.type || e.type, label: O_HAS(m.label) ? String(m.label).trim() : undefined } : { _id: e.id }),
      s,
      t,
      p1: e.pts[0],
      p2: e.pts.at(-1),
      fs: down ? 'B' : 'R',
      ts: down ? 'T' : 'L',
      aria: oEAria(m || e, s.label, t.label),
    };
  });
  I.lines.forEach(e => {
    if (usedLines.has(e.id) || !byId[e.from] || !byId[e.to]) return;
    const s = byId[e.from], t = byId[e.to];
    const pts = [[r2(s.x + s.w / 2), r2(s.y + s.h / 2)], [r2(t.x + t.w / 2), r2(t.y + t.h / 2)]];
    finalEdges.push({
      ...e,
      _id: e.id,
      s,
      t,
      p1: pts[0],
      p2: pts[1],
      fs: 'R',
      ts: 'L',
      pts,
      label: O_HAS(e.label) ? String(e.label).trim() : undefined,
      end: { from: 'none', to: 'arrow' },
      aria: oEAria(e, s.label, t.label),
    });
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  const bounds = nodes.length ? { x: r2(x0 - 24), y: r2(y0 - 24), w: r2(x1 - x0 + 48), h: r2(y1 - y0 + 48) } : { x: 0, y: 0, w: 320, h: 200 };
  const geo = {
    nodes,
    edges: finalEdges,
    groups: [],
    families: [],
    byId,
    bounds,
    map: false,
    order: [...nodes.map(n => n.id), ...finalEdges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [oLegend('Tree node', 'balanced N-ary hierarchy', '<rect x="3" y="3" width="22" height="10" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>')],
  };
  return oSnapGeo(geo, grid);
}

function orgTreeValidate(model, view) {
  const out = [], I = oIndex(model, view);
  const visited = new Set();
  I.ids.forEach(id => {
    const chain = new Set();
    let cur = id;
    while (cur && I.on.has(cur)) {
      if (chain.has(cur)) {
        if (!visited.has(cur)) {
          visited.add(cur);
          out.push({ level: 'error', rule: 'tree-cycle', path: I.path.get(cur) || 'node', ids: [...chain], message: `tree-cycle: cycle detected at ${oName(I.N.get(cur))}` });
        }
        break;
      }
      chain.add(cur);
      cur = I.N.get(cur).parent;
    }
  });
  const roots = I.ids.filter(id => !I.N.get(id).parent || !I.on.has(I.N.get(id).parent));
  if (roots.length > 1) {
    out.push({ level: 'warning', rule: 'tree-root', path: 'view.nodeIds', ids: roots, message: `tree-root: ${roots.length} roots present` });
  }
  return out;
}

const ORG_TREE = registerDiagramType('org.tree', {
  title: 'N-ary balanced tree',
  pack: 'org',
  elements: [{ type: 'org.Node', label: 'Node' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'org.Branch', label: 'Branch' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'org.Node': [{ key: 'subtitle', label: 'Subtitle', kind: 'text' }] },
  layout: { run: orgTreeLayout, rank: false },
  validate: orgTreeValidate,
  rules: TREE_RULES,
  describe: (model, viewId) => {
    const V = oView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = oIndex(model, V);
    return [`${labelOr(V.title, V.id)}: an N-ary balanced tree of ${oPlural(I.ids.length, 'node')}.`,
      ...I.ids.map(id => `${oName(I.N.get(id))} (${oNKind(I.N.get(id)).toLowerCase()}${I.N.get(id).parent ? `, under ${I.N.get(id).parent}` : ', root'}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = oIndex(model, oView(model, view)).N.get(id);
    return n && n.parent ? [`Parent: ${n.parent}`] : ['Root'];
  },
  text: () => '',
  edits: makeOrgEdits('org.Node', 'org.Branch'),
});

/* ============================================================================
   3. org.nested — Concentric Scope / Containment
   ============================================================================ */
const NESTED_RULES = {
  'nested-cycle': 'containment scopes cannot contain themselves',
  'nested-parent': 'parent scope should reference an existing element',
};

function orgNestedLayout(model, view, { pos = {} } = {}) {
  const I = oIndex(model, view);
  const down = view.direction === 'down';
  const kids = new Map(I.ids.map(id => [id, []]));
  const roots = [];
  I.ids.forEach(id => {
    const p = I.N.get(id).parent;
    if (p && I.on.has(p) && p !== id) kids.get(p).push(id);
    else roots.push(id);
  });
  const pad = 18, head = 28, gap = 16;
  const boxes = new Map();
  const seen = new Set();
  const measure = (id, depth) => {
    seen.add(id);
    const n = I.N.get(id), ks = (kids.get(id) || []).filter(k => !seen.has(k));
    if (!ks.length) {
      const d = { id, label: oName(n), type: n.type || 'org.Member', k: 'file', shape: 'org-card', tone: oTone(O_P(n).tone, depth), aria: `${oNKind(n)} ${oName(n)}` };
      const sz = SHAPE['org-card'].size(d);
      boxes.set(id, { ...d, ...sz, isLeaf: true, depth, kids: [] });
      return;
    }
    ks.forEach(k => measure(k, depth + 1));
    let w = 0, h = 0;
    if (down) {
      w = Math.max(180, ...ks.map(k => boxes.get(k).w)) + 2 * pad;
      h = head + ks.reduce((s, k, i) => s + boxes.get(k).h + (i ? gap : 0), 0) + pad;
    } else {
      const cols = Math.min(3, ks.length);
      let rowW = 0, rowH = 0, totalH = 0, maxW = 0;
      ks.forEach((k, i) => {
        const b = boxes.get(k);
        if (i > 0 && i % cols === 0) {
          totalH += rowH + gap;
          maxW = Math.max(maxW, rowW - gap);
          rowW = 0;
          rowH = 0;
        }
        rowW += b.w + gap;
        rowH = Math.max(rowH, b.h);
      });
      maxW = Math.max(maxW, rowW - gap);
      totalH += rowH;
      w = Math.max(180, maxW + 2 * pad);
      h = head + totalH + pad;
    }
    boxes.set(id, { id, label: oName(n), title: oName(n), type: n.type || 'org.Scope', w: r2(w), h: r2(h), isLeaf: false, depth, tone: oTone(O_P(n).tone, depth), kids: ks });
  };
  roots.forEach(r => { if (!seen.has(r)) measure(r, 0); });
  I.ids.forEach(id => { if (!seen.has(id)) measure(id, 0); });

  const nodes = [], families = [];
  const place = (id, x, y) => {
    const b = boxes.get(id);
    const pin = Array.isArray(pos[id]) ? pos[id] : null;
    const px = r2(x + (pin ? pin[0] * 32 : 0)), py = r2(y + (pin ? pin[1] * 32 : 0));
    if (b.isLeaf) {
      nodes.push({ ...b, x: px, y: py, col: Math.round(px / 120), row: Math.round(py / 60) });
      return;
    }
    families.push({ id: b.id, label: b.label, title: b.title, shape: 'org-scope', depth: b.depth, tone: b.tone, parent: I.N.get(id).parent || null, nodeIds: b.kids, x: px, y: py, w: b.w, h: b.h });
    if (down) {
      let cy = py + head;
      b.kids.forEach(k => { place(k, px + pad, cy); cy += boxes.get(k).h + gap; });
    } else {
      const cols = Math.min(3, b.kids.length);
      let cx = px + pad, cy = py + head, rowH = 0;
      b.kids.forEach((k, i) => {
        if (i > 0 && i % cols === 0) { cx = px + pad; cy += rowH + gap; rowH = 0; }
        place(k, cx, cy);
        cx += boxes.get(k).w + gap;
        rowH = Math.max(rowH, boxes.get(k).h);
      });
    }
  };
  let curX = 32;
  roots.forEach(r => { place(r, curX, 32); curX += boxes.get(r).w + 28; });

  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  families.forEach(f => { byId[f.id] = f; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const pts = [[r2(s.x + s.w / 2), r2(s.y + s.h / 2)], [r2(t.x + t.w / 2), r2(t.y + t.h / 2)]];
    return { ...e, _id: e.id, s, t, p1: pts[0], p2: pts[1], fs: 'R', ts: 'L', pts, label: O_HAS(e.label) ? String(e.label).trim() : undefined, end: { from: 'none', to: 'arrow' }, aria: oEAria(e, s.label, t.label) };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  [...nodes, ...families].forEach(b => { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });
  const bounds = Number.isFinite(x0) ? { x: r2(x0 - 24), y: r2(y0 - 24), w: r2(x1 - x0 + 48), h: r2(y1 - y0 + 48) } : { x: 0, y: 0, w: 320, h: 220 };
  const geo = {
    nodes,
    edges,
    groups: [],
    families,
    byId,
    bounds,
    map: false,
    order: [...families.map(f => f.id), ...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: [...nodes, ...families].map(b => ({ after: b.id, parent: null, x: r2(b.x + b.w / 2), y: r2(b.y + b.h / 2) })),
    legend: [oLegend('Nested scope', 'concentric containment', '<rect x="3" y="2" width="22" height="12" rx="4" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><rect x="7" y="5" width="14" height="6" rx="2" fill="var(--um-panel)" stroke="var(--um-green)"/>')],
  };
  return oSnapGeo(geo, oGrid(model, view));
}

function orgNestedValidate(model, view) {
  const out = [], I = oIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), at = I.path.get(id) || 'node';
    if (n.parent && !I.N.has(n.parent)) {
      out.push({ level: 'warning', rule: 'nested-parent', path: `${at}.parent`, ids: [id], message: `nested-parent: ${oName(n)} references missing parent ${jsonText(n.parent)}` });
    }
    const seen = new Set([id]);
    for (let p = n.parent; p && I.N.has(p); p = I.N.get(p).parent) {
      if (seen.has(p)) {
        out.push({ level: 'error', rule: 'nested-cycle', path: `${at}.parent`, ids: [...seen], message: `nested-cycle: ${oName(n)} is contained inside itself` });
        break;
      }
      seen.add(p);
    }
  });
  return out;
}

const ORG_NESTED = registerDiagramType('org.nested', {
  title: 'nested concentric scopes',
  pack: 'org',
  elements: [
    { type: 'org.Scope', label: 'Scope' },
    { type: 'org.Member', label: 'Member' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'org.Link', label: 'Link' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'org.Scope': [{ key: 'tone', label: 'Tone', kind: 'text' }] },
  layout: { run: orgNestedLayout, rank: false },
  validate: orgNestedValidate,
  rules: NESTED_RULES,
  describe: (model, viewId) => {
    const V = oView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = oIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a nested containment view of ${oPlural(I.ids.length, 'element')}.`,
      ...I.ids.map(id => `${oName(I.N.get(id))} (${oNKind(I.N.get(id)).toLowerCase()}${I.N.get(id).parent ? `, inside ${I.N.get(id).parent}` : ''}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = oIndex(model, oView(model, view)).N.get(id);
    return n && n.parent ? [`Scope: ${n.parent}`] : ['Top-level scope'];
  },
  text: () => '',
  edits: makeOrgEdits('org.Member', 'org.Link'),
});

export { ORG_CHART, ORG_TREE, ORG_NESTED };
