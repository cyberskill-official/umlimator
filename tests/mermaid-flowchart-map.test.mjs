// writeMermaidFlowchart on a map view: the map the importer (umlimator_import.py) makes of a Mermaid flowchart is written
// back as one: its boxes as nested subgraphs, the shape kept in props.mermaidShape (or the map's own hexagon, cylinder or
// database), dotted and thick links, labels and the view's direction; what Mermaid cannot carry is named, not lost silently.
// tests/import.py reads each written text back and finds the imported model again
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeMermaidFlowchart as write, readMermaidFlowchart as read } from '../src/readers/mermaid-flowchart.js';

const MAP = {
  title: 'Shop',
  nodes: [{ id: 'a', label: 'Web', props: { mermaidShape: 'stadium' } }, { id: 'b', label: 'Db', kind: 'database' }, { id: 'c', label: 'Hex', shape: 'hexagon', sublabel: 'x' }],
  edges: [{ from: 'a', to: 'b', label: 'reads', style: 'async' }, { from: 'b', to: 'c', weight: 2 }, { from: 'a', to: 'c' }],
  views: [{ id: 'v', direction: 'down', nodeIds: ['a', 'b', 'c'], containers: [{ id: 'g', label: 'Group', nodeIds: ['a', 'b'] }, { id: 'in', label: 'Inner', parent: 'g', nodeIds: ['b'] }] }],
};

test('a map view is written as a flowchart: nested subgraphs, shapes, dotted and thick links, its direction, and what is not written named', () => {
  assert.equal(write(MAP), [
    '---', 'title: Shop', '---', '%% id: v', 'flowchart TD',
    '  a(["Web"])', '  b[("Db")]', '  c{{"Hex"}}',
    '  subgraph g ["Group"]', '    a', '    subgraph in ["Inner"]', '      b', '    end', '  end',
    '  a -.->|"reads"| b', '  b ==> c', '  a --> c',
    '  %% not written: c: property sublabel', '',
  ].join('\n'));
});

test("the typed reader reads the map's flowchart back: every node and link, its subgraphs said as boxes it does not draw", () => {
  const { model } = read(write(MAP));
  assert.deepEqual(model.nodes.map(n => n.id).sort(), ['a', 'b', 'c']);
  assert.deepEqual(model.edges.map(e => [e.from, e.to]), [['a', 'b'], ['b', 'c'], ['a', 'c']]);
});
