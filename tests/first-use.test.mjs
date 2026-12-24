// What a first-time user, or an agent, meets (audit 2026-12-19, ease of use). The enterprise-diagramming skill works from its
// own folder, in any agent: its SKILL.md names its scripts beside it, not under a host's variable or another skill's
// folder; verify_model.py finds umlimator as the launcher does and prints each problem's fix, as `render` does. And the
// pages that reader starts from say what render's exit status means, as tests/cli.py ("model warnings") holds the CLI to
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../lib/umlimator-all.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = join(ROOT, 'plugins', 'umlimator', 'skills'), SKILL = join(SKILLS, 'enterprise-diagramming');
const PY = process.env.PYTHON || 'python3';
const read = p => readFileSync(p, 'utf8');
const SLIP = { schemaVersion: 2, title: 'Loans',
  nodes: [{ id: 'member', type: 'uml.Class', label: 'Member' }, { id: 'loan', type: 'uml.Class', label: 'Loan' }],
  edges: [{ id: 'e1', type: 'uml.Association', from: 'member', to: 'laon' }, { id: 'e2', type: 'uml.Association', from: 'loan', to: 'laon' }],
  views: [{ id: 'v', title: 'Loans', diagram: 'uml.class', nodeIds: ['member', 'loan'] }] };
const CLEAN = { ...SLIP, edges: [{ id: 'e1', type: 'uml.Association', from: 'member', to: 'loan' }] };

// the skill folder copied on its own, as another agent installs it: <home>/.agents/skills/enterprise-diagramming
function installed(run) {
  const home = mkdtempSync(join(tmpdir(), 'umlimator-skill-'));
  try {
    const skill = join(home, '.agents', 'skills', 'enterprise-diagramming'), work = join(home, 'work');
    mkdirSync(dirname(skill), { recursive: true }); mkdirSync(work);
    cpSync(SKILL, skill, { recursive: true });
    writeFileSync(join(work, 'slip.json'), JSON.stringify(SLIP)); writeFileSync(join(work, 'clean.json'), JSON.stringify(CLEAN));
    // no umlimator on PATH and none above the copy: only UMLIMATOR_HOME finds one. Node's own folder is where a global
    // install puts `umlimator`, so PATH holds a folder with a link to this Node and nothing else, and the system's two
    const bin = join(home, 'node-only');
    mkdirSync(bin); symlinkSync(process.execPath, join(bin, 'node'));
    const py = (script, args, env = {}) => spawnSync(PY, ['-I', join(skill, 'scripts', script), ...args],
      { cwd: work, encoding: 'utf8', timeout: 120000, env: { HOME: home, PATH: [bin, '/usr/bin', '/bin'].join(':'), ...env } });
    return run({ home, skill, work, py });
  } finally { rmSync(home, { recursive: true, force: true }); }
}

test('SKILL.md names its scripts beside it: no other skill\'s folder, one host variable, real commands, a description of 1024 characters or fewer', () => {
  const md = read(join(SKILL, 'SKILL.md'));
  const description = md.match(/^description: (.*)$/m)[1];
  assert.ok(description.length <= 1024, `${description.length} characters`);
  assert.ok(!md.includes('skills/map-repo'), 'a path into the map-repo skill: the skill would not work copied on its own');
  assert.equal(md.split('${CLAUDE_PLUGIN_ROOT}').length - 1, 1, 'the host variable is named once, as one agent\'s form of the path');
  assert.match(md, /python3 <this skill's folder>\/scripts\/cli\.py/); assert.match(md, /python3 <this skill's folder>\/scripts\/verify_model\.py/);
  assert.match(md, /\.agents\/skills\/enterprise-diagramming/);
  // every command the skill runs through `cli` is one the CLI has
  const help = spawnSync(PY, [join(ROOT, 'umlimator.py'), '--help'], { encoding: 'utf8' }).stdout;
  const commands = new Set(help.match(/\{([a-z0-9,-]+)\}/)[1].split(','));
  const said = new Set([...md.matchAll(/(?:^|[\s`(])cli ([a-z][\w-]*)/gm)].map(m => m[1]));
  assert.ok(said.size >= 8, [...said].join(' '));
  assert.deepEqual([...said].filter(c => !commands.has(c)), []);
  // what the skill says of the exit status is what the CLI does (tests/cli.py, "model warnings")
  assert.match(md, /`render` exits 1 and writes no page when the model cannot be drawn at all/);
  assert.match(md, /with `--strict`, any problem exits 1 after the page is written/);
  // the root skill and the map-repo skill keep the same limit
  for (const f of [join(ROOT, 'SKILL.md'), join(SKILLS, 'map-repo', 'SKILL.md')]) assert.ok(read(f).match(/^description: (.*)$/m)[1].length <= 1024, f);
});

test('each skill carries the same launcher, so either folder works copied on its own', () => {
  assert.equal(read(join(SKILL, 'scripts', 'cli.py')), read(join(SKILLS, 'map-repo', 'scripts', 'cli.py')));
});

test('copied on its own under .agents/skills, the skill\'s launcher and model check run the installation UMLIMATOR_HOME names', () => installed(({ py, work, skill }) => {
  const env = { UMLIMATOR_HOME: ROOT }, cache = join(skill, 'scripts', '__pycache__');
  rmSync(cache, { recursive: true, force: true }); // one a run in this checkout left is copied with the skill
  const help = py('cli.py', ['--help'], env);
  assert.equal(help.status, 0, help.stderr); assert.match(help.stdout, /render/);
  const good = py('verify_model.py', ['clean.json', '--strict'], env);
  assert.equal(good.status, 0, good.stdout + good.stderr); assert.match(good.stdout, /^PASS clean\.json \(errors=0, warnings=0, /); assert.equal(good.stderr, '');
  // each problem with its fix under it, as render prints it: validate()'s words, once per place, and a fix said once
  const bad = py('verify_model.py', ['slip.json'], env);
  assert.equal(bad.status, 1); assert.match(bad.stdout, /^FAIL slip\.json \(errors=2, warnings=0, /);
  const lines = bad.stdout.trimEnd().split('\n').slice(1);
  assert.deepEqual(lines, [
    '  [error] edges[0].to: "laon" is not an element or a box',
    '    fix: Did you mean "loan"? Point the line at the id of a card, element or box that exists, or add that card first.',
    '  [error] edges[1].to: "laon" is not an element or a box']);
  const json = JSON.parse(py('verify_model.py', ['slip.json', '--json'], env).stdout);
  assert.equal(json.validate, 'ran'); assert.equal(json.ok, false);
  // the check imports the launcher beside it: that wrote scripts/__pycache__ into the skill's folder, an untracked folder
  // in a project that keeps the skill in its repository (a Python that writes bytecode: the system's own 3.9 here is built to write none)
  assert.equal(existsSync(cache), false, 'the model check leaves no __pycache__ beside the skill');
  // a program named umlimator on PATH that is a wrapper, not the checkout's file or a link to it: the launcher runs it, the
  // library is not beside it, and the check said "no local umlimator installation was found"
  const wrap = join(dirname(work), 'wrap');
  mkdirSync(wrap); writeFileSync(join(wrap, 'umlimator'), `#!/bin/sh\nexec "${PY}" -B "${join(ROOT, 'umlimator.py')}" "$@"\n`, { mode: 0o755 });
  const path = { PATH: [wrap, join(dirname(work), 'node-only'), '/usr/bin', '/bin'].join(':') };
  assert.match(py('cli.py', ['--help'], path).stdout, /render/, 'the launcher runs the wrapper');
  const wrapped = py('verify_model.py', ['clean.json'], path);
  assert.equal(wrapped.status, 0, wrapped.stdout + wrapped.stderr); assert.match(wrapped.stdout, /^PASS clean\.json \(errors=0, warnings=0, score=n\/a\)/);
  assert.match(wrapped.stderr, /did not run: the umlimator the launcher runs \('[^']*wrap\/umlimator'\) has no lib\/umlimator-all\.js beside it \(set UMLIMATOR_HOME to the umlimator checkout\)/);
  assert.deepEqual(json.findings.map(f => [f.path, f.code, f.fix.split('?')[0]]), [['edges[0].to', 'edge-unknown-end', 'Did you mean "loan"'], ['edges[1].to', 'edge-unknown-end', 'Did you mean "loan"']]);
  // a warning (a diagram type written on the model) fails --strict only, with its fix under it
  writeFileSync(join(work, 'on-model.json'), JSON.stringify({ ...CLEAN, diagram: 'uml.class', views: [{ id: 'v', title: 'Loans', nodeIds: ['member', 'loan'] }] }));
  const lax = py('verify_model.py', ['on-model.json'], env), strict = py('verify_model.py', ['on-model.json', '--strict'], env);
  assert.equal(lax.status, 0, lax.stdout); assert.equal(strict.status, 1, strict.stdout);
  assert.match(strict.stdout, /\[warning\] diagram: diagram "uml\.class" is written on the model, where no release reads it: view "v" is drawn as a map\n    fix: Move it to the view: /);
  // a finding that quotes a lone surrogate, which no UTF-8 stream holds, is printed with its escape: the report ended in a
  // traceback there, and a model that passes left with status 1
  writeFileSync(join(work, 'lone.json'), JSON.stringify({ schemaVersion: 2, nodes: [{ id: 'member', label: 'Member', kind: 'service' }, { id: 'loan', label: 'Loan', kind: 'x\ud800y' }], edges: [{ from: 'member', to: 'loan' }], views: [{ id: 'v', title: 'Loans', nodeIds: ['member', 'loan'] }] }));
  const lone = py('verify_model.py', ['lone.json'], env);
  assert.equal(lone.status, 0, lone.stdout + lone.stderr); assert.match(lone.stdout, /^PASS lone\.json \(errors=0, warnings=1, /); assert.match(lone.stdout, /\[warning\] nodes\[1\]\.kind: unknown kind "x\\ud800y": drawn as a script card/); assert.doesNotMatch(lone.stderr, /Traceback/);
}));

test('a model nested deeper than Python writes is not handed to Node: the reason is returned, with no traceback', () => installed(({ py, skill }) => {
  // Python's encoder gives up at a shallower nest than its parser, by an amount that differs with the version (one level
  // on 3.9, some 26,000 on 3.15): a file of a fixed depth would test one of them, so the model is built in the child
  writeFileSync(join(skill, 'scripts', 'deep_probe.py'), [
    'import importlib.util, os, sys',
    'spec = importlib.util.spec_from_file_location("vm", os.path.join(os.path.dirname(os.path.abspath(__file__)), "verify_model.py"))',
    'vm = importlib.util.module_from_spec(spec); spec.loader.exec_module(vm)',
    'lib = vm.local_lib()',
    'x = []',
    'for _ in range(200000): x = [x]',
    'print(lib is not None, vm.verify_with_node({"x": x}, lib))',
    'print(vm.verify_with_node({"x": [[1]]}, lib)[1])', ''].join('\n'));
  const r = py('deep_probe.py', [], { UMLIMATOR_HOME: ROOT });
  assert.equal(r.status, 0, r.stderr); assert.doesNotMatch(r.stderr, /Traceback/);
  assert.deepEqual(r.stdout.trimEnd().split('\n'), ["True (None, 'the model nests too deep for it')", 'None'], 'the deep model is refused with its reason; a shallow one is still asked of Node');
}));

test('the model check quotes no list or object, reports no nested schemaVersion and reads Node as UTF-8: no traceback at any depth or in any locale', () => installed(({ py, skill, work }) => {
  // repr() gives up at a shallower nest than the parser reads on Python 3.14 and later, and the depth differs with the
  // version: the nests are built in the child, one at each place a finding quotes a value of the model
  writeFileSync(join(skill, 'scripts', 'quote_probe.py'), [
    'import importlib.util, os, subprocess, sys',
    'spec = importlib.util.spec_from_file_location("vm", os.path.join(os.path.dirname(os.path.abspath(__file__)), "verify_model.py"))',
    'vm = importlib.util.module_from_spec(spec); spec.loader.exec_module(vm)',
    'x = []',
    'for _ in range(200000): x = [x]',
    'y = {}',
    'for _ in range(200000): y = {"k": y}',
    'm = {"schemaVersion": x, "root": y, "nodes": [{"id": "a", "members": [{"id": "m"}, {"id": "m"}]}, {"id": "a"}], "edges": [{"from": x, "to": y}], "views": [{"id": "v", "nodeIds": ["a", x, y]}, {"id": "v"}]}',
    'for f in vm.verify_offline(m): print(f["path"], "|", f["message"])',
    'print(vm._q("it\'s"), vm._q(7), vm._q(None), vm._q(2.5), vm._q(True))',
    'seen = {}; run = subprocess.run',
    'def spy(*a, **k): seen.update(k); return run(*a, **k)',
    'vm.subprocess.run = spy; vm.verify_with_node({"nodes": []}, vm.local_lib()); print(seen.get("encoding"), seen.get("errors"), seen.get("text"))', ''].join('\n'));
  const q = py('quote_probe.py', [], { UMLIMATOR_HOME: ROOT });
  assert.equal(q.status, 0, q.stderr); assert.doesNotMatch(q.stderr, /Traceback/);
  const said = q.stdout.trimEnd().split('\n');
  assert.deepEqual(said.slice(0, -2).sort(), ['schemaVersion | unsupported schemaVersion a list (supported: 1, 2, 3)', 'nodes[0].members | duplicate member id \'m\'',
    'nodes[1].id | duplicate node id \'a\'', 'views[0].nodeIds[1] | unknown node id a list', 'views[0].nodeIds[2] | unknown node id an object', 'views[1].id | duplicate view id \'v\'',
    'root | unknown root view an object', 'edges[0].from | unknown from target a list', 'edges[0].to | unknown to target an object'].sort());
  // a text or a number is quoted as it was; and Node is read as UTF-8 whatever the locale says
  assert.deepEqual(said.slice(-2), ['"it\'s" 7 None 2.5 True', 'utf-8 replace None']);
  // the --json report wrote the schemaVersion out as the model has it: one nested 3,000 deep ended in a traceback on
  // Python 3.12, whose encoder with an indent stops near 1,000 (3.9 to 3.11 read no such file; later ones wrote megabytes)
  writeFileSync(join(work, 'sv.json'), `{"schemaVersion":${'['.repeat(3000)}${']'.repeat(3000)},"nodes":[],"edges":[],"views":[]}`);
  for (const env of [{}, { UMLIMATOR_HOME: ROOT }]) { const r = py('verify_model.py', ['sv.json', '--json'], env);
    assert.equal(r.status, 1); assert.doesNotMatch(r.stderr, /Traceback/, r.stderr.slice(-300));
    if (r.stdout) { const rep = JSON.parse(r.stdout); assert.equal(rep.schemaVersion, null); assert.ok(r.stdout.length < 50000, 'no nest written out with an indent (validate() quotes it on one line)');
      assert.ok(rep.findings.some(f => f.path === 'schemaVersion' && f.level === 'error' && /unsupported schemaVersion a list/.test(f.message))); }
    else assert.equal(r.stderr, 'verify_model: invalid JSON (it nests too deep to read)\n'); }
  for (const [sv, want] of [['"2"', '2'], ['2', 2], ['1.5', 1.5], ['true', true], ['{"a":1}', null]]) { writeFileSync(join(work, 'sv.json'), `{"schemaVersion":${sv},"nodes":[],"edges":[],"views":[]}`);
    assert.equal(JSON.parse(py('verify_model.py', ['sv.json', '--json']).stdout).schemaVersion, want, `a schemaVersion of ${sv} is reported as it is, an object or a list as null`); }
  // a label in another script, in a locale that is not UTF-8 (where the system has one): validate() names it, and it is read
  writeFileSync(join(work, 'kind.json'), JSON.stringify({ nodes: [{ id: 'a', label: 'A', kind: '\u65e5\u672c' }], edges: [], views: [{ id: 'v', title: 'V', nodeIds: ['a'] }] }));
  for (const LC_ALL of ['ja_JP.eucJP', 'zh_CN.GBK', 'C']) { const r = py('verify_model.py', ['kind.json', '--json'], { UMLIMATOR_HOME: ROOT, LC_ALL });
    assert.doesNotMatch(r.stderr, /Traceback/, `${LC_ALL}: ${r.stderr.slice(-300)}`); assert.equal(JSON.parse(r.stdout).validate, 'ran', LC_ALL); }
}));

test('a schemaVersion that is no version is an error of the model check with an installation and without one', () => installed(({ py, work }) => {
  // validate() warns of it (the model is read as a map), this script calls it an error, and the two were merged by
  // place: with the library found the error was dropped and the verdict was PASS, exit 0; without it FAIL, exit 1
  for (const sv of ['2', '', true, 1.5, [2], {}]) { writeFileSync(join(work, 'typed.json'), JSON.stringify({ schemaVersion: sv, nodes: [{ id: 'member', type: 'uml.Class', label: 'Member' }], edges: [],
      views: [{ id: 'v', title: 'V', diagram: 'uml.class', nodeIds: ['member'] }] }));
    const [alone, lib] = [{}, { UMLIMATOR_HOME: ROOT }].map(env => py('verify_model.py', ['typed.json', '--json'], env)), a = JSON.parse(alone.stdout), b = JSON.parse(lib.stdout);
    assert.equal(b.validate, 'ran'); assert.match(a.validate, /^not run/);
    assert.deepEqual([alone.status, lib.status, a.ok, b.ok], [1, 1, false, false], JSON.stringify(sv));
    for (const rep of [a, b]) assert.equal(rep.findings.filter(f => f.path === 'schemaVersion' && f.level === 'error').length, 1, `${JSON.stringify(sv)}: said once as an error`); }
  // a place where both speak of an error is still said once, in validate()'s words; and a version it reads is no finding
  writeFileSync(join(work, 'typed.json'), JSON.stringify({ ...SLIP, schemaVersion: 2 }));
  const both = JSON.parse(py('verify_model.py', ['typed.json', '--json'], { UMLIMATOR_HOME: ROOT }).stdout);
  assert.equal(both.findings.filter(f => f.path === 'edges[0].to').length, 1); assert.ok(both.findings.find(f => f.path === 'edges[0].to').fix, 'the one with a fix');
  assert.deepEqual(both.findings.filter(f => f.path === 'schemaVersion'), []);
  // nor is 2.0, the same number in JSON: the script called it unsupported where the library reads it as 2
  writeFileSync(join(work, 'typed.json'), JSON.stringify({ schemaVersion: 2, nodes: [{ id: 'member', type: 'uml.Class', label: 'Member' }], edges: [],
    views: [{ id: 'v', title: 'V', diagram: 'uml.class', nodeIds: ['member'] }] }).replace('"schemaVersion":2,', '"schemaVersion":2.0,'));
  assert.match(readFileSync(join(work, 'typed.json'), 'utf8'), /"schemaVersion":2\.0,/);
  for (const env of [{}, { UMLIMATOR_HOME: ROOT }]) { const r = py('verify_model.py', ['typed.json', '--json'], env), rep = JSON.parse(r.stdout);
    assert.deepEqual([r.status, rep.ok, rep.findings.filter(f => f.path === 'schemaVersion')], [0, true, []]); }
}));

test('with no installation to ask, the model check says so on stderr and still runs its own checks', () => installed(({ py }) => {
  const bad = py('verify_model.py', ['slip.json']);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /^verify_model: umlimator's own check \(validate\(\)\) did not run: no local umlimator installation was found \(set UMLIMATOR_HOME to a umlimator checkout\)\./);
  assert.match(bad.stdout, /^FAIL slip\.json \(errors=2, /); assert.match(bad.stdout, /\[error\] edges\[0\]\.to: unknown to target 'laon'/);
  const good = py('verify_model.py', ['clean.json', '--json']);
  assert.equal(good.status, 0); assert.match(JSON.parse(good.stdout).validate, /^not run: no local umlimator installation/);
  const cli = py('cli.py', ['--help']);
  assert.notEqual(cli.status, 0); assert.match(cli.stderr, /not installed locally/);
}));

test('the model check says what it can of a model that holds the wrong kind of value, and never ends in a traceback', () => installed(({ py, work }) => {
  const check = (name, text, args = [], env = {}) => { writeFileSync(join(work, name), text); const r = py('verify_model.py', [name, ...args], env); assert.doesNotMatch(r.stderr, /Traceback/, `${name}: ${r.stderr}`); return r; };
  const base = { nodes: [{ id: 'a', label: 'A' }], edges: [], views: [{ id: 'v', nodeIds: ['a'] }] };
  // containers that is no list: the model's other checks still run (validate(), with an installation, says what containers is)
  for (const containers of [5, 'x', { id: 'a' }, true]) {
    const r = check('containers.json', JSON.stringify({ ...base, views: [{ id: 'v', nodeIds: ['a', 'gone'], containers }] }));
    assert.equal(r.status, 1); assert.match(r.stdout, /\[error\] views\[0\]\.nodeIds\[1\]: unknown node id 'gone'/);
    assert.match(r.stdout, /\[warning\] views\[0\]\.containers: containers is a list: ignored/, 'said with an installation and without one');
    const alone = JSON.parse(check('containers.json', JSON.stringify({ ...base, views: [{ id: 'v', nodeIds: ['a'], containers }] }), ['--json']).stdout);
    assert.equal(alone.findings.filter(f => f.path === 'views[0].containers').length, 1, 'said once');
    // with an installation validate() says it, and the script's own warning at that place is dropped: said once, in validate()'s words
    const lib = JSON.parse(check('containers.json', JSON.stringify({ ...base, views: [{ id: 'v', nodeIds: ['a'], containers }] }), ['--json'], { UMLIMATOR_HOME: ROOT }).stdout);
    assert.equal(lib.validate, 'ran');
    const told = lib.findings.filter(f => f.path === 'views[0].containers');
    assert.equal(told.length, 1, 'said once with an installation'); assert.equal(told[0].level, 'warning'); assert.ok(told[0].fix, 'validate()\'s finding, with its fix');
  }
  assert.equal(check('boxes.json', JSON.stringify({ ...base, views: [{ id: 'v', nodeIds: ['a', 'box'], containers: [{ id: 'box', nodeIds: ['a'] }, 7] }] })).status, 0, 'a box in a list of containers is still known by its id');
  // a root that is no view's id, whatever it is
  for (const root of [['v'], { id: 'v' }, 7, 'w']) {
    const r = check('root.json', JSON.stringify({ ...base, root }), ['--json']);
    assert.equal(r.status, 1); assert.deepEqual(JSON.parse(r.stdout).findings.map(f => f.path), ['root']);
  }
  assert.equal(check('root.json', JSON.stringify({ ...base, root: 'v' })).status, 0);
  // JSON nested deeper than the parser goes is said in one line
  const deep = check('deep.json', '['.repeat(200000) + ']'.repeat(200000));
  assert.equal(deep.status, 1); assert.equal(deep.stdout, ''); assert.equal(deep.stderr, 'verify_model: invalid JSON (it nests too deep to read)\n');
}));

test('a skill names no command and no source the CLI does not have: the flags it lists are flags of the commands it lists them for, and no release is fetched', () => {
  const md = read(join(SKILL, 'SKILL.md'));
  const said = md.match(/^CLI flags on (.+):\n((?:- `--.*\n)+)/m);
  assert.ok(said, 'the skill lists the flags of its skins');
  const commands = [...said[1].matchAll(/`([a-z-]+)`/g)].map(m => m[1]), flags = [...said[2].matchAll(/^- `(--[a-z-]+)/gm)].map(m => m[1]);
  assert.ok(commands.length >= 1 && flags.length === 3, `${commands} ${flags}`);
  for (const c of commands) {
    const help = spawnSync(PY, [join(ROOT, 'umlimator.py'), c, '--help'], { encoding: 'utf8' });
    assert.equal(help.status, 0, `the skill lists flags on \`${c}\`, which is no command: ${help.stderr.trim().split('\n').pop()}`);
    for (const f of flags) assert.ok(help.stdout.includes(f), `\`${c}\` takes no ${f}`);
  }
  // the skills run a local installation and never download one: no line of either tells an agent to look in a fetched one
  for (const s of ['map-repo', 'enterprise-diagramming']) assert.doesNotMatch(read(join(SKILLS, s, 'SKILL.md')), /fetched release/, s);
  assert.match(read(join(SKILLS, 'map-repo', 'SKILL.md')), /`icon`: a name from `icons\/manifest\.json` of the umlimator installation `cli` runs\./);
});

test('the README, the first-diagram guide, the CLI guide and both skills say what render\'s exit status means, and how to list a pack\'s icon ids', () => {
  const page = f => read(join(ROOT, f));
  // no page written is exit 1; a model that is drawn exits 0 even with a rule's error; --strict exits 1 on any problem
  const first = page('docs/start/first-diagram.md'), cli = page('docs/use/cli.md');
  for (const [name, text] of [['first-diagram', first], ['cli', cli]]) {
    assert.ok(!/an error \([^)]*\) stops it/.test(text), `${name}: says every error stops the page, which a rule's error does not`);
    assert.match(text, /--strict/, name);
  }
  assert.match(first, /\*\*1, and no page is written\*\*/); assert.match(first, /\*\*0, and the page is written\*\*/); assert.match(first, /\*\*1, after the page is written\*\*, with `--strict`/);
  assert.match(cli, /\| Any problem this check prints, with `--strict` \| written \| 1 \|/); // not "any problem at all": --strict does not turn on validate()'s strict option
  assert.match(cli, /`--strict` does not turn on `validate\(\)`'s `strict` option/); assert.match(cli, /not written; the page already at `--out` is left as it was \| 1 \|/);
  assert.match(cli, /\n  fix: Point the line at another card or box, or remove it\.\n/, 'the example shows the fix line render prints under a problem');
  assert.match(page('README.md'), /`render` exits 1 and writes no page when the model cannot be drawn/);
  assert.match(page('SKILL.md'), /`render` exits 1 when the model cannot be drawn; a model it draws exits 0 even with a broken rule, unless `--strict` is given/);
  // a written page exits 1 too, with or without --strict, when it draws a pile or its check did not complete: every text
  // that says what exit 1 means says so, the CLI's own help included (round 4)
  const also = /draws cards on top of each other,? or (its|whose) layout check did not complete/;
  for (const f of ['README.md', 'SKILL.md', 'docs/use/cli.md', 'docs/start/first-diagram.md', 'docs/start/known-limits.md', 'plugins/umlimator/skills/enterprise-diagramming/SKILL.md'])
    assert.match(page(f).replace(/\s+/g, ' '), f === 'docs/use/cli.md' ? /The page draws cards on top of each other, or its layout check did not complete/ : also, f);
  const py = page('umlimator.py');
  assert.match(py.slice(0, py.indexOf('\nimport ')).replace(/\s+/g, ' '), /it also exits 1, with the page written, when the page draws cards on top of each other or its layout check did not complete/);
  assert.match(py, /a written page that draws cards on top of each other, or whose layout check did not complete, exits 1/);
  // the command that lists a fetched pack's ids is on the CLI guide, the icon packs guide, the cloud type pages and the skill
  for (const f of ['docs/use/cli.md', 'docs/use/icon-packs.md', 'docs/types/aws.md', 'docs/types/gcp.md', 'docs/types/azure.md', 'plugins/umlimator/skills/enterprise-diagramming/SKILL.md'])
    assert.match(page(f), /pack ids (aws|gcp|azure)/, f);
  assert.match(page('docs/use/icon-packs.md'), /with no pack fetched no id is checked/);
  // a slip validate() has warned of since ddf9c67 is no longer listed as not reported
  assert.ok(!page('docs/start/known-limits.md').includes('is still not reported'));
  // the skill promises no warning of an invented field: only of one near a known name
  const m = { schemaVersion: 2, nodes: [{ id: 'a', type: 'uml.Class', label: 'A', zork: 1 }], edges: [], views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['a'] }] };
  assert.deepEqual(validate(m), []);
  const skill = page('plugins/umlimator/skills/enterprise-diagramming/SKILL.md');
  assert.ok(!skill.includes('warns of a field it does not know')); assert.match(skill, /only when its name is near a known one or is a common other name for one; of the rest it says nothing/);
});
