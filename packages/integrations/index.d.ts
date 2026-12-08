export interface DiffSummaryInput {
  summary?: string[];
  views?: string[];
}

export interface DiagnosisInput {
  score?: number;
  spofs?: unknown[];
  cycles?: unknown[];
  hotspots?: unknown[];
  markdown?: string;
}

export function formatGitLabMrNote(options?: {
  diffResult?: DiffSummaryInput | null;
  diagnosis?: DiagnosisInput | null;
  modelUrl?: string | null;
  viewId?: string | null;
  title?: string;
}): string;

export function buildGitLabMrNotePayload(options: {
  projectId: string | number;
  mrIid: number;
  body: string;
  position?: Record<string, unknown> | null;
  baseUrl?: string;
}): { method: 'POST'; endpoint: string; headers: Record<string, string>; body: Record<string, unknown> };

export function parseGitLabWebhookEvent(headers: Record<string, unknown>, payload: Record<string, unknown>): Record<string, unknown>;

export function formatAzureDevOpsPrComment(options?: {
  diffResult?: DiffSummaryInput | null;
  diagnosis?: DiagnosisInput | null;
  modelUrl?: string | null;
  viewId?: string | null;
  title?: string;
}): string;

export function buildAzureDevOpsPrThreadPayload(options: {
  organization?: string;
  project?: string;
  repositoryId: string;
  pullRequestId: number;
  body: string;
  status?: string;
  filePath?: string | null;
  line?: number;
  baseUrl?: string;
}): { method: 'POST'; endpoint: string; headers: Record<string, string>; body: Record<string, unknown> };

export function buildAzureDevOpsPrStatusPayload(options: {
  organization?: string;
  project?: string;
  repositoryId: string;
  pullRequestId: number;
  diagnosis?: DiagnosisInput | null;
  minScore?: number;
  targetUrl?: string | null;
  baseUrl?: string;
}): { method: 'POST'; endpoint: string; headers: Record<string, string>; body: Record<string, unknown> };

export function parseAzureDevOpsWebhookEvent(payload: Record<string, unknown>): Record<string, unknown>;

export function buildConfluenceStorageMacro(options?: {
  modelId?: string;
  viewId?: string;
  skin?: string;
  width?: string;
  height?: string;
  title?: string;
  inlineModel?: Record<string, unknown> | string | null;
}): string;

export function getConfluenceForgeManifest(options?: { appName?: string; key?: string }): Record<string, unknown>;

export function buildJiraIssuePanelAdf(options?: {
  model?: { root?: string; nodes?: unknown[]; views?: { id?: string }[] } | null;
  diagnosis?: DiagnosisInput | null;
  viewId?: string | null;
  title?: string;
  modelUrl?: string | null;
}): { version: 1; type: 'doc'; content: unknown[] };

export function buildNotionDiagramBlocks(options?: {
  model?: { root?: string; nodes?: unknown[]; edges?: unknown[]; views?: { id?: string }[] } | string | null;
  viewId?: string | null;
  title?: string;
  embedUrl?: string | null;
  diagnosis?: DiagnosisInput | null;
  maxCodeLength?: number;
}): Record<string, unknown>[];

export function buildNotionAppendChildrenPayload(options: {
  blockId: string;
  blocks: Record<string, unknown>[];
}): { method: 'PATCH'; endpoint: string; headers: Record<string, string>; body: { children: Record<string, unknown>[] } };
