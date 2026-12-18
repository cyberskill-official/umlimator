// node bench/competitive/adapters/selftest.mjs <tool> [data.json]   renders one dataset once and prints what came back.
import { loadAdapter, coldRun, extractGeometry, prepare, closeBrowser, BENCH, readFileSync, existsSync } from '../lib.mjs';
const [tool, data = `${BENCH}data/sample.json`] = process.argv.slice(2);
const a = await loadAdapter(tool), g = JSON.parse(readFileSync(data, 'utf8'));
const { src, out } = prepare(a, g, `${BENCH}out/selftest/${tool}`);
const r = await coldRun(a.cmd(src, out(0)));
console.log(`${a.meta.tool} ${a.meta.version}  exit ${r.code}  ${Math.round(r.ms)} ms  artifact ${existsSync(out(0)) ? out(0) : 'MISSING'}`);
if (r.code !== 0 || !existsSync(out(0))) { console.log('stderr:', r.err.slice(-800), '\nstdout:', r.out.slice(-400)); process.exit(1); }
const { geo, loadMs, consoleErrors } = await extractGeometry(a, out(0), g, { shot: `${BENCH}out/selftest/${tool}/${g.id}.png` });
await closeBrowser();
const ids = new Set(g.nodes.map(n => n.id)), want = new Set(g.edges.map(e => `${e.from}>${e.to}`));
const got = geo.edges.flatMap(e => e.bidir ? [`${e.from}>${e.to}`, `${e.to}>${e.from}`] : [`${e.from}>${e.to}`]);
console.log(`load ${Math.round(loadMs)} ms, size ${Math.round(geo.size?.w)}x${Math.round(geo.size?.h)}, fontPx ${geo.fontPx}, scale ${geo.scale ?? 1}`);
console.log(`nodes ${geo.nodes.length}/${g.nodes.length} (unknown ids: ${geo.nodes.filter(n => !ids.has(n.id)).map(n => n.id).join(',') || 'none'}; missing: ${g.nodes.filter(n => !geo.nodes.some(m => m.id === n.id)).map(n => n.id).join(',') || 'none'})`);
console.log(`groups ${geo.groups.length}/${g.groups.length}  edges drawn ${geo.edges.length}, source ${g.edges.length}, missing: ${[...want].filter(k => !got.includes(k)).join(' ') || 'none'}`);
console.log(`texts ${geo.texts?.length ?? 0}  label mismatches: ${g.nodes.filter(n => { const m = geo.nodes.find(x => x.id === n.id); return m && m.text !== n.label; }).map(n => n.id).join(',') || 'none'}`);
console.log('first node', JSON.stringify(geo.nodes[0]), '\nfirst edge', JSON.stringify({ ...geo.edges[0], pts: geo.edges[0]?.pts.length + ' pts ' + JSON.stringify(geo.edges[0]?.pts.slice(0, 2)) }));
if (consoleErrors.length) console.log('console errors:', consoleErrors.slice(0, 3));
