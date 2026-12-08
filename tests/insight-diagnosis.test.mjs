import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  paths,
  reach,
  describe,
  otlpSpans,
  critical,
  whatIf,
  sequenceFromTrace,
  cardMatcher,
  msText,
  diagnose,
  splitView,
  diagnosisOverlayProvider,
} from '../src/map/insight.js';
import { apply } from '../src/core/apply.js';
import { migrate } from '../src/core/model.js';
import { validate } from '../src/map/validate.js';

const supportsV3 = (() => {
  try { migrate({ schemaVersion: 3, nodes: [], views: [] }); return true; } catch { return false; }
})();

test('insight.js preserves all existing exports and has zero color literals or render.js imports', () => {
  for (const fn of [paths, reach, describe, otlpSpans, critical, whatIf, sequenceFromTrace, cardMatcher, msText, diagnose, splitView, diagnosisOverlayProvider]) {
    assert.equal(typeof fn, 'function');
  }
  const src = readFileSync(new URL('../src/map/insight.js', import.meta.url), 'utf8');
  const found = src.match(/#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g) || [];
  assert.deepEqual(found, [], `Unexpected color literals in insight.js: ${found.join(', ')}`);
  assert.doesNotMatch(src, /from\s+['"][^'"]*render\.js['"]/, 'insight.js must not import render.js');
});

test('diagnose() detects SPOFs (Tarjan articulation points & bridges) accurately', () => {
  const star = {
    nodes: [
      { id: 'c1', label: 'Client 1', kind: 'frontend' },
      { id: 'c2', label: 'Client 2', kind: 'frontend' },
      { id: 'c3', label: 'Client 3', kind: 'frontend' },
      { id: 'gw', label: 'API Gateway', kind: 'backend' },
      { id: 'db', label: 'Main DB', kind: 'database' },
    ],
    edges: [
      { id: 'e1', from: 'c1', to: 'gw' },
      { id: 'e2', from: 'c2', to: 'gw' },
      { id: 'e3', from: 'c3', to: 'gw' },
      { id: 'e4', from: 'gw', to: 'db' },
    ],
    views: [{ id: 'v', title: 'Star', nodeIds: ['c1', 'c2', 'c3', 'gw', 'db'] }],
  };
  const before = structuredClone(star);
  const d = diagnose(star, 'v');
  assert.deepEqual(star, before, 'input model is not mutated');
  assert.equal(d.viewId, 'v');
  assert.deepEqual(d.spofs, [{ id: 'gw', label: 'API Gateway', severity: 'high', bridgesCount: 4 }]);

  // Triangle + tail bridge -> medium severity SPOF on the bridge-head only
  const tail = {
    nodes: ['a', 'b', 'c', 'd'].map(id => ({ id, label: id.toUpperCase() })),
    edges: [
      { id: 'ab', from: 'a', to: 'b' },
      { id: 'bc', from: 'b', to: 'c' },
      { id: 'ca', from: 'c', to: 'a' },
      { id: 'cd', from: 'c', to: 'd' },
    ],
    views: [{ id: 'v', nodeIds: ['a', 'b', 'c', 'd'] }],
  };
  const dTail = diagnose(tail, 'v');
  assert.deepEqual(dTail.spofs, [{ id: 'c', label: 'C', severity: 'medium', bridgesCount: 1 }]);

  // Bowtie (two triangles sharing hub, 0 bridge edges) -> hub still detected as articulation point
  const bowtie = {
    nodes: ['hub', 'a', 'b', 'c', 'd'].map(id => ({ id })),
    edges: [
      { from: 'hub', to: 'a' }, { from: 'a', to: 'b' }, { from: 'b', to: 'hub' },
      { from: 'hub', to: 'c' }, { from: 'c', to: 'd' }, { from: 'd', to: 'hub' },
    ],
    views: [{ id: 'v', nodeIds: ['hub', 'a', 'b', 'c', 'd'] }],
  };
  const dBow = diagnose(bowtie, 'v');
  assert.deepEqual(dBow.spofs.map(s => s.id), ['hub']);
  assert.equal(dBow.spofs[0].bridgesCount, 0);
  assert.equal(dBow.spofs[0].severity, 'high');

  // 2-connected cycle -> zero SPOFs
  const ring = {
    nodes: ['a', 'b', 'c', 'd'].map(id => ({ id })),
    edges: [
      { from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }, { from: 'd', to: 'a' },
    ],
    views: [{ id: 'v', nodeIds: ['a', 'b', 'c', 'd'] }],
  };
  assert.deepEqual(diagnose(ring, 'v').spofs, []);
});

test('diagnose() detects circular dependencies (Tarjan SCCs), hotspots, and blast radius', () => {
  const m = {
    nodes: [
      { id: 'web', label: 'Web|App', kind: 'frontend' },
      { id: 'api', label: 'Core API', kind: 'backend' },
      { id: 'orders', label: 'Orders', kind: 'backend' },
      { id: 'billing', label: 'Billing', kind: 'backend' },
      { id: 'auth', label: 'Auth', kind: 'security' },
      { id: 'db', label: 'Postgres', kind: 'database' },
      { id: 'worker', label: 'Worker', kind: 'backend' },
    ],
    edges: [
      { id: 'e1', from: 'web', to: 'api' },
      { id: 'e2', from: 'api', to: 'orders' },
      { id: 'e3', from: 'orders', to: 'billing' },
      { id: 'e4', from: 'billing', to: 'api' }, // 3-node SCC: api, orders, billing
      { id: 'e5', from: 'api', to: 'auth' },
      { id: 'e6', from: 'api', to: 'db' },
      { id: 'e7', from: 'orders', to: 'db' },
      { id: 'e8', from: 'billing', to: 'db' },
      { id: 'e9', from: 'worker', to: 'db' },
      { id: 'e10', from: 'web', to: 'db' }, // direct frontend -> db security smell
    ],
    views: [{ id: 'arch', title: 'Core | Architecture', nodeIds: ['web', 'api', 'orders', 'billing', 'auth', 'db', 'worker'] }],
  };

  const d = diagnose(m); // defaults to root/first view 'arch'
  assert.equal(d.viewId, 'arch');
  assert.equal(d.cycles.length, 1);
  assert.deepEqual(d.cycles[0], {
    ids: ['api', 'billing', 'orders'],
    labels: ['Core API', 'Billing', 'Orders'],
  });

  // Hotspots: db has fanIn 5, fanOut 0, degree 5; api has fanIn 2, fanOut 3, degree 5
  assert.ok(d.hotspots.length >= 2);
  assert.equal(d.hotspots[0].degree, 5);
  assert.deepEqual(d.hotspots.find(h => h.id === 'db'), { id: 'db', label: 'Postgres', fanIn: 5, fanOut: 0, degree: 5 });
  assert.deepEqual(d.hotspots.find(h => h.id === 'api'), { id: 'api', label: 'Core API', fanIn: 2, fanOut: 3, degree: 5 });

  // Blast radius (backward default): if db fails, 5 direct dependents + 0 extra = 5/6 = 83%
  assert.deepEqual(d.blastRadius.db, { direct: 5, transitive: 5, pct: 83 });
  // auth is called by api, which is called by web, orders, billing -> direct: 1 (api), transitive: 4 (api, web, orders, billing)
  assert.deepEqual(d.blastRadius.auth, { direct: 1, transitive: 4, pct: 67 });
  // web has no callers -> 0
  assert.deepEqual(d.blastRadius.web, { direct: 0, transitive: 0, pct: 0 });

  // Forward blast radius option
  const fwd = diagnose(m, 'arch', { blastDirection: 'forward' });
  assert.equal(fwd.blastRadius.web.direct, 2); // api, db
  assert.equal(fwd.blastRadius.web.transitive, 5); // api, db, orders, billing, auth

  // Findings, score, pillars, overlay, markdown
  assert.ok(d.score >= 0 && d.score < 85, `flawed architecture score ${d.score} should reflect penalties`);
  for (const k of ['reliability', 'coupling', 'security', 'clarity']) {
    assert.ok(Number.isInteger(d.pillars[k]) && d.pillars[k] >= 0 && d.pillars[k] <= 100);
  }
  assert.ok(d.findings.some(f => f.rule === 'circular-dependency'));
  assert.ok(d.findings.some(f => f.rule === 'direct-db-access' && f.ids.includes('web') && f.ids.includes('db')));
  assert.equal(d.overlay.layer, 'diagnosis');
  assert.equal(d.overlay.highlights.api.tone, 'rose');
  assert.equal(d.overlay.highlights.api.badge, 'CYCLE');
  assert.match(d.markdown, /\| Pillar \| Score \|/);
  assert.match(d.markdown, /Core \\\| Architecture/); // pipe escaped
  assert.match(d.markdown, /Well-Architected Score/);

  // Provider output matches render.js layer shape (positional and render.js context object)
  const layer = diagnosisOverlayProvider(m, 'arch');
  assert.equal(layer.layer, 'diagnosis');
  assert.equal(layer.dim, false);
  assert.equal(layer.nodes.api.tone, 'rose');
  assert.equal(layer.nodes.api.pulse, true);
  assert.equal(layer.edges.e2.dash, true);
  assert.equal(layer.edges.e3.dash, true);
  assert.equal(layer.edges.e4.dash, true);
  assert.equal(layer.edges.e1, undefined);

  const ctxLayer = diagnosisOverlayProvider({ model: m, view: 'arch', geo: {}, ctx: {} });
  assert.deepEqual(ctxLayer, layer, 'render.js context object call matches positional call');
  const ctxOptLayer = diagnosisOverlayProvider({ model: m, view: 'arch', geo: {}, ctx: {}, options: { blastDirection: 'forward' } });
  assert.equal(ctxOptLayer.viewId, 'arch');
  assert.ok(ctxOptLayer.nodes.web, 'options from render.js context object are respected');
});

test('diagnose() scores a clean redundant architecture higher and handles empty/large/v2/v3 graphs', () => {
  // Clean 2-connected redundant architecture with auth boundary
  const healthy = {
    schemaVersion: 2,
    nodes: [
      { id: 'c1', label: 'Web', kind: 'frontend' },
      { id: 'c2', label: 'Mobile', kind: 'frontend' },
      { id: 'auth', label: 'Auth Gateway', kind: 'security' },
      { id: 'gw1', label: 'API A', kind: 'backend' },
      { id: 'gw2', label: 'API B', kind: 'backend' },
      { id: 'db1', label: 'Primary DB', kind: 'database' },
      { id: 'db2', label: 'Replica DB', kind: 'database' },
    ],
    edges: [
      { id: 'e1', from: 'c1', to: 'auth' },
      { id: 'e2', from: 'c2', to: 'auth' },
      { id: 'e3', from: 'c1', to: 'gw1' },
      { id: 'e4', from: 'c2', to: 'gw2' },
      { id: 'e5', from: 'auth', to: 'gw1' },
      { id: 'e6', from: 'auth', to: 'gw2' },
      { id: 'e7', from: 'gw1', to: 'db1' },
      { id: 'e8', from: 'gw1', to: 'db2' },
      { id: 'e9', from: 'gw2', to: 'db1' },
      { id: 'e10', from: 'gw2', to: 'db2' },
    ],
    views: [{ id: 'v', title: 'Healthy', nodeIds: ['c1', 'c2', 'auth', 'gw1', 'gw2', 'db1', 'db2'] }],
  };
  const dHealthy = diagnose(healthy, 'v');
  assert.deepEqual(dHealthy.spofs, []);
  assert.deepEqual(dHealthy.cycles, []);
  assert.ok(dHealthy.score >= 90, `expected >= 90, got ${dHealthy.score}`);

  // Empty model & unknown view
  const dEmpty = diagnose({ nodes: [], views: [] });
  assert.equal(dEmpty.viewId, null);
  assert.equal(dEmpty.score, 100);
  assert.throws(() => diagnose(healthy, 'missing'), /no view/);

  // Deep chain (1,500 nodes) -> iterative Tarjan never overflows stack
  const k = 1500, ids = Array.from({ length: k }, (_, i) => `n${i}`);
  const deep = {
    schemaVersion: 2,
    nodes: ids.map(id => ({ id })),
    edges: ids.slice(1).map((id, i) => ({ id: `e${i}`, from: ids[i], to: id })),
    views: [{ id: 'deep', nodeIds: ids }],
  };
  const dDeep = diagnose(deep, 'deep');
  assert.equal(dDeep.spofs.length, k - 2);
  assert.equal(dDeep.cycles.length, 0);

  if (supportsV3) {
    const v3 = { ...healthy, schemaVersion: 3 };
    assert.deepEqual(diagnose(v3, 'v').score, dHealthy.score);
  }
});

test('splitView() deterministically clusters large views via apply() without mutating input', () => {
  // 42 nodes across 3 cohesive clusters + containers + pins + explicit inline edges
  const nodes = [];
  const edges = [];
  const c1 = [], c2 = [], c3 = [];
  for (let i = 0; i < 14; i++) {
    const id = `svcA_${i}`; c1.push(id); nodes.push({ id, label: `A ${i}`, kind: 'backend' });
  }
  for (let i = 0; i < 14; i++) {
    const id = `svcB_${i}`; c2.push(id); nodes.push({ id, label: `B ${i}`, kind: 'database' });
  }
  for (let i = 0; i < 14; i++) {
    const id = `svcC_${i}`; c3.push(id); nodes.push({ id, label: `C ${i}`, kind: 'queue' });
  }
  for (let i = 0; i < 13; i++) {
    edges.push({ id: `ea_${i}`, from: c1[i], to: c1[i + 1] });
    edges.push({ id: `eb_${i}`, from: c2[i], to: c2[i + 1] });
    edges.push({ id: `ec_${i}`, from: c3[i], to: c3[i + 1] });
  }
  // Cross-cluster links
  edges.push({ id: 'x1', from: 'svcA_0', to: 'svcB_0' });
  edges.push({ id: 'x2', from: 'svcA_1', to: 'svcB_1' });
  edges.push({ id: 'x3', from: 'svcB_0', to: 'svcC_0' });

  const model = {
    schemaVersion: 2,
    nodes,
    edges,
    views: [{
      id: 'big',
      title: 'Monolith Map',
      nodeIds: [...c1, ...c2, ...c3],
      containers: [
        { id: 'box-a', label: 'Domain A', nodeIds: c1, tone: 'cyan' },
        { id: 'box-b', label: 'Domain B', nodeIds: c2, tone: 'violet' },
      ],
      layout: { svcA_0: [0, 0], svcB_0: [1, 2] },
    }],
  };

  const snap = structuredClone(model);
  const res = splitView(model, 'big', { maxNodes: 15 });
  assert.deepEqual(model, snap, 'splitView() never mutates input model');
  assert.ok(Array.isArray(res.commands) && res.commands.length > 0);
  assert.deepEqual(res.model, apply(model, res.commands), 'result.model matches apply(model, commands)');
  assert.deepEqual(validate(res.model), [], 'split model validates with zero errors or warnings');

  assert.ok(res.views.length >= 3, `expected >= 3 cohesive views, got ${res.views.length}`);
  for (const v of res.views) {
    assert.ok(v.nodeIds.length >= 1 && v.nodeIds.length <= 15, `cluster ${v.id} size ${v.nodeIds.length} <= 15`);
    assert.equal(v.parent, res.indexViewId);
  }
  const seen = res.views.flatMap(v => v.nodeIds);
  assert.equal(seen.length, 42);
  assert.equal(new Set(seen).size, 42);

  // Containers & pins preserved on their respective child views
  const viewA = res.views.find(v => v.nodeIds.includes('svcA_0'));
  assert.deepEqual(viewA.nodeIds, c1);
  assert.equal(viewA.containers[0].id, 'box-a');
  assert.deepEqual(viewA.layout, { svcA_0: [0, 0] });

  // L0 overview index view has opensView links to every child view and aggregated cross-cluster edges
  const idxView = res.model.views.find(v => v.id === res.indexViewId);
  assert.ok(idxView);
  assert.equal(idxView.nodeIds.length, res.views.length);
  const opensTargets = idxView.nodeIds.map(id => res.model.nodes.find(n => n.id === id)?.opensView);
  assert.deepEqual(new Set(opensTargets), new Set(res.views.map(v => v.id)));
  assert.ok(idxView.edges.length >= 2, 'cross-cluster edges summarized on overview');

  // Determinism check
  const res2 = splitView(model, 'big', { maxNodes: 15 });
  assert.deepEqual(res.views, res2.views);
  assert.equal(res.indexViewId, res2.indexViewId);
  assert.deepEqual(res.commands, res2.commands);
});

test('splitView() handles ungrouped dense communities, inline view.edges, small views, and schemaVersion 3', () => {
  // Two cliques of 6 connected by 1 bridge -> maxNodes = 6 should keep each clique together
  const ids = Array.from({ length: 12 }, (_, i) => `n${i}`);
  const edges = [];
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) edges.push({ id: `eA_${i}_${j}`, from: ids[i], to: ids[j] });
  for (let i = 6; i < 12; i++) for (let j = i + 1; j < 12; j++) edges.push({ id: `eB_${i}_${j}`, from: ids[i], to: ids[j] });
  edges.push({ id: 'bridge', from: 'n0', to: 'n6' });

  const m = {
    schemaVersion: 2,
    nodes: ids.map(id => ({ id, label: id })),
    edges: [],
    views: [{ id: 'dense', title: 'Dense', nodeIds: ids, edges }],
  };
  const r = splitView(m, 'dense', { maxNodes: 6 });
  assert.equal(r.views.length, 2);
  assert.deepEqual(r.views[0].nodeIds, ids.slice(0, 6));
  assert.deepEqual(r.views[1].nodeIds, ids.slice(6, 12));
  assert.deepEqual(validate(r.model), [], 'inline view.edges split validates cleanly without duplicate line ids');

  // Small view <= maxNodes returns unsplit
  const small = splitView({ nodes: [{ id: 'a' }, { id: 'b' }], views: [{ id: 's', nodeIds: ['a', 'b'] }] }, 's', { maxNodes: 20 });
  assert.equal(small.commands.length, 0);
  assert.equal(small.indexViewId, 's');
  assert.equal(small.views.length, 1);

  assert.throws(() => splitView(m, 'nope'), /no view/);

  if (supportsV3) {
    const v3 = { ...m, schemaVersion: 3 };
    const r3 = splitView(v3, 'dense', { maxNodes: 6 });
    assert.equal(r3.views.length, 2);
    assert.equal(r3.model.schemaVersion, 3);
  }
});
