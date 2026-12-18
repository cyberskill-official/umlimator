import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { generateKeyPairSync, randomBytes } from 'node:crypto';

import {
  FederatedAtlas,
  parseUrn,
  buildUrn,
  InMemoryStorage,
  PostgresStorage,
  S3ArtifactStore,
  signSigV4,
  ReplayCache,
  parseSamlAssertion,
  createSignedSamlAssertion,
  verifySamlAssertion,
  signJwt,
  verifyJwt,
  ScimDirectory,
  authorize,
  redactModelForSubject,
  LocalKmsProvider,
  encryptModel,
  decryptModel,
  AuditLog,
  verifyAuditChain,
  formatCef,
  formatSplunkHec,
  formatDatadogLogs,
  formatAppFabric,
  SiemDispatcher,
  createHubServer
} from '../src/index.js';

function httpRequest({ port, method = 'GET', path = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const payload = body === null || body === undefined
      ? null
      : (typeof body === 'string' ? body : JSON.stringify(body));
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      method,
      path,
      headers: {
        ...(payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {}),
        ...headers
      }
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = text ? JSON.parse(text) : null; } catch { json = null; }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

test('FederatedAtlas: ingests 120 simulated repos, resolves cross-repo URNs, and computes cross-repo blast radius', () => {
  const u1 = parseUrn('urn:service:acme/payments/orders-api');
  assert.equal(u1.valid, true);
  assert.equal(u1.org, 'acme');
  assert.equal(u1.repo, 'payments');
  assert.equal(u1.id, 'orders-api');

  const u2 = parseUrn('urn:umlimator:ledger:settlement-worker');
  assert.equal(u2.valid, true);
  assert.equal(u2.repo, 'ledger');
  assert.equal(u2.id, 'settlement-worker');

  assert.equal(buildUrn({ org: 'acme', repo: 'core', id: 'kafka-bus' }), 'urn:service:acme/core/kafka-bus');

  const atlas = new FederatedAtlas();
  const businessUnits = ['retail', 'payments', 'logistics', 'risk', 'analytics', 'identity'];

  // Repo 0: core event bus + gateway
  atlas.ingestModel({
    org: 'acme',
    repo: 'event-backbone',
    businessUnit: 'platform',
    domain: 'messaging',
    tier: 'tier-1',
    owner: 'platform-team',
    model: {
      schemaVersion: 3,
      nodes: [
        { id: 'kafka-core', type: 'infra.broker', label: 'Enterprise Kafka Bus', props: { technology: 'Kafka', urn: 'urn:service:acme/event-backbone/kafka-core' } }
      ],
      edges: []
    }
  });

  // Ingest 120 federated microservice repositories across 6 business units
  // Repos 1..24 depend directly on kafka-core (4 per BU); Repos 25..120 depend transitively on Repos 1..24
  const entries = [];
  for (let i = 1; i <= 120; i++) {
    const bu = businessUnits[(i - 1) % businessUnits.length];
    const repo = `svc-repo-${String(i).padStart(3, '0')}`;
    const targetRef = i <= 24
      ? 'urn:service:acme/event-backbone/kafka-core'
      : `urn:umlimator:acme/svc-repo-${String(((i - 1) % 24) + 1).padStart(3, '0')}:api`;

    entries.push({
      org: 'acme',
      repo,
      businessUnit: bu,
      domain: `${bu}-domain`,
      tier: i <= 24 ? 'tier-1' : 'tier-2',
      owner: `${bu}-squad-${(i % 3) + 1}`,
      model: {
        schemaVersion: i % 2 === 0 ? 3 : 2,
        nodes: [
          { id: 'api', type: 'c4.Container', label: `${repo} API`, props: { technology: 'Node.js' } },
          { id: 'db', type: 'c4.Container', label: `${repo} DB`, props: { technology: 'PostgreSQL' } }
        ],
        edges: [
          { id: 'e-local', from: 'api', to: 'db', label: 'queries' },
          { id: 'e-cross', from: 'api', to: targetRef, label: 'publishes/consumes' }
        ]
      }
    });
  }

  atlas.ingestBatch(entries);
  const graph = atlas.getEnterpriseGraph();
  assert.equal(graph.stats.repoCount, 121);
  assert.equal(graph.stats.nodeCount, 1 + 120 * 2);
  assert.equal(graph.stats.unresolvedRefCount, 0);
  assert.ok(graph.stats.crossRepoEdgeCount >= 120);

  // Blast radius of upgrading kafka-core
  const blast = atlas.computeBlastRadius('urn:service:acme/event-backbone/kafka-core', { direction: 'dependents' });
  assert.equal(blast.directImpacted.length, 24);
  assert.equal(blast.transitiveImpacted.length, 96);
  assert.equal(blast.totalImpactedServices, 120);
  assert.equal(blast.impactedRepos.length, 120);
  assert.deepEqual(blast.impactedBusinessUnits, [...businessUnits].sort());
  assert.equal(blast.maxHops, 2);
  assert.ok(blast.severityScore > 80);

  // Service catalog search & export
  const search = atlas.searchCatalog({ businessUnit: 'payments', query: 'api', tier: 'tier-1' });
  assert.equal(search.total, 4);
  const exported = atlas.exportServiceCatalog();
  assert.equal(exported.kind, 'FederatedServiceCatalog');
  assert.equal(exported.summary.repositories, 121);
});

test('Storage Drivers: InMemoryStorage, PostgresStorage parameterized SQL, and S3ArtifactStore SigV4', async () => {
  // 1. InMemoryStorage
  const mem = new InMemoryStorage();
  assert.equal((await mem.healthCheck()).ok, true);
  const saved1 = await mem.saveModel({ id: 'm1', workspace: 'ws1', domain: 'payments', payload: { title: 'M1', schemaVersion: 3 } });
  const saved2 = await mem.saveModel({ id: 'm1', workspace: 'ws1', domain: 'payments', payload: { title: 'M1 v2', schemaVersion: 3 } });
  assert.equal(saved1.version, 1);
  assert.equal(saved2.version, 2);
  assert.equal((await mem.getModelVersions('m1')).length, 2);
  assert.equal((await mem.listModels({ domain: 'payments' })).length, 1);

  // 2. PostgresStorage parameterized SQL check
  const recordedQueries = [];
  const mockPg = {
    async query(sql, params = []) {
      recordedQueries.push({ sql, params });
      if (sql.includes('RETURNING')) {
        return { rows: [{ id: params[0], version: 1, workspace: params[1] }] };
      }
      if (sql.includes('SELECT 1 AS ok')) return { rows: [{ ok: 1 }] };
      return { rows: [], rowCount: 1 };
    }
  };
  const pg = new PostgresStorage(mockPg);
  await pg.migrateSchema();
  assert.ok(recordedQueries[0].sql.includes('CREATE TABLE IF NOT EXISTS hub_models'));
  const hostileId = "x'; DROP TABLE hub_models; --";
  await pg.saveModel({ id: hostileId, payload: { title: 'Safe' } });
  const insertCall = recordedQueries.find(q => q.sql.includes('INSERT INTO hub_models'));
  assert.ok(insertCall);
  assert.equal(insertCall.params[0], hostileId);
  assert.equal(insertCall.sql.includes('DROP TABLE'), false);

  // 3. S3ArtifactStore + SigV4
  const fixedDate = new Date('2026-12-08T00:00:00.000Z');
  const sig = signSigV4({
    method: 'PUT',
    bucket: 'corp-arch-bucket',
    key: 'models/bookshop.json',
    body: '{"ok":true}',
    accessKeyId: 'AKIAEXAMPLE',
    secretAccessKey: 'SECRETKEYEXAMPLE',
    region: 'us-east-1',
    date: fixedDate
  });
  assert.match(sig.headers.authorization, /^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE\/20261208\/us-east-1\/s3\/aws4_request/);
  assert.match(sig.signature, /^[0-9a-f]{64}$/);

  const s3 = new S3ArtifactStore({
    bucket: 'corp-arch-bucket',
    offline: true,
    accessKeyId: 'AKIAEXAMPLE',
    secretAccessKey: 'SECRETKEYEXAMPLE'
  });
  await s3.putObject('models/bookshop.json', { title: 'Bookshop' }, { date: fixedDate });
  const got = await s3.getObject('models/bookshop.json', { date: fixedDate });
  assert.equal(JSON.parse(got.body.toString('utf8')).title, 'Bookshop');
  const listed = await s3.listObjectsV2('models/', { date: fixedDate });
  assert.deepEqual(listed.keys, ['umlimator-hub/models/bookshop.json']);
  assert.equal((await s3.headObject('models/bookshop.json', { date: fixedDate })).exists, true);
  await s3.deleteObject('models/bookshop.json', { date: fixedDate });
  assert.equal((await s3.headObject('models/bookshop.json', { date: fixedDate })).exists, false);
});

test('IAM: SAML 2.0 XML-DSig, OIDC JWT (RS256/HS256/EdDSA), SCIM 2.0, and RBAC/ABAC contractor redaction', () => {
  // 1. SAML 2.0 signed assertion
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const fixedNow = new Date('2026-12-08T12:00:00.000Z');
  const samlXml = createSignedSamlAssertion({
    id: '_assert_1001',
    issuer: 'https://sso.corp.internal',
    nameId: 'alice@corp.internal',
    audience: 'https://hub.corp.internal',
    notBefore: '2026-12-08T11:55:00.000Z',
    notOnOrAfter: '2026-12-08T12:10:00.000Z',
    attributes: {
      email: 'alice@corp.internal',
      roles: ['editor', 'reviewer'],
      domains: ['payments', 'orders'],
      clearance: 'confidential',
      contractor: 'false'
    },
    privateKeyPem: rsa.privateKey
  });

  const parsedSaml = parseSamlAssertion(Buffer.from(samlXml, 'utf8').toString('base64'));
  assert.equal(parsedSaml.nameId, 'alice@corp.internal');
  const replaySet = new Set();
  const verifiedSaml = verifySamlAssertion(samlXml, {
    publicKey: rsa.publicKey,
    issuer: 'https://sso.corp.internal',
    audience: 'https://hub.corp.internal',
    seenAssertionIds: replaySet,
    now: fixedNow
  });
  assert.equal(verifiedSaml.verified, true);
  assert.deepEqual(verifiedSaml.roles, ['editor', 'reviewer']);

  // Replay protection
  assert.throws(() => verifySamlAssertion(samlXml, {
    publicKey: rsa.publicKey,
    seenAssertionIds: replaySet,
    now: fixedNow
  }), /replay detected/);

  // Tamper protection
  const tamperedXml = samlXml.replace('alice@corp.internal', 'mallory@corp.internal');
  assert.throws(() => verifySamlAssertion(tamperedXml, {
    publicKey: rsa.publicKey,
    now: fixedNow
  }), /DigestValue mismatch/);

  // SAML Reference URI mismatch rejection (XML signature wrapping defense)
  const badRefXml = samlXml.replace('URI="#_assert_1001"', 'URI="#_wrong_id"');
  assert.throws(() => verifySamlAssertion(badRefXml, {
    publicKey: rsa.publicKey,
    now: fixedNow
  }), /Reference> URI mismatch/);

  // SAML disallowed SignatureMethod rejection (e.g. rsa-sha1)
  const badAlgXml = samlXml.replace('http://www.w3.org/2001/04/xmldsig-more#rsa-sha256', 'http://www.w3.org/2000/09/xmldsig#rsa-sha1');
  assert.throws(() => verifySamlAssertion(badAlgXml, {
    publicKey: rsa.publicKey,
    now: fixedNow
  }), /SignatureMethod algorithm not permitted/);

  // 2. OIDC JWT (RS256 via JWKS, HS256, EdDSA via JWK)
  const exp = Math.floor(fixedNow.getTime() / 1000) + 600;
  const rsaJwk = { ...rsa.publicKey.export({ format: 'jwk' }), kid: 'rsa-1', use: 'sig', alg: 'RS256' };
  const rsToken = signJwt({ sub: 'u1', email: 'u1@corp.internal', iss: 'https://oidc.corp', aud: 'umlimator-hub', roles: ['admin'], exp }, rsa.privateKey, { alg: 'RS256', kid: 'rsa-1' });
  const rsOut = verifyJwt(rsToken, { jwks: { keys: [rsaJwk] }, issuer: 'https://oidc.corp', audience: 'umlimator-hub', now: fixedNow });
  assert.equal(rsOut.subject.sub, 'u1');
  assert.deepEqual(rsOut.subject.roles, ['admin']);

  const hsSecret = randomBytes(32);
  const hsToken = signJwt({ sub: 'u2', iss: 'https://oidc.corp', aud: 'umlimator-hub', role: 'viewer', exp }, hsSecret, { alg: 'HS256' });
  assert.equal(verifyJwt(hsToken, { key: hsSecret, now: fixedNow }).subject.sub, 'u2');

  const ed = generateKeyPairSync('ed25519');
  const edJwk = ed.publicKey.export({ format: 'jwk' });
  const edToken = signJwt({ sub: 'u3', iss: 'https://oidc.corp', aud: 'umlimator-hub', roles: ['editor'], exp }, ed.privateKey, { alg: 'EdDSA' });
  assert.equal(verifyJwt(edToken, { jwk: edJwk, now: fixedNow }).subject.sub, 'u3');

  // Reject RS256 -> HS256 algorithm confusion attack (PEM string, KeyObject, and JWK)
  const rsaPublicPem = rsa.publicKey.export({ type: 'spki', format: 'pem' });
  const forgedHsFromPubPem = signJwt({ sub: 'attacker', roles: ['admin'], exp }, Buffer.from(rsaPublicPem, 'utf8'), { alg: 'HS256' });
  assert.throws(() => verifyJwt(forgedHsFromPubPem, { key: rsaPublicPem, now: fixedNow }), /algorithm confusion rejected/);
  assert.throws(() => verifyJwt(forgedHsFromPubPem, { key: rsaPublicPem, algorithms: ['RS256', 'HS256'], now: fixedNow }), /algorithm confusion rejected/);
  assert.throws(() => verifyJwt(forgedHsFromPubPem, { key: rsa.publicKey, now: fixedNow }), /algorithm confusion rejected/);
  assert.throws(() => verifyJwt(forgedHsFromPubPem, { jwk: rsaJwk, now: fixedNow }), /algorithm confusion rejected/);

  // Reject EdDSA -> HS256 algorithm confusion attack
  const edPublicPem = ed.publicKey.export({ type: 'spki', format: 'pem' });
  const forgedHsFromEdPem = signJwt({ sub: 'attacker', roles: ['admin'], exp }, Buffer.from(edPublicPem, 'utf8'), { alg: 'HS256' });
  assert.throws(() => verifyJwt(forgedHsFromEdPem, { key: edPublicPem, now: fixedNow }), /algorithm confusion rejected/);

  // Reject alg:none
  const noneJwt = `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: 'x' })).toString('base64url')}.`;
  assert.throws(() => verifyJwt(noneJwt, { key: hsSecret }), /"none" is rejected/);

  // 3. SCIM 2.0 CRUD + PATCH + filter
  const scim = new ScimDirectory();
  const c1 = scim.handleRequest({ method: 'POST', path: '/scim/v2/Users', body: { userName: 'bob@vendor.ext', displayName: 'Bob Contractor' } });
  assert.equal(c1.status, 201);
  const bobId = c1.body.id;

  const listFiltered = scim.handleRequest({ method: 'GET', path: '/scim/v2/Users', query: { filter: 'userName eq "bob@vendor.ext"' } });
  assert.equal(listFiltered.body.totalResults, 1);

  const g1 = scim.handleRequest({ method: 'POST', path: '/scim/v2/Groups', body: { displayName: 'ExternalContractors', members: [{ value: bobId }] } });
  assert.equal(g1.status, 201);

  const patched = scim.handleRequest({
    method: 'PATCH',
    path: `/scim/v2/Users/${bobId}`,
    body: { Operations: [{ op: 'replace', path: 'active', value: false }] }
  });
  assert.equal(patched.body.active, false);

  const del = scim.handleRequest({ method: 'DELETE', path: `/scim/v2/Users/${bobId}` });
  assert.equal(del.status, 204);
  assert.equal(scim.getGroup(g1.body.id).members.length, 0);

  // 4. RBAC + ABAC + Contractor Perspective Redaction
  const contractor = {
    sub: 'contractor-1',
    roles: ['viewer'],
    contractor: true,
    clearance: 'public',
    domains: ['storefront'],
    allowedViews: ['public-context']
  };
  assert.equal(authorize(contractor, 'model:read', { domain: 'storefront', classification: 'public', view: 'public-context' }).allowed, true);
  assert.equal(authorize(contractor, 'model:read', { domain: 'storefront', classification: 'confidential', view: 'public-context' }).allowed, false);
  assert.equal(authorize(contractor, 'model:read', { domain: 'payments', classification: 'public', view: 'public-context' }).allowed, false);
  assert.equal(authorize(contractor, 'model:write', { domain: 'storefront', classification: 'public' }).allowed, false);

  const sensitiveModel = {
    schemaVersion: 3,
    title: 'Core Platform',
    nodes: [
      { id: 'web', label: 'Storefront', domain: 'storefront', classification: 'public', props: { technology: 'React', ownerEmail: 'internal@corp.com', ipAddress: '10.2.3.4' } },
      { id: 'vault', label: 'PCI Token Vault', domain: 'payments', classification: 'restricted', internalOnly: true, props: { secrets: 'key-material' } }
    ],
    edges: [
      { id: 'e1', from: 'web', to: 'vault', label: 'tokenizes' }
    ],
    views: [
      {
        id: 'public-context',
        diagram: 'c4.context',
        nodeIds: ['web', 'vault'],
        nodes: [
          { id: 'local-pub', label: 'Public CDN', domain: 'storefront', classification: 'public', props: { ipAddress: '192.0.2.1' } },
          { id: 'local-secret', label: 'Internal Bastion', domain: 'storefront', classification: 'confidential', internalOnly: true }
        ],
        containers: [
          { id: 'c-pub', label: 'Frontend Zone', domain: 'storefront', classification: 'public', nodeIds: ['web', 'local-pub', 'local-secret', 'vault'] },
          { id: 'c-sec', label: 'Restricted Vault Zone', domain: 'payments', classification: 'restricted', nodeIds: ['vault'] }
        ],
        edges: [
          'e1',
          { id: 'v-e-ok', from: 'web', to: 'local-pub' },
          { id: 'v-e-secret', from: 'web', to: 'local-secret' }
        ]
      },
      { id: 'internal-sec', diagram: 'sec.threat-model', classification: 'restricted', nodeIds: ['web', 'vault'], edges: ['e1'] }
    ]
  };

  const redacted = redactModelForSubject(sensitiveModel, contractor);
  assert.equal(redacted._redaction.redacted, true);
  assert.equal(redacted.nodes.map(n => n.id).join(','), 'web');
  assert.equal(redacted.nodes[0].props.ownerEmail, undefined);
  assert.equal(redacted.nodes[0].props.ipAddress, undefined);
  assert.equal(redacted.nodes[0].props.technology, 'React');
  assert.equal(redacted.edges.length, 0);
  assert.deepEqual(redacted.views.map(v => v.id), ['public-context']);
  assert.deepEqual(redacted.views[0].nodeIds, ['web']);
  assert.deepEqual(redacted.views[0].nodes.map(n => n.id), ['local-pub']);
  assert.equal(redacted.views[0].nodes[0].props.ipAddress, undefined);
  assert.deepEqual(redacted.views[0].containers.map(c => c.id), ['c-pub']);
  assert.deepEqual(redacted.views[0].containers[0].nodeIds, ['web', 'local-pub']);
  assert.deepEqual(redacted.views[0].edges.map(e => e.id), ['v-e-ok']);
});

test('Bounded caches: SAML ReplayCache TTL/maxSize eviction & AuditLog ring-buffer cap', () => {
  const replay = new ReplayCache({ maxSize: 2, ttlMs: 5000 });
  replay.add('_id_1', 10_000, 1000);
  replay.add('_id_2', 10_000, 1000);
  assert.equal(replay.has('_id_1', 1500), true);
  // Adding a 3rd entry evicts oldest (_id_1)
  replay.add('_id_3', 10_000, 2000);
  assert.equal(replay.size, 2);
  assert.equal(replay.has('_id_1', 2000), false);
  assert.equal(replay.has('_id_2', 2000), true);
  assert.equal(replay.has('_id_3', 2000), true);
  // TTL expiration clears expired entries
  assert.equal(replay.has('_id_2', 12_000), false);

  const boundedAudit = new AuditLog([], { maxInMemoryEvents: 3 });
  for (let i = 1; i <= 5; i++) {
    boundedAudit.append({
      actor: `user-${i}`,
      action: 'model:read',
      resource: `m-${i}`,
      timestamp: `2026-12-08T10:0${i}:00.000Z`
    });
  }
  assert.equal(boundedAudit.events.length, 3);
  assert.deepEqual(boundedAudit.events.map(e => e.seq), [3, 4, 5]);
  const verifyRing = boundedAudit.verify();
  assert.equal(verifyRing.valid, true);
  assert.equal(verifyRing.count, 3);
});

test('Security: BYOK KMS AES-256-GCM envelope round-trip & tamper-evident SHA-256 SIEM audit chain', async () => {
  const kms = new LocalKmsProvider({ 'cmk-prod-01': randomBytes(32) });
  const original = {
    schemaVersion: 3,
    title: 'Payments Core',
    nodes: [{ id: 'ledger', label: 'Ledger DB' }],
    edges: []
  };

  const envelope = await encryptModel(original, {
    kms,
    keyId: 'cmk-prod-01',
    aad: { modelId: 'payments-core', domain: 'payments' }
  });
  assert.equal(envelope.alg, 'AES-256-GCM');
  assert.ok(envelope.ciphertext);
  assert.equal(envelope.ciphertext.includes('Ledger DB'), false);

  const decrypted = await decryptModel(envelope, { kms });
  assert.deepEqual(decrypted, original);

  // Tamper ciphertext -> GCM authTag verification fails
  const tamperedEnv = { ...envelope, ciphertext: Buffer.from('corrupted-bytes').toString('base64') };
  await assert.rejects(() => decryptModel(tamperedEnv, { kms }));

  // Immutable Hash-Chained Audit Log + Tamper Detection
  const audit = new AuditLog();
  audit.append({ actor: 'alice@corp', action: 'model:write', resource: 'payments-core', timestamp: '2026-12-08T10:00:00.000Z' });
  audit.append({ actor: 'bob@corp', action: 'model:read', resource: 'payments-core', outcome: 'denied', timestamp: '2026-12-08T10:01:00.000Z' });
  audit.append({ actor: 'alice@corp', action: 'model:approve', resource: 'payments-core', timestamp: '2026-12-08T10:02:00.000Z' });

  const ok = audit.verify();
  assert.equal(ok.valid, true);
  assert.equal(ok.count, 3);

  const exported = audit.exportEvents();
  const forged = structuredClone(exported);
  forged[1].outcome = 'success';
  const bad = verifyAuditChain(forged);
  assert.equal(bad.valid, false);
  assert.equal(bad.brokenIndex, 1);

  // SIEM exporters
  const cef = formatCef(exported[1]);
  assert.match(cef, /^CEF:0\|CyberSkill\|EnterpriseHub\|/);
  assert.match(cef, /\|7\|/);

  const splunk = formatSplunkHec(exported);
  assert.equal(splunk.split('\n').length, 3);
  assert.equal(JSON.parse(splunk.split('\n')[0]).sourcetype, 'umlimator:hub:audit');

  const dd = formatDatadogLogs(exported);
  assert.equal(dd[1].status, 'warn');

  const ocsf = formatAppFabric(exported);
  assert.equal(JSON.parse(ocsf.split('\n')[0]).class_uid, 6003);

  const dispatcher = new SiemDispatcher({ offline: true });
  await assert.rejects(() => dispatcher.export('splunk', exported, { endpoint: 'https://splunk.external/hec' }), /UMLIMATOR_OFFLINE=1/);
  const dry = await dispatcher.export('appfabric', exported);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.count, 3);
});

test('Server: Live air-gapped node:http server cycle on 127.0.0.1:0', async () => {
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...rsa.publicKey.export({ format: 'jwk' }), kid: 'hub-key-1' };
  const kms = new LocalKmsProvider({ 'cmk-hub': randomBytes(32) });

  const hub = createHubServer({
    offline: true,
    kms,
    kmsKeyId: 'cmk-hub',
    jwt: { jwks: { keys: [jwk] }, issuer: 'https://idp.airgap.local', audience: 'umlimator-hub' }
  });

  const addr = await hub.listen(0, '127.0.0.1');
  const port = addr.port;

  try {
    // 1. Health & Readiness
    const health = await httpRequest({ port, path: '/healthz' });
    assert.equal(health.status, 200);
    assert.equal(health.json.offline, true);

    const ready = await httpRequest({ port, path: '/readyz' });
    assert.equal(ready.status, 200);
    assert.equal(ready.json.auditChainValid, true);

    // 2. Unauthenticated rejected
    const unauth = await httpRequest({ port, path: '/api/v1/atlas' });
    assert.equal(unauth.status, 401);

    const exp = Math.floor(Date.now() / 1000) + 3600;
    const adminJwt = signJwt({
      sub: 'sec-admin@corp.local',
      iss: 'https://idp.airgap.local',
      aud: 'umlimator-hub',
      roles: ['admin'],
      clearance: 'restricted',
      domains: ['*'],
      exp
    }, rsa.privateKey, { alg: 'RS256', kid: 'hub-key-1' });

    const contractorJwt = signJwt({
      sub: 'ext-contractor@partner.com',
      iss: 'https://idp.airgap.local',
      aud: 'umlimator-hub',
      roles: ['viewer'],
      contractor: true,
      clearance: 'public',
      domains: ['storefront'],
      allowedViews: ['public-ctx'],
      exp
    }, rsa.privateKey, { alg: 'RS256', kid: 'hub-key-1' });

    // 3. Ingest federated repos via HTTP
    const ingestRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/v1/atlas/ingest',
      headers: { authorization: `Bearer ${adminJwt}` },
      body: {
        repos: [
          {
            org: 'corp',
            repo: 'auth-svc',
            businessUnit: 'identity',
            domain: 'security',
            model: { schemaVersion: 3, nodes: [{ id: 'idp', label: 'Identity Provider' }], edges: [] }
          },
          {
            org: 'corp',
            repo: 'checkout-svc',
            businessUnit: 'commerce',
            domain: 'payments',
            model: {
              schemaVersion: 3,
              nodes: [{ id: 'checkout', label: 'Checkout API' }],
              edges: [{ id: 'e1', from: 'checkout', to: 'urn:service:corp/auth-svc/idp', label: 'validates tokens' }]
            }
          }
        ]
      }
    });
    assert.equal(ingestRes.status, 201);
    assert.equal(ingestRes.json.ingestedCount, 2);

    // 4. Blast radius query over HTTP
    const blastRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/v1/blast-radius',
      headers: { authorization: `Bearer ${adminJwt}` },
      body: { target: 'urn:service:corp/auth-svc/idp', direction: 'dependents' }
    });
    assert.equal(blastRes.status, 200);
    assert.equal(blastRes.json.totalImpactedServices, 1);
    assert.deepEqual(blastRes.json.impactedBusinessUnits, ['commerce']);

    // 5. Save BYOK encrypted model + read back as admin vs contractor
    const saveRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/v1/models',
      headers: { authorization: `Bearer ${adminJwt}` },
      body: {
        id: 'storefront-arch',
        domain: 'storefront',
        classification: 'public',
        model: {
          schemaVersion: 3,
          title: 'Storefront Architecture',
          nodes: [
            { id: 'ui', label: 'Web UI', domain: 'storefront', classification: 'public', props: { technology: 'Svelte', secrets: 'never-expose' } },
            { id: 'core-db', label: 'Core DB', domain: 'payments', classification: 'restricted', internalOnly: true }
          ],
          edges: [{ id: 'e1', from: 'ui', to: 'core-db' }],
          views: [
            { id: 'public-ctx', diagram: 'c4.context', nodeIds: ['ui', 'core-db'], edges: ['e1'] },
            { id: 'secret-view', diagram: 'sec.threat-model', classification: 'restricted', nodeIds: ['core-db'] }
          ]
        }
      }
    });
    assert.equal(saveRes.status, 201);
    assert.equal(saveRes.json.encrypted, true);

    const contractorRead = await httpRequest({
      port,
      path: '/api/v1/models/storefront-arch?view=public-ctx',
      headers: { authorization: `Bearer ${contractorJwt}` }
    });
    assert.equal(contractorRead.status, 200);
    assert.equal(contractorRead.json.model._redaction.redacted, true);
    assert.deepEqual(contractorRead.json.model.nodes.map(n => n.id), ['ui']);
    assert.equal(contractorRead.json.model.nodes[0].props.secrets, undefined);

    const contractorWrite = await httpRequest({
      port,
      method: 'POST',
      path: '/api/v1/models',
      headers: { authorization: `Bearer ${contractorJwt}` },
      body: { id: 'x', domain: 'storefront', classification: 'public', model: { title: 'x' } }
    });
    assert.equal(contractorWrite.status, 403);

    // 6. SCIM user provisioning over HTTP
    const scimRes = await httpRequest({
      port,
      method: 'POST',
      path: '/scim/v2/Users',
      headers: { authorization: `Bearer ${adminJwt}` },
      body: { userName: 'carol@corp.local', displayName: 'Carol Architect' }
    });
    assert.equal(scimRes.status, 201);

    // 7. Audit verify & SIEM export
    const auditVerify = await httpRequest({
      port,
      path: '/api/v1/audit/verify',
      headers: { authorization: `Bearer ${adminJwt}` }
    });
    assert.equal(auditVerify.status, 200);
    assert.equal(auditVerify.json.valid, true);

    const siemExport = await httpRequest({
      port,
      path: '/api/v1/audit/export?format=splunk',
      headers: { authorization: `Bearer ${adminJwt}` }
    });
    assert.equal(siemExport.status, 200);
    assert.equal(siemExport.json.target, 'splunk');
    assert.ok(siemExport.json.count >= 5);
  } finally {
    await hub.close();
  }
});

test('hub server enforces stored scope on upsert, per-entry ingest domains, and authorizes before 404', async () => {
  const hub = createHubServer({ offline: true, allowHeaderSubject: true });
  const addr = await hub.listen(0, '127.0.0.1');
  const port = addr.port;
  const as = (subject) => ({ 'x-hub-subject': JSON.stringify(subject) });
  const admin = { sub: 'admin@corp.local', roles: ['admin'], clearance: 'restricted', domains: ['*'] };
  const editorA = { sub: 'editor-a@corp.local', roles: ['editor'], clearance: 'restricted', workspaces: ['team-a'], domains: ['platform'] };
  try {
    const seed = await httpRequest({
      port, method: 'POST', path: '/api/v1/models', headers: as(admin),
      body: { id: 'shared-id', workspace: 'team-b', domain: 'platform', classification: 'confidential', model: { title: 'Team B model' } }
    });
    assert.equal(seed.status, 201);

    // A scoped editor names its own workspace in the body but the id belongs to team-b.
    const overwrite = await httpRequest({
      port, method: 'POST', path: '/api/v1/models', headers: as(editorA),
      body: { id: 'shared-id', workspace: 'team-a', domain: 'platform', classification: 'internal', model: { title: 'hijack' } }
    });
    assert.equal(overwrite.status, 403);
    const after = await httpRequest({ port, path: '/api/v1/models/shared-id', headers: as(admin) });
    assert.equal(after.status, 200);
    assert.equal(after.json.workspace, 'team-b');
    assert.equal(after.json.classification, 'confidential');

    // The same editor may still create and update models in its own workspace.
    const own = await httpRequest({
      port, method: 'POST', path: '/api/v1/models', headers: as(editorA),
      body: { id: 'own-id', workspace: 'team-a', domain: 'platform', model: { title: 'mine' } }
    });
    assert.equal(own.status, 201);
    const ownAgain = await httpRequest({
      port, method: 'POST', path: '/api/v1/models', headers: as(editorA),
      body: { id: 'own-id', workspace: 'team-a', domain: 'platform', model: { title: 'mine v2' } }
    });
    assert.equal(ownAgain.status, 201);

    // Atlas ingest checks every entry's domain, not only the envelope's.
    const ingest = await httpRequest({
      port, method: 'POST', path: '/api/v1/atlas/ingest', headers: as(editorA),
      body: { domain: 'platform', repos: [
        { org: 'corp', repo: 'ok-svc', domain: 'platform', model: { nodes: [], edges: [] } },
        { org: 'corp', repo: 'pay-svc', domain: 'payments', model: { nodes: [], edges: [] } }
      ] }
    });
    assert.equal(ingest.status, 403);

    // Missing ids: no role -> 403, scoped subject -> 403, unrestricted subject -> 404.
    const noRole = await httpRequest({ port, method: 'DELETE', path: '/api/v1/models/nope', headers: as({ sub: 'v', roles: ['viewer'] }) });
    assert.equal(noRole.status, 403);
    const scopedMissing = await httpRequest({ port, path: '/api/v1/models/nope', headers: as(editorA) });
    assert.equal(scopedMissing.status, 403);
    const scopedOther = await httpRequest({ port, path: '/api/v1/models/shared-id', headers: as(editorA) });
    assert.equal(scopedOther.status, 403);
    const adminMissing = await httpRequest({ port, path: '/api/v1/models/nope', headers: as(admin) });
    assert.equal(adminMissing.status, 404);
  } finally {
    await hub.close();
  }
});
