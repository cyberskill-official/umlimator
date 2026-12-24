// The small complete model each star type's page shows under "How to write it" (tools/minimal/<page>.json, inlined by
// tools/gallery.mjs). A first-time reader copies it, so it has to be right as written: validate() has nothing to say of
// it, it draws the type the page is about, and the page holds the file as it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { layout, validate } from '../lib/umlimator-all.js';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const dir = new URL('../tools/minimal/', import.meta.url);
const FILES = readdirSync(dir).filter(f => f.endsWith('.json')).sort();
// the 28 diagrams the library started with, by page: the C4 page is one model with a context and a container view
const STAR = ['uml-class', 'uml-object', 'uml-package', 'uml-composite-structure', 'uml-component', 'uml-deployment', 'uml-profile', 'uml-use-case', 'uml-activity',
  'uml-state-machine', 'uml-sequence', 'uml-communication', 'uml-interaction-overview', 'uml-timing', 'uml-information-flow', 'sysml-requirement',
  'sysml-block-definition', 'sysml-internal-block', 'sysml-parametric', 'er', 'flowchart', 'dfd', 'c4', 'bpmn', 'mindmap', 'aws', 'gcp', 'azure'];
const pageOf = diagram => (diagram.startsWith('c4.') ? 'c4' : diagram.replace(/\./g, '-'));

test('every star type has a small model, and each small model is of its page\'s type', () => {
  assert.deepEqual(STAR.filter(id => !FILES.includes(id + '.json')), [], 'a star type with no tools/minimal/<page>.json');
  for (const f of FILES) { const m = JSON.parse(read('../tools/minimal/' + f)), id = f.slice(0, -5);
    assert.equal(m.schemaVersion, 2, f);
    assert.ok(Array.isArray(m.views) && m.views.length >= 1 && m.views.length <= 3, `${f}: one view, or the few its page is about (C4's context and containers, an overview and the interactions it opens)`);
    // a view the main one opens (an interaction overview's sequence) is of another type: the first view is the page's
    assert.equal(pageOf(m.views[0].diagram), id, `${f}: its first view's diagram`); }
});

test('the README and the guide say which pages have a small model, and every other page has the example they name', () => {
  // they said every type's page has one: 154 pages have none
  const core = 'UML, SysML v1, C4, ER, BPMN, flowchart, data flow, mind map, AWS, Azure and Google Cloud';
  for (const f of ['../README.md', '../docs/start/first-diagram.md']) { const s = read(f); assert.ok(s.includes(`(${core})`), f); assert.doesNotMatch(s, /(every|each) [^.]{0,80}page[^.]{0,60} small complete model/i, f); }
  const pages = readdirSync(new URL('../docs/types/', import.meta.url)).filter(f => f.endsWith('.md') && f !== 'index.md');
  assert.ok(pages.length > 150);
  // the core types are every UML and SysML v1 page and nine more
  const isCore = id => /^(uml|sysml)-(?!v2)/.test(id) || ['c4', 'er', 'bpmn', 'flowchart', 'dfd', 'mindmap', 'aws', 'azure', 'gcp'].includes(id);
  for (const f of pages) { const s = read('../docs/types/' + f), id = f.slice(0, -3); assert.equal(s.includes('{#small}'), isCore(id), f); assert.match(s, /examples\/[\w./-]+\.json/, `${f}: no example model`); }
});

test('the guide and the enterprise-diagramming skill name the types whose view needs edges of its own', () => {
  // they said the fields are the same in every type: a sequence diagram with its messages in the model's edges draws none, unsaid
  const need = [];
  for (const f of FILES) { const m = JSON.parse(read('../tools/minimal/' + f)), v = m.views[0]; if (!v.edges) continue;
    const drawn = layout(m, v.id).edges.length, own = v.edges.filter(e => typeof e === 'object'); assert.ok(drawn, f);
    delete v.edges; m.edges = [...(m.edges || []), ...own];
    if (!layout(m, v.id).edges.length) need.push(v.diagram); }
  assert.deepEqual(need.sort(), ['uml.communication', 'uml.sequence', 'uml.timing']);
  assert.match(read('../docs/start/first-diagram.md'), /In a sequence, communication or timing diagram and a C4 dynamic view, the view also has `edges` of its own/);
  const skill = read('../plugins/umlimator/skills/enterprise-diagramming/SKILL.md');
  assert.match(skill, /needs them \(sequence, communication, timing, C4 dynamic\)/); assert.match(skill, /The messages of a sequence, communication or timing diagram go in the view's own `edges`/);
});

test('validate() has nothing to say of a small model, with strict too', () => {
  for (const f of FILES) { const m = JSON.parse(read('../tools/minimal/' + f));
    assert.deepEqual(validate(m).map(p => `${p.level} ${p.path}: ${p.message}`), [], f);
    assert.deepEqual(validate(m, { strict: true }).map(p => `${p.level} ${p.path}: ${p.message}`), [], f + ' (strict)'); }
});

test('a small model is small, plain ASCII, and the page shows the file as written', () => {
  for (const f of FILES) { const text = read('../tools/minimal/' + f), id = f.slice(0, -5);
    assert.ok(text.endsWith('}\n') && !text.endsWith('\n\n'), `${f}: ends with one newline`);
    assert.ok(text.split('\n').length <= 60, `${f}: ${text.split('\n').length} lines, over 60`);
    assert.ok(/^[\x09\x0a\x20-\x7e]*$/.test(text), `${f}: a character outside plain ASCII`);
    const nodes = JSON.parse(text).nodes; assert.ok(nodes.length >= 2 && nodes.length <= 12, `${f}: ${nodes.length} elements`);
    const page = read(`../docs/types/${id}.md`);
    assert.ok(page.includes('### A small one, complete {#small}') && page.includes('```json\n' + text.trimEnd() + '\n```'), `docs/types/${id}.md does not show ${f}: run node tools/gallery.mjs`); }
});

// the one typed model the README, the start guide and the enterprise-diagramming skill each give a first-time reader
test('the starter model in the README, the start guide and the enterprise-diagramming skill: one typed model each, clean', () => {
  for (const f of ['README.md', 'docs/start/first-diagram.md', 'plugins/umlimator/skills/enterprise-diagramming/SKILL.md']) {
    const typed = [...read('../' + f).matchAll(/```json\n(\{[\s\S]*?)\n```/g)].map(m => m[1]).filter(t => t.includes('"schemaVersion": 2'));
    assert.equal(typed.length, 1, `${f}: one complete typed model`);
    const m = JSON.parse(typed[0]);
    assert.equal(m.views[0].diagram, 'uml.class', f);
    assert.deepEqual(validate(m, { strict: true }).map(p => `${p.level} ${p.path}: ${p.message}`), [], f); }
});
