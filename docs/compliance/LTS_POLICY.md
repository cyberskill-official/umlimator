# Enterprise Long-Term Support (LTS) & Open-Core Licensing Policy

## 1. Open-Core Licensing Boundary

Umlimator follows a clear, sustainable **Open-Core** separation:

| Tier | Scope | Packages / Paths | License |
|---|---|---|---|
| **Open-Source Core (Forever MIT)** | Core layout engine, deterministic orthogonal routing, `75+` semantic diagram packs, 6 editorial skins, WCAG AA/AAA viewer, bidirectional I/O (Mermaid, Draw.io, Excalidraw, PlantUML, ArchiMate XML, XMI 2.5), IaC/DB/Telemetry sync, CLI, GitHub Action, Stdio/HTTP MCP server, framework wrappers (`@cyberskill/umlimator-react`, `@cyberskill/umlimator-vue`, `@cyberskill/umlimator-svelte`), IDE/ecosystem plugins | Root `@cyberskill/umlimator` (`lib/*`, `src/*`), `umlimator*.py`, `plugins/*`, `packages/{react,vue,svelte,vscode,jetbrains,backstage,integrations}` | **MIT License** (`LICENSE`) |
| **Enterprise Extensions** | Federated Multi-Repo Atlas (100+ repos), Cross-Repo Blast Radius, SAML 2.0 / OIDC / SCIM 2.0 / RBAC / ABAC / Contractor Perspective Redaction, BYOK KMS Envelope Encryption, Immutable SIEM Audit Log, Air-Gapped K8s/Helm Hub Server, Yjs CRDT Enterprise Governance & OPA Policy CI Enforcement | `packages/hub` (`@cyberskill/umlimator-hub`), `packages/collab` (`@cyberskill/umlimator-collab`), `packages/policy` (`@cyberskill/umlimator-policy`), `deploy/*` | **Enterprise Commercial License** (or Source-Available evaluation in this repository) |

> **Guarantee**: All MIT-licensed core functionality works 100% offline with zero telemetry, zero license-server phone-home, and zero feature regressions.

---

## 2. 24-Month Enterprise LTS Lifecycle

Every major/LTS release line (starting with the `2026.12.x` baseline) receives **24 months of Enterprise Long-Term Support**:

| Phase | Duration | Scope |
|---|---|---|
| **Active Support** | Months 0–12 | Bug fixes, security patches, dependency/runtime compatibility (Node.js LTS, Python 3.9–3.13, Kubernetes N to N-2), non-breaking performance improvements |
| **Maintenance & Security Support** | Months 12–24 | Critical & High CVE backports, compliance attestation updates, schema backward-compatibility guarantees (`schemaVersion: 1 -> 2 -> 3` preserved) |
| **End of Life (EOL)** | After Month 24 | Final security rollup + migration guide to the next active LTS line |

---

## 3. Vulnerability Remediation & CVE SLAs

Security vulnerabilities reported via GitHub Security Advisories (`SECURITY.md`) are triaged under the following Enterprise LTS Service Level Objectives:

| Severity (CVSS v3.1) | Acknowledgement | Patch / Advisory Release SLA | Backport Scope |
|---|---|---|---|
| **Critical (9.0–10.0)** | <= 4 business hours | <= 24 hours | All active & maintenance LTS lines |
| **High (7.0–8.9)** | <= 1 business day | <= 7 calendar days | All active & maintenance LTS lines |
| **Medium (4.0–6.9)** | <= 3 business days | <= 30 calendar days | Active LTS line (maintenance by request) |
| **Low (0.1–3.9)** | <= 5 business days | Next scheduled minor/patch release | Active LTS line |

---

## 4. Backward Compatibility Guarantees

1. **Model Schema Stability**: `migrate()` guarantees lossless reading of `schemaVersion: 1`, `2`, and `3` models, preserving manual layout `pins`, `nodeOverrides`, `stories`, `lenses`, and `rules`.
2. **Public API Stability**: The 21 core exports of `@cyberskill/umlimator` (`lib/umlimator.js`) remain stable across LTS minor releases.
3. **Supply Chain Integrity**: Every LTS release includes CycloneDX 1.5 & SPDX 2.3 SBOMs, SHA-256 checksums, and SLSA Level 3 build provenance attestations.
