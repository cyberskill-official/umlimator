// node bench/competitive/report.mjs [--in out/raw] [--out out/results]   aggregates raw records into results.json and results.md
// (paths relative to bench/competitive/). Local paths in error texts are written relative to bench/competitive/.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { editStability } from './metrics.mjs';
import { fileURLToPath } from 'node:url';
const BENCH = new URL('.', import.meta.url).pathname, arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const IN = `${BENCH}${arg('--in', 'out/raw')}`, OUT = `${BENCH}${arg('--out', 'out/results')}`; mkdirSync(OUT, { recursive: true });
const BLOCKS = { 'Scale ladder': ['s8', 's16', 'm30', 'l60', 'l120', 'xl300'], 'Home and away': ['home_umlimator', 'home_archify'], 'Edge cases': ['e_cycles', 'e_labels', 'e_disconnected', 'e_hub', 'e_nested'] };
const GRAPH = Object.values(BLOCKS).flat(), ORDER = ['umlimator', 'umlimator-screen', 'archify', 'archify-standard', 'mermaid', 'mermaid-elk', 'd2', 'd2-elk', 'graphviz', 'likec4', 'mermaid-dagre', 'graphviz-native', 'plantuml'];
// Additions (2026-12-15, DEVIATIONS.md 9-11): reported in sections of their own, never in the blocks above.
const BIG = ['big400', 'big600', 'big1000'], PAIRS = ['m30_add', 'm30_del', 'm30_ren', 'm30_edge', 'm30_move'];
// every tool with at least one record: a tool whose s8 run is missing is listed too, with "not run" where a record is missing
const recsOf = t => { try { return readdirSync(`${IN}/${t}`).filter(f => f.endsWith('.json')).sort(); } catch { return []; } };
const tools = readdirSync(IN).filter(t => recsOf(t).length).sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);
const rec = (t, d) => existsSync(`${IN}/${t}/${d}.json`) ? JSON.parse(readFileSync(`${IN}/${t}/${d}.json`, 'utf8')) : null;
const mean = xs => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null, f1 = x => x == null ? 'n/a' : x.toFixed(1), pct = x => x == null ? 'n/a' : Math.round(x * 100) + '%';
const res = { generated: new Date().toISOString(), machine: existsSync(`${IN}/machine.json`) ? JSON.parse(readFileSync(`${IN}/machine.json`, 'utf8')) : null, tools: {}, tasks: {}, blocks: {}, edit: {}, robustness: {}, big: {}, edit5: {} }; let md = '';
if (res.machine) md += `Measured on ${res.machine.os} (${res.machine.cores} cores, ${res.machine.memGB} GB), Node ${res.machine.node}, Chrome ${res.machine.chrome}; last run ${res.machine.when}.\n\n`;
for (const t of tools) { const r = rec(t, 's8') ?? recsOf(t).map(f => rec(t, f.slice(0, -5))).find(x => x?.meta); res.tools[t] = r?.meta ?? { version: 'n/a', role: 'n/a', config: 'n/a', artifact: 'n/a' }; }
md += '## Tools\n\n| Tool | Version | Role | Configuration | Artifact |\n|---|---|---|---|---|\n' + tools.map(t => `| ${t} | ${res.tools[t].version} | ${res.tools[t].role} | ${res.tools[t].config} | ${res.tools[t].artifact} |`).join('\n') + '\n\n';

md += '## Score per task (0-100; P = passes the "usable as delivered" criterion)\n\n| Task | nodes/edges | ' + tools.join(' | ') + ' |\n|---|---|' + tools.map(() => '---').join('|') + '|\n';
for (const d of GRAPH) { res.tasks[d] = {}; let row = null;
  const cells = tools.map(t => { const r = rec(t, d); if (!r) return 'not run'; row ??= `${r.nodes}/${r.edges}`;
    res.tasks[d][t] = { score: r.score, pass: !!r.pass, F: r.metrics?.F ?? 0, R: r.metrics?.R ?? 0, T: r.T ?? 0, S: r.S ?? 0, seconds: r.seconds ?? null, renderMs: r.renderMs, loadMs: r.loadMs ?? null, validatedMs: r.validated?.ms ?? null, bytes: r.runs[0].bytes, bytesSame: r.bytesSame,
      failed: !r.runs[0].ok ? (r.runs[0].timeout ? 'timeout' : `exit ${r.runs[0].code}`) : r.extractError ? 'extract error' : null, fidelity: r.metrics?.fidelity && (({ issues, ...x }) => x)(r.metrics.fidelity), readability: r.metrics?.readability && (({ throughList, clashList, sub, ...x }) => ({ ...x, ...r.metrics.unscored }))(r.metrics.readability), stability: r.stability };
    return res.tasks[d][t].failed ? `0 (${res.tasks[d][t].failed})` : `${f1(r.score)}${r.pass ? ' P' : ''}`; });
  md += `| ${d} | ${row} | ${cells.join(' | ')} |\n`; }
md += '\n## Mean score and passes per block\n\n| Block | ' + tools.join(' | ') + ' |\n|---|' + tools.map(() => '---').join('|') + '|\n';
for (const [b, ds] of Object.entries(BLOCKS)) { res.blocks[b] = {}; md += `| ${b} (${ds.length}) | ` + tools.map(t => { const xs = ds.map(d => res.tasks[d][t]).filter(Boolean); const m = mean(xs.map(x => x.score)), p = xs.filter(x => x.pass).length; res.blocks[b][t] = { mean: m, passes: p, of: xs.length }; return `${f1(m)} (${p}/${xs.length} pass)`; }).join(' | ') + ' |\n'; }
{ res.blocks.All = {}; md += `| All graph tasks (${GRAPH.length}) | ` + tools.map(t => { const xs = GRAPH.map(d => res.tasks[d][t]).filter(Boolean); const m = mean(xs.map(x => x.score)), p = xs.filter(x => x.pass).length; res.blocks.All[t] = { mean: m, passes: p, of: xs.length }; return `${f1(m)} (${p}/${xs.length})`; }).join(' | ') + ' |\n'; }

const sub = (title, fn) => { md += `\n## ${title}\n\n| Task | ` + tools.join(' | ') + ' |\n|---|' + tools.map(() => '---').join('|') + '|\n'; for (const d of GRAPH) md += `| ${d} | ` + tools.map(t => { const x = res.tasks[d][t]; return !x ? 'not run' : x.failed ? x.failed : fn(x); }).join(' | ') + ' |\n'; };
sub('Fidelity F and what was drawn (nodes, edges, edge labels, group membership; ph = phantom nodes+edges)', x => `${f1(x.F)}: n ${x.fidelity.nodesDrawn}/${x.fidelity.nodesSource} e ${x.fidelity.edgesMatched}/${x.fidelity.edgesSource} l ${x.fidelity.labelsMatched}/${x.fidelity.labelsSource} g ${x.fidelity.groupOk}/${x.fidelity.groupItems}${x.fidelity.phantomNodes + x.fidelity.phantomEdges ? ` ph ${x.fidelity.phantomNodes}+${x.fidelity.phantomEdges}` : ''}${x.fidelity.NR < 1 && x.fidelity.nodesDrawn === x.fidelity.nodesSource ? ' (label text differs)' : ''}`);
sub('Readability R and raw defects (ov = overlapping node pairs, th = lines through a box, x = crossings, cl = label clashes, fit = label px when fitted to 1920x1080, size in px)', x => `${f1(x.R)}: ov ${x.readability.overlapPairs} th ${x.readability.through} x ${x.readability.crossings} cl ${x.readability.clashes}${x.readability.groupOverlapPairs || x.readability.foreignInGroup ? ` [group boxes overlapping ${x.readability.groupOverlapPairs}, nodes inside a foreign group ${x.readability.foreignInGroup}]` : ''} fit ${x.readability.fitFontPx ?? '?'}px, ${x.readability.width}x${x.readability.height}`);
sub('Time: seconds to a usable picture = cold render + page draw (validated mode in brackets where the tool has one)', x => `${x.seconds}s = ${x.renderMs}+${x.loadMs} ms${x.validatedMs ? ` [${(x.validatedMs / 1000).toFixed(1)}s]` : ''}`);
sub('Stability: same geometry on every run / same bytes on every run; artifact size', x => `${x.S === 100 ? 'same' : `DIFFERS (S ${f1(x.S)})`} / ${x.bytesSame ? 'same bytes' : 'bytes differ'}; ${(x.bytes / 1024).toFixed(0)} KB`);

md += '\n## Edit stability (m30 -> one node and two edges added; m30 -> one node removed)\n\n| Tool | add: order kept | add: mean shift | add: nodes moved | del: order kept | del: mean shift | del: nodes moved | score (mean) |\n|---|---|---|---|---|---|---|---|\n';
for (const t of tools) { const b = rec(t, 'm30'), a = rec(t, 'm30_add'), d = rec(t, 'm30_del'); if (!b?.geometry || !a?.geometry || !d?.geometry) { md += `| ${t} | not available | | | | | | |\n`; continue; }
  const ea = editStability(b.geometry, a.geometry), ed = editStability(b.geometry, d.geometry); res.edit[t] = { add: ea, del: ed, score: (ea.score + ed.score) / 2 };
  md += `| ${t} | ${pct(ea.order)} | ${pct(ea.shift)} of diagonal | ${pct(ea.moved)} | ${pct(ed.order)} | ${pct(ed.shift)} of diagonal | ${pct(ed.moved)} | ${f1(res.edit[t].score)} |\n`; }

const ES = `${IN}/../edit-stable/edit-stable.json`;   // written by extra-edit-stable.mjs next to the raw folder
if (existsSync(ES)) { const v = JSON.parse(readFileSync(ES, 'utf8')); if (v.m30_add?.order != null && v.m30_del?.order != null) { res.edit['umlimator (diff, stableFrom)'] = { add: v.m30_add, del: v.m30_del, score: (v.m30_add.score + v.m30_del.score) / 2, variant: true };
  md += `| umlimator (CLI diff, opt-in stable layout) | ${pct(v.m30_add.order)} | ${pct(v.m30_add.shift)} of diagonal | ${pct(v.m30_add.moved)} | ${pct(v.m30_del.order)} | ${pct(v.m30_del.shift)} of diagonal | ${pct(v.m30_del.moved)} | ${f1(res.edit['umlimator (diff, stableFrom)'].score)} |\n`; } }
md += '\n## Robustness\n\n| Tool | r_dangling (edge to an undeclared node) | r_single (one node) |\n|---|---|---|\n';
for (const t of tools) { const r = rec(t, 'r_dangling'), s = rec(t, 'r_single'); let v = 'not run';
  if (r) { const said = (r.runs[0].err + r.runs[0].out).replace(/\s+/g, ' '), f = r.metrics?.fidelity;
    v = !r.runs[0].ok ? (/n_ghost/.test(said) ? `PASS: refuses and names it ("${said.slice(-160).trim()}")` : `PARTIAL: fails without naming the id ("${said.slice(-160).trim()}")`)
      : /n_ghost/.test(said) ? `PASS: draws and warns ("${said.slice(-160).trim()}")` : f.phantomNodes ? `FAIL: silently draws a phantom node (${f.phantomNodes})` : f.edgesMatched < f.edgesSource ? 'FAIL: silently drops the edge' : `check by hand (drawn ${f.edgesMatched}/${f.edgesSource})`; }
  const sv = !s ? 'not run' : s.runs[0].ok && s.metrics?.fidelity.nodesDrawn === 1 ? 'PASS' : `FAIL (${s.runs[0].ok ? 'node not drawn' : 'exit ' + s.runs[0].code})`;
  res.robustness[t] = { dangling: v, single: sv }; md += `| ${t} | ${v.replace(/\|/g, '\\|')} | ${sv} |\n`; }

// ---- Additions (2026-12-15): bigger graphs, and edit stability over five pairs. Not part of any block or mean above.
if (BIG.some(d => tools.some(t => rec(t, d)))) {
  md += '\n## Addition: bigger graphs (2026-12-15; not in the blocks or means above)\n\n| Task | nodes/edges | ' + tools.join(' | ') + ' |\n|---|---|' + tools.map(() => '---').join('|') + '|\n';
  for (const d of BIG.filter(d => tools.some(t => rec(t, d)))) { res.big[d] = {}; let row = null;
    const cells = tools.map(t => { const r = rec(t, d); if (!r) return 'not run'; row ??= `${r.nodes}/${r.edges}`; const f = r.metrics?.fidelity, q = r.metrics?.readability;
      const failed = !r.runs[0].ok ? (r.runs[0].timeout ? 'timeout' : `exit ${r.runs[0].code}`) : r.extractError ? 'extract error' : null;
      res.big[d][t] = { score: r.score, pass: !!r.pass, failed, F: r.metrics?.F ?? 0, R: r.metrics?.R ?? 0, T: r.T ?? 0, S: r.S ?? 0, seconds: r.seconds ?? null, fidelity: f && (({ issues, ...x }) => x)(f), readability: q && (({ throughList, clashList, sub, ...x }) => x)(q) };
      return failed ? `0 (${failed})` : `${f1(r.score)}${r.pass ? ' P' : ''}: n ${f.nodesDrawn}/${f.nodesSource} e ${f.edgesMatched}/${f.edgesSource} ov ${q.overlapPairs} th ${q.through} x ${q.crossings} cl ${q.clashes}, ${r.seconds}s`; });
    md += `| ${d} | ${row} | ${cells.join(' | ')} |\n`; } }
if (PAIRS.slice(2).some(d => tools.some(t => rec(t, d)))) {
  md += '\n## Addition: edit stability over five edits of m30 (2026-12-15; order kept / mean shift of the diagonal, score per pair, mean of the five)\n\n| Tool | ' + PAIRS.join(' | ') + ' | mean score |\n|---|' + PAIRS.map(() => '---').join('|') + '|---|\n';
  for (const t of tools) { const b = rec(t, 'm30'); const per = PAIRS.map(d => { const a = rec(t, d); return b?.geometry && a?.geometry ? editStability(b.geometry, a.geometry) : null; });
    if (per.every(Boolean)) res.edit5[t] = { ...Object.fromEntries(PAIRS.map((d, i) => [d, per[i]])), score: mean(per.map(e => e.score)) };
    md += `| ${t} | ${per.map(e => e ? `${pct(e.order)} / ${pct(e.shift)}, ${f1(e.score)}` : 'not available').join(' | ')} | ${f1(res.edit5[t]?.score)} |\n`; }
  if (existsSync(ES)) { const v = JSON.parse(readFileSync(ES, 'utf8')); if (PAIRS.every(d => v[d]?.order != null)) { res.edit5['umlimator (diff, stableFrom)'] = { ...Object.fromEntries(PAIRS.map(d => [d, v[d]])), score: mean(PAIRS.map(d => v[d].score)), variant: true };
    md += `| umlimator (CLI diff, opt-in stable layout) | ${PAIRS.map(d => `${pct(v[d].order)} / ${pct(v[d].shift)}, ${f1(v[d].score)}`).join(' | ')} | ${f1(res.edit5['umlimator (diff, stableFrom)'].score)} |\n`; } } }

md += '\n## Issues per task (first few, as read from the drawn picture)\n';
for (const t of tools) { md += `\n### ${t}\n\n`; for (const d of GRAPH) { const r = rec(t, d); if (!r?.metrics) { if (r) md += `- ${d}: ${r.runs[0].ok ? r.extractError : (r.runs[0].err || r.runs[0].out).replace(/\s+/g, ' ').slice(-240)}\n`; continue; }
  const xs = [...r.metrics.fidelity.issues.slice(0, 4), ...r.metrics.readability.throughList.slice(0, 3), ...r.metrics.readability.clashList.slice(0, 3)]; if (xs.length) md += `- ${d}: ${xs.join('; ')}\n`; } }
// No local path leaves this script: the bench folder, then the repository, then any home folder.
const REPO = fileURLToPath(new URL('../../', import.meta.url)), local = x => x.split(BENCH).join('bench/competitive/').split(REPO).join('').replace(/\/(?:Users|home)\/[^/\s"']+\//g, '~/');
md = local(md); writeFileSync(`${OUT}/results.json`, local(JSON.stringify(res, null, 1))); writeFileSync(`${OUT}/results.md`, md); console.log(md.split('\n## Fidelity')[0]);
