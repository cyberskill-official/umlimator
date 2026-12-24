<div align="center">

# umlimator

**Universal animated diagramming across 187 registered diagram types and 12 unified domains, driven from one deterministic JSON model.**

[![CI](https://github.com/cyberskill-official/umlimator/actions/workflows/ci.yml/badge.svg)](https://github.com/cyberskill-official/umlimator/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/%40cyberskill%2Fumlimator)](https://www.npmjs.com/package/@cyberskill/umlimator)
[![npm downloads](https://img.shields.io/npm/dm/%40cyberskill%2Fumlimator)](https://www.npmjs.com/package/@cyberskill/umlimator)
[![Docs](https://img.shields.io/badge/docs-umlimator.cyberskill.world-0969da)](https://umlimator.cyberskill.world/)
[![Diagram Types](https://img.shields.io/badge/diagram%20types-187%20across%2012%20domains-1f883d)](https://umlimator.cyberskill.world/types/)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](https://github.com/cyberskill-official/umlimator/blob/main/LICENSE)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/cyberskill)

[Documentation](https://umlimator.cyberskill.world/) | [187 Diagram Types](https://umlimator.cyberskill.world/types/) | [Motion Engine](https://umlimator.cyberskill.world/maps/motion-and-animation.html) | [Live Playground](https://umlimator.cyberskill.world/examples/playground.html) | [Atlases](https://umlimator.cyberskill.world/atlas/) | [Changelog](https://umlimator.cyberskill.world/changelog.html)

</div>

One zero-dependency JSON model drives an interactive ES module (`render()`, `<umlimator-map>`), a CLI with deterministic SVG/PNG/PDF & 30 fps APNG/MP4/WebM/PPTX export, a pull-request diff GitHub Action, and an MCP server + Claude plugin for AI engineering assistants.

[![Umlimator layered architecture atlas](https://raw.githubusercontent.com/cyberskill-official/umlimator/main/examples/stills/umlimator-atlas-overview.png)](https://umlimator.cyberskill.world/examples/umlimator-atlas.html)

---

## Animated Showcases

Every diagram type ships with domain-tuned **semantic motion**, **interactive runtime controls**, and **6 editorial skins**. Recorded directly from single models with `umlimator.py record --smooth`:

| AI Multi-Agent Orchestration (`ai.agent-graph`) | Incident Blast Radius (`devops.blast-radius`) |
|---|---|
| [![AI Agent Graph animated tour](https://raw.githubusercontent.com/cyberskill-official/umlimator/main/examples/stills/showcase/ai-agent-graph.png)](https://umlimator.cyberskill.world/types/ai-agent-graph.html) | [![DevOps Blast Radius animated tour](https://raw.githubusercontent.com/cyberskill-official/umlimator/main/examples/stills/showcase/devops-blast-radius.png)](https://umlimator.cyberskill.world/types/devops-blast-radius.html) |
| Exploded Subsystem Assembly (`sci.exploded`) | Proportional Sankey Flow (`chart.sankey`) |
| [![Exploded Assembly animated scrub](https://raw.githubusercontent.com/cyberskill-official/umlimator/main/examples/stills/showcase/sci-exploded.png)](https://umlimator.cyberskill.world/types/sci-exploded.html) | [![Sankey Flow animated tour](https://raw.githubusercontent.com/cyberskill-official/umlimator/main/examples/stills/showcase/chart-sankey.png)](https://umlimator.cyberskill.world/types/chart-sankey.html) |

---

## Why Umlimator

- **187 registered diagram types across 12 unified domains**: UML's 14 and its information flow diagram, ER, flowchart, data flow, C4's six views, SysML v1.7's four & SysML v2, mindmaps, AWS, Google Cloud, Azure, Oracle Cloud, Cloudflare, Alibaba Cloud and CNCF architectures, BPMN 2.0.2, plus 153 modular enterprise, AI/LLM, FinTech, DevOps/SRE, security/reliability, data/eventing, lean/process, 29 BI charts, strategy/UX, org, CS/protocol/hardware/industrial, and scientific/3D technical diagram types (`181` interactive [type pages](https://umlimator.cyberskill.world/types/) + the `strat.loop-venn-pyramid` alias). How much of each standard notation is drawn varies by type: every type page ends with a conformance note that lists what is drawn and what is left out.
- **8 Semantic Motion Archetypes & 13 Runtime Controls**: Every diagram animates according to what it represents: `packet-flow`, `sequence-cascade`, `state-transition`, `timeline-sweep`, `loop-circulation`, `data-morph`, `hierarchy-unfold`, and `topology-pulse`, paired with interactive `.um-motion-ctl` controls (`trace`, `fault`, `compare`, `explode`, `playhead`, `simulate`, `replay`, `attack-sim`, `arch-delta`, `wardley-evolve`, `critical-path`, `continuity`, `crosshair`) and full `prefers-reduced-motion` compliance ([Motion & Animation guide](https://umlimator.cyberskill.world/maps/motion-and-animation.html)).
- **6 Editorial Skins, Stories, Lenses & Live Telemetry**: Switch between `editorial-light`, `editorial-dark`, `executive-slide`, `sketchy-handdrawn`, `terminal-cli`, and `blueprint-cad`. Walk readers through multi-chapter `stories`, filter overlays by `lenses`, replay OpenTelemetry traces (`replay()`), and export 30 fps APNG, MP4, WebM, `16:9` PPTX, OG cards, and print-ready vector PDFs.
- **Deterministic Auto-Layout, Diagnosis & PR Diffs**: Same model always produces identical coordinates and SVG hashes. `diagnose()` detects SPOFs, dependency cycles (SCCs), and blast radius; `check()` enforces architecture rules in CI; `diff()` posts readable visual change summaries directly on pull requests.
- **Zero-Dependency ES Modules + Modular Packs**: no runtime dependencies. Import only what you draw: `@cyberskill/umlimator` draws maps, `@cyberskill/umlimator/all` draws every diagram type, and `@cyberskill/umlimator/core` plus subpath packs (`ai`, `ea`, `sec`, `devops`, `charts`, `charts2`, `uml`, `sysml2`, etc.) load on demand (sizes per entry are in [Bundle sizes](#bundle-sizes)). Any framework can use the `<umlimator-map>` custom element; there are no separate React, Vue or Svelte packages. A Canvas level-of-detail renderer (WebGL on request) draws a 5,000-node view in about half a second and pans it at 60 fps.

---

## 12 Unified Domains (187 Registered Diagram Types)

| Domain | Types | Highlights | Primary Motion Archetypes | Explore |
|---|---|---|---|---|
| Software & Enterprise Architecture | 12 | Layered C4 maps, ArchiMate 3.2, Capability Map, IT State, Arch Delta, AI Agent Graph, RAG Pipeline, NN Arch, MLOps, Context Budget, FinTech Entity Tree & Fund Flow | `packet-flow`, `timeline-sweep`, `data-morph` | [Browse](https://umlimator.cyberskill.world/types/#software-enterprise-architecture) |
| UML (Unified Modeling Language) | 15 | The 14 UML 2.5.1 diagram kinds plus the information flow diagram, incl. Sequence, State Machine, Activity, Information Flow | `topology-pulse`, `sequence-cascade`, `state-transition` | [Browse](https://umlimator.cyberskill.world/types/#uml) |
| Systems Engineering (SysML) | 14 | SysML v1.7 (`req`, `bdd`, `ibd`, `par`), 8 SysML v2 KerML views, System Dynamics Stock-Flow & M/M/c Queuing | `hierarchy-unfold`, `loop-circulation`, `packet-flow` | [Browse](https://umlimator.cyberskill.world/types/#sysml) |
| Cloud, Infrastructure & Network | 18 | AWS, GCP, Azure, Oracle OCI, Cloudflare Edge, Alibaba, CNCF, Hybrid, K8s, VPC, Rack, Floorplan, DevOps CI/CD, Traffic Mesh, Telemetry, Blast Radius, Raft Consensus, Streaming | `packet-flow`, `topology-pulse`, `sequence-cascade` | [Browse](https://umlimator.cyberskill.world/types/#cloud-infra-network) |
| Security, Risk & Governance | 11 | STRIDE Threat Model, Control Stack, RBAC Matrix, Attack Tree, MITRE ATT&CK Matrix, Fault Tree, Event Tree, Bow-Tie, OIDC PKCE, GDPR Privacy Flow, Compliance Crosswalk | `packet-flow`, `hierarchy-unfold`, `sequence-cascade` | [Browse](https://umlimator.cyberskill.world/types/#security-risk-governance) |
| Data, Modeling & Eventing | 13 | Crow's Foot / IDEF1X & Chen ER, Physical SQL DDL, Medallion, Column Lineage, Query Plan, Data Vault 2.0, OWL, Event Storming | `packet-flow`, `hierarchy-unfold`, `topology-pulse` | [Browse](https://umlimator.cyberskill.world/types/#data-modeling-eventing) |
| Process, Operations & Delivery | 15 | BPMN 2.0.2, Lean VSM, DMN, Petri Net, CMMN, SIPOC, EPC, IDEF0, Gantt, PERT/CPM, Kanban, Service Blueprint | `state-transition`, `timeline-sweep`, `packet-flow` | [Browse](https://umlimator.cyberskill.world/types/#process-operations-delivery) |
| Quantitative & BI Charts | 29 | Sankey, Alluvial, Chord, Bullet, Ridgeline, UpSet, Candlestick, Donut, Pareto, Boxplot, Treemap, Heatmap, Radar, Polar, AI Eval | `data-morph`, `packet-flow`, `timeline-sweep` | [Browse](https://umlimator.cyberskill.world/types/#quantitative-bi-charts) |
| Strategy, Product & Frameworks | 19 | Wardley Maps, Quadrant, Journey, Story Map, Causal Loop, Venn, Pyramid, Funnel, BMC, Driver Tree, Roadmap, VPC, 2x2 Matrix, Five Forces, Empathy Map, Double Diamond, Feature Matrix, Wireframe, Sitemap | `data-morph`, `hierarchy-unfold`, `loop-circulation` | [Browse](https://umlimator.cyberskill.world/types/#strategy-product-frameworks) |
| Organization, Thinking & Editorial | 9 | Org Chart, N-ary Tree, Mindmap, Concept & Argument Maps, Editorial Timeline, Ishikawa Fishbone, Whiteboard | `hierarchy-unfold`, `timeline-sweep` | [Browse](https://umlimator.cyberskill.world/types/#organization-thinking-editorial) |
| Code, Protocols & Hardware | 17 | Git Graph, Automata/DFA, Railroad, AST, Logic Gates, Schematics, ISA-5.1 P&ID, PLC Ladder, Fluid Power, WireViz, WaveDrom | `state-transition`, `packet-flow`, `sequence-cascade` | [Browse](https://umlimator.cyberskill.world/types/#code-protocols-hardware) |
| Science, Bio & 3D Technical | 9 | SBGN Biological Pathways, Axonometric Stacks, Exploded Subsystems, Markov Chains, Chemistry, Phylogenetics, Genograms | `topology-pulse`, `loop-circulation`, `packet-flow` | [Browse](https://umlimator.cyberskill.world/types/#science-bio-3d) |

---

## Install & Quick Start

| Surface | Setup |
|---|---|
| **npm (Core / All)** | `npm install @cyberskill/umlimator` |
| **Web Component (Any Framework)** | `import '@cyberskill/umlimator/element'` -> `<umlimator-map>` ([React / Vue / Svelte recipes](https://umlimator.cyberskill.world/use/embedding.html#in-react-vue-and-svelte)) |
| **Browser CDN** | `import { render } from 'https://cdn.jsdelivr.net/npm/@cyberskill/umlimator@2026.12.9/lib/umlimator.js'` |
| **CLI & Video Export** | `git clone --depth 1 --branch v2026.12.9 https://github.com/cyberskill-official/umlimator.git` |
| **GitHub Action** | `uses: cyberskill-official/umlimator@v2026` |
| **Claude Plugin** | `claude plugin install umlimator --marketplace cyberskill-official/umlimator` ([Plugin README](https://github.com/cyberskill-official/umlimator/blob/main/plugins/umlimator/README.md)) |
| **MCP Server (stdio / HTTP)** | `claude mcp add umlimator -- python3 /path/to/umlimator.py mcp /path/to/model.json` |

### Bundle sizes

Measured from `lib/` of this release by `node tools/size.mjs`: gzip at level 9, each file compressed on its own, 1 kB being 1000 bytes. A host ships the entry it imports plus the chunks that entry imports.

| Import | What it gives you | gzip |
|---|---|---|
| `@cyberskill/umlimator/core` | Model tools (`migrate`, `apply`, `history`, `layoutAsync`, `loadDiagramPack`, `loadSubsystem`). No `render()`: it cannot draw on its own | 72 kB |
| `@cyberskill/umlimator/canvas` | `render()` for maps; it imports the core, layout, map and analysis chunks | 344 kB in all |
| `@cyberskill/umlimator` | `render()`, `layout()`, `validate()` and the rest of the map API, in one file | 519 kB |
| `@cyberskill/umlimator/all` | Every diagram type, plus the readers and writers | 1.86 MB |
| `@cyberskill/umlimator/element` | `<umlimator-map>`: 3 kB, plus `@cyberskill/umlimator` (519 kB); a schema version 2 model also loads `/all` | 522 kB or more |
| `@cyberskill/umlimator/theme.css` | The default `--um-*` colours and fonts | 7 kB |

### 0. Write a Model

A model is one JSON file: the elements in `nodes`, the lines in `edges`, and one entry in `views` for each picture, whose `diagram` names the type and whose `nodeIds` lists what it shows. No coordinates: the layout is automatic. Save this as `model.json`:

```json
{
  "schemaVersion": 2,
  "title": "Library loans",
  "nodes": [
    { "id": "member", "type": "uml.Class", "label": "Member", "members": [
      { "id": "member.name", "type": "uml.Property", "label": "name", "props": { "valueType": "String" } }
    ] },
    { "id": "loan", "type": "uml.Class", "label": "Loan", "members": [
      { "id": "loan.due", "type": "uml.Property", "label": "dueOn", "props": { "valueType": "Date" } }
    ] }
  ],
  "edges": [
    { "id": "takes", "type": "uml.Association", "from": "member", "to": "loan", "label": "takes out",
      "props": { "ends": { "from": { "multiplicity": "1" }, "to": { "multiplicity": "0..*" } } } }
  ],
  "views": [
    { "id": "loans", "title": "Loans", "diagram": "uml.class", "nodeIds": ["member", "loan"] }
  ]
}
```

Draw it with `python3 umlimator.py render model.json --out page.html` and open `page.html`. A slip in the model is said with the field to change, for example `type "uml.Clas" is not a type this release reads` and under it `fix: Did you mean "uml.Class"?`. `render` exits 1 and writes no page when the model cannot be drawn (a line to an id that is not there); a model it can draw exits 0 even with a warning or a broken rule, so add `--strict` to exit 1 on any problem it prints. It also exits 1, with the page written, when the page draws cards on top of each other or its layout check did not complete. The [page of each core diagram type](https://umlimator.cyberskill.world/types/) (UML, SysML v1, C4, ER, BPMN, flowchart, data flow, mind map, AWS, Azure and Google Cloud) has a small complete model to start from, the page of every other type an example to read, and [First Diagram](https://umlimator.cyberskill.world/start/first-diagram.html) walks through it.

### 1. Embed & Animate in JavaScript / TypeScript

```js
import { render } from '@cyberskill/umlimator/all';
import '@cyberskill/umlimator/theme.css';

const map = render(document.getElementById('diagram'), model, {
  skin: 'editorial-dark',
  minimap: true,
  on: {
    select: e => console.log('Selected:', e.target),
    open: e => { e.preventDefault(); router.push(e.view); },
  },
});

map.speed = 1.5;                              // scale semantic motion & tour speed
map.overlay('live', { edges: { e1: { speed: 2, label: '1.2k req/s' } } });
const png = await map.toPNG({ scale: 2 });    // export deterministic high-DPI PNG
```

The container needs a height. Or zero-JS HTML with `<umlimator-map src="model.json" height="520"></umlimator-map>` ([First Diagram guide](https://umlimator.cyberskill.world/start/first-diagram.html)).

### 2. CLI: Interactive Pages, Stills, PDF & 30 fps Video

```bash
python3 umlimator.py render examples/umlimator-atlas.json --out page.html
python3 umlimator.py stills page.html --out stills/ --scale 2
python3 umlimator.py pdf page.html --out architecture-review.pdf
python3 umlimator.py record page.html --story pull-request --smooth --fps 30 --format mp4 --out demo.mp4
python3 umlimator.py diagnose examples/umlimator-atlas.json --format markdown
```

A card or a line of a map can cite the code it stands for: its `source` is a path, and with it the lines, a text they hold and their hash. `python3 umlimator.py cite FILE:12-40` prints such a citation, and `python3 umlimator.py evidence model.json --strict` checks every one against the working tree and exits 1 when one no longer holds: the file is gone, or the cited lines have moved or changed ([Code evidence](https://umlimator.cyberskill.world/use/code-evidence.html)).

### 3. GitHub Action: PR Architecture Diffs & CI Rule Gates

```yaml
on: pull_request
permissions: { contents: read, pull-requests: write }
jobs:
  architecture-diff:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: cyberskill-official/umlimator@v2026
```

### 4. AI Assistants (Claude Code & MCP)

Install the [Umlimator Claude Plugin](https://github.com/cyberskill-official/umlimator/blob/main/plugins/umlimator/README.md) (`map-repo` + `enterprise-diagramming` skills covering all 187 registered diagram types) or attach the stdio/HTTP MCP server so agents can query paths, diagnose SPOFs, play walkthroughs live in your browser, and apply validated edits.

---

## Comparison

Text-to-diagram tools such as Mermaid, PlantUML, D2 and Excalidraw each cover their own diagram types, layout engines and export formats, and they change often, so this README keeps no feature grid of them. What umlimator puts in one package: one JSON model with many linked views, typed notations, motion, a pull-request diff Action and an MCP server. Measured comparisons are on the [benchmarks page](https://umlimator.cyberskill.world/benchmarks.html).

---

## Documentation

| Section | What it covers | Link |
|---|---|---|
| **Start** | Installation (npm, `<umlimator-map>`, CLI, MCP, Claude Plugin) and building your first model | [Start guide](https://umlimator.cyberskill.world/start/install.html) |
| **Diagrams** | Filterable catalog of all **187 registered diagram types** (`181` interactive pages) with checklists & conformance notes | [187 Diagram Types](https://umlimator.cyberskill.world/types/) |
| **Motion & Skins** | 8 semantic motion archetypes, 13 runtime controls, 6 skins, 30 fps video & reduced motion | [Motion guide](https://umlimator.cyberskill.world/maps/motion-and-animation.html) |
| **Maps & Atlases** | Schema v3 model spec, layered views, stories, lenses, live OTLP overlays & multi-view atlases | [Atlases](https://umlimator.cyberskill.world/atlas/) |
| **Use it** | CLI (`render`, `record`, `diagnose`, `sync`, `brand`), embedding, Action, I/O & editing | [CLI guide](https://umlimator.cyberskill.world/use/cli.html) |
| **Reference** | TypeScript API (`lib/umlimator.d.ts`), subpath packs, host examples, changelog & releasing | [API reference](https://umlimator.cyberskill.world/api/) |
| **Enterprise & Governance** | MIT-licensed L3-L5 packages (`collab`, `policy`, `hub`), air-gapped Helm/Docker, and control mappings to SOC 2, ISO/IEC 27001 and ISO/IEC 42001 (mappings, not certifications) | [Compliance docs](https://github.com/cyberskill-official/umlimator/tree/main/docs/compliance) |

---

## Repository Map & Development

```
umlimator.py                 CLI: render, stills, pdf, record, check, diff, drift, trace, timelapse, import, export, brand, sync, diagnose, mcp
umlimator_record.py          Smooth virtual-clock video, APNG, WebM, PPTX 16:9 deck & OG card exporter
umlimator_import.py          Structurizr DSL/JSON, C4-PlantUML, Mermaid, DBML, BPMN, Compose, Kubernetes readers
umlimator_mcp.py             Model Context Protocol server (stdio + Streamable HTTP/SSE)
action.yml                   Pull-request diff Action with inline summary & stills artifacts
src/                         Pure ESM engine sources + 19 modular diagram packs in src/packs/ and sync in src/sync/
lib/                         Built bundles, core chunk, modular chunks/packs, theme CSS, <umlimator-map> & plugins
packages/                    Enterprise packages (@cyberskill/umlimator-collab, policy, hub, IDE & ecosystem adapters)
deploy/                      Air-gapped Docker, Helm chart & Kubernetes manifests
docs/                        VitePress site source, conformance specs (182 files) & compliance documentation
examples/                    Interactive showcase models (181+ type models, multi-view atlases, host demos)
tests/, bench/               Node, Python, Playwright, and determinism benchmarks
plugins/, .claude-plugin/    Claude marketplace & agent skills (map-repo, enterprise-diagramming)
```

[CONTRIBUTING.md](https://github.com/cyberskill-official/umlimator/blob/main/CONTRIBUTING.md) lists all setup and test requirements:

```bash
npm run build               # compile src/ into lib/umlimator.js, lib/umlimator-all.js & modular packs
node --test                 # deterministic layout, schema, API, and docs suites
python3 tests/embed.py      # headless browser checks: events, keyboard, contrast, editing & Web Component
python3 bench/bench.py --check-determinism --expect bench/expected.json --max-ms m50=2000
```

Releases use `YYYY.M.INT` via `node tools/bump-version.mjs` (currently `v2026.12.9`); see [`RELEASE_NOTES.md`](https://github.com/cyberskill-official/umlimator/blob/main/RELEASE_NOTES.md) and [`docs/releasing.md`](https://github.com/cyberskill-official/umlimator/blob/main/docs/releasing.md).

## Contributing, Support & Licence

- **Contributing**: Read [CONTRIBUTING.md](https://github.com/cyberskill-official/umlimator/blob/main/CONTRIBUTING.md), [CLA](https://github.com/cyberskill-official/umlimator/blob/main/CLA.md), [Code of Conduct](https://github.com/cyberskill-official/umlimator/blob/main/CODE_OF_CONDUCT.md), and [SECURITY.md](https://github.com/cyberskill-official/umlimator/blob/main/SECURITY.md).
- **Support**: [GitHub Discussions](https://github.com/cyberskill-official/umlimator/discussions), [Issues](https://github.com/cyberskill-official/umlimator/issues/new/choose), [SUPPORT.md](https://github.com/cyberskill-official/umlimator/blob/main/SUPPORT.md), and [Buy Me a Coffee](https://buymeacoffee.com/cyberskill).
- **Licence**: MIT ([LICENSE](https://github.com/cyberskill-official/umlimator/blob/main/LICENSE)) | [THIRD_PARTY_NOTICES.md](https://github.com/cyberskill-official/umlimator/blob/main/THIRD_PARTY_NOTICES.md) | [TRADEMARKS.md](https://github.com/cyberskill-official/umlimator/blob/main/TRADEMARKS.md). Not affiliated with, endorsed by, or sponsored by Amazon Web Services, Google, or Microsoft.
