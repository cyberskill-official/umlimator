import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { layout, check } from '../lib/umlimator-all.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PACKS_DIR = join(ROOT, 'src/packs');
const EXAMPLES_DIR = join(ROOT, 'examples/types');

function loadExamples() {
  const files = readdirSync(EXAMPLES_DIR).filter(f => f.endsWith('.json')).sort();
  return files.map(file => ({
    file,
    model: JSON.parse(readFileSync(join(EXAMPLES_DIR, file), 'utf8')),
  }));
}

function withMutedWarn(fn) {
  const prev = console.warn;
  console.warn = () => {};
  try {
    return fn();
  } finally {
    console.warn = prev;
  }
}

function assertFiniteGeo(g, ctx) {
  assert.ok(g && g.bounds, `${ctx}: missing bounds`);
  const { x, y, w, h } = g.bounds;
  assert.ok(
    Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h),
    `${ctx}: non-finite bounds ${JSON.stringify(g.bounds)}`
  );
  assert.ok(w >= 0 && w <= 100000 && h >= 0 && h <= 100000, `${ctx}: out-of-range bounds ${JSON.stringify(g.bounds)}`);
  for (const n of g.nodes || []) {
    assert.ok(
      Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.w) && Number.isFinite(n.h),
      `${ctx}: non-finite node ${n.id}`
    );
    assert.ok(
      Math.abs(n.x) <= 1e5 && Math.abs(n.y) <= 1e5,
      `${ctx}: extreme node coords on ${n.id}: (${n.x}, ${n.y})`
    );
  }
  for (const e of g.edges || []) {
    for (const p of e.pts || []) {
      assert.ok(
        Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 1e5 && Math.abs(p[1]) <= 1e5,
        `${ctx}: invalid edge point on ${e.id}: ${JSON.stringify(p)}`
      );
    }
  }
}

test('audit-100 static guard: zero Math.min/max(...arr) spreads in src/packs/*.js', () => {
  const spreadRe = /Math\.(min|max)\([^)]*\.\.\./;
  const packFiles = readdirSync(PACKS_DIR).filter(f => f.endsWith('.js')).sort();
  const hits = [];
  for (const f of packFiles) {
    const lines = readFileSync(join(PACKS_DIR, f), 'utf8').split('\n');
    lines.forEach((line, idx) => {
      if (spreadRe.test(line)) hits.push(`${f}:${idx + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(hits, [], `Unexpected Math.min/max spread calls:\n${hits.join('\n')}`);
});

test('audit-100 robustness: 1e308 numeric props and extreme pins never hang or overflow across all 182 examples', () => {
  const examples = loadExamples();
  withMutedWarn(() => {
    for (const { file, model } of examples) {
      for (const v of model.views || []) {
        const ids = (v.nodeIds || []).slice(0, 3);

        // 1. Numeric props forced to 1e308
        const mProps = structuredClone(model);
        for (const el of mProps.nodes || []) {
          if (!el || typeof el !== 'object') continue;
          el.props = el.props || {};
          for (const [k, val] of Object.entries(el.props)) {
            if (typeof val === 'number') el.props[k] = 1e308;
            else if (Array.isArray(val)) {
              el.props[k] = val.map(item => (
                typeof item === 'number' ? 1e308
                  : (item && typeof item === 'object'
                    ? Object.fromEntries(Object.entries(item).map(([kk, vv]) => [kk, typeof vv === 'number' ? 1e308 : vv]))
                    : item)
              ));
            }
          }
          el.props.x = 1e308;
          el.props.y = 1e308;
          el.props.value = 1e308;
        }
        assertFiniteGeo(layout(mProps, v.id), `${file}:${v.id}:props1e308`);

        // 2. Pin arrays [1e308, 1e308] and [1e308, -1e308]
        for (const [label, val] of [['[1e308,1e308]', [1e308, 1e308]], ['[1e308,-1e308]', [1e308, -1e308]], ['{x:1e308,y:-1e308}', { x: 1e308, y: -1e308 }]]) {
          const mPin = structuredClone(model);
          mPin.views.find(x => x.id === v.id).layout = Object.fromEntries(ids.map(id => [id, val]));
          assertFiniteGeo(layout(mPin, v.id), `${file}:${v.id}:layout=${label}`);
        }
      }
    }
  });
});

test('audit-100 layout quality: zero check() issues across all views of all 182 examples', () => {
  const examples = loadExamples();
  const failures = [];
  for (const { file, model } of examples) {
    for (const v of model.views || []) {
      const res = check(model, v.id);
      if (res && res.length) {
        failures.push(`${file}:${v.id}: ${res.map(r => r.message).join('; ')}`);
      }
    }
  }
  assert.deepEqual(failures, [], `check() issues found:\n${failures.join('\n')}`);
});

test('audit-100 16-node scaling stress: finite bounds across all 182 examples and zero overlaps on hardened layouts', () => {
  const hardened = new Set([
    'ed.freeform', 'ed.fishbone', 'sci.exploded', 'sci.axonometric', 'sci.math-plot',
    'strat.causal-loop', 'strat.quadrant', 'strat.wardley', 'strat.matrix-2x2', 'strat.vpc',
    'strat.story-map', 'strat.polar', 'strat.radar', 'data.event-modeling', 'infra.rack',
    'tech.packet', 'chart.scatter',
  ]);
  const hit = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
  const examples = loadExamples();
  const overlapFailures = [];

  withMutedWarn(() => {
    for (const { file, model } of examples) {
      const v = (model.views || [])[0];
      if (!v) continue;
      const m16 = structuredClone(model);
      const v16 = m16.views[0];
      const baseNodes = (m16.nodes || []).filter(n => (v16.nodeIds || []).includes(n.id));
      if (!baseNodes.length) continue;
      let k = 0;
      while ((v16.nodeIds || []).length < 16) {
        const src = baseNodes[k % baseNodes.length];
        const nid = `${src.id}_s${k++}`;
        const clone = structuredClone(src);
        clone.id = nid;
        clone.label = `${src.label || src.id} #${k}`;
        if (clone.props) {
          if (typeof clone.props.x === 'number') clone.props.x = (clone.props.x + k * 0.13) % 0.92 + 0.04;
          if (typeof clone.props.y === 'number') clone.props.y = (clone.props.y + k * 0.17) % 0.92 + 0.04;
          if (typeof clone.props.uStart === 'number') clone.props.uStart = (clone.props.uStart + k * 2) % 40 + 1;
          if (typeof clone.props.offset === 'number') clone.props.offset = clone.props.offset + k;
        }
        m16.nodes.push(clone);
        v16.nodeIds.push(nid);
      }
      const g16 = layout(m16, v16.id);
      assertFiniteGeo(g16, `${file}:16-node`);
      if (hardened.has(v16.diagram)) {
        const ns = (g16.nodes || []).filter(n => n && !n.holder && n.shape !== 'sec-boundary' && n.w > 0 && n.h > 0);
        let pairs = 0;
        for (let i = 0; i < ns.length; i++) {
          for (let j = i + 1; j < ns.length; j++) {
            if (ns[i].owner === ns[j].id || ns[j].owner === ns[i].id) continue;
            if (hit(ns[i], ns[j])) pairs++;
          }
        }
        if (pairs > 0) overlapFailures.push(`${file} (${v16.diagram}): ${pairs} overlapping pairs`);
      }
    }
  });
  assert.deepEqual(overlapFailures, [], `Overlaps on hardened layouts:\n${overlapFailures.join('\n')}`);
});

test('audit-100 L3 regression: proc.idef0 distributes multi-edge ICOM ports without converging or failing check()', () => {
  const model = {
    schemaVersion: 2,
    title: 'IDEF0 multi-port separation',
    root: 'v',
    nodes: [
      { id: 'fn', type: 'idef0.Function', label: 'Process Order', props: { nodeNumber: 'A0' } },
      { id: 'i1', type: 'idef0.Input', label: 'Raw Cart' },
      { id: 'i2', type: 'idef0.Input', label: 'Coupon' },
      { id: 'i3', type: 'idef0.Input', label: 'Loyalty ID' },
      { id: 'c1', type: 'idef0.Control', label: 'Tax Policy' },
      { id: 'c2', type: 'idef0.Control', label: 'SLA Rules' },
      { id: 'm1', type: 'idef0.Mechanism', label: 'Billing API' },
      { id: 'm2', type: 'idef0.Mechanism', label: 'Ledger DB' },
      { id: 'o1', type: 'idef0.Output', label: 'Receipt' },
    ],
    edges: [
      { id: 'e1', type: 'idef0.InputArrow', from: 'i1', to: 'fn', label: 'cart' },
      { id: 'e2', type: 'idef0.InputArrow', from: 'i2', to: 'fn', label: 'promo' },
      { id: 'e3', type: 'idef0.InputArrow', from: 'i3', to: 'fn', label: 'member' },
      { id: 'e4', type: 'idef0.ControlArrow', from: 'c1', to: 'fn', label: 'vat' },
      { id: 'e5', type: 'idef0.ControlArrow', from: 'c2', to: 'fn', label: 'sla' },
      { id: 'e6', type: 'idef0.MechanismArrow', from: 'm1', to: 'fn', label: 'rpc' },
      { id: 'e7', type: 'idef0.MechanismArrow', from: 'm2', to: 'fn', label: 'sql' },
      { id: 'e8', type: 'idef0.OutputArrow', from: 'fn', to: 'o1', label: 'doc' },
    ],
    views: [{ id: 'v', title: 'IDEF0', diagram: 'proc.idef0', nodeIds: ['fn', 'i1', 'i2', 'i3', 'c1', 'c2', 'm1', 'm2', 'o1'] }],
  };
  const g = layout(model, 'v');
  const inYs = new Set(g.edges.filter(e => e.ts === 'L').map(e => e.p2[1]));
  const ctrlXs = new Set(g.edges.filter(e => e.ts === 'T').map(e => e.p2[0]));
  const mechXs = new Set(g.edges.filter(e => e.ts === 'B').map(e => e.p2[0]));
  assert.equal(inYs.size, 3, '3 Input arrows must land at 3 distinct Y ports');
  assert.equal(ctrlXs.size, 2, '2 Control arrows must land at 2 distinct X ports');
  assert.equal(mechXs.size, 2, '2 Mechanism arrows must land at 2 distinct X ports');
  assert.deepEqual(check(model, 'v'), [], 'proc.idef0 multi-port view must have 0 check() issues');
});
