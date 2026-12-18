// node bench/competitive/umlimator-lib-time.mjs   supplementary: the library path (layout() in Node, no browser), fresh process per run
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const REPO = process.env.UMLIMATOR_REPO || fileURLToPath(new URL('../../', import.meta.url)).replace(/\/$/, '');
const BENCH = new URL('.', import.meta.url).pathname, { toSource } = await import('./adapters/umlimator.mjs');
const sets = ['s8', 's16', 'm30', 'l60', 'l120', 'xl300', 'home_umlimator', 'home_archify', 'e_cycles', 'e_labels', 'e_disconnected', 'e_hub', 'e_nested'], out = {};
const child = `(async()=>{const t0=performance.now(); const L=await import('${REPO}/lib/umlimator-all.js'); const t1=performance.now(); const m=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')); const g=L.layout(m,'overview'); const t2=performance.now(); const v=L.validate?L.validate(m):null; console.log(JSON.stringify({importMs:t1-t0,layoutMs:t2-t1,nodes:g.nodes.length,edges:g.edges.length,sig:require('crypto').createHash('sha256').update(JSON.stringify([g.nodes.map(n=>[n.id,n.x,n.y,n.w,n.h]),g.edges.map(e=>e.pts)])).digest('hex').slice(0,16)}));})();`;
mkdirSync(`${BENCH}out/lib`, { recursive: true });
for (const id of sets) { if (!existsSync(`${BENCH}data/${id}.json`)) { console.log(id.padEnd(16), `skipped: data/${id}.json is missing${id === 'home_archify' ? ' (setup.sh writes it from the Archify clone)' : ''}`); continue; }
  const g = JSON.parse(readFileSync(`${BENCH}data/${id}.json`, 'utf8')), src = `${BENCH}out/lib/${id}.json`; writeFileSync(src, toSource(g).text); const runs = [];
  for (let i = 0; i < 5; i++) { const t0 = performance.now(); const r = JSON.parse(execFileSync('node', ['--input-type=commonjs', '-e', child, src], { encoding: 'utf8', timeout: 180000 })); runs.push({ ...r, wallMs: performance.now() - t0 }); }
  const med = k => runs.map(r => r[k]).sort((a, b) => a - b)[2]; out[id] = { nodes: runs[0].nodes, edgesDrawn: runs[0].edges, importMs: Math.round(med('importMs')), layoutMs: Math.round(med('layoutMs')), wallMs: Math.round(med('wallMs')), deterministic: runs.every(r => r.sig === runs[0].sig) };
  console.log(id.padEnd(16), JSON.stringify(out[id])); }
writeFileSync(`${BENCH}out/lib/umlimator-lib-time.json`, JSON.stringify(out, null, 1));
