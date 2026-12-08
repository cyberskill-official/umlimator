export function formatGitLabMrNote({
  diffResult = null,
  diagnosis = null,
  modelUrl = null,
  viewId = null,
  title = 'Umlimator Architecture Review',
} = {}) {
  const lines = [`### ${title}`];
  if (viewId) lines.push(`- **View**: \`${viewId}\``);
  if (modelUrl) lines.push(`- **Interactive Diagram**: [Open in Umlimator](${modelUrl})`);

  if (diffResult) {
    const summary = Array.isArray(diffResult.summary) ? diffResult.summary : [];
    const views = Array.isArray(diffResult.views) ? diffResult.views : [];
    lines.push('', '#### Model Diff Summary');
    if (views.length) lines.push(`Affected views: ${views.map((v) => `\`${v}\``).join(', ')}`);
    if (summary.length) {
      lines.push(...summary.slice(0, 20).map((s) => `- ${s}`));
      if (summary.length > 20) lines.push(`- …and ${summary.length - 20} more change(s)`);
    } else {
      lines.push('- No structural model changes detected.');
    }
  }

  if (diagnosis) {
    const score = diagnosis.score ?? 'N/A';
    const spofs = Array.isArray(diagnosis.spofs) ? diagnosis.spofs : [];
    const cycles = Array.isArray(diagnosis.cycles) ? diagnosis.cycles : [];
    const hotspots = Array.isArray(diagnosis.hotspots) ? diagnosis.hotspots : [];
    lines.push(
      '',
      '#### Architecture Diagnosis',
      `| Metric | Value |`,
      `| --- | --- |`,
      `| Well-Architected Score | **${score} / 100** |`,
      `| Single Points of Failure (SPOFs) | ${spofs.length} |`,
      `| Circular Dependencies | ${cycles.length} |`,
      `| Fan-in / Fan-out Hotspots | ${hotspots.length} |`,
    );
    if (diagnosis.markdown) {
      lines.push('', diagnosis.markdown);
    }
  }

  return lines.join('\n');
}

export function buildGitLabMrNotePayload({
  projectId,
  mrIid,
  body,
  position = null,
  baseUrl = 'https://gitlab.com/api/v4',
} = {}) {
  if (projectId == null || mrIid == null) {
    throw new TypeError('buildGitLabMrNotePayload requires projectId and mrIid');
  }
  const encodedProject = encodeURIComponent(String(projectId));
  const root = String(baseUrl).replace(/\/+$/, '');
  const isDiscussion = Boolean(position && typeof position === 'object');
  const endpoint = `${root}/projects/${encodedProject}/merge_requests/${mrIid}/${isDiscussion ? 'discussions' : 'notes'}`;

  return {
    method: 'POST',
    endpoint,
    headers: { 'Content-Type': 'application/json' },
    body: isDiscussion ? { body: String(body ?? ''), position } : { body: String(body ?? '') },
  };
}

export function parseGitLabWebhookEvent(headers = {}, payload = {}) {
  const normHeaders = Object.fromEntries(
    Object.entries(headers || {}).map(([k, v]) => [String(k).toLowerCase(), v]),
  );
  const eventType = normHeaders['x-gitlab-event'] || payload.event_type || payload.object_kind || 'unknown';
  const attrs = payload.object_attributes || {};
  return {
    provider: 'gitlab',
    eventType,
    projectId: payload.project?.id ?? attrs.target_project_id ?? null,
    mrIid: attrs.iid ?? null,
    action: attrs.action ?? null,
    state: attrs.state ?? null,
    sourceBranch: attrs.source_branch ?? null,
    targetBranch: attrs.target_branch ?? null,
    sha: attrs.last_commit?.id ?? null,
    url: attrs.url ?? null,
  };
}
