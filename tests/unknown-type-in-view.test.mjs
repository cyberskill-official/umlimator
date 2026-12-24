// validate(): in a view of a notation that is one diagram (gcp, aws, azure, bpmn, er, dfd, mindmap, flowchart), a type of that notation
// that no diagram declares, and that is near no type, was said by nothing. A gcp view's line of type "gcp.Flow" (the type is gcp.Path) was not drawn and the report was clean. It is unknown-type now, with
// no "Did you mean". A near slip is said as before, once; a host's notation, and an element no view of its notation shows,
// are left alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { validate, layout } from '../lib/umlimator-all.js';

const svc = (id, type = 'gcp.Product') => ({ id, type, label: id, props: { icon: 'Cloud-Run' } });
const cloud = (lineType, nodeType) => ({ schemaVersion: 2, nodes: [svc('api'), svc('db', nodeType)], edges: [{ id: 'e1', type: lineType, from: 'api', to: 'db' }],
  views: [{ id: 'v', diagram: 'gcp', nodeIds: ['api', 'db'] }] });
const said = (m, o) => validate(m, o).filter(p => p.code === 'unknown-type').map(p => [p.level, p.path, p.message, p.fix]);
const FIX = 'Use an element, member or line type the diagram\'s page lists (docs/types/).';

test('a line of the view\'s notation and of no type is not drawn, and is said', () => {
  // the premise: the line is not drawn, where the same line as gcp.Path is
  assert.equal(layout(cloud('gcp.Flow'), 'v').edges.length, 0, 'gcp.Flow: not drawn');
  assert.equal(layout(cloud('gcp.Path'), 'v').edges.length, 1, 'gcp.Path: drawn');
  assert.deepEqual(said(cloud('gcp.Flow')), [['warning', 'edges[0].type', 'type "gcp.Flow" is not a type this release reads', FIX]]);
  assert.deepEqual(validate(cloud('gcp.Path')), []);
  assert.equal(said(cloud('gcp.Flow'), { strict: true })[0][0], 'error', 'an error with strict');
});

test('an element of the view\'s notation and of no type is said; a near slip keeps its "Did you mean", once', () => {
  assert.deepEqual(said(cloud('gcp.Path', 'gcp.Quux')), [['warning', 'nodes[1].type', 'type "gcp.Quux" is not a type this release reads', FIX]]);
  assert.deepEqual(said(cloud('gcp.Pat')), [['warning', 'edges[0].type', 'type "gcp.Pat" is not a type this release reads', 'Did you mean "gcp.Path"? ' + FIX]]);
  // a line is judged by its view when both its ends are in it
  const three = cloud('gcp.Path'); three.nodes.push(svc('cache')); three.edges.push({ id: 'e2', type: 'gcp.Wire', from: 'api', to: 'cache' });
  assert.deepEqual(said(three), [], 'one end is not in the view: the view does not draw the line, whatever its type');
  three.views[0].nodeIds.push('cache');
  assert.deepEqual(said(three).map(p => p[1]), ['edges[1].type']);
  // a view's own line too
  const own = cloud('gcp.Path'); own.views[0].edges = [{ id: 'e9', type: 'gcp.Wire', from: 'db', to: 'api' }];
  assert.deepEqual(said(own).map(p => p[1]), ['views[0].edges[0].type']);
});

test('what is not judged: a notation of several diagrams, another notation in the view, a host\'s own, an element no view of its notation lists, a model that is not typed', () => {
  // a notation of several diagrams: a page may register only some, and one draws types another declares (a package view
  // draws a uml.Profile, which the profile diagram declares), so a type no registered diagram declares may still be read
  const cls = t => ({ schemaVersion: 2, nodes: [{ id: 'a', type: t, label: 'A' }], edges: [], views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['a'] }] });
  assert.deepEqual(said(cls('uml.Widget')), []);
  assert.deepEqual(said(cls('uml.Clas')).map(p => p[3]), ['Did you mean "uml.Class"? ' + FIX], 'a near slip is said there, as before');
  // a type of another notation in a gcp view may be a pack's that is not loaded
  assert.deepEqual(said(cloud('gcp.Path', 'aws.Quux')), []);
  assert.deepEqual(said(cloud('mine.Flow', 'mine.Box')), []);
  // in the model, in no view
  const m = cloud('gcp.Path'); m.nodes.push({ id: 'spare', type: 'gcp.Quux', label: 'spare' });
  assert.deepEqual(said(m), []);
  // a view of a diagram this release does not register is not judged at all
  const host = cloud('gcp.Flow'); host.views[0].diagram = 'gcp.mine';
  assert.deepEqual(said(host), []);
  // not typed: a map, whose cards have no types to read
  assert.deepEqual(said({ nodes: [{ id: 'a', type: 'gcp.Quux', label: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] }), []);
});

test('a BPMN element of no BPMN type is said once, in the diagram\'s words', () => {
  const m = { schemaVersion: 2, nodes: [{ id: 's', type: 'bpmn.StartEvent', label: 'Start' }, { id: 't', type: 'bpmn.Quux', label: 'Do it' }], edges: [{ id: 'f', type: 'bpmn.SequenceFlow', from: 's', to: 't' }],
    views: [{ id: 'v', diagram: 'bpmn', nodeIds: ['s', 't'] }] };
  const ps = validate(m).filter(p => p.path === 'nodes[1].type');
  assert.equal(ps.length, 1, JSON.stringify(ps));
  assert.match(ps[0].message, /which is no BPMN element umlimator draws/);
});

test('the rule holds in a view of each notation that is one diagram', () => {
  for (const d of ['gcp', 'aws', 'azure', 'er', 'dfd', 'mindmap', 'flowchart']) {
    const m = { schemaVersion: 2, nodes: [{ id: 'a', type: `${d}.Quux`, label: 'A' }], edges: [], views: [{ id: 'v', diagram: d, nodeIds: ['a'] }] };
    assert.ok(said(m).some(p => p[1] === 'nodes[0].type' && p[2] === `type "${d}.Quux" is not a type this release reads`), d);
  }
});

test('no model of the tests has a type its own view does not read (tests/showcase.test.mjs holds the examples to the same)', () => {
  const walk = d => readdirSync(d).flatMap(f => { const p = new URL(f + (statSync(new URL(f, d)).isDirectory() ? '/' : ''), d); return p.href.endsWith('/') ? walk(p) : p.href.endsWith('.json') ? [p] : []; });
  const files = ['../tools/minimal/', './fixtures/'].flatMap(d => walk(new URL(d, import.meta.url)))
    .concat(readdirSync(new URL('./', import.meta.url)).filter(f => f.endsWith('.json')).map(f => new URL(f, import.meta.url)));
  let models = 0; const found = [];
  for (const f of files) { let m; try { m = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
    if (!m || typeof m !== 'object' || Array.isArray(m) || !Array.isArray(m.views)) continue; models++;
    let ps; try { ps = validate(m); } catch { continue; }
    for (const p of ps) if (p.code === 'unknown-type') found.push(`${f.pathname.split('/').slice(-2).join('/')} ${p.path}: ${p.message}`); }
  assert.ok(models >= 100, `${models} models read`);
  assert.deepEqual(found, []);
});

const pair = (type, line, diagram) => ({ schemaVersion: 2, nodes: [{ id: 'a', type, label: 'A' }, { id: 'b', type, label: 'B' }], edges: [{ id: 'e', type: line, from: 'a', to: 'b' }],
  views: [{ id: 'v', diagram, nodeIds: ['a', 'b'], edges: ['e'] }] });

test('a line type the class page lists is a type this release reads, though no palette declares it (uml.Realization was called a slip)', () => {
  const row = readFileSync(new URL('../docs/types/uml-class.md', import.meta.url), 'utf8').split('\n').find(l => l.startsWith("| other diagrams' lines |"));
  const types = [...new Set(row.match(/uml\.[A-Z][A-Za-z]+/g))];
  assert.ok(types.length >= 5 && types.includes('uml.Realization'), types.join(' '));
  for (const t of types) { const m = pair('uml.Class', t, 'uml.class');
    assert.equal(layout(m, 'v').edges.length, 1, `${t}: drawn`); assert.deepEqual(said(m, { strict: true }), [], t); }
  assert.deepEqual(said(pair('uml.Class', 'uml.Realizaton', 'uml.class')).map(p => p[3]), ['Did you mean "uml.Realization"? ' + FIX], 'and a slip of it is named');
});

test('"extends" between two use cases is answered with uml.Extend, between two classes with uml.Generalization', () => {
  assert.deepEqual(said(pair('uml.UseCase', 'uml.Extends', 'uml.use-case')).map(p => p[3]), ['Did you mean "uml.Extend"? ' + FIX]);
  assert.deepEqual(said(pair('uml.Class', 'uml.Extends', 'uml.class')).map(p => p[3]), ['Did you mean "uml.Generalization"? ' + FIX]);
});

test('a type wrong in letter case alone is said, with its name', () => {
  for (const [type, line, diagram, path, right] of [['uml.Usecase', 'uml.Extend', 'uml.use-case', 'nodes[0].type', 'uml.UseCase'], ['uml.CLASS', 'uml.Association', 'uml.class', 'nodes[0].type', 'uml.Class'],
    ['uml.Action', 'uml.Controlflow', 'uml.activity', 'edges[0].type', 'uml.ControlFlow']])
    assert.equal((said(pair(type, line, diagram)).find(p => p[1] === path) || [])[3], `Did you mean "${right}"? ` + FIX, right);
});
