# SOC 2 Type II Readiness Control Matrix

> **A control mapping, not a certification.** The maintainers wrote this page. It is not an auditor's report, and it does not say that umlimator, its maintainers or any deployment holds a SOC 2 report. It maps umlimator's technical controls to the standard's criteria so that an organisation running umlimator can use it as input to its own assessment.

**System**: Umlimator Core + `@cyberskill/umlimator-hub` (`v2026.12.8`)  
**Trust Services Categories**: Security (Common Criteria CC1-CC9), Availability (A1), Processing Integrity (PI1), Confidentiality (C1)

---

## 1. Common Criteria Control Matrix (CC1-CC9)

| Criteria | Control Objective | Umlimator Technical Control & Implementation | Verification / Evidence |
|---|---|---|---|
| **CC1.1-CC1.5** (Control Environment) | Organization demonstrates commitment to integrity, ethical values, and governance accountability | Single MIT license for the whole repository and a stated release support policy (`docs/compliance/LTS_POLICY.md`); documented security disclosure policy (`SECURITY.md`); code of conduct & CLA (`CODE_OF_CONDUCT.md`, `CLA.md`) | `docs/compliance/LTS_POLICY.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md` |
| **CC2.1-CC2.3** (Communication & Info) | Security policies, architecture rules, and system boundaries are communicated internally and externally | Architecture Diagnosis reports, PR diff stories (`storyFromDiff`), Compliance Suite (`docs/compliance/*`), and OpenAPI/Schema specifications (`lib/umlimator.schema.json`) | `docs/compliance/README.md`, `packages/hub/README.md` |
| **CC3.1-CC3.4** (Risk Assessment) | Identify architectural threats, single points of failure, and cross-repo blast radius before deployment | Federated Cross-Repo Blast Radius (`packages/hub/src/federation.js`), Architecture Diagnosis Engine (`diagnose()`), and Policy-as-Code fitness gates (`@cyberskill/umlimator-policy`) | `packages/hub/test/hub.test.mjs` (100+ repo blast radius test) |
| **CC4.1-CC4.2** (Monitoring Activities) | Ongoing verification of integrity, policy conformance, and audit log continuity | Tamper-evident SHA-256 hash-chained `AuditLog` + `verifyAuditChain()` (`packages/hub/src/security.js`), `/readyz` continuous audit verification, SIEM export (Splunk/Datadog/AppFabric/CEF). Continuity holds only within one process: the log is in memory, capped at the newest 10,000 events by default (`maxInMemoryEvents`), and lost on restart, so retention needs regular collection from `GET /api/v1/audit/export` into an external store | `GET /api/v1/audit/verify`, `packages/hub/test/hub.test.mjs` |
| **CC5.1-CC5.3** (Control Activities) | Enforce least-privilege access, input validation, and deployment hardening | RBAC (`viewer`, `editor`, `reviewer`, `admin`) + ABAC (`domain`, `workspace`, `view`, `classification`, `contractor`) via `authorize()` and `redactModelForSubject()`; read-only rootfs K8s securityContext | `packages/hub/src/auth.js`, `deploy/k8s/manifests.yaml` |
| **CC6.1-CC6.8** (Logical & Physical Access) | Authenticate principals, manage lifecycle provisioning, and protect data in transit and at rest | SAML 2.0 XML-DSig with replay cache (only when embedding code passes `createHubServer({ saml })`; the shipped CLI does not set it), OIDC JWT (`RS256`/`HS256`/`EdDSA`; the deployed hub reads its verification key from `UMLIMATOR_JWT_*` env set from a Kubernetes Secret), SCIM 2.0 `/scim/v2/Users` & `/Groups` deprovisioning, BYOK `AES-256-GCM` envelope encryption (`encryptModel`/`decryptModel`), AWS SigV4 S3 signing | `packages/hub/src/auth.js`, `packages/hub/src/security.js`, `packages/hub/src/storage.js` |
| **CC7.1-CC7.5** (System Operations) | Detect tampering, unauthorized access, and infrastructure anomalies | Denied access events (`outcome: 'denied'`) logged in hash-chained audit trail with severity `7` CEF / `warn` Datadog; K8s liveness (`/healthz`) and readiness (`/readyz`) probes; `NetworkPolicy` air-gap egress denial | `packages/hub/src/server.js`, `deploy/helm/umlimator-hub/templates/networkpolicy.yaml` |
| **CC8.1** (Change Management) | Changes are reviewed, tested, protected against tampering, and provenance-attested | Protected AST-hashed test suite (`tools/protect.mjs`), deterministic layout checks (`bench/bench.py`), TypeScript `--checkJs` gate (`.github/workflows/ci.yml`), SLSA Level 3 provenance (`actions/attest-build-provenance@v2`) & SBOM | `.github/workflows/ci.yml`, `.github/workflows/supply-chain.yml` |
| **CC9.1-CC9.2** (Risk Mitigation) | Vendor/supply-chain risk minimized via zero-dependency core and SBOM tracking | Zero runtime npm dependencies in root `package.json` and `@cyberskill/umlimator-hub`; automated CycloneDX 1.5 & SPDX 2.3 SBOM generation (`tools/sbom.mjs`) + SHA-256 release checksums | `.github/workflows/supply-chain.yml`, `packages/hub/package.json` |

---

## 2. Additional Trust Services Criteria

| Category | Criteria | Control Implementation | Evidence Artifact |
|---|---|---|---|
| **Availability** | **A1.1-A1.3** | Single-replica Kubernetes Deployment (`replicaCount: 1` in Helm, `replicas: 1` in the plain manifests) with `/healthz` & `/readyz` probes and Kubernetes restart on failure. The shipped hub (`packages/hub/src/cli.js`) keeps models in memory (`InMemoryStorage`), so they do not survive a restart and replicas would not share them. Helm's `HorizontalPodAutoscaler` (`templates/hpa.yaml`) is rendered only when `autoscaling.enabled` is set (off by default) and is meant for use with shared storage; the plain manifests have no HPA. `PostgresStorage` and `S3ArtifactStore` are library drivers in `packages/hub/src/storage.js` that the shipped server does not wire up | `deploy/k8s/manifests.yaml`, `deploy/helm/umlimator-hub/values.yaml`, `deploy/helm/umlimator-hub/templates/hpa.yaml`, `packages/hub/src/cli.js` |
| **Processing Integrity** | **PI1.1-PI1.5** | Untrusted model input validation (`versionProblem()`, `validate()`, finite number checks per `SECURITY.md` cf1), deterministic layout & CRDT `apply()` transactions, parameterized SQL queries (`$1..$N`) preventing SQL injection | `src/core/model.js`, `packages/hub/src/storage.js`, `tests/protected.test.mjs` |
| **Confidentiality** | **C1.1-C1.2** | BYOK KMS envelope encryption with AAD binding (`keyId`, `modelId`, `workspace`, `domain`) when `createHubServer()` is given a `kms` provider (the shipped CLI does not set one), `UMLIMATOR_OFFLINE=1` zero-egress guarantee, contractor perspective redaction stripping `confidential`/`restricted` nodes and sensitive properties | `packages/hub/src/security.js`, `packages/hub/src/auth.js`, `packages/hub/src/server.js` |

---

## 3. Continuous Audit Evidence Collection

Auditors can collect reproducible automated evidence via:

1. `node --test packages/hub/test/*.test.mjs` - verifies SAML/OIDC/SCIM, RBAC/ABAC redaction, BYOK AES-256-GCM round-trip, tamper detection on `AuditLog`, and Kubernetes/Helm/Docker security hardening.
2. `node tools/sbom.mjs --format cyclonedx` - outputs verified CycloneDX BOM inventory.
3. `GET /api/v1/audit/verify` - confirms zero broken links in the live hub hash chain (`valid: true`, `brokenIndex: -1`).
