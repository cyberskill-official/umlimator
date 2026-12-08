import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  UmlimatorDiagram,
  useUmlimator,
  isSSR,
  configureUmlimatorReact,
} from '../index.js';

const here = dirname(fileURLToPath(import.meta.url));

function createMockReact() {
  const stateSlots = [];
  const refSlots = [];
  const effects = [];
  let stateIdx = 0;
  let refIdx = 0;
  let effectIdx = 0;

  return {
    createElement(type, props, children) {
      return { type, props, children };
    },
    useRef(init) {
      if (refIdx >= refSlots.length) refSlots.push({ current: init });
      return refSlots[refIdx++];
    },
    useState(init) {
      const idx = stateIdx++;
      if (idx >= stateSlots.length) stateSlots.push(init);
      const set = (v) => { stateSlots[idx] = typeof v === 'function' ? v(stateSlots[idx]) : v; };
      return [stateSlots[idx], set];
    },
    useEffect(fn, deps) {
      const idx = effectIdx++;
      const prev = effects[idx];
      const changed = !prev || !deps || !prev.deps || deps.some((d, i) => d !== prev.deps[i]);
      if (changed) effects[idx] = { fn, deps, cleanup: prev?.cleanup, dirty: true };
    },
    beginRender() {
      stateIdx = 0;
      refIdx = 0;
      effectIdx = 0;
    },
    flushEffects() {
      for (const eff of effects) {
        if (eff.dirty) {
          eff.cleanup?.();
          eff.cleanup = eff.fn();
          eff.dirty = false;
        }
      }
    },
    unmount() {
      for (const eff of effects) eff.cleanup?.();
    },
  };
}

function createMockRender() {
  const calls = [];
  const fn = (container, model, options) => {
    const subs = {};
    let current = model;
    let curView = options.view || model.views?.[0]?.id || null;
    let destroyed = false;
    let fitCount = 0;
    let lastSelect = null;
    const handle = {
      update(m) { current = m; calls.push({ op: 'update', m }); },
      destroy() { destroyed = true; calls.push({ op: 'destroy' }); },
      setView(v) { curView = v; options.on?.viewchange?.({ view: v, from: curView }); return Promise.resolve(true); },
      select(ref) { lastSelect = ref; options.on?.select?.({ target: ref, targets: ref ? [ref] : [] }); },
      fit() { fitCount++; calls.push({ op: 'fit' }); },
      toSVG() { return `<svg data-view="${curView}"></svg>`; },
      toPNG() { return Promise.resolve(null); },
      highlight() {},
      overlay() {},
      lens() { return true; },
      play() { return null; },
      tour() { return Promise.resolve(true); },
      on(type, listener) { (subs[type] ||= []).push(listener); return () => {}; },
      get view() { return curView; },
      get destroyed() { return destroyed; },
      get state() { return { view: curView, destroyed, selection: lastSelect ? [lastSelect] : [] }; },
      get _fitCount() { return fitCount; },
      get _current() { return current; },
    };
    calls.push({ op: 'render', container, model, options, handle });
    return handle;
  };
  return { fn, calls };
}

test('packages/react bundle is under 10 KB gzipped', () => {
  const src = readFileSync(join(here, '..', 'index.js'));
  const gz = gzipSync(src);
  assert.ok(gz.length < 10 * 1024, `Expected < 10240 B gzip, got ${gz.length} B`);
});

test('packages/react is SSR-safe when document is undefined', () => {
  assert.equal(isSSR(), true);
  const mockReact = createMockReact();
  const { fn, calls } = createMockRender();
  mockReact.beginRender();
  const el = UmlimatorDiagram({
    react: mockReact,
    render: fn,
    model: { nodes: [{ id: 'a' }], views: [{ id: 'v1', nodeIds: ['a'] }] },
    view: 'v1',
    skin: 'editorial-dark',
  });
  mockReact.flushEffects();
  assert.equal(el.type, 'div');
  assert.equal(el.props['data-umlimator-ssr'], 'true');
  assert.equal(el.props['data-view'], 'v1');
  assert.equal(el.props['data-skin'], 'editorial-dark');
  assert.equal(calls.length, 0);
});

test('useUmlimator mounts, updates, fires callbacks, zoomTo, fit, and destroys', () => {
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: () => ({}) };
  try {
    const mockReact = createMockReact();
    const { fn, calls } = createMockRender();
    configureUmlimatorReact({ react: mockReact, render: fn });

    const events = { select: [], open: [], viewchange: [], edit: [], state: [] };
    const model1 = { nodes: [{ id: 'a' }], views: [{ id: 'v1', nodeIds: ['a'] }] };
    const model2 = { nodes: [{ id: 'a' }, { id: 'b' }], views: [{ id: 'v1', nodeIds: ['a', 'b'] }] };

    mockReact.beginRender();
    let api = useUmlimator({
      model: model1,
      view: 'v1',
      onSelect: (e) => events.select.push(e),
      onOpen: (e) => events.open.push(e),
      onViewChange: (e) => events.viewchange.push(e),
      onEdit: (e) => events.edit.push(e),
      onState: (e) => events.state.push(e),
    });
    api.containerRef.current = { nodeType: 1 };
    mockReact.flushEffects();

    assert.equal(calls.length, 1);
    assert.equal(calls[0].op, 'render');
    assert.ok(api.handle);

    api.fit();
    assert.equal(api.handle._fitCount, 1);

    assert.equal(api.zoomTo('a'), true);
    assert.equal(events.select.length, 1);
    assert.equal(events.select[0].target.id, 'a');

    // Trigger other wired callbacks through render options
    calls[0].options.on.open({ view: 'v2' });
    calls[0].options.on.edit({ view: 'v1', commands: [] });
    calls[0].options.on.state({ state: { view: 'v1' }, changed: ['view'] });
    calls[0].options.on.viewchange({ view: 'v2', from: 'v1' });
    assert.equal(events.open.length, 1);
    assert.equal(events.edit.length, 1);
    assert.equal(events.state.length, 1);
    assert.equal(events.viewchange.length, 1);

    // Update model
    mockReact.beginRender();
    api = useUmlimator({ model: model2, view: 'v1' });
    mockReact.flushEffects();
    assert.equal(calls.some((c) => c.op === 'update' && c.m === model2), true);
    assert.equal(api.toSVG(), '<svg data-view="v1"></svg>');

    // Unmount destroys handle
    mockReact.unmount();
    assert.equal(calls.some((c) => c.op === 'destroy'), true);
  } finally {
    configureUmlimatorReact({ react: null, render: null });
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});
