import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  formatGitLabMrNote,
  buildGitLabMrNotePayload,
  parseGitLabWebhookEvent,
  formatAzureDevOpsPrComment,
  buildAzureDevOpsPrThreadPayload,
  buildAzureDevOpsPrStatusPayload,
  parseAzureDevOpsWebhookEvent,
  buildConfluenceStorageMacro,
  getConfluenceForgeManifest,
  buildJiraIssuePanelAdf,
  buildNotionDiagramBlocks,
  buildNotionAppendChildrenPayload,
} from '../index.js';

test('GitLab MR adapter formats note, builds API payload, and parses webhook', () => {
  const md = formatGitLabMrNote({
    viewId: 'sys',
    modelUrl: 'https://hub.example.com/m/1',
    diffResult: { summary: ['adds payments-db'], views: ['sys'] },
    diagnosis: { score: 86, spofs: ['api'], cycles: [], hotspots: [] },
  });
  assert.match(md, /Well-Architected Score \| \*\*86 \/ 100\*\*/);
  assert.match(md, /adds payments-db/);

  const req = buildGitLabMrNotePayload({ projectId: 'org/repo', mrIid: 42, body: md });
  assert.equal(req.method, 'POST');
  assert.equal(req.endpoint, 'https://gitlab.com/api/v4/projects/org%2Frepo/merge_requests/42/notes');
  assert.equal(req.body.body, md);

  const hook = parseGitLabWebhookEvent(
    { 'X-Gitlab-Event': 'Merge Request Hook' },
    { project: { id: 99 }, object_attributes: { iid: 42, action: 'open', source_branch: 'feat/x', target_branch: 'main' } },
  );
  assert.equal(hook.provider, 'gitlab');
  assert.equal(hook.mrIid, 42);
});

test('Azure DevOps PR adapter builds thread, status gate, and parses webhook', () => {
  const comment = formatAzureDevOpsPrComment({
    viewId: 'core',
    diffResult: { summary: ['updates auth'] },
    diagnosis: { score: 62, spofs: ['idp'], cycles: ['a->b->a'] },
  });
  assert.match(comment, /\*\*Score:\*\* 62\/100/);

  const thread = buildAzureDevOpsPrThreadPayload({
    organization: 'myorg',
    project: 'platform',
    repositoryId: 'repo-1',
    pullRequestId: 7,
    body: comment,
    filePath: 'arch/model.umlimator.json',
    line: 12,
  });
  assert.equal(thread.body.threadContext.filePath, '/arch/model.umlimator.json');
  assert.equal(thread.body.comments[0].content, comment);

  const status = buildAzureDevOpsPrStatusPayload({
    organization: 'myorg',
    project: 'platform',
    repositoryId: 'repo-1',
    pullRequestId: 7,
    diagnosis: { score: 62 },
    minScore: 70,
  });
  assert.equal(status.body.state, 'failed');
  assert.equal(status.body.context.genre, 'umlimator');

  const hook = parseAzureDevOpsWebhookEvent({
    eventType: 'git.pullrequest.updated',
    resource: { repository: { id: 'repo-1' }, pullRequestId: 7, status: 'active' },
  });
  assert.equal(hook.provider, 'azure-devops');
  assert.equal(hook.pullRequestId, 7);
});

test('Confluence storage macro and Jira ADF panel produce valid descriptors', () => {
  const xml = buildConfluenceStorageMacro({
    modelId: 'm1',
    viewId: 'v1',
    title: 'Payments & Orders',
    inlineModel: { nodes: [{ id: 'a', label: ']]>test' }], views: [{ id: 'v1', nodeIds: ['a'] }] },
  });
  assert.match(xml, /<ac:structured-macro ac:name="umlimator-diagram"/);
  assert.match(xml, /Payments &amp; Orders/);
  assert.match(xml, /<!\[CDATA\[/);

  const manifest = getConfluenceForgeManifest();
  assert.ok(Array.isArray(manifest.modules['confluence:macro']));
  assert.ok(Array.isArray(manifest.modules['jira:issuePanel']));

  const adf = buildJiraIssuePanelAdf({
    model: { root: 'v1', nodes: [{ id: 'a' }], views: [{ id: 'v1' }] },
    diagnosis: { score: 91, spofs: [], cycles: [], hotspots: [] },
    modelUrl: 'https://hub.example.com/m/1',
  });
  assert.equal(adf.version, 1);
  assert.equal(adf.type, 'doc');
  assert.equal(adf.content[0].attrs.panelType, 'success');
  assert.equal(adf.content[1].type, 'table');
});

test('Notion adapter generates callout, embed, and chunked code blocks', () => {
  const bigNodes = Array.from({ length: 120 }, (_, i) => ({ id: `node_${i}`, label: `Service ${i}` }));
  const blocks = buildNotionDiagramBlocks({
    model: { root: 'v1', nodes: bigNodes, edges: [], views: [{ id: 'v1', nodeIds: bigNodes.map((n) => n.id) }] },
    embedUrl: 'https://hub.example.com/embed/1',
    diagnosis: { score: 88 },
  });
  assert.equal(blocks[0].type, 'heading_2');
  assert.equal(blocks[1].type, 'callout');
  assert.equal(blocks[2].type, 'embed');
  const codeBlocks = blocks.filter((b) => b.type === 'code');
  assert.ok(codeBlocks.length > 1);
  for (const cb of codeBlocks) {
    assert.ok(cb.code.rich_text[0].text.content.length <= 2000);
  }

  const req = buildNotionAppendChildrenPayload({ blockId: 'page-123', blocks });
  assert.equal(req.method, 'PATCH');
  assert.equal(req.body.children.length, blocks.length);
});
