// What a first-time user, or an agent, meets (audit 2026-12-19, ease of use). The enterprise-diagramming skill works from its
// own folder, in any agent: its SKILL.md names its scripts beside it, not under a host's variable or another skill's
// folder; verify_model.py finds umlimator as the launcher does and prints each problem's fix, as `render` does. And the
// pages that reader starts from say what render's exit status means, as tests/cli.py ("model warnings") holds the CLI to
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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

test('copied on its own under .agents/skills, the skill\'s launcher and model check run the installation UMLIMATOR_HOME names', () => installed(({ py, work }) => {
  const env = { UMLIMATOR_HOME: ROOT };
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
  const check = (name, text, args = []) => { writeFileSync(join(work, name), text); const r = py('verify_model.py', [name, ...args]); assert.doesNotMatch(r.stderr, /Traceback/, `${name}: ${r.stderr}`); return r; };
  const base = { nodes: [{ id: 'a', label: 'A' }], edges: [], views: [{ id: 'v', nodeIds: ['a'] }] };
  // containers that is no list: the model's other checks still run (validate(), with an installation, says what containers is)
  for (const containers of [5, 'x', { id: 'a' }, true]) {
    const r = check('containers.json', JSON.stringify({ ...base, views: [{ id: 'v', nodeIds: ['a', 'gone'], containers }] }));
    assert.equal(r.status, 1); assert.match(r.stdout, /\[error\] views\[0\]\.nodeIds\[1\]: unknown node id 'gone'/);
    assert.match(r.stdout, /\[warning\] views\[0\]\.containers: containers is a list: ignored/, 'said with an installation and without one');
    const alone = JSON.parse(check('containers.json', JSON.stringify({ ...base, views: [{ id: 'v', nodeIds: ['a'], containers }] }), ['--json']).stdout);
    assert.equal(alone.findings.filter(f => f.path === 'views[0].containers').length, 1, 'said once');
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
});
