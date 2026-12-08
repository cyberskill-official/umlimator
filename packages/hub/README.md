# `@cyberskill/umlimator-hub`

Enterprise Federated Multi-Repo Architecture Hub for Umlimator (Open-Core Commercial / Enterprise Extension).

## Capabilities

1. **Federated Multi-Repo Atlas (`./federation`)**
   - Ingests 100+ repository `model.json` documents (`v1`–`v3`).
   - Resolves cross-repository service URNs (`urn:service:<org>/<repo>/<id>`, `urn:umlimator:<repo>:<id>`).
   - Builds the unified Enterprise Architecture Graph and computes **Cross-Repo Blast Radius** (direct & transitive impacted services, repos, business units, severity score).
   - Provides searchable Service Catalog queries and Backstage/CMDB catalog export.

2. **Pluggable Storage Drivers (`./storage`)**
   - `InMemoryStorage`: Zero-dependency offline storage for tests and air-gapped dev.
   - `PostgresStorage`: Parameterized SQL DDL + query driver interface (`hub_models`, `hub_model_versions`, `hub_scim_users`, `hub_scim_groups`, `hub_audit_events`).
   - `S3ArtifactStore`: AWS SigV4 canonical request signer + S3 bucket key driver with strict `UMLIMATOR_OFFLINE=1` enforcement.

3. **Enterprise IAM & Access Control (`./auth`)**
   - **SAML 2.0**: XML assertion parser and RSA-SHA256 XML-DSig verifier with replay protection.
   - **OIDC JWT**: `RS256`, `HS256`, and `EdDSA` JWK/JWKS signature & claims verifier (`node:crypto`).
   - **SCIM 2.0**: `/scim/v2/Users` and `/scim/v2/Groups` (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, SCIM filter).
   - **RBAC + ABAC**: Roles (`viewer`, `editor`, `reviewer`, `admin`) + domain, workspace, view, classification, and contractor perspective redaction (`redactModelForSubject`).

4. **BYOK KMS & Immutable SIEM Audit (`./security`)**
   - **BYOK Envelope Encryption**: AES-256-GCM encryption with pluggable KMS `wrapKey`/`unwrapKey`.
   - **Tamper-Evident Audit Chain**: Monotonic `seq`, `prevHash`, `eventHash` SHA-256 chain + `verifyAuditChain()`.
   - **SIEM Exporters**: Splunk HEC (JSONL), Datadog Logs v2, AWS AppFabric (OCSF JSONL), and ArcSight CEF.

5. **Air-Gapped HTTP Server (`./server`)**
   - Pure `node:http` server exposing `/healthz`, `/readyz`, `/api/v1/atlas`, `/api/v1/blast-radius`, `/api/v1/models`, `/api/v1/audit`, and `/scim/v2/*` with `UMLIMATOR_OFFLINE=1` default enforcement.

## Testing (Zero External Dependencies)

```bash
node --test packages/hub/test/*.test.mjs
```
