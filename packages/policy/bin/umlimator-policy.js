#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { evaluatePolicy } from '../src/engine.js';
import { formatJson, formatMarkdown, formatSarif } from '../src/formatters.js';
import { evaluateOpa, exportOpaInput } from '../src/opa.js';

function printHelp() {
  console.log(`Usage: umlimator-policy --model <path> [options]

Options:
  --model <path>              Path to Umlimator model JSON (required)
  --config <path>             Path to policy config JSON
  --rego <path>               Path to .rego policy file (enables OPA/Rego bridge)
  --opa <auto|builtin|cli>    OPA evaluation mode (default: auto when --rego is used)
  --format <json|sarif|md>    Output format: json | sarif | markdown (default: json)
  --emit-facts <path>         Write extracted umlimator_input.json facts to path
  --max-blast-radius <n>      Override maxBlastRadius threshold
  --approved-services <csv>   Comma-separated allowlist of approved services
  --strict                    Fail with exit code 1 on warnings as well as errors
  -h, --help                  Show this help`);
}

function parseArgs(argv) {
  const opts = { format: 'json', strict: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '--strict') {
      opts.strict = true;
    } else if (arg === '--model' && i + 1 < argv.length) {
      opts.model = argv[++i];
    } else if (arg === '--config' && i + 1 < argv.length) {
      opts.config = argv[++i];
    } else if (arg === '--rego' && i + 1 < argv.length) {
      opts.rego = argv[++i];
    } else if (arg === '--opa' && i + 1 < argv.length) {
      opts.opa = argv[++i];
    } else if (arg === '--format' && i + 1 < argv.length) {
      opts.format = argv[++i];
    } else if (arg === '--emit-facts' && i + 1 < argv.length) {
      opts.emitFacts = argv[++i];
    } else if (arg === '--max-blast-radius' && i + 1 < argv.length) {
      opts.maxBlastRadius = Number(argv[++i]);
    } else if (arg === '--approved-services' && i + 1 < argv.length) {
      opts.approvedServices = argv[++i]
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
    } else if (!arg.startsWith('-') && !opts.model) {
      opts.model = arg;
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg}`);
    }
  }
  return opts;
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`umlimator-policy: ${err.message}`);
    process.exit(2);
  }

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  if (!opts.model) {
    console.error('umlimator-policy: --model <path> is required');
    printHelp();
    process.exit(2);
  }

  let model;
  try {
    model = JSON.parse(readFileSync(resolve(opts.model), 'utf8'));
  } catch (err) {
    console.error(`umlimator-policy: failed to read model "${opts.model}": ${err.message}`);
    process.exit(2);
  }

  let config = {};
  if (opts.config) {
    try {
      config = JSON.parse(readFileSync(resolve(opts.config), 'utf8'));
    } catch (err) {
      console.error(`umlimator-policy: failed to read config "${opts.config}": ${err.message}`);
      process.exit(2);
    }
  }

  if (Number.isFinite(opts.maxBlastRadius)) config.maxBlastRadius = opts.maxBlastRadius;
  if (Array.isArray(opts.approvedServices)) config.approvedServices = opts.approvedServices;
  if (opts.strict) config.strict = true;

  if (opts.emitFacts) {
    const facts = exportOpaInput(model, config);
    writeFileSync(resolve(opts.emitFacts), JSON.stringify(facts, null, 2) + '\n', 'utf8');
  }

  const useOpa = Boolean(opts.rego || opts.opa);
  const result = useOpa
    ? evaluateOpa(model, { ...config, ...(opts.rego ? { regoPath: opts.rego } : {}), ...(opts.opa ? { mode: opts.opa } : {}) })
    : evaluatePolicy(model, config);

  const fmt = String(opts.format || 'json').toLowerCase();
  if (fmt === 'sarif') {
    console.log(formatSarif(result, { artifactUri: opts.model }));
  } else if (fmt === 'markdown' || fmt === 'md') {
    console.log(formatMarkdown(result));
  } else if (fmt === 'json') {
    console.log(formatJson(result));
  } else {
    console.error(`umlimator-policy: unsupported format "${opts.format}"`);
    process.exit(2);
  }

  process.exit(result.passed ? 0 : 1);
}

main();
