/**
 * @fileoverview BYOK KMS Envelope Encryption & Immutable Hash-Chained SIEM Audit Log.
 * Zero external dependencies — uses Node.js built-in `node:crypto`.
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';

const GENESIS_HASH = '0'.repeat(64);

function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(v => canonicalStringify(v)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map(k => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

// ---------------------------------------------------------------------------
// BYOK KMS Envelope Encryption (AES-256-GCM + Pluggable KMS Key Wrapper)
// ---------------------------------------------------------------------------

/**
 * Local/offline KMS key wrapper implementing the BYOK KMS interface:
 *   - async wrapKey(dekBuffer, keyId) -> string (base64 wrapped DEK)
 *   - async unwrapKey(wrappedDek, keyId) -> Buffer (32-byte plaintext DEK)
 */
export class LocalKmsProvider {
  /**
   * @param {Record<string, Buffer|string>} [initialKeys] map of keyId -> 32-byte key (or hex/base64/passphrase)
   */
  constructor(initialKeys = {}) {
    /** @type {Map<string, Buffer>} */
    this.keys = new Map();
    for (const [keyId, raw] of Object.entries(initialKeys)) {
      this.registerKey(keyId, raw);
    }
  }

  registerKey(keyId, rawKey) {
    if (!keyId) throw new Error('registerKey requires keyId');
    let buf;
    if (Buffer.isBuffer(rawKey)) {
      buf = rawKey.length === 32 ? Buffer.from(rawKey) : createHash('sha256').update(rawKey).digest();
    } else if (typeof rawKey === 'string') {
      if (/^[0-9a-f]{64}$/i.test(rawKey)) {
        buf = Buffer.from(rawKey, 'hex');
      } else {
        buf = createHash('sha256').update(rawKey, 'utf8').digest();
      }
    } else {
      throw new Error('KMS key must be a Buffer or string');
    }
    this.keys.set(keyId, buf);
    return keyId;
  }

  rotateKey(keyId) {
    const fresh = randomBytes(32);
    this.keys.set(keyId, fresh);
    return keyId;
  }

  async wrapKey(dek, keyId) {
    const kek = this.keys.get(keyId);
    if (!kek) throw new Error(`KMS key not found: ${keyId}`);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', kek, iv);
    cipher.setAAD(Buffer.from(keyId, 'utf8'));
    const enc = Buffer.concat([cipher.update(dek), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.from(JSON.stringify({
      v: 1,
      keyId,
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ct: enc.toString('base64')
    })).toString('base64');
  }

  async unwrapKey(wrappedDek, keyId) {
    const kek = this.keys.get(keyId);
    if (!kek) throw new Error(`KMS key not found: ${keyId}`);
    const parsed = JSON.parse(Buffer.from(wrappedDek, 'base64').toString('utf8'));
    const decipher = createDecipheriv('aes-256-gcm', kek, Buffer.from(parsed.iv, 'base64'));
    decipher.setAAD(Buffer.from(keyId, 'utf8'));
    decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(parsed.ct, 'base64')), decipher.final()]);
  }
}

/**
 * Encrypt an Umlimator model JSON using BYOK envelope encryption (AES-256-GCM).
 * @param {object} model
 * @param {{ kms: { wrapKey: Function }, keyId: string, aad?: object }} opts
 */
export async function encryptModel(model, { kms, keyId, aad = {} }) {
  if (!kms || typeof kms.wrapKey !== 'function') {
    throw new Error('encryptModel requires a KMS provider with wrapKey()');
  }
  if (!keyId) {
    throw new Error('encryptModel requires keyId');
  }
  const dek = randomBytes(32);
  const iv = randomBytes(12);
  const aadCanonical = canonicalStringify({ keyId, ...aad });

  try {
    const cipher = createCipheriv('aes-256-gcm', dek, iv);
    cipher.setAAD(Buffer.from(aadCanonical, 'utf8'));
    const plaintext = Buffer.from(JSON.stringify(model), 'utf8');
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    const wrappedDek = await kms.wrapKey(dek, keyId);

    return {
      schema: 'umlimator.byok.v1',
      alg: 'AES-256-GCM',
      keyId,
      wrappedDek,
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      aad: aadCanonical,
      ciphertext: ciphertext.toString('base64'),
      encryptedAt: new Date().toISOString()
    };
  } finally {
    dek.fill(0);
  }
}

/**
 * Decrypt an Umlimator BYOK envelope back into the original model object.
 * @param {object} envelope
 * @param {{ kms: { unwrapKey: Function } }} opts
 */
export async function decryptModel(envelope, { kms }) {
  if (!envelope || envelope.alg !== 'AES-256-GCM' || !envelope.ciphertext) {
    throw new Error('Invalid BYOK encrypted model envelope');
  }
  if (!kms || typeof kms.unwrapKey !== 'function') {
    throw new Error('decryptModel requires a KMS provider with unwrapKey()');
  }
  const dek = await kms.unwrapKey(envelope.wrappedDek, envelope.keyId);
  try {
    const decipher = createDecipheriv('aes-256-gcm', dek, Buffer.from(envelope.iv, 'base64'));
    if (envelope.aad) {
      decipher.setAAD(Buffer.from(envelope.aad, 'utf8'));
    }
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
      decipher.final()
    ]);
    return JSON.parse(plaintext.toString('utf8'));
  } finally {
    dek.fill(0);
  }
}

// ---------------------------------------------------------------------------
// Immutable Hash-Chained Audit Log
// ---------------------------------------------------------------------------

function computeEventHash(entry) {
  const { eventHash: _ignored, ...rest } = entry;
  return createHash('sha256').update(canonicalStringify(rest), 'utf8').digest('hex');
}

/**
 * Verify an array of hash-chained audit events for tamper resistance.
 * @param {Array<object>} events
 * @param {{ startSeq?: number, initialPrevHash?: string }} [options]
 * @returns {{ valid: boolean, count: number, brokenIndex: number, reason: string|null, headHash: string }}
 */
export function verifyAuditChain(events, options = {}) {
  const startSeq = Number.isInteger(options.startSeq) && options.startSeq >= 1 ? options.startSeq : 1;
  const initialPrevHash = typeof options.initialPrevHash === 'string' ? options.initialPrevHash : GENESIS_HASH;
  if (!Array.isArray(events)) {
    return { valid: false, count: 0, brokenIndex: 0, reason: 'Events must be an array', headHash: initialPrevHash };
  }
  let expectedPrev = initialPrevHash;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const expectedSeq = startSeq + i;
    if (!ev || typeof ev !== 'object') {
      return { valid: false, count: events.length, brokenIndex: i, reason: `Invalid event at index ${i}`, headHash: expectedPrev };
    }
    if (ev.seq !== expectedSeq) {
      return { valid: false, count: events.length, brokenIndex: i, reason: `Sequence mismatch at index ${i}: expected ${expectedSeq}, got ${ev.seq}`, headHash: expectedPrev };
    }
    if (ev.prevHash !== expectedPrev) {
      return { valid: false, count: events.length, brokenIndex: i, reason: `prevHash link broken at seq ${ev.seq}`, headHash: expectedPrev };
    }
    const recomputed = computeEventHash(ev);
    if (ev.eventHash !== recomputed) {
      return { valid: false, count: events.length, brokenIndex: i, reason: `eventHash mismatch (tampered) at seq ${ev.seq}`, headHash: expectedPrev };
    }
    expectedPrev = ev.eventHash;
  }
  return { valid: true, count: events.length, brokenIndex: -1, reason: null, headHash: expectedPrev };
}

/**
 * Append-only, tamper-evident SHA-256 hash-chained Audit Log with configurable ring-buffer cap.
 */
export class AuditLog {
  constructor(initialEvents = [], options = {}) {
    /** @type {Array<object>} */
    this.events = [];
    this.maxInMemoryEvents = Number.isInteger(options.maxInMemoryEvents) && options.maxInMemoryEvents > 0
      ? options.maxInMemoryEvents
      : 10_000;
    this._baseSeq = 1;
    this._basePrevHash = GENESIS_HASH;
    this._nextSeq = 1;
    this._headHash = GENESIS_HASH;

    if (initialEvents.length > 0) {
      const startSeq = initialEvents[0]?.seq ?? 1;
      const initialPrevHash = initialEvents[0]?.prevHash ?? GENESIS_HASH;
      const check = verifyAuditChain(initialEvents, { startSeq, initialPrevHash });
      if (!check.valid) throw new Error(`Cannot load tampered audit log: ${check.reason}`);
      this.events = structuredClone(initialEvents);
      if (this.events.length > this.maxInMemoryEvents) {
        this.events.splice(0, this.events.length - this.maxInMemoryEvents);
      }
      this._baseSeq = this.events[0].seq;
      this._basePrevHash = this.events[0].prevHash;
      const last = this.events[this.events.length - 1];
      this._nextSeq = last.seq + 1;
      this._headHash = last.eventHash;
    }
  }

  get headHash() {
    return this._headHash;
  }

  append({ actor, action, resource, outcome = 'success', metadata = {}, timestamp = new Date().toISOString() }) {
    const seq = this._nextSeq++;
    const prevHash = this._headHash;
    const base = {
      seq,
      eventId: randomUUID(),
      timestamp,
      actor: String(actor || 'anonymous'),
      action: String(action || 'unknown'),
      resource: String(resource || '*'),
      outcome: String(outcome),
      metadata: metadata || {},
      prevHash
    };
    const event = {
      ...base,
      eventHash: computeEventHash(base)
    };
    this._headHash = event.eventHash;
    this.events.push(event);
    if (this.events.length > this.maxInMemoryEvents) {
      this.events.splice(0, this.events.length - this.maxInMemoryEvents);
      this._baseSeq = this.events[0].seq;
      this._basePrevHash = this.events[0].prevHash;
    }
    return structuredClone(event);
  }

  verify() {
    return verifyAuditChain(this.events, {
      startSeq: this._baseSeq,
      initialPrevHash: this._basePrevHash
    });
  }

  query({ actor, action, outcome, limit = 100 } = {}) {
    return this.events
      .filter(e => (!actor || e.actor === actor) && (!action || e.action === action) && (!outcome || e.outcome === outcome))
      .slice(-Math.max(1, limit))
      .map(e => structuredClone(e));
  }

  exportEvents() {
    return structuredClone(this.events);
  }
}

// ---------------------------------------------------------------------------
// SIEM Exporters (Splunk HEC, Datadog Logs, AWS AppFabric / OCSF, CEF)
// ---------------------------------------------------------------------------

function cefEscape(val) {
  return String(val ?? '').replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/=/g, '\\=');
}

/**
 * Format a single audit event as Common Event Format (CEF).
 */
export function formatCef(event, { vendor = 'CyberSkill', product = 'EnterpriseHub', version = '2026.12.2' } = {}) {
  const severity = event.outcome === 'denied' || event.outcome === 'error' ? 7 : 3;
  const ext = [
    `rt=${Date.parse(event.timestamp) || 0}`,
    `suser=${cefEscape(event.actor)}`,
    `act=${cefEscape(event.action)}`,
    `cs1=${cefEscape(event.resource)}`,
    `cs1Label=Resource`,
    `outcome=${cefEscape(event.outcome)}`,
    `cs2=${cefEscape(event.eventHash)}`,
    `cs2Label=EventHash`,
    `cs3=${cefEscape(event.prevHash)}`,
    `cs3Label=PrevHash`
  ].join(' ');
  return `CEF:0|${cefEscape(vendor)}|${cefEscape(product)}|${cefEscape(version)}|${cefEscape(event.action)}|${cefEscape(event.action)}|${severity}|${ext}`;
}

/**
 * Format audit events for Splunk HTTP Event Collector (JSONL).
 */
export function formatSplunkHec(events, { index = 'umlimator_audit', sourcetype = 'umlimator:hub:audit', source = 'umlimator-hub', host = 'hub.local' } = {}) {
  return events.map(ev => JSON.stringify({
    time: Math.floor((Date.parse(ev.timestamp) || Date.now()) / 1000),
    host,
    source,
    sourcetype,
    index,
    event: ev
  })).join('\n');
}

/**
 * Format audit events for Datadog Logs API v2.
 */
export function formatDatadogLogs(events, { service = 'umlimator-hub', ddsource = 'umlimator', ddtags = 'env:enterprise,compliance:soc2', hostname = 'hub.local' } = {}) {
  return events.map(ev => ({
    ddsource,
    ddtags,
    hostname,
    service,
    status: ev.outcome === 'denied' || ev.outcome === 'error' ? 'warn' : 'info',
    timestamp: ev.timestamp,
    message: `[${ev.seq}] ${ev.actor} ${ev.action} ${ev.resource} (${ev.outcome})`,
    umlimator: ev
  }));
}

/**
 * Format audit events for AWS AppFabric / Open Cybersecurity Schema Framework (OCSF JSONL).
 */
export function formatAppFabric(events, { tenantId = 'enterprise', region = 'us-east-1' } = {}) {
  return events.map(ev => JSON.stringify({
    class_uid: 6003,
    class_name: 'API Activity',
    category_uid: 6,
    category_name: 'Application Activity',
    severity_id: ev.outcome === 'denied' || ev.outcome === 'error' ? 3 : 1,
    activity_name: ev.action,
    status: ev.outcome === 'success' ? 'Success' : 'Failure',
    time: Date.parse(ev.timestamp) || Date.now(),
    actor: { user: { name: ev.actor } },
    resources: [{ uid: ev.resource }],
    metadata: {
      product: { name: 'Umlimator Enterprise Hub', vendor_name: 'CyberSkill', version: '2026.12.2' },
      tenant_uid: tenantId,
      region,
      uid: ev.eventId
    },
    unmapped: {
      seq: ev.seq,
      prevHash: ev.prevHash,
      eventHash: ev.eventHash,
      metadata: ev.metadata
    }
  })).join('\n');
}

/**
 * SIEM Exporter dispatcher with strict air-gap offline enforcement (zero unsolicited network calls).
 */
export class SiemDispatcher {
  constructor({ offline = process.env.UMLIMATOR_OFFLINE === '1', sink = null } = {}) {
    this.offline = Boolean(offline);
    this.sink = sink;
  }

  format(target, events, options = {}) {
    const t = String(target).toLowerCase();
    if (t === 'splunk') return { contentType: 'application/x-ndjson', payload: formatSplunkHec(events, options) };
    if (t === 'datadog') return { contentType: 'application/json', payload: JSON.stringify(formatDatadogLogs(events, options)) };
    if (t === 'appfabric' || t === 'ocsf') return { contentType: 'application/x-ndjson', payload: formatAppFabric(events, options) };
    if (t === 'cef') return { contentType: 'text/plain', payload: events.map(e => formatCef(e, options)).join('\n') };
    throw new Error(`Unsupported SIEM format: ${target}`);
  }

  async export(target, events, options = {}) {
    const formatted = this.format(target, events, options);
    if (this.sink) {
      await this.sink(target, formatted);
      return { exported: true, target, count: events.length, ...formatted };
    }
    if (this.offline && options.endpoint) {
      throw new Error(`SIEM network export to ${options.endpoint} blocked in UMLIMATOR_OFFLINE=1 mode`);
    }
    return { exported: false, dryRun: true, target, count: events.length, ...formatted };
  }
}
