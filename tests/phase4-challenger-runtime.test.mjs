// Adversarial runtime, motion, browser, XSS, and offline purity regression tests across all 99 Phase 4 diagram types.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const req = createRequire(join(ROOT, 'package.json'));
const srcUrl = pathToFileURL(join(ROOT, 'src/')).href;

for (const f of readdirSync(join(ROOT, 'src'), { recursive: true }).filter(f => f.endsWith('.js')).map(f => f.replaceAll('\\', '/')).sort()) {
  await import(new URL(f, srcUrl));
}

const { diagramOf } = await import('../src/core/registry.js');
const { apply } = await import('../src/core/apply.js');
const { layout, check } = await import('../src/map/api.js');
const { validate } = await import('../src/map/validate.js');
const { describe } = await import('../src/map/insight.js');
const { mapContext } = await import('../src/map/context.js');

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

const SKIP_BROWSER = (!playwrightChromium && 'playwright not installed') || (!hasPythonChrome && 'Chrome not found');

const P4_TYPES = [
  'ai.agent-graph', 'ai.rag-pipeline', 'ai.nn-arch', 'ai.mlops', 'ai.context-budget', 'ai.eval-chart',
  'fin.entity-tree', 'fin.fund-flow',
  'sysml2.general', 'sysml2.interconnection', 'sys.stock-flow', 'sysml2.action-flow', 'sysml2.state-transition', 'sysml2.sequence', 'sysml2.grid', 'sysml2.browser', 'sys.queuing',
  'cloud.oci', 'cloud.cloudflare', 'cloud.alibaba', 'cloud.cncf', 'cloud.hybrid', 'infra.floorplan',
  'devops.cicd', 'devops.traffic-mesh', 'dist.consensus', 'dist.streaming', 'devops.telemetry', 'devops.blast-radius',
  'sec.attack-tree', 'sec.attack-matrix', 'rel.fault-tree', 'sec.bowtie', 'sec.auth-flow', 'rel.event-tree', 'sec.privacy-flow', 'sec.compliance-map',
  'data.dimensional', 'data.lineage', 'data.ontology', 'data.chen-er', 'data.vault', 'data.query-plan',
  'lean.vsm', 'proc.dmn', 'proc.petri-net', 'proc.sipoc', 'proc.cmmn', 'proc.epc', 'proc.idef0',
  'chart.donut', 'chart.boxplot', 'chart.pareto', 'chart.sunburst', 'chart.chord', 'chart.bullet', 'chart.slope', 'chart.bump', 'chart.dumbbell',
  'chart.ridgeline', 'chart.upset', 'chart.calendar', 'chart.candlestick', 'chart.parallel', 'chart.marimekko', 'chart.alluvial', 'chart.forest', 'chart.hexmap',
  'strat.canvas', 'strat.driver-tree', 'strat.roadmap', 'strat.vpc', 'strat.matrix-2x2', 'strat.five-forces', 'strat.empathy-map', 'strat.double-diamond', 'strat.feature-matrix',
  'ux.wireframe', 'ux.sitemap',
  'ed.concept-map', 'ed.argument-map',
  'cs.automata', 'cs.railroad', 'cs.memory', 'cs.data-struct', 'cs.ast', 'cs.kmap', 'cs.statechart',
  'hw.logic-gates', 'hw.schematic', 'ind.pid', 'ind.ladder', 'ind.fluid',
  'sci.network-graph', 'sci.phylo', 'math.markov', 'sci.chem', 'sci.math-plot', 'sci.genogram',
];

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;
const PROBE_ATTR = '9" data-xss-probe="1" x="';
const PROBE_TAG = '<script>alert(1)</script><zz-xss-tag/>';
const PROBE_AMP = '&<>\'" onclick="alert(1)" data-xss-probe="1"><img src=x onerror=alert(1)>';

function findBadSvgAttrs(svg) {
  const hits = [];
  const attrRe = /\b([a-zA-Z_:][\w:.-]*)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = attrRe.exec(svg)) !== null) {
    const [, attr, val] = m;
    if (attr === 'aria-label' || attr.startsWith('data-') || attr === 'title' || attr === 'class') continue;
    if (/\b(NaN|Infinity|undefined|null)\b/.test(val)) hits.push(`${attr}="${val.slice(0, 60)}"`);
  }
  return hits;
}

function findColorLiterals(svg) {
  const stripped = svg
    .replace(/<text\b[^>]*>[\s\S]*?<\/text>/g, '')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/g, '')
    .replace(/aria-label="[^"]*"/g, '');
  return stripped.match(COLOR_RE) || [];
}

test('Hostile boundary, prototype-pollution, numeric extremes, XSS escaping, and SVG purity across all 99 Phase 4 types', () => {
  const prevWarn = console.warn;
  console.warn = () => {};
  try {
    for (const dId of P4_TYPES) {
      const T = diagramOf({ diagram: dId });
      assert.ok(T, `missing ${dId}`);
      const els = (T.elements || []).map(e => (typeof e === 'string' ? e : e.type));
      const lns = (T.lines || []).map(e => (typeof e === 'string' ? e : e.type));

      const numProps = val => ({
        value: val, tokens: val, beforeTokens: val, score: val, ciLow: val, ciHigh: val,
        weight: val, probability: val, count: val, min: val, max: val, q1: val, q2: val, q3: val,
        median: val, open: val, close: val, high: val, low: val, volume: val, start: val, end: val,
        effect: val, x: val, y: val, q: val, r: val, rate: val, latency: val, cost: val, rows: val,
        equity: val, amount: val, percent: val, actual: val, target: val, duration: val, ct: val, co: val,
        uptime: val, before: val, after: val, level: val, depth: val, order: val, size: val,
        capacity: val, utilization: val, limit: val, threshold: val, wait: val,
      });

      const xssProps = {
        role: PROBE_TAG, model: PROBE_ATTR, tag: PROBE_AMP, owner: PROBE_ATTR, badge: PROBE_TAG,
        category: PROBE_ATTR, status: PROBE_AMP, metric: PROBE_TAG, shape: PROBE_ATTR, unit: PROBE_AMP,
        expr: PROBE_TAG, formula: PROBE_ATTR, notes: PROBE_AMP, description: PROBE_TAG,
        w: PROBE_ATTR, h: PROBE_ATTR, x: PROBE_ATTR, y: PROBE_ATTR,
      };
      if (T.props) {
        for (const list of Object.values(T.props)) {
          if (Array.isArray(list)) for (const p of list) if (p && p.name && !(p.name in xssProps)) xssProps[p.name] = PROBE_AMP;
        }
      }

      const scenarios = [
        ['empty', () => ({ schemaVersion: 2, title: '', nodes: [], edges: [], views: [{ id: 'v', title: '', diagram: dId, nodeIds: [] }] })],
        ['single', () => ({ schemaVersion: 2, title: 'S', nodes: [{ id: 'n1', type: els[0], label: 'Only' }], edges: [], views: [{ id: 'v', title: 'S', diagram: dId, nodeIds: ['n1'] }] })],
        ['missingLabels', () => ({
          schemaVersion: 2, title: '',
          nodes: [{ id: 'n1', type: els[0] }, { id: 'n2', type: els[1 % els.length], label: '', props: undefined }],
          edges: lns.length ? [{ id: 'e1', type: lns[0], from: 'n1', to: 'n2' }] : [],
          views: [{ id: 'v', title: '', diagram: dId, nodeIds: ['n1', 'n2'] }],
        })],
        ['allZero', () => ({
          schemaVersion: 2, title: 'Z',
          nodes: [{ id: 'n1', type: els[0], label: 'A', props: numProps(0) }, { id: 'n2', type: els[1 % els.length], label: 'B', props: numProps(0) }],
          edges: lns.length ? [{ id: 'e1', type: lns[0], from: 'n1', to: 'n2', props: numProps(0) }] : [],
          views: [{ id: 'v', title: 'Z', diagram: dId, nodeIds: ['n1', 'n2'], props: numProps(0) }],
        })],
        ['allNeg', () => ({
          schemaVersion: 2, title: 'N',
          nodes: [{ id: 'n1', type: els[0], label: 'A', props: numProps(-5) }, { id: 'n2', type: els[1 % els.length], label: 'B', props: numProps(-5) }],
          edges: lns.length ? [{ id: 'e1', type: lns[0], from: 'n1', to: 'n2', props: numProps(-5) }] : [],
          views: [{ id: 'v', title: 'N', diagram: dId, nodeIds: ['n1', 'n2'], props: numProps(-5) }],
        })],
        ['allNaN', () => ({
          schemaVersion: 2, title: 'NaN',
          nodes: [{ id: 'n1', type: els[0], label: 'A', props: numProps(NaN) }, { id: 'n2', type: els[1 % els.length], label: 'B', props: numProps(1e9) }],
          edges: lns.length ? [{ id: 'e1', type: lns[0], from: 'n1', to: 'n2', props: numProps(NaN) }] : [],
          views: [{ id: 'v', title: 'NaN', diagram: dId, nodeIds: ['n1', 'n2'], props: numProps(NaN) }],
        })],
        ['protoKeys', () => ({
          schemaVersion: 2, title: 'Proto',
          nodes: [{ id: '__proto__', type: els[0], label: 'P' }, { id: 'constructor', type: els[1 % els.length], label: 'C' }, { id: 'toString', type: els[0], label: 'T' }],
          edges: lns.length ? [{ id: 'hasOwnProperty', type: lns[0], from: '__proto__', to: 'constructor', label: 'valueOf' }] : [],
          views: [{ id: 'v', title: 'Proto', diagram: dId, nodeIds: ['__proto__', 'constructor', 'toString'] }],
        })],
        ['nullProto', () => {
          const n1 = Object.assign(Object.create(null), { id: 'n1', type: els[0], label: 'NP1', props: Object.create(null) });
          const n2 = Object.assign(Object.create(null), { id: 'n2', type: els[1 % els.length], label: 'NP2', props: Object.create(null) });
          const v = Object.assign(Object.create(null), { id: 'v', title: 'NP', diagram: dId, nodeIds: ['n1', 'n2'] });
          return Object.assign(Object.create(null), { schemaVersion: 2, title: 'NP', nodes: [n1, n2], edges: [], views: [v] });
        }],
        ['xss', () => ({
          schemaVersion: 2, title: PROBE_TAG,
          nodes: [
            { id: 'n1' + PROBE_ATTR, type: els[0], label: PROBE_TAG, props: { ...xssProps } },
            { id: 'n2' + PROBE_TAG, type: els[1 % els.length], label: PROBE_ATTR, props: { ...xssProps } },
            { id: 'n3&<>', type: els[2 % els.length], label: PROBE_AMP, props: { ...xssProps } },
          ],
          edges: lns.length ? [{ id: 'e1' + PROBE_ATTR, type: lns[0], from: 'n1' + PROBE_ATTR, to: 'n2' + PROBE_TAG, label: PROBE_AMP, props: { ...xssProps } }] : [],
          views: [{ id: 'v', title: PROBE_AMP, diagram: dId, nodeIds: ['n1' + PROBE_ATTR, 'n2' + PROBE_TAG, 'n3&<>'] }],
        })],
      ];

      for (const [sName, build] of scenarios) {
        const m = build();
        assert.doesNotThrow(() => validate(m), `${dId} ${sName} validate`);
        assert.doesNotThrow(() => layout(m, 'v'), `${dId} ${sName} layout`);
        assert.doesNotThrow(() => check(m, 'v'), `${dId} ${sName} check`);
        assert.doesNotThrow(() => describe(m, 'v'), `${dId} ${sName} describe`);
        const { markup } = mapContext(m).buildView('v');
        assert.ok(markup.includes('<svg'), `${dId} ${sName} svg`);
        assert.deepEqual(findColorLiterals(markup), [], `${dId} ${sName} literal colors`);
        assert.deepEqual(findBadSvgAttrs(markup), [], `${dId} ${sName} bad SVG attrs`);
        if (sName === 'xss') {
          assert.equal(/data-xss-probe="1"|<script\b|<zz-xss-tag\b|<img\b/i.test(markup), false, `${dId} XSS breakout in SVG`);
        }
      }

      if (T.edits) {
        const pm = scenarios[6][1]();
        const pv = pm.views[0];
        assert.doesNotThrow(() => {
          const r1 = T.edits.rename(pm, pv, '__proto__', 'Updated');
          if (r1 && !r1.error) apply(pm, Array.isArray(r1) ? r1 : (r1.commands || []));
          const r2 = T.edits.remove(pm, pv, ['__proto__'], false);
          if (r2 && !r2.error) apply(pm, Array.isArray(r2) ? r2 : (r2.commands || []));
        }, `${dId} edits with __proto__`);
      }
      assert.equal(({}).polluted, undefined, `${dId} prototype pollution`);
    }
  } finally {
    console.warn = prevWarn;
  }
});

test('Regression: live DOM scrub/interact/simulate across all 99 Phase 4 types handles quotes and selector metacharacters in node.id without SyntaxError', {
  skip: SKIP_BROWSER,
}, async () => {
  const srcFiles = readdirSync(join(ROOT, 'src'), { recursive: true }).filter(f => f.endsWith('.js')).map(f => f.replaceAll('\\', '/')).sort();
  const tmpHtml = join(tmpdir(), `um-p4-dom-reg-${process.pid}.html`);
  const html = `<!DOCTYPE html><html><body><div id="host"></div><script type="module">
const P4 = ${JSON.stringify(P4_TYPES)};
for (const f of ${JSON.stringify(srcFiles)}) await import(${JSON.stringify(srcUrl)} + f);
const { diagramOf } = await import(${JSON.stringify(srcUrl)} + 'core/registry.js');
const { mapContext } = await import(${JSON.stringify(srcUrl)} + 'map/context.js');
window.__runProbe = () => {
  const errs = [];
  const host = document.getElementById('host');
  for (const dId of P4) {
    const T = diagramOf({ diagram: dId });
    const els = (T.elements || []).map(e => typeof e === 'string' ? e : e.type);
    const lns = (T.lines || []).map(e => typeof e === 'string' ? e : e.type);
    const id1 = 'n1" onclick="alert(1)';
    const id2 = 'n2[0].bar';
    const m = {
      schemaVersion: 2, title: 'T',
      nodes: [
        { id: id1, type: els[0], label: 'A', props: { value: 30, tokens: 3000 } },
        { id: id2, type: els[1 % els.length], label: 'B', props: { value: 70, tokens: 7000 } },
      ],
      edges: lns.length ? [{ id: 'e1"x', type: lns[0], from: id1, to: id2, label: 'e' }] : [],
      views: [{ id: 'v', title: 'T', diagram: dId, nodeIds: [id1, id2] }],
    };
    const { g, markup } = mapContext(m).buildView('v');
    host.innerHTML = markup;
    const svg = host.querySelector('svg');
    if (svg.querySelector('script, img, [onclick], [onerror]')) errs.push(dId + ': DOM XSS found');
    for (const t of [0, 0.5, 1]) {
      try { T.motion.scrub(svg, g, t); }
      catch (e) { errs.push(dId + ' scrub(' + t + '): ' + e.name + ': ' + e.message); }
    }
    if (typeof T.motion.interact === 'function') {
      try { T.motion.interact(svg, g, id1, true); T.motion.interact(svg, g, id1, false); }
      catch (e) { errs.push(dId + ' interact: ' + e.name + ': ' + e.message); }
    }
    if (typeof T.motion.simulate === 'function') {
      for (const mode of ['trace', 'fault', 'before', 'after']) {
        try { T.motion.simulate(svg, g, { mode, active: true }); T.motion.simulate(svg, g, { mode, active: false }); }
        catch (e) { errs.push(dId + ' simulate(' + mode + '): ' + e.name + ': ' + e.message); }
      }
    }
  }
  return errs;
};
window.__ready = true;
</script></body></html>`;

  writeFileSync(tmpHtml, html);
  const browser = await playwrightChromium.launch({ headless: true, args: ['--allow-file-access-from-files'] });
  try {
    const page = await browser.newPage();
    await page.goto(`file://${tmpHtml}`);
    await page.waitForFunction(() => window.__ready === true, { timeout: 15000 });
    const errs = await page.evaluate(() => window.__runProbe());
    assert.deepEqual(errs, [], `Live DOM motion/selector/XSS errors:\n${errs.join('\n')}`);
  } finally {
    await browser.close();
    rmSync(tmpHtml, { force: true });
  }
});

test('Offline network interception, scrub determinism, .um-still, reduced-motion, and controls on representative Phase 4 standalone pages', {
  skip: SKIP_BROWSER,
}, async () => {
  const models = {
    'ai.agent-graph': {
      schemaVersion: 2, title: 'Agent', root: 'v',
      nodes: [
        { id: 'sup', type: 'ai.Supervisor', label: 'Planner' },
        { id: 'ag1', type: 'ai.Agent', label: 'Worker' },
      ],
      edges: [{ id: 'e1', type: 'ai.Delegate', from: 'sup', to: 'ag1', label: 'task' }],
      views: [{ id: 'v', title: 'Agent', diagram: 'ai.agent-graph', nodeIds: ['sup', 'ag1'] }],
      ctls: ['[data-umctl="trace"]'],
    },
    'sec.attack-tree': {
      schemaVersion: 2, title: 'Attack Tree', root: 'v',
      nodes: [
        { id: 'g', type: 'sec.ThreatGoal', label: 'Goal' },
        { id: 'l', type: 'sec.AttackLeaf', label: 'Leaf' },
      ],
      edges: [{ id: 'e1', type: 'sec.Decompose', from: 'g', to: 'l' }],
      views: [{ id: 'v', title: 'Attack Tree', diagram: 'sec.attack-tree', nodeIds: ['g', 'l'] }],
      ctls: ['[data-umctl="trace"]'],
    },
    'lean.vsm': {
      schemaVersion: 2, title: 'VSM', root: 'v',
      nodes: [
        { id: 'p1', type: 'lean.Process', label: 'Build', props: { ct: 60, wait: 120, beforeCt: 90 } },
        { id: 'p2', type: 'lean.Process', label: 'Ship', props: { ct: 30, wait: 60, beforeCt: 45 } },
      ],
      edges: [{ id: 'e1', type: 'lean.MaterialPush', from: 'p1', to: 'p2' }],
      views: [{ id: 'v', title: 'VSM', diagram: 'lean.vsm', nodeIds: ['p1', 'p2'] }],
      ctls: ['[data-ad="before"]'],
    },
    'chart.donut': {
      schemaVersion: 2, title: 'Donut', root: 'v',
      nodes: [
        { id: 's1', type: 'chart.Slice', label: 'A', props: { value: 60 } },
        { id: 's2', type: 'chart.Slice', label: 'B', props: { value: 40 } },
      ],
      edges: [],
      views: [{ id: 'v', title: 'Donut', diagram: 'chart.donut', nodeIds: ['s1', 's2'] }],
      ctls: [],
    },
    'cs.automata': {
      schemaVersion: 2, title: 'DFA', root: 'v',
      nodes: [
        { id: 'q0', type: 'cs.State', label: 'q0', props: { initial: true } },
        { id: 'q1', type: 'cs.AcceptState', label: 'q1', props: { accepting: true } },
      ],
      edges: [{ id: 't1', type: 'cs.Transition', from: 'q0', to: 'q1', label: '1' }],
      views: [{ id: 'v', title: 'DFA', diagram: 'cs.automata', nodeIds: ['q0', 'q1'] }],
      ctls: ['[data-umctl="trace"]'],
    },
    'devops.blast-radius': {
      schemaVersion: 2, title: 'Blast Radius', root: 'v',
      nodes: [
        { id: 'o', type: 'devops.Origin', label: 'DB' },
        { id: 'd', type: 'devops.AffectedService', label: 'API' },
      ],
      edges: [{ id: 'e1', type: 'devops.ImpactEdge', from: 'o', to: 'd', label: '500' }],
      views: [{ id: 'v', title: 'Blast Radius', diagram: 'devops.blast-radius', nodeIds: ['o', 'd'] }],
      ctls: ['[data-umctl="trace"]', '[data-umctl="fault"]'],
    },
    'strat.feature-matrix': {
      schemaVersion: 2, title: 'Feature Matrix', root: 'v',
      nodes: [
        { id: 'f1', type: 'strat.Feature', label: 'Offline', props: { us: 'full', compA: 'none' } },
        { id: 'f2', type: 'strat.Feature', label: 'Motion', props: { us: 'full', compA: 'partial' } },
      ],
      edges: [],
      views: [{ id: 'v', title: 'Feature Matrix', diagram: 'strat.feature-matrix', nodeIds: ['f1', 'f2'] }],
      ctls: ['[data-ad="before"]'],
    },
    'sci.math-plot': {
      schemaVersion: 2, title: 'Plot', root: 'v',
      nodes: [
        { id: 'f1', type: 'sci.FunctionCurve', label: 'sin(x)', props: { fn: 'sin' } },
        { id: 'p1', type: 'sci.PlotPoint', label: 'Zero', props: { x: 0, y: 0 } },
      ],
      edges: [],
      views: [{ id: 'v', title: 'Plot', diagram: 'sci.math-plot', nodeIds: ['f1', 'p1'] }],
      ctls: [],
    },
  };

  const dir = mkdtempSync(join(tmpdir(), 'um-p4-pw-reg-'));
  const browser = await playwrightChromium.launch({ headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1160, height: 740 } });
    const externalReqs = [];
    const errors = [];
    await ctx.route('**/*', route => {
      const url = route.request().url();
      if (/^(file|data|blob):/i.test(url)) return route.continue();
      externalReqs.push(url);
      return route.abort();
    });

    for (const [dId, spec] of Object.entries(models)) {
      const { ctls, ...model } = spec;
      const slug = dId.replace('.', '-');
      const mPath = join(dir, `${slug}.json`);
      const htmlPath = join(dir, `${slug}.html`);
      writeFileSync(mPath, JSON.stringify(model));
      execFileSync('python3', ['umlimator.py', 'render', mPath, '--out', htmlPath, '--no-check'], { cwd: ROOT, stdio: 'pipe' });

      const p = await ctx.newPage();
      p.on('console', msg => { if (msg.type() === 'error') errors.push(`${dId}: ${msg.text()}`); });
      p.on('pageerror', err => errors.push(`${dId}: ${err.message}`));

      await p.goto(`file://${htmlPath}#shot=1&at=0`);
      await p.waitForFunction(() => document.querySelector('.umlimator')?.shadowRoot?.querySelector('svg.map-svg')?.dataset?.at === '0', { timeout: 10000 });
      const scrub = await p.evaluate(() => {
        const svg = document.querySelector('.umlimator').shadowRoot.querySelector('svg.map-svg');
        const snap = () => [...svg.querySelectorAll('.node')].map(n => [n.dataset.id, getComputedStyle(n).opacity, n.style.transform || '']);
        window.__umSeek(0.5);
        const a = snap();
        window.__umSeek(0.5);
        const b = snap();
        window.__umSeek(1);
        const at1 = svg.dataset.at;
        const lowOp = [...svg.querySelectorAll('.node')].filter(n => parseFloat(getComputedStyle(n).opacity) < 0.99).length;
        const leftover = svg.querySelectorAll('.um-wave, .um-trace-hot, .um-rc-hot, .um-cell-hot, .um-attack-edge, .tour-dot').length;
        return { a, b, at1, lowOp, leftover };
      });
      assert.deepEqual(scrub.a, scrub.b, `${dId} scrub(0.5) deterministic`);
      assert.equal(scrub.at1, '1', `${dId} seek(1) sets data-at=1`);
      assert.equal(scrub.lowOp, 0, `${dId} resting opacity at t=1`);
      assert.equal(scrub.leftover, 0, `${dId} clean resting state at t=1`);

      if (ctls.length) {
        await p.goto(`file://${htmlPath}`);
        await p.waitForFunction(() => !!document.querySelector('.umlimator')?.shadowRoot?.querySelector('svg.map-svg'), { timeout: 10000 });
        for (const sel of ctls) {
          const toggled = await p.evaluate(s => {
            const btn = document.querySelector('.umlimator').shadowRoot.querySelector(s);
            if (!btn) return false;
            const b0 = btn.getAttribute('aria-pressed');
            btn.click();
            const b1 = btn.getAttribute('aria-pressed');
            return b0 !== b1;
          }, sel);
          assert.equal(toggled, true, `${dId} control ${sel} toggles aria-pressed`);
        }
      }

      const pStill = await ctx.newPage();
      pStill.on('console', msg => { if (msg.type() === 'error') errors.push(`${dId} still: ${msg.text()}`); });
      pStill.on('pageerror', err => errors.push(`${dId} still: ${err.message}`));
      await pStill.emulateMedia({ reducedMotion: 'reduce' });
      await pStill.goto(`file://${htmlPath}#still=1`);
      await pStill.waitForFunction(() => !!document.querySelector('.umlimator')?.shadowRoot?.querySelector('svg.map-svg'), { timeout: 10000 });
      const stillOk = await pStill.evaluate(() => {
        const sr = document.querySelector('.umlimator').shadowRoot;
        const stage = sr.querySelector('.stage');
        const svg = sr.querySelector('svg.map-svg');
        const running = svg.getAnimations ? svg.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length : 0;
        return !!stage?.classList.contains('um-still') && running === 0;
      });
      assert.equal(stillOk, true, `${dId} #still=1 applies .um-still with 0 running animations`);
      await pStill.close();
      await p.close();
    }

    assert.deepEqual(externalReqs, [], `External network requests made: ${externalReqs.join(', ')}`);
    assert.deepEqual(errors, [], `Browser console/page errors: ${errors.join(' | ')}`);
    await ctx.close();
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
