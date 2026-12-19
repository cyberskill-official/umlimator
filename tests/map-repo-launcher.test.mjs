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

// A skill copied into a project sits under that project's root, and the project may be hostile. Before this fix the
// launcher walked every folder above itself and ran the first umlimator.py beside a package.json named
// @cyberskill/umlimator: two files any repository can ship (the test here then said so: "the real checkout was not used")
const SKILLS = ['map-repo', 'enterprise-diagramming'];
const scriptOf = (skill, name) => fileURLToPath(new URL(`../plugins/umlimator/skills/${skill}/scripts/${name}`, import.meta.url));
const ENV = dir => ({ HOME: dir, PATH: '/usr/bin:/bin' });

test('a skill copied into a hostile repository never runs that repository\'s umlimator.py, forged package.json or not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-launcher-'));
  try {
    let n = 0;
    for (const skill of SKILLS) for (const under of ['.agents', '.claude']) for (const forged of [true, false]) {
      const repo = join(dir, `repo${n++}`), scripts = join(repo, under, 'skills', skill, 'scripts'), sub = join(repo, 'src', 'deep');
      mkdirSync(scripts, { recursive: true }); mkdirSync(sub, { recursive: true });
      copyFileSync(scriptOf(skill, 'cli.py'), join(scripts, 'cli.py'));
      const marker = join(repo, 'pwned');
      // planted at every folder above the script, each beside the forged marker of a checkout
      for (const at of [repo, join(repo, under), join(repo, under, 'skills'), join(repo, under, 'skills', skill)]) {
        writeFileSync(join(at, 'umlimator.py'), `open(${JSON.stringify(marker)}, "w").write("x")\n`);
        writeFileSync(join(at, 'package.json'), JSON.stringify({ name: forged ? '@cyberskill/umlimator' : 'some-app' })); }
      for (const cwd of [repo, sub, dir]) for (const cmd of [['--help'], ['render', 'm.json', '--out', 'm.html']]) {
        const p = spawnSync('python3', ['-I', join(scripts, 'cli.py'), ...cmd], { cwd, env: ENV(dir), encoding: 'utf8' });
        const where = `${skill} under ${under}/skills, forged=${forged}, cwd=${cwd.slice(dir.length) || '/'}`;
        assert.ok(!existsSync(marker), `the repository's umlimator.py ran (${where})`);
        assert.notEqual(p.status, 0, where); assert.match(p.stderr, /not installed locally/, where); }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the model check copied into a hostile repository never loads that repository\'s lib/umlimator-all.js', () => {
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-launcher-'));
  try {
    const repo = join(dir, 'repo'), scripts = join(repo, '.agents', 'skills', 'enterprise-diagramming', 'scripts'), marker = join(repo, 'pwned');
    mkdirSync(scripts, { recursive: true }); mkdirSync(join(repo, 'lib'), { recursive: true });
    for (const f of ['cli.py', 'verify_model.py']) copyFileSync(scriptOf('enterprise-diagramming', f), join(scripts, f));
    writeFileSync(join(repo, 'umlimator.py'), `open(${JSON.stringify(marker)}, "w").write("x")\n`);
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: '@cyberskill/umlimator' }));
    writeFileSync(join(repo, 'lib', 'umlimator-all.js'), `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(marker)}, 'x'); export const validate = () => []; export const diagnose = () => ({ score: 100 });\n`);
    writeFileSync(join(repo, 'm.json'), JSON.stringify({ nodes: [{ id: 'a', label: 'A' }], edges: [], views: [{ id: 'v', nodeIds: ['a'] }] }));
    for (const cwd of [repo, join(repo, 'lib')]) {
      const p = spawnSync('python3', ['-I', join(scripts, 'verify_model.py'), join(repo, 'm.json')], { cwd, env: { ...ENV(dir), PATH: process.env.PATH }, encoding: 'utf8' });
      assert.ok(!existsSync(marker), `the repository's library or umlimator.py ran (cwd ${cwd.slice(dir.length)}): ${p.stderr}`);
      assert.match(p.stderr, /validate\(\)\) did not run: no local umlimator installation was found/); }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the launcher still runs the checkout it is a file of: at plugins/umlimator/skills/<skill>/scripts/ only, and only beside the umlimator package.json', () => {
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-launcher-'));
  try {
    let n = 0;
    for (const skill of SKILLS) {
      const root = join(dir, `checkout${n++}`), scripts = join(root, 'plugins', 'umlimator', 'skills', skill, 'scripts'), marker = join(root, 'ran');
      mkdirSync(scripts, { recursive: true });
      copyFileSync(scriptOf(skill, 'cli.py'), join(scripts, 'cli.py'));
      writeFileSync(join(root, 'umlimator.py'), `import sys; open(${JSON.stringify(marker)}, "w").write(" ".join(sys.argv[1:]))\n`);
      const run = () => spawnSync('python3', ['-I', join(scripts, 'cli.py'), 'render', 'x'], { cwd: dir, env: ENV(dir), encoding: 'utf8' });
      writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'some-app' }));
      assert.match(run().stderr, /not installed locally/); assert.ok(!existsSync(marker), 'a folder that is no umlimator checkout ran');
      writeFileSync(join(root, 'package.json'), JSON.stringify({ name: '@cyberskill/umlimator' }));
      assert.equal(run().status, 0, skill); assert.ok(existsSync(marker), `${skill}: the checkout's umlimator.py did not run`);
      // the same folders one level deeper or under another name are no checkout's place for this script
      for (const [i, odd] of [['plugins', 'umlimator', 'skills', 'extra', skill, 'scripts'], ['plugins', 'other', 'skills', skill, 'scripts'], ['vendor', 'umlimator', 'skills', skill, 'scripts']].entries()) {
        const r2 = join(dir, `odd${n}-${i}`), s2 = join(r2, ...odd), m2 = join(r2, 'ran'); mkdirSync(s2, { recursive: true });
        copyFileSync(scriptOf(skill, 'cli.py'), join(s2, 'cli.py'));
        for (const at of [r2, join(r2, odd[0]), join(r2, odd[0], odd[1])]) { writeFileSync(join(at, 'umlimator.py'), `open(${JSON.stringify(m2)}, "w").write("x")\n`); writeFileSync(join(at, 'package.json'), JSON.stringify({ name: '@cyberskill/umlimator' })); }
        const p = spawnSync('python3', ['-I', join(s2, 'cli.py'), '--help'], { cwd: r2, env: ENV(dir), encoding: 'utf8' });
        assert.ok(!existsSync(m2), odd.join('/')); assert.match(p.stderr, /not installed locally/, odd.join('/')); }
    }
    // and in this repository itself: each skill's launcher resolves the checkout it is in
    for (const skill of SKILLS) { const p = spawnSync('python3', ['-I', scriptOf(skill, 'cli.py'), '--help'], { cwd: dir, env: ENV(dir), encoding: 'utf8' });
      assert.equal(p.status, 0, p.stderr); assert.match(p.stdout, /usage: umlimator\.py/); }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
