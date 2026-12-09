# umlimator
Layered architecture maps and 187 diagram types across 12 unified domains (`181` type pages + `strat.loop-venn-pyramid` alias) you can click through, from one JSON model (`schemaVersion: 3`).

[![CI](https://github.com/cyberskill-official/umlimator/actions/workflows/ci.yml/badge.svg)](https://github.com/cyberskill-official/umlimator/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/%40cyberskill%2Fumlimator)](https://www.npmjs.com/package/@cyberskill/umlimator)
[![npm downloads](https://img.shields.io/npm/dm/%40cyberskill%2Fumlimator)](https://www.npmjs.com/package/@cyberskill/umlimator)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](https://github.com/cyberskill-official/umlimator/blob/main/LICENSE)
[![docs](https://img.shields.io/badge/docs-cyberskill--official.github.io%2Fumlimator-blue)](https://cyberskill-official.github.io/umlimator/)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/cyberskill)

One model drives an ES module with no dependencies, a CLI, a GitHub Action that posts what a pull request changes in your maps, and an MCP server for AI assistants. [Documentation](https://cyberskill-official.github.io/umlimator/) | [Diagram types](https://cyberskill-official.github.io/umlimator/types/) | [Atlases](https://cyberskill-official.github.io/umlimator/atlas/) | [Playground](https://cyberskill-official.github.io/umlimator/examples/playground.html) | [Changelog](https://cyberskill-official.github.io/umlimator/changelog.html)

[![The Umlimator atlas's overview: umlimator's parts (the model JSON, the CLI, the module, the page and the diff Action) and who uses each](https://raw.githubusercontent.com/cyberskill-official/umlimator/main/examples/stills/umlimator-atlas-overview.png)](https://cyberskill-official.github.io/umlimator/examples/umlimator-atlas.html)

## Install

| | |
|---|---|
| npm | `npm install @cyberskill/umlimator` |
| CDN | `import { render } from 'https://cdn.jsdelivr.net/npm/@cyberskill/umlimator@2026.12.1/lib/umlimator.js'` |
| CLI | `git clone --depth 1 --branch v2026.12.1 https://github.com/cyberskill-official/umlimator.git` (Python 3.9+, Chrome for pictures) |
| GitHub Action | `uses: cyberskill-official/umlimator@v2026` |
| Claude Plugin | `/plugin install umlimator --marketplace cyberskill-official/umlimator` (or `cyberskill-official/plugins`), or upload `umlimator-v*.plugin` / `-plugin.zip` from [GitHub Releases](https://github.com/cyberskill-official/umlimator/releases) |
| MCP | `claude mcp add umlimator -- python3 /path/to/umlimator.py mcp /path/to/model.json` |

Or from GitHub, at a tag or any commit: `"@cyberskill/umlimator": "github:cyberskill-official/umlimator#v2026.12.1"`. npm 12 refuses git
dependencies unless the project opts in, so that also needs `allow-git=root` in the `.npmrc` next to `package.json`.

## Quick start

```js
import { render } from '@cyberskill/umlimator';   // one ES module, no dependencies, no build step
import '@cyberskill/umlimator/theme.css';         // the default --um-* palette and fonts (or set the variables yourself)

const map = render(document.getElementById('map'), model, {
  on: { select: e => showDetails(e.target), open: e => { e.preventDefault(); router.push(e.view); } },
});
map.update(nextModel);                        // redraws only what changed; keeps the view, camera and selection
const png = await map.toPNG({ view: 'api' }); // any view, without showing it
```

Or with no script of your own, `<umlimator-map src="model.json"></umlimator-map>`, or from the command line:

```bash
python3 umlimator.py render examples/umlimator-atlas.json --out page.html   # the interactive page, then its layout check
python3 umlimator.py stills page.html --out stills/                   # every view as SVG and PNG
```

[A first diagram](https://cyberskill-official.github.io/umlimator/start/first-diagram.html) walks through a first model.

## What it does

- **Maps and drill-down (`< 80 KB` core + subpath exports)**: zero-dependency ESM `@cyberskill/umlimator/core` (`< 80 KB` gzip) with dynamic `loadSubsystem()` / `loadDiagramPack()`, explicit subpath exports (`@cyberskill/umlimator/ea`, `@cyberskill/umlimator/sec`, `@cyberskill/umlimator/data`, `@cyberskill/umlimator/charts`, `@cyberskill/umlimator/charts2`, `@cyberskill/umlimator/ops`, `@cyberskill/umlimator/strategy`, `@cyberskill/umlimator/org`, `@cyberskill/umlimator/tech`, `@cyberskill/umlimator/sci`, `@cyberskill/umlimator/sysml2`, `@cyberskill/umlimator/ai`, `@cyberskill/umlimator/fin`, `@cyberskill/umlimator/cloudext`, `@cyberskill/umlimator/devops`, `@cyberskill/umlimator/proc`, `@cyberskill/umlimator/ux`, `@cyberskill/umlimator/cs`, `@cyberskill/umlimator/hw`, `@cyberskill/umlimator/uml`, `@cyberskill/umlimator/sysml`, `@cyberskill/umlimator/c4`, `@cyberskill/umlimator/bpmn`, `@cyberskill/umlimator/cloud`, `@cyberskill/umlimator/editorial`, `@cyberskill/umlimator/io`, `@cyberskill/umlimator/sync`), pluggable layout SPI (`fast-ortho`, `worker`, `elk-wasm`, `layered-lod`), and Hybrid SVG + Canvas/WebGL LOD (`5,000+` nodes).
- **187 diagram types across 12 unified domains**: UML's 14 and its information flow diagram, ER, flowchart, data flow, C4's six views, SysML v1.7's four & SysML v2, mindmaps, Google Cloud, Azure, AWS, BPMN, plus 153 modular enterprise, AI, fintech, cloud-native, DevOps, security, data, process, chart, strategy, UX, org, CS/protocol/hardware, scientific and editorial diagram types, each on [its own page](https://cyberskill-official.github.io/umlimator/types/): a live example, how to write it, and conformance notes.
- **6 Editorial Skins, `--grid 4` & Brand Governance**: `editorial-light`, `editorial-dark`, `executive-slide`, `sketchy-handdrawn`, `terminal-cli`, and `blueprint-cad` via CSS `--um-*` variables, coordinate grid snapping (`--grid 4`), Complexity Budget Guard + `splitView()`, and `umlimator.py brand init` (WCAG AA checked).
- **Architecture Diagnosis Engine**: `diagnose()` detects SPOFs (Tarjan articulation points), dependency cycles (SCCs), fan-in/fan-out hotspots, blast radius, and computes Well-Architected scores with canvas overlays, MCP tools, and PR Markdown reports.
- **Editing with `apply()`**: opt-in gestures emit events; the host decides, and `apply()` turns a typed diagram's
  `edit` into the next model, with undo.
- **Stories, lenses and live data**: step-by-step walk-throughs, saved ways to look at a map by team or data flow, and
  traffic, errors and OpenTelemetry traces drawn over it, plus 1080p MP4/WebM, `16:9` PPTX, and OG social card recording (`umlimator.py record`).
- **Diff and drift in pull requests**: what a change does to your maps, marked and in words, posted by a GitHub Action;
  rules that fail CI; and `drift()` against Datadog, New Relic, Grafana Tempo/Prometheus, AWS X-Ray/Config, GCP Cloud Asset Inventory, and Azure Resource Graph.
- **An AI assistant on the map**: an MCP server (stdio + Streamable HTTP/SSE with enterprise diagnosis/export tools) and multi-agent `SKILL.md` packs (`plugins/umlimator/skills/enterprise-diagramming`).
- **Bidirectional I/O & pin-preserving sync**: 7 public Mermaid writers (`writeMermaid*`), bidirectional `.drawio`, `.excalidraw`, PlantUML, ArchiMate Open Exchange XML, and OMG XMI 2.5, plus pin-preserving `umlimator.py sync` for Terraform/OpenTofu, Helm/Kustomize, OpenAPI 3.1, AsyncAPI 3.0, GraphQL SDL, Protobuf/gRPC, and SQL introspection/DDL (Postgres, MySQL, SQL Server, Oracle, Snowflake, BigQuery).
- **Enterprise Open-Core (`packages/*`)**: pure MIT offline core alongside modular enterprise packages under [`packages/`](https://github.com/cyberskill-official/umlimator/tree/main/packages): [`@cyberskill/umlimator-collab`](https://github.com/cyberskill-official/umlimator/tree/main/packages/collab) (Yjs CRDT multiplayer, anchored comments, approval baselines), [`@cyberskill/umlimator-policy`](https://github.com/cyberskill-official/umlimator/tree/main/packages/policy) (OPA/Rego + TypeScript fitness CI gates), [`@cyberskill/umlimator-hub`](https://github.com/cyberskill-official/umlimator/tree/main/packages/hub) (Federated Multi-Repo Atlas, SAML/OIDC/SCIM 2.0/RBAC/ABAC/BYOK KMS/SIEM hash-chain audit, air-gapped Docker/Helm/K8s in [`deploy/`](https://github.com/cyberskill-official/umlimator/tree/main/deploy)), `< 10 KB` framework wrappers ([`react`](https://github.com/cyberskill-official/umlimator/tree/main/packages/react), [`vue`](https://github.com/cyberskill-official/umlimator/tree/main/packages/vue), [`svelte`](https://github.com/cyberskill-official/umlimator/tree/main/packages/svelte)), IDE/Backstage/PR integrations, CycloneDX/SPDX SBOM + SLSA L3 provenance, WCAG 2.2 AA/AAA audits, and [compliance controls](https://github.com/cyberskill-official/umlimator/tree/main/docs/compliance) (SOC 2 Type II, ISO/IEC 27001:2022, ISO/IEC 42001, 24-month LTS).
- **Cloud icon packs**: Google Cloud, Azure and AWS service icons from packs you fetch yourself after reading the
  vendor's terms. The npm package and the repository ship none; the GitHub Pages site shows vendor icons fetched at its
  build. Umlimator is not affiliated with, endorsed by or sponsored by Amazon Web Services, Google or Microsoft.

## Documentation

| | |
|---|---|
| [Docs](https://cyberskill-official.github.io/umlimator/) | the documentation site, one sidebar in reading order: Start, Diagrams, Maps and atlases, Use it, Reference ([as Markdown](https://github.com/cyberskill-official/umlimator/tree/main/docs)) |
| [Start](https://cyberskill-official.github.io/umlimator/start/install.html) | install, and [a first diagram](https://cyberskill-official.github.io/umlimator/start/first-diagram.html) |
| [Diagram types](https://cyberskill-official.github.io/umlimator/types/) | all 187 diagram types (across 181 type pages in 12 domains), each with a live example, how to write it, and conformance notes |
| [Atlases](https://cyberskill-official.github.io/umlimator/atlas/) | whole businesses, each one model in many views (each opens on a map: the [Bookshop atlas's overview](https://cyberskill-official.github.io/umlimator/atlas/bookshop.html#view-overview) shows everything a map draws) |
| [Use it](https://cyberskill-official.github.io/umlimator/use/cli.html) | the CLI, embedding, the standalone page, MCP, the GitHub Action, import and export, icon packs and editing, with [host pages](https://cyberskill-official.github.io/umlimator/use/embedding.html#host-pages) for embedding, live updates and editing ([what each example shows](https://github.com/cyberskill-official/umlimator/blob/main/examples/README.md)) |
| [API](https://cyberskill-official.github.io/umlimator/api/) | every export, its options and events (`lib/umlimator.d.ts`) |
| [Playground](https://cyberskill-official.github.io/umlimator/examples/playground.html) | try a model in the browser |
| [Changelog](https://github.com/cyberskill-official/umlimator/blob/main/RELEASE_NOTES.md) | each release's changes (`YYYY.M.INT`) and [release guide](https://github.com/cyberskill-official/umlimator/blob/main/docs/releasing.md) |

## Development

[CONTRIBUTING.md](https://github.com/cyberskill-official/umlimator/blob/main/CONTRIBUTING.md) has the setup, every test command CI runs and the rules a pull request must keep. In short:

```bash
npm run build               # src/ into lib/umlimator.js and lib/umlimator-all.js: edit the sources, commit all three
node --test                 # layout() in Node: the bench views' geometry and the layout rules; npm test runs the "(timed)" tests apart, one file at a time
python3 tests/embed.py      # render() in headless Chrome: events, keyboard, colours, contrast, editing, the element
python3 bench/bench.py --check-determinism --expect bench/expected.json --max-ms m50=2000
```

The bench lays out fixed models in headless Chrome and fails on a view that no longer draws as recorded in
`bench/expected.json`; a change that moves lines on purpose refreshes it with `--write-expected`. CI runs all of the
above, fails when `lib/umlimator.js` is not what `src/` builds, and checks that the files copied from upstream
(`engine/scripts`, `engine/references`, `tools/fetch_icons.py`) are unmodified.

To release, bump the `YYYY.M.INT` version with `node tools/bump-version.mjs --next` in a PR, add a `## vYYYY.M.INT`
entry to [`RELEASE_NOTES.md`](https://github.com/cyberskill-official/umlimator/blob/main/RELEASE_NOTES.md), merge to `main`,
and push the tag (`git tag v2026.12.2 && git push origin v2026.12.2`). Once approved in `npm-release`, `.github/workflows/publish.yml`
runs full CI, publishes `@cyberskill/umlimator` via OIDC Trusted Publishing, creates the GitHub Release, and updates
the floating `v2026` Action tag. `.github/workflows/pages.yml` deploys the site to GitHub Pages from `main`.

```
umlimator.py                 CLI: render, stills, check, record, pdf, pin-icons, pack, diff, drift, timelapse, import, export, trace, mcp
umlimator_import.py          import's readers: Structurizr DSL, C4-PlantUML, Mermaid, compose and Kubernetes JSON
umlimator_mcp.py             the MCP server that `umlimator.py mcp` runs
umlimator_packs.py           the cloud icon packs: their pins, terms and cache
action.yml                   the diff Action: what a pull request changes in its maps, posted on it
src/                         the module's sources, by layer + 19 modular packs in src/packs/ and src/sync/
lib/                         the built module, core (<80 KB gzip) + split chunks + packs, types, theme CSS, <umlimator-map> and docs plugins
packages/                    Enterprise Open-Core L3-L5 (@cyberskill/umlimator-collab, policy, hub, react/vue/svelte, IDE & ecosystem adapters)
deploy/                      air-gapped Docker, Helm chart and Kubernetes manifests
docs/                        the guide, the API, conformance notes (182 pages), compliance docs (SOC 2 / ISO 27001 / ISO 42001 / LTS)
tests/, bench/               tests, benchmark models and results
icons/                       line icons, the logo manifest and the cloud packs' pins (sources and hashes only)
examples/                    made-up systems: models, host pages and a Node script
.claude-plugin/, plugins/    the Claude Code marketplace and its map-repo skill
```

## Contributing

Bug reports, fixes, examples and docs are welcome. Read [CONTRIBUTING.md](https://github.com/cyberskill-official/umlimator/blob/main/CONTRIBUTING.md) before a pull request (each author signs the [CLA](https://github.com/cyberskill-official/umlimator/blob/main/CLA.md) once), and open an issue or a discussion first for a large change. Everyone taking part follows the [code of conduct](https://github.com/cyberskill-official/umlimator/blob/main/CODE_OF_CONDUCT.md). Report a security problem privately, as [SECURITY.md](https://github.com/cyberskill-official/umlimator/blob/main/SECURITY.md) says.

## Support

Questions go to [GitHub Discussions](https://github.com/cyberskill-official/umlimator/discussions), bugs and feature requests to [issues](https://github.com/cyberskill-official/umlimator/issues/new/choose); [SUPPORT.md](https://github.com/cyberskill-official/umlimator/blob/main/SUPPORT.md) lists where to look first. If umlimator saves you time, you can support its development on [Buy Me a Coffee](https://buymeacoffee.com/cyberskill).

## Licence

MIT ([LICENSE](https://github.com/cyberskill-official/umlimator/blob/main/LICENSE)). Third-party notices: [THIRD_PARTY_NOTICES.md](https://github.com/cyberskill-official/umlimator/blob/main/THIRD_PARTY_NOTICES.md). The MIT License covers the code, not the umlimator name or logo: see [TRADEMARKS.md](https://github.com/cyberskill-official/umlimator/blob/main/TRADEMARKS.md).
