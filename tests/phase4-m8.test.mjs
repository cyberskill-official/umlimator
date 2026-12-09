import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  STRAT_WARDLEY, STRAT_QUADRANT, STRAT_RADAR, STRAT_POLAR,
  STRAT_JOURNEY, STRAT_STORY_MAP, STRAT_LVP,
} from '../src/packs/strategy.js';
import { UX_PACK } from '../src/packs/ux.js';
import { ORG_CHART, ORG_TREE, ORG_NESTED } from '../src/packs/org.js';

import { MOTION_ARCHETYPES, diagramOf } from '../src/core/registry.js';
import { apply } from '../src/core/apply.js';
import { layout, check } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { diff } from '../src/map/diff.js';
import { describe } from '../src/map/insight.js';
import { mapContext } from '../src/map/context.js';
import { autoStoriesFor } from '../src/map/stories.js';
import { overlapIssues } from '../src/layout/audit.js';
import { tablesOf } from '../src/page/print.js';

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;
const PACK_FILES = ['strategy.js', 'ux.js', 'org.js'];

const EXPECTED_M8_TYPES = [
  ['strat.canvas', 'strategy', 'hierarchy-unfold'],
  ['strat.driver-tree', 'strategy', 'hierarchy-unfold'],
  ['strat.roadmap', 'strategy', 'timeline-sweep'],
  ['strat.vpc', 'strategy', 'topology-pulse'],
  ['strat.matrix-2x2', 'strategy', 'data-morph'],
  ['strat.five-forces', 'strategy', 'topology-pulse'],
  ['strat.empathy-map', 'strategy', 'topology-pulse'],
  ['strat.double-diamond', 'strategy', 'timeline-sweep'],
  ['strat.feature-matrix', 'strategy', 'data-morph'],
  ['ux.wireframe', 'ux', 'sequence-cascade'],
  ['ux.sitemap', 'ux', 'hierarchy-unfold'],
  ['ed.concept-map', 'org', 'hierarchy-unfold'],
  ['ed.argument-map', 'org', 'hierarchy-unfold'],
];

const PRESERVED_TYPES = [
  'strat.wardley', 'strat.quadrant', 'strat.radar', 'strat.polar',
  'strat.journey', 'strat.story-map', 'strat.causal-loop', 'strat.venn',
  'strat.pyramid', 'strat.funnel', 'strat.loop-venn-pyramid',
  'org.chart', 'org.tree', 'org.nested',
];

function mkModel(diagram, nodes, edges = [], viewProps = {}) {
  return {
    schemaVersion: 2,
    title: `Fixture ${diagram}`,
    root: 'v',
    nodes,
    edges,
    views: [{
      id: 'v',
      title: `View ${diagram}`,
      diagram,
      nodeIds: nodes.map(n => n.id),
      ...(Object.keys(viewProps).length ? { props: viewProps } : {}),
    }],
  };
}

const CASES = {
  'strat.canvas': {
    valid: () => mkModel('strat.canvas', [
      { id: 'kp1', type: 'strat.CanvasItem', label: 'Cloud Infra', props: { block: 'kp' } },
      { id: 'ka1', type: 'strat.CanvasItem', label: 'Core R&D', props: { block: 'ka' } },
      { id: 'vp1', type: 'strat.CanvasItem', label: 'Instant Diagrams', props: { block: 'vp' } },
      { id: 'cs1', type: 'strat.CanvasItem', label: 'Architects', props: { block: 'cs' } },
      { id: 'rev1', type: 'strat.CanvasItem', label: 'Team Seats', props: { block: 'rev' } },
    ]),
    invalid: m => { m.nodes[0].props.block = 'unknown-block'; },
    expectedRule: 'canvas-block',
    pinId: 'vp1',
  },
  'strat.driver-tree': {
    valid: () => mkModel('strat.driver-tree', [
      { id: 'kpi', type: 'strat.Kpi', label: 'Net ARR', props: { value: '$10M', delta: '+18%', operator: '+' } },
      { id: 'd1', type: 'strat.Driver', label: 'New ARR', props: { value: '$3M', delta: '+22%', operator: '×' } },
      { id: 'd2', type: 'strat.Driver', label: 'Expansion', props: { value: '$7M', delta: '+15%' } },
      { id: 'l1', type: 'strat.Lever', label: 'Leads', props: { value: '4,200', delta: '+12%' } },
      { id: 'l2', type: 'strat.Lever', label: 'Win Rate', props: { value: '24%', delta: '+3pp' } },
    ], [
      { id: 'e1', type: 'strat.Formula', from: 'kpi', to: 'd1' },
      { id: 'e2', type: 'strat.Formula', from: 'kpi', to: 'd2' },
      { id: 'e3', type: 'strat.Formula', from: 'd1', to: 'l1' },
      { id: 'e4', type: 'strat.Formula', from: 'd1', to: 'l2' },
    ]),
    invalid: m => { m.nodes[0].props.operator = 'INVALID'; },
    expectedRule: 'driver-operator',
    pinId: 'd1',
  },
  'strat.roadmap': {
    valid: () => mkModel('strat.roadmap', [
      { id: 'th1', type: 'strat.Theme', label: 'Core Engine' },
      { id: 'i1', type: 'strat.Initiative', label: 'SVG API', parent: 'th1', props: { horizon: 'Now', status: 'Active' } },
      { id: 'i2', type: 'strat.Initiative', label: 'Pack v2', parent: 'th1', props: { horizon: 'Next', status: 'Planned' } },
      { id: 'm1', type: 'strat.Milestone', label: 'GA Launch', parent: 'th1', props: { horizon: 'Later' } },
    ], [
      { id: 'd1', type: 'strat.Dependency', from: 'i1', to: 'i2' },
      { id: 'd2', type: 'strat.Dependency', from: 'i2', to: 'm1' },
    ]),
    invalid: m => { m.nodes[1].props.horizon = 'Someday'; },
    expectedRule: 'roadmap-horizon',
    pinId: 'i1',
  },
  'strat.vpc': {
    valid: () => mkModel('strat.vpc', [
      { id: 'p1', type: 'strat.Product', label: 'SDK Engine' },
      { id: 'gc1', type: 'strat.GainCreator', label: 'Auto Docs' },
      { id: 'pr1', type: 'strat.PainReliever', label: 'Zero Layout' },
      { id: 'j1', type: 'strat.Job', label: 'Review Design' },
      { id: 'g1', type: 'strat.Gain', label: 'Fresh Specs' },
      { id: 'pn1', type: 'strat.Pain', label: 'Stale Diagrams' },
    ], [
      { id: 'f1', type: 'strat.Fit', from: 'gc1', to: 'g1' },
    ]),
    invalid: m => {
      m.nodes = [{ id: 'p1', type: 'strat.Product', label: 'SDK' }, { id: 'gc1', type: 'strat.GainCreator', label: 'Docs' }];
      m.edges = [];
      m.views[0].nodeIds = ['p1', 'gc1'];
    },
    expectedRule: 'vpc-balance',
    pinId: 'p1',
  },
  'strat.matrix-2x2': {
    valid: () => mkModel('strat.matrix-2x2', [
      { id: 'a', type: 'strat.Item', label: 'Cloud API', props: { col: 2, row: 0, score: 'Invest' } },
      { id: 'b', type: 'strat.Item', label: 'Batch ETL', props: { col: 1, row: 1, score: 'Hold' } },
      { id: 'c', type: 'strat.Item', label: 'Legacy CLI', props: { col: 0, row: 2, score: 'Sunset' } },
    ], [
      { id: 'm1', type: 'strat.Move', from: 'b', to: 'a' },
    ], { cols: 3, rows: 3 }),
    invalid: m => { m.nodes[0].props.col = 9; },
    expectedRule: 'matrix-bounds',
    pinId: 'a',
  },
  'strat.five-forces': {
    valid: () => mkModel('strat.five-forces', [
      { id: 'riv', type: 'strat.Rivalry', label: 'Industry Rivalry', props: { force: 'rivalry', intensity: 4 } },
      { id: 'ent', type: 'strat.Force', label: 'New Entrants', props: { force: 'entrants', intensity: 3 } },
      { id: 'sub', type: 'strat.Force', label: 'Substitutes', props: { force: 'substitutes', intensity: 3 } },
      { id: 'sup', type: 'strat.Force', label: 'Suppliers', props: { force: 'suppliers', intensity: 2 } },
      { id: 'buy', type: 'strat.Force', label: 'Buyers', props: { force: 'buyers', intensity: 4 } },
    ], [
      { id: 'p1', type: 'strat.Pressure', from: 'ent', to: 'riv' },
      { id: 'p2', type: 'strat.Pressure', from: 'sub', to: 'riv' },
      { id: 'p3', type: 'strat.Pressure', from: 'sup', to: 'riv' },
      { id: 'p4', type: 'strat.Pressure', from: 'buy', to: 'riv' },
    ]),
    invalid: m => { m.nodes[1].props.intensity = 9; },
    expectedRule: 'forces-intensity',
    pinId: 'ent',
  },
  'strat.empathy-map': {
    valid: () => mkModel('strat.empathy-map', [
      { id: 'per', type: 'strat.Persona', label: 'Architect' },
      { id: 's1', type: 'strat.Insight', label: 'Needs sync', props: { quadrant: 'says' } },
      { id: 't1', type: 'strat.Insight', label: 'Wikis drift', props: { quadrant: 'thinks' } },
      { id: 'd1', type: 'strat.Insight', label: 'Reviews PRs', props: { quadrant: 'does' } },
      { id: 'f1', type: 'strat.Insight', label: 'Audit stress', props: { quadrant: 'feels' } },
      { id: 'p1', type: 'strat.Insight', label: 'Redraws', props: { quadrant: 'pains' } },
      { id: 'g1', type: 'strat.Insight', label: 'CI checks', props: { quadrant: 'gains' } },
    ]),
    invalid: m => { m.nodes[1].props.quadrant = 'nowhere'; },
    expectedRule: 'empathy-quadrant',
    pinId: 's1',
  },
  'strat.double-diamond': {
    valid: () => mkModel('strat.double-diamond', [
      { id: 'd1', type: 'strat.Phase', label: 'Interviews', props: { phase: 'discover', deliverable: 'Notes' } },
      { id: 'f1', type: 'strat.Gate', label: 'Problem Brief', props: { phase: 'define' } },
      { id: 'v1', type: 'strat.Phase', label: 'Prototypes', props: { phase: 'develop' } },
      { id: 'l1', type: 'strat.Gate', label: 'GA Ship', props: { phase: 'deliver' } },
    ], [
      { id: 'e1', type: 'strat.Flow', from: 'd1', to: 'f1' },
      { id: 'e2', type: 'strat.Flow', from: 'f1', to: 'v1' },
      { id: 'e3', type: 'strat.Flow', from: 'v1', to: 'l1' },
    ]),
    invalid: m => { m.nodes[0].props.phase = 'unknown'; },
    expectedRule: 'diamond-phase',
    pinId: 'd1',
  },
  'strat.feature-matrix': {
    valid: () => mkModel('strat.feature-matrix', [
      { id: 'ours', type: 'strat.Product', label: 'Umlimator', props: { isOurs: true, price: 'MIT' } },
      { id: 'comp', type: 'strat.Product', label: 'Competitor', props: { price: '$15/mo' } },
      { id: 'ft1', type: 'strat.Feature', label: 'Offline SVG', props: { category: 'Core', scores: { ours: 'full', comp: 'none' } } },
      { id: 'ft2', type: 'strat.Feature', label: 'Skin Tokens', props: { category: 'Theme', scores: { ours: 'full', comp: 'partial' } } },
    ]),
    invalid: m => { m.nodes[2].props.scores.ours = { bad: true }; },
    expectedRule: 'feature-support',
    pinId: 'ft1',
  },
  'ux.wireframe': {
    valid: () => mkModel('ux.wireframe', [
      { id: 's1', type: 'ux.Screen', label: 'Pricing', props: { url: '/pricing', cta: 'Upgrade', blocks: ['nav', 'cards'] } },
      { id: 's2', type: 'ux.Screen', label: 'Checkout', props: { url: '/checkout', cta: 'Pay', blocks: ['input Card'] } },
      { id: 's3', type: 'ux.Modal', label: 'Confirm', props: { cta: 'Done', blocks: ['summary'] } },
    ], [
      { id: 't1', type: 'ux.Transition', from: 's1', to: 's2', label: 'Click Upgrade' },
      { id: 't2', type: 'ux.Click', from: 's2', to: 's3', label: 'Submit' },
    ]),
    invalid: m => { delete m.nodes[0].props.cta; delete m.edges[0].label; },
    expectedRule: 'wireframe-cta',
    pinId: 's2',
  },
  'ux.sitemap': {
    valid: () => mkModel('ux.sitemap', [
      { id: 'home', type: 'ux.Home', label: 'Home', props: { slug: '/' } },
      { id: 'docs', type: 'ux.Section', label: 'Docs', parent: 'home', props: { slug: '/docs' } },
      { id: 'app', type: 'ux.Page', label: 'Console', parent: 'home', props: { slug: '/app', auth: true } },
      { id: 'api', type: 'ux.Page', label: 'API', parent: 'docs', props: { slug: '/docs/api' } },
    ]),
    invalid: m => { m.nodes[0].parent = 'api'; },
    expectedRule: 'sitemap-cycle',
    pinId: 'docs',
  },
  'ed.concept-map': {
    valid: () => mkModel('ed.concept-map', [
      { id: 'c1', type: 'ed.FocusQuestion', label: 'Consensus', props: { domain: 'Distributed', focus: true } },
      { id: 'c2', type: 'ed.Concept', label: 'Quorum' },
      { id: 'c3', type: 'ed.Concept', label: 'Raft Log' },
    ], [
      { id: 'p1', type: 'ed.Proposition', from: 'c1', to: 'c2', label: 'requires' },
      { id: 'p2', type: 'ed.CrossLink', from: 'c2', to: 'c3', label: 'orders' },
    ]),
    invalid: m => { delete m.edges[0].label; },
    expectedRule: 'concept-linking-phrase',
    pinId: 'c2',
  },
  'ed.argument-map': {
    valid: () => mkModel('ed.argument-map', [
      { id: 'cl', type: 'ed.Claim', label: 'Adopt Modular Monolith' },
      { id: 'r1', type: 'ed.Reason', label: 'Low Latency' },
      { id: 'o1', type: 'ed.Objection', label: 'Scaling Limits' },
      { id: 'ev1', type: 'ed.Evidence', label: 'DORA Study', props: { source: 'DORA §4' } },
    ], [
      { id: 'e1', type: 'ed.Supports', from: 'r1', to: 'cl' },
      { id: 'e2', type: 'ed.Objects', from: 'o1', to: 'cl' },
      { id: 'e3', type: 'ed.Cites', from: 'ev1', to: 'r1' },
    ]),
    invalid: m => { m.edges.push({ id: 'cyc', type: 'ed.Supports', from: 'cl', to: 'r1' }); },
    expectedRule: 'argument-cycle',
    pinId: 'r1',
  },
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
          if (on) self._classes.add(x); else self._classes.delete(x);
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
      };
    }
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
      if (k === 'class') this._classes = new Set(String(v).split(/\s+/).filter(Boolean));
      if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
    }
    getAttribute(k) { return k === 'class' ? [...this._classes].join(' ') : (this.attrs.get(k) ?? null); }
    hasAttribute(k) { return k === 'class' ? this._classes.size > 0 : this.attrs.has(k); }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    animate() { return { pause() {}, cancel() {}, play() {}, currentTime: 0 }; }
    matches(sel) {
      return sel.split(',').some(raw => {
        const s = raw.trim();
        if (!s) return false;
        const parts = s.split(/\s+/);
        const one = (el, tok) => {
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
  const root = new El('root'), st = [root];
  for (const m of String(html).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
    if (m[0].startsWith('</')) { if (st.length > 1) st.pop(); continue; }
    const el = new El(m[1]);
    for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], a[2]);
    st.at(-1).appendChild(el);
    if (!m[3] && !VOID.has(m[1].toLowerCase())) st.push(el);
  }
  return root.children[0];
}

test('M8: zero literal colors, zero Math.random/Date.now/fetch, and single-line import/export rules across strategy/ux/org', () => {
  for (const file of PACK_FILES) {
    const src = readFileSync(new URL(`../src/packs/${file}`, import.meta.url), 'utf8');
    assert.deepEqual(src.match(COLOR_RE) || [], [], `${file} contains color literals`);
    assert.doesNotMatch(src, /\bDate\.now\s*\(|\bMath\.random\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b/, `${file} has nondeterminism or network call`);
    const lines = src.trimEnd().split('\n');
    let seenBody = false;
    lines.forEach((l, idx) => {
      if (l.startsWith('import ')) assert.equal(seenBody, false, `${file}:${idx + 1} import after body`);
      else if (l !== '') seenBody = true;
    });
    assert.ok(lines.at(-1).startsWith('export {'), `${file} must end with single-line export { ... };`);
  }
  assert.equal(UX_PACK, 'ux');
  assert.ok(STRAT_WARDLEY && STRAT_LVP && ORG_CHART && ORG_TREE && ORG_NESTED);
  for (const id of PRESERVED_TYPES) {
    assert.ok(diagramOf({ diagram: id }), `preserved type ${id} must remain registered`);
  }
});

test('M8: concatenating strategy.js, ux.js, org.js with src/ core+typed parses with zero symbol collisions', () => {
  const root = new URL('../', import.meta.url);
  const strip = rel => {
    const src = readFileSync(new URL(rel, root), 'utf8').replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '');
    const lines = src.trimEnd().split('\n');
    if (lines.at(-1).startsWith('export {')) lines.pop();
    return lines.join('\n');
  };
  const files = [
    'src/core/model.js', 'src/core/registry.js', 'src/core/warn.js', 'src/core/text.js', 'src/core/history.js', 'src/core/apply.js',
    'src/draw/shapes.js', 'src/draw/lines.js', 'src/draw/svg.js',
    'src/layout/tune.js', 'src/layout/layered.js', 'src/layout/audit.js', 'src/layout/lanes.js',
    'src/map/kinds.js', 'src/map/typed.js', 'src/map/cards.js', 'src/map/context.js', 'src/map/api.js',
    'src/typed/layout.js', 'src/typed/draw.js', 'src/typed/edit.js',
    'src/packs/strategy.js', 'src/packs/ux.js', 'src/packs/org.js',
  ];
  const tmp = mkdtempSync(join(tmpdir(), 'umlimator-m8-'));
  try {
    const bundle = join(tmp, 'm8-bundle.mjs');
    writeFileSync(bundle, files.map(strip).join('\n') + '\n');
    const res = spawnSync(process.execPath, ['--check', bundle], { encoding: 'utf8' });
    assert.equal(res.status, 0, `concatenated M8 bundle failed --check:\n${res.stderr}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

for (const [id, expectedPack, expectedArch] of EXPECTED_M8_TYPES) {
  test(`M8 ${id}: full contract (registry, layout, 3-tier SVG, validate, describe, edits, motion, audit 30 & 35)`, () => {
    const T = diagramOf({ diagram: id });
    assert.ok(T, `${id} registered`);
    assert.equal(T.pack, expectedPack, `${id} pack`);
    assert.ok(typeof T.title === 'string' && T.title.length > 0);
    assert.ok(Array.isArray(T.elements) && T.elements.length > 0);
    assert.ok(Array.isArray(T.lines) && T.lines.length > 0);
    assert.ok(T.rules && typeof T.rules === 'object');
    assert.equal(typeof T.word, 'function');
    assert.equal(typeof T.rows, 'function');
    assert.equal(typeof T.text, 'function');
    assert.equal(T.motion?.archetype, expectedArch);
    assert.ok(MOTION_ARCHETYPES.includes(T.motion?.archetype));

    const tc = CASES[id];
    const m1 = tc.valid();
    const g1 = layout(m1, 'v');
    const g2 = layout(tc.valid(), 'v');
    assert.deepEqual(
      g1.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
      g2.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
      `${id} layout deterministic`,
    );
    assert.deepEqual(overlapIssues(g1, id), [], `${id} zero node overlaps`);
    assert.deepEqual(check(m1, 'v'), [], `${id} check() clean`);

    // 3-tier SVG & zero color literals
    const built = mapContext(m1).buildView('v');
    assert.ok(built.markup.startsWith('<svg ') && built.markup.endsWith('</svg>'));
    assert.deepEqual(built.markup.match(COLOR_RE) || [], [], `${id} SVG zero color literals`);
    const svgEl = makeMiniSvg(built.markup);
    const nodeEls = svgEl.querySelectorAll('.node[data-id]');
    assert.equal(nodeEls.length, built.g.nodes.length, `${id} node element count`);
    for (const el of nodeEls) {
      assert.ok(el.querySelector('.n-mask'), `${id} node ${el.getAttribute('data-id')} missing .n-mask`);
      assert.ok(el.querySelector('.n-body'), `${id} node ${el.getAttribute('data-id')} missing .n-body`);
      assert.ok(el.querySelector('.n-accent'), `${id} node ${el.getAttribute('data-id')} missing .n-accent`);
    }

    // Grid snapping + direction + pin honoring
    const mGrid = tc.valid();
    mGrid.views[0].grid = 8;
    mGrid.views[0].direction = 'down';
    const gg = layout(mGrid, 'v');
    for (const n of gg.nodes) {
      assert.equal(n.x % 8, 0, `${id} ${n.id}.x snapped to 8`);
      assert.equal(n.y % 8, 0, `${id} ${n.id}.y snapped to 8`);
    }
    const mPin = tc.valid();
    mPin.views[0].layout = { [tc.pinId]: [4, 3] };
    const gp = layout(mPin, 'v');
    assert.notDeepEqual([gp.byId[tc.pinId].x, gp.byId[tc.pinId].y], [g1.byId[tc.pinId].x, g1.byId[tc.pinId].y], `${id} honors pin`);

    // Validate valid vs invalid
    assert.deepEqual(validate(m1).filter(p => p.level === 'error'), [], `${id} valid model has 0 errors`);
    const mBad = tc.valid();
    tc.invalid(mBad);
    assert.ok(validate(mBad).some(p => p.rule === tc.expectedRule), `${id} triggers ${tc.expectedRule}`);

    // Describe & Edits + apply + diff + stableFrom
    assert.ok(describe(m1, 'v').includes(m1.views[0].title));
    const addCmds = T.edits.add(m1, m1.views[0], T.elements[0], 'Added Node', {});
    const mAdded = apply(m1, addCmds);
    const addedId = addCmds[0].element.id;
    assert.ok(mAdded.nodes.some(n => n.id === addedId));
    const mConn = apply(mAdded, T.edits.connect(mAdded, mAdded.views[0], mAdded.nodes[0].id, addedId, null, T.lines[0]));
    assert.equal(mConn.edges.length, mAdded.edges.length + 1);
    const mRen = apply(mConn, T.edits.rename(mConn, mConn.views[0], addedId, 'Renamed Node'));
    assert.equal(mRen.nodes.find(n => n.id === addedId).label, 'Renamed Node');
    const mMov = apply(mRen, T.edits.moveTo(mRen, mRen.views[0], addedId, { by: [1, 1] }));
    const df = diff(m1, mMov);
    assert.doesNotThrow(() => layout(df.model, 'v', { stableFrom: df.stableFrom }));
    const mRem = apply(mMov, T.edits.remove(mMov, mMov.views[0], [addedId], true));
    assert.equal(mRem.nodes.some(n => n.id === addedId), false);

    // Motion SPI: scrub(0..1) clean resting state, interact, simulate, story
    T.motion.scrub(svgEl, built.g, 0);
    T.motion.scrub(svgEl, built.g, 0.5);
    T.motion.scrub(svgEl, built.g, 1);
    svgEl.querySelectorAll('.node, .edge-g').forEach(el => {
      const op = el.style.getPropertyValue('opacity');
      assert.ok(op === '' || Number(op) >= 0.999, `${id} resting opacity clean at t=1 (got ${op})`);
    });
    if (typeof T.motion.interact === 'function') {
      T.motion.interact(svgEl, built.g, built.g.nodes[0].id, true);
      T.motion.interact(svgEl, built.g, built.g.nodes[0].id, false);
    }
    if (id === 'strat.feature-matrix') {
      assert.equal(typeof T.motion.simulate, 'function');
      T.motion.simulate(svgEl, built.g, { mode: 'before' });
      T.motion.simulate(svgEl, built.g, { mode: 'after' });
    }
    const stories = autoStoriesFor(m1, 'v');
    assert.ok(Array.isArray(stories) && stories.length >= 1 && stories[0].steps.length >= 1, `${id} story generated`);

    // Audit 30 & Audit 35
    const cells = tr => [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w, drawnAs = w => (w === 'Line' ? 'a plain line' : an(w.toLowerCase()));
    const warn = console.warn; console.warn = () => {};
    try {
      const seen = {};
      for (const badType of [undefined, '', 'fooBar']) {
        const has = badType === undefined ? {} : { type: badType }, q = JSON.stringify(badType);
        const not = eg => (badType === undefined ? `has no <notation>.<Name> type (${eg})` : `type ${q} is not <notation>.<Name> (${eg})`);
        const ma = {
          schemaVersion: 2,
          nodes: [{ id: 'x', label: 'Thing', ...has, members: [{ id: 'mm', label: 'zork', ...has }] }, { id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
          edges: [],
          views: [{ id: 'v', diagram: id, title: 'V', nodeIds: ['x', 'a', 'b'], edges: [{ id: 'e', from: 'a', to: 'b', label: 'qux', ...has }] }],
        };
        const ga = layout(ma, 'v'), na = ga.nodes.find(y => y.id === 'x'), ea = ga.edges.find(y => y.id === 'e' || (y.ids || []).includes('e'));
        const ps = validate(ma), at = p => (ps.find(y => y.path === p) || {}).message, ctx = mapContext(ma), [els, lines] = tablesOf(ctx, ctx.V.v, ctx.buildGeo('v'));
        const row = els.rows.find(r => r.includes('<b>Thing</b>')), k = row && cells(row)[1], desc = describe(ma, 'v'), lr = lines.rows[0], lk = lr && cells(lr).at(-1);
        const word = na && typeof na.aria === 'string' && na.aria.includes(' Thing') ? na.aria.slice(0, na.aria.indexOf(' Thing')) : null;
        if (badType !== 'fooBar') seen.node ??= na && na.aria; else assert.equal(word, k, `${id} fooBar node word mismatch`);
        if (badType === '') assert.equal(na && na.aria, seen.node, `${id} "" node aria differs from undefined`);
        if (badType !== 'fooBar') {
          assert.ok(word && k === word, `${id} ${q} node Kind mismatch: ${na?.aria} vs ${k}`);
          assert.ok(new RegExp(`\\b${word}`, 'i').test(desc) && /Thing/.test(desc), `${id} ${q} describe missing ${word} Thing`);
          assert.ok(!JSON.stringify(ga).includes('zork'), `${id} ${q} drew untyped member zork`);
          assert.equal(at('nodes[0].members[0].type'), `${not('uml.Property')}: not drawn`);
        }
        const lw = ea && typeof ea.aria === 'string' ? ea.aria.slice(0, Math.min(...[' qux', ' from'].map(w => ea.aria.indexOf(w)).filter(i => i > 0))) : null;
        if (badType !== 'fooBar') seen.line ??= ea && ea.aria;
        if (badType === '') assert.equal(ea && ea.aria, seen.line, `${id} "" line aria differs from undefined`);
        if (ea) {
          assert.ok(lk === lw || (badType === 'fooBar' && lw === 'Line' && lk === 'fooBar'), `${id} ${q} line Kind mismatch: ${ea.aria} vs ${lk}`);
          assert.equal(at('views[0].edges[0].type'), `${not('uml.Dependency')}: drawn as ${drawnAs(badType === 'fooBar' && lw === 'fooBar' ? 'Line' : lw)}`);
        }
      }
      const relabel = (m, val) => {
        const go = x => { if (x && typeof x === 'object' && x.id != null) { if (val === undefined) delete x.label; else x.label = val; } };
        (m.nodes || []).forEach(n => { go(n); (n.members || []).forEach(go); });
        (m.edges || []).forEach(go);
        (m.views || []).forEach(v => (Array.isArray(v.edges) ? v.edges : []).forEach(go));
        return m;
      };
      const said = m => {
        const ctx = mapContext(m), out = { validate: validate(m).map(p => p.message) };
        (m.views || []).filter(v => v.diagram).forEach(v => {
          out[v.id] = { svg: ctx.buildView(v.id).markup.replace(/\bg\d+-/g, 'g-'), describe: describe(m, v.id), pdf: tablesOf(ctx, ctx.V[v.id], layout(m, v.id)) };
        });
        return out;
      };
      const none = said(relabel(tc.valid(), undefined));
      const blank = said(relabel(tc.valid(), ''));
      assert.deepEqual(blank.validate, none.validate, `${id} audit 35 validate mismatch`);
      assert.deepEqual(blank.v.describe, none.v.describe, `${id} audit 35 describe mismatch`);
      assert.deepEqual(blank.v.pdf, none.v.pdf, `${id} audit 35 pdf mismatch`);
      assert.deepEqual(blank.v.svg, none.v.svg, `${id} audit 35 svg mismatch`);
      [...blank.v.svg.matchAll(/aria-label="([^"]*)"/g)].map(x => x[1]).forEach(a => {
        assert.ok(a.trim() && !/ {2}| ,| (of|in|to|from)$/.test(a), `${id} bad aria-label: ${JSON.stringify(a)}`);
      });
    } finally { console.warn = warn; }
  });
}

test('M8 regressions: org.{chart,tree,nested} untypedLine Audit 30 parity & strat.five-forces >5 nodes tiling', () => {
  const cells = tr => [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  const warn = console.warn; console.warn = () => {};
  try {
    for (const d of ['org.chart', 'org.tree', 'org.nested']) {
      for (const badType of [undefined, '', 'fooBar']) {
        const has = badType === undefined ? {} : { type: badType };
        const ma = {
          schemaVersion: 2,
          nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
          edges: [],
          views: [{ id: 'v', diagram: d, title: 'V', nodeIds: ['a', 'b'], edges: [{ id: 'e', from: 'a', to: 'b', label: 'fooRel', ...has }] }],
        };
        const ctx = mapContext(ma), ga = ctx.buildGeo('v');
        const ea = ga.edges.find(y => y.id === 'e' || (y.ids || []).includes('e'));
        const [, lines] = tablesOf(ctx, ctx.V.v, ga);
        const lr = lines.rows[0], lk = lr && cells(lr).at(-1);
        const lw = ea && typeof ea.aria === 'string' ? ea.aria.slice(0, Math.min(...[' fooRel', ' from'].map(w => ea.aria.indexOf(w)).filter(i => i > 0))) : null;
        assert.equal(lk, lw, `${d} ${JSON.stringify(badType)} line Kind mismatch: ${ea?.aria} vs ${lk}`);
      }
    }
  } finally { console.warn = warn; }

  const nodes = [
    { id: 'r', type: 'strat.Rivalry', label: 'Industry Rivalry', props: { force: 'rivalry', intensity: 4 } },
    { id: 'f1', type: 'strat.Force', label: 'New Entrants', props: { force: 'entrants', intensity: 3 } },
    { id: 'f2', type: 'strat.Force', label: 'Buyer Power', props: { force: 'buyers', intensity: 4 } },
    { id: 'f3', type: 'strat.Force', label: 'Supplier Power', props: { force: 'suppliers', intensity: 2 } },
    { id: 'f4', type: 'strat.Force', label: 'Substitutes', props: { force: 'substitutes', intensity: 3 } },
    ...Array.from({ length: 6 }, (_, i) => ({
      id: `x${i}`, type: 'strat.Force', label: `Secondary Pressure Factor ${i}`, props: { intensity: 2 },
    })),
  ];
  const m = mkModel('strat.five-forces', nodes);
  assert.deepEqual(overlapIssues(layout(m, 'v'), 'strat.five-forces'), []);
});
