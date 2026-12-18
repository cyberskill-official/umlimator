import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');
const readRepoFile = rel => readFileSync(resolve(repoRoot, rel), 'utf8');

test('Dockerfile: multi-stage, non-root, UMLIMATOR_OFFLINE=1, and offline healthcheck', () => {
  const dockerfile = readRepoFile('deploy/docker/Dockerfile');
  // both stages use the same base, pinned by digest so a re-pushed tag never changes the build
  assert.match(dockerfile, /FROM node:26\.14\.0-alpine@sha256:[0-9a-f]{64} AS builder/);
  assert.match(dockerfile, /FROM node:26\.14\.0-alpine@sha256:[0-9a-f]{64} AS runtime/);
  const bases = [...dockerfile.matchAll(/^FROM (\S+)/gm)].map(m => m[1]);
  assert.equal(new Set(bases).size, 1, bases.join(', '));
  assert.match(dockerfile, /UMLIMATOR_OFFLINE=1/);
  assert.match(dockerfile, /USER 10001:10001/);
  assert.match(dockerfile, /HEALTHCHECK/);
  assert.match(dockerfile, /\/healthz/);
  assert.doesNotMatch(dockerfile, /npm install|curl |wget /);
});

test('Helm chart: Chart.yaml, values.yaml, and all templates exist with air-gap & security defaults', () => {
  const files = [
    'deploy/helm/umlimator-hub/Chart.yaml',
    'deploy/helm/umlimator-hub/values.yaml',
    'deploy/helm/umlimator-hub/templates/deployment.yaml',
    'deploy/helm/umlimator-hub/templates/service.yaml',
    'deploy/helm/umlimator-hub/templates/configmap.yaml',
    'deploy/helm/umlimator-hub/templates/networkpolicy.yaml',
    'deploy/helm/umlimator-hub/templates/ingress.yaml'
  ];
  for (const f of files) {
    assert.ok(existsSync(resolve(repoRoot, f)), `Missing Helm file: ${f}`);
  }

  const chart = readRepoFile('deploy/helm/umlimator-hub/Chart.yaml');
  assert.match(chart, /^apiVersion:\s*v2/m);
  assert.match(chart, /^name:\s*umlimator-hub/m);

  const values = readRepoFile('deploy/helm/umlimator-hub/values.yaml');
  assert.match(values, /offline:\s*true/);
  assert.match(values, /denyExternalEgress:\s*true/);
  assert.match(values, /runAsNonRoot:\s*true/);
  assert.match(values, /readOnlyRootFilesystem:\s*true/);
  assert.match(values, /allowPrivilegeEscalation:\s*false/);

  const dep = readRepoFile('deploy/helm/umlimator-hub/templates/deployment.yaml');
  assert.match(dep, /kind:\s*Deployment/);
  assert.match(dep, /automountServiceAccountToken:\s*false/);
  assert.match(dep, /\/healthz/);
  assert.match(dep, /\/readyz/);

  const netpol = readRepoFile('deploy/helm/umlimator-hub/templates/networkpolicy.yaml');
  assert.match(netpol, /kind:\s*NetworkPolicy/);
  assert.match(netpol, /- Egress/);

  const cm = readRepoFile('deploy/helm/umlimator-hub/templates/configmap.yaml');
  assert.match(cm, /UMLIMATOR_OFFLINE:/);
});

test('Kubernetes manifests: Namespace, ConfigMap, Deployment, Service, NetworkPolicy with hardened securityContext (one replica, no HPA: in-memory storage)', () => {
  const manifests = readRepoFile('deploy/k8s/manifests.yaml');
  const docs = manifests.split(/^---\s*$/m).map(d => d.trim()).filter(Boolean);
  assert.equal(docs.length, 5);

  const kinds = docs.map(d => d.match(/^kind:\s*(\S+)/m)?.[1]);
  assert.deepEqual(kinds, ['Namespace', 'ConfigMap', 'Deployment', 'Service', 'NetworkPolicy']);

  assert.match(manifests, /pod-security\.kubernetes\.io\/enforce:\s*restricted/);
  assert.match(manifests, /UMLIMATOR_OFFLINE:\s*"1"/);
  assert.match(manifests, /runAsNonRoot:\s*true/);
  assert.match(manifests, /readOnlyRootFilesystem:\s*true/);
  assert.match(manifests, /allowPrivilegeEscalation:\s*false/);
  assert.match(manifests, /drop:\s*\n\s*-\s*ALL/);
  assert.match(manifests, /type:\s*RuntimeDefault/);
  assert.match(manifests, /kind:\s*NetworkPolicy/);
  assert.match(manifests, /- Egress/);
});

test('Supply-chain workflow and Enterprise Compliance docs are complete', () => {
  const workflow = readRepoFile('.github/workflows/supply-chain.yml');
  assert.match(workflow, /tools\/sbom\.mjs/);
  assert.match(workflow, /tools\/wcag-audit\.mjs/);
  assert.match(workflow, /actions\/attest-build-provenance@(?:v4|[0-9a-f]{40}\s*#\s*v4)/);
  assert.match(workflow, /sha256sum/);
  assert.match(workflow, /attestations:\s*write/);
  assert.match(workflow, /id-token:\s*write/);

  const complianceDocs = [
    'docs/compliance/README.md',
    'docs/compliance/SOC2_TYPE_II.md',
    'docs/compliance/ISO_27001_2022.md',
    'docs/compliance/ISO_42001.md',
    'docs/compliance/LTS_POLICY.md'
  ];
  for (const doc of complianceDocs) {
    assert.ok(existsSync(resolve(repoRoot, doc)), `Missing compliance doc: ${doc}`);
  }

  const soc2 = readRepoFile('docs/compliance/SOC2_TYPE_II.md');
  for (const cc of ['CC1', 'CC2', 'CC3', 'CC4', 'CC5', 'CC6', 'CC7', 'CC8', 'CC9']) {
    assert.ok(soc2.includes(cc), `SOC2 doc missing ${cc}`);
  }

  const iso27k = readRepoFile('docs/compliance/ISO_27001_2022.md');
  for (const ctrl of ['A.5.15', 'A.5.21', 'A.8.5', 'A.8.15', 'A.8.20', 'A.8.24']) {
    assert.ok(iso27k.includes(ctrl), `ISO 27001 doc missing ${ctrl}`);
  }

  const iso42k = readRepoFile('docs/compliance/ISO_42001.md');
  assert.match(iso42k, /UMLIMATOR_OFFLINE=1/);
  assert.match(iso42k, /umlimator_mcp\.py/);

  const lts = readRepoFile('docs/compliance/LTS_POLICY.md');
  assert.match(lts, /MIT License/i);
  assert.match(lts, /latest `YYYY\.M\.INT` release only/);
  assert.doesNotMatch(lts, /commercial license|24 months/i);
});
