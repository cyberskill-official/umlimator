// In an install, crdt.js must not fall back to ../../../lib/umlimator-core.min.js, which resolves to
// node_modules/lib/: without the @cyberskill/umlimator peer it fails with an install hint instead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = fileURLToPath(new URL('..', import.meta.url));

test('crdt.js in node_modules without the peer: clear install error, and node_modules/lib is never loaded', () => {
  const dir = mkdtempSync(join(tmpdir(), 'um-collab-'));
  try {
    const nm = join(dir, 'node_modules');
    const installed = join(nm, '@cyberskill', 'umlimator-collab');
    mkdirSync(installed, { recursive: true });
    cpSync(join(PKG, 'src'), join(installed, 'src'), { recursive: true });
    cpSync(join(PKG, 'package.json'), join(installed, 'package.json'));
    const marker = join(dir, 'planted-ran');
    mkdirSync(join(nm, 'lib'));
    writeFileSync(join(nm, 'lib', 'umlimator-core.min.js'),
      `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(marker)}, 'x'); export const apply = () => ({});\n`);
    const p = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(join(installed, 'src', 'crdt.js'))})`],
      { cwd: dir, encoding: 'utf8' });
    assert.notEqual(p.status, 0);
    assert.ok(!existsSync(marker), 'node_modules/lib/umlimator-core.min.js was loaded');
    assert.match(p.stderr, /install it \(npm install @cyberskill\/umlimator\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
