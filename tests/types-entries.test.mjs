// Each package entry's declared exports are its run-time exports, both ways: TypeScript must not accept an import that fails
// when the module loads (a name only another entry has), nor refuse one that works. package.json gives each JavaScript entry
// a "types" file; tools/build.mjs writes those under lib/types/ from the run-time exports and lib/umlimator.d.ts. With a
// TypeScript compiler named in UMLIMATOR_TSC (CI's build job installs a pinned one), a sample that imports every value of
// every entry through the package's own name type-checks, and one import of a name the entry lacks is an error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, symlinkSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const entries = Object.entries(pkg.exports).filter(([, t]) => (typeof t === 'string' ? t : t.default).endsWith('.js'));

// the value names a .d.ts exports (its type-only exports left out), following re-exports from relative files
const declared = (file, seen = new Set()) => {
  if (seen.has(file)) return new Set();
  seen.add(file);
  const s = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''), out = new Set();
  for (const m of s.matchAll(/^export\s+(?:declare\s+)?(?:async\s+)?(function|class|const|let|var|default)\b\s*(\w*)/gm)) out.add(m[1] === 'default' ? 'default' : m[2]);
  for (const m of s.matchAll(/^export\s+(type\s+)?\{([^}]*)\}(?:\s*from\s*'([^']+)')?/gm)) {
    if (m[1]) continue;
    for (const part of m[2].split(',').map(x => x.trim()).filter(Boolean)) {
      if (/^type\s/.test(part)) continue;
      const [name, as] = part.split(/\s+as\s+/);
      out.add(as || name);
    }
  }
  for (const m of s.matchAll(/^export\s+\*\s+from\s+'([^']+)'/gm)) for (const n of declared(fileURLToPath(new URL(m[1].replace(/\.js$/, '.d.ts'), 'file://' + file)), seen)) out.add(n);
  return out;
};

test('every JavaScript entry of package.json has a types file', () => {
  const none = entries.filter(([, t]) => typeof t === 'string' || !t.types).map(([k]) => k);
  assert.deepEqual(none, [], 'entries without "types"');
});

test('each entry declares exactly the names it exports at run time', async () => {
  const bad = [];
  for (const [entry, t] of entries) {
    const runtime = new Set(Object.keys(await import(new URL(t.default, root).href)));
    const types = declared(fileURLToPath(new URL(t.types, root)));
    const undeclared = [...runtime].filter(n => !types.has(n)).sort(), missing = [...types].filter(n => !runtime.has(n)).sort();
    if (undeclared.length) bad.push(`${entry}: exported but not declared: ${undeclared.join(', ')}`);
    if (missing.length) bad.push(`${entry}: declared but not exported (TypeScript accepts an import that fails): ${missing.join(', ')}`);
  }
  assert.deepEqual(bad, []);
});

test('a sample importing every value of every entry type-checks with tsc, and a name an entry lacks does not', { skip: !process.env.UMLIMATOR_TSC && 'UMLIMATOR_TSC (a tsc to run) is not set' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-tsc-'));
  try {
    mkdirSync(join(dir, 'node_modules', '@cyberskill'), { recursive: true });
    symlinkSync(fileURLToPath(root), join(dir, 'node_modules', '@cyberskill', 'umlimator'), 'dir');
    const lines = [];
    let k = 0;
    for (const [entry, t] of entries) {
      const names = [...declared(fileURLToPath(new URL(t.types, root)))].filter(n => n !== 'default');
      const spec = pkg.name + entry.slice(1);
      lines.push(`import * as m${k} from '${spec}';`, `export const u${k} = [${names.map(n => `m${k}.${n}`).join(', ')}];`);
      k++;
    }
    // the audit's case: diagnose is in /all, not in the default entry
    lines.push(`// @ts-expect-error diagnose is not exported by the default entry`, `import { diagnose } from '${pkg.name}';`, `export const bad = diagnose;`);
    lines.push(`import { diagnose as ok, type MapModel } from '${pkg.name}/all';`, `export const fine: (m: MapModel) => unknown = m => ok(m);`);
    writeFileSync(join(dir, 'sample.ts'), lines.join('\n') + '\n');
    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, skipLibCheck: false, target: 'es2022', module: 'nodenext', moduleResolution: 'nodenext', lib: ['es2023', 'dom', 'dom.iterable'], types: [] },
      files: ['sample.ts'],
    }));
    try {
      execFileSync(process.env.UMLIMATOR_TSC, ['-p', dir], { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
    } catch (e) {
      assert.fail(`tsc failed:\n${e.stdout}${e.stderr}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
