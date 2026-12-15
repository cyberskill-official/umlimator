// Mermaid flowchart with the ELK layout selected explicitly (frontmatter `config.layout: elk`). ELK is bundled in
// this Mermaid version and is already its default, so this renders the same as mermaid.mjs. See mermaid.notes.md.
import { meta as base, toSource as src, VERSIONS } from './mermaid.mjs';

export { cmd, ready, extract } from './mermaid.mjs';
export const meta = { ...base, tool: 'mermaid-elk', config: `${VERSIONS}; flowchart, frontmatter config.layout: elk (same as this version's default), default theme, fonts embedded, maxEdges 500 and maxTextSize 50000 left at default` };
export const toSource = (graph) => src(graph, 'elk');
