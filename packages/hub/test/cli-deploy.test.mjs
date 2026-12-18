// The hub's entrypoint (src/cli.js) reads its JWT verification key from the environment, and the deploy manifests
// match what it runs: in-memory storage (one replica), autoscaling only when asked for, egress ports from values.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { jwtConfigFromEnv, hubOptionsFromEnv } from '../src/cli.js';
import { signJwt } from '../src/auth.js';
import { createHubServer } from '../src/server.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');
const read = rel => readFileSync(resolve(repoRoot, rel), 'utf8');

test('cli.js: jwt options from UMLIMATOR_JWT_* (secret, JWKS, issuer, audience); none set is null; two keys refused', () => {
  assert.equal(jwtConfigFromEnv({}), null);
  assert.deepEqual(jwtConfigFromEnv({ UMLIMATOR_JWT_SECRET: 's3cret', UMLIMATOR_JWT_ISSUER: 'https://idp', UMLIMATOR_JWT_AUDIENCE: 'hub' }),
    { key: 's3cret', issuer: 'https://idp', audience: 'hub' });
  const jwks = { keys: [{ kty: 'oct', k: 'c2VjcmV0', kid: 'k1' }] };
  assert.deepEqual(jwtConfigFromEnv({ UMLIMATOR_JWT_JWKS: JSON.stringify(jwks), UMLIMATOR_JWT_AUDIENCE: 'hub' }), { jwks, audience: 'hub' });
  assert.throws(() => jwtConfigFromEnv({ UMLIMATOR_JWT_SECRET: 'a', UMLIMATOR_JWT_JWKS: JSON.stringify(jwks) }), /only one/);
  assert.throws(() => jwtConfigFromEnv({ UMLIMATOR_JWT_JWKS: 'not json' }), /not JSON/);
  assert.deepEqual(hubOptionsFromEnv({ UMLIMATOR_REQUIRE_AUTH: '0', UMLIMATOR_OFFLINE: '0' }), {
    offline: false, requireAuth: false, jwt: null,
    defaultSubject: { sub: 'anonymous', email: 'anonymous', roles: ['viewer'], clearance: 'internal', contractor: false }
  });
  assert.equal(hubOptionsFromEnv({}).defaultSubject, undefined);
});

test('cli.js: with UMLIMATOR_REQUIRE_AUTH=0 a request without credentials acts as viewer (or UMLIMATOR_ANONYMOUS_ROLE); a bad role stops startup', async () => {
  assert.throws(() => hubOptionsFromEnv({ UMLIMATOR_REQUIRE_AUTH: '0', UMLIMATOR_ANONYMOUS_ROLE: 'root' }), /must be one of/);
  assert.deepEqual(hubOptionsFromEnv({ UMLIMATOR_REQUIRE_AUTH: '0', UMLIMATOR_ANONYMOUS_ROLE: 'Editor' }).defaultSubject.roles, ['editor']);
  const hub = createHubServer(hubOptionsFromEnv({ UMLIMATOR_REQUIRE_AUTH: '0' }));
  const addr = await hub.listen(0, '127.0.0.1');
  try {
    const base = `http://127.0.0.1:${addr.port}`;
    assert.equal((await fetch(`${base}/api/v1/atlas`)).status, 200);
    const write = await fetch(`${base}/api/v1/models`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'm1', workspace: 'default', model: { nodes: [] } }) });
    assert.equal(write.status, 403);
  } finally {
    await hub.close();
  }
});

test('cli.js: a hub started with UMLIMATOR_JWT_SECRET accepts a signed bearer token and still refuses none', async () => {
  const child = spawn(process.execPath, [resolve(repoRoot, 'packages/hub/src/cli.js')], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', UMLIMATOR_REQUIRE_AUTH: '1', UMLIMATOR_JWT_SECRET: 'test-secret', UMLIMATOR_JWT_AUDIENCE: 'umlimator-hub' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try {
    const port = await new Promise((ok, fail) => {
      let buf = '';
      child.stdout.on('data', d => {
        buf += d;
        const line = buf.split('\n').find(l => l.includes('hub.listening'));
        if (line) ok(JSON.parse(line).port);
      });
      child.on('exit', code => fail(new Error(`hub exited ${code}`)));
    });
    const base = `http://127.0.0.1:${port}`;
    assert.equal((await fetch(`${base}/api/v1/atlas`)).status, 401);
    const token = signJwt({ sub: 'admin@corp.local', aud: 'umlimator-hub', roles: ['admin'], clearance: 'restricted', domains: ['*'], exp: 4102444800 },
      'test-secret', { alg: 'HS256' });
    const res = await fetch(`${base}/api/v1/atlas`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.status, 200);
  } finally {
    child.kill();
  }
});

test('Helm: one replica and autoscaling off by default; hpa.yaml gated on autoscaling.enabled, which drops replicas', () => {
  const values = read('deploy/helm/umlimator-hub/values.yaml');
  assert.match(values, /^replicaCount:\s*1$/m);
  assert.match(values, /^autoscaling:\n\s+enabled:\s*false$/m);
  const hpaPath = 'deploy/helm/umlimator-hub/templates/hpa.yaml';
  assert.ok(existsSync(resolve(repoRoot, hpaPath)));
  const hpa = read(hpaPath);
  assert.match(hpa, /^\{\{- if \.Values\.autoscaling\.enabled \}\}/);
  assert.match(hpa, /kind: HorizontalPodAutoscaler/);
  assert.match(hpa, /\.Values\.autoscaling\.minReplicas/);
  const dep = read('deploy/helm/umlimator-hub/templates/deployment.yaml');
  assert.match(dep, /\{\{- if not \.Values\.autoscaling\.enabled \}\}\n\s+replicas: \{\{ \.Values\.replicaCount \}\}\n\s+\{\{- end \}\}/);
});

test('Helm and k8s: the ConfigMap holds only keys the hub reads, and REQUIRE_AUTH comes with a way to give it a JWT key', () => {
  const cli = read('packages/hub/src/cli.js') + read('packages/hub/src/server.js');
  for (const cm of [read('deploy/helm/umlimator-hub/templates/configmap.yaml'), read('deploy/k8s/manifests.yaml').split('---')[1]]) {
    const keys = [...cm.matchAll(/^\s{2}([A-Z][A-Z0-9_]+):/gm)].map(m => m[1]);
    assert.ok(keys.length >= 4);
    for (const k of keys) {
      if (k === 'NODE_ENV') continue;
      assert.ok(cli.includes(k), `${k} is read by the hub`);
    }
  }
  assert.match(read('deploy/helm/umlimator-hub/templates/deployment.yaml'), /secretRef:\n\s+name: \{\{ \. \}\}/);
  const k8s = read('deploy/k8s/manifests.yaml');
  assert.match(k8s, /secretRef:\n\s+name: umlimator-hub-auth\n\s+optional: true/);
  assert.match(k8s, /^\s+replicas: 1$/m);
  assert.doesNotMatch(k8s, /HorizontalPodAutoscaler/);
});

test('NetworkPolicy: egress ports come from values, and Helm and k8s allow the same CIDRs', () => {
  const netpol = read('deploy/helm/umlimator-hub/templates/networkpolicy.yaml');
  assert.doesNotMatch(netpol, /port: (5432|9000)\b/);
  assert.match(netpol, /port: \{\{ \$\.Values\.networkPolicy\.egressPorts\.postgres \}\}/);
  assert.match(netpol, /port: \{\{ \$\.Values\.networkPolicy\.egressPorts\.s3 \}\}/);
  const values = read('deploy/helm/umlimator-hub/values.yaml');
  const helmCidrs = [...values.split('allowedEgressCidrs:')[1].split('\n\n')[0].matchAll(/- "([^"]+)"/g)].map(m => m[1]);
  const k8sCidrs = [...read('deploy/k8s/manifests.yaml').matchAll(/cidr: (\S+)/g)].map(m => m[1]);
  assert.deepEqual(k8sCidrs, helmCidrs);
  assert.match(values, /egressPorts:\n\s+postgres: 5432\n\s+s3: 9000/);
});

test('Dockerfile: the healthcheck probes $PORT, and the app is copied as root (read-only to the runtime user)', () => {
  const dockerfile = read('deploy/docker/Dockerfile');
  assert.match(dockerfile, /process\.env\.PORT\|\|8080/);
  assert.doesNotMatch(dockerfile, /127\.0\.0\.1:8080/);
  assert.doesNotMatch(dockerfile, /--chown/);
});
