#!/usr/bin/env node
// Line coverage of the Node test suite, from the lcov files its shards wrote (node --test --experimental-test-coverage
// --test-reporter=lcov): merges them (a line is covered when any shard ran it) and prints a table by source folder and the
// total. A report, not a gate: it exits 0 whatever the numbers, and 1 only when no lcov record was read.
//   node tools/coverage.mjs <lcov file or folder>...
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const files = process.argv.slice(2).flatMap(p => (statSync(p).isDirectory() ? readdirSync(p, { recursive: true }).map(f => join(p, f)).filter(f => /\.(info|lcov)$/.test(f)) : [p]));
const lines = new Map(); // source file -> line -> hits
for (const f of files) {
  let src = null;
  for (const l of readFileSync(f, 'utf8').split('\n')) {
    if (l.startsWith('SF:')) { src = relative(process.cwd(), l.slice(3)).split(sep).join('/'); if (!lines.has(src)) lines.set(src, new Map()); }
    else if (l.startsWith('DA:') && src) { const [n, hits] = l.slice(3).split(',').map(Number); const m = lines.get(src); m.set(n, (m.get(n) || 0) + hits); }
    else if (l === 'end_of_record') src = null;
  }
}
if (!lines.size) { console.error('tools/coverage.mjs: no lcov record read from ' + (files.join(', ') || 'no file')); process.exit(1); }

const group = f => { const p = f.split('/'); return p[0] === 'src' && p.length > 2 ? `src/${p[1]}/` : p.length > 1 ? `${p[0]}/` : f; };
const by = new Map();
for (const [f, m] of lines) {
  if (f.startsWith('tests/') || f.startsWith('..')) continue;
  const g = by.get(group(f)) || { files: 0, found: 0, hit: 0 };
  g.files++; g.found += m.size; g.hit += [...m.values()].filter(h => h > 0).length;
  by.set(group(f), g);
}
const pct = g => (g.found ? (100 * g.hit / g.found).toFixed(1) : '-').padStart(6);
console.log(`| ${'folder'.padEnd(24)} | files | lines | covered | % |\n|---|---:|---:|---:|---:|`);
const total = { files: 0, found: 0, hit: 0 };
for (const [k, g] of [...by].sort()) {
  console.log(`| ${k.padEnd(24)} | ${g.files} | ${g.found} | ${g.hit} | ${pct(g)} |`);
  total.files += g.files; total.found += g.found; total.hit += g.hit;
}
console.log(`| ${'total'.padEnd(24)} | ${total.files} | ${total.found} | ${total.hit} | ${pct(total)} |`);
