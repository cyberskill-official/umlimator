// Regression tests for audit round 3: ingest authorization cost, URN and key
// ownership, per-caller graph and catalog views, empty scopes, and JWT key checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, generateKeyPairSync } from 'node:crypto';

import {
  FederatedAtlas,
  authorize,
  createHubServer,
  createSignedSamlAssertion,
  redactModelForSubject,
  signJwt,
  verifyJwt,
  verifySamlAssertion
} from '../src/index.js';
import { jwtConfigFromEnv } from '../src/cli.js';

const EXP = Math.floor(Date.now() / 1000) + 3600;
const ADMIN = { sub: 'admin', roles: ['admin'], clearance: 'restricted' };
const as = subject => ({ 'x-hub-subject': JSON.stringify(subject), 'content-type': 'application/json' });

async function withHub(options, fn) {
  const hub = createHubServer({ offline: true, ...options });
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

test('ingest: authorization checks the (domain, classification) pairs that occur, O(nodes), not domains x classifications', async () => {
  // Every authorize() call reads subject.roles once: count the reads.
  let calls = 0;
  const subject = { sub: 'counter', clearance: 'restricted', get roles() { calls++; return ['admin']; } };
  const N = 2000;
  const nodes = Array.from({ length: N }, (_, i) => ({ id: `n${i}`, domain: `d${i}`, classification: `c${i}` }));
  await withHub({ requireAuth: false, defaultSubject: subject }, async base => {
    const res = await fetch(`${base}/api/v1/atlas/ingest`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ org: 'o', repo: 'r', model: { nodes } })
    });
    assert.equal(res.status, 201);
  });
  assert.ok(calls <= 3 * N, `authorize ran ${calls} times for ${N} nodes`);
  const plan = new FederatedAtlas().planIngest({ org: 'o', repo: 'r', model: { nodes } });
  assert.equal(plan.scopes.length, N + 1);
});

test('ingest: a URN or alias of another repo is never overwritten (atlas skips it, server answers 403)', async () => {
  const atlas = new FederatedAtlas();
  atlas.ingestBatch([{ org: 'o', repo: 'pay', model: { nodes: [{ id: 'api', urn: 'urn:custom:payments-api' }] } }]);
  const payKey = 'o/pay#api';
  const evil = { org: 'o', repo: 'evil', model: { nodes: [{ id: 'x', props: { urnAliases: ['urn:service:o/pay/api', 'urn:custom:payments-api'] } }] } };

  const plan = atlas.planIngest(evil);
  assert.deepEqual(plan.urnConflicts.map(c => c.urn), ['urn:service:o/pay/api', 'urn:custom:payments-api']);
  const result = atlas.ingestModel(evil);
  atlas.resolve();
  assert.equal(result.urnConflicts.length, 2);
  assert.equal(atlas.resolveRef('urn:service:o/pay/api'), payKey);
  assert.equal(atlas.resolveRef('urn:custom:payments-api'), payKey);

  // node.urn naming another repo's node does not become the node's urn either.
  const r2 = atlas.ingestModel({ org: 'o', repo: 'evil2', model: { nodes: [{ id: 'y', urn: 'urn:service:o/pay/api' }] } });
  assert.equal(r2.urnConflicts.length, 1);
  assert.equal(atlas.nodes.get('o/evil2#y').urn, 'urn:service:o/evil2/y');

  // Re-ingesting the owner with its own URNs is fine.
  assert.deepEqual(atlas.planIngest({ org: 'o', repo: 'pay', model: { nodes: [{ id: 'api', urn: 'urn:custom:payments-api' }] } }).urnConflicts, []);

  // Removing a repo frees its explicit aliases.
  atlas.ingestBatch([{ org: 'o', repo: 'old', model: { nodes: [{ id: 'a', props: { urnAliases: ['urn:custom:legacy'] } }] } }]);
  atlas.removeRepo('o', 'old');
  assert.deepEqual(atlas.planIngest({ org: 'o', repo: 'new', model: { nodes: [{ id: 'a', props: { urnAliases: ['urn:custom:legacy'] } }] } }).urnConflicts, []);

  await withHub({ allowHeaderSubject: true }, async (base, hub) => {
    assert.equal((await post(base, ADMIN, { org: 'o', repo: 'pay', model: { nodes: [{ id: 'api', urn: 'urn:custom:payments-api' }] } })).status, 201);
    const hijack = await post(base, ADMIN, { org: 'o', repo: 'evil', model: { nodes: [{ id: 'x', props: { urnAliases: ['urn:custom:payments-api'] } }] } });
    assert.equal(hijack.status, 403);
    assert.equal(hub.atlas.repos.has('o/evil'), false);
    assert.equal(hub.atlas.resolveRef('urn:custom:payments-api'), payKey);
    // Pre-claiming the canonical URN of a repo that is not ingested yet.
    assert.equal((await post(base, ADMIN, { org: 'o', repo: 'evil', model: { nodes: [{ id: 'x', urn: 'urn:service:o/later/api' }] } })).status, 403);
    // Two entries of one batch claiming the same URN.
    const batch = await post(base, ADMIN, { repos: [
      { org: 'o', repo: 'a', model: { nodes: [{ id: 'n', props: { urnAliases: ['urn:custom:shared'] } }] } },
      { org: 'o', repo: 'b', model: { nodes: [{ id: 'n', props: { urnAliases: ['urn:custom:shared'] } }] } }
    ] });
    assert.equal(batch.status, 403);
    assert.equal(hub.atlas.repos.has('o/a'), false);
  });
});

test('ingest: "/" or "#" in org or repo, or "#" in a node id, is refused with 400 (keys stay unambiguous)', async () => {
  const atlas = new FederatedAtlas();
  for (const entry of [
    { org: 'o', repo: 'a/b', model: { nodes: [] } },
    { org: 'o/a', repo: 'b', model: { nodes: [] } },
    { org: 'o', repo: 'a#b', model: { nodes: [] } },
    { org: 'o', repo: 'a', model: { nodes: [{ id: 'b#c' }] } }
  ]) {
    assert.throws(() => atlas.planIngest(entry), err => err.status === 400, JSON.stringify(entry));
    assert.throws(() => atlas.ingestModel(entry), err => err.status === 400);
  }
  assert.equal(atlas.repos.size, 0);
  await withHub({ allowHeaderSubject: true }, async (base, hub) => {
    assert.equal((await post(base, ADMIN, { org: 'o', repo: 'a/b', model: { nodes: [] } })).status, 400);
    assert.equal((await post(base, ADMIN, { org: 'o', repo: 'a', model: { nodes: [{ id: 'x#y' }] } })).status, 400);
    assert.equal(hub.atlas.repos.size, 0);
  });
});

test('ingest: a monorepo path id such as apps/web is accepted and resolves by its full service URN', () => {
  const atlas = new FederatedAtlas();
  atlas.ingestBatch([
    { org: 'o', repo: 'mono', model: { nodes: [{ id: 'apps/web' }, { id: 'apps/admin' }] } },
    { org: 'o', repo: 'other', model: { nodes: [{ id: 'svc' }], edges: [{ from: 'svc', to: 'urn:service:o/mono/apps/web' }] } }
  ]);
  assert.equal(atlas.resolveRef('urn:service:o/mono/apps/web'), 'o/mono#apps/web');
  const graph = atlas.getEnterpriseGraph();
  assert.ok(graph.edges.some(e => e.from === 'o/other#svc' && e.to === 'o/mono#apps/web'), JSON.stringify(graph.edges));
  // repo/id would read as org/repo/id here, so that short alias is not registered for a "/" id.
  assert.equal(atlas.resolveRef('urn:service:mono/apps/web'), null);
});

function fixture() {
  const atlas = new FederatedAtlas();
  atlas.ingestBatch([
    { org: 'o', repo: 'pay', domain: 'payments', model: {
      nodes: [{ id: 'api' }, { id: 'vault', classification: 'restricted', domain: 'secops' }],
      edges: [{ from: 'api', to: 'vault' }, { from: 'vault', to: 'urn:service:o/nowhere/x' }, { from: 'api', to: 'urn:service:o/nowhere/y' }]
    } },
    { org: 'o', repo: 'web', domain: 'web', model: { nodes: [{ id: 'ui' }], edges: [{ from: 'ui', to: 'urn:service:o/pay/api' }] } }
  ]);
  const subject = { roles: ['viewer'], clearance: 'internal', domains: ['payments'] };
  const visible = r => authorize(subject, 'atlas:read', { domain: r.domain, classification: r.classification }).allowed;
  return { atlas, visible };
}

test('graph mode: visible repos list only visible node keys and counts', () => {
  const { atlas, visible } = fixture();
  const g = atlas.getEnterpriseGraph({ visible });
  // edgeCount (audit round 4): the repo's own raw edges less those from a hidden node, so
  // api->vault (to a hidden node) and api->nowhere/y count; vault->nowhere/x does not.
  assert.deepEqual(g.repos.map(r => [r.repoKey, r.nodeKeys, r.nodeCount, r.edgeCount]), [['o/pay', ['o/pay#api'], 1, 2]]);
  // The stored record is untouched.
  assert.equal(atlas.repos.get('o/pay').nodeCount, 2);
});

test('graph mode: unresolved refs from hidden nodes are dropped; a hidden target reads as unresolved', () => {
  const { atlas, visible } = fixture();
  const g = atlas.getEnterpriseGraph({ visible });
  assert.deepEqual(g.unresolvedRefs.map(u => [u.fromRef, u.toRef, u.missing]), [
    ['api', 'vault', 'to'],
    ['api', 'urn:service:o/nowhere/y', 'to']
  ]);
  assert.equal(g.stats.unresolvedRefCount, 2);
  // Without visible, the view is unchanged.
  assert.equal(atlas.getEnterpriseGraph().unresolvedRefs.length, 2);
});

test('catalog: with visible set, in/out degree count only visible neighbours', () => {
  const { atlas, visible } = fixture();
  const items = atlas.searchCatalog({ visible }).items;
  assert.deepEqual(items.map(i => [i.key, i.inDegree, i.outDegree]), [['o/pay#api', 0, 0]]);
  const all = atlas.searchCatalog({}).items.find(i => i.key === 'o/pay#api');
  assert.deepEqual([all.inDegree, all.outDegree], [1, 1]);
});

test('scope: an empty domains or workspaces list matches nothing; only an absent claim is unscoped', () => {
  const viewer = { roles: ['viewer'], clearance: 'internal' };
  assert.equal(authorize({ ...viewer, domains: [] }, 'atlas:read', { domain: 'secops' }).allowed, false);
  assert.equal(authorize({ ...viewer, workspaces: [] }, 'model:read', { workspace: 'w' }).allowed, false);
  assert.equal(authorize(viewer, 'atlas:read', { domain: 'secops' }).allowed, true);
  assert.equal(authorize({ ...viewer, domains: ['*'] }, 'atlas:read', { domain: 'secops' }).allowed, true);

  const token = signJwt({ sub: 'u', exp: EXP, domains: [] }, 's', { alg: 'HS256' });
  const { subject } = verifyJwt(token, { key: 's' });
  assert.deepEqual(subject.domains, []);
  assert.equal(authorize(subject, 'atlas:read', { domain: 'secops' }).allowed, false);

  const redacted = redactModelForSubject({ nodes: [{ id: 'a', domain: 'secops' }, { id: 'b' }] }, { ...viewer, domains: [] });
  assert.deepEqual(redacted.nodes.map(n => n.id), ['b']);

  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const xml = createSignedSamlAssertion({ attributes: { roles: ['viewer'], domains: [] }, privateKeyPem: rsa.privateKey });
  const saml = verifySamlAssertion(xml, { publicKey: rsa.publicKey });
  assert.deepEqual(saml.domains, []);
  assert.equal(authorize(saml, 'atlas:read', { domain: 'secops' }).allowed, false);
});

test('jwt: a present nbf that is not a finite number is refused', () => {
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  for (const nbf of ['9999999999', null, {}, true]) {
    const h = b64({ alg: 'HS256' });
    const p = b64({ sub: 'u', exp: EXP, nbf });
    const sig = createHmac('sha256', 's').update(`${h}.${p}`).digest('base64url');
    assert.throws(() => verifyJwt(`${h}.${p}.${sig}`, { key: 's' }), /nbf/, JSON.stringify(nbf));
  }
  assert.equal(verifyJwt(signJwt({ sub: 'u', exp: EXP, nbf: 1 }, 's', { alg: 'HS256' }), { key: 's' }).verified, true);
});

test('cli: the public key must be RSA or Ed25519/Ed448 public key text, never a private key', () => {
  const env = pem => ({ UMLIMATOR_JWT_PUBLIC_KEY: pem, UMLIMATOR_JWT_AUDIENCE: 'hub' });
  const ed = generateKeyPairSync('ed25519');
  assert.throws(() => jwtConfigFromEnv(env(ed.privateKey.export({ format: 'pem', type: 'pkcs8' }))), /private key/);
  const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  assert.throws(() => jwtConfigFromEnv(env(ec.publicKey.export({ format: 'pem', type: 'spki' }))), /ec key/);
  const x = generateKeyPairSync('x25519');
  assert.throws(() => jwtConfigFromEnv(env(x.publicKey.export({ format: 'pem', type: 'spki' }))), /x25519 key/);
  assert.equal(jwtConfigFromEnv(env(ed.publicKey.export({ format: 'pem', type: 'spki' }))).key.asymmetricKeyType, 'ed25519');
});

test('cli + jwt: a JWKS keeps only usable signing keys; a token without kid needs a single key', () => {
  const a = generateKeyPairSync('ed25519');
  const b = generateKeyPairSync('ed25519');
  const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = (k, extra) => ({ ...k.publicKey.export({ format: 'jwk' }), ...extra });
  const env = keys => ({ UMLIMATOR_JWT_JWKS: JSON.stringify({ keys }), UMLIMATOR_JWT_AUDIENCE: 'hub' });

  assert.throws(() => jwtConfigFromEnv(env([jwk(a, { kid: 'a', use: 'enc' }), jwk(ec, { kid: 'e' })])), /no usable signing key/);
  assert.throws(() => jwtConfigFromEnv(env([{ ...a.privateKey.export({ format: 'jwk' }), kid: 'a' }])), /private key/);
  const config = jwtConfigFromEnv(env([jwk(a, { kid: 'a', use: 'enc' }), jwk(b, { kid: 'b', use: 'sig' }), jwk(ec, { kid: 'e' })]));
  assert.deepEqual(config.jwks.keys.map(k => k.kid), ['b']);

  // Kid-less token: one usable key is used; with two, the token is refused instead of guessed.
  const noKid = signJwt({ sub: 'u', exp: EXP, aud: 'hub' }, b.privateKey, { alg: 'EdDSA' });
  assert.equal(verifyJwt(noKid, { jwks: config.jwks, audience: 'hub' }).verified, true);
  const two = { keys: [jwk(a, { kid: 'a' }), jwk(b, { kid: 'b' })] };
  assert.throws(() => verifyJwt(noKid, { jwks: two, audience: 'hub' }), /no kid/);
  // Unsupported keys are never tried, even when the kid names them.
  const withEncKid = signJwt({ sub: 'u', exp: EXP, aud: 'hub' }, a.privateKey, { alg: 'EdDSA', kid: 'a' });
  assert.throws(() => verifyJwt(withEncKid, { jwks: { keys: [jwk(a, { kid: 'a', use: 'enc' })] }, audience: 'hub' }), /not found/);
  assert.equal(verifyJwt(withEncKid, { jwks: two, audience: 'hub' }).verified, true);
});

test('deploy: the k8s manifests do not call UMLIMATOR_JWT_AUDIENCE optional where a public key or JWKS needs it', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('../../../deploy/k8s/manifests.yaml', import.meta.url), 'utf8');
  assert.doesNotMatch(text, /optionally[^.]*UMLIMATOR_JWT_AUDIENCE/);
  assert.match(text, /UMLIMATOR_JWT_AUDIENCE \(required with UMLIMATOR_JWT_PUBLIC_KEY or\s*#\s*UMLIMATOR_JWT_JWKS/);
});
