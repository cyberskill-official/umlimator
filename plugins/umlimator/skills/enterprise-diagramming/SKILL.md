---
name: enterprise-diagramming
description: Create, validate, diagnose, sync, brand, render, record, and exchange multi-view architecture, enterprise, UML, SysML, C4, BPMN, cloud, security, and data models with umlimator across Claude Code, Codex, Cursor, Copilot, Gemini CLI, Windsurf, and Zed.
---

# Enterprise Diagramming with umlimator

Build schema-validated, interactive multi-view models (maps, or typed diagrams with `schemaVersion: 2` or `3`), run architecture diagnostics, preserve manual pin overrides during live infrastructure/API sync, apply brand tokens, export to standard formats, and record presentation media offline.

## Quick Workflow

The CLI is `python3 <this skill's folder>/scripts/cli.py`, the `scripts/cli.py` next to this file (in Claude Code, `python3 "${CLAUDE_PLUGIN_ROOT}/skills/enterprise-diagramming/scripts/cli.py"`; in another agent, the folder it installed this skill in, such as `.agents/skills/enterprise-diagramming`); below it is `cli`. The model check is `python3 <this skill's folder>/scripts/verify_model.py`, in the same folder; below it is `verify`. Both are found from this skill's own folder, so the skill works copied on its own.

`cli` runs a local umlimator CLI only: `UMLIMATOR_HOME`, then `UMLIMATOR_CLI_CACHE` (where `UMLIMATOR_REF` picks a subfolder of that cache, for example `UMLIMATOR_REF=main` runs `$UMLIMATOR_CLI_CACHE/main/umlimator.py`; nothing is fetched), then `umlimator` on `PATH`, and nothing else. A cache or a `PATH` hit inside the working directory is passed over, and a relative `PATH` entry is never searched. It never runs a `umlimator.py` because of where it lies: not one in the working directory, not one beside or above this skill, not the checkout this skill may be a file of. With none of the three it says so and stops: set `UMLIMATOR_HOME` to a umlimator checkout, for example `export UMLIMATOR_HOME=~/umlimator` (`UMLIMATOR_HOME=.` at a checkout's root). Never run `python3 umlimator.py` from the repository you are working in: that runs whatever file of that name the repository holds. `verify` runs umlimator's own check from the library beside the `umlimator.py` the launcher resolves (a link is followed); when it finds none, as with a program named `umlimator` on `PATH` that is no checkout's file, it says so on stderr and runs only its own checks: set `UMLIMATOR_HOME` then.

1. **Draft or sync a model**: For one typed diagram (UML, SysML, C4, ER, BPMN, flowchart, DFD, mind map, cloud), start from the small model under "A Typed Diagram in One Pass" below. For a multi-view landscape, start from an example in the `examples/` folder next to this file (`ea-landscape.json`, `platform-k8s-threat.json`, `data-lakehouse.json`), or run `sync` from Terraform, Helm/Kustomize, OpenAPI, AsyncAPI, GraphQL, Protobuf, or SQL DDL.
2. **Validate before rendering, and check the rendered HTML**:
   ```bash
   verify model.json --strict
   cli render model.json --out diagram.html
   cli check diagram.html
   ```
   `verify` and `render` print every problem `validate()` finds, `render` on stderr as `render: warning at <path> (<ids>): <message>`, each with a `fix:` line under it that says what to change. Apply each fix and run again until nothing is printed. Exit status: `render` exits 1 and writes no page when the model cannot be drawn at all (a line to an id that does not exist, an element with no `id`); a model it can draw is written and exits 0 even when a diagram type's rule is broken with level `error`, and one line then counts the errors; with `--strict`, any problem exits 1 after the page is written; with or without it, `render` also exits 1 with the page written when the page draws cards on top of each other or its layout check did not complete, and its last line says which. `verify --strict` fails on any problem too, so it is the gate; read `render`'s stderr even when its exit status is 0. `check` then reports overlaps, crossings and cut labels in the drawn page. The defaults need no flags; `--skin`, `--grid` and `--brand` are optional (see "Skins, Grid, and Brand Tokens").
3. **Run architecture diagnostics**:
   ```bash
   cli diagnose model.json --format markdown
   ```
4. **Record presentation media from the rendered page**:
   ```bash
   cli record diagram.html --story walkthrough --format mp4 --out tour.mp4
   cli record diagram.html --format pptx --out deck.pptx
   cli record diagram.html --format og --out og-card.png
   ```

## A Typed Diagram in One Pass

A complete typed model: a UML class diagram of two classes and one association. Save it as `model.json` and run step 2 above.

```json
{
  "schemaVersion": 2,
  "title": "Library loans",
  "nodes": [
    { "id": "member", "type": "uml.Class", "label": "Member", "members": [
      { "id": "member.name", "type": "uml.Property", "label": "name", "props": { "visibility": "public", "valueType": "String" } }
    ] },
    { "id": "loan", "type": "uml.Class", "label": "Loan", "members": [
      { "id": "loan.dueDate", "type": "uml.Property", "label": "dueDate", "props": { "visibility": "public", "valueType": "Date" } }
    ] }
  ],
  "edges": [
    { "id": "takes-out", "type": "uml.Association", "from": "member", "to": "loan", "label": "takes out",
      "props": { "ends": { "from": { "multiplicity": "1" }, "to": { "multiplicity": "0..*" } } } }
  ],
  "views": [
    { "id": "loans", "title": "Library loans", "diagram": "uml.class", "direction": "down", "nodeIds": ["member", "loan"] }
  ]
}
```

Every typed model has this shape, whatever the diagram type:

- `"schemaVersion": 2` at the top. Elements go in `nodes` (each an `id`, a `type` and a `label`), lines in `edges` (each an `id`, a `type`, `from` and `to`, both element ids, never labels), and each picture is one entry of `views` (an `id`, a `title`, its `diagram` and, in `nodeIds`, the ids of the elements it shows). `diagram` is a field of the view, never of the model: each view names its own type. A view's `nodes` is not its list of ids; that is `nodeIds`. A line of a type the diagram reads is drawn in every view that shows both of its ends, unless the view has `edges` of its own or is of a type that needs them (sequence, communication, timing, C4 dynamic).
- A diagram type reads only its own element, member and line types (`uml.Class`, `er.Entity`, `c4.Container`, `bpmn.Task`...). A type it does not read is not drawn as meant. `validate()` warns of a plain slip (a misspelling such as `uml.Clas`, a shortening such as `uml.Assoc`, or a common other name such as `uml.Attribute` for `uml.Property`) and says the type it was meant as, but of a type name that is simply wrong it warns, with no suggestion, only in a view of `aws`, `azure`, `gcp`, `bpmn`, `er`, `dfd`, `mindmap` or `flowchart`. In the other diagram types (`uml.*`, `c4.*`, `sec.*`, `chart.*`...) this check says nothing, and `--strict` does not change that; only a few have a rule of their own that names a wrong type, such as `ea.archimate`. Do not guess a type name: take it from the type's page.
- The type's page lists every element, member and line type with its `props`, and for the core types starts with a small complete model to copy: `https://umlimator.cyberskill.world/types/<page>`, or `docs/types/<page>.md` in an umlimator checkout, where `<page>` is the `diagram` key with its dot as a hyphen (`uml.class` is `uml-class`; the six `c4.*` keys share the page `c4`). In a checkout the small models are also files, `tools/minimal/<page>.json`, and each type's fuller example is `examples/types/<page>.json`. A plugin install carries neither folder, so use the page.
- An operation's `label` is its name alone (`"label": "open"`): its brackets are drawn for it, and its parameters go in `props.parameters`.
- A cloud card (`aws.Service`, `gcp.Product`, `azure.Service`...) names its icon in `props.icon`, an id of the vendor's icon pack. `cli pack ids aws lambda` lists the ids of a fetched pack that hold a word; with no pack fetched no id is checked and each card draws a glyph.
- The messages of a sequence, communication or timing diagram go in the view's own `edges`, in the order they happen; written in the model's `edges` alone they are not drawn, and `validate()` does not say so. A communication view also lists there the ids of its connectors (`uml.Connector`, in the model's `edges`). Write a message's kind in its `props.sort` (`call`, `async`, `reply`, `create` or `delete`; a timing diagram has the first three only).
- Layout is automatic: never write coordinates. A view is laid out left to right unless it says otherwise, which turns a chain of more than four or five elements into a wide strip. Add `"direction": "down"` to the view for class, use case, state machine, communication, C4 and data flow diagrams with a long chain, then look at the picture (`stills diagram.html --out stills/` writes a PNG per view).

## Diagram Families & Packs (187 Registered Diagram Types Across 12 Domains)

`umlimator` splits diagram packs under `lib/packs/` so standalone `file://` HTML pages only inline the chunks used by `views[].diagram` (or all chunks with `--all-packs`).

| Pack | Families & Canonical `views[].diagram` Keys |
| :--- | :--- |
| **Map & Core (`map`, `er`, `flowchart`, `mindmap`, `dfd`)** | `map` (layered architecture maps), `er`, `flowchart`, `mindmap`, `dfd` |
| **`uml`** | `uml.class`, `uml.sequence`, `uml.state-machine`, `uml.activity`, `uml.use-case`, `uml.component`, `uml.deployment`, `uml.object`, `uml.package`, `uml.timing`, `uml.communication`, `uml.composite-structure`, `uml.information-flow`, `uml.interaction-overview`, `uml.profile` |
| **`sysml` & `sysml2`** | `sysml.block-definition`, `sysml.internal-block`, `sysml.parametric`, `sysml.requirement`, `sysml.v2`, `sysml2.general`, `sysml2.interconnection`, `sysml2.action-flow`, `sysml2.state-transition`, `sysml2.sequence`, `sysml2.grid`, `sysml2.browser`, `sys.stock-flow`, `sys.queuing`, `ed.fishbone`, `ed.freeform`, `ed.timeline` |
| **`c4` / `bpmn` / `cloud` / `cloudext`** | `c4` / `c4.landscape`, `c4.context`, `c4.container`, `c4.component`, `c4.deployment`, `c4.dynamic`, `bpmn`, `aws`, `azure`, `gcp`, `cloud.oci`, `cloud.cloudflare`, `cloud.alibaba`, `cloud.cncf`, `cloud.hybrid`, `infra.floorplan` |
| **`ea`** | `ea.archimate`, `ea.capability-map`, `ea.control-stack`, `ea.it-state`, `ea.arch-delta`, `ea.rbac-matrix` |
| **`sec` (`sec` & `rel`)** | `sec.threat-model`, `sec.attack-tree`, `sec.attack-matrix`, `sec.bowtie`, `sec.auth-flow`, `sec.privacy-flow`, `sec.compliance-map`, `rel.fault-tree`, `rel.event-tree`, `infra.k8s`, `infra.network`, `infra.rack` |
| **`data`** | `data.medallion`, `data.dp-integration`, `data.db-schema`, `data.event-modeling`, `data.event-storming`, `data.dimensional`, `data.lineage`, `data.ontology`, `data.chen-er`, `data.vault`, `data.query-plan` |
| **`ai`** | `ai.agent-graph`, `ai.rag-pipeline`, `ai.nn-arch`, `ai.mlops`, `ai.context-budget`, `ai.eval-chart` |
| **`charts` & `charts2`** | `chart.sankey`, `chart.bar`, `chart.line`, `chart.scatter`, `chart.heatmap`, `chart.treemap`, `chart.waterfall`, `chart.unit-grid`, `chart.donut`, `chart.boxplot`, `chart.pareto`, `chart.sunburst`, `chart.chord`, `chart.bullet`, `chart.slope`, `chart.bump`, `chart.dumbbell`, `chart.ridgeline`, `chart.upset`, `chart.calendar`, `chart.candlestick`, `chart.parallel`, `chart.marimekko`, `chart.alluvial`, `chart.forest`, `chart.hexmap` |
| **`ops` & `proc`** | `ops.swimlane`, `ops.service-blueprint`, `ops.gantt`, `ops.schedule-network`, `ops.kanban`, `ops.procedure`, `lean.vsm`, `proc.dmn`, `proc.petri-net`, `proc.sipoc`, `proc.cmmn`, `proc.epc`, `proc.idef0` |
| **`devops` & `dist`** | `devops.blast-radius`, `devops.cicd`, `devops.telemetry`, `devops.traffic-mesh`, `dist.consensus`, `dist.streaming` |
| **`strategy`, `org`, `fin`, & `ux`** | `strat.wardley`, `strat.quadrant`, `strat.radar`, `strat.polar`, `strat.journey`, `strat.story-map`, `strat.causal-loop`, `strat.venn`, `strat.pyramid`, `strat.funnel`, `strat.loop-venn-pyramid`, `strat.canvas`, `strat.driver-tree`, `strat.roadmap`, `strat.vpc`, `strat.matrix-2x2`, `strat.five-forces`, `strat.empathy-map`, `strat.double-diamond`, `strat.feature-matrix`, `org.chart`, `org.nested`, `org.tree`, `ed.concept-map`, `ed.argument-map`, `fin.entity-tree`, `fin.fund-flow`, `ux.wireframe`, `ux.sitemap` |
| **`tech`, `cs`, `hw`, & `sci`** | `tech.dependency`, `tech.git-graph`, `tech.packet`, `tech.wavedrom`, `tech.wireviz`, `cs.automata`, `cs.railroad`, `cs.memory`, `cs.data-struct`, `cs.ast`, `cs.kmap`, `cs.statechart`, `hw.logic-gates`, `hw.schematic`, `ind.pid`, `ind.ladder`, `ind.fluid`, `sci.axonometric`, `sci.exploded`, `sci.sbgn`, `sci.network-graph`, `sci.phylo`, `sci.chem`, `sci.math-plot`, `sci.genogram`, `math.markov` |

## Model Best Practices

Field names below are the ones `lib/umlimator.schema.json` and `lib/umlimator.d.ts` declare; the renderer ignores any other field, so a misspelt or invented one changes nothing in the picture. `validate()` warns of such a field only when its name is near a known one or is a common other name for one; of the rest it says nothing, and `--strict` does not change that. It looks for a misspelt field on nodes, edges, views and boxes only: one at the top level of the model (`rule` for `rules`), on a member or in `props` passes every gate with nothing said. Take every field name from the schema or the type's page. For the names most often written in place of the real one ("name" or "title" for an element's `label`, "target" for a line's `to`, "elements" for `nodes` or `nodeIds`), the warning's `fix` says the field to use.

- Keep every view focused: 5-18 nodes per view; split large landscapes across multiple `views[]` (each lists its `nodeIds`) or use `split_view` in MCP.
- A map (no `schemaVersion`, or `1`): give each node an `id`, a `label` and a `kind`, and each edge an `id`, `from`, `to`, a `label` and, where it helps, a `kind`.
- A typed diagram: set `"schemaVersion": 2` at the top and `"diagram": "<type>"` on the view; without the version, `diagram` is ignored and the view is drawn as a map. Typed nodes and edges carry `type` (for example `uml.Class`, `uml.Association`) and `props`; class members go in `members[]` (each with its own `type`, such as `uml.Property`, and `props`), and an association's multiplicities in `props.ends.from.multiplicity` / `props.ends.to.multiplicity`. Copy the shape from the small model on the type's page (see "A Typed Diagram in One Pass") rather than guessing.
- Add interactive `stories[]` with `steps[]` (`view`, `caption`, `select`, `highlight`, `tour`, `camera`): `record --format pptx` exports each view's `describe()` narrative into PowerPoint speaker notes.
- Preserve manual layout pins in a view's `nodeOverrides` when re-running `sync`.

## Skins, Grid, and Brand Tokens

Six built-in editorial skins work across all CLI and HTML outputs:
- `editorial-light` (default warm paper)
- `editorial-dark` (dark slate canvas)
- `executive-slide` (high-readability boardroom palette)
- `sketchy-handdrawn` (hand-drawn informal aesthetic)
- `terminal-cli` (monospace/terminal surface)
- `blueprint-cad` (architectural drafting blue)

CLI flags on `render`:
- `--skin <name>`
- `--grid <step>` (e.g., `--grid 4` or `--grid 8`)
- `--brand <path/to/brand-profile.json>`

Extract a brand profile offline from W3C DTCG JSON, Style Dictionary JSON, Tailwind config, or CSS custom properties (or online via URL when not offline):
```bash
cli brand init tokens.json --offline --out .umlimator/brand-profile.json
```
Generated profiles automatically enforce WCAG 2.1 AA contrast (`>= 4.5:1` for text/ink, `>= 3.0:1` for accents/UI strokes).

## Diagnostics, Sync, Bidirectional I/O, & Recording

- **Diagnose architecture smells** (cycles, single points of failure, trust-boundary crossings without TLS/auth, orphaned nodes, high fan-out):
  ```bash
  cli diagnose model.json --format json
  cli diagnose model.json --view threat --format markdown
  ```
- **Sync from live sources while preserving manual pins**:
  ```bash
  cli sync ./infra --model model.json --out model.json --source-type auto
  # Supported: auto | terraform | helm | kustomize | openapi | asyncapi | graphql | proto | sql
  ```
- **Export / Import**:
  ```bash
  cli export model.json --format mermaid --out diagram.mmd
  cli export model.json --format drawio --out diagram.drawio
  cli export model.json --format excalidraw --out diagram.excalidraw
  cli export model.json --format plantuml --out diagram.puml
  cli export model.json --format archimate --out model.archimate
  cli export model.json --format xmi --out model.xmi
  cli export model.json --format sql --dialect postgres --out schema.sql
  # SQL dialects: postgres | mysql | sqlserver | oracle | snowflake | bigquery

  cli import diagram.drawio --format drawio --out imported.json
  cli import diagram.excalidraw --format excalidraw --out imported.json
  cli import diagram.puml --format plantuml-uml --out imported.json
  cli import model.archimate --format archimate --out imported.json
  cli import model.xmi --format xmi --out imported.json
  ```
- **Record video, slides, and social cards**:
  ```bash
  cli record diagram.html --story walkthrough --out anim.png                     # default APNG
  cli record diagram.html --story walkthrough --format mp4 --out tour.mp4       # 1080p H.264 (needs ffmpeg; add --fallback-bundle for APNG/ZIP)
  cli record diagram.html --story walkthrough --format webm --out tour.webm     # 1080p VP9
  cli record diagram.html --format pptx --out deck.pptx     # 16:9 OOXML + describe() speaker notes
  cli record diagram.html --format og --out og-card.png     # 1200x630 OG social card
  ```

## MCP Server (Stdio & Streamable HTTP/SSE)

- **Default stdio (27 core tools, strictly backward-compatible)**:
  ```bash
  cli mcp model.json
  ```
- **Stdio with enterprise tools enabled (31 tools: adds `diagnose`, `blast_radius`, `split_view`, `export_diagram`)**:
  ```bash
  cli mcp model.json --enterprise-tools
  ```
- **Streamable HTTP / SSE (localhost-guarded `POST /mcp`, `GET /mcp`, `DELETE /mcp`, `Mcp-Session-Id`)**:
  ```bash
  cli mcp model.json --transport http --host 127.0.0.1 --mcp-port 8765
  ```

## Multi-Agent Setup Snippets

In these snippets, replace `/abs/path/to/umlimator.py` with the absolute path of your local umlimator installation's `umlimator.py`. A bare `umlimator.py` would resolve in whatever folder the client starts in, usually the repository it has open.

- **Claude Code** (`.mcp.json` or `claude mcp add`):
  ```json
  { "mcpServers": { "umlimator": { "command": "python3", "args": ["/abs/path/to/umlimator.py", "mcp", "model.json", "--enterprise-tools"] } } }
  ```
- **Codex CLI** (`~/.codex/config.toml`):
  ```toml
  [mcp_servers.umlimator]
  command = "python3"
  args = ["/abs/path/to/umlimator.py", "mcp", "model.json", "--enterprise-tools"]
  ```
- **Cursor** (`.cursor/mcp.json`) & **Windsurf** (`~/.codeium/windsurf/mcp_config.json`):
  Point `mcpServers.umlimator` at `"python3"` with `["/abs/path/to/umlimator.py", "mcp", "model.json", "--enterprise-tools"]`, or use `"url": "http://127.0.0.1:8765/mcp"` with `--transport http`.
- **GitHub Copilot** (`.vscode/mcp.json`):
  ```json
  { "servers": { "umlimator": { "type": "stdio", "command": "python3", "args": ["/abs/path/to/umlimator.py", "mcp", "model.json", "--enterprise-tools"] } } }
  ```
- **Gemini CLI** (`.gemini/settings.json`):
  ```json
  { "mcpServers": { "umlimator": { "command": "python3", "args": ["/abs/path/to/umlimator.py", "mcp", "model.json", "--enterprise-tools"] } } }
  ```
- **Zed** (`~/.config/zed/settings.json`):
  ```json
  { "context_servers": { "umlimator": { "command": { "path": "python3", "args": ["/abs/path/to/umlimator.py", "mcp", "model.json", "--enterprise-tools"] } } } }
  ```
