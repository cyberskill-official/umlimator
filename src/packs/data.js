import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { ENDS, brLines } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Modern Data & Eventing Pack (umlimator/data) ----------
   Registers 5 data & event-driven diagram types:
   - data.medallion       Bronze/Silver/Gold Lakehouse + Quality Policies
   - data.dp-integration  Sources -> Core -> Consumers Integration Hub
   - data.db-schema       Physical SQL Tables, Types, Indexes, Constraints, Column FKs
   - data.event-modeling  Timeline + Commands + Events + Read Models + Views
   - data.event-storming  Domain Events / Commands / Aggregates / Policies / Bounded Contexts
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

const DT_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const DT_ARR = x => (Array.isArray(x) ? x : []);
const DT_HAS = x => x != null && String(x).trim() !== '';
const DT_P = x => (DT_OBJ(x && x.props) ? x.props : {});
const dtPlural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
const dtIdx = model => {
  const at = new Map(), edges = [];
  DT_ARR(model && model.nodes).forEach(n => { if (DT_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  DT_ARR(model && model.edges).forEach(e => { if (DT_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const dtEdgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const dtWord = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const dtLineWord = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const dtWordHook = untyped => (model, id) => {
  const n = dtIdx(model).at.get(id);
  return n ? dtWord(untyped, n) : null;
};
const dtRowsHook = keys => (model, _view, id) => {
  const n = dtIdx(model).at.get(id);
  if (!n) return null;
  const p = DT_P(n);
  const rows = keys.filter(k => DT_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return rows.length ? rows : null;
};
const dtTextHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...dtIdx(model).edges];
  const e = edges.find(x => DT_OBJ(x) && (x.id === id || x._id === id));
  return e && DT_HAS(e.label) ? String(e.label) : null;
};
const dtFreeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'data').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'data';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const dtGridVal = (model, view) => (view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0);
const dtSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function dtSnapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: dtSnap(n.x, g), y: dtSnap(n.y, g), w: Math.max(g, dtSnap(n.w, g)), h: Math.max(g, dtSnap(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = DT_ARR(geo.families).map(f => ({ ...f, x: dtSnap(f.x, g), y: dtSnap(f.y, g), w: Math.max(g, dtSnap(f.w, g)), h: Math.max(g, dtSnap(f.h, g)) }));
  const edges = DT_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [dtSnap(x, g), dtSnap(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: dtSnap(e.lbl.x, g), y: dtSnap(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: dtSnap(geo.bounds.x, g), y: dtSnap(geo.bounds.y, g), w: Math.max(g, dtSnap(geo.bounds.w, g)), h: Math.max(g, dtSnap(geo.bounds.h, g)) };
  return { ...geo, nodes, byId, families, edges, bounds };
}
const dtLeg = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const dtWrap = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

/* ---- Shared Data Card & Container Shapes ---- */
const DT_CARD = { px: 12, lh: 15, sub: 10, slh: 13, padX: 12, padY: 9, minW: 132, maxW: 250 };
function dtCardParts(n) {
  const max = DT_CARD.maxW - 2 * DT_CARD.padX;
  const ls = dtWrap(elName(n), DT_CARD.px, max, 2);
  const tag = DT_HAS(n.tag) ? fit(String(n.tag), DT_CARD.sub, max) : '';
  const sub = DT_HAS(n.sub) ? fit(String(n.sub), DT_CARD.sub, max) : '';
  const badge = DT_HAS(n.badge) ? String(n.badge) : '';
  const bw = badge ? Math.ceil(textW(badge, 9) + 12) : 0;
  const tw = Math.max(widest(ls, l => textW(l, DT_CARD.px)), tag ? textW(tag, DT_CARD.sub) + (bw ? bw + 6 : 0) : bw, sub ? textW(sub, DT_CARD.sub) : 0);
  const w = Math.ceil(Math.min(DT_CARD.maxW, Math.max(DT_CARD.minW, tw + 2 * DT_CARD.padX)));
  const h = Math.ceil(2 * DT_CARD.padY + (tag || badge ? DT_CARD.slh + 2 : 0) + ls.length * DT_CARD.lh + (sub ? DT_CARD.slh + 2 : 0));
  return { ls, tag, sub, badge, bw, w, h };
}
SHAPE['dt-card'] = {
  size: n => { const p = dtCardParts(n); return { w: p.w, h: p.h }; },
  out: boxOut(7),
  face: n => [n.y, n.y + n.h],
  inset: (n, s, t) => SHAPE.box.inset(n, s, t),
  draw(n) {
    const P = dtCardParts(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-border-2)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const out = SHAPE['dt-card'].out(n);
    const max = w - 2 * DT_CARD.padX;
    let ty = y + DT_CARD.padY;
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${n.dashed ? ' stroke-dasharray="5 3"' : ''}/>`,
      `<rect x="${r2(x)}" y="${r2(y + 4)}" width="3.5" height="${r2(Math.max(8, h - 8))}" rx="1.75" fill="${accent}"/>`,
    ];
    if (P.tag || P.badge) {
      if (P.tag) parts.push(`<text x="${r2(x + DT_CARD.padX)}" y="${r2(ty + 9.5)}" class="c-st" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(fit(P.tag, 9.5, max - (P.bw ? P.bw + 6 : 0)))}</text>`);
      if (P.badge) {
        const bx = x + w - DT_CARD.padX - P.bw;
        parts.push(`<rect x="${r2(bx)}" y="${r2(ty - 1)}" width="${P.bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${accent}" stroke-width="1"/>`);
        parts.push(`<text x="${r2(bx + P.bw / 2)}" y="${r2(ty + 8.5)}" text-anchor="middle" class="badge-tx" fill="${accent}" style="font:700 8.5px var(--um-mono, monospace)">${esc(P.badge)}</text>`);
      }
      ty += DT_CARD.slh + 2;
    }
    P.ls.forEach((l, i) => {
      parts.push(`<text x="${r2(x + DT_CARD.padX)}" y="${r2(ty + 11.5)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${DT_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, DT_CARD.px, max))}</text>`);
      ty += DT_CARD.lh;
    });
    if (P.sub) parts.push(`<text x="${r2(x + DT_CARD.padX)}" y="${r2(ty + 10.5)}" class="c-sub" fill="var(--um-muted)" style="font:400 ${DT_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, DT_CARD.sub, max))}</text>`);
    return `<g class="node dt-card" data-id="${esc(n.id)}" data-shape="dt-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['dt-card'].ports = (n, side, k = 1) => portsOn(SHAPE['dt-card'], n, side, k);

SHAPE['dt-group'] = {
  titleLh: 16,
  frame: f => `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="8" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.3' : '0'}" stroke="${f.strokeVar || 'var(--um-border-2)'}" stroke-dasharray="${f.dashed ? '6 4' : 'none'}"/>`
    + brLines(labelOr(f.title, elName(f))).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11.5, Math.max(24, f.w - 24)))}</text>`).join(''),
};

function dtBuildBoxes(model, view, boxTypes, extra = () => ({})) {
  const I = dtIdx(model), shown = [...new Set(DT_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), boxes = [], open = new Set(), children = new Map();
  shown.forEach(id => {
    const n = I.at.get(id), p = n.parent;
    if (p != null && p !== id && shownSet.has(p)) {
      let arr = children.get(p); if (!arr) children.set(p, arr = []); arr.push(id);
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
      id, label: elName(n), title: `${elName(n)} [${kindWord(n.type)}]`,
      nodeIds: kids.filter(k => !boxTypes.has(I.at.get(k)?.type) || !(children.get(k) || []).length),
      ...(p ? { parent: p } : {}), shape: 'dt-group', aria: `${kindWord(n.type)} ${elName(n)}`, ...extra(n),
    });
  });
  return { I, shown, boxes, open };
}

function dtEdits(defaultNode, defaultLine) {
  return {
    add(model, view, entry, label, at) {
      const type = (entry && entry.type) || defaultNode;
      const id = dtFreeId(model, type.split('.').pop());
      const sel = DT_ARR(at && at.sel).find(Boolean);
      const I = dtIdx(model);
      const parent = sel && I.at.has(sel) ? sel : undefined;
      return [{ op: 'add', element: { id, type, label: DT_HAS(label) ? label : kindWord(type), ...(DT_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: view.id }];
    },
    connect(model, _view, from, to, _at, line) {
      if (from === to) return null;
      const I = dtIdx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must be elements of the model' };
      const type = (line && line.type) || defaultLine;
      return [{ op: 'add', element: { id: dtFreeId(model, `${from}-${to}`), type, from, to, ...(line && line.label ? { label: line.label } : {}) } }];
    },
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
  };
}

/* ============================================================================
   11. data.medallion — Bronze / Silver / Gold Lakehouse + Quality Policies
   ============================================================================ */
const DT_MED_TIER = {
  'data.Source': [0, 'SOURCE', '--um-slate'],
  'data.BronzeTable': [1, 'BRONZE', '--um-orange'],
  'data.SilverTable': [2, 'SILVER', '--um-cyan'],
  'data.GoldTable': [3, 'GOLD', '--um-amber'],
  'data.QualityPolicy': [2, 'QUALITY', '--um-green'],
};
const DT_MED_RULES = {
  'medallion-direction': 'lakehouse data flows forward from Source -> Bronze -> Silver -> Gold',
  'medallion-quality': 'Silver and Gold tables have a linked quality policy or upstream transform',
};
function dtMedGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = dtBuildBoxes(model, view, new Set(['data.Zone']), n => {
    const tier = String(DT_P(n).tier || '').toLowerCase();
    const tok = tier === 'bronze' ? '--um-orange' : tier === 'silver' ? '--um-cyan' : tier === 'gold' ? '--um-amber' : '--um-border-2';
    return { strokeVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 7%, var(--um-panel))` };
  });
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = DT_P(n), m = DT_MED_TIER[n.type] || [1, 'TABLE', '--um-cyan'];
    const tok = m[2];
    const d = {
      id, label: elName(n), type: n.type || 'data.BronzeTable', k: n.type === 'data.QualityPolicy' ? 'security' : 'database',
      shape: 'dt-card', tag: m[1], badge: p.onFail ? String(p.onFail).toUpperCase() : p.format ? String(p.format).toUpperCase() : '',
      sub: [p.rules, p.sla, p.owner].filter(DT_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 11%, var(--um-panel))`,
      aria: `${dtWord('Bronze Table', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-card'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Transforms', e), lbl = DT_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'data.Transforms', from: e.from, to: e.to,
      label: lbl,
      style: e.type === 'data.EnforcesQuality' ? 'added' : undefined,
      end: { from: 'none', to: 'arrow', ...(e.type === 'data.EnforcesQuality' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-orange-f)" stroke="var(--um-orange)" stroke-width="1.4"/>', 'Bronze', 'Raw ingested layer'),
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Silver', 'Cleansed & conformed layer'),
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-width="1.4"/>', 'Gold', 'Curated business aggregates'),
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Quality policy', 'Schema & expectation gate'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.medallion', {
  title: 'lakehouse medallion architecture',
  pack: 'data',
  untyped: 'Bronze Table',
  untypedLine: 'Transforms',
  elements: ['data.Zone', 'data.Source', 'data.BronzeTable', 'data.SilverTable', 'data.GoldTable', 'data.QualityPolicy'].map(type => ({ type, label: kindWord(type) })),
  lines: ['data.Ingests', 'data.Transforms', 'data.EnforcesQuality', 'data.Publishes'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'data.Zone': [{ key: 'tier', label: 'Tier', kind: 'enum', options: ['bronze', 'silver', 'gold'] }],
    'data.BronzeTable': [{ key: 'format', label: 'Format', kind: 'text' }, { key: 'owner', label: 'Owner', kind: 'text' }],
    'data.SilverTable': [{ key: 'format', label: 'Format', kind: 'text' }, { key: 'sla', label: 'SLA', kind: 'text' }],
    'data.GoldTable': [{ key: 'format', label: 'Format', kind: 'text' }, { key: 'sla', label: 'SLA', kind: 'text' }],
    'data.QualityPolicy': [{ key: 'rules', label: 'Rules', kind: 'text' }, { key: 'onFail', label: 'On Fail', kind: 'enum', options: ['quarantine', 'fail', 'warn'] }],
  },
  boxes: (model, view) => dtBuildBoxes(model, view, new Set(['data.Zone'])).boxes,
  flowRole: e => (!DT_OBJ(e) ? null : e.type === 'data.EnforcesQuality' ? 'dep' : 'branch'),
  zoneOf: x => (!DT_OBJ(x) ? null : x.type === 'data.Source' ? 'first' : x.type === 'data.GoldTable' ? 'last' : x.type === 'data.QualityPolicy' ? 'under' : null),
  layout: dtMedGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const hasIn = new Set();
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      hasIn.add(e.to);
      const a = DT_MED_TIER[I.at.get(e.from)?.type], b = DT_MED_TIER[I.at.get(e.to)?.type];
      if (a && b && e.type !== 'data.EnforcesQuality' && a[0] > b[0]) {
        out.push({ level: 'warning', rule: 'medallion-direction', path: `edges[${i}]`, ids: [e.id, e.from, e.to], message: `medallion-direction: "${elName(I.at.get(e.from))}" (${a[1]}) flows backwards to "${elName(I.at.get(e.to))}" (${b[1]})` });
      }
    });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if ((n.type === 'data.SilverTable' || n.type === 'data.GoldTable') && !hasIn.has(n.id)) {
        out.push({ level: 'warning', rule: 'medallion-quality', path: `nodes[${i}]`, ids: [n.id], message: `medallion-quality: "${elName(n)}" has no upstream transform or quality policy` });
      }
    });
    return out;
  },
  rules: DT_MED_RULES,
  word: dtWordHook('Bronze Table'),
  rows: dtRowsHook(['format', 'sla', 'owner', 'rules', 'onFail', 'tier']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a medallion lakehouse of ${dtPlural(ids.length, 'asset')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Bronze Table', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: dtEdits('data.BronzeTable', 'data.Transforms'),
});

/* ============================================================================
   12. data.dp-integration — Sources -> Core -> Consumers Integration Hub
   ============================================================================ */
const DT_DP_TOK = {
  'data.SourceSystem': '--um-slate', 'data.IngestionPipeline': '--um-orange', 'data.DataProduct': '--um-cyan',
  'data.Catalog': '--um-violet', 'data.Consumer': '--um-green',
};
const DT_DP_RULES = {
  'dp-contract': 'every Data Product declares an owner or SLA',
  'dp-flow': 'sources and consumers connect to the integration hub',
};
function dtDpGeo({ model, view, pos, memo }) {
  const I = dtIdx(model), shown = [...new Set(DT_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.map(id => {
    const n = I.at.get(id), p = DT_P(n), tok = DT_DP_TOK[n.type] || '--um-cyan';
    const d = {
      id, label: elName(n), type: n.type || 'data.DataProduct', k: 'backend', shape: 'dt-card',
      tag: kindWord(n.type || 'data.DataProduct'), badge: p.sla ? String(p.sla) : p.domain ? String(p.domain) : '',
      sub: [p.contract, p.owner].filter(DT_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 10%, var(--um-panel))`,
      aria: `${dtWord('Data Product', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-card'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Stream', e), lbl = DT_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'data.Stream', from: e.from, to: e.to,
      label: lbl,
      end: { from: 'none', to: 'arrow', ...(e.type === 'data.Contract' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = Object.entries(DT_DP_TOK).map(([t, tok]) => dtLeg(`<rect x="3" y="2" width="22" height="12" rx="3" fill="color-mix(in srgb, var(${tok}) 14%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, kindWord(t), `Data integration role: ${kindWord(t)}`));
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.dp-integration', {
  title: 'data product integration hub',
  pack: 'data',
  untyped: 'Data Product',
  untypedLine: 'Stream',
  elements: Object.keys(DT_DP_TOK).map(type => ({ type, label: kindWord(type) })),
  lines: ['data.Stream', 'data.Batch', 'data.API', 'data.Contract'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'data.DataProduct': [{ key: 'domain', label: 'Domain', kind: 'text' }, { key: 'sla', label: 'SLA', kind: 'text' }, { key: 'owner', label: 'Owner', kind: 'text' }, { key: 'contract', label: 'Contract', kind: 'text' }],
    'data.SourceSystem': [{ key: 'owner', label: 'Owner', kind: 'text' }],
    'data.Consumer': [{ key: 'owner', label: 'Team', kind: 'text' }],
  },
  flowRole: e => (!DT_OBJ(e) ? null : e.type === 'data.Contract' ? 'dep' : 'branch'),
  zoneOf: x => (!DT_OBJ(x) ? null : x.type === 'data.SourceSystem' ? 'first' : x.type === 'data.Consumer' ? 'last' : x.type === 'data.Catalog' ? 'under' : null),
  layout: dtDpGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const connected = new Set();
    I.edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) { connected.add(e.from); connected.add(e.to); } });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = DT_P(n);
      if (n.type === 'data.DataProduct' && !DT_HAS(p.owner) && !DT_HAS(p.sla)) out.push({ level: 'warning', rule: 'dp-contract', path: `nodes[${i}].props`, ids: [n.id], message: `dp-contract: Data Product "${elName(n)}" has no owner or SLA` });
      if ((n.type === 'data.SourceSystem' || n.type === 'data.Consumer') && !connected.has(n.id)) out.push({ level: 'warning', rule: 'dp-flow', path: `nodes[${i}]`, ids: [n.id], message: `dp-flow: "${elName(n)}" has no integration connections` });
    });
    return out;
  },
  rules: DT_DP_RULES,
  word: dtWordHook('Data Product'),
  rows: dtRowsHook(['domain', 'sla', 'owner', 'contract']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a data product integration hub of ${dtPlural(ids.length, 'node')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Data Product', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: dtEdits('data.DataProduct', 'data.Stream'),
});

/* ============================================================================
   13. data.db-schema — Physical SQL Tables, Types, Indexes, Constraints, FKs
   ============================================================================ */
Object.assign(ENDS, {
  'dt-one': [14, 6, 'M0 6H14M6 0V12M10 0V12', 'none'],
  'dt-many': [16, 7, 'M0 7H16M4 0V14M7 7L16 0M7 7L16 14', 'none'],
});
const DT_TBL = { pad: 8, head: 26, px: 11, rl: 15, minW: 160, maxW: 320 };
function dtSqlRows(n) {
  const members = DT_ARR(n.members).filter(m => DT_OBJ(m) && !isGone(m) && DT_HAS(m.type));
  const cols = [], idxs = [], cons = [];
  members.forEach(m => {
    const p = DT_P(m);
    if (m.type === 'data.Index') idxs.push({ marks: p.unique ? 'UQ' : 'IDX', name: elName(m), type: [p.method || 'btree', DT_ARR(p.columns).join(',')].filter(DT_HAS).join(' ') });
    else if (m.type === 'data.Constraint') cons.push({ marks: p.kind || 'CHK', name: elName(m), type: String(p.expression || '') });
    else {
      const marks = [p.primaryKey && 'PK', p.foreignKey && 'FK', p.unique && 'UK', p.nullable === false && 'NN'].filter(Boolean).join(' ');
      cols.push({ marks, name: elName(m), type: String(p.dataType || '') });
    }
  });
  return { cols, idxs, cons };
}
function dtTableParts(n) {
  const { cols, idxs, cons } = dtSqlRows(n);
  const all = [...cols, ...idxs, ...cons];
  const mw = Math.max(0, widest(all, r => textW(r.marks, 9)));
  const nw = Math.max(40, widest(all, r => textW(r.name, DT_TBL.px)));
  const tw = Math.max(0, widest(all, r => textW(r.type, DT_TBL.px)));
  const lead = mw ? mw + 8 : 0;
  const w = Math.ceil(Math.min(DT_TBL.maxW, Math.max(DT_TBL.minW, 2 * DT_TBL.pad + lead + nw + (tw ? 10 + tw : 0), textW(elName(n), 13) + 40)));
  const secH = list => (list.length ? 8 + list.length * DT_TBL.rl : 0);
  const h = DT_TBL.head + Math.max(16, secH(cols)) + secH(idxs) + secH(cons);
  return { cols, idxs, cons, mw, lead, nw, tw, w, h };
}
SHAPE['dt-table'] = {
  size: n => { const p = dtTableParts(n); return { w: p.w, h: p.h }; },
  out: boxOut(3),
  face: n => [n.y, n.y + n.h],
  inset: () => 0,
  draw(n) {
    const P = dtTableParts(n), { x, y, w, h } = n;
    const kindTag = n.tableKind === 'view' ? 'VIEW' : n.tableKind === 'matview' ? 'MV' : 'TBL';
    const out = [
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-mask"/>`,
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-body" fill="var(--um-panel)" stroke="var(--um-violet)"/>`,
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${DT_TBL.head}" rx="3" fill="var(--um-violet-f)"/>`,
      `<path d="M${r2(x)} ${r2(y + DT_TBL.head)}H${r2(x + w)}" stroke="var(--um-violet)" stroke-width="1.2"/>`,
      `<text x="${r2(x + DT_TBL.pad)}" y="${r2(y + 17)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 12.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 12.5, w - 52))}</text>`,
      `<text x="${r2(x + w - DT_TBL.pad)}" y="${r2(y + 16.5)}" text-anchor="end" fill="var(--um-violet)" style="font:700 9px var(--um-mono, monospace)">${kindTag}</text>`,
    ];
    let top = y + DT_TBL.head;
    const drawSec = (list, divider) => {
      if (!list.length) return;
      if (divider) out.push(`<path d="M${r2(x)} ${r2(top)}H${r2(x + w)}" stroke="var(--um-border)" stroke-width="1" stroke-dasharray="3 2"/>`);
      const nx = x + DT_TBL.pad + P.lead, tx = x + w - DT_TBL.pad;
      list.forEach((r, j) => {
        const ry = top + 4 + j * DT_TBL.rl + 11;
        if (r.marks) out.push(`<text x="${r2(x + DT_TBL.pad)}" y="${r2(ry)}" fill="var(--um-amber)" style="font:700 9px var(--um-mono, monospace)">${esc(r.marks)}</text>`);
        out.push(`<text x="${r2(nx)}" y="${r2(ry)}" class="c-row" fill="var(--um-text)" style="font:400 ${DT_TBL.px}px var(--um-mono, monospace)">${esc(fit(r.name, DT_TBL.px, Math.max(24, P.tw ? tx - nx - 50 : x + w - DT_TBL.pad - nx)))}</text>`);
        if (r.type) out.push(`<text x="${r2(tx)}" y="${r2(ry)}" text-anchor="end" fill="var(--um-muted)" style="font:400 10.5px var(--um-mono, monospace)">${esc(fit(r.type, 10.5, 96))}</text>`);
      });
      top += 8 + list.length * DT_TBL.rl;
    };
    drawSec(P.cols, false);
    drawSec(P.idxs, true);
    drawSec(P.cons, true);
    return `<g class="node dt-table" data-id="${esc(n.id)}" data-shape="dt-table" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${out.join('')}</g>`;
  },
};
SHAPE['dt-table'].ports = (n, side, k = 1) => portsOn(SHAPE['dt-table'], n, side, k);

const DT_SQL_RULES = {
  'sql-pk': 'physical tables declare a primary key column',
  'sql-column-unique': 'column names are unique within a table',
  'sql-fk-target': 'foreign key references resolve to a known table or column',
};
function dtDbGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = dtBuildBoxes(model, view, new Set(['data.Schema']), () => ({ strokeVar: 'var(--um-violet)', fillVar: 'var(--um-violet-f)' }));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id);
    const d = {
      id, label: elName(n), type: n.type || 'data.Table', k: 'database', shape: 'dt-table',
      tableKind: n.type === 'data.View' ? 'view' : n.type === 'data.MaterializedView' ? 'matview' : 'table',
      members: DT_ARR(n.members).filter(m => DT_OBJ(m) && !isGone(m) && DT_HAS(m.type)),
      aria: `${dtWord('Table', n)} ${elName(n)}, ${dtPlural(DT_ARR(n.members).filter(m => DT_OBJ(m) && !isGone(m) && DT_HAS(m.type)).length, 'member')}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-table'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Foreign Key', e);
    const lbl = [DT_HAS(e.label) ? e.label : '', DT_P(e).fromColumn && DT_P(e).toColumn ? `${DT_P(e).fromColumn}→${DT_P(e).toColumn}` : ''].filter(DT_HAS).join(' ') || undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'data.ForeignKey', from: e.from, to: e.to,
      label: lbl,
      end: e.type === 'data.ViewSource' ? { from: 'none', to: 'open', dashed: true } : { from: 'dt-many', to: 'dt-one' },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.4"/>', 'SQL Table / View', 'Physical columns, indexes & constraints'),
    dtLeg('<path d="M2 8H24" stroke="var(--um-muted)" stroke-width="1.4"/><path d="M2 8L8 4M2 8L8 12" fill="none" stroke="var(--um-muted)" stroke-width="1.4"/>', 'Foreign key', 'Referential constraint between tables'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.db-schema', {
  title: 'physical database schema',
  pack: 'data',
  untyped: 'Table',
  untypedLine: 'Foreign Key',
  elements: ['data.Schema', 'data.Table', 'data.View', 'data.MaterializedView'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'data.ForeignKey', label: 'Foreign Key' }, { type: 'data.ViewSource', label: 'View Source' }],
  props: {
    'data.Column': [{ key: 'dataType', label: 'SQL Type', kind: 'text' }, { key: 'primaryKey', label: 'Primary Key', kind: 'bool' }, { key: 'foreignKey', label: 'Foreign Key', kind: 'bool' }, { key: 'references', label: 'References', kind: 'text' }, { key: 'unique', label: 'Unique', kind: 'bool' }, { key: 'nullable', label: 'Nullable', kind: 'bool' }],
    'data.Index': [{ key: 'method', label: 'Method', kind: 'enum', options: ['btree', 'hash', 'gin', 'gist'] }, { key: 'unique', label: 'Unique', kind: 'bool' }],
    'data.Constraint': [{ key: 'kind', label: 'Kind', kind: 'enum', options: ['PK', 'FK', 'UK', 'CHECK'] }, { key: 'expression', label: 'Expression', kind: 'text' }],
    'data.ForeignKey': [{ key: 'fromColumn', label: 'From Column', kind: 'text' }, { key: 'toColumn', label: 'To Column', kind: 'text' }, { key: 'onDelete', label: 'On Delete', kind: 'enum', options: ['RESTRICT', 'CASCADE', 'SET NULL', 'NO ACTION'] }],
  },
  refs: { 'data.Column': { 'props.references': 'drop' } },
  boxes: (model, view) => dtBuildBoxes(model, view, new Set(['data.Schema'])).boxes,
  layout: dtDbGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const colIds = new Set();
    DT_ARR(model && model.nodes).forEach(n => { if (DT_OBJ(n)) DT_ARR(n.members).forEach(m => { if (DT_OBJ(m) && typeof m.id === 'string') colIds.add(m.id); }); });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'data.Table') return;
      const ms = DT_ARR(n.members).filter(m => DT_OBJ(m) && !isGone(m) && (!m.type || m.type === 'data.Column' || m.type === 'er.Column'));
      if (!ms.some(m => DT_P(m).primaryKey === true)) out.push({ level: 'warning', rule: 'sql-pk', path: `nodes[${i}]`, ids: [n.id], message: `sql-pk: table "${elName(n)}" has no primary key column` });
      const seen = new Map();
      ms.forEach((m, j) => {
        const nm = elName(m).toLowerCase();
        if (seen.has(nm)) out.push({ level: 'error', rule: 'sql-column-unique', path: `nodes[${i}].members[${j}]`, ids: [n.id, seen.get(nm), m.id], message: `sql-column-unique: duplicate column "${elName(m)}" in table "${elName(n)}"` });
        else seen.set(nm, m.id);
        const ref = DT_P(m).references;
        if (DT_HAS(ref) && !colIds.has(ref) && !I.at.has(ref)) out.push({ level: 'error', rule: 'sql-fk-target', path: `nodes[${i}].members[${j}].props.references`, ids: [m.id], message: `sql-fk-target: column "${elName(m)}" references unknown "${ref}"` });
      });
    });
    return out;
  },
  rules: DT_SQL_RULES,
  word: dtWordHook('Table'),
  rows(model, _view, id) {
    const n = dtIdx(model).at.get(id);
    if (!n) return null;
    const { cols, idxs, cons } = dtSqlRows(n);
    const fmt = r => [r.marks, r.name, r.type].filter(Boolean).join(' ');
    const list = [...cols, ...idxs, ...cons].map(fmt);
    return list.length ? list : null;
  },
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a physical database schema of ${dtPlural(ids.length, 'table')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Table', n)} ${elName(n)} (${dtPlural(DT_ARR(n.members).length, 'member')}).`; })].join('\n');
  },
  edits: {
    ...dtEdits('data.Table', 'data.ForeignKey'),
    member(model, _view, owner, id, text) {
      const parts = String(text ?? '').trim().split(/\s+/);
      if (!parts[0]) return { error: 'Column requires at least a name' };
      const label = parts[0], dataType = parts[1] && !['PK', 'FK', 'UK', 'NULL'].includes(parts[1].toUpperCase()) ? parts[1] : 'text';
      const upper = parts.map(p => p.toUpperCase());
      const props = { dataType, primaryKey: upper.includes('PK'), foreignKey: upper.includes('FK'), unique: upper.includes('UK'), nullable: upper.includes('NULL') };
      if (id == null) return [{ op: 'add', element: { id: dtFreeId(model, `${owner}-${label}`), type: 'data.Column', label, props }, owner }];
      return [{ op: 'set', id, path: 'label', value: label }, { op: 'set', id, path: 'props', value: props }];
    },
  },
});

/* ============================================================================
   14. data.event-modeling — Timeline + Commands + Events + Read Models + Views
   ============================================================================ */
const DT_EM_BANDS = {
  'em.UIView': [0, 'UI / View', '--um-slate'],
  'em.Trigger': [0, 'Trigger', '--um-slate'],
  'em.Command': [1, 'Command', '--um-cyan'],
  'em.Processor': [1, 'Processor', '--um-violet'],
  'em.Automation': [1, 'Automation', '--um-violet'],
  'em.Event': [2, 'Event', '--um-orange'],
  'em.ReadModel': [3, 'Read Model', '--um-green'],
};
const DT_EM_RULES = {
  'em-command-event': 'commands should produce at least one domain event',
  'em-event-lineage': 'events should be produced by a command/processor or projected to a read model',
};
function dtEmGeo({ model, view, pos }) {
  const I = dtIdx(model), shown = [...new Set(DT_ARR(view && view.nodeIds))].filter(id => I.at.has(id) && I.at.get(id).type !== 'em.Swimlane');
  const shownSet = new Set(shown);
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  // Compute timeline column via topological order or explicit props.step / pos[id][0]
  const stepMap = new Map();
  shown.forEach((id, idx) => {
    const p = DT_P(I.at.get(id));
    if (Number.isFinite(p.step)) stepMap.set(id, p.step);
    else if (EA_HAS_POS(pos, id)) stepMap.set(id, pos[id][0]);
    else stepMap.set(id, idx);
  });
  function EA_HAS_POS(po, id) { return DT_OBJ(po) && Array.isArray(po[id]) && Number.isFinite(po[id][0]); }
  // Propagate causal step left-to-right if no explicit step was set
  for (let pass = 0; pass < shown.length; pass++) {
    let changed = false;
    edges.forEach(e => {
      if (DT_P(I.at.get(e.to)).step == null && !EA_HAS_POS(pos, e.to)) {
        const next = (stepMap.get(e.from) ?? 0) + 1;
        if (next > (stepMap.get(e.to) ?? 0)) { stepMap.set(e.to, next); changed = true; }
      }
    });
    if (!changed) break;
  }
  const byBandCol = new Map();
  const nodes = [], order = [];
  const colW = 166, rowH = 88, startX = 128, startY = 24;
  const bandNames = ['UI / Triggers', 'Commands / Processors', 'Events (Timeline)', 'Read Models'];
  const sorted = [...shown].sort((a, b) => (stepMap.get(a) ?? 0) - (stepMap.get(b) ?? 0) || shown.indexOf(a) - shown.indexOf(b));
  const uniqueCols = [...new Set(sorted.map(id => Math.round(stepMap.get(id) ?? 0)))].sort((a, b) => a - b);
  const colIdx = new Map(uniqueCols.map((c, i) => [c, i]));

  sorted.forEach(id => {
    const n = I.at.get(id), meta = DT_EM_BANDS[n.type] || [1, kindWord(n.type || 'em.Command'), '--um-cyan'];
    const band = meta[0], col = colIdx.get(Math.round(stepMap.get(id) ?? 0)) ?? 0;
    const key = `${band}|${col}`;
    const slot = byBandCol.get(key) || 0;
    byBandCol.set(key, slot + 1);
    const d = {
      id, label: elName(n), type: n.type || 'em.Command', k: 'queue', shape: 'dt-card',
      tag: meta[1].toUpperCase(), badge: DT_P(n).step != null ? `#${DT_P(n).step}` : '',
      sub: DT_P(n).actor || DT_P(n).slice || '',
      strokeVar: `var(${meta[2]})`, accentVar: `var(${meta[2]})`, fillVar: `color-mix(in srgb, var(${meta[2]}) 13%, var(--um-panel))`,
      col, row: band,
      aria: `${dtWord('Command', n)} ${elName(n)}`,
    };
    const sz = SHAPE['dt-card'].size(d);
    const x = startX + col * colW + (slot % 2) * 14;
    const y = startY + band * rowH + Math.floor(slot / 2) * (sz.h + 8) + 12;
    nodes.push({ ...d, ...sz, x, y });
    order.push(id);
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const routedEdges = edges.map(e => {
    const s = byId[e.from], t = byId[e.to], lw = dtLineWord('Produces', e);
    const p1 = [s.x + s.w / 2, s.y < t.y ? s.y + s.h : s.y > t.y ? s.y : s.y + s.h / 2];
    const p2 = [t.x + t.w / 2, s.y < t.y ? t.y : s.y > t.y ? t.y + t.h : t.y + t.h / 2];
    const midY = r2((p1[1] + p2[1]) / 2);
    const pts = p1[0] === p2[0] ? [p1, p2] : [p1, [p1[0], midY], [p2[0], midY], p2];
    const lbl = DT_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'em.Produces', from: e.from, to: e.to, s, t,
      fs: s.y < t.y ? 'B' : 'T', ts: s.y < t.y ? 'T' : 'B', p1, p2, pts,
      label: lbl,
      end: { from: 'none', to: 'arrow' }, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(s)} to ${elName(t)}`,
    };
  });
  const maxX = Math.max(400, ...nodes.map(n => n.x + n.w)) + 24;
  const maxY = startY + bandNames.length * rowH + 16;
  const bands = bandNames.map((title, i) => ({ title, x: 16, y: startY + i * rowH, w: maxX - 16, h: rowH - 6 }));
  const bounds = { x: 0, y: 0, w: r2(maxX + 16), h: r2(maxY + 12) };
  const legend = [
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Command', 'Intent that changes state'),
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-orange-f)" stroke="var(--um-orange)" stroke-width="1.4"/>', 'Event', 'Immutable fact on timeline'),
    dtLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Read Model', 'Projected query view'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ nodes, edges: routedEdges, groups: [], families: [], lanes: [], byId, bounds, map: false, slots, legend, order: [...order, ...routedEdges.map(e => e.id)], em: { bands } }, dtGridVal(model, view));
}

registerDiagramType('data.event-modeling', {
  title: 'event modeling timeline',
  pack: 'data',
  untyped: 'Command',
  untypedLine: 'Produces',
  elements: ['em.UIView', 'em.Trigger', 'em.Command', 'em.Processor', 'em.Automation', 'em.Event', 'em.ReadModel', 'em.Swimlane'].map(type => ({ type, label: kindWord(type) })),
  lines: ['em.Triggers', 'em.Produces', 'em.Projects', 'em.Reads', 'em.Reacts'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'em.Command': [{ key: 'step', label: 'Timeline Step', kind: 'number' }, { key: 'slice', label: 'Slice', kind: 'text' }],
    'em.Event': [{ key: 'step', label: 'Timeline Step', kind: 'number' }, { key: 'slice', label: 'Slice', kind: 'text' }],
    'em.ReadModel': [{ key: 'step', label: 'Timeline Step', kind: 'number' }, { key: 'slice', label: 'Slice', kind: 'text' }],
    'em.UIView': [{ key: 'step', label: 'Timeline Step', kind: 'number' }, { key: 'actor', label: 'Actor', kind: 'text' }],
  },
  layout: dtEmGeo,
  draw(g) {
    if (!g.em) return { under: '', over: '' };
    const bands = g.em.bands.map((b, i) => `<rect x="${r2(b.x)}" y="${r2(b.y)}" width="${r2(b.w)}" height="${r2(b.h)}" rx="6" fill="${i === 2 ? 'var(--um-orange-f)' : 'var(--um-panel-2)'}" fill-opacity="0.45" stroke="var(--um-border)" stroke-width="1"/>`
      + `<text x="${r2(b.x + 10)}" y="${r2(b.y + b.h / 2 + 4)}" fill="var(--um-muted)" style="font:600 10px var(--um-mono, monospace)">${esc(b.title)}</text>`).join('');
    return { under: `<g class="em-bands">${bands}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const hasOut = new Set(), hasAny = new Set();
    I.edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) { hasOut.add(e.from); hasAny.add(e.from); hasAny.add(e.to); } });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if (n.type === 'em.Command' && !hasOut.has(n.id)) out.push({ level: 'warning', rule: 'em-command-event', path: `nodes[${i}]`, ids: [n.id], message: `em-command-event: command "${elName(n)}" produces no event` });
      if (n.type === 'em.Event' && !hasAny.has(n.id)) out.push({ level: 'warning', rule: 'em-event-lineage', path: `nodes[${i}]`, ids: [n.id], message: `em-event-lineage: event "${elName(n)}" has no producer or projection` });
    });
    return out;
  },
  rules: DT_EM_RULES,
  word: dtWordHook('Command'),
  rows: dtRowsHook(['step', 'slice', 'actor']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an event modeling timeline of ${dtPlural(ids.length, 'slice item')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Command', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: dtEdits('em.Command', 'em.Produces'),
});

/* ============================================================================
   15. data.event-storming — Domain Events / Commands / Aggregates / Policies
   ============================================================================ */
const DT_ES_TOK = {
  'es.DomainEvent': ['EVENT', '--um-orange'],
  'es.Command': ['COMMAND', '--um-cyan'],
  'es.Aggregate': ['AGGREGATE', '--um-amber'],
  'es.Actor': ['ACTOR', '--um-slate'],
  'es.Policy': ['POLICY', '--um-violet'],
  'es.ReadModel': ['READ MODEL', '--um-green'],
  'es.ExternalSystem': ['EXTERNAL', '--um-slate'],
  'es.Hotspot': ['HOTSPOT', '--um-rose'],
};
const DT_ES_RULES = {
  'es-hotspot-label': 'every hotspot sticky explains the question or risk',
  'es-policy-flow': 'every policy should connect a triggering event to a resulting command',
};
function dtEsGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = dtBuildBoxes(model, view, new Set(['es.BoundedContext']), () => ({ strokeVar: 'var(--um-violet)', dashed: true, fillVar: 'color-mix(in srgb, var(--um-violet) 5%, var(--um-panel))' }));
  const shownSet = new Set(shown), P = id => (DT_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), m = DT_ES_TOK[n.type] || ['EVENT', '--um-orange'], tok = m[1];
    const d = {
      id, label: elName(n), type: n.type || 'es.DomainEvent', k: 'queue', shape: 'dt-card',
      tag: m[0], sub: DT_P(n).notes ? String(DT_P(n).notes) : '',
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 16%, var(--um-panel))`,
      aria: `${dtWord('Domain Event', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['dt-card'].size(d) };
  });
  const edges = dtEdgeList(model, view, I).filter(e => DT_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = dtLineWord('Flow', e), lbl = DT_HAS(e.label) ? String(e.label) : undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'es.Flow', from: e.from, to: e.to,
      label: lbl,
      end: { from: 'none', to: 'arrow' }, cut: 240,
      aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 50, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = Object.entries(DT_ES_TOK).slice(0, 6).map(([t, [word, tok]]) => dtLeg(`<rect x="3" y="2" width="22" height="12" rx="3" fill="color-mix(in srgb, var(${tok}) 18%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, kindWord(t), `Sticky: ${word}`));
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return dtSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, dtGridVal(model, view));
}

registerDiagramType('data.event-storming', {
  title: 'event storming workshop',
  pack: 'data',
  untyped: 'Domain Event',
  untypedLine: 'Flow',
  elements: ['es.BoundedContext', ...Object.keys(DT_ES_TOK)].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'es.Flow', label: 'Causal Flow' }],
  props: {
    ...Object.fromEntries(Object.keys(DT_ES_TOK).map(t => [t, [{ key: 'notes', label: 'Notes', kind: 'text' }]])),
  },
  boxes: (model, view) => dtBuildBoxes(model, view, new Set(['es.BoundedContext'])).boxes,
  flowRole: (e, model) => (!DT_OBJ(e) ? null : [e.from, e.to].some(id => dtIdx(model).at.get(id)?.type === 'es.ReadModel') ? 'dep' : 'branch'),
  zoneOf: x => (!DT_OBJ(x) ? null : x.type === 'es.Actor' ? 'first' : x.type === 'es.ReadModel' ? 'under' : x.type === 'es.ExternalSystem' ? 'last' : null),
  layout: dtEsGeo,
  validate(model, view) {
    const out = [], I = dtIdx(model), shown = new Set(DT_ARR(view && view.nodeIds));
    const ins = new Set(), outs = new Set();
    I.edges.forEach(e => { if (!isGone(e) && shown.has(e.from) && shown.has(e.to)) { outs.add(e.from); ins.add(e.to); } });
    DT_ARR(model && model.nodes).forEach((n, i) => {
      if (!DT_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      if (n.type === 'es.Hotspot' && !DT_HAS(n.label)) out.push({ level: 'warning', rule: 'es-hotspot-label', path: `nodes[${i}].label`, ids: [n.id], message: `es-hotspot-label: hotspot "${n.id}" needs a descriptive question` });
      if (n.type === 'es.Policy' && (!ins.has(n.id) || !outs.has(n.id))) out.push({ level: 'warning', rule: 'es-policy-flow', path: `nodes[${i}]`, ids: [n.id], message: `es-policy-flow: policy "${elName(n)}" should connect an event to a command` });
    });
    return out;
  },
  rules: DT_ES_RULES,
  word: dtWordHook('Domain Event'),
  rows: dtRowsHook(['notes']),
  text: dtTextHook(),
  describe(model, viewId) {
    const v = DT_ARR(model && model.views).find(x => DT_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = dtIdx(model), ids = DT_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: an event storming model of ${dtPlural(ids.length, 'sticky note')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${dtWord('Domain Event', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: dtEdits('es.DomainEvent', 'es.Flow'),
});

export { DT_MED_TIER, DT_DP_TOK, DT_EM_BANDS, DT_ES_TOK };
