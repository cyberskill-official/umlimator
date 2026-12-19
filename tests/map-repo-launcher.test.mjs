import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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

// A repository can ship the folder a skill is copied into as a symlink to its own plugins/umlimator: the copy is then a
// file at <repo>/plugins/umlimator/skills/<skill>/scripts/, the one place the launcher takes for a checkout's, whatever
// path it is called by. No path tells that from a real checkout. Where the work is does: a checkout the working directory
// is in, or one inside the working directory, is never run
test('a skill copied through a symlink the repository ships (.agents -> plugins/umlimator) never runs that repository\'s umlimator.py, called by the linked path or the real one', () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'umlimator-launcher-')));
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
      const linked = join(repo, link[0], 'skills', skill), real = join(root, 'plugins', 'umlimator', 'skills', skill);
      mkdirSync(join(linked, 'scripts'), { recursive: true });
      for (const f of ['cli.py', 'verify_model.py']) if (existsSync(scriptOf(skill, f))) copyFileSync(scriptOf(skill, f), join(linked, 'scripts', f));
      assert.ok(existsSync(join(real, 'scripts', 'cli.py')), 'the copy is no file at the checkout\'s place: the test proves nothing');
      const where = `${skill}, ${link.join('/')} -> ${to}`;
      const refused = (p, how) => { assert.ok(!existsSync(marker), `the repository's umlimator.py ran (${where}, ${how})`);
        assert.notEqual(p.status, 0, `${where}, ${how}`); assert.match(p.stderr, /not installed locally/, `${where}, ${how}`); };
      for (const [folder, by] of [[linked, 'the linked path'], [real, 'the real path']]) {
        // from the repository's root, a subfolder, the forged checkout's root, and the folder that holds the repository
        for (const cwd of [repo, sub, root, dir]) for (const cmd of [['--help'], ['render', 'm.json', '--out', 'm.html']])
          refused(spawnSync('python3', ['-I', join(folder, 'scripts', 'cli.py'), ...cmd], { cwd, env: ENV(dir), encoding: 'utf8' }), `by ${by}, cwd=${cwd.slice(dir.length) || '/'}`);
        // by a relative path from the skill's own folder, with the shell's PWD and without it
        for (const env of [{ ...ENV(dir), PWD: folder }, ENV(dir)]) refused(spawnSync('python3', ['-I', 'scripts/cli.py', '--help'], { cwd: folder, env, encoding: 'utf8' }), `by a relative path from ${by}${env.PWD ? '' : ', no PWD'}`);
        if (existsSync(join(folder, 'scripts', 'verify_model.py'))) for (const cwd of [repo, sub]) {
          const p = spawnSync('python3', ['-I', join(folder, 'scripts', 'verify_model.py'), join(repo, 'm.json')], { cwd, env: { ...ENV(dir), PATH: process.env.PATH }, encoding: 'utf8' });
          assert.ok(!existsSync(marker), `the repository's library or umlimator.py ran (${where}, the model check by ${by}): ${p.stderr}`);
          assert.match(p.stderr, /validate\(\)\) did not run: no local umlimator installation was found/, `${where}, the model check by ${by}`); }
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a checkout apart from the working directory runs its own umlimator.py; one the work is in, or one inside the working directory, needs UMLIMATOR_HOME', () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'umlimator-launcher-')));
  try {
    const disk = join(dir, 'disk'), root = join(disk, 'umlimator'), marker = join(dir, 'ran'), home = join(dir, 'home'), work = join(dir, 'work'), inside = join(root, 'docs');
    for (const skill of SKILLS) { const scripts = join(root, 'plugins', 'umlimator', 'skills', skill, 'scripts'); mkdirSync(scripts, { recursive: true }); copyFileSync(scriptOf(skill, 'cli.py'), join(scripts, 'cli.py')); }
    writeFileSync(join(root, 'umlimator.py'), `open(${JSON.stringify(marker)}, "a").write("x")\n`);
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: '@cyberskill/umlimator' }));
    const beside = join(disk, 'app'); mkdirSync(work); mkdirSync(inside); mkdirSync(beside); mkdirSync(join(home, '.agents', 'skills'), { recursive: true });
    symlinkSync(disk, join(dir, 'link'), 'dir');           // a folder above the checkout is a link, as /tmp or a home folder often is
    symlinkSync(work, join(root, 'out'), 'dir');           // a link inside the checkout that leads out of it
    for (const skill of SKILLS) {
      const rel = join('plugins', 'umlimator', 'skills', skill, 'scripts', 'cli.py'), own = join(root, rel);
      const call = (script, cwd, env = {}) => spawnSync('python3', ['-I', script, 'render', 'x'], { cwd, env: { ...ENV(dir), ...env }, encoding: 'utf8' });
      const ran = (p, how) => { assert.equal(p.status, 0, `${skill}, ${how}: ${p.stderr}`); assert.ok(existsSync(marker), `${skill}, ${how}: the checkout's umlimator.py did not run`); rmSync(marker); };
      const refused = (p, how) => { assert.ok(!existsSync(marker), `${skill}, ${how}: the checkout's umlimator.py ran`); assert.notEqual(p.status, 0, `${skill}, ${how}`);
        assert.match(p.stderr, /not installed locally[^]*is never run on its own: set UMLIMATOR_HOME to it/, `${skill}, ${how}`); };
      // apart: the plugin installed somewhere, the work somewhere else
      ran(call(own, work), 'from a folder apart');
      ran(call(join(dir, 'link', 'umlimator', rel), work, { PWD: work }), 'by a path through a link above the checkout');
      if (!existsSync(join(home, '.agents', 'skills', skill))) symlinkSync(join(root, 'plugins', 'umlimator', 'skills', skill), join(home, '.agents', 'skills', skill), 'dir');
      ran(call(join(home, '.agents', 'skills', skill, 'scripts', 'cli.py'), work), 'by a link of your own to the checkout\'s skill folder');
      // not apart: the checkout's root (as CI calls it), a folder in it, the folder that holds it, a link into it, and a
      // link inside it that leads out, which the shell's PWD still shows as inside
      refused(call(rel, root, { PWD: root }), 'by a relative path from the checkout\'s root');
      refused(call(own, root), 'from the checkout\'s root, no PWD');
      refused(call(own, inside), 'from a folder inside the checkout');
      refused(call(own, dir), 'from the folder that holds the checkout');
      refused(call(own, join(dir, 'link', 'umlimator'), { PWD: join(dir, 'link', 'umlimator') }), 'from the checkout\'s root reached through a link');
      refused(call(own, join(root, 'out'), { PWD: join(root, 'out') }), 'from a link inside the checkout that leads out of it');
      ran(call(own, work, { PWD: work }), 'from that same folder by its own path');
      // beside the work: one folder below the home folder holds both (~/src/umlimator and ~/src/app)
      refused(call(own, beside), 'from a project beside the checkout, under one folder below the home folder');
      ran(call(own, beside, { UMLIMATOR_HOME: root }), 'from a project beside the checkout with UMLIMATOR_HOME');
      // inside the checkout, UMLIMATOR_HOME names it
      ran(call(rel, root, { UMLIMATOR_HOME: '.' }), 'from the checkout\'s root with UMLIMATOR_HOME=.');
      ran(call(own, inside, { UMLIMATOR_HOME: root }), 'from a folder inside with UMLIMATOR_HOME');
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
      const apart = join(dir, 'elsewhere'); mkdirSync(apart, { recursive: true });   // step 3 takes no checkout the working directory is in or holds
      const run = () => spawnSync('python3', ['-I', join(scripts, 'cli.py'), 'render', 'x'], { cwd: apart, env: ENV(dir), encoding: 'utf8' });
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
    // and in this repository itself: each skill's launcher resolves the checkout it is in, from a folder apart from it;
    // from inside it, only with UMLIMATOR_HOME
    const here = fileURLToPath(new URL('..', import.meta.url));
    for (const skill of SKILLS) { const p = spawnSync('python3', ['-I', scriptOf(skill, 'cli.py'), '--help'], { cwd: dir, env: ENV(dir), encoding: 'utf8' });
      assert.equal(p.status, 0, p.stderr); assert.match(p.stdout, /usage: umlimator\.py/);
      const inside = spawnSync('python3', ['-I', scriptOf(skill, 'cli.py'), '--help'], { cwd: here, env: ENV(dir), encoding: 'utf8' });
      assert.notEqual(inside.status, 0); assert.match(inside.stderr, /not installed locally[^]*set UMLIMATOR_HOME to it/);
      const named = spawnSync('python3', ['-I', scriptOf(skill, 'cli.py'), '--help'], { cwd: here, env: { ...ENV(dir), UMLIMATOR_HOME: '.' }, encoding: 'utf8' });
      assert.equal(named.status, 0, named.stderr); assert.match(named.stdout, /usage: umlimator\.py/); }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
