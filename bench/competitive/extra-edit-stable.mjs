// node bench/competitive/extra-edit-stable.mjs [--in out/raw]   labelled variant: umlimator's opt-in stable layout (CLI
// `diff BEFORE AFTER`, which draws AFTER with stableFrom), for every edit pair of m30 that the raw folder holds a source
// for. Needs a run of umlimator on m30 and the pairs first; writes <in>/../edit-stable/edit-stable.json for report.mjs.
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { loadAdapter, coldRun, extractGeometry, closeBrowser, BENCH, readFileSync, writeFileSync, mkdirSync } from './lib.mjs';
import { editStability } from './metrics.mjs';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const IN = `${BENCH}${arg('--in', 'out/raw')}`, REPO = process.env.UMLIMATOR_REPO || fileURLToPath(new URL('../../', import.meta.url));
const a = await loadAdapter('umlimator'), dir = `${IN}/../edit-stable`; mkdirSync(dir, { recursive: true });
const base = JSON.parse(readFileSync(`${IN}/umlimator/m30.json`, 'utf8')).geometry, out = {};
for (const id of ['m30_add', 'm30_del', 'm30_ren', 'm30_edge', 'm30_move'].filter(id => existsSync(`${IN}/umlimator/work/${id}.json`))) { const g = JSON.parse(readFileSync(`${BENCH}data/${id}.json`, 'utf8')), page = `${dir}/${id}.html`;
  const r = await coldRun([process.env.UMLIMATOR_PYTHON || 'python3', `${REPO}/umlimator.py`, 'diff', `${IN}/umlimator/work/m30.json`, `${IN}/umlimator/work/${id}.json`, '--out', page]);
  if (r.code !== 0) { out[id] = { error: (r.err || r.out).slice(-400) }; continue; }
  const { geo } = await extractGeometry(a, page, g, { shot: `${dir}/${id}.png` }); out[id] = { ms: Math.round(r.ms), ...editStability(base, geo) }; console.log(id, JSON.stringify(out[id])); }
await closeBrowser(); writeFileSync(`${dir}/edit-stable.json`, JSON.stringify(out, null, 1));
