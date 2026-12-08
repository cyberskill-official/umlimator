# `@cyberskill/umlimator-policy`

Enterprise L5 Policy-as-Code Architecture Governance for Umlimator.

## Features

- **Fact Exporter (`extractPolicyFacts` / `exportOpaInput`)**: Generates `umlimator_input.json` facts including normalized nodes, edges, views, security classifications, tiers/zones, Tarjan SCC cycles, Tarjan articulation points (SPOFs), and per-node blast radius metrics.
- **Deterministic Fitness Function Evaluator (`evaluatePolicy`)**: Built-in zero-dep rules (`no-circular-dependencies`, `no-public-db-access`, `require-auth-on-external`, `max-blast-radius`, `owner-required`, `tier-isolation`, `approved-services-only`) plus custom JS/TS fitness functions.
- **OPA/Rego Bridge (`evaluateOpa`, `policies/enterprise.rego`)**: Executes `opa eval` when the `opa` CLI binary is available, or falls back deterministically to the built-in offline Rego-compatible evaluator.
- **CI Gate CLI (`umlimator-policy`)**: Outputs `json`, `sarif` (SARIF 2.1.0), or `markdown` PR gate reports with standard CI exit codes (`0` pass, `1` policy violation, `2` usage/IO error).
