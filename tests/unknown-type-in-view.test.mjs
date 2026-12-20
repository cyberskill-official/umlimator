// validate(): a type of a view's own notation that no diagram declares, and that is near no type, was said by nothing. A gcp
// view's line of type "gcp.Flow" (the type is gcp.Path) was not drawn and the report was clean. It is unknown-type now, with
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
  const cls = (nodes, edges = [], ids = nodes.map(n => n.id)) => ({ schemaVersion: 2, nodes, edges, views: [{ id: 'v', diagram: 'uml.class', nodeIds: ids }] });
  assert.deepEqual(said(cls([{ id: 'a', type: 'uml.Widget', label: 'A' }])), [['warning', 'nodes[0].type', 'type "uml.Widget" is not a type this release reads', FIX]]);
  assert.deepEqual(said(cls([{ id: 'a', type: 'uml.Clas', label: 'A' }])).map(p => p[3]), ['Did you mean "uml.Class"? ' + FIX]);
  // a line is judged by its view when both its ends are in it
  const A = { id: 'a', type: 'uml.Class', label: 'A' }, B = { id: 'b', type: 'uml.Class', label: 'B' }, far = { id: 'e', type: 'uml.Wiring', from: 'a', to: 'b' };
  assert.deepEqual(said(cls([A, B], [far])).map(p => p[1]), ['edges[0].type']);
  assert.deepEqual(said(cls([A, B], [far], ['a'])), [], 'one end is not in the view: the view does not draw the line, whatever its type');
});

test('what is not judged: another notation in the view, a host\'s own, an element no view of its notation lists, a model that is not typed', () => {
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

test('a flowchart\'s types are flow.*: the notation is the one the diagram declares, not its name', () => {
  const m = { schemaVersion: 2, nodes: [{ id: 'a', type: 'flow.Process', label: 'Pack' }, { id: 'b', type: 'flow.Quux', label: 'Ship' }], edges: [{ id: 'e', type: 'flow.Flow', from: 'a', to: 'b' }],
    views: [{ id: 'v', diagram: 'flowchart', nodeIds: ['a', 'b'] }] };
  assert.deepEqual(said(m).map(p => p[1]), ['nodes[1].type']);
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
