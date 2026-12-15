// Shared harness pieces: cold runs with wall-clock and hashes, geometry extraction in Chrome.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(new URL('./deps/harness/', import.meta.url));   // playwright-core, pinned in deps/harness (setup.sh)
const { chromium } = require('playwright-core');
import { rdp } from './metrics.mjs';

export const BENCH = new URL('.', import.meta.url).pathname;
export const loadAdapter = async name => import(pathToFileURL(`${BENCH}adapters/${name}.mjs`).href);
export const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex');

export function coldRun(argv, timeoutMs = 180000, cwd) {
  return new Promise(res => {
    const t0 = process.hrtime.bigint(); let out = '', err = '', done = false;
    const c = spawn(argv[0], argv.slice(1), { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => { if (!done) { c.kill('SIGKILL'); } }, timeoutMs);
    c.stdout.on('data', d => { if (out.length < 20000) out += d; }); c.stderr.on('data', d => { if (err.length < 20000) err += d; });
    c.on('error', e => { done = true; clearTimeout(timer); res({ code: -1, ms: 0, out, err: String(e), timeout: false }); });
    c.on('close', (code, sig) => { done = true; clearTimeout(timer); res({ code, ms: Number(process.hrtime.bigint() - t0) / 1e6, out: out.slice(-3000), err: err.slice(-3000), timeout: sig === 'SIGKILL' }); });
  });
}

let browser = null;
// The system Google Chrome (CHROME_PATH: another Chrome binary).
export async function getBrowser() { if (browser && !browser.isConnected()) browser = null; /* Chrome went away mid-run: start it again */ return browser ??= await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, headless: true } : { channel: 'chrome', headless: true }); }
export async function closeBrowser() { if (browser) await browser.close(); browser = null; }

// Open an artifact, wait for the adapter's `ready`, run `extract`. Returns { geo, loadMs, consoleErrors }.
export async function extractGeometry(adapter, artifact, graph, { shot, timeout = 120000 } = {}) {
  if (adapter.meta.artifact === 'json') return { geo: await adapter.extractFromFile(artifact, graph), loadMs: 0, consoleErrors: [] };
  const b = await getBrowser();
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await ctx.newPage(); const consoleErrors = [];
  page.on('pageerror', e => consoleErrors.push(String(e).slice(0, 300)));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300)); });
  try {
    const t0 = performance.now();
    await page.goto(pathToFileURL(artifact).href, { waitUntil: 'commit', timeout });
    await page.waitForFunction(`(${adapter.ready})()`, null, { timeout, polling: 'raf' });
    const loadMs = performance.now() - t0;
    await page.waitForTimeout(300);
    if (shot) await page.screenshot({ path: shot, fullPage: false }).catch(() => {});   // the view a reader gets on opening, before any zoom change
    // returned as a string (a very large object can destroy the execution context on the way back), then thinned: the path keeps its shape within 0.25 px
    const geo = JSON.parse(await page.evaluate(`Promise.resolve((${adapter.extract})(${JSON.stringify(graph)})).then(g => JSON.stringify(g))`));
    for (const e of geo.edges || []) { e.sampled = e.pts.length; e.pts = rdp(e.pts, 0.25).map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]); }
    return { geo, loadMs, consoleErrors };
  } finally { await ctx.close(); }
}

export function prepare(adapter, graph, dir, tag = '') {
  mkdirSync(dir, { recursive: true });
  const s = adapter.toSource(graph), src = `${dir}/${graph.id}${tag}.${s.ext}`;
  writeFileSync(src, s.text);
  const ext = adapter.meta.artifact === 'html' ? 'html' : adapter.meta.artifact === 'json' ? 'layout.json' : 'svg';
  return { src, out: i => `${dir}/${graph.id}${tag}.run${i}.${ext}` };
}
export { existsSync, rmSync, readFileSync, writeFileSync, mkdirSync };
