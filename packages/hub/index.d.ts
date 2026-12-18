import type http from 'node:http';

export interface ParsedUrn {
  valid: boolean;
  scheme?: string;
  org?: string;
  repo?: string;
  id?: string;
  raw: string;
}

export function parseUrn(raw: string): ParsedUrn;
export function normalizeUrn(raw: string): string;
export function buildUrn(opts: { scheme?: 'service' | 'umlimator'; org?: string; repo: string; id: string }): string;

export interface FederatedModelEntry {
  org?: string;
  repo: string;
  branch?: string;
  commitSha?: string;
  businessUnit?: string;
  domain?: string;
  owner?: string;
  tier?: string;
  classification?: 'public' | 'internal' | 'confidential' | 'restricted' | string;
  model: Record<string, any>;
}

export interface BlastRadiusResult {
  target: Record<string, any>;
  direction: string;
  totalImpactedServices: number;
  directImpacted: Array<Record<string, any>>;
  transitiveImpacted: Array<Record<string, any>>;
  impactedServices: Array<Record<string, any>>;
  impactedRepos: string[];
  impactedBusinessUnits: string[];
  impactedDomains: string[];
  crossRepoCount: number;
  maxHops: number;
  severityScore: number;
}

export class FederatedAtlas {
  repos: Map<string, any>;
  nodes: Map<string, any>;
  resolvedEdges: Array<any>;
  unresolvedRefs: Array<any>;
  /** A fresh copy of every repo's declared edges; changing it changes nothing. */
  readonly rawEdges: Array<any>;
  ingestModel(entry: FederatedModelEntry): Record<string, any>;
  ingestBatch(entries: FederatedModelEntry[]): Array<Record<string, any>>;
  removeRepo(org: string, repo: string): boolean;
  resolveRef(ref: string, org?: string, repo?: string): string | null;
  resolve(): { nodes: number; edges: number; crossRepoEdges: number; unresolvedRefs: number };
  planIngest(entry: FederatedModelEntry): {
    org: string;
    repo: string;
    repoKey: string;
    sourceName: string;
    fromTitle: boolean;
    titleCollision: boolean;
    domains: string[];
    classifications: string[];
    scopes: Array<{ domain: string; classification: string }>;
    claimedUrns: Array<{ urn: string; nodeId: string }>;
    urnConflicts: Array<{ urn: string; nodeId: string; reason: string; ownerKey?: string }>;
  };
  storedRepoScope(repoKey: string): { domains: string[]; classifications: string[]; scopes: Array<{ domain: string; classification: string }> } | null;
  getEnterpriseGraph(options?: { visible?: (record: any) => boolean }): {
    nodes: Array<any>;
    edges: Array<any>;
    repos: Array<any>;
    unresolvedRefs: Array<any>;
    stats: Record<string, number>;
  };
  computeBlastRadius(
    target: string | { org?: string; repo: string; nodeId: string },
    options?: { direction?: 'dependents' | 'dependencies' | 'both' | 'upstream' | 'downstream'; maxDepth?: number; visible?: (node: any) => boolean }
  ): BlastRadiusResult;
  searchCatalog(filters?: Record<string, any>): {
    total: number;
    offset: number;
    limit: number;
    items: Array<any>;
    facets: Record<string, string[]>;
  };
  exportServiceCatalog(): Record<string, any>;
}

export const POSTGRES_DDL: string;

export class InMemoryStorage {
  healthCheck(): Promise<{ ok: boolean; driver: string }>;
  saveModel(record: Record<string, any>): Promise<Record<string, any>>;
  getModel(id: string): Promise<Record<string, any> | null>;
  listModels(filter?: Record<string, any>): Promise<Array<Record<string, any>>>;
  deleteModel(id: string): Promise<boolean>;
  getModelVersions(id: string): Promise<Array<Record<string, any>>>;
  appendAuditEvent(event: Record<string, any>): Promise<Record<string, any>>;
  listAuditEvents(): Promise<Array<Record<string, any>>>;
}

export interface PgClientLike {
  query(sql: string, params?: any[]): Promise<{ rows: Array<any>; rowCount?: number }>;
}

export class PostgresStorage {
  static readonly DDL: string;
  constructor(client: PgClientLike);
  migrateSchema(): Promise<any>;
  healthCheck(): Promise<{ ok: boolean; driver: string }>;
  saveModel(record: Record<string, any>): Promise<Record<string, any>>;
  getModel(id: string): Promise<Record<string, any> | null>;
  listModels(filter?: Record<string, any>): Promise<Array<Record<string, any>>>;
  deleteModel(id: string): Promise<boolean>;
  appendAuditEvent(event: Record<string, any>): Promise<Record<string, any>>;
  listAuditEvents(limit?: number): Promise<Array<Record<string, any>>>;
}

export function signSigV4(opts: {
  method?: string;
  endpoint?: string;
  bucket: string;
  key?: string;
  query?: Record<string, any>;
  headers?: Record<string, string>;
  body?: string | Buffer;
  region?: string;
  service?: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  date?: Date;
}): {
  url: string;
  method: string;
  headers: Record<string, string>;
  signature: string;
  credentialScope: string;
  canonicalRequest: string;
};

export class S3ArtifactStore {
  constructor(opts: {
    bucket: string;
    prefix?: string;
    region?: string;
    endpoint?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    sessionToken?: string;
    offline?: boolean;
    transport?: (signed: any, body: any) => Promise<any>;
  });
  objectKey(path: string): string;
  buildSignedRequest(opts: Record<string, any>): Record<string, any>;
  putObject(path: string, data: Buffer | string | object, opts?: Record<string, any>): Promise<Record<string, any>>;
  getObject(path: string, opts?: Record<string, any>): Promise<Record<string, any> | null>;
  headObject(path: string, opts?: Record<string, any>): Promise<Record<string, any>>;
  deleteObject(path: string, opts?: Record<string, any>): Promise<Record<string, any>>;
  listObjectsV2(subPrefix?: string, opts?: Record<string, any>): Promise<Record<string, any>>;
}

export interface AuthSubject {
  sub: string;
  email?: string;
  roles: string[];
  clearance?: 'public' | 'internal' | 'confidential' | 'restricted' | string;
  contractor?: boolean;
  domains?: string[];
  workspaces?: string[];
  allowedViews?: string[];
  deniedViews?: string[];
}

export class ReplayCache {
  readonly size: number;
  constructor(opts?: { maxSize?: number; ttlMs?: number });
  prune(nowMs?: number): void;
  has(id: string, nowMs?: number): boolean;
  add(id: string, expiresAtMs?: number, nowMs?: number): void;
}

export function parseSamlAssertion(xmlOrBase64: string): Record<string, any>;
export function createSignedSamlAssertion(opts: Record<string, any>): string;
export function verifySamlAssertion(xmlOrBase64: string, options?: Record<string, any>): AuthSubject & { verified: boolean; protocol: string };
export function signJwt(payload: Record<string, any>, key: any, opts?: { alg?: 'RS256' | 'HS256' | 'EdDSA'; kid?: string; header?: Record<string, any> }): string;
export function verifyJwt(token: string, options?: Record<string, any>): { verified: boolean; protocol: string; header: Record<string, any>; claims: Record<string, any>; subject: AuthSubject };

export class ScimDirectory {
  createUser(input: Record<string, any>): Record<string, any>;
  getUser(id: string): Record<string, any> | null;
  listUsers(opts?: { filter?: string; startIndex?: number; count?: number }): Record<string, any>;
  updateUser(id: string, patchOrPut: Record<string, any>, isPatch?: boolean): Record<string, any> | null;
  deleteUser(id: string): boolean;
  createGroup(input: Record<string, any>): Record<string, any>;
  getGroup(id: string): Record<string, any> | null;
  listGroups(opts?: { filter?: string; startIndex?: number; count?: number }): Record<string, any>;
  updateGroup(id: string, patchOrPut: Record<string, any>, isPatch?: boolean): Record<string, any> | null;
  deleteGroup(id: string): boolean;
  handleRequest(req: { method: string; path: string; body?: any; query?: Record<string, any> }): { status: number; headers: Record<string, string>; body: any };
}

export const SUPPORTED_ASYMMETRIC_KEY_TYPES: readonly string[];
export function supportedJwks(jwks: { keys?: Array<Record<string, any>> }): Array<Record<string, any>>;
export const ROLES: Record<string, readonly string[]>;
export const CLASSIFICATION_LEVELS: Record<string, number>;
export function authorize(subject: AuthSubject, action: string, resource?: Record<string, any>): { allowed: boolean; reason: string };
export function redactModelForSubject<T extends Record<string, any>>(model: T, subject: AuthSubject): T & { _redaction: Record<string, any> };

export interface KmsProvider {
  wrapKey(dek: Buffer, keyId: string): Promise<string>;
  unwrapKey(wrappedDek: string, keyId: string): Promise<Buffer>;
}

export class LocalKmsProvider implements KmsProvider {
  constructor(initialKeys?: Record<string, Buffer | string>);
  registerKey(keyId: string, rawKey: Buffer | string): string;
  rotateKey(keyId: string): string;
  wrapKey(dek: Buffer, keyId: string): Promise<string>;
  unwrapKey(wrappedDek: string, keyId: string): Promise<Buffer>;
}

export function encryptModel(model: Record<string, any>, opts: { kms: KmsProvider; keyId: string; aad?: Record<string, any> }): Promise<Record<string, any>>;
export function decryptModel(envelope: Record<string, any>, opts: { kms: KmsProvider }): Promise<Record<string, any>>;
export function verifyAuditChain(
  events: Array<Record<string, any>>,
  options?: { startSeq?: number; initialPrevHash?: string }
): { valid: boolean; count: number; brokenIndex: number; reason: string | null; headHash: string };

export class AuditLog {
  events: Array<Record<string, any>>;
  maxInMemoryEvents: number;
  constructor(initialEvents?: Array<Record<string, any>>, options?: { maxInMemoryEvents?: number });
  readonly headHash: string;
  append(event: { actor: string; action: string; resource: string; outcome?: string; metadata?: Record<string, any>; timestamp?: string }): Record<string, any>;
  verify(): { valid: boolean; count: number; brokenIndex: number; reason: string | null; headHash: string };
  query(filters?: { actor?: string; action?: string; outcome?: string; limit?: number }): Array<Record<string, any>>;
  exportEvents(): Array<Record<string, any>>;
}

export function formatCef(event: Record<string, any>, opts?: Record<string, any>): string;
export function formatSplunkHec(events: Array<Record<string, any>>, opts?: Record<string, any>): string;
export function formatDatadogLogs(events: Array<Record<string, any>>, opts?: Record<string, any>): Array<Record<string, any>>;
export function formatAppFabric(events: Array<Record<string, any>>, opts?: Record<string, any>): string;

export class SiemDispatcher {
  constructor(opts?: { offline?: boolean; sink?: (target: string, formatted: any) => Promise<void> | void });
  format(target: 'splunk' | 'datadog' | 'appfabric' | 'ocsf' | 'cef', events: Array<Record<string, any>>, options?: Record<string, any>): { contentType: string; payload: string };
  export(target: 'splunk' | 'datadog' | 'appfabric' | 'ocsf' | 'cef', events: Array<Record<string, any>>, options?: Record<string, any>): Promise<Record<string, any>>;
}

export function createHubServer(options?: Record<string, any>): {
  server: http.Server;
  handler: http.RequestListener;
  atlas: FederatedAtlas;
  storage: InMemoryStorage | PostgresStorage;
  scim: ScimDirectory;
  audit: AuditLog;
  siem: SiemDispatcher;
  offline: boolean;
  listen(port?: number, host?: string): Promise<any>;
  close(): Promise<void>;
};
