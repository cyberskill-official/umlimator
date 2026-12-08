/**
 * @fileoverview Storage Drivers for @cyberskill/umlimator-hub:
 *   - InMemoryStorage (zero-dep offline storage)
 *   - PostgresStorage (parameterized SQL DDL + query driver interface)
 *   - S3ArtifactStore (AWS SigV4 canonical signer + S3 bucket key driver interface)
 */

import { createHash, createHmac } from 'node:crypto';

export const POSTGRES_DDL = `
CREATE TABLE IF NOT EXISTS hub_models (
  id TEXT PRIMARY KEY,
  workspace TEXT NOT NULL DEFAULT 'default',
  domain TEXT NOT NULL DEFAULT 'platform',
  classification TEXT NOT NULL DEFAULT 'internal',
  title TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 3,
  version INTEGER NOT NULL DEFAULT 1,
  encrypted BOOLEAN NOT NULL DEFAULT FALSE,
  kms_key_id TEXT,
  payload JSONB NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hub_models_workspace_domain
  ON hub_models (workspace, domain, classification);

CREATE TABLE IF NOT EXISTS hub_model_versions (
  model_id TEXT NOT NULL REFERENCES hub_models(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  digest_sha256 TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (model_id, version)
);

CREATE TABLE IF NOT EXISTS hub_scim_users (
  id TEXT PRIMARY KEY,
  external_id TEXT,
  user_name TEXT UNIQUE NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hub_scim_groups (
  id TEXT PRIMARY KEY,
  display_name TEXT UNIQUE NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hub_audit_events (
  seq BIGINT PRIMARY KEY,
  event_id TEXT UNIQUE NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  outcome TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  event_hash TEXT NOT NULL,
  payload JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_hub_audit_timestamp ON hub_audit_events (timestamp DESC);
`.trim();

/**
 * In-memory storage backend for zero-dependency offline execution and testing.
 */
export class InMemoryStorage {
  constructor() {
    /** @type {Map<string, object>} */
    this.models = new Map();
    /** @type {Map<string, Array<object>>} */
    this.modelVersions = new Map();
    /** @type {Map<string, object>} */
    this.scimUsers = new Map();
    /** @type {Map<string, object>} */
    this.scimGroups = new Map();
    /** @type {Array<object>} */
    this.auditEvents = [];
    /** @type {Map<string, { body: Buffer, contentType: string, metadata: object }>} */
    this.artifacts = new Map();
  }

  async healthCheck() {
    return { ok: true, driver: 'in-memory' };
  }

  async saveModel(record) {
    if (!record || !record.id) throw new Error('saveModel requires record.id');
    const now = new Date().toISOString();
    const existing = this.models.get(record.id);
    const version = existing ? existing.version + 1 : 1;
    const stored = {
      id: record.id,
      workspace: record.workspace || existing?.workspace || 'default',
      domain: record.domain || existing?.domain || 'platform',
      classification: record.classification || existing?.classification || 'internal',
      title: record.title || record.payload?.title || record.id,
      schemaVersion: record.schemaVersion || record.payload?.schemaVersion || 3,
      version,
      encrypted: Boolean(record.encrypted),
      kmsKeyId: record.kmsKeyId || null,
      payload: structuredClone(record.payload),
      createdBy: existing?.createdBy || record.createdBy || 'system',
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };
    this.models.set(record.id, stored);
    const digest = createHash('sha256').update(JSON.stringify(stored.payload)).digest('hex');
    const versions = this.modelVersions.get(record.id) || [];
    versions.push({
      modelId: record.id,
      version,
      digestSha256: digest,
      payload: structuredClone(stored.payload),
      createdBy: record.createdBy || 'system',
      createdAt: now
    });
    this.modelVersions.set(record.id, versions);
    return structuredClone(stored);
  }

  async getModel(id) {
    const rec = this.models.get(id);
    return rec ? structuredClone(rec) : null;
  }

  async listModels(filter = {}) {
    const out = [];
    for (const rec of this.models.values()) {
      if (filter.workspace && rec.workspace !== filter.workspace) continue;
      if (filter.domain && rec.domain !== filter.domain) continue;
      if (filter.classification && rec.classification !== filter.classification) continue;
      out.push(structuredClone(rec));
    }
    return out.sort((a, b) => a.id.localeCompare(b.id));
  }

  async deleteModel(id) {
    const existed = this.models.delete(id);
    this.modelVersions.delete(id);
    return existed;
  }

  async getModelVersions(id) {
    return structuredClone(this.modelVersions.get(id) || []);
  }

  async appendAuditEvent(event) {
    this.auditEvents.push(structuredClone(event));
    return event;
  }

  async listAuditEvents() {
    return structuredClone(this.auditEvents);
  }
}

/**
 * PostgreSQL storage driver using strictly parameterized SQL ($1, $2, ...) queries.
 * Accepts any pg-compatible Pool/Client providing `async query(sql, params)`.
 */
export class PostgresStorage {
  /**
   * @param {{ query: (sql: string, params?: Array<any>) => Promise<{ rows: Array<any>, rowCount?: number }> }} client
   */
  constructor(client) {
    if (!client || typeof client.query !== 'function') {
      throw new Error('PostgresStorage requires a client with query(sql, params)');
    }
    this.client = client;
  }

  static get DDL() {
    return POSTGRES_DDL;
  }

  async migrateSchema() {
    return this.client.query(POSTGRES_DDL, []);
  }

  async healthCheck() {
    const res = await this.client.query('SELECT 1 AS ok', []);
    return { ok: Boolean(res?.rows?.[0]?.ok === 1), driver: 'postgres' };
  }

  async saveModel(record) {
    if (!record || !record.id) throw new Error('saveModel requires record.id');
    const payloadJson = JSON.stringify(record.payload);
    const digest = createHash('sha256').update(payloadJson).digest('hex');
    const sql = `
      INSERT INTO hub_models (
        id, workspace, domain, classification, title, schema_version,
        version, encrypted, kms_key_id, payload, created_by, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, 1, $7, $8, $9::jsonb, $10, NOW())
      ON CONFLICT (id) DO UPDATE SET
        workspace = EXCLUDED.workspace,
        domain = EXCLUDED.domain,
        classification = EXCLUDED.classification,
        title = EXCLUDED.title,
        schema_version = EXCLUDED.schema_version,
        version = hub_models.version + 1,
        encrypted = EXCLUDED.encrypted,
        kms_key_id = EXCLUDED.kms_key_id,
        payload = EXCLUDED.payload,
        updated_at = NOW()
      RETURNING id, workspace, domain, classification, title, schema_version AS "schemaVersion",
                version, encrypted, kms_key_id AS "kmsKeyId", payload,
                created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"
    `.trim();
    const params = [
      record.id,
      record.workspace || 'default',
      record.domain || 'platform',
      record.classification || 'internal',
      record.title || record.payload?.title || record.id,
      record.schemaVersion || record.payload?.schemaVersion || 3,
      Boolean(record.encrypted),
      record.kmsKeyId || null,
      payloadJson,
      record.createdBy || 'system'
    ];
    const res = await this.client.query(sql, params);
    const saved = res.rows[0] || { ...record, version: 1 };
    await this.client.query(
      `INSERT INTO hub_model_versions (model_id, version, digest_sha256, payload, created_by)
       VALUES ($1, $2, $3, $4::jsonb, $5)`,
      [record.id, saved.version || 1, digest, payloadJson, record.createdBy || 'system']
    );
    return saved;
  }

  async getModel(id) {
    const res = await this.client.query(
      `SELECT id, workspace, domain, classification, title, schema_version AS "schemaVersion",
              version, encrypted, kms_key_id AS "kmsKeyId", payload,
              created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM hub_models WHERE id = $1`,
      [id]
    );
    return res.rows[0] || null;
  }

  async listModels(filter = {}) {
    const clauses = [];
    const params = [];
    if (filter.workspace) {
      params.push(filter.workspace);
      clauses.push(`workspace = $${params.length}`);
    }
    if (filter.domain) {
      params.push(filter.domain);
      clauses.push(`domain = $${params.length}`);
    }
    if (filter.classification) {
      params.push(filter.classification);
      clauses.push(`classification = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const res = await this.client.query(
      `SELECT id, workspace, domain, classification, title, schema_version AS "schemaVersion",
              version, encrypted, kms_key_id AS "kmsKeyId", payload,
              created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM hub_models ${where} ORDER BY id ASC`,
      params
    );
    return res.rows;
  }

  async deleteModel(id) {
    const res = await this.client.query('DELETE FROM hub_models WHERE id = $1', [id]);
    return (res.rowCount || 0) > 0;
  }

  async appendAuditEvent(event) {
    await this.client.query(
      `INSERT INTO hub_audit_events (seq, event_id, timestamp, actor, action, resource, outcome, prev_hash, event_hash, payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
      [
        event.seq,
        event.eventId,
        event.timestamp,
        event.actor,
        event.action,
        event.resource,
        event.outcome,
        event.prevHash,
        event.eventHash,
        JSON.stringify(event)
      ]
    );
    return event;
  }

  async listAuditEvents(limit = 1000) {
    const res = await this.client.query(
      'SELECT payload FROM hub_audit_events ORDER BY seq ASC LIMIT $1',
      [limit]
    );
    return res.rows.map(r => r.payload);
  }
}

function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key, data) {
  return createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * Compute AWS Signature Version 4 headers for S3 requests using node:crypto.
 * @param {object} opts
 */
export function signSigV4({
  method = 'GET',
  endpoint = 'https://s3.us-east-1.amazonaws.com',
  bucket,
  key = '',
  query = {},
  headers = {},
  body = '',
  region = 'us-east-1',
  service = 's3',
  accessKeyId,
  secretAccessKey,
  sessionToken,
  date = new Date()
}) {
  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new Error('signSigV4 requires bucket, accessKeyId, and secretAccessKey');
  }
  const url = new URL(endpoint);
  const amzDate = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));

  const cleanKey = String(key).replace(/^\/+/, '');
  const encodedPath = `/${encodeRfc3986(bucket)}${cleanKey ? '/' + cleanKey.split('/').map(encodeRfc3986).join('/') : ''}`;

  const canonicalQuery = Object.keys(query)
    .sort()
    .map(k => `${encodeRfc3986(k)}=${encodeRfc3986(String(query[k]))}`)
    .join('&');

  const baseHeaders = {
    host: url.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    ...(sessionToken ? { 'x-amz-security-token': sessionToken } : {}),
    ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()]))
  };

  const signedHeaderNames = Object.keys(baseHeaders).sort();
  const canonicalHeaders = signedHeaderNames.map(k => `${k}:${baseHeaders[k]}\n`).join('');
  const signedHeaders = signedHeaderNames.join(';');

  const canonicalRequest = [
    method.toUpperCase(),
    encodedPath,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest)
  ].join('\n');

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    url: `${url.origin}${encodedPath}${canonicalQuery ? '?' + canonicalQuery : ''}`,
    method: method.toUpperCase(),
    headers: {
      ...baseHeaders,
      authorization
    },
    signature,
    credentialScope,
    canonicalRequest
  };
}

/**
 * S3 Artifact Store using AWS SigV4 signed requests and pluggable transport.
 * Enforces UMLIMATOR_OFFLINE=1 (zero unsolicited network calls).
 */
export class S3ArtifactStore {
  constructor({
    bucket,
    prefix = 'umlimator-hub/',
    region = 'us-east-1',
    endpoint = 'https://s3.us-east-1.amazonaws.com',
    accessKeyId = 'test-access-key',
    secretAccessKey = 'test-secret-key',
    sessionToken,
    offline = process.env.UMLIMATOR_OFFLINE === '1',
    transport = null
  }) {
    if (!bucket) throw new Error('S3ArtifactStore requires bucket');
    this.bucket = bucket;
    this.prefix = prefix.endsWith('/') ? prefix : `${prefix}/`;
    this.region = region;
    this.endpoint = endpoint;
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
    this.sessionToken = sessionToken;
    this.offline = Boolean(offline);
    this.transport = transport;
    /** @type {Map<string, { body: Buffer, contentType: string, etag: string, metadata: object }>} */
    this._offlineStore = new Map();
  }

  objectKey(path) {
    const clean = String(path).replace(/^\/+/, '');
    return `${this.prefix}${clean}`;
  }

  buildSignedRequest({ method, key = '', query = {}, headers = {}, body = '', date }) {
    return signSigV4({
      method,
      endpoint: this.endpoint,
      bucket: this.bucket,
      key,
      query,
      headers,
      body,
      region: this.region,
      accessKeyId: this.accessKeyId,
      secretAccessKey: this.secretAccessKey,
      sessionToken: this.sessionToken,
      date
    });
  }

  async _dispatch(signed, body = '') {
    if (this.transport) {
      return this.transport(signed, body);
    }
    if (this.offline) {
      throw new Error('S3ArtifactStore network dispatch blocked in UMLIMATOR_OFFLINE=1 mode without local transport');
    }
    throw new Error('S3ArtifactStore requires an explicit transport function for network dispatch');
  }

  async putObject(path, data, { contentType = 'application/json', metadata = {}, date } = {}) {
    const key = this.objectKey(path);
    const body = Buffer.isBuffer(data) ? data : Buffer.from(typeof data === 'string' ? data : JSON.stringify(data));
    const metaHeaders = Object.fromEntries(
      Object.entries(metadata).map(([k, v]) => [`x-amz-meta-${k.toLowerCase()}`, String(v)])
    );
    const signed = this.buildSignedRequest({
      method: 'PUT',
      key,
      headers: { 'content-type': contentType, ...metaHeaders },
      body,
      date
    });
    const etag = `"${sha256Hex(body)}"`;
    if (!this.transport && this.offline) {
      this._offlineStore.set(key, { body, contentType, etag, metadata: { ...metadata } });
      return { key, etag, signed, offlineBuffered: true };
    }
    const res = await this._dispatch(signed, body);
    return { key, etag, signed, response: res };
  }

  async getObject(path, { date } = {}) {
    const key = this.objectKey(path);
    const signed = this.buildSignedRequest({ method: 'GET', key, date });
    if (!this.transport && this.offline) {
      const item = this._offlineStore.get(key);
      if (!item) return null;
      return { key, body: Buffer.from(item.body), contentType: item.contentType, etag: item.etag, metadata: item.metadata, signed };
    }
    return this._dispatch(signed, '');
  }

  async headObject(path, { date } = {}) {
    const key = this.objectKey(path);
    const signed = this.buildSignedRequest({ method: 'HEAD', key, date });
    if (!this.transport && this.offline) {
      const item = this._offlineStore.get(key);
      return item ? { exists: true, key, contentLength: item.body.length, etag: item.etag, signed } : { exists: false, key, signed };
    }
    return this._dispatch(signed, '');
  }

  async deleteObject(path, { date } = {}) {
    const key = this.objectKey(path);
    const signed = this.buildSignedRequest({ method: 'DELETE', key, date });
    if (!this.transport && this.offline) {
      const deleted = this._offlineStore.delete(key);
      return { deleted, key, signed };
    }
    return this._dispatch(signed, '');
  }

  async listObjectsV2(subPrefix = '', { date } = {}) {
    const fullPrefix = `${this.prefix}${String(subPrefix).replace(/^\/+/, '')}`;
    const signed = this.buildSignedRequest({
      method: 'GET',
      key: '',
      query: { 'list-type': '2', prefix: fullPrefix },
      date
    });
    if (!this.transport && this.offline) {
      const keys = [...this._offlineStore.keys()].filter(k => k.startsWith(fullPrefix)).sort();
      return { prefix: fullPrefix, keys, signed };
    }
    return this._dispatch(signed, '');
  }
}
