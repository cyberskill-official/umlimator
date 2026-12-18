// Regression tests for audit round 2: JWT key handling, ingest domain checks,
// per-record atlas filtering, and the models/:id method and 404/403 rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';

import { createHubServer, signJwt, verifyJwt } from '../src/index.js';
import { jwtConfigFromEnv } from '../src/cli.js';

const EXP = Math.floor(Date.now() / 1000) + 3600;

async function withHub(options, fn) {
  const hub = createHubServer({ offline: true, ...options });
  const addr = await hub.listen(0, '127.0.0.1');
  try {
    await fn(`http://127.0.0.1:${addr.port}`, hub);
  } finally {
    await hub.close();
  }
}

const as = subject => ({ 'x-hub-subject': JSON.stringify(subject), 'content-type': 'application/json' });
const ADMIN = { sub: 'admin', roles: ['admin'], clearance: 'restricted' };
const EDITOR_A = { sub: 'ed-a', roles: ['editor'], clearance: 'internal', domains: ['team-a'] };
const VIEWER_A = { sub: 'view-a', roles: ['viewer'], clearance: 'internal', domains: ['team-a'] };

test('cli: a public key that is not PEM stops startup instead of becoming an HS256 secret', () => {
  const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = publicKey.export({ format: 'pem', type: 'spki' });
  const bare = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  assert.throws(() => jwtConfigFromEnv({ UMLIMATOR_JWT_PUBLIC_KEY: bare, UMLIMATOR_JWT_AUDIENCE: 'hub' }), /not a PEM public key/);
  const config = jwtConfigFromEnv({ UMLIMATOR_JWT_PUBLIC_KEY: pem, UMLIMATOR_JWT_AUDIENCE: 'hub' });
  assert.equal(config.key.type, 'public');
});

test('cli: public key or JWKS without UMLIMATOR_JWT_AUDIENCE stops startup', () => {
  const { publicKey } = generateKeyPairSync('ed25519');
  const pem = publicKey.export({ format: 'pem', type: 'spki' });
  assert.throws(() => jwtConfigFromEnv({ UMLIMATOR_JWT_PUBLIC_KEY: pem }), /AUDIENCE is required/);
  const jwks = JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k' }] });
  assert.throws(() => jwtConfigFromEnv({ UMLIMATOR_JWT_JWKS: jwks }), /AUDIENCE is required/);
});

test('hub: with a PEM public key configured, an HS256 token signed with the PEM text is refused', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = publicKey.export({ format: 'pem', type: 'spki' });
  const jwt = jwtConfigFromEnv({ UMLIMATOR_JWT_PUBLIC_KEY: pem, UMLIMATOR_JWT_AUDIENCE: 'hub' });
  await withHub({ jwt }, async base => {
    const forged = signJwt({ sub: 'x', aud: 'hub', roles: ['admin'], exp: EXP }, pem, { alg: 'HS256' });
    assert.equal((await fetch(`${base}/api/v1/atlas`, { headers: { authorization: `Bearer ${forged}` } })).status, 401);
    const good = signJwt({ sub: 'u', aud: 'hub', roles: ['viewer'], exp: EXP }, privateKey, { alg: 'RS256' });
    assert.equal((await fetch(`${base}/api/v1/atlas`, { headers: { authorization: `Bearer ${good}` } })).status, 200);
  });
});

test('verifyJwt: a token without exp is refused; a string domains claim becomes a list; other shapes are refused', () => {
  const secret = 'round2-secret';
  assert.throws(() => verifyJwt(signJwt({ sub: 'u', roles: ['admin'] }, secret, { alg: 'HS256' }), { key: secret }), /exp/);
  const one = verifyJwt(signJwt({ sub: 'u', domains: 'team-a', workspaces: 'ws', exp: EXP }, secret, { alg: 'HS256' }), { key: secret });
  assert.deepEqual(one.subject.domains, ['team-a']);
  assert.deepEqual(one.subject.workspaces, ['ws']);
  assert.throws(() => verifyJwt(signJwt({ sub: 'u', domains: { a: 1 }, exp: EXP }, secret, { alg: 'HS256' }), { key: secret }), /domains/);
  assert.throws(() => verifyJwt(signJwt({ sub: 'u', workspaces: 7, exp: EXP }, secret, { alg: 'HS256' }), { key: secret }), /workspaces/);
});

const repoA = { org: 'acme', repo: 'svc-a', domain: 'team-a', model: { nodes: [{ id: 'api' }, { id: 'db' }], edges: [{ from: 'api', to: 'db' }] } };
const repoB = {
  org: 'acme', repo: 'svc-b', domain: 'team-b',
  model: { nodes: [{ id: 'core', props: { dependsOn: ['urn:service:acme/svc-a/api'] } }], edges: [] }
};
const repoSecret = { org: 'acme', repo: 'svc-s', domain: 'team-a', classification: 'restricted', model: { nodes: [{ id: 'vault' }], edges: [] } };

test('ingest: every domain ingestModel would write is checked (model.meta, node.domain), and so is the repo it replaces', async () => {
  await withHub({ allowHeaderSubject: true }, async (base, hub) => {
    const post = (subject, body) => fetch(`${base}/api/v1/atlas/ingest`, { method: 'POST', headers: as(subject), body: JSON.stringify(body) });
    // Domain only in model.meta.
    assert.equal((await post(EDITOR_A, { org: 'acme', repo: 'meta-b', model: { meta: { domain: 'team-b' }, nodes: [{ id: 'n' }] } })).status, 403);
    // Envelope in scope, one node in another domain.
    assert.equal((await post(EDITOR_A, { org: 'acme', repo: 'mixed', domain: 'team-a', model: { nodes: [{ id: 'n', domain: 'team-b' }] } })).status, 403);
    assert.equal((await post(EDITOR_A, { repos: [{ org: 'acme', repo: 'mixed2', domain: 'team-a', model: { nodes: [{ id: 'n', props: { domain: 'team-b' } }] } }] })).status, 403);
    assert.equal(hub.atlas.repos.size, 0);
    // Replacing a repo stored in another domain is refused, and the stored repo survives.
    assert.equal((await post(ADMIN, repoB)).status, 201);
    assert.equal((await post(EDITOR_A, { ...repoB, domain: 'team-a', model: { nodes: [{ id: 'x' }] } })).status, 403);
    assert.equal(hub.atlas.repos.get('acme/svc-b').domain, 'team-b');
    // In scope everywhere: accepted.
    assert.equal((await post(EDITOR_A, repoA)).status, 201);
  });
});

test('atlas catalog, graph and blast radius show a scoped subject only the records it may read', async () => {
  await withHub({ allowHeaderSubject: true }, async (base, hub) => {
    hub.atlas.ingestBatch([repoA, repoB, repoSecret]);
    const get = (subject, p) => fetch(`${base}${p}`, { headers: as(subject) }).then(async r => ({ status: r.status, json: await r.json() }));

    const catalog = await get(VIEWER_A, '/api/v1/atlas');
    assert.equal(catalog.status, 200);
    assert.deepEqual(catalog.json.items.map(i => i.key), ['acme/svc-a#api', 'acme/svc-a#db']);
    assert.equal(catalog.json.total, 2);
    assert.equal((await get(ADMIN, '/api/v1/atlas')).json.total, 4);

    const graph = await get(VIEWER_A, '/api/v1/atlas?mode=graph');
    assert.deepEqual(graph.json.nodes.map(n => n.key).sort(), ['acme/svc-a#api', 'acme/svc-a#db']);
    assert.deepEqual(graph.json.repos.map(r => r.repoKey), ['acme/svc-a']);
    assert.ok(graph.json.edges.every(e => e.from.startsWith('acme/svc-a#') && e.to.startsWith('acme/svc-a#')));
    assert.equal(graph.json.stats.nodeCount, 2);

    // svc-b depends on svc-a#api: the scoped viewer must not see the svc-b dependent.
    const blast = await get(VIEWER_A, '/api/v1/blast-radius?target=urn:service:acme/svc-a/api');
    assert.equal(blast.status, 200);
    assert.equal(blast.json.totalImpactedServices, 0);
    assert.deepEqual(blast.json.impactedDomains, []);
    const adminBlast = await get(ADMIN, '/api/v1/blast-radius?target=urn:service:acme/svc-a/api');
    assert.deepEqual(adminBlast.json.impactedServices.map(s => s.key), ['acme/svc-b#core']);
    // A target outside scope reads as not found.
    assert.equal((await get(VIEWER_A, '/api/v1/blast-radius?target=urn:service:acme/svc-b/core')).status, 404);
  });
});

test('models/:id: unsupported methods get 405 with Allow before any lookup, for existing and missing ids alike', async () => {
  await withHub({ allowHeaderSubject: true }, async base => {
    const created = await fetch(`${base}/api/v1/models`, { method: 'POST', headers: as(ADMIN), body: JSON.stringify({ id: 'm1', model: { nodes: [] } }) });
    assert.equal(created.status, 201);
    for (const method of ['PUT', 'PATCH', 'HEAD']) {
      for (const id of ['m1', 'missing']) {
        const res = await fetch(`${base}/api/v1/models/${id}`, { method, headers: as(VIEWER_A) });
        assert.equal(res.status, 405, `${method} ${id}`);
        assert.equal(res.headers.get('allow'), 'GET, DELETE');
      }
    }
  });
});

test('models/:id: only an unscoped reader cleared for restricted gets 404 for a missing id; everyone else gets 403', async () => {
  await withHub({ allowHeaderSubject: true }, async base => {
    const get = subject => fetch(`${base}/api/v1/models/nope`, { headers: as(subject) }).then(r => r.status);
    assert.equal(await get({ sub: 'v', roles: ['viewer'], clearance: 'restricted' }), 404);
    assert.equal(await get({ sub: 'v', roles: ['viewer'], clearance: 'restricted', domains: ['*'], workspaces: ['*'] }), 404);
    // Low clearance: a missing id must read like a restricted record it may not see.
    assert.equal(await get({ sub: 'v', roles: ['viewer'], clearance: 'internal' }), 403);
    assert.equal(await get({ sub: 'v', roles: ['viewer'], clearance: 'restricted', contractor: true }), 403);
    assert.equal(await get({ ...VIEWER_A, clearance: 'restricted' }), 403);
    assert.equal(await get({ sub: 'v', roles: ['viewer'], clearance: 'restricted', workspaces: [] }), 403);
    assert.equal(await get({ sub: 'n', roles: [] }), 403);
  });
});

test('hub: with auth off, the default anonymous viewer (internal clearance) gets 403 for a missing model id', async () => {
  const defaultSubject = { sub: 'anonymous', roles: ['viewer'], clearance: 'internal', contractor: false };
  await withHub({ requireAuth: false, defaultSubject }, async base => {
    assert.equal((await fetch(`${base}/api/v1/models/nope`)).status, 403);
  });
});
