function chunkText(str, maxLen = 2000) {
  const chunks = [];
  for (let i = 0; i < str.length; i += maxLen) {
    chunks.push(str.slice(i, i + maxLen));
  }
  return chunks.length ? chunks : [''];
}

export function buildNotionDiagramBlocks({
  model = null,
  viewId = null,
  title = 'Umlimator Architecture Diagram',
  embedUrl = null,
  diagnosis = null,
  maxCodeLength = 2000,
} = {}) {
  const resolvedView = viewId || model?.root || model?.views?.[0]?.id || 'default';
  const nodeCount = Array.isArray(model?.nodes) ? model.nodes.length : 0;
  const edgeCount = Array.isArray(model?.edges) ? model.edges.length : 0;
  const scoreText = diagnosis?.score != null ? ` · Score: ${diagnosis.score}/100` : '';

  const blocks = [
    {
      object: 'block',
      type: 'heading_2',
      heading_2: {
        rich_text: [{ type: 'text', text: { content: String(title) } }],
      },
    },
    {
      object: 'block',
      type: 'callout',
      callout: {
        icon: { type: 'emoji', emoji: '🧭' },
        color: 'blue_background',
        rich_text: [
          {
            type: 'text',
            text: {
              content: `View: ${resolvedView} · ${nodeCount} nodes · ${edgeCount} edges${scoreText}`,
            },
          },
        ],
      },
    },
  ];

  if (embedUrl) {
    blocks.push({
      object: 'block',
      type: 'embed',
      embed: { url: String(embedUrl) },
    });
  }

  if (model) {
    const json = typeof model === 'string' ? model : JSON.stringify(model, null, 2);
    for (const part of chunkText(json, maxCodeLength)) {
      blocks.push({
        object: 'block',
        type: 'code',
        code: {
          language: 'json',
          rich_text: [{ type: 'text', text: { content: part } }],
        },
      });
    }
  }

  return blocks;
}

export function buildNotionAppendChildrenPayload({ blockId, blocks = [] } = {}) {
  if (!blockId) throw new TypeError('buildNotionAppendChildrenPayload requires blockId');
  return {
    method: 'PATCH',
    endpoint: `https://api.notion.com/v1/blocks/${encodeURIComponent(String(blockId))}/children`,
    headers: {
      'Content-Type': 'application/json',
      'Notion-Version': '2022-06-28',
    },
    body: {
      children: blocks,
    },
  };
}
