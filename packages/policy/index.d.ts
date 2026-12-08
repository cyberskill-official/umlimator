export type Severity = 'error' | 'warning' | 'info';

export interface PolicyTarget {
  type: string;
  id?: string;
  ids?: string[];
  view?: string;
}

export interface PolicyViolation {
  rule: string;
  severity: Severity;
  message: string;
  targets: PolicyTarget[];
}

export interface PolicyFacts {
  schemaVersion: number;
  title: string | null;
  nodes: {
    id: string;
    label: string;
    kind: string | null;
    type: string | null;
    owner: string | null;
    tier: string;
    zone: string;
    classification: string;
    external: boolean;
    isDatabase: boolean;
    hasAuth: boolean;
    service: string | null;
    props: Record<string, unknown>;
  }[];
  edges: {
    id: string;
    from: string;
    to: string;
    kind: string | null;
    type: string | null;
    label: string | null;
    protocol: string | null;
    authenticated: boolean;
    encrypted: boolean;
    fromTier: string | null;
    toTier: string | null;
    fromExternal: boolean;
    toExternal: boolean;
    toIsDatabase: boolean;
    toHasAuth: boolean;
    fromClassification: string | null;
    toClassification: string | null;
  }[];
  views: {
    id: string;
    title: string | null;
    diagram: string;
    nodeIds: string[];
    containers: { id: string; label: string | null; nodeIds: string[] }[];
  }[];
  zones: string[];
  tiers: string[];
  securityClassifications: string[];
  metrics: {
    nodeCount: number;
    edgeCount: number;
    viewCount: number;
    cycles: { nodeIds: string[]; edgeIds: string[] }[];
    spofs: string[];
    blastRadius: Record<
      string,
      {
        downstreamCount: number;
        downstreamIds: string[];
        upstreamCount: number;
        upstreamIds: string[];
        impactCount: number;
        ratio: number;
      }
    >;
  };
  config: {
    maxBlastRadius: number;
    approvedServices: string[];
  };
}

export interface CustomFitnessRule {
  id: string;
  severity?: Severity;
  evaluate(facts: PolicyFacts, model: Record<string, unknown>): PolicyViolation[];
}

export interface PolicyConfig {
  strict?: boolean;
  maxBlastRadius?: number;
  maxBlastRatio?: number;
  blastRadiusMode?: 'downstream' | 'upstream' | 'impact';
  approvedServices?: string[];
  deniedServices?: string[];
  forbiddenTransitions?: [string, string][];
  rules?: Record<string, { enabled?: boolean; severity?: Severity; [key: string]: unknown }>;
  customRules?: CustomFitnessRule[];
}

export interface PolicyEvaluationResult {
  passed: boolean;
  engine: 'builtin-js' | 'builtin-rego' | 'opa-cli';
  packageName?: string;
  regoPath?: string | null;
  regoRulesLoaded?: string[];
  summary: {
    total: number;
    errors: number;
    warnings: number;
    info: number;
    evaluatedRules: string[];
  };
  violations: PolicyViolation[];
  facts: PolicyFacts;
}

export declare const BUILTIN_RULE_IDS: readonly string[];
export declare function extractPolicyFacts(model: Record<string, unknown>, options?: PolicyConfig): PolicyFacts;
export declare function evaluatePolicy(model: Record<string, unknown>, config?: PolicyConfig): PolicyEvaluationResult;
export declare function exportOpaInput(model: Record<string, unknown>, options?: PolicyConfig): PolicyFacts;
export declare function isOpaAvailable(opaBin?: string): boolean;
export declare function parseRegoMetadata(regoSource: string): { packageName: string; rules: string[]; hasDeny: boolean; hasWarn: boolean };
export declare function evaluateOpa(
  model: Record<string, unknown>,
  options?: PolicyConfig & { mode?: 'auto' | 'cli' | 'builtin'; regoPath?: string; regoSource?: string; opaBin?: string }
): PolicyEvaluationResult;
export declare function formatJson(result: PolicyEvaluationResult): string;
export declare function formatSarif(result: PolicyEvaluationResult, options?: { artifactUri?: string }): string;
export declare function formatMarkdown(result: PolicyEvaluationResult): string;
