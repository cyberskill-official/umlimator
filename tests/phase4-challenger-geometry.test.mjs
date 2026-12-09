// Gate 2 Challenger regression tests for Phase 4 geometry, layout spacing, and pack parity.
// Uses inline fixtures ONLY (never reads examples/ showcase files).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { diagramOf } from '../src/core/registry.js';
import { check, layout } from '../src/map/api.js';
import { mapContext } from '../src/map/context.js';
import '../src/map/typed.js';
import '../src/typed/layout.js';
import '../src/typed/draw.js';
import '../src/typed/edit.js';
import '../src/packs/sysml2.js';
import '../src/packs/sec.js';
import '../src/packs/hw.js';
import '../src/packs/sci.js';
import '../src/packs/strategy.js';
import '../src/packs/cs.js';
import '../src/packs/ai.js';
import '../src/packs/fin.js';
import '../src/packs/cloudext.js';
import '../src/packs/devops.js';
import '../src/packs/proc.js';
import '../src/packs/charts.js';
import '../src/packs/charts2.js';
import '../src/packs/ux.js';
import '../src/packs/org.js';
import '../src/packs/data.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

function overlapMessages(model, viewId = 'v1') {
  return check(model, viewId).filter(x => x.message.includes('overlap')).map(x => x.message);
}

test('sysml2.sequence: long participant labels expand lifeline spacing without header overlap', () => {
  const m = {
    schemaVersion: 2,
    root: 'v1',
    nodes: [
      { id: 'p1', type: 'sysml2.PartLifeline', label: 'Enterprise Distributed Order Management Service Alpha' },
      { id: 'p2', type: 'sysml2.PartLifeline', label: 'Enterprise Distributed Payment Clearing Gateway Beta' },
      { id: 'p3', type: 'sysml2.ActorLifeline', label: 'Enterprise Compliance Auditor Console Operator Gamma' },
    ],
    edges: [
      { id: 'm1', type: 'sysml2.Message', from: 'p1', to: 'p2', label: 'authorize' },
      { id: 'm2', type: 'sysml2.Message', from: 'p2', to: 'p3', label: 'audit' },
    ],
    views: [{ id: 'v1', title: 'Long Sequence', diagram: 'sysml2.sequence', nodeIds: ['p1', 'p2', 'p3'] }],
  };
  assert.deepEqual(overlapMessages(m), [], 'sysml2.sequence lifelines must not overlap');
});

test('sec.auth-flow: long participant labels expand column spacing without card overlap', () => {
  const m = {
    schemaVersion: 2,
    root: 'v1',
    nodes: [
      { id: 'ua', type: 'sec.UserAgent', label: 'Enterprise Corporate Managed Browser Session Agent' },
      { id: 'app', type: 'sec.ClientApp', label: 'Enterprise Confidential OAuth2 Relying Party Client' },
      { id: 'idp', type: 'sec.AuthServer', label: 'Enterprise Federated OIDC Identity Provider Server' },
      { id: 'api', type: 'sec.ResourceAPI', label: 'Enterprise Protected Financial Ledger Resource API' },
    ],
    edges: [
      { id: 'e1', type: 'sec.AuthMessage', from: 'ua', to: 'app', label: 'open' },
      { id: 'e2', type: 'sec.Redirect', from: 'app', to: 'idp', label: 'authorize' },
      { id: 'e3', type: 'sec.TokenExchange', from: 'app', to: 'idp', label: 'token', props: { tls: true } },
      { id: 'e4', type: 'sec.AuthMessage', from: 'app', to: 'api', label: 'bearer' },
    ],
    views: [{ id: 'v1', title: 'Long Auth Flow', diagram: 'sec.auth-flow', nodeIds: ['ua', 'app', 'idp', 'api'] }],
  };
  assert.deepEqual(overlapMessages(m), [], 'sec.auth-flow participants must not overlap');
});

test('ind.ladder: long contact/coil labels expand rung pitch without overlap', () => {
  const m = {
    schemaVersion: 2,
    root: 'v1',
    nodes: [
      { id: 'c1', type: 'ind.NOContact', label: 'Primary Safety Interlock Permissive Switch I0.0', props: { rung: 0, address: 'I0.0' } },
      { id: 'c2', type: 'ind.NCContact', label: 'Emergency Thermal Overload Trip Relay Contact I0.1', props: { rung: 0, address: 'I0.1' } },
      { id: 'c3', type: 'ind.Coil', label: 'Main Coolant Pump Contactor Output Coil Q0.0', props: { rung: 0, address: 'Q0.0' } },
    ],
    edges: [
      { id: 'w1', type: 'ind.RungWire', from: 'c1', to: 'c2' },
      { id: 'w2', type: 'ind.RungWire', from: 'c2', to: 'c3' },
    ],
    views: [{ id: 'v1', title: 'Long Ladder', diagram: 'ind.ladder', nodeIds: ['c1', 'c2', 'c3'] }],
  };
  assert.deepEqual(overlapMessages(m), [], 'ind.ladder rung elements must not overlap');
});

test('sci.network-graph: 6-node and 15-node default-cluster graphs do not overlap', () => {
  for (const count of [6, 15]) {
    const nodes = Array.from({ length: count }, (_, i) => ({
      id: `n${i}`,
      type: 'sci.NetNode',
      label: `N${i}`,
    }));
    const edges = Array.from({ length: count - 1 }, (_, i) => ({
      id: `e${i}`,
      type: 'sci.WeightedEdge',
      from: `n${i}`,
      to: `n${i + 1}`,
    }));
    const m = {
      schemaVersion: 2,
      root: 'v1',
      nodes,
      edges,
      views: [{ id: 'v1', title: `Net ${count}`, diagram: 'sci.network-graph', nodeIds: nodes.map(n => n.id) }],
    };
    assert.deepEqual(overlapMessages(m), [], `sci.network-graph (${count} nodes) must not overlap`);
  }
});

test('math.markov: 15-state Markov chain scales ring radius so state circles do not overlap', () => {
  const nodes = Array.from({ length: 15 }, (_, i) => ({
    id: `s${i}`,
    type: 'math.MarkovState',
    label: `S${i}`,
  }));
  const edges = Array.from({ length: 14 }, (_, i) => ({
    id: `t${i}`,
    type: 'math.Transition',
    from: `s${i}`,
    to: `s${i + 1}`,
    props: { prob: 0.5 },
  }));
  const m = {
    schemaVersion: 2,
    root: 'v1',
    nodes,
    edges,
    views: [{ id: 'v1', title: 'Markov 15', diagram: 'math.markov', nodeIds: nodes.map(n => n.id) }],
  };
  assert.deepEqual(overlapMessages(m), [], 'math.markov 15 states must not overlap');
});

test('strat.five-forces: extra force cards (>5 nodes) tile cleanly without overlap', () => {
  const nodes = [
    { id: 'r', type: 'strat.Rivalry', label: 'Industry Rivalry', props: { force: 'rivalry', intensity: 4 } },
    { id: 'f1', type: 'strat.Force', label: 'New Entrants', props: { force: 'entrants', intensity: 3 } },
    { id: 'f2', type: 'strat.Force', label: 'Buyer Power', props: { force: 'buyers', intensity: 4 } },
    { id: 'f3', type: 'strat.Force', label: 'Supplier Power', props: { force: 'suppliers', intensity: 2 } },
    { id: 'f4', type: 'strat.Force', label: 'Substitutes', props: { force: 'substitutes', intensity: 3 } },
    ...Array.from({ length: 6 }, (_, i) => ({
      id: `x${i}`,
      type: 'strat.Force',
      label: `Secondary Pressure Factor ${i}`,
      props: { intensity: 2 },
    })),
  ];
  const m = {
    schemaVersion: 2,
    root: 'v1',
    nodes,
    edges: [],
    views: [{ id: 'v1', title: 'Extended Five Forces', diagram: 'strat.five-forces', nodeIds: nodes.map(n => n.id) }],
  };
  assert.deepEqual(overlapMessages(m), [], 'strat.five-forces overflow nodes must not overlap');
});

test('cs.kmap: 16-cell auto-grid (omitting row/col props) infers 4x4 grid without overlapping cells', () => {
  const nodes = Array.from({ length: 16 }, (_, i) => ({
    id: `c${i}`,
    type: 'cs.Cell',
    label: i % 3 === 0 ? '1' : '0',
    props: { value: i % 3 === 0 ? '1' : '0' },
  }));
  const m = {
    schemaVersion: 2,
    root: 'v1',
    nodes,
    edges: [],
    views: [{ id: 'v1', title: '4-Var K-Map', diagram: 'cs.kmap', nodeIds: nodes.map(n => n.id) }],
  };
  const g = layout(m, 'v1');
  assert.equal(g.kmap.rows, 4, '16 cells infer 4 rows');
  assert.equal(g.kmap.cols, 4, '16 cells infer 4 cols');
  assert.deepEqual(overlapMessages(m), [], '16-cell auto-grid K-map must not overlap');
});

test('cross-pack overrides resolve via loadDiagramPack and zero-value charts render without NaN', () => {
  const script = `
    import assert from 'node:assert/strict';
    const core = await import('@cyberskill/umlimator/core');
    for (const d of ['ed.concept-map', 'ed.argument-map', 'infra.floorplan', 'ai.eval-chart', 'chart.ridgeline', 'sys.stock-flow', 'rel.fault-tree', 'lean.vsm']) {
      await core.loadDiagramPack(d);
      assert.ok(core.diagramOf({ diagram: d }), 'missing ' + d);
    }
  `;
  execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: ROOT, stdio: 'pipe' });

  for (const id of ['ai.context-budget', 'ai.eval-chart', 'chart.donut', 'chart.boxplot', 'chart.pareto', 'chart.bullet', 'chart.candlestick', 'chart.marimekko']) {
    const T = diagramOf({ diagram: id });
    const elem = typeof T.elements[0] === 'string' ? T.elements[0] : T.elements[0].type;
    const m = {
      schemaVersion: 2,
      root: 'v1',
      nodes: [0, 1, 2].map(i => ({
        id: `z${i}`,
        type: elem,
        label: `Zero ${i}`,
        props: { value: 0, actual: 0, target: 0, tokens: 0, score: 0, open: 0, high: 0, low: 0, close: 0, min: 0, q1: 0, median: 0, q3: 0, max: 0 },
      })),
      edges: [],
      views: [{ id: 'v1', title: id, diagram: id, nodeIds: ['z0', 'z1', 'z2'] }],
    };
    const { markup } = mapContext(m).buildView('v1');
    assert.doesNotMatch(markup, /\b(NaN|Infinity|undefined)\b/, `${id} zero-value NaN/Infinity`);
  }
});
