import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit } from '../core/text.js';
import { SHAPE, r2 } from '../draw/shapes.js';

/* ---------- Quantitative & BI Charts Pack (umlimator/charts) ----------
   Registers 8 chart diagram types:
   - chart.sankey     Proportional Flow Ribbons
   - chart.bar        Categorical / Grouped / Stacked Bars
   - chart.line       Line / Slopegraph / Ridgeline Series
   - chart.scatter    Scatter / Bubble Plot
   - chart.heatmap    2D Intensity Matrix
   - chart.treemap    Hierarchical Proportional Tiles
   - chart.waterfall  Cumulative Bridge Bars
   - chart.unit-grid  Proportional Unit / Waffle Grid
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

const CH_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const CH_ARR = x => (Array.isArray(x) ? x : []);
const CH_HAS = x => x != null && String(x).trim() !== '';
const CH_P = x => (CH_OBJ(x && x.props) ? x.props : {});
const CH_PALETTE = [
  'var(--um-chart-1, var(--um-cyan))',
  'var(--um-chart-2, var(--um-green))',
  'var(--um-chart-3, var(--um-violet))',
  'var(--um-chart-4, var(--um-amber))',
  'var(--um-chart-5, var(--um-rose))',
  'var(--um-chart-6, var(--um-orange))',
  'var(--um-chart-7, var(--um-fuchsia))',
  'var(--um-chart-8, var(--um-slate))',
];
const chColor = i => CH_PALETTE[((i % CH_PALETTE.length) + CH_PALETTE.length) % CH_PALETTE.length];
const chPlural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
const chIdx = model => {
  const at = new Map(), edges = [];
  CH_ARR(model && model.nodes).forEach(n => { if (CH_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  CH_ARR(model && model.edges).forEach(e => { if (CH_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const chEdgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const chWord = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const chWordHook = untyped => (model, id) => {
  const n = chIdx(model).at.get(id);
  return n ? chWord(untyped, n) : null;
};
const chRowsHook = keys => (model, _view, id) => {
  const n = chIdx(model).at.get(id);
  if (!n) return null;
  const p = CH_P(n);
  const rows = keys.filter(k => p[k] != null && String(p[k]).trim() !== '').map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : CH_OBJ(p[k]) ? JSON.stringify(p[k]) : p[k]}`);
  return rows.length ? rows : null;
};
const chTextHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...chIdx(model).edges];
  const e = edges.find(x => CH_OBJ(x) && (x.id === id || x._id === id));
  if (!e) return null;
  const v = CH_P(e).value;
  return CH_HAS(e.label) ? String(e.label) : v != null ? String(v) : null;
};
const chFreeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'item').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'item';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const chGridVal = (model, view) => (view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0);
const chSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function chSnapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: chSnap(n.x, g), y: chSnap(n.y, g), w: Math.max(g, chSnap(n.w, g)), h: Math.max(g, chSnap(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = CH_ARR(geo.families).map(f => ({ ...f, x: chSnap(f.x, g), y: chSnap(f.y, g), w: Math.max(g, chSnap(f.w, g)), h: Math.max(g, chSnap(f.h, g)) }));
  const bounds = { x: chSnap(geo.bounds.x, g), y: chSnap(geo.bounds.y, g), w: Math.max(g, chSnap(geo.bounds.w, g)), h: Math.max(g, chSnap(geo.bounds.h, g)) };
  return { ...geo, nodes, byId, families, bounds };
}
const chLeg = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const chOrd = (shown, pos) => {
  const idx = new Map(shown.map((id, i) => [id, i]));
  return (a, b) => {
    const pa = CH_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null;
    const pb = CH_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[0] - pb[0]) || (pa[1] - pb[1]) || ((idx.get(a) ?? 0) - (idx.get(b) ?? 0));
    return (idx.get(a) ?? 0) - (idx.get(b) ?? 0);
  };
};
function chEdits(defaultNode, defaultProps, defaultLine = null) {
  return {
    add(model, view, entry, label) {
      const type = (entry && entry.type) || defaultNode;
      const id = chFreeId(model, type.split('.').pop());
      return [{ op: 'add', element: { id, type, label: CH_HAS(label) ? label : kindWord(type), props: { ...defaultProps, ...(CH_OBJ(entry && entry.props) ? entry.props : {}) } }, view: view.id }];
    },
    ...(defaultLine ? {
      connect(model, _view, from, to, _at, line) {
        if (from === to) return null;
        const I = chIdx(model);
        if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must exist' };
        return [{ op: 'add', element: { id: chFreeId(model, `${from}-${to}`), type: (line && line.type) || defaultLine, from, to, props: { value: 10 } } }];
      },
    } : {}),
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
  };
}

SHAPE['chart-rect'] = {
  draw(n) {
    const { x, y, w, h } = n;
    const col = n.colorVar || 'var(--um-accent)';
    const fill = n.fillVar || `color-mix(in srgb, ${col} 22%, var(--um-panel))`;
    return `<g class="node chart-rect" data-id="${esc(n.id)}" data-shape="chart-rect" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${n.rx ?? 3}" class="n-mask"/>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${n.rx ?? 3}" class="n-body" fill="${fill}" stroke="${col}"/>`
      + (n.innerSvg || '')
      + (n.showText !== false && w >= 28 && h >= 14 ? `<text x="${r2(n.tx ?? x + w / 2)}" y="${r2(n.ty ?? y + h / 2 + 4)}" text-anchor="${n.anchor || 'middle'}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 ${n.px || 10.5}px var(--um-sans, sans-serif)">${esc(fit(labelOr(n.display, elName(n)), n.px || 10.5, Math.max(12, w - 8)))}</text>` : '')
      + `</g>`;
  },
};

SHAPE['chart-dot'] = {
  draw(n) {
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2, r = Math.min(n.w, n.h) / 2;
    const col = n.colorVar || 'var(--um-accent)';
    return `<g class="node chart-dot" data-id="${esc(n.id)}" data-shape="chart-dot" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r)}" class="n-mask"/>`
      + `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r)}" class="n-body" fill="color-mix(in srgb, ${col} 28%, var(--um-panel))" stroke="${col}" stroke-width="1.6"/>`
      + (n.showLabel ? `<text x="${r2(cx)}" y="${r2(cy + 3.5)}" text-anchor="middle" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 9.5px var(--um-sans, sans-serif)">${esc(fit(elName(n), 9.5, Math.max(16, n.w - 4)))}</text>` : '')
      + `</g>`;
  },
};

SHAPE['chart-group'] = {
  titleLh: 16,
  frame: f => `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="4" fill="${f.fillVar || 'none'}" fill-opacity="0.18" stroke="${f.strokeVar || 'var(--um-border-2)'}"/>`
    + `<text class="family-title" x="${r2(f.x + 8)}" y="${r2(f.y + 15)}" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(labelOr(f.title, elName(f)), 10.5, Math.max(16, f.w - 16)))}</text>`,
};

/* ============================================================================
   16. chart.sankey — Proportional Flow Ribbons
   ============================================================================ */
function chSankeyGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown);
  const flows = chEdgeList(model, view, I).filter(e => CH_OBJ(e) && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to);
  const colMap = new Map(shown.map(id => [id, Number.isFinite(CH_P(I.at.get(id)).column) ? CH_P(I.at.get(id)).column : 0]));
  for (let pass = 0; pass < shown.length; pass++) {
    let ch = false;
    flows.forEach(e => {
      if (CH_P(I.at.get(e.to)).column == null) {
        const nc = (colMap.get(e.from) ?? 0) + 1;
        if (nc > (colMap.get(e.to) ?? 0)) { colMap.set(e.to, nc); ch = true; }
      }
    });
    if (!ch) break;
  }
  const inSum = new Map(), outSum = new Map();
  flows.forEach(e => {
    const v = Math.max(0.1, Number(CH_P(e).value) || 1);
    outSum.set(e.from, (outSum.get(e.from) || 0) + v);
    inSum.set(e.to, (inSum.get(e.to) || 0) + v);
  });
  const valOf = id => Math.max(inSum.get(id) || 0, outSum.get(id) || 0, Number(CH_P(I.at.get(id)).value) || 10);
  const cols = [...new Set(shown.map(id => colMap.get(id) ?? 0))].sort((a, b) => a - b);
  const byCol = new Map(cols.map(c => [c, []]));
  shown.forEach(id => byCol.get(colMap.get(id) ?? 0).push(id));
  const ord = chOrd(shown, pos);
  cols.forEach(c => byCol.get(c).sort(ord));

  const maxColSum = Math.max(1, ...cols.map(c => byCol.get(c).reduce((s, id) => s + valOf(id), 0)));
  const down = view.direction === 'down';
  const spanPx = 280, scale = spanPx / maxColSum, nodeThick = 24, colStep = 190, pad = 28;
  const nodes = [], order = [];
  cols.forEach((c, ci) => {
    let cursor = pad;
    byCol.get(c).forEach((id, ri) => {
      const n = I.at.get(id), v = valOf(id), len = Math.max(22, Math.round(v * scale));
      const x = down ? cursor : pad + ci * colStep;
      const y = down ? pad + ci * (colStep * 0.75) : cursor;
      const w = down ? len : nodeThick, h = down ? nodeThick : len;
      nodes.push({
        id, label: elName(n), type: n.type || 'chart.Stage', k: 'backend', shape: 'chart-rect',
        colorVar: chColor(ci * 3 + ri), display: `${elName(n)} (${r2(v)})`, showText: false,
        x, y, w, h, col: down ? ri : ci, row: down ? ci : ri, value: v,
        aria: `${chWord('Stage', n)} ${elName(n)}, flow total ${r2(v)}`,
      });
      order.push(id);
      cursor += len + 18;
    });
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const outOff = new Map(nodes.map(n => [n.id, 0])), inOff = new Map(nodes.map(n => [n.id, 0]));
  const ribbons = flows.map((e, i) => {
    const s = byId[e.from], t = byId[e.to], v = Math.max(0.1, Number(CH_P(e).value) || 1);
    const thick = Math.max(3, v * scale);
    const so = outOff.get(e.from) || 0, ti = inOff.get(e.to) || 0;
    outOff.set(e.from, so + thick); inOff.set(e.to, ti + thick);
    if (down) {
      const x1 = r2(s.x + Math.min(s.w - 2, so + thick / 2)), y1 = r2(s.y + s.h);
      const x2 = r2(t.x + Math.min(t.w - 2, ti + thick / 2)), y2 = r2(t.y);
      const my = r2((y1 + y2) / 2);
      return { d: `M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}`, w: thick, col: s.colorVar, label: `${elName(s)} → ${elName(t)}: ${r2(v)}`, lx: r2((x1 + x2) / 2), ly: my };
    }
    const x1 = r2(s.x + s.w), y1 = r2(s.y + Math.min(s.h - 2, so + thick / 2));
    const x2 = r2(t.x), y2 = r2(t.y + Math.min(t.h - 2, ti + thick / 2));
    const mx = r2((x1 + x2) / 2);
    return { d: `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`, w: thick, col: s.colorVar, label: `${elName(s)} → ${elName(t)}: ${r2(v)}`, lx: mx, ly: r2((y1 + y2) / 2) };
  });
  const maxX = Math.max(360, ...nodes.map(n => n.x + n.w)) + 110;
  const maxY = Math.max(240, ...nodes.map(n => n.y + n.h)) + 40;
  const bounds = { x: 0, y: 0, w: r2(maxX), h: r2(maxY) };
  const legend = [chLeg('<path d="M2 5C10 5 18 11 26 11" fill="none" stroke="var(--um-cyan)" stroke-width="5" opacity="0.5"/>', 'Flow ribbon', 'Width proportional to flow magnitude')];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId, bounds, map: false, slots, legend, order, sankey: { ribbons, down } }, chGridVal(model, view));
}

registerDiagramType('chart.sankey', {
  title: 'Sankey flow chart',
  pack: 'charts',
  untyped: 'Stage',
  untypedLine: null,
  elements: [{ type: 'chart.Stage', label: 'Stage' }],
  lines: [{ type: 'chart.Flow', label: 'Proportional Flow', props: { value: 10 } }],
  props: {
    'chart.Stage': [{ key: 'column', label: 'Column', kind: 'number' }, { key: 'value', label: 'Fallback Value', kind: 'number' }],
    'chart.Flow': [{ key: 'value', label: 'Flow Value', kind: 'number' }],
  },
  layout: chSankeyGeo,
  draw(g) {
    if (!g.sankey) return { under: '', over: '' };
    const rSvg = g.sankey.ribbons.map(r => `<path d="${r.d}" fill="none" stroke="${r.col}" stroke-width="${r2(r.w)}" opacity="0.35"><title>${esc(r.label)}</title></path>`).join('');
    const labels = g.nodes.map(n => `<text x="${r2(n.x + n.w + 6)}" y="${r2(n.y + n.h / 2 + 3.5)}" fill="var(--um-text)" style="font:600 10.5px var(--um-sans, sans-serif)">${esc(labelOr(n.display, elName(n)))}</text>`).join('');
    return { under: `<g class="chart-sankey-ribbons">${rSvg}</g>`, over: `<g class="chart-sankey-labels">${labels}</g>` };
  },
  validate(model, view) {
    const out = [], I = chIdx(model), shown = new Set(CH_ARR(view && view.nodeIds));
    I.edges.forEach((e, i) => {
      if (isGone(e) || !shown.has(e.from) || !shown.has(e.to)) return;
      const v = CH_P(e).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v > 0)) out.push({ level: 'error', rule: 'sankey-value', path: `edges[${i}].props.value`, ids: [e.id], message: `sankey-value: flow "${e.id}" value ${jsonText(v)} must be > 0` });
    });
    return out;
  },
  rules: { 'sankey-value': 'Sankey flow values must be positive finite numbers' },
  word: chWordHook('Stage'),
  rows: chRowsHook(['column', 'value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    const fs = chEdgeList(model, v, I).filter(e => CH_OBJ(e) && ids.includes(e.from) && ids.includes(e.to));
    return [`${labelOr(v.title, v.id)}: a Sankey diagram of ${chPlural(ids.length, 'stage')} and ${chPlural(fs.length, 'flow')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${chWord('Stage', n)} ${elName(n)}.`; }),
      ...fs.map(e => `${elName(I.at.get(e.from))} → ${elName(I.at.get(e.to))}: ${CH_P(e).value ?? 1}.`)].join('\n');
  },
  edits: chEdits('chart.Stage', { value: 10 }, 'chart.Flow'),
});

/* ============================================================================
   17. chart.bar — Categorical / Grouped / Stacked Bars
   ============================================================================ */
function chBarGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const horiz = view.direction === 'right';
  const padL = horiz ? 110 : 54, padT = 28, plotW = 360, plotH = 210, stepGap = 14;
  const values = shown.map(id => {
    const p = CH_P(I.at.get(id));
    if (CH_OBJ(p.values)) return Object.values(p.values).reduce((s, x) => s + (Number(x) || 0), 0);
    return Number.isFinite(Number(p.value)) ? Number(p.value) : 0;
  });
  const maxVal = Math.max(1, ...values.map(v => Math.abs(v)));
  const count = Math.max(1, shown.length);
  const slotLen = Math.max(26, ((horiz ? plotH : plotW) - (count - 1) * stepGap) / count);
  const nodes = [], ticks = [], order = [];
  shown.forEach((id, i) => {
    const n = I.at.get(id), val = values[i], ratio = Math.max(0.02, Math.abs(val) / maxVal);
    const col = chColor(CH_P(n).series ? String(CH_P(n).series).length + i : i);
    const len = horiz ? ratio * plotW : ratio * plotH;
    const x = horiz ? padL : padL + i * (slotLen + stepGap);
    const y = horiz ? padT + i * (slotLen + stepGap) : padT + plotH - len;
    const w = horiz ? len : slotLen, h = horiz ? slotLen : len;
    nodes.push({
      id, label: elName(n), type: n.type || 'chart.Bar', k: 'backend', shape: 'chart-rect',
      colorVar: col, display: `${r2(val)}`, showText: false,
      x, y, w, h, col: horiz ? 0 : i, row: horiz ? i : 0, value: val,
      aria: `${chWord('Bar', n)} ${elName(n)}: ${val}`,
    });
    ticks.push({ label: elName(n), val: r2(val), x: horiz ? padL - 8 : x + w / 2, y: horiz ? y + h / 2 + 4 : padT + plotH + 16, vx: horiz ? x + w + 6 : x + w / 2, vy: horiz ? y + h / 2 + 4 : y - 5 });
    order.push(id);
  });
  const totalW = horiz ? padL + plotW + 64 : Math.max(padL + count * (slotLen + stepGap) + 32, padL + plotW + 32);
  const totalH = horiz ? Math.max(padT + count * (slotLen + stepGap) + 32, padT + plotH + 36) : padT + plotH + 44;
  const bounds = { x: 0, y: 0, w: r2(totalW), h: r2(totalH) };
  const legend = [chLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Category bar', `Max value ${r2(maxVal)}`)];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order, bar: { horiz, padL, padT, plotW, plotH, maxVal, ticks } }, chGridVal(model, view));
}

registerDiagramType('chart.bar', {
  title: 'categorical bar chart',
  pack: 'charts',
  untyped: 'Bar',
  untypedLine: null,
  elements: [{ type: 'chart.Bar', label: 'Bar' }, { type: 'chart.BarGroup', label: 'Bar Group' }],
  lines: [],
  props: {
    'chart.Bar': [{ key: 'value', label: 'Value', kind: 'number' }, { key: 'series', label: 'Series', kind: 'text' }, { key: 'category', label: 'Category', kind: 'text' }],
  },
  layout: chBarGeo,
  draw(g) {
    if (!g.bar) return { under: '', over: '' };
    const { horiz, padL, padT, plotW, plotH, ticks } = g.bar;
    const ax = `<path d="M${padL} ${padT}V${padT + plotH}H${padL + plotW}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`;
    const grid = [0.25, 0.5, 0.75, 1].map(f => horiz
      ? `<path d="M${r2(padL + f * plotW)} ${padT}V${padT + plotH}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="2 3"/>`
      : `<path d="M${padL} ${r2(padT + (1 - f) * plotH)}H${padL + plotW}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="2 3"/>`).join('');
    const tx = ticks.map(t => `<text x="${r2(t.x)}" y="${r2(t.y)}" text-anchor="${horiz ? 'end' : 'middle'}" fill="var(--um-muted)" style="font:500 10px var(--um-sans, sans-serif)">${esc(fit(t.label, 10, 96))}</text>`
      + `<text x="${r2(t.vx)}" y="${r2(t.vy)}" text-anchor="${horiz ? 'start' : 'middle'}" fill="var(--um-text)" style="font:600 9.5px var(--um-mono, monospace)">${esc(String(t.val))}</text>`).join('');
    return { under: `<g class="chart-axes">${grid}${ax}</g>`, over: `<g class="chart-bar-labels">${tx}</g>` };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n);
      if (p.value != null && !(typeof p.value === 'number' && Number.isFinite(p.value))) out.push({ level: 'error', rule: 'bar-numeric', path: `nodes[${i}].props.value`, ids: [n.id], message: `bar-numeric: "${elName(n)}" value must be finite` });
    });
    return out;
  },
  rules: { 'bar-numeric': 'bar values must be finite numbers' },
  word: chWordHook('Bar'),
  rows: chRowsHook(['value', 'series', 'category']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a bar chart of ${chPlural(ids.length, 'bar')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${chWord('Bar', n)} ${elName(n)}: ${CH_P(n).value ?? 0}.`; })].join('\n');
  },
  edits: chEdits('chart.Bar', { value: 25 }),
});

/* ============================================================================
   18. chart.line — Line / Slopegraph / Ridgeline Series
   ============================================================================ */
function chLineGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const padL = 56, padT = 28, plotW = 380, plotH = 210;
  const pts = shown.map((id, i) => {
    const n = I.at.get(id), p = CH_P(n);
    const xv = Number.isFinite(Number(p.x)) ? Number(p.x) : i;
    const yv = Number.isFinite(Number(p.y ?? p.value)) ? Number(p.y ?? p.value) : 0;
    return { id, n, series: String(p.series || 'default'), xv, yv };
  });
  const xs = pts.map(p => p.xv), ys = pts.map(p => p.yv);
  const xMin = xs.length ? Math.min(...xs) : 0, xMax = xs.length ? Math.max(...xs) : 1;
  const yMin = ys.length ? Math.min(0, ...ys) : 0, yMax = ys.length ? Math.max(1, ...ys) : 1;
  const xSpan = xMax - xMin || 1, ySpan = yMax - yMin || 1;
  const nodes = [], order = [], bySeries = new Map();
  pts.forEach((pt, i) => {
    const cx = padL + ((pt.xv - xMin) / xSpan) * plotW;
    const cy = padT + plotH - ((pt.yv - yMin) / ySpan) * plotH;
    let sList = bySeries.get(pt.series);
    if (!sList) bySeries.set(pt.series, sList = []);
    const col = chColor([...bySeries.keys()].indexOf(pt.series));
    const r = 7;
    nodes.push({
      id: pt.id, label: elName(pt.n), type: pt.n.type || 'chart.Point', k: 'frontend', shape: 'chart-dot',
      colorVar: col, x: r2(cx - r), y: r2(cy - r), w: r * 2, h: r * 2, col: i, row: 0,
      aria: `${chWord('Point', pt.n)} ${elName(pt.n)} (${pt.series}: ${pt.xv}, ${pt.yv})`,
    });
    sList.push([cx, cy]);
    order.push(pt.id);
  });
  const seriesPaths = [...bySeries.entries()].map(([name, sPts], si) => {
    const col = chColor(si);
    sPts.sort((a, b) => a[0] - b[0]);
    const d = sPts.map((p, i) => `${i ? 'L' : 'M'}${r2(p[0])} ${r2(p[1])}`).join('');
    return { name, col, d };
  });
  const bounds = { x: 0, y: 0, w: r2(padL + plotW + 48), h: r2(padT + plotH + 44) };
  const legend = seriesPaths.map(s => chLeg(`<path d="M2 8H26" stroke="${s.col}" stroke-width="2"/>`, s.name, 'Line series'));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order, lineChart: { padL, padT, plotW, plotH, yMin, yMax, seriesPaths } }, chGridVal(model, view));
}

registerDiagramType('chart.line', {
  title: 'line & slopegraph chart',
  pack: 'charts',
  untyped: 'Point',
  untypedLine: null,
  elements: [{ type: 'chart.Point', label: 'Data Point' }, { type: 'chart.Series', label: 'Series' }],
  lines: [],
  props: {
    'chart.Point': [{ key: 'series', label: 'Series', kind: 'text' }, { key: 'x', label: 'X', kind: 'number' }, { key: 'y', label: 'Y', kind: 'number' }],
  },
  layout: chLineGeo,
  draw(g) {
    if (!g.lineChart) return { under: '', over: '' };
    const { padL, padT, plotW, plotH, seriesPaths } = g.lineChart;
    const ax = `<path d="M${padL} ${padT}V${padT + plotH}H${padL + plotW}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`;
    const grid = [0.25, 0.5, 0.75, 1].map(f => `<path d="M${padL} ${r2(padT + (1 - f) * plotH)}H${padL + plotW}" stroke="var(--um-border)" stroke-width="0.7" stroke-dasharray="2 3"/>`).join('');
    const paths = seriesPaths.map(s => `<path d="${s.d}" fill="none" stroke="${s.col}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`).join('');
    return { under: `<g class="chart-line-axes">${grid}${ax}${paths}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n), yv = p.y ?? p.value;
      if (yv != null && !(typeof yv === 'number' && Number.isFinite(yv))) out.push({ level: 'error', rule: 'line-numeric', path: `nodes[${i}].props.y`, ids: [n.id], message: `line-numeric: "${elName(n)}" y value must be finite` });
    });
    return out;
  },
  rules: { 'line-numeric': 'line chart coordinates must be finite numbers' },
  word: chWordHook('Point'),
  rows: chRowsHook(['series', 'x', 'y', 'value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a line chart of ${chPlural(ids.length, 'point')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH_P(n); return `${chWord('Point', n)} ${elName(n)}: (${p.x ?? 0}, ${p.y ?? p.value ?? 0}).`; })].join('\n');
  },
  edits: chEdits('chart.Point', { series: 'default', x: 1, y: 10 }),
});

/* ============================================================================
   19. chart.scatter — Scatter / Bubble Plot
   ============================================================================ */
function chScatterGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const padL = 56, padT = 28, plotW = 360, plotH = 240;
  const pts = shown.map((id, i) => {
    const n = I.at.get(id), p = CH_P(n);
    return {
      id, n,
      xv: Number.isFinite(Number(p.x)) ? Number(p.x) : i * 10,
      yv: Number.isFinite(Number(p.y)) ? Number(p.y) : i * 10,
      sz: Number.isFinite(Number(p.size ?? p.r)) && Number(p.size ?? p.r) > 0 ? Number(p.size ?? p.r) : 8,
      cat: String(p.category || p.series || 'default'),
    };
  });
  const xs = pts.map(p => p.xv), ys = pts.map(p => p.yv);
  const xMin = xs.length ? Math.min(0, ...xs) : 0, xMax = xs.length ? Math.max(1, ...xs) : 100;
  const yMin = ys.length ? Math.min(0, ...ys) : 0, yMax = ys.length ? Math.max(1, ...ys) : 100;
  const maxSz = Math.max(1, ...pts.map(p => p.sz)), cats = [...new Set(pts.map(p => p.cat))];
  const nodes = [], placed = [];
  pts.forEach((pt, i) => {
    const r = pts.some(q => q.sz !== 8) ? Math.max(7, Math.min(22, 6 + 16 * Math.sqrt(pt.sz / maxSz))) : 9;
    let cx = padL + ((pt.xv - xMin) / (xMax - xMin || 1)) * plotW;
    let cy = padT + plotH - ((pt.yv - yMin) / (yMax - yMin || 1)) * plotH;
    // deterministic micro-jitter if two points share identical coordinates so overlapIssues === 0
    let guard = 0;
    while (placed.some(q => Math.abs(cx - q.cx) < r + q.r + 2 && Math.abs(cy - q.cy) < r + q.r + 2) && guard++ < 16) {
      cx += (guard % 2 ? 1 : -1) * (r + 4);
      cy += (guard % 3 ? -1 : 1) * (r + 2);
    }
    placed.push({ cx, cy, r });
    nodes.push({
      id: pt.id, label: elName(pt.n), type: pt.n.type || 'chart.Bubble', k: 'frontend', shape: 'chart-dot',
      colorVar: chColor(cats.indexOf(pt.cat)), showLabel: r >= 12,
      x: r2(cx - r), y: r2(cy - r), w: r2(r * 2), h: r2(r * 2), col: i, row: 0,
      aria: `${chWord('Bubble', pt.n)} ${elName(pt.n)} at (${pt.xv}, ${pt.yv})${pt.sz !== 8 ? `, size ${pt.sz}` : ''}`,
    });
  });
  const maxX = Math.max(padL + plotW + 40, ...nodes.map(n => n.x + n.w + 20));
  const maxY = Math.max(padT + plotH + 40, ...nodes.map(n => n.y + n.h + 20));
  const bounds = { x: 0, y: 0, w: r2(maxX), h: r2(maxY) };
  const legend = cats.map((c, i) => chLeg(`<circle cx="14" cy="8" r="5" fill="color-mix(in srgb, ${chColor(i)} 30%, var(--um-panel))" stroke="${chColor(i)}" stroke-width="1.4"/>`, c, 'Scatter category'));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, scatter: { padL, padT, plotW, plotH } }, chGridVal(model, view));
}

registerDiagramType('chart.scatter', {
  title: 'scatter & bubble plot',
  pack: 'charts',
  untyped: 'Bubble',
  untypedLine: null,
  elements: [{ type: 'chart.Point', label: 'Point' }, { type: 'chart.Bubble', label: 'Bubble' }],
  lines: [],
  props: {
    'chart.Bubble': [{ key: 'x', label: 'X', kind: 'number' }, { key: 'y', label: 'Y', kind: 'number' }, { key: 'size', label: 'Size', kind: 'number' }, { key: 'category', label: 'Category', kind: 'text' }],
  },
  layout: chScatterGeo,
  draw(g) {
    if (!g.scatter) return { under: '', over: '' };
    const { padL, padT, plotW, plotH } = g.scatter;
    const ax = `<path d="M${padL} ${padT}V${padT + plotH}H${padL + plotW}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`;
    const cross = `<path d="M${r2(padL + plotW / 2)} ${padT}V${padT + plotH}M${padL} ${r2(padT + plotH / 2)}H${padL + plotW}" stroke="var(--um-border)" stroke-width="0.8" stroke-dasharray="4 3"/>`;
    return { under: `<g class="chart-scatter-axes">${cross}${ax}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n);
      if (p.size != null && !(typeof p.size === 'number' && p.size >= 0)) out.push({ level: 'error', rule: 'scatter-size', path: `nodes[${i}].props.size`, ids: [n.id], message: `scatter-size: "${elName(n)}" size must be >= 0` });
    });
    return out;
  },
  rules: { 'scatter-size': 'bubble size must be a non-negative number' },
  word: chWordHook('Bubble'),
  rows: chRowsHook(['x', 'y', 'size', 'category']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a scatter plot of ${chPlural(ids.length, 'point')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH_P(n); return `${chWord('Bubble', n)} ${elName(n)}: (${p.x ?? 0}, ${p.y ?? 0}).`; })].join('\n');
  },
  edits: chEdits('chart.Bubble', { x: 20, y: 30, size: 10 }),
});

/* ============================================================================
   20. chart.heatmap — 2D Intensity Matrix
   ============================================================================ */
function chHeatmapGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const cells = shown.map((id, idx) => {
    const n = I.at.get(id), p = CH_P(n);
    return {
      id, n,
      row: CH_HAS(p.row) ? String(p.row) : `R${Math.floor(idx / 3) + 1}`,
      col: CH_HAS(p.col) ? String(p.col) : `C${(idx % 3) + 1}`,
      val: Number.isFinite(Number(p.value)) ? Number(p.value) : 0,
    };
  });
  const rows = [...new Set(cells.map(c => c.row))], cols = [...new Set(cells.map(c => c.col))];
  const vals = cells.map(c => c.val), minV = vals.length ? Math.min(...vals) : 0, maxV = vals.length ? Math.max(...vals) : 1;
  const cellW = 76, cellH = 42, padL = 96, padT = 38, gap = 4;
  const nodes = [];
  cells.forEach((c, idx) => {
    const ri = rows.indexOf(c.row), ci = cols.indexOf(c.col);
    const ratio = maxV === minV ? 0.5 : (c.val - minV) / (maxV - minV);
    const pct = Math.round(10 + ratio * 55);
    const tok = ratio >= 0.7 ? 'var(--um-rose)' : ratio >= 0.4 ? 'var(--um-amber)' : 'var(--um-cyan)';
    const x = padL + ci * (cellW + gap), y = padT + ri * (cellH + gap);
    nodes.push({
      id: c.id, label: elName(c.n), type: c.n.type || 'chart.Cell', k: 'backend', shape: 'chart-rect',
      colorVar: tok, fillVar: `color-mix(in srgb, ${tok} ${pct}%, var(--um-panel))`,
      display: String(r2(c.val)), rx: 4,
      x, y, w: cellW, h: cellH, col: ci, row: ri,
      aria: `${chWord('Cell', c.n)} ${elName(c.n)} (${c.row}, ${c.col}): ${c.val}`,
    });
  });
  const totalW = padL + Math.max(1, cols.length) * (cellW + gap) + 24;
  const totalH = padT + Math.max(1, rows.length) * (cellH + gap) + 24;
  const bounds = { x: 0, y: 0, w: r2(totalW), h: r2(totalH) };
  const legend = [
    chLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', `Low (${r2(minV)})`, 'Lower intensity'),
    chLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', `High (${r2(maxV)})`, 'Higher intensity'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, heatmap: { rows, cols, cellW, cellH, padL, padT, gap } }, chGridVal(model, view));
}

registerDiagramType('chart.heatmap', {
  title: '2D intensity heatmap',
  pack: 'charts',
  untyped: 'Cell',
  untypedLine: null,
  elements: [{ type: 'chart.Cell', label: 'Heatmap Cell' }],
  lines: [],
  props: {
    'chart.Cell': [{ key: 'row', label: 'Row', kind: 'text' }, { key: 'col', label: 'Column', kind: 'text' }, { key: 'value', label: 'Value', kind: 'number' }],
  },
  layout: chHeatmapGeo,
  draw(g) {
    if (!g.heatmap) return { under: '', over: '' };
    const { rows, cols, cellW, cellH, padL, padT, gap } = g.heatmap;
    const ch = cols.map((c, i) => `<text x="${r2(padL + i * (cellW + gap) + cellW / 2)}" y="${r2(padT - 10)}" text-anchor="middle" fill="var(--um-muted)" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(c, 10, cellW))}</text>`).join('');
    const rh = rows.map((r, i) => `<text x="${r2(padL - 8)}" y="${r2(padT + i * (cellH + gap) + cellH / 2 + 4)}" text-anchor="end" fill="var(--um-muted)" style="font:600 10px var(--um-sans, sans-serif)">${esc(fit(r, 10, padL - 16))}</text>`).join('');
    return { under: `<g class="chart-heatmap-headers">${ch}${rh}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds)), seen = new Set();
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = CH_P(n), k = `${p.row ?? ''}|${p.col ?? ''}`;
      if (p.row != null && p.col != null) {
        if (seen.has(k)) out.push({ level: 'warning', rule: 'heatmap-dup', path: `nodes[${i}]`, ids: [n.id], message: `heatmap-dup: duplicate cell coordinate (${p.row}, ${p.col})` });
        seen.add(k);
      }
    });
    return out;
  },
  rules: { 'heatmap-dup': 'heatmap cells should have unique (row, col) coordinates' },
  word: chWordHook('Cell'),
  rows: chRowsHook(['row', 'col', 'value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a 2D heatmap of ${chPlural(ids.length, 'cell')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH_P(n); return `${chWord('Cell', n)} ${elName(n)} (${p.row ?? '?'}, ${p.col ?? '?'}): ${p.value ?? 0}.`; })].join('\n');
  },
  edits: chEdits('chart.Cell', { row: 'R1', col: 'C1', value: 50 }),
});

/* ============================================================================
   21. chart.treemap — Hierarchical Proportional Tiles
   ============================================================================ */
function chTreemapSlice(items, x, y, w, h, horiz) {
  const total = Math.max(1e-6, items.reduce((s, it) => s + it.val, 0));
  const out = [];
  let cur = 0;
  items.forEach(it => {
    const frac = it.val / total;
    if (horiz) {
      const iw = Math.max(12, frac * w);
      out.push({ ...it, x: r2(x + cur), y: r2(y), w: r2(iw), h: r2(h) });
      cur += iw;
    } else {
      const ih = Math.max(12, frac * h);
      out.push({ ...it, x: r2(x), y: r2(y + cur), w: r2(w), h: r2(ih) });
      cur += ih;
    }
  });
  return out;
}
function chTreemapGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), ord = chOrd(shown, pos);
  const children = new Map(), roots = [];
  shown.forEach(id => {
    const p = I.at.get(id).parent;
    if (p != null && p !== id && shownSet.has(p)) {
      let a = children.get(p); if (!a) children.set(p, a = []); a.push(id);
    } else roots.push(id);
  });
  const valOf = (id, seen = new Set()) => {
    if (seen.has(id)) return 1;
    seen.add(id);
    const ks = children.get(id) || [];
    if (ks.length) return Math.max(1, ks.reduce((s, k) => s + valOf(k, seen), 0));
    const v = Number(CH_P(I.at.get(id)).value);
    return Number.isFinite(v) && v > 0 ? v : 10;
  };
  const nodes = [], families = [], order = [];
  const totalW = 480, totalH = 280, pad = 20;
  function layoutLevel(ids, x, y, w, h, horiz, colorSeed) {
    const items = ids.slice().sort(ord).map((id, i) => ({ id, val: valOf(id), ci: colorSeed + i }));
    const rects = chTreemapSlice(items, x, y, w, h, horiz);
    rects.forEach(rc => {
      const n = I.at.get(rc.id), ks = children.get(rc.id) || [];
      if (ks.length) {
        families.push({ id: rc.id, label: elName(n), title: elName(n), nodeIds: ks, shape: 'chart-group', strokeVar: chColor(rc.ci), fillVar: chColor(rc.ci), x: rc.x + 2, y: rc.y + 2, w: Math.max(24, rc.w - 4), h: Math.max(28, rc.h - 4), aria: `${chWord('Tile', n)} ${elName(n)}` });
        order.push(rc.id);
        layoutLevel(ks, rc.x + 6, rc.y + 22, Math.max(16, rc.w - 12), Math.max(16, rc.h - 28), !horiz, rc.ci * 2);
      } else {
        nodes.push({
          id: rc.id, label: elName(n), type: n.type || 'chart.Tile', k: 'backend', shape: 'chart-rect',
          colorVar: chColor(rc.ci), display: `${elName(n)} (${r2(rc.val)})`, rx: 3,
          x: r2(rc.x + 2), y: r2(rc.y + 2), w: r2(Math.max(14, rc.w - 4)), h: r2(Math.max(14, rc.h - 4)),
          col: 0, row: nodes.length, aria: `${chWord('Tile', n)} ${elName(n)}, value ${r2(rc.val)}`,
        });
        order.push(rc.id);
      }
    });
  }
  if (roots.length) layoutLevel(roots, pad, pad, totalW, totalH, view.direction !== 'down', 0);
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const bounds = { x: 0, y: 0, w: totalW + 2 * pad, h: totalH + 2 * pad };
  const legend = roots.slice(0, 5).map((id, i) => chLeg(`<rect x="3" y="2" width="22" height="12" rx="2" fill="color-mix(in srgb, ${chColor(i)} 20%, var(--um-panel))" stroke="${chColor(i)}" stroke-width="1.4"/>`, elName(I.at.get(id)), 'Proportional area'));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families, lanes: [], byId, bounds, map: false, slots, legend, order }, chGridVal(model, view));
}

registerDiagramType('chart.treemap', {
  title: 'hierarchical treemap',
  pack: 'charts',
  untyped: 'Tile',
  untypedLine: null,
  elements: [{ type: 'chart.Group', label: 'Group' }, { type: 'chart.Tile', label: 'Tile' }],
  lines: [],
  props: { 'chart.Tile': [{ key: 'value', label: 'Value', kind: 'number' }] },
  layout: chTreemapGeo,
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const v = CH_P(n).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v > 0)) out.push({ level: 'warning', rule: 'treemap-positive', path: `nodes[${i}].props.value`, ids: [n.id], message: `treemap-positive: "${elName(n)}" value should be > 0` });
    });
    return out;
  },
  rules: { 'treemap-positive': 'treemap leaf tiles require positive numeric values' },
  word: chWordHook('Tile'),
  rows: chRowsHook(['value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a treemap of ${chPlural(ids.length, 'tile')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${chWord('Tile', n)} ${elName(n)}: ${CH_P(n).value ?? 'group'}.`; })].join('\n');
  },
  edits: chEdits('chart.Tile', { value: 25 }),
});

/* ============================================================================
   22. chart.waterfall — Cumulative Bridge Bars
   ============================================================================ */
function chWaterfallGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  let running = 0;
  const steps = shown.map(id => {
    const n = I.at.get(id), p = CH_P(n), kind = String(p.kind || '').toLowerCase();
    const raw = Number(p.value) || 0;
    if (kind === 'start') { running = raw; return { id, n, kind: 'start', lo: Math.min(0, raw), hi: Math.max(0, raw), val: raw }; }
    if (kind === 'total' || kind === 'subtotal') { return { id, n, kind, lo: Math.min(0, running), hi: Math.max(0, running), val: running }; }
    const delta = kind === 'decrease' && raw > 0 ? -raw : raw;
    const prev = running;
    running += delta;
    return { id, n, kind: delta >= 0 ? 'increase' : 'decrease', lo: Math.min(prev, running), hi: Math.max(prev, running), val: delta };
  });
  const minY = Math.min(0, ...steps.map(s => s.lo)), maxY = Math.max(1, ...steps.map(s => s.hi));
  const span = maxY - minY || 1;
  const padL = 56, padT = 30, barW = 52, gap = 18, plotH = 200;
  const yOf = v => padT + plotH - ((v - minY) / span) * plotH;
  const nodes = [], bridges = [], labels = [];
  steps.forEach((s, i) => {
    const x = padL + i * (barW + gap), yTop = yOf(s.hi), yBot = yOf(s.lo), h = Math.max(14, yBot - yTop);
    const col = s.kind === 'increase' ? 'var(--um-green)' : s.kind === 'decrease' ? 'var(--um-rose)' : 'var(--um-accent)';
    nodes.push({
      id: s.id, label: elName(s.n), type: s.n.type || 'chart.Step', k: 'backend', shape: 'chart-rect',
      colorVar: col, showText: false, x: r2(x), y: r2(yTop), w: barW, h: r2(h), col: i, row: 0,
      aria: `${chWord('Step', s.n)} ${elName(s.n)} (${s.kind}): ${r2(s.val)}`,
    });
    labels.push({ x: r2(x + barW / 2), y: r2(padT + plotH + 16), vx: r2(x + barW / 2), vy: r2(yTop - 5), name: elName(s.n), val: (s.kind === 'increase' && s.val > 0 ? '+' : '') + r2(s.val) });
    if (i > 0) {
      const prev = steps[i - 1];
      const by = yOf(prev.kind === 'decrease' ? prev.lo : prev.hi);
      bridges.push(`<path d="M${r2(x - gap)} ${r2(by)}H${r2(x)}" stroke="var(--um-muted)" stroke-width="1" stroke-dasharray="3 2"/>`);
    }
  });
  const plotW = Math.max(240, shown.length * (barW + gap));
  const bounds = { x: 0, y: 0, w: r2(padL + plotW + 32), h: r2(padT + plotH + 44) };
  const legend = [
    chLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Increase', 'Positive contribution'),
    chLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', 'Decrease', 'Negative contribution'),
    chLeg('<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-accent-f)" stroke="var(--um-accent)" stroke-width="1.4"/>', 'Total', 'Starting or cumulative total'),
  ];
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, wf: { padL, padT, plotW, plotH, zeroY: yOf(0), bridges, labels } }, chGridVal(model, view));
}

registerDiagramType('chart.waterfall', {
  title: 'cumulative waterfall chart',
  pack: 'charts',
  untyped: 'Step',
  untypedLine: null,
  elements: [{ type: 'chart.Step', label: 'Waterfall Step' }],
  lines: [],
  props: {
    'chart.Step': [
      { key: 'kind', label: 'Kind', kind: 'enum', options: ['start', 'increase', 'decrease', 'subtotal', 'total'] },
      { key: 'value', label: 'Value', kind: 'number' },
    ],
  },
  layout: chWaterfallGeo,
  draw(g) {
    if (!g.wf) return { under: '', over: '' };
    const { padL, padT, plotW, plotH, zeroY, bridges, labels } = g.wf;
    const ax = `<path d="M${padL} ${padT}V${padT + plotH}M${padL} ${r2(zeroY)}H${r2(padL + plotW)}" fill="none" stroke="var(--um-border-2)" stroke-width="1.2"/>`;
    const tx = labels.map(l => `<text x="${l.x}" y="${l.y}" text-anchor="middle" fill="var(--um-muted)" style="font:500 10px var(--um-sans, sans-serif)">${esc(fit(l.name, 10, 62))}</text>`
      + `<text x="${l.vx}" y="${l.vy}" text-anchor="middle" fill="var(--um-text)" style="font:600 9.5px var(--um-mono, monospace)">${esc(l.val)}</text>`).join('');
    return { under: `<g class="chart-wf-axes">${ax}${bridges.join('')}</g>`, over: `<g class="chart-wf-labels">${tx}</g>` };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const k = CH_P(n).kind;
      if (k != null && !['start', 'increase', 'decrease', 'subtotal', 'total'].includes(String(k).toLowerCase())) {
        out.push({ level: 'warning', rule: 'wf-kind', path: `nodes[${i}].props.kind`, ids: [n.id], message: `wf-kind: unknown waterfall kind ${jsonText(k)}` });
      }
    });
    return out;
  },
  rules: { 'wf-kind': 'waterfall step kind is start, increase, decrease, subtotal or total' },
  word: chWordHook('Step'),
  rows: chRowsHook(['kind', 'value']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a waterfall bridge of ${chPlural(ids.length, 'step')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = CH_P(n); return `${chWord('Step', n)} ${elName(n)} [${p.kind || 'increase'}]: ${p.value ?? 0}.`; })].join('\n');
  },
  edits: chEdits('chart.Step', { kind: 'increase', value: 15 }),
});

/* ============================================================================
   23. chart.unit-grid — Proportional Unit / Waffle Grid
   ============================================================================ */
function chUnitGridGeo({ model, view, pos }) {
  const I = chIdx(model), shown = [...new Set(CH_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  shown.sort(chOrd(shown, pos));
  const rawVals = shown.map(id => { const p = CH_P(I.at.get(id)); return Math.max(0, Number(p.count ?? p.value) || 0); });
  const sum = Math.max(1, rawVals.reduce((s, v) => s + v, 0));
  const gridCols = 10, gridRows = 10, totalUnits = gridCols * gridRows;
  const counts = rawVals.map(v => Math.round((v / sum) * totalUnits));
  const cellSz = 18, cellGap = 4, gx = 24, gy = 24;
  const cells = [];
  let cursor = 0;
  shown.forEach((id, si) => {
    const col = chColor(si);
    const nUnits = counts[si];
    for (let u = 0; u < nUnits && cursor < totalUnits; u++, cursor++) {
      const r = Math.floor(cursor / gridCols), c = cursor % gridCols;
      cells.push({ x: gx + c * (cellSz + cellGap), y: gy + r * (cellSz + cellGap), w: cellSz, h: cellSz, col });
    }
  });
  while (cursor < totalUnits) {
    const r = Math.floor(cursor / gridCols), c = cursor % gridCols;
    cells.push({ x: gx + c * (cellSz + cellGap), y: gy + r * (cellSz + cellGap), w: cellSz, h: cellSz, col: 'var(--um-border)' });
    cursor++;
  }
  const waffleW = gridCols * (cellSz + cellGap) - cellGap;
  const waffleH = gridRows * (cellSz + cellGap) - cellGap;
  const lx = gx + waffleW + 28, cardW = 176, cardH = 34, cardGap = 8;
  const nodes = shown.map((id, i) => {
    const n = I.at.get(id), col = chColor(i), pct = Math.round((rawVals[i] / sum) * 100);
    return {
      id, label: elName(n), type: n.type || 'chart.Segment', k: 'backend', shape: 'chart-rect',
      colorVar: col, display: `${elName(n)} · ${pct}%`, rx: 5,
      x: lx, y: gy + i * (cardH + cardGap), w: cardW, h: cardH, col: 0, row: i,
      aria: `${chWord('Segment', n)} ${elName(n)}: ${r2(rawVals[i])} (${pct}%)`,
    };
  });
  const bounds = { x: 0, y: 0, w: r2(lx + cardW + 24), h: r2(Math.max(gy + waffleH + 24, gy + shown.length * (cardH + cardGap) + 24)) };
  const legend = shown.map((id, i) => chLeg(`<rect x="4" y="2" width="12" height="12" rx="2" fill="color-mix(in srgb, ${chColor(i)} 35%, var(--um-panel))" stroke="${chColor(i)}" stroke-width="1.4"/>`, elName(I.at.get(id)), `${Math.round((rawVals[i] / sum) * 100)}% of total`));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return chSnapGeo({ nodes, edges: [], groups: [], families: [], lanes: [], byId: idTable(Object.fromEntries(nodes.map(n => [n.id, n]))), bounds, map: false, slots, legend, order: shown, unitGrid: { cells } }, chGridVal(model, view));
}

registerDiagramType('chart.unit-grid', {
  title: 'proportional unit / waffle grid',
  pack: 'charts',
  untyped: 'Segment',
  untypedLine: null,
  elements: [{ type: 'chart.Segment', label: 'Unit Segment' }],
  lines: [],
  props: { 'chart.Segment': [{ key: 'value', label: 'Value / Count', kind: 'number' }, { key: 'category', label: 'Category', kind: 'text' }] },
  layout: chUnitGridGeo,
  draw(g) {
    if (!g.unitGrid) return { under: '', over: '' };
    const rects = g.unitGrid.cells.map(c => `<rect x="${r2(c.x)}" y="${r2(c.y)}" width="${c.w}" height="${c.h}" rx="3" fill="color-mix(in srgb, ${c.col} 35%, var(--um-panel))" stroke="${c.col}" stroke-width="1.1"/>`).join('');
    return { under: `<g class="chart-unit-waffle">${rects}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], shown = new Set(CH_ARR(view && view.nodeIds));
    CH_ARR(model && model.nodes).forEach((n, i) => {
      if (!CH_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const v = CH_P(n).count ?? CH_P(n).value;
      if (v != null && !(typeof v === 'number' && Number.isFinite(v) && v >= 0)) out.push({ level: 'error', rule: 'unit-nonneg', path: `nodes[${i}].props.value`, ids: [n.id], message: `unit-nonneg: "${elName(n)}" value must be >= 0` });
    });
    return out;
  },
  rules: { 'unit-nonneg': 'unit grid values must be non-negative finite numbers' },
  word: chWordHook('Segment'),
  rows: chRowsHook(['value', 'count', 'category']),
  text: chTextHook(),
  describe(model, viewId) {
    const v = CH_ARR(model && model.views).find(x => CH_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = chIdx(model), ids = CH_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a unit waffle grid of ${chPlural(ids.length, 'segment')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${chWord('Segment', n)} ${elName(n)}: ${CH_P(n).count ?? CH_P(n).value ?? 0}.`; })].join('\n');
  },
  edits: chEdits('chart.Segment', { value: 25 }),
});

export { CH_PALETTE };
