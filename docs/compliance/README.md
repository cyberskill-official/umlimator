# Umlimator Enterprise Compliance & Governance Suite

> **A control mapping, not a certification.** The maintainers wrote this page. It is not an auditor's report, and it does not say that umlimator, its maintainers or any deployment holds a SOC 2 report or an ISO/IEC certificate. It maps umlimator's technical controls to the standard's criteria and controls so that an organisation running umlimator can use it as input to its own assessment.

This directory documents the technical controls, audit evidence, and support policy enabling **Umlimator (`v2026.12.9` / Enterprise Hub)** to operate in regulated conglomerate, financial, defense, and healthcare environments.

## Compliance Artifacts

| Document | Scope | Primary Standards |
|---|---|---|
| [`SOC2_TYPE_II.md`](./SOC2_TYPE_II.md) | Trust Services Criteria (Security CC1-CC9, Availability, Processing Integrity, Confidentiality) mapped to technical controls & test evidence | AICPA SOC 2 Type II |
| [`ISO_27001_2022.md`](./ISO_27001_2022.md) | Statement of Applicability (SoA) across Annex A Organizational, People, Physical, and Technological controls | ISO/IEC 27001:2022 |
| [`ISO_42001.md`](./ISO_42001.md) | AI Management System (AIMS) controls for MCP server, Agent Skills, deterministic rendering, zero-telemetry, and air-gap LLM boundaries | ISO/IEC 42001:2023 |
| [`LTS_POLICY.md`](./LTS_POLICY.md) | MIT licensing for the whole repository, latest-release-only security fixes, and the security response targets from `SECURITY.md` | Support & Licensing |

## Architectural Security Foundations

1. **Zero-Fetch, Zero-Telemetry MIT Core**: The core layout and rendering engine (`lib/umlimator*.js`) executes 100% offline with zero external runtime npm dependencies and zero outbound network calls.
2. **Air-Gapped Enterprise Hub (`@cyberskill/umlimator-hub`)**: Runs purely on Node.js built-in modules (`node:http`, `node:crypto`) with `UMLIMATOR_OFFLINE=1` enforcement, non-root read-only containers (`deploy/docker/Dockerfile`, `deploy/k8s/manifests.yaml`), and Kubernetes `NetworkPolicy` egress restrictions.
3. **Zero-Trust Identity & Perspective Redaction**: SAML 2.0 XML-DSig (only when embedding code passes `createHubServer({ saml })`; the shipped CLI does not set it), OIDC JWT (`RS256`/`HS256`/`EdDSA`), SCIM 2.0 automated provisioning/deprovisioning, RBAC + ABAC policies, and contractor perspective redaction (`packages/hub/src/auth.js`).
4. **Customer-Controlled Cryptography & Tamper-Evident Audit**: BYOK envelope encryption (`AES-256-GCM` + pluggable KMS) and SHA-256 hash-chained audit logs (`verifyAuditChain()`) with Splunk HEC, Datadog, AWS AppFabric (OCSF), and CEF exporters (`packages/hub/src/security.js`).
5. **Verifiable Supply Chain**: CycloneDX 1.5 & SPDX 2.3 SBOM generation (`tools/sbom.mjs`), WCAG 2.2 AA/AAA accessibility auditing (`tools/wcag-audit.mjs`), and SLSA Level 3 provenance attestation (`.github/workflows/supply-chain.yml`).
