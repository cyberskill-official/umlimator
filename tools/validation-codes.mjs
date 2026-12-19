#!/usr/bin/env node
// Writes the table of validate()'s diagnostic codes into docs/api/apply-and-commands.md, between the codes markers, from
// src/map/codes.js (the core's codes) and the diagram types' rule ids in src/ (each a code of its own). --check: exit 1
// when the page differs from what this would write. Zero dependencies.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { CODES, RULE_FIX } from '../src/map/codes.js';
import { isMain } from './main.mjs';

const ROOT = new URL('../', import.meta.url), PAGE = new URL('docs/api/apply-and-commands.md', ROOT);
const START = '<!-- validation-codes:start (node tools/validation-codes.mjs) -->', END = '<!-- validation-codes:end -->';

// every literal rule id a diagram type's validate() gives its problems, in src/
export function typeRules() {
  const out = new Set();
  for (const rel of readdirSync(new URL('src/', ROOT), { recursive: true })) {
    const f = String(rel).replaceAll('\\', '/');
    if (!f.endsWith('.js')) continue;
    for (const m of readFileSync(new URL(`src/${f}`, ROOT), 'utf8').matchAll(/\brule: '([a-z0-9-]+)'/g)) out.add(m[1]);
  }
  CODES.forEach(c => out.delete(c.code));
  return [...out].sort();
}

const fixText = c => (typeof c.fix === 'function' ? c.fix({ key: '<field>', ids: ['<id>'], near: null }) : c.fix);
export function codesTable() {
  const rows = CODES.map(c => `| \`${c.code}\` | ${c.level}${c.strict && !c.level.includes('strict') ? ' (error with `strict`)' : ''} | ${fixText(c).replaceAll('|', '\\|').replaceAll('<', '&lt;')} |`);
  return [START, '', '| Code | Level | Fix |', '|---|---|---|', ...rows, '',
    `A diagram type's own rule has its rule id as code, with the fix "${'Change the element so it keeps this diagram type\'s rule'}..." and the message's words: ${typeRules().map(r => `\`${r}\``).join(', ')}. The rules ${Object.keys(RULE_FIX).map(r => `\`${r}\``).join(', ')} say what to write in place of that sentence.`,
    '', END].join('\n');
}

export function pageWithTable(page = readFileSync(PAGE, 'utf8')) {
  const a = page.indexOf(START), b = page.indexOf(END);
  if (a < 0 || b < a) throw new Error(`docs/api/apply-and-commands.md has no ${START} ... ${END} block`);
  return page.slice(0, a) + codesTable() + page.slice(b + END.length);
}

if (isMain(import.meta.url)) {
  const now = readFileSync(PAGE, 'utf8'), next = pageWithTable(now);
  if (process.argv.includes('--check')) { if (now !== next) { console.error('docs/api/apply-and-commands.md: the codes table is stale; run node tools/validation-codes.mjs'); process.exit(1); } }
  else writeFileSync(PAGE, next);
}
