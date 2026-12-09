// The type pages (tools/types.mjs): one hand-authored model per diagram type, examples/types/<type>.json, rendered by the
// site job to examples/types/<type>.html. Each draws ONE comprehensive example of its type: its root and first view is
// the main view tools/types.json names, and its other views are the alternatives (the same example in a setting that
// cannot coexist with the main view), each under the main view. Every model validates with no error and lays out with no
// issue beyond its entry's allowance (0 unless the entry says why); every "shows" item says something.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { typeIds, spec, model, problems, groupOf } from '../tools/types.mjs';
import { types as galleryTypes } from '../tools/gallery.mjs';
import { validate, check, describe } from '../lib/umlimator-all.js';

const root = new URL('../', import.meta.url);
const S = spec();
const G = JSON.parse(readFileSync(new URL('tools/gallery.json', root), 'utf8'));
const ALL_SPECS = { ...S.types, ...(G.packTypes || {}) };
const TYPES = galleryTypes().map(t => t.id);
const PENDING = TYPES.filter(t => ALL_SPECS[t] && ALL_SPECS[t].pending);

test('all 181 explicit type pages (28 legacy + 153 modular pack types, covering 187 registered types + alias) have models and entries, and no map type exists', () => {
  assert.equal(typeIds().length, 28);
  assert.equal(TYPES.length, 181);
  assert.equal(new Set(TYPES).size, 181, 'each type in one domain, once');
  assert.ok(!TYPES.includes('map') && !ALL_SPECS.map, 'the map is no type: its example is an atlas\'s first layer');
  assert.deepEqual(Object.keys(ALL_SPECS).sort(), [...TYPES].sort(), 'tools/types.json + tools/gallery.json name each type once');
  assert.deepEqual(readdirSync(new URL('examples/types/', root)).filter(f => f.endsWith('.json') && !f.startsWith('.')).sort(), [...TYPES, 'strat-loop-venn-pyramid'].map(t => `${t}.json`).sort());
});

test('each of the 181 explicit type models matches its entry: name, text, title, intro, "shows" checklist, main view first & root, and alternatives', () => {
  assert.deepEqual(TYPES.flatMap(t => problems(t, model(t), ALL_SPECS[t])), []);
  for (const t of TYPES.filter(t => !PENDING.includes(t))) {
    const m = model(t), T = ALL_SPECS[t], ids = m.views.map(v => v.id);
    assert.equal(ids[0], T.main, `${t}: the main view is first`);
    assert.equal(m.root, T.main, `${t}: the page opens on the main view`);
    assert.equal(groupOf(m.views[0]), t, `${t}: the main view is of the type`);
    assert.deepEqual(ids.slice(1).sort(), T.alternatives.map(a => a.view).sort(), `${t}: every view but the main one is an alternative`);
    for (const a of T.alternatives) assert.ok(a.setting.length > 10, `${t}: alternative ${a.view} says what setting differs`);
    assert.ok(T.shows.length >= 3, `${t}: "shows" lists what the diagram demonstrates`);
    for (const s of T.shows) assert.match(s, /^[\x20-\x7e]+$/, `${t}: plain keyboard characters: ${s}`);
  }
});

test('every one of the 181 explicit type models (plus strat-loop-venn-pyramid alias) validates with no error, lays out within allowance, and produces describe() output', () => {
  for (const t of TYPES) {
    const m = model(t), T = ALL_SPECS[t];
    assert.deepEqual(validate(m).filter(p => p.level === 'error').map(p => `${p.path}: ${p.message}`), [], t);
    if (T.pending) continue;
    const got = m.views.flatMap(v => check(m, v.id).map(i => i.message));
    assert.ok(got.length <= (T.issues || 0), `${t}: ${got.join('; ')}`);
    assert.ok(describe(m, T.main).length > 0, `${t}: describe() non-empty`);
  }
  const aliasModel = model('strat-loop-venn-pyramid');
  assert.deepEqual(validate(aliasModel).filter(p => p.level === 'error'), [], 'strat-loop-venn-pyramid alias');
  assert.ok(describe(aliasModel, aliasModel.root).length > 0, 'strat-loop-venn-pyramid describe() non-empty');
});

// a type still pending keeps its old overview page until its comprehensive example replaces it; this reports them
test('no type is still pending its comprehensive example', { todo: PENDING.length ? `pending: ${PENDING.join(', ')}` : false }, () => {
  assert.deepEqual(PENDING, []);
});

// audit 53: a name given that is no type ended in an uncaught ENOENT and a Node stack trace; it is said in one line
test('tools/types.mjs says a name that is no type in one line, with the types, and exits 1', async () => {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['tools/types.mjs', 'uml-clas', 'uml-class', '--no-html'], { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr.trim(), new RegExp(`tools/types\\.mjs: no type uml-clas; the types: ${typeIds().join(', ')}$`));
  assert.match(r.stdout, /examples\/types\/uml-class\.json: ok/);
});

// audit 71: an option it does not know was dropped without a word, so a mistyped --no-html rendered every page named
test('tools/types.mjs refuses an option it does not know with exit 2, before it checks or renders anything', async () => {
  const { spawnSync } = await import('node:child_process');
  const { existsSync, statSync } = await import('node:fs');
  const page = new URL('../examples/types/uml-class.html', import.meta.url), was = existsSync(page) && statSync(page).mtimeMs;
  for (const args of [['--no-htm', 'uml-class'], ['uml-class', '--nohtml'], ['--no-html', '-n', 'uml-class'], ['--html=no', 'uml-class'], ['--']]) {
    const r = spawnSync(process.execPath, ['tools/types.mjs', ...args], { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
    const bad = args.find(a => a.startsWith('-') && a !== '--no-html');
    assert.deepEqual([r.status, r.stdout, r.stderr], [2, '', `tools/types.mjs: unknown option ${bad}; usage: node tools/types.mjs [--no-html] [type ...]\n`], String(args));
  }
  assert.equal(existsSync(page) && statSync(page).mtimeMs, was, 'no page was rendered');
});

