import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { brLines } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';
import { laneBands, laneRows } from '../layout/lanes.js';

/* ---------- Process, Agile & Operations Pack (umlimator/ops) ----------
   Registers 6 process & operations diagram types:
   - ops.swimlane           Cross-Functional Handoff Lanes
   - ops.service-blueprint  Frontstage / Backstage / Line of Visibility / Support
   - ops.gantt              Milestones / Dependencies / Critical Path
   - ops.schedule-network   PERT / CPM Slack Calculation
   - ops.kanban             WIP Limits & Blocked Badges
   - ops.procedure          Stage Framework + Steps
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

const OP_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const OP_ARR = x => (Array.isArray(x) ? x : []);
const OP_HAS = x => x != null && String(x).trim() !== '';
const OP_P = x => (OP_OBJ(x && x.props) ? x.props : {});
const opPlural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
const opIdx = model => {
  const at = new Map(), edges = [];
  OP_ARR(model && model.nodes).forEach(n => { if (OP_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  OP_ARR(model && model.edges).forEach(e => { if (OP_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const opEdgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const opWord = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const opLineWord = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const opWordHook = untyped => (model, id) => {
  const n = opIdx(model).at.get(id);
  return n ? opWord(untyped, n) : null;
};
const opRowsHook = keys => (model, _view, id) => {
  const n = opIdx(model).at.get(id);
  if (!n) return null;
  const p = OP_P(n);
  const rows = keys.filter(k => p[k] != null && String(p[k]).trim() !== '').map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return rows.length ? rows : null;
};
const opTextHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...opIdx(model).edges];
  const e = edges.find(x => OP_OBJ(x) && (x.id === id || x._id === id));
  return e && OP_HAS(e.label) ? String(e.label) : null;
};
const opFreeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'op').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'op';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const opGridVal = (model, view) => (view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0);
const opSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function opSnapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: opSnap(n.x, g), y: opSnap(n.y, g), w: Math.max(g, opSnap(n.w, g)), h: Math.max(g, opSnap(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = OP_ARR(geo.families).map(f => ({ ...f, x: opSnap(f.x, g), y: opSnap(f.y, g), w: Math.max(g, opSnap(f.w, g)), h: Math.max(g, opSnap(f.h, g)) }));
  const edges = OP_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [opSnap(x, g), opSnap(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: opSnap(e.lbl.x, g), y: opSnap(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: opSnap(geo.bounds.x, g), y: opSnap(geo.bounds.y, g), w: Math.max(g, opSnap(geo.bounds.w, g)), h: Math.max(g, opSnap(geo.bounds.h, g)) };
  return { ...geo, nodes, byId, families, edges, bounds };
}
const opLeg = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const opWrap = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

const OP_CARD = { px: 12, lh: 15, sub: 10, slh: 13, padX: 12, padY: 9, minW: 132, maxW: 250 };
function opCardParts(n) {
  const max = OP_CARD.maxW - 2 * OP_CARD.padX;
  const ls = opWrap(elName(n), OP_CARD.px, max, 2);
  const tag = OP_HAS(n.tag) ? fit(String(n.tag), OP_CARD.sub, max) : '';
  const sub = OP_HAS(n.sub) ? fit(String(n.sub), OP_CARD.sub, max) : '';
  const badge = OP_HAS(n.badge) ? String(n.badge) : '';
  const bw = badge ? Math.ceil(textW(badge, 9) + 12) : 0;
  const tw = Math.max(widest(ls, l => textW(l, OP_CARD.px)), tag ? textW(tag, OP_CARD.sub) + (bw ? bw + 6 : 0) : bw, sub ? textW(sub, OP_CARD.sub) : 0);
  const w = Math.ceil(Math.min(OP_CARD.maxW, Math.max(OP_CARD.minW, tw + 2 * OP_CARD.padX)));
  const h = Math.ceil(2 * OP_CARD.padY + (tag || badge ? OP_CARD.slh + 2 : 0) + ls.length * OP_CARD.lh + (sub ? OP_CARD.slh + 2 : 0));
  return { ls, tag, sub, badge, bw, w, h };
}
SHAPE['ops-card'] = {
  size: n => { const p = opCardParts(n); return { w: p.w, h: p.h }; },
  out: boxOut(7),
  face: n => [n.y, n.y + n.h],
  inset: (n, s, t) => SHAPE.box.inset(n, s, t),
  draw(n) {
    const P = opCardParts(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-border-2)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const out = SHAPE['ops-card'].out(n);
    const max = w - 2 * OP_CARD.padX;
    let ty = y + OP_CARD.padY;
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${n.dashed ? ' stroke-dasharray="5 3"' : ''}/>`,
      `<rect x="${r2(x)}" y="${r2(y + 4)}" width="3.5" height="${r2(Math.max(8, h - 8))}" rx="1.75" fill="${accent}"/>`,
    ];
    if (P.tag || P.badge) {
      if (P.tag) parts.push(`<text x="${r2(x + OP_CARD.padX)}" y="${r2(ty + 9.5)}" class="c-st" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(fit(P.tag, 9.5, max - (P.bw ? P.bw + 6 : 0)))}</text>`);
      if (P.badge) {
        const bx = x + w - OP_CARD.padX - P.bw;
        parts.push(`<rect x="${r2(bx)}" y="${r2(ty - 1)}" width="${P.bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${accent}" stroke-width="1"/>`);
        parts.push(`<text x="${r2(bx + P.bw / 2)}" y="${r2(ty + 8.5)}" text-anchor="middle" class="badge-tx" fill="${accent}" style="font:700 8.5px var(--um-mono, monospace)">${esc(P.badge)}</text>`);
      }
      ty += OP_CARD.slh + 2;
    }
    P.ls.forEach((l, i) => {
      parts.push(`<text x="${r2(x + OP_CARD.padX)}" y="${r2(ty + 11.5)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${OP_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, OP_CARD.px, max))}</text>`);
      ty += OP_CARD.lh;
    });
    if (P.sub) parts.push(`<text x="${r2(x + OP_CARD.padX)}" y="${r2(ty + 10.5)}" class="c-sub" fill="var(--um-muted)" style="font:400 ${OP_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, OP_CARD.sub, max))}</text>`);
    return `<g class="node ops-card" data-id="${esc(n.id)}" data-shape="ops-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['ops-card'].ports = (n, side, k = 1) => portsOn(SHAPE['ops-card'], n, side, k);

SHAPE['ops-group'] = {
  titleLh: 16,
  frame: f => `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="8" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.28' : '0'}" stroke="${f.strokeVar || 'var(--um-border-2)'}"/>`
    + brLines(labelOr(f.title, elName(f))).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11.5, Math.max(24, f.w - 24)))}</text>`).join(''),
};

function opEdits(defaultNode, defaultLine) {
  return {
    add(model, view, entry, label, at) {
      const type = (entry && entry.type) || defaultNode;
      const id = opFreeId(model, type.split('.').pop());
      const sel = OP_ARR(at && at.sel).find(Boolean);
      const I = opIdx(model);
      const parent = sel && I.at.has(sel) ? sel : undefined;
      return [{ op: 'add', element: { id, type, label: OP_HAS(label) ? label : kindWord(type), ...(OP_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: view.id }];
    },
    connect(model, _view, from, to, _at, line) {
      if (from === to) return null;
      const I = opIdx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must exist' };
      const type = (line && line.type) || defaultLine;
      return [{ op: 'add', element: { id: opFreeId(model, `${from}-${to}`), type, from, to, ...(line && line.label ? { label: line.label } : {}) } }];
    },
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
  };
}

function opDrawBands(bands, turned, lineIndices = []) {
  if (!bands || !bands.length) return '';
  return `<g class="ops-bands">${bands.map((b, i) => {
    const h = b.head;
    const cx = r2(h.x + h.w / 2), cy = r2(h.y + h.h / 2);
    const rot = turned ? '' : ` transform="rotate(-90 ${cx} ${cy})"`;
    const sep = lineIndices.includes(i) ? `<path d="M${r2(b.x)} ${r2(b.y)}H${r2(b.x + b.w)}" stroke="var(--um-rose)" stroke-width="1.4" stroke-dasharray="6 4"/>` : '';
    return `<rect x="${r2(b.x)}" y="${r2(b.y)}" width="${r2(b.w)}" height="${r2(b.h)}" rx="4" fill="var(--um-lane, var(--um-panel-2))" stroke="var(--um-border)" stroke-width="1"/>`
      + `<rect x="${r2(h.x)}" y="${r2(h.y)}" width="${r2(h.w)}" height="${r2(h.h)}" rx="3" fill="var(--um-panel-2)" stroke="var(--um-border)" stroke-width="1"/>`
      + `<text x="${cx}" y="${r2(cy + 3.5)}" text-anchor="middle" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)"${rot}>${esc(fit(labelOr(b.title, elName(b)), 10.5, turned ? h.w - 10 : h.h - 10))}</text>${sep}`;
  }).join('')}</g>`;
}

/* ============================================================================
   24. ops.swimlane — Cross-Functional Handoff Lanes
   ============================================================================ */
const OP_SWIM_RULES = {
  'swimlane-assignment': 'steps belong to a swimlane when lanes are defined',
  'swimlane-handoff': 'cross-lane handoffs should name the artifact or SLA',
};
function opSwimGeo({ model, view, pos, memo }) {
  const I = opIdx(model), shown = [...new Set(OP_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const lanes = shown.filter(id => I.at.get(id).type === 'ops.Lane').map((id, i) => {
    const n = I.at.get(id);
    return { id, parent: null, order: Number.isFinite(OP_P(n).order) ? OP_P(n).order : i, title: elName(n) };
  });
  const laneSet = new Set(lanes.map(l => l.id));
  const stepIds = shown.filter(id => !laneSet.has(id));
  const laneOf = id => {
    const n = I.at.get(id);
    if (!n) return null;
    if (n.parent && laneSet.has(n.parent)) return n.parent;
    if (OP_P(n).lane && laneSet.has(OP_P(n).lane)) return OP_P(n).lane;
    return null;
  };
  const basePos = Object.fromEntries(stepIds.map((id, i) => [id, EA_POS(pos, id) || [i, 0]]));
  function EA_POS(p, id) { return OP_OBJ(p) && Array.isArray(p[id]) ? p[id] : null; }
  const lanePos = lanes.length ? laneRows(basePos, laneOf, lanes) : basePos;
  const tokMap = { 'ops.Start': '--um-green', 'ops.End': '--um-rose', 'ops.Decision': '--um-amber', 'ops.HandoffGate': '--um-violet', 'ops.Step': '--um-cyan' };
  const nodes = stepIds.map(id => {
    const n = I.at.get(id), p = OP_P(n), tok = tokMap[n.type] || '--um-cyan', cr = lanePos[id] || [0, 0];
    const d = {
      id, label: elName(n), type: n.type || 'ops.Step', k: 'backend', shape: 'ops-card',
      tag: kindWord(n.type || 'ops.Step'), badge: p.sla ? String(p.sla) : '', sub: p.duration ? String(p.duration) : '',
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 10%, var(--um-panel))`,
      col: cr[0], row: cr[1], aria: `${opWord('Step', n)} ${elName(n)}`,
    };
    return { ...d, ...SHAPE['ops-card'].size(d) };
  });
  const stepSet = new Set(stepIds);
  const edges = opEdgeList(model, view, I).filter(e => OP_OBJ(e) && typeof e.id === 'string' && stepSet.has(e.from) && stepSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = opLineWord('Handoff', e), lbl = [OP_HAS(e.label) ? e.label : '', OP_P(e).sla].filter(OP_HAS).join(' ') || undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'ops.Handoff', from: e.from, to: e.to,
      label: lbl,
      style: e.type === 'ops.Escalation' ? 'security' : undefined,
      end: { from: 'none', to: 'arrow', ...(e.type === 'ops.Escalation' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const down = view.direction === 'down';
  const g = layoutTyped({ nodes, edges, direction: down ? 'down' : 'right', gap: 52, rgap: 52, labelGaps: true, repair: false, reroute: false }, memo);
  let bands = [], bounds = g.bounds;
  if (lanes.length) {
    const lb = laneBands(g, lanes, laneOf, down, 52);
    const titleById = new Map(lanes.map(l => [l.id, l.title]));
    bands = lb.bands.map(b => ({ ...b, title: titleById.get(b.id) || b.id }));
    bounds = lb.bounds;
  }
  const legend = [
    opLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Process step', 'Activity inside lane'),
    opLeg('<path d="M2 8H19" stroke="var(--um-muted)" stroke-width="1.4"/><path d="M18 4L25 8L18 12Z" fill="var(--um-muted)"/>', 'Handoff', 'Cross-functional transfer'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return opSnapGeo({ ...g, bounds, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)], opBands: { bands, turned: down, lines: [] } }, opGridVal(model, view));
}

registerDiagramType('ops.swimlane', {
  title: 'cross-functional swimlanes',
  pack: 'ops',
  untyped: 'Step',
  untypedLine: 'Handoff',
  elements: ['ops.Lane', 'ops.Start', 'ops.Step', 'ops.Decision', 'ops.HandoffGate', 'ops.End'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'ops.Handoff', label: 'Handoff' }, { type: 'ops.Escalation', label: 'Escalation' }],
  props: {
    'ops.Lane': [{ key: 'order', label: 'Lane Order', kind: 'number' }, { key: 'role', label: 'Role', kind: 'text' }],
    'ops.Step': [{ key: 'lane', label: 'Lane ID', kind: 'text' }, { key: 'sla', label: 'SLA', kind: 'text' }, { key: 'duration', label: 'Duration', kind: 'text' }],
    'ops.Handoff': [{ key: 'sla', label: 'SLA', kind: 'text' }, { key: 'artifact', label: 'Artifact', kind: 'text' }],
  },
  flowRole: e => (!OP_OBJ(e) ? null : e.type === 'ops.Escalation' ? 'dep' : 'branch'),
  zoneOf: x => (!OP_OBJ(x) ? null : x.type === 'ops.Start' ? 'first' : x.type === 'ops.End' ? 'last' : null),
  layout: opSwimGeo,
  draw: g => ({ under: g.opBands ? opDrawBands(g.opBands.bands, g.opBands.turned, g.opBands.lines) : '', over: '' }),
  validate(model, view) {
    const out = [], I = opIdx(model), shown = new Set(OP_ARR(view && view.nodeIds));
    const lanes = new Set([...shown].filter(id => I.at.get(id)?.type === 'ops.Lane'));
    if (lanes.size) {
      OP_ARR(model && model.nodes).forEach((n, i) => {
        if (!OP_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type === 'ops.Lane') return;
        const l = n.parent && lanes.has(n.parent) ? n.parent : OP_P(n).lane && lanes.has(OP_P(n).lane) ? OP_P(n).lane : null;
        if (!l) out.push({ level: 'warning', rule: 'swimlane-assignment', path: `nodes[${i}]`, ids: [n.id], message: `swimlane-assignment: "${elName(n)}" is not assigned to a swimlane` });
      });
    }
    return out;
  },
  rules: OP_SWIM_RULES,
  word: opWordHook('Step'),
  rows: opRowsHook(['lane', 'sla', 'duration', 'role']),
  text: opTextHook(),
  describe(model, viewId) {
    const v = OP_ARR(model && model.views).find(x => OP_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = opIdx(model), ids = OP_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a swimlane process of ${opPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${opWord('Step', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: opEdits('ops.Step', 'ops.Handoff'),
});

/* ============================================================================
   25. ops.service-blueprint — Frontstage / Backstage / Line of Visibility
   ============================================================================ */
const OP_BP_TIERS = [
  ['ops.Evidence', 0, 'Physical Evidence', '--um-slate'],
  ['ops.CustomerAction', 1, 'Customer Actions', '--um-cyan'],
  ['ops.FrontstageAction', 2, 'Frontstage (Onstage)', '--um-green'],
  ['ops.BackstageAction', 3, 'Backstage', '--um-amber'],
  ['ops.SupportProcess', 4, 'Support Processes', '--um-violet'],
];
const OP_BP_RULES = {
  'blueprint-failpoint': 'fail points identify a mitigation or recovery path',
  'blueprint-layers': 'blueprint steps follow service blueprint tiers',
};
function opBlueprintGeo({ model, view, pos, memo }) {
  const I = opIdx(model), shown = [...new Set(OP_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const tierOf = id => {
    const t = I.at.get(id)?.type;
    const hit = OP_BP_TIERS.find(x => x[0] === t);
    return hit ? hit : ['ops.FrontstageAction', 2, 'Frontstage (Onstage)', '--um-green'];
  };
  const lanes = OP_BP_TIERS.filter(([, , ,], idx) => shown.some(id => tierOf(id)[1] === idx))
    .map(([t, idx, title]) => ({ id: `tier:${idx}`, parent: null, order: idx, title }));
  const laneOf = id => `tier:${tierOf(id)[1]}`;
  const basePos = Object.fromEntries(shown.map((id, i) => [id, OP_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [i, 0]]));
  const lanePos = lanes.length ? laneRows(basePos, laneOf, lanes) : basePos;
  const nodes = shown.map(id => {
    const n = I.at.get(id), m = tierOf(id), p = OP_P(n), tok = m[3], cr = lanePos[id] || [0, 0];
    const d = {
      id, label: elName(n), type: n.type || 'ops.FrontstageAction', k: 'backend', shape: 'ops-card',
      tag: m[2].toUpperCase(), badge: p.failPoint ? 'FAIL!' : p.duration || '',
      sub: p.touchpoint || p.system || '',
      strokeVar: `var(${p.failPoint ? '--um-rose' : tok})`, accentVar: `var(${p.failPoint ? '--um-rose' : tok})`,
      fillVar: `color-mix(in srgb, var(${p.failPoint ? '--um-rose' : tok}) 11%, var(--um-panel))`,
      col: cr[0], row: cr[1], aria: `${opWord('Frontstage Action', n)} ${elName(n)} (${m[2]})`,
    };
    return { ...d, ...SHAPE['ops-card'].size(d) };
  });
  const edges = opEdgeList(model, view, I).filter(e => OP_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = opLineWord('Interaction', e), lbl = OP_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'ops.Interaction', from: e.from, to: e.to,
      label: lbl,
      style: e.type === 'ops.FailPoint' ? 'security' : undefined,
      end: { from: 'none', to: 'arrow', ...(e.type === 'ops.SupportFlow' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: 'right', gap: 52, rgap: 52, labelGaps: true, repair: false, reroute: false }, memo);
  const lb = lanes.length ? laneBands(g, lanes, laneOf, false, 52) : { bands: [], bounds: g.bounds };
  const titleById = new Map(lanes.map(l => [l.id, l.title]));
  const bands = lb.bands.map(b => ({ ...b, title: titleById.get(b.id) || b.id }));
  const visLines = bands.map((b, i) => (b.id === 'tier:2' || b.id === 'tier:3' || b.id === 'tier:4' ? i : -1)).filter(i => i > 0);
  const legend = [
    opLeg('<path d="M2 8H26" stroke="var(--um-rose)" stroke-width="1.4" stroke-dasharray="4 2"/>', 'Line of Visibility', 'Separates frontstage from backstage/support'),
    opLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Frontstage', 'Visible customer interaction'),
    opLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'Backstage', 'Internal action behind line of visibility'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return opSnapGeo({ ...g, bounds: lb.bounds, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)], opBands: { bands, turned: false, lines: visLines } }, opGridVal(model, view));
}

registerDiagramType('ops.service-blueprint', {
  title: 'service blueprint',
  pack: 'ops',
  untyped: 'Frontstage Action',
  untypedLine: 'Interaction',
  elements: OP_BP_TIERS.map(([type, , label]) => ({ type, label })),
  lines: [{ type: 'ops.Interaction', label: 'Interaction' }, { type: 'ops.SupportFlow', label: 'Support Flow' }, { type: 'ops.FailPoint', label: 'Fail Point' }],
  props: {
    'ops.FrontstageAction': [{ key: 'touchpoint', label: 'Touchpoint', kind: 'text' }, { key: 'failPoint', label: 'Fail Point', kind: 'bool' }],
    'ops.BackstageAction': [{ key: 'system', label: 'System', kind: 'text' }, { key: 'failPoint', label: 'Fail Point', kind: 'bool' }],
  },
  flowRole: e => (!OP_OBJ(e) ? null : e.type === 'ops.SupportFlow' ? 'dep' : 'branch'),
  zoneOf: x => (!OP_OBJ(x) ? null : x.type === 'ops.CustomerAction' ? 'first' : x.type === 'ops.SupportProcess' ? 'under' : null),
  layout: opBlueprintGeo,
  draw: g => ({ under: g.opBands ? opDrawBands(g.opBands.bands, false, g.opBands.lines) : '', over: '' }),
  validate(model, view) {
    const out = [], I = opIdx(model), shown = new Set(OP_ARR(view && view.nodeIds));
    const hasOut = new Set(I.edges.filter(e => !isGone(e) && shown.has(e.from)).map(e => e.from));
    OP_ARR(model && model.nodes).forEach((n, i) => {
      if (!OP_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if (OP_P(n).failPoint && !hasOut.has(n.id)) out.push({ level: 'warning', rule: 'blueprint-failpoint', path: `nodes[${i}]`, ids: [n.id], message: `blueprint-failpoint: fail point "${elName(n)}" has no recovery/mitigation flow` });
    });
    return out;
  },
  rules: OP_BP_RULES,
  word: opWordHook('Frontstage Action'),
  rows: opRowsHook(['touchpoint', 'system', 'failPoint']),
  text: opTextHook(),
  describe(model, viewId) {
    const v = OP_ARR(model && model.views).find(x => OP_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = opIdx(model), ids = OP_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a service blueprint of ${opPlural(ids.length, 'touchpoint')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${opWord('Frontstage Action', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: opEdits('ops.FrontstageAction', 'ops.Interaction'),
});

/* ============================================================================
   26 & 27. Shared CPM / PERT Solver + ops.gantt + ops.schedule-network
   ============================================================================ */
function opSolveCpm(ids, edges, durOf) {
  const preds = new Map(ids.map(id => [id, []])), succs = new Map(ids.map(id => [id, []])), indeg = new Map(ids.map(id => [id, 0]));
  edges.forEach(e => {
    if (!preds.has(e.from) || !preds.has(e.to) || e.from === e.to) return;
    const lag = Number.isFinite(Number(OP_P(e).lag)) ? Number(OP_P(e).lag) : 0;
    succs.get(e.from).push({ to: e.to, lag });
    preds.get(e.to).push({ from: e.from, lag });
    indeg.set(e.to, indeg.get(e.to) + 1);
  });
  const q = ids.filter(id => indeg.get(id) === 0), order = [];
  for (let i = 0; i < q.length; i++) {
    const u = q[i]; order.push(u);
    succs.get(u).forEach(({ to }) => {
      indeg.set(to, indeg.get(to) - 1);
      if (indeg.get(to) === 0) q.push(to);
    });
  }
  const hasCycle = order.length < ids.length;
  const es = new Map(), ef = new Map();
  (hasCycle ? ids : order).forEach(id => {
    const ps = preds.get(id) || [];
    const s = ps.length ? Math.max(0, ...ps.map(p => (ef.get(p.from) ?? 0) + p.lag)) : 0;
    es.set(id, s);
    ef.set(id, s + Math.max(0, durOf(id)));
  });
  const projectEnd = Math.max(0, ...[...ef.values()]);
  const ls = new Map(), lf = new Map();
  (hasCycle ? [...ids].reverse() : [...order].reverse()).forEach(id => {
    const ss = succs.get(id) || [];
    const f = ss.length ? Math.min(...ss.map(s => (ls.get(s.to) ?? projectEnd) - s.lag)) : projectEnd;
    lf.set(id, f);
    ls.set(id, f - Math.max(0, durOf(id)));
  });
  const slack = new Map(ids.map(id => [id, r2((ls.get(id) ?? 0) - (es.get(id) ?? 0))]));
  return { hasCycle, order, es, ef, ls, lf, slack, projectEnd };
}

SHAPE['ops-gantt-bar'] = {
  draw(n) {
    const { x, y, w, h } = n;
    const col = n.critical ? 'var(--um-rose)' : 'var(--um-cyan)';
    if (n.milestone) {
      const cx = x + w / 2, cy = y + h / 2, r = 9;
      return `<g class="node ops-gantt-bar" data-id="${esc(n.id)}" data-shape="ops-gantt-bar" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
        + `<path d="M${r2(cx)} ${r2(cy - r)}L${r2(cx + r)} ${r2(cy)}L${r2(cx)} ${r2(cy + r)}L${r2(cx - r)} ${r2(cy)}Z" class="n-mask"/>`
        + `<path d="M${r2(cx)} ${r2(cy - r)}L${r2(cx + r)} ${r2(cy)}L${r2(cx)} ${r2(cy + r)}L${r2(cx - r)} ${r2(cy)}Z" class="n-body" fill="color-mix(in srgb, ${col} 25%, var(--um-panel))" stroke="${col}" stroke-width="1.6"/>`
        + `</g>`;
    }
    const progW = n.progress > 0 ? Math.min(w, w * (n.progress / 100)) : 0;
    return `<g class="node ops-gantt-bar" data-id="${esc(n.id)}" data-shape="ops-gantt-bar" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="5" class="n-mask"/>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="5" class="n-body" fill="color-mix(in srgb, ${col} 16%, var(--um-panel))" stroke="${col}" stroke-width="1.4"/>`
      + (progW > 2 ? `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(progW)}" height="${r2(h)}" rx="5" fill="${col}" opacity="0.28"/>` : '')
      + (w >= 44 ? `<text x="${r2(x + 8)}" y="${r2(y + h / 2 + 3.5)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 10.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 10.5, w - 16))}</text>` : '')
      + `</g>`;
  },
};

function opGanttGeo({ model, view, pos }) {
  const I = opIdx(model), shown = [...new Set(OP_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const edges = opEdgeList(model, view, I).filter(e => OP_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const durOf = id => {
    const n = I.at.get(id), p = OP_P(n);
    if (n.type === 'ops.Milestone') return 0;
    return Number.isFinite(Number(p.duration)) ? Math.max(1, Number(p.duration)) : 2;
  };
  const cpm = opSolveCpm(shown, edges, durOf);
  const ord = (a, b) => {
    const pa = OP_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null, pb = OP_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[1] - pb[1]) || (pa[0] - pb[0]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  const ordered = [...shown].sort(ord);
  const startOf = id => (Number.isFinite(Number(OP_P(I.at.get(id)).start)) ? Number(OP_P(I.at.get(id)).start) : (cpm.es.get(id) ?? 0));
  const maxT = Math.max(10, ...ordered.map(id => startOf(id) + durOf(id)));
  const padL = 176, padT = 44, rowH = 34, barH = 22, unitW = Math.max(18, Math.min(36, 440 / maxT));
  const nodes = [], rowLabels = [];
  ordered.forEach((id, r) => {
    const n = I.at.get(id), p = OP_P(n), st = startOf(id), dur = durOf(id), ms = n.type === 'ops.Milestone' || dur === 0;
    const crit = p.critical === true || (!cpm.hasCycle && cpm.slack.get(id) === 0);
    const x = padL + st * unitW - (ms ? 10 : 0);
    const w = ms ? 20 : Math.max(24, dur * unitW);
    const y = padT + r * rowH + (rowH - barH) / 2;
    nodes.push({
      id, label: elName(n), type: n.type || 'ops.Task', k: 'backend', shape: 'ops-gantt-bar',
      milestone: ms, critical: crit, progress: Number(p.progress) || 0,
      x: r2(x), y: r2(y), w: r2(w), h: barH, col: Math.round(st), row: r,
      aria: `${opWord('Task', n)} ${elName(n)}, start ${st}, duration ${dur}${crit ? ', critical path' : ''}`,
    });
    rowLabels.push({ x: 16, y: r2(y + barH / 2 + 4), text: elName(n), crit });
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const depEdges = edges.map(e => {
    const s = byId[e.from], t = byId[e.to], lw = opLineWord('Dependency', e), lbl = OP_HAS(e.label) ? String(e.label) : undefined;
    const p1 = [s.x + s.w, s.y + s.h / 2], p2 = [t.x, t.y + t.h / 2];
    const midX = r2(Math.min(p2[0] - 8, p1[0] + 10));
    const pts = p2[0] >= p1[0] + 12 ? [p1, [midX, p1[1]], [midX, p2[1]], p2] : [p1, [p1[0] + 10, p1[1]], [p1[0] + 10, (p1[1] + p2[1]) / 2], [p2[0] - 10, (p1[1] + p2[1]) / 2], [p2[0] - 10, p2[1]], p2];
    return {
      id: e.id, _id: e.id, type: e.type || 'ops.Dependency', from: e.from, to: e.to, s, t, fs: 'R', ts: 'L', p1, p2, pts,
      label: lbl,
      style: s.critical && t.critical ? 'security' : undefined,
      end: { from: 'none', to: 'arrow' }, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(s)} to ${elName(t)}`,
    };
  });
  const chartW = padL + Math.ceil(maxT) * unitW + 40;
  const chartH = padT + Math.max(1, ordered.length) * rowH + 24;
  const bounds = { x: 0, y: 0, w: r2(chartW), h: r2(chartH) };
  const legend = [
    opLeg('<rect x="3" y="3" width="22" height="10" rx="3" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', 'Critical path', 'Zero float/slack tasks'),
    opLeg('<rect x="3" y="3" width="22" height="10" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Task', 'Scheduled work item'),
    opLeg('<path d="M14 2L20 8L14 14L8 8Z" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Milestone', 'Zero-duration checkpoint'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return opSnapGeo({ nodes, edges: depEdges, groups: [], families: [], lanes: [], byId, bounds, map: false, slots, legend, order: [...ordered, ...depEdges.map(e => e.id)], gantt: { padL, padT, rowH, unitW, maxT: Math.ceil(maxT), rowLabels, totalH: chartH } }, opGridVal(model, view));
}

registerDiagramType('ops.gantt', {
  title: 'Gantt schedule & critical path',
  pack: 'ops',
  untyped: 'Task',
  untypedLine: 'Dependency',
  elements: [{ type: 'ops.Phase', label: 'Phase' }, { type: 'ops.Task', label: 'Task' }, { type: 'ops.Milestone', label: 'Milestone' }],
  lines: [{ type: 'ops.Dependency', label: 'Dependency', props: { kind: 'FS', lag: 0 } }],
  props: {
    'ops.Task': [{ key: 'start', label: 'Start', kind: 'number' }, { key: 'duration', label: 'Duration', kind: 'number' }, { key: 'progress', label: 'Progress (%)', kind: 'number' }, { key: 'assignee', label: 'Assignee', kind: 'text' }],
    'ops.Milestone': [{ key: 'start', label: 'At', kind: 'number' }],
    'ops.Dependency': [{ key: 'kind', label: 'Type', kind: 'enum', options: ['FS', 'SS', 'FF', 'SF'] }, { key: 'lag', label: 'Lag', kind: 'number' }],
  },
  layout: opGanttGeo,
  draw(g) {
    if (!g.gantt) return { under: '', over: '' };
    const { padL, padT, rowH, unitW, maxT, rowLabels, totalH } = g.gantt;
    const cols = [];
    for (let t = 0; t <= maxT; t++) {
      const x = r2(padL + t * unitW);
      cols.push(`<path d="M${x} ${padT - 12}V${r2(totalH - 12)}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="2 3"/>`);
      if (t % Math.max(1, Math.ceil(maxT / 12)) === 0) cols.push(`<text x="${x}" y="${padT - 16}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">T${t}</text>`);
    }
    const rows = rowLabels.map((l, i) => `<path d="M12 ${r2(padT + (i + 1) * rowH)}H${r2(padL + maxT * unitW + 20)}" stroke="var(--um-border)" stroke-width="0.6"/>`
      + `<text x="${l.x}" y="${l.y}" fill="${l.crit ? 'var(--um-rose)' : 'var(--um-text)'}" style="font:${l.crit ? 600 : 500} 11px var(--um-sans, sans-serif)">${esc(fit(l.text, 11, padL - 26))}</text>`).join('');
    return { under: `<g class="ops-gantt-grid">${cols.join('')}${rows}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = opIdx(model), shown = new Set(OP_ARR(view && view.nodeIds));
    const edges = I.edges.filter(e => !isGone(e) && shown.has(e.from) && shown.has(e.to));
    const cpm = opSolveCpm([...shown].filter(id => I.at.has(id)), edges, id => Number(OP_P(I.at.get(id)).duration) || 1);
    if (cpm.hasCycle) out.push({ level: 'error', rule: 'gantt-cycle', path: 'edges', ids: [...shown], message: 'gantt-cycle: dependency cycle prevents critical path calculation' });
    OP_ARR(model && model.nodes).forEach((n, i) => {
      if (!OP_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = OP_P(n);
      if (p.duration != null && !(typeof p.duration === 'number' && p.duration >= 0)) out.push({ level: 'error', rule: 'gantt-duration', path: `nodes[${i}].props.duration`, ids: [n.id], message: `gantt-duration: "${elName(n)}" duration must be >= 0` });
    });
    return out;
  },
  rules: { 'gantt-cycle': 'Gantt dependencies must form an acyclic DAG', 'gantt-duration': 'task duration must be >= 0' },
  word: opWordHook('Task'),
  rows: opRowsHook(['start', 'duration', 'progress', 'assignee']),
  text: opTextHook(),
  describe(model, viewId) {
    const v = OP_ARR(model && model.views).find(x => OP_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = opIdx(model), ids = OP_ARR(v.nodeIds).filter(id => I.at.has(id));
    const edges = opEdgeList(model, v, I).filter(e => OP_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    const cpm = opSolveCpm(ids, edges, id => I.at.get(id).type === 'ops.Milestone' ? 0 : (Number(OP_P(I.at.get(id)).duration) || 1));
    return [`${labelOr(v.title, v.id)}: a Gantt schedule of ${opPlural(ids.length, 'item')} (total duration ${r2(cpm.projectEnd)}).`,
      ...ids.map(id => { const n = I.at.get(id); return `${opWord('Task', n)} ${elName(n)}: ES=${r2(cpm.es.get(id))}, EF=${r2(cpm.ef.get(id))}, slack=${r2(cpm.slack.get(id))}.`; })].join('\n');
  },
  edits: opEdits('ops.Task', 'ops.Dependency'),
});

/* ============================================================================
   27. ops.schedule-network — PERT / CPM Slack Calculation
   ============================================================================ */
SHAPE['ops-pert'] = {
  size: n => ({ w: Math.max(146, Math.ceil(textW(elName(n), 12) + 28)), h: 66 }),
  out: boxOut(6),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const { x, y, w, h } = n, col = n.critical ? 'var(--um-rose)' : 'var(--um-cyan)';
    const third = w / 3, r1 = y + 20, r2y = y + 46;
    return `<g class="node ops-pert" data-id="${esc(n.id)}" data-shape="ops-pert" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-mask"/>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="6" class="n-body" fill="color-mix(in srgb, ${col} 9%, var(--um-panel))" stroke="${col}"/>`
      + `<path d="M${r2(x)} ${r2(r1)}H${r2(x + w)}M${r2(x)} ${r2(r2y)}H${r2(x + w)}M${r2(x + third)} ${r2(y)}V${r2(r1)}M${r2(x + 2 * third)} ${r2(y)}V${r2(r1)}M${r2(x + third)} ${r2(r2y)}V${r2(y + h)}M${r2(x + 2 * third)} ${r2(r2y)}V${r2(y + h)}" stroke="${col}" stroke-width="0.9"/>`
      + `<text x="${r2(x + third / 2)}" y="${r2(y + 13.5)}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${n.es}</text>`
      + `<text x="${r2(x + third * 1.5)}" y="${r2(y + 13.5)}" text-anchor="middle" fill="var(--um-text)" style="font:700 9.5px var(--um-mono, monospace)">D:${n.dur}</text>`
      + `<text x="${r2(x + third * 2.5)}" y="${r2(y + 13.5)}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${n.ef}</text>`
      + `<text x="${r2(x + w / 2)}" y="${r2(y + 37)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12px var(--um-sans, sans-serif)">${esc(fit(elName(n), 12, w - 16))}</text>`
      + `<text x="${r2(x + third / 2)}" y="${r2(y + 59.5)}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${n.ls}</text>`
      + `<text x="${r2(x + third * 1.5)}" y="${r2(y + 59.5)}" text-anchor="middle" fill="${col}" style="font:700 9.5px var(--um-mono, monospace)">S:${n.slack}</text>`
      + `<text x="${r2(x + third * 2.5)}" y="${r2(y + 59.5)}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${n.lf}</text>`
      + `</g>`;
  },
};
SHAPE['ops-pert'].ports = (n, side, k = 1) => portsOn(SHAPE['ops-pert'], n, side, k);

function opPertDur(n) {
  const p = OP_P(n);
  if (n.type === 'ops.StartMilestone' || n.type === 'ops.EndMilestone') return 0;
  if (Number.isFinite(Number(p.optimistic)) && Number.isFinite(Number(p.mostLikely)) && Number.isFinite(Number(p.pessimistic))) {
    return r2((Number(p.optimistic) + 4 * Number(p.mostLikely) + Number(p.pessimistic)) / 6);
  }
  return Number.isFinite(Number(p.duration)) ? Math.max(0, Number(p.duration)) : 1;
}
function opPertGeo({ model, view, pos, memo }) {
  const I = opIdx(model), shown = [...new Set(OP_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const rawEdges = opEdgeList(model, view, I).filter(e => OP_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const cpm = opSolveCpm(shown, rawEdges, id => opPertDur(I.at.get(id)));
  const P = id => (OP_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), dur = opPertDur(n), slack = cpm.slack.get(id) ?? 0, crit = !cpm.hasCycle && slack === 0;
    const d = {
      id, label: elName(n), type: n.type || 'ops.Activity', k: 'backend', shape: 'ops-pert',
      es: r2(cpm.es.get(id) ?? 0), ef: r2(cpm.ef.get(id) ?? 0), ls: r2(cpm.ls.get(id) ?? 0), lf: r2(cpm.lf.get(id) ?? 0),
      dur, slack, critical: crit, col: P(id)[0], row: P(id)[1],
      aria: `${opWord('Activity', n)} ${elName(n)}: duration ${dur}, ES ${r2(cpm.es.get(id) ?? 0)}, EF ${r2(cpm.ef.get(id) ?? 0)}, slack ${slack}${crit ? ', critical' : ''}`,
    };
    return { ...d, ...SHAPE['ops-pert'].size(d) };
  });
  const edges = rawEdges.map(e => {
    const sc = cpm.slack.get(e.from) === 0, tc = cpm.slack.get(e.to) === 0, lw = opLineWord('Precedence', e);
    const lbl = OP_HAS(e.label) ? String(e.label) : (OP_P(e).lag ? `+${OP_P(e).lag}` : undefined);
    return {
      id: e.id, _id: e.id, type: e.type || 'ops.Precedence', from: e.from, to: e.to,
      label: lbl,
      style: !cpm.hasCycle && sc && tc ? 'security' : undefined,
      end: { from: 'none', to: 'arrow' }, cut: 220,
      aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    opLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', 'Critical path', 'Slack S:0 activities'),
    opLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Float activity', 'Slack S > 0'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return opSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, opGridVal(model, view));
}

registerDiagramType('ops.schedule-network', {
  title: 'PERT / CPM schedule network',
  pack: 'ops',
  untyped: 'Activity',
  untypedLine: 'Precedence',
  elements: [{ type: 'ops.StartMilestone', label: 'Start Milestone' }, { type: 'ops.Activity', label: 'Activity' }, { type: 'ops.EndMilestone', label: 'End Milestone' }],
  lines: [{ type: 'ops.Precedence', label: 'Precedence', props: { lag: 0 } }],
  props: {
    'ops.Activity': [{ key: 'duration', label: 'Duration', kind: 'number' }, { key: 'optimistic', label: 'Optimistic (O)', kind: 'number' }, { key: 'mostLikely', label: 'Most Likely (M)', kind: 'number' }, { key: 'pessimistic', label: 'Pessimistic (P)', kind: 'number' }],
    'ops.Precedence': [{ key: 'lag', label: 'Lag', kind: 'number' }],
  },
  flowRole: () => 'branch',
  zoneOf: x => (!OP_OBJ(x) ? null : x.type === 'ops.StartMilestone' ? 'first' : x.type === 'ops.EndMilestone' ? 'last' : null),
  layout: opPertGeo,
  validate(model, view) {
    const out = [], I = opIdx(model), shown = new Set(OP_ARR(view && view.nodeIds));
    const edges = I.edges.filter(e => !isGone(e) && shown.has(e.from) && shown.has(e.to));
    const cpm = opSolveCpm([...shown].filter(id => I.at.has(id)), edges, id => opPertDur(I.at.get(id)));
    if (cpm.hasCycle) out.push({ level: 'error', rule: 'pert-cycle', path: 'edges', ids: [...shown], message: 'pert-cycle: schedule network contains a cycle' });
    OP_ARR(model && model.nodes).forEach((n, i) => {
      if (!OP_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = OP_P(n);
      if (p.optimistic != null && p.mostLikely != null && p.pessimistic != null && (p.optimistic > p.mostLikely || p.mostLikely > p.pessimistic)) {
        out.push({ level: 'warning', rule: 'pert-estimates', path: `nodes[${i}].props`, ids: [n.id], message: `pert-estimates: "${elName(n)}" PERT estimates should satisfy O <= M <= P` });
      }
    });
    return out;
  },
  rules: { 'pert-cycle': 'schedule network must be a DAG', 'pert-estimates': 'PERT estimates satisfy Optimistic <= Most Likely <= Pessimistic' },
  word: opWordHook('Activity'),
  rows: opRowsHook(['duration', 'optimistic', 'mostLikely', 'pessimistic']),
  text: opTextHook(),
  describe(model, viewId) {
    const v = OP_ARR(model && model.views).find(x => OP_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = opIdx(model), ids = OP_ARR(v.nodeIds).filter(id => I.at.has(id));
    const edges = opEdgeList(model, v, I).filter(e => OP_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    const cpm = opSolveCpm(ids, edges, id => opPertDur(I.at.get(id)));
    return [`${labelOr(v.title, v.id)}: a PERT/CPM network of ${opPlural(ids.length, 'activity')} (critical duration ${r2(cpm.projectEnd)}).`,
      ...ids.map(id => { const n = I.at.get(id); return `${opWord('Activity', n)} ${elName(n)}: ES=${r2(cpm.es.get(id))}, EF=${r2(cpm.ef.get(id))}, LS=${r2(cpm.ls.get(id))}, LF=${r2(cpm.lf.get(id))}, slack=${r2(cpm.slack.get(id))}.`; })].join('\n');
  },
  edits: opEdits('ops.Activity', 'ops.Precedence'),
});

/* ============================================================================
   28. ops.kanban — WIP Limits & Blocked Badges
   ============================================================================ */
const OP_PRIO_TOK = { urgent: '--um-rose', high: '--um-orange', medium: '--um-amber', low: '--um-cyan' };
const OP_KAN_RULES = {
  'kanban-wip': 'column card count must not exceed WIP limit',
  'kanban-blocked-reason': 'blocked cards specify a blockedReason',
};
function opKanbanGeo({ model, view, pos }) {
  const I = opIdx(model), shown = [...new Set(OP_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const cols = shown.filter(id => I.at.get(id).type === 'ops.Column');
  const cards = shown.filter(id => I.at.get(id).type !== 'ops.Column');
  const ord = (a, b) => {
    const oa = OP_P(I.at.get(a)).order, ob = OP_P(I.at.get(b)).order;
    if (Number.isFinite(oa) && Number.isFinite(ob) && oa !== ob) return oa - ob;
    const pa = OP_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null, pb = OP_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[1] - pb[1]) || (pa[0] - pb[0]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  cols.sort(ord);
  const colList = cols.length ? cols : ['__backlog'];
  const byCol = new Map(colList.map(c => [c, []]));
  cards.forEach(cid => {
    const n = I.at.get(cid), target = n.parent && byCol.has(n.parent) ? n.parent : OP_P(n).column && byCol.has(OP_P(n).column) ? OP_P(n).column : colList[0];
    byCol.get(target).push(cid);
  });
  const colW = 200, pad = 12, headH = 34, cardW = colW - 2 * pad, cardGap = 10, colGap = 20;
  const nodes = [], families = [], order = [];
  let maxColH = 180;
  colList.forEach((colId, ci) => {
    const cn = colId === '__backlog' ? null : I.at.get(colId);
    const list = (byCol.get(colId) || []).slice().sort(ord);
    const wip = cn && Number.isFinite(OP_P(cn).wipLimit) ? OP_P(cn).wipLimit : null;
    const overWip = wip != null && list.length > wip;
    const fx = 24 + ci * (colW + colGap), fy = 24;
    let cy = fy + headH + pad;
    list.forEach((cid, ri) => {
      const n = I.at.get(cid), p = OP_P(n), prio = String(p.priority || 'medium').toLowerCase();
      const blocked = p.blocked === true, tok = blocked ? '--um-rose' : (OP_PRIO_TOK[prio] || '--um-cyan');
      const d = {
        id: cid, label: elName(n), type: n.type || 'ops.Card', k: 'backend', shape: 'ops-card',
        tag: blocked ? 'BLOCKED' : prio.toUpperCase(),
        badge: p.points != null ? `${p.points}pt` : '',
        sub: blocked && OP_HAS(p.blockedReason) ? String(p.blockedReason) : OP_HAS(p.assignee) ? String(p.assignee) : '',
        strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
        dashed: blocked,
        aria: `${opWord('Card', n)} ${elName(n)}${blocked ? ', blocked' : ''}${p.assignee ? `, assigned to ${p.assignee}` : ''}`,
      };
      const sz = SHAPE['ops-card'].size(d);
      nodes.push({ ...d, x: fx + pad, y: cy, w: cardW, h: sz.h, col: ci, row: ri });
      order.push(cid);
      cy += sz.h + cardGap;
    });
    const fh = Math.max(180, cy - fy + pad);
    if (fh > maxColH) maxColH = fh;
    if (cn) {
      families.push({
        id: colId, label: elName(cn),
        title: `${elName(cn)} (${list.length}${wip != null ? `/${wip}` : ''})${overWip ? ' WIP!' : ''}`,
        nodeIds: list, shape: 'ops-group',
        strokeVar: overWip ? 'var(--um-rose)' : 'var(--um-border-2)',
        fillVar: overWip ? 'var(--um-rose-f)' : 'var(--um-panel-2)',
        x: fx, y: fy, w: colW, h: fh,
        aria: `Kanban column ${elName(cn)}, ${list.length} cards${wip != null ? `, WIP limit ${wip}` : ''}`,
      });
      order.push(colId);
    }
  });
  families.forEach(f => { f.h = maxColH; });
  const bounds = { x: 0, y: 0, w: r2(24 + colList.length * (colW + colGap) + 12), h: r2(24 + maxColH + 24) };
  const legend = [
    opLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4" stroke-dasharray="3 2"/>', 'Blocked / Over WIP', 'Blocked card or WIP limit exceeded'),
    opLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Active card', 'Work item within WIP limit'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return opSnapGeo({ nodes, edges: [], groups: [], families, lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order }, opGridVal(model, view));
}

registerDiagramType('ops.kanban', {
  title: 'Kanban WIP board',
  pack: 'ops',
  untyped: 'Card',
  untypedLine: null,
  elements: [{ type: 'ops.Column', label: 'Column' }, { type: 'ops.Card', label: 'Card' }],
  lines: [{ type: 'ops.BlockedBy', label: 'Blocked By' }, { type: 'ops.Related', label: 'Related' }],
  props: {
    'ops.Column': [{ key: 'order', label: 'Order', kind: 'number' }, { key: 'wipLimit', label: 'WIP Limit', kind: 'number' }],
    'ops.Card': [
      { key: 'priority', label: 'Priority', kind: 'enum', options: ['low', 'medium', 'high', 'urgent'] },
      { key: 'blocked', label: 'Blocked', kind: 'bool' },
      { key: 'blockedReason', label: 'Blocked Reason', kind: 'text' },
      { key: 'assignee', label: 'Assignee', kind: 'text' },
      { key: 'points', label: 'Story Points', kind: 'number' },
    ],
  },
  boxes: (model, view) => {
    const I = opIdx(model), shown = new Set(OP_ARR(view && view.nodeIds));
    return [...shown].filter(id => I.at.get(id)?.type === 'ops.Column').map(id => ({
      id, label: elName(I.at.get(id)), title: elName(I.at.get(id)),
      nodeIds: [...shown].filter(cid => I.at.get(cid)?.parent === id), shape: 'ops-group',
    }));
  },
  layout: opKanbanGeo,
  validate(model, view) {
    const out = [], I = opIdx(model), shown = new Set(OP_ARR(view && view.nodeIds));
    const counts = new Map();
    OP_ARR(model && model.nodes).forEach((n, i) => {
      if (!OP_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if (n.type === 'ops.Column') { counts.set(n.id, counts.get(n.id) || 0); return; }
      const colId = n.parent || OP_P(n).column;
      if (colId) counts.set(colId, (counts.get(colId) || 0) + 1);
      if (OP_P(n).blocked === true && !OP_HAS(OP_P(n).blockedReason)) {
        out.push({ level: 'warning', rule: 'kanban-blocked-reason', path: `nodes[${i}].props.blockedReason`, ids: [n.id], message: `kanban-blocked-reason: blocked card "${elName(n)}" has no blockedReason` });
      }
    });
    OP_ARR(model && model.nodes).forEach((n, i) => {
      if (!OP_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'ops.Column') return;
      const wip = OP_P(n).wipLimit, cnt = counts.get(n.id) || 0;
      if (Number.isFinite(wip) && cnt > wip) out.push({ level: 'warning', rule: 'kanban-wip', path: `nodes[${i}].props.wipLimit`, ids: [n.id], message: `kanban-wip: column "${elName(n)}" has ${cnt} cards exceeding WIP limit ${wip}` });
    });
    return out;
  },
  rules: OP_KAN_RULES,
  word: opWordHook('Card'),
  rows: opRowsHook(['priority', 'blocked', 'blockedReason', 'assignee', 'points', 'wipLimit']),
  text: opTextHook(),
  describe(model, viewId) {
    const v = OP_ARR(model && model.views).find(x => OP_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = opIdx(model), ids = OP_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Kanban board of ${opPlural(ids.length, 'item')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${opWord('Card', n)} ${elName(n)}${OP_P(n).blocked ? ' [BLOCKED]' : ''}.`; })].join('\n');
  },
  edits: opEdits('ops.Card', 'ops.BlockedBy'),
});

/* ============================================================================
   29. ops.procedure — Stage Framework + Steps
   ============================================================================ */
const OP_PROC_RULES = {
  'procedure-stage-empty': 'each procedure stage holds at least one step',
  'procedure-gate-owner': 'approval gates name an owner or criteria',
};
function opProcGeo({ model, view, pos, memo }) {
  const I = opIdx(model), shown = [...new Set(OP_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const children = new Map();
  shown.forEach(id => {
    const p = I.at.get(id).parent;
    if (p && p !== id && shownSet.has(p)) {
      let a = children.get(p); if (!a) children.set(p, a = []); a.push(id);
    }
  });
  const boxes = [], open = new Set();
  shown.forEach(id => {
    const n = I.at.get(id);
    if (n.type === 'ops.Stage' && (children.get(id) || []).length) {
      open.add(id);
      boxes.push({
        id, label: elName(n), title: `${elName(n)}${OP_P(n).gate ? ` [Gate: ${OP_P(n).gate}]` : ''}`,
        nodeIds: children.get(id), shape: 'ops-group', strokeVar: 'var(--um-accent)', fillVar: 'var(--um-accent-f)',
        aria: `Procedure stage ${elName(n)}`,
      });
    }
  });
  const P = id => (OP_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = OP_P(n), gate = n.type === 'ops.Gate' || n.type === 'ops.Checkpoint';
    const tok = gate ? '--um-amber' : p.automated ? '--um-green' : '--um-cyan';
    const d = {
      id, label: elName(n), type: n.type || 'ops.Step', k: 'backend', shape: 'ops-card',
      tag: p.stepNumber ? `STEP ${p.stepNumber}` : kindWord(n.type || 'ops.Step').toUpperCase(),
      badge: p.automated ? 'AUTO' : p.duration ? String(p.duration) : '',
      sub: [p.owner, p.rollback ? `rollback: ${p.rollback}` : ''].filter(OP_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 10%, var(--um-panel))`,
      col: P(id)[0], row: P(id)[1], aria: `${opWord('Step', n)} ${elName(n)}`,
    };
    return { ...d, ...SHAPE['ops-card'].size(d) };
  });
  const edges = opEdgeList(model, view, I).filter(e => OP_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = opLineWord('Next', e), lbl = OP_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'ops.Next', from: e.from, to: e.to,
      label: lbl,
      style: e.type === 'ops.Rollback' ? 'removed' : undefined,
      end: { from: 'none', to: 'arrow', ...(e.type === 'ops.Rollback' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 50, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    opLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Procedure step', 'Standard operational step'),
    opLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'Gate / Checkpoint', 'Approval or verification gate'),
    opLeg('<path d="M2 8H19" stroke="var(--um-rose)" stroke-width="1.4" stroke-dasharray="3 2"/><path d="M18 4L25 8L18 12Z" fill="var(--um-rose)"/>', 'Rollback', 'Recovery path on failure'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return opSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, opGridVal(model, view));
}

registerDiagramType('ops.procedure', {
  title: 'procedure & stage framework',
  pack: 'ops',
  untyped: 'Step',
  untypedLine: 'Next',
  elements: [{ type: 'ops.Stage', label: 'Stage' }, { type: 'ops.Step', label: 'Step' }, { type: 'ops.Gate', label: 'Gate' }, { type: 'ops.Checkpoint', label: 'Checkpoint' }],
  lines: [{ type: 'ops.Next', label: 'Next Step' }, { type: 'ops.Branch', label: 'Branch' }, { type: 'ops.Rollback', label: 'Rollback' }],
  props: {
    'ops.Stage': [{ key: 'order', label: 'Order', kind: 'number' }, { key: 'gate', label: 'Exit Gate', kind: 'text' }],
    'ops.Step': [{ key: 'stepNumber', label: 'Step #', kind: 'text' }, { key: 'owner', label: 'Owner', kind: 'text' }, { key: 'duration', label: 'Duration', kind: 'text' }, { key: 'automated', label: 'Automated', kind: 'bool' }, { key: 'rollback', label: 'Rollback Action', kind: 'text' }],
    'ops.Gate': [{ key: 'owner', label: 'Approver', kind: 'text' }],
  },
  boxes: (model, view) => {
    const I = opIdx(model), shown = new Set(OP_ARR(view && view.nodeIds));
    return [...shown].filter(id => I.at.get(id)?.type === 'ops.Stage').map(id => ({
      id, label: elName(I.at.get(id)), title: elName(I.at.get(id)),
      nodeIds: [...shown].filter(cid => I.at.get(cid)?.parent === id), shape: 'ops-group',
    })).filter(b => b.nodeIds.length);
  },
  flowRole: e => (!OP_OBJ(e) ? null : e.type === 'ops.Rollback' ? 'dep' : 'branch'),
  zoneOf: x => (!OP_OBJ(x) ? null : x.type === 'ops.Gate' ? 'last' : null),
  layout: opProcGeo,
  validate(model, view) {
    const out = [], I = opIdx(model), shown = new Set(OP_ARR(view && view.nodeIds));
    const kids = new Map();
    OP_ARR(model && model.nodes).forEach(n => { if (OP_OBJ(n) && !isGone(n) && n.parent && shown.has(n.id)) kids.set(n.parent, (kids.get(n.parent) || 0) + 1); });
    OP_ARR(model && model.nodes).forEach((n, i) => {
      if (!OP_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if (n.type === 'ops.Stage' && !(kids.get(n.id) > 0)) out.push({ level: 'warning', rule: 'procedure-stage-empty', path: `nodes[${i}]`, ids: [n.id], message: `procedure-stage-empty: stage "${elName(n)}" contains no steps` });
      if ((n.type === 'ops.Gate' || n.type === 'ops.Checkpoint') && !OP_HAS(OP_P(n).owner)) out.push({ level: 'warning', rule: 'procedure-gate-owner', path: `nodes[${i}].props.owner`, ids: [n.id], message: `procedure-gate-owner: gate "${elName(n)}" has no approver/owner` });
    });
    return out;
  },
  rules: OP_PROC_RULES,
  word: opWordHook('Step'),
  rows: opRowsHook(['stepNumber', 'owner', 'duration', 'automated', 'rollback', 'gate']),
  text: opTextHook(),
  describe(model, viewId) {
    const v = OP_ARR(model && model.views).find(x => OP_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = opIdx(model), ids = OP_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a procedure framework of ${opPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${opWord('Step', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: opEdits('ops.Step', 'ops.Next'),
});

export { OP_BP_TIERS, OP_PRIO_TOK, opSolveCpm };
