// validate()'s diagnostic codes (src/map/codes.js): each problem's code, ids and fix; the new warnings; strict; the table
// in docs/api/apply-and-commands.md, written from the source
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validate } from '../lib/umlimator-all.js';
import { CODES, KEYS } from '../src/map/codes.js';
import { codesTable, pageWithTable, typeRules } from '../tools/validation-codes.mjs';

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const FIXTURES = read('./fixtures/validate-codes.json');
const codes = (m, strict) => validate(m, { strict }).map(p => p.code).sort();

test('each broken fixture model says exactly its codes, each problem with a path, ids and a fix', () => {
  assert.ok(FIXTURES.length >= 30, `${FIXTURES.length} fixtures`);
  for (const f of FIXTURES) {
    assert.deepEqual(codes(f.model, !!f.strict), [...f.codes].sort(), f.name);
    for (const p of validate(f.model, { strict: !!f.strict })) {
      assert.equal(typeof p.path, 'string', f.name); assert.ok(Array.isArray(p.ids), f.name);
      assert.ok(typeof p.fix === 'string' && p.fix.length > 10 && !p.fix.includes('undefined'), `${f.name}: ${p.fix}`);
    }
  }
});

test('the ids name the line and the end that is missing, and a slip gets a "did you mean"', () => {
  const [end] = validate(FIXTURES[0].model);
  assert.deepEqual([end.code, end.path, end.ids, end.message], ['edge-unknown-end', 'edges[0].to', ['e1', 'ghost'], '"ghost" is neither a card nor a box']);
  const fix = m => validate(m).map(p => p.fix).join(' ');
  assert.match(fix({ nodes: [{ id: 'a', labl: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] }), /rename it to "label"/);
  assert.match(fix({ nodes: [{ id: 'a', kind: 'databse' }], views: [{ id: 'v', nodeIds: ['a'] }] }), /Did you mean "database"/);
  assert.match(fix({ schemaVersion: 2, nodes: [], views: [{ id: 'v', diagram: 'uml.sequense', nodeIds: [] }] }), /Did you mean "uml.sequence"/);
  assert.match(fix({ nodes: [], views: [{ id: 'v', diagram: 'uml.class', nodeIds: [] }] }), /Add "schemaVersion": 2 to the model, and use the diagram type "uml.class"/);
});

test('strict says the strict codes as errors and leaves every other warning a warning', () => {
  const m = { nodes: [{ id: 'a', labl: 'A', kind: 'databse' }, { id: 'b' }], edges: [{ from: 'box', to: 'box' }], views: [{ id: 'v', nodeIds: ['a'], containers: [{ id: 'box', nodeIds: ['a'] }] }] };
  const lax = validate(m), strict = validate(m, { strict: true });
  assert.deepEqual(lax.map(p => [p.code, p.level]), [['unknown-kind', 'warning'], ['edge-self-loop', 'warning'], ['unknown-property', 'warning']]);
  assert.deepEqual(strict.map(p => [p.code, p.level]), [['unknown-kind', 'error'], ['edge-self-loop', 'warning'], ['unknown-property', 'error'], ['node-not-shown', 'error']]);
  assert.deepEqual(strict.slice(0, 3).map(p => p.message), lax.map(p => p.message));
});

test('no problem validate() says of the broken fixtures or the fixture models is unclassified, and every code is in the table with a fix', () => {
  const known = new Set([...CODES.map(c => c.code), ...typeRules()]);
  // a test pins its own models in tests/fixtures/, never examples/ (tests/showcase.test.mjs)
  const dir = new URL('./fixtures/', import.meta.url), models = [...FIXTURES.map(f => f.model), ...readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.json'))
    .map(f => { try { return JSON.parse(readFileSync(new URL(f, dir), 'utf8')); } catch { return null; } }).filter(m => m && typeof m === 'object' && Array.isArray(m.nodes))];
  for (const m of models) for (const p of validate(m)) assert.ok(known.has(p.code) && p.code !== 'unclassified', `${p.code}: ${p.message}`);
  for (const c of CODES) assert.ok(c.fix && c.level, c.code);
  // every code src/ writes as a literal is a code of the table (apply() throws with one)
  const src = new URL('../src/', import.meta.url);
  for (const f of readdirSync(src, { recursive: true }).filter(f => f.endsWith('.js')))
    for (const [, code] of readFileSync(new URL(f, src), 'utf8').matchAll(/\bcode = '([a-z0-9-]+)'|\bcode: '([a-z0-9-]+)'/g)) if (code) assert.ok(known.has(code), `${f}: ${code}`);
});

test('the codes table in docs/api/apply-and-commands.md is the one the source writes (node tools/validation-codes.mjs)', () => {
  const page = readFileSync(new URL('../docs/api/apply-and-commands.md', import.meta.url), 'utf8');
  assert.ok(page === pageWithTable(page), 'the table is stale: run node tools/validation-codes.mjs');
  const table = codesTable(); for (const c of CODES) assert.ok(table.includes(`\`${c.code}\``), c.code);
});

test('the fields validate() knows are the schema\'s, and the few it reads that the schema leaves out', () => {
  const s = read('../lib/umlimator.schema.json'), extra = { model: ['meta'], node: ['w', 'h'], view: ['props', 'description', 'cardSteps'] };
  const of = { model: s.properties, node: s.$defs.node.properties, edge: s.$defs.edge.properties, view: s.$defs.view.properties, container: s.$defs.container.properties };
  for (const [k, props] of Object.entries(of)) assert.deepEqual([...KEYS[k]].sort(), [...Object.keys(props), ...(extra[k] || [])].sort(), k);
});
