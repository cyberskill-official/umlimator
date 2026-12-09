import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import '../src/packs/charts.js';
import { CH2_PACK } from '../src/packs/charts2.js';
import '../src/map/typed.js';
import '../src/typed/layout.js';
import '../src/typed/draw.js';
import '../src/typed/edit.js';

import { MOTION_ARCHETYPES, diagramOf } from '../src/core/registry.js';
import { apply } from '../src/core/apply.js';
import { layout, check } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { diff } from '../src/map/diff.js';
import { describe } from '../src/map/insight.js';
import { svgOf } from '../src/draw/svg.js';
import { overlapIssues } from '../src/layout/audit.js';
import { mapContext } from '../src/map/context.js';
import { autoStoriesFor } from '../src/map/stories.js';
import { tablesOf } from '../src/page/print.js';

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;

const EXPECTED_9_TYPES = [
  'chart.ridgeline',
  'chart.upset',
  'chart.calendar',
  'chart.candlestick',
  'chart.parallel',
  'chart.marimekko',
  'chart.alluvial',
  'chart.forest',
  'chart.hexmap',
];

const INLINE_FIXTURES = {
  'chart.ridgeline': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'r1', type: 'chart.Ridge', label: 'Jan', props: { group: 'Q1', peak: 0.9, values: [0.1, 0.4, 0.9, 0.5, 0.15] } },
      { id: 'r2', type: 'chart.Ridge', label: 'Feb', props: { group: 'Q1', peak: 0.95, values: [0.2, 0.7, 0.95, 0.35, 0.1] } },
      { id: 'r3', type: 'chart.Ridge', label: 'Mar', props: { group: 'Q1', peak: 1.0, values: [0.3, 0.85, 1.0, 0.4, 0.08] } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Ridgeline Test', diagram: 'chart.ridgeline', nodeIds: ['r1', 'r2', 'r3'] }],
  }),
  'chart.upset': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 's1', type: 'chart.Set', label: 'Set A', props: { size: 70 } },
      { id: 's2', type: 'chart.Set', label: 'Set B', props: { size: 55 } },
      { id: 's3', type: 'chart.Set', label: 'Set C', props: { size: 40 } },
      { id: 'i1', type: 'chart.Intersection', label: 'A & B', props: { sets: ['s1', 's2'], size: 32 } },
      { id: 'i2', type: 'chart.Intersection', label: 'A & B & C', props: { sets: ['s1', 's2', 's3'], size: 14 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'UpSet Test', diagram: 'chart.upset', nodeIds: ['s1', 's2', 's3', 'i1', 'i2'] }],
  }),
  'chart.calendar': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'd1', type: 'chart.Day', label: 'Jan 05', props: { date: '2026-01-05', value: 4 } },
      { id: 'd2', type: 'chart.Day', label: 'Jan 06', props: { date: '2026-01-06', value: 12 } },
      { id: 'd3', type: 'chart.Day', label: 'Jan 12', props: { date: '2026-01-12', value: 20 } },
      { id: 'd4', type: 'chart.Day', label: 'Feb 02', props: { date: '2026-02-02', value: 8 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Calendar Test', diagram: 'chart.calendar', nodeIds: ['d1', 'd2', 'd3', 'd4'] }],
  }),
  'chart.candlestick': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'c1', type: 'chart.Candle', label: 'D1', props: { open: 100, high: 108, low: 98, close: 106, volume: 900 } },
      { id: 'c2', type: 'chart.Candle', label: 'D2', props: { open: 106, high: 110, low: 101, close: 102, volume: 1100 } },
      { id: 'c3', type: 'chart.Candle', label: 'D3', props: { open: 102, high: 114, low: 100, close: 112, volume: 1500 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Candlestick Test', diagram: 'chart.candlestick', nodeIds: ['c1', 'c2', 'c3'] }],
  }),
  'chart.parallel': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'a1', type: 'chart.Axis', label: 'Speed', props: { min: 0, max: 100, unit: 'ms' } },
      { id: 'a2', type: 'chart.Axis', label: 'Cost', props: { min: 0, max: 100, unit: 'USD' } },
      { id: 'a3', type: 'chart.Axis', label: 'Score', props: { min: 0, max: 100, unit: 'pts' } },
      { id: 'p1', type: 'chart.Series', label: 'Alpha', props: { values: { a1: 80, a2: 30, a3: 90 }, highlight: true } },
      { id: 'p2', type: 'chart.Series', label: 'Beta', props: { values: { a1: 50, a2: 65, a3: 70 } } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Parallel Test', diagram: 'chart.parallel', nodeIds: ['a1', 'a2', 'a3', 'p1', 'p2'] }],
  }),
  'chart.marimekko': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'm1', type: 'chart.Tile', label: 'Ent NA', props: { column: 'NA', row: 'Enterprise', value: 80 } },
      { id: 'm2', type: 'chart.Tile', label: 'SMB NA', props: { column: 'NA', row: 'SMB', value: 40 } },
      { id: 'm3', type: 'chart.Tile', label: 'Ent EU', props: { column: 'EU', row: 'Enterprise', value: 45 } },
      { id: 'm4', type: 'chart.Tile', label: 'SMB EU', props: { column: 'EU', row: 'SMB', value: 35 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Marimekko Test', diagram: 'chart.marimekko', nodeIds: ['m1', 'm2', 'm3', 'm4'] }],
  }),
  'chart.alluvial': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'st1', type: 'chart.Stage', label: 'Web', props: { step: 0, cohort: 'In' } },
      { id: 'st2', type: 'chart.Stage', label: 'App', props: { step: 0, cohort: 'In' } },
      { id: 'st3', type: 'chart.Stage', label: 'Trial', props: { step: 1, cohort: 'Mid' } },
      { id: 'st4', type: 'chart.Stage', label: 'Paid', props: { step: 2, cohort: 'Out' } },
    ],
    edges: [
      { id: 'e1', type: 'chart.Flow', from: 'st1', to: 'st3', props: { value: 60 } },
      { id: 'e2', type: 'chart.Flow', from: 'st2', to: 'st3', props: { value: 40 } },
      { id: 'e3', type: 'chart.Flow', from: 'st3', to: 'st4', props: { value: 75 } },
    ],
    views: [{ id: 'v', title: 'Alluvial Test', diagram: 'chart.alluvial', nodeIds: ['st1', 'st2', 'st3', 'st4'] }],
  }),
  'chart.forest': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'f1', type: 'chart.Study', label: 'Trial 1', props: { effect: 0.4, ciLow: 0.1, ciHigh: 0.7, weight: 30 } },
      { id: 'f2', type: 'chart.Study', label: 'Trial 2', props: { effect: 0.25, ciLow: -0.05, ciHigh: 0.55, weight: 25 } },
      { id: 'f3', type: 'chart.Summary', label: 'Pooled', props: { effect: 0.34, ciLow: 0.14, ciHigh: 0.54 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Forest Test', diagram: 'chart.forest', nodeIds: ['f1', 'f2', 'f3'] }],
  }),
  'chart.hexmap': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'h1', type: 'chart.Hex', label: 'USW', props: { q: 0, r: 0, code: 'USW', value: 82, cluster: 'NA' } },
      { id: 'h2', type: 'chart.Hex', label: 'USE', props: { q: 1, r: 0, code: 'USE', value: 94, cluster: 'NA' } },
      { id: 'h3', type: 'chart.Hex', label: 'EUW', props: { q: 0, r: 1, code: 'EUW', value: 65, cluster: 'EU' } },
      { id: 'h4', type: 'chart.Hex', label: 'APE', props: { q: 1, r: 1, code: 'APE', value: 51, cluster: 'AP' } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Hexmap Test', diagram: 'chart.hexmap', nodeIds: ['h1', 'h2', 'h3', 'h4'] }],
  }),
};

test('charts2.js has zero color literals, zero RNG/clock/network calls, and strict CH2_ prefix + ESM contract', () => {
  assert.equal(CH2_PACK, 'charts2');
  const src = readFileSync(new URL('../src/packs/charts2.js', import.meta.url), 'utf8');
  assert.deepEqual(src.match(COLOR_RE) || [], [], 'charts2.js must contain zero literal colors');
  assert.doesNotMatch(src, /\bDate\.now\s*\(|\bMath\.random\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b/);

  const lines = src.trimEnd().split('\n');
  let seenBody = false;
  lines.forEach((l, idx) => {
    if (l.startsWith('import ')) assert.equal(seenBody, false, `line ${idx + 1} import after body`);
    else if (l !== '') seenBody = true;
  });
  assert.equal(lines[lines.length - 1], 'export { CH2_PACK };');

  // Top-level declarations (excluding imports, export, SHAPE[...] assignments, registerDiagramType calls) must be CH2_ prefixed
  for (const m of src.matchAll(/^(?:const|let|var|function|async function|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm)) {
    assert.ok(m[1].startsWith('CH2_'), `top-level identifier "${m[1]}" must start with CH2_`);
  }
});

test('all 9 charts2 types register complete descriptors, layout cleanly, emit 3-tier SVG, and support edits', () => {
  for (const id of EXPECTED_9_TYPES) {
    const T = diagramOf({ diagram: id });
    assert.ok(T, `missing diagram type ${id}`);
    assert.equal(T.pack, 'charts2');
    assert.ok(typeof T.title === 'string' && T.title.length > 0);
    assert.ok(Array.isArray(T.elements) && T.elements.length > 0);
    assert.ok(Array.isArray(T.lines));
    assert.ok(T.props && typeof T.props === 'object');
    assert.ok(typeof T.word === 'function');
    assert.ok(typeof T.rows === 'function');
    assert.ok(typeof T.text === 'function');
    assert.ok(T.motion && MOTION_ARCHETYPES.includes(T.motion.archetype));
    for (const k of ['add', 'connect', 'rename', 'remove', 'moveTo']) {
      assert.equal(typeof T.edits[k], 'function', `${id} missing edits.${k}`);
    }

    const m = INLINE_FIXTURES[id]();
    assert.deepEqual(validate(m).filter(p => p.level === 'error'), [], `${id} validate errors`);

    const g1 = layout(m, 'v');
    const g2 = layout(m, 'v');
    const sig = g => JSON.stringify({ nodes: g.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]), bounds: g.bounds, order: g.order });
    assert.equal(sig(g1), sig(g2), `${id} layout not deterministic`);
    assert.deepEqual(overlapIssues(g1, id), [], `${id} has node overlaps`);
    assert.deepEqual(check(m, 'v'), [], `${id} check() returned issues`);

    // 3-tier SVG & zero color literals
    const layers = typeof T.draw === 'function' ? T.draw(g1) : { under: '', over: '' };
    const svg = svgOf(g1, { title: m.views[0].title, under: layers.under, over: layers.over });
    assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'));
    assert.deepEqual(svg.match(COLOR_RE) || [], [], `${id} SVG contains color literal`);
    assert.ok(svg.includes('n-mask'), `${id} SVG missing .n-mask`);
    assert.ok(svg.includes('n-body'), `${id} SVG missing .n-body`);
    assert.ok(svg.includes('n-accent'), `${id} SVG missing .n-accent`);
    for (const n of g1.nodes) assert.ok(svg.includes(`data-id="${n.id}"`), `${id} missing node ${n.id}`);

    // direction: 'down' + grid: 8 snapping
    const mGrid = { ...m, grid: 8, views: [{ ...m.views[0], direction: 'down', grid: 8 }] };
    const gg = layout(mGrid, 'v');
    assert.deepEqual(overlapIssues(gg, id), [], `${id} down+grid=8 overlaps`);
    for (const n of gg.nodes) {
      assert.equal(n.x % 8, 0, `${id} ${n.id}.x not snapped`);
      assert.equal(n.y % 8, 0, `${id} ${n.id}.y not snapped`);
      assert.equal(n.w % 8, 0, `${id} ${n.id}.w not snapped`);
      assert.equal(n.h % 8, 0, `${id} ${n.id}.h not snapped`);
    }

    // explicit view.layout pins
    const first = g1.nodes[0];
    const mPin = { ...m, views: [{ ...m.views[0], layout: { [first.id]: [first.col + 1, first.row + 1] } }] };
    const gp = layout(mPin, 'v');
    assert.equal(gp.byId[first.id].row, first.row + 1, `${id} pin row ignored`);
    assert.notDeepEqual([gp.byId[first.id].x, gp.byId[first.id].y], [first.x, first.y], `${id} pin coords unchanged`);

    // describe + edits + diff + stableFrom
    const desc = describe(m, 'v');
    assert.ok(desc.includes(m.views[0].title), `${id} describe() missing title`);

    const mAdd = apply(m, T.edits.add(m, m.views[0], T.elements[T.elements.length - 1], 'Added Item'));
    assert.equal(mAdd.nodes.length, m.nodes.length + 1);
    const addedId = mAdd.nodes[mAdd.nodes.length - 1].id;
    const mRen = apply(mAdd, T.edits.rename(mAdd, mAdd.views[0], addedId, 'Renamed Item'));
    assert.equal(mRen.nodes.find(n => n.id === addedId).label, 'Renamed Item');
    const mMov = apply(mRen, T.edits.moveTo(mRen, mRen.views[0], addedId, { by: [1, 1] }));
    assert.ok(Array.isArray(mMov.views[0].layout[addedId]));
    if (id === 'chart.alluvial') {
      const mConn = apply(mMov, T.edits.connect(mMov, mMov.views[0], mMov.nodes[0].id, addedId, null, T.lines[0]));
      assert.equal(mConn.edges.length, mMov.edges.length + 1);
    }
    const d = diff(m, mMov);
    assert.ok(d.model && d.stableFrom);
    assert.ok(layout(d.model, 'v', { stableFrom: d.stableFrom }).nodes.length >= g1.nodes.length);

    const mHide = apply(mMov, T.edits.remove(mMov, mMov.views[0], [addedId], false));
    assert.equal(mHide.views[0].nodeIds.includes(addedId), false);
    const mDel = apply(mMov, T.edits.remove(mMov, mMov.views[0], [addedId], true));
    assert.equal(mDel.nodes.some(n => n.id === addedId), false);
  }
});

test('all 9 charts2 validation rules detect domain errors/warnings accurately', () => {
  const rBad = INLINE_FIXTURES['chart.ridgeline']();
  rBad.nodes[0].props.values = [1];
  assert.ok(validate(rBad).some(p => p.rule === 'ridgeline-values'));

  const uBad = INLINE_FIXTURES['chart.upset']();
  uBad.nodes[3].props.sets = ['nonexistent'];
  assert.ok(validate(uBad).some(p => p.rule === 'upset-sets' && p.level === 'error'));

  const calBad = INLINE_FIXTURES['chart.calendar']();
  calBad.nodes[0].props.date = 'bad-date';
  calBad.nodes[1].props.value = -5;
  const calProbs = validate(calBad);
  assert.ok(calProbs.some(p => p.rule === 'calendar-date' && p.level === 'warning'));
  assert.ok(calProbs.some(p => p.rule === 'calendar-date' && p.level === 'error'));

  const canBad = INLINE_FIXTURES['chart.candlestick']();
  canBad.nodes[0].props.high = 90;
  assert.ok(validate(canBad).some(p => p.rule === 'candle-ohlc' && p.level === 'error'));

  const parBad = INLINE_FIXTURES['chart.parallel']();
  parBad.nodes[3].props.values = { a1: 50 };
  assert.ok(validate(parBad).some(p => p.rule === 'parallel-dims'));

  const mekBad = INLINE_FIXTURES['chart.marimekko']();
  mekBad.nodes[0].props.value = 0;
  assert.ok(validate(mekBad).some(p => p.rule === 'marimekko-positive' && p.level === 'error'));

  const alBad = INLINE_FIXTURES['chart.alluvial']();
  alBad.edges[0].props.value = -3;
  assert.ok(validate(alBad).some(p => p.rule === 'alluvial-flow' && p.level === 'error'));

  const forBad = INLINE_FIXTURES['chart.forest']();
  forBad.nodes[0].props.ciLow = 0.9;
  assert.ok(validate(forBad).some(p => p.rule === 'forest-ci' && p.level === 'error'));

  const hexBad = INLINE_FIXTURES['chart.hexmap']();
  hexBad.nodes[1].props.q = 0;
  hexBad.nodes[1].props.r = 0;
  assert.ok(validate(hexBad).some(p => p.rule === 'hexmap-dup'));
});

test('all 9 charts2 types satisfy audit 30, audit 35, motion SPI scrub/still/story contracts', () => {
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
        get strokeDashoffset() { return st.get('stroke-dashoffset') || ''; },
        set strokeDashoffset(v) { if (v === '' || v == null) st.delete('stroke-dashoffset'); else st.set('stroke-dashoffset', String(v)); },
        get strokeDasharray() { return st.get('stroke-dasharray') || ''; },
        set strokeDasharray(v) { if (v === '' || v == null) st.delete('stroke-dasharray'); else st.set('stroke-dasharray', String(v)); },
      };
    }
    get ownerDocument() { return { createElementNS: (_ns, t) => new MiniEl(t) }; }
    get lastChild() { return this.children[this.children.length - 1] || null; }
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
    animate() { return { pause() {}, cancel() {} }; }
    getTotalLength() { return 100; }
    matches(sel) {
      return sel.split(',').some(raw => {
        const s = raw.trim(); if (!s) return false;
        const parts = s.split(/\s+/);
        const one = (el, tok) => {
          if (!el) return false;
          const cls = [...tok.matchAll(/\.([A-Za-z0-9_-]+)/g)].map(m => m[1]);
          const attrs = [...tok.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)];
          const tag = tok.match(/^[A-Za-z][A-Za-z0-9-]*/)?.[0];
          return (!tag || el.tagName === tag.toUpperCase()) && cls.every(c => el._classes.has(c)) && attrs.every(([, k, v]) => (v !== undefined ? el.getAttribute(k) === v : el.hasAttribute(k)));
        };
        if (!one(this, parts.at(-1))) return false;
        let cur = this.parentNode;
        for (let i = parts.length - 2; i >= 0; i--) { while (cur && !one(cur, parts[i])) cur = cur.parentNode; if (!cur) return false; cur = cur.parentNode; }
        return true;
      });
    }
    querySelectorAll(sel) { const out = []; const walk = el => { for (const c of el.children) { if (c.matches(sel)) out.push(c); walk(c); } }; walk(this); return out; }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }
  const parseSvg = html => {
    const root = new MiniEl('root'), st = [root];
    for (const m of String(html).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
      if (m[0].startsWith('</')) { if (st.length > 1) st.pop(); continue; }
      const el = new MiniEl(m[1]);
      for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], a[2]);
      st.at(-1).appendChild(el);
      if (!m[3] && !VOID_TAGS.has(m[1].toLowerCase())) st.push(el);
    }
    return root.children[0];
  };

  const warn = console.warn; console.warn = () => {};
  try {
    for (const d of EXPECTED_9_TYPES) {
      const T = diagramOf({ diagram: d });
      // Audit 30
      for (const type of [undefined, '', 'fooBar']) {
        const has = type === undefined ? {} : { type };
        const m = {
          schemaVersion: 2,
          nodes: [{ id: 'x', label: 'Thing', ...has, members: [{ id: 'mm', label: 'zork', ...has }] }, { id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
          edges: [],
          views: [{ id: 'v', diagram: d, title: 'V', nodeIds: ['x', 'a', 'b'], edges: [{ id: 'e', from: 'a', to: 'b', label: 'qux', ...has }] }],
        };
        const g = layout(m, 'v');
        const n = g.nodes.find(y => y.id === 'x');
        assert.ok(n && typeof n.aria === 'string' && n.aria.includes(' Thing'), `${d} audit 30 aria missing Thing`);
      }

      // Audit 35: label "" vs omitted label
      const m0 = INLINE_FIXTURES[d]();
      const relabel = (m, val) => {
        const go = x => { if (x && typeof x === 'object' && x.id != null) { if (val === undefined) delete x.label; else x.label = val; } };
        (m.nodes || []).forEach(go);
        (m.edges || []).forEach(go);
        return m;
      };
      const snap = m => {
        const ctx = mapContext(m);
        return {
          v: validate(m).map(p => p.message),
          d: describe(m, 'v'),
          p: tablesOf(ctx, ctx.V.v, ctx.buildGeo('v')),
          s: ctx.buildView('v').markup.replace(/\bg\d+-/g, 'g-'),
        };
      };
      const none = snap(relabel(structuredClone(m0), undefined));
      const blank = snap(relabel(structuredClone(m0), ''));
      assert.deepEqual(blank, none, `${d} audit 35 mismatch`);
      [...blank.s.matchAll(/aria-label="([^"]*)"/g)].map(x => x[1]).forEach(a => {
        assert.ok(a.trim() && !/ {2}| ,| (of|in|to|from)$/.test(a), `${d} bad aria-label: ${JSON.stringify(a)}`);
      });

      // Motion SPI probes
      const ctx = mapContext(m0);
      const { g, markup } = ctx.buildView('v');
      const svg = parseSvg(markup);
      assert.deepEqual(T.motion.enter(svg, g, { still: true }), [], `${d} enter must respect still`);
      assert.deepEqual(T.motion.ambient(svg, g, { still: true }), [], `${d} ambient must respect still`);
      T.motion.scrub(svg, g, 0);
      T.motion.scrub(svg, g, 0.5);
      T.motion.scrub(svg, g, 1);
      for (const el of svg.querySelectorAll('.node[data-id]')) {
        const op = el.style.getPropertyValue('opacity');
        assert.ok(op === '' || Number(op) >= 0.999, `${d} dirty resting opacity ${op}`);
        assert.equal(el.style.getPropertyValue('transform'), '', `${d} dirty resting transform`);
      }
      assert.equal(svg.querySelectorAll('.ch2-alluvial-particles').length, 0, `${d} leftover particles at t=1`);
      T.motion.interact(svg, g, g.nodes[0].id, true);
      T.motion.interact(svg, g, g.nodes[0].id, false);
      T.motion.simulate(svg, g, { mode: 'trace', active: true });
      T.motion.simulate(svg, g, { mode: 'trace', active: false });

      const stories = autoStoriesFor(ctx, 'v');
      assert.ok(Array.isArray(stories) && stories.length >= 1 && stories[0].steps.length >= 1, `${d} autoStoriesFor failed`);
    }
  } finally { console.warn = warn; }
});

test('M7 regression: chart.marimekko recognizes chart.Column nodes as column headers grouping child chart.Tile nodes', () => {
  const m = {
    schemaVersion: 2,
    nodes: [
      { id: 'c1', type: 'chart.Column', label: 'Americas' },
      { id: 'c2', type: 'chart.Column', label: 'EMEA' },
      { id: 't1', type: 'chart.Tile', label: 'Enterprise', parent: 'c1', props: { row: 'Enterprise', value: 90 } },
      { id: 't2', type: 'chart.Tile', label: 'SMB', parent: 'c1', props: { row: 'SMB', value: 30 } },
      { id: 't3', type: 'chart.Tile', label: 'Enterprise', parent: 'c2', props: { row: 'Enterprise', value: 40 } },
      { id: 't4', type: 'chart.Tile', label: 'SMB', parent: 'c2', props: { row: 'SMB', value: 40 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Marimekko Columns', diagram: 'chart.marimekko', nodeIds: ['c1', 'c2', 't1', 't2', 't3', 't4'] }],
  };
  assert.deepEqual(validate(m).filter(p => p.level === 'error'), []);
  const g = layout(m, 'v');
  assert.deepEqual(overlapIssues(g, 'chart.marimekko'), [], 'chart.Column + chart.Tile must not overlap');
  assert.deepEqual(check(m, 'v'), [], 'check() clean for chart.Column + chart.Tile');

  const col1 = g.byId.c1, col2 = g.byId.c2;
  const tile1 = g.byId.t1, tile2 = g.byId.t2, tile3 = g.byId.t3;
  assert.equal(col1.h, 24, 'c1 renders as compact column header, not mosaic tile');
  assert.equal(col2.h, 24, 'c2 renders as compact column header, not mosaic tile');
  assert.ok(col1.y + col1.h < tile1.y, 'c1 header sits above its child tiles');
  assert.equal(tile1.x, col1.x, 't1 aligns under parent c1');
  assert.equal(tile2.x, col1.x, 't2 aligns under parent c1');
  assert.equal(tile3.x, col2.x, 't3 aligns under parent c2');
  assert.ok(col1.w > col2.w, 'Americas (120) column header is wider than EMEA (80)');
  assert.match(col1.aria, /^Column Americas: 60%/, 'c1 aria reflects column percentage');

  const { markup } = mapContext(m).buildView('v');
  assert.ok(markup.includes('data-id="c1"') && markup.includes('data-id="c2"'));
  assert.doesNotMatch(markup, /Segment \d+/, 'parented tiles should not fall back to generic Segment N');

  // direction: 'down' + grid: 8
  const mDown = structuredClone(m);
  mDown.grid = 8;
  mDown.views[0].direction = 'down';
  mDown.views[0].grid = 8;
  const gd = layout(mDown, 'v');
  assert.deepEqual(overlapIssues(gd, 'chart.marimekko'), [], 'down+grid=8 with chart.Column must not overlap');
  for (const n of gd.nodes) {
    assert.equal(n.x % 8, 0, `${n.id}.x snapped to 8`);
    assert.equal(n.y % 8, 0, `${n.id}.y snapped to 8`);
    assert.equal(n.w % 8, 0, `${n.id}.w snapped to 8`);
    assert.equal(n.h % 8, 0, `${n.id}.h snapped to 8`);
  }
});
