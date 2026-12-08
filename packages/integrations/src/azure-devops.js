export function formatAzureDevOpsPrComment({
  diffResult = null,
  diagnosis = null,
  modelUrl = null,
  viewId = null,
  title = 'Umlimator Architecture Check',
} = {}) {
  const lines = [`## ${title}`];
  if (viewId) lines.push(`**View:** \`${viewId}\``);
  if (modelUrl) lines.push(`[Inspect Architecture Diagram](${modelUrl})`);

  if (diffResult && Array.isArray(diffResult.summary)) {
    lines.push('', '### Changes');
    if (diffResult.summary.length === 0) {
      lines.push('- No structural model changes.');
    } else {
      lines.push(...diffResult.summary.slice(0, 20).map((s) => `- ${s}`));
    }
  }

  if (diagnosis) {
    const score = diagnosis.score ?? 0;
    const spofs = Array.isArray(diagnosis.spofs) ? diagnosis.spofs.length : 0;
    const cycles = Array.isArray(diagnosis.cycles) ? diagnosis.cycles.length : 0;
    lines.push(
      '',
      '### Diagnosis Summary',
      `- **Score:** ${score}/100`,
      `- **SPOFs:** ${spofs}`,
      `- **Cycles:** ${cycles}`,
    );
  }

  return lines.join('\n');
}

export function buildAzureDevOpsPrThreadPayload({
  organization = '',
  project = '',
  repositoryId,
  pullRequestId,
  body,
  status = 'active',
  filePath = null,
  line = 1,
  baseUrl = 'https://dev.azure.com',
} = {}) {
  if (!repositoryId || pullRequestId == null) {
    throw new TypeError('buildAzureDevOpsPrThreadPayload requires repositoryId and pullRequestId');
  }
  const root = String(baseUrl).replace(/\/+$/, '');
  const prefix = organization && project
    ? `${root}/${encodeURIComponent(organization)}/${encodeURIComponent(project)}`
    : root;
  const endpoint = `${prefix}/_apis/git/repositories/${encodeURIComponent(String(repositoryId))}/pullRequests/${pullRequestId}/threads?api-version=7.1`;

  const payload = {
    comments: [
      {
        parentCommentId: 0,
        content: String(body ?? ''),
        commentType: 1,
      },
    ],
    status,
  };

  if (filePath) {
    payload.threadContext = {
      filePath: filePath.startsWith('/') ? filePath : `/${filePath}`,
      rightFileStart: { line, offset: 1 },
      rightFileEnd: { line, offset: 1 },
    };
  }

  return {
    method: 'POST',
    endpoint,
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  };
}

export function buildAzureDevOpsPrStatusPayload({
  organization = '',
  project = '',
  repositoryId,
  pullRequestId,
  diagnosis = null,
  minScore = 70,
  targetUrl = null,
  baseUrl = 'https://dev.azure.com',
} = {}) {
  if (!repositoryId || pullRequestId == null) {
    throw new TypeError('buildAzureDevOpsPrStatusPayload requires repositoryId and pullRequestId');
  }
  const root = String(baseUrl).replace(/\/+$/, '');
  const prefix = organization && project
    ? `${root}/${encodeURIComponent(organization)}/${encodeURIComponent(project)}`
    : root;
  const endpoint = `${prefix}/_apis/git/repositories/${encodeURIComponent(String(repositoryId))}/pullRequests/${pullRequestId}/statuses?api-version=7.1`;

  const score = diagnosis?.score ?? 100;
  const passed = score >= minScore;

  return {
    method: 'POST',
    endpoint,
    headers: { 'Content-Type': 'application/json' },
    body: {
      state: passed ? 'succeeded' : 'failed',
      description: `Architecture score ${score}/100 (threshold ${minScore})`,
      context: {
        name: 'architecture-diagnosis',
        genre: 'umlimator',
      },
      ...(targetUrl ? { targetUrl } : {}),
    },
  };
}

export function parseAzureDevOpsWebhookEvent(payload = {}) {
  const res = payload.resource || {};
  return {
    provider: 'azure-devops',
    eventType: payload.eventType || 'unknown',
    repositoryId: res.repository?.id ?? null,
    pullRequestId: res.pullRequestId ?? null,
    status: res.status ?? null,
    sourceRefName: res.sourceRefName ?? null,
    targetRefName: res.targetRefName ?? null,
    commitId: res.lastMergeSourceCommit?.commitId ?? null,
    url: res.url ?? null,
  };
}
