import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  umlimatorAction,
  isSSR,
  renderSSRPlaceholder,
  configureUmlimatorSvelte,
} from '../index.js';

const here = dirname(fileURLToPath(import.meta.url));

function createMockRender() {
  const ops = [];
  const fn = (node, model, options) => {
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
    ops.push({ op: 'render', node, model, options, handle });
    return handle;
  };
  return { fn, ops };
}

test('packages/svelte bundle is under 10 KB gzipped', () => {
  const js = readFileSync(join(here, '..', 'index.js'));
  const svelte = readFileSync(join(here, '..', 'UmlimatorDiagram.svelte'));
  const gzJs = gzipSync(js);
  const gzTotal = gzipSync(Buffer.concat([js, svelte]));
  assert.ok(gzJs.length < 10 * 1024, `Expected index.js < 10240 B gzip, got ${gzJs.length} B`);
  assert.ok(gzTotal.length < 10 * 1024, `Expected total < 10240 B gzip, got ${gzTotal.length} B`);
});

test('packages/svelte is SSR-safe when document is undefined', () => {
  assert.equal(isSSR(), true);
  const { fn, ops } = createMockRender();
  const node = {};
  const action = umlimatorAction(node, {
    render: fn,
    model: { nodes: [{ id: 'a' }], views: [{ id: 'v1', nodeIds: ['a'] }] },
    view: 'v1',
  });
  action.update({ model: { nodes: [], views: [] } });
  action.destroy();
  assert.equal(ops.length, 0);
  const html = renderSSRPlaceholder({ view: 'v1', skin: 'terminal-cli' });
  assert.match(html, /data-umlimator-ssr="true"/);
  assert.match(html, /data-skin="terminal-cli"/);
});

test('umlimatorAction mounts, updates, fires callbacks, remounts on structural change, and destroys', () => {
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: () => ({}) };
  try {
    const { fn, ops } = createMockRender();
    configureUmlimatorSvelte({ render: fn });

    const node = {};
    let ctl = null;
    const events = { select: 0, open: 0, viewchange: 0, edit: 0, state: 0 };
    const model1 = { nodes: [{ id: 'a' }], views: [{ id: 'v1', nodeIds: ['a'] }] };
    const model2 = { nodes: [{ id: 'a' }, { id: 'b' }], views: [{ id: 'v1', nodeIds: ['a', 'b'] }] };

    const action = umlimatorAction(node, {
      model: model1,
      view: 'v1',
      minimap: false,
      onHandle: (c) => { ctl = c; },
      onSelect: () => events.select++,
      onOpen: () => events.open++,
      onViewChange: () => events.viewchange++,
      onEdit: () => events.edit++,
      onState: () => events.state++,
    });

    assert.equal(ops.length, 1);
    assert.ok(ctl && ctl.handle);

    ctl.fit();
    assert.equal(ctl.handle._fitCount, 1);
    assert.equal(ctl.zoomTo('a'), true);
    assert.equal(events.select, 1);

    ops[0].options.on.open({ view: 'v2' });
    ops[0].options.on.edit({ view: 'v1', commands: [] });
    ops[0].options.on.state({ state: { view: 'v1' }, changed: ['view'] });
    ops[0].options.on.viewchange({ view: 'v2', from: 'v1' });
    assert.deepEqual(events, { select: 1, open: 1, viewchange: 1, edit: 1, state: 1 });

    // Non-structural update uses handle.update()
    action.update({ model: model2, view: 'v1', minimap: false });
    assert.equal(ops.some((o) => o.op === 'update' && o.m === model2), true);

    // Structural change (minimap toggled) destroys and remounts
    action.update({ model: model2, view: 'v1', minimap: true });
    assert.equal(ops.filter((o) => o.op === 'destroy').length, 1);
    assert.equal(ops.filter((o) => o.op === 'render').length, 2);

    action.destroy();
    assert.equal(ops.filter((o) => o.op === 'destroy').length, 2);
    assert.equal(node.__umlimator, undefined);
  } finally {
    configureUmlimatorSvelte({ render: null });
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});
