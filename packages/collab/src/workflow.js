import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { canonicalizeValue } from './crdt.js';

export const WORKFLOW_STATES = Object.freeze(['draft', 'review', 'approved', 'deprecated']);

export function computeModelDigest(model) {
  const canonical = JSON.stringify(canonicalizeValue(model));
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export class ApprovalWorkflow {
  constructor(initial = {}) {
    this.state = WORKFLOW_STATES.includes(initial.state) ? initial.state : 'draft';
    this.baseline = initial.baseline ? structuredClone(initial.baseline) : null;
    this.history = Array.isArray(initial.history) ? structuredClone(initial.history) : [];
  }

  submitForReview(actor, notes = '', timestamp = Date.now()) {
    if (!actor || typeof actor !== 'string') throw new Error('submitForReview: actor is required');
    if (this.state !== 'draft') {
      throw new Error(`Cannot submitForReview from state "${this.state}" (expected "draft")`);
    }
    this.state = 'review';
    const entry = {
      from: 'draft',
      to: 'review',
      actor,
      notes,
      timestamp
    };
    this.history.push(entry);
    return this.getStatus();
  }

  approveBaseline(signer, model, options = {}) {
    if (!signer || typeof signer !== 'string') throw new Error('approveBaseline: signer is required');
    if (!model || typeof model !== 'object') throw new Error('approveBaseline: model is required');
    if (this.state !== 'review') {
      throw new Error(`Cannot approveBaseline from state "${this.state}" (expected "review")`);
    }
    const timestamp = options.timestamp ?? Date.now();
    const digest = computeModelDigest(model);
    const hmacSignature = options.secret
      ? createHmac('sha256', options.secret).update(`${digest}:${signer}:${timestamp}`, 'utf8').digest('hex')
      : null;

    this.state = 'approved';
    this.baseline = {
      digest,
      algorithm: 'sha256',
      signer,
      signedAt: timestamp,
      versionLabel: options.versionLabel ?? null,
      notes: options.notes ?? '',
      ...(hmacSignature ? { signature: hmacSignature } : {})
    };
    this.history.push({
      from: 'review',
      to: 'approved',
      actor: signer,
      digest,
      notes: options.notes ?? '',
      timestamp
    });
    return this.getStatus();
  }

  deprecate(actor, reason = '', timestamp = Date.now()) {
    if (!actor || typeof actor !== 'string') throw new Error('deprecate: actor is required');
    if (this.state === 'deprecated') {
      throw new Error('Workflow is already deprecated');
    }
    const prev = this.state;
    this.state = 'deprecated';
    this.history.push({
      from: prev,
      to: 'deprecated',
      actor,
      notes: reason,
      timestamp
    });
    return this.getStatus();
  }

  reopenDraft(actor, reason = '', timestamp = Date.now()) {
    if (!actor || typeof actor !== 'string') throw new Error('reopenDraft: actor is required');
    if (this.state === 'draft') return this.getStatus();
    const prev = this.state;
    this.state = 'draft';
    this.history.push({
      from: prev,
      to: 'draft',
      actor,
      notes: reason,
      timestamp
    });
    return this.getStatus();
  }

  verifyBaseline(model, options = {}) {
    if (!this.baseline) {
      return {
        valid: false,
        state: this.state,
        reason: 'No approved baseline digest recorded',
        expectedDigest: null,
        actualDigest: model ? computeModelDigest(model) : null,
        baseline: null
      };
    }
    const actualDigest = computeModelDigest(model);
    const digestMatches = actualDigest === this.baseline.digest;
    let sigMatches = true;
    let sigMissing = false;
    if (options.secret) {
      if (typeof this.baseline.signature !== 'string' || !this.baseline.signature) {
        sigMatches = false;
        sigMissing = true;
      } else {
        const expectedSig = createHmac('sha256', options.secret)
          .update(`${this.baseline.digest}:${this.baseline.signer}:${this.baseline.signedAt}`, 'utf8')
          .digest('hex');
        const expectedBuf = Buffer.from(expectedSig, 'utf8');
        const actualBuf = Buffer.from(this.baseline.signature, 'utf8');
        sigMatches = expectedBuf.length === actualBuf.length && timingSafeEqual(expectedBuf, actualBuf);
      }
    }
    const valid = digestMatches && sigMatches && this.state === 'approved';
    const reason = !digestMatches
      ? 'Model digest mismatch (model modified or tampered since approval)'
      : sigMissing
        ? 'HMAC signature missing from baseline'
        : !sigMatches
          ? 'HMAC signature mismatch'
          : this.state !== 'approved'
            ? `Baseline state is "${this.state}", not "approved"`
            : 'Baseline digest verified';
    return {
      valid,
      state: this.state,
      reason,
      expectedDigest: this.baseline.digest,
      actualDigest,
      baseline: structuredClone(this.baseline)
    };
  }

  getStatus() {
    return {
      state: this.state,
      baseline: this.baseline ? structuredClone(this.baseline) : null,
      history: structuredClone(this.history)
    };
  }
}
