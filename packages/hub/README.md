# `@cyberskill/umlimator-hub`

Enterprise Federated Multi-Repo Architecture Hub for Umlimator (MIT licensed, like the rest of the repository).

## Capabilities

1. **Federated Multi-Repo Atlas (`./federation`)**
   - Ingests 100+ repository `model.json` documents (`v1` to `v3`).
   - Resolves cross-repository service URNs (`urn:service:<org>/<repo>/<id>`, `urn:umlimator:<repo>:<id>`).
   - Builds the unified Enterprise Architecture Graph and computes **Cross-Repo Blast Radius** (direct & transitive impacted services, repos, business units, severity score).
   - Provides searchable Service Catalog queries and Backstage/CMDB catalog export.

2. **Pluggable Storage Drivers (`./storage`)**
   - `InMemoryStorage`: Zero-dependency offline storage; the one the shipped server (`src/cli.js`) runs with.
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

## Running the hub

`node src/cli.js` (the container's entrypoint, `deploy/docker/Dockerfile`) starts the HTTP server from environment variables:

| Variable | What it does |
|---|---|
| `PORT`, `HOST` | where to listen (default `0.0.0.0:8080`) |
| `UMLIMATOR_OFFLINE` | `0` allows outbound calls; any other value, or unset, keeps the hub offline |
| `UMLIMATOR_REQUIRE_AUTH` | `0` turns the authentication requirement off; any other value, or unset, keeps it on. With it off, a request with no bearer token acts as an anonymous subject with the role in `UMLIMATOR_ANONYMOUS_ROLE` |
| `UMLIMATOR_ANONYMOUS_ROLE` | Only with authentication off: `viewer` (default, read-only), `editor`, `reviewer` or `admin`. Any other value stops the hub at startup |
| `UMLIMATOR_JWT_SECRET` | HS256 shared secret that OIDC bearer tokens are verified with |
| `UMLIMATOR_JWT_PUBLIC_KEY` | PEM public key (RS256 or EdDSA) that tokens are verified with; or `UMLIMATOR_JWT_PUBLIC_KEY_FILE`, a path to the PEM file. Text that does not parse as a PEM public key (for example the bare base64 body without the `-----BEGIN PUBLIC KEY-----` lines) stops the hub at startup |
| `UMLIMATOR_JWT_JWKS` | a JWKS document as JSON (`{"keys": [...]}`); or `UMLIMATOR_JWT_JWKS_FILE`, a path to it. There is no JWKS URL: the hub stays offline and does not fetch keys |
| `UMLIMATOR_JWT_ISSUER` | the `iss` claim a token must carry (optional) |
| `UMLIMATOR_JWT_AUDIENCE` | the `aud` claim a token must carry. Required with `UMLIMATOR_JWT_PUBLIC_KEY(_FILE)` or `UMLIMATOR_JWT_JWKS(_FILE)`: an identity provider's key signs tokens for every app it serves, so without an audience the hub would accept tokens issued for any of them. Missing, it stops the hub at startup. Optional with `UMLIMATOR_JWT_SECRET` |

Set exactly one of `UMLIMATOR_JWT_SECRET`, `UMLIMATOR_JWT_PUBLIC_KEY(_FILE)` and `UMLIMATOR_JWT_JWKS(_FILE)`: more than one stops the hub at startup, and so does a JWKS that is not JSON or has no `keys` list. A `_FILE` variable is read only when its plain variable is unset. Every bearer token must carry a numeric `exp` claim; a token without one is refused (401). A `domains` or `workspaces` claim may be a string (read as a one-item list) or a list of strings; any other shape is refused. With authentication required and no key set, the hub starts, logs `hub.auth.unconfigured`, and answers 401 on every route but `/healthz` and `/readyz`. In Kubernetes, put the key in a Secret: the Helm chart takes its name as `auth.existingSecret` (and the issuer and audience as `auth.jwtIssuer` and `auth.jwtAudience`), and `deploy/k8s/manifests.yaml` reads a Secret named `umlimator-hub-auth`.

Storage is in memory (`InMemoryStorage`): models live in the one process and are lost when it restarts. Run a single replica (the Helm chart's `replicaCount: 1`, with `autoscaling.enabled: false`, and the manifests' `replicas: 1`), since replicas would not share models. `PostgresStorage` and `S3ArtifactStore` are drivers for code that calls `createHubServer({ storage })` itself; the CLI does not use them.

## Authorization of results

`GET /api/v1/atlas` (catalog and `mode=graph`) and `/api/v1/blast-radius` check each node and repo against the subject's domain scope and clearance, so a scoped subject sees only the records it may read, with or without a `domain` query. In a blast radius the traversal still walks hidden services, but only visible ones are listed, a hidden hop in a `path` reads as `[redacted]`, and a hidden target answers 404. `POST /api/v1/atlas/ingest` checks every domain and classification the batch would write (the entry's, its `model.meta`, and each node's own `domain` or `classification`), and those of any stored repo it would replace, before it writes anything.

On `/api/v1/models/:id`, methods other than `GET` and `DELETE` answer 405 with an `Allow` header, before any lookup. For a missing id, a subject without the role gets 403. A subject limited by `domains` or `workspaces` also gets 403, the same answer it gets for a record outside its scope. An unscoped subject with the role gets 404, whatever its clearance: clearance hides records by their classification, and a missing id has none. Such a subject can therefore tell a missing id (404) from a stored record above its clearance (403); scope subjects by domain or workspace where ids themselves are sensitive.

## Testing (Zero External Dependencies)

```bash
node --test packages/hub/test/*.test.mjs
```
