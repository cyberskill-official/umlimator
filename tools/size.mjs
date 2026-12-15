#!/usr/bin/env node
// Size budgets of the built package. For each package entry (package.json "exports") and each extra file below, prints
// the raw and gzip -9 bytes of what a page loads for it: its file and every file of lib/ it imports, each compressed on
// its own (as a server sends them). Fails when an entry is more than 5% over its budget in tools/size.json, or has no
// budget there. A change that grows a bundle on purpose records the new sizes with --write and says why in the pull request.
//   node tools/size.mjs           print, and exit 1 on an entry over its budget
//   node tools/size.mjs --write   record the current sizes as the budgets
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SLACK = 0.05;
// built files that are no package entry but that pages load by path
const EXTRA = { 'lib/umlimator-all.min.js': './lib/umlimator-all.min.js' };
const BUDGETS = join(ROOT, 'tools/size.json');

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const entries = Object.fromEntries([
  ...Object.entries(pkg.exports).map(([k, t]) => [k, typeof t === 'string' ? t : t.default]),
  ...Object.entries(EXTRA),
]);

const sizes = new Map();
const sizeOf = file => {
  if (!sizes.has(file)) { const b = readFileSync(file); sizes.set(file, [b.length, gzipSync(b, { level: 9 }).length]); }
  return sizes.get(file);
};
// a file and the files it imports, statically (import ... from, export ... from), relative paths only
const closure = (file, seen = new Set()) => {
  if (seen.has(file)) return seen;
  seen.add(file);
  if (file.endsWith('.js')) {
    for (const m of readFileSync(file, 'utf8').matchAll(/(?:^|[;\n])\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"](\.{1,2}\/[^'"]+)['"]/g)) closure(join(dirname(file), m[1]), seen);
  }
  return seen;
};

const now = {};
for (const [name, target] of Object.entries(entries)) {
  const files = [...closure(join(ROOT, target))];
  now[name] = { raw: 0, gzip: 0, files: files.map(f => relative(ROOT, f)).sort() };
  for (const f of files) { const [r, g] = sizeOf(f); now[name].raw += r; now[name].gzip += g; }
}

if (process.argv.includes('--write')) {
  const out = { about: 'Size budgets of the package entries, in bytes, raw and gzip -9, each with the lib/ files it imports. tools/size.mjs fails when an entry is more than 5% over its budget; node tools/size.mjs --write records the current sizes.', entries: {} };
  for (const [k, v] of Object.entries(now)) out.entries[k] = { raw: v.raw, gzip: v.gzip };
  writeFileSync(BUDGETS, JSON.stringify(out, null, 1) + '\n');
  console.log(`recorded ${Object.keys(now).length} budgets in tools/size.json`);
  process.exit(0);
}

const budgets = JSON.parse(readFileSync(BUDGETS, 'utf8')).entries;
const kb = n => (n / 1000).toFixed(1).padStart(8);
const bad = [];
console.log(`${'entry'.padEnd(26)}${'raw KB'.padStart(8)}${'gzip KB'.padStart(9)}${'budget'.padStart(9)}  files`);
for (const [k, v] of Object.entries(now)) {
  const b = budgets[k];
  const over = !b ? 'no budget' : v.gzip > b.gzip * (1 + SLACK) ? `gzip ${v.gzip} > ${b.gzip} + 5%` : v.raw > b.raw * (1 + SLACK) ? `raw ${v.raw} > ${b.raw} + 5%` : '';
  if (over) bad.push(`${k}: ${over}`);
  console.log(`${k.padEnd(26)}${kb(v.raw)}${kb(v.gzip)} ${b ? kb(b.gzip) : '       -'}  ${v.files.length}${over ? `  OVER: ${over}` : ''}`);
}
for (const k of Object.keys(budgets)) if (!(k in now)) bad.push(`${k}: a budget for an entry the package no longer has`);
if (bad.length) {
  console.error(`\n${bad.length} size budget(s) broken:\n  ${bad.join('\n  ')}\nShrink it, or record the growth on purpose: node tools/size.mjs --write`);
  process.exit(1);
}
console.log(`\n${Object.keys(now).length} entries within 5% of their budgets (tools/size.json)`);
