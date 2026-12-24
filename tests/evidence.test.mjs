// Code evidence: a card's and a line's `source` citations ({ path, lines, anchor, hash } or path:12-20 as text), checked
// against a working tree by `umlimator.py evidence`, printed by `umlimator.py cite`, and read by validate(), describe(),
// the PDF's tables and render --source-link. Paths are untrusted: nothing outside the root is read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { validate, describe } from '../lib/umlimator.js';
import { citeOf, citesOf } from '../src/map/validate.js';
import { tablesOf } from '../src/page/print.js';
import { mapContext } from '../src/map/context.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PY = process.env.PYTHON || 'python3';
const CLI = path.join(ROOT, 'umlimator.py');
const tmp = prefix => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
const run = (args, opts = {}) => spawnSync(PY, [CLI, ...args], { encoding: 'utf8', timeout: 120000, ...opts, env: { ...process.env, GITHUB_ACTIONS: '', ...(opts.env || {}) } });
const API = 'header\nexport function handle(req) {\n  return route(req);\n}\n\nexport const other = 1;\n';
// a repository with one source file, outside it a file no citation may read
function repo() {
  const top = tmp('um-evidence-'), dir = path.join(top, 'repo');
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'api.js'), API);
  fs.writeFileSync(path.join(top, 'secret.txt'), 'outside the repository\n');
  spawnSync('git', ['init', '-q'], { cwd: dir });
  return { top, dir };
}
const model = (source, edgeSource, extra = {}) => ({ ...extra, nodes: [{ id: 'api', label: 'API', source }, { id: 'db', label: 'DB' }],
  edges: [{ id: 'q', from: 'api', to: 'db', ...(edgeSource ? { source: edgeSource } : {}) }], views: [{ id: 'v', nodeIds: ['api', 'db'] }] });
const write = (dir, m) => { const f = path.join(dir, 'map.json'); fs.writeFileSync(f, JSON.stringify(m)); return f; };
const report = r => JSON.parse(r.stdout);
// a citation's hash, as cite writes it: each line without its trailing spaces and tabs, joined by line ends
const hashOf = lines => crypto.createHash('sha256').update(lines.map(l => l.replace(/[ \t]+$/, '')).join('\n')).digest('hex');

test('cite prints a citation (path, lines, anchor, hash) that evidence then finds holding, card and line alike', () => {
  const { top, dir } = repo();
  try {
    const r = run(['cite', 'src/api.js:2-4', '--anchor', 'function handle'], { cwd: dir });
    assert.equal(r.status, 0, r.stderr);
    const c = JSON.parse(r.stdout);
    assert.deepEqual(Object.keys(c), ['path', 'lines', 'anchor', 'hash']);
    assert.equal(c.path, 'src/api.js'); assert.equal(c.lines, '2-4'); assert.match(c.hash, /^sha256:[0-9a-f]{16}$/);
    const one = JSON.parse(run(['cite', 'src/api.js:6', '--digits', '8'], { cwd: dir }).stdout);
    assert.equal(one.lines, 6); assert.match(one.hash, /^sha256:[0-9a-f]{8}$/);
    const f = write(dir, model([c, 'src/api.js:3', 'src/api.js'], one));
    const e = run(['evidence', f, '--strict']);
    assert.equal(e.status, 0, e.stderr);
    const got = report(e);
    assert.deepEqual([got.checked, got.ok, got.failed], [4, 4, 0]);
    assert.deepEqual(got.citations.map(x => [x.where, x.of, x.status]), [['nodes[0].source[0]', 'api', 'ok'], ['nodes[0].source[1]', 'api', 'ok'], ['nodes[0].source[2]', 'api', 'ok'], ['edges[0].source', 'q', 'ok']]);
    assert.equal(run(['cite', 'src/api.js:2-4', '--anchor', 'not there'], { cwd: dir }).status, 1);
    assert.equal(run(['cite', 'src/api.js:7-9'], { cwd: dir }).status, 1);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('evidence names each stale, moved, out-of-range or missing citation, says where the cited lines went, and fails only with --strict', () => {
  const { top, dir } = repo();
  try {
    const c = JSON.parse(run(['cite', 'src/api.js:2-4', '--anchor', 'function handle'], { cwd: dir }).stdout);
    const f = write(dir, model([c, { path: 'src/api.js', lines: 2, anchor: 'function handle' }, 'src/api.js:40', 'src/gone.js', { path: 'src/api.js', lines: '1-2', anchor: 'nowhere' }]));
    fs.writeFileSync(path.join(dir, 'src', 'api.js'), '// a new first line\n' + API); // the cited lines move down by one
    const loose = run(['evidence', f]);
    assert.equal(loose.status, 0, 'without --strict a failed citation is reported, not fatal');
    const r = run(['evidence', f, '--strict']);
    assert.equal(r.status, 1);
    const by = Object.fromEntries(report(r).citations.map(x => [x.where, x]));
    assert.equal(by['nodes[0].source[0]'].status, 'stale');
    assert.match(by['nodes[0].source[0]'].message, /changed since they were hashed; the same lines are now at 3-5/);
    assert.deepEqual(by['nodes[0].source[0]'].suggest, { lines: '3-5' });
    assert.equal(by['nodes[0].source[1]'].status, 'stale');
    assert.match(by['nodes[0].source[1]'].message, /anchor 'function handle' is not in line 2; it is at line 3/);
    assert.equal(by['nodes[0].source[2]'].status, 'out-of-range');
    assert.equal(by['nodes[0].source[3]'].status, 'missing');
    assert.match(by['nodes[0].source[4]'].message, /nowhere in the file/);
    assert.match(r.stderr, /map\.json: nodes\[0\]\.source\[0\] \(api\): src\/api\.js:2-4 - stale: .*\(cite lines 3-5 instead\)/);
    const out = path.join(top, 'report.json'), gh = run(['evidence', f, '--strict', '--out', out], { env: { GITHUB_ACTIONS: 'true' } });
    assert.match(gh.stdout, /^::error file=.*map\.json,title=umlimator evidence::nodes\[0\]\.source\[0\] \(api\)/m, 'a pull request shows each failure as an annotation');
    assert.equal(JSON.parse(fs.readFileSync(out, 'utf8')).failed, 5, 'the report went to --out');
    const loud = run(['evidence', f], { env: { GITHUB_ACTIONS: 'true' } });
    assert.equal(report(loud).failed, 5, 'without --out the annotations go to stderr and stdout stays the JSON report');
    assert.match(loud.stderr, /^::warning file=/m);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('evidence never reads outside the root: .., absolute paths, backslashes, .git, a symbolic link out and a sourcesBase that climbs are refused', () => {
  const { top, dir } = repo();
  try {
    let linked = true;
    try { fs.symlinkSync(path.join(top, 'secret.txt'), path.join(dir, 'src', 'leak.txt')); } catch { linked = false; } // no symlinks without rights on Windows
    const items = [{ path: '../secret.txt', anchor: 'outside' }, { path: top.replaceAll('\\', '/') + '/secret.txt' }, { path: 'src\\api.js' }, { path: '.git/config' },
      { path: 'src/../../secret.txt' }, ...(linked ? [{ path: 'src/leak.txt', anchor: 'outside' }] : []), '../secret.txt:1', 'https://example.org/a.js', '~/notes.txt'];
    const r = run(['evidence', write(dir, model(items)), '--strict']);
    assert.equal(r.status, 1);
    const st = report(r).citations.map(x => x.status);
    assert.deepEqual(st, ['outside', 'outside', 'invalid', 'invalid', 'outside', ...(linked ? ['outside'] : []), 'outside', 'skipped', 'skipped']);
    assert.ok(!r.stdout.includes('outside the repository\n') && !/nowhere|is at line/.test(r.stdout), 'no refused file was read for its anchor');
    const based = run(['evidence', write(dir, model(['api.js'], null, { sourcesBase: '../repo/src' })), '--strict']);
    assert.equal(report(based).citations[0].status, 'outside');
    const ok = run(['evidence', write(dir, model([{ path: 'api.js', lines: 2, anchor: 'handle' }], null, { sourcesBase: 'src/' })), '--strict']);
    assert.equal(ok.status, 0, 'a sourcesBase inside the repository prefixes every path');
    assert.equal(run(['cite', '../secret.txt'], { cwd: dir }).status, 1);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('evidence refuses .git in any folder, in any case and through a link, and nothing a model holds starts a line of the log or a link in the comment', () => {
  const { top, dir } = repo();
  try {
    fs.mkdirSync(path.join(dir, 'sub', '.git'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'sub', '.git', 'config'), 'token = hidden\n');
    let linked = true;
    try { fs.symlinkSync(path.join(dir, '.git'), path.join(dir, 'src', 'meta')); } catch { linked = false; } // no symlinks without rights on Windows
    const items = [{ path: 'sub/.git/config', anchor: 'token' }, { path: '.GIT/config', anchor: 'core' }, { path: 'sub/.Git/config' }, ...(linked ? [{ path: 'src/meta/config', anchor: 'core' }] : [])];
    const r = run(['evidence', write(dir, model(items)), '--strict']);
    assert.equal(r.status, 1);
    assert.deepEqual(report(r).citations.map(x => x.status), ['invalid', 'invalid', 'invalid', ...(linked ? ['invalid'] : [])]);
    assert.ok(!/nowhere|is at line|is there|lines hold/.test(r.stdout), 'nothing under .git was read');
    assert.equal(report(run(['evidence', write(dir, model(['.gitignore', 'src/.gitkeep']))])).citations.filter(x => x.status === 'invalid').length, 0, 'a name that only starts with .git is a file like any other');

    // a model is untrusted: an id, a path and an anchor with line ends, a workflow command, a link, a mention and HTML
    // each holds a backquote ahead of its link and its mention: kept, it would end the code span the comment writes it in
    const hostile = { nodes: [{ id: 'a` @x [l](https://example.org/l) `b\n::error::owned', label: 'A', source: ['g` @t [t](https://example.org/t) `.js\r\n::stop-commands::x', { path: 'src/api.js', lines: 2, anchor: 'n` [x](https://example.org/y) @someone <b> ![p](https://example.org/p.png) `' }] }], edges: [], views: [{ id: 'v', nodeIds: [] }] };
    const md = path.join(top, 'evidence.md');
    const e = run(['evidence', write(dir, hostile), '--out', path.join(top, 'evidence.json'), '--markdown', md], { env: { GITHUB_ACTIONS: 'true' } });
    assert.equal(e.status, 0, e.stderr);
    const lines = t => t.split(/\r\n|\n|\r/).filter(Boolean);
    assert.equal(lines(e.stdout).length, 2, e.stdout);
    assert.ok(lines(e.stdout).every(l => /^::warning file=[^,]*map\.json,title=umlimator evidence::/.test(l)), 'stdout holds the two annotations and no other line');
    assert.ok(lines(e.stderr).every(l => l.startsWith('evidence: ')), 'no line of stderr is a model\'s own: ' + e.stderr);
    const items2 = lines(fs.readFileSync(md, 'utf8')).filter(l => l.startsWith('- '));
    assert.equal(items2.length, 2, 'one list item per failed citation, none broken in two');
    assert.equal(lines(fs.readFileSync(md, 'utf8')).length, 4, 'the heading, the count and the two items');
    for (const l of items2) assert.ok(!/[\[\]@<!]|https?:/.test(l.replace(/`[^`]*`/g, '')), 'everything a model wrote is inside a code span: ' + l);
    for (const l of items2) assert.equal(l.split('`').length % 2, 1, 'every code span is closed: ' + l);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('an annotation names its file whatever the file is called, and is written as UTF-8 whatever the locale: a comma, a colon or a line end in a name ends no property and no line', (t) => {
  const { top, dir } = repo();
  try {
    const m = { nodes: [{ id: '\u5361\u7247', label: 'A', source: ['gone.js'] }], edges: [], views: [{ id: 'v', nodeIds: [] }] };
    const name = 'a,b:c%d\re\nf.json';
    try { fs.writeFileSync(path.join(dir, name), JSON.stringify(m)); } catch { return t.skip('this file system takes no such name'); }
    const md = path.join(top, 'evidence.md');
    // PYTHONIOENCODING: stdout as a runner with a Latin-1 locale has it, where the card's id is no character at all
    const r = run(['evidence', name, '--out', path.join(top, 'evidence.json'), '--markdown', md], { cwd: dir, env: { GITHUB_ACTIONS: 'true', PYTHONIOENCODING: 'latin-1' } });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.stdout.split(/\r\n|\n|\r/).filter(Boolean), ['::warning file=a%2Cb%3Ac%25d%0De%0Af.json,title=umlimator evidence::nodes[0].source[0] (\u5361\u7247): gone.js - missing: no file gone.js in the repository']);
    assert.match(fs.readFileSync(md, 'utf8'), /\u5361\u7247/, 'the comment\'s section is written, and before anything is said on stdout');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a citation no file system can hold is a missing file, not a traceback, and a source that is no text is said as JSON writes it', () => {
  const { top, dir } = repo();
  try {
    const r = run(['evidence', write(dir, model(['src/' + 'x'.repeat(300) + '/a.js:1', 'x'.repeat(4000), null, { lines: 3 }])), '--strict']);
    assert.equal(r.status, 1, r.stderr);
    assert.doesNotMatch(r.stderr, /Traceback|\bNone\b/);
    assert.deepEqual(report(r).citations.map(c => [c.status, c.message.replace(/x{20,}/, 'x...').replace(/\d+ more/, 'N more')]), [['missing', 'no file src/x...... in the repository'], ['missing', 'no file x...... in the repository'], // (a message names the first 57 characters of a long path, so its reason is said)
     
      ['invalid', 'not a path or a citation object'], ['invalid', 'a citation object needs a path']]);
    assert.match(r.stderr, /^evidence: .*nodes\[0\]\.source\[2\] \(api\): null - invalid: not a path or a citation object$/m);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a run reads a cited file once however many citations name it, and a run that has read as much as one run reads fails the rest unchecked', () => {
  const { top, dir } = repo();
  try {
    const f = write(dir, model(Array.from({ length: 40 }, () => ({ path: 'src/api.js', lines: '2-4', anchor: 'function handle' }))));
    const code = `import sys, json
sys.path.insert(0, sys.argv[1])
import umlimator_evidence as ev
from pathlib import Path
ev.WORK, reads, real = int(sys.argv[4]), [], ev.lines_of
def counted(data):
    reads.append(len(data))
    return real(data)
ev.lines_of = counted
r = ev.check_model(json.load(open(sys.argv[2])), Path(sys.argv[3]).resolve(), "m")
print(json.dumps({"status": [x["status"] for x in r], "reads": len(reads), "last": r[-1]["message"]}))`;
    const check = work => { const r = spawnSync(PY, ['-c', code, ROOT, f, dir, String(work)], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
    const all = check(1 << 30);
    assert.deepEqual([...new Set(all.status)], ['ok']); assert.equal(all.reads, 1, 'the file is read and split once');
    const few = check(400);
    assert.equal(few.status[0], 'ok'); assert.deepEqual([...new Set(few.status)], ['ok', 'unreadable'], 'a failure, so --strict does not pass what was not checked');
    assert.ok(few.status.indexOf('unreadable') === few.status.lastIndexOf('ok') + 1, 'once the run has read its fill, no later citation is checked');
    assert.match(few.last, /^not checked: this run has read as much cited text as one run reads/);
    // a line is work whatever it holds: a file of empty lines, cited whole with an anchor or by a range with a hash, spends
    // the run's fill too (counted by characters alone it cost nothing, however many lines were joined and hashed)
    fs.writeFileSync(path.join(dir, 'src', 'empty.txt'), '\n'.repeat(5000));
    for (const cite of [{ path: 'src/empty.txt', anchor: 'nothing here' }, { path: 'src/empty.txt', lines: '1-5000', hash: 'sha256:00000000' }]) {
      fs.writeFileSync(f, JSON.stringify(model(Array.from({ length: 40 }, () => cite))));
      const blank = check(60000);
      assert.equal(blank.status[0], 'stale'); assert.deepEqual([...new Set(blank.status)], ['stale', 'unreadable'], JSON.stringify(cite));
      assert.ok(blank.status.indexOf('unreadable') < 12, 'a citation of 5000 empty lines costs about 5000, twice with the search for its anchor: ' + blank.status.indexOf('unreadable'));
    }
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a stale citation is reported without an unbounded search for where its lines went: in a long file, and in one of a few very long lines', () => {
  const { top, dir } = repo();
  try {
    // the search hashes a window a place the lines may have moved to: counted here, as a search without its bounds gives
    // the same answers, only late (40 citations of 1500 lines in 19000: 700000 windows of 1500 lines)
    const code = `import sys, json
sys.path.insert(0, sys.argv[1])
import umlimator_evidence as ev
from pathlib import Path
real, calls = ev.digest, [0, 0]
def counted(lines):
    calls[0] += 1; calls[1] += sum(map(len, lines))
    return real(lines)
ev.digest = counted
r = ev.check_model(json.load(open(sys.argv[2])), Path(sys.argv[3]).resolve(), "m")
print(json.dumps({"status": sorted(set(x["status"] for x in r)), "n": len(r), "suggest": sum(1 for x in r if x.get("suggest")), "calls": calls[0], "chars": calls[1]}))`;
    const check = f => { const r = spawnSync(PY, ['-c', code, ROOT, f, dir], { encoding: 'utf8', timeout: 120000 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
    fs.writeFileSync(path.join(dir, 'src', 'long.txt'), Array.from({ length: 19000 }, (_, i) => `line ${i}`).join('\n') + '\n');
    const long = check(write(dir, model(Array.from({ length: 40 }, () => ({ path: 'src/long.txt', lines: '1-1500', hash: 'sha256:00000000' })))));
    assert.deepEqual([long.status, long.n, long.suggest], [['stale'], 40, 0]);
    assert.equal(long.calls, 40, 'the cited lines are hashed once a citation, and no window is');
    // few lines, each long: under every bound that counts lines (500 windows of 500 lines), and 1.7 GB of text to hash
    fs.writeFileSync(path.join(dir, 'src', 'wide.txt'), Array.from({ length: 1000 }, (_, i) => String(i).padEnd(7000, 'y')).join('\n') + '\n');
    const wide = check(write(dir, model(Array.from({ length: 12 }, () => ({ path: 'src/wide.txt', lines: '1-500', hash: 'sha256:00000000' })))));
    assert.deepEqual([wide.status, wide.n, wide.suggest], [['stale'], 12, 0]);
    assert.equal(wide.calls, 12, 'a search that would hash more than the run has work for is not made');
    // and one the run has work for, over what one search may hash: 961 runs of 40 lines, 38440 lines and 269 MB of text
    const one = check(write(dir, model([{ path: 'src/wide.txt', lines: '1-40', hash: 'sha256:00000000' }])));
    assert.deepEqual([one.status, one.n, one.suggest], [['stale'], 1, 0]);
    assert.equal(one.calls, 1, 'a search that would hash over 32 MiB is not made');
    // a search that is made is work of the run: text that moved is found, and what was hashed for it is counted
    fs.writeFileSync(path.join(dir, 'src', 'api.js'), '// first\n' + API);
    const moved = check(write(dir, model([{ path: 'src/api.js', lines: '2-4', hash: 'sha256:' + hashOf(API.split('\n').slice(1, 4)) }])));
    assert.deepEqual([moved.status, moved.suggest], [['stale'], 1]);
    assert.ok(moved.calls > 1 && moved.calls <= 6, 'one window a place the lines may stand: ' + moved.calls);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('the search for moved lines is work of the run: once a run has little left, no search is made, and each citation is still said stale', () => {
  const { top, dir } = repo();
  try {
    // 200 lines of 20000 characters, 2 cited: 199 windows of 40000 characters, 8 MB a search, under the bound of one search
    fs.writeFileSync(path.join(dir, 'src', 'wide.txt'), Array.from({ length: 200 }, (_, i) => String(i).padEnd(20000, 'y')).join('\n') + '\n');
    const code = `import sys, json
sys.path.insert(0, sys.argv[1])
import umlimator_evidence as ev
from pathlib import Path
ev.WORK, real, calls = int(sys.argv[4]), ev.digest, [0]
def counted(lines):
    calls[0] += 1
    return real(lines)
ev.digest = counted
r = ev.check_model(json.load(open(sys.argv[2])), Path(sys.argv[3]).resolve(), "m")
print(json.dumps({"status": sorted(set(x["status"] for x in r)), "calls": calls[0]}))`;
    const f = write(dir, model(Array.from({ length: 30 }, () => ({ path: 'src/wide.txt', lines: '1-2', hash: 'sha256:00000000' }))));
    const check = work => { const r = spawnSync(PY, ['-c', code, ROOT, f, dir, String(work)], { encoding: 'utf8', timeout: 120000 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
    // with work to spare every citation is searched for: its own lines hashed, and 199 windows
    assert.deepEqual(check(1 << 30), { status: ['stale'], calls: 30 * 200 });
    // 40 MiB of work: the file's 4 MB, then 8 MB a search, so four searches and no more
    assert.deepEqual(check(40 << 20), { status: ['stale'], calls: 30 + 4 * 199 });
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('the Python and JavaScript readers of a source item agree on path and lines', () => {
  // a text with a line break in it is one path as written to both (two files in one text, or a line end after the lines)
  const items = ['src/a.js', 'src/a.js:12', 'src/a.js:12-20', 'src/a.js:20-12', 'C:/x', 'a:b:3', { path: 'b.py', lines: 7 }, { path: 'b.py', lines: '3-9', anchor: 'x', hash: 'sha256:0123abcd' }, { path: 'b.py', lines: 'x' },
    'src/a.js\nsrc/b.js', 'src/a.js\r\nsrc/b.js:4', 'src/a.js:3\n', 'a\u2028b', { path: 'b.py', lines: '7\n' }, { path: 'b.py', lines: 7, hash: 'sha256:0123abcd\n' }];
  const js = items.map(s => { const c = citeOf(s); return [c.path, c.start, c.end, c.text, c.hash ?? null]; });
  const r = spawnSync(PY, ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(ROOT)})\nimport umlimator_evidence as e\nprint(json.dumps([[c["path"], c["start"], c["end"], c["text"], c["hash"]] for c in map(e.parse, json.loads(sys.argv[1]))]))`, JSON.stringify(items)], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), js);
  assert.deepEqual(citesOf({ source: [42, null, '', { lines: 3 }, 'x.js'] }).map(c => c.text), ['x.js'], 'what names no path is no citation');
});

test('validate() says what is wrong with a citation; describe() and the PDF tables list the cited sources of cards and lines', () => {
  const m = model([{ path: 'src/api.js', lines: '2-4', hash: 'sha256:0123abcd' }, 'src/api.js:6'], { path: 'src/db.js', lines: 9 });
  assert.deepEqual(validate(m).filter(p => /source/.test(p.path)), []);
  const bad = model([{ path: '../x.js', lines: '9-3', hash: 'md5:1' }, { lines: 2 }, 7], { path: 'src/a.js', anchor: 5 });
  const said = validate(bad).filter(p => /source/.test(p.path)).map(p => [p.path, p.code]);
  assert.deepEqual(said, [['nodes[0].source', 'wrong-value-type'], ['nodes[0].source[0].path', 'source-citation'], ['nodes[0].source[0].lines', 'source-citation'], ['nodes[0].source[0].hash', 'source-citation'],
    ['nodes[0].source[1].path', 'source-citation'], ['edges[0].source.anchor', 'source-citation']]);
  assert.match(describe(m, 'v'), /\nSources: API at src\/api\.js:2-4, src\/api\.js:6; API to DB at src\/db\.js:9\.$/);
  assert.doesNotMatch(describe(model(undefined), 'v'), /Sources:/, 'a view with no citation says nothing of sources');
  const ctx = mapContext(m), tables = tablesOf(ctx, ctx.V.v, ctx.buildGeo('v')), src = tables.find(t => t.cls === 'sources');
  assert.equal(src.rows.length, 2);
  assert.match(src.rows[0], /<b>API<\/b>.*<p>src\/api\.js:2-4<\/p><p>src\/api\.js:6<\/p>/);
  assert.match(src.rows[1], /API → DB.*<p>src\/db\.js:9<\/p>/);
  // what the schema refuses in a citation object, validate() says: a key that is none of the four, and an empty anchor
  const odd = model([{ path: 'src/a.js', line: 12 }, { path: 'src/a.js', anchor: '' }, { path: 'src/a.js', lines: 3, Line: 4, note: 'x' }]);
  assert.deepEqual(validate(odd).filter(p => /source/.test(p.path)).map(p => [p.path, p.code, p.message]), [
    ['nodes[0].source[0].line', 'source-citation', 'citation field "line" is not read: a citation holds path, lines, anchor and hash (did you mean "lines"?)'],
    ['nodes[0].source[1].anchor', 'source-citation', 'citation anchor is empty: ignored (leave it out, or write text the cited lines hold)'],
    ['nodes[0].source[2].Line', 'source-citation', 'citation field "Line" is not read: a citation holds path, lines, anchor and hash'],
    ['nodes[0].source[2].note', 'source-citation', 'citation field "note" is not read: a citation holds path, lines, anchor and hash']]);
  // a short key is no near miss of a field, and a citation of many unread keys is said eight times
  assert.deepEqual(validate(model([{ path: 'src/a.js', '': 1, li: 2 }])).filter(p => /source/.test(p.path)).map(p => p.message), [
    'citation field "" is not read: a citation holds path, lines, anchor and hash', 'citation field "li" is not read: a citation holds path, lines, anchor and hash']);
  assert.equal(validate(model([{ path: 'src/a.js', ...Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['k' + i, i])) }])).filter(p => /source/.test(p.path)).length, 8);
  // two files written in one text, a line each: said by validate(), and one row of the tables, which threw on it
  const two = model('src/a.js\nsrc/b.js', [{ path: 'src/a.js\r\nb.js', lines: 2 }]);
  assert.deepEqual(validate(two).filter(p => /source/.test(p.path)).map(p => [p.path, p.code, p.message]), [['nodes[0].source', 'source-citation', 'citation path "src/a.js\\nsrc/b.js" holds a line break: a path is one line, and each file an item of the list'],
    ['edges[0].source[0].path', 'source-citation', 'citation path "src/a.js\\r\\nb.js" holds a line break: a path is one line, and each file an item of the list']]);
  const c2 = mapContext(two), t2 = tablesOf(c2, c2.V.v, c2.buildGeo('v')).find(t => t.cls === 'sources');
  assert.equal(t2.rows.length, 2);
  assert.equal(citesOf(c2.nodeIn('api', 'v')).length, 1);
});

test('render --source-link puts the web address of the files in the page (meta.sourceLink), recorded so Export gives the model back as written; no other scheme is taken', () => {
  const dir = tmp('um-source-link-');
  try {
    const f = path.join(dir, 'm.json'), page = path.join(dir, 'p.html');
    fs.writeFileSync(f, JSON.stringify(model([{ path: 'src/api.js', lines: 2 }])));
    const r = run(['render', f, '--out', page, '--no-check', '--no-stamp', '--source-link', 'https://forge.example/o/r/blob/0a1b2c/'], { cwd: dir });
    assert.equal(r.status, 0, r.stderr);
    const got = spawnSync(PY, ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(ROOT)})\nimport umlimator as u\nd = u.page_data(sys.argv[1])[0]\nprint(json.dumps([d["meta"].get("sourceLink"), d["meta"]["umlimator:written"]["added"]]))`, page], { encoding: 'utf8' });
    const [link, added] = JSON.parse(got.stdout);
    assert.equal(link, 'https://forge.example/o/r/blob/0a1b2c/');
    assert.ok(added.some(p => JSON.stringify(p) === '["meta","sourceLink"]'), JSON.stringify(added));
    const no = run(['render', f, '--out', page, '--no-check', '--source-link', 'javascript:alert(1)'], { cwd: dir });
    assert.equal(no.status, 1); assert.match(no.stderr, /--source-link .* is not a web address/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the schema takes a citation object on a card, an override and a line, and keeps text sources as they were', () => {
  const s = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib/umlimator.schema.json'), 'utf8'));
  for (const d of ['node', 'nodeOverride', 'edge']) assert.equal(s.$defs[d].properties.source.$ref, '#/$defs/source', d);
  assert.deepEqual(s.$defs.citation.required, ['path']);
  assert.deepEqual(Object.keys(s.$defs.citation.properties), ['path', 'lines', 'anchor', 'hash']);
  assert.equal(s.$defs.source.anyOf[0].type, 'string');
});

test('umlimator.py copied on its own still runs: evidence and cite say they need umlimator_evidence.py beside it', () => {
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'um-bare-'));
  try {
    fs.copyFileSync(CLI, path.join(bare, 'umlimator.py'));
    const help = spawnSync(PY, [path.join(bare, 'umlimator.py'), '--help'], { encoding: 'utf8' });
    assert.equal(help.status, 0, help.stderr);
    // a flag before the first file name too, as the docs and the Action write it: that ended in "unrecognized arguments"
    for (const cmd of ['evidence', 'cite']) for (const rest of [['map.json', '--strict'], ['--strict', 'map.json'], ['--models', '*.json'], ['--help'], []]) {
      const r = spawnSync(PY, [path.join(bare, 'umlimator.py'), cmd, ...rest], { cwd: bare, encoding: 'utf8' });
      assert.equal(r.status, 1, `${cmd} ${rest.join(' ')}: ${r.stderr}`);
      assert.match(r.stderr, new RegExp(`^${cmd}: needs umlimator_evidence\\.py next to umlimator\\.py`));
    }
  } finally {
    fs.rmSync(bare, { recursive: true, force: true });
  }
});

// ---- the root: found by looking at folders, never by asking git ----
const git = (dir, ...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); return file; };
const notRead = (r, what) => assert.ok(!/is at line|nowhere in the file|lines hold|the file is there|cites past the end/.test(r.stdout + r.stderr), `${what}: ${r.stdout}${r.stderr}`);

test('evidence finds a model\'s repository by its folders, never by asking git: files a repository ships cannot move the root out of the checkout', () => {
  const { top, dir } = repo();
  try {
    // a folder holding HEAD, config, objects and refs is a repository to git, and its core.worktree names any folder as the
    // top: all four are files a pull request can add. Asked from there, git says the top is the folder above the checkout
    const evil = path.join(dir, 'docs', 'evil');
    put(path.join(evil, 'HEAD'), 'ref: refs/heads/main\n');
    put(path.join(evil, 'config'), `[core]\n\trepositoryformatversion = 0\n\tbare = false\n\tworktree = ${top}\n`);
    put(path.join(evil, 'objects', '.keep'), ''); put(path.join(evil, 'refs', '.keep'), '');
    const m = put(path.join(evil, 'map.json'), JSON.stringify(model([{ path: 'secret.txt', anchor: 'outside' }, { path: 'secret.txt', lines: 9 }, 'src/api.js:2'])));
    git(dir, 'add', '-A');
    for (const [how, args, opts] of [['named', ['evidence', m], {}], ['named from the embedded folder', ['evidence', 'map.json'], { cwd: evil }], ['matched by --models', ['evidence', '--models', 'docs/*.json'], { cwd: dir }]]) {
      const r = run(args, opts);
      assert.equal(r.status, 0, r.stderr);
      assert.deepEqual(report(r).citations.map(c => c.status), ['missing', 'missing', 'ok'], `${how}: the root is the checkout, where secret.txt is not and src/api.js is`);
      notRead({ stdout: JSON.stringify(report(r).citations.slice(0, 2)), stderr: '' }, how);
    }
    // cite starts from the same root: it prints no hash of a file outside the checkout
    const c = run(['cite', 'secret.txt'], { cwd: evil });
    assert.equal(c.status, 1); assert.equal(c.stdout, ''); assert.match(c.stderr, /^cite: no file secret\.txt under /);
    assert.equal(JSON.parse(run(['cite', 'src/api.js:2'], { cwd: evil }).stdout).path, 'src/api.js');

    // a .git entry beside a model makes that folder the root: a smaller part of the checkout, never a folder outside it
    const sub = path.join(dir, 'sub');
    put(path.join(sub, '.git'), 'gitdir: ' + path.join(top, 'nowhere') + '\n'); put(path.join(sub, 'own.txt'), 'here\n');
    const nested = run(['evidence', put(path.join(sub, 'map.json'), JSON.stringify(model(['own.txt:1', 'src/api.js:2', { path: '../../secret.txt', anchor: 'outside' }])))]);
    assert.deepEqual(report(nested).citations.map(c => c.status), ['ok', 'missing', 'outside']);
    // --root names the root for every model, whatever the model's folder holds
    assert.deepEqual(report(run(['evidence', path.join(sub, 'map.json'), '--root', dir])).citations.map(c => c.status), ['missing', 'ok', 'outside']);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('evidence never reads a model that is a symbolic link or lies under one: named, it is refused; matched by --models, it is said and passed over', (t) => {
  const { top, dir } = repo();
  try {
    // a model outside the checkout, whose text a pull request must not be shown
    const out = put(path.join(top, 'elsewhere', 'map.json'), JSON.stringify(model(['OUTSIDE-MODEL-TEXT.js', { path: 'src/api.js', lines: 2, anchor: 'OUTSIDE-ANCHOR' }])));
    put(path.join(dir, 'docs', 'real.json'), JSON.stringify(model(['src/api.js:2', 'src/gone.js'])));
    try { fs.symlinkSync(out, path.join(dir, 'docs', 'link.json')); fs.symlinkSync(path.join(top, 'elsewhere'), path.join(dir, 'linked'), 'dir'); fs.symlinkSync(path.join(top, 'nothing.json'), path.join(dir, 'docs', 'dangling.json')); }
    catch { return t.skip('no symbolic links without rights on this system'); }
    git(dir, 'add', '-A');
    const silent = r => assert.ok(!/OUTSIDE-/.test(r.stdout + r.stderr), 'the linked model was read: ' + r.stdout + r.stderr);
    for (const extra of [[], ['--root', dir], ['--strict']]) {
      const named = run(['evidence', path.join(dir, 'docs', 'link.json'), ...extra]);
      assert.equal(named.status, 1); assert.equal(named.stdout, ''); silent(named);
      assert.match(named.stderr, /^evidence: .*link\.json is a symbolic link: name the file it points at\n$/);
      const under = run(['evidence', path.join(dir, 'linked', 'map.json'), ...extra]);
      assert.equal(under.status, 1); assert.equal(under.stdout, ''); silent(under);
      assert.match(under.stderr, /^evidence: .*map\.json lies under a symbolic link \(.*linked\): name it by its real path/);
    }
    // --models: the links are said and passed over, the real model is checked, and only its failure decides --strict
    for (const [extra, status] of [[[], 0], [['--root', dir], 0], [['--strict'], 1]]) {
      const r = run(['evidence', '--models', '*.json', ...extra], { cwd: dir });
      assert.equal(r.status, status, r.stderr); silent(r);
      assert.deepEqual(report(r).citations.map(c => [c.model, c.status]), [['docs/real.json', 'ok'], ['docs/real.json', 'missing']]);
      assert.match(r.stderr, /^evidence: docs\/link\.json is a symbolic link: not read \(a link is never followed to a model\)$/m);
      assert.match(r.stderr, /^evidence: docs\/dangling\.json is a symbolic link: not read/m);
      assert.ok(!/^::/m.test(r.stdout + r.stderr), 'no annotation outside GitHub Actions');
    }
    // a model named and matched is checked once, however its name is written
    assert.equal(report(run(['evidence', './docs/real.json', '--models', '*.json'], { cwd: dir })).checked, 2);
    assert.equal(report(run(['evidence', path.join(dir, 'docs', 'real.json'), 'docs/real.json', '--models', '*.json'], { cwd: dir })).checked, 2, 'its whole path, and named twice');
    // on GitHub Actions the pull request is told too, by a warning on the file (never an error: it may be no model at all)
    for (const strict of [[], ['--strict']]) {
      const gh = run(['evidence', '--models', '*.json', '--out', path.join(top, 'gh.json'), ...strict], { cwd: dir, env: { GITHUB_ACTIONS: 'true' } });
      silent(gh);
      assert.match(gh.stdout, /^::warning file=docs\/link\.json,title=umlimator evidence::model \(file\): docs\/link\.json - skipped: a symbolic link: not read, so no citation of it is checked/m);
      assert.match(gh.stdout, /^::warning file=docs\/dangling\.json,title=umlimator evidence::/m);
      assert.equal((gh.stdout.match(/^::error /gm) || []).length, strict.length ? 1 : 0, 'the real model\'s one failure is the only error');
    }
    // a link of your own above the checkout is no part of it: the model is read by the path you name
    fs.symlinkSync(dir, path.join(top, 'mine'), 'dir');
    assert.equal(report(run(['evidence', path.join(top, 'mine', 'docs', 'real.json'), '--root', path.join(top, 'mine')])).checked, 2);
    // with no --root, a path through a link to the folder that holds .git is refused: a repository can ship such a link
    // too (vendor -> a checkout elsewhere on the machine), and its target would become the root
    const through = run(['evidence', path.join(top, 'mine', 'docs', 'real.json')]);
    assert.equal(through.status, 1); assert.equal(through.stdout, '');
    assert.match(through.stderr, /^evidence: .*real\.json lies under a symbolic link \(.*mine\): name it by its real path, or give --root\n$/);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('evidence never takes the home folder for a root: a model in a folder of it reads that folder, and a model in the home folder itself has nothing checked', () => {
  const top = tmp('um-evidence-home-'), home = path.join(top, 'home');
  try {
    // dotfiles kept in git: the home folder holds a .git, and git says it is the top of everything under it
    put(path.join(home, '.ssh', 'id_test'), 'PRIVATE KEY MATERIAL\n'); put(path.join(home, '.netrc'), 'password hunter2\n'); put(path.join(home, 'todo.txt'), 'buy milk\n');
    put(path.join(home, 'notes', 'own.txt'), 'mine\n');
    spawnSync('git', ['init', '-q'], { cwd: home });
    const env = { HOME: home, USERPROFILE: home };
    const probes = [{ path: '.ssh/id_test', anchor: 'PRIVATE' }, { path: '.netrc', anchor: 'hunter2' }, { path: '.ssh/id_test', lines: 7 }];
    const inNotes = run(['evidence', put(path.join(home, 'notes', 'map.json'), JSON.stringify(model(['own.txt:1', ...probes])))], { env });
    assert.deepEqual(report(inNotes).citations.map(c => c.status), ['ok', 'missing', 'missing', 'missing'], 'the root is the model\'s folder: the home folder above it is no checkout of the model\'s');
    const inHome = run(['evidence', put(path.join(home, 'map.json'), JSON.stringify(model(['todo.txt:1', 'notes/own.txt', ...probes]))), '--strict'], { env });
    assert.equal(inHome.status, 0, inHome.stderr);
    const got = report(inHome).citations;
    assert.deepEqual(got.map(c => c.status), ['skipped', 'skipped', 'skipped', 'skipped', 'skipped']);
    assert.match(got[1].message, /^not checked: the model is kept in the home folder or above it, which is never read as a repository/);
    assert.match(inHome.stderr, /^evidence: .*map\.json is kept in the home folder or above it, which is never read as a repository: its citations are not checked \(give --root\)$/m);
    assert.equal(report(run(['evidence', write(home, model(['../outside.txt', 'todo.txt']))], { env })).citations[0].status, 'outside', 'a path that climbs out is still refused');
    // the note is for a model: a tracked JSON file of the home folder that is none is passed over unsaid
    put(path.join(home, 'settings.json'), '{"theme": "dark"}'); git(home, 'add', 'map.json', 'settings.json');
    const all = run(['evidence', '--models', '*.json'], { cwd: home, env });
    assert.equal(all.status, 0, all.stderr); assert.match(all.stderr, /^evidence: map\.json is kept in the home folder/m); assert.doesNotMatch(all.stderr, /settings\.json/);
    for (const r of [inNotes, inHome]) notRead({ stdout: JSON.stringify(report(r).citations.filter(c => c.source !== 'own.txt:1' && c.source !== 'todo.txt:1')), stderr: r.stderr.replace(/^evidence: \d+ citations.*$/m, '') }, 'a file of the home folder');
    // --root names the home folder when you mean it
    fs.writeFileSync(path.join(home, 'map.json'), JSON.stringify(model(['todo.txt:1', 'notes/own.txt'])));
    assert.deepEqual(report(run(['evidence', path.join(home, 'map.json'), '--root', home, '--strict'], { env })).citations.map(c => c.status), ['ok', 'ok']);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

// ---- the files evidence reads and writes ----
test('evidence --models with no pathspec reads the tracked .json files, as diff --models does: a model under another name is not read', () => {
  // the Action gives both commands one models input, and an empty one reached evidence as every tracked file
  const { top, dir } = repo();
  try {
    put(path.join(dir, 'docs', 'kept.json'), JSON.stringify(model(['src/api.js:2'])));
    put(path.join(dir, 'docs', 'kept.txt'), JSON.stringify(model(['src/gone.js'])));
    git(dir, 'add', '-A');
    const bare = run(['evidence', '--models', '--strict'], { cwd: dir });
    assert.equal(bare.status, 0, bare.stderr);
    assert.deepEqual([report(bare).checked, report(bare).failed, [...new Set(report(bare).citations.map(c => c.model))]], [1, 0, ['docs/kept.json']]);
    const all = run(['evidence', '--models', '*', '--strict'], { cwd: dir });
    assert.deepEqual([all.status, report(all).failed], [1, 1], 'named by a pathspec, the other is read');
    assert.match(run(['evidence', '--help']).stdout.replace(/\s+/g, ' '), /with no pathspec, \*\.json/); // (the help is wrapped at the terminal's width)
    assert.match(run(['evidence', '--help'], { env: { ...process.env, COLUMNS: '40' } }).stdout.replace(/\s+/g, ' '), /with no pathspec, \*\.json/);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('evidence --models passes over a tracked name that is no file in the working tree (a sparse checkout, a deleted file); a named model that is not there still ends the run', () => {
  const { top, dir } = repo();
  try {
    put(path.join(dir, 'docs', 'kept.json'), JSON.stringify(model(['src/api.js:2', 'src/gone.js'])));
    put(path.join(dir, 'docs', 'away.json'), JSON.stringify(model(['src/api.js:2'])));
    put(path.join(dir, 'docs', 'folder.json', 'x.txt'), 'a folder named like a model\n');
    git(dir, 'add', '-A');
    fs.rmSync(path.join(dir, 'docs', 'away.json')); // tracked, and not in the working tree
    for (const [extra, status] of [[[], 0], [['--strict'], 1]]) {
      const r = run(['evidence', '--models', '*.json', ...extra], { cwd: dir });
      assert.equal(r.status, status, r.stderr);
      assert.deepEqual(report(r).citations.map(c => [c.model, c.status]), [['docs/kept.json', 'ok'], ['docs/kept.json', 'missing']]);
      assert.doesNotMatch(r.stderr, /no model at|Traceback/);
    }
    const named = run(['evidence', path.join(dir, 'docs', 'away.json')]);
    assert.equal(named.status, 1); assert.match(named.stderr, /^evidence: no model at .*away\.json\n$/);
    // named and matched at once: it is a named model, and is checked once
    const both = run(['evidence', 'docs/kept.json', '--models', '*.json'], { cwd: dir });
    assert.equal(report(both).checked, 2);
    assert.equal(run(['evidence', 'docs/away.json', '--models', '*.json'], { cwd: dir }).status, 1, 'a named model that is gone ends the run, matched or not');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('evidence reads a model file as every other command does: with a BOM, in UTF-16, and one object with a nodes list and a views list', () => {
  const { top, dir } = repo();
  try {
    const m = JSON.stringify(model(['src/api.js:2', 'src/gone.js']));
    fs.writeFileSync(path.join(dir, 'bom.json'), Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from(m, 'utf8')]));
    fs.writeFileSync(path.join(dir, 'utf16.json'), Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(m, 'utf16le')]));
    // an object with a nodes list and no views is no map model to diff --base, and is none here: a lock file, say
    fs.writeFileSync(path.join(dir, 'lock.json'), JSON.stringify({ nodes: [{ id: 'x', source: 'src/gone.js' }] }));
    fs.writeFileSync(path.join(dir, 'list.json'), '[1, 2]'); fs.writeFileSync(path.join(dir, 'broken.json'), '{"nodes": [');
    git(dir, 'add', '-A');
    for (const f of ['bom.json', 'utf16.json']) {
      const named = run(['evidence', path.join(dir, f), '--strict']);
      assert.equal(named.status, 1, `${f}: ${named.stderr}`);
      assert.deepEqual(report(named).citations.map(c => c.status), ['ok', 'missing'], f);
    }
    const all = run(['evidence', '--models', '*.json', '--strict'], { cwd: dir });
    assert.equal(all.status, 1, 'the stale citation of a model saved with a BOM fails --strict: ' + all.stderr);
    assert.deepEqual(report(all).citations.map(c => [c.model, c.status]), [['bom.json', 'ok'], ['bom.json', 'missing'], ['utf16.json', 'ok'], ['utf16.json', 'missing']]);
    for (const [f, why] of [['lock.json', /is not a map model \(an object with a nodes list and a views list\)/], ['list.json', /is not a map model/], ['broken.json', /is not a JSON model: /]]) {
      const named = run(['evidence', path.join(dir, f)]);
      assert.equal(named.status, 1, f); assert.equal(named.stdout, ''); assert.match(named.stderr, why); assert.doesNotMatch(named.stderr, /Traceback/);
    }
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('evidence --models says when it read no model, and names a map that is no longer JSON: a gate that checked nothing does not say that nothing is cited', () => {
  const { top, dir } = repo();
  const go = (specs, env = {}, ...more) => run(['evidence', '--models', ...specs, '--strict', '--out', path.join(top, 'out.json'), ...more], { cwd: dir, env });
  const gh = { GITHUB_ACTIONS: 'true' }, warnings = r => r.stdout.split('\n').filter(l => l.startsWith('::'));
  const none = s => `evidence: --models read no map model (${s}): nothing is checked by it\n`;
  try {
    fs.mkdirSync(path.join(dir, 'docs')); const f = path.join(dir, 'docs', 'map.json'), whole = JSON.stringify(model(['src/gone.js']), null, 1);
    fs.writeFileSync(f, whole); git(dir, 'add', '-A');
    assert.equal(go(['docs/*.json']).status, 1, 'the citation does not hold');
    // the maps are elsewhere, or the pathspec has a slip
    const slip = go(['doc/*.json'], gh);
    assert.equal(slip.status, 1, 'strict: a gate that read nothing fails'); assert.equal(slip.stderr, none('doc/*.json'));
    assert.deepEqual(warnings(slip), ['::error title=umlimator evidence::--models read no map model (doc/*.json): nothing is checked by it']);
    assert.deepEqual(warnings(go(['a%0Ab', '##[error]x'], gh)), ['::error title=umlimator evidence::--models read no map model (a%250Ab # #[error]x): nothing is checked by it']);
    // without --strict it is a warning and the run passes; with it the comment's section says why the job failed
    const lax = run(['evidence', '--models', 'doc/*.json', '--out', path.join(top, 'out.json')], { cwd: dir, env: gh });
    assert.equal(lax.status, 0); assert.deepEqual(warnings(lax), ['::warning title=umlimator evidence::--models read no map model (doc/*.json): nothing is checked by it']);
    const md = path.join(top, 'out.md'), section = (...args) => { const r = run(['evidence', ...args, '--out', path.join(top, 'out.json'), '--markdown', md], { cwd: dir }); return [r.status, fs.readFileSync(md, 'utf8')]; };
    assert.deepEqual(section('--models', 'doc/*.json'), [0, '']);
    const [code, text] = section('--models', 'doc/*.json', '--strict'); assert.equal(code, 1); assert.match(text, /^\n### Code evidence\n\nThe check failed: .* read no map model/); assert.doesNotMatch(text, /doc\//);
    const [, two] = section('docs/map.json', '--models', 'doc/*.json', '--strict'); assert.equal(two.split('### Code evidence').length, 2, 'one heading over the failures and the reason'); assert.match(two, /gone\.js[^]*read no map model/);
    // a named model is checked, and the pathspec that matched none is said beside it
    const both = run(['evidence', 'docs/map.json', '--models', 'doc/*.json'], { cwd: dir });
    assert.equal(report(both).checked, 1); assert.ok(both.stderr.includes(none('doc/*.json')), both.stderr);
    const same = run(['evidence', 'docs/map.json', '--models', 'docs/*.json'], { cwd: dir }); assert.doesNotMatch(same.stderr, /read no map model/);
    // a map that broke: a brace gone, a merge's marks, in UTF-16 too
    for (const text of [whole.slice(0, -1), whole.replace('"nodes"', '<<<<<<< ours\n "nodes"'), Buffer.from('\ufeff' + whole.slice(0, -1), 'utf16le')]) {
      fs.writeFileSync(f, text); const r = go(['docs/*.json'], gh);
      assert.equal(r.status, 1); assert.match(r.stderr, /^evidence: docs\/map\.json is not a JSON model: .*: not read$/m); assert.ok(r.stderr.endsWith(none('docs/*.json'))); assert.doesNotMatch(r.stderr, /cites a source/);
      assert.equal(warnings(r).length, 2); assert.match(warnings(r)[1], /^::error .*read no map model/); assert.match(warnings(r)[0], /^::warning file=docs\/map\.json,title=umlimator evidence::model \(file\): docs\/map\.json - skipped: is not a JSON model: .*: not read, so no citation of it is checked$/);
    }
    // a settings file with comments, a file of another kind that shows a map, and JSON that is no map are passed over unsaid; a repository with no map yet gets no warning for the default pathspec, and fails under --strict
    fs.writeFileSync(f, '{ // settings\n "strict": true }'); fs.writeFileSync(path.join(dir, 'docs', 'guide.md'), 'A map:\n\n' + whole); fs.writeFileSync(path.join(dir, 'docs', 'lock.json'), '{"nodes": []}'); git(dir, 'add', '-A');
    for (const [specs, said] of [[['docs'], 'docs'], [[], '*.json'], [['*.json'], '*.json']]) {
      const r = go(specs, gh); assert.equal(r.status, 1); assert.equal(r.stderr, none(said)); assert.equal(warnings(r).length, 1); assert.match(warnings(r)[0], /^::error /);
      const l = run(['evidence', '--models', ...specs, '--out', path.join(top, 'out.json')], { cwd: dir, env: gh }); assert.equal(l.status, 0); assert.equal(warnings(l).length, said === 'docs' ? 1 : 0);
    }
    // a model read that cites nothing is what the old line is for
    fs.writeFileSync(f, JSON.stringify(model([]))); const bare = go(['docs/*.json'], gh);
    assert.equal(bare.stderr, 'evidence: no card or line cites a source\n'); assert.deepEqual(warnings(bare), []);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('evidence says in one line what it cannot read or write: JSON nested too deep, and an --out or --markdown file in a folder that is not there', () => {
  const { top, dir } = repo();
  try {
    fs.writeFileSync(path.join(dir, 'deep.json'), '['.repeat(200000) + ']'.repeat(200000));
    const ok = write(dir, model(['src/gone.js']));
    git(dir, 'add', '-A');
    const named = run(['evidence', path.join(dir, 'deep.json')]);
    assert.equal(named.status, 1); assert.equal(named.stdout, '');
    assert.match(named.stderr, /^evidence: .*deep\.json nests too deep to read\n$/);
    const all = run(['evidence', '--models', '*.json'], { cwd: dir });
    assert.equal(all.status, 0, all.stderr); assert.doesNotMatch(all.stderr, /Traceback/);
    assert.equal(report(all).checked, 1, 'the file that is no model is passed over, and the model beside it is checked');
    for (const flag of ['--out', '--markdown']) {
      const r = run(['evidence', ok, flag, path.join(top, 'no-such-folder', 'report')]);
      assert.equal(r.status, 1, flag);
      assert.doesNotMatch(r.stderr, /Traceback/);
      assert.match(r.stderr, new RegExp(`^evidence: cannot write ${flag} .*no-such-folder.*\\(No such file or directory\\)$`, 'm'));
    }
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

// ---- what evidence says of a citation ----
test('the lines evidence suggests for a moved anchor end at the file\'s last line', () => {
  const { top, dir } = repo();
  try {
    fs.writeFileSync(path.join(dir, 'src', 'ten.txt'), Array.from({ length: 10 }, (_, i) => `line ${i + 1}${i === 8 ? ' NINE' : i === 9 ? ' TEN' : ''}`).join('\n') + '\n');
    const r = run(['evidence', write(dir, model([{ path: 'src/ten.txt', lines: '1-3', anchor: 'TEN' }, { path: 'src/ten.txt', lines: '1-3', anchor: 'NINE' }, { path: 'src/ten.txt', lines: '1-2', anchor: 'NINE' }, { path: 'src/ten.txt', lines: 4, anchor: 'TEN' }]))]);
    const got = report(r).citations;
    assert.deepEqual(got.map(c => c.suggest && c.suggest.lines), ['10', '9-10', '9-10', '10']);
    assert.match(r.stderr, /\(cite lines 10 instead\)/); assert.doesNotMatch(r.stderr, /cite lines \d+-1[1-9]/, 'no suggestion names a line the file does not have');
    // each suggestion, taken, holds
    const taken = run(['evidence', write(dir, model(got.map(c => ({ path: 'src/ten.txt', lines: c.suggest.lines, anchor: /TEN/.test(c.message) ? 'TEN' : 'NINE' })))), '--strict']);
    assert.equal(taken.status, 0, taken.stderr);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a citation object whose lines run backwards is invalid, as validate() says, and is not checked as its first line', () => {
  const { top, dir } = repo();
  try {
    const m = model([{ path: 'src/api.js', lines: '4-2' }, { path: 'src/api.js', lines: '4-2', anchor: 'nowhere' }, { path: 'src/api.js', lines: '2-2' }]);
    assert.deepEqual(validate(m).filter(p => p.code === 'source-citation').map(p => p.path), ['nodes[0].source[0].lines', 'nodes[0].source[1].lines']);
    const r = run(['evidence', write(dir, m), '--strict']);
    assert.equal(r.status, 1);
    const got = report(r).citations;
    assert.deepEqual(got.map(c => c.status), ['invalid', 'invalid', 'ok']);
    assert.match(got[0].message, /^the citation's lines cannot be read \(validate\(\) says why\)$/);
    // the text form is read the same: src/api.js:4-2 is no range to either reader, and validate() says so at the item
    const text = model(['src/api.js:4-2', 'src/api.js:2-4', 'src/api.js:2-2'], ['src/api.js:6-1']);
    assert.deepEqual(validate(text).filter(p => p.code === 'source-citation').map(p => [p.path, p.message]), [['nodes[0].source[0]', 'citation lines "4-2" end before they start: line 4 is cited'],
      ['edges[0].source[0]', 'citation lines "6-1" end before they start: line 6 is cited']]);
    const t = run(['evidence', write(dir, text), '--strict']);
    assert.equal(t.status, 1);
    assert.deepEqual(report(t).citations.map(c => [c.source, c.status]), [['src/api.js:4-2', 'invalid'], ['src/api.js:2-4', 'ok'], ['src/api.js:2-2', 'ok'], ['src/api.js:6-1', 'invalid']]);
    // lines as a serializer of floats writes a whole number: the number, to validate() and to evidence alike
    const f = path.join(dir, 'float.json');
    fs.writeFileSync(f, JSON.stringify(model([{ path: 'src/api.js', lines: 2, anchor: 'function handle' }])).replace('"lines":2', '"lines":2.0'));
    assert.match(fs.readFileSync(f, 'utf8'), /"lines":2\.0/);
    assert.deepEqual(validate(JSON.parse(fs.readFileSync(f, 'utf8'))).filter(p => p.code === 'source-citation'), []);
    assert.deepEqual(report(run(['evidence', f, '--strict'])).citations.map(c => [c.source, c.status]), [['src/api.js:2', 'ok']]);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a process that checks models many times goes on saying where moved lines went: the search budget is one check\'s, not the process\'s', () => {
  const { top, dir } = repo();
  try {
    // 1000 cited lines of a 2000-line file, moved down by one: each search may hash a million lines, and 50 million is a run's budget
    const body = Array.from({ length: 1999 }, (_, i) => `line ${i}`);
    fs.writeFileSync(path.join(dir, 'src', 'long.txt'), body.join('\n') + '\n');
    const c = JSON.parse(run(['cite', 'src/long.txt:1-1000'], { cwd: dir }).stdout);
    fs.writeFileSync(path.join(dir, 'src', 'long.txt'), ['a new first line', ...body].join('\n') + '\n');
    const code = `import sys, json; sys.path.insert(0, ${JSON.stringify(ROOT)})\nimport umlimator_evidence as e\nfrom pathlib import Path\nm = json.loads(sys.argv[2])\nprint(json.dumps([e.check_model(m, Path(sys.argv[1]))[0].get("suggest") for _ in range(70)]))`;
    const r = spawnSync(PY, ['-c', code, dir, JSON.stringify(model([c]))], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const said = JSON.parse(r.stdout);
    assert.equal(said.length, 70);
    assert.ok(said.every(s => s && s.lines === '2-1001'), `the hint was lost from call ${said.findIndex(s => !s) + 1} on`);
    // one run of the command still has one budget for all it checks: 70 such citations in one model, and the last go unsearched
    const one = report(run(['evidence', write(dir, model(Array.from({ length: 70 }, () => c)))])).citations;
    assert.ok(one.every(x => x.status === 'stale'));
    assert.ok(one[0].suggest && !one[69].suggest, 'a run stops searching after its budget, and the citation is stale either way');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

// ---- the pull request comment's section ----
test('the comment\'s section stays small whatever a model holds: each item is cut, the section is cut, and the count of the rest is said', () => {
  const { top, dir } = repo();
  try {
    const md = path.join(top, 'evidence.md'), section = () => fs.readFileSync(md, 'utf8');
    const items = t => t.split('\n').filter(l => l.startsWith('- `'));
    // a comment holds 65536 characters and the map diff's summary up to 60000 of them: the section has about 4000
    const long = 'x'.repeat(300);
    const many = model(Array.from({ length: 40 }, (_, i) => ({ path: `src/${long}/${i}.js`, lines: '1-2', anchor: `anchor ${i} ${long}` })));
    assert.equal(run(['evidence', write(dir, many), '--markdown', md]).status, 0);
    assert.ok(section().length <= 4000, `the section is ${section().length} characters`);
    assert.ok(items(section()).length >= 5, 'the first failures are listed');
    assert.ok(items(section()).every(l => l.length <= 400), 'each item is cut: ' + Math.max(...items(section()).map(l => l.length)));
    const rest = section().match(/^- and (\d+) more: the job's log lists every one$/m);
    assert.ok(rest, section().slice(-300)); assert.equal(items(section()).length + Number(rest[1]), 40, 'every failure is listed or counted');
    assert.match(items(section())[0], /`\.\.\.x+\/0\.js:1-2` - missing/, 'a path is cut at its start: its end names the file');
    // one citation with an anchor longer than a comment
    const huge = model([{ path: 'src/api.js', lines: 2, anchor: 'A'.repeat(70000) }]);
    assert.equal(run(['evidence', write(dir, huge), '--markdown', md]).status, 0);
    assert.ok(section().length < 600, `the section is ${section().length} characters`);
    assert.equal(items(section()).length, 1); assert.match(items(section())[0], /invalid: `the citation's anchor cannot be read \(validate\(\) says why\)`$/, 'an anchor over 1000 characters is not looked for');
    // and one as long as an anchor may be: looked for, and its message cut
    run(['evidence', write(dir, model([{ path: 'src/api.js', lines: 2, anchor: 'A'.repeat(1000) }])), '--markdown', md]);
    assert.ok(section().length < 600); assert.match(items(section())[0], /stale: `the anchor 'A{57}\.\.\.' is not in line 2; it is nowhere in the file`$/, 'a long anchor is cut in the message, and what follows it is whole');
    const far = report(run(['evidence', write(dir, model([{ path: 'src/api.js', lines: 1, anchor: 'export  function  handle(req)  {' + ' '.repeat(600) }]))])).citations[0];
    assert.match(far.message, /^the anchor 'export  function  handle\(req\)  \{ +\.\.\.' is not in line 1; it is at line 2$/, 'where the anchor is now is not cut off a long message');
    assert.deepEqual(far.suggest, { lines: '2' });
    // a suggestion is kept when the message is cut
    fs.writeFileSync(path.join(dir, 'src', 'api.js'), '// first\n' + API);
    const moved = model([{ path: 'src/api.js', lines: 2, anchor: 'export' + ' '.repeat(200) + 'function handle(req)' }]);
    run(['evidence', write(dir, moved), '--markdown', md]);
    assert.match(items(section())[0], /\.\.\. \(cite lines 3\)`$/);
    // short failures are listed in full, up to 30 of them
    const few = model(Array.from({ length: 12 }, (_, i) => `src/gone-${i}.js`));
    run(['evidence', write(dir, few), '--markdown', md]);
    assert.equal(items(section()).length, 12); assert.doesNotMatch(section(), /more: the job/);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('the comment\'s heading agrees with its count: one citation no longer holds, two no longer hold', () => {
  const { top, dir } = repo();
  try {
    const md = path.join(top, 'evidence.md'), heading = m => { run(['evidence', write(dir, m), '--markdown', md]); return fs.readFileSync(md, 'utf8').split('\n')[3]; };
    assert.equal(heading(model(['src/gone.js', 'src/api.js'])), '1 of 2 citations no longer holds against this commit:');
    assert.equal(heading(model(['src/gone.js'])), '1 of 1 citation no longer holds against this commit:');
    assert.equal(heading(model(['src/gone.js', 'src/gone-too.js', 'src/api.js'])), '2 of 3 citations no longer hold against this commit:');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a folder a repository ships that git would take for a repository (HEAD, config, objects, refs) is none to any command: its config runs nothing and its core.worktree opens no other folder', (t) => {
  if (process.platform === 'win32') return t.skip('the planted program is a shell script');
  const top = tmp('um-evidence-bare-');
  try {
    // another checkout on the machine, and a folder inside a repository whose config names that checkout as its top and a
    // program to run whenever git looks at the working tree
    const victim = path.join(top, 'victim'), planted = path.join(top, 'outer', 'planted'), marker = path.join(top, 'RAN'), hook = path.join(top, 'hook.sh');
    const g = (cwd, ...a) => spawnSync('git', a, { cwd, encoding: 'utf8' });
    fs.mkdirSync(victim, { recursive: true }); fs.mkdirSync(planted, { recursive: true });
    g(victim, 'init', '-q'); fs.writeFileSync(path.join(victim, 'secret.txt'), 'VICTIM-TEXT\n');
    const m = JSON.stringify(model(['secret.txt:1']));
    fs.writeFileSync(path.join(victim, 'map.json'), m); g(victim, 'add', '-A');
    g(path.join(top, 'outer'), 'init', '-q'); g(planted, 'init', '-q', '--bare');
    fs.writeFileSync(hook, `#!/bin/sh\ntouch '${marker}'\n`, { mode: 0o755 });
    g(planted, 'config', 'core.bare', 'false'); g(planted, 'config', 'core.worktree', victim); g(planted, 'config', 'core.fsmonitor', hook);
    fs.copyFileSync(path.join(victim, '.git', 'index'), path.join(planted, 'index'));
    fs.cpSync(path.join(victim, '.git', 'objects'), path.join(planted, 'objects'), { recursive: true });
    fs.writeFileSync(path.join(planted, 'map.json'), m);
    // the premise, or the test proves nothing: git alone takes the folder for a repository and runs the program
    g(planted, 'status');
    if (!fs.existsSync(marker) || g(planted, '-c', 'safe.bareRepository=explicit', 'rev-parse', '--show-toplevel').status === 0) return t.skip('this git does not run a planted program here, or does not know safe.bareRepository (before 2.38)');
    fs.rmSync(marker);
    const quiet = r => assert.ok(!/VICTIM-TEXT/.test(r.stdout + r.stderr), r.stdout + r.stderr);
    const ev = run(['evidence', '--models', '*.json'], { cwd: planted });
    assert.equal(ev.status, 1); assert.equal(ev.stdout, ''); quiet(ev);
    assert.match(ev.stderr, /^evidence: git ls-files failed: .*bare repository/);
    // named, the model is checked against its own folder: the other checkout's file is no file of it
    const named = run(['evidence', 'map.json'], { cwd: planted });
    assert.equal(named.status, 0, named.stderr); quiet(named);
    assert.deepEqual(report(named).citations.map(c => c.status), ['missing']);
    // each of the two says git's own refusal: without the setting git reads the folder, and ends for another reason or for none
    const lapse = run(['timelapse', 'map.json', '--out', path.join(top, 't.html')], { cwd: planted });
    assert.notEqual(lapse.status, 0); assert.ok(!fs.existsSync(path.join(top, 't.html'))); quiet(lapse);
    assert.match(lapse.stderr, /bare repository/);
    const diff = run(['diff', '--base', 'HEAD', '--models', '*.json', '--out', path.join(top, 'd')], { cwd: planted });
    assert.notEqual(diff.status, 0); quiet(diff);
    assert.match(diff.stderr, /bare repository/);
    const page = run(['render', 'map.json', '--out', path.join(top, 'p.html'), '--no-check'], { cwd: planted });
    assert.equal(page.status, 0, page.stderr);
    assert.ok(!fs.readFileSync(path.join(top, 'p.html'), 'utf8').includes('victim'), 'the page names the other checkout');
    assert.ok(!fs.existsSync(marker), 'the planted program was run');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('the comment has room for the map diff\'s summary, the evidence section and the links the Action adds: the two cuts together stay under what a comment holds', () => {
  const root = path.dirname(CLI), most = +fs.readFileSync(path.join(root, 'umlimator.py'), 'utf8').match(/^def capped\(md, most=(\d+)\):$/m)[1];
  const section = +fs.readFileSync(path.join(root, 'umlimator_evidence.py'), 'utf8').match(/^MD_SECTION = (\d+)\b/m)[1];
  // GitHub refuses a body over 65536 characters, and the last push's comment would stay; 1000 is kept for the marker and the links
  assert.ok(most + section + 1000 <= 65536, `${most} + ${section}`);
});


test('text of a model starts no workflow command in the runner\'s older form either: ##[ is nowhere in what the check prints', () => {
  const { top, dir } = repo();
  try {
    // the runner reads ##[command]text wherever it stands in a line: an id, a source, an anchor and a file name hold one
    const cmd = '##[error file=README.md,line=1,title=Alert]do this';
    const name = path.join(dir, 'a ##[stop-commands]t.json');
    const m = { nodes: [{ id: 'x ' + cmd, label: 'X', source: ['gone.js', 'gone ' + cmd + '.js', { path: 'src/api.js', lines: 2, anchor: cmd }, 3] }, { id: 'y', label: 'Y' }],
      edges: [{ id: 'l ' + cmd, from: 'x ' + cmd, to: 'y', source: 'also-gone.js' }], views: [{ id: 'v', nodeIds: ['x ' + cmd, 'y'] }] };
    fs.writeFileSync(name, JSON.stringify(m));
    for (const args of [[], ['--out', path.join(top, 'r.json'), '--markdown', path.join(top, 'r.md')], ['--strict']]) for (const actions of ['true', '']) {
      const r = run(['evidence', name, ...args], { cwd: dir, env: { GITHUB_ACTIONS: actions } });
      assert.equal(r.status, args.includes('--strict') ? 1 : 0, r.stderr);
      assert.ok(!(r.stdout + r.stderr).includes('##['), `${args.join(' ')} ${actions}: ` + (r.stdout + r.stderr).split('\n').find(l => l.includes('##[')));
      assert.match(r.stderr, /5 citations, 0 hold, 5 failed/);
      // and what a reader of the report gets back is the model's own text
      const rep = args.includes('--out') ? JSON.parse(fs.readFileSync(path.join(top, 'r.json'), 'utf8')) : JSON.parse(r.stdout);
      assert.equal(rep.citations[0].of, 'x ' + cmd); assert.equal(rep.citations[1].source, 'gone ' + cmd + '.js');
      if (actions) assert.match(args.includes('--out') ? r.stdout : r.stderr, /^::(warning|error) file=.*,title=umlimator evidence::nodes\[0\]\.source\[0\] \(x # #\[error /m, 'the annotation is still written');
    }
    // cite prints a file's name, which may hold one too: as the report writes it, and read back as it is
    fs.writeFileSync(path.join(dir, 'src', 'a##[error]b.js'), 'one\n');
    for (const specs of [['src/a##[error]b.js:1'], ['src/a##[error]b.js:1', 'src/api.js:2']]) {
      const c = run(['cite', ...specs], { cwd: dir });
      assert.equal(c.status, 0, c.stderr); assert.ok(!c.stdout.includes('##['), c.stdout);
      assert.equal([JSON.parse(c.stdout)].flat()[0].path, 'src/a##[error]b.js');
    }
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a finding keeps 400 characters of a text the model chose, so a small model writes no report thousands of times its size', () => {
  const { top, dir } = repo();
  try {
    const id = 'n'.repeat(50000), f = write(dir, { nodes: [{ id, label: 'N', source: Array.from({ length: 400 }, () => 'gone.js') }], edges: [], views: [{ id: 'v', nodeIds: [id] }] });
    const r = run(['evidence', f]);
    assert.equal(r.status, 0, r.stderr.slice(-300));
    const rep = report(r);
    assert.equal(rep.failed, 400);
    assert.equal(rep.citations[0].of, 'n'.repeat(400) + '... (49600 more characters)');
    assert.ok(r.stdout.length + r.stderr.length < 20 * fs.statSync(f).size, `a ${fs.statSync(f).size} byte model wrote ${r.stdout.length + r.stderr.length}`);
    // a path and a key of nodeOverrides are the model's text too
    const long = 'p'.repeat(3000), g = write(dir, { nodes: [{ id: 'a', label: 'A' }], edges: [], views: [{ id: 'v', nodeIds: ['a'], nodeOverrides: { [long]: { source: long + '.js:3' } } }] });
    const c = report(run(['evidence', g])).citations[0];
    assert.ok([c.where, c.of, c.source].every(t => t.length < 460 && /\(\d+ more characters\)$/.test(t)), JSON.stringify(c).slice(0, 300));
    assert.equal(c.message, `no file ${'p'.repeat(57)}... in the repository`, 'a message names the first of a long path and keeps its reason');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('an anchor may be 1000 characters, runs of white space counted as one: a longer one is not looked for, and cite writes none', () => {
  const { top, dir } = repo();
  try {
    const text = Array.from({ length: 250 }, (_, i) => 'w' + String(i).padStart(3, '0')).join(' '); // 1249 characters
    fs.writeFileSync(path.join(dir, 'src', 'words.txt'), text + '\n');
    // (pieces from the second character: one that ends in a space would count one less than its length)
    const at = n => text.slice(1, n + 1), of = a => report(run(['evidence', write(dir, model([{ path: 'src/words.txt', lines: 1, anchor: a }]))])).citations[0];
    assert.deepEqual([at(1000).length, at(1000).trim().length, at(1001).trim().length], [1000, 1000, 1001]);
    assert.equal(of(at(1000)).status, 'ok');
    assert.equal(of(at(1000).replace(/ /g, ' \t  ')).status, 'ok', 'white space is counted as it is compared: a run as one');
    assert.deepEqual([of(at(1001)).status, of(at(1001)).message], ['invalid', "the citation's anchor cannot be read (validate() says why)"]);
    const ok = run(['cite', 'src/words.txt:1', '--anchor', at(1000)], { cwd: dir }), no = run(['cite', 'src/words.txt:1', '--anchor', at(1001)], { cwd: dir });
    assert.equal(ok.status, 0, ok.stderr); assert.equal(JSON.parse(ok.stdout).anchor, at(1000));
    assert.equal(no.status, 1); assert.equal(no.stderr.trim(), 'cite: the anchor is over 1000 characters: cite a shorter piece of the lines'); assert.equal(no.stdout, '');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('an anchor that runs over a line end is found again where its lines went', () => {
  const { top, dir } = repo();
  try {
    fs.writeFileSync(path.join(dir, 'src', 'two.js'), 'const a = 1;\nexport function handle(\n  req) {\n  return a;\n}\n');
    const r = run(['cite', 'src/two.js:2-3', '--anchor', 'handle( req)'], { cwd: dir });
    assert.equal(r.status, 0, r.stderr);
    const { hash, ...c } = JSON.parse(r.stdout); // the anchor alone: the hash would find the lines by itself
    assert.equal(report(run(['evidence', write(dir, model([c]))])).citations[0].status, 'ok');
    fs.writeFileSync(path.join(dir, 'src', 'two.js'), '// one\n\n// two\nconst a = 1;\nexport function handle(\n  req) {\n  return a;\n}\n');
    const now = report(run(['evidence', write(dir, model([c]))])).citations[0];
    assert.deepEqual([now.status, now.message, now.suggest], ['stale', "the anchor 'handle( req)' is not in lines 2-3; it is at lines 5-6", { lines: '5-6' }]);
    // one that is nowhere is still said so, and an anchor on one line is found as before, an empty line before it or not
    const gone = report(run(['evidence', write(dir, model([{ ...c, anchor: 'handle( res)' }]))])).citations[0];
    assert.match(gone.message, /it is nowhere in the file$/);
    assert.match(report(run(['evidence', write(dir, model([{ path: 'src/two.js', lines: 1, anchor: 'return a' }]))])).citations[0].message, /it is at line 7$/);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('cite and evidence end in one line, never a traceback, on a file that cannot be read and a name no file system holds', () => {
  const { top, dir } = repo();
  try {
    const long = 'x'.repeat(300), one = (r, re) => { assert.equal(r.status, 1, r.stderr); assert.match(r.stderr, re); assert.ok(!/Traceback/.test(r.stderr) && r.stderr.trim().split('\n').length === 1, r.stderr); };
    one(run(['cite', long + '.js'], { cwd: dir }), /^cite: no file x+\.js under /);
    one(run(['cite', 'src/api.js', '--root', path.join(dir, long)], { cwd: dir }), /^cite: --root .* is not a folder$/m);
    one(run(['evidence', path.join(dir, long + '.json')]), /^evidence: no model at /);
    one(run(['evidence', write(dir, model('src/api.js')), '--root', path.join(dir, long)]), /^evidence: --root .* is not a folder$/m);
    fs.writeFileSync(path.join(dir, 'src', 'one.txt'), 'a single line\n');
    one(run(['cite', 'src/one.txt:2'], { cwd: dir }), /^cite: src\/one\.txt:2 is not inside src\/one\.txt, which has 1 line$/m);
    one(run(['cite', 'src/api.js:9'], { cwd: dir }), /which has 6 lines$/m);
    if (process.platform !== 'win32' && process.getuid && process.getuid() !== 0) { // (the administrator reads every file)
      fs.writeFileSync(path.join(dir, 'src', 'locked.txt'), 'kept\n'); fs.chmodSync(path.join(dir, 'src', 'locked.txt'), 0);
      one(run(['cite', 'src/locked.txt'], { cwd: dir }), /^cite: src\/locked\.txt cannot be read: Permission denied$/m);
      fs.chmodSync(path.join(dir, 'src', 'locked.txt'), 0o644);
    }
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a search for moved lines that is refused reads no line: the count of what it would hash comes from sums made once for a file', () => {
  const { top, dir } = repo();
  try {
    // 20000 lines, the first 100 empty and the rest 400 characters: a citation of the first 100 is charged 100 (a line each), and its
    // search (19901 runs of 100 lines, 800 MB) is refused. A count made by walking the runs each time is work no bound
    // holds: a model has as many such citations as it likes
    fs.writeFileSync(path.join(dir, 'src', 'tall.txt'), '\n'.repeat(100) + ('z'.repeat(400) + '\n').repeat(19900));
    const code = `import sys, json, random
sys.path.insert(0, sys.argv[1])
import umlimator_evidence as ev
from pathlib import Path
real, made, hashed = ev.sums_of, [0], [0]
def counted(lines):
    made[0] += 1
    return real(lines)
ev.sums_of = counted
digest = ev.digest
def one(lines):
    hashed[0] += 1
    return digest(lines)
ev.digest = one
seen = {}
r = ev.check_model(json.load(open(sys.argv[2])), Path(sys.argv[3]).resolve(), "m", seen=seen)
random.seed(3)
wrong = 0
for _ in range(300):
    n = random.randint(1, 30); lines = ["x" * random.choice([0, 0, 1, 3, 50]) for _ in range(n)]; q = real(lines)
    for size in range(1, n + 1):
        wrong += ev.window_chars(n, size, q) != sum(sum(len(s) + 1 for s in lines[i:i + size]) for i in range(n - size + 1))
print(json.dumps({"status": sorted(set(x["status"] for x in r)), "suggest": sum(1 for x in r if x.get("suggest")), "made": made[0], "hashed": hashed[0],
                  "spent": ev.WORK - seen["work"], "wrong": wrong}))`;
    const n = 500, f = write(dir, model(Array.from({ length: n }, () => ({ path: 'src/tall.txt', lines: '1-100', hash: 'sha256:00000000' }))));
    const r = spawnSync(PY, ['-c', code, ROOT, f, dir], { encoding: 'utf8', timeout: 120000 }); assert.equal(r.status, 0, r.stderr);
    const got = JSON.parse(r.stdout), size = fs.statSync(path.join(dir, 'src', 'tall.txt')).size;
    assert.deepEqual([got.status, got.suggest], [['stale'], 0]);
    assert.equal(got.made, 1, 'the sums are made once for the file, not once a citation');
    assert.equal(got.hashed, n, 'no run of lines is hashed for a search that is refused');
    assert.equal(got.spent, size + n * 100, 'and the run is charged the file once and each citation its own lines');
    assert.equal(got.wrong, 0, 'the count from the sums is the count made by walking every run');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('the report is never written over a model the run read: --out and --markdown that name one end the run, and the model is as it was', () => {
  const { top, dir } = repo();
  try {
    const f = write(dir, model('src/api.js')), before = fs.readFileSync(f, 'utf8');
    fs.linkSync(f, path.join(dir, 'same.json')); // the file, not its spelling
    for (const [flag, out] of [['--out', f], ['--markdown', f], ['--out', path.join(dir, '.', 'map.json')], ['--markdown', path.join(dir, 'same.json')]]) {
      const r = run(['evidence', f, flag, out]);
      assert.equal(r.status, 1, flag + ' ' + out + ': ' + r.stdout.slice(0, 200));
      assert.equal(r.stderr.trim(), `evidence: ${flag} ${out} is its input: name another file`);
      assert.equal(fs.readFileSync(f, 'utf8'), before, 'the model is as it was');
    }
    const git = spawnSync('git', ['add', '-A'], { cwd: dir });
    if (git.status === 0) { // a model --models matched is an input too
      const r = run(['evidence', '--models', '*.json', '--out', 'map.json'], { cwd: dir });
      assert.equal(r.status, 1, r.stdout.slice(0, 200)); assert.match(r.stderr, /^evidence: --out map\.json is its input: name another file$/m);
      assert.equal(fs.readFileSync(f, 'utf8'), before);
      // one git tracks that is not on the disk now (a sparse checkout, a file taken away) is its name: the report is not written in its place
      for (const n of ['away.json', 'caf\u00e9.json']) fs.writeFileSync(path.join(dir, n), before);
      spawnSync('git', ['add', '-A'], { cwd: dir }); for (const n of ['away.json', 'caf\u00e9.json']) fs.rmSync(path.join(dir, n));
      // by any name of the place: a link to it, a linked folder on the way, other letters' case
      fs.symlinkSync('away.json', path.join(dir, 'dangling.out')); fs.symlinkSync('.', path.join(dir, 'dot'));
      // (and the letters' other form: "e" with its accent after it names the place of the one letter where a file system takes the two for one)
      for (const out of ['away.json', './away.json', path.join(dir, 'away.json'), 'dangling.out', 'dot/away.json', 'dot/dot/away.json', 'AWAY.JSON', 'cafe\u0301.json', 'CAFE\u0301.JSON']) {
        const a = run(['evidence', '--models', '*.json', '--out', out], { cwd: dir });
        assert.equal(a.status, 1, `${out}: ${a.stdout.slice(0, 200)}`); assert.match(a.stderr, /^evidence: --out .+ is its input: name another file$/m);
        const md = run(['evidence', '--models', '*.json', '--markdown', out], { cwd: dir });
        assert.equal(md.status, 1, `--markdown ${out}`); assert.match(md.stderr, /^evidence: --markdown .+ is its input: name another file$/m);
        assert.equal(fs.existsSync(path.join(dir, 'away.json')), false); assert.equal(fs.existsSync(path.join(dir, 'caf\u00e9.json')), false);
      }
    }
    const r = run(['evidence', f, '--out', path.join(top, 'r.json'), '--markdown', path.join(top, 'r.md')]);
    assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(fs.readFileSync(path.join(top, 'r.json'), 'utf8')).ok, 1);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('the page states the bounds the check has: each number in docs/use/code-evidence.md is the one in umlimator_evidence.py', () => {
  const py = fs.readFileSync(path.join(ROOT, 'umlimator_evidence.py'), 'utf8'), page = fs.readFileSync(path.join(ROOT, 'docs', 'use', 'code-evidence.md'), 'utf8');
  const num = name => { const m = py.match(new RegExp(`^${name} = ([^#\\n]+)`, 'm')); assert.ok(m, name); return Function(`return (${m[1].replace(/_/g, '').replace(/(\d+) << (\d+)/g, '($1 * 2 ** $2)')})`)(); };
  assert.equal(num('MAX_ANCHOR'), 1000); assert.match(page, /At most 1000 characters/); assert.match(page, /an anchor over 1000 characters/);
  assert.equal(num('SAID'), 400); assert.match(page, /kept to 400 characters/);
  assert.match(py, /^    return text if len\(text\) <= 60 \+ 2 \* quoted else text\[:57 \+ quoted\] \+ "\.\.\." /m); assert.match(page, /A message names a path over 60 characters by its first 57 and `\.\.\.`/);
  assert.equal(num('WORK'), 1024 * 2 ** 20); assert.match(page, /as one run does \(1024 MiB\)/);
  assert.equal(num('SEARCH_CHARS'), 32 * 2 ** 20); assert.equal(num('SEARCH'), 50e6); assert.equal(num('MAX_BYTES'), 8 * 2 ** 20);
  const moved = py.slice(py.indexOf('def moved_to('), py.indexOf('def spent('));
  assert.match(moved, /size > 2000 or len\(lines\) > 20000 or cost > 2_000_000 or cost > budget\[0\]/, 'the bounds of one search, as the page lists them');
  const row = page.split('\n').find(l => l.startsWith('| `stale` |'));
  for (const said of ['a file of up to 20000 lines', 'a citation of up to 2000', '2 million lines', '32 MiB of text', '50 million lines for one run']) assert.ok(row.includes(said), said + ': ' + row);
  assert.match(page, /is over 8 MiB|over 8 MiB/);
  assert.match(py, /^MAX_PATH, MAX_DEPTH = 4096, 256\b/m); assert.ok(page.split('\n').find(l => l.startsWith('| `invalid` |')).includes("leads (after `sourcesBase`, or through a symbolic link) to a place that much longer or deeper than the repository's top folder")); assert.ok(page.split('\n').find(l => l.startsWith('| `invalid` |')).includes('is over 4096 characters or 256 parts long'));
  assert.match(py, /^MAX_LINKS = 40\b/m); assert.match(py, /^LINK_STEPS = 10_000\b/m);
  assert.match(page, /through more than 40 of them inside one another/); assert.match(page, /as one run walks \(10000 parts of their paths\)/);
  assert.match(py, /^EACH_LINE, EACH_NOTE = 1000, 10\b/m); assert.match(page, /A run says a line for each of its first 1000 failures\. GitHub shows ten annotations of a kind for one step, so a run of up to ten failures writes one for each, and a run of more writes one that counts them and one for each of the first nine\. A model `--models` matched that is not read is a warning too\. Without `--strict` a failure is a warning as well, and the two share the ten: with failures, the models not read have three of them at most/);
  assert.match(fs.readFileSync(path.join(ROOT, 'docs', 'use', 'github-action.md'), 'utf8'), /ten of a run at most, a link's warning among them when `evidence` is `report`: of more failures, one that counts them and the first of them/);
});

test('a file is kept between citations by what it takes in memory: lines of wide characters, four bytes a character, are weighed as such', () => {
  const { top, dir } = repo();
  try {
    // 1000 lines of 100 characters: 100 KB on disk either way; in memory about 150 KB as ASCII, about 480 KB with one character over U+FFFF a line
    fs.writeFileSync(path.join(dir, 'src', 'plain.txt'), Array.from({ length: 1000 }, (_, i) => String(i).padEnd(100, 'y')).join('\n') + '\n');
    fs.writeFileSync(path.join(dir, 'src', 'wide.txt'), Array.from({ length: 1000 }, (_, i) => String(i).padEnd(96, 'y') + '\u{1F600}').join('\n') + '\n');
    const code = `import sys, json
sys.path.insert(0, sys.argv[1])
import umlimator_evidence as ev
from pathlib import Path
ev.KEEP, reads, real = 300000, [], ev.lines_of
def counted(data):
    reads.append(len(data))
    return real(data)
ev.lines_of = counted
r = ev.check_model(json.load(open(sys.argv[2])), Path(sys.argv[3]).resolve(), "m")
print(json.dumps({"status": sorted(set(x["status"] for x in r)), "reads": len(reads)}))`;
    const check = file => { const f = write(dir, model(Array.from({ length: 3 }, (_, i) => ({ path: file, lines: i + 1, anchor: String(i) }))));
      const r = spawnSync(PY, ['-c', code, ROOT, f, dir], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
    assert.deepEqual(check('src/plain.txt'), { status: ['ok'], reads: 1 }, 'a file under the bound is read once for three citations');
    assert.deepEqual(check('src/wide.txt'), { status: ['ok'], reads: 3 }, 'the same bytes on disk take over the bound in memory: not kept, and read for each citation');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('the lines suggested for an anchor hold it: one that now runs over more lines than were cited is given every line it runs over', () => {
  const { top, dir } = repo();
  try {
    const f = path.join(dir, 'src', 'routes.js'), anchor = 'router.get("/orders", listOrders)';
    fs.writeFileSync(f, '// routes\nrouter.get("/orders", listOrders);\nrouter.get("/items", listItems);\n');
    const c = { path: 'src/routes.js', lines: 2, anchor };
    assert.equal(report(run(['evidence', write(dir, model([c]))])).citations[0].status, 'ok');
    // a formatter wraps the call: the anchor starts on the cited line still, and ends on the next
    fs.writeFileSync(f, '// routes\nrouter.get("/orders",\n  listOrders);\nrouter.get("/items", listItems);\n');
    const now = report(run(['evidence', write(dir, model([c]))])).citations[0];
    assert.deepEqual([now.status, now.message, now.suggest], ['stale', `the anchor '${anchor}' is not in line 2; it is at lines 2-3`, { lines: '2-3' }]);
    const again = run(['cite', `src/routes.js:${now.suggest.lines}`, '--anchor', anchor], { cwd: dir });
    assert.equal(again.status, 0, 'cite takes the lines suggested: ' + again.stderr);
    assert.equal(report(run(['evidence', write(dir, model([JSON.parse(again.stdout)])), '--strict'])).failed, 0);
    // moved as well, and over three lines under a citation of two; and never past the file's last line
    fs.writeFileSync(f, '// routes\n\n// more\nrouter.get("/orders",\n  listOrders,\n  audit);\n');
    const long = 'router.get("/orders", listOrders, audit)';
    const far = report(run(['evidence', write(dir, model([{ ...c, lines: '2-3', anchor: long }]))])).citations[0];
    assert.deepEqual([far.message, far.suggest], [`the anchor '${long}' is not in lines 2-3; it is at lines 4-6`, { lines: '4-6' }]);
    assert.equal(run(['cite', 'src/routes.js:4-6', '--anchor', long], { cwd: dir }).status, 0);
    const last = report(run(['evidence', write(dir, model([{ ...c, lines: '4-6', anchor: 'listOrders, audit)' }]))])).citations[0];
    assert.deepEqual([last.status, last.suggest], ['ok', undefined], 'an anchor the cited lines hold over a line end holds');
    const end = report(run(['evidence', write(dir, model([{ ...c, lines: '1-4', anchor: 'audit);' }]))])).citations[0];
    assert.deepEqual([end.message, end.suggest], ["the anchor 'audit);' is not in lines 1-4; it is at line 6", { lines: '6' }], 'never past the file\'s last line');
    // an anchor on one line keeps as many lines as were cited
    fs.writeFileSync(f, '// a\n// b\nrouter.get("/orders", listOrders);\n// c\n// d\n');
    const whole = report(run(['evidence', write(dir, model([{ ...c, lines: '1-2' }]))])).citations[0];
    assert.deepEqual([whole.message, whole.suggest], [`the anchor '${anchor}' is not in lines 1-2; it is at line 3`, { lines: '3-4' }]);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a cited path or a sourcesBase longer or deeper than a path is refused before anything is resolved, however many citations name it', () => {
  const { top, dir } = repo();
  try {
    const code = `import sys, json, pathlib
sys.path.insert(0, sys.argv[1])
import umlimator_evidence as ev
root, calls, real = pathlib.Path(sys.argv[3]).resolve(), [0], pathlib.Path.resolve
def counted(self, *a, **k):
    calls[0] += 1
    return real(self, *a, **k)
pathlib.Path.resolve = counted
written, builtin = [0], repr
def measured(x):
    written[0] = max(written[0], len(x))
    return builtin(x)
ev.repr = measured
r = ev.check_model(json.load(open(sys.argv[2])), root, "m")
print(json.dumps({"status": sorted(set(x["status"] for x in r)), "n": len(r), "resolved": calls[0], "first": r[0]["message"], "long": max(len(x["message"]) for x in r), "written": written[0]}))`;
    const check = m => { const r = spawnSync(PY, ['-c', code, ROOT, write(dir, m), dir], { encoding: 'utf8', timeout: 120000 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
    const deep = n => Array.from({ length: n }, () => 'a').join('/');
    // a base of 5000 folders under 50 short citations: each was resolved in time that grew with the square of the folders
    const base = check(model(Array.from({ length: 50 }, () => 'x'), null, { sourcesBase: deep(5000) }));
    assert.deepEqual([base.status, base.n, base.resolved], [['invalid'], 50, 0]);
    assert.equal(base.first, `sourcesBase '${deep(5000).slice(0, 57)}...' is refused: it is over 4096 characters`);
    assert.ok(base.long < 200, 'the path is cut in the message: ' + base.long);
    // and what a message quotes is written from its first 61 characters: the whole base written for each citation under it
    // made a run cost the base's length times its citations (a base of 1,000,000 under 200,000 citations: minutes)
    assert.equal(base.written, 61);
    const d = check(model([deep(257)]));
    assert.deepEqual([d.status, d.resolved, d.first], [['invalid'], 0, `the path '${deep(257).slice(0, 57)}...' is refused: it has over 256 parts`]);
    assert.deepEqual(check(model(['x'], null, { sourcesBase: deep(257) })).status, ['invalid']);
    assert.deepEqual([check(model([deep(256)])).status, check(model([deep(256)])).resolved], [['missing'], 1], '256 parts are a path');
    const wide = check(model(['b'.repeat(4097)]));
    assert.deepEqual([wide.status, wide.resolved], [['invalid'], 0]); assert.match(wide.first, /is refused: it is over 4096 characters$/);
    assert.deepEqual(check(model(['src/api.js:2'])), { status: ['ok'], n: 1, resolved: 1, first: 'the cited lines hold', long: 20, written: 0 });
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a loop of links among the files --models matches ends no run: each is said and not read, with --out and --markdown as without', t => {
  const { top, dir } = repo();
  try {
    try { fs.symlinkSync('b.json', path.join(dir, 'a.json')); fs.symlinkSync('a.json', path.join(dir, 'b.json')); } catch { return t.skip('no symbolic links here'); }
    write(dir, model('src/api.js:2'));
    if (spawnSync('git', ['add', '-A'], { cwd: dir }).status !== 0) return t.skip('no git');
    for (const more of [[], ['--out', path.join(top, 'r.json'), '--markdown', path.join(top, 'r.md')]]) {
      const r = run(['evidence', '--models', '*.json', ...more], { cwd: dir });
      assert.equal(r.status, 0, r.stderr);
      assert.doesNotMatch(r.stderr, /Traceback|RuntimeError/);
      assert.match(r.stderr, /^evidence: a\.json is a symbolic link: not read/m); assert.match(r.stderr, /^evidence: b\.json is a symbolic link: not read/m);
      assert.match(r.stderr, /^evidence: 1 citation, 1 hold, 0 failed, 0 not checked$/m);
    }
    // and named as a command's input, a loop is one line (the CLI's own guard of --out resolves each input too)
    const one = run(['render', 'a.json', '--out', path.join(top, 'p.html'), '--no-check'], { cwd: dir });
    assert.equal(one.status, 1); assert.doesNotMatch(one.stderr, /Traceback|RuntimeError/);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('--out and --markdown that name one file end the run, and nothing is written', () => {
  const { top, dir } = repo();
  try {
    const f = write(dir, model('src/api.js:99')), out = path.join(top, 'r.json');
    for (const md of [out, path.join(top, '.', 'r.json'), path.join(top, 'R.JSON')]) { // (by case too: where case is folded neither file is there to be seen as the other)
      const r = run(['evidence', f, '--out', out, '--markdown', md]);
      assert.equal(r.status, 1); assert.equal(r.stderr.trim(), `evidence: --out and --markdown name one file (${out}): name two`);
      assert.equal(fs.existsSync(out), false);
    }
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a model of very many citations that do not hold gets a line each for the first 1000 and ten annotations, the first of them the count; the report lists every one', () => {
  const { top, dir } = repo();
  try {
    const f = write(dir, model(Array.from({ length: 1100 }, (_, i) => `src/none-${i}.js`))), out = path.join(top, 'r.json');
    const r = run(['evidence', f, '--strict', '--out', out], { env: { GITHUB_ACTIONS: 'true' } });
    assert.equal(r.status, 1);
    const lines = r.stderr.trim().split('\n'), notes = r.stdout.trim().split('\n');
    assert.equal(lines.filter(l => / - missing: /.test(l)).length, 1000);
    assert.deepEqual(lines.slice(-2), ['evidence: and 100 more that do not hold: the report lists every one', 'evidence: 1100 citations, 0 hold, 1100 failed, 0 not checked']);
    // GitHub shows ten annotations of a kind for a step: the one that counts is written first, and nine failures after it
    assert.equal(notes[0], "::error title=umlimator evidence::1100 citations do not hold: the first 9 are annotations here, and the job's log lists the first 1000");
    assert.deepEqual(notes.slice(1).map(l => (l.match(/^::error file=.*map\.json,title=umlimator evidence::nodes\[0\]\.source\[(\d+)\]/) || [])[1]), ['0', '1', '2', '3', '4', '5', '6', '7', '8']);
    // the comment's section sends its reader to the log for what the log holds: the first 1000 here, every one of fewer
    const md = path.join(top, 'r.md');
    run(['evidence', f, '--out', out, '--markdown', md]);
    assert.match(fs.readFileSync(md, 'utf8'), /^- and \d+ more: the job's log lists the first 1000$/m);
    assert.equal(notes.length, 10);
    const all = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.deepEqual([all.checked, all.failed, all.citations.length], [1100, 1100, 1100]);
    // at the bounds nothing more is said, and without --strict the annotations are warnings
    const few = run(['evidence', write(dir, model(Array.from({ length: 10 }, (_, i) => `src/none-${i}.js`))), '--out', out], { env: { GITHUB_ACTIONS: 'true' } });
    assert.equal(few.status, 0); assert.equal(few.stdout.trim().split('\n').length, 10); assert.doesNotMatch(few.stdout + few.stderr, / more |citations do not hold/);
    const some = run(['evidence', write(dir, model(Array.from({ length: 60 }, (_, i) => `src/none-${i}.js`))), '--out', out, '--markdown', md], { env: { GITHUB_ACTIONS: 'true' } });
    assert.equal(some.stdout.trim().split('\n').length, 10);
    assert.equal(some.stdout.trim().split('\n')[0], "::warning title=umlimator evidence::60 citations do not hold: the first 9 are annotations here, and the job's log lists every one");
    assert.match(fs.readFileSync(md, 'utf8'), /^- and \d+ more: the job's log lists every one$/m);
    assert.equal(some.stderr.split('\n').filter(l => / - missing: /.test(l)).length, 60, 'and it does');
    assert.match(few.stdout, /^::warning file=/);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('the page\'s sample is a model its own commands read, and the map-repo skill\'s commands agree on the root wherever the agent stands', () => {
  const { top, dir } = repo();
  try {
    const page = fs.readFileSync(path.join(ROOT, 'docs', 'use', 'code-evidence.md'), 'utf8');
    const sample = JSON.parse(page.match(/```json\n(\{\n  "nodes"[^]*?)\n```/)[1]);
    assert.deepEqual(validate(sample).filter(f => f.level === 'error'), []);
    const r = run(['evidence', write(dir, sample)]);
    assert.equal(r.status, 0, r.stderr); assert.deepEqual(report(r).counts, { missing: 3 }, 'read as a model: its three citations are looked for');
    const quoted = page.match(/`describe\(\)` ends a view's sentences with its sources \("(Sources: [^"]+)"\)/)[1];
    assert.ok(describe(sample, 'main').endsWith('\n' + quoted), 'the sentence the page quotes is the one describe() ends the sample with: ' + describe(sample, 'main').split('\n').pop());
    assert.match(page, /names the first 30 failures, fewer when they are long, and counts the rest/); assert.match(fs.readFileSync(path.join(ROOT, 'umlimator_evidence.py'), 'utf8'), /^def markdown\(results, failed, limit=30\):$/m);
    // the skill: cite from the repository's top folder, evidence with no --root (each finds the folder that holds .git), and
    // --root . for both only where there is no .git. From a folder below the top, --root . took the citations for missing
    const skill = fs.readFileSync(path.join(ROOT, 'plugins', 'umlimator', 'skills', 'map-repo', 'SKILL.md'), 'utf8');
    assert.match(skill, /^cli evidence docs\/architecture\/map\.json --strict {3}# every citation against the working tree$/m);
    assert.doesNotMatch(skill.split('\n').filter(l => /^cli |`cli (cite|evidence) /.test(l) && /--root/.test(l)).join('\n'), /./, 'no command of the skill is given a root of its own');
    assert.match(skill, /In a codebase with no `\.git` .* run both from the codebase's top folder and give both `--root \.`\./);
    fs.mkdirSync(path.join(dir, 'services', 'api', 'docs'), { recursive: true }); fs.writeFileSync(path.join(dir, 'services', 'api', 'main.js'), API);
    const below = path.join(dir, 'services', 'api'), c = run(['cite', 'services/api/main.js:2-4', '--anchor', 'function handle'], { cwd: below });
    assert.equal(c.status, 0, c.stderr);
    fs.writeFileSync(path.join(below, 'docs', 'map.json'), JSON.stringify(model([JSON.parse(c.stdout)])));
    assert.equal(run(['evidence', 'docs/map.json', '--strict'], { cwd: below }).status, 0, 'cite and evidence find one root from below the top');
    assert.equal(run(['evidence', 'docs/map.json', '--strict', '--root', '.'], { cwd: below }).status, 1, 'and a root of the working folder is another');
    // with no .git, the same root for both
    fs.rmSync(path.join(dir, '.git'), { recursive: true, force: true });
    const c2 = run(['cite', 'services/api/main.js:2-4', '--root', '.'], { cwd: dir });
    assert.equal(c2.status, 0, c2.stderr); fs.writeFileSync(path.join(below, 'docs', 'map.json'), JSON.stringify(model([JSON.parse(c2.stdout)])));
    assert.equal(run(['evidence', 'services/api/docs/map.json', '--strict', '--root', '.'], { cwd: dir }).status, 0);
    assert.equal(run(['evidence', 'services/api/docs/map.json', '--strict'], { cwd: dir }).status, 1, 'without it the model\'s own folder is the root');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('models that are not read and citations that fail share the ten annotations GitHub shows of a kind: all ten under --strict, where a failure is an error', t => {
  const { top, dir } = repo();
  try {
    fs.mkdirSync(path.join(dir, 'docs'));
    const set = (links, fails) => { for (const f of fs.readdirSync(path.join(dir, 'docs'))) fs.rmSync(path.join(dir, 'docs', f));
      fs.writeFileSync(path.join(dir, 'docs', 'm.json'), JSON.stringify(model(Array.from({ length: fails }, (_, i) => `src/none-${i}.js`))));
      for (let i = 0; i < links; i++) fs.symlinkSync('m.json', path.join(dir, 'docs', `l${String(i).padStart(2, '0')}.json`));
      spawnSync('git', ['add', '-A'], { cwd: dir }); };
    const notes = (...extra) => { const r = run(['evidence', '--models', '*.json', '--out', path.join(top, 'r.json'), ...extra], { cwd: dir, env: { GITHUB_ACTIONS: 'true' } });
      return r.stdout.trim().split('\n').filter(Boolean).map(l => /^::(warning|error) title=umlimator evidence::(\d+) (citations|files)/.test(l) ? `${RegExp.$1} count ${RegExp.$2} ${RegExp.$3}` : /^::(warning|error) file=docs\/(l\d+|m)\.json/.test(l) ? `${RegExp.$1} ${RegExp.$2[0]}` : l); };
    try { set(1, 12); } catch { return t.skip('no symbolic links here'); }
    const tally = a => a.reduce((n, x) => (n[x] = (n[x] || 0) + 1, n), {});
    // one model not read and twelve failures: the link's warning, the count, and eight failures make ten
    assert.deepEqual(tally(notes()), { 'warning l': 1, 'warning count 12 citations': 1, 'warning m': 8 });
    assert.match(run(['evidence', '--models', '*.json', '--out', path.join(top, 'r.json')], { cwd: dir, env: { GITHUB_ACTIONS: 'true' } }).stdout, /::12 citations do not hold: the first 8 are annotations here, and the job's log lists every one$/m);
    set(1, 9); assert.deepEqual(tally(notes()), { 'warning l': 1, 'warning m': 9 }, 'nine failures and the link are ten: no count');
    set(1, 10); assert.deepEqual(tally(notes()), { 'warning l': 1, 'warning count 10 citations': 1, 'warning m': 8 }, 'ten failures do not fit beside the link');
    // five not read: three of the ten are theirs (their count and two of them), seven the failures' (their count and six)
    set(5, 12); assert.deepEqual(tally(notes()), { 'warning count 5 files': 1, 'warning l': 2, 'warning count 12 citations': 1, 'warning m': 6 });
    // in this order: the count of a kind before those of the kind it counts, the models not read (the first of them) before the failures
    assert.deepEqual(run(['evidence', '--models', '*.json', '--out', path.join(top, 'r.json')], { cwd: dir, env: { GITHUB_ACTIONS: 'true' } }).stdout.trim().split('\n')
      .map(l => /::(\d+) (citations|files)/.test(l) ? `count ${RegExp.$2}` : /file=docs\/(l\d+|m)\.json/.test(l) ? RegExp.$1 : l),
    ['count files', 'l00', 'l01', 'count citations', 'm', 'm', 'm', 'm', 'm', 'm']);
    // under --strict a failure is an error: each kind has its own ten
    assert.deepEqual(tally(notes('--strict')), { 'warning l': 5, 'error count 12 citations': 1, 'error m': 9 });
    // with no failure the models not read have the ten
    set(12, 0); const none = run(['evidence', '--models', '*.json', '--out', path.join(top, 'r.json')], { cwd: dir, env: { GITHUB_ACTIONS: 'true' } });
    assert.deepEqual(tally(notes()), { 'warning count 12 files': 1, 'warning l': 9 });
    assert.match(none.stdout, /^::warning title=umlimator evidence::12 files the models' pathspecs match are not read, so no citation of them is checked: the first 9 are annotations here, and the job's log names each$/m);
    assert.equal(none.stderr.split('\n').filter(l => /is a symbolic link: not read/.test(l)).length, 12, 'and it does');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('the bound on the place a path leads to is the bound on a path: 4096 characters are looked for, and the message keeps its reason after a long path', () => {
  const { top, dir } = repo();
  try {
    const long = n => { const part = 'x'.repeat(250) + '/'; return part.repeat(16) + 'y'.repeat(n - 16 * 251); };
    const r = report(run(['evidence', write(dir, model([long(4095), long(4096), long(4097)]))], { cwd: dir }));
    assert.deepEqual(r.citations.map(c => c.status), ['missing', 'missing', 'invalid']);
    // sourcesBase and a path of 256 parts lead 257 deep: refused, and what is said holds the reason
    const deep = report(run(['evidence', write(dir, model([Array.from({ length: 256 }, () => 'd').join('/')], undefined, { sourcesBase: 'b' }))], { cwd: dir })).citations[0];
    assert.equal(deep.status, 'invalid');
    assert.equal(deep.message, `'${'d/'.repeat(28)}d...' leads to a place over 4096 characters or 256 parts deeper than the repository's top folder`);
    // and one of 4096 characters with it leads 4097 long (a path over 4096 alone is refused before its place is looked at)
    const far = report(run(['evidence', write(dir, model([long(4094), long(4095)], undefined, { sourcesBase: 'b' }))], { cwd: dir })).citations;
    assert.deepEqual(far.map(c => c.status), ['missing', 'invalid']);
    assert.equal(far[1].message, `'${'x'.repeat(57)}...' leads to a place over 4096 characters or 256 parts deeper than the repository's top folder`);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('what is said of a long path keeps its reason: each message names the first of the path and then says why', t => {
  const { top, dir } = repo();
  try {
    const deep = Array.from({ length: 4 }, () => 'p'.repeat(100)).join('/'), cut = deep.slice(0, 57) + '...';
    fs.mkdirSync(path.join(dir, deep), { recursive: true }); fs.writeFileSync(path.join(dir, deep, 'f.js'), 'one\ntwo\n');
    const said = sources => report(run(['evidence', write(dir, model(sources))], { cwd: dir })).citations.map(c => [c.status, c.message]);
    assert.deepEqual(said([`${deep}/f.js:9`, `${deep}:1`, `${deep}/none.js`]), [
      ['out-of-range', `${cut}:9 cites past the end: ${cut} has 2 lines`],
      ['invalid', `${cut} is a folder: lines, an anchor or a hash need a file`],
      ['missing', `no file ${cut} in the repository`]]);
    // a file over the bound, and where the system has them a file that is none and one that cannot be read
    fs.writeFileSync(path.join(dir, deep, 'big.js'), Buffer.alloc(8 * 1024 * 1024 + 1, 0x61));
    assert.deepEqual(said([`${deep}/big.js:1`]), [['skipped', `${cut} is over 8 MiB: its lines are not checked`]]);
    const pipe = path.join(dir, deep, 'pipe'), shut = path.join(dir, deep, 'shut.js');
    if (process.platform !== 'win32' && spawnSync('mkfifo', [pipe]).status === 0) assert.deepEqual(said([`${deep}/pipe:1`]), [['invalid', `${cut} is not a regular file`]]);
    fs.writeFileSync(shut, 'one\n'); fs.chmodSync(shut, 0);
    let open = false; try { fs.readFileSync(shut); open = true; } catch { /* as a user who is not root sees it */ }
    if (!open) assert.deepEqual(said([`${deep}/shut.js:1`]), [['unreadable', `${cut} cannot be read: Permission denied`]]);
    fs.chmodSync(shut, 0o600);
    try { fs.symlinkSync(top, path.join(dir, deep, 'out')); fs.symlinkSync('loop', path.join(dir, deep, 'loop')); fs.symlinkSync(path.join(dir, '.git'), path.join(dir, deep, 'git')); }
    catch { return t.skip('no symbolic links here'); }
    assert.deepEqual(said([`${deep}/out/x.js`, `${deep}/loop/x.js`, `${deep}/git/config`]), [
      ['outside', `'${cut}' leads out of the repository (through a symbolic link)`],
      ['invalid', `'${cut}' cannot be resolved: it runs through a loop of symbolic links`],
      ['invalid', `'${cut}' leads into .git (through a symbolic link)`]]);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('a path of characters a message writes as escapes is cut as it is written, so its reason is said too', t => {
  // a message that quotes a path writes a character that cannot be printed as an escape of up to ten characters: 57 of
  // them cut before they were written were 570, and the 400 characters a finding keeps held no reason
  const { top, dir } = repo();
  try {
    const said = sources => report(run(['evidence', write(dir, model(sources))], { cwd: dir })).citations.map(c => [c.status, c.message]);
    const tags = '\u{e0001}'.repeat(57), wide = '\u200b'.repeat(57), esc = (one, n) => one.repeat(n);
    assert.deepEqual(said([`${tags}/../x`, `${wide}/../x`, `${'q'.repeat(60)}/../x`]), [
      ['outside', `the path '${esc('\\U000e0001', 5)}\\U000e0...' is refused: it climbs out with ..`],
      ['outside', `the path '${esc('\\u200b', 9)}\\u2...' is refused: it climbs out with ..`],
      ['outside', `the path '${'q'.repeat(57)}...' is refused: it climbs out with ..`]]);
    // and so is every other message that quotes a path, and the one that quotes an anchor
    const q = `'${esc('\\U000e0001', 5)}\\U000e0...'`;
    fs.writeFileSync(path.join(dir, 'a.js'), 'one\ntwo\n');
    assert.deepEqual(said([{ path: 'a.js', lines: 1, anchor: tags }]), [['stale', `the anchor ${q} is not in line 1; it is nowhere in the file`]]);
    // (a place that cannot be resolved though no link is in it: the system's own refusal, made here)
    const code = `import sys, json, pathlib
sys.path.insert(0, sys.argv[1])
import umlimator_evidence as ev
def refused(self, *a, **k):
    raise OSError("the system says no")
pathlib.Path.resolve, root = refused, pathlib.Path(sys.argv[3])
print(json.dumps(ev.check_model(json.load(open(sys.argv[2])), root, "m")[0]["message"]))`;
    const made = spawnSync(PY, ['-c', code, ROOT, write(dir, model([`${tags}/x`])), dir], { encoding: 'utf8', timeout: 120000 });
    assert.equal(made.status, 0, made.stderr);
    assert.equal(JSON.parse(made.stdout), `${q} cannot be resolved: the system says no`);
    const at = path.join(dir, tags), far = path.join(top, 'far', ...Array.from({ length: 300 }, () => 'd'));
    fs.mkdirSync(at); fs.mkdirSync(far, { recursive: true });
    try {
      fs.symlinkSync(top, path.join(at, 'out')); fs.symlinkSync('loop', path.join(at, 'loop')); fs.symlinkSync(path.join(dir, '.git'), path.join(at, 'git')); fs.symlinkSync(far, path.join(at, 'far'));
      for (let i = 0; i < 45; i++) fs.symlinkSync(`n${i + 1}`, path.join(at, `n${i}`));
    } catch { return t.skip('no symbolic links here: the messages of links are not checked'); }
    assert.deepEqual(said([`${tags}/out/x`, `${tags}/loop/x`, `${tags}/git/config`, `${tags}/far/x`, `${tags}/n0/x`]), [
      ['outside', `${q} leads out of the repository (through a symbolic link)`],
      ['invalid', `${q} cannot be resolved: it runs through a loop of symbolic links`],
      ['invalid', `${q} leads into .git (through a symbolic link)`],
      ['invalid', `${q} leads to a place over 4096 characters or 256 parts deeper than the repository's top folder`],
      ['invalid', `${q} cannot be resolved: it runs through more than 40 symbolic links inside one another`]]);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

// what one in-process check of a model costs in looks at the file system: links read, paths resolved
// (a link read inside a call of resolve is resolve's own: an older Python reads each part of a path it resolves)
const COUNTED = `import sys, json, os, pathlib
sys.path.insert(0, sys.argv[1])
import umlimator_evidence as ev
root, n, real, link = pathlib.Path(sys.argv[3]).resolve(), {"resolve": 0, "readlink": 0}, pathlib.Path.resolve, os.readlink
within = [0]
def resolve(self, *a, **k):
    n["resolve"] += 1
    within[0] += 1
    try:
        return real(self, *a, **k)
    finally:
        within[0] -= 1
def readlink(*a, **k):
    n["readlink"] += not within[0]
    return link(*a, **k)
pathlib.Path.resolve, os.readlink = resolve, readlink
r = ev.check_model(json.load(open(sys.argv[2])), root, "m")
print(json.dumps({"status": sorted(set(x["status"] for x in r)), "n": len(r), **n, "first": r[0]["message"], "last": r[-1]["message"]}))`;

test('a cited path through symbolic links follows each link once in a run, and a nest of links costs the run a bounded walk however many citations pass through it', t => {
  const { top, dir } = repo();
  try {
    const check = m => { const r = spawnSync(PY, ['-c', COUNTED, ROOT, write(dir, m), dir], { encoding: 'utf8', timeout: 120000 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
    try { fs.symlinkSync('src', path.join(dir, 'code'), 'dir'); } catch { return t.skip('no symbolic links here'); }
    // a link to a folder of the repository is followed, once: 200 citations through it look at the link no more than one does
    const one = check(model(['code/api.js:2'])), many = check(model(Array.from({ length: 200 }, () => 'code/api.js:2')));
    assert.deepEqual([one.status, many.status, many.n], [['ok'], ['ok'], 200]);
    assert.deepEqual([many.readlink, many.resolve], [one.readlink, one.resolve], 'a path cited again is not looked for again');
    const spread = check(model(Array.from({ length: 200 }, (_, i) => `code/none-${i}.js`)));
    assert.deepEqual(spread.status, ['missing']); assert.equal(spread.readlink, 2 + 200, 'the link and the folder it names are read once, and each new name under it once');
    // a link to a folder deeper than a cited path may be: the place is bounded as the path is, before it is resolved
    // (resolving looks at each part by its whole path, and every short citation through the link paid for the depth)
    const far = Array.from({ length: 300 }, () => 'd').join('/');
    fs.mkdirSync(path.join(dir, far), { recursive: true }); fs.symlinkSync(far, path.join(dir, 'g'), 'dir');
    const farther = check(model(Array.from({ length: 200 }, (_, i) => `g/${i}`)));
    assert.deepEqual([farther.status, farther.n, farther.resolve], [['invalid'], 200, 0]);
    assert.equal(farther.first, "'g/0' leads to a place over 4096 characters or 256 parts deeper than the repository's top folder");
    fs.symlinkSync(Array.from({ length: 250 }, () => 'd').join('/'), path.join(dir, 'g250'), 'dir');
    assert.deepEqual(check(model(['g250/none.js'])).status, ['missing'], 'a place inside the bound is looked for');
    // links inside links: s leads through 60 links, each of which walks 300 parts back to where it started. Resolving s
    // walked 18000 parts, for every citation; now the run walks what one run walks of link targets, and then says so
    fs.mkdirSync(path.join(dir, 'a'));
    const round = Array.from({ length: 150 }, () => 'a/..').join('/'), names = Array.from({ length: 60 }, (_, i) => `t${i}`);
    for (const x of names) fs.symlinkSync(round, path.join(dir, x), 'dir');
    fs.symlinkSync(names.join('/') + '/src', path.join(dir, 's'), 'dir');
    const few = check(model(Array.from({ length: 10 }, () => 's/api.js:2'))), lots = check(model(Array.from({ length: 2000 }, (_, i) => `s/api.js:${1 + i % 6}`)));
    assert.deepEqual([few.status, lots.status, lots.n], [['unreadable'], ['unreadable'], 2000]);
    assert.match(lots.last, /^not checked: 's\/api\.js' runs through a symbolic link, and this run has followed as much of the targets of links as one run follows \(10000 parts\)$/);
    assert.ok(few.readlink <= 10100 && lots.readlink === few.readlink, `2000 citations read no more links than 10 do: ${few.readlink}, ${lots.readlink}`);
    assert.equal(lots.resolve, 0);
    // a nest a run can walk is walked once: 20 links of 300 parts are 6000, and every citation through them holds
    fs.symlinkSync(names.slice(0, 20).join('/') + '/src', path.join(dir, 'k'), 'dir');
    const k1 = check(model(['k/api.js:2'])), k2 = check(model(Array.from({ length: 500 }, (_, i) => `k/api.js:${1 + i % 6}`)));
    assert.deepEqual([k1.status, k2.status], [['ok'], ['ok']]);
    assert.equal(k2.readlink, k1.readlink, 'and 500 citations through it read the links once');
    // a loop of links and a link out are said as they were, and a link into .git too
    fs.symlinkSync('loop-b', path.join(dir, 'loop-a')); fs.symlinkSync('loop-a', path.join(dir, 'loop-b')); fs.symlinkSync('../secret.txt', path.join(dir, 'out.txt')); fs.symlinkSync('.git', path.join(dir, 'meta'), 'dir');
    fs.symlinkSync('a/../a/../../secret.txt', path.join(dir, 'climb.txt'));
    const said = JSON.parse(run(['evidence', write(dir, model(['loop-a/x.js', 'out.txt:1', 'meta/config', 'climb.txt:1', 'code/api.js:2']))]).stdout).citations.map(c => [c.status, c.message]);
    assert.deepEqual(said, [['invalid', "'loop-a/x.js' cannot be resolved: it runs through a loop of symbolic links"], ['outside', "'out.txt' leads out of the repository (through a symbolic link)"],
      ['invalid', "'meta/config' leads into .git (through a symbolic link)"], ['outside', "'climb.txt' leads out of the repository (through a symbolic link)"], ['ok', 'the cited lines hold']]);
    // a target that climbs back out of a folder that is not there is looked at again from where it comes out: the links
    // after it are followed here and counted, and none is left in the place found for resolve to walk uncounted
    fs.symlinkSync('none/../' + names.join('/') + '/src', path.join(dir, 'back'), 'dir'); fs.symlinkSync('none/deeper/../../code', path.join(dir, 'back2'), 'dir');
    const back = check(model(Array.from({ length: 300 }, (_, i) => `back/api.js:${1 + i % 6}`))), back2 = check(model(['back2/api.js:2', 'none/api.js']));
    assert.deepEqual([back.status, back.resolve], [['unreadable'], 0], 'the nest behind none/.. is the same nest');
    assert.deepEqual([back2.status, back2.resolve], [['missing', 'ok'], 2]);
    // forty links inside one another are followed, and no more
    for (let i = 0; i < 45; i++) fs.symlinkSync(i ? `n${i - 1}` : 'src', path.join(dir, `n${i}`), 'dir');
    const deep = ['invalid', "'n40/api.js' cannot be resolved: it runs through more than 40 symbolic links inside one another"];
    for (const cited of [['n39/api.js:2', 'n40/api.js:2'], ['n40/api.js:2', 'n39/api.js:2', 'n40/api.js:2']]) { // whichever is met first
      const nest = JSON.parse(run(['evidence', write(dir, model(cited))]).stdout).citations.map(c => [c.status, c.message]);
      assert.deepEqual(nest, cited.map(c => c.startsWith('n39') ? ['ok', 'the cited lines hold'] : deep));
    }
    // (a link cited under a base that is itself links deep counts them too)
    const based = JSON.parse(run(['evidence', write(dir, model(['api.js:2'], null, { sourcesBase: 'n39' }))]).stdout).citations[0].status;
    assert.equal(based, 'ok');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test('one run checks models of several repositories: what it keeps of where a path leads is kept for the repository it was found in', () => {
  const { top, dir } = repo();
  try {
    const other = path.join(top, 'other'); fs.mkdirSync(path.join(other, 'src'), { recursive: true }); fs.mkdirSync(path.join(other, '.git'));
    fs.writeFileSync(path.join(other, 'src', 'api.js'), 'another file\n');
    const a = write(dir, model(['src/api.js:6'])), b = path.join(other, 'map.json'); fs.writeFileSync(b, JSON.stringify(model(['src/api.js:6'])));
    const got = report(run(['evidence', a, b])).citations.map(c => [path.basename(path.dirname(c.model)), c.status]);
    assert.deepEqual(got, [['repo', 'ok'], ['other', 'out-of-range']], 'the same path, cited by two models, is each repository\'s own file');
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

// a tracked file the working folder reaches by a path the system takes, whose whole path it does not: parts of 200
// characters down to within a few characters of the longest path. Returns the file's path from `dir`, or null where the
// longest path is not known or the tree cannot be made
function overlong(dir, model) {
  const build = `import os, sys
try:
    most = os.pathconf(".", "PC_PATH_MAX")
except (AttributeError, OSError, ValueError):
    sys.exit(3)
want, parts = most - 10 - len("/m.json"), []
while want > 0:
    n = min(200, want)
    parts.append("d" * n)
    want -= n + 1
rel = "/".join(parts)
try:
    os.makedirs(rel)
    open(rel + "/m.json", "w").write(sys.argv[1])
except OSError:
    sys.exit(3)
print(rel + "/m.json")`;
  const r = spawnSync(PY, ['-c', build, JSON.stringify(model)], { cwd: dir, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

test('a model whose whole path is longer than a path is here ends no run: matched by --models it is said and not read, named it is one line, and diff --base says it', t => {
  const { top, dir } = repo();
  try {
    if (process.platform === 'win32') return t.skip('paths are bounded another way here');
    const rel = overlong(dir, model('src/api.js:2'));
    if (!rel) return t.skip('no such path can be made here');
    write(dir, model('src/api.js:2'));
    const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.longpaths=true', ...a], { cwd: dir, encoding: 'utf8' });
    if (git('add', '-A').status !== 0 || git('commit', '-q', '-m', 'one').status !== 0) return t.skip('git does not take the path');
    const said = /^evidence: d{20}.*m\.json (lies under a folder the system cannot look at \(its whole path is longer than a path is here\)|has a path over 4096 characters or 256 parts): not read$/m;
    for (const more of [[], ['--root', dir]]) {
      const r = run(['evidence', '--models', '*.json', ...more, '--out', path.join(top, 'r.json'), '--markdown', path.join(top, 'r.md')], { cwd: dir, env: { GITHUB_ACTIONS: 'true' } });
      assert.doesNotMatch(r.stderr, /Traceback|OSError/);
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stderr, said); assert.match(r.stderr, /^evidence: 1 citation, 1 hold, 0 failed, 0 not checked$/m, 'the other model is checked');
      assert.match(r.stdout, /^::warning file=d{20}[^:]*m\.json,title=umlimator evidence::.*not read, so no citation of it is checked/m);
    }
    const named = run(['evidence', rel], { cwd: dir });
    assert.equal(named.status, 1); assert.doesNotMatch(named.stderr, /Traceback/); assert.equal(named.stderr.trim().split('\n').length, 1);
    // diff --base: the file changed since the base is one line of the summary, and the other model's change is still drawn
    spawnSync(PY, ['-c', 'import sys; open(sys.argv[1], "w").write(sys.argv[2])', rel, JSON.stringify(model('src/api.js:3'))], { cwd: dir }); write(dir, model('src/api.js:3', null, { title: 'now' }));
    const d = run(['diff', '--base', 'HEAD', '--out', path.join(top, 'dout'), '--models', '*.json'], { cwd: dir });
    assert.doesNotMatch(d.stderr, /Traceback|OSError/);
    const md = fs.readFileSync(path.join(top, 'dout', 'summary.md'), 'utf8');
    assert.match(md, /m\.json`\*\*: cannot be read: it cannot be looked at \(/); assert.match(md, /`map\.json`/);
  } finally { try { fs.rmSync(top, { recursive: true, force: true }); } catch { spawnSync('rm', ['-rf', top]); } }
});

test('a file --models matches more than 256 parts deep is said and not read, before the folders above it are looked at one by one', () => {
  const { top, dir } = repo();
  try {
    const deep = Array.from({ length: 260 }, () => 'a').join('/');
    fs.mkdirSync(path.join(dir, deep), { recursive: true }); fs.writeFileSync(path.join(dir, deep, 'm.json'), JSON.stringify(model('src/api.js:2')));
    write(dir, model('src/api.js:2'));
    if (spawnSync('git', ['add', '-A'], { cwd: dir }).status !== 0) return;
    const count = `import sys, os, json
sys.path.insert(0, sys.argv[1])
import umlimator_evidence as ev, argparse
n, real = [0], os.lstat
def lstat(*a, **k):
    n[0] += 1
    return real(*a, **k)
os.lstat = lstat
a = argparse.Namespace(models=[], git=["*.json"], root=None, strict=False, out=os.devnull, markdown=None)
try:
    ev.run_evidence(a)
finally:
    print(json.dumps({"lstat": n[0]}), file=sys.stderr)`;
    const r = spawnSync(PY, ['-c', count, ROOT], { cwd: dir, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '' } });
    assert.match(r.stderr, /^evidence: a\/a\/a\/.*\.\.\..*a\/m\.json has a path over 4096 characters or 256 parts: not read$/m);
    assert.match(r.stderr, /^evidence: 1 citation, 1 hold, 0 failed, 0 not checked$/m);
    assert.ok(JSON.parse(r.stderr.trim().split('\n').pop()).lstat < 100, 'none of its 260 folders is looked at: ' + r.stderr.trim().split('\n').pop());
    const named = run(['evidence', deep + '/m.json'], { cwd: dir });
    assert.equal(named.status, 1); assert.match(named.stderr.trim(), /^evidence: a\/a\/.* has a path over 4096 characters or 256 parts$/); assert.ok(named.stderr.length < 400);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});
