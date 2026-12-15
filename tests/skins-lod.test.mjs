// M1b tests directly against src/: schema v3 migration, zero color literals, 6 editorial skins,
// Complexity Budget Guard, overlay provider hook, and Hybrid Canvas/WebGL LOD (5,000+ nodes @ >=60 fps).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { apply } from '../src/core/apply.js';
import { isTypedModel, migrate, normalizeGrid, typedProblems } from '../src/core/model.js';
import { validate } from '../src/map/validate.js';
import { storyFromFlow } from '../src/map/stories.js';
import { EDITORIAL_SKINS, SKETCH_FILTER, STYLES, fnv1a, wobblePath, wobblePolyline } from '../src/canvas/styles.js';
import { LodRenderer, SpatialGrid, resolvePalette, tierFor } from '../src/canvas/lod.js';
import { registerOverlayProvider, render } from '../src/canvas/render.js';
import { mountPage } from '../src/page/page.js';
import { cpuMs } from './clock.mjs';

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));

test('schemaVersion 3: migrate() keeps v1, upgrades v2 -> v3 preserving pins & fields, accepts v3, throws > 3', () => {
  const v1 = { nodes: [{ id: 'a' }], edges: [{ from: 'a', to: 'a' }], views: [{ id: 'v', nodeIds: ['a'] }] };
  assert.equal(migrate(v1), v1);

  const v2 = {
    schemaVersion: 2,
    title: 'M',
    nodes: [{ id: 'a', type: 'uml.Class', label: 'A' }, { id: 'b', type: 'uml.Class', label: 'B' }],
    edges: [{ id: 'e1', type: 'uml.Association', from: 'a', to: 'b' }],
    views: [{
      id: 'v', diagram: 'uml.class', nodeIds: ['a', 'b'], edges: ['e1'],
      layout: { a: [4, 2], b: [7, 3] },
      nodeOverrides: { a: { label: 'A2' } },
    }],
    stories: [{ id: 's', title: 'S', steps: [{ view: 'v', select: 'a' }] }],
    lenses: [{ id: 'l', title: 'L', pick: { id: 'a' } }],
    rules: [{ id: 'r', title: 'R', from: { id: 'a' }, to: { id: 'b' } }],
    icons: { ic: { g: '<circle cx="12" cy="12" r="4"/>' } },
    authors: { bob: { name: 'Bob' } },
  };
  const v3 = migrate(v2);
  assert.equal(v3.schemaVersion, 3);
  assert.equal(v2.schemaVersion, 2);
  assert.deepEqual(v3.views[0].layout, { a: [4, 2], b: [7, 3] });
  assert.deepEqual(v3.views[0].nodeOverrides, { a: { label: 'A2' } });
  assert.deepEqual(v3.stories, v2.stories);
  assert.deepEqual(v3.lenses, v2.lenses);
  assert.deepEqual(v3.rules, v2.rules);
  assert.deepEqual(v3.icons, v2.icons);
  assert.deepEqual(v3.authors, v2.authors);
  assert.equal(migrate(v3), v3);

  assert.equal(isTypedModel(v1), false);
  assert.equal(isTypedModel(v2), true);
  assert.equal(isTypedModel(v3), true);
  assert.deepEqual(typedProblems(v3), []);
  assert.deepEqual(validate(v3).filter(p => p.level === 'error'), []);
  assert.throws(() => migrate({ schemaVersion: 4, nodes: [], views: [{ id: 'v', nodeIds: [] }] }), /newer than this release reads \(3\)/);
  assert.equal(validate({ schemaVersion: 4, nodes: [], views: [{ id: 'v', nodeIds: [] }] }).some(p => p.level === 'error' && p.path === 'schemaVersion'), true);

  // apply() and storyFromFlow() work seamlessly on v3 models
  const updated = apply(v3, { op: 'set', id: 'a', path: 'label', value: 'A3' });
  assert.equal(updated.schemaVersion, 3);
  assert.equal(updated.nodes[0].label, 'A3');
  const flowModel = {
    schemaVersion: 3,
    nodes: [{ id: 'a', label: 'Start' }, { id: 'b', label: 'End' }],
    edges: [{ id: 'e1', from: 'a', to: 'b', label: 'goes to' }],
    views: [{ id: 'v', nodeIds: ['a', 'b'], arrange: 'flow' }],
  };
  assert.equal(storyFromFlow(flowModel, 'v').steps.length, 2);
});

test('normalizeGrid and Proxy safety for new v3 root/view keys', () => {
  assert.equal(normalizeGrid(4), 4);
  assert.equal(normalizeGrid(4.4), 4);
  assert.equal(normalizeGrid(0), null);
  assert.equal(normalizeGrid(-2), null);
  assert.equal(normalizeGrid('4'), null);

  const ok = validate({ schemaVersion: 3, grid: 4, nodes: [{ id: 'a' }], views: [{ id: 'v', grid: 8, nodeIds: ['a'] }] });
  assert.deepEqual(ok, []);

  const bad = validate({ schemaVersion: 3, grid: 0, nodes: [{ id: 'a' }], views: [{ id: 'v', grid: 3.5, nodeIds: ['a'] }] });
  assert.deepEqual(bad.map(p => p.path).sort(), ['grid', 'views[0].grid']);

  // Proxy with throwing getter on v3 root keys is caught cleanly by unreadable() inside validate()
  const hostile = new Proxy({ schemaVersion: 3, nodes: [{ id: 'a' }], views: [{ id: 'v', nodeIds: ['a'] }] }, {
    get(t, k) {
      if (k === 'budget' || k === 'skin') throw new Error('hostile getter');
      return Reflect.get(t, k);
    },
  });
  const probs = validate(hostile);
  assert.ok(probs.some(p => p.level === 'error' && (p.path === 'budget' || p.path === 'skin')));
});

test('Complexity Budget Guard: emits warning by default, error when strict: true, and leaves pinned fixture models clean', () => {
  const nodes = Array.from({ length: 40 }, (_, i) => ({ id: 'n' + i, label: 'N' + i }));
  const edges = Array.from({ length: 39 }, (_, i) => ({ id: 'e' + i, from: 'n' + i, to: 'n' + (i + 1) }));
  const base = { schemaVersion: 3, nodes, edges, views: [{ id: 'v', nodeIds: nodes.map(n => n.id) }] };

  // Without budget option/field, existing behavior has no budget warnings
  assert.deepEqual(validate(base), []);

  // With model.budget enabled (defaults: 35 nodes / 60 edges / 2.5 density)
  const w = validate({ ...base, budget: {} });
  assert.equal(w.length, 1);
  assert.equal(w[0].level, 'warning');
  assert.equal(w[0].rule, 'complexity-budget');
  assert.match(w[0].message, /splitView\(\)/);

  // With options.budget and strict: true
  const err = validate(base, { budget: { strict: true } });
  assert.equal(err.length, 1);
  assert.equal(err[0].level, 'error');
  assert.equal(err[0].rule, 'complexity-budget');

  // Density & maxEdges check
  const dense = {
    schemaVersion: 3,
    budget: { maxNodes: 35, maxEdges: 10, maxDensity: 2.5 },
    nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    edges: Array.from({ length: 12 }, (_, i) => ({ id: 'e' + i, from: 'a', to: i % 2 ? 'b' : 'c' })),
    views: [{ id: 'v', nodeIds: ['a', 'b', 'c'] }],
  };
  const dw = validate(dense);
  assert.equal(dw.length, 1);
  assert.match(dw[0].message, /12\/10 edges/);
  assert.match(dw[0].message, /density 4\.00\/2\.5/);

  // Pinned fixture models remain clean
  for (const f of [
    'integration.json', 'integration-c4.json', 'io-ea-archimate.json',
    'io-bookshop-c4.json', 'io-sysml-bdd.json', 'sync-data-db-schema.json',
  ]) {
    const m = read('./fixtures/' + f);
    const bad = validate(m).filter(p => p.level === 'error' || p.rule === 'complexity-budget');
    assert.deepEqual(bad, [], f);
  }
});

test('Zero color literals in src/**/*.js and complete 6 editorial skins + pack tokens in src/canvas/theme.css', () => {
  const srcDir = new URL('../src/', import.meta.url);
  for (const f of readdirSync(srcDir, { recursive: true }).filter(x => x.endsWith('.js'))) {
    const txt = readFileSync(new URL(f, srcDir), 'utf8');
    const found = txt.match(/#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g) || [];
    assert.deepEqual(found, [], `color literal in src/${f}: ${found.join(', ')}`);
  }

  const theme = readFileSync(new URL('../src/canvas/theme.css', import.meta.url), 'utf8');
  assert.deepEqual(EDITORIAL_SKINS, [
    'editorial-light', 'editorial-dark', 'executive-slide', 'sketchy-handdrawn', 'terminal-cli', 'blueprint-cad',
  ]);
  for (const skin of EDITORIAL_SKINS) {
    assert.ok(theme.includes(`[data-skin="${skin}"]`), `theme.css has [data-skin="${skin}"]`);
    assert.ok(theme.includes(`:host([data-skin="${skin}"])`), `theme.css has :host([data-skin="${skin}"])`);
    assert.ok(STYLES.includes(`data-skin="${skin}"`), `styles.js has rules for ${skin}`);
  }
  for (const tok of [
    '--um-layer-1', '--um-layer-6', '--um-medallion-bronze', '--um-medallion-gold',
    '--um-zone-genesis', '--um-chart-1', '--um-chart-8', '--um-sticky-yellow', '--um-sticky-1',
  ]) {
    assert.ok(theme.includes(tok + ':'), `theme.css defines ${tok}`);
  }
  assert.doesNotMatch(theme, /<link\b|@import|url\(\s*['"]?https?:|fetch\(|fonts\.googleapis/);

  // Deterministic sketchy wobble
  assert.equal(fnv1a('card-42'), fnv1a('card-42'));
  assert.notEqual(fnv1a('card-42'), fnv1a('card-43'));
  const pts = [[0, 0], [100, 0], [100, 60]];
  assert.deepEqual(wobblePolyline(pts, 'edge-1'), wobblePolyline(pts, 'edge-1'));
  assert.equal(wobblePath(pts, 'edge-1'), wobblePath(pts, 'edge-1'));
  assert.notDeepEqual(wobblePolyline(pts, 'edge-1'), wobblePolyline(pts, 'edge-2'));
  assert.ok(SKETCH_FILTER.includes('id="um-sketch"') && SKETCH_FILTER.includes('seed="42"'));
});

test('LodRenderer 3-tier LOD policy, SpatialGrid culling, hitTest, and WebGL2/Canvas2D fallback', () => {
  assert.equal(tierFor(0.2, 5000, 'auto'), 'far');
  assert.equal(tierFor(0.9, 900, 'auto'), 'far');
  assert.equal(tierFor(0.5, 300, 'auto'), 'mid');
  assert.equal(tierFor(0.9, 250, 'auto'), 'near');
  assert.equal(tierFor(0.1, 5000, 'svg'), 'near');
  assert.equal(tierFor(1.2, 100, 'webgl'), 'far');

  const grid = new SpatialGrid(256);
  const nodes = [
    { id: 'n1', x: 10, y: 10, w: 120, h: 60, k: 'backend', label: 'N1' },
    { id: 'n2', x: 1500, y: 1500, w: 120, h: 60, k: 'database', label: 'N2' },
  ];
  const edges = [{ from: 'n1', to: 'n2', pts: [[130, 40], [1500, 1530]], wk: 'calls' }];
  grid.build(nodes, edges);
  assert.deepEqual([...grid.queryNodes(0, 0, 500, 500)], [0]);
  assert.equal(grid.hitTest(50, 30)?.id, 'n1');
  assert.equal(grid.hitTest(900, 900), null);

  // Canvas2D fallback when WebGL2 returns null
  const calls = [];
  const fakeCtx2d = {
    setTransform() {}, clearRect() {}, translate() {}, scale() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    fillRect(...a) { calls.push(['fillRect', ...a]); },
    strokeRect(...a) { calls.push(['strokeRect', ...a]); },
    fillText(...a) { calls.push(['fillText', ...a]); },
  };
  const fakeCanvas = {
    width: 800, height: 600, style: {},
    getContext: type => (type === '2d' ? fakeCtx2d : null),
  };
  const lod = new LodRenderer({ canvas: fakeCanvas, renderer: 'auto', lodThreshold: 1 });
  lod.setGeo({ nodes, edges, bounds: { x: 0, y: 0, w: 2000, h: 2000 } });
  const far = lod.renderFrame({ cx: 800, cy: 800, k: 0.2 }, [800, 600]);
  assert.equal(far.tier, 'far');
  assert.equal(far.backend, 'canvas2d');
  assert.ok(calls.some(c => c[0] === 'fillRect'));

  calls.length = 0;
  const mid = lod.renderFrame({ cx: 70, cy: 40, k: 0.5 }, [800, 600]);
  assert.equal(mid.tier, 'mid');
  assert.equal(mid.visibleNodes, 1);
  assert.ok(calls.some(c => c[0] === 'strokeRect') && calls.some(c => c[0] === 'fillText'));

  // Near tier invokes onNear callback with culled slice
  let nearSaw = null;
  const lodNear = new LodRenderer({ canvas: fakeCanvas, renderer: 'auto', lodThreshold: 1, onNear: (ns, es) => { nearSaw = [ns.length, es.length]; } });
  lodNear.setGeo({ nodes, edges, bounds: { x: 0, y: 0, w: 2000, h: 2000 } });
  const near = lodNear.renderFrame({ cx: 70, cy: 40, k: 1.0 }, [800, 600]);
  assert.equal(near.tier, 'near');
  assert.equal(near.backend, 'svg');
  assert.deepEqual(nearSaw, [1, 1]);

  // resolvePalette works safely without DOM/getComputedStyle
  const pal = resolvePalette(null);
  assert.ok(Array.isArray(pal.rgba['--um-stage-bg']) && pal.rgba['--um-stage-bg'].length === 4);

  // Lazy DOM canvas creation in auto mode & safe fallback when stage lacks insertBefore()
  let createdCount = 0;
  const appended = [];
  const minimalStage = {
    firstChild: null,
    ownerDocument: {
      createElement(tag) {
        createdCount++;
        return { tag, className: '', style: {}, getContext: t => (t === '2d' ? fakeCtx2d : null) };
      },
    },
    appendChild(el) { appended.push(el); },
  };
  const lazyLod = new LodRenderer({ stage: minimalStage, host: minimalStage, renderer: 'auto', lodThreshold: 400 });
  assert.equal(createdCount, 0);
  assert.equal(appended.length, 0);
  lazyLod.refreshPalette();
  assert.equal(createdCount, 0);
  lazyLod.setGeo({ nodes, edges, bounds: { x: 0, y: 0, w: 2000, h: 2000 } });
  lazyLod.refreshPalette();
  assert.equal(createdCount, 0);
  const forcedLod = new LodRenderer({ stage: minimalStage, renderer: 'canvas', lodThreshold: 400 });
  assert.equal(createdCount, 1);
  assert.equal(appended.length, 1);
  forcedLod.destroy();
});

test('LodRenderer 5,000+ node pan/zoom benchmark runs smoothly under 16.6 ms per frame (timed)', () => {
  const N = 5200, cols = 80;
  const nodes = Array.from({ length: N }, (_, i) => ({
    id: 'n' + i,
    x: (i % cols) * 220,
    y: Math.floor(i / cols) * 110,
    w: 160,
    h: 64,
    k: i % 3 === 0 ? 'backend' : i % 3 === 1 ? 'database' : 'frontend',
    label: 'Svc ' + i,
  }));
  const edges = Array.from({ length: N - 1 }, (_, i) => ({
    from: 'n' + i,
    to: 'n' + (i + 1),
    pts: [[nodes[i].x + 160, nodes[i].y + 32], [nodes[i + 1].x, nodes[i + 1].y + 32]],
    wk: 'calls',
  }));

  let ops = 0;
  const fakeCtx2d = {
    setTransform() {}, clearRect() {}, translate() {}, scale() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() { ops++; },
    fillRect() { ops++; }, strokeRect() { ops++; }, fillText() { ops++; },
  };
  const fakeCanvas = { width: 1280, height: 720, style: {}, getContext: t => (t === '2d' ? fakeCtx2d : null) };
  const lod = new LodRenderer({ canvas: fakeCanvas, renderer: 'auto', lodThreshold: 400 });
  lod.setGeo({ nodes, edges, bounds: { x: 0, y: 0, w: cols * 220, h: Math.ceil(N / cols) * 110 } });

  // Warm-up + 60 pan/zoom frames across Far, Mid, Near tiers
  for (let i = 0; i < 5; i++) lod.renderFrame({ cx: 4000, cy: 3000, k: 0.25 }, [1280, 720]);
  const frames = 60;
  const t0 = cpuMs();
  for (let f = 0; f < frames; f++) {
    const k = f < 20 ? 0.22 : f < 40 ? 0.55 : 1.05;
    lod.renderFrame({ cx: 2000 + f * 80, cy: 1500 + f * 40, k }, [1280, 720]);
  }
  const avgMs = (cpuMs() - t0) / frames;
  assert.ok(ops > 0);
  assert.ok(avgMs < 16.6, `expected >= 60 fps (<16.6 ms/frame) for ${N} nodes, got ${avgMs.toFixed(2)} ms`);
});

test('registerOverlayProvider and render/mountPage skin + overlay hooks work with mock DOM', () => {
  // Minimal mock DOM sufficient for render() & mountPage() skin/overlay verification
  function makeMockDoc() {
    class MockEl {
      constructor(tag, doc) {
        this.tagName = tag.toUpperCase();
        this.ownerDocument = doc;
        this.children = [];
        this.parentNode = null;
        this.dataset = {};
        this.attributes = new Map();
        this.listeners = new Map();
        this._innerHTML = '';
        this.style = {
          setProperty() {}, removeProperty() {},
        };
        this.classList = {
          set: new Set(),
          add: (...xs) => xs.forEach(x => this.classList.set.add(x)),
          remove: (...xs) => xs.forEach(x => this.classList.set.delete(x)),
          toggle: (x, f) => { const on = f !== undefined ? !!f : !this.classList.set.has(x); if (on) this.classList.set.add(x); else this.classList.set.delete(x); return on; },
          contains: x => this.classList.set.has(x),
        };
        this.shadowRoot = null;
      }
      get childElementCount() { return this.children.length; }
      get childNodes() { return this.children; }
      get firstChild() { return this.children[0] || null; }
      get firstElementChild() { return this.children[0] || null; }
      get lastElementChild() { return this.children[this.children.length - 1] || null; }
      get clientWidth() { return 1000; }
      get clientHeight() { return 700; }
      get offsetWidth() { return 0; }
      get offsetHeight() { return 0; }
      getBoundingClientRect() { return { left: 0, top: 0, right: 1000, bottom: 700, width: 1000, height: 700 }; }
      set innerHTML(html) { this._innerHTML = String(html); }
      get innerHTML() { return this._innerHTML; }
      setAttribute(k, v) { this.attributes.set(k, String(v)); if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v); }
      getAttribute(k) { return this.attributes.get(k) ?? null; }
      removeAttribute(k) { this.attributes.delete(k); }
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
      insertBefore(c, ref) { c.parentNode = this; const i = this.children.indexOf(ref); if (i >= 0) this.children.splice(i, 0, c); else this.children.push(c); return c; }
      after(...nodes) { if (!this.parentNode) return; const i = this.parentNode.children.indexOf(this); nodes.forEach((n, k) => { n.parentNode = this.parentNode; this.parentNode.children.splice(i + 1 + k, 0, n); }); }
      contains(n) { return n === this || this.children.some(c => c === n || (c.contains && c.contains(n))); }
      getRootNode() { return this.ownerDocument; }
      remove() { if (this.parentNode) { const i = this.parentNode.children.indexOf(this); if (i >= 0) this.parentNode.children.splice(i, 1); this.parentNode = null; } }
      insertAdjacentHTML() {}
      addEventListener(t, fn) { if (!this.listeners.has(t)) this.listeners.set(t, []); this.listeners.get(t).push(fn); }
      removeEventListener() {}
      dispatchEvent() { return true; }
      closest() { return null; }
      focus() {}
      pauseAnimations() {}
      unpauseAnimations() {}
      getContext(type) {
        if (type === '2d') {
          return {
            font: '',
            measureText: s => ({ width: String(s).length * 7 }),
            setTransform() {}, clearRect() {}, translate() {}, scale() {},
            beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
            fillRect() {}, strokeRect() {}, fillText() {},
            getImageData: () => ({ data: [0, 0, 0, 255] }),
          };
        }
        return null;
      }
      attachShadow() {
        const sr = new MockEl('shadow-root', this.ownerDocument);
        sr.adoptedStyleSheets = [];
        const stage = new MockEl('div', this.ownerDocument);
        stage.className = 'stage';
        const svg = new MockEl('svg', this.ownerDocument);
        svg.classList.add('map-svg');
        const defs = new MockEl('defs', this.ownerDocument);
        svg.appendChild(defs);
        stage.appendChild(svg);
        const live = new MockEl('div', this.ownerDocument);
        live.className = 'um-live';
        sr.appendChild(live);
        sr.appendChild(stage);
        const mini = new MockEl('div', this.ownerDocument);
        mini.className = 'minimap';
        sr.querySelector = sel => {
          if (sel === '.stage') return stage;
          if (sel === '.um-live') return live;
          if (sel === '.minimap') return mini;
          if (sel === 'svg' || sel === 'svg.map-svg') return stage.children.find(c => c.tagName === 'SVG') || svg;
          if (sel === '[data-z="up"]' || sel === '.pct' || sel === '.depth' || sel === '.ctl' || sel === '.mctl') return null;
          return null;
        };
        sr.querySelectorAll = () => [];
        this.shadowRoot = sr;
        return sr;
      }
      querySelector(sel) {
        if (sel === 'svg' || sel === 'svg.map-svg') return this.children.find(c => c.tagName === 'SVG') || null;
        if (sel === '#um-sketch') return this.children.find(c => c.getAttribute && c.getAttribute('id') === 'um-sketch') || null;
        if (sel === 'defs') return this.children.find(c => c.tagName === 'DEFS') || null;
        return null;
      }
      querySelectorAll() { return []; }
    }
    const doc = {
      defaultView: { innerWidth: 1000, addEventListener() {}, removeEventListener() {} },
      documentElement: null,
      body: null,
      head: null,
      activeElement: null,
      createElement: tag => new MockEl(tag, doc),
      createElementNS: (_ns, tag) => new MockEl(tag, doc),
      getElementById: () => null,
      addEventListener() {},
      removeEventListener() {},
    };
    doc.documentElement = new MockEl('html', doc);
    doc.body = new MockEl('body', doc);
    doc.head = new MockEl('head', doc);
    return { doc, MockEl };
  }

  const prev = {
    CSSStyleSheet: globalThis.CSSStyleSheet,
    document: globalThis.document,
    window: globalThis.window,
    location: globalThis.location,
    matchMedia: globalThis.matchMedia,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    getComputedStyle: globalThis.getComputedStyle,
    innerWidth: globalThis.innerWidth,
    addEventListener: globalThis.addEventListener,
    removeEventListener: globalThis.removeEventListener,
  };
  globalThis.CSSStyleSheet = class { replaceSync() {} };
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {} });
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
  globalThis.innerWidth = 1000;
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};

  const { doc } = makeMockDoc();
  globalThis.document = doc;
  globalThis.window = doc.defaultView;
  globalThis.location = { hash: '#skin=terminal-cli', href: 'http://localhost/#skin=terminal-cli' };

  try {
    let providerCalls = 0;
    registerOverlayProvider('test-diagnosis', ({ model, view }) => {
      providerCalls++;
      return { nodes: { [model.nodes[0].id]: { tone: 'rose', badge: view } } };
    });

    const container = doc.createElement('div');
    const model = {
      schemaVersion: 3,
      skin: 'editorial-light',
      nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
      edges: [{ from: 'a', to: 'b' }],
      views: [{ id: 'v1', nodeIds: ['a', 'b'] }, { id: 'v2', skin: 'blueprint-cad', nodeIds: ['a'] }],
    };

    const h = render(container, model, { renderer: 'svg' });
    const host = container.children[0];
    assert.equal(h.skin, 'editorial-light');
    assert.equal(host.dataset.skin, 'editorial-light');

    // Default renderer ('auto') below threshold neither sets svg.style.display nor probes 2D canvas in LodRenderer
    const autoCont = doc.createElement('div');
    let canvasCtxCalls = 0;
    const origCreate = doc.createElement;
    doc.createElement = tag => {
      const el = origCreate(tag);
      if (tag === 'canvas') {
        const origGC = el.getContext.bind(el);
        el.getContext = type => { canvasCtxCalls++; return origGC(type); };
      }
      return el;
    };
    const hAuto = render(autoCont, model, { measure: false });
    const autoSvg = autoCont.children[0].shadowRoot.querySelector('svg.map-svg');
    assert.equal(autoSvg.style.display, undefined);
    assert.equal(canvasCtxCalls, 0);
    hAuto.destroy();
    doc.createElement = origCreate;

    // View-level skin overrides model-level skin on setView()
    h.setView('v2');
    assert.equal(h.skin, 'blueprint-cad');
    assert.equal(host.dataset.skin, 'blueprint-cad');

    // Explicit handle.skin setter overrides view/model
    h.skin = 'sketchy-handdrawn';
    assert.equal(h.skin, 'sketchy-handdrawn');
    assert.equal(host.dataset.skin, 'sketchy-handdrawn');

    // Overlay provider hook works via name or function
    h.overlay('test-diagnosis');
    assert.equal(providerCalls, 1);
    assert.ok(h.state.overlays.includes('test-diagnosis'));
    h.overlay('custom-fn', ({ view }) => ({ nodes: { a: { badge: view } } }));
    assert.ok(h.state.overlays.includes('custom-fn'));
    h.overlay('test-diagnosis', null);
    assert.equal(h.state.overlays.includes('test-diagnosis'), false);
    h.destroy();
    registerOverlayProvider('test-diagnosis', null);

    // mountPage reads #skin= from URL hash
    const byId = new Map();
    doc.getElementById = id => byId.get(id) || null;
    const pageRoot = doc.createElement('div');
    const origSetInner = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(pageRoot), 'innerHTML').set;
    Object.defineProperty(pageRoot, 'innerHTML', {
      set(html) {
        origSetInner.call(this, html);
        for (const id of ['m-canvas', 'm-stage', 'm-panel', 'm-tree', 'm-legend', 'm-hint', 'm-outline', 'm-crumbs', 'm-vpill', 'm-help', 'm-helpbox', 'm-theme', 'm-pause', 'm-export', 'm-export-pop', 'm-find', 'm-pal', 'm-q', 'm-res', 'm-none', 'm-ghosts']) {
          if (!byId.has(id)) {
            const el = doc.createElement('div');
            el.setAttribute('id', id);
            byId.set(id, el);
          }
        }
      },
    });
    const ph = mountPage(pageRoot, model, { renderer: 'svg' });
    assert.equal(pageRoot.dataset.skin, 'terminal-cli');
    assert.equal(ph.skin, 'terminal-cli');
    ph.destroy();
  } finally {
    Object.assign(globalThis, prev);
  }
});
