function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeCdata(str) {
  return String(str ?? '').replace(/\]\]>/g, ']]]]><![CDATA[>');
}

export function buildConfluenceStorageMacro({
  modelId = '',
  viewId = '',
  skin = 'editorial-light',
  width = '100%',
  height = '480px',
  title = 'Umlimator Architecture Diagram',
  inlineModel = null,
} = {}) {
  const params = [];
  if (title) params.push(`<ac:parameter ac:name="title">${escapeXml(title)}</ac:parameter>`);
  if (modelId) params.push(`<ac:parameter ac:name="modelId">${escapeXml(modelId)}</ac:parameter>`);
  if (viewId) params.push(`<ac:parameter ac:name="viewId">${escapeXml(viewId)}</ac:parameter>`);
  if (skin) params.push(`<ac:parameter ac:name="skin">${escapeXml(skin)}</ac:parameter>`);
  if (width) params.push(`<ac:parameter ac:name="width">${escapeXml(width)}</ac:parameter>`);
  if (height) params.push(`<ac:parameter ac:name="height">${escapeXml(height)}</ac:parameter>`);

  const body = inlineModel
    ? `<ac:plain-text-body><![CDATA[${safeCdata(typeof inlineModel === 'string' ? inlineModel : JSON.stringify(inlineModel, null, 2))}]]></ac:plain-text-body>`
    : '';

  return `<ac:structured-macro ac:name="umlimator-diagram" ac:schema-version="1">${params.join('')}${body}</ac:structured-macro>`;
}

export function getConfluenceForgeManifest({
  appName = 'Umlimator Diagrams',
  key = 'umlimator-diagram',
} = {}) {
  return {
    modules: {
      'confluence:macro': [
        {
          key,
          title: appName,
          description: 'Embed interactive Umlimator architecture diagrams in Confluence pages.',
          config: true,
        },
      ],
      'jira:issuePanel': [
        {
          key: `${key}-jira-panel`,
          title: 'Umlimator Architecture Impact',
        },
      ],
    },
  };
}

export function buildJiraIssuePanelAdf({
  model = null,
  diagnosis = null,
  viewId = null,
  title = 'Umlimator Architecture Impact',
  modelUrl = null,
} = {}) {
  const score = diagnosis?.score ?? null;
  const spofs = Array.isArray(diagnosis?.spofs) ? diagnosis.spofs.length : 0;
  const cycles = Array.isArray(diagnosis?.cycles) ? diagnosis.cycles.length : 0;
  const hotspots = Array.isArray(diagnosis?.hotspots) ? diagnosis.hotspots.length : 0;
  const nodeCount = Array.isArray(model?.nodes) ? model.nodes.length : 0;
  const viewCount = Array.isArray(model?.views) ? model.views.length : 0;
  const resolvedView = viewId || model?.root || model?.views?.[0]?.id || 'default';

  const panelType = score == null ? 'info' : score >= 80 ? 'success' : score >= 60 ? 'warning' : 'error';
  const statusColor = score == null ? 'blue' : score >= 80 ? 'green' : score >= 60 ? 'yellow' : 'red';
  const statusText = score == null ? 'MODEL LINKED' : `SCORE ${score}/100`;

  const cell = (text, header = false) => ({
    type: header ? 'tableHeader' : 'tableCell',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: String(text) }] }],
  });

  const content = [
    {
      type: 'panel',
      attrs: { panelType },
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: `${title} `, marks: [{ type: 'strong' }] },
            { type: 'status', attrs: { text: statusText, color: statusColor } },
          ],
        },
      ],
    },
    {
      type: 'table',
      attrs: { isNumberColumnEnabled: false, layout: 'default' },
      content: [
        { type: 'tableRow', content: [cell('View', true), cell('Nodes', true), cell('Views', true), cell('SPOFs', true), cell('Cycles', true), cell('Hotspots', true)] },
        { type: 'tableRow', content: [cell(resolvedView), cell(nodeCount), cell(viewCount), cell(spofs), cell(cycles), cell(hotspots)] },
      ],
    },
  ];

  if (modelUrl) {
    content.push({
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'Open interactive diagram',
          marks: [{ type: 'link', attrs: { href: modelUrl } }],
        },
      ],
    });
  }

  return {
    version: 1,
    type: 'doc',
    content,
  };
}
