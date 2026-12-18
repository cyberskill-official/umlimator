// Black-box acceptance & regression tests for Phases 1–3:
// R1 technical constraints, Phase 1 PRIMITIVES/PACK_GLYPHS/.n-accent/anti-box,
// Phase 2 12-domain taxonomy & split strategy types, Phase 3 motion SPI, archetypes,
// autoStoriesFor(), virtual clock seek/still in headless Chrome, and --smooth --fps 30 recording.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { _typed } from '../lib/packs/_typed.js';
import { MOTION_ARCHETYPES, diagramOf } from '../src/core/registry.js';
import { mapContext } from '../src/map/context.js';
import { autoStoriesFor } from '../src/map/stories.js';
import { check, layout } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import '../src/map/typed.js';
import '../src/typed/layout.js';
import '../src/typed/draw.js';
import '../src/typed/edit.js';
import '../src/uml/owners.js';
import '../src/uml/diff.js';
import '../src/uml/class.js';
import '../src/uml/package.js';
import '../src/uml/object.js';
import '../src/uml/frame.js';
import '../src/uml/interaction.js';
import '../src/uml/sequence.js';
import '../src/uml/communication.js';
import '../src/uml/convert.js';
import '../src/uml/transition.js';
import '../src/uml/flow.js';
import '../src/uml/usecase.js';
import '../src/uml/activity.js';
import '../src/uml/state.js';
import '../src/uml/overview.js';
import '../src/uml/structure.js';
import '../src/uml/component.js';
import '../src/uml/deployment.js';
import '../src/uml/composite.js';
import '../src/uml/stereotypes.js';
import '../src/uml/profile.js';
import '../src/uml/timing.js';
import '../src/uml/information.js';
import '../src/er/er.js';
import '../src/flowchart/flowchart.js';
import '../src/dfd/dfd.js';
import '../src/c4/c4.js';
import '../src/c4/views.js';
import '../src/sysml/sysml.js';
import '../src/sysml/requirement.js';
import '../src/sysml/blocks.js';
import '../src/sysml/internal.js';
import '../src/sysml/parametric.js';
import '../src/bpmn/notation.js';
import '../src/bpmn/process.js';
import '../src/mindmap/mindmap.js';
import '../src/cloud/cloud.js';
import '../src/packs/ea.js';
import '../src/packs/sec.js';
import '../src/packs/data.js';
import '../src/packs/charts.js';
import '../src/packs/ops.js';
import '../src/packs/strategy.js';
import '../src/packs/org.js';
import '../src/packs/tech.js';
import '../src/packs/sci.js';
import '../src/packs/sysml2.js';
import '../src/packs/ai.js';
import '../src/packs/fin.js';
import '../src/packs/cloudext.js';
import '../src/packs/devops.js';
import '../src/packs/proc.js';
import '../src/packs/charts2.js';
import '../src/packs/ux.js';
import '../src/packs/cs.js';
import '../src/packs/hw.js';
import { allFamilies, types as galleryTypes } from '../tools/gallery.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const COLOR_RE = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;
const req = createRequire(import.meta.url);

let playwrightChromium = null;
try {
  playwrightChromium = req('playwright').chromium;
} catch {}

let hasPythonChrome = false;
try {
  const out = execFileSync('python3', ['-c', 'import umlimator; print(umlimator.chrome())'], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  hasPythonChrome = out.length > 0;
} catch {}

function walkJs(dirRel) {
  const base = join(ROOT, dirRel);
  const out = [];
  const visit = (dir, prefix) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
      if (ent.isDirectory()) visit(join(dir, ent.name), rel);
      else if (ent.name.endsWith('.js')) out.push(rel);
    }
  };
  visit(base, '');
  return out.sort();
}

function withMutedWarn(fn) {
  const prev = console.warn;
  console.warn = () => {};
  try { return fn(); } finally { console.warn = prev; }
}

const ALL_EXPLICIT_TYPES = galleryTypes().map(t => t.id);

const ALL_188_DIAGRAMS = [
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
  'strat.causal-loop', 'strat.venn', 'strat.pyramid', 'strat.funnel', 'strat.loop-venn-pyramid',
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

const EXPECTED_18_PRIMITIVES = [
  'chamferRect', 'bevelOctagon', 'elongatedHex', 'splitBottomRound',
  'stadium', 'chevron', 'foldedDoc', 'stickyNote',
  'cylinder', 'openStore', 'isoCube', 'shield',
  'diamond', 'wireframeWin', 'actorSilh', 'doubleWall',
  'wavyBoundary', 'markerCallout',
];

const EXPECTED_8_ARCHETYPES = [
  'packet-flow', 'sequence-cascade', 'state-transition', 'timeline-sweep',
  'loop-circulation', 'data-morph', 'hierarchy-unfold', 'topology-pulse',
];

const EXPECTED_12_DOMAINS = [
  'software-enterprise-architecture',
  'uml',
  'sysml',
  'cloud-infra-network',
  'security-risk-governance',
  'data-modeling-eventing',
  'process-operations-delivery',
  'quantitative-bi-charts',
  'strategy-product-frameworks',
  'organization-thinking-editorial',
  'code-protocols-hardware',
  'science-bio-3d',
];

/* ============================================================================
   1. R1 Technical Constraints
   ============================================================================ */

test('R1: zero literal colors, zero Date.now/Math.random in renderers/packs, zero network calls, and WCAG passes all 14 skin×mode pairs', () => {
  const srcFiles = walkJs('src');
  assert.ok(srcFiles.length >= 40, `expected >= 40 src JS files, got ${srcFiles.length}`);

  for (const rel of srcFiles) {
    const txt = readFileSync(join(ROOT, 'src', rel), 'utf8');
    const colorHits = txt.match(COLOR_RE) || [];
    assert.deepEqual(colorHits, [], `color literal in src/${rel}: ${colorHits.join(', ')}`);
    assert.doesNotMatch(txt, /\bfetch\s*\(|\bXMLHttpRequest\b/, `network call in src/${rel}`);

    if (/^(packs|typed|draw|uml|sysml|c4|bpmn|cloud|dfd|er|flowchart|mindmap)\//.test(rel)
        || rel === 'core/registry.js' || rel === 'map/stories.js') {
      assert.doesNotMatch(txt, /\bDate\.now\s*\(|\bMath\.random\s*\(/, `nondeterministic clock/RNG in src/${rel}`);
    }
  }

  // Rendered SVGs across all 181 explicit type pages + alias + examples/*.json
  const exampleModels = [
    ...ALL_EXPLICIT_TYPES.map(id => `examples/types/${id}.json`),
    'examples/types/strat-loop-venn-pyramid.json',
    ...readdirSync(join(ROOT, 'examples'))
      .filter(f => f.endsWith('.json') && !f.startsWith('.'))
      .sort()
      .map(f => `examples/${f}`),
  ];
  withMutedWarn(() => {
    for (const rel of exampleModels) {
      const m = JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
      const ctx = mapContext(m);
      for (const v of (m.views || []).filter(x => x && x.id)) {
        const { markup } = ctx.buildView(v.id);
        assert.ok(markup.startsWith('<svg ') && markup.endsWith('</svg>'), `${rel}#${v.id} invalid SVG`);
        const colorHits = markup.match(COLOR_RE) || [];
        assert.deepEqual(colorHits, [], `color literal in rendered SVG of ${rel}#${v.id}: ${colorHits.join(', ')}`);
        assert.doesNotMatch(markup, /<(?:image|use)\b[^>]*\b(?:href|xlink:href|src)\s*=\s*["']\s*(?:https?:|javascript:)/i,
          `unsafe or external URL in SVG of ${rel}#${v.id}`);
      }
    }
  });

  // WCAG 2.2 AA & AAA primary text across all 14 skin×mode pairs
  const wcag = JSON.parse(execFileSync(process.execPath, ['tools/wcag-audit.mjs', '--json'], { cwd: ROOT, encoding: 'utf8' }));
  assert.equal(wcag.ok, true, JSON.stringify(wcag.failures));
  assert.equal(wcag.results.length, 14, `expected 14 skin×mode pairs, got ${wcag.results.length}`);
  assert.ok(wcag.results.every(r => r.aa && r.aaaPrimaryText), `WCAG failure: ${JSON.stringify(wcag.results)}`);
});

/* ============================================================================
   2. Phase 1: PRIMITIVES, PACK_GLYPHS, drawPackGlyph, .n-accent & Anti-Box
   ============================================================================ */

test('Phase 1: all 18 PRIMITIVES factories in lib/packs/_typed.js return valid finite geometry and ports', () => {
  const { PRIMITIVES } = _typed;
  assert.ok(PRIMITIVES && typeof PRIMITIVES === 'object', '_typed.PRIMITIVES must be exported');
  assert.deepEqual(Object.keys(PRIMITIVES).sort(), [...EXPECTED_18_PRIMITIVES].sort());

  const boxes = [
    { x: 10, y: 20, w: 140, h: 64 },
    { x: -30, y: 0, w: 48, h: 48 },
    { x: 100, y: 50, w: 220, h: 96 },
  ];
  for (const name of EXPECTED_18_PRIMITIVES) {
    const prim = PRIMITIVES[name]();
    assert.equal(typeof prim.out, 'function', `${name}.out`);
    assert.equal(typeof prim.inset, 'function', `${name}.inset`);
    assert.equal(typeof prim.face, 'function', `${name}.face`);
    assert.equal(typeof prim.ports, 'function', `${name}.ports`);

    for (const box of boxes) {
      const path = prim.out(box, 0);
      assert.equal(typeof path, 'string', `${name}.out() string`);
      assert.ok(path.startsWith('M') && !/NaN|Infinity|undefined/.test(path), `${name}.out() bad path: ${path}`);

      const expanded = prim.out(box, 4);
      assert.ok(typeof expanded === 'string' && expanded.startsWith('M') && !/NaN|Infinity/.test(expanded));

      const face = prim.face(box);
      assert.ok(Array.isArray(face) && face.length === 2, `${name}.face() tuple`);
      assert.ok(Number.isFinite(face[0]) && Number.isFinite(face[1]) && face[0] <= face[1], `${name}.face() finite bounds`);

      for (const side of ['L', 'R', 'T', 'B']) {
        const t = side === 'L' || side === 'R' ? box.y + box.h / 3 : box.x + box.w / 3;
        const ins = prim.inset(box, side, t);
        assert.ok(Number.isFinite(ins) && ins >= 0, `${name}.inset(${side}) expected finite >= 0, got ${ins}`);

        const pts = prim.ports(box, side, 3);
        assert.ok(Array.isArray(pts) && pts.length === 3, `${name}.ports(${side}, 3) length`);
        for (const pt of pts) {
          assert.ok(Array.isArray(pt) && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1]),
            `${name}.ports(${side}) finite coords: ${JSON.stringify(pt)}`);
        }
      }

      if (typeof prim.det === 'function') {
        const det = prim.det(box, 'var(--um-accent)', 'var(--um-panel)');
        assert.equal(typeof det, 'string');
        assert.ok(!/NaN|Infinity|undefined/.test(det), `${name}.det() invalid numbers`);
        assert.deepEqual(det.match(COLOR_RE) || [], [], `${name}.det() color literal`);
      }
    }
  }
});

test('Phase 1: PACK_GLYPHS (>= 42) and drawPackGlyph sanitize data:image/ URLs, reject unsafe schemes, and fall back cleanly', () => {
  const { PACK_GLYPHS, drawPackGlyph } = _typed;
  assert.ok(PACK_GLYPHS && typeof PACK_GLYPHS === 'object');
  const keys = Object.keys(PACK_GLYPHS);
  assert.ok(keys.length >= 42, `expected >= 42 PACK_GLYPHS, got ${keys.length}`);

  for (const k of keys) {
    const svg = drawPackGlyph(k, 10, 20, 16, { color: 'var(--um-accent)', className: 'n-accent' });
    assert.ok(svg.startsWith('<svg ') && svg.includes('viewBox="0 0 16 16"') && svg.includes('class="n-accent"'), `glyph ${k} invalid`);
    assert.deepEqual(svg.match(COLOR_RE) || [], [], `glyph ${k} contains color literal`);
  }

  // Valid local data:image/* accepted
  const okSvg = drawPackGlyph('custom', 4, 8, 18, {
    icons: { custom: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>' },
    className: 'n-glyph',
  });
  assert.match(okSvg, /^<image href="data:image\/svg\+xml,/);
  assert.ok(okSvg.includes('class="n-glyph"'));

  const okPng = drawPackGlyph('pngIcon', 0, 0, 16, {
    icons: { pngIcon: { src: '  data:image/png;base64,AAAA  ' } },
  });
  assert.match(okPng, /^<image href="data:image\/png;base64,/);

  // Unsafe URLs rejected; falls back to PACK_GLYPHS if known, else ''
  for (const bad of ['javascript:alert(1)', 'https://evil.example/a.svg', 'http://evil.example/a.png', 'data:text/html,<script>1</script>', 'vbscript:msgbox(1)']) {
    assert.equal(drawPackGlyph('unknownKey', 0, 0, 16, { icons: { unknownKey: bad } }), '', `rejected ${bad} for unknown glyph`);
    const fb = drawPackGlyph('shield', 0, 0, 16, { icons: { shield: bad } });
    assert.ok(fb.startsWith('<svg ') && !fb.includes(bad), `shield fell back to built-in glyph for ${bad}`);
  }
});

test('Phase 1: all 181 explicit type pages render .n-body and .n-accent (and .n-mask where non-transparent) plus anti-box checks', () => {
  assert.equal(ALL_EXPLICIT_TYPES.length, 181);
  const byType = {};

  withMutedWarn(() => {
    for (const id of ALL_EXPLICIT_TYPES) {
      const m = JSON.parse(readFileSync(join(ROOT, `examples/types/${id}.json`), 'utf8'));
      const { markup, g } = mapContext(m).buildView(m.root);
      byType[id] = { markup, g, m };
      assert.ok(markup.includes('n-body'), `${id} missing .n-body`);
      assert.ok(markup.includes('n-accent'), `${id} missing .n-accent`);
      if (id !== 'uml-timing') {
        assert.ok(markup.includes('n-mask'), `${id} missing .n-mask`);
      }
    }
  });

  // Anti-box checks:
  // 1. strat.wardley: zero strat-pill, uses marker shapes (.n-mask/.n-body/.n-accent)
  assert.equal(byType['strat-wardley'].markup.includes('strat-pill'), false, 'strat.wardley must have zero strat-pill');
  assert.ok(byType['strat-wardley'].markup.includes('strat-marker'), 'strat.wardley uses strat-marker');

  // 2. strat.quadrant: zero strat-dot, uses circular markers
  assert.equal(byType['strat-quadrant'].markup.includes('strat-dot'), false, 'strat.quadrant must have zero strat-dot');
  assert.ok(/<circle\b[^>]*class="n-body"/.test(byType['strat-quadrant'].markup), 'strat.quadrant uses circular markers');

  // 3. strat.radar & strat.polar: zero boxed axis/spoke <rect>
  assert.equal(/<rect\b/.test(byType['strat-radar'].markup), false, 'strat.radar must have zero <rect>');
  assert.equal(/<rect\b/.test(byType['strat-polar'].markup), false, 'strat.polar must have zero <rect>');

  // 4. ed.fishbone: zero boxed <rect> inside cause twigs (.ed-cause), Effect uses chevron <path>
  const causes = [...byType['ed-fishbone'].markup.matchAll(/<g class="node[^"]*ed-cause"[\s\S]*?<\/g>/g)].map(m => m[0]);
  assert.ok(causes.length >= 2, 'ed.fishbone has cause twigs');
  for (const c of causes) {
    assert.equal(/<rect\b/.test(c), false, `ed.fishbone cause twig must not draw <rect>: ${c}`);
  }
  assert.match(byType['ed-fishbone'].markup, /<g class="node[^"]*ed-effect"[^>]*>[\s\S]*?<path d="M/, 'ed.fishbone effect uses chevron path');

  // 5. tech.git-graph: metro dots (<circle class="n-mask"/><circle class="n-body">)
  const commits = [...byType['tech-git-graph'].markup.matchAll(/<g class="node tech-commit"[\s\S]*?<\/g>/g)].map(m => m[0]);
  assert.ok(commits.length >= 3, 'tech.git-graph renders commit nodes');
  for (const c of commits) {
    assert.match(c, /<circle\b[^>]*class="n-mask"/, 'git-graph commit uses circle n-mask');
    assert.match(c, /<circle\b[^>]*class="n-body"/, 'git-graph commit uses circle n-body');
  }

  // 6. sysml.v2: rx="0" on Defs vs rx="12" on Usages
  const sysmlMarkup = byType['sysml-v2'].markup;
  const defs = [...sysmlMarkup.matchAll(/<g class="node sysml2-block"[\s\S]*?«[^»]*\bdef»[\s\S]*?<\/g>/g)].map(m => m[0]);
  const usages = [...sysmlMarkup.matchAll(/<g class="node sysml2-block"[\s\S]*?<\/g>/g)]
    .map(m => m[0])
    .filter(s => !/«[^»]*\bdef»/.test(s));
  assert.ok(defs.length >= 1 && usages.length >= 1, 'sysml.v2 example has both Def and Usage blocks');
  for (const d of defs) assert.ok(d.includes('rx="0"'), 'sysml.v2 Def block must use rx="0"');
  for (const u of usages) assert.ok(u.includes('rx="12"'), 'sysml.v2 Usage block must use rx="12"');

  // 7. data.db-schema: row-level FK ports on tables (endpoints land on distinct column row Y, not table center)
  const db = byType['data-db-schema'];
  assert.ok(db.g.edges.length >= 1, 'data.db-schema has FK edge');
  assert.ok(db.g.nodes.some(n => Array.isArray(n.rowPorts) && n.rowPorts.length >= 1), 'data.db-schema nodes compute rowPorts');
  const e0 = db.g.edges[0];
  const srcNode = db.g.byId[e0.from], dstNode = db.g.byId[e0.to];
  assert.ok(srcNode && dstNode && e0.pts.length >= 2);
  assert.notEqual(Math.round(e0.pts[0][1]), Math.round(srcNode.y + srcNode.h / 2), 'FK port Y is row-aligned rather than center');
  assert.ok(db.markup.includes('r="2.8"'), 'data.db-schema draws row port circles');
});

/* ============================================================================
   3. Phase 2: 12-Domain Taxonomy & Split Strategy Types
   ============================================================================ */

test('Phase 2: tools/gallery.json and docs/.vitepress/sidebar.json organize all 181 type pages across the 12 unified domains', () => {
  const fams = allFamilies();
  assert.equal(fams.length, 12);
  assert.deepEqual(fams.map(f => f.id), EXPECTED_12_DOMAINS);

  const sidebar = JSON.parse(readFileSync(join(ROOT, 'docs/.vitepress/sidebar.json'), 'utf8'));
  const diagGroup = sidebar.find(g => g.text === 'Diagrams');
  assert.ok(diagGroup && Array.isArray(diagGroup.items));
  assert.equal(diagGroup.items[0].link, '/types/');
  assert.equal(diagGroup.items.length, 13, '1 index + 12 domains in Diagrams sidebar');

  const sidebarLinks = [];
  for (const item of diagGroup.items.slice(1)) {
    if (Array.isArray(item.items)) sidebarLinks.push(...item.items.map(x => x.link));
    else sidebarLinks.push(item.link);
  }
  // The strat.loop-venn-pyramid alias page is listed right after strat-funnel; it is not a family type.
  const alias = '/types/strat-loop-venn-pyramid';
  assert.equal(sidebarLinks[sidebarLinks.indexOf(alias) - 1], '/types/strat-funnel');
  assert.deepEqual(
    sidebarLinks.filter(l => l !== alias),
    fams.flatMap(f => f.types.map(id => `/types/${id}`)),
    'sidebar Diagrams links match 12 domains in order',
  );
  assert.equal(new Set(sidebarLinks.filter(l => l !== alias)).size, 181);
});

test('Phase 2: strat.causal-loop, strat.venn, strat.pyramid, strat.funnel render independently AND strat.loop-venn-pyramid alias resolves all 4 modes', () => {
  for (const [slug, diagram] of [
    ['strat-causal-loop', 'strat.causal-loop'],
    ['strat-venn', 'strat.venn'],
    ['strat-pyramid', 'strat.pyramid'],
    ['strat-funnel', 'strat.funnel'],
  ]) {
    assert.ok(diagramOf({ diagram }), `${diagram} is registered`);
    const m = JSON.parse(readFileSync(join(ROOT, `examples/types/${slug}.json`), 'utf8'));
    assert.deepEqual(validate(m).filter(p => p.level === 'error'), [], `${diagram} validate errors`);
    assert.deepEqual(check(m, m.root), [], `${diagram} check() clean`);
    const { markup } = mapContext(m).buildView(m.root);
    assert.ok(markup.startsWith('<svg ') && markup.includes('n-body') && markup.includes('n-accent'), `${diagram} SVG valid`);
  }

  // Backward-compatibility alias: strat.loop-venn-pyramid in all 4 modes
  assert.ok(diagramOf({ diagram: 'strat.loop-venn-pyramid' }), 'strat.loop-venn-pyramid alias registered');
  for (const mode of ['loop', 'venn', 'pyramid', 'funnel']) {
    const nodeType = mode === 'venn' ? 'strat.Set' : mode === 'pyramid' || mode === 'funnel' ? 'strat.Tier' : 'strat.Stage';
    const m = {
      schemaVersion: 2,
      nodes: [
        { id: 'a', type: nodeType, label: 'Alpha', props: { level: 0, value: 100 } },
        { id: 'b', type: nodeType, label: 'Beta', props: { level: 1, value: 60 } },
        { id: 'c', type: nodeType, label: 'Gamma', props: { level: 2, value: 30 } },
      ],
      edges: mode === 'loop' ? [
        { id: 'e1', type: 'strat.Reinforce', from: 'a', to: 'b' },
        { id: 'e2', type: 'strat.Balance', from: 'b', to: 'c' },
        { id: 'e3', type: 'strat.Reinforce', from: 'c', to: 'a' },
      ] : [],
      views: [{ id: 'v', title: `Alias ${mode}`, diagram: 'strat.loop-venn-pyramid', nodeIds: ['a', 'b', 'c'], props: { mode } }],
    };
    assert.deepEqual(validate(m).filter(p => p.level === 'error'), [], `alias mode ${mode} validate`);
    const g = layout(m, 'v');
    assert.equal(g.nodes.length, 3, `alias mode ${mode} nodes`);
    const { markup } = mapContext(m).buildView('v');
    assert.ok(markup.startsWith('<svg ') && markup.includes('data-id="a"'), `alias mode ${mode} SVG`);
  }
});

/* ============================================================================
   4. Phase 3: motion SPI, 8 Archetypes, autoStoriesFor, Virtual Clock & Record
   ============================================================================ */

test('Phase 3: all 188 registered diagram entries declare an explicit motion.archetype in the 8 valid archetypes', () => {
  assert.equal(ALL_188_DIAGRAMS.length, 188);
  assert.deepEqual([...MOTION_ARCHETYPES].sort(), [...EXPECTED_8_ARCHETYPES].sort());

  for (const id of ALL_188_DIAGRAMS) {
    const T = diagramOf({ diagram: id });
    assert.ok(T, `missing diagramOf(${id})`);
    assert.ok(T.motion && typeof T.motion === 'object', `${id} missing motion descriptor`);
    assert.ok(EXPECTED_8_ARCHETYPES.includes(T.motion.archetype),
      `${id} invalid motion.archetype: ${JSON.stringify(T.motion.archetype)}`);
  }
});

test('Phase 3: autoStoriesFor(ctx, viewId) generates deterministic non-empty stories for new packs', () => {
  const targets = [
    ['ea-arch-delta', 'ea.arch-delta'],
    ['sec-threat-model', 'sec.threat-model'],
    ['ops-schedule-network', 'ops.schedule-network'],
    ['data-medallion', 'data.medallion'],
    ['chart-waterfall', 'chart.waterfall'],
    ['ops-gantt', 'ops.gantt'],
    ['tech-git-graph', 'tech.git-graph'],
  ];
  for (const [slug, diagram] of targets) {
    const m = JSON.parse(readFileSync(join(ROOT, `examples/types/${slug}.json`), 'utf8'));
    const ctx = mapContext(m);
    const s1 = autoStoriesFor(ctx, m.root);
    const s2 = autoStoriesFor(m, m.root);
    assert.ok(Array.isArray(s1) && s1.length >= 1, `autoStoriesFor(${diagram}) returned empty: ${JSON.stringify(s1)}`);
    assert.ok(Array.isArray(s1[0].steps) && s1[0].steps.length >= 1, `autoStoriesFor(${diagram}) story has no steps`);
    assert.deepEqual(s1, s2, `autoStoriesFor(${diagram}) must be deterministic`);
  }
});

test('Phase 3 (browser): #shot=1&at=0|0.5|1, window.__umSeek(t) clamping, and #still freeze animations & hide .um-motion-ctl', {
  skip: (!playwrightChromium && 'playwright not installed') || (!hasPythonChrome && 'Chrome not found'),
}, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'um-motion-browser-'));
  let browser;
  try {
    const mPath = join(ROOT, 'examples/types/ea-arch-delta.json');
    const htmlPath = join(dir, 'ea-arch-delta.html');
    execFileSync('python3', ['umlimator.py', 'render', mPath, '--out', htmlPath, '--no-check'], { cwd: ROOT, stdio: 'pipe' });

    const uri = `file://${htmlPath}`;
    browser = await playwrightChromium.launch({ headless: true });

    // 1. Virtual time hash snapshots: #shot=1&at=0, 0.5, 1
    for (const at of ['0', '0.5', '1']) {
      const page = await browser.newPage({ viewport: { width: 1160, height: 740 } });
      await page.goto(`${uri}#shot=1&at=${at}`);
      await page.waitForFunction(() => {
        const h = document.querySelector('.umlimator');
        return h && h.shadowRoot && h.shadowRoot.querySelector('svg.map-svg')?.dataset?.at != null;
      }, { timeout: 15000 });
      const info = await page.evaluate(() => {
        const sr = document.querySelector('.umlimator').shadowRoot;
        const svg = sr.querySelector('svg.map-svg');
        return {
          at: svg.dataset.at,
          hasSeek: typeof window.__umSeek,
          ctlCount: sr.querySelectorAll('.um-motion-ctl').length,
        };
      });
      assert.equal(info.at, at, `#shot=1&at=${at} sets svg.dataset.at`);
      assert.equal(info.hasSeek, 'function', 'exposes window.__umSeek');
      assert.equal(info.ctlCount, 0, '.um-motion-ctl hidden during #shot');
      await page.close();
    }

    // 2. window.__umSeek(t) determinism and clamping (<0 -> 0, >1 -> 1)
    const seekPage = await browser.newPage({ viewport: { width: 1160, height: 740 } });
    await seekPage.goto(`${uri}#shot=1&smooth=1`);
    await seekPage.waitForFunction(() => typeof window.__umSeek === 'function'
      && !!document.querySelector('.umlimator')?.shadowRoot?.querySelector('svg.map-svg'), { timeout: 15000 });
    const seekRes = await seekPage.evaluate(() => {
      const svg = document.querySelector('.umlimator').shadowRoot.querySelector('svg.map-svg');
      const snap = () => ({
        at: svg.dataset.at,
        nodes: [...svg.querySelectorAll('.node[data-id]')].map(el => [el.dataset.id, el.style.opacity || getComputedStyle(el).opacity]),
      });
      window.__umSeek(-0.75);
      const lo = snap();
      window.__umSeek(0.5);
      const midA = snap();
      window.__umSeek(0.5);
      const midB = snap();
      window.__umSeek(3.25);
      const hi = snap();
      return { lo, midA, midB, hi };
    });
    assert.equal(seekRes.lo.at, '0', '__umSeek(<0) clamps to 0');
    assert.equal(seekRes.midA.at, '0.5', '__umSeek(0.5) sets 0.5');
    assert.deepEqual(seekRes.midA, seekRes.midB, '__umSeek(0.5) is deterministic');
    assert.equal(seekRes.hi.at, '1', '__umSeek(>1) clamps to 1');
    await seekPage.close();

    // 3. #still=<view> freezes animations cleanly (opacity: 1 at rest, .um-motion-ctl absent)
    const stillPage = await browser.newPage({ viewport: { width: 1160, height: 740 } });
    const model = JSON.parse(readFileSync(mPath, 'utf8'));
    await stillPage.goto(`${uri}#still=${encodeURIComponent(model.root)}`);
    await stillPage.waitForFunction(() => document.documentElement.hasAttribute('data-still'), { timeout: 15000 });
    const stillInfo = await stillPage.evaluate(() => ({
      stillSvg: !!document.querySelector('#still svg'),
      ctlCount: document.querySelectorAll('.um-motion-ctl').length,
      opacities: [...document.querySelectorAll('#still svg .node')].map(n => getComputedStyle(n).opacity),
    }));
    assert.equal(stillInfo.stillSvg, true, '#still renders static #still svg');
    assert.equal(stillInfo.ctlCount, 0, '.um-motion-ctl absent in #still');
    assert.ok(stillInfo.opacities.length > 0 && stillInfo.opacities.every(o => o === '1'),
      `all nodes at rest opacity 1 in #still: ${JSON.stringify(stillInfo.opacities)}`);
    await stillPage.close();
  } finally {
    if (browser) await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 3 (CLI): umlimator.py record --smooth --fps 30 --format mp4 emits MP4 and UMLIMATOR_NO_FFMPEG=1 emits valid fallback bundle', {
  skip: !hasPythonChrome && 'Chrome not found for umlimator.py record',
}, () => {
  const dir = mkdtempSync(join(tmpdir(), 'um-record-smooth-'));
  try {
    const model = {
      schemaVersion: 3,
      title: 'Smooth Record Acceptance',
      nodes: [
        { id: 'old', type: 'ea.SystemNode', label: 'Legacy', props: { state: 'decommission' } },
        { id: 'svc', type: 'ea.ServiceNode', label: 'Target', props: { state: 'introduce' } },
      ],
      edges: [{ id: 'e1', type: 'ea.DeltaFlow', from: 'old', to: 'svc', label: 'migrate', props: { state: 'new' } }],
      views: [{ id: 'v', title: 'Delta', diagram: 'ea.arch-delta', nodeIds: ['old', 'svc'] }],
      stories: [{
        id: 's',
        title: 'Delta',
        steps: [{ view: 'v', select: 'old', highlight: ['old', 'svc', 'e1'], tour: ['old', 'svc'], caption: 'Cutover', duration: 500 }],
      }],
    };
    const mPath = join(dir, 'model.json');
    const htmlPath = join(dir, 'page.html');
    const mp4Path = join(dir, 'out.mp4');
    const fbPath = join(dir, 'fallback.mp4');
    const fbZipPath = join(dir, 'fallback.zip');
    const fbPngPath = join(dir, 'fallback.png');
    writeFileSync(mPath, JSON.stringify(model));
    execFileSync('python3', ['umlimator.py', 'render', mPath, '--out', htmlPath, '--no-check'], { cwd: ROOT, stdio: 'pipe' });

    // Check --smooth --fps 30 --format mp4 (with ffmpeg if available, else fallback)
    const out1 = JSON.parse(execFileSync('python3', [
      'umlimator.py', 'record', htmlPath, '--story', 's', '--smooth', '--fps', '30', '--format', 'mp4', '--size', '640x360', '--out', mp4Path, '--fallback-bundle',
    ], { cwd: ROOT, encoding: 'utf8' }));
    assert.equal(out1.format, 'mp4');
    assert.equal(out1.frames, 15, '500 ms at 30 fps produces 15 smooth frames');
    const mp4Bytes = readFileSync(out1.out);
    assert.ok(mp4Bytes.length > 1000, 'mp4/bundle output is non-empty');
    if (out1.encoder) {
      assert.match(out1.encoder, /^ffmpeg:/);
      assert.equal(mp4Bytes.subarray(4, 8).toString('ascii'), 'ftyp', 'valid ISO BMFF MP4 ftyp header');
    }

    // UMLIMATOR_NO_FFMPEG=1 with --fallback-bundle: an APNG (.png) and a frame-bundle ZIP (.zip) beside --out, never a ZIP named .mp4
    const out2 = JSON.parse(execFileSync('python3', [
      'umlimator.py', 'record', htmlPath, '--story', 's', '--smooth', '--fps', '30', '--format', 'mp4', '--size', '640x360', '--out', fbPath, '--fallback-bundle',
    ], { cwd: ROOT, env: { ...process.env, UMLIMATOR_NO_FFMPEG: '1' }, encoding: 'utf8' }));
    assert.equal(out2.fallback, 'apng+frames');
    assert.equal(out2.out, fbZipPath);
    assert.ok(!existsSync(fbPath), 'no file is written under the .mp4 name');
    assert.equal(out2.frames, 15);
    assert.ok(statSync(fbPngPath).size > 1000, 'fallback APNG exists and is non-empty');
    assert.deepEqual([...readFileSync(fbPngPath).subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'valid PNG/APNG signature');

    const zipBytes = readFileSync(fbZipPath);
    assert.equal(zipBytes.subarray(0, 2).toString('ascii'), 'PK', 'fallback frame bundle is a valid ZIP archive');
    const zipListing = execFileSync('python3', [
      '-c', 'import json, sys, zipfile; z=zipfile.ZipFile(sys.argv[1]); m=json.loads(z.read("manifest.json")); print(json.dumps({"names": z.namelist(), "manifest": m}))',
      fbZipPath,
    ], { cwd: ROOT, encoding: 'utf8' });
    const parsed = JSON.parse(zipListing);
    assert.equal(parsed.manifest.requestedFormat, 'mp4');
    assert.equal(parsed.manifest.fallback, 'apng+frames');
    assert.equal(parsed.manifest.frameCount, 15);
    assert.ok(parsed.names.includes('manifest.json') && parsed.names.includes('animation.png') && parsed.names.includes('frames/0014.png'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 3: scrub(svg, geo, 1) leaves clean resting state and simulate/interact execute cleanly across all 188 diagram types', () => {
  const VOID_TAGS = new Set(['path', 'rect', 'line', 'circle', 'ellipse', 'polygon', 'polyline', 'image', 'use']);
  const parseSvg = html => {
    const root = new MiniSvgEl('root');
    const st = [root];
    for (const m of String(html).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
      if (m[0].startsWith('</')) { if (st.length > 1) st.pop(); continue; }
      const el = new MiniSvgEl(m[1]);
      for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], a[2]);
      st.at(-1).appendChild(el);
      if (!m[3] && !VOID_TAGS.has(m[1].toLowerCase())) st.push(el);
    }
    return root.children;
  };

  class MiniSvgEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this.dataset = {};
      this._classes = new Set();
      this._text = '';
      const self = this;
      this.classList = {
        add: (...xs) => xs.forEach(x => self._classes.add(x)),
        remove: (...xs) => xs.forEach(x => self._classes.delete(x)),
        toggle: (x, f) => {
          const on = f !== undefined ? !!f : !self._classes.has(x);
          if (on) self._classes.add(x);
          else self._classes.delete(x);
          return on;
        },
        contains: x => self._classes.has(x),
      };
      const st = new Map();
      this.style = {
        setProperty(k, v) { if (v === '' || v == null) st.delete(k); else st.set(k, String(v)); },
        getPropertyValue(k) { return st.get(k) || ''; },
        removeProperty(k) { st.delete(k); },
        get opacity() { return st.get('opacity') || ''; },
        set opacity(v) { if (v === '' || v == null) st.delete('opacity'); else st.set('opacity', String(v)); },
        get transform() { return st.get('transform') || ''; },
        set transform(v) { if (v === '' || v == null) st.delete('transform'); else st.set('transform', String(v)); },
        get strokeDashoffset() { return st.get('stroke-dashoffset') || ''; },
        set strokeDashoffset(v) { if (v === '' || v == null) st.delete('stroke-dashoffset'); else st.set('stroke-dashoffset', String(v)); },
        get strokeDasharray() { return st.get('stroke-dasharray') || ''; },
        set strokeDasharray(v) { if (v === '' || v == null) st.delete('stroke-dasharray'); else st.set('stroke-dasharray', String(v)); },
      };
    }
    get firstChild() { return this.children[0] || null; }
    get firstElementChild() { return this.children[0] || null; }
    get lastElementChild() { return this.children[this.children.length - 1] || null; }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
    set textContent(v) { this._text = String(v ?? ''); this.children = []; }
    set innerHTML(h) {
      this.children = [];
      if (h != null && String(h).trim()) parseSvg(h).forEach(c => this.appendChild(c));
    }
    get innerHTML() { return ''; }
    get ownerDocument() { return { createElementNS: (_ns, t) => new MiniSvgEl(t), createElement: t => new MiniSvgEl(t) }; }
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
      if (k === 'class') this._classes = new Set(String(v).split(/\s+/).filter(Boolean));
      if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
    }
    getAttribute(k) { return k === 'class' ? [...this._classes].join(' ') : (this.attrs.get(k) ?? null); }
    hasAttribute(k) { return k === 'class' ? this._classes.size > 0 : this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); if (k === 'class') this._classes.clear(); }
    appendChild(c) { if (c.parentNode) c.remove(); c.parentNode = this; this.children.push(c); return c; }
    insertBefore(c, ref) {
      if (c.parentNode) c.remove();
      c.parentNode = this;
      const i = this.children.indexOf(ref);
      if (i >= 0) this.children.splice(i, 0, c);
      else this.children.push(c);
      return c;
    }
    removeChild(c) { if (c && c.parentNode === this) c.remove(); return c; }
    remove() {
      if (this.parentNode) {
        this.parentNode.children = this.parentNode.children.filter(c => c !== this);
        this.parentNode = null;
      }
    }
    insertAdjacentHTML(pos, h) {
      const kids = parseSvg(h);
      if (pos === 'beforeend') kids.forEach(c => this.appendChild(c));
      else if (pos === 'afterbegin') {
        kids.forEach(c => { c.parentNode = this; });
        this.children.unshift(...kids);
      } else if ((pos === 'beforebegin' || pos === 'afterend') && this.parentNode) {
        const i = this.parentNode.children.indexOf(this) + (pos === 'afterend' ? 1 : 0);
        kids.forEach(c => { c.parentNode = this.parentNode; });
        this.parentNode.children.splice(i, 0, ...kids);
      }
    }
    animate() { return { pause() {}, cancel() {}, play() {}, currentTime: 0 }; }
    getTotalLength() { return 100; }
    getPointAtLength(d) { return { x: Number(d) || 0, y: 0 }; }
    matches(sel) {
      return sel.split(',').some(raw => {
        const s = raw.replace(/:scope\s*>\s*/g, '').trim();
        if (!s) return false;
        const parts = s.split(/\s+/);
        const one = (el, tok) => {
          if (!el) return false;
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

  const sampleFiles = [
    ...ALL_EXPLICIT_TYPES.map(id => `examples/types/${id}.json`),
    'examples/types/strat-loop-venn-pyramid.json',
    'examples/bookshop-c4.json',
  ];
  const viewByDiagram = new Map();
  viewByDiagram.set('map', {
    m: {
      nodes: [{ id: 'a', label: 'Web' }, { id: 'b', label: 'API' }],
      edges: [{ id: 'e1', from: 'a', to: 'b', label: 'calls' }],
      views: [{ id: 'overview', title: 'Overview', nodeIds: ['a', 'b'] }],
    },
    vid: 'overview',
  });
  for (const rel of sampleFiles) {
    const m = JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
    for (const v of (m.views || []).filter(x => x && x.id)) {
      const dId = v.diagram || 'map';
      if (!viewByDiagram.has(dId)) viewByDiagram.set(dId, { m, vid: v.id });
    }
  }
  assert.deepEqual(ALL_188_DIAGRAMS.filter(d => !viewByDiagram.has(d)), [], 'every registered diagram type has a fixture view');

  const dirty = [];
  withMutedWarn(() => {
    for (const dId of ALL_188_DIAGRAMS) {
      const { m, vid } = viewByDiagram.get(dId);
      const T = diagramOf({ diagram: dId });
      assert.equal(typeof T.motion?.scrub, 'function', `${dId} missing motion.scrub`);
      const { g, markup } = mapContext(m).buildView(vid);
      const svg = parseSvg(markup)[0];

      T.motion.scrub(svg, g, 0);
      T.motion.scrub(svg, g, 0.5);
      T.motion.scrub(svg, g, 1);

      const lowOp = svg.querySelectorAll('.node, .edge-g, .family').filter(el => {
        const op = el.style.getPropertyValue('opacity');
        if (op === '' || Number(op) >= 0.999) return false;
        if (dId === 'ea.arch-delta') {
          if (el.classList.contains('node')) {
            const gn = g.byId && g.byId[el.dataset.id];
            const st = String((gn && gn.deltaState) || '').toLowerCase();
            if (/decommission|retire|remove/.test(st)) return false;
          }
          if (el.classList.contains('edge-g')) {
            const ge = g.edges && g.edges[Number(el.dataset.i)];
            const st = String((ge && (ge.deltaState || ge.style)) || '').toLowerCase();
            if (st === 'retired' || st === 'removed') return false;
          }
        }
        return true;
      });
      if (dId === 'ea.arch-delta') {
        const decomm = svg.querySelectorAll('.node').filter(el => {
          const gn = g.byId && g.byId[el.dataset.id];
          return /decommission|retire|remove/.test(String((gn && gn.deltaState) || '').toLowerCase());
        });
        assert.ok(decomm.length >= 1, 'ea.arch-delta fixture has decommissioned node');
        for (const el of decomm) {
          const op = Number(el.style.getPropertyValue('opacity'));
          assert.ok(Number.isFinite(op) && op < 0.5, `ea.arch-delta decommissioned node should remain dimmed at t=1, got ${op}`);
        }
      }
      const waves = svg.querySelectorAll('.um-wave');
      const hot = svg.querySelectorAll('.um-trace-hot');
      const dots = svg.querySelectorAll('.um-token-layer .tour-dot');
      if (lowOp.length || waves.length || hot.length || dots.length) {
        dirty.push({
          dId,
          lowOpacity: lowOp.length,
          waves: waves.length,
          traceHot: hot.length,
          tourDots: dots.length,
        });
      }

      if (typeof T.motion.simulate === 'function') {
        assert.doesNotThrow(() => {
          T.motion.simulate(svg, g, true);
          T.motion.simulate(svg, g, false);
          T.motion.scrub(svg, g, 1);
        }, `${dId} motion.simulate`);
      }
      if (typeof T.motion.interact === 'function' && g.nodes[0]) {
        assert.doesNotThrow(() => {
          T.motion.interact(svg, g, g.nodes[0].id, true);
          T.motion.interact(svg, g, g.nodes[0].id, false);
        }, `${dId} motion.interact`);
      }
    }
  });
  assert.deepEqual(dirty, [], `scrub(svg, geo, 1) left non-resting state: ${JSON.stringify(dirty)}`);
});
