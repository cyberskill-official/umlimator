// An association read from XMI takes its direction from the order of its two ownedEnd elements, and a use case view reads
// that direction (an actor whose associations all come from use cases is a secondary actor, drawn after the subject). What
// docs/api/apply-and-commands.md and docs/diagrams/conformance/uml-use-case.md say of it is pinned here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/typed/draw.js';
import '../src/uml/usecase.js';
import { layout } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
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

// a model with a subject, as the type page draws one: the use cases stand in it, an include and an extend join two of them,
// and the extend names an extension point of the extended use case and holds a condition
const LOANS = () => ({ schemaVersion: 2, title: 'Loans', root: 'v',
  nodes: [{ id: 'member', type: 'uml.Actor', label: 'Member' }, { id: 'clerk', type: 'uml.Actor', label: 'Clerk' }, { id: 'student', type: 'uml.Actor', label: 'Student' },
    { id: 'library', type: 'uml.Subject', label: 'Library' },
    { id: 'borrow', type: 'uml.UseCase', label: 'Borrow a book', parent: 'library', members: [{ id: 'borrow.overdue', type: 'uml.ExtensionPoint', label: 'overdue' }] },
    { id: 'sign-in', type: 'uml.UseCase', label: 'Sign in', parent: 'library' }, { id: 'fine', type: 'uml.UseCase', label: 'Pay a fine', parent: 'library' }],
  edges: [{ id: 'a1', type: 'uml.Association', from: 'member', to: 'borrow' }, { id: 'a2', type: 'uml.Association', from: 'fine', to: 'clerk' },
    { id: 'g1', type: 'uml.Generalization', from: 'student', to: 'member' }, { id: 'i1', type: 'uml.Include', from: 'borrow', to: 'sign-in' }, { id: 'i2', type: 'uml.Include', from: 'fine', to: 'sign-in', label: 'first & "always"' },
    { id: 'x1', type: 'uml.Extend', from: 'fine', to: 'borrow', label: 'when late', props: { extensionPoints: ['borrow.overdue'], condition: 'the book is late & "lost"' } }],
  views: [{ id: 'v', diagram: 'uml.use-case', nodeIds: ['member', 'clerk', 'student', 'library', 'borrow', 'sign-in', 'fine'] }] });
const shape = m => ({ nodes: m.nodes.map(n => [n.id, n.type, n.label, n.parent || '', (n.members || []).map(x => [x.id, x.type, x.label])]).sort(),
  edges: m.edges.map(e => [e.id, e.type, e.from, e.to, e.label || '', e.props || null]).sort() });

test('a use case model with a subject is written to XMI and read back: the subject and its use cases, each line with its type, direction and label, an extend with its points and condition', () => {
  const m = LOANS(), xml = writeXmi(m), r = readXmi(xml), back = r.model;
  assert.deepEqual(validate(m), [], 'the model is one the use case diagram takes');
  assert.deepEqual(r.report, []);
  assert.equal(back.views[0].diagram, 'uml.use-case');
  assert.deepEqual(shape(back), shape(m));
  assert.deepEqual(validate(back), [], 'what is read back breaks no rule: an extend names its extension point');
  assert.deepEqual(sides(back), sides(m), 'the actors stand where they stood');
  assert.equal(writeXmi(back), xml.replace('xmi:id="v" name="Loans"', `xmi:id="${back.root}" name="Loans"`), 'and it is written as it was, but for the model\'s own id');
  // as UML owns them: an include and an extend inside their use case, a use case inside its subject, never as an association
  assert.match(xml, /<packagedElement xmi:type="uml:Class" xmi:id="library" name="Library">\s*<packagedElement xmi:type="uml:UseCase" xmi:id="borrow"/);
  assert.match(xml, /<extensionPoint xmi:type="uml:ExtensionPoint" xmi:id="borrow\.overdue" name="overdue" \/>/);
  assert.match(xml, /<include xmi:type="uml:Include" xmi:id="i1" addition="sign-in" \/>/);
  assert.match(xml, /<include xmi:type="uml:Include" xmi:id="i2" name="first &amp; &quot;always&quot;" addition="sign-in" \/>/, 'a line\'s label is its name');
  assert.match(xml, /<extend xmi:type="uml:Extend" xmi:id="x1" name="when late" extendedCase="borrow" extensionLocation="borrow\.overdue">\s*<condition xmi:type="uml:Constraint" xmi:id="x1-cond">\s*<specification xmi:type="uml:LiteralString" xmi:id="x1-spec" value="the book is late &amp; &quot;lost&quot;" \/>/);
  assert.equal((xml.match(/uml:Association/g) || []).length, 2, 'the two associations, and no include or extend written as one');
});

test('two extension points of one name are two when read back, and an extend at several points names each of them', () => {
  // a use case with three extension points, two of them named "pay", and an extend taken at the second "pay" and at "ship"
  const m = { schemaVersion: 2, root: 'v', nodes: [{ id: 'shop', type: 'uml.Subject', label: 'Shop' },
    { id: 'buy', type: 'uml.UseCase', label: 'Buy', parent: 'shop', members: [{ id: 'buy.pay', type: 'uml.ExtensionPoint', label: 'pay' }, { id: 'buy.ship', type: 'uml.ExtensionPoint', label: 'ship' }, { id: 'buy.pay2', type: 'uml.ExtensionPoint', label: 'pay' }] },
    { id: 'gift', type: 'uml.UseCase', label: 'Wrap as a gift', parent: 'shop' }],
  edges: [{ id: 'x1', type: 'uml.Extend', from: 'gift', to: 'buy', props: { extensionPoints: ['buy.pay2', 'buy.ship'], condition: 'the buyer asks' } }], views: [{ id: 'v', diagram: 'uml.use-case', nodeIds: ['shop', 'buy', 'gift'] }] };
  // validate() warns of the two names and finds nothing else, before and after
  assert.deepEqual(validate(m).map(p => [p.level, p.rule]), [['warning', 'point-names']]);
  const xml = writeXmi(m), r = readXmi(xml), buy = r.model.nodes.find(n => n.label === 'Buy'), x = r.model.edges.find(e => e.type === 'uml.Extend');
  assert.match(xml, /<extend xmi:type="uml:Extend" xmi:id="x1" extendedCase="buy" extensionLocation="buy\.pay2 buy\.ship">/);
  assert.deepEqual(r.report, []); assert.deepEqual(validate(r.model).map(p => [p.level, p.rule]), [['warning', 'point-names']]);
  assert.deepEqual(buy.members.map(p => p.label), ['pay', 'ship', 'pay']);
  assert.equal(new Set(buy.members.map(p => p.id)).size, 3, 'each has an id of its own');
  // the extend names the third point and the second, in the order written: not the first "pay"
  assert.deepEqual(x.props.extensionPoints, [buy.members[2].id, buy.members[1].id]);
  assert.equal(x.props.condition, 'the buyer asks');
  // read once, the model is written and read back as it is
  assert.deepEqual(readXmi(writeXmi(r.model)).model, r.model);
});

test('readXmi reads a subject as another tool writes one: ownedUseCase children with no xmi:type, an extend\'s points as children and its condition as a body', () => {
  const file = `<?xml version="1.0" encoding="UTF-8"?>
<xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.omg.org/spec/UML/20131001">
 <uml:Model xmi:id="m" name="Library">
  <packagedElement xmi:type="uml:Actor" xmi:id="member" name="Member"/>
  <packagedElement xmi:type="uml:Class" xmi:id="lib" name="Library">
   <ownedAttribute xmi:id="lib-name" name="name"/>
   <ownedUseCase xmi:id="fine" name="Pay a fine">
    <extend xmi:id="x1" extendedCase="borrow"><extensionLocation xmi:idref="p1"/><extensionLocation xmi:idref="gone"/>
     <condition xmi:id="c1"><specification xmi:type="uml:OpaqueExpression" xmi:id="s1"><body> the book is late </body></specification></condition></extend>
    <extend xmi:id="x2" extendedCase="nowhere"/>
   </ownedUseCase>
   <ownedUseCase xmi:id="borrow" name="Borrow a book"><extensionPoint xmi:id="p1" name="overdue"/><include xmi:id="i1" addition="sign"/></ownedUseCase>
   <ownedMember xmi:type="uml:UseCase" xmi:id="sign" name="Sign in"/>
   <ownedUseCase xmi:id="renew" name="Renew">
    <extend xmi:id="x3" name="if due" extendedCase="borrow"><condition xmi:id="c3"><specification xmi:id="s3" body="it is due"/></condition></extend>
    <extend xmi:id="x4" extendedCase="sign" extensionLocation="gone"/>
   </ownedUseCase>
  </packagedElement>
  <packagedElement xmi:type="uml:Class" xmi:id="kiosk" name="Kiosk"><ownedUseCase xmi:id="scan" name="Scan"/></packagedElement>
  <packagedElement xmi:type="uml:Component" xmi:id="desk" name="Desk"><packagedElement xmi:type="uml:UseCase" xmi:id="ask" name="Ask"/></packagedElement>
  <packagedElement xmi:type="uml:Class" xmi:id="book" name="Book"><packagedElement xmi:type="uml:Class" xmi:id="page" name="Page"/><include xmi:id="i9" addition="borrow"/><extend xmi:id="x9" extendedCase="borrow"/><extensionPoint xmi:id="p9" name="odd"/></packagedElement>
  <packagedElement xmi:type="uml:Association" xmi:id="a1"><ownedEnd xmi:id="a1a" type="member"/><ownedEnd xmi:id="a1b" type="borrow"/></packagedElement>
 </uml:Model>
</xmi:XMI>`;
  const { model: m, report } = readXmi(file);
  assert.deepEqual(report, [{ line: '', status: 'skipped', message: 'Book holds 1 element that is not read, with the lines to it: only a package and a class that holds a use case are read with what they hold' },
    { line: '', status: 'weakened', message: 'the file is read as a use case model, and its view does not show the members of Library' }]);
  assert.deepEqual(m.nodes.map(n => `${n.id}:${n.type}${n.parent ? '<' + n.parent : ''}`),
    ['member:uml.Actor', 'lib:uml.Subject', 'fine:uml.UseCase<lib', 'borrow:uml.UseCase<lib', 'sign:uml.UseCase<lib', 'renew:uml.UseCase<lib', 'kiosk:uml.Subject', 'scan:uml.UseCase<kiosk', 'desk:uml.Component', 'ask:uml.UseCase', 'book:uml.Class'],
    'a class that holds use cases is their subject; a use case in another kind of classifier stands beside it; a class in a class is not read, as before');
  assert.deepEqual(m.nodes.find(n => n.id === 'lib').members.map(x => x.label), ['name'], 'the subject keeps its own members');
  assert.deepEqual(m.nodes.find(n => n.id === 'borrow').members, [{ id: 'borrow.overdue', type: 'uml.ExtensionPoint', label: 'overdue' }]);
  assert.equal(m.nodes.find(n => n.id === 'book').members, undefined, 'an extension point a class holds is no member of it');
  assert.deepEqual(m.edges.map(e => [e.id, e.type, e.from, e.to, e.props || null]), [
    ['x1', 'uml.Extend', 'fine', 'borrow', { extensionPoints: ['borrow.overdue'], condition: 'the book is late' }], // the point by its member's id, though it is read after the extend; one that names nothing is left out
    ['i1', 'uml.Include', 'borrow', 'sign', null],
    ['x3', 'uml.Extend', 'renew', 'borrow', { condition: 'it is due' }], // a condition as a body attribute
    ['x4', 'uml.Extend', 'renew', 'sign', null], // its one point names nothing: no props are left
    ['a1', 'uml.Association', 'member', 'borrow', null]], 'an extend to a use case that is not there, and an include or an extend a class holds, are not lines');
  assert.equal(m.edges.find(e => e.id === 'x3').label, 'if due');
  assert.equal(m.views[0].diagram, 'uml.use-case');
});

test('a subject inside a subject is read back with its use cases and the lines to them, and what a subject with no use case holds is said in the report', () => {
  const m = { nodes: [
    { id: 'outer', type: 'uml.Subject', label: 'Outer' }, { id: 'inner', type: 'uml.Subject', label: 'Inner', parent: 'outer' },
    { id: 'run', type: 'uml.UseCase', label: 'Run', parent: 'inner' }, { id: 'who', type: 'uml.Actor', label: 'Who' },
    { id: 'lone', type: 'uml.Subject', label: 'Lone' }, { id: 'in', type: 'uml.Actor', label: 'In', parent: 'lone' }, { id: 'also', type: 'uml.Actor', label: 'Also', parent: 'lone' }],
    edges: [{ id: 'a', type: 'uml.Association', from: 'who', to: 'run' }, { id: 'b', type: 'uml.Association', from: 'in', to: 'run' }], views: [] };
  const { model: back, report } = readXmi(writeXmi(m));
  assert.deepEqual(back.nodes.map(n => `${n.id}:${n.type}${n.parent ? '<' + n.parent : ''}`), ['outer:uml.Subject', 'inner:uml.Subject<outer', 'run:uml.UseCase<inner', 'who:uml.Actor', 'lone:uml.Class']);
  assert.deepEqual(back.edges.map(e => `${e.id}:${e.from}>${e.to}`), ['a:who>run']);
  assert.deepEqual(report, [{ line: '', status: 'skipped', message: 'Lone holds 2 elements that are not read, with the lines to them: only a package and a class that holds a use case are read with what they hold' }]);
  // classes inside one another as deep as a file goes are each asked once whether they hold a use case
  const deep = n => `<?xml version="1.0"?><xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.omg.org/spec/UML/20131001"><uml:Model xmi:id="m" name="M">${Array.from({ length: n }, (_, i) => `<packagedElement xmi:type="uml:Class" xmi:id="c${i}" name="C${i}">`).join('')}<packagedElement xmi:type="uml:UseCase" xmi:id="u" name="U"/>${'</packagedElement>'.repeat(n)}</uml:Model></xmi:XMI>`;
  const nest = readXmi(deep(300));
  assert.deepEqual([nest.model.nodes.length, nest.model.nodes[300].parent, nest.model.nodes[299].type, nest.report], [301, 'c299', 'uml.Subject', []]);
  // deeper than a call stack goes: classes and packages, with a use case at the bottom and with none
  const far = readXmi(deep(6000));
  assert.deepEqual([far.model.nodes.length, far.model.nodes[6000].parent, far.report], [6001, 'c5999', []]);
  const bare = readXmi(deep(6000).replace('<packagedElement xmi:type="uml:UseCase" xmi:id="u" name="U"/>', ''));
  assert.deepEqual([bare.model.nodes.map(n => n.id), bare.report.length], [['c0'], 1], 'with no use case the top class is read, as it was, and its one class is counted');
  const packs = readXmi(deep(6000).replaceAll('xmi:type="uml:Class"', 'xmi:type="uml:Package"'));
  assert.deepEqual([packs.model.nodes.length, packs.report], [6001, []]);
  // and what was read is written again: the writer emits a nest from a list too, each level two spaces further in for a
  // hundred levels and no further (so the text grows with the nodes, not with their square), and it reads back the same
  for (const read of [far, packs]) { const text = writeXmi(read.model), again = readXmi(text).model;
    assert.ok(text.length < 4e6, `6001 nodes are written in ${text.length} characters`);
    assert.equal(Math.max(...text.split('\n').map(l => l.length - l.trimStart().length)), 200);
    assert.deepEqual(again.nodes.map(n => [n.id, n.type, n.parent]), read.model.nodes.map(n => [n.id, n.type, n.parent])); }
  // a class is a subject for the use cases of a class inside it, not for those of another kind of holder inside it
  const mixed = readXmi(`<?xml version="1.0"?><xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.omg.org/spec/UML/20131001"><uml:Model xmi:id="m" name="M">
   <packagedElement xmi:type="uml:Class" xmi:id="shell" name="Shell"><packagedElement xmi:type="uml:Component" xmi:id="part" name="Part"><packagedElement xmi:type="uml:UseCase" xmi:id="run" name="Run"/></packagedElement></packagedElement></uml:Model></xmi:XMI>`);
  assert.deepEqual([mixed.model.nodes.map(n => `${n.id}:${n.type}`), mixed.report.map(r => r.message.slice(0, 22))], [['shell:uml.Class'], ['Shell holds 1 element ']]);
});

test('a class inside a class as UML names it (nestedClassifier) is read as one written as a packagedElement is: a subject with its use case, or counted in the report', () => {
  const file = `<?xml version="1.0"?><xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.omg.org/spec/UML/20131001"><uml:Model xmi:id="m" name="M">
  <packagedElement xmi:type="uml:Actor" xmi:id="who" name="Who"/>
  <packagedElement xmi:type="uml:Class" xmi:id="outer" name="Outer"><nestedClassifier xmi:type="uml:Class" xmi:id="inner" name="Inner"><ownedUseCase xmi:id="run" name="Run"/></nestedClassifier></packagedElement>
  <packagedElement xmi:type="uml:Class" xmi:id="plain" name="Plain"><nestedClassifier xmi:type="uml:Class" xmi:id="part" name="Part"/></packagedElement>
  <packagedElement xmi:type="uml:Association" xmi:id="a1"><ownedEnd xmi:id="a1a" type="who"/><ownedEnd xmi:id="a1b" type="run"/></packagedElement>
  <packagedElement xmi:type="uml:Association" xmi:id="a2"><ownedEnd xmi:id="a2a" type="who"/><ownedEnd xmi:id="a2b" type="part"/></packagedElement>
 </uml:Model></xmi:XMI>`;
  const { model: m, report } = readXmi(file);
  assert.deepEqual(m.nodes.map(n => `${n.id}:${n.type}${n.parent ? '<' + n.parent : ''}`), ['who:uml.Actor', 'outer:uml.Subject', 'inner:uml.Subject<outer', 'run:uml.UseCase<inner', 'plain:uml.Class']);
  assert.deepEqual(m.edges.map(e => `${e.id}:${e.from}>${e.to}`), ['a1:who>run']);
  assert.deepEqual(report, [{ line: '', status: 'skipped', message: 'Plain holds 1 element that is not read, with the lines to it: only a package and a class that holds a use case are read with what they hold' }]);
});

test('writeXmi writes an include or an extend that does not join two use cases as it always did, and readXmi reads no include or extend outside a use case', () => {
  const m = LOANS(); m.edges.push({ id: 'odd', type: 'uml.Include', from: 'member', to: 'borrow' });
  const xml = writeXmi(m);
  assert.match(xml, /<packagedElement xmi:type="uml:Association" xmi:id="odd">/);
  assert.equal(readXmi(xml).model.edges.find(e => e.id === 'odd').type, 'uml.Association');
  // an extend with no point and no condition is one element with no content, and is read back with no props
  const bare = LOANS(); delete bare.edges.find(e => e.id === 'x1').props;
  assert.match(writeXmi(bare), /<extend xmi:type="uml:Extend" xmi:id="x1" name="when late" extendedCase="borrow" \/>/);
  // an extend names the extension points the file holds, and nothing else: one that is not there, a use case, a number
  const loose = LOANS(); loose.edges.find(e => e.id === 'x1').props.extensionPoints = ['borrow.gone', 'borrow.overdue', 'sign-in', 7];
  assert.match(writeXmi(loose), /xmi:id="x1" name="when late" extendedCase="borrow" extensionLocation="borrow\.overdue">/);
  // (a member of another kind is no extension point: a use case's attribute named as one)
  const attr = LOANS(); attr.nodes.find(n => n.id === 'borrow').members.push({ id: 'borrow.count', type: 'uml.Property', label: 'count' }); attr.edges.find(e => e.id === 'x1').props.extensionPoints = ['borrow.count', 'borrow.overdue'];
  assert.match(writeXmi(attr), /xmi:id="x1" name="when late" extendedCase="borrow" extensionLocation="borrow\.overdue">/);
  const none = LOANS(); none.edges.find(e => e.id === 'x1').props = { extensionPoints: ['borrow.gone', 'sign-in'] };
  assert.match(writeXmi(none), /xmi:id="x1" name="when late" extendedCase="borrow" \/>/);
  assert.equal(readXmi(writeXmi(bare)).model.edges.find(e => e.id === 'x1').props, undefined);
});

test('a node whose id is the empty string is written once, as any node with no parent is', () => {
  // the nodes with no parent were kept under the key '', so this node was a child of itself and the writer never ended
  const m = { schemaVersion: 2, nodes: [{ id: '', type: 'uml.Class', label: 'A' }, { id: 'b', type: 'uml.Class', label: 'B' }, { id: 'c', type: 'uml.Class', label: 'C', parent: 'b' }], edges: [], views: [] };
  const text = writeXmi(m), named = n => (text.match(new RegExp(`<packagedElement [^>]*name="${n}"`, 'g')) || []).length;
  assert.deepEqual([named('A'), named('B'), named('C')], [1, 1, 1]);
  assert.ok(text.indexOf('name="B"') < text.indexOf('name="C"') && text.length < 4000, 'C inside B, and nothing twice');
});

test('a node whose parent is an id the view lists but no node has is written at the top', () => {
  const m = { schemaVersion: 2, nodes: [{ id: 'a', type: 'uml.Class', label: 'A', parent: 'ghost' }], edges: [], views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['a', 'ghost'] }] };
  assert.equal((writeXmi(m, 'v').match(/<packagedElement [^>]*name="A"/g) || []).length, 1);
});


test('a use case a class or a component holds does not turn a class or a component model into a use case model: it is left out, and the report says so', () => {
  // one <ownedUseCase> made the whole file a use case view: no compartment and no dependency was drawn, and nothing said so
  const file = body => readXmi(`<xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.omg.org/spec/UML/20131001"><uml:Model xmi:id="m" name="Shop">${body}</uml:Model></xmi:XMI>`);
  const uc = '<ownedUseCase xmi:type="uml:UseCase" xmi:id="uc" name="Place order"/>';
  const classes = u => `<packagedElement xmi:type="uml:Class" xmi:id="Order" name="Order"><ownedAttribute xmi:id="o1" name="total"/>${u}<generalization xmi:id="g" general="Doc"/></packagedElement><packagedElement xmi:type="uml:Class" xmi:id="Doc" name="Document"/><packagedElement xmi:type="uml:Enumeration" xmi:id="St" name="Status"/><packagedElement xmi:type="uml:Dependency" xmi:id="d" client="Order" supplier="St"/>`;
  const parts = u => `<packagedElement xmi:type="uml:Component" xmi:id="Api" name="Shop API">${u}</packagedElement><packagedElement xmi:type="uml:Component" xmi:id="Pay" name="Payments"/><packagedElement xmi:type="uml:Dependency" xmi:id="d" client="Api" supplier="Pay"/>`;
  for (const [body, diagram, holder] of [[classes, 'uml.class', 'Order'], [parts, 'uml.component', 'Shop API']]) {
    const got = file(body(uc));
    assert.equal(got.model.views[0].diagram, diagram);
    assert.deepEqual(got.model, file(body('')).model, 'the model is the one the file without the use case gives');
    assert.deepEqual(got.report.map(r => r.message), [`${holder} holds 1 element that is not read, with the lines to it: the file is read as a model of classes, and only a use case model is read with the use cases a class holds`]);
  }
  const el = (type, id, more = '') => `<packagedElement xmi:type="uml:${type}" xmi:id="${id}" name="${id}"${more.startsWith('<') ? `>${more}</packagedElement>` : `${more}/>`}`;
  const assoc = (id, a, b) => el('Association', id, `<ownedEnd xmi:id="${id}1" type="${a}"/><ownedEnd xmi:id="${id}2" type="${b}"/>`), dep = (id, a, b) => el('Dependency', id, ` client="${a}" supplier="${b}"`);
  const two = `<ownedUseCase xmi:id="uc" name="Place order"><include xmi:id="i" addition="u2"/></ownedUseCase><ownedUseCase xmi:id="u2" name="Refund"/>`;
  const subject = `<packagedElement xmi:type="uml:Class" xmi:id="Shop" name="Shop">${uc}<ownedUseCase xmi:id="u2" name="Refund"/></packagedElement>`;
  // what a use case view cannot draw makes it a class model, with an actor or a line to a use case too: a compartment, a dependency
  for (const body of [classes(two), classes(uc) + el('Actor', 'Shopper'), classes(uc) + el('Actor', 'Shopper') + assoc('a', 'Shopper', 'uc'), subject + el('Class', 'Line') + dep('d', 'Shop', 'Line'),
    subject + el('Class', 'Line', '<ownedAttribute xmi:id="q" name="qty"/>') + el('Actor', 'Shopper') + assoc('a', 'Shopper', 'uc')]) {
    const got = file(body);
    assert.equal(got.model.views[0].diagram, 'uml.class', body);
    assert.ok(!got.model.nodes.some(n => n.type === 'uml.UseCase' || n.type === 'uml.Subject'), body);
    assert.equal(got.report.length, 1, body);
  }
  // a line with something at an end is one too: a diamond, a multiplicity, a role, an arrow (a use case view draws a bare line)
  const ends = (id, a, b, more) => el('Association', id, `<ownedEnd xmi:id="${id}1" type="${a}"/><ownedEnd xmi:id="${id}2" type="${b}" ${more}`);
  for (const more of ['aggregation="composite"/>', 'name="lines"/>', 'isNavigable="true"/>', '><lowerValue xmi:type="uml:LiteralInteger" xmi:id="lo" value="0"/><upperValue xmi:type="uml:LiteralUnlimitedNatural" xmi:id="up" value="*"/></ownedEnd>']) {
    const m = file(subject + el('Class', 'Line') + ends('e', 'Shop', 'Line', more) + el('Actor', 'Shopper') + assoc('a', 'Shopper', 'uc')).model;
    assert.equal(m.views[0].diagram, 'uml.class', more);
    assert.ok(Object.keys(m.edges.find(e => e.id === 'e').props.ends.to).length, more);
  }
  // still a use case model: a subject and its use cases, beside a plain class (writeXmi writes a comment as one, and its link as an
  // association), under another subject, or with a line to a use case. What its view leaves out of the classes is reported
  const shopper = el('Actor', 'Shopper') + assoc('a', 'Shopper', 'uc'), member = '<ownedAttribute xmi:id="k" name="place"/>';
  for (const [more, unseen] of [[''], [el('Class', 'n')], [el('Class', 'n') + assoc('a', 'n', 'Shop')], [el('Class', 'n') + assoc('a', 'n', 'Shop').replace('/>', ' aggregation="none"/>')], [el('Actor', 'Shopper')], [shopper],
    [el('Class', 'Web', '<generalization xmi:id="g" general="Shop"/><ownedUseCase xmi:id="u3" name="Browse"/>')], [shopper.replace('<ownedEnd', '<ownedEnd aggregation="shared"')],
    [el('Class', 'Kiosk', `${member}<ownedUseCase xmi:id="u4" name="Scan"/>`) + shopper, 'the members of Kiosk'],
    [el('Class', 'Till', `${member}<ownedUseCase xmi:id="u5" name="Pay"><include xmi:id="i5" addition="uc"/></ownedUseCase>`), 'the members of Till'],
    [el('Component', 'Bank') + assoc('b', 'Bank', 'uc'), 'that Bank is abstract or no class'],
    [el('Interface', 'Payable') + el('Class', 'Party', ' isAbstract="true"') + shopper, 'that Payable, Party are abstract or no class'],
    [el('Package', 'P') + dep('d', 'P', 'Shop') + shopper, '1 dependency'], [shopper + ends('e', 'Shop', 'Shopper', 'aggregation="shared"/>'), 'what 1 association has at its ends'],
    [shopper + ends('e', 'Shop', 'Shopper', 'name="r"/>') + ends('f', 'Shopper', 'Shop', 'name="q"/>'), 'what 2 associations have at their ends'], [shopper + dep('d', 'Shop', 'Shopper') + dep('d2', 'Shopper', 'Shop'), '2 dependencies'],
    [el('Class', 'Till', `${member}<ownedUseCase xmi:id="u5" name="Pay"/>`) + shopper + dep('d', 'Till', 'Shopper'), 'the members of Till; 1 dependency'],
    [shopper + [1, 2, 3, 4, 5, 6, 7].map(i => el('Interface', 'I' + i)).join(''), 'that I1, I2, I3, I4, I5 and 2 more are abstract or no class']]) {
    const got = file(subject + more);
    assert.equal(got.model.views[0].diagram, 'uml.use-case', more);
    assert.ok(got.model.nodes.some(n => n.id === 'uc'), more);
    assert.deepEqual(got.report, unseen ? [{ line: '', status: 'weakened', message: `the file is read as a use case model, and its view does not show ${unseen}` }] : [], more);
  }
  assert.equal(file(`<packagedElement xmi:type="uml:Component" xmi:id="Api" name="Shop API">${uc}</packagedElement>`).model.views[0].diagram, 'uml.use-case', 'a component is a subject too');
  // a use case of no classifier: the file is a use case model, as before, and every use case is read
  { const m = file(classes(uc) + el('UseCase', 'u3')).model;
    assert.equal(m.views[0].diagram, 'uml.use-case');
    assert.deepEqual(m.nodes.filter(n => n.type === 'uml.UseCase').map(n => n.id), ['uc', 'u3']); }
  // each is enough alone when no line ends at a use case, beside an actor too: a member, a dependency, another kind, an abstract class
  for (const more of [el('Class', 'Line', member), el('Package', 'P') + el('Package', 'Q') + dep('d', 'P', 'Q'), el('Class', 'Line') + el('Class', 'Stock') + dep('d', 'Line', 'Stock'), el('Class', 'Kiosk', `${member}<ownedUseCase xmi:id="u4" name="Scan"/>`),
    el('Interface', 'Payable'), el('Class', 'Party', ' isAbstract="true"'), dep('d', 'Shop', 'Shopper'), ends('e', 'Shop', 'Shopper', 'aggregation="shared"/>')]) {
    const m = file(subject + more + el('Actor', 'Shopper')).model;
    assert.equal(m.nodes.find(n => n.id === 'Shop').type, 'uml.Class', more);
    assert.ok(!m.nodes.some(n => n.type === 'uml.UseCase'), more);
  }
});
