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

Set exactly one of `UMLIMATOR_JWT_SECRET`, `UMLIMATOR_JWT_PUBLIC_KEY(_FILE)` and `UMLIMATOR_JWT_JWKS(_FILE)`: more than one stops the hub at startup, and so does a JWKS that is not JSON or has no `keys` list. A `_FILE` variable is read only when its plain variable is unset. Every bearer token must carry a numeric `exp` claim; a token without one is refused (401). A `domains` or `workspaces` claim may be a string (read as a one-item list) or a list of strings; any other shape is refused. An absent claim leaves the subject unscoped; an empty list is a scope that matches nothing (deny-all), and `["*"]` allows every domain or workspace. A SAML `domains` or `workspaces` attribute with no value reads the same way, as an empty scope. A token whose `nbf` is present but not a number is refused. A public key must be RSA, Ed25519 or Ed448 public key text: private key text, or another key type, stops the hub at startup. From a JWKS the hub keeps only keys it can verify signatures with (`kty` `RSA`, `OKP` with `crv` `Ed25519` or `Ed448`, or `oct`, with `use` unset or `sig`); a JWKS with none of them, or with private key material (`d`), stops it at startup. A token without a `kid` is verified only when one such key remains, and refused otherwise. With authentication required and no key set, the hub starts, logs `hub.auth.unconfigured`, and answers 401 on every route but `/healthz` and `/readyz`. In Kubernetes, put the key in a Secret: the Helm chart takes its name as `auth.existingSecret` (and the issuer and audience as `auth.jwtIssuer` and `auth.jwtAudience`), and `deploy/k8s/manifests.yaml` reads a Secret named `umlimator-hub-auth`.

Storage is in memory (`InMemoryStorage`): models live in the one process and are lost when it restarts. Run a single replica (the Helm chart's `replicaCount: 1`, with `autoscaling.enabled: false`, and the manifests' `replicas: 1`), since replicas would not share models. `PostgresStorage` and `S3ArtifactStore` are drivers for code that calls `createHubServer({ storage })` itself; the CLI does not use them.

## Authorization of results

`GET /api/v1/atlas` (catalog and `mode=graph`) and `/api/v1/blast-radius` check each node and repo against the subject's domain scope and clearance, so a scoped subject sees only the records it may read, with or without a `domain` query. In a blast radius the traversal still walks hidden services, but only visible ones are listed, a hidden hop in a `path` reads as `[redacted]`, and a hidden target answers 404. With a scope set, a repo in `mode=graph` lists only the node keys the subject sees, and its `nodeCount` and `edgeCount` count only those; catalog `inDegree` and `outDegree` count only visible neighbours. `unresolvedRefs` lists only refs of visible repos whose source node is visible or unresolved, and a line from a visible node to a hidden one is listed as unresolved (`missing: "to"`), so a subject cannot tell a hidden target from a missing one.

`POST /api/v1/atlas/ingest` checks every (domain, classification) pair the batch would write (the entry's, its `model.meta`, and each node's own `domain` or `classification`), and those of any stored repo it would replace, before it writes anything. Only the pairs that occur are checked, one per node at most. An org or repo containing `/`, `#` or `:`, a node id containing `#`, a node id that appears twice in one model, or one explicit URN (`urn`, `props.urn` or `props.urnAliases`, compared with `urn` and the namespace in lower case) named by two nodes of one model, or one that names another node of the same model (that node's derived URNs, any URN that parses as it, or its canonical key `<org>/<repo>#<id>`), is refused with 400 before anything is written (the message names the URN and both node ids), so one repo's keys and URNs can never spell another's. A repo named only by its model's `title` (no `repo` in the entry or in `model.meta`) takes the title with `/`, `#` and `:` replaced by `-`; an explicit `repo` holding them is still refused. The repo record keeps the title it was made from, so two titles that become one key (`a/b` and `a:b` both give `a-b`) never replace each other silently: a title-named entry whose key is held by a repo made from another title or name is refused with 409 (also within one batch; each entry of a batch is checked against the atlas as the earlier entries of the batch leave it, as `ingestBatch()` applies them in order), and `FederatedAtlas.ingestModel()` throws with status 409. Give such a model an explicit `repo` name; an explicit name still replaces the stored repo.

A node's derived URNs are `urn:service:<org>/<repo>/<id>` and `urn:umlimator:<org>/<repo>:<id>` (written `urn:umlimator:<repo>:<id>` for the default org), plus, for the default org only, the short `urn:service:<repo>/<id>`. An org-less URN always means the default org, never "any org", so `urn:service:pay/api` names `default/pay#api` and never a same-named repo of another org. A derived URN is kept only when it parses back as exactly that node: a node id holding `/` (a monorepo path such as `apps/web`) loses the short service form, and one holding `:` loses every form that would read as another repo's URN; such a node still resolves by its canonical key `<org>/<repo>#<id>`, and when no URN form is left, that key is the node's shown `urn`, so `resolveRef(node.urn)` always returns the node. Derived URNs resolve by parsing, before any alias index, so no other repo can claim them; if a library caller has indexed one to another repo's node, ingesting the owner takes it back (the canonical owner wins) and lists it in the result's `urnConflicts`.

URNs are compared and indexed with `urn` and the namespace in lower case (RFC 8141 makes both case-insensitive), so `urn:Service:default/pay/api` is `urn:service:default/pay/api`. An entry that names a URN (`urn`, `props.urn` or `props.urnAliases`) that is indexed to a node of another repo, that parses as a URN of another org or repo, that is another repo's canonical key (`<org>/<repo>#<id>`), that is a `urn:service:` or `urn:umlimator:` value that does not parse (such as `urn:umlimator:default/pay/api`), or that an earlier entry of the same batch holds at that point (entries are checked in order, against the atlas as the earlier entries leave it), is refused with 403 and nothing is written. A node's own derived URNs are never conflicts. When the node holding such a URN is one the subject may not read, the 403 says only that one or more URNs are not available and lists none of them. The refusal itself still tells the subject that some URN it named is taken, which is the residual signal of first-come URN ownership. Used as a library, `FederatedAtlas.ingestModel()` never overwrites another repo's URN either: it skips the URN and lists it in the result's `urnConflicts`. A repo's `edgeCount` counts its own raw edges (model edges and node references such as `dependsOn`); with a scope set, an edge whose source node is hidden is left out.

A repo states only its own nodes' dependencies. An edge's source (`from`, `sourceUrn` or `props.sourceUrn`) must resolve to a node of the repo that ingested it; an edge whose source resolves to a node of another repo is not drawn, and is listed in `unresolvedRefs` with `missing: "from"` (unscoped, also with `reason: "source is a node of another repo"`). Its target may be a node of any repo.

On `/api/v1/models/:id`, methods other than `GET` and `DELETE` answer 405 with an `Allow` header, before any lookup. For a missing id, only a subject that could read any record there could be gets 404: it has the role, is not limited by `domains` or `workspaces` (or holds `"*"`), and may read a `restricted` record (clearance `restricted`, not a contractor). Every other subject gets 403 with the body `{"error":"Forbidden"}`, the same status and body it gets for a stored record it may not read, so it cannot tell a missing id from a hidden one. Only a reason about the subject alone (its role lacks the permission, or the `view` it asked for is denied) is named in the 403, alike for stored and missing ids; a reason that names a stored record's domain, workspace or classification is kept for the audit log (`metadata.stored: true`). This includes the anonymous viewer that the CLI uses with authentication off (clearance `internal`): it gets 403 for a missing id.

## Scope limits and trade-offs

The `workspaces` claim scopes model records (`/api/v1/models`) only. The atlas, the catalog and the blast radius have no workspace and are scoped by domain and classification. Audit access is decided by role alone: `/api/v1/audit` and `/verify` need `audit:read`, and `/export` needs `audit:export`. A subject with either reads every event, whatever its `domains` or `workspaces`, so grant them only to subjects meant to see the whole trail.

`POST /api/v1/models` is an upsert. When the id already exists, the subject must also be allowed to write the record as it is stored, so writing an id that names a record the subject may not write answers 403, where a new id answers 201. That difference tells a subject that the id is taken. Refusing the upsert any other way would let a subject overwrite records it may not write, so the hub keeps the check and accepts the signal; give models ids that do not carry confidential meaning. The 403 says only "not permitted to replace this record": the stored record's domain, workspace and classification are written to the audit log, never to the answer.

`POST /api/v1/atlas/ingest` gives the same signal for repos. Ingesting `org/repo` replaces the stored repo, so the subject must be allowed to write every domain and classification the stored repo holds; when it is not, the answer is the same generic 403, where a repo key that is not stored answers 201. That tells a subject that the repo key exists. Give repos names that do not carry confidential meaning.

## Testing (Zero External Dependencies)

```bash
node --test packages/hub/test/*.test.mjs
```
