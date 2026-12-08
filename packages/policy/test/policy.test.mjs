import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BUILTIN_RULE_IDS,
  evaluateOpa,
  evaluatePolicy,
  exportOpaInput,
  extractPolicyFacts,
  formatJson,
  formatMarkdown,
  formatSarif,
  parseRegoMetadata
} from '../src/index.js';

const CLI_PATH = resolve(fileURLToPath(new URL('../bin/umlimator-policy.js', import.meta.url)));
const REGO_PATH = resolve(fileURLToPath(new URL('../policies/enterprise.rego', import.meta.url)));

function makeCompliantModel() {
  return {
    schemaVersion: 2,
    title: 'Compliant Architecture',
    nodes: [
      { id: 'user', type: 'c4.Person', label: 'Customer', props: { external: true } },
      { id: 'gateway', type: 'c4.Container', label: 'API Gateway', owner: 'platform-team', props: { tier: 'dmz', auth: true, service: 'aws-apigw' } },
      { id: 'orders', type: 'c4.Container', label: 'Orders Service', owner: 'orders-team', props: { tier: 'app', service: 'ecs-fargate' } },
      { id: 'orders-db', type: 'c4.Container', label: 'Orders Database', kind: 'db', owner: 'data-team', props: { tier: 'data', technology: 'PostgreSQL', service: 'rds-postgres' } }
    ],
    edges: [
      { id: 'e1', from: 'user', to: 'gateway', label: 'HTTPS (OIDC)', props: { authenticated: true } },
      { id: 'e2', from: 'gateway', to: 'orders', label: 'gRPC' },
      { id: 'e3', from: 'orders', to: 'orders-db', label: 'SQL' }
    ],
    views: [
      {
        id: 'overview',
        diagram: 'c4.container',
        nodeIds: ['user', 'gateway', 'orders', 'orders-db']
      }
    ]
  };
}

function makeViolatingModel() {
  return {
    schemaVersion: 2,
    title: 'Non-Compliant Architecture',
    nodes: [
      { id: 'public-web', kind: 'browser', label: 'Public SPA', props: { external: true, tier: 'public' } },
      { id: 'svc-a', label: 'Service A', props: { tier: 'app', service: 'unapproved-custom-runtime' } }, // missing owner + unapproved service
      { id: 'svc-b', label: 'Service B', owner: 'core', props: { tier: 'app', service: 'ecs-fargate' } },
      { id: 'pci-db', kind: 'db', label: 'Cardholder DB', owner: 'security', props: { tier: 'pci-dss', classification: 'restricted', service: 'rds-postgres' } }
    ],
    edges: [
      { id: 'e-bad-db', from: 'public-web', to: 'pci-db', label: 'Direct SQL' },
      { id: 'e-unauth', from: 'public-web', to: 'svc-a', label: 'HTTP' },
      { id: 'e-cyc-1', from: 'svc-a', to: 'svc-b' },
      { id: 'e-cyc-2', from: 'svc-b', to: 'svc-a' },
      { id: 'e-a-db', from: 'svc-a', to: 'pci-db' }
    ],
    views: [
      {
        id: 'main',
        nodeIds: ['public-web', 'svc-a', 'svc-b', 'pci-db']
      }
    ]
  };
}

describe('@cyberskill/umlimator-policy facts & fitness evaluator', () => {
  it('extracts umlimator_input.json facts including blast radius, cycles, and SPOFs', () => {
    const facts = extractPolicyFacts(makeViolatingModel());
    assert.equal(facts.metrics.nodeCount, 4);
    assert.equal(facts.metrics.edgeCount, 5);
    assert.equal(facts.metrics.cycles.length, 1);
    assert.deepEqual(facts.metrics.cycles[0].nodeIds.sort(), ['svc-a', 'svc-b']);
    assert.ok(facts.metrics.spofs.includes('svc-a') || facts.metrics.spofs.includes('public-web'));
    assert.equal(facts.metrics.blastRadius['public-web'].downstreamCount, 3);
    assert.ok(facts.tiers.includes('pci-dss'));
    assert.ok(facts.securityClassifications.includes('restricted'));
  });

  it('passes a compliant enterprise model with zero violations across all 7 built-in rules', () => {
    const model = makeCompliantModel();
    const res = evaluatePolicy(model, {
      strict: true,
      maxBlastRadius: 5,
      approvedServices: ['aws-apigw', 'ecs-fargate', 'rds-postgres']
    });
    assert.equal(res.passed, true);
    assert.equal(res.violations.length, 0);
    assert.deepEqual(res.summary.evaluatedRules, [...BUILTIN_RULE_IDS]);
  });

  it('detects all 7 built-in policy rule classes plus custom JS/TS fitness functions', () => {
    const model = makeViolatingModel();
    const res = evaluatePolicy(model, {
      maxBlastRadius: 2,
      approvedServices: ['ecs-fargate', 'rds-postgres'],
      customRules: [
        {
          id: 'require-encrypted-db-edges',
          severity: 'error',
          evaluate(facts) {
            return facts.edges
              .filter(e => e.toIsDatabase && !e.encrypted)
              .map(e => ({
                message: `Database edge "${e.id}" is not encrypted`,
                targets: [{ type: 'edge', ids: [e.id] }]
              }));
          }
        }
      ]
    });

    assert.equal(res.passed, false);
    const hitRules = new Set(res.violations.map(v => v.rule));
    assert.ok(hitRules.has('no-circular-dependencies'));
    assert.ok(hitRules.has('no-public-db-access'));
    assert.ok(hitRules.has('require-auth-on-external'));
    assert.ok(hitRules.has('max-blast-radius'));
    assert.ok(hitRules.has('owner-required'));
    assert.ok(hitRules.has('tier-isolation'));
    assert.ok(hitRules.has('approved-services-only'));
    assert.ok(hitRules.has('require-encrypted-db-edges'));
  });
});

describe('@cyberskill/umlimator-policy OPA/Rego bridge', () => {
  it('ships valid enterprise.rego bundle and evaluates cleanly offline via evaluateOpa()', () => {
    assert.ok(existsSync(REGO_PATH));
    const regoSrc = readFileSync(REGO_PATH, 'utf8');
    const meta = parseRegoMetadata(regoSrc);
    assert.equal(meta.packageName, 'umlimator.enterprise');
    assert.equal(meta.hasDeny, true);
    assert.equal(meta.hasWarn, true);
    assert.ok(meta.rules.includes('no-public-db-access'));
    assert.ok(meta.rules.includes('tier-isolation'));

    const opaInput = exportOpaInput(makeCompliantModel());
    assert.equal(opaInput.nodes.length, 4);

    const passRes = evaluateOpa(makeCompliantModel(), {
      mode: 'builtin',
      regoPath: REGO_PATH,
      approvedServices: ['aws-apigw', 'ecs-fargate', 'rds-postgres']
    });
    assert.equal(passRes.passed, true);
    assert.equal(passRes.engine, 'builtin-rego');
    assert.equal(passRes.packageName, 'umlimator.enterprise');

    const failRes = evaluateOpa(makeViolatingModel(), {
      mode: 'auto',
      regoPath: REGO_PATH,
      maxBlastRadius: 2
    });
    assert.equal(failRes.passed, false);
    assert.ok(failRes.violations.some(v => v.rule === 'no-public-db-access'));
  });
});

describe('@cyberskill/umlimator-policy formatters & CI CLI gate', () => {
  it('formats JSON, SARIF 2.1.0, and Markdown gate summaries', () => {
    const res = evaluatePolicy(makeViolatingModel(), { maxBlastRadius: 2 });

    const json = JSON.parse(formatJson(res));
    assert.equal(json.passed, false);
    assert.ok(json.violations.length > 0);

    const sarif = JSON.parse(formatSarif(res, { artifactUri: 'arch/model.json' }));
    assert.equal(sarif.version, '2.1.0');
    assert.equal(sarif.runs[0].tool.driver.name, '@cyberskill/umlimator-policy');
    assert.ok(sarif.runs[0].results.length === res.violations.length);

    const md = formatMarkdown(res);
    assert.match(md, /Umlimator Policy Gate: \*\*FAIL\*\*/);
    assert.match(md, /`no-public-db-access`/);
  });

  it('exits 0 for compliant models, 1 for violations, and emits facts + SARIF via CLI', () => {
    const dir = mkdtempSync(join(tmpdir(), 'umlimator-policy-cli-'));
    try {
      const goodPath = join(dir, 'good.json');
      const badPath = join(dir, 'bad.json');
      const factsPath = join(dir, 'umlimator_input.json');
      writeFileSync(goodPath, JSON.stringify(makeCompliantModel()), 'utf8');
      writeFileSync(badPath, JSON.stringify(makeViolatingModel()), 'utf8');

      const okRun = spawnSync(
        process.execPath,
        [CLI_PATH, '--model', goodPath, '--rego', REGO_PATH, '--format', 'markdown', '--emit-facts', factsPath, '--strict'],
        { encoding: 'utf8' }
      );
      assert.equal(okRun.status, 0, okRun.stderr);
      assert.match(okRun.stdout, /PASS/);
      assert.ok(existsSync(factsPath));
      const emitted = JSON.parse(readFileSync(factsPath, 'utf8'));
      assert.equal(emitted.metrics.nodeCount, 4);

      const failRun = spawnSync(
        process.execPath,
        [CLI_PATH, '--model', badPath, '--format', 'sarif'],
        { encoding: 'utf8' }
      );
      assert.equal(failRun.status, 1);
      const sarifOut = JSON.parse(failRun.stdout);
      assert.equal(sarifOut.version, '2.1.0');
      assert.ok(sarifOut.runs[0].results.length > 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('evaluates repository example model (bookshop-c4.json) without errors', () => {
    const bookshopPath = resolve(fileURLToPath(new URL('../../../examples/bookshop-c4.json', import.meta.url)));
    if (!existsSync(bookshopPath)) return;
    const model = JSON.parse(readFileSync(bookshopPath, 'utf8'));
    const res = evaluateOpa(model, { mode: 'builtin', regoPath: REGO_PATH });
    assert.ok(res.facts.metrics.nodeCount > 0);
    assert.ok(Array.isArray(res.violations));
  });
});
