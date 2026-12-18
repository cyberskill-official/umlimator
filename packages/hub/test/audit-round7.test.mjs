// Regression tests for audit round 7: raw edges are kept per repo, so removing or replacing a
// repo touches only that repo's edges, and the raw edge and graph order stay as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FederatedAtlas } from '../src/index.js';

const A1 = { repo: 'a', model: { nodes: [{ id: 'x' }, { id: 'y' }], edges: [{ from: 'x', to: 'y' }, { from: 'x', to: 'urn:service:default/b/p' }] } };
const B1 = { repo: 'b', model: { nodes: [{ id: 'p', props: { dependsOn: ['default/a#x'] } }, { id: 'q' }], edges: [{ from: 'p', to: 'q' }, { from: 'q', to: 'urn:service:default/c/m' }] } };
const C1 = { repo: 'c', model: { nodes: [{ id: 'm' }], edges: [{ from: 'm', to: 'urn:service:default/a/y' }, { from: 'm', to: 'nowhere' }] } };
const A2 = { repo: 'a', model: { nodes: [{ id: 'x' }, { id: 'y' }, { id: 'z' }], edges: [{ from: 'z', to: 'x' }, { from: 'x', to: 'urn:service:default/c/m' }] } };
const D1 = { repo: 'd', model: { nodes: [{ id: 'k', refersTo: 'urn:service:default/b/q' }] } };
const B2 = { repo: 'b', model: { nodes: [{ id: 'p' }], edges: [{ from: 'p', to: 'urn:service:default/d/k' }] } };
const C2 = { repo: 'c', model: { nodes: [{ id: 'm' }], edges: [{ from: 'm', to: 'urn:service:default/a/z' }] } };

const stripTimes = value => JSON.parse(JSON.stringify(value, (k, v) => (k === 'ingestedAt' || k === 'generatedAt' ? undefined : v)));

// Wrap each repo's stored edge array in a proxy that counts element and length reads.
function countEdgeReads(atlas) {
  const reads = new Map();
  for (const [repoKey, edges] of atlas._edgesByRepo) {
    reads.set(repoKey, 0);
    atlas._edgesByRepo.set(repoKey, new Proxy(edges, {
      get(target, prop, receiver) {
        if (prop === 'length' || prop === Symbol.iterator || (typeof prop === 'string' && /^\d+$/.test(prop))) {
          reads.set(repoKey, reads.get(repoKey) + 1);
        }
        return Reflect.get(target, prop, receiver);
      }
    }));
  }
  return reads;
}

test('removeRepo and a replacing ingest read no other repo\'s edges', () => {
  const atlas = new FederatedAtlas();
  for (const entry of [A1, B1, C1]) atlas.ingestModel(entry);
  let reads = countEdgeReads(atlas);
  assert.equal(atlas.removeRepo('default', 'b'), true);
  assert.deepEqual([...reads.values()], [0, 0, 0]);
  assert.equal(atlas._edgesByRepo.has('default/b'), false);

  reads = countEdgeReads(atlas);
  assert.equal(atlas.ingestModel(A2).edgeCount, 2);
  assert.deepEqual([...reads.values()], [0, 0]);
  assert.deepEqual(atlas.rawEdges.map(e => e.repoKey), ['default/c', 'default/c', 'default/a', 'default/a']);
});

test('raw edge order and the resolved graph match an atlas built from the final models in order', () => {
  const atlas = new FederatedAtlas();
  for (const entry of [A1, B1, C1, A2]) atlas.ingestModel(entry);
  atlas.ingestBatch([D1, B2]);
  atlas.removeRepo('default', 'c');
  atlas.ingestModel(C2);
  atlas.resolve();

  // A replaced repo's edges move to the end, as when one array dropped and re-appended them.
  assert.deepEqual(atlas.rawEdges.map(e => e.id), [
    'default/a:z->x',
    'default/a:x->urn:service:default/c/m',
    'default/d:k->urn:service:default/b/q',
    'default/b:p->urn:service:default/d/k',
    'default/c:m->urn:service:default/a/z'
  ]);

  const fresh = new FederatedAtlas();
  for (const entry of [A2, D1, B2, C2]) fresh.ingestModel(entry);
  fresh.resolve();
  assert.deepEqual(stripTimes(atlas.getEnterpriseGraph()), stripTimes(fresh.getEnterpriseGraph()));
  assert.deepEqual(atlas.rawEdges, fresh.rawEdges);
});

test('rawEdges is a fresh array: changing it does not change the atlas', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel(A1);
  const edges = atlas.rawEdges;
  edges.length = 0;
  assert.equal(atlas.rawEdges.length, 2);
});

test('rawEdges cannot be assigned: the setter throws instead of dropping the value', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ repo: 'a', model: { nodes: [{ id: 'x' }], edges: [{ from: 'x', to: 'x' }] } });
  assert.throws(() => { atlas.rawEdges = []; }, TypeError);
  assert.equal(atlas.rawEdges.length, 1);
});
