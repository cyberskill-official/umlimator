// Mermaid flowchart with the dagre layout selected explicitly (frontmatter `config.layout: dagre`). dagre was the
// default up to Mermaid 11; in this version the default is ELK (mermaid.mjs). See mermaid.notes.md.
import { meta as base, toSource as src, VERSIONS } from './mermaid.mjs';

export { cmd, ready, extract } from './mermaid.mjs';
export const meta = { ...base, tool: 'mermaid-dagre', config: `${VERSIONS}; flowchart, frontmatter config.layout: dagre (NOT this version's default, which is ELK), default theme, fonts embedded, maxEdges 500 and maxTextSize 50000 left at default` };
export const toSource = (graph) => src(graph, 'dagre');
