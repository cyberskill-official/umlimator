# Install

umlimator is a zero-dependency npm package (core + modular diagram packs + the `<umlimator-map>` Web Component), a browser ES module on a CDN, a CLI in the repository, a GitHub Action, an MCP server, and a Claude Code plugin. Pick the surface you need.

::: code-group

```bash [npm]
npm install @cyberskill/umlimator
```

```html [Web Component]
<!-- plain HTML after npm install; in a bundled app, import '@cyberskill/umlimator/element' and its theme.css instead -->
<link rel="stylesheet" href="node_modules/@cyberskill/umlimator/lib/umlimator-theme.css">
<script type="module" src="node_modules/@cyberskill/umlimator/lib/umlimator-element.js"></script>
<umlimator-map src="model.json" height="520" minimap></umlimator-map>
```

```html [CDN]
<script type="module">
  // Core (maps & navigation) or use lib/umlimator-all.js for all 187 registered diagram types
  import { render } from 'https://cdn.jsdelivr.net/npm/@cyberskill/umlimator@@@VERSION@@/lib/umlimator-all.js';
</script>
```

```bash [CLI]
# Python 3.9+; Chrome or Chromium for pictures, PDFs, checks and video recording
git clone --depth 1 --branch v@@VERSION@@ https://github.com/cyberskill-official/umlimator.git
python3 umlimator/umlimator.py render model.json --out page.html
```

```yaml [GitHub Action]
# .github/workflows/maps.yml: what each pull request changes in your maps, posted on it
on: pull_request
permissions: { contents: read, pull-requests: write }
jobs:
  maps:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: cyberskill-official/umlimator@v2026
```

```bash [Claude Plugin]
# Terminal CLI (auto-adds marketplace): adds map-repo + enterprise-diagramming (187 types) skills
claude plugin install umlimator --marketplace cyberskill-official/umlimator
```

```bash [MCP]
# an MCP server over stdio, for an AI assistant such as Claude Code
claude mcp add umlimator -- python3 /path/to/umlimator.py mcp /path/to/model.json
```

:::

## npm & modular packages

```bash
npm install @cyberskill/umlimator
```

The package exports `@cyberskill/umlimator/core` (model tools only: it has no `render()`, and `loadSubsystem()` loads the layout, map and canvas chunks on demand), `@cyberskill/umlimator/all` (all 187 registered diagram types + readers/writers), `@cyberskill/umlimator/element` (`<umlimator-map>`), `@cyberskill/umlimator/theme.css`, and domain subpath exports such as `@cyberskill/umlimator/ai`, `@cyberskill/umlimator/uml`, `@cyberskill/umlimator/sec`, `@cyberskill/umlimator/devops`, `@cyberskill/umlimator/charts`, and `@cyberskill/umlimator/sysml2`.

What each entry costs, measured from `lib/` by `node tools/size.mjs` (gzip at level 9, each file compressed on its own, 1 kB being 1000 bytes; a host ships the entry plus the chunks it imports):

| Import | What it gives you | gzip |
|---|---|---|
| `@cyberskill/umlimator/core` | Model tools (`migrate`, `apply`, `history`, `layoutAsync`, `loadDiagramPack`, `loadSubsystem`); no `render()` | 72 kB |
| `@cyberskill/umlimator/canvas` | `render()` for maps, with the core, layout, map and analysis chunks it imports | 344 kB in all |
| `@cyberskill/umlimator` | The map API in one file: `render()`, `layout()`, `validate()` and the rest | 517 kB |
| `@cyberskill/umlimator/all` | Every diagram type, plus the readers and writers | 1.85 MB |
| `@cyberskill/umlimator/element` | `<umlimator-map>` (3 kB) plus `@cyberskill/umlimator`; a schema version 2 model also loads `/all` | 520 kB or more |
| `@cyberskill/umlimator/theme.css` | The default `--um-*` colours and fonts | 7 kB |

For React, Vue, or Svelte apps, use the built-in `<umlimator-map>` Web Component directly or copy a 15-line `render()` snippet from [Embedding](../use/embedding.md#in-react-vue-and-svelte) ; there is no separate wrapper package.

Or install directly from GitHub at a tag or commit: `"@cyberskill/umlimator": "github:cyberskill-official/umlimator#v@@VERSION@@"`. npm 12 refuses git dependencies unless the project opts in, so that also needs `allow-git=root` in the `.npmrc` next to `package.json`.

## Without a bundler

Load the module from a CDN, pinned to a version (`umlimator.js` for maps alone, or `umlimator-all.js` for all 187 registered diagram types):

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@cyberskill/umlimator@@@VERSION@@/lib/umlimator-theme.css">
<script type="module">
  import { render } from 'https://cdn.jsdelivr.net/npm/@cyberskill/umlimator@@@VERSION@@/lib/umlimator-all.js';
</script>
```

## The command line

The CLI is `umlimator.py` in the repository. It needs Python 3.9+ (standard library only), Google Chrome or Chromium for pictures and checks, Node 18+ for `diff`, `drift`, `trace`, `mcp` and `export`, and for `import` of a Mermaid class, sequence, state, ER, requirement or mindmap diagram (or a flowchart with `--typed`), a Structurizr JSON workspace, DBML or BPMN XML, and git for `diff --base` and `timelapse` ([Command line](../use/cli.md); [Import and export](../use/import-export.md) has each format's needs):

```bash
git clone --depth 1 --branch v@@VERSION@@ https://github.com/cyberskill-official/umlimator.git
python3 umlimator/umlimator.py render model.json --out page.html
```

The GitHub Action is set up on [GitHub Action and diff](../use/github-action.md), and the MCP server on [MCP server](../use/mcp.md). Next, draw [a first diagram](./first-diagram.md).
