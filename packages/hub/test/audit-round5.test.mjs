// Regression tests for audit round 5: edge sources of another repo, the stored-record 403,
// derived URNs in planIngest, the shown URN of a ":" id, URN case, title collisions and edgeCount.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FederatedAtlas, createHubServer, normalizeUrn, parseUrn } from '../src/index.js';

const ADMIN = { sub: 'admin', roles: ['admin'], clearance: 'restricted' };
const SCOPED = { sub: 'dev', roles: ['admin'], clearance: 'restricted', domains: ['web'] };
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

const post = (base, subject, body, route = '/api/v1/atlas/ingest') => fetch(`${base}${route}`, {
  method: 'POST',
  headers: as(subject),
  body: JSON.stringify(body)
});

test('resolve: an edge whose source is a node of another repo is not drawn and reads as unresolved "from"', async () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ repo: 'pay', domain: 'payments', model: { nodes: [{ id: 'api' }] } });
  atlas.ingestModel({ repo: 'vault', domain: 'secops', model: { nodes: [{ id: 'k' }] } });
  atlas.ingestModel({
    repo: 'evil',
    domain: 'web',
    model: {
      nodes: [{ id: 'z' }],
      edges: [
        { from: 'urn:service:default/pay/api', to: 'default/vault#k' },
        { sourceUrn: 'default/pay#api', to: 'z' },
        { from: 'z', to: 'urn:service:default/pay/api' }
      ]
    }
  });
  atlas.resolve();
  assert.deepEqual(atlas.resolvedEdges.map(e => `${e.from}->${e.to}`), ['default/evil#z->default/pay#api']);
  const foreign = atlas.unresolvedRefs.filter(r => r.repoKey === 'default/evil');
  assert.equal(foreign.length, 2);
  for (const r of foreign) {
    assert.equal(r.missing, 'from');
    assert.equal(r.reason, 'source is a node of another repo');
  }
  assert.equal(atlas.computeBlastRadius('default/vault#k').totalImpactedServices, 0);

  await withHub(async (base, hub) => {
    assert.equal((await post(base, ADMIN, { org: 'o', repo: 'vault', domain: 'secops', model: { nodes: [{ id: 'k' }] } })).status, 201);
    const r = await post(base, SCOPED, { org: 'o', repo: 'web', domain: 'web', model: { nodes: [{ id: 'ui' }], edges: [{ from: 'urn:service:o/vault/k', to: 'ui' }] } });
    assert.equal(r.status, 201);
    hub.atlas.resolve();
    assert.deepEqual(hub.atlas.resolvedEdges, []);
  });
});

test('ingest 403: replacing a stored repo or model the subject may not write answers a generic 403', async () => {
  await withHub(async base => {
    assert.equal((await post(base, ADMIN, { org: 'o', repo: 'vault', domain: 'secops', classification: 'restricted', model: { nodes: [{ id: 'k' }] } })).status, 201);
    const atlasDenied = await post(base, SCOPED, { org: 'o', repo: 'vault', domain: 'web', model: { nodes: [] } });
    assert.equal(atlasDenied.status, 403);
    const atlasBody = await atlasDenied.text();
    assert.doesNotMatch(atlasBody, /secops|restricted|domain|classification/i);
    assert.match(atlasBody, /not permitted to replace this record/);

    assert.equal((await post(base, ADMIN, { id: 'm1', workspace: 'secret-ws', domain: 'secops', model: { nodes: [] } }, '/api/v1/models')).status, 201);
    const modelDenied = await post(base, { ...SCOPED, workspaces: ['w'] }, { id: 'm1', workspace: 'w', domain: 'web', model: { nodes: [] } }, '/api/v1/models');
    assert.equal(modelDenied.status, 403);
    const modelBody = await modelDenied.text();
    assert.doesNotMatch(modelBody, /secops|secret-ws|domain|classification|workspace/i);

    // The detailed reason is kept in the audit log.
    const audit = await (await fetch(`${base}/api/v1/audit`, { headers: as(ADMIN) })).json();
    assert.ok(JSON.stringify(audit).includes('secops'), 'the audit log holds the reason');
  });
});

test('ingest 403: hidden and visible URN conflicts together list none of them', async () => {
  await withHub(async base => {
    assert.equal((await post(base, ADMIN, { org: 'o', repo: 'vault', domain: 'secops', model: { nodes: [{ id: 'k', urn: 'urn:custom:keys' }] } })).status, 201);
    assert.equal((await post(base, ADMIN, { org: 'o', repo: 'pay', domain: 'web', model: { nodes: [{ id: 'api', urn: 'urn:custom:pay' }] } })).status, 201);
    const r = await post(base, SCOPED, { org: 'o', repo: 'web', domain: 'web', model: { nodes: [{ id: 'ui', urn: 'urn:custom:pay', props: { urnAliases: ['urn:custom:keys'] } }] } });
    assert.equal(r.status, 403);
    const body = await r.json();
    assert.equal(body.urnConflicts, undefined);
    assert.doesNotMatch(JSON.stringify(body), /urn:custom|vault/);
  });
});

test('planIngest: a node\'s own derived URNs are never conflicts, even while another repo holds one', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ org: 'evil', repo: 'x', model: { nodes: [{ id: 'n' }] } });
  atlas.urnIndex.set('urn:service:o/pay/api', 'evil/x#n');
  atlas._claims.get('evil/x#n').push('urn:service:o/pay/api');
  const entry = { org: 'o', repo: 'pay', model: { nodes: [{ id: 'api', urn: 'urn:service:o/pay/api', props: { urnAliases: ['urn:umlimator:o/pay:api'] } }] } };
  assert.deepEqual(atlas.planIngest(entry).urnConflicts, []);
  atlas.ingestModel(entry);
  assert.equal(atlas.resolveRef('urn:service:o/pay/api'), 'o/pay#api');
});

test('ingest: the urn shown for an id holding ":" resolves back to the node', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ repo: 'a', model: { nodes: [{ id: 'x:y' }, { id: 'p/q' }] } });
  atlas.ingestModel({ org: 'o', repo: 'r', model: { nodes: [{ id: 'a:b' }] } });
  for (const key of ['default/a#x:y', 'default/a#p/q', 'o/r#a:b']) {
    const node = atlas.nodes.get(key);
    assert.equal(atlas.resolveRef(node.urn), key, node.urn);
    for (const alias of node.aliases) assert.equal(atlas.resolveRef(alias), key, alias);
  }
  assert.equal(atlas.nodes.get('default/a#p/q').urn, 'urn:service:default/a/p/q');
});

test('urn: "urn" and the namespace are case-insensitive; a malformed service or umlimator URN is refused', () => {
  assert.equal(normalizeUrn('URN:Service:default/pay/api'), 'urn:service:default/pay/api');
  assert.equal(normalizeUrn('urn:X:Keep/Case'), 'urn:x:Keep/Case');
  assert.equal(parseUrn('urn:Service:default/pay/api').repo, 'pay');

  const atlas = new FederatedAtlas();
  atlas.ingestModel({ repo: 'pay', model: { nodes: [{ id: 'api' }] } });
  const evil = { repo: 'evil', model: { nodes: [{ id: 'z', urn: 'urn:Service:default/pay/api', props: { urnAliases: ['URN:service:default/pay/api', 'urn:umlimator:default/pay/api', 'URN:UMLIMATOR:default/pay/api', 'default/pay#api'] } }] } };
  const conflicts = atlas.planIngest(evil).urnConflicts;
  assert.deepEqual(conflicts.map(c => c.urn), ['urn:service:default/pay/api', 'urn:umlimator:default/pay/api', 'default/pay#api']);
  assert.equal(conflicts[1].reason, 'is not a valid service or umlimator URN');
  const r = atlas.ingestModel(evil);
  assert.equal(r.urnConflicts.length, 3);
  assert.equal(atlas.nodes.get('default/evil#z').urn, 'urn:service:default/evil/z');
  assert.equal(atlas.resolveRef('urn:Service:default/pay/api'), 'default/pay#api');
  assert.equal(atlas.resolveRef('urn:umlimator:default/pay/api'), null);
  atlas.removeRepo('default', 'pay');
  assert.equal(atlas.resolveRef('default/pay#api'), null, 'another repo\'s canonical key is never an alias');

  // A node's own URN in another case is its own, and other namespaces resolve in any case.
  const own = new FederatedAtlas();
  own.ingestModel({ repo: 'a', model: { nodes: [{ id: 'n', urn: 'URN:Custom:Thing' }, { id: 'm', props: { dependsOn: ['URN:SERVICE:default/a/n'] } }] } });
  assert.equal(own.resolveRef('urn:custom:Thing'), 'default/a#n');
  own.resolve();
  assert.deepEqual(own.resolvedEdges.map(e => e.to), ['default/a#n']);
});

test('ingest 409: a repo named by its title that only shares a key with another is refused', async () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ model: { title: 'a/b', nodes: [{ id: 'n' }] } });
  assert.equal(atlas.planIngest({ model: { title: 'a:b', nodes: [] } }).titleCollision, true);
  assert.throws(() => atlas.ingestModel({ model: { title: 'a:b', nodes: [] } }), err => err.status === 409);
  assert.ok(atlas.nodes.has('default/a-b#n'));
  // The same title replaces, and an explicit repo name still replaces.
  atlas.ingestModel({ model: { title: 'a/b', nodes: [{ id: 'm' }] } });
  assert.ok(atlas.nodes.has('default/a-b#m'));
  atlas.ingestModel({ repo: 'a-b', model: { title: 'whatever', nodes: [{ id: 'k' }] } });
  assert.ok(atlas.nodes.has('default/a-b#k'));
  assert.throws(() => atlas.ingestModel({ model: { title: 'a/b', nodes: [] } }), err => err.status === 409);
  atlas.ingestModel({ model: { title: 'a-b', nodes: [{ id: 'j' }] } });
  assert.ok(atlas.nodes.has('default/a-b#j'));

  await withHub(async (base, hub) => {
    assert.equal((await post(base, ADMIN, { model: { title: 'x/y', nodes: [{ id: 'n' }] } })).status, 201);
    assert.equal((await post(base, ADMIN, { model: { title: 'x#y', nodes: [{ id: 'z' }] } })).status, 409);
    assert.ok(hub.atlas.nodes.has('default/x-y#n'));
    const batch = await post(base, ADMIN, { repos: [{ model: { title: 'p/q', nodes: [] } }, { model: { title: 'p:q', nodes: [] } }] });
    assert.equal(batch.status, 409);
    assert.equal(hub.atlas.repos.has('default/p-q'), false);
  });
});

test('ingest: edgeCount counts this ingest\'s edges without scanning every repo\'s edges', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ repo: 'a', model: { nodes: [{ id: 'x' }], edges: [{ from: 'x', to: 'x' }] } });
  // Every repo's stored edge array counts its reads; ingesting b must read none of a's.
  let scans = 0;
  for (const [key, edges] of atlas._edgesByRepo) {
    atlas._edgesByRepo.set(key, new Proxy(edges, { get(t, p, rcv) { if (typeof p === 'string' && /^\d+$/.test(p)) scans += 1; return Reflect.get(t, p, rcv); } }));
  }
  const info = atlas.ingestModel({ repo: 'b', model: { nodes: [{ id: 'y', props: { dependsOn: ['default/a#x'] } }], edges: [{ from: 'y', to: 'urn:service:default/a/x' }] } });
  assert.equal(scans, 0);
  assert.equal(info.edgeCount, 2);
  // A re-ingest counts its new edges only.
  assert.equal(atlas.ingestModel({ repo: 'a', model: { nodes: [{ id: 'x' }], edges: [{ from: 'x', to: 'x' }, { from: 'x', to: 'q' }] } }).edgeCount, 2);
  assert.equal(atlas.repos.get('default/b').edgeCount, 2);
});

test('graph: scoped edgeCount leaves out an edge whose source node is hidden', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ repo: 'r', domain: 'web', model: { nodes: [{ id: 'a' }, { id: 'b', domain: 'secops' }], edges: [{ from: 'b', to: 'a' }, { from: 'a', to: 'b' }, { from: 'a', to: 'gone' }] } });
  assert.equal(atlas.getEnterpriseGraph().repos[0].edgeCount, 3);
  const scoped = atlas.getEnterpriseGraph({ visible: r => r.domain === 'web' });
  assert.equal(scoped.repos[0].edgeCount, 2);
  assert.deepEqual(scoped.edges, []);
  assert.deepEqual(scoped.unresolvedRefs.map(u => u.toRef).sort(), ['b', 'gone']);
});

test('ingest 400: two nodes of one model naming one explicit URN are refused before any write', async () => {
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ repo: 'a', model: { nodes: [{ id: 'old' }] } });
  for (const nodes of [
    [{ id: 'n1', urn: 'urn:x:c' }, { id: 'n2', urn: 'urn:x:c' }],
    [{ id: 'n1', props: { urn: 'urn:x:c' } }, { id: 'n2', props: { urnAliases: ['URN:X:c'] } }]
  ]) {
    const entry = { repo: 'a', model: { nodes } };
    for (const run of [() => atlas.planIngest(entry), () => atlas.ingestModel(entry)]) {
      assert.throws(run, err => err.status === 400 && /urn:x:c/.test(err.message) && /"n1"/.test(err.message) && /"n2"/.test(err.message));
    }
  }
  assert.ok(atlas.nodes.has('default/a#old'), 'the stored repo is left as it was');
  // One node naming a URN twice is fine.
  atlas.ingestModel({ repo: 'a', model: { nodes: [{ id: 'n', urn: 'urn:x:c', props: { urnAliases: ['urn:x:c'] } }] } });
  assert.equal(atlas.resolveRef('urn:x:c'), 'default/a#n');
  await withHub(async (base, hub) => {
    assert.equal((await post(base, ADMIN, { repo: 'b', model: { nodes: [{ id: 'n1', urn: 'urn:y:d' }, { id: 'n2', urn: 'urn:y:d' }] } })).status, 400);
    assert.equal(hub.atlas.repos.has('default/b'), false);
  });
});
