// node bench/competitive/snapshot.mjs [--in out/results] [--machine "..."]
// Runs nothing. Turns report.mjs's output (<in>/results.json and results.md, relative to bench/competitive/) into the
// committed snapshot (results/snapshot.json, results/snapshot.md) and rewrites the result tables of docs/benchmarks.md
// (between its `snapshot:start` and `snapshot:end` comments). --machine names the machine when the results do not
// (results from before run.mjs recorded it).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BENCH = fileURLToPath(new URL('./', import.meta.url)), REPO = fileURLToPath(new URL('../../', import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const IN = new URL(arg('--in', 'out/results').replace(/\/?$/, '/'), new URL('./', import.meta.url));

// No local path in a committed file: any path through a bench folder becomes bench/competitive/..., the kit's old
// dependency folder its new name, a home folder ~/.
const scrub = (s) => s.split(BENCH).join('bench/competitive/').split(REPO).join('')
  .replace(/[^\s"'(]*\/bench\/(?:competitive\/)?(?=(?:out|adapters|deps|data)\/)/g, 'bench/competitive/')
  .replace(/adapters\/_deps\//g, 'deps/').replace(/\/(?:Users|home)\/[^/\s"']+\//g, '~/');
const res = JSON.parse(scrub(readFileSync(new URL('results.json', IN), 'utf8')));
const md = scrub(readFileSync(new URL('results.md', IN), 'utf8'));
const m = res.machine;
const machine = arg('--machine', m ? `${m.os} (${m.cores} cores, ${m.memGB} GB), Node ${m.node}, Chrome ${m.chrome}` : null);
if (!machine) { console.error('the results name no machine: pass --machine "..."'); process.exit(1); }
const snap = { date: res.generated.slice(0, 10), generated: res.generated, machine, umlimator: res.tools.umlimator?.version ?? null, ...res };
delete snap.machine; snap.machine = machine;
writeFileSync(`${BENCH}results/snapshot.json`, JSON.stringify(snap, null, 1) + '\n');
writeFileSync(`${BENCH}results/snapshot.md`, `# Competitive benchmark snapshot, ${snap.date}\n\nMachine: ${machine}. umlimator ${snap.umlimator}. Written by \`node bench/competitive/snapshot.mjs\` from report.mjs's output; see README.md.\n\n${md.trim()}\n`);

// ---- the page's tables
const cell = (x) => String(x).replace(/\*/g, '\\*').replace(/\|/g, '\\|').replace(/</g, '&lt;').replace(/\{/g, '&#123;').replace(/\}/g, '&#125;');
const tools = Object.keys(res.tools), f1 = (x) => x == null ? 'n/a' : x.toFixed(1), pct = (x) => x == null ? 'n/a' : Math.round(x * 100) + '%';
const table = (head, rows) => `| ${head.map(cell).join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.map(cell).join(' | ')} |`).join('\n')}\n`;
let page = `Snapshot of ${snap.date}: umlimator ${snap.umlimator}, measured on ${machine}. The full tables, with every raw count, are in [bench/competitive/results/snapshot.md](https://github.com/cyberskill-official/umlimator/blob/main/bench/competitive/results/snapshot.md).\n\n`;
page += '### Tools and versions\n\n' + table(['Tool', 'Version', 'Configuration'], tools.map((t) => [t, res.tools[t].version, res.tools[t].config]));
page += '\n### Score per task (0-100; P = usable as delivered)\n\n' + table(['Task', ...tools], Object.entries(res.tasks).map(([d, row]) =>
  [d, ...tools.map((t) => !row[t] ? 'not run' : row[t].failed ? `0 (${row[t].failed})` : `${f1(row[t].score)}${row[t].pass ? ' P' : ''}`)]));
page += '\n### Mean score and passes per block\n\n' + table(['Block', ...tools], Object.entries(res.blocks).map(([b, row]) =>
  [b, ...tools.map((t) => row[t] ? `${f1(row[t].mean)} (${row[t].passes}/${row[t].of})` : 'not run')]));
page += '\n### Edit stability (m30 with one node and two edges added; m30 with one node removed)\n\n' + table(['Tool', 'add: order kept', 'add: mean shift', 'del: order kept', 'del: mean shift', 'score'],
  Object.entries(res.edit).map(([t, e]) => [t, pct(e.add.order), pct(e.add.shift), pct(e.del.order), pct(e.del.shift), f1(e.score)]));
page += '\n### Robustness (not scored)\n\n' + table(['Tool', 'Edge to an undeclared node', 'One node'], Object.entries(res.robustness).map(([t, r]) => [t, r.dangling.split(':')[0], r.single]));
if (Object.keys(res.big ?? {}).length) page += '\n### Addition: bigger graphs (not in the blocks or means)\n\n' + table(['Task', ...tools], Object.entries(res.big).map(([d, row]) =>
  [d, ...tools.map((t) => !row[t] ? 'not run' : row[t].failed ? `0 (${row[t].failed})` : `${f1(row[t].score)}${row[t].pass ? ' P' : ''}`)]));
else page += '\n### Addition: bigger graphs\n\nNot in this snapshot (added after it was measured).\n';
const PAIRS = ['m30_add', 'm30_del', 'm30_ren', 'm30_edge', 'm30_move'];
if (Object.keys(res.edit5 ?? {}).length) page += '\n### Addition: edit stability over five edits (score per edit, mean)\n\n' + table(['Tool', ...PAIRS, 'mean'], Object.entries(res.edit5).map(([t, e]) => [t, ...PAIRS.map((d) => f1(e[d]?.score)), f1(e.score)]));
else page += '\n### Addition: edit stability over five edits\n\nNot in this snapshot (added after it was measured).\n';

const DOC = `${REPO}docs/benchmarks.md`, doc = readFileSync(DOC, 'utf8'), a = '<!-- snapshot:start -->', b = '<!-- snapshot:end -->';
if (!doc.includes(a) || !doc.includes(b)) { console.error(`${DOC} has no ${a} ... ${b} section`); process.exit(1); }
writeFileSync(DOC, doc.slice(0, doc.indexOf(a) + a.length) + '\n\n' + page + '\n' + doc.slice(doc.indexOf(b)));
console.log(`snapshot ${snap.date} (umlimator ${snap.umlimator}, ${tools.length} tools) -> results/snapshot.json, results/snapshot.md, docs/benchmarks.md`);
