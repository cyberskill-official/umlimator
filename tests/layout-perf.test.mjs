import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  layout,
  layoutAsync,
  registerLayoutEngine,
  getLayoutEngine,
  listLayoutEngines,
} from '../src/map/api.js';
import { MAX_EXPANSIONS } from '../src/layout/layered.js';
import { mapContext } from '../src/map/context.js';
import { apply } from '../src/core/apply.js';
import { overlapIssues } from '../src/layout/audit.js';

function makeLayeredModel(n, e, schemaVersion = 1) {
  const nodes = Array.from({ length: n }, (_, i) => ({
    id: `n${i}`,
    name: `Service ${i}`,
    kind: i % 3 === 0 ? 'store' : 'service',
  }));
  const edges = [];
  const seen = new Set();
  for (let i = 0; i < e; i++) {
    let a = i % Math.max(1, n - 1);
    let span = 1 + ((i * 3) % Math.min(8, Math.max(1, n - 1 - a)));
    let b = Math.min(n - 1, a + span);
    while (seen.has(`${a}>${b}`) || a === b) {
      b = (b + 1) % n;
      if (b === a) { a = (a + 1) % n; b = (a + 1) % n; }
    }
    seen.add(`${a}>${b}`);
    edges.push({
      id: `e${i}`,
      from: `n${a}`,
      to: `n${b}`,
      label: i % 4 === 0 ? `call ${i}` : '',
    });
  }
  const view = { id: 'overview', title: 'Overview', nodeIds: nodes.map(x => x.id) };
  if (schemaVersion >= 2) view.diagram = 'map';
  return { ...(schemaVersion >= 2 ? { schemaVersion } : {}), views: [view], nodes, edges };
}

test('SPI registers built-in engines and supports custom engine + layoutAsync', async () => {
  const ids = listLayoutEngines().map(e => e.id);
  for (const k of ['fast-ortho', 'worker', 'elk-wasm', 'layered-lod', 'force-webgl']) {
    assert.ok(ids.includes(k), `missing built-in engine ${k}`);
    assert.ok(getLayoutEngine(k), `getLayoutEngine(${k}) returns descriptor`);
  }

  let customCalled = 0;
  registerLayoutEngine('custom-test-spi', {
    title: 'Test SPI engine',
    layout(model, viewId, options) {
      customCalled++;
      const geo = getLayoutEngine('fast-ortho').layout(model, viewId, options);
      geo.customTag = 'spi-ok';
      return geo;
    },
  });
  const m = makeLayeredModel(8, 10);
  const gCustom = layout(m, 'overview', { layoutEngine: 'custom-test-spi' });
  assert.equal(customCalled, 1);
  assert.equal(gCustom.customTag, 'spi-ok');
  const gEngineOpt = layout(m, 'overview', { engine: 'custom-test-spi' });
  assert.equal(customCalled, 2);
  assert.equal(gEngineOpt.customTag, 'spi-ok');

  const gWorker = await layoutAsync(m, 'overview', { layoutEngine: 'worker' });
  assert.equal(gWorker.nodes.length, 8);
  const gElk = await layoutAsync(m, 'overview', { layoutEngine: 'elk-wasm' });
  assert.equal(gElk.nodes.length, 8);
});

test('MAX_EXPANSIONS bound and deterministic layout output across repeated runs', () => {
  assert.equal(MAX_EXPANSIONS, 50000);
  const m = makeLayeredModel(40, 70);
  const g1 = layout(m, 'overview');
  const g2 = layout(m, 'overview');
  assert.deepEqual(
    g1.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
    g2.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
  );
  assert.deepEqual(
    g1.edges.map(e => e.pts),
    g2.edges.map(e => e.pts),
  );
});

test('grid 4 snapping aligns nodes, families, edge points, and labels with zero overlaps', () => {
  const m = makeLayeredModel(14, 18);
  const g = layout(m, 'overview', { grid: 4 });
  assert.equal(overlapIssues(g, 'overview').length, 0);
  const rem4 = v => { const r = v % 4; return r === 0 ? 0 : r; };
  for (const n of g.nodes) {
    assert.equal(rem4(n.x), 0, `node ${n.id} x=${n.x} not multiple of 4`);
    assert.equal(rem4(n.y), 0, `node ${n.id} y=${n.y} not multiple of 4`);
    assert.equal(rem4(n.w), 0, `node ${n.id} w=${n.w} not multiple of 4`);
    assert.equal(rem4(n.h), 0, `node ${n.id} h=${n.h} not multiple of 4`);
  }
  for (const e of g.edges) {
    for (const p of e.pts || []) {
      assert.equal(rem4(p[0]), 0, `edge point x=${p[0]} not multiple of 4`);
      assert.equal(rem4(p[1]), 0, `edge point y=${p[1]} not multiple of 4`);
    }
    if (e.lbl) {
      assert.equal(rem4(e.lbl.x), 0, `label x=${e.lbl.x} not multiple of 4`);
      assert.equal(rem4(e.lbl.y), 0, `label y=${e.lbl.y} not multiple of 4`);
    }
  }
});

test('schemaVersion 1, 2, and 3 models work seamlessly in mapContext and layout', () => {
  for (const sv of [1, 2, 3]) {
    const m = makeLayeredModel(6, 7, sv);
    const ctx = mapContext(m);
    assert.ok(ctx);
    const g = layout(m, 'overview', { grid: 4 });
    assert.equal(g.nodes.length, 6);
    assert.equal(g.edges.length, 7);
  }
});

test('LOD engines scale to 5,000+ nodes and set lodHint at threshold (timed)', () => {
  const big = makeLayeredModel(5000, 7500);
  const t0 = performance.now();
  const gLod = layout(big, 'overview', { layoutEngine: 'layered-lod' });
  const dtLod = performance.now() - t0;
  assert.equal(gLod.nodes.length, 5000);
  assert.equal(gLod.edges.length, 7500);
  assert.deepEqual(gLod.lodHint, { mode: 'lod', totalNodes: 5000 });
  assert.ok(dtLod < 250, `layered-lod 5000n took ${dtLod.toFixed(1)}ms (>= 250ms)`);

  const t1 = performance.now();
  const gForce = layout(big, 'overview', { layoutEngine: 'force-webgl' });
  const dtForce = performance.now() - t1;
  assert.equal(gForce.nodes.length, 5000);
  assert.deepEqual(gForce.lodHint, { mode: 'lod', totalNodes: 5000 });
  assert.ok(dtForce < 500, `force-webgl 5000n took ${dtForce.toFixed(1)}ms (>= 500ms)`);
});

test('synchronous fast-ortho meets W2, W4, W4b budgets (timed)', () => {
  const benchWarm = (n, e) => {
    const m = makeLayeredModel(n, e);
    for (let w = 0; w < 2; w++) layout(m, 'overview'); // warm JIT
    let best = Infinity;
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const g = layout(m, 'overview');
      const dt = performance.now() - t0;
      if (dt < best) best = dt;
      assert.equal(g.nodes.length, n);
    }
    return best;
  };
  const w2 = benchWarm(30, 48);
  const w4 = benchWarm(200, 350);
  const w4b = benchWarm(500, 800);
  const scale = process.env.CI ? 2 : 1;
  assert.ok(w2 <= 60 * scale, `W2 warm best-of-5 ${w2.toFixed(1)}ms > ${60 * scale}ms`);
  assert.ok(w4 <= 220 * scale, `W4 warm best-of-5 ${w4.toFixed(1)}ms > ${220 * scale}ms`);
  assert.ok(w4b <= 500 * scale, `W4b warm best-of-5 ${w4b.toFixed(1)}ms > ${500 * scale}ms`);
});

test('W8 stableFrom incremental layout completes under 40ms and preserves cards (timed)', () => {
  const base = makeLayeredModel(30, 48);
  const g0 = layout(base, 'overview');
  const after = apply(base, [
    { op: 'add', element: { id: 'new1', name: 'New Svc', kind: 'service' }, view: 'overview' },
    { op: 'add', element: { id: 'ne1', from: 'n0', to: 'new1', label: 'call' }, view: 'overview' },
  ]);
  for (let w = 0; w < 2; w++) layout(after, 'overview', { stableFrom: base }); // warm memo + JIT
  let best = Infinity;
  let g1 = null;
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    g1 = layout(after, 'overview', { stableFrom: base });
    const dt = performance.now() - t0;
    if (dt < best) best = dt;
  }
  const limit = process.env.CI ? 80 : 40;
  assert.ok(best < limit, `W8 warm best-of-5 ${best.toFixed(1)}ms >= ${limit}ms`);
  const kept = g0.nodes.filter(n0 => {
    const n1 = g1.byId[n0.id];
    return n1 && n1.col === n0.col && n1.row === n0.row;
  }).length;
  assert.equal(kept, g0.nodes.length);
});
