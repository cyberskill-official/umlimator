import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LAUNCHER = fileURLToPath(new URL('../plugins/umlimator/skills/map-repo/scripts/cli.py', import.meta.url));

test("map-repo's cli.py never runs a umlimator.py found in the working directory (the mapped repository)", () => {
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-launcher-'));
  try {
    const scripts = join(dir, 'plugin', 'scripts');
    const repo = join(dir, 'repo');
    mkdirSync(scripts, { recursive: true });
    mkdirSync(repo);
    copyFileSync(LAUNCHER, join(scripts, 'cli.py'));
    const marker = join(dir, 'pwned');
    writeFileSync(join(repo, 'umlimator.py'), `open(${JSON.stringify(marker)}, "w").write("x")\n`);
    const p = spawnSync('python3', ['-I', join(scripts, 'cli.py'), '--help'], { cwd: repo, env: { HOME: dir, PATH: `${dir}:/usr/bin:/bin` }, encoding: 'utf8' });
    assert.ok(!existsSync(marker), 'the planted umlimator.py ran');
    assert.notEqual(p.status, 0);
    assert.match(p.stderr, /not installed locally/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
