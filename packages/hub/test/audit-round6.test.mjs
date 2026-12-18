// Regression tests for audit round 6: generic 403 for hidden model records, explicit URNs that
// name a sibling node, batch planning against the state earlier entries leave, 409 ordering and
// edge sources named by a node's own names.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FederatedAtlas, createHubServer } from '../src/index.js';

const ADMIN = { sub: 'admin', roles: ['admin'], clearance: 'restricted' };
const LOW = { sub: 'low', roles: ['admin'], clearance: 'internal' };
const SCOPED = { sub: 'scoped', roles: ['admin'], clearance: 'restricted', domains: ['web'] };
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

const call = async (base, method, id, subject) => {
  const r = await fetch(`${base}/api/v1/models/${id}`, { method, headers: as(subject) });
  return { status: r.status, body: await r.json() };
};

test('models/:id: a hidden record answers GET and DELETE exactly as a missing id; the reason goes to the audit log', async () => {
  await withHub(async (base, hub) => {
    assert.equal((await post(base, ADMIN, { id: 'plan-r', workspace: 'w1', domain: 'secops', classification: 'restricted', model: { nodes: [] } }, '/api/v1/models')).status, 201);
    assert.equal((await post(base, ADMIN, { id: 'plan-d', workspace: 'w1', domain: 'secops', classification: 'internal', model: { nodes: [] } }, '/api/v1/models')).status, 201);

    for (const [subject, hiddenId, hiddenWord] of [[LOW, 'plan-r', 'clearance'], [SCOPED, 'plan-d', 'domain']]) {
      for (const method of ['GET', 'DELETE']) {
        const hidden = await call(base, method, hiddenId, subject);
        const missing = await call(base, method, 'no-such-model', subject);
        assert.deepEqual(hidden, missing, `${method} ${hiddenId} as ${subject.sub}`);
        assert.deepEqual(hidden, { status: 403, body: { error: 'Forbidden' } });

        const ev = hub.audit.query({ actor: subject.sub, outcome: 'denied', limit: 1000 })
          .filter(e => e.resource === hiddenId && e.action === (method === 'GET' ? 'model:read' : 'model:delete'))
          .at(-1);
        assert.ok(ev, 'the denial is audited');
        assert.equal(ev.metadata.stored, true);
        assert.match(ev.metadata.reason, new RegExp(hiddenWord));
      }
    }
    // The refused deletes deleted nothing.
    assert.ok(await hub.storage.getModel('plan-r'));
    assert.ok(await hub.storage.getModel('plan-d'));

    // A reason about the subject alone (its role) is still given, for hidden and missing alike.
    const NOPERM = { sub: 'np', roles: [], clearance: 'restricted' };
    const a = await call(base, 'GET', 'plan-r', NOPERM);
    const b = await call(base, 'GET', 'no-such-model', NOPERM);
    assert.deepEqual(a, b);
    assert.equal(a.status, 403);
    assert.match(a.body.error, /RBAC denied/);

    // A view the subject may not use answers alike for a hidden, a visible and a missing record.
    const NOVIEW = { ...SCOPED, sub: 'nv', deniedViews: ['deploy'] };
    assert.equal((await post(base, ADMIN, { id: 'web-m', workspace: 'w1', domain: 'web', model: { nodes: [] } }, '/api/v1/models')).status, 201);
    const views = await Promise.all(['plan-d', 'web-m', 'no-such-model'].map(async id => {
      const r = await fetch(`${base}/api/v1/models/${id}?view=deploy`, { headers: as(NOVIEW) });
      return { status: r.status, body: await r.json() };
    }));
    assert.deepEqual(views[0], views[2]);
    assert.deepEqual(views[1], views[2]);
  });
});

test('ingest 400: an explicit URN or alias naming a sibling node of the same model is refused', async () => {
  const sibling = [
    'urn:service:default/own/y',
    'URN:Service:default/own/y',
    'urn:umlimator:own:y',
    'urn:service:own:y',
    'default/own#y'
  ];
  for (const urn of sibling) {
    for (const node of [{ id: 'x', urn }, { id: 'x', props: { urnAliases: [urn] } }]) {
      const atlas = new FederatedAtlas();
      const entry = { repo: 'own', model: { nodes: [node, { id: 'y' }] } };
      assert.throws(() => atlas.planIngest(entry), err => err.status === 400 && /names node "y"/.test(err.message), urn);
      assert.throws(() => atlas.ingestModel(entry), err => err.status === 400, urn);
      assert.equal(atlas.repos.size, 0);
    }
  }
  // A node's own names stay fine.
  const atlas = new FederatedAtlas();
  atlas.ingestModel({ repo: 'own', model: { nodes: [{ id: 'x', urn: 'URN:Service:default/own/x', props: { urnAliases: ['default/own#x', 'urn:x:mine'] } }, { id: 'y' }] } });
  atlas.resolve();
  assert.equal(atlas.resolveRef(atlas.nodes.get('default/own#x').urn), 'default/own#x');

  await withHub(async base => {
    const r = await post(base, ADMIN, { repo: 'own', model: { nodes: [{ id: 'x', urn: 'urn:service:default/own/y' }, { id: 'y' }] } });
    assert.equal(r.status, 400);
  });
});

test('ingest batch: each entry is planned against the state earlier entries leave, as ingestBatch applies them', async () => {
  // Stored repo made from title "a/b"; the batch renames it explicitly, then a title "a-b" matches.
  const lib = new FederatedAtlas();
  lib.ingestModel({ model: { title: 'a/b', nodes: [{ id: 'n' }] } });
  const batch = [{ repo: 'a-b', model: { title: 'x', nodes: [{ id: 'n' }] } }, { model: { title: 'a-b', nodes: [{ id: 'n' }] } }];
  assert.equal(lib.ingestBatch(batch).length, 2);

  // An alias released by an earlier entry may be claimed by a later one.
  const lib2 = new FederatedAtlas();
  lib2.ingestModel({ repo: 'a', model: { nodes: [{ id: 'n', props: { urnAliases: ['urn:x:1'] } }] } });
  const release = [{ repo: 'a', model: { nodes: [{ id: 'n' }] } }, { repo: 'b', model: { nodes: [{ id: 'm', props: { urnAliases: ['urn:x:1'] } }] } }];
  const out = lib2.ingestBatch(release);
  assert.equal(out[1].urnConflicts, undefined);
  assert.equal(lib2.urnIndex.get('urn:x:1'), 'default/b#m');

  await withHub(async (base, hub) => {
    assert.equal((await post(base, ADMIN, { model: { title: 'a/b', nodes: [{ id: 'n' }] } })).status, 201);
    assert.equal((await post(base, ADMIN, { repos: batch })).status, 201);
    assert.equal(hub.atlas.repos.get('default/a-b').sourceName, 'a-b');

    assert.equal((await post(base, ADMIN, { repo: 'a', model: { nodes: [{ id: 'n', props: { urnAliases: ['urn:x:1'] } }] } })).status, 201);
    assert.equal((await post(base, ADMIN, { repos: release })).status, 201);
    assert.equal(hub.atlas.urnIndex.get('urn:x:1'), 'default/b#m');
  });
});

test('ingest batch: conflicts between entries are still refused, and a refused batch writes nothing', async () => {
  await withHub(async (base, hub) => {
    assert.equal((await post(base, ADMIN, { repo: 'a', model: { nodes: [{ id: 'n', props: { urnAliases: ['urn:x:1'] } }] } })).status, 201);
    const before = { repos: [...hub.atlas.repos.keys()], urns: [...hub.atlas.urnIndex.entries()] };

    let r = await post(base, ADMIN, { repos: [{ model: { title: 'p/q', nodes: [{ id: 'n' }] } }, { model: { title: 'p:q', nodes: [{ id: 'n' }] } }] });
    assert.equal(r.status, 409);

    r = await post(base, ADMIN, { repos: [
      { repo: 'c', model: { nodes: [{ id: 'k', props: { urnAliases: ['urn:x:2'] } }] } },
      { repo: 'd', model: { nodes: [{ id: 'k', props: { urnAliases: ['urn:x:2'] } }] } }
    ] });
    assert.equal(r.status, 403);
    assert.deepEqual((await r.json()).urnConflicts, [{ urn: 'urn:x:2', nodeId: 'k' }]);

    // The first entry releases urn:x:1, the second takes it, the third is refused: nothing is written.
    r = await post(base, ADMIN, { repos: [
      { repo: 'a', model: { nodes: [{ id: 'n' }] } },
      { repo: 'b', model: { nodes: [{ id: 'm', props: { urnAliases: ['urn:x:1'] } }] } },
      { repo: 'e', model: { nodes: [{ id: 'z', urn: 'urn:service:default/a/n' }] } }
    ] });
    assert.equal(r.status, 403);
    assert.deepEqual({ repos: [...hub.atlas.repos.keys()], urns: [...hub.atlas.urnIndex.entries()] }, before);
    assert.equal(hub.atlas.urnIndex.get('urn:x:1'), 'default/a#n');
  });
});

test('ingest 409 comes only after the scope checks: an unauthorized subject gets the generic 403', async () => {
  const DEV = { sub: 'dev', roles: ['admin'], clearance: 'internal', domains: ['web'] };
  await withHub(async (base, hub) => {
    assert.equal((await post(base, ADMIN, { domain: 'secops', model: { title: 'x/y', nodes: [{ id: 'n' }] } })).status, 201);
    const r = await post(base, DEV, { domain: 'web', model: { title: 'x:y', nodes: [] } });
    assert.equal(r.status, 403);
    assert.deepEqual(await r.json(), { error: 'Forbidden: not permitted to replace this record' });
    const ev = hub.audit.query({ actor: 'dev', outcome: 'denied', limit: 100 }).at(-1);
    assert.equal(ev.resource, 'default/x-y');
    assert.equal(ev.metadata.stored, true);
    assert.match(ev.metadata.reason, /domain "secops"/);

    const ok = await post(base, ADMIN, { domain: 'secops', model: { title: 'x:y', nodes: [] } });
    assert.equal(ok.status, 409);
  });
});

test('resolve: an edge source named by the node\'s local URN, canonical key, own alias or mixed-case URN is drawn', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestBatch([
    { repo: 'b', model: { nodes: [{ id: 'db', props: { urnAliases: ['urn:x:db'] } }] } },
    { repo: 'a', model: { nodes: [{ id: 'api', props: { urnAliases: ['urn:x:api'] } }], edges: [
      { from: 'urn:service:default/a/api', to: 'default/b#db', type: 'local-urn' },
      { from: 'default/a#api', to: 'urn:x:db', type: 'own-key' },
      { from: 'urn:x:api', to: 'urn:umlimator:b:db', type: 'own-alias' },
      { from: 'URN:Service:default/a/api', to: 'urn:service:b/db', type: 'mixed-case' }
    ] } }
  ]);
  assert.deepEqual(atlas.resolvedEdges.map(e => `${e.type}:${e.from}->${e.to}`).sort(), [
    'local-urn:default/a#api->default/b#db',
    'mixed-case:default/a#api->default/b#db',
    'own-alias:default/a#api->default/b#db',
    'own-key:default/a#api->default/b#db'
  ]);
  assert.deepEqual(atlas.unresolvedRefs, []);
});
