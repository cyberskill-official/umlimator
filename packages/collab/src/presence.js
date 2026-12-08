const DEFAULT_PALETTE = [
  '#2563eb',
  '#dc2626',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#4f46e5'
];

function colorForClient(clientId) {
  let h = 2166136261;
  for (let i = 0; i < clientId.length; i++) {
    h ^= clientId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return DEFAULT_PALETTE[(h >>> 0) % DEFAULT_PALETTE.length];
}

function normalizeCursor(cursor) {
  if (!cursor || typeof cursor !== 'object') return { x: 0, y: 0 };
  const x = Number.isFinite(cursor.x) ? cursor.x : 0;
  const y = Number.isFinite(cursor.y) ? cursor.y : 0;
  return { x, y };
}

function normalizeUser(clientId, user) {
  const u = user && typeof user === 'object' ? user : {};
  const out = {
    name: typeof u.name === 'string' && u.name ? u.name : clientId,
    color: typeof u.color === 'string' && u.color ? u.color : colorForClient(clientId)
  };
  if (typeof u.avatar === 'string' && u.avatar) out.avatar = u.avatar;
  return out;
}

export class PresenceManager {
  constructor(options = {}) {
    this.localClientId = options.clientId ? String(options.clientId) : null;
    this.states = new Map(); // clientId -> { clientId, user, viewId, cursor, selection, updatedAt, _seq }
    this.listeners = new Set();
    this.seq = 0;

    if (this.localClientId && options.user) {
      this.setLocalState({
        user: options.user,
        viewId: options.viewId ?? null,
        cursor: options.cursor ?? { x: 0, y: 0 },
        selection: options.selection ?? null
      });
    }
  }

  on(event, fn) {
    if (event !== 'change' || typeof fn !== 'function') return () => {};
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit(detail) {
    for (const fn of this.listeners) fn(detail);
  }

  setLocalState(patch = {}, clientId = this.localClientId) {
    if (!clientId) throw new Error('PresenceManager: clientId is required');
    const prev = this.states.get(clientId);
    this.seq += 1;
    const now = typeof patch.updatedAt === 'number' ? patch.updatedAt : Date.now();
    const next = {
      clientId,
      user: normalizeUser(clientId, patch.user ?? prev?.user),
      viewId: patch.viewId !== undefined ? patch.viewId : (prev?.viewId ?? null),
      cursor: patch.cursor !== undefined ? normalizeCursor(patch.cursor) : (prev?.cursor ?? { x: 0, y: 0 }),
      selection: patch.selection !== undefined ? (patch.selection ? { ...patch.selection } : null) : (prev?.selection ?? null),
      updatedAt: now,
      _seq: (prev?._seq || 0) + 1
    };
    this.states.set(clientId, next);
    const pub = this._publicRecord(next);
    this._emit({ added: prev ? [] : [pub], updated: prev ? [pub] : [], removed: [] });
    return pub;
  }

  updateCursor(x, y, viewId, selection) {
    return this.setLocalState({
      cursor: { x, y },
      ...(viewId !== undefined ? { viewId } : {}),
      ...(selection !== undefined ? { selection } : {})
    });
  }

  removeClient(clientId) {
    const prev = this.states.get(clientId);
    if (!prev) return false;
    this.states.delete(clientId);
    this._emit({ added: [], updated: [], removed: [clientId] });
    return true;
  }

  applyPresenceUpdate(update) {
    const records = Array.isArray(update) ? update : Array.isArray(update?.states) ? update.states : update ? [update] : [];
    const added = [];
    const updated = [];
    const removed = [];

    for (const raw of records) {
      if (!raw || typeof raw.clientId !== 'string' || !raw.clientId) continue;
      if (raw.removed) {
        if (this.states.delete(raw.clientId)) removed.push(raw.clientId);
        continue;
      }
      const prev = this.states.get(raw.clientId);
      const rawSeq = typeof raw._seq === 'number' ? raw._seq : 0;
      const rawAt = typeof raw.updatedAt === 'number' ? raw.updatedAt : 0;
      if (prev) {
        const prevSeq = prev._seq || 0;
        if (rawAt < prev.updatedAt || (rawAt === prev.updatedAt && rawSeq <= prevSeq)) {
          continue;
        }
      }
      const rec = {
        clientId: raw.clientId,
        user: normalizeUser(raw.clientId, raw.user ?? prev?.user),
        viewId: raw.viewId !== undefined ? raw.viewId : (prev?.viewId ?? null),
        cursor: normalizeCursor(raw.cursor ?? prev?.cursor),
        selection: raw.selection !== undefined ? (raw.selection ? { ...raw.selection } : null) : (prev?.selection ?? null),
        updatedAt: rawAt || Date.now(),
        _seq: Math.max(rawSeq, (prev?._seq || 0) + 1)
      };
      this.states.set(raw.clientId, rec);
      const pub = this._publicRecord(rec);
      if (prev) updated.push(pub);
      else added.push(pub);
    }

    if (added.length || updated.length || removed.length) {
      this._emit({ added, updated, removed });
    }
    return { added, updated, removed };
  }

  encodePresenceUpdate(clientIds) {
    const targets = clientIds ? clientIds : [...this.states.keys()];
    const states = [];
    for (const id of targets) {
      const s = this.states.get(id);
      if (s) states.push({ ...this._publicRecord(s), _seq: s._seq });
    }
    return { type: 'umlimator-presence-v1', states };
  }

  prune(ttlMs = 30000, now = Date.now()) {
    const removed = [];
    for (const [id, rec] of this.states.entries()) {
      if (id === this.localClientId) continue;
      if (now - rec.updatedAt > ttlMs) {
        this.states.delete(id);
        removed.push(id);
      }
    }
    if (removed.length) this._emit({ added: [], updated: [], removed });
    return removed;
  }

  getClient(clientId) {
    const rec = this.states.get(clientId);
    return rec ? this._publicRecord(rec) : null;
  }

  getPeersInView(viewId, { excludeLocal = false } = {}) {
    const out = [];
    for (const rec of this.states.values()) {
      if (excludeLocal && rec.clientId === this.localClientId) continue;
      if (rec.viewId === viewId) out.push(this._publicRecord(rec));
    }
    return out;
  }

  getAll({ excludeLocal = false } = {}) {
    const out = [];
    for (const rec of this.states.values()) {
      if (excludeLocal && rec.clientId === this.localClientId) continue;
      out.push(this._publicRecord(rec));
    }
    return out;
  }

  _publicRecord(rec) {
    return {
      clientId: rec.clientId,
      user: { ...rec.user },
      viewId: rec.viewId,
      cursor: { ...rec.cursor },
      selection: rec.selection ? { ...rec.selection } : null,
      updatedAt: rec.updatedAt
    };
  }
}
