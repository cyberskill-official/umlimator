// An association read from XMI takes its direction from the order of its two ownedEnd elements, and a use case view reads
// that direction (an actor whose associations all come from use cases is a secondary actor, drawn after the subject). What
// docs/api/apply-and-commands.md and docs/diagrams/conformance/uml-use-case.md say of it is pinned here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/typed/draw.js';
import '../src/uml/usecase.js';
import { layout } from '../src/map/api.js';
import { readXmi } from '../src/readers/xmi.js';
import { writeXmi } from '../src/writers/xmi.js';

// a small library: two actors, three use cases, four associations, each written with the actor's end or the use case's end first
const LINES = [['a1', 'member', 'borrow'], ['a2', 'member', 'return'], ['a3', 'clerk', 'fine'], ['a4', 'member', 'fine']];
const xmi = first => `<?xml version="1.0" encoding="UTF-8"?>
<xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.omg.org/spec/UML/20131001">
 <uml:Model xmi:id="m" name="Library">
  <packagedElement xmi:type="uml:Actor" xmi:id="member" name="Member"/>
  <packagedElement xmi:type="uml:Actor" xmi:id="clerk" name="Clerk"/>
  <packagedElement xmi:type="uml:UseCase" xmi:id="borrow" name="Borrow a book"/>
  <packagedElement xmi:type="uml:UseCase" xmi:id="return" name="Return a book"/>
  <packagedElement xmi:type="uml:UseCase" xmi:id="fine" name="Pay a fine"/>
  ${LINES.map(([id, actor, useCase]) => `<packagedElement xmi:type="uml:Association" xmi:id="${id}">${(first === 'actor' ? [actor, useCase] : [useCase, actor]).map((t, i) => `<ownedEnd xmi:id="${id}e${i}" type="${t}"/>`).join('')}</packagedElement>`).join('\n  ')}
 </uml:Model>
</xmi:XMI>`;
const ends = m => m.edges.map(e => `${e.from}>${e.to}`);
// where each actor stands: before every use case, or after every one
const sides = m => { const g = layout(m, m.views[0].id), uc = g.nodes.filter(n => n.type === 'uml.UseCase'), lo = Math.min(...uc.map(n => n.x)), hi = Math.max(...uc.map(n => n.x + n.w));
  return Object.fromEntries(g.nodes.filter(n => n.type === 'uml.Actor').map(n => [n.id, n.x + n.w <= lo ? 'before' : n.x >= hi ? 'after' : 'among'])); };

test('readXmi takes an association\'s from and to from the order of its two ends, and the use case view it makes reads that direction', () => {
  const a = readXmi(xmi('actor')).model, u = readXmi(xmi('useCase')).model;
  assert.equal(a.views[0].diagram, 'uml.use-case');
  assert.deepEqual(ends(a), ['member>borrow', 'member>return', 'clerk>fine', 'member>fine']);
  assert.deepEqual(ends(u), ['borrow>member', 'return>member', 'fine>clerk', 'fine>member'], 'the first ownedEnd is the line\'s from');
  assert.deepEqual(sides(a), { member: 'before', clerk: 'before' });
  assert.deepEqual(sides(u), { member: 'after', clerk: 'after' }, 'a file that lists each use case\'s end first imports every actor as a secondary one');
});

test('"zones": false on the view, or zone "first" on an actor, keeps the actors of such a file together before the use cases', () => {
  const off = readXmi(xmi('useCase')).model; off.views[0].zones = false;
  assert.deepEqual(sides(off), { member: 'before', clerk: 'before' });
  const one = readXmi(xmi('useCase')).model; one.nodes.find(n => n.id === 'member').zone = 'first';
  assert.deepEqual(sides(one), { member: 'before', clerk: 'after' }, 'the actor told "first", and no other');
});

test('a model written to XMI and read back keeps each association\'s direction: the writer puts the from end first, which is why the reader takes that order', () => {
  for (const first of ['actor', 'useCase']) { const m = readXmi(xmi(first)).model, back = readXmi(writeXmi(m)).model;
    assert.deepEqual(ends(back), ends(m), `${first} end first`);
    assert.deepEqual(sides(back), sides(m), `${first} end first: the actors stand where they stood`); }
});
