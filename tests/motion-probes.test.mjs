// Regression tests for Phase 3 motion scrubbing, controls, and virtual-clock determinism.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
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

const SKIP_BROWSER = (!playwrightChromium && 'playwright not installed') || (!hasPythonChrome && 'Chrome not found');

test('Regression: original diagram types respect scrub() computed opacity/transform at #shot=1&at=0|0.5|1 without WAAPI override', {
  skip: SKIP_BROWSER,
}, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'um-reg-waapi-'));
  let browser;
  try {
    const mPath = join(dir, 'uml-state-machine.json');
    const htmlPath = join(dir, 'uml-state-machine.html');
    writeFileSync(mPath, JSON.stringify({
      schemaVersion: 2,
      title: 'State Machine Probe',
      root: 'sm',
      nodes: [
        { id: 'init', type: 'uml.Pseudostate', label: 'Start', props: { kind: 'initial' } },
        { id: 'idle', type: 'uml.State', label: 'Idle', props: { entry: 'resetTimer()' } },
        { id: 'busy', type: 'uml.State', label: 'Busy', props: { do: 'process()' } },
        { id: 'done', type: 'uml.FinalState', label: 'Done' },
      ],
      edges: [
        { id: 't1', type: 'uml.Transition', from: 'init', to: 'idle' },
        { id: 't2', type: 'uml.Transition', from: 'idle', to: 'busy', props: { trigger: 'start' } },
        { id: 't3', type: 'uml.Transition', from: 'busy', to: 'done', props: { trigger: 'finish' } },
      ],
      views: [{ id: 'sm', title: 'State Machine', diagram: 'uml.state-machine', nodeIds: ['init', 'idle', 'busy', 'done'] }],
    }));
    execFileSync('python3', [
      'umlimator.py', 'render', mPath, '--out', htmlPath, '--no-check',
    ], { cwd: ROOT, stdio: 'pipe' });

    browser = await playwrightChromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1160, height: 740 } });
    await page.goto(`file://${htmlPath}#shot=1&at=0`);
    await page.waitForFunction(() => {
      const h = document.querySelector('.umlimator');
      return h && h.shadowRoot && h.shadowRoot.querySelector('svg.map-svg')?.dataset?.at === '0';
    }, { timeout: 15000 });

    const res = await page.evaluate(() => {
      const svg = document.querySelector('.umlimator').shadowRoot.querySelector('svg.map-svg');
      const inspect = () => [...svg.querySelectorAll('.node[data-id]')].map(el => ({
        id: el.dataset.id,
        sOp: el.style.opacity,
        cOp: getComputedStyle(el).opacity,
      }));
      const at0 = inspect();
      window.__umSeek(0.5);
      const at05 = inspect();
      window.__umSeek(1);
      const at1 = inspect();
      return { at0, at05, at1 };
    });

    const mismatches0 = res.at0.filter(n => n.sOp && Math.abs(parseFloat(n.cOp) - parseFloat(n.sOp)) > 0.02);
    assert.deepEqual(mismatches0, [], `WAAPI overrode scrub(0) opacity: ${JSON.stringify(mismatches0.slice(0, 3))}`);

    const mismatches05 = res.at05.filter(n => n.sOp && Math.abs(parseFloat(n.cOp) - parseFloat(n.sOp)) > 0.02);
    assert.deepEqual(mismatches05, [], `WAAPI overrode scrub(0.5) opacity: ${JSON.stringify(mismatches05.slice(0, 3))}`);

    const incomplete1 = res.at1.filter(n => n.sOp && Math.abs(parseFloat(n.cOp) - parseFloat(n.sOp)) > 0.02);
    assert.deepEqual(incomplete1, [], `WAAPI animation incomplete at seek(1): ${JSON.stringify(incomplete1.slice(0, 3))}`);
  } finally {
    if (browser) await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Regression: strat.wardley Evolve slider moves evolveTo components and seek(1) applies computed transform immediately without CSS transition lag', {
  skip: SKIP_BROWSER,
}, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'um-reg-wardley-'));
  let browser;
  try {
    const model = {
      schemaVersion: 2,
      title: 'Wardley Evolve Regression',
      root: 'w',
      nodes: [
        { id: 'u1', type: 'strat.UserNeed', label: 'User', props: { evolution: 0.5, visibility: 0.9 } },
        { id: 'c1', type: 'strat.Component', label: 'App', props: { evolution: 0.25, visibility: 0.6, evolveTo: 0.85, inertia: true } },
      ],
      edges: [{ id: 'd1', type: 'strat.Dependency', from: 'u1', to: 'c1' }],
      views: [{ id: 'w', title: 'W', diagram: 'strat.wardley', nodeIds: ['u1', 'c1'] }],
    };
    const mPath = join(dir, 'w.json');
    const htmlPath = join(dir, 'w.html');
    writeFileSync(mPath, JSON.stringify(model));
    execFileSync('python3', ['umlimator.py', 'render', mPath, '--out', htmlPath, '--no-check'], { cwd: ROOT, stdio: 'pipe' });

    browser = await playwrightChromium.launch({ headless: true });

    // 1. Interactive Evolve slider must move c1 toward evolveTo
    const p1 = await browser.newPage({ viewport: { width: 1160, height: 740 } });
    await p1.goto(`file://${htmlPath}`);
    await p1.waitForFunction(() => !!document.querySelector('.umlimator')?.shadowRoot?.querySelector('.um-motion-ctl input'), { timeout: 15000 });
    await p1.waitForTimeout(550);
    const sliderRes = await p1.evaluate(() => {
      const sr = document.querySelector('.umlimator').shadowRoot;
      const sl = sr.querySelector('.um-motion-ctl input[type="range"]');
      const c1 = sr.querySelector('.node[data-id="c1"]');
      sl.value = '100';
      sl.dispatchEvent(new Event('input', { bubbles: true }));
      return { styleTransform: c1.style.transform, computedTransform: getComputedStyle(c1).transform };
    });
    assert.notEqual(sliderRes.styleTransform, '', 'Wardley Evolve slider at 100% must transform evolveTo component');
    await p1.close();

    // 2. #shot=1&at=1 must snap computed transform immediately without 200ms CSS transition lag
    const p2 = await browser.newPage({ viewport: { width: 1160, height: 740 } });
    await p2.goto(`file://${htmlPath}#shot=1&at=1`);
    await p2.waitForFunction(() => document.querySelector('.umlimator')?.shadowRoot?.querySelector('svg.map-svg')?.dataset?.at === '1', { timeout: 15000 });
    const immediate = await p2.evaluate(() => {
      const c1 = document.querySelector('.umlimator').shadowRoot.querySelector('.node[data-id="c1"]');
      return { styleTransform: c1.style.transform, computedTransform: getComputedStyle(c1).transform };
    });
    assert.ok(immediate.styleTransform.includes('translateX('), `expected translateX on c1, got ${immediate.styleTransform}`);
    assert.notEqual(immediate.computedTransform, 'matrix(1, 0, 0, 1, 0, 0)', 'seekMode must not lag behind seek(1) due to CSS transition');
    await p2.close();
  } finally {
    if (browser) await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Regression: sci.exploded Explode slider matches SCI_EXPLODED.motion.scrub (0% assembled, 100% exploded)', {
  skip: SKIP_BROWSER,
}, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'um-reg-exploded-'));
  let browser;
  try {
    const mPath = join(dir, 'sci-exploded.json');
    const htmlPath = join(dir, 'sci-exploded.html');
    writeFileSync(mPath, JSON.stringify({
      schemaVersion: 2,
      title: 'Exploded Probe',
      root: 'ex',
      nodes: [
        { id: 'asm', type: 'sci.Assembly', label: 'Motor Hub' },
        { id: 'p1', type: 'sci.Part', label: 'Housing', parent: 'asm', props: { offset: 0 } },
        { id: 'p2', type: 'sci.Part', label: 'Rotor', parent: 'asm', props: { offset: 1 } },
        { id: 'p3', type: 'sci.Part', label: 'Endcap', parent: 'asm', props: { offset: 2 } },
      ],
      edges: [
        { id: 'ax1', type: 'sci.ExplodeAxis', from: 'p1', to: 'p2' },
        { id: 'ax2', type: 'sci.ExplodeAxis', from: 'p2', to: 'p3' },
      ],
      views: [{ id: 'ex', title: 'Exploded', diagram: 'sci.exploded', nodeIds: ['asm', 'p1', 'p2', 'p3'] }],
    }));
    execFileSync('python3', [
      'umlimator.py', 'render', mPath, '--out', htmlPath, '--no-check',
    ], { cwd: ROOT, stdio: 'pipe' });

    browser = await playwrightChromium.launch({ headless: true });
    const p = await browser.newPage({ viewport: { width: 1160, height: 740 } });
    await p.goto(`file://${htmlPath}`);
    await p.waitForFunction(() => !!document.querySelector('.umlimator')?.shadowRoot?.querySelector('.um-motion-ctl input'), { timeout: 15000 });
    await p.waitForTimeout(550);

    const sliderRes = await p.evaluate(() => {
      const sr = document.querySelector('.umlimator').shadowRoot;
      const sl = sr.querySelector('.um-motion-ctl input[type="range"]');
      const first = sr.querySelector('.node[data-id]');
      sl.value = '0';
      sl.dispatchEvent(new Event('input', { bubbles: true }));
      const at0 = first.style.transform;
      sl.value = '100';
      sl.dispatchEvent(new Event('input', { bubbles: true }));
      const at100 = first.style.transform;
      return { at0, at100 };
    });
    assert.notEqual(sliderRes.at0, '', 'sci.exploded at 0% (Assemble) should translate parts inward');
    assert.equal(sliderRes.at100, '', 'sci.exploded at 100% (Explode) should rest at laid-out exploded positions');
    await p.close();
  } finally {
    if (browser) await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
