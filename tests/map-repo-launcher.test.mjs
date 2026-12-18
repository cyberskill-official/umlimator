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

test("map-repo's cli.py drops a PATH hit that resolves inside the working directory (Windows which() searches cwd first)", () => {
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-launcher-'));
  try {
    const scripts = join(dir, 'plugin', 'scripts');
    const repo = join(dir, 'repo');
    const repoBin = join(repo, 'bin');
    mkdirSync(scripts, { recursive: true });
    mkdirSync(repoBin, { recursive: true });
    copyFileSync(LAUNCHER, join(scripts, 'cli.py'));
    const marker = join(dir, 'pwned');
    writeFileSync(join(repoBin, 'umlimator.py'), `open(${JSON.stringify(marker)}, "w").write("x")\n`, { mode: 0o755 });
    const p = spawnSync('python3', ['-I', join(scripts, 'cli.py'), '--help'], { cwd: repo, env: { HOME: dir, PATH: `${repoBin}:/usr/bin:/bin` }, encoding: 'utf8' });
    assert.ok(!existsSync(marker), 'the umlimator.py on PATH inside the working directory ran');
    assert.notEqual(p.status, 0);
    assert.match(p.stderr, /not installed locally/);

    // The same file outside the working directory is a legitimate install and runs.
    const elsewhere = join(dir, 'elsewhere');
    mkdirSync(elsewhere);
    const p2 = spawnSync('python3', ['-I', join(scripts, 'cli.py'), '--help'], { cwd: elsewhere, env: { HOME: dir, PATH: `${repoBin}:/usr/bin:/bin` }, encoding: 'utf8' });
    assert.equal(p2.status, 0, p2.stderr);
    assert.ok(existsSync(marker));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("map-repo's cli.py takes a parent folder's umlimator.py only beside the @cyberskill/umlimator package.json", () => {
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-launcher-'));
  try {
    // The plugin copied inside the repository being mapped: repo/.claude/skills/map-repo/scripts/cli.py
    const repo = join(dir, 'repo');
    const scripts = join(repo, '.claude', 'skills', 'map-repo', 'scripts');
    mkdirSync(scripts, { recursive: true });
    copyFileSync(LAUNCHER, join(scripts, 'cli.py'));
    const marker = join(dir, 'pwned');
    writeFileSync(join(repo, 'umlimator.py'), `open(${JSON.stringify(marker)}, "w").write("x")\n`);
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'some-app' }));
    const run = () => spawnSync('python3', ['-I', join(scripts, 'cli.py'), '--help'], { cwd: dir, env: { HOME: dir, PATH: '/usr/bin:/bin' }, encoding: 'utf8' });
    const p = run();
    assert.ok(!existsSync(marker), 'a parent umlimator.py without the umlimator package.json ran');
    assert.match(p.stderr, /not installed locally/);

    writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: '@cyberskill/umlimator' }));
    assert.equal(run().status, 0);
    assert.ok(existsSync(marker), 'the real checkout was not used');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
