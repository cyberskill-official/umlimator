import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import '../src/packs/charts.js';

import { MOTION_ARCHETYPES, diagramOf } from '../src/core/registry.js';
import { apply } from '../src/core/apply.js';
import { layout, check } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { diff } from '../src/map/diff.js';
import { describe } from '../src/map/insight.js';
import { mapContext } from '../src/map/context.js';
import { autoStoriesFor } from '../src/map/stories.js';
import { svgOf } from '../src/draw/svg.js';
import { overlapIssues } from '../src/layout/audit.js';
import { tablesOf } from '../src/page/print.js';

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;

const M6_TYPES = [
  'chart.donut',
  'chart.boxplot',
  'chart.pareto',
  'chart.sunburst',
  'chart.chord',
  'chart.bullet',
  'chart.slope',
  'chart.bump',
  'chart.dumbbell',
];

const EXPECTED_ARCHETYPES = {
  'chart.donut': 'data-morph',
  'chart.boxplot': 'data-morph',
  'chart.pareto': 'data-morph',
  'chart.sunburst': 'hierarchy-unfold',
  'chart.chord': 'packet-flow',
  'chart.bullet': 'data-morph',
  'chart.slope': 'data-morph',
  'chart.bump': 'timeline-sweep',
  'chart.dumbbell': 'data-morph',
};

const FIXTURES = {
  'chart.donut': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 's1', type: 'chart.Slice', label: 'Compute', props: { value: 50, category: 'Infra' } },
      { id: 's2', type: 'chart.Slice', label: 'Storage', props: { value: 30, category: 'Data' } },
      { id: 's3', type: 'chart.Slice', label: 'Network', props: { value: 20, category: 'Net' } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Spend Donut', diagram: 'chart.donut', nodeIds: ['s1', 's2', 's3'] }],
  }),
  'chart.boxplot': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'b1', type: 'chart.Distribution', label: 'API', props: { min: 10, q1: 22, median: 35, q3: 48, max: 70, outliers: [88], violin: true } },
      { id: 'b2', type: 'chart.Distribution', label: 'DB', props: { samples: [12, 18, 21, 25, 29, 34, 42, 65], violin: true } },
      { id: 'b3', type: 'chart.Distribution', label: 'Cache', props: { min: 4, q1: 8, median: 12, q3: 18, max: 28 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Latency Boxplot', diagram: 'chart.boxplot', nodeIds: ['b1', 'b2', 'b3'] }],
  }),
  'chart.pareto': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'p1', type: 'chart.Category', label: 'Config', props: { value: 48 } },
      { id: 'p2', type: 'chart.Category', label: 'Timeouts', props: { value: 32 } },
      { id: 'p3', type: 'chart.Category', label: 'Certs', props: { value: 12 } },
      { id: 'p4', type: 'chart.Category', label: 'OOM', props: { value: 8 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Incident Pareto', diagram: 'chart.pareto', nodeIds: ['p1', 'p2', 'p3', 'p4'] }],
  }),
  'chart.sunburst': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'r1', type: 'chart.Root', label: 'Americas', props: { value: 100 } },
      { id: 'r2', type: 'chart.Root', label: 'EMEA', props: { value: 60 } },
      { id: 'c1', type: 'chart.Sector', label: 'US Ent', parent: 'r1', props: { value: 65 } },
      { id: 'c2', type: 'chart.Sector', label: 'US SMB', parent: 'r1', props: { value: 35 } },
      { id: 'c3', type: 'chart.Sector', label: 'UK', parent: 'r2', props: { value: 60 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'ARR Sunburst', diagram: 'chart.sunburst', nodeIds: ['r1', 'r2', 'c1', 'c2', 'c3'] }],
  }),
  'chart.chord': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'us', type: 'chart.Entity', label: 'US-East' },
      { id: 'eu', type: 'chart.Entity', label: 'EU-West' },
      { id: 'ap', type: 'chart.Entity', label: 'AP-South' },
    ],
    edges: [
      { id: 'e1', type: 'chart.Chord', from: 'us', to: 'eu', props: { value: 40 } },
      { id: 'e2', type: 'chart.Chord', from: 'eu', to: 'ap', props: { value: 25 } },
      { id: 'e3', type: 'chart.Chord', from: 'ap', to: 'us', props: { value: 15 } },
    ],
    views: [{ id: 'v', title: 'Region Chord', diagram: 'chart.chord', nodeIds: ['us', 'eu', 'ap'] }],
  }),
  'chart.bullet': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'k1', type: 'chart.Metric', label: 'ARR', props: { actual: 86, target: 80, prev: 70, ranges: [50, 75, 100] } },
      { id: 'k2', type: 'chart.Metric', label: 'CSAT', props: { actual: 72, target: 85, prev: 65, ranges: [55, 78, 100] } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'KPI Bullets', diagram: 'chart.bullet', nodeIds: ['k1', 'k2'] }],
  }),
  'chart.slope': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'm1', type: 'chart.Slope', label: 'SSO', props: { before: 45, after: 82 } },
      { id: 'm2', type: 'chart.Slope', label: 'MFA', props: { before: 22, after: 68 } },
      { id: 'm3', type: 'chart.Slope', label: 'Basic', props: { before: 50, after: 14 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Auth Slope', diagram: 'chart.slope', nodeIds: ['m1', 'm2', 'm3'] }],
  }),
  'chart.bump': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 's1', type: 'chart.Series', label: 'TypeScript', props: { ranks: [3, 2, 1, 1] } },
      { id: 's2', type: 'chart.Series', label: 'Python', props: { ranks: [1, 1, 2, 2] } },
      { id: 's3', type: 'chart.Series', label: 'Go', props: { ranks: [2, 3, 3, 3] } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Rank Bump', diagram: 'chart.bump', nodeIds: ['s1', 's2', 's3'] }],
  }),
  'chart.dumbbell': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'd1', type: 'chart.Range', label: 'Enterprise', props: { start: 84, end: 36 } },
      { id: 'd2', type: 'chart.Range', label: 'Mid-Market', props: { start: 58, end: 24 } },
      { id: 'd3', type: 'chart.Range', label: 'Partner', props: { start: 40, end: 72 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Onboarding Dumbbell', diagram: 'chart.dumbbell', nodeIds: ['d1', 'd2', 'd3'] }],
  }),
};

function makeMiniSvg(markup) {
  const VOID_TAGS = new Set(['path', 'rect', 'line', 'circle', 'ellipse', 'polygon', 'polyline', 'image', 'use']);
  class MiniEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this.dataset = {};
      this._classes = new Set();
      const st = new Map();
      const self = this;
      this.classList = {
        add: (...xs) => xs.forEach(x => self._classes.add(x)),
        remove: (...xs) => xs.forEach(x => self._classes.delete(x)),
        toggle: (x, f) => { const on = f !== undefined ? !!f : !self._classes.has(x); if (on) self._classes.add(x); else self._classes.delete(x); return on; },
        contains: x => self._classes.has(x),
      };
      this.style = {
        setProperty(k, v) { if (v === '' || v == null) st.delete(k); else st.set(k, String(v)); },
        getPropertyValue(k) { return st.get(k) || ''; },
        get opacity() { return st.get('opacity') || ''; },
        set opacity(v) { if (v === '' || v == null) st.delete('opacity'); else st.set('opacity', String(v)); },
        get transform() { return st.get('transform') || ''; },
        set transform(v) { if (v === '' || v == null) st.delete('transform'); else st.set('transform', String(v)); },
        get transformOrigin() { return st.get('transform-origin') || ''; },
        set transformOrigin(v) { if (v === '' || v == null) st.delete('transform-origin'); else st.set('transform-origin', String(v)); },
        get strokeDasharray() { return st.get('stroke-dasharray') || ''; },
        set strokeDasharray(v) { if (v === '' || v == null) st.delete('stroke-dasharray'); else st.set('stroke-dasharray', String(v)); },
        get strokeDashoffset() { return st.get('stroke-dashoffset') || ''; },
        set strokeDashoffset(v) { if (v === '' || v == null) st.delete('stroke-dashoffset'); else st.set('stroke-dashoffset', String(v)); },
      };
    }
    get ownerDocument() { return { createElementNS: (_ns, t) => new MiniEl(t) }; }
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
      if (k === 'class') this._classes = new Set(String(v).split(/\s+/).filter(Boolean));
      if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
    }
    getAttribute(k) { return k === 'class' ? [...this._classes].join(' ') : (this.attrs.get(k) ?? null); }
    hasAttribute(k) { return k === 'class' ? this._classes.size > 0 : this.attrs.has(k); }
    appendChild(c) { if (c.parentNode) c.remove(); c.parentNode = this; this.children.push(c); return c; }
    removeChild(c) { if (c && c.parentNode === this) c.remove(); return c; }
    remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter(c => c !== this); this.parentNode = null; } }
    animate() { return { cancel() {}, pause() {}, play() {} }; }
    getTotalLength() { return 120; }
    matches(sel) {
      return sel.split(',').some(raw => {
        const s = raw.trim(); if (!s) return false;
        const cls = [...s.matchAll(/\.([A-Za-z0-9_-]+)/g)].map(m => m[1]);
        const attrs = [...s.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)];
        const tag = s.match(/^[A-Za-z][A-Za-z0-9-]*/)?.[0];
        return (!tag || this.tagName === tag.toUpperCase())
          && cls.every(c => this._classes.has(c))
          && attrs.every(([, k, v]) => (v !== undefined ? this.getAttribute(k) === v : this.hasAttribute(k)));
      });
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = el => { for (const c of el.children) { if (c.matches(sel)) out.push(c); walk(c); } };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }
  const root = new MiniEl('root'), st = [root];
  for (const m of String(markup).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
    if (m[0].startsWith('</')) { if (st.length > 1) st.pop(); continue; }
    const el = new MiniEl(m[1]);
    for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], a[2]);
    st.at(-1).appendChild(el);
    if (!m[3] && !VOID_TAGS.has(m[1].toLowerCase())) st.push(el);
  }
  return root.children[0];
}

test('M6: charts.js has zero color literals, zero Math.random/Date.now/network calls, and preserves all 8 baseline + 9 Phase 4 types', () => {
  const src = readFileSync(new URL('../src/packs/charts.js', import.meta.url), 'utf8');
  assert.deepEqual(src.match(COLOR_RE) || [], []);
  assert.doesNotMatch(src, /\bMath\.random\s*\(|\bDate\.now\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b/);

  for (const base of ['chart.sankey', 'chart.bar', 'chart.line', 'chart.scatter', 'chart.heatmap', 'chart.treemap', 'chart.waterfall', 'chart.unit-grid']) {
    assert.ok(diagramOf({ diagram: base }), `baseline ${base} missing`);
  }
  for (const id of M6_TYPES) {
    const T = diagramOf({ diagram: id });
    assert.ok(T, `missing M6 type ${id}`);
    assert.equal(T.pack, 'charts');
    assert.ok(typeof T.title === 'string' && T.title.length > 0);
    assert.ok(Array.isArray(T.elements) && T.elements.length > 0);
    assert.ok(Array.isArray(T.lines));
    assert.ok(T.rules && Object.keys(T.rules).length > 0);
    assert.equal(typeof T.validate, 'function');
    assert.equal(typeof T.describe, 'function');
    assert.equal(typeof T.word, 'function');
    assert.equal(typeof T.rows, 'function');
    assert.equal(typeof T.text, 'function');
    assert.ok(T.edits && ['add', 'connect', 'rename', 'remove', 'moveTo'].every(k => typeof T.edits[k] === 'function'), `${id} missing full edits`);
    assert.ok(T.motion && MOTION_ARCHETYPES.includes(T.motion.archetype));
    assert.equal(T.motion.archetype, EXPECTED_ARCHETYPES[id]);
  }
});

test('M6: all 9 new chart types pass validate, deterministic layout, 3-tier SVG (.n-mask/.n-body/.n-accent), direction/grid/pins/stableFrom, check(), describe(), edits, and motion SPI', () => {
  for (const id of M6_TYPES) {
    const m = FIXTURES[id]();
    assert.deepEqual(validate(m).filter(p => p.level === 'error'), [], `${id} validate errors`);

    const g1 = layout(m, 'v');
    const g2 = layout(m, 'v');
    const sig = g => JSON.stringify({ nodes: g.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]), bounds: g.bounds, order: g.order });
    assert.equal(sig(g1), sig(g2), `${id} layout not deterministic`);
    assert.deepEqual(overlapIssues(g1, id), [], `${id} has node overlaps`);
    assert.deepEqual(check(m, 'v'), [], `${id} check() not clean`);

    const T = diagramOf({ diagram: id });
    const layers = typeof T.draw === 'function' ? T.draw(g1) : { under: '', over: '' };
    const svgStr = svgOf(g1, { title: m.views[0].title, under: layers.under, over: layers.over });
    assert.ok(svgStr.startsWith('<svg ') && svgStr.endsWith('</svg>'));
    assert.deepEqual(svgStr.match(COLOR_RE) || [], [], `${id} SVG contains color literal`);
    assert.ok(svgStr.includes('n-mask'), `${id} missing .n-mask`);
    assert.ok(svgStr.includes('n-body'), `${id} missing .n-body`);
    assert.ok(svgStr.includes('n-accent'), `${id} missing .n-accent`);
    for (const n of g1.nodes) assert.ok(svgStr.includes(`data-id="${n.id}"`), `${id} missing node ${n.id}`);

    // Domain-specific geometry checks
    if (id === 'chart.pareto') assert.ok(svgStr.includes('80%') && svgStr.includes('chart-pareto-curve'));
    if (id === 'chart.boxplot') assert.ok(svgStr.includes('chart-p4-boxplot'));
    if (id === 'chart.bullet') assert.ok(svgStr.includes('chart-bullet-actual') && svgStr.includes('chart-bullet-target'));
    if (id === 'chart.slope') assert.ok(svgStr.includes('chart-slope-line'));
    if (id === 'chart.bump') assert.ok(svgStr.includes('chart-bump-ribbon'));
    if (id === 'chart.dumbbell') assert.ok(svgStr.includes('chart-db-bar') && svgStr.includes('chart-db-end'));
    if (id === 'chart.chord') assert.ok(svgStr.includes('chart-chord-ribbon') && svgStr.includes('chart-chord-arc'));
    if (id === 'chart.sunburst') assert.ok(svgStr.includes('chart-sunburst-arc'));
    if (id === 'chart.donut') assert.ok(svgStr.includes('chart-donut-slice'));

    // Grid snapping + direction: 'down'
    const mDG = { ...m, grid: 8, views: [{ ...m.views[0], direction: 'down', grid: 8 }] };
    const gd = layout(mDG, 'v');
    assert.deepEqual(overlapIssues(gd, id), [], `${id} direction:down has overlaps`);
    for (const n of gd.nodes) {
      assert.equal(n.x % 8, 0, `${id} x not snapped to 8`);
      assert.equal(n.y % 8, 0, `${id} y not snapped to 8`);
      assert.equal(n.w % 8, 0, `${id} w not snapped to 8`);
      assert.equal(n.h % 8, 0, `${id} h not snapped to 8`);
    }

    // view.layout pins
    const first = g1.nodes[0];
    const mPin = { ...m, views: [{ ...m.views[0], layout: { [first.id]: [first.col, first.row + 1] } }] };
    const gp = layout(mPin, 'v');
    // chart.chord reads no pin (layout.pins false, tests/pack-pins.test.mjs): the arc and its card are where they were
    assert.equal(gp.byId[first.id].row, T.layout.pins === false ? first.row : first.row + 1, `${id} layout pin not honored`);
    assert.deepEqual(overlapIssues(gp, id), [], `${id} pinned layout has overlaps`);

    // describe()
    const desc = describe(m, 'v');
    assert.ok(typeof desc === 'string' && desc.includes(m.views[0].title));

    // edits (add, rename, moveTo, remove, connect) + diff + stableFrom
    const added = apply(m, T.edits.add(m, m.views[0], T.elements[0], 'Added Item'));
    assert.equal(added.nodes.length, m.nodes.length + 1);
    const d = diff(m, added);
    assert.ok(d.model && d.stableFrom);
    const gs = layout(d.model, 'v', { stableFrom: d.stableFrom });
    assert.ok(gs.nodes.length >= g1.nodes.length);

    const renamed = apply(m, T.edits.rename(m, m.views[0], first.id, 'Updated Label'));
    assert.equal(renamed.nodes.find(n => n.id === first.id).label, 'Updated Label');
    const moved = apply(m, T.edits.moveTo(m, m.views[0], first.id, { by: [1, 1] }));
    assert.deepEqual(moved.views[0].layout[first.id], [1, 1]);
    const leaf = m.nodes.find(x => !m.nodes.some(y => y.parent === x.id)) || m.nodes[0];
    const removed = apply(m, T.edits.remove(m, m.views[0], [leaf.id], true));
    assert.equal(removed.nodes.length, m.nodes.length - 1);
    if (id === 'chart.chord') {
      const conn = apply(m, T.edits.connect(m, m.views[0], m.nodes[0].id, m.nodes[1].id, {}, T.lines[0]));
      assert.equal(conn.edges.length, m.edges.length + 1);
    }

    // Motion SPI: enter (.um-still safety), interact, simulate, scrub(0..1 clean at t=1), autoStoriesFor
    assert.deepEqual(T.motion.enter(makeMiniSvg(svgStr), g1, { still: true }), []);
    const svgDom = makeMiniSvg(svgStr);
    T.motion.interact(svgDom, g1, first.id, true);
    T.motion.interact(svgDom, g1, first.id, false);
    if (typeof T.motion.simulate === 'function') {
      T.motion.simulate(svgDom, g1, { mode: 'before' });
      T.motion.simulate(svgDom, g1, { mode: 'after' });
    }
    T.motion.scrub(svgDom, g1, 0);
    T.motion.scrub(svgDom, g1, 0.5);
    T.motion.scrub(svgDom, g1, 1);
    assert.equal(svgDom.querySelectorAll('.um-wave,.um-trip,.um-trace-hot').length, 0, `${id} scrub(1) left transient overlays`);
    svgDom.querySelectorAll('.node').forEach(el => {
      const op = el.style.getPropertyValue('opacity');
      assert.ok(op === '' || Number(op) >= 0.999, `${id} scrub(1) left low opacity ${op}`);
    });

    const stories = autoStoriesFor(mapContext(m), 'v');
    assert.ok(Array.isArray(stories) && stories.length >= 1 && stories[0].steps.length >= 1, `${id} missing story`);
  }
});

test('M6: validation rules fire accurately across all 9 new chart types', () => {
  const cases = [
    ['chart.donut', m => { m.nodes[0].props.value = -5; }, 'donut-value'],
    ['chart.boxplot', m => { m.nodes[0].props = { min: 50, q1: 20, median: 30, q3: 40, max: 60 }; }, 'boxplot-order'],
    ['chart.pareto', m => { m.nodes[0].props.value = -1; }, 'pareto-nonneg'],
    ['chart.sunburst', m => { m.nodes[0].props.value = 0; }, 'sunburst-positive'],
    ['chart.chord', m => { m.edges[0].props.value = -10; }, 'chord-value'],
    ['chart.bullet', m => { m.nodes[0].props.actual = -3; }, 'bullet-ranges'],
    ['chart.slope', m => { m.nodes[0].props.after = NaN; }, 'slope-numeric'],
    ['chart.bump', m => { m.nodes[0].props.ranks = [0, 2]; }, 'bump-rank'],
    ['chart.dumbbell', m => { m.nodes[0].props.end = Infinity; }, 'dumbbell-numeric'],
  ];
  for (const [id, mutate, rule] of cases) {
    const m = FIXTURES[id]();
    mutate(m);
    const probs = validate(m);
    assert.ok(probs.some(p => p.rule === rule && p.level === 'error'), `${id} did not trigger ${rule}`);
  }
});

test('M6: all 9 types pass audit 30 & audit 35 invariants', () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (const d of M6_TYPES) {
      const T = diagramOf({ diagram: d });
      for (const type of [undefined, '', 'fooBar']) {
        const has = type === undefined ? {} : { type };
        const m = {
          schemaVersion: 2,
          nodes: [{ id: 'x', label: 'Thing', ...has, members: [{ id: 'mm', label: 'zork', ...has }] }, { id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
          edges: [],
          views: [{ id: 'v', diagram: d, title: 'V', nodeIds: ['x', 'a', 'b'], edges: [{ id: 'e', from: 'a', to: 'b', label: 'qux', ...has }] }],
        };
        const g = layout(m, 'v'), n = g.nodes.find(y => y.id === 'x');
        assert.ok(n && typeof n.aria === 'string' && n.aria.includes(' Thing'), `${d} ${type} bad aria`);
        const ctx = mapContext(m);
        const [els] = tablesOf(ctx, ctx.V.v, ctx.buildGeo('v'));
        assert.ok(els.rows.some(r => r.includes('<b>Thing</b>')), `${d} missing Thing row`);
      }
      const relabel = (m, val) => {
        const go = x => { if (x && typeof x === 'object' && x.id != null) { if (val === undefined) delete x.label; else x.label = val; } };
        (m.nodes || []).forEach(go);
        (m.edges || []).forEach(go);
        return m;
      };
      const said = m => {
        const ctx = mapContext(m);
        return { v: validate(m).map(p => p.message), d: describe(m, 'v'), s: ctx.buildView('v').markup.replace(/\bg\d+-/g, 'g-') };
      };
      const m0 = FIXTURES[d]();
      assert.deepEqual(said(relabel(structuredClone(m0), '')), said(relabel(structuredClone(m0), undefined)), `${d} audit 35 mismatch`);
    }
  } finally {
    console.warn = warn;
  }
});

test('M6 regression: compare Before cleanup after scrub(0), string-view edits.add, and vertical chart.bullet motion', () => {
  // 1. scrub(0) followed by simulate({ mode: 'before', active: true }) clears scrub(0) inline styles
  for (const id of ['chart.bullet', 'chart.slope', 'chart.bump', 'chart.dumbbell']) {
    const T = diagramOf({ diagram: id });
    const m = FIXTURES[id]();
    const { g, markup } = mapContext(m).buildView('v');
    const svg = makeMiniSvg(markup);
    T.motion.scrub(svg, g, 0);
    T.motion.simulate(svg, g, { mode: 'before', active: true });
    if (id === 'chart.bullet') {
      for (const el of svg.querySelectorAll('.node[data-id]')) {
        assert.equal(el.style.opacity, '', 'chart.bullet before must clear scrub(0) node opacity');
      }
      for (const bar of svg.querySelectorAll('.chart-bullet-actual')) {
        assert.match(bar.style.transform, /^scaleX\(/);
        assert.equal(bar.style.opacity, '0.78');
      }
    } else if (id === 'chart.slope') {
      for (const ln of svg.querySelectorAll('.chart-slope-line')) {
        assert.equal(ln.style.strokeDashoffset, '', 'chart.slope before must clear strokeDashoffset');
        assert.equal(ln.style.strokeDasharray, '4 4');
        assert.equal(ln.style.opacity, '0.45');
      }
    } else if (id === 'chart.bump') {
      for (const el of svg.querySelectorAll('.node[data-id]')) {
        assert.equal(el.style.opacity, '', 'chart.bump before must clear scrub(0) node opacity');
      }
      for (const rb of svg.querySelectorAll('.chart-bump-ribbon')) {
        assert.equal(rb.style.strokeDashoffset, '', 'chart.bump before must clear strokeDashoffset');
        assert.equal(rb.style.opacity, '0.25');
      }
    } else if (id === 'chart.dumbbell') {
      for (const el of svg.querySelectorAll('.node[data-id]')) {
        assert.equal(el.style.opacity, '', 'chart.dumbbell before must clear scrub(0) node opacity');
      }
      for (const bar of svg.querySelectorAll('.chart-db-bar')) {
        assert.equal(bar.style.transform, '', 'chart.dumbbell before must clear scrub(0) bar transform');
        assert.equal(bar.style.opacity, '0.25');
      }
    }
  }

  // 2. String-view edits.add across all 8 baseline + 9 Phase 4 chart types
  const BASE_CHARTS = ['chart.sankey', 'chart.bar', 'chart.line', 'chart.scatter', 'chart.heatmap', 'chart.treemap', 'chart.waterfall', 'chart.unit-grid'];
  for (const id of [...BASE_CHARTS, ...M6_TYPES]) {
    const T = diagramOf({ diagram: id });
    const e0 = typeof T.elements[0] === 'string' ? T.elements[0] : T.elements[0].type;
    const m = { schemaVersion: 2, root: 'v', nodes: [{ id: 'n1', type: e0, label: 'N1' }], edges: [], views: [{ id: 'v', title: 'V', diagram: id, nodeIds: ['n1'] }] };
    const cmds = T.edits.add(m, 'v', T.elements[0], 'Added String View');
    assert.ok(Array.isArray(cmds) && cmds.length > 0 && cmds[0].view === 'v', `${id} string-view edits.add must emit view: "v"`);
    const next = apply(m, cmds);
    assert.equal(next.views[0].nodeIds.length, 2, `${id} apply adds nodeId to view`);
  }

  // 3. Vertical chart.bullet (direction: 'down') emits data-ty and uses scaleY with bottom origin
  const bulletT = diagramOf({ diagram: 'chart.bullet' });
  const mVert = FIXTURES['chart.bullet']();
  mVert.views[0].direction = 'down';
  const builtVert = mapContext(mVert).buildView('v');
  const svgVert = makeMiniSvg(builtVert.markup);
  const bars = svgVert.querySelectorAll('.chart-bullet-actual');
  assert.equal(bars.length, 2);
  for (const bar of bars) {
    assert.ok(Number(bar.getAttribute('data-ty')) > 0, 'vertical chart.bullet emits positive data-ty');
  }
  bulletT.motion.scrub(svgVert, builtVert.g, 0.5);
  for (const bar of bars) {
    const ty = Number(bar.getAttribute('data-ty'));
    assert.equal(bar.style.transformOrigin, `0px ${ty}px`, 'vertical scrub uses bottom transformOrigin');
    assert.match(bar.style.transform, /^scaleY\(/, 'vertical scrub uses scaleY');
  }
  bulletT.motion.scrub(svgVert, builtVert.g, 0);
  bulletT.motion.simulate(svgVert, builtVert.g, { mode: 'before', active: true });
  for (const bar of bars) {
    const ty = Number(bar.getAttribute('data-ty'));
    assert.equal(bar.style.transformOrigin, `0px ${ty}px`, 'vertical before uses bottom transformOrigin');
    assert.match(bar.style.transform, /^scaleY\(/, 'vertical before uses scaleY');
    assert.equal(bar.style.opacity, '0.78');
  }
  for (const el of svgVert.querySelectorAll('.node[data-id]')) {
    assert.equal(el.style.opacity, '', 'vertical before clears scrub(0) node opacity');
  }
});
