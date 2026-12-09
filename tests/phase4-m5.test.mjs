import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import '../src/packs/data.js';
import { PROC_PACK } from '../src/packs/proc.js';
import { DT_MED_TIER, DT_DP_TOK, DT_EM_BANDS, DT_ES_TOK } from '../src/packs/data.js';

import { MOTION_ARCHETYPES, diagramOf } from '../src/core/registry.js';
import { apply } from '../src/core/apply.js';
import { layout, check } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { diff } from '../src/map/diff.js';
import { describe } from '../src/map/insight.js';
import { autoStoriesFor } from '../src/map/stories.js';
import { mapContext } from '../src/map/context.js';
import { overlapIssues } from '../src/layout/audit.js';
import { tablesOf } from '../src/page/print.js';

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;
const EXPECTED_ARCHETYPES = new Set(MOTION_ARCHETYPES);

const EXISTING_5_DATA = [
  'data.medallion', 'data.dp-integration', 'data.db-schema', 'data.event-modeling', 'data.event-storming',
];

const CASES = [
  {
    id: 'data.dimensional',
    pack: 'data',
    archetype: 'hierarchy-unfold',
    pinId: 'dim_cust',
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'fact', type: 'data.FactTable', label: 'fact_sales', props: { grain: 'order line' }, members: [{ id: 'f1', type: 'data.Column', label: 'cust_key', props: { dataType: 'int', foreignKey: true } }, { id: 'f2', type: 'data.Column', label: 'amount', props: { dataType: 'numeric', measure: true } }] },
        { id: 'dim_cust', type: 'data.DimensionTable', label: 'dim_customer', props: { scd: '2' }, members: [{ id: 'd1', type: 'data.Column', label: 'cust_key', props: { dataType: 'int', primaryKey: true } }] },
        { id: 'out_seg', type: 'data.OutriggerTable', label: 'dim_segment', members: [{ id: 'o1', type: 'data.Column', label: 'seg_key', props: { dataType: 'int', primaryKey: true } }] },
      ],
      edges: [
        { id: 'e1', type: 'data.FactJoin', from: 'fact', to: 'dim_cust', label: 'cust_key' },
        { id: 'e2', type: 'data.SnowflakeJoin', from: 'dim_cust', to: 'out_seg', label: 'seg_key' },
      ],
      views: [{ id: 'v', title: 'Star Schema', diagram: 'data.dimensional', nodeIds: ['fact', 'dim_cust', 'out_seg'] }],
    }),
    invalid: m => { m.nodes[0].type = 'data.DimensionTable'; },
    expectedRule: 'dim-fact-present',
  },
  {
    id: 'data.lineage',
    pack: 'data',
    archetype: 'packet-flow',
    pinId: 'trn',
    controls: ['trace'],
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'src', type: 'data.SourceDataset', label: 'raw_orders', members: [{ id: 's_id', type: 'data.Column', label: 'order_id', props: { dataType: 'int' } }, { id: 's_amt', type: 'data.Column', label: 'cents', props: { dataType: 'int' } }] },
        { id: 'trn', type: 'data.TransformJob', label: 'stg_orders', props: { engine: 'dbt' }, members: [{ id: 't_id', type: 'data.Column', label: 'order_id', props: { dataType: 'int' } }, { id: 't_usd', type: 'data.Column', label: 'usd', props: { dataType: 'numeric' } }] },
        { id: 'dst', type: 'data.TargetDataset', label: 'mart_rev', members: [{ id: 'd_usd', type: 'data.Column', label: 'rev_usd', props: { dataType: 'numeric' } }] },
      ],
      edges: [
        { id: 'e1', type: 'data.ColumnLineage', from: 'src', to: 'trn', label: 'cents/100', props: { fromColumn: 'cents', toColumn: 'usd', mappings: [{ from: 'order_id', to: 'order_id' }, { from: 'cents', to: 'usd' }] } },
        { id: 'e2', type: 'data.ColumnLineage', from: 'trn', to: 'dst', label: 'SUM', props: { fromColumn: 'usd', toColumn: 'rev_usd' } },
      ],
      views: [{ id: 'v', title: 'Column Lineage', diagram: 'data.lineage', nodeIds: ['src', 'trn', 'dst'] }],
    }),
    invalid: m => { m.edges[0].props.fromColumn = 'missing_col'; },
    expectedRule: 'lineage-column-ref',
  },
  {
    id: 'data.ontology',
    pack: 'data',
    archetype: 'topology-pulse',
    pinId: 'cust',
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'agent', type: 'owl.Class', label: 'Agent', props: { prefix: 'foaf' } },
        { id: 'cust', type: 'owl.Class', label: 'Customer', props: { prefix: 'ex' } },
        { id: 'ord', type: 'owl.Class', label: 'Order', props: { prefix: 'ex' } },
        { id: 'lit', type: 'owl.Literal', label: 'xsd:string' },
      ],
      edges: [
        { id: 'e1', type: 'owl.SubClassOf', from: 'cust', to: 'agent' },
        { id: 'e2', type: 'owl.ObjectProperty', from: 'cust', to: 'ord', label: 'ex:places' },
        { id: 'e3', type: 'owl.DatatypeProperty', from: 'cust', to: 'lit', label: 'foaf:name' },
      ],
      views: [{ id: 'v', title: 'OWL Ontology', diagram: 'data.ontology', nodeIds: ['agent', 'cust', 'ord', 'lit'] }],
    }),
    invalid: m => { delete m.edges[1].label; },
    expectedRule: 'onto-predicate-label',
  },
  {
    id: 'data.chen-er',
    pack: 'data',
    archetype: 'topology-pulse',
    pinId: 'rel',
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'stu', type: 'chen.Entity', label: 'STUDENT' },
        { id: 'sid', type: 'chen.KeyAttribute', label: 'student_id' },
        { id: 'rel', type: 'chen.Relationship', label: 'ENROLLS' },
        { id: 'crs', type: 'chen.Entity', label: 'COURSE' },
        { id: 'sec', type: 'chen.WeakEntity', label: 'SECTION' },
      ],
      edges: [
        { id: 'e1', type: 'chen.AttrLink', from: 'stu', to: 'sid' },
        { id: 'e2', type: 'chen.Link', from: 'stu', to: 'rel', props: { cardinality: 'N' } },
        { id: 'e3', type: 'chen.Link', from: 'rel', to: 'crs', props: { cardinality: 'M' } },
        { id: 'e4', type: 'chen.TotalParticipation', from: 'crs', to: 'sec', props: { cardinality: 'N' } },
      ],
      views: [{ id: 'v', title: 'Chen ER', diagram: 'data.chen-er', nodeIds: ['stu', 'sid', 'rel', 'crs', 'sec'] }],
    }),
    invalid: m => { m.nodes[1].type = 'chen.Attribute'; },
    expectedRule: 'chen-entity-key',
  },
  {
    id: 'data.vault',
    pack: 'data',
    archetype: 'hierarchy-unfold',
    pinId: 'lnk',
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'hc', type: 'dv.Hub', label: 'hub_customer', props: { businessKey: 'cust_id' }, members: [{ id: 'm1', type: 'data.Column', label: 'cust_hk', props: { dataType: 'char(32)', hashKey: true } }] },
        { id: 'hp', type: 'dv.Hub', label: 'hub_product', props: { businessKey: 'sku' }, members: [{ id: 'm2', type: 'data.Column', label: 'prod_hk', props: { dataType: 'char(32)', hashKey: true } }] },
        { id: 'lnk', type: 'dv.Link', label: 'lnk_order', members: [{ id: 'm3', type: 'data.Column', label: 'order_lk', props: { dataType: 'char(32)', hashKey: true } }] },
        { id: 'sat', type: 'dv.Satellite', label: 'sat_cust', props: { temporal: 'load_dts' }, members: [{ id: 'm4', type: 'data.Column', label: 'load_dts', props: { dataType: 'timestamp', temporal: true } }] },
      ],
      edges: [
        { id: 'e1', type: 'dv.HubLink', from: 'hc', to: 'lnk' },
        { id: 'e2', type: 'dv.HubLink', from: 'hp', to: 'lnk' },
        { id: 'e3', type: 'dv.SatelliteOf', from: 'hc', to: 'sat' },
      ],
      views: [{ id: 'v', title: 'Data Vault', diagram: 'data.vault', nodeIds: ['hc', 'hp', 'lnk', 'sat'] }],
    }),
    invalid: m => { m.nodes[0].props = {}; m.nodes[0].members = []; },
    expectedRule: 'dv-hub-bk',
  },
  {
    id: 'data.query-plan',
    pack: 'data',
    archetype: 'packet-flow',
    pinId: 'hj',
    controls: ['trace'],
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 's1', type: 'qp.SeqScan', label: 'Scan orders', props: { relation: 'orders', rows: 12000, cost: 800 } },
        { id: 's2', type: 'qp.IndexScan', label: 'Idx users', props: { relation: 'users_pk', rows: 900, cost: 120 } },
        { id: 'hj', type: 'qp.HashJoin', label: 'HashJoin', props: { rows: 900, cost: 980 } },
        { id: 'lim', type: 'qp.Limit', label: 'Limit 10', props: { rows: 10, cost: 990 } },
      ],
      edges: [
        { id: 'e1', type: 'qp.TupleFlow', from: 's1', to: 'hj', props: { rows: 12000 } },
        { id: 'e2', type: 'qp.TupleFlow', from: 's2', to: 'hj', props: { rows: 900 } },
        { id: 'e3', type: 'qp.TupleFlow', from: 'hj', to: 'lim', props: { rows: 10 } },
      ],
      views: [{ id: 'v', title: 'SQL Query Plan', diagram: 'data.query-plan', nodeIds: ['s1', 's2', 'hj', 'lim'] }],
    }),
    invalid: m => { m.nodes[0].props.cost = -5; },
    expectedRule: 'qp-cost-nonneg',
  },
  {
    id: 'lean.vsm',
    pack: 'proc',
    archetype: 'timeline-sweep',
    pinId: 'p1',
    controls: ['compare'],
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'sup', type: 'vsm.Supplier', label: 'Mill' },
        { id: 'ctrl', type: 'vsm.ProductionControl', label: 'MRP' },
        { id: 'inv', type: 'vsm.Inventory', label: 'Coils', props: { qty: '4d', waitDays: 4 } },
        { id: 'p1', type: 'vsm.Process', label: 'Stamping', props: { ct: 35, co: 20, uptime: 95, operators: 1 } },
        { id: 'cust', type: 'vsm.Customer', label: 'OEM' },
      ],
      edges: [
        { id: 'e1', type: 'vsm.PushFlow', from: 'sup', to: 'inv' },
        { id: 'e2', type: 'vsm.PushFlow', from: 'inv', to: 'p1' },
        { id: 'e3', type: 'vsm.PullFlow', from: 'p1', to: 'cust', label: 'JIT' },
        { id: 'e4', type: 'vsm.ElectronicInfo', from: 'cust', to: 'ctrl', label: 'EDI' },
        { id: 'e5', type: 'vsm.ElectronicInfo', from: 'ctrl', to: 'sup', label: 'PO' },
      ],
      views: [{ id: 'v', title: 'Lean VSM', diagram: 'lean.vsm', nodeIds: ['sup', 'ctrl', 'inv', 'p1', 'cust'] }],
    }),
    invalid: m => { m.nodes[3].props.ct = -10; },
    expectedRule: 'vsm-cycle-time',
  },
  {
    id: 'proc.dmn',
    pack: 'proc',
    archetype: 'hierarchy-unfold',
    pinId: 'dec',
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'in1', type: 'dmn.InputData', label: 'Credit Score' },
        { id: 'bkm', type: 'dmn.BusinessKnowledgeModel', label: 'Tier Model' },
        { id: 'ks', type: 'dmn.KnowledgeSource', label: 'Policy' },
        { id: 'dec', type: 'dmn.Decision', label: 'Approve Loan', props: { hitPolicy: 'U', output: 'Status', inputs: ['Credit Score'], rules: [['>= 700', 'Approve'], ['< 700', 'Review']] } },
      ],
      edges: [
        { id: 'e1', type: 'dmn.InformationRequirement', from: 'in1', to: 'dec' },
        { id: 'e2', type: 'dmn.KnowledgeRequirement', from: 'bkm', to: 'dec' },
        { id: 'e3', type: 'dmn.AuthorityRequirement', from: 'ks', to: 'dec' },
      ],
      views: [{ id: 'v', title: 'DMN Decision', diagram: 'proc.dmn', nodeIds: ['in1', 'bkm', 'ks', 'dec'] }],
    }),
    invalid: m => { m.nodes[3].props.hitPolicy = 'ZZ'; },
    expectedRule: 'dmn-hit-policy',
  },
  {
    id: 'proc.petri-net',
    pack: 'proc',
    archetype: 'state-transition',
    pinId: 't1',
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'p1', type: 'petri.Place', label: 'Queued', props: { tokens: 2 } },
        { id: 'p2', type: 'petri.Place', label: 'Paused', props: { tokens: 0 } },
        { id: 't1', type: 'petri.Transition', label: 'Start' },
        { id: 'p3', type: 'petri.SinkPlace', label: 'Done', props: { tokens: 0 } },
      ],
      edges: [
        { id: 'e1', type: 'petri.Arc', from: 'p1', to: 't1' },
        { id: 'e2', type: 'petri.InhibitorArc', from: 'p2', to: 't1' },
        { id: 'e3', type: 'petri.Arc', from: 't1', to: 'p3' },
      ],
      views: [{ id: 'v', title: 'Petri Net', diagram: 'proc.petri-net', nodeIds: ['p1', 'p2', 't1', 'p3'] }],
    }),
    invalid: m => { m.edges[0].to = 'p2'; },
    expectedRule: 'petri-bipartite',
  },
  {
    id: 'proc.sipoc',
    pack: 'proc',
    archetype: 'timeline-sweep',
    pinId: 'pr1',
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'sp1', type: 'sipoc.Supplier', label: 'Vendor' },
        { id: 'in1', type: 'sipoc.Input', label: 'Order' },
        { id: 'pr1', type: 'sipoc.Process', label: 'Fulfill' },
        { id: 'ou1', type: 'sipoc.Output', label: 'Parcel' },
        { id: 'cu1', type: 'sipoc.Customer', label: 'Buyer' },
      ],
      edges: [
        { id: 'e1', type: 'sipoc.Flow', from: 'sp1', to: 'in1' },
        { id: 'e2', type: 'sipoc.Flow', from: 'in1', to: 'pr1' },
        { id: 'e3', type: 'sipoc.Flow', from: 'pr1', to: 'ou1' },
        { id: 'e4', type: 'sipoc.Flow', from: 'ou1', to: 'cu1' },
      ],
      views: [{ id: 'v', title: 'SIPOC Map', diagram: 'proc.sipoc', nodeIds: ['sp1', 'in1', 'pr1', 'ou1', 'cu1'] }],
    }),
    invalid: m => { m.edges[0].from = 'cu1'; m.edges[0].to = 'sp1'; },
    expectedRule: 'sipoc-forward-flow',
  },
  {
    id: 'proc.cmmn',
    pack: 'proc',
    archetype: 'state-transition',
    pinId: 'ht',
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'cp', type: 'cmmn.CasePlanModel', label: 'Claims Case' },
        { id: 'ev', type: 'cmmn.EventListener', label: 'Claim Filed', parent: 'cp' },
        { id: 'ht', type: 'cmmn.HumanTask', label: 'Adjuster Review', parent: 'cp', props: { role: 'Adjuster' } },
        { id: 'ms', type: 'cmmn.Milestone', label: 'Approved', parent: 'cp' },
      ],
      edges: [
        { id: 'e1', type: 'cmmn.EntrySentry', from: 'ev', to: 'ht' },
        { id: 'e2', type: 'cmmn.ExitSentry', from: 'ht', to: 'ms' },
      ],
      views: [{ id: 'v', title: 'CMMN Case', diagram: 'proc.cmmn', nodeIds: ['cp', 'ev', 'ht', 'ms'] }],
    }),
    invalid: m => { delete m.nodes[2].parent; },
    expectedRule: 'cmmn-case-plan',
  },
  {
    id: 'proc.epc',
    pack: 'proc',
    archetype: 'packet-flow',
    pinId: 'fn1',
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'ev1', type: 'epc.Event', label: 'Order Received' },
        { id: 'fn1', type: 'epc.Function', label: 'Validate Order' },
        { id: 'gt1', type: 'epc.Xor', label: 'Valid?' },
        { id: 'ev2', type: 'epc.Event', label: 'Order Accepted' },
        { id: 'ev3', type: 'epc.Event', label: 'Order Rejected' },
      ],
      edges: [
        { id: 'e1', type: 'epc.ControlFlow', from: 'ev1', to: 'fn1' },
        { id: 'e2', type: 'epc.ControlFlow', from: 'fn1', to: 'gt1' },
        { id: 'e3', type: 'epc.ControlFlow', from: 'gt1', to: 'ev2' },
        { id: 'e4', type: 'epc.ControlFlow', from: 'gt1', to: 'ev3' },
      ],
      views: [{ id: 'v', title: 'EPC Chain', diagram: 'proc.epc', nodeIds: ['ev1', 'fn1', 'gt1', 'ev2', 'ev3'] }],
    }),
    invalid: m => { m.edges[0].to = 'ev2'; },
    expectedRule: 'epc-alternation',
  },
  {
    id: 'proc.idef0',
    pack: 'proc',
    archetype: 'packet-flow',
    pinId: 'a1',
    valid: () => ({
      schemaVersion: 2,
      nodes: [
        { id: 'i1', type: 'idef0.Input', label: 'Raw Stock' },
        { id: 'c1', type: 'idef0.Control', label: 'Spec Sheet' },
        { id: 'm1', type: 'idef0.Mechanism', label: 'Lathe' },
        { id: 'a1', type: 'idef0.Function', label: 'Turn Shaft', props: { nodeNumber: 'A1' } },
        { id: 'o1', type: 'idef0.Output', label: 'Finished Shaft' },
      ],
      edges: [
        { id: 'e1', type: 'idef0.InputArrow', from: 'i1', to: 'a1' },
        { id: 'e2', type: 'idef0.ControlArrow', from: 'c1', to: 'a1' },
        { id: 'e3', type: 'idef0.MechanismArrow', from: 'm1', to: 'a1' },
        { id: 'e4', type: 'idef0.OutputArrow', from: 'a1', to: 'o1' },
      ],
      views: [{ id: 'v', title: 'IDEF0 Model', diagram: 'proc.idef0', nodeIds: ['i1', 'c1', 'm1', 'a1', 'o1'] }],
    }),
    invalid: m => { m.nodes[3].props.nodeNumber = 'BAD'; },
    expectedRule: 'idef0-node-number',
  },
];

test('M5 packs have zero color literals, zero nondeterminism, preserve data.js exports, and export PROC_PACK', () => {
  assert.equal(PROC_PACK, 'proc');
  assert.ok(DT_MED_TIER && DT_DP_TOK && DT_EM_BANDS && DT_ES_TOK);
  for (const d of EXISTING_5_DATA) assert.ok(diagramOf({ diagram: d }), `preserved ${d}`);

  for (const rel of ['src/packs/data.js', 'src/packs/proc.js', 'tests/phase4-m5.test.mjs']) {
    const txt = readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.deepEqual(txt.match(COLOR_RE) || [], [], `${rel} contains literal colors`);
    if (rel.startsWith('src/')) {
      assert.doesNotMatch(txt, /\bDate\.now\s*\(|\bMath\.random\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b/, `${rel} nondeterministic or network call`);
    }
  }
});

test('concatenating data.js and proc.js with src/ core+typed parses cleanly with zero symbol collisions', () => {
  const root = new URL('../', import.meta.url);
  const strip = rel => {
    const src = readFileSync(new URL(rel, root), 'utf8')
      .replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
      .replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, '');
    const lines = src.trimEnd().split('\n');
    let j = lines.length;
    if (lines[j - 1].startsWith('export {')) j--;
    return lines.slice(0, j).join('\n');
  };
  const files = [
    'src/core/model.js', 'src/core/registry.js', 'src/core/warn.js', 'src/core/text.js', 'src/core/history.js', 'src/core/apply.js',
    'src/draw/shapes.js', 'src/draw/lines.js', 'src/draw/svg.js',
    'src/layout/tune.js', 'src/layout/layered.js', 'src/layout/audit.js', 'src/layout/lanes.js',
    'src/map/kinds.js', 'src/map/typed.js', 'src/map/cards.js', 'src/map/context.js', 'src/map/api.js',
    'src/typed/layout.js', 'src/typed/draw.js', 'src/typed/edit.js',
    'src/packs/data.js', 'src/packs/proc.js',
  ];
  const tmp = mkdtempSync(join(tmpdir(), 'umlimator-m5-'));
  try {
    const bundle = join(tmp, 'm5-bundle.mjs');
    writeFileSync(bundle, files.map(strip).join('\n') + '\n');
    const res = spawnSync(process.execPath, ['--check', bundle], { encoding: 'utf8' });
    assert.equal(res.status, 0, `concatenated bundle failed --check:\n${res.stderr}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('all 13 M5 diagram types register complete descriptors, authentic 3-tier SVG, edits, motion SPI, and audit 30/35', () => {
  assert.equal(CASES.length, 13);

  const VOID_TAGS = new Set(['path', 'rect', 'line', 'circle', 'ellipse', 'polygon', 'polyline', 'image', 'use']);
  class MiniSvgEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this.dataset = {};
      this._classes = new Set();
      const st = new Map();
      this.classList = {
        add: (...xs) => xs.forEach(x => this._classes.add(x)),
        remove: (...xs) => xs.forEach(x => this._classes.delete(x)),
        toggle: (x, f) => {
          const on = f !== undefined ? !!f : !this._classes.has(x);
          if (on) this._classes.add(x); else this._classes.delete(x);
          return on;
        },
        contains: x => this._classes.has(x),
      };
      this.style = {
        setProperty(k, v) { if (v === '' || v == null) st.delete(k); else st.set(k, String(v)); },
        getPropertyValue(k) { return st.get(k) || ''; },
        get opacity() { return st.get('opacity') || ''; },
        set opacity(v) { if (v === '' || v == null) st.delete('opacity'); else st.set('opacity', String(v)); },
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
        const s = raw.replace(/:scope\s*>\s*/g, '').trim();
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
  const parseSvg = html => {
    const root = new MiniSvgEl('root'), st = [root];
    for (const m of String(html).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
      if (m[0].startsWith('</')) { if (st.length > 1) st.pop(); continue; }
      const el = new MiniSvgEl(m[1]);
      for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], a[2]);
      st.at(-1).appendChild(el);
      if (!m[3] && !VOID_TAGS.has(m[1].toLowerCase())) st.push(el);
    }
    return root.children[0];
  };

  for (const tc of CASES) {
    const T = diagramOf({ diagram: tc.id });
    assert.ok(T, `missing ${tc.id}`);
    assert.equal(T.pack, tc.pack);
    assert.ok(typeof T.title === 'string' && T.title.length > 0);
    assert.ok(Array.isArray(T.elements) && T.elements.length > 0);
    assert.ok(Array.isArray(T.lines) && T.lines.length > 0);
    assert.ok(T.rules && typeof T.rules === 'object');
    assert.equal(typeof T.validate, 'function');
    assert.equal(typeof T.describe, 'function');
    assert.equal(typeof T.word, 'function');
    assert.equal(typeof T.rows, 'function');
    assert.equal(typeof T.text, 'function');
    for (const op of ['add', 'connect', 'rename', 'remove', 'moveTo']) {
      assert.equal(typeof T.edits?.[op], 'function', `${tc.id} missing edits.${op}`);
    }
    assert.ok(T.motion && EXPECTED_ARCHETYPES.has(T.motion.archetype), `${tc.id} invalid archetype`);
    assert.equal(T.motion.archetype, tc.archetype);
    assert.equal(typeof T.motion.scrub, 'function');
    assert.equal(typeof T.motion.story, 'function');

    const m = tc.valid();
    assert.deepEqual(validate(m).filter(p => p.level === 'error'), [], `${tc.id} valid errors`);
    assert.equal(validate(m).some(p => p.rule === tc.expectedRule), false, `${tc.id} valid triggered ${tc.expectedRule}`);

    const mBad = tc.valid();
    tc.invalid(mBad);
    assert.equal(validate(mBad).some(p => p.rule === tc.expectedRule), true, `${tc.id} invalid did not trigger ${tc.expectedRule}`);

    const g1 = layout(m, 'v');
    const g2 = layout(tc.valid(), 'v');
    assert.deepEqual(
      g1.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
      g2.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
      `${tc.id} layout determinism`,
    );
    assert.ok(g1.nodes.length >= 2 && g1.bounds.w > 0 && g1.bounds.h > 0);
    assert.ok(g1.nodes.every(n => n.k));
    assert.deepEqual(overlapIssues(g1, tc.id), [], `${tc.id} overlaps`);
    assert.deepEqual(check(m, 'v'), [], `${tc.id} check() issues`);

    // Grid=8 & direction=down
    const mGrid = tc.valid();
    mGrid.views[0].grid = 8;
    mGrid.views[0].direction = 'down';
    const gg = layout(mGrid, 'v');
    for (const n of gg.nodes) {
      assert.equal(n.x % 8, 0, `${tc.id} grid=8 x on ${n.id}`);
      assert.equal(n.y % 8, 0, `${tc.id} grid=8 y on ${n.id}`);
    }

    // view.layout pin honoring + stableFrom
    const mPin = tc.valid();
    mPin.views[0].layout = { [tc.pinId]: [5, 3] };
    const gp = layout(mPin, 'v');
    assert.notDeepEqual([gp.byId[tc.pinId].x, gp.byId[tc.pinId].y], [g1.byId[tc.pinId].x, g1.byId[tc.pinId].y], `${tc.id} layout pin ignored`);

    // 3-tier SVG + zero color literals
    const { markup, g } = mapContext(m).buildView('v');
    assert.ok(markup.includes('n-mask') && markup.includes('n-body') && markup.includes('n-accent'), `${tc.id} missing 3-tier classes`);
    assert.deepEqual(markup.match(COLOR_RE) || [], [], `${tc.id} SVG color literal`);

    // Domain geometry checks
    if (tc.id === 'data.lineage') assert.ok(markup.includes('dt-p4-lin-spline') && markup.includes('C'));
    if (tc.id === 'data.chen-er') assert.ok(markup.includes('<ellipse') && markup.includes('text-decoration="underline"'));
    if (tc.id === 'data.query-plan') assert.ok(markup.includes('dt-p4-qplan'));
    if (tc.id === 'lean.vsm') assert.ok(markup.includes('proc-vsm-ladder') && markup.includes('C/T:') && markup.includes('C/O:'));
    if (tc.id === 'proc.dmn') assert.ok(markup.includes('proc-dmn-table'));
    if (tc.id === 'proc.petri-net') assert.ok(markup.includes('proc-inhibitor'));
    if (tc.id === 'proc.sipoc') assert.ok(markup.includes('proc-sipoc-cols'));
    if (tc.id === 'proc.cmmn') assert.ok(markup.includes('proc-sentry-entry') && markup.includes('family-box'));
    if (tc.id === 'proc.epc') assert.ok(markup.includes('proc-epc'));
    if (tc.id === 'proc.idef0') assert.ok(markup.includes('proc-idef0') && markup.includes('>A1</text>'));

    // describe & autoStoriesFor
    assert.ok(describe(m, 'v').includes('v') || describe(m, 'v').length > 20);
    const stories = autoStoriesFor(m, 'v');
    assert.ok(Array.isArray(stories) && stories.length >= 1 && stories[0].steps.length >= 1, `${tc.id} stories empty`);

    // Motion SPI: scrub(0..1), resting state at t=1, enter({still:true}), simulate, interact
    const svg = parseSvg(markup);
    assert.deepEqual(T.motion.enter(svg, g, { still: true }), []);
    T.motion.scrub(svg, g, 0);
    T.motion.scrub(svg, g, 0.5);
    T.motion.scrub(svg, g, 1);
    assert.equal(svg.querySelectorAll('.um-wave,.um-trace-hot').length, 0, `${tc.id} leftover wave/trace at t=1`);
    for (const el of svg.querySelectorAll('.node[data-id],.edge-g')) {
      const op = el.style.getPropertyValue('opacity');
      assert.ok(op === '' || Number(op) >= 0.999, `${tc.id} low opacity at t=1: ${op}`);
    }
    if (typeof T.motion.simulate === 'function') {
      T.motion.simulate(svg, g, { mode: tc.controls?.[0] === 'compare' ? 'before' : 'trace', active: true });
      T.motion.simulate(svg, g, { mode: tc.controls?.[0] === 'compare' ? 'after' : 'trace', active: false });
      T.motion.scrub(svg, g, 1);
    }
    if (typeof T.motion.interact === 'function') {
      T.motion.interact(svg, g, g.nodes[0].id, true);
      T.motion.interact(svg, g, g.nodes[0].id, false);
    }

    // Edits: add, connect, rename, moveTo, remove + diff + stableFrom
    const entry = T.elements.at(-1);
    const addCmds = T.edits.add(m, 'v', entry, 'Extra Item', {});
    const mAdd = apply(m, addCmds);
    const newId = addCmds[0].element.id;
    assert.ok(mAdd.nodes.some(n => n.id === newId));
    const mConn = apply(mAdd, T.edits.connect(mAdd, 'v', m.nodes[0].id, newId, null, T.lines[0]));
    assert.equal(mConn.edges.length, m.edges.length + 1);
    const mRen = apply(mConn, T.edits.rename(mConn, 'v', newId, 'Renamed Item'));
    assert.equal(mRen.nodes.find(n => n.id === newId).label, 'Renamed Item');
    const mMov = apply(mRen, T.edits.moveTo(mRen, 'v', newId, { by: [1, 1] }));
    assert.ok(Array.isArray(mMov.views[0].layout[newId]));
    const df = diff(m, mMov);
    assert.ok(df.summary.length >= 1);
    assert.doesNotThrow(() => layout(df.model, 'v', { stableFrom: df.stableFrom }));
    const mRem = apply(mMov, T.edits.remove(mMov, 'v', [newId], true));
    assert.equal(mRem.nodes.some(n => n.id === newId), false);
  }
});

test('all 13 M5 types pass audit 30 (undefined/""/fooBar) and audit 35 (omitted vs empty label)', () => {
  const cells = tr => [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
  const drawnAs = w => (w === 'Line' ? 'a plain line' : an(w.toLowerCase()));
  const warn = console.warn; console.warn = () => {};
  try {
    for (const tc of CASES) {
      const d = tc.id;
      const seen = {};
      for (const type of [undefined, '', 'fooBar']) {
        const has = type === undefined ? {} : { type }, q = JSON.stringify(type);
        const not = eg => (type === undefined ? `has no <notation>.<Name> type (${eg})` : `type ${q} is not <notation>.<Name> (${eg})`);
        const m = {
          schemaVersion: 2,
          nodes: [{ id: 'x', label: 'Thing', ...has, members: [{ id: 'mm', label: 'zork', ...has }] }, { id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
          edges: [],
          views: [{ id: 'v', diagram: d, title: 'V', nodeIds: ['x', 'a', 'b'], edges: [{ id: 'e', from: 'a', to: 'b', label: 'qux', ...has }] }],
        };
        const g = layout(m, 'v'), n = g.nodes.find(y => y.id === 'x'), e = g.edges.find(y => y.id === 'e' || (y.ids || []).includes('e'));
        const ps = validate(m), at = p => (ps.find(y => y.path === p) || {}).message, ctx = mapContext(m), [els, lines] = tablesOf(ctx, ctx.V.v, ctx.buildGeo('v'));
        const row = els.rows.find(r => r.includes('<b>Thing</b>')), k = row && cells(row)[1], desc = describe(m, 'v'), lr = lines.rows[0], lk = lr && cells(lr).at(-1);
        const word = n && typeof n.aria === 'string' && n.aria.includes(' Thing') ? n.aria.slice(0, n.aria.indexOf(' Thing')) : null;
        if (type !== 'fooBar') seen.node ??= n && n.aria; else assert.equal(word, k, `${d} fooBar node word mismatch`);
        if (type === '') assert.equal(n && n.aria, seen.node, `${d} "" node aria differs from undefined`);
        if (type !== 'fooBar') {
          assert.ok(word && k === word, `${d} ${q} node Kind mismatch: ${n?.aria} vs ${k}`);
          assert.ok(new RegExp(`\\b${word}`, 'i').test(desc) && /Thing/.test(desc), `${d} ${q} describe missing ${word} Thing`);
          if (type === '') assert.equal(at('nodes[0].type'), `type "" is not <notation>.<Name> (uml.Class): drawn as ${an(String(word).toLowerCase())}`);
          assert.ok(!JSON.stringify(g).includes('zork'), `${d} ${q} drew untyped member zork`);
          assert.equal(at('nodes[0].members[0].type'), `${not('uml.Property')}: not drawn`);
        }
        const lw = e && typeof e.aria === 'string' ? e.aria.slice(0, Math.min(...[' qux', ' from'].map(w => e.aria.indexOf(w)).filter(i => i > 0))) : null;
        if (type !== 'fooBar') seen.line ??= e && e.aria;
        if (type === '') assert.equal(e && e.aria, seen.line, `${d} "" line aria differs from undefined`);
        if (!e) assert.equal(at('views[0].edges[0].type'), `${not('uml.Dependency')}: not drawn`);
        else {
          assert.ok(lk === lw || (type === 'fooBar' && lw === 'Line' && lk === 'fooBar'), `${d} ${q} line Kind mismatch: ${e.aria} vs ${lk}`);
          assert.equal(at('views[0].edges[0].type'), `${not('uml.Dependency')}: drawn as ${drawnAs(type === 'fooBar' && lw === 'fooBar' ? 'Line' : lw)}`);
        }
      }

      const relabel = (m, val) => {
        const go = x => { if (x && typeof x === 'object' && x.id != null) { if (val === undefined) delete x.label; else x.label = val; } };
        (m.nodes || []).forEach(n => { go(n); (n.members || []).forEach(go); });
        (m.edges || []).forEach(go);
        return m;
      };
      const said = m => {
        const ctx = mapContext(m), out = { validate: validate(m).map(p => p.message) };
        out.v = { svg: ctx.buildView('v').markup.replace(/\bg\d+-/g, 'g-'), describe: describe(m, 'v'), pdf: tablesOf(ctx, ctx.V.v, layout(m, 'v')) };
        return out;
      };
      const m0 = tc.valid();
      const none = said(relabel(structuredClone(m0), undefined));
      const blank = said(relabel(structuredClone(m0), ''));
      assert.deepEqual(blank.validate, none.validate, `${d} audit 35 validate mismatch`);
      assert.deepEqual(blank.v.describe, none.v.describe, `${d} audit 35 describe mismatch`);
      assert.deepEqual(blank.v.pdf, none.v.pdf, `${d} audit 35 pdf mismatch`);
      assert.deepEqual(blank.v.svg, none.v.svg, `${d} audit 35 svg mismatch`);
      [...blank.v.svg.matchAll(/aria-label="([^"]*)"/g)].map(x => x[1]).forEach(a => {
        assert.ok(a.trim() && !/ {2}| ,| (of|in|to|from)$/.test(a), `${d} bad aria-label: ${JSON.stringify(a)}`);
      });
    }
  } finally { console.warn = warn; }
});

test('M5 regression: lean.vsm compare before cleanup, string-view dtEdits.add, dtP4Splines grid=8, data.vault chamfer, proc.idef0 multi-ICOM, proc.cmmn quotes', () => {
  const VOID_TAGS = new Set(['path', 'rect', 'line', 'circle', 'ellipse', 'polygon', 'polyline', 'image', 'use']);
  const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  class RegSvgEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this.dataset = {};
      this._classes = new Set();
      const st = new Map();
      this.classList = {
        add: (...xs) => xs.forEach(x => this._classes.add(x)),
        remove: (...xs) => xs.forEach(x => this._classes.delete(x)),
        toggle: (x, f) => { const on = f !== undefined ? !!f : !this._classes.has(x); if (on) this._classes.add(x); else this._classes.delete(x); return on; },
        contains: x => this._classes.has(x),
      };
      this.style = {
        setProperty(k, v) { if (v === '' || v == null) st.delete(k); else st.set(k, String(v)); },
        getPropertyValue(k) { return st.get(k) || ''; },
        get opacity() { return st.get('opacity') || ''; },
        set opacity(v) { if (v === '' || v == null) st.delete('opacity'); else st.set('opacity', String(v)); },
        get transform() { return st.get('transform') || ''; },
        set transform(v) { if (v === '' || v == null) st.delete('transform'); else st.set('transform', String(v)); },
        get strokeDashoffset() { return st.get('stroke-dashoffset') || ''; },
        set strokeDashoffset(v) { if (v === '' || v == null) st.delete('stroke-dashoffset'); else st.set('stroke-dashoffset', String(v)); },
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
    matches(sel) {
      return sel.split(',').some(raw => {
        const s = raw.trim(); if (!s) return false;
        const cls = [...s.matchAll(/\.([A-Za-z0-9_-]+)/g)].map(m => m[1]);
        const attrs = [...s.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)];
        const tag = s.match(/^[A-Za-z][A-Za-z0-9-]*/)?.[0];
        return (!tag || this.tagName === tag.toUpperCase())
          && cls.every(c => this._classes.has(c))
          && attrs.every(([, k, v]) => (v !== undefined ? this.getAttribute(k) === v : this.hasAttribute(k)));
      });
    }
    querySelectorAll(sel) { const out = []; const walk = el => { for (const c of el.children) { if (c.matches(sel)) out.push(c); walk(c); } }; walk(this); return out; }
    querySelector(sel) {
      if (/\[data-id="[^"]*"[^"]*\]/.test(sel)) throw new SyntaxError(`Invalid selector: ${sel}`);
      return this.querySelectorAll(sel)[0] || null;
    }
  }
  const parseRegSvg = html => {
    const root = new RegSvgEl('root'), st = [root];
    for (const m of String(html).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
      if (m[0].startsWith('</')) { if (st.length > 1) st.pop(); continue; }
      const el = new RegSvgEl(m[1]);
      for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], unesc(a[2]));
      st.at(-1).appendChild(el);
      if (!m[3] && !VOID_TAGS.has(m[1].toLowerCase())) st.push(el);
    }
    return root.children[0];
  };

  // 1. lean.vsm: scrub(0) followed by simulate({ mode: 'before', active: true }) clears dimmed inline opacity
  const vsmCase = CASES.find(c => c.id === 'lean.vsm').valid();
  const vsmT = diagramOf({ diagram: 'lean.vsm' });
  const vsmCtx = mapContext(vsmCase).buildView('v');
  const vsmSvg = parseRegSvg(vsmCtx.markup);
  vsmT.motion.scrub(vsmSvg, vsmCtx.g, 0);
  vsmT.motion.simulate(vsmSvg, vsmCtx.g, { mode: 'before', active: true });
  for (const el of vsmSvg.querySelectorAll('.node[data-id],.edge-g')) {
    assert.equal(el.style.opacity, '', 'lean.vsm before mode must clear scrub(0) opacity');
  }
  assert.equal(vsmSvg.querySelectorAll('.node.um-wave').length, 1, 'lean.vsm before mode highlights inventory');

  // 2. String-view edits.add on all 5 baseline data.* types + all 13 M5 types
  for (const id of [...EXISTING_5_DATA, ...CASES.map(c => c.id)]) {
    const T = diagramOf({ diagram: id });
    const e0 = typeof T.elements[0] === 'string' ? T.elements[0] : T.elements[0].type;
    const m = { schemaVersion: 2, root: 'v', nodes: [{ id: 'n1', type: e0, label: 'N1' }], edges: [], views: [{ id: 'v', title: 'V', diagram: id, nodeIds: ['n1'] }] };
    const cmds = T.edits.add(m, 'v', T.elements[0], 'Added String View');
    assert.ok(Array.isArray(cmds) && cmds.length > 0 && cmds[0].view === 'v', `${id} string view edits.add must emit view: "v"`);
    const next = apply(m, cmds);
    assert.equal(next.views[0].nodeIds.length, 2, `${id} apply adds nodeId to view`);
  }

  // 3. data.lineage: dtP4Splines grid=8 snapping
  const linM = CASES.find(c => c.id === 'data.lineage').valid();
  linM.grid = 8;
  linM.views[0].grid = 8;
  const gLin = layout(linM, 'v');
  assert.ok(Array.isArray(gLin.dtP4Splines) && gLin.dtP4Splines.length > 0);
  for (const sp of gLin.dtP4Splines) {
    assert.equal(sp.x1 % 8, 0, 'spline x1 snapped to 8');
    assert.equal(sp.y1 % 8, 0, 'spline y1 snapped to 8');
    assert.equal(sp.x2 % 8, 0, 'spline x2 snapped to 8');
    assert.equal(sp.y2 % 8, 0, 'spline y2 snapped to 8');
    assert.ok(sp.d.startsWith(`M${sp.x1} ${sp.y1}C`), 'spline path d matches snapped start');
  }

  // 4. data.vault: dv.Link uses chamfered path silhouette
  const vaultM = CASES.find(c => c.id === 'data.vault').valid();
  const { markup: vaultSvg } = mapContext(vaultM).buildView('v');
  const vaultDom = parseRegSvg(vaultSvg);
  const linkNode = vaultDom.querySelectorAll('.node[data-id]').find(el => el.getAttribute('data-id') === 'lnk');
  assert.ok(linkNode && linkNode.querySelectorAll('path.n-body').length === 1, 'dv.Link renders chamfered path.n-body');
  assert.equal(linkNode.querySelectorAll('rect.n-body').length, 0, 'dv.Link does not render rect.n-body');

  // 5. proc.idef0: multiple Controls & Mechanisms targeting same Function do not overlap
  const idefM = {
    schemaVersion: 2,
    nodes: [
      { id: 'i1', type: 'idef0.Input', label: 'Raw Material' },
      { id: 'c1', type: 'idef0.Control', label: 'ISO-2768 Tolerance' },
      { id: 'c2', type: 'idef0.Control', label: 'Extra Safety Policy' },
      { id: 'm1', type: 'idef0.Mechanism', label: 'CNC Lathe' },
      { id: 'm2', type: 'idef0.Mechanism', label: 'Master Operator' },
      { id: 'a1', type: 'idef0.Function', label: 'Machine Part', props: { nodeNumber: 'A1' } },
      { id: 'o1', type: 'idef0.Output', label: 'Finished Part' },
    ],
    edges: [
      { id: 'e1', type: 'idef0.InputArrow', from: 'i1', to: 'a1' },
      { id: 'e2', type: 'idef0.ControlArrow', from: 'c1', to: 'a1' },
      { id: 'e3', type: 'idef0.ControlArrow', from: 'c2', to: 'a1' },
      { id: 'e4', type: 'idef0.MechanismArrow', from: 'm1', to: 'a1' },
      { id: 'e5', type: 'idef0.MechanismArrow', from: 'm2', to: 'a1' },
      { id: 'e6', type: 'idef0.OutputArrow', from: 'a1', to: 'o1' },
    ],
    views: [{ id: 'v', title: 'Multi ICOM', diagram: 'proc.idef0', nodeIds: ['i1', 'c1', 'c2', 'm1', 'm2', 'a1', 'o1'] }],
  };
  const gIdef = layout(idefM, 'v');
  assert.deepEqual(overlapIssues(gIdef, 'proc.idef0'), [], 'proc.idef0 multi-Control/Mechanism must not overlap');
  assert.deepEqual(check(idefM, 'v').filter(x => x.message.includes('overlap')), [], 'proc.idef0 check() clean');

  // 6. proc.cmmn: quotes and selector metacharacters in node.id do not throw in scrub()
  const cmmnT = diagramOf({ diagram: 'proc.cmmn' });
  const cmmnM = {
    schemaVersion: 2,
    nodes: [
      { id: 'cp', type: 'cmmn.CasePlanModel', label: 'Case' },
      { id: 'n1" onclick="alert(1)', type: 'cmmn.HumanTask', label: 'Quoted Task', parent: 'cp' },
      { id: 'n2[0].bar', type: 'cmmn.Milestone', label: 'Bracket Milestone', parent: 'cp' },
    ],
    edges: [{ id: 'e1', type: 'cmmn.ExitSentry', from: 'n1" onclick="alert(1)', to: 'n2[0].bar' }],
    views: [{ id: 'v', title: 'CMMN Quotes', diagram: 'proc.cmmn', nodeIds: ['cp', 'n1" onclick="alert(1)', 'n2[0].bar'] }],
  };
  const cmmnBuilt = mapContext(cmmnM).buildView('v');
  const cmmnSvg = parseRegSvg(cmmnBuilt.markup);
  assert.doesNotThrow(() => {
    cmmnT.motion.scrub(cmmnSvg, cmmnBuilt.g, 0);
    cmmnT.motion.scrub(cmmnSvg, cmmnBuilt.g, 0.5);
    cmmnT.motion.scrub(cmmnSvg, cmmnBuilt.g, 1);
  }, 'proc.cmmn scrub must not throw on quotes in node.id');
  const qNode = cmmnSvg.querySelectorAll('.node[data-id]').find(el => el.getAttribute('data-id') === 'n1" onclick="alert(1)');
  assert.ok(qNode, 'quoted node found in SVG');
});
