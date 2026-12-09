---
name: enterprise-diagramming
description: Create, validate, diagnose, sync, brand, render, record, and exchange multi-view architecture, enterprise, UML, SysML, C4, BPMN, cloud, security, and data models with umlimator across Claude Code, Codex, Cursor, Copilot, Gemini CLI, Windsurf, and Zed.
---

# Enterprise Diagramming with umlimator

Build schema-validated, interactive multi-view models (`schemaVersion: 3` or `2`), run architecture diagnostics, preserve manual pin overrides during live infrastructure/API sync, apply brand tokens, export to standard formats, and record presentation media offline.

## Quick Workflow

1. **Draft or sync a model**: Start from an example in `examples/` (`ea-landscape.json`, `platform-k8s-threat.json`, `data-lakehouse.json`) or run `sync` from Terraform, Helm/Kustomize, OpenAPI, AsyncAPI, GraphQL, Protobuf, or SQL DDL.
2. **Validate before rendering, and check the rendered HTML**:
   ```bash
   python3 plugins/umlimator/skills/enterprise-diagramming/scripts/verify_model.py model.json --strict
   python3 umlimator.py render model.json --skin blueprint-cad --grid 4 --brand .umlimator/brand-profile.json --out diagram.html
   python3 umlimator.py check diagram.html
   ```
3. **Run architecture diagnostics**:
   ```bash
   python3 umlimator.py diagnose model.json --format markdown
   ```
4. **Record presentation media from the rendered page**:
   ```bash
   python3 umlimator.py record diagram.html --story walkthrough --format mp4 --out tour.mp4
   python3 umlimator.py record diagram.html --format pptx --out deck.pptx
   python3 umlimator.py record diagram.html --format og --out og-card.png
   ```

## Diagram Families & Packs (85+ Types)

`umlimator` splits diagram packs under `lib/packs/` so standalone `file://` HTML pages only inline the chunks used by `views[].diagram` (or all chunks with `--all-packs`).

| Pack | Families & Canonical `views[].diagram` Keys |
| :--- | :--- |
| **Map & Legacy (`map`, `core`)** | `map` (layered architecture maps), `er`, `flowchart`, `mindmap`, `dfd` |
| **`uml`** | `uml.class`, `uml.sequence`, `uml.state-machine`, `uml.activity`, `uml.use-case`, `uml.component`, `uml.deployment`, `uml.object`, `uml.package`, `uml.timing`, `uml.communication`, `uml.composite-structure`, `uml.information-flow`, `uml.interaction-overview`, `uml.profile` |
| **`sysml` & `sysml2`** | `sysml.block-definition`, `sysml.internal-block`, `sysml.parametric`, `sysml.requirement`, `sysml.v2`, `ed.fishbone`, `ed.freeform`, `ed.timeline` |
| **`c4` / `bpmn` / `cloud`** | `c4.context`, `c4.container`, `c4.component`, `c4.deployment`, `c4.dynamic`, `c4.landscape`, `bpmn`, `aws`, `azure`, `gcp` |
| **`ea`** | `ea.archimate`, `ea.capability-map`, `ea.control-stack`, `ea.it-state`, `ea.arch-delta`, `ea.rbac-matrix` |
| **`sec` (`infra` & `sec`)** | `sec.threat-model`, `infra.k8s`, `infra.network`, `infra.rack` |
| **`data`** | `data.db-schema`, `data.dp-integration`, `data.event-modeling`, `data.event-storming`, `data.medallion` |
| **`charts` / `ops` / `strategy`** | `chart.bar`, `chart.heatmap`, `chart.line`, `chart.sankey`, `chart.scatter`, `chart.treemap`, `chart.unit-grid`, `chart.waterfall`, `ops.gantt`, `ops.kanban`, `ops.procedure`, `ops.schedule-network`, `ops.service-blueprint`, `ops.swimlane`, `strat.journey`, `strat.loop-venn-pyramid`, `strat.polar`, `strat.quadrant`, `strat.radar`, `strat.story-map`, `strat.wardley` |
| **`org` / `tech` / `sci`** | `org.chart`, `org.nested`, `org.tree`, `tech.dependency`, `tech.git-graph`, `tech.packet`, `tech.wavedrom`, `tech.wireviz`, `sci.axonometric`, `sci.exploded`, `sci.sbgn` |

## Model Best Practices (`schemaVersion: 3`)

- Keep every view focused: 5–18 nodes per view; split large landscapes across multiple `views[]` or use `split_view` in MCP.
- Always declare explicit `domain` (nodes) and `flows` / `edges` with meaningful `protocol`, `direction`, or `kind`.
- Use `nodes[].stereotype`, `nodes[].ports[]`, `nodes[].attributes[]`, and `nodes[].methods[]` where appropriate; declare `edges[].cardinality` (`1`, `0..1`, `1..*`, `0..*`, `*`) on ER and class edges.
- Add interactive `stories[]` with `steps[]` (`view`, `focus`, `caption`) — `record --format pptx` exports each view's `describe()` narrative into PowerPoint speaker notes.
- Preserve manual layout pins in `nodeOverrides` when re-running `sync`.

## Skins, Grid, and Brand Tokens

Six built-in editorial skins work across all CLI and HTML outputs:
- `editorial-light` (default warm paper)
- `editorial-dark` (dark slate canvas)
- `executive-slide` (high-readability boardroom palette)
- `sketchy-handdrawn` (hand-drawn informal aesthetic)
- `terminal-cli` (monospace/terminal surface)
- `blueprint-cad` (architectural drafting blue)

CLI flags on `render` / `export` / `view`:
- `--skin <name>`
- `--grid <step>` (e.g., `--grid 4` or `--grid 8`)
- `--brand <path/to/brand-profile.json>`

Extract a brand profile offline from W3C DTCG JSON, Style Dictionary JSON, Tailwind config, or CSS custom properties (or online via URL when not offline):
```bash
python3 umlimator.py brand init tokens.json --offline --out .umlimator/brand-profile.json
```
Generated profiles automatically enforce WCAG 2.1 AA contrast (`>= 4.5:1` for text/ink, `>= 3.0:1` for accents/UI strokes).

## Diagnostics, Sync, Bidirectional I/O, & Recording

- **Diagnose architecture smells** (cycles, single points of failure, trust-boundary crossings without TLS/auth, orphaned nodes, high fan-out):
  ```bash
  python3 umlimator.py diagnose model.json --format json
  python3 umlimator.py diagnose model.json --view threat --format markdown
  ```
- **Sync from live sources while preserving manual pins**:
  ```bash
  python3 umlimator.py sync ./infra --model model.json --out model.json --source-type auto
  # Supported: auto | terraform | helm | kustomize | openapi | asyncapi | graphql | proto | sql
  ```
- **Export / Import**:
  ```bash
  python3 umlimator.py export model.json --format mermaid --out diagram.mmd
  python3 umlimator.py export model.json --format drawio --out diagram.drawio
  python3 umlimator.py export model.json --format excalidraw --out diagram.excalidraw
  python3 umlimator.py export model.json --format plantuml --out diagram.puml
  python3 umlimator.py export model.json --format archimate --out model.archimate
  python3 umlimator.py export model.json --format xmi --out model.xmi
  python3 umlimator.py export model.json --format sql --dialect postgres --out schema.sql
  # SQL dialects: postgres | mysql | sqlserver | oracle | snowflake | bigquery

  python3 umlimator.py import diagram.drawio --format drawio --out imported.json
  python3 umlimator.py import diagram.excalidraw --format excalidraw --out imported.json
  python3 umlimator.py import diagram.puml --format plantuml-uml --out imported.json
  python3 umlimator.py import model.archimate --format archimate --out imported.json
  python3 umlimator.py import model.xmi --format xmi --out imported.json
  ```
- **Record video, slides, and social cards**:
  ```bash
  python3 umlimator.py record diagram.html --story walkthrough --out anim.png                     # default APNG
  python3 umlimator.py record diagram.html --story walkthrough --format mp4 --out tour.mp4       # 1080p H.264 (APNG/ZIP fallback if no ffmpeg)
  python3 umlimator.py record diagram.html --story walkthrough --format webm --out tour.webm     # 1080p VP9
  python3 umlimator.py record diagram.html --format pptx --out deck.pptx     # 16:9 OOXML + describe() speaker notes
  python3 umlimator.py record diagram.html --format og --out og-card.png     # 1200x630 OG social card
  ```

## MCP Server (Stdio & Streamable HTTP/SSE)

- **Default stdio (26 core tools, strictly backward-compatible)**:
  ```bash
  python3 umlimator.py mcp model.json
  ```
- **Stdio with enterprise tools enabled (30 tools: adds `diagnose`, `blast_radius`, `split_view`, `export_diagram`)**:
  ```bash
  python3 umlimator.py mcp model.json --enterprise-tools
  ```
- **Streamable HTTP / SSE (localhost-guarded `POST /mcp`, `GET /mcp`, `DELETE /mcp`, `Mcp-Session-Id`)**:
  ```bash
  python3 umlimator.py mcp model.json --transport http --host 127.0.0.1 --mcp-port 8765
  ```

## Multi-Agent Setup Snippets

- **Claude Code** (`.mcp.json` or `claude mcp add`):
  ```json
  { "mcpServers": { "umlimator": { "command": "python3", "args": ["umlimator.py", "mcp", "model.json", "--enterprise-tools"] } } }
  ```
- **Codex CLI** (`~/.codex/config.toml`):
  ```toml
  [mcp_servers.umlimator]
  command = "python3"
  args = ["umlimator.py", "mcp", "model.json", "--enterprise-tools"]
  ```
- **Cursor** (`.cursor/mcp.json`) & **Windsurf** (`~/.codeium/windsurf/mcp_config.json`):
  Point `mcpServers.umlimator` at `"python3"` with `["umlimator.py", "mcp", "model.json", "--enterprise-tools"]`, or use `"url": "http://127.0.0.1:8765/mcp"` with `--transport http`.
- **GitHub Copilot** (`.vscode/mcp.json`):
  ```json
  { "servers": { "umlimator": { "type": "stdio", "command": "python3", "args": ["umlimator.py", "mcp", "model.json", "--enterprise-tools"] } } }
  ```
- **Gemini CLI** (`.gemini/settings.json`):
  ```json
  { "mcpServers": { "umlimator": { "command": "python3", "args": ["umlimator.py", "mcp", "model.json", "--enterprise-tools"] } } }
  ```
- **Zed** (`~/.config/zed/settings.json`):
  ```json
  { "context_servers": { "umlimator": { "command": { "path": "python3", "args": ["umlimator.py", "mcp", "model.json", "--enterprise-tools"] } } } }
  ```
