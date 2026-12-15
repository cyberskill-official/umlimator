import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const req = createRequire(import.meta.url);

const SUBPATHS = [
  '.', './all', './core', './layout', './map', './analysis', './canvas', './page',
  './io', './sync', './uml', './sysml', './c4', './bpmn', './cloud', './data',
  './editorial', './ea', './sec', './charts', './ops', './strategy', './org',
  './tech', './sci', './sysml2',
  './ai', './fin', './cloudext', './devops', './proc', './charts2', './ux', './cs', './hw',
  './theme.css', './schema.json',
  './element', './markdown-it', './remark',
];

const EXPECTED_187_TYPES = [
  'map',
  'uml.class', 'uml.object', 'uml.package', 'uml.sequence', 'uml.communication',
  'uml.use-case', 'uml.activity', 'uml.state-machine', 'uml.interaction-overview',
  'uml.component', 'uml.deployment', 'uml.composite-structure', 'uml.profile', 'uml.timing', 'uml.information-flow',
  'er', 'flowchart', 'dfd',
  'c4.landscape', 'c4.context', 'c4.container', 'c4.component', 'c4.dynamic', 'c4.deployment',
  'sysml.requirement', 'sysml.block-definition', 'sysml.internal-block', 'sysml.parametric',
  'bpmn', 'mindmap', 'gcp', 'azure', 'aws',
  'ea.archimate', 'ea.capability-map', 'ea.it-state', 'ea.arch-delta', 'ea.control-stack', 'ea.rbac-matrix',
  'sec.threat-model', 'infra.k8s', 'infra.network', 'infra.rack',
  'data.medallion', 'data.dp-integration', 'data.db-schema', 'data.event-modeling', 'data.event-storming',
  'chart.sankey', 'chart.bar', 'chart.line', 'chart.scatter', 'chart.heatmap', 'chart.treemap', 'chart.waterfall', 'chart.unit-grid',
  'ops.swimlane', 'ops.service-blueprint', 'ops.gantt', 'ops.schedule-network', 'ops.kanban', 'ops.procedure',
  'strat.wardley', 'strat.quadrant', 'strat.radar', 'strat.polar', 'strat.journey', 'strat.story-map',
  'strat.causal-loop', 'strat.venn', 'strat.pyramid', 'strat.funnel',
  'org.chart', 'org.tree', 'org.nested',
  'tech.git-graph', 'tech.dependency', 'tech.packet', 'tech.wavedrom', 'tech.wireviz',
  'sci.sbgn', 'sci.axonometric', 'sci.exploded',
  'ed.timeline', 'ed.fishbone', 'ed.freeform', 'sysml.v2',
  // Phase 4 (99 new explicit types)
  'ai.agent-graph', 'ai.rag-pipeline', 'ai.nn-arch', 'ai.mlops', 'ai.context-budget', 'ai.eval-chart',
  'fin.entity-tree', 'fin.fund-flow',
  'sysml2.general', 'sysml2.interconnection', 'sys.stock-flow', 'sysml2.action-flow', 'sysml2.state-transition',
  'sysml2.sequence', 'sysml2.grid', 'sysml2.browser', 'sys.queuing',
  'cloud.oci', 'cloud.cloudflare', 'cloud.alibaba', 'cloud.cncf', 'cloud.hybrid', 'infra.floorplan',
  'devops.cicd', 'devops.traffic-mesh', 'dist.consensus', 'dist.streaming', 'devops.telemetry', 'devops.blast-radius',
  'sec.attack-tree', 'sec.attack-matrix', 'rel.fault-tree', 'sec.bowtie', 'sec.auth-flow', 'rel.event-tree',
  'sec.privacy-flow', 'sec.compliance-map',
  'data.dimensional', 'data.lineage', 'data.ontology', 'data.chen-er', 'data.vault', 'data.query-plan',
  'lean.vsm', 'proc.dmn', 'proc.petri-net', 'proc.sipoc', 'proc.cmmn', 'proc.epc', 'proc.idef0',
  'chart.donut', 'chart.boxplot', 'chart.pareto', 'chart.sunburst', 'chart.chord', 'chart.bullet',
  'chart.slope', 'chart.bump', 'chart.dumbbell',
  'chart.ridgeline', 'chart.upset', 'chart.calendar', 'chart.candlestick', 'chart.parallel',
  'chart.marimekko', 'chart.alluvial', 'chart.forest', 'chart.hexmap',
  'strat.canvas', 'strat.driver-tree', 'strat.roadmap', 'strat.vpc', 'strat.matrix-2x2', 'strat.five-forces',
  'strat.empathy-map', 'strat.double-diamond', 'strat.feature-matrix',
  'ux.wireframe', 'ux.sitemap', 'ed.concept-map', 'ed.argument-map',
  'cs.automata', 'cs.railroad', 'cs.memory', 'cs.data-struct', 'cs.ast', 'cs.kmap', 'cs.statechart',
  'hw.logic-gates', 'hw.schematic', 'ind.pid', 'ind.ladder', 'ind.fluid',
  'sci.network-graph', 'sci.phylo', 'math.markov', 'sci.chem', 'sci.math-plot', 'sci.genogram',
];

test('umlimator/core is zero-dep ESM with valid gzip-9 output and no network calls', () => {
  const pkg = JSON.parse(readFileSync(`${ROOT}package.json`, 'utf8'));
  assert.equal(pkg.dependencies, undefined, 'root package.json must have zero runtime dependencies');
  const coreBuf = readFileSync(`${ROOT}lib/umlimator-core.min.js`);
  const gzBytes = gzipSync(coreBuf, { level: 9 }).length;
  assert.ok(coreBuf.length > 0 && gzBytes > 0, `expected non-empty lib/umlimator-core.min.js, got ${gzBytes} gzip bytes`);
  assert.doesNotMatch(coreBuf.toString('utf8'), /fetch\(|XMLHttpRequest/);
});

test('every package.json subpath export resolves and imports cleanly', async () => {
  for (const sub of SUBPATHS) {
    const spec = sub === '.' ? '@cyberskill/umlimator' : `@cyberskill/umlimator/${sub.slice(2)}`;
    const resolved = req.resolve(spec);
    assert.ok(statSync(resolved).isFile(), `${spec} resolved file missing: ${resolved}`);
    if (resolved.endsWith('.js')) {
      const mod = await import(pathToFileURL(resolved).href); // a URL: import() takes no bare Windows path (d:\...)
      assert.ok(mod && typeof mod === 'object', `${spec} did not import as an object`);
    }
  }
});

test('umlimator/core throws descriptive Error on sync layout before map/layout loaded, and auto-loads in layoutAsync', async () => {
  // Run in fresh isolated Node process so sibling imports from other tests do not pre-load ./map
  const script = `
    import assert from 'node:assert/strict';
    const core = await import('@cyberskill/umlimator/core');
    const m = { nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b' }], views: [{ id: 'v', nodeIds: ['a', 'b'] }] };
    assert.throws(() => core.layout(m, 'v'), /requires.*map.*layout/i);
    const g = await core.layoutAsync(m, 'v');
    assert.equal(g.nodes.length, 2);
    const g2 = core.layout(m, 'v');
    assert.equal(g2.nodes.length, 2);
    for (const d of ['ea.archimate', 'sec.threat-model', 'data.medallion', 'chart.sankey', 'ops.kanban', 'strat.wardley', 'strat.causal-loop', 'strat.venn', 'strat.pyramid', 'strat.funnel', 'strat.loop-venn-pyramid', 'org.chart', 'tech.git-graph', 'sci.sbgn', 'sysml.v2', 'uml.class', 'sysml.requirement', 'c4.context', 'bpmn', 'aws', 'ai.agent-graph', 'ai.eval-chart', 'fin.entity-tree', 'cloud.oci', 'infra.floorplan', 'devops.cicd', 'lean.vsm', 'chart.ridgeline', 'ux.wireframe', 'ed.concept-map', 'cs.automata', 'hw.logic-gates']) {
      await core.loadDiagramPack(d);
      assert.ok(core.diagramOf({ diagram: d }), 'pack loaded for ' + d);
    }
  `;
  execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: ROOT, stdio: 'pipe' });
});

test('lib/umlimator-all.js exposes all 187 diagram types (+ alias), 7 Mermaid writers, I/O, sync, diagnose, splitView, layoutAsync, and overlay wiring', async () => {
  const all = await import('../lib/umlimator-all.js');
  const { diagramOf } = await import('data:text/javascript;base64,' + Buffer.from(
    readFileSync(new URL('../lib/umlimator-all.js', import.meta.url), 'utf8') + '\nexport { diagramOf };\n',
  ).toString('base64'));
  assert.equal(EXPECTED_187_TYPES.length, 187);
  for (const t of [...EXPECTED_187_TYPES, 'strat.loop-venn-pyramid']) {
    assert.ok(diagramOf({ diagram: t }), `missing registered diagram type ${t}`);
  }
  const requiredExports = [
    'layoutAsync', 'registerLayoutEngine', 'getLayoutEngine', 'listLayoutEngines',
    'loadDiagramPack', 'diagnose', 'splitView', 'diagnosisOverlayProvider', 'registerOverlayProvider', 'LodRenderer',
    'writeMermaidClass', 'writeMermaidEr', 'writeMermaidFlowchart', 'writeMermaidMindmap',
    'writeMermaidRequirement', 'writeMermaidSequence', 'writeMermaidState',
    'readDrawio', 'writeDrawio', 'readExcalidraw', 'writeExcalidraw',
    'readPlantUml', 'writePlantUml', 'readArchimateXml', 'writeArchimateXml', 'readXmi', 'writeXmi',
    'syncModel', 'extractTerraform', 'extractK8sHelm', 'extractOpenApi', 'extractAsyncApi',
    'extractGraphql', 'extractProto', 'extractSql', 'normalizeObserved', 'exportSqlDdl',
  ];
  for (const name of requiredExports) {
    assert.ok(all[name] != null, `lib/umlimator-all.js missing export ${name}`);
  }
  const m = {
    schemaVersion: 3,
    nodes: [
      { id: 'web', label: 'Web', kind: 'frontend' },
      { id: 'api', label: 'API', kind: 'backend' },
      { id: 'db', label: 'DB', kind: 'database' },
    ],
    edges: [{ id: 'e1', from: 'web', to: 'api' }, { id: 'e2', from: 'api', to: 'db' }],
    views: [{ id: 'v', nodeIds: ['web', 'api', 'db'] }],
  };
  const diag = all.diagnose(m, 'v');
  assert.ok(typeof diag.score === 'number' && diag.spofs.some(s => s.id === 'api'));
  const gAsync = await all.layoutAsync(m, 'v');
  assert.equal(gAsync.nodes.length, 3);
  const split = all.splitView(m, 'v', { maxNodes: 2 });
  assert.ok(split.views.length >= 2);
});

test('tools/sbom.mjs emits valid CycloneDX 1.5 and SPDX 2.3 JSON', () => {
  const cdx = JSON.parse(execFileSync(process.execPath, ['tools/sbom.mjs', '--format', 'cyclonedx'], { cwd: ROOT, encoding: 'utf8' }));
  assert.equal(cdx.bomFormat, 'CycloneDX');
  assert.equal(cdx.specVersion, '1.5');
  assert.ok(cdx.components.length >= 7);
  const spdx = JSON.parse(execFileSync(process.execPath, ['tools/sbom.mjs', '--format', 'spdx'], { cwd: ROOT, encoding: 'utf8' }));
  assert.equal(spdx.spdxVersion, 'SPDX-2.3');
  assert.ok(spdx.packages.some(p => p.name === '@cyberskill/umlimator'));
  assert.ok(spdx.packages.some(p => p.name === '@cyberskill/umlimator-hub'));
});

test('tools/wcag-audit.mjs passes WCAG 2.2 AA & AAA primary text across all 6 skins × light/dark and SVG a11y hooks', () => {
  const out = JSON.parse(execFileSync(process.execPath, ['tools/wcag-audit.mjs', '--json'], { cwd: ROOT, encoding: 'utf8' }));
  assert.equal(out.ok, true, JSON.stringify(out.failures));
  assert.equal(out.results.length, 14);
  assert.ok(out.results.every(r => r.aa && r.aaaPrimaryText));
});

test('lib/umlimator.schema.json is draft 2020-12 covering schemaVersion 1|2|3, v3 fields, and 187+ diagram types', () => {
  const schema = JSON.parse(readFileSync(`${ROOT}lib/umlimator.schema.json`, 'utf8'));
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.deepEqual(schema.properties.schemaVersion.enum, [1, 2, 3]);
  for (const k of ['brand', 'grid', 'layoutEngine', 'budget', 'skin', 'collab', 'policy']) {
    assert.ok(schema.properties[k], `schema missing v3 root property ${k}`);
  }
  assert.ok(schema.$defs.view.properties.diagram.examples.length >= 187);
  execFileSync(process.execPath, ['tools/generate-schema.mjs', '--check'], { cwd: ROOT, stdio: 'pipe' });
});
