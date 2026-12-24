import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import '../src/packs/strategy.js';
import '../src/packs/org.js';
import '../src/packs/tech.js';
import '../src/packs/sci.js';
import '../src/packs/sysml2.js';

import { diagramOf } from '../src/core/registry.js';
import { apply } from '../src/core/apply.js';
import { layout, check } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { diff } from '../src/map/diff.js';
import { describe as describeView } from '../src/map/insight.js';
import { mapContext } from '../src/map/context.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const EXPECTED_TYPES = [
  ['strat.wardley', 'strategy'],
  ['strat.quadrant', 'strategy'],
  ['strat.radar', 'strategy'],
  ['strat.polar', 'strategy'],
  ['strat.journey', 'strategy'],
  ['strat.story-map', 'strategy'],
  ['strat.causal-loop', 'strategy'],
  ['strat.venn', 'strategy'],
  ['strat.pyramid', 'strategy'],
  ['strat.funnel', 'strategy'],
  ['strat.loop-venn-pyramid', 'strategy'],
  ['org.chart', 'org'],
  ['org.tree', 'org'],
  ['org.nested', 'org'],
  ['tech.git-graph', 'tech'],
  ['tech.dependency', 'tech'],
  ['tech.packet', 'tech'],
  ['tech.wavedrom', 'tech'],
  ['tech.wireviz', 'tech'],
  ['sci.sbgn', 'sci'],
  ['sci.axonometric', 'sci'],
  ['sci.exploded', 'sci'],
  ['ed.timeline', 'sysml2'],
  ['ed.fishbone', 'sysml2'],
  ['ed.freeform', 'sysml2'],
  ['sysml.v2', 'sysml2'],
];

const PACK_FILES = [
  'src/packs/strategy.js',
  'src/packs/org.js',
  'src/packs/tech.js',
  'src/packs/sci.js',
  'src/packs/sysml2.js',
  'tests/packs-2.test.mjs',
];

function colorLiteralRegex() {
  return new RegExp('#[0-9a-fA-F]{3,8}\\b(?![\\w-])|\\brgba?\\(|\\bhsla?\\(', 'g');
}

function model(vid, diagram, nodes, edges = [], extraView = {}) {
  return {
    schemaVersion: 2,
    id: `m-${diagram}`,
    name: `Test ${diagram}`,
    nodes,
    edges,
    views: [{
      id: vid,
      diagram,
      nodeIds: nodes.map(n => n.id),
      edgeIds: edges.map(e => e.id),
      ...extraView,
    }],
  };
}

const CASES = [
  {
    id: 'strat.wardley',
    pack: 'strategy',
    valid: () => model('v1', 'strat.wardley', [
      { id: 'u1', type: 'strat.UserNeed', label: 'Developer', props: { evolution: 0.55, visibility: 0.92 } },
      { id: 'c1', type: 'strat.Component', label: 'API Gateway', props: { evolution: 0.68, visibility: 0.65, inertia: true } },
      { id: 'c2', type: 'strat.Component', label: 'Compute', props: { evolution: 0.88, visibility: 0.25 } },
    ], [
      { id: 'e1', type: 'strat.Dependency', from: 'u1', to: 'c1' },
      { id: 'e2', type: 'strat.Dependency', from: 'c1', to: 'c2' },
    ]),
    invalid: (m) => { m.nodes[1].props.evolution = 1.4; },
    expectedRule: 'wardley-range',
    extraNode: { id: 'c3', type: 'strat.Component', label: 'Object Store', props: { evolution: 0.9, visibility: 0.2 } },
    pinId: 'c1',
  },
  {
    id: 'strat.quadrant',
    pack: 'strategy',
    valid: () => model('v1', 'strat.quadrant', [
      { id: 'i1', type: 'strat.Item', label: 'Platform Core', props: { x: 0.78, y: 0.82, size: 12 } },
      { id: 'i2', type: 'strat.Item', label: 'Legacy Batch', props: { x: 0.25, y: 0.30, size: 8 } },
    ], [
      { id: 'e1', type: 'strat.Move', from: 'i2', to: 'i1' },
    ], { props: { xLabel: 'Impact', yLabel: 'Urgency', quadrants: ['Monitor', 'Act Now', 'Defer', 'Plan'] } }),
    invalid: (m) => { m.nodes[0].props.x = -0.2; },
    expectedRule: 'quadrant-range',
    extraNode: { id: 'i3', type: 'strat.Item', label: 'AI Search', props: { x: 0.65, y: 0.72 } },
    pinId: 'i1',
  },
  {
    id: 'strat.radar',
    pack: 'strategy',
    valid: () => model('v1', 'strat.radar', [
      { id: 'a1', type: 'strat.Axis', label: 'Latency', props: { max: 100 } },
      { id: 'a2', type: 'strat.Axis', label: 'Security', props: { max: 100 } },
      { id: 'a3', type: 'strat.Axis', label: 'Reliability', props: { max: 100 } },
      { id: 's1', type: 'strat.Series', label: 'Current', props: { values: { a1: 72, a2: 88, a3: 80 } } },
      { id: 's2', type: 'strat.Series', label: 'Target', props: { values: { a1: 90, a2: 95, a3: 94 } } },
    ], [
      { id: 'e1', type: 'strat.Compare', from: 's1', to: 's2' },
    ]),
    invalid: (m) => { m.nodes[3].props.values.a1 = -5; },
    expectedRule: 'radar-values',
    extraNode: { id: 'a4', type: 'strat.Axis', label: 'Cost', props: { max: 100 } },
    pinId: 's1',
  },
  {
    id: 'strat.polar',
    pack: 'strategy',
    valid: () => model('v1', 'strat.polar', [
      { id: 'p1', type: 'strat.Spoke', label: 'North', props: { value: 85, max: 100 } },
      { id: 'p2', type: 'strat.Spoke', label: 'East', props: { value: 64, max: 100 } },
      { id: 'p3', type: 'strat.Spoke', label: 'South', props: { value: 92, max: 100 } },
      { id: 'p4', type: 'strat.Spoke', label: 'West', props: { value: 45, max: 100 } },
    ], [
      { id: 'e1', type: 'strat.Relation', from: 'p1', to: 'p3' },
    ]),
    invalid: (m) => { m.nodes[0].props.value = -10; },
    expectedRule: 'polar-value',
    extraNode: { id: 'p5', type: 'strat.Spoke', label: 'Center', props: { value: 70, max: 100 } },
    pinId: 'p1',
  },
  {
    id: 'strat.journey',
    pack: 'strategy',
    valid: () => model('v1', 'strat.journey', [
      { id: 'st1', type: 'strat.Stage', label: 'Discovery' },
      { id: 'st2', type: 'strat.Stage', label: 'Checkout' },
      { id: 'sp1', type: 'strat.Step', label: 'Landing Page', parent: 'st1', props: { score: 3, persona: 'Buyer' } },
      { id: 'sp2', type: 'strat.Step', label: 'Payment Form', parent: 'st2', props: { score: -2, painPoint: true } },
    ], [
      { id: 'e1', type: 'strat.Flow', from: 'sp1', to: 'sp2' },
    ]),
    invalid: (m) => { m.nodes[2].props.score = 9; },
    expectedRule: 'journey-score',
    extraNode: { id: 'sp3', type: 'strat.Step', label: 'Confirmation', parent: 'st2', props: { score: 4 } },
    pinId: 'sp1',
  },
  {
    id: 'strat.story-map',
    pack: 'strategy',
    valid: () => model('v1', 'strat.story-map', [
      { id: 'act1', type: 'strat.Activity', label: 'Onboard' },
      { id: 'tsk1', type: 'strat.Task', label: 'Sign Up', parent: 'act1' },
      { id: 'rel1', type: 'strat.Release', label: 'MVP', props: { order: 0 } },
      { id: 'sty1', type: 'strat.Story', label: 'Email Auth', parent: 'tsk1', props: { release: 'MVP', points: 3 } },
    ], [
      { id: 'e1', type: 'strat.Dependency', from: 'act1', to: 'sty1' },
    ]),
    invalid: (m) => { m.nodes[3].parent = 'missing-task'; },
    expectedRule: 'story-orphan',
    extraNode: { id: 'sty2', type: 'strat.Story', label: 'SSO Login', parent: 'tsk1', props: { release: 'MVP', points: 5 } },
    pinId: 'act1',
  },
  {
    id: 'strat.causal-loop',
    pack: 'strategy',
    valid: () => model('v1', 'strat.causal-loop', [
      { id: 'n1', type: 'strat.Variable', label: 'Traffic' },
      { id: 'n2', type: 'strat.Variable', label: 'Signups' },
      { id: 'n3', type: 'strat.Variable', label: 'Retention' },
    ], [
      { id: 'e1', type: 'strat.Reinforce', from: 'n1', to: 'n2', props: { polarity: '+' } },
      { id: 'e2', type: 'strat.Reinforce', from: 'n2', to: 'n3', props: { polarity: '+', delay: true } },
      { id: 'e3', type: 'strat.Balance', from: 'n3', to: 'n1', props: { polarity: '-' } },
    ]),
    invalid: (m) => {
      m.nodes = [{ id: 'n1', type: 'strat.Variable', label: 'Sole Variable' }];
      m.views[0].nodeIds = ['n1'];
      m.edges = [];
      m.views[0].edgeIds = [];
    },
    expectedRule: 'lvp-items',
    extraNode: { id: 'n4', type: 'strat.Variable', label: 'Referrals' },
    pinId: 'n1',
  },
  {
    id: 'strat.venn',
    pack: 'strategy',
    valid: () => model('v1', 'strat.venn', [
      { id: 's1', type: 'strat.Set', label: 'Engineering' },
      { id: 's2', type: 'strat.Set', label: 'Design' },
      { id: 's3', type: 'strat.Set', label: 'Product' },
    ], []),
    invalid: (m) => {
      m.nodes = [{ id: 's1', type: 'strat.Set', label: 'Sole Set' }];
      m.views[0].nodeIds = ['s1'];
    },
    expectedRule: 'lvp-items',
    extraNode: { id: 's4', type: 'strat.Set', label: 'Security' },
    pinId: 's1',
  },
  {
    id: 'strat.pyramid',
    pack: 'strategy',
    valid: () => model('v1', 'strat.pyramid', [
      { id: 'p1', type: 'strat.Tier', label: 'Vision', props: { level: 0, pct: 15 } },
      { id: 'p2', type: 'strat.Tier', label: 'Strategy', props: { level: 1, pct: 35 } },
      { id: 'p3', type: 'strat.Tier', label: 'Execution', props: { level: 2, pct: 50 } },
    ], []),
    invalid: (m) => {
      m.nodes = [{ id: 'p1', type: 'strat.Tier', label: 'Sole Tier', props: { level: 0 } }];
      m.views[0].nodeIds = ['p1'];
    },
    expectedRule: 'lvp-items',
    extraNode: { id: 'p4', type: 'strat.Tier', label: 'Foundation', props: { level: 3 } },
    pinId: 'p3',
  },
  {
    id: 'strat.funnel',
    pack: 'strategy',
    valid: () => model('v1', 'strat.funnel', [
      { id: 'f1', type: 'strat.Stage', label: 'Visits', props: { value: 1000 } },
      { id: 'f2', type: 'strat.Stage', label: 'Signups', props: { value: 400 } },
      { id: 'f3', type: 'strat.Stage', label: 'Paid', props: { value: 120 } },
    ], []),
    invalid: (m) => {
      m.nodes = [{ id: 'f1', type: 'strat.Stage', label: 'Sole Stage', props: { value: 100 } }];
      m.views[0].nodeIds = ['f1'];
    },
    expectedRule: 'lvp-items',
    extraNode: { id: 'f4', type: 'strat.Stage', label: 'Retained', props: { value: 90 } },
    pinId: 'f3',
  },
  {
    id: 'strat.loop-venn-pyramid',
    pack: 'strategy',
    valid: () => model('v1', 'strat.loop-venn-pyramid', [
      { id: 'n1', type: 'strat.Stage', label: 'Traffic' },
      { id: 'n2', type: 'strat.Stage', label: 'Signups' },
      { id: 'n3', type: 'strat.Stage', label: 'Retention' },
    ], [
      { id: 'e1', type: 'strat.Reinforce', from: 'n1', to: 'n2' },
      { id: 'e2', type: 'strat.Reinforce', from: 'n2', to: 'n3' },
      { id: 'e3', type: 'strat.Reinforce', from: 'n3', to: 'n1' },
    ], { props: { mode: 'loop' } }),
    invalid: (m) => {
      m.views[0].props.mode = 'pyramid';
      m.nodes = [{ id: 'n1', type: 'strat.Tier', label: 'Sole Tier', props: { level: 0 } }];
      m.views[0].nodeIds = ['n1'];
      m.edges = [];
      m.views[0].edgeIds = [];
    },
    expectedRule: 'lvp-items',
    extraNode: { id: 'n4', type: 'strat.Stage', label: 'Referrals' },
    pinId: 'n1',
  },
  {
    id: 'org.chart',
    pack: 'org',
    valid: () => model('v1', 'org.chart', [
      { id: 'ceo', type: 'org.Person', label: 'CEO', props: { title: 'Chief Executive' } },
      { id: 'vp', type: 'org.Role', label: 'VP Eng', props: { dept: 'Engineering' } },
      { id: 'eng', type: 'org.Unit', label: 'Platform Team' },
    ], [
      { id: 'e1', type: 'org.ReportsTo', from: 'vp', to: 'ceo' },
      { id: 'e2', type: 'org.DottedLine', from: 'eng', to: 'vp' },
    ]),
    invalid: (m) => {
      m.edges.push({ id: 'e3', type: 'org.ReportsTo', from: 'ceo', to: 'vp' });
      m.views[0].edgeIds.push('e3');
    },
    expectedRule: 'org-cycle',
    extraNode: { id: 'pm', type: 'org.Role', label: 'VP Product' },
    pinId: 'vp',
  },
  {
    id: 'org.tree',
    pack: 'org',
    valid: () => model('v1', 'org.tree', [
      { id: 'r1', type: 'org.Node', label: 'Root' },
      { id: 'c1', type: 'org.Node', label: 'Branch A', parent: 'r1' },
      { id: 'c2', type: 'org.Node', label: 'Branch B', parent: 'r1' },
    ], [
      { id: 'e1', type: 'org.Branch', from: 'r1', to: 'c1' },
      { id: 'e2', type: 'org.Branch', from: 'r1', to: 'c2' },
    ]),
    invalid: (m) => { m.nodes[0].parent = 'c2'; },
    expectedRule: 'tree-cycle',
    extraNode: { id: 'c3', type: 'org.Node', label: 'Leaf C', parent: 'c1' },
    pinId: 'c1',
  },
  {
    id: 'org.nested',
    pack: 'org',
    valid: () => model('v1', 'org.nested', [
      { id: 's1', type: 'org.Scope', label: 'Global Region' },
      { id: 's2', type: 'org.Scope', label: 'Cluster A', parent: 's1' },
      { id: 'm1', type: 'org.Member', label: 'Worker Pod', parent: 's2' },
      { id: 'm2', type: 'org.Member', label: 'Ingress Pod', parent: 's2' },
    ], [
      { id: 'e1', type: 'org.Link', from: 'm1', to: 'm2' },
    ]),
    invalid: (m) => { m.nodes[0].parent = 's2'; },
    expectedRule: 'nested-cycle',
    extraNode: { id: 'm3', type: 'org.Member', label: 'Replica Pod', parent: 's2' },
    pinId: 's1',
  },
  {
    id: 'tech.git-graph',
    pack: 'tech',
    valid: () => model('v1', 'tech.git-graph', [
      { id: 'g1', type: 'tech.Commit', label: 'init', props: { branch: 'main', sha: 'a1b2c3d', tag: 'v0.1' } },
      { id: 'g2', type: 'tech.Commit', label: 'feat api', props: { branch: 'feat', sha: 'd4e5f6a' } },
      { id: 'g3', type: 'tech.Commit', label: 'release', props: { branch: 'main', sha: '99aa00b', tag: 'v1.0' } },
    ], [
      { id: 'e1', type: 'tech.Parent', from: 'g1', to: 'g2' },
      { id: 'e2', type: 'tech.Parent', from: 'g1', to: 'g3' },
      { id: 'e3', type: 'tech.Merge', from: 'g2', to: 'g3' },
    ]),
    invalid: (m) => {
      m.edges.push({ id: 'e4', type: 'tech.Parent', from: 'g3', to: 'g1' });
      m.views[0].edgeIds.push('e4');
    },
    expectedRule: 'git-cycle',
    extraNode: { id: 'g4', type: 'tech.Commit', label: 'hotfix', props: { branch: 'main', sha: '112233c' } },
    pinId: 'g2',
  },
  {
    id: 'tech.dependency',
    pack: 'tech',
    valid: () => model('v1', 'tech.dependency', [
      { id: 'd1', type: 'tech.Package', label: 'app/web' },
      { id: 'd2', type: 'tech.Module', label: 'core/router' },
      { id: 'd3', type: 'tech.Module', label: 'core/http' },
    ], [
      { id: 'e1', type: 'tech.Imports', from: 'd1', to: 'd2' },
      { id: 'e2', type: 'tech.Imports', from: 'd2', to: 'd3' },
    ]),
    invalid: (m) => {
      m.edges.push({ id: 'e3', type: 'tech.Imports', from: 'd3', to: 'd1' });
      m.views[0].edgeIds.push('e3');
    },
    expectedRule: 'dep-cycle',
    extraNode: { id: 'd4', type: 'tech.Module', label: 'core/log' },
    pinId: 'd2',
  },
  {
    id: 'tech.packet',
    pack: 'tech',
    valid: () => model('v1', 'tech.packet', [
      { id: 'f1', type: 'tech.Field', label: 'Version', props: { bits: 4, offset: 0 } },
      { id: 'f2', type: 'tech.Field', label: 'IHL', props: { bits: 4, offset: 4 } },
      { id: 'f3', type: 'tech.Field', label: 'Length', props: { bits: 16, offset: 16 } },
    ], [
      { id: 'e1', type: 'tech.FieldRef', from: 'f2', to: 'f3' },
    ], { props: { bitsPerRow: 32 } }),
    invalid: (m) => { m.nodes[1].props.offset = 2; },
    expectedRule: 'packet-overlap',
    extraNode: { id: 'f4', type: 'tech.Field', label: 'TTL', props: { bits: 8, offset: 32 } },
    pinId: 'f3',
  },
  {
    id: 'tech.wavedrom',
    pack: 'tech',
    valid: () => model('v1', 'tech.wavedrom', [
      { id: 'w1', type: 'tech.Signal', label: 'clk', props: { wave: 'p...' } },
      { id: 'w2', type: 'tech.Signal', label: 'valid', props: { wave: '01.0' } },
      { id: 'w3', type: 'tech.Signal', label: 'data', props: { wave: 'x=.x', data: ['HDR'] } },
    ], [
      { id: 'e1', type: 'tech.Trigger', from: 'w1', to: 'w2', props: { fromTick: 1, toTick: 1 } },
    ]),
    invalid: (m) => { m.nodes[1].props.wave = '01?%'; },
    expectedRule: 'wavedrom-wave',
    extraNode: { id: 'w4', type: 'tech.Signal', label: 'ready', props: { wave: '1.01' } },
    pinId: 'w3',
  },
  {
    id: 'tech.wireviz',
    pack: 'tech',
    valid: () => model('v1', 'tech.wireviz', [
      { id: 'j1', type: 'tech.Connector', label: 'J1 USB', props: { pins: ['VBUS', 'D-', 'D+', 'GND'] } },
      { id: 'cb', type: 'tech.Cable', label: 'Shielded Harness', props: { gauge: '24AWG', pins: ['1', '2', '3', '4'] } },
      { id: 'j2', type: 'tech.Connector', label: 'J2 MCU', props: { pins: ['5V', 'DN', 'DP', 'GND'] } },
    ], [
      { id: 'e1', type: 'tech.Wire', from: 'j1', to: 'cb', props: { fromPin: 1, toPin: 1, color: 'red' } },
      { id: 'e2', type: 'tech.Wire', from: 'cb', to: 'j2', props: { fromPin: 1, toPin: 1, color: 'red' } },
    ]),
    invalid: (m) => { m.edges[0].props.fromPin = 9; },
    expectedRule: 'wireviz-pin',
    extraNode: { id: 'j3', type: 'tech.Connector', label: 'J3 Aux', props: { pins: ['TX', 'RX'] } },
    pinId: 'cb',
  },
  {
    id: 'sci.sbgn',
    pack: 'sci',
    valid: () => model('v1', 'sci.sbgn', [
      { id: 's1', type: 'sci.SimpleChemical', label: 'ATP' },
      { id: 'pr1', type: 'sci.Process', label: 'Phosphorylation' },
      { id: 'e1', type: 'sci.Macromolecule', label: 'Kinase' },
      { id: 's2', type: 'sci.SimpleChemical', label: 'ADP' },
    ], [
      { id: 'l1', type: 'sci.Consumption', from: 's1', to: 'pr1' },
      { id: 'l2', type: 'sci.Catalysis', from: 'e1', to: 'pr1' },
      { id: 'l3', type: 'sci.Production', from: 'pr1', to: 's2' },
    ]),
    invalid: (m) => { m.edges[1].to = 's2'; },
    expectedRule: 'sbgn-catalysis',
    extraNode: { id: 's3', type: 'sci.Phenotype', label: 'Signaling' },
    pinId: 'pr1',
  },
  {
    id: 'sci.axonometric',
    pack: 'sci',
    valid: () => model('v1', 'sci.axonometric', [
      { id: 'ax1', type: 'sci.Layer', label: 'Control Plane', props: { tier: 0 } },
      { id: 'ax2', type: 'sci.Block', label: 'Service Mesh', props: { tier: 1 } },
      { id: 'ax3', type: 'sci.Layer', label: 'Storage Tier', props: { tier: 2 } },
    ], [
      { id: 'e1', type: 'sci.VerticalLink', from: 'ax1', to: 'ax2' },
      { id: 'e2', type: 'sci.VerticalLink', from: 'ax2', to: 'ax3' },
    ]),
    invalid: (m) => { m.nodes[1].props.tier = Number.NaN; },
    expectedRule: 'axo-layer',
    extraNode: { id: 'ax4', type: 'sci.Block', label: 'Network Edge', props: { tier: 3 } },
    pinId: 'ax2',
  },
  {
    id: 'sci.exploded',
    pack: 'sci',
    valid: () => model('v1', 'sci.exploded', [
      { id: 'ex1', type: 'sci.Assembly', label: 'Housing', props: { offset: 0 } },
      { id: 'ex2', type: 'sci.Part', label: 'Gasket', props: { offset: 1 } },
      { id: 'ex3', type: 'sci.Part', label: 'Rotor', props: { offset: 2 } },
    ], [
      { id: 'e1', type: 'sci.ExplodeAxis', from: 'ex1', to: 'ex2' },
      { id: 'e2', type: 'sci.Fastener', from: 'ex2', to: 'ex3' },
    ]),
    invalid: (m) => { m.nodes[1].props.offset = 'bad'; },
    expectedRule: 'exploded-offset',
    extraNode: { id: 'ex4', type: 'sci.Part', label: 'Endcap', props: { offset: 3 } },
    pinId: 'ex2',
  },
  {
    id: 'ed.timeline',
    pack: 'sysml2',
    valid: () => model('v1', 'ed.timeline', [
      { id: 't1', type: 'ed.Era', label: 'Alpha', props: { date: '2025-01-15' } },
      { id: 't2', type: 'ed.Milestone', label: 'Beta Launch', props: { date: '2025-06-01' } },
      { id: 't3', type: 'ed.Milestone', label: 'GA Release', props: { date: '2025-11-20' } },
    ], [
      { id: 'e1', type: 'ed.Follows', from: 't1', to: 't2' },
      { id: 'e2', type: 'ed.Follows', from: 't2', to: 't3' },
    ]),
    invalid: (m) => { m.nodes[1].props.date = 'not-a-date'; },
    expectedRule: 'timeline-date',
    extraNode: { id: 't4', type: 'ed.Milestone', label: 'LTS Cut', props: { date: '2026-02-01' } },
    pinId: 't3',
  },
  {
    id: 'ed.fishbone',
    pack: 'sysml2',
    valid: () => model('v1', 'ed.fishbone', [
      { id: 'ef', type: 'ed.Effect', label: 'Latency Spike' },
      { id: 'cat1', type: 'ed.Category', label: 'Machine' },
      { id: 'cat2', type: 'ed.Category', label: 'Method' },
      { id: 'c1', type: 'ed.Cause', label: 'GC Pause', parent: 'cat1' },
      { id: 'c2', type: 'ed.Cause', label: 'N+1 Query', parent: 'cat2' },
    ], [
      { id: 'e1', type: 'ed.Causes', from: 'c1', to: 'ef' },
    ]),
    invalid: (m) => {
      m.nodes[0].type = 'ed.Cause';
    },
    expectedRule: 'fishbone-effect',
    extraNode: { id: 'c3', type: 'ed.Cause', label: 'Cold Cache', parent: 'cat1' },
    pinId: 'cat1',
  },
  {
    id: 'ed.freeform',
    pack: 'sysml2',
    valid: () => model('v1', 'ed.freeform', [
      { id: 'fr1', type: 'ed.Frame', label: 'Brainstorm', props: { x: 40, y: 40, w: 320, h: 180 } },
      { id: 'st1', type: 'ed.Sticky', label: 'Idea A', props: { x: 70, y: 90, w: 120, h: 80 } },
      { id: 'cd1', type: 'ed.Card', label: 'Decision', props: { x: 220, y: 90, w: 130, h: 70 } },
    ], [
      { id: 'e1', type: 'ed.Connector', from: 'st1', to: 'cd1' },
    ]),
    invalid: (m) => { m.nodes[1].props.x = 'nan'; },
    expectedRule: 'freeform-bounds',
    extraNode: { id: 'st2', type: 'ed.Sticky', label: 'Idea B', props: { x: 400, y: 90 } },
    pinId: 'st1',
  },
  {
    id: 'sysml.v2',
    pack: 'sysml2',
    valid: () => model('v1', 'sysml.v2', [
      { id: 'rq1', type: 'sysml2.RequirementDef', label: 'Req Stopping', props: { reqId: 'REQ-101', kerml: 'requirement def StoppingDist' } },
      { id: 'pt1', type: 'sysml2.PartDef', label: 'BrakeController', props: { kerml: 'part def BrakeController' } },
      { id: 'vc1', type: 'sysml2.VerificationCase', label: 'TrackStopTest', props: { kerml: 'verification def TrackStopTest' } },
    ], [
      { id: 'e1', type: 'sysml2.Satisfy', from: 'pt1', to: 'rq1' },
      { id: 'e2', type: 'sysml2.Verify', from: 'vc1', to: 'rq1' },
    ]),
    invalid: (m) => { m.edges[0].to = 'pt1'; },
    expectedRule: 'sysml2-satisfy',
    extraNode: { id: 'pt2', type: 'sysml2.PartUsage', label: 'caliper', props: { kerml: 'part caliper : Caliper' } },
    pinId: 'pt1',
  },
];

test('registry exposes all 26 M2b diagram types (including 4 split strategy types + alias) with complete descriptor metadata', () => {
  assert.equal(CASES.length, 26);
  for (const [id, expectedPack] of EXPECTED_TYPES) {
    const d = diagramOf({ diagram: id });
    assert.ok(d, `diagram type ${id} must be registered`);
    assert.equal(d.pack, expectedPack, `${id} pack mismatch`);
    assert.equal(typeof d.title, 'string', `${id} missing title`);
    assert.ok(Array.isArray(d.elements) && d.elements.length > 0, `${id} missing elements`);
    assert.ok(Array.isArray(d.lines) && d.lines.length > 0, `${id} missing lines`);
    assert.ok(d.rules && typeof d.rules === 'object', `${id} missing rules`);
    assert.ok(d.edits && typeof d.edits.add === 'function', `${id} missing edits.add`);
    assert.ok(d.edits && typeof d.edits.connect === 'function', `${id} missing edits.connect`);
    assert.ok(d.edits && typeof d.edits.rename === 'function', `${id} missing edits.rename`);
    assert.ok(d.edits && typeof d.edits.remove === 'function', `${id} missing edits.remove`);
    assert.ok(d.edits && typeof d.edits.moveTo === 'function', `${id} missing edits.moveTo`);
  }
});

test('zero hex/rgb/rgba/hsl/hsla color literals in M2b pack files and test suite', () => {
  const re = colorLiteralRegex();
  for (const rel of PACK_FILES) {
    const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const hits = txt.match(re);
    assert.equal(hits, null, `${rel} contains forbidden color literals: ${hits ? hits.join(', ') : ''}`);
  }
});

for (const tc of CASES) {
  test(`${tc.id}: layout determinism, direction, grid, pins, stableFrom, SVG render, validate, describe, edits & diff`, () => {
    const m1 = tc.valid();
    const m2 = tc.valid();
    const vId = 'v1';

    // 1. Determinism & geometry contract
    const g1 = layout(m1, vId);
    const g2 = layout(m2, vId);
    assert.ok(g1 && Array.isArray(g1.nodes) && g1.nodes.length >= 2, `${tc.id} nodes populated`);
    assert.ok(Array.isArray(g1.edges), `${tc.id} edges array`);
    assert.ok(Array.isArray(g1.groups), `${tc.id} groups array`);
    assert.ok(g1.byId && typeof g1.byId === 'object', `${tc.id} byId map`);
    assert.ok(g1.bounds && Number.isFinite(g1.bounds.w) && g1.bounds.w > 0, `${tc.id} bounds.w > 0`);
    assert.ok(Number.isFinite(g1.bounds.h) && g1.bounds.h > 0, `${tc.id} bounds.h > 0`);
    assert.ok(Array.isArray(g1.slots) && g1.slots.length > 0, `${tc.id} slots populated`);
    assert.ok(Array.isArray(g1.legend) && g1.legend.length > 0, `${tc.id} legend populated`);

    for (const n of g1.nodes) {
      assert.equal(g1.byId[n.id], n, `${tc.id} byId maps ${n.id}`);
      assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.w) && Number.isFinite(n.h), `${tc.id} finite box on ${n.id}`);
      assert.ok(n.w > 0 && n.h > 0, `${tc.id} positive size on ${n.id}`);
      assert.ok(n.k, `${tc.id} node ${n.id} must define KIND key k`);
    }
    assert.deepEqual(
      g1.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
      g2.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
      `${tc.id} layout must be deterministic`,
    );

    // 2. Grid snapping & direction handling
    const mGrid = tc.valid();
    mGrid.views[0].grid = 8;
    const gGrid = layout(mGrid, vId);
    for (const n of gGrid.nodes) {
      assert.equal(Math.abs(Math.round(n.x) % 8), 0, `${tc.id} grid=8 x snapped on ${n.id} (${n.x})`);
      assert.equal(Math.abs(Math.round(n.y) % 8), 0, `${tc.id} grid=8 y snapped on ${n.id} (${n.y})`);
    }
    const mDown = tc.valid();
    mDown.views[0].direction = 'down';
    const gDown = layout(mDown, vId);
    assert.ok(gDown.bounds.w > 0 && gDown.bounds.h > 0, `${tc.id} direction=down valid bounds`);

    // 3. view.layout pin honoring + stableFrom stability
    const mPinned = tc.valid();
    mPinned.views[0].layout = { [tc.pinId]: [4, 3] };
    const gPinned = layout(mPinned, vId);
    assert.ok(gPinned.byId[tc.pinId], `${tc.id} pinned node exists`);
    // a type that places its own nodes and reads no pin (layout.pins false, tests/pack-pins.test.mjs) draws it where it was
    if (diagramOf({ diagram: tc.id }).layout.pins === false) assert.deepEqual([gPinned.byId[tc.pinId].x, gPinned.byId[tc.pinId].y], [g1.byId[tc.pinId].x, g1.byId[tc.pinId].y], `${tc.id} reads no pin: ${tc.pinId} is where it was`);
    else assert.notDeepEqual(
      [gPinned.byId[tc.pinId].x, gPinned.byId[tc.pinId].y],
      [g1.byId[tc.pinId].x, g1.byId[tc.pinId].y],
      `${tc.id} layout honors view.layout pin for ${tc.pinId}`,
    );

    const mExt = tc.valid();
    mExt.nodes.push(tc.extraNode);
    mExt.views[0].nodeIds.push(tc.extraNode.id);
    const gStable = layout(mExt, vId, { stableFrom: m1 });
    assert.ok(gStable.byId[tc.extraNode.id], `${tc.id} stableFrom includes added node`);
    assert.ok(gStable.byId[tc.pinId], `${tc.id} stableFrom preserves existing node`);

    // 4. SVG rendering + check() audit + zero color literals in SVG
    const built = mapContext(m1).buildView(vId);
    assert.ok(built && typeof built.markup === 'string' && built.markup.includes('<svg'), `${tc.id} buildView renders <svg>`);
    assert.equal(built.markup.match(colorLiteralRegex()), null, `${tc.id} rendered SVG must contain zero color literals`);
    assert.doesNotThrow(() => check(m1, vId), `${tc.id} layout audit check()`);

    // 5. Validation: clean valid model vs semantic rule detection
    const vOk = validate(m1);
    const ownIssues = vOk.filter(i => i.rule === tc.expectedRule);
    assert.equal(ownIssues.length, 0, `${tc.id} valid model should not trigger ${tc.expectedRule}: ${JSON.stringify(ownIssues)}`);

    const mBad = tc.valid();
    tc.invalid(mBad);
    const vBad = validate(mBad);
    assert.ok(
      vBad.some(i => i.rule === tc.expectedRule),
      `${tc.id} invalid model must trigger rule ${tc.expectedRule}; got ${JSON.stringify(vBad.map(x => x.rule))}`,
    );

    // 6. Describe
    const desc = describeView(m1, vId);
    assert.equal(typeof desc, 'string');
    assert.ok(desc.trim().length > 15, `${tc.id} describe() returns descriptive text`);

    // 7. Edits + apply() + diff()
    const d = diagramOf(m1.views[0]);
    const entry = d.elements[0];
    const addCmds = d.edits.add(m1, vId, entry, 'Added Element');
    assert.ok(Array.isArray(addCmds) && addCmds.length > 0, `${tc.id} edits.add produces commands`);
    const mAdded = apply(m1, addCmds);
    const addedId = addCmds[0].element.id;
    assert.ok(mAdded.nodes.some(n => n.id === addedId), `${tc.id} apply(add) adds element`);

    const firstId = m1.views[0].nodeIds[0];
    const connCmds = d.edits.connect(mAdded, vId, firstId, addedId, null, d.lines[0]);
    assert.ok(Array.isArray(connCmds) && connCmds.length > 0, `${tc.id} edits.connect produces commands`);
    const mConn = apply(mAdded, connCmds);
    assert.equal(mConn.edges.length, mAdded.edges.length + 1, `${tc.id} apply(connect) adds edge`);

    const renCmds = d.edits.rename(mConn, vId, addedId, 'Renamed Element');
    assert.ok(Array.isArray(renCmds), `${tc.id} edits.rename produces commands`);
    const mRen = apply(mConn, renCmds);
    assert.equal(mRen.nodes.find(n => n.id === addedId).label, 'Renamed Element');

    const movCmds = d.edits.moveTo(mRen, vId, addedId, { by: [1, 1] });
    assert.ok(Array.isArray(movCmds), `${tc.id} edits.moveTo produces commands`);
    const mMov = apply(mRen, movCmds);
    assert.ok(Array.isArray(mMov.views[0].layout[addedId]), `${tc.id} apply(moveTo) updates view.layout`);

    const df = diff(m1, mMov);
    assert.ok(df && Array.isArray(df.summary) && df.summary.length >= 1, `${tc.id} diff produces summary (${JSON.stringify(df?.summary)})`);
    assert.ok(Array.isArray(df.views) && df.views.includes(vId), `${tc.id} diff includes changed view`);
    assert.doesNotThrow(() => layout(df.model, vId, { stableFrom: df.stableFrom }), `${tc.id} layout(diff.model, { stableFrom: diff.stableFrom })`);

    const remCmds = d.edits.remove(mMov, vId, [addedId], true);
    assert.ok(Array.isArray(remCmds), `${tc.id} edits.remove produces commands`);
    const mRem = apply(mMov, remCmds);
    assert.equal(mRem.nodes.some(n => n.id === addedId), false, `${tc.id} removed from model`);
  });
}

test('strat.loop-venn-pyramid alias supports loop, venn, pyramid, and funnel modes cleanly alongside explicit types', () => {
  const mVenn = model('v1', 'strat.loop-venn-pyramid', [
    { id: 'v1', type: 'strat.Set', label: 'Engineering' },
    { id: 'v2', type: 'strat.Set', label: 'Design' },
    { id: 'v3', type: 'strat.Set', label: 'Product' },
  ], [], { props: { mode: 'venn' } });
  const gVenn = layout(mVenn, 'v1');
  assert.equal(gVenn.nodes.length, 3);
  assert.ok(mapContext(mVenn).buildView('v1').markup.includes('<circle'));

  const mPyr = model('v1', 'strat.loop-venn-pyramid', [
    { id: 'p1', type: 'strat.Tier', label: 'Vision', props: { level: 0 } },
    { id: 'p2', type: 'strat.Tier', label: 'Strategy', props: { level: 1 } },
    { id: 'p3', type: 'strat.Tier', label: 'Execution', props: { level: 2 } },
  ], [], { props: { mode: 'pyramid' } });
  const gPyr = layout(mPyr, 'v1');
  assert.equal(gPyr.nodes.length, 3);
  assert.ok(gPyr.nodes[0].w < gPyr.nodes[2].w, 'pyramid top tier narrower than base tier');
  assert.ok(mapContext(mPyr).buildView('v1').markup.includes('<svg'));

  const mFun = model('v1', 'strat.loop-venn-pyramid', [
    { id: 'f1', type: 'strat.Stage', label: 'Visits', props: { value: 1000 } },
    { id: 'f2', type: 'strat.Stage', label: 'Paid', props: { value: 250 } },
  ], [], { props: { mode: 'funnel' } });
  const gFun = layout(mFun, 'v1');
  assert.equal(gFun.nodes.length, 2);
  assert.ok(gFun.nodes[0].w > gFun.nodes[1].w, 'funnel top stage wider than bottom stage');
  assert.ok(mapContext(mFun).buildView('v1').markup.includes('25%'));

  // Explicit types default to their respective modes without needing props.mode
  const expFun = model('v1', 'strat.funnel', [
    { id: 'f1', type: 'strat.Stage', label: 'Visits', props: { value: 1000 } },
    { id: 'f2', type: 'strat.Stage', label: 'Paid', props: { value: 250 } },
  ]);
  const gExpFun = layout(expFun, 'v1');
  assert.ok(gExpFun.nodes[0].w > gExpFun.nodes[1].w);
});
