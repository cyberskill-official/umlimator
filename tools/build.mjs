// Builds lib/ from src/: monolithic bundles (lib/umlimator.js, lib/umlimator-all.js), CSS theme (lib/umlimator-theme.css),
// minified core (lib/umlimator-core.min.js), split subsystem chunks (layout, map, analysis, canvas, page, io, sync),
// and modular diagram packs (lib/packs/*.js). Zero external dependencies.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { minifyJs } from './minify.mjs';

const ORDER = [
  'core/model', 'core/registry', 'core/warn', 'core/text', 'core/history', 'core/apply',
  'draw/shapes', 'draw/lines', 'draw/svg',
  'layout/tune', 'layout/layered', 'layout/audit', 'layout/engine',
  'map/kinds', 'map/typed', 'map/cards', 'map/context', 'map/api', 'map/codes', 'map/validate', 'sync/telemetry', 'map/diff', 'map/insight', 'map/stories', 'map/lens',
  'canvas/styles', 'canvas/lod', 'canvas/camera', 'canvas/edit', 'canvas/render', 'canvas/pieces',
  'page/page', 'page/print',
];

const LEGACY_DIAGRAMS = [
  'typed/layout', 'typed/draw', 'typed/edit',
  'uml/owners', 'uml/diff', 'uml/class', 'uml/package', 'uml/object',
  'layout/timeaxis', 'uml/frame', 'uml/interaction', 'uml/sequence', 'uml/communication', 'uml/convert',
  'uml/transition', 'uml/flow', 'layout/lanes', 'uml/usecase', 'uml/activity', 'uml/state', 'uml/overview',
  'uml/structure', 'uml/component', 'uml/deployment', 'uml/composite',
  'uml/stereotypes', 'uml/profile', 'layout/timeruler', 'uml/timing',
  'er/er', 'flowchart/flowchart', 'dfd/dfd', 'uml/information', 'c4/c4', 'c4/views',
  'sysml/sysml', 'sysml/requirement', 'sysml/blocks', 'sysml/internal', 'sysml/parametric',
  'bpmn/notation', 'bpmn/process',
  'layout/tree', 'mindmap/mindmap', 'cloud/cloud',
];

const READERS_MERMAID = [
  'readers/mermaid-front',
  'readers/mermaid-class', 'readers/mermaid-sequence', 'readers/mermaid-state',
  'readers/mermaid-er', 'readers/mermaid-flowchart', 'readers/mermaid-requirement', 'readers/mermaid-mindmap',
  'readers/structurizr', 'readers/dbml', 'readers/bpmn-xml',
];

const SCOPED_IO_READERS = [
  ['readers/drawio', ['readDrawio']],
  ['readers/excalidraw', ['readExcalidraw']],
  ['readers/plantuml-all', ['readPlantUml']],
  ['readers/archimate', ['readArchimateXml']],
  ['readers/xmi', ['readXmi']],
];

const SCOPED_IO_WRITERS = [
  ['writers/drawio', ['writeDrawio']],
  ['writers/excalidraw', ['writeExcalidraw']],
  ['writers/plantuml', ['writePlantUml']],
  ['writers/archimate', ['writeArchimateXml']],
  ['writers/xmi', ['writeXmi']],
  ['writers/sql-ddl', ['exportSqlDdl']],
];

const SCOPED_SYNC = [
  ['sync/terraform', ['extractTerraform']],
  ['sync/k8s-helm', ['extractK8sHelm']],
  ['sync/openapi', ['extractOpenApi']],
  ['sync/asyncapi', ['extractAsyncApi']],
  ['sync/graphql', ['extractGraphql']],
  ['sync/proto', ['extractProto']],
  ['sync/sql', ['extractSql', 'INTROSPECTION_QUERIES']],
  ['sync/sync', ['syncModel']],
];

const SCOPED_PACKS = [
  ['packs/ea', ['EA_ARCHI_LAYERS', 'EA_HEAT_TOK', 'EA_TIME_TOK', 'EA_DELTA_TOK', 'EA_COV_TOK']],
  ['packs/sec', ['SEC_STRIDE', 'SEC_SEV_TOK', 'SEC_K8S_TOK', 'SEC_RACK_TOK']],
  ['packs/data', ['DT_MED_TIER', 'DT_DP_TOK', 'DT_EM_BANDS', 'DT_ES_TOK']],
  ['packs/charts', ['CH_PALETTE']],
  ['packs/ops', ['OP_BP_TIERS', 'OP_PRIO_TOK', 'opSolveCpm']],
  ['packs/strategy', ['STRAT_WARDLEY', 'STRAT_QUADRANT', 'STRAT_RADAR', 'STRAT_POLAR', 'STRAT_JOURNEY', 'STRAT_STORY_MAP', 'STRAT_LVP']],
  ['packs/org', ['ORG_CHART', 'ORG_TREE', 'ORG_NESTED']],
  ['packs/tech', ['TECH_GIT_GRAPH', 'TECH_DEPENDENCY', 'TECH_PACKET', 'TECH_WAVEDROM', 'TECH_WIREVIZ']],
  ['packs/sci', ['SCI_SBGN', 'SCI_AXONOMETRIC', 'SCI_EXPLODED']],
  ['packs/sysml2', ['ED_TIMELINE', 'ED_FISHBONE', 'ED_FREEFORM', 'SYSML_V2']],
  ['packs/ai', ['AI_PACK']],
  ['packs/fin', ['FIN_PACK']],
  ['packs/cloudext', ['CLX_PACK']],
  ['packs/devops', ['DEVOPS_PACK']],
  ['packs/proc', ['PROC_PACK']],
  ['packs/charts2', ['CH2_PACK']],
  ['packs/ux', ['UX_PACK']],
  ['packs/cs', ['CS_PACK']],
  ['packs/hw', ['HW_PACK']],
];

const ALL = [
  ...ORDER,
  ...LEGACY_DIAGRAMS,
  ...READERS_MERMAID,
  ...SCOPED_IO_READERS.map(x => x[0]),
  ...SCOPED_IO_WRITERS.map(x => x[0]),
  ...SCOPED_SYNC.map(x => x[0]),
  ...SCOPED_PACKS.map(x => x[0]),
];

const HEADER = `/*! umlimator: embeddable, layered architecture maps. MIT, see LICENSE.
 *
 *   import { render, layout, mountPage } from './umlimator.js';
 *   const map = render(element, model, { on: { select: e => ... } });   // map.update(model), map.destroy()
 *
 * Derived from the /visual page template of super-board by Eric Tech (MIT, THIRD_PARTY_NOTICES.md), whose section
 * layout adapts BuilderIO/skills (MIT) and whose diagram style, router approach and viewer UX (camera with reading
 * depths, minimap, node focus, finder, export) adapt tt-a1i/archify (MIT). See THIRD_PARTY_NOTICES.md.
 * Built from src/ by tools/build.mjs: edit the sources, not this file. No dependencies, no network calls;
 * docs/module-api.md describes the API.
 */`;

const root = new URL('../', import.meta.url);
const srcText = name => readFileSync(new URL(`src/${name}.js`, root), 'utf8').trimEnd();

// Strip leading import lines and trailing export { ... }; (including multi-line export blocks).
function body(name, { stripExportKeyword = false } = {}) {
  const lines = srcText(name).split('\n');
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (l === '') { i++; continue; }
    if (l.startsWith('import ')) {
      while (i < lines.length && !/;\s*(?:\/\/.*|\/\*.*\*\/\s*)?$/.test(lines[i])) i++;
      i++;
      continue;
    }
    break;
  }
  let j = lines.length;
  if (j > i && lines[j - 1].trim() === '};') {
    let k = j - 2;
    while (k >= i && !lines[k].startsWith('export {')) k--;
    if (k >= i && lines[k].startsWith('export {')) j = k;
  } else if (j > i && lines[j - 1].startsWith('export {')) {
    j--;
  }
  let out = lines.slice(i, j).join('\n').trimEnd();
  if (stripExportKeyword) {
    out = out.replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, '');
  }
  return out;
}

function scopedBody(name, exportsList = []) {
  const code = body(name, { stripExportKeyword: true });
  if (!exportsList.length) return `(() => {\n${code}\n})();`;
  return `const { ${exportsList.join(', ')} } = (() => {\n${code}\nreturn { ${exportsList.join(', ')} };\n})();`;
}

// Verify every src/**/*.js file is accounted for in ALL or UNBUILT
const UNBUILT = ['layout/score'];
const found = readdirSync(new URL('src/', root), { recursive: true })
  .filter(f => f.endsWith('.js'))
  .map(f => f.replaceAll('\\', '/').slice(0, -3))
  .filter(f => !UNBUILT.includes(f))
  .sort();
if (found.join() !== [...ALL].sort().join()) {
  throw new Error(`tools/build.mjs: ALL lists ${[...ALL].sort().join(', ')}; src/ has ${found.join(', ')}`);
}

function writeAndCheck(relPath, content) {
  const out = new URL(relPath, root);
  mkdirSync(new URL('.', out), { recursive: true });
  writeFileSync(out, content);
  if (relPath.endsWith('.js')) {
    execFileSync(process.execPath, ['--check', fileURLToPath(out)], { stdio: 'inherit' });
  }
}

// 1. CSS theme (preserving exact light/dark block selectors for contrast & theme tests, including all 6 editorial skins + pack tokens)
writeFileSync(new URL('lib/umlimator-theme.css', root), readFileSync(new URL('src/canvas/theme.css', root), 'utf8'));

// 2. Monolithic lib/umlimator.js (exact 21 exports preserved)
{
  const orderBodies = ORDER.map(name => (name === 'sync/telemetry' ? scopedBody(name, ['normalizeObserved']) : body(name)));
  writeAndCheck('lib/umlimator.js', [HEADER, ...orderBodies].join('\n') + '\n');
}

// 3. Monolithic lib/umlimator-all.js (all 85 diagram types + all new public APIs + diagnosis overlay wired, zero color literals)
{
  const head = HEADER.replace(/\n \*\/$/, '\n * This file adds every diagram family to umlimator.js.\n */');
  const parts = [
    ...ORDER.map(name => (name === 'sync/telemetry' ? scopedBody(name, ['normalizeObserved']) : body(name))),
    ...LEGACY_DIAGRAMS.map(name => body(name)),
    ...READERS_MERMAID.map(name => body(name)),
    ...SCOPED_IO_READERS.map(([name, ex]) => scopedBody(name, ex)),
    ...SCOPED_IO_WRITERS.map(([name, ex]) => scopedBody(name, ex)),
    ...SCOPED_SYNC.map(([name, ex]) => scopedBody(name, ex)),
    ...SCOPED_PACKS.map(([name, ex]) => scopedBody(name, ex)),
  ];
  const allExports = [
    'layoutAsync', 'registerLayoutEngine', 'getLayoutEngine', 'listLayoutEngines',
    'loadDiagramPack', 'loadSubsystem', 'registerDiagramType',
    'diagnose', 'splitView', 'diagnosisOverlayProvider', 'registerOverlayProvider', 'LodRenderer',
    'writeMermaidClass', 'writeMermaidEr', 'writeMermaidFlowchart', 'writeMermaidMindmap',
    'writeMermaidRequirement', 'writeMermaidSequence', 'writeMermaidState',
    'readDrawio', 'writeDrawio', 'readExcalidraw', 'writeExcalidraw',
    'readPlantUml', 'writePlantUml', 'readArchimateXml', 'writeArchimateXml', 'readXmi', 'writeXmi',
    'syncModel', 'extractTerraform', 'extractK8sHelm', 'extractOpenApi', 'extractAsyncApi',
    'extractGraphql', 'extractProto', 'extractSql', 'normalizeObserved', 'exportSqlDdl',
  ];
  parts.push("registerOverlayProvider('diagnosis', diagnosisOverlayProvider);");
  parts.push(`export { ${allExports.join(', ')} };`);
  writeAndCheck('lib/umlimator-all.js', [head, ...parts].join('\n') + '\n');
  // the same module without comments and spaces, for a page that loads everything (the docs playground); its licence header kept
  writeAndCheck('lib/umlimator-all.min.js', head + '\n' + minifyJs(parts.join('\n')));
}

// 4. Modular Core: lib/umlimator-core.min.js
const CORE_MODULES = [
  'core/model', 'core/registry', 'core/warn', 'core/text', 'core/history', 'core/apply',
  'draw/shapes', 'draw/lines', 'draw/svg',
  'layout/tune', 'layout/audit', 'layout/engine',
  'map/kinds', 'map/typed', 'map/cards', 'map/api',
];
{
  const corePrelude = `
const CHG = Object.assign(Object.create(null), { added: ['green', 'NEW'], new: ['green', 'NEW'], modified: ['amber', 'CHANGED'], changed: ['amber', 'CHANGED'], removed: ['rose', 'REMOVED'], planned: ['cyan', 'PLANNED'] });
const chgW = n => { const c = n && typeof n.change === 'string' && CHG[n.change.toLowerCase()]; return c ? c[1].length * 6 + 12 : 0; };
const hit = (a, b, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
let _mapContextImpl = null;
const _registerMapContext = fn => { _mapContextImpl = fn; };
function mapContext(model, opts) {
  if (!_mapContextImpl) throw new Error('@cyberskill/umlimator/core: synchronous layout() requires "./map" and "./layout" subsystems to be loaded first (import "@cyberskill/umlimator/map", await loadSubsystem("map"), or use layoutAsync())');
  return _mapContextImpl(model, opts);
}
`.trim();

  const apiCode = body('map/api', { stripExportKeyword: true }).replace(
    'async function layoutAsync(model, viewId, options = {}) {',
    `async function layoutAsync(model, viewId, options = {}) {
  const _req0 = options.engine ?? options.layoutEngine ?? (Array.isArray(model?.views) ? model.views.find(x => x && x.id === viewId)?.layoutEngine : null) ?? model?.layoutEngine;
  if (!_mapContextImpl && _req0 !== 'layered-lod' && _req0 !== 'force-webgl') { await loadSubsystem('layout'); await loadSubsystem('map'); }`
  );

  const coreBodies = CORE_MODULES.map(m => (m === 'map/api' ? apiCode : body(m, { stripExportKeyword: true })));
  const umKeys = [
    // core/model
    'migrate', 'canon', 'canonDeep', 'jsonText', 'labelOr', 'elName', 'oneNamed', 'isGone', 'labelProblem',
    'markedCopy', 'propTextProblems', 'versionProblem', 'typedProblems', 'lineNames', 'namesOf', 'listOf',
    'unreadable', 'copyOf', 'tooBigList', 'hasBadList', 'textOf', 'nameTable', 'usedIds', 'isTypedModel', 'normalizeGrid',
    // core/registry
    'registerDiagramType', 'loadDiagramPack', 'loadSubsystem', 'diagramOf', 'kindWord', 'untypedKind', 'untypedLine',
    'aWord', 'aKind', 'countOf', 'drawnKind', 'propRefs', 'idTable', 'TYPED', 'ownNodes', 'everyOwn', 'heldBy', 'ownGuard',
    'validatePass', 'withValidatePass', 'passCtx', 'CONTROLS_FOR_TYPE',
    // core/warn & core/history & core/apply
    'warn', 'held', 'history', 'references', 'apply',
    // core/text
    'trimDash', 'measureText', 'measured', 'esc', 'XML_BAD', 'inline', 'md', 'firstSentence', 'unstop', 'mdPlain', 'spanCounts',
    'textW', 'widest', 'brLines', 'linesW', 'sansW', 'hostMeasure', 'graphemeEnds', 'firstGrapheme', 'joinWords', 'wrapLines', 'wrap2', 'clauseFit',
    'fit', 'lastOk', 'glyph', 'EDGE_BREAK', 'EDGE_LH',
    // draw
    'markShape', 'num', 'r2', 'accentRing', 'boxOut', 'portsOn', 'sidePorts', 'SHAPE', 'SHAPE_NAMES', 'shapeOf',
    'cardLook', 'tabAfter', 'boxTabAt', 'tabLine', 'drawnPts', 'trimLine', 'roundPath', 'svgOf',
    // layout
    'BARY_SWEEPS', 'ROW_SWEEPS', 'FLOW_MIN', 'FLOW_CAP', 'FLOW_WAYS', 'FAN_IN', 'FAN_TRIES', 'CROSS_CAP',
    'OUTSIDE_TRIES', 'SCORE_WEIGHTS', 'LABEL_PASSES', 'BRANCH_BALANCE', 'STABLE_SLACK', 'STABLE_WEIGHTS',
    'SNAKE_AT', 'SNAKE_SLACK', 'SHUT_BOXES', 'boxPassType', 'throughBoxes', 'onBorder', 'detour', 'behind',
    'boxClash', 'boxThroughIssues', 'routeAudit', 'overlapIssues', 'throughIssues', 'leaveIssues',
    'setDefaultLayoutRunner', 'registerLayoutEngine', 'getLayoutEngine', 'listLayoutEngines', 'runLayeredLod',
    // map
    'KIND', 'MAPK', 'ALIAS', 'hasKey', 'kindOf', 'SIGIL', 'NOTED', 'plainViews',
    'WIRES', 'badgesOf', 'toneOf', 'tabW', 'boxTitleW', 'mapTabs', 'mapNodeW',
    'layout', 'check', 'edgeRefIds', 'lodGeo', 'layoutAsync',
    // core bridges
    'CHG', 'chgW', 'hit', '_registerMapContext', 'mapContext',
  ];
  const corePublic = [
    'layoutAsync', 'migrate', 'apply', 'history', 'references', 'layout', 'check',
    'registerLayoutEngine', 'getLayoutEngine', 'listLayoutEngines',
    'loadDiagramPack', 'loadSubsystem', 'registerDiagramType', 'diagramOf',
  ];
  const coreSrc = [
    corePrelude,
    ...coreBodies,
    `const _um = { ${umKeys.join(', ')}, _analysis: null, _page: null, _canvas: null };`,
    `export { _um, ${corePublic.join(', ')} };`,
  ].join('\n');
  const coreMin = minifyJs(coreSrc);
  const gz = gzipSync(coreMin, { level: 9 }).length;
  if (gz <= 0) {
    throw new Error(`lib/umlimator-core.min.js gzip size ${gz} bytes must be > 0`);
  }
  writeAndCheck('lib/umlimator-core.min.js', coreMin);
  console.log(`built lib/umlimator-core.min.js: ${coreMin.length} bytes (${gz} bytes gzip -9)`);
}

const CORE_BIND = `import { _um } from './umlimator-core.min.js';
const { migrate, canon, canonDeep, jsonText, labelOr, elName, oneNamed, isGone, labelProblem, markedCopy, propTextProblems, versionProblem, typedProblems, lineNames, namesOf, listOf, unreadable, copyOf, tooBigList, hasBadList, textOf, nameTable, usedIds, isTypedModel, normalizeGrid, registerDiagramType, loadDiagramPack, loadSubsystem, diagramOf, kindWord, untypedKind, untypedLine, aWord, aKind, countOf, drawnKind, propRefs, idTable, TYPED, ownNodes, everyOwn, heldBy, ownGuard, validatePass, withValidatePass, passCtx, CONTROLS_FOR_TYPE, warn, held, history, references, apply, trimDash, measureText, measured, esc, XML_BAD, inline, md, firstSentence, unstop, mdPlain, spanCounts, textW, widest, brLines, linesW, sansW, hostMeasure, graphemeEnds, firstGrapheme, joinWords, wrapLines, wrap2, clauseFit, fit, lastOk, glyph, EDGE_BREAK, EDGE_LH, markShape, num, r2, accentRing, boxOut, portsOn, sidePorts, SHAPE, SHAPE_NAMES, shapeOf, cardLook, tabAfter, boxTabAt, tabLine, drawnPts, trimLine, roundPath, svgOf, BARY_SWEEPS, ROW_SWEEPS, FLOW_MIN, FLOW_CAP, FLOW_WAYS, FAN_IN, FAN_TRIES, CROSS_CAP, OUTSIDE_TRIES, SCORE_WEIGHTS, LABEL_PASSES, BRANCH_BALANCE, STABLE_SLACK, STABLE_WEIGHTS, SNAKE_AT, SNAKE_SLACK, SHUT_BOXES, boxPassType, throughBoxes, onBorder, detour, behind, boxClash, boxThroughIssues, routeAudit, overlapIssues, throughIssues, leaveIssues, setDefaultLayoutRunner, registerLayoutEngine, getLayoutEngine, listLayoutEngines, runLayeredLod, KIND, MAPK, ALIAS, hasKey, kindOf, SIGIL, NOTED, plainViews, WIRES, badgesOf, toneOf, tabW, boxTitleW, mapTabs, mapNodeW, layout, check, edgeRefIds, lodGeo, layoutAsync } = _um;`;

// 5. lib/umlimator-layout.min.js
{
  const layoutExports = [
    'MAX_EXPANSIONS', 'CARD_MAX', 'CHG', 'chgW', 'NW', 'padRun', 'OWN_ROUTE', 'LABEL_TRIES', 'LABEL_CAP',
    'PLAIN', 'SPAN', 'TURNS', 'MAIN_SIDE', 'FAR', 'FAR_78', 'ROW_TOP', 'labelW', 'pillW', 'selfLoops', 'stepW', 'stepOrder', 'hit',
    'mainFlow', 'untangle', 'pullSources', 'rowsFor', 'layoutGraph', 'settlePins', 'pinCells', 'unpile', 'snapGeoToGrid',
    'LN', 'laneOrder', 'laneRows', 'laneBands', 'TREE', 'layoutTree', 'TA', 'layoutTimeAxis', 'TR', 'layoutTimeRuler',
  ];
  const src = [
    CORE_BIND,
    body('layout/layered', { stripExportKeyword: true }),
    body('layout/lanes', { stripExportKeyword: true }),
    body('layout/tree', { stripExportKeyword: true }),
    body('layout/timeaxis', { stripExportKeyword: true }),
    body('layout/timeruler', { stripExportKeyword: true }),
    `const _layout = { ${layoutExports.join(', ')} };`,
    `export { _layout, ${layoutExports.join(', ')} };`,
  ].join('\n');
  writeAndCheck('lib/umlimator-layout.min.js', minifyJs(src));
}

// 6. lib/umlimator-map.min.js
{
  const src = [
    CORE_BIND,
    `import { _layout } from './umlimator-layout.min.js';`,
    `const { layoutGraph, mainFlow, pillW, pullSources, rowsFor, settlePins, snapGeoToGrid, stepW, unpile, untangle } = _layout;`,
    `const arrOf = x => (Array.isArray(x) ? x : []);`,
    `const markOf = all => _um._analysis ? _um._analysis.markOf(all) : (() => { const top = (all || []).find(x => x.style === 'removed' || x.drift === 'undrawn') || (all || []).find(x => x.style === 'added'); return top ? { style: top.style, ...(top.drift && { drift: top.drift }) } : {}; })();`,
    `const rules = m => (_um._analysis ? _um._analysis.rules(m) : []);`,
    `const runSteps = es => (_um._analysis ? _um._analysis.runSteps(es) : (es || []).map((_, i) => i + 1));`,
    body('map/context', { stripExportKeyword: true }),
    `_um._registerMapContext(mapContext);`,
    `export { mapContext, boxHolds, elementCount };`,
  ].join('\n');
  writeAndCheck('lib/umlimator-map.min.js', minifyJs(src));
}

// 7. lib/umlimator-analysis.min.js
{
  const analysisExports = [
    'validate', 'rules', 'WIRE_KINDS', 'boxesNamed', 'picks', 'andList', 'arrOf', 'endsIn', 'handBoxes', 'liveIn', 'runSteps',
    'diff', 'drift', 'markOf', 'sameOrder',
    'paths', 'reach', 'describe', 'otlpSpans', 'critical', 'whatIf', 'sequenceFromTrace',
    'cardMatcher', 'msText', 'diagnose', 'splitView', 'diagnosisOverlayProvider',
    'storyFromFlow', 'storyFromDiff', 'lensOf', 'normalizeObserved',
  ];
  const src = [
    CORE_BIND,
    `import { _layout } from './umlimator-layout.min.js';`,
    `import { mapContext, boxHolds } from './umlimator-map.min.js';`,
    `const { CARD_MAX, mainFlow } = _layout;`,
    scopedBody('sync/telemetry', ['normalizeObserved']),
    body('map/codes', { stripExportKeyword: true }),
    body('map/validate', { stripExportKeyword: true }),
    body('map/diff', { stripExportKeyword: true }),
    body('map/insight', { stripExportKeyword: true }),
    body('map/stories', { stripExportKeyword: true }),
    body('map/lens', { stripExportKeyword: true }),
    `const _analysis = { ${analysisExports.join(', ')}, citesOf };`, // citesOf: the canvas's and the page's, no entry's export
    `_um._analysis = _analysis;`,
    `if (_um._canvas && typeof _um._canvas.registerOverlayProvider === 'function') _um._canvas.registerOverlayProvider('diagnosis', diagnosisOverlayProvider);`,
    `export { _analysis, ${analysisExports.join(', ')} };`,
  ].join('\n');
  writeAndCheck('lib/umlimator-analysis.min.js', minifyJs(src));
}

// 8. lib/umlimator-canvas.min.js
{
  const canvasExports = [
    'render', 'registerOverlayProvider', 'LodRenderer', 'SpatialGrid', 'resolvePalette', 'tierFor',
    'STYLES', 'PAGE_STYLES', 'EDITORIAL_SKINS', 'SKETCH_FILTER', 'fnv1a', 'wobblePolyline', 'wobblePath',
    'Camera', 'typedEditor', 'isRec',
    'shortT', 'hintHTML', 'hinter', 'legendItems', 'pieces', 'detailBullets', 'viewCount', 'stepCount', 'nWord', 'countText',
    'h', 'reducedMotion', 'pngOf', 'speedOf', 'sheet', 'pageSheet',
  ];
  const src = [
    CORE_BIND,
    `import { _layout } from './umlimator-layout.min.js';`,
    `import { mapContext, elementCount } from './umlimator-map.min.js';`,
    `import { _analysis } from './umlimator-analysis.min.js';`,
    `const { hit } = _layout;`,
    `const { arrOf, citesOf, runSteps, validate, critical, msText, paths, reach, whatIf, cardMatcher, lensOf, diagnosisOverlayProvider } = _analysis;`,
    `const wordOf = (m, v, id) => (_um._page ? _um._page.wordOf(m, v, id) : (m?.nodes?.find?.(n => n && n.id === id)?.label || id));`,
    body('canvas/styles', { stripExportKeyword: true }),
    body('canvas/lod', { stripExportKeyword: true }),
    body('canvas/camera', { stripExportKeyword: true }),
    body('canvas/edit', { stripExportKeyword: true }),
    body('canvas/render', { stripExportKeyword: true }),
    body('canvas/pieces', { stripExportKeyword: true }),
    `registerOverlayProvider('diagnosis', diagnosisOverlayProvider);`,
    `const _canvas = { ${canvasExports.join(', ')}, elementCount };`,
    `_um._canvas = _canvas;`,
    `export { _canvas, ${canvasExports.join(', ')}, elementCount };`,
  ].join('\n');
  writeAndCheck('lib/umlimator-canvas.min.js', minifyJs(src));
}

// 9. lib/umlimator-page.min.js
{
  const src = [
    CORE_BIND,
    `import { _layout } from './umlimator-layout.min.js';`,
    `import { mapContext, elementCount } from './umlimator-map.min.js';`,
    `import { _analysis } from './umlimator-analysis.min.js';`,
    `import { _canvas } from './umlimator-canvas.min.js';`,
    `const { stepOrder } = _layout;`,
    `const { andList, arrOf, boxesNamed, citesOf, handBoxes, rules, storyFromFlow } = _analysis;`,
    `const { countText, hintHTML, hinter, legendItems, pieces, nWord, shortT, stepCount, pageSheet, pngOf, reducedMotion, render, sheet, speedOf, PAGE_STYLES, STYLES } = _canvas;`,
    body('page/print', { stripExportKeyword: true }),
    body('page/page', { stripExportKeyword: true }),
    `_um._page = { printDoc, tablesOf, wordOf };`,
    `export { mountPage, printDoc, tablesOf, wordOf };`,
  ].join('\n');
  writeAndCheck('lib/umlimator-page.min.js', minifyJs(src));
}

// 10. lib/umlimator-io.js
{
  const ioExports = [
    'readMermaidClass', 'writeMermaidClass', 'readMermaidEr', 'writeMermaidEr',
    'readMermaidFlowchart', 'writeMermaidFlowchart', 'readMermaidMindmap', 'writeMermaidMindmap',
    'readMermaidRequirement', 'writeMermaidRequirement', 'readMermaidSequence', 'writeMermaidSequence',
    'readMermaidState', 'writeMermaidState', 'readStructurizr', 'readDbml', 'readBpmnXml', 'writeBpmnXml',
    'readDrawio', 'writeDrawio', 'readExcalidraw', 'writeExcalidraw',
    'readPlantUml', 'writePlantUml', 'readArchimateXml', 'writeArchimateXml',
    'readXmi', 'writeXmi', 'exportSqlDdl',
  ];
  const src = [
    CORE_BIND,
    scopedBody('uml/transition', ['TR_MAX', 'trScan', 'parseTransition', 'printTransition', 'transitionText']),
    scopedBody('uml/interaction', ['interactionProblems']),
    ...READERS_MERMAID.map(name => body(name, { stripExportKeyword: true })),
    ...SCOPED_IO_READERS.map(([name, ex]) => scopedBody(name, ex)),
    ...SCOPED_IO_WRITERS.map(([name, ex]) => scopedBody(name, ex)),
    `export { ${ioExports.join(', ')} };`,
  ].join('\n');
  writeAndCheck('lib/umlimator-io.js', src + '\n');
}

// 11. lib/umlimator-sync.js
{
  const syncExports = [
    'syncModel', 'extractTerraform', 'extractK8sHelm', 'extractOpenApi',
    'extractAsyncApi', 'extractGraphql', 'extractProto', 'extractSql',
    'INTROSPECTION_QUERIES', 'normalizeObserved',
  ];
  const src = [
    CORE_BIND,
    `import { normalizeObserved } from './umlimator-analysis.min.js';`,
    ...SCOPED_SYNC.map(([name, ex]) => scopedBody(name, ex)),
    `export { ${syncExports.join(', ')} };`,
  ].join('\n');
  writeAndCheck('lib/umlimator-sync.js', src + '\n');
}

// 12. lib/packs/_typed.js (shared typed geometry/draw/edit layer for packs, zero duplicate core)
const PACK_CORE_BIND = `import { _um } from '../umlimator-core.min.js';
import { _layout } from '../umlimator-layout.min.js';
const { migrate, canon, canonDeep, jsonText, labelOr, elName, oneNamed, isGone, labelProblem, markedCopy, propTextProblems, versionProblem, typedProblems, lineNames, namesOf, listOf, unreadable, copyOf, tooBigList, hasBadList, textOf, nameTable, usedIds, isTypedModel, normalizeGrid, registerDiagramType, loadDiagramPack, loadSubsystem, diagramOf, kindWord, untypedKind, untypedLine, aWord, aKind, countOf, drawnKind, propRefs, idTable, TYPED, ownNodes, everyOwn, heldBy, ownGuard, validatePass, withValidatePass, passCtx, warn, held, history, references, apply, trimDash, measureText, measured, esc, XML_BAD, inline, md, firstSentence, unstop, mdPlain, spanCounts, textW, widest, brLines, linesW, sansW, hostMeasure, graphemeEnds, firstGrapheme, joinWords, wrapLines, wrap2, clauseFit, fit, lastOk, glyph, EDGE_BREAK, EDGE_LH, markShape, num, r2, accentRing, boxOut, portsOn, sidePorts, SHAPE, SHAPE_NAMES, shapeOf, cardLook, tabAfter, boxTabAt, tabLine, drawnPts, trimLine, roundPath, svgOf, BARY_SWEEPS, ROW_SWEEPS, FLOW_MIN, FLOW_CAP, FLOW_WAYS, FAN_IN, FAN_TRIES, CROSS_CAP, OUTSIDE_TRIES, SCORE_WEIGHTS, LABEL_PASSES, BRANCH_BALANCE, STABLE_SLACK, STABLE_WEIGHTS, SNAKE_AT, SNAKE_SLACK, SHUT_BOXES, boxPassType, throughBoxes, onBorder, detour, behind, boxClash, boxThroughIssues, routeAudit, overlapIssues, throughIssues, leaveIssues, setDefaultLayoutRunner, registerLayoutEngine, getLayoutEngine, listLayoutEngines, runLayeredLod, KIND, MAPK, ALIAS, hasKey, kindOf, SIGIL, NOTED, plainViews, WIRES, badgesOf, toneOf, tabW, boxTitleW, mapTabs, mapNodeW, layout, check, edgeRefIds, layoutAsync } = _um;
const { MAX_EXPANSIONS, CARD_MAX, CHG, chgW, NW, padRun, OWN_ROUTE, LABEL_TRIES, LABEL_CAP, PLAIN, SPAN, TURNS, MAIN_SIDE, FAR, FAR_78, ROW_TOP, labelW, pillW, selfLoops, stepW, stepOrder, hit, mainFlow, untangle, pullSources, rowsFor, layoutGraph, settlePins, pinCells, unpile, snapGeoToGrid, LN, laneOrder, laneRows, laneBands, TREE, layoutTree, TA, layoutTimeAxis, TR, layoutTimeRuler } = _layout;`;

{
  const typedExports = [
    'VIEW_GEO', 'VIEW_PAINT', 'extraEnds', 'geometryKey', 'goneLines', 'layoutTyped', 'typedLines',
    'brLines', 'endLabels', 'ENDS', 'goneIn', 'liveLine', 'liveOf', 'tdBoxGrid',
    'PRIMITIVES', 'PACK_GLYPHS', 'drawPackGlyph', 'TYPED_SHAPES',
    'minOf', 'maxOf', 'safeNum', 'safePin', 'placeEdgeLabel', 'resolveOverlaps',
  ];
  const src = [
    PACK_CORE_BIND,
    `const isRec = x => x !== null && typeof x === 'object' && !Array.isArray(x);`,
    `const arrOf = x => (Array.isArray(x) ? x : []);`,
    body('typed/layout', { stripExportKeyword: true }),
    body('typed/draw', { stripExportKeyword: true }),
    body('typed/edit', { stripExportKeyword: true }),
    `const _typed = { ${typedExports.join(', ')} };`,
    `export { _typed };`,
  ].join('\n');
  writeAndCheck('lib/packs/_typed.js', minifyJs(src));
}

const TYPED_BIND = `import { _typed } from './_typed.js';
const { VIEW_GEO, VIEW_PAINT, extraEnds, geometryKey, goneLines, layoutTyped, typedLines, endLabels, ENDS, goneIn, liveLine, liveOf, tdBoxGrid, PRIMITIVES, PACK_GLYPHS, drawPackGlyph, TYPED_SHAPES, minOf, maxOf, safeNum, safePin, placeEdgeLabel, resolveOverlaps } = _typed;`;

// 13. lib/packs/uml.js (UML 15 + er, flowchart, dfd, mindmap; exports _uml for sysml/c4/bpmn/cloud)
{
  const umlSrcs = [
    'uml/owners', 'uml/diff', 'uml/class', 'uml/package', 'uml/object',
    'uml/frame', 'uml/interaction', 'uml/sequence', 'uml/communication', 'uml/convert',
    'uml/transition', 'uml/flow', 'uml/usecase', 'uml/activity', 'uml/state', 'uml/overview',
    'uml/structure', 'uml/component', 'uml/deployment', 'uml/composite',
    'uml/stereotypes', 'uml/profile', 'uml/timing', 'uml/information',
    'er/er', 'flowchart/flowchart', 'dfd/dfd', 'mindmap/mindmap',
  ];
  const umlHelperNames = [
    // owners
    'viewLines', 'modelLines', 'boxHead', 'OWN_BOXES', 'OWNED', 'OWNER_RULES', 'PROFILE_OWNED', 'lineRemoved', 'ovGone',
    'umlPassMemo', 'ownIndex', 'ownersOn', 'readingOrder', 'holdsLine', 'lineInside', 'ownerChoices', 'defOwner', 'ownerProblems', 'placeTabs',
    // class
    'umlModelMemo', 'umlPicBox', 'umlViewMemo', 'treeHolds', 'classOwner', 'classOwners', 'clashes', 'classIndex',
    'classMemberClash', 'classAdd', 'classClash', 'classRename', 'classNameField', 'classDefField', 'styKey', 'CLASSIFIERS', 'compartmentsOf',
    'LINE_WORDS', 'lineVerb', 'lineIn', 'lineRename', 'CLASS_LINES', 'CLASS_TYPE', 'CLASS_DEF', 'RULES', 'lineName',
    'lineLook', 'lineLabel', 'legendOf', 'legendItem', 'lineItem', 'LINE_SAYS', 'LEGEND_ENDS', 'multBounds', 'multProblem',
    'parseMember', 'printMember', 'rowMember', 'memberKey', 'memberEdit', 'memberClash', 'paramTextProblems',
    'classProblems', 'closesCycle', 'commentConnect', 'commentLinkProblems', 'classDescribe', 'classGeo', 'typeGeo', 'describeAs', 'drawnLines',
    // frame, flow, structure, composite, stereotypes, component
    'frame', 'frameTag', 'tagSize', 'guardSize', 'useSize', 'frLines',
    'flBuild', 'flowOf', 'flowWrap', 'viewFlows', 'FLOW_LINES', 'FLOW_CONTROL', 'FLOW_RULES', 'flowProblems', 'flowText', 'printFlow', 'parseFlow', 'flowStereo', 'flowLabel', 'flowRename',
    'SN_PRESENT_RULE', 'sideProblem', 'SN_ARTIFACTS', 'SN_SAY', 'snKindWord', 'snKindName', 'snLineName', 'portLen', 'portSides', 'portFit', 'portsDrawn', 'portRoom', 'portsHeld', 'STRUCT_RULES', 'structProblems',
    'CS_TYPE', 'CS_RULES', 'csGeo', 'csProblems', 'csDescribe', 'csConnect', 'csMoveTo', 'csAdd', 'csRemove', 'csRename', 'csMember', 'csOwner', 'csOwners', 'csParse', 'csRow', 'csPic', 'csPartPort', 'csOrder', 'csNodeName', 'csLineName', 'csName', 'csModelMemo', 'csViewMemo',
    'STY_RULES', 'STY_FREE', 'UML_META', 'UML_AS', 'UML_META_AS', 'metaOf', 'metaUp', 'metaKnown', 'stereoProblems', 'appliedOf', 'tagFields',
    'cpPlace',
  ];
  const src = [
    PACK_CORE_BIND,
    `import { mapContext } from '../umlimator-map.min.js';`,
    `import { _analysis } from '../umlimator-analysis.min.js';`,
    `const { cardMatcher, sequenceFromTrace } = _analysis;`,
    TYPED_BIND,
    ...umlSrcs.map(n => body(n, { stripExportKeyword: true })),
    `const _uml = { ${umlHelperNames.join(', ')} };`,
    `export { _uml };`,
  ].join('\n');
  writeAndCheck('lib/packs/uml.js', minifyJs(src));
}

const UML_BIND = `import { _uml } from './uml.js';
const { viewLines, modelLines, boxHead, OWN_BOXES, OWNED, OWNER_RULES, PROFILE_OWNED, lineRemoved, ovGone, umlPassMemo, ownIndex, ownersOn, readingOrder, holdsLine, lineInside, ownerChoices, defOwner, ownerProblems, placeTabs, umlModelMemo, umlPicBox, umlViewMemo, treeHolds, classOwner, classOwners, clashes, classIndex, classMemberClash, classAdd, classClash, classRename, classNameField, classDefField, styKey, CLASSIFIERS, compartmentsOf, LINE_WORDS, lineVerb, lineIn, lineRename, CLASS_LINES, CLASS_TYPE, CLASS_DEF, RULES, lineName, lineLook, lineLabel, legendOf, legendItem, lineItem, LINE_SAYS, LEGEND_ENDS, multBounds, multProblem, parseMember, printMember, rowMember, memberKey, memberEdit, memberClash, paramTextProblems, classProblems, closesCycle, commentConnect, commentLinkProblems, classDescribe, classGeo, typeGeo, describeAs, drawnLines, frame, frameTag, tagSize, guardSize, useSize, frLines, flBuild, flowOf, flowWrap, viewFlows, FLOW_LINES, FLOW_CONTROL, FLOW_RULES, flowProblems, flowText, printFlow, parseFlow, flowStereo, flowLabel, flowRename, SN_PRESENT_RULE, sideProblem, SN_ARTIFACTS, SN_SAY, snKindWord, snKindName, snLineName, portLen, portSides, portFit, portsDrawn, portRoom, portsHeld, STRUCT_RULES, structProblems, CS_TYPE, CS_RULES, csGeo, csProblems, csDescribe, csConnect, csMoveTo, csAdd, csRemove, csRename, csMember, csOwner, csOwners, csParse, csRow, csPic, csPartPort, csOrder, csNodeName, csLineName, csName, csModelMemo, csViewMemo, STY_RULES, STY_FREE, UML_META, UML_AS, UML_META_AS, metaOf, metaUp, metaKnown, stereoProblems, appliedOf, tagFields, cpPlace } = _uml;`;

// 14. Legacy family packs: sysml, c4, bpmn, cloud
for (const [packName, srcs] of [
  ['sysml', ['sysml/sysml', 'sysml/requirement', 'sysml/blocks', 'sysml/internal', 'sysml/parametric']],
  ['c4', ['c4/c4', 'c4/views']],
  ['bpmn', ['bpmn/notation', 'bpmn/process']],
  ['cloud', ['cloud/cloud']],
]) {
  const src = [
    PACK_CORE_BIND,
    TYPED_BIND,
    UML_BIND,
    ...srcs.map(n => body(n, { stripExportKeyword: true })),
    `export const pack = ${JSON.stringify(packName)};`,
  ].join('\n');
  writeAndCheck(`lib/packs/${packName}.js`, minifyJs(src));
}

// 15. 19 Modular Packs: ea, sec, data, charts, ops, strategy, org, tech, sci, sysml2, ai, fin, cloudext, devops, proc, charts2, ux, cs, hw
for (const [srcName, ex] of SCOPED_PACKS) {
  const packName = srcName.split('/')[1];
  const src = [
    PACK_CORE_BIND,
    TYPED_BIND,
    body(srcName, { stripExportKeyword: true }),
    `export { ${ex.join(', ')} };`,
  ].join('\n');
  writeAndCheck(`lib/packs/${packName}.js`, minifyJs(src));
}

// 16. lib/packs/editorial.js (re-exports ed.timeline, ed.fishbone, ed.freeform + storyFromFlow/storyFromDiff)
{
  const src = [
    `export { ED_TIMELINE, ED_FISHBONE, ED_FREEFORM } from './sysml2.js';`,
    `export { storyFromFlow, storyFromDiff } from '../umlimator-analysis.min.js';`,
  ].join('\n');
  writeAndCheck('lib/packs/editorial.js', src + '\n');
}

// 17. lib/types/<entry>.d.ts: the types of each package entry (package.json "exports", a "types" under lib/types/), as
// exactly the names that entry exports at run time. A name lib/umlimator.d.ts (hand-written, the module's one description of
// the API) declares as a value is re-exported from it with its signature; a name it does not describe (a chunk's internals,
// a pack's constants) is declared loosely, a function as one, so TypeScript accepts exactly the imports that load. Every
// interface and type alias of lib/umlimator.d.ts is re-exported by each entry: types have no run-time existence.
// tests/types-entries.test.mjs compares each file with its entry's run-time exports.
{
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  const master = readFileSync(new URL('lib/umlimator.d.ts', root), 'utf8');
  const values = new Set([...master.matchAll(/^export (?:declare )?(?:function|class|const|let|var) (\w+)/gm)].map(m => m[1]));
  const typeNames = [...new Set([...master.matchAll(/^export (?:declare )?(?:interface|type) (\w+)/gm)].map(m => m[1]))].sort();
  rmSync(new URL('lib/types/', root), { recursive: true, force: true });
  for (const [entry, target] of Object.entries(pkg.exports)) {
    if (typeof target !== 'object' || !target.types || !target.types.startsWith('./lib/types/')) continue;
    const mod = await import(new URL(target.default, root).href);
    const names = Object.keys(mod).sort();
    const known = names.filter(n => values.has(n)), loose = names.filter(n => !values.has(n));
    const lines = [
      `// Types for ${JSON.stringify(pkg.name + entry.slice(1))} (${target.default.slice(2)}), written by tools/build.mjs from its run-time exports`,
      '// and lib/umlimator.d.ts: edit those, not this file.',
      `export type { ${typeNames.filter(n => !names.includes(n)).join(', ')} } from '../umlimator.js';`,
      ...(known.length ? [`export { ${known.join(', ')} } from '../umlimator.js';`] : []),
      ...loose.map(n => `/** Exported by this entry for the module's other bundles; not part of the documented API. */\nexport declare const ${n}: ${typeof mod[n] !== 'function' ? 'unknown' : /^class\b/.test(Function.prototype.toString.call(mod[n])) ? 'new (...args: any[]) => any' : '(...args: any[]) => any'};`),
    ];
    writeAndCheck(target.types.slice(2), lines.join('\n') + '\n');
  }
}
