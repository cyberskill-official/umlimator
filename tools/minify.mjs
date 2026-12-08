#!/usr/bin/env node
// Zero-dependency JS & CSS minifier built on tools/jsscan.mjs (with optional esbuild/terser fast-path if installed).
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tokenize } from './jsscan.mjs';
import { isMain } from './main.mjs';

const CAN_END_STMT_PUNCT = new Set([')', ']', '}', '++', '--']);
const CONTINUATION_IDS = new Set([
  'else', 'do', 'try', 'finally', 'export', 'import', 'default', 'await', 'yield',
  'return', 'throw', 'typeof', 'void', 'delete', 'new', 'in', 'of', 'instanceof',
  'case', 'async', 'static', 'get', 'set', 'extends', 'from', 'as',
]);
const RESTRICTED_PREV = new Set(['return', 'throw', 'break', 'continue', 'yield']);
const NO_BREAK_NEXT_PUNCT = new Set([';', ',', '.', '?.', ':', '=>', ')', ']']);
const isWord = t => t.type === 'id' || t.type === 'num';

function needsNewline(prev, next) {
  if (!prev || !next) return false;
  if (prev.type === 'id' && RESTRICTED_PREV.has(prev.text)) return true;
  if (next.type === 'punct' && (next.text === '++' || next.text === '--')) return true;
  if (prev.type === 'punct' && !CAN_END_STMT_PUNCT.has(prev.text)) return false;
  if (prev.type === 'id' && CONTINUATION_IDS.has(prev.text)) {
    // `export { ... }\n` or `return\n` was handled above; `else\n` / `do\n` with non-punct needs break only if word
    if (prev.text === 'else' || prev.text === 'do' || prev.text === 'default') {
      return next.type !== 'punct' || next.text === '(' || next.text === '[';
    }
    return false;
  }
  if (next.type === 'punct' && NO_BREAK_NEXT_PUNCT.has(next.text)) return false;
  if (next.type === 'punct' && next.text === '{' && prev.type === 'punct' && prev.text === ')') return false;
  if (next.type === 'id' && (next.text === 'in' || next.text === 'of' || next.text === 'instanceof')) return false;
  return true;
}

function needsSpace(prev, next) {
  if (!prev || !next) return false;
  if (isWord(prev) && isWord(next)) return true;
  if (prev.type === 'id' && next.type === 're') return true;
  if (prev.type === 're' && isWord(next)) return true;
  if (prev.type === 'num' && next.text === '.') return true;
  if ((prev.text === '+' || prev.text === '++') && (next.text === '+' || next.text === '++')) return true;
  if ((prev.text === '-' || prev.text === '--') && (next.text === '-' || next.text === '--')) return true;
  if (prev.text === '/' && (next.text === '/' || next.text === '*')) return true;
  if (prev.text === '<' && next.text === '!') return true;
  return false;
}

export function minifyJsZeroDep(src) {
  const toks = tokenize(src);
  const out = [];
  let prev = null;
  let hadWs = false;
  let hadNl = false;

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.type === 'comment') {
      hadWs = true;
      continue;
    }
    if (t.type === 'ws') {
      hadWs = true;
      if (t.text.includes('\n') || t.text.includes('\r')) hadNl = true;
      continue;
    }
    if (prev) {
      if (hadNl && needsNewline(prev, t)) out.push('\n');
      else if (hadWs && needsSpace(prev, t)) out.push(' ');
      else if (needsSpace(prev, t)) out.push(' ');
    }
    out.push(t.text);
    prev = t;
    hadWs = false;
    hadNl = false;
  }
  return out.join('') + '\n';
}

export function minifyJs(src, { external = false } = {}) {
  if (external) {
    try {
      return execFileSync('esbuild', ['--loader=js', '--minify'], { input: src, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    } catch {}
    try {
      return execFileSync('terser', ['--module', '--compress', '--mangle'], { input: src, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    } catch {}
  }
  return minifyJsZeroDep(src);
}

export function minifyCss(src) {
  const out = [];
  let i = 0;
  let inSpace = false;
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end < 0 ? src.length : end + 2;
      inSpace = true;
      continue;
    }
    if (c === '"' || c === "'") {
      if (inSpace && out.length && !/[:{;,(\s]$/.test(out[out.length - 1])) out.push(' ');
      inSpace = false;
      const q = c;
      let j = i + 1;
      while (j < src.length && src[j] !== q) j += src[j] === '\\' ? 2 : 1;
      out.push(src.slice(i, Math.min(j + 1, src.length)));
      i = Math.min(j + 1, src.length);
      continue;
    }
    if (/\s/.test(c)) {
      inSpace = true;
      i++;
      continue;
    }
    if (c === '{' || c === '}' || c === ';') {
      if (c === '}' && out.length && out[out.length - 1] === ';') out.pop();
      inSpace = false;
      out.push(c);
      i++;
      continue;
    }
    if (c === ',') {
      inSpace = false;
      out.push(',');
      i++;
      continue;
    }
    if (inSpace && out.length) {
      const prev = out[out.length - 1];
      if (!/[{}:;,(\s]$/.test(prev) && c !== ')') out.push(' ');
    }
    inSpace = false;
    out.push(c);
    i++;
  }
  return out.join('').trim() + '\n';
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const input = args.find(a => !a.startsWith('-'));
  if (!input) {
    console.error('usage: node tools/minify.mjs <file> [--out <out>] [--css] [--external]');
    process.exit(2);
  }
  const outIdx = args.indexOf('--out');
  const outPath = outIdx >= 0 ? args[outIdx + 1] : null;
  const isCss = args.includes('--css') || input.endsWith('.css');
  const external = args.includes('--external');
  const src = readFileSync(input, 'utf8');
  const result = isCss ? minifyCss(src) : minifyJs(src, { external });
  if (outPath) writeFileSync(outPath, result);
  else process.stdout.write(result);
}
