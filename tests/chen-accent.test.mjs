// data.chen-er: a relationship's diamond and a plain attribute's oval carry no mark Chen's notation has none for. Each drew a
// 2 px filled dot (the diamond in its top corner, the oval at its left end) as its accent: it is now the shape's own
// outline, not painted at rest, as accentRing draws it. The marks that are notation stay: a key's underline, the second
// outline of a multivalued attribute, a weak entity and an identifying relationship.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/packs/data.js';
import { layout } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { SHAPE } from '../src/draw/shapes.js';

const N = (id, type, label) => ({ id, type, label });
const model = { schemaVersion: 2, nodes: [N('reader', 'chen.Entity', 'Reader'), N('card', 'chen.KeyAttribute', 'cardNo'), N('name', 'chen.Attribute', 'name'), N('age', 'chen.DerivedAttribute', 'age'),
  N('mails', 'chen.MultivaluedAttribute', 'emails'), N('borrows', 'chen.Relationship', 'borrows'), N('book', 'chen.Entity', 'Book'), N('holds', 'chen.IdentifyingRelationship', 'holds'), N('copy', 'chen.WeakEntity', 'Copy')],
  edges: [['reader', 'card'], ['reader', 'name'], ['reader', 'age'], ['reader', 'mails']].map(([from, to], i) => ({ id: `a${i}`, type: 'chen.AttrLink', from, to }))
    .concat([['reader', 'borrows'], ['borrows', 'book'], ['book', 'holds'], ['holds', 'copy']].map(([from, to], i) => ({ id: `r${i}`, type: 'chen.Link', from, to }))),
  views: [{ id: 'v', diagram: 'data.chen-er', nodeIds: ['reader', 'card', 'name', 'age', 'mails', 'borrows', 'book', 'holds', 'copy'] }] };
const g = layout(model, 'v'), drawn = id => { const n = g.byId[id]; return SHAPE[n.shape].draw(n); };
// what is painted at rest besides the body, its mask and the text: every other element that is not stroke-opacity 0
const marks = s => [...s.matchAll(/<(circle|path|ellipse|rect)\b[^>]*>/g)].map(m => m[0]).filter(t => !/class="n-(mask|body)"/.test(t) && !/stroke-opacity="0"/.test(t));

test('the model is one the view reads: no problem, and every line drawn', () => {
  assert.deepEqual(validate(model), []);
  assert.equal(g.edges.length, model.edges.length);
});

test('a relationship and a plain or derived attribute paint no dot: their accent is their own outline, unpainted', () => {
  for (const id of ['borrows', 'name', 'age']) { const s = drawn(id);
    assert.deepEqual(marks(s), [], `${id}: nothing painted but its body`);
    assert.doesNotMatch(s, /<circle/, `${id}: no dot`);
    assert.match(s, /<path d="M[^"]+Z" class="n-det n-accent n-own" fill="transparent" stroke="[^"]+" stroke-opacity="0"\/>/, `${id}: its outline as its accent`); }
});

test('the marks that are Chen\'s notation are still painted', () => {
  assert.equal(marks(drawn('card')).length, 1, 'a key attribute: its underline');
  assert.match(drawn('card'), /text-decoration="underline"/);
  for (const id of ['mails', 'holds', 'copy']) assert.ok(marks(drawn(id)).some(t => /fill="none" stroke="[^"]+" stroke-width="1\.[12]" class="n-accent"/.test(t)), `${id}: its second outline`);
});
