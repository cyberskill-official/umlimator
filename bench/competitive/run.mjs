// node bench/competitive/run.mjs --tools umlimator,mermaid --data s8,m30 [--runs 5] [--out out/raw] [--validated]
// (--out is relative to bench/competitive/)
// One tool x dataset at a time, every render a fresh process. Raw results: <out>/<tool>/<dataset>.json
import { loadAdapter, coldRun, extractGeometry, prepare, getBrowser, closeBrowser, sha, BENCH, readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from './lib.mjs';
import { measure, sameGeometry, timeScore, taskScore } from './metrics.mjs';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const tools = arg('--tools', '').split(',').filter(Boolean), sets = arg('--data', '').split(',').filter(Boolean), outRoot = `${BENCH}${arg('--out', 'out/raw')}`, validated = process.argv.includes('--validated');
const median = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const ROBUST = new Set(['r_dangling', 'r_single']);

for (const tool of tools) {
  const a = await loadAdapter(tool);
  for (const id of sets) {
    const g = JSON.parse(readFileSync(`${BENCH}data/${id}.json`, 'utf8')), n = Number(arg('--runs', g.nodes.length > 200 ? 3 : 5));
    const dir = `${outRoot}/${tool}`, work = `${dir}/work`; mkdirSync(work, { recursive: true });
    const { src, out } = prepare(a, g, work);
    const rec = { tool: a.meta.tool, adapter: tool, meta: a.meta, dataset: id, nodes: g.nodes.length, edges: g.edges.length, groups: g.groups.length, when: new Date().toISOString(), cmd: a.cmd(src, out(0)).join(' '), runs: [] };
    for (let i = 0; i < n; i++) { if (existsSync(out(i))) rmSync(out(i)); let r = await coldRun(a.cmd(src, out(i))), flake = null; if (!(r.code === 0 && existsSync(out(i)))) { const again = await coldRun(a.cmd(src, out(i))); if (again.code === 0 && existsSync(out(i))) { flake = (r.err || r.out).replace(/\s+/g, ' ').slice(-200); r = again; } } const ok = r.code === 0 && existsSync(out(i));
      rec.runs.push({ i, code: r.code, ms: Math.round(r.ms), timeout: r.timeout, ok, flake, sha: ok ? sha(out(i)) : null, bytes: ok ? readFileSync(out(i)).length : 0, err: ok ? r.err.slice(-300) : r.err.slice(-1500), out: ok ? '' : r.out.slice(-1500) });
      if (!ok && i === 0) break; }
    rec.renderMs = median(rec.runs.filter(r => r.ok).map(r => r.ms)); rec.bytesSame = rec.runs.every(r => r.sha && r.sha === rec.runs[0].sha);
    rec.ok = rec.runs.length === n && rec.runs.every(r => r.ok); rec.flakes = rec.runs.filter(r => r.flake).length;
    if (rec.runs[0].ok) {
      try {
        const loads = [], first = await extractGeometry(a, out(0), g, { shot: `${dir}/${id}.png` }); loads.push(first.loadMs); rec.consoleErrors = first.consoleErrors.slice(0, 5); rec.geometry = first.geo;
        const others = [];   // run 0 opened again (a page that lays out at load can differ with the same bytes), run 1, and any run whose bytes differ
        if (a.meta.artifact === 'html') for (let k = 0; k < 2; k++) { const again = await extractGeometry(a, out(0), g); loads.push(again.loadMs); if (k === 0) others.push(['run0-reload', again.geo]); }
        const seen = new Set([rec.runs[0].sha]); for (const r of rec.runs.slice(1)) if (r.ok && (r.i === 1 || !seen.has(r.sha))) { seen.add(r.sha); others.push([`run${r.i}`, (await extractGeometry(a, out(r.i), g)).geo]); }
        rec.loadMs = a.meta.artifact === 'html' ? Math.round(median(loads)) : 0;
        rec.stability = others.map(([what, geo]) => ({ what, ...sameGeometry(first.geo, geo) }));
        const worst = Math.max(0, ...rec.stability.map(s => s.nodeShare)), same = rec.ok && rec.stability.every(s => s.nodeShare === 0 && s.edgesSame);
        rec.S = same ? 100 : 50 * (1 - worst);
        rec.metrics = measure(g, first.geo);
        const seconds = (rec.renderMs + rec.loadMs) / 1000, t = timeScore(seconds, g.nodes.length); rec.seconds = +seconds.toFixed(3); rec.T = t.score; rec.timeAnchors = [t.good, t.bad];
        rec.score = rec.ok ? taskScore({ F: rec.metrics.F, R: rec.metrics.R, T: rec.T, S: rec.S }) : 0;
        const f = rec.metrics.fidelity, r = rec.metrics.readability;
        rec.pass = rec.ok && [f.NR, f.ER, f.LR, f.GR].every(x => x == null || x === 1) && f.phantomNodes + f.phantomEdges === 0 && r.overlapPairs === 0 && r.through === 0 && r.clashes === 0 && same && seconds < t.bad;
      } catch (e) { rec.extractError = String(e).slice(0, 600); rec.score = 0; rec.pass = false; }
    } else { rec.score = 0; rec.pass = false; }
    if (validated && a.cmdValidated) { const v = []; for (let i = 0; i < 2; i++) { const r = await coldRun(a.cmdValidated(src, `${work}/${id}.validated.${a.meta.artifact === 'html' ? 'html' : 'svg'}`), 300000); v.push({ code: r.code, ms: Math.round(r.ms), tail: (r.out + r.err).slice(-1200) }); } rec.validated = { ms: median(v.map(x => x.ms)), code: v[0].code, tail: v[0].tail }; }
    for (let i = 2; i < n; i++) if (existsSync(out(i))) rmSync(out(i));   // keep run 0 and 1 as evidence, drop the rest
    writeFileSync(`${dir}/${id}.json`, JSON.stringify(rec));
    const m = rec.metrics, f = m?.fidelity, r = m?.readability;
    console.log(`${tool.padEnd(12)} ${id.padEnd(15)} ${rec.runs[0].ok ? `score ${rec.score.toFixed(1).padStart(5)} ${ROBUST.has(id) ? '(robustness)' : rec.pass ? 'PASS' : 'fail'}  F ${m?.F.toFixed(0)} R ${m?.R.toFixed(0)} T ${rec.T?.toFixed(0)} S ${rec.S}  | nodes ${f?.nodesDrawn}/${f?.nodesSource} edges ${f?.edgesMatched}/${f?.edgesSource} lab ${f?.labelsMatched}/${f?.labelsSource} grp ${f?.groupOk}/${f?.groupItems} ph ${f?.phantomNodes}+${f?.phantomEdges} | ov ${r?.overlapPairs} thru ${r?.through} x ${r?.crossings} clash ${r?.clashes} fit ${r?.fitFontPx}px detour ${r?.detour} | ${rec.seconds}s` : `FAILED exit ${rec.runs[0].code}${rec.runs[0].timeout ? ' (timeout)' : ''}: ${(rec.runs[0].err || rec.runs[0].out).replace(/\s+/g, ' ').slice(-220)}`}${rec.extractError ? '  EXTRACT ERROR ' + rec.extractError : ''}`);
  }
}
// The machine and browser of this run, for the report (an addition: no score uses it).
{ const os = await import('node:os'); mkdirSync(outRoot, { recursive: true });
  writeFileSync(`${outRoot}/machine.json`, JSON.stringify({ os: `${os.type()} ${os.release()} ${os.arch()}`, cpu: os.cpus()[0]?.model, cores: os.cpus().length, memGB: Math.round(os.totalmem() / 2 ** 30), node: process.version, chrome: await (await getBrowser()).version(), when: new Date().toISOString() }, null, 1)); }
await closeBrowser();
