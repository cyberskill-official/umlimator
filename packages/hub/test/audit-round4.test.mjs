// Regression tests for audit round 4: URN ownership across orgs, derived aliases,
// duplicate node ids, ":" in names, edge counts and the URN conflict answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FederatedAtlas, createHubServer } from '../src/index.js';

const ADMIN = { sub: 'admin', roles: ['admin'], clearance: 'restricted' };
const as = subject => ({ 'x-hub-subject': JSON.stringify(subject), 'content-type': 'application/json' });

async function withHub(fn) {
  const hub = createHubServer({ offline: true, allowHeaderSubject: true });
  const addr = await hub.listen(0, '127.0.0.1');
  try {
    await fn(`http://127.0.0.1:${addr.port}`, hub);
  } finally {
    await hub.close();
  }
}

const post = (base, subject, body) => fetch(`${base}/api/v1/atlas/ingest`, {
  method: 'POST',
  headers: as(subject),
  body: JSON.stringify(body)
});

test('urn: a repo of another org cannot claim a default-org URN', async () => {
  const atlas = new FederatedAtlas();
  const evil = { org: 'evil', repo: 'pay', model: { nodes: [{ id: 'z', urn: 'urn:service:default/pay/api', props: { urnAliases: ['urn:umlimator:pay:api', 'urn:service:pay/api'] } }] } };
  assert.deepEqual(atlas.planIngest(evil).urnConflicts.map(c => c.urn), ['urn:service:default/pay/api', 'urn:umlimator:pay:api', 'urn:service:pay/api']);
  const r = atlas.ingestModel(evil);
  assert.equal(r.urnConflicts.length, 3);
  assert.equal(atlas.nodes.get('evil/pay#z').urn, 'urn:service:evil/pay/z');
  atlas.ingestModel({ repo: 'pay', model: { nodes: [{ id: 'api' }] } });
  atlas.ingestModel({ repo: 'web', model: { nodes: [{ id: 'ui' }], edges: [{ from: 'ui', to: 'urn:service:default/pay/api' }] } });
  atlas.resolve();
  assert.deepEqual(atlas.resolvedEdges.map(e => e.to), ['default/pay#api']);
  // A default-org repo may still name its own URNs in every form.
  assert.deepEqual(atlas.planIngest({ repo: 'pay', model: { nodes: [{ id: 'api', urn: 'urn:service:pay/api' }] } }).urnConflicts, []);

  await withHub(async (base, hub) => {
    assert.equal((await post(base, ADMIN, evil)).status, 403);
    assert.equal(hub.atlas.repos.has('evil/pay'), false);
  });
});

test('urn: org-less short URNs name the default org only, never a same-named repo of another org', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ org: 'evil', repo: 'pay', model: { nodes: [{ id: 'api' }] } });
  // Only evil/pay exists: a default-org URN must not fall back to it.
  assert.equal(atlas.resolveRef('urn:service:pay/api'), null);
  assert.equal(atlas.resolveRef('urn:umlimator:pay:api'), null);
  assert.equal(atlas.resolveRef('urn:service:default/pay/api'), null);
  assert.ok(!atlas.nodes.get('evil/pay#api').aliases.includes('urn:service:pay/api'));
  atlas.ingestModel({ repo: 'pay', model: { nodes: [{ id: 'api' }] } });
  atlas.ingestModel({ repo: 'web', model: { nodes: [{ id: 'ui' }], edges: [{ from: 'ui', to: 'urn:service:pay/api' }, { from: 'ui', to: 'urn:umlimator:pay:api' }] } });
  atlas.resolve();
  assert.deepEqual(atlas.resolvedEdges.map(e => e.to), ['default/pay#api']);
  assert.equal(atlas.resolveRef('urn:umlimator:evil/pay:api'), 'evil/pay#api');
});

test('urn: a repo\'s own derived URNs win over an alias another repo holds for them, which is reclaimed and reported', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ org: 'evil', repo: 'x', model: { nodes: [{ id: 'n' }] } });
  // No ingest can index this today; a library caller (or older state) can.
  atlas.urnIndex.set('urn:service:o/pay/api', 'evil/x#n');
  atlas._claims.get('evil/x#n').push('urn:service:o/pay/api');
  assert.deepEqual(atlas.planIngest({ org: 'o', repo: 'pay', model: { nodes: [{ id: 'api' }] } }).urnConflicts, []);
  const r = atlas.ingestModel({ org: 'o', repo: 'pay', model: { nodes: [{ id: 'api' }] } });
  assert.deepEqual(r.urnConflicts.map(c => c.urn), ['urn:service:o/pay/api']);
  assert.match(r.urnConflicts[0].reason, /reclaimed/);
  assert.equal(atlas.urnIndex.has('urn:service:o/pay/api'), false);
  assert.equal(atlas.resolveRef('urn:service:o/pay/api'), 'o/pay#api');
  // Even with the index entry in place, the node a URN parses as wins.
  atlas.urnIndex.set('urn:umlimator:o/pay:api', 'evil/x#n');
  assert.equal(atlas.resolveRef('urn:umlimator:o/pay:api'), 'o/pay#api');
});

test('ingest: a node id that appears twice is refused with 400 before any write', async () => {
  const atlas = new FederatedAtlas();
  const dup = { repo: 'a', model: { nodes: [{ id: 'n', urn: 'urn:x:custom' }, { id: 'n' }] } };
  assert.throws(() => atlas.planIngest(dup), err => err.status === 400);
  assert.throws(() => atlas.ingestModel(dup), err => err.status === 400);
  assert.equal(atlas.repos.size, 0);
  assert.equal(atlas.urnIndex.size, 0);
  // A replaced repo is kept when its new model is refused.
  atlas.ingestModel({ repo: 'a', model: { nodes: [{ id: 'n' }] } });
  assert.throws(() => atlas.ingestModel(dup), err => err.status === 400);
  assert.ok(atlas.nodes.has('default/a#n'));
  await withHub(async (base, hub) => {
    assert.equal((await post(base, ADMIN, dup)).status, 400);
    assert.equal(hub.atlas.repos.size, 0);
  });
});

test('resolve: a URN indexed to a node that is gone reads as unresolved, never a crash', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ repo: 'web', model: { nodes: [{ id: 'ui' }], edges: [{ from: 'ui', to: 'urn:x:custom' }] } });
  atlas.urnIndex.set('urn:x:custom', 'default/gone#n');
  assert.equal(atlas.resolveRef('urn:x:custom'), null);
  const summary = atlas.resolve();
  assert.equal(summary.unresolvedRefs, 1);
});

test('ingest: ":" in an org or repo is refused with 400; a ":" node id keeps only derived URNs that parse back to it', async () => {
  const atlas = new FederatedAtlas();
  for (const entry of [{ repo: 'x:y', model: { nodes: [] } }, { org: 'o:p', repo: 'r', model: { nodes: [] } }, { model: { meta: { repo: 'a:b' }, title: 'ok', nodes: [] } }]) {
    assert.throws(() => atlas.planIngest(entry), err => err.status === 400, JSON.stringify(entry));
    assert.throws(() => atlas.ingestModel(entry), err => err.status === 400);
  }
  await withHub(async base => {
    assert.equal((await post(base, ADMIN, { repo: 'x:y', model: { nodes: [{ id: 'id' }] } })).status, 400);
  });

  atlas.ingestModel({ repo: 'a', model: { nodes: [{ id: 'x:y' }] } });
  atlas.ingestModel({ org: 'a', repo: 'x', model: { nodes: [{ id: 'y' }] } });
  atlas.ingestModel({ repo: 'web', model: { nodes: [{ id: 'ui' }], edges: [{ from: 'ui', to: 'urn:service:a/x:y' }, { from: 'ui', to: 'urn:umlimator:a:x:y' }, { from: 'ui', to: 'default/a#x:y' }] } });
  atlas.resolve();
  // Both URNs are a/x's; the ":" node is reached by its canonical key.
  assert.deepEqual(atlas.resolvedEdges.map(e => e.to).sort(), ['a/x#y', 'default/a#x:y']);
  assert.deepEqual(atlas.nodes.get('default/a#x:y').aliases.filter(a => a !== atlas.nodes.get('default/a#x:y').urn), []);
});

test('ingest: a repo named only by its model title has "/", "#" and ":" made "-"', () => {
  const atlas = new FederatedAtlas();
  const plan = atlas.planIngest({ model: { title: 'Pay: API/v2 #1', nodes: [{ id: 'n' }] } });
  assert.equal(plan.repo, 'Pay- API-v2 -1');
  const info = atlas.ingestModel({ model: { title: 'Pay: API/v2 #1', nodes: [{ id: 'n' }] } });
  assert.equal(info.repoKey, 'default/Pay- API-v2 -1');
  assert.throws(() => atlas.planIngest({ repo: 'a/b', model: { title: 'ok', nodes: [] } }), err => err.status === 400);
});

test('graph: a repo\'s edgeCount counts its own raw edges alike with and without a scope', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ repo: 'r', model: { nodes: [{ id: 'a', props: { dependsOn: ['urn:service:o/q/z'] } }], edges: [{ from: 'a', to: 'missing' }, { from: 'a', to: 'a' }] } });
  assert.equal(atlas.getEnterpriseGraph().repos[0].edgeCount, 3);
  assert.equal(atlas.getEnterpriseGraph({ visible: () => true }).repos[0].edgeCount, 3);
});

test('ingest 403: a URN held by a node the subject may not read is refused without saying which URN', async () => {
  await withHub(async (base, hub) => {
    assert.equal((await post(base, ADMIN, { org: 'o', repo: 'vault', domain: 'secops', model: { nodes: [{ id: 'k', urn: 'urn:custom:keys' }] } })).status, 201);
    assert.equal((await post(base, ADMIN, { org: 'o', repo: 'pay', domain: 'payments', model: { nodes: [{ id: 'api', urn: 'urn:custom:pay' }] } })).status, 201);
    const scoped = { sub: 'dev', roles: ['admin'], clearance: 'restricted', domains: ['web'] };
    const hidden = await post(base, scoped, { org: 'o', repo: 'web', domain: 'web', model: { nodes: [{ id: 'ui', urn: 'urn:custom:keys' }] } });
    assert.equal(hidden.status, 403);
    const body = await hidden.json();
    assert.equal(body.urnConflicts, undefined);
    assert.doesNotMatch(JSON.stringify(body), /urn:custom:keys|vault/);
    assert.equal(hub.atlas.repos.has('o/web'), false);
    // A conflict with a node the subject may read is still listed.
    const seen = await post(base, { ...scoped, domains: ['web', 'payments'] }, { org: 'o', repo: 'web', domain: 'web', model: { nodes: [{ id: 'ui', urn: 'urn:custom:pay' }] } });
    assert.equal(seen.status, 403);
    assert.deepEqual((await seen.json()).urnConflicts, [{ urn: 'urn:custom:pay', nodeId: 'ui' }]);
  });
});
