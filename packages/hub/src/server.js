/**
 * @fileoverview Air-Gapped Enterprise HTTP Server for @cyberskill/umlimator-hub.
 * Pure `node:http` implementation with zero external dependencies and zero outbound network calls.
 */

import http from 'node:http';
import { FederatedAtlas } from './federation.js';
import { InMemoryStorage } from './storage.js';
import { ReplayCache, ScimDirectory, authorize, redactModelForSubject, verifyJwt, verifySamlAssertion } from './auth.js';
import { AuditLog, SiemDispatcher, decryptModel, encryptModel } from './security.js';

const SECURITY_HEADERS = Object.freeze({
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'"
});

function sendJson(res, status, body, extraHeaders = {}) {
  const payload = body === null || body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'content-type': 'application/json; charset=utf-8',
    ...extraHeaders
  });
  res.end(payload);
}

async function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('Request payload exceeds maximum allowed size');
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON body');
    err.status = 400;
    throw err;
  }
}

/**
 * Create an Air-Gapped Enterprise Hub HTTP server & handler.
 * @param {object} [options]
 */
export function createHubServer(options = {}) {
  const offline = options.offline !== undefined ? Boolean(options.offline) : process.env.UMLIMATOR_OFFLINE !== '0';
  const atlas = options.atlas || new FederatedAtlas();
  const storage = options.storage || new InMemoryStorage();
  const scim = options.scim || new ScimDirectory();
  const maxInMemoryEvents = Number.isInteger(options.maxInMemoryEvents) && options.maxInMemoryEvents > 0
    ? options.maxInMemoryEvents
    : 10_000;
  const audit = options.audit || new AuditLog([], { maxInMemoryEvents });
  const siem = options.siem || new SiemDispatcher({ offline });
  const kms = options.kms || null;
  const defaultKmsKeyId = options.kmsKeyId || null;
  const jwtConfig = options.jwt || null;
  const samlConfig = options.saml || null;
  const seenAssertionIds = options.seenAssertionIds || new ReplayCache({
    maxSize: options.maxReplayCacheSize ?? 10_000,
    ttlMs: options.replayTtlMs ?? 15 * 60 * 1000
  });
  const requireAuth = options.requireAuth !== undefined ? Boolean(options.requireAuth) : true;
  const allowHeaderSubject = Boolean(options.allowHeaderSubject);
  const defaultSubject = options.defaultSubject || null;

  function authenticate(req) {
    const authHeader = req.headers['authorization'];
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (!jwtConfig) {
        const err = new Error('OIDC JWT authentication is not configured on this hub');
        err.status = 401;
        throw err;
      }
      try {
        return verifyJwt(token, jwtConfig).subject;
      } catch (cause) {
        // A token that fails verification is an authentication failure (401), not a bad request.
        const err = new Error(cause.message);
        err.status = 401;
        throw err;
      }
    }

    const samlHeader = req.headers['x-saml-assertion'];
    if (typeof samlHeader === 'string' && samlHeader.trim()) {
      if (!samlConfig) {
        const err = new Error('SAML 2.0 authentication is not configured on this hub');
        err.status = 401;
        throw err;
      }
      return verifySamlAssertion(samlHeader, { ...samlConfig, seenAssertionIds });
    }

    if (allowHeaderSubject && typeof req.headers['x-hub-subject'] === 'string') {
      return JSON.parse(req.headers['x-hub-subject']);
    }

    if (!requireAuth && defaultSubject) {
      return defaultSubject;
    }

    const err = new Error('Authentication required');
    err.status = 401;
    throw err;
  }

  function recordAudit(actor, action, resource, outcome = 'success', metadata = {}) {
    const ev = audit.append({ actor: actor?.sub || actor?.email || 'anonymous', action, resource, outcome, metadata });
    if (typeof storage.appendAuditEvent === 'function') {
      Promise.resolve(storage.appendAuditEvent(ev)).catch(() => {});
    }
    return ev;
  }

  function enforce(subject, action, resource = {}) {
    const decision = authorize(subject, action, resource);
    if (!decision.allowed) {
      recordAudit(subject, action, resource.id || resource.view || '*', 'denied', { reason: decision.reason });
      const err = new Error(decision.reason);
      err.status = 403;
      throw err;
    }
    return decision;
  }

  /**
   * The check on a stored record (one a write would replace, or one a read or delete names by id).
   * Its denial reason names the stored record's domain, workspace or classification, which the
   * subject may not know, so the reason goes to the audit log only (with stored: true) and the
   * caller gets a generic 403 with `message`.
   */
  function enforceStored(subject, action, resource, message = 'Forbidden: not permitted to replace this record') {
    const decision = authorize(subject, action, resource);
    if (decision.allowed) return;
    recordAudit(subject, action, resource.id || '*', 'denied', { reason: decision.reason, stored: true });
    const err = new Error(message);
    err.status = 403;
    throw err;
  }

  const handler = async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const path = url.pathname;
    const method = (req.method || 'GET').toUpperCase();
    const query = Object.fromEntries(url.searchParams.entries());

    try {
      // Unauthenticated health/readiness probes for Kubernetes
      if (method === 'GET' && path === '/healthz') {
        return sendJson(res, 200, { status: 'ok', service: 'umlimator-hub', offline });
      }
      if (method === 'GET' && path === '/readyz') {
        const storageHealth = typeof storage.healthCheck === 'function' ? await storage.healthCheck() : { ok: true };
        const auditStatus = audit.verify();
        const ready = Boolean(storageHealth.ok && auditStatus.valid);
        return sendJson(res, ready ? 200 : 503, {
          status: ready ? 'ready' : 'degraded',
          offline,
          storage: storageHealth,
          auditChainValid: auditStatus.valid
        });
      }

      const subject = authenticate(req);

      // SCIM 2.0 endpoints
      if (path.startsWith('/scim/v2/')) {
        enforce(subject, 'scim:manage', { id: path });
        const body = (method === 'POST' || method === 'PUT' || method === 'PATCH') ? await readJsonBody(req) : {};
        const scimRes = scim.handleRequest({ method, path, body, query });
        recordAudit(subject, `scim:${method.toLowerCase()}`, path, scimRes.status < 400 ? 'success' : 'error');
        res.writeHead(scimRes.status, { ...SECURITY_HEADERS, ...scimRes.headers });
        res.end(scimRes.body === null ? '' : JSON.stringify(scimRes.body));
        return;
      }

      // Federated Multi-Repo Atlas & Catalog
      // A record of the atlas (node or repo) the subject may see under `action`:
      // the route-level check only covers query.domain, so each result is checked
      // against its own domain and classification, as GET /api/v1/models does.
      const visibleTo = action => record => authorize(subject, action, {
        domain: record.domain,
        classification: record.classification
      }).allowed;

      if (method === 'GET' && path === '/api/v1/atlas') {
        enforce(subject, 'atlas:read', { domain: query.domain });
        if (query.mode === 'graph') {
          const graph = atlas.getEnterpriseGraph({ visible: visibleTo('atlas:read') });
          recordAudit(subject, 'atlas:read', 'enterprise-graph');
          return sendJson(res, 200, graph);
        }
        enforce(subject, 'catalog:read', { domain: query.domain });
        const catalog = atlas.searchCatalog({ ...query, visible: visibleTo('catalog:read') });
        recordAudit(subject, 'catalog:read', 'service-catalog', 'success', { total: catalog.total });
        return sendJson(res, 200, catalog);
      }

      if (method === 'POST' && path === '/api/v1/atlas/ingest') {
        const body = await readJsonBody(req);
        enforce(subject, 'atlas:ingest', {});
        const entries = Array.isArray(body.repos) ? body.repos : [body];
        // Check every (domain, classification) pair the batch would write, derived exactly
        // as ingestModel derives them (entry, then model.meta, plus each node's own
        // override), and those of any repo it replaces: re-ingesting org/repo drops the
        // stored records, so the subject must be allowed to write those too. Only pairs
        // that occur are checked (O(nodes)), never every domain x classification.
        // An entry that names a URN of another repo (already indexed to one of its
        // nodes, parsed as one of its URNs, or that an earlier entry of the same batch
        // holds at that point: entries are checked in order, against the atlas as the
        // earlier entries leave it) is refused: writing it would redirect that repo's
        // references. All checks run before the first write.
        // Each entry is planned against the state the earlier entries of the batch leave
        // (ingestBatch applies them in order): a copy of the atlas indexes takes each
        // checked entry, so repo replacements, released and claimed URNs and title sources
        // of earlier entries count, and the atlas itself is written only once all pass.
        const scratch = entries.length > 1 ? atlas._planningCopy() : atlas;
        for (const entry of entries) {
          const plan = scratch.planIngest(entry);
          for (const { domain, classification } of plan.scopes) {
            enforce(subject, 'atlas:ingest', { id: plan.repoKey, domain, classification });
          }
          const stored = scratch.storedRepoScope(plan.repoKey);
          for (const { domain, classification } of stored ? stored.scopes : []) {
            enforceStored(subject, 'atlas:ingest', { id: plan.repoKey, domain, classification });
          }
          // A repo named by its model title that only shares its key with another (titles
          // "a/b" and "a:b" both become "a-b"), stored or earlier in this batch, is refused.
          // Checked after the scope checks, so a 409 never tells an unauthorized subject
          // which title a stored repo was made from.
          if (plan.titleCollision) {
            recordAudit(subject, 'atlas:ingest', plan.repoKey, 'denied', { reason: 'repo name collision' });
            return sendJson(res, 409, { error: `Ingest of ${plan.repoKey} refused: that repo was made from another title or name; give the model an explicit repo name` });
          }
          const conflicts = plan.urnConflicts;
          if (conflicts.length > 0) {
            recordAudit(subject, 'atlas:ingest', plan.repoKey, 'denied', { reason: 'urn conflict', urns: conflicts.map(c => c.urn) });
            // A URN held by a node the subject may not read is not listed: which of its URNs
            // are taken would tell it that the hidden node exists. The refusal stays.
            const hidden = conflicts.some(c => c.ownerKey && !(scratch.nodes.has(c.ownerKey) && visibleTo('atlas:read')(scratch.nodes.get(c.ownerKey))));
            if (hidden) {
              return sendJson(res, 403, { error: `Ingest of ${plan.repoKey} refused: one or more URNs it names are not available` });
            }
            return sendJson(res, 403, {
              error: `Ingest of ${plan.repoKey} refused: it names URNs of another repo`,
              urnConflicts: conflicts.map(c => ({ urn: c.urn, nodeId: c.nodeId }))
            });
          }
          if (scratch !== atlas) scratch.ingestModel(entry);
        }
        const ingested = atlas.ingestBatch(entries);
        recordAudit(subject, 'atlas:ingest', `${ingested.length}-repos`);
        return sendJson(res, 201, { ingestedCount: ingested.length, repos: ingested });
      }

      // Cross-Repo Blast Radius
      if (path === '/api/v1/blast-radius' && (method === 'GET' || method === 'POST')) {
        enforce(subject, 'blast-radius:read', { domain: query.domain });
        const body = method === 'POST' ? await readJsonBody(req) : {};
        const target = body.target || query.target;
        const direction = body.direction || query.direction || 'dependents';
        const maxDepth = body.maxDepth || (query.maxDepth ? Number(query.maxDepth) : undefined);
        const result = atlas.computeBlastRadius(target, { direction, maxDepth, visible: visibleTo('blast-radius:read') });
        recordAudit(subject, 'blast-radius:read', String(typeof target === 'string' ? target : result.target.urn));
        return sendJson(res, 200, result);
      }

      // Models CRUD with BYOK encryption & ABAC redaction
      if (path === '/api/v1/models' && method === 'GET') {
        enforce(subject, 'model:read', { domain: query.domain, workspace: query.workspace });
        const items = await storage.listModels(query);
        const visible = [];
        for (const item of items) {
          const access = authorize(subject, 'model:read', {
            id: item.id,
            domain: item.domain,
            workspace: item.workspace,
            classification: item.classification
          });
          if (access.allowed) {
            visible.push({
              id: item.id,
              title: item.title,
              workspace: item.workspace,
              domain: item.domain,
              classification: item.classification,
              version: item.version,
              encrypted: item.encrypted,
              updatedAt: item.updatedAt
            });
          }
        }
        return sendJson(res, 200, { total: visible.length, models: visible });
      }

      if (path === '/api/v1/models' && method === 'POST') {
        const body = await readJsonBody(req);
        const model = body.model || body;
        const id = body.id || model.id || model.title;
        if (!id) return sendJson(res, 400, { error: 'Model id or title required' });
        const resource = {
          id,
          workspace: body.workspace || model.meta?.workspace || 'default',
          domain: body.domain || model.meta?.domain || 'platform',
          classification: body.classification || model.meta?.classification || 'internal'
        };
        enforce(subject, 'model:write', resource);
        // An upsert replaces the stored record, including its workspace and
        // classification, so the subject must also be allowed to write the
        // record as it is stored today.
        const existing = await storage.getModel(id);
        if (existing) {
          enforceStored(subject, 'model:write', {
            id,
            workspace: existing.workspace,
            domain: existing.domain,
            classification: existing.classification
          });
        }

        const keyId = body.kmsKeyId || defaultKmsKeyId;
        let payload = model;
        let encrypted = false;
        if (kms && keyId) {
          payload = await encryptModel(model, {
            kms,
            keyId,
            aad: { modelId: id, workspace: resource.workspace, domain: resource.domain }
          });
          encrypted = true;
        }
        const saved = await storage.saveModel({
          ...resource,
          title: model.title || id,
          schemaVersion: model.schemaVersion || 3,
          encrypted,
          kmsKeyId: encrypted ? keyId : null,
          payload,
          createdBy: subject.sub || subject.email || 'unknown'
        });
        recordAudit(subject, 'model:write', id, 'success', { encrypted, version: saved.version });
        return sendJson(res, 201, {
          id: saved.id,
          version: saved.version,
          encrypted: saved.encrypted,
          kmsKeyId: saved.kmsKeyId,
          workspace: saved.workspace,
          domain: saved.domain,
          classification: saved.classification
        });
      }

      const modelIdMatch = path.match(/^\/api\/v1\/models\/([^/]+)$/);
      if (modelIdMatch) {
        // Refuse unsupported methods before any lookup, so no method reveals
        // whether an id exists.
        if (method !== 'GET' && method !== 'DELETE') {
          return sendJson(res, 405, { error: `Method ${method} not allowed on ${path}` }, { allow: 'GET, DELETE' });
        }
        const id = decodeURIComponent(modelIdMatch[1]);
        const action = method === 'DELETE' ? 'model:delete' : 'model:read';
        const record = await storage.getModel(id);
        if (!record) {
          // Authorize before answering so a missing id is no existence oracle.
          // Only a subject that could read any record there could be (no domain or
          // workspace limits, or '*', and allowed to read a 'restricted' record) learns
          // that the id is missing (404). Every other subject gets 403, the answer it
          // gets for a record it may not read, so it cannot tell "missing" from "hidden".
          enforce(subject, action, { id, view: query.view });
          const unscoped = ['domains', 'workspaces'].every(k => !Array.isArray(subject[k]) || subject[k].includes('*'));
          const readsRestricted = authorize(subject, action, { id, classification: 'restricted' }).allowed;
          if (!unscoped || !readsRestricted) {
            recordAudit(subject, action, id, 'denied', { reason: 'not found or not readable' });
            return sendJson(res, 403, { error: 'Forbidden' });
          }
          return sendJson(res, 404, { error: `Model ${id} not found` });
        }

        const resource = {
          id: record.id,
          workspace: record.workspace,
          domain: record.domain,
          classification: record.classification,
          view: query.view
        };

        // The same checks, in the same order, as for a missing id: first those on the subject
        // alone (role, view), whose reason it may see, then those on the stored record, whose
        // reason names its domain, workspace or classification and so goes to the audit log
        // only. A record the subject may not read answers exactly as a missing id does.
        enforce(subject, action, { id, view: query.view });
        enforceStored(subject, action, resource, 'Forbidden');

        if (method === 'GET') {
          let payload = record.payload;
          if (record.encrypted) {
            if (!kms) return sendJson(res, 500, { error: 'KMS provider required to decrypt stored model' });
            payload = await decryptModel(payload, { kms });
          }
          const redacted = redactModelForSubject(payload, subject);
          recordAudit(subject, 'model:read', id, 'success', { redacted: redacted._redaction?.redacted });
          return sendJson(res, 200, {
            id: record.id,
            version: record.version,
            workspace: record.workspace,
            domain: record.domain,
            classification: record.classification,
            encrypted: record.encrypted,
            model: redacted
          });
        }

        if (method === 'DELETE') {
          await storage.deleteModel(id);
          recordAudit(subject, 'model:delete', id);
          return sendJson(res, 200, { deleted: true, id });
        }
      }

      // Immutable Audit & SIEM Export endpoints
      if (method === 'GET' && path === '/api/v1/audit') {
        enforce(subject, 'audit:read', {});
        const events = audit.query({
          actor: query.actor,
          action: query.action,
          outcome: query.outcome,
          limit: query.limit ? Number(query.limit) : 100
        });
        return sendJson(res, 200, { count: events.length, headHash: audit.headHash, events });
      }

      if (method === 'GET' && path === '/api/v1/audit/verify') {
        enforce(subject, 'audit:read', {});
        return sendJson(res, 200, audit.verify());
      }

      if (method === 'GET' && path === '/api/v1/audit/export') {
        enforce(subject, 'audit:export', {});
        const fmt = query.format || 'splunk';
        const exported = await siem.export(fmt, audit.exportEvents(), { endpoint: query.endpoint });
        return sendJson(res, 200, exported);
      }

      return sendJson(res, 404, { error: `Route not found: ${method} ${path}` });
    } catch (err) {
      const status = err.status || (err.message?.includes('not found') ? 404 : 400);
      return sendJson(res, status, { error: err.message || 'Internal hub error' });
    }
  };

  const server = http.createServer(handler);
  return {
    server,
    handler,
    atlas,
    storage,
    scim,
    audit,
    siem,
    offline,
    listen(port = 0, host = '127.0.0.1') {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.removeListener('error', reject);
          resolve(server.address());
        });
      });
    },
    close() {
      return new Promise((resolve, reject) => {
        server.close(err => (err ? reject(err) : resolve()));
      });
    }
  };
}
