export interface CrdtStamp {
  clock: number;
  clientId: string;
  opSeq: number;
}

export interface CrdtOp {
  opId: string;
  id?: string;
  kind: string;
  stamp: CrdtStamp;
  [key: string]: unknown;
}

export interface CrdtUpdate {
  format: 'umlimator-crdt-v1';
  origin?: string;
  stateVector: Record<string, number>;
  ops: CrdtOp[];
}

export interface CollabSessionOptions {
  clientId?: string;
  model?: Record<string, unknown>;
  apply?: (model: Record<string, unknown>, commands: unknown) => Record<string, unknown>;
}

export declare class CollabSession {
  readonly clientId: string;
  constructor(options?: CollabSessionOptions);
  on(event: 'update', fn: (detail: { source: 'local' | 'remote'; update: CrdtUpdate; model: Record<string, unknown> }) => void): () => void;
  applyLocal(commands: unknown): CrdtUpdate;
  transact(commands: unknown): CrdtUpdate;
  getStateVector(): Record<string, number>;
  encodeStateAsUpdate(targetStateVector?: Record<string, number>): CrdtUpdate;
  applyUpdate(update: CrdtUpdate | Uint8Array): { appliedOps: number; model: Record<string, unknown> };
  getModel(): Record<string, unknown>;
  toGitJson(indent?: number): string;
}

export declare function canonicalizeValue<T>(val: T): T;
export declare function toGitJson(model: Record<string, unknown>, indent?: number): string;
export declare function mergeUpdates(updates: (CrdtUpdate | Uint8Array)[]): CrdtUpdate;
export declare function encodeUpdateBinary(update: CrdtUpdate): Uint8Array;
export declare function decodeUpdateBinary(bytes: Uint8Array): CrdtUpdate;
export declare function loadYjs(): Promise<unknown | null>;
export declare function createYjsBridge(
  session: CollabSession,
  options?: { yjs?: unknown; yDoc?: unknown }
): Promise<{ mode: 'yjs' | 'builtin-crdt'; yDoc: unknown | null; syncToDoc(ops: CrdtOp[]): void; destroy(): void }>;

export interface PresenceUser {
  name: string;
  color: string;
  avatar?: string;
}

export interface PresenceRecord {
  clientId: string;
  user: PresenceUser;
  viewId: string | null;
  cursor: { x: number; y: number };
  selection: Record<string, unknown> | null;
  updatedAt: number;
}

export declare class PresenceManager {
  constructor(options?: { clientId?: string; user?: Partial<PresenceUser>; viewId?: string | null; cursor?: { x: number; y: number }; selection?: Record<string, unknown> | null });
  on(event: 'change', fn: (detail: { added: PresenceRecord[]; updated: PresenceRecord[]; removed: string[] }) => void): () => void;
  setLocalState(patch?: Partial<PresenceRecord>, clientId?: string): PresenceRecord;
  updateCursor(x: number, y: number, viewId?: string | null, selection?: Record<string, unknown> | null): PresenceRecord;
  removeClient(clientId: string): boolean;
  applyPresenceUpdate(update: unknown): { added: PresenceRecord[]; updated: PresenceRecord[]; removed: string[] };
  encodePresenceUpdate(clientIds?: string[]): { type: 'umlimator-presence-v1'; states: PresenceRecord[] };
  prune(ttlMs?: number, now?: number): string[];
  getClient(clientId: string): PresenceRecord | null;
  getPeersInView(viewId: string | null, options?: { excludeLocal?: boolean }): PresenceRecord[];
  getAll(options?: { excludeLocal?: boolean }): PresenceRecord[];
}

export interface CommentItem {
  id: string;
  author: string;
  body: string;
  createdAt: number;
  updatedAt: number;
}

export interface CommentThread {
  id: string;
  ref: Record<string, unknown>;
  refKey: string;
  status: 'open' | 'resolved';
  createdAt: number;
  updatedAt: number;
  resolvedAt: number | null;
  resolvedBy: string | null;
  deleted: boolean;
  comments: CommentItem[];
}

export declare class CommentStore {
  constructor(initialThreads?: CommentThread[]);
  addThread(input: { id?: string; ref: Record<string, unknown>; author: string; body: string; createdAt?: number }): CommentThread;
  addReply(threadId: string, input: { id?: string; author: string; body: string; createdAt?: number }): CommentItem;
  editComment(threadId: string, commentId: string, newBody: string, updatedAt?: number): CommentItem;
  resolveThread(threadId: string, resolvedBy: string, timestamp?: number): CommentThread;
  reopenThread(threadId: string, actor: string, timestamp?: number): CommentThread;
  deleteThread(threadId: string, timestamp?: number): boolean;
  getThread(threadId: string): CommentThread | null;
  getThreadsByRef(ref: Record<string, unknown>, options?: { includeResolved?: boolean }): CommentThread[];
  listThreads(filter?: { view?: string; status?: 'open' | 'resolved'; refType?: string }): CommentThread[];
  exportState(): CommentThread[];
  mergeState(remoteThreads: CommentThread[]): CommentThread[];
}

export type WorkflowState = 'draft' | 'review' | 'approved' | 'deprecated';

export interface BaselineRecord {
  digest: string;
  algorithm: 'sha256';
  signer: string;
  signedAt: number;
  versionLabel: string | null;
  notes: string;
  signature?: string;
}

export declare function computeModelDigest(model: Record<string, unknown>): string;

export declare class ApprovalWorkflow {
  constructor(initial?: { state?: WorkflowState; baseline?: BaselineRecord | null; history?: unknown[] });
  submitForReview(actor: string, notes?: string, timestamp?: number): { state: WorkflowState; baseline: BaselineRecord | null; history: unknown[] };
  approveBaseline(signer: string, model: Record<string, unknown>, options?: { timestamp?: number; versionLabel?: string; notes?: string; secret?: string }): { state: WorkflowState; baseline: BaselineRecord | null; history: unknown[] };
  deprecate(actor: string, reason?: string, timestamp?: number): { state: WorkflowState; baseline: BaselineRecord | null; history: unknown[] };
  reopenDraft(actor: string, reason?: string, timestamp?: number): { state: WorkflowState; baseline: BaselineRecord | null; history: unknown[] };
  verifyBaseline(model: Record<string, unknown>, options?: { secret?: string }): {
    valid: boolean;
    state: WorkflowState;
    reason: string;
    expectedDigest: string | null;
    actualDigest: string | null;
    baseline: BaselineRecord | null;
  };
  getStatus(): { state: WorkflowState; baseline: BaselineRecord | null; history: unknown[] };
}
