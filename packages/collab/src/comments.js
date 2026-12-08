import { randomUUID } from 'node:crypto';

const VALID_REF_TYPES = new Set(['node', 'edge', 'member', 'view', 'container', 'badge', 'chip']);

export function normalizeRef(ref) {
  if (!ref || typeof ref !== 'object') throw new Error('Comment ref must be an object');
  if (!VALID_REF_TYPES.has(ref.type)) {
    throw new Error(`Unsupported Ref type "${String(ref.type)}"`);
  }
  const out = { type: ref.type };
  if (typeof ref.view === 'string') out.view = ref.view;
  if (typeof ref.id === 'string') out.id = ref.id;
  if (Array.isArray(ref.ids)) out.ids = [...ref.ids].map(String).sort();
  if (typeof ref.node === 'string') out.node = ref.node;
  if (typeof ref.container === 'string') out.container = ref.container;
  if (typeof ref.index === 'number') out.index = ref.index;
  if (typeof ref.value === 'string') out.value = ref.value;
  return out;
}

export function refKey(ref) {
  const n = normalizeRef(ref);
  switch (n.type) {
    case 'edge':
      return `edge:${n.view || ''}:${(n.ids || (n.id ? [n.id] : [])).join(',')}`;
    case 'member':
      return `member:${n.view || ''}:${n.node || ''}:${n.id || ''}`;
    case 'view':
      return `view:${n.id || n.view || ''}`;
    case 'badge':
    case 'chip':
      return `${n.type}:${n.view || ''}:${n.node || n.container || ''}:${n.index ?? ''}:${n.value || ''}`;
    default:
      return `${n.type}:${n.view || ''}:${n.id || ''}`;
  }
}

export class CommentStore {
  constructor(initialThreads = []) {
    this.threads = new Map(); // threadId -> thread object
    if (Array.isArray(initialThreads)) {
      this.mergeState(initialThreads);
    }
  }

  addThread({ id, ref, author, body, createdAt = Date.now() }) {
    if (!body || typeof body !== 'string') throw new Error('Comment body must be a non-empty string');
    if (!author || typeof author !== 'string') throw new Error('Comment author is required');
    const normRef = normalizeRef(ref);
    const threadId = id || `thr-${randomUUID()}`;
    if (this.threads.has(threadId)) throw new Error(`Thread "${threadId}" already exists`);
    const rootCommentId = `cmt-${randomUUID()}`;
    const thread = {
      id: threadId,
      ref: normRef,
      refKey: refKey(normRef),
      status: 'open',
      createdAt,
      updatedAt: createdAt,
      resolvedAt: null,
      resolvedBy: null,
      deleted: false,
      deletedAt: 0,
      comments: [
        {
          id: rootCommentId,
          author,
          body,
          createdAt,
          updatedAt: createdAt
        }
      ]
    };
    this.threads.set(threadId, thread);
    return structuredClone(thread);
  }

  addReply(threadId, { id, author, body, createdAt = Date.now() }) {
    const t = this.threads.get(threadId);
    if (!t || t.deleted) throw new Error(`Thread "${threadId}" not found`);
    if (!body || typeof body !== 'string') throw new Error('Reply body must be a non-empty string');
    if (!author || typeof author !== 'string') throw new Error('Reply author is required');
    const reply = {
      id: id || `cmt-${randomUUID()}`,
      author,
      body,
      createdAt,
      updatedAt: createdAt
    };
    if (!t.comments.some(c => c.id === reply.id)) {
      t.comments.push(reply);
      t.comments.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    }
    if (createdAt > t.updatedAt) t.updatedAt = createdAt;
    return structuredClone(reply);
  }

  editComment(threadId, commentId, newBody, updatedAt = Date.now()) {
    const t = this.threads.get(threadId);
    if (!t || t.deleted) throw new Error(`Thread "${threadId}" not found`);
    if (!newBody || typeof newBody !== 'string') throw new Error('Comment body must be a non-empty string');
    const c = t.comments.find(x => x.id === commentId);
    if (!c) throw new Error(`Comment "${commentId}" not found in thread "${threadId}"`);
    c.body = newBody;
    c.updatedAt = Math.max(c.updatedAt, updatedAt);
    t.updatedAt = Math.max(t.updatedAt, updatedAt);
    return structuredClone(c);
  }

  resolveThread(threadId, resolvedBy, timestamp = Date.now()) {
    const t = this.threads.get(threadId);
    if (!t || t.deleted) throw new Error(`Thread "${threadId}" not found`);
    if (!resolvedBy || typeof resolvedBy !== 'string') throw new Error('resolver is required');
    t.status = 'resolved';
    t.resolvedBy = resolvedBy;
    t.resolvedAt = timestamp;
    t.updatedAt = Math.max(t.updatedAt, timestamp);
    return structuredClone(t);
  }

  reopenThread(threadId, actor, timestamp = Date.now()) {
    const t = this.threads.get(threadId);
    if (!t || t.deleted) throw new Error(`Thread "${threadId}" not found`);
    if (!actor || typeof actor !== 'string') throw new Error('actor is required');
    t.status = 'open';
    t.resolvedBy = null;
    t.resolvedAt = null;
    t.reopenedBy = actor;
    t.updatedAt = Math.max(t.updatedAt, timestamp);
    return structuredClone(t);
  }

  deleteThread(threadId, timestamp = Date.now()) {
    const t = this.threads.get(threadId);
    if (!t) return false;
    t.deleted = true;
    t.deletedAt = Math.max(t.deletedAt || 0, timestamp);
    t.updatedAt = Math.max(t.updatedAt, timestamp);
    return true;
  }

  getThread(threadId) {
    const t = this.threads.get(threadId);
    return t && !t.deleted ? structuredClone(t) : null;
  }

  getThreadsByRef(ref, options = {}) {
    const key = refKey(ref);
    const includeResolved = options.includeResolved !== false;
    const out = [];
    for (const t of this.threads.values()) {
      if (t.deleted) continue;
      if (t.refKey !== key) continue;
      if (!includeResolved && t.status === 'resolved') continue;
      out.push(structuredClone(t));
    }
    return out.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  }

  listThreads(filter = {}) {
    const out = [];
    for (const t of this.threads.values()) {
      if (t.deleted) continue;
      if (filter.view && t.ref.view !== filter.view && !(t.ref.type === 'view' && t.ref.id === filter.view)) continue;
      if (filter.status && t.status !== filter.status) continue;
      if (filter.refType && t.ref.type !== filter.refType) continue;
      out.push(structuredClone(t));
    }
    return out.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  }

  exportState() {
    return [...this.threads.values()].map(t => structuredClone(t));
  }

  mergeState(remoteThreads) {
    for (const rt of remoteThreads || []) {
      if (!rt || typeof rt.id !== 'string') continue;
      const existing = this.threads.get(rt.id);
      if (!existing) {
        this.threads.set(rt.id, structuredClone(rt));
        continue;
      }
      if ((rt.deletedAt || 0) > (existing.deletedAt || 0)) {
        existing.deleted = !!rt.deleted;
        existing.deletedAt = rt.deletedAt;
      }
      if ((rt.updatedAt || 0) >= (existing.updatedAt || 0)) {
        existing.status = rt.status;
        existing.resolvedAt = rt.resolvedAt ?? null;
        existing.resolvedBy = rt.resolvedBy ?? null;
        existing.updatedAt = rt.updatedAt;
      }
      const byId = new Map(existing.comments.map(c => [c.id, c]));
      for (const rc of rt.comments || []) {
        const cur = byId.get(rc.id);
        if (!cur) byId.set(rc.id, structuredClone(rc));
        else if ((rc.updatedAt || 0) > (cur.updatedAt || 0)) {
          byId.set(rc.id, structuredClone(rc));
        }
      }
      existing.comments = [...byId.values()].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    }
    return this.listThreads();
  }
}
