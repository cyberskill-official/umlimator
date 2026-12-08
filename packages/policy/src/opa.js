import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluatePolicy, extractPolicyFacts } from './engine.js';

const DEFAULT_REGO_PATH = resolve(fileURLToPath(new URL('../policies/enterprise.rego', import.meta.url)));

export function exportOpaInput(model, options = {}) {
  return extractPolicyFacts(model, options);
}

export function isOpaAvailable(opaBin = 'opa') {
  try {
    const res = spawnSync(opaBin, ['version'], { encoding: 'utf8', timeout: 3000 });
    return res.status === 0;
  } catch {
    return false;
  }
}

export function parseRegoMetadata(regoSource) {
  const src = String(regoSource || '');
  const pkgMatch = src.match(/^\s*package\s+([a-zA-Z0-9_.]+)/m);
  const packageName = pkgMatch ? pkgMatch[1] : 'umlimator.enterprise';
  const rules = [];
  for (const m of src.matchAll(/"rule":\s*"([a-z0-9-]+)"/g)) {
    if (!rules.includes(m[1])) rules.push(m[1]);
  }
  const hasDeny = /\bdeny\b/.test(src);
  const hasWarn = /\bwarn\b/.test(src);
  return { packageName, rules, hasDeny, hasWarn };
}

function runOpaCli(facts, regoPath, packageName, opaBin = 'opa') {
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-opa-'));
  try {
    const inputPath = join(dir, 'umlimator_input.json');
    writeFileSync(inputPath, JSON.stringify(facts, null, 2), 'utf8');
    const query = `data.${packageName}`;
    const res = spawnSync(opaBin, ['eval', '--format', 'json', '--data', regoPath, '--input', inputPath, query], {
      encoding: 'utf8',
      timeout: 15000
    });
    if (res.status !== 0) {
      throw new Error(`opa eval failed (${res.status}): ${res.stderr || res.stdout}`);
    }
    const parsed = JSON.parse(res.stdout);
    const val = parsed?.result?.[0]?.expressions?.[0]?.value || {};
    const violations = [];
    for (const v of Array.isArray(val.deny) ? val.deny : []) {
      violations.push({ ...v, severity: v.severity || 'error' });
    }
    for (const v of Array.isArray(val.warn) ? val.warn : []) {
      violations.push({ ...v, severity: v.severity || 'warning' });
    }
    return violations;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function evaluateOpa(model, options = {}) {
  const mode = options.mode || 'auto'; // 'auto' | 'cli' | 'builtin'
  const regoPath = options.regoPath ? resolve(options.regoPath) : DEFAULT_REGO_PATH;
  const regoSource = options.regoSource ?? (existsSync(regoPath) ? readFileSync(regoPath, 'utf8') : '');
  const meta = parseRegoMetadata(regoSource);
  const opaBin = options.opaBin || 'opa';
  const cliAvailable = mode !== 'builtin' && isOpaAvailable(opaBin);

  if (mode === 'cli' && !cliAvailable) {
    throw new Error(`OPA CLI binary "${opaBin}" is not available on PATH`);
  }

  if (cliAvailable && existsSync(regoPath)) {
    const facts = extractPolicyFacts(model, options);
    const violations = runOpaCli(facts, regoPath, meta.packageName, opaBin);
    const errors = violations.filter(v => v.severity === 'error').length;
    const warnings = violations.filter(v => v.severity === 'warning').length;
    const info = violations.filter(v => v.severity === 'info').length;
    const passed = options.strict ? errors === 0 && warnings === 0 : errors === 0;
    return {
      passed,
      engine: 'opa-cli',
      packageName: meta.packageName,
      regoPath,
      regoRulesLoaded: meta.rules,
      summary: {
        total: violations.length,
        errors,
        warnings,
        info,
        evaluatedRules: meta.rules
      },
      violations,
      facts
    };
  }

  // Offline deterministic Rego-compatible fallback evaluator
  const res = evaluatePolicy(model, options);
  return {
    ...res,
    engine: 'builtin-rego',
    packageName: meta.packageName,
    regoPath: existsSync(regoPath) ? regoPath : null,
    regoRulesLoaded: meta.rules
  };
}
