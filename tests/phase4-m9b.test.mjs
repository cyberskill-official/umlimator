import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import '../src/packs/sci.js';

import { MOTION_ARCHETYPES, diagramOf } from '../src/core/registry.js';
import { apply } from '../src/core/apply.js';
import { layout, check } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { diff } from '../src/map/diff.js';
import { describe } from '../src/map/insight.js';
import { autoStoriesFor } from '../src/map/stories.js';
import { mapContext } from '../src/map/context.js';
import { overlapIssues } from '../src/layout/audit.js';
import { tablesOf } from '../src/page/print.js';

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;

const M9B_TYPES = [
  { id: 'sci.network-graph', archetype: 'topology-pulse', controls: [] },
  { id: 'sci.phylo', archetype: 'hierarchy-unfold', controls: [] },
  { id: 'math.markov', archetype: 'state-transition', controls: ['trace'] },
  { id: 'sci.chem', archetype: 'packet-flow', controls: [] },
  { id: 'sci.math-plot', archetype: 'data-morph', controls: [] },
  { id: 'sci.genogram', archetype: 'hierarchy-unfold', controls: [] },
];

function mkModel(diagram, nodes, edges = [], extraView = {}) {
  return {
    schemaVersion: 2,
    title: `Fixture ${diagram}`,
    nodes,
    edges,
    views: [{
      id: 'v',
      title: `View ${diagram}`,
      diagram,
      nodeIds: nodes.map(n => n.id),
      ...extraView,
    }],
  };
}

const FIXTURES = {
  'sci.network-graph': () => mkModel('sci.network-graph', [
    { id: 'c1', type: 'sci.Cluster', label: 'Signaling', props: { tone: 'cyan' } },
    { id: 'c2', type: 'sci.Cluster', label: 'Metabolism', props: { tone: 'violet' } },
    { id: 'n1', type: 'sci.NetNode', label: 'EGFR', parent: 'c1', props: { centrality: 0.9, tone: 'cyan' } },
    { id: 'n2', type: 'sci.NetNode', label: 'RAS', parent: 'c1', props: { centrality: 0.7, tone: 'cyan' } },
    { id: 'n3', type: 'sci.NetNode', label: 'AMPK', parent: 'c2', props: { centrality: 0.8, tone: 'violet' } },
    { id: 'n4', type: 'sci.NetNode', label: 'mTOR', parent: 'c2', props: { centrality: 0.5, tone: 'violet' } },
  ], [
    { id: 'e1', type: 'sci.WeightedEdge', from: 'n1', to: 'n2', label: '0.9', props: { weight: 3, directed: true } },
    { id: 'e2', type: 'sci.WeightedEdge', from: 'n2', to: 'n3', label: '0.7', props: { weight: 2, shortestPath: true } },
    { id: 'e3', type: 'sci.WeightedEdge', from: 'n3', to: 'n4', label: '0.8', props: { weight: 2 } },
  ]),
  'sci.phylo': () => mkModel('sci.phylo', [
    { id: 'r', type: 'sci.Clade', label: 'Primates', props: { branchLength: 0, bootstrap: 100 } },
    { id: 'c1', type: 'sci.Clade', label: 'Hominidae', props: { branchLength: 0.15, bootstrap: 96 } },
    { id: 't1', type: 'sci.Taxon', label: 'Homo sapiens', props: { branchLength: 0.1, group: 'Hominini' } },
    { id: 't2', type: 'sci.Taxon', label: 'Pan troglodytes', props: { branchLength: 0.12, group: 'Hominini' } },
    { id: 't3', type: 'sci.Taxon', label: 'Lemur catta', props: { branchLength: 0.3, group: 'Outgroup' } },
  ], [
    { id: 'b1', type: 'sci.Evolution', from: 'r', to: 'c1' },
    { id: 'b2', type: 'sci.Evolution', from: 'r', to: 't3' },
    { id: 'b3', type: 'sci.Evolution', from: 'c1', to: 't1' },
    { id: 'b4', type: 'sci.Evolution', from: 'c1', to: 't2' },
  ]),
  'math.markov': () => mkModel('math.markov', [
    { id: 's1', type: 'math.MarkovState', label: 'Sunny', props: { stationary: 0.5, initial: true } },
    { id: 's2', type: 'math.MarkovState', label: 'Cloudy', props: { stationary: 0.3 } },
    { id: 's3', type: 'math.MarkovState', label: 'Rainy', props: { stationary: 0.2 } },
  ], [
    { id: 'm1', type: 'math.Transition', from: 's1', to: 's1', label: '0.6', props: { prob: 0.6 } },
    { id: 'm2', type: 'math.Transition', from: 's1', to: 's2', label: '0.4', props: { prob: 0.4 } },
    { id: 'm3', type: 'math.Transition', from: 's2', to: 's1', label: '0.5', props: { prob: 0.5 } },
    { id: 'm4', type: 'math.Transition', from: 's2', to: 's3', label: '0.5', props: { prob: 0.5 } },
    { id: 'm5', type: 'math.Transition', from: 's3', to: 's2', label: '0.7', props: { prob: 0.7 } },
    { id: 'm6', type: 'math.Transition', from: 's3', to: 's3', label: '0.3', props: { prob: 0.3 } },
  ]),
  'sci.chem': () => mkModel('sci.chem', [
    { id: 'm1', type: 'sci.Molecule', label: 'Benzene', props: { formula: 'C6H6', ring: 'benzene', stoich: 1 } },
    { id: 'm2', type: 'sci.Reagent', label: 'Pd(PPh3)4', props: { formula: 'PdL4' } },
    { id: 'm3', type: 'sci.Molecule', label: 'Biphenyl', props: { formula: 'C12H10', ring: 'cyclohexane', stoich: 1 } },
  ], [
    { id: 'r1', type: 'sci.Reaction', from: 'm1', to: 'm2', label: 'Activate' },
    { id: 'r2', type: 'sci.Reaction', from: 'm2', to: 'm3', props: { catalyst: 'Pd(0)', temp: '80 C', yield: 91 } },
  ]),
  'sci.math-plot': () => mkModel('sci.math-plot', [
    { id: 'f1', type: 'sci.FunctionCurve', label: 'sin(x)', props: { fn: 'sin', amp: 1.5, freq: 1, shadeIntegral: [0, 3.14] } },
    { id: 'vf', type: 'sci.VectorField', label: 'Rotation', props: { field: 'rotation' } },
    { id: 'p1', type: 'sci.PlotPoint', label: '(3.14, 0)', props: { x: 3.14, y: 0, kind: 'root' } },
    { id: 'p2', type: 'sci.PlotPoint', label: '(1.57, 1.5)', props: { x: 1.57, y: 1.5, kind: 'max' } },
  ], [], { props: { xDomain: [-4, 4], yDomain: [-2.5, 2.5] } }),
  'sci.genogram': () => mkModel('sci.genogram', [
    { id: 'gf', type: 'sci.Person', label: 'Arthur', props: { sex: 'M', age: 75, deceased: true, affected: 2, condition: 'HTN', generation: 0 } },
    { id: 'gm', type: 'sci.Person', label: 'Clara', props: { sex: 'F', age: 72, affected: 1, generation: 0 } },
    { id: 'fa', type: 'sci.Person', label: 'David', props: { sex: 'M', age: 45, affected: 1, generation: 1 } },
    { id: 'mo', type: 'sci.Person', label: 'Elena', props: { sex: 'F', age: 43, generation: 1 } },
    { id: 'pr', type: 'sci.Person', label: 'Maya', props: { sex: 'F', age: 19, proband: true, affected: 3, generation: 2 } },
    { id: 'pg', type: 'sci.Pregnancy', label: 'Twin', props: { generation: 2 } },
  ], [
    { id: 'u1', type: 'sci.Union', from: 'gf', to: 'gm', props: { status: 'married' } },
    { id: 'u2', type: 'sci.Union', from: 'fa', to: 'mo', props: { status: 'divorced' } },
    { id: 'pc1', type: 'sci.ParentChild', from: 'gf', to: 'fa' },
    { id: 'pc2', type: 'sci.ParentChild', from: 'fa', to: 'pr' },
    { id: 'pc3', type: 'sci.ParentChild', from: 'fa', to: 'pg' },
  ]),
};

function makeMiniSvg(html) {
  const VOID = new Set(['path', 'rect', 'line', 'circle', 'ellipse', 'polygon', 'polyline', 'image', 'use']);
  class El {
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
        toggle: (x, f) => {
          const on = f !== undefined ? !!f : !self._classes.has(x);
          if (on) self._classes.add(x);
          else self._classes.delete(x);
          return on;
        },
        contains: x => self._classes.has(x),
      };
      this.style = {
        setProperty(k, v) { if (v === '' || v == null) st.delete(k); else st.set(k, String(v)); },
        getPropertyValue(k) { return st.get(k) || ''; },
        get opacity() { return st.get('opacity') || ''; },
        set opacity(v) { if (v === '' || v == null) st.delete('opacity'); else st.set('opacity', String(v)); },
        get transform() { return st.get('transform') || ''; },
        set transform(v) { if (v === '' || v == null) st.delete('transform'); else st.set('transform', String(v)); },
        get strokeDasharray() { return st.get('stroke-dasharray') || ''; },
        set strokeDasharray(v) { if (v === '' || v == null) st.delete('stroke-dasharray'); else st.set('stroke-dasharray', String(v)); },
        get strokeDashoffset() { return st.get('stroke-dashoffset') || ''; },
        set strokeDashoffset(v) { if (v === '' || v == null) st.delete('stroke-dashoffset'); else st.set('stroke-dashoffset', String(v)); },
      };
    }
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
      if (k === 'class') this._classes = new Set(String(v).split(/\s+/).filter(Boolean));
      if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
    }
    getAttribute(k) { return k === 'class' ? [...this._classes].join(' ') : (this.attrs.get(k) ?? null); }
    hasAttribute(k) { return k === 'class' ? this._classes.size > 0 : this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); if (k === 'class') this._classes.clear(); }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    animate() { return { pause() {}, cancel() {}, play() {}, currentTime: 0 }; }
    getTotalLength() { return 120; }
    matches(sel) {
      return sel.split(',').some(raw => {
        const s = raw.trim();
        if (!s) return false;
        const parts = s.split(/\s+/);
        const one = (el, tok) => {
          if (!el) return false;
          const cls = [...tok.matchAll(/\.([A-Za-z0-9_-]+)/g)].map(m => m[1]);
          const attrs = [...tok.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)];
          const tag = tok.match(/^[A-Za-z][A-Za-z0-9-]*/)?.[0];
          return (!tag || el.tagName === tag.toUpperCase())
            && cls.every(c => el._classes.has(c))
            && attrs.every(([, k, v]) => (v !== undefined ? el.getAttribute(k) === v : el.hasAttribute(k)));
        };
        if (!one(this, parts.at(-1))) return false;
        let cur = this.parentNode;
        for (let i = parts.length - 2; i >= 0; i--) {
          while (cur && !one(cur, parts[i])) cur = cur.parentNode;
          if (!cur) return false;
          cur = cur.parentNode;
        }
        return true;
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
  const root = new El('root');
  const stack = [root];
  for (const m of String(html).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
    if (m[0].startsWith('</')) { if (stack.length > 1) stack.pop(); continue; }
    const el = new El(m[1]);
    for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], a[2]);
    stack.at(-1).appendChild(el);
    if (!m[3] && !VOID.has(m[1].toLowerCase())) stack.push(el);
  }
  return root.children[0];
}

test('src/packs/sci.js hygiene: zero literal colors, zero nondeterminism, single-line import/export', () => {
  const src = readFileSync(new URL('../src/packs/sci.js', import.meta.url), 'utf8');
  assert.deepEqual(src.match(COLOR_RE) || [], [], 'src/packs/sci.js must have zero literal colors');
  assert.doesNotMatch(src, /\bDate\.now\s*\(|\bMath\.random\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b/);
  const lines = src.trimEnd().split('\n');
  let seenBody = false;
  lines.forEach((l, idx) => {
    if (l.startsWith('import ')) assert.equal(seenBody, false, `sci.js:${idx + 1} import after body`);
    else if (l !== '') seenBody = true;
  });
  assert.equal(lines[lines.length - 1], 'export { SCI_SBGN, SCI_AXONOMETRIC, SCI_EXPLODED };');
});

test('all 3 existing sci types and all 6 new M9b types are registered with complete contracts', () => {
  for (const id of ['sci.sbgn', 'sci.axonometric', 'sci.exploded']) {
    const T = diagramOf({ diagram: id });
    assert.ok(T && T.pack === 'sci', `existing ${id} preserved`);
  }
  for (const spec of M9B_TYPES) {
    const T = diagramOf({ diagram: spec.id });
    assert.ok(T, `missing ${spec.id}`);
    assert.equal(T.pack, 'sci', `${spec.id} pack`);
    assert.ok(typeof T.title === 'string' && T.title.length > 0);
    assert.ok(Array.isArray(T.elements) && T.elements.length > 0);
    assert.ok(Array.isArray(T.lines) && T.lines.length > 0);
    assert.ok(T.rules && typeof T.rules === 'object');
    assert.equal(typeof T.validate, 'function');
    assert.equal(typeof T.describe, 'function');
    assert.equal(typeof T.word, 'function');
    assert.equal(typeof T.rows, 'function');
    assert.equal(typeof T.text, 'function');
    assert.ok(T.edits && typeof T.edits.add === 'function' && typeof T.edits.connect === 'function'
      && typeof T.edits.rename === 'function' && typeof T.edits.remove === 'function' && typeof T.edits.moveTo === 'function');
    assert.ok(T.motion && MOTION_ARCHETYPES.includes(T.motion.archetype));
    assert.equal(T.motion.archetype, spec.archetype);
    assert.deepEqual([...(T.motion.controls || [])], spec.controls);
    assert.equal(typeof T.motion.scrub, 'function');
    assert.equal(typeof T.motion.story, 'function');
  }
});

test('all 6 M9b types pass layout, 3-tier SVG, check, grid, direction, pins, edits, motion, and audit 30/35', () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (const { id } of M9B_TYPES) {
      const m = FIXTURES[id]();
      assert.deepEqual(validate(m).filter(p => p.level === 'error'), [], `${id} valid model errors`);

      // Determinism & geometry
      const g1 = layout(m, 'v');
      const g2 = layout(m, 'v');
      assert.deepEqual(
        g1.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
        g2.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
        `${id} deterministic`,
      );
      assert.ok(g1.nodes.length >= 3 && g1.bounds.w > 0 && g1.bounds.h > 0);
      assert.ok(Array.isArray(g1.legend) && g1.legend.length > 0);
      assert.deepEqual(overlapIssues(g1, id), [], `${id} zero node overlaps`);
      assert.deepEqual(check(m, 'v').filter(i => /overlap/i.test(i.message)), [], `${id} check() overlap`);

      // Grid & direction
      const mGrid = { ...FIXTURES[id](), grid: 8, views: [{ ...FIXTURES[id]().views[0], direction: 'down', grid: 8 }] };
      const gd = layout(mGrid, 'v');
      for (const n of gd.nodes) {
        assert.equal(n.x % 8, 0, `${id} ${n.id}.x grid`);
        assert.equal(n.y % 8, 0, `${id} ${n.id}.y grid`);
        assert.equal(n.w % 8, 0, `${id} ${n.id}.w grid`);
        assert.equal(n.h % 8, 0, `${id} ${n.id}.h grid`);
      }

      // Pin honoring
      const pinId = g1.nodes.at(-1).id;
      const mPin = FIXTURES[id]();
      mPin.views[0].layout = { [pinId]: [4, 3] };
      const gp = layout(mPin, 'v');
      // math.markov and sci.math-plot read no pin (layout.pins false, tests/pack-pins.test.mjs): the node is where it was
      if (diagramOf({ diagram: id }).layout.pins === false) assert.deepEqual([gp.byId[pinId].x, gp.byId[pinId].y], [g1.byId[pinId].x, g1.byId[pinId].y], `${id} reads no pin`);
      else assert.notDeepEqual([gp.byId[pinId].x, gp.byId[pinId].y], [g1.byId[pinId].x, g1.byId[pinId].y], `${id} pin honored`);

      // 3-tier SVG markup
      const ctx = mapContext(m);
      const { markup, g } = ctx.buildView('v');
      assert.ok(markup.startsWith('<svg ') && markup.endsWith('</svg>'));
      assert.deepEqual(markup.match(COLOR_RE) || [], [], `${id} SVG zero literal colors`);
      assert.ok(markup.includes('n-mask') && markup.includes('n-body') && markup.includes('n-accent'), `${id} 3-tier classes`);
      const svg = makeMiniSvg(markup);
      const nodeEls = svg.querySelectorAll('.node[data-id]');
      assert.equal(nodeEls.length, g.nodes.length);
      for (const el of nodeEls) {
        assert.ok(el.querySelector('.n-mask'), `${id} node missing .n-mask`);
        assert.ok(el.querySelector('.n-body'), `${id} node missing .n-body`);
        assert.ok(el.querySelector('.n-accent'), `${id} node missing .n-accent`);
      }

      // Motion SPI: enter, ambient, interact, simulate, scrub(0..1), story
      const T = diagramOf({ diagram: id });
      assert.deepEqual(T.motion.enter(svg, g, { still: true }), []);
      if (T.motion.ambient) assert.deepEqual(T.motion.ambient(svg, g, { still: true }), []);
      T.motion.interact(svg, g, g.nodes[0].id, true);
      T.motion.interact(svg, g, g.nodes[0].id, false);
      if (T.motion.simulate) {
        T.motion.simulate(svg, g, { mode: 'trace', active: true });
        T.motion.simulate(svg, g, { mode: 'trace', active: false });
      }
      T.motion.scrub(svg, g, 0);
      T.motion.scrub(svg, g, 0.5);
      T.motion.scrub(svg, g, 1);
      for (const el of svg.querySelectorAll('.node, .edge-g')) {
        const op = el.style.getPropertyValue('opacity');
        assert.ok(op === '' || Number(op) >= 0.999, `${id} scrub(1) dirty opacity=${op}`);
        assert.equal(el.classList.contains('um-wave'), false);
        assert.equal(el.classList.contains('um-trace-hot'), false);
      }

      const s1 = autoStoriesFor(ctx, 'v');
      const s2 = autoStoriesFor(m, 'v');
      assert.ok(Array.isArray(s1) && s1.length >= 1 && s1[0].steps.length >= 1, `${id} story`);
      assert.deepEqual(s1, s2, `${id} story deterministic`);

      // Edits + apply + diff + describe
      assert.ok(describe(m, 'v').includes(m.views[0].title));
      const addNodeEntry = T.elements.find(e => e.type !== 'sci.Cluster' && e.type !== 'uml.Comment');
      const mAdded = apply(m, T.edits.add(m, m.views[0], addNodeEntry, 'Extra Node'));
      const addedId = mAdded.nodes.at(-1).id;
      assert.equal(mAdded.nodes.length, m.nodes.length + 1);
      const mConn = apply(mAdded, T.edits.connect(mAdded, mAdded.views[0], g1.nodes[0].id, addedId, null, T.lines[0]));
      assert.equal(mConn.edges.length, mAdded.edges.length + 1);
      const mRen = apply(mConn, T.edits.rename(mConn, mConn.views[0], addedId, 'Renamed Extra'));
      assert.equal(mRen.nodes.find(n => n.id === addedId).label, 'Renamed Extra');
      const mMov = apply(mRen, T.edits.moveTo(mRen, mRen.views[0], addedId, { by: [1, 2] }));
      assert.deepEqual(mMov.views[0].layout[addedId], [1, 2]);
      const df = diff(m, mMov);
      assert.ok(df.views.includes('v'));
      assert.doesNotThrow(() => layout(df.model, 'v', { stableFrom: df.stableFrom }));
      const mRem = apply(mMov, T.edits.remove(mMov, mMov.views[0], [addedId], true));
      assert.equal(mRem.nodes.some(n => n.id === addedId), false);

      // Audit 30 & 35
      const cells = tr => [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w, drawnAs = w => (w === 'Line' ? 'a plain line' : an(w.toLowerCase()));
      const seen = {};
      for (const type of [undefined, '', 'fooBar']) {
        const has = type === undefined ? {} : { type }, q = JSON.stringify(type);
        const not = eg => (type === undefined ? `has no <notation>.<Name> type (${eg})` : `type ${q} is not <notation>.<Name> (${eg})`);
        const ma = {
          schemaVersion: 2,
          nodes: [{ id: 'x', label: 'Thing', ...has, members: [{ id: 'mm', label: 'zork', ...has }] }, { id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
          edges: [],
          views: [{ id: 'v', diagram: id, title: 'V', nodeIds: ['x', 'a', 'b'], edges: [{ id: 'e', from: 'a', to: 'b', label: 'qux', ...has }] }],
        };
        const ga = layout(ma, 'v'), na = ga.nodes.find(y => y.id === 'x'), ea = ga.edges.find(y => y.id === 'e' || (y.ids || []).includes('e'));
        const ps = validate(ma), at = p => (ps.find(y => y.path === p) || {}).message, cxa = mapContext(ma), [els, lines] = tablesOf(cxa, cxa.V.v, cxa.buildGeo('v'));
        const row = els.rows.find(r => r.includes('<b>Thing</b>')), k = row && cells(row)[1], desc = describe(ma, 'v'), lr = lines.rows[0], lk = lr && cells(lr).at(-1);
        const word = na && typeof na.aria === 'string' && na.aria.includes(' Thing') ? na.aria.slice(0, na.aria.indexOf(' Thing')) : null;
        if (type !== 'fooBar') seen.node ??= na && na.aria; else assert.equal(word, k, `${id} fooBar node word mismatch`);
        if (type === '') assert.equal(na && na.aria, seen.node, `${id} "" node aria differs from undefined`);
        if (type !== 'fooBar') {
          assert.ok(word && k === word, `${id} ${q} node Kind mismatch: ${na?.aria} vs ${k}`);
          assert.ok(new RegExp(`\\b${word}`, 'i').test(desc) && /Thing/.test(desc), `${id} ${q} describe missing ${word} Thing`);
          assert.ok(!JSON.stringify(ga).includes('zork'), `${id} ${q} drew untyped member zork`);
          assert.equal(at('nodes[0].members[0].type'), `${not('uml.Property')}: not drawn`);
        }
        const lw = ea && typeof ea.aria === 'string' ? ea.aria.slice(0, Math.min(...[' qux', ' from'].map(w => ea.aria.indexOf(w)).filter(i => i > 0))) : null;
        if (type !== 'fooBar') seen.line ??= ea && ea.aria;
        if (type === '') assert.equal(ea && ea.aria, seen.line, `${id} "" line aria differs from undefined`);
        if (ea) {
          assert.ok(lk === lw || (type === 'fooBar' && lw === 'Line' && lk === 'fooBar'), `${id} ${q} line Kind mismatch: ${ea.aria} vs ${lk}`);
          assert.equal(at('views[0].edges[0].type'), `${not('uml.Dependency')}: drawn as ${drawnAs(type === 'fooBar' && lw === 'fooBar' ? 'Line' : lw)}`);
        }
      }

      const relabel = (src, val) => {
        const go = x => { if (x && typeof x === 'object' && x.id != null) { if (val === undefined) delete x.label; else x.label = val; } };
        (src.nodes || []).forEach(n => { go(n); (n.members || []).forEach(go); });
        (src.edges || []).forEach(go);
        (src.views || []).forEach(v => (Array.isArray(v.edges) ? v.edges : []).forEach(go));
        return src;
      };
      const snap = src => {
        const cx = mapContext(src), out = { validate: validate(src).map(p => p.message) };
        (src.views || []).filter(v => v.diagram).forEach(v => {
          out[v.id] = { svg: cx.buildView(v.id).markup.replace(/\bg\d+-/g, 'g-'), describe: describe(src, v.id), pdf: tablesOf(cx, cx.V[v.id], layout(src, v.id)) };
        });
        return out;
      };
      const sNone = snap(relabel(FIXTURES[id](), undefined));
      const sBlank = snap(relabel(FIXTURES[id](), ''));
      assert.deepEqual(sBlank.validate, sNone.validate, `${id} audit 35 validate mismatch`);
      assert.deepEqual(sBlank.v.describe, sNone.v.describe, `${id} audit 35 describe mismatch`);
      assert.deepEqual(sBlank.v.pdf, sNone.v.pdf, `${id} audit 35 pdf mismatch`);
      assert.deepEqual(sBlank.v.svg, sNone.v.svg, `${id} audit 35 svg mismatch`);
      [...sBlank.v.svg.matchAll(/aria-label="([^"]*)"/g)].forEach(([, a]) => {
        assert.ok(a.trim() && !/ {2}| ,| (of|in|to|from)$/.test(a), `${id} bad aria-label: ${a}`);
      });
    }
  } finally {
    console.warn = warn;
  }
});

test('M9b domain-specific SVG geometry & validation rules fire accurately', () => {
  // 1. sci.network-graph
  const netBad = FIXTURES['sci.network-graph']();
  netBad.nodes[2].props.centrality = 1.5;
  netBad.edges[0].props.weight = -2;
  const netProbs = validate(netBad);
  assert.ok(netProbs.some(p => p.rule === 'net-centrality' && p.level === 'error'));
  assert.ok(netProbs.some(p => p.rule === 'net-weight' && p.level === 'error'));

  // 2. sci.phylo
  const phyloBad = FIXTURES['sci.phylo']();
  phyloBad.nodes[1].props.bootstrap = 120;
  phyloBad.edges.push({ id: 'cyc', type: 'sci.Evolution', from: 'c1', to: 'r' });
  const phyloProbs = validate(phyloBad);
  assert.ok(phyloProbs.some(p => p.rule === 'phylo-bootstrap' && p.level === 'error'));
  assert.ok(phyloProbs.some(p => p.rule === 'phylo-acyclic' && p.level === 'error'));
  assert.ok(mapContext(FIXTURES['sci.phylo']()).buildView('v').markup.includes('0.1 subst/site'));

  // 3. math.markov
  const mkBad = FIXTURES['math.markov']();
  mkBad.edges[0].props.prob = 1.4;
  assert.ok(validate(mkBad).some(p => p.rule === 'markov-prob' && p.level === 'error'));
  const mkMarkup = mapContext(FIXTURES['math.markov']()).buildView('v').markup;
  assert.ok(mkMarkup.includes('sci-p4-markov-dist'));

  // 4. sci.chem (self-contained rings + yield pill, no sci.mol-struct)
  const chemBad = FIXTURES['sci.chem']();
  chemBad.edges[1].props.yield = 110;
  assert.ok(validate(chemBad).some(p => p.rule === 'chem-yield' && p.level === 'error'));
  const chemMarkup = mapContext(FIXTURES['sci.chem']()).buildView('v').markup;
  assert.ok(chemMarkup.includes('Yield 91%') && chemMarkup.includes('<polygon'));

  // 5. sci.math-plot
  const plotBad = FIXTURES['sci.math-plot']();
  plotBad.nodes[2].props.x = Number.NaN;
  assert.ok(validate(plotBad).some(p => p.rule === 'plot-coord' && p.level === 'error'));
  const plotYBad = FIXTURES['sci.math-plot']();
  plotYBad.views[0].props.yDomain = [10, -5];
  assert.ok(validate(plotYBad).some(p => p.rule === 'plot-domain' && p.path === 'view.props.yDomain' && p.level === 'error'));
  const plotMarkup = mapContext(FIXTURES['sci.math-plot']()).buildView('v').markup;
  assert.ok(plotMarkup.includes('sci-p4-curve') && plotMarkup.includes('sci-p4-integral'));

  // 6. sci.genogram
  const genoBad = FIXTURES['sci.genogram']();
  genoBad.nodes[0].props.sex = 'X';
  genoBad.nodes[1].props.age = -5;
  const genoProbs = validate(genoBad);
  assert.ok(genoProbs.some(p => p.rule === 'geno-sex' && p.level === 'error'));
  assert.ok(genoProbs.some(p => p.rule === 'geno-age' && p.level === 'error'));
  const genoMarkup = mapContext(FIXTURES['sci.genogram']()).buildView('v').markup;
  assert.ok(genoMarkup.includes('sci-p4-geno-marks'));

  // 7. Scaling regressions: sci.network-graph (6 & 15 nodes) and math.markov (15 states)
  for (const count of [6, 15]) {
    const netNodes = Array.from({ length: count }, (_, i) => ({ id: `n${i}`, type: 'sci.NetNode', label: `N${i}` }));
    const netEdges = Array.from({ length: count - 1 }, (_, i) => ({ id: `e${i}`, type: 'sci.WeightedEdge', from: `n${i}`, to: `n${i + 1}` }));
    assert.deepEqual(overlapIssues(layout(mkModel('sci.network-graph', netNodes, netEdges), 'v'), 'sci.network-graph'), []);
  }
  const mkNodes = Array.from({ length: 15 }, (_, i) => ({ id: `s${i}`, type: 'math.MarkovState', label: `S${i}` }));
  const mkEdges = Array.from({ length: 14 }, (_, i) => ({ id: `t${i}`, type: 'math.Transition', from: `s${i}`, to: `s${i + 1}`, props: { prob: 0.5 } }));
  assert.deepEqual(overlapIssues(layout(mkModel('math.markov', mkNodes, mkEdges), 'v'), 'math.markov'), []);
});
