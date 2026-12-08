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
  configureUmlimatorVue,
} from '../index.js';

const here = dirname(fileURLToPath(import.meta.url));

function createMockVue() {
  const mounted = [];
  const unmounted = [];
  const watchers = [];
  return {
    ref(v) { return { value: v }; },
    unref(v) { return v && typeof v === 'object' && 'value' in v ? v.value : v; },
    h(tag, props, children) { return { tag, props, children }; },
    onMounted(fn) { mounted.push(fn); },
    onBeforeUnmount(fn) { unmounted.push(fn); },
    watch(getter, cb) { watchers.push({ getter, cb, last: getter() }); },
    triggerMount() { mounted.forEach((f) => f()); },
    triggerWatch() {
      for (const w of watchers) {
        const next = w.getter();
        if (JSON.stringify(next) !== JSON.stringify(w.last)) {
          w.last = next;
          w.cb(next);
        }
      }
    },
    triggerUnmount() { unmounted.forEach((f) => f()); },
  };
}

function createMockRender() {
  const ops = [];
  const fn = (el, model, options) => {
    let view = options.view || model.views?.[0]?.id || null;
    let destroyed = false;
    let fitCount = 0;
    const handle = {
      update(m) { ops.push({ op: 'update', m }); },
      destroy() { destroyed = true; ops.push({ op: 'destroy' }); },
      setView(v) { view = v; options.on?.viewchange?.({ view: v, from: view }); return Promise.resolve(true); },
      select(ref) { options.on?.select?.({ target: ref, targets: ref ? [ref] : [] }); return true; },
      fit() { fitCount++; ops.push({ op: 'fit' }); },
      toSVG() { return `<svg data-view="${view}"></svg>`; },
      toPNG() { return Promise.resolve(null); },
      highlight() {},
      overlay() {},
      lens() { return true; },
      play() { return null; },
      tour() { return Promise.resolve(true); },
      get view() { return view; },
      get destroyed() { return destroyed; },
      get state() { return { view, destroyed }; },
      get _fitCount() { return fitCount; },
    };
    ops.push({ op: 'render', el, model, options, handle });
    return handle;
  };
  return { fn, ops };
}

test('packages/vue bundle is under 10 KB gzipped', () => {
  const src = readFileSync(join(here, '..', 'index.js'));
  const gz = gzipSync(src);
  assert.ok(gz.length < 10 * 1024, `Expected < 10240 B gzip, got ${gz.length} B`);
});

test('packages/vue is SSR-safe when document is undefined', () => {
  assert.equal(isSSR(), true);
  const mockVue = createMockVue();
  const { fn, ops } = createMockRender();
  let exposed = null;
  const renderFn = UmlimatorDiagram.setup(
    {
      vue: mockVue,
      render: fn,
      model: { nodes: [{ id: 'a' }], views: [{ id: 'v1', nodeIds: ['a'] }] },
      view: 'v1',
      skin: 'blueprint-cad',
      height: 480,
    },
    { emit: () => {}, expose: (e) => { exposed = e; } },
  );
  mockVue.triggerMount();
  const vnode = renderFn();
  assert.equal(vnode.tag, 'div');
  assert.equal(vnode.props['data-umlimator-ssr'], 'true');
  assert.equal(vnode.props['data-skin'], 'blueprint-cad');
  assert.equal(vnode.props.style.height, '480px');
  assert.equal(ops.length, 0);
  assert.ok(exposed && typeof exposed.fit === 'function');
});

test('useUmlimator mounts, reacts to model changes, emits events, zoomTo, fit, and unmounts', () => {
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: () => ({}) };
  try {
    const mockVue = createMockVue();
    const { fn, ops } = createMockRender();
    configureUmlimatorVue({ vue: mockVue, render: fn });

    const modelRef = mockVue.ref({ nodes: [{ id: 'n1' }], views: [{ id: 'v1', nodeIds: ['n1'] }] });
    const emitted = [];
    const api = useUmlimator(
      { model: modelRef, view: 'v1' },
      (ev, payload) => emitted.push({ ev, payload }),
    );
    api.containerRef.value = { nodeType: 1 };
    mockVue.triggerMount();

    assert.equal(api.ready.value, true);
    assert.equal(ops[0].op, 'render');

    api.fit();
    assert.equal(api.handle.value._fitCount, 1);

    assert.equal(api.zoomTo('n1'), true);
    assert.equal(emitted.some((e) => e.ev === 'select' && e.payload.target.id === 'n1'), true);

    ops[0].options.on.open({ view: 'v2' });
    ops[0].options.on.edit({ view: 'v1', commands: [] });
    ops[0].options.on.state({ state: { view: 'v1' }, changed: ['view'] });
    assert.equal(emitted.some((e) => e.ev === 'open'), true);
    assert.equal(emitted.some((e) => e.ev === 'edit'), true);
    assert.equal(emitted.some((e) => e.ev === 'state'), true);

    modelRef.value = { nodes: [{ id: 'n1' }, { id: 'n2' }], views: [{ id: 'v1', nodeIds: ['n1', 'n2'] }] };
    mockVue.triggerWatch();
    assert.equal(ops.some((o) => o.op === 'update'), true);

    mockVue.triggerUnmount();
    assert.equal(api.ready.value, false);
    assert.equal(ops.some((o) => o.op === 'destroy'), true);
  } finally {
    configureUmlimatorVue({ vue: null, render: null });
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});
