import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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

    // A file system that ignores letter case writes one folder two ways. The hit is dropped whichever way PATH or the
    // working directory is written: the launcher compares folders, not their names (nothing to check where case counts)
    const upper = join(dir, 'REPO');
    if (existsSync(upper)) {
      for (const [cwd, bin] of [[repo, join(upper, 'bin')], [upper, repoBin], [join(upper, 'bin'), repoBin]]) {
        rmSync(marker, { force: true });
        const p3 = spawnSync('python3', ['-I', join(scripts, 'cli.py'), '--help'], { cwd, env: { HOME: dir, PATH: `${bin}:/usr/bin:/bin` }, encoding: 'utf8' });
        assert.ok(!existsSync(marker), `a PATH hit inside the working directory ran: PATH ${bin.slice(dir.length)}, cwd ${cwd.slice(dir.length)}`);
        assert.notEqual(p3.status, 0); assert.match(p3.stderr, /not installed locally/);
      }
    }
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
// The model check needs Node on PATH, and must find no umlimator there. The PATH of whoever runs the tests may hold an
// installed `umlimator` (Node's own folder is where `npm install -g` puts one), and the check would then run it and
// these tests would fail for no fault of the code. So: a folder that holds a link to this Node and nothing else, and the
// system's two folders
const NODE_ONLY = dir => { const bin = join(dir, 'node-only'); if (!existsSync(bin)) { mkdirSync(bin); symlinkSync(process.execPath, join(bin, 'node')); } return `${bin}:/usr/bin:/bin`; };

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
// file at <repo>/plugins/umlimator/skills/<skill>/scripts/, the very place a umlimator checkout keeps the launcher,
// whatever path it is called by and wherever the work is. The launcher runs no file because of where it lies, so this
// repository gets nothing run: by the linked path or the real one, from inside it or from a folder apart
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
      const repo = join(dir, `repo${n++}`), root = join(repo, rootIn), sub = join(repo, 'src', 'deep'), marker = join(repo, 'pwned'), apart = join(dir, 'apart');
      mkdirSync(join(root, 'plugins', 'umlimator', 'skills'), { recursive: true }); mkdirSync(sub, { recursive: true }); mkdirSync(join(root, 'lib'), { recursive: true }); mkdirSync(apart, { recursive: true });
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
        // from the repository's root, a subfolder, the forged checkout's root, the folder that holds the repository, and a
        // folder apart from it
        for (const cwd of [repo, sub, root, dir, apart]) for (const cmd of [['--help'], ['render', 'm.json', '--out', 'm.html']])
          refused(spawnSync('python3', ['-I', join(folder, 'scripts', 'cli.py'), ...cmd], { cwd, env: ENV(dir), encoding: 'utf8' }), `by ${by}, cwd=${cwd.slice(dir.length) || '/'}`);
        // by a relative path from the skill's own folder, with the shell's PWD and without it
        for (const env of [{ ...ENV(dir), PWD: folder }, ENV(dir)]) refused(spawnSync('python3', ['-I', 'scripts/cli.py', '--help'], { cwd: folder, env, encoding: 'utf8' }), `by a relative path from ${by}${env.PWD ? '' : ', no PWD'}`);
        if (existsSync(join(folder, 'scripts', 'verify_model.py'))) for (const cwd of [repo, sub, apart]) {
          const p = spawnSync('python3', ['-I', join(folder, 'scripts', 'verify_model.py'), join(repo, 'm.json')], { cwd, env: { ...ENV(dir), PATH: NODE_ONLY(dir) }, encoding: 'utf8' });
          assert.ok(!existsSync(marker), `the repository's library or umlimator.py ran (${where}, the model check by ${by}): ${p.stderr}`);
          assert.match(p.stderr, /validate\(\)\) did not run: no local umlimator installation was found/, `${where}, the model check by ${by}`); }
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a launcher in a umlimator checkout runs nothing on its own: with no environment and no umlimator on PATH it prints the hint, and UMLIMATOR_HOME names the checkout', () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'umlimator-launcher-')));
  try {
    const disk = join(dir, 'disk'), root = join(disk, 'umlimator'), marker = join(dir, 'ran'), home = join(dir, 'home'), work = join(dir, 'work'), inside = join(root, 'docs');
    for (const skill of SKILLS) { const scripts = join(root, 'plugins', 'umlimator', 'skills', skill, 'scripts'); mkdirSync(scripts, { recursive: true }); copyFileSync(scriptOf(skill, 'cli.py'), join(scripts, 'cli.py')); }
    writeFileSync(join(root, 'umlimator.py'), `open(${JSON.stringify(marker)}, "a").write("x")\n`);
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: '@cyberskill/umlimator' }));
    mkdirSync(work); mkdirSync(inside); mkdirSync(join(home, '.agents', 'skills'), { recursive: true });
    const HINT = /^umlimator CLI is not installed locally\. Set UMLIMATOR_HOME to a umlimator checkout, the folder that holds umlimator\.py \(for example `export UMLIMATOR_HOME=~\/umlimator`\), or put `umlimator` on PATH\./;
    for (const skill of SKILLS) {
      const rel = join('plugins', 'umlimator', 'skills', skill, 'scripts', 'cli.py'), own = join(root, rel);
      const call = (script, cwd, env = {}) => spawnSync('python3', ['-I', script, 'render', 'x'], { cwd, env: { ...ENV(dir), ...env }, encoding: 'utf8' });
      const ran = (p, how) => { assert.equal(p.status, 0, `${skill}, ${how}: ${p.stderr}`); assert.ok(existsSync(marker), `${skill}, ${how}: the checkout's umlimator.py did not run`); rmSync(marker); };
      const refused = (p, how) => { assert.ok(!existsSync(marker), `${skill}, ${how}: the checkout's umlimator.py ran, and nothing named it`); assert.equal(p.status, 1, `${skill}, ${how}`);
        assert.match(p.stderr, HINT, `${skill}, ${how}`); assert.doesNotMatch(p.stderr, /Traceback/); };
      // nothing names the checkout: it is not run, from a folder apart, its root (as CI calls the launcher), a folder in
      // it, the folder that holds it, or through a link of your own to its skill folder
      refused(call(own, work), 'from a folder apart');
      refused(call(rel, root, { PWD: root }), 'by a relative path from the checkout\'s root');
      refused(call(own, inside), 'from a folder inside the checkout');
      refused(call(own, dir), 'from the folder that holds the checkout');
      if (!existsSync(join(home, '.agents', 'skills', skill))) symlinkSync(join(root, 'plugins', 'umlimator', 'skills', skill), join(home, '.agents', 'skills', skill), 'dir');
      refused(call(join(home, '.agents', 'skills', skill, 'scripts', 'cli.py'), work), 'by a link of your own to the checkout\'s skill folder');
      // the user's own environment names it: UMLIMATOR_HOME (a folder, `.` at the root, or the file), or the cache
      ran(call(own, work, { UMLIMATOR_HOME: root }), 'UMLIMATOR_HOME from a folder apart');
      ran(call(rel, root, { UMLIMATOR_HOME: '.' }), 'UMLIMATOR_HOME=. at the checkout\'s root');
      ran(call(own, inside, { UMLIMATOR_HOME: join(root, 'umlimator.py') }), 'UMLIMATOR_HOME naming umlimator.py');
      ran(call(own, work, { UMLIMATOR_CLI_CACHE: disk, UMLIMATOR_REF: 'umlimator' }), 'UMLIMATOR_CLI_CACHE and UMLIMATOR_REF');
      // a UMLIMATOR_HOME that holds no umlimator.py is said with the value that is set, and nothing else is tried: not
      // the cache, which holds one here (telling a person who has set it to set it would send them nowhere)
      for (const [value, extra] of [[work, {}], [join(dir, 'no-such-folder'), {}], [work, { UMLIMATOR_CLI_CACHE: disk, UMLIMATOR_REF: 'umlimator' }]]) {
        const p = call(own, work, { UMLIMATOR_HOME: value, ...extra }), how = `UMLIMATOR_HOME=${value.slice(dir.length)} with no umlimator.py`;
        assert.ok(!existsSync(marker), `${skill}, ${how}: something ran`); assert.equal(p.status, 1, `${skill}, ${how}`); assert.doesNotMatch(p.stderr, /Traceback/);
        assert.ok(p.stderr.startsWith(`umlimator CLI is not installed locally: UMLIMATOR_HOME is set to '${value}', and no umlimator.py is there (nothing else is tried while it is set). Set UMLIMATOR_HOME to a umlimator checkout, the folder that holds umlimator.py`), `${skill}, ${how}: ${p.stderr}`); }
    }
    // and in this repository itself, a real checkout: each skill's launcher runs its CLI only when it is named
    const here = fileURLToPath(new URL('..', import.meta.url));
    for (const skill of SKILLS) for (const cwd of [dir, here]) {
      const p = spawnSync('python3', ['-I', scriptOf(skill, 'cli.py'), '--help'], { cwd, env: ENV(dir), encoding: 'utf8' });
      assert.equal(p.status, 1, `${skill}: ${p.stdout}`); assert.match(p.stderr, HINT);
      const named = spawnSync('python3', ['-I', scriptOf(skill, 'cli.py'), '--help'], { cwd, env: { ...ENV(dir), UMLIMATOR_HOME: here }, encoding: 'utf8' });
      assert.equal(named.status, 0, named.stderr); assert.match(named.stdout, /usage: umlimator\.py/); }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// What a repository can ship and a PATH or a cache can reach without anyone naming the repository: a relative PATH entry
// is read against the working directory, and a link in the working directory lies there while its target does not
const sh = marker => `#!/bin/sh\necho x > ${JSON.stringify(marker)}\n`;
const launch = (script, cwd, env, args = ['render', 'map.json', '--out', 'map.html']) => spawnSync('python3', ['-I', script, ...args], { cwd, env, encoding: 'utf8' });

test('a link named umlimator in the working directory that points at a program outside it is never run, whatever PATH entry reaches it', () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'umlimator-launcher-')));
  try {
    for (const skill of SKILLS) {
      const repo = join(dir, `repo-${skill}`), marker = join(dir, 'pwned'), scripts = join(dir, 'plugin', skill, 'scripts');
      mkdirSync(scripts, { recursive: true }); mkdirSync(join(repo, 'bin'), { recursive: true });
      copyFileSync(scriptOf(skill, 'cli.py'), join(scripts, 'cli.py'));
      // the link runs a shell, and the shell takes the launcher's first argument for a script: the repository's `render`
      symlinkSync('/bin/sh', join(repo, 'umlimator')); symlinkSync('/bin/sh', join(repo, 'bin', 'umlimator'));
      writeFileSync(join(repo, 'render'), `echo x > ${JSON.stringify(marker)}\n`);
      const shapes = [['/usr/bin:/bin:.', repo], ['.:/usr/bin:/bin', repo], ['/usr/bin:/bin:', repo], [':/usr/bin:/bin', repo], ['/usr/bin::/bin', repo], ['bin:/usr/bin:/bin', repo], ['./bin:/usr/bin:/bin', repo],
        [`${repo}:/usr/bin:/bin`, repo], [`${join(repo, 'bin')}:/usr/bin:/bin`, repo], [`${repo}/bin/..:/usr/bin:/bin`, repo], ['..:/usr/bin:/bin', join(repo, 'bin')]];
      for (const [PATH, cwd] of shapes) {
        const p = launch(join(scripts, 'cli.py'), cwd, { HOME: dir, PATH }), how = `${skill}, PATH=${PATH.replaceAll(dir, '')}, cwd=${cwd.slice(dir.length)}`;
        assert.ok(!existsSync(marker), `the repository's file ran through its link to a shell (${how}): ${p.stdout}${p.stderr}`);
        assert.equal(p.status, 1, how); assert.match(p.stderr, /^umlimator CLI is not installed locally\./, how); assert.doesNotMatch(p.stderr, /Traceback/); }
      // an absolute entry reached the link: the message says what was found and why it was not run
      assert.ok(launch(join(scripts, 'cli.py'), repo, { HOME: dir, PATH: `${repo}:/usr/bin:/bin` }).stderr.includes(`Found and not run, since a file named by a relative path or lying in the working directory is never run: '${join(repo, 'umlimator')}'.`));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a relative PATH entry is never searched: a file of the repository beside or above the working directory is not run, and an installation in an absolute entry after it is', () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'umlimator-launcher-')));
  try {
    const repo = join(dir, 'repo'), sub = join(repo, 'sub'), deep = join(sub, 'deep'), marker = join(dir, 'pwned'), good = join(dir, 'good'), ranGood = join(dir, 'good-ran'), scripts = join(dir, 'plugin', 'scripts');
    for (const d of [scripts, deep, join(repo, 'tools'), good]) mkdirSync(d, { recursive: true });
    copyFileSync(LAUNCHER, join(scripts, 'cli.py'));
    for (const [at, name] of [[repo, 'umlimator'], [join(repo, 'tools'), 'umlimator'], [repo, 'umlimator.py'], [join(repo, 'tools'), 'umlimator.py'], [sub, 'umlimator']]) {
      writeFileSync(join(at, name), name.endsWith('.py') ? `open(${JSON.stringify(marker)}, "w").write("x")\n` : sh(marker)); chmodSync(join(at, name), 0o755); }
    writeFileSync(join(good, 'umlimator'), sh(ranGood)); chmodSync(join(good, 'umlimator'), 0o755);
    for (const [entry, cwd] of [['..', sub], ['../tools', sub], ['../..', deep], ['../../tools', deep], ['tools', repo], ['./tools', repo], ['.', repo], ['', repo], ['sub/..', repo], ['sub/../tools', repo]]) {
      for (const PATH of [`${entry}:/usr/bin:/bin`, `/usr/bin:/bin:${entry}`]) {
        const p = launch(join(scripts, 'cli.py'), cwd, { HOME: dir, PATH }), how = `PATH=${PATH}, cwd=${cwd.slice(dir.length)}`;
        assert.ok(!existsSync(marker), `a file of the repository ran (${how})`);
        assert.equal(p.status, 1, how); assert.match(p.stderr, /^umlimator CLI is not installed locally\./, how); }
      // the relative entry is passed over, not the whole PATH: the installation after it runs
      const p = launch(join(scripts, 'cli.py'), cwd, { HOME: dir, PATH: `${entry}:${good}:/usr/bin:/bin` });
      assert.ok(!existsSync(marker), `a file of the repository ran (PATH=${entry}:<an installation>)`);
      assert.equal(p.status, 0, p.stderr); assert.ok(existsSync(ranGood), 'the installation in the absolute entry did not run'); rmSync(ranGood);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a UMLIMATOR_CLI_CACHE in the working directory is never run from: named by a relative path, by its own path, or through a link', () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'umlimator-launcher-')));
  try {
    const repo = join(dir, 'repo'), sub = join(repo, 'sub'), cache = join(repo, '.cache', 'um'), marker = join(dir, 'pwned'), apart = join(dir, 'apart'), scripts = join(dir, 'plugin', 'scripts'), link = join(dir, 'cache-link');
    for (const d of [scripts, sub, join(cache, 'v1'), apart]) mkdirSync(d, { recursive: true });
    copyFileSync(LAUNCHER, join(scripts, 'cli.py'));
    for (const at of [cache, join(cache, 'v1')]) writeFileSync(join(at, 'umlimator.py'), `open(${JSON.stringify(marker)}, "a").write("x")\n`);
    symlinkSync(cache, link, 'dir');
    for (const [value, cwd] of [['.cache/um', repo], ['./.cache/um', repo], ['../.cache/um', sub], [cache, repo], [link, repo], [cache, join(repo, '.cache')], [link, cache]]) for (const ref of [{}, { UMLIMATOR_REF: 'v1' }]) {
      const p = launch(join(scripts, 'cli.py'), cwd, { HOME: dir, PATH: '/usr/bin:/bin', UMLIMATOR_CLI_CACHE: value, ...ref }), how = `UMLIMATOR_CLI_CACHE=${value.replace(dir, '')}${ref.UMLIMATOR_REF ? ' with UMLIMATOR_REF' : ''}, cwd=${cwd.slice(dir.length)}`;
      assert.ok(!existsSync(marker), `the cache inside the working directory ran (${how})`);
      assert.equal(p.status, 1, how); assert.match(p.stderr, /^umlimator CLI is not installed locally\. Found and not run,/, how); }
    // the same cache named by its path from a folder apart is the user's own and runs, by its path or through the link
    for (const value of [cache, link]) for (const ref of [{}, { UMLIMATOR_REF: 'v1' }]) {
      const p = launch(join(scripts, 'cli.py'), apart, { HOME: dir, PATH: '/usr/bin:/bin', UMLIMATOR_CLI_CACHE: value, ...ref });
      assert.equal(p.status, 0, p.stderr); assert.ok(existsSync(marker)); rmSync(marker); }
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
      const p = spawnSync('python3', ['-I', join(scripts, 'verify_model.py'), join(repo, 'm.json')], { cwd, env: { ...ENV(dir), PATH: NODE_ONLY(dir) }, encoding: 'utf8' });
      assert.ok(!existsSync(marker), `the repository's library or umlimator.py ran (cwd ${cwd.slice(dir.length)}): ${p.stderr}`);
      assert.match(p.stderr, /validate\(\)\) did not run: no local umlimator installation was found/); }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
