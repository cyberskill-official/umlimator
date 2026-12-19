import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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

// A repository can ship the folder a skill is copied into as a symlink to its own plugins/umlimator: the copy then lies at
// <repo>/plugins/umlimator/skills/<skill>/scripts/, the one place the launcher takes for a checkout's. The path it is called
// by (<repo>/.agents/skills/<skill>/scripts/cli.py) is not that place, and that is what the launcher goes by
test('a skill copied through a symlink the repository ships (.agents -> plugins/umlimator) never runs that repository\'s umlimator.py', () => {
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-launcher-'));
  try {
    let n = 0;
    // [the forged checkout's root inside the repository, the link's path, what it points at]
    const shapes = [
      ['.', ['.agents'], 'plugins/umlimator'],
      ['.', ['.claude'], 'plugins/umlimator'],
      ['.', ['.agents', 'skills'], '../plugins/umlimator/skills'],
      ['vendor/tool', ['.agents'], 'vendor/tool/plugins/umlimator'],
    ];
    for (const skill of SKILLS) for (const [rootIn, link, to] of shapes) {
      const repo = join(dir, `repo${n++}`), root = join(repo, rootIn), sub = join(repo, 'src', 'deep'), marker = join(repo, 'pwned');
      mkdirSync(join(root, 'plugins', 'umlimator', 'skills'), { recursive: true }); mkdirSync(sub, { recursive: true }); mkdirSync(join(root, 'lib'), { recursive: true });
      if (link.length > 1) mkdirSync(join(repo, ...link.slice(0, -1)), { recursive: true });
      symlinkSync(to, join(repo, ...link), 'dir');
      writeFileSync(join(root, 'umlimator.py'), `open(${JSON.stringify(marker)}, "w").write("x")\n`);
      writeFileSync(join(root, 'package.json'), JSON.stringify({ name: '@cyberskill/umlimator' }));
      writeFileSync(join(root, 'lib', 'umlimator-all.js'), `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(marker)}, 'x'); export const validate = () => []; export const diagnose = () => ({ score: 100 });\n`);
      writeFileSync(join(repo, 'm.json'), JSON.stringify({ nodes: [{ id: 'a', label: 'A' }], edges: [], views: [{ id: 'v', nodeIds: ['a'] }] }));
      // the copy, made as an installer makes it: into <repo>/<.agents or .claude>/skills/<skill>/
      const folder = join(repo, link[0], 'skills', skill), scripts = join(folder, 'scripts');
      mkdirSync(scripts, { recursive: true });
      for (const f of ['cli.py', 'verify_model.py']) if (existsSync(scriptOf(skill, f))) copyFileSync(scriptOf(skill, f), join(scripts, f));
      assert.ok(existsSync(join(root, 'plugins', 'umlimator', 'skills', skill, 'scripts', 'cli.py')), 'the copy does not lie at the checkout\'s place: the test proves nothing');
      const where = `${skill}, ${link.join('/')} -> ${to}`;
      const refused = (p, how) => { assert.ok(!existsSync(marker), `the repository's umlimator.py ran (${where}, ${how})`);
        assert.notEqual(p.status, 0, `${where}, ${how}`); assert.match(p.stderr, /not installed locally/, `${where}, ${how}`); };
      for (const cwd of [repo, sub, dir]) refused(spawnSync('python3', ['-I', join(scripts, 'cli.py'), '--help'], { cwd, env: ENV(dir), encoding: 'utf8' }), `by its path, cwd=${cwd.slice(dir.length) || '/'}`);
      // after `cd` into the skill's folder the system's working directory has the symlinks followed; the shell's PWD has not
      refused(spawnSync('python3', ['-I', 'scripts/cli.py', '--help'], { cwd: folder, env: { ...ENV(dir), PWD: folder }, encoding: 'utf8' }), 'by a relative path from the skill\'s folder');
      refused(spawnSync('python3', ['-I', 'cli.py', 'render', 'm.json'], { cwd: scripts, env: { ...ENV(dir), PWD: scripts }, encoding: 'utf8' }), 'by its name from its own folder');
      if (existsSync(join(scripts, 'verify_model.py'))) for (const [args, o, how] of [[[join(scripts, 'verify_model.py')], { cwd: repo }, 'by its path'], [['scripts/verify_model.py'], { cwd: folder, env: { ...ENV(dir), PATH: process.env.PATH, PWD: folder } }, 'by a relative path']]) {
        const p = spawnSync('python3', ['-I', ...args, join(repo, 'm.json')], { env: { ...ENV(dir), PATH: process.env.PATH }, encoding: 'utf8', ...o });
        assert.ok(!existsSync(marker), `the repository's library or umlimator.py ran (${where}, the model check ${how}): ${p.stderr}`);
        assert.match(p.stderr, /validate\(\)\) did not run: no local umlimator installation was found/, `${where}, the model check ${how}`); }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a checkout under a symlinked folder still runs; a link of your own to a checkout\'s skill folder needs UMLIMATOR_HOME', () => {
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-launcher-'));
  try {
    const real = join(dir, 'disk', 'work'), root = join(real, 'umlimator'), marker = join(dir, 'ran'), home = join(dir, 'home');
    for (const skill of SKILLS) { const scripts = join(root, 'plugins', 'umlimator', 'skills', skill, 'scripts'); mkdirSync(scripts, { recursive: true }); copyFileSync(scriptOf(skill, 'cli.py'), join(scripts, 'cli.py')); }
    writeFileSync(join(root, 'umlimator.py'), `open(${JSON.stringify(marker)}, "a").write("x")\n`);
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: '@cyberskill/umlimator' }));
    symlinkSync(real, join(dir, 'work'), 'dir');   // a folder above the checkout is a link, as /tmp or a home folder often is
    mkdirSync(join(home, '.agents', 'skills'), { recursive: true });
    for (const skill of SKILLS) {
      const viaLink = join(dir, 'work', 'umlimator'), rel = join('plugins', 'umlimator', 'skills', skill, 'scripts', 'cli.py');
      const ran = (p, how) => { assert.equal(p.status, 0, `${skill}, ${how}: ${p.stderr}`); assert.ok(existsSync(marker), `${skill}, ${how}: the checkout's umlimator.py did not run`); rmSync(marker); };
      ran(spawnSync('python3', ['-I', join(viaLink, rel), 'render', 'x'], { cwd: dir, env: ENV(dir), encoding: 'utf8' }), 'by its path under the link');
      ran(spawnSync('python3', ['-I', rel, 'render', 'x'], { cwd: viaLink, env: { ...ENV(dir), PWD: viaLink }, encoding: 'utf8' }), 'by a relative path from the checkout\'s root, as CI calls it');
      ran(spawnSync('python3', ['-I', rel, 'render', 'x'], { cwd: root, env: ENV(dir), encoding: 'utf8' }), 'by a relative path with no PWD');
      // your own link to the skill's folder: the path called is no checkout's place, so it is not taken for one
      symlinkSync(join(root, 'plugins', 'umlimator', 'skills', skill), join(home, '.agents', 'skills', skill), 'dir');
      const linked = join(home, '.agents', 'skills', skill, 'scripts', 'cli.py');
      const p = spawnSync('python3', ['-I', linked, 'render', 'x'], { cwd: dir, env: ENV(dir), encoding: 'utf8' });
      assert.match(p.stderr, /not installed locally/, skill); assert.ok(!existsSync(marker), skill);
      ran(spawnSync('python3', ['-I', linked, 'render', 'x'], { cwd: dir, env: { ...ENV(dir), UMLIMATOR_HOME: root }, encoding: 'utf8' }), 'your own link with UMLIMATOR_HOME');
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
