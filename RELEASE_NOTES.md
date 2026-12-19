# Release Notes

Version highlights for **umlimator (`@cyberskill/umlimator`)**. Versions follow `YYYY.M.INT`: year and month of the release, followed by a monotonic integer counter `INT` that only increases and never resets across months or years (`2026.12.1`, `2026.12.2`, `2027.1.3`).

---


## v2026.12.8 (2026-12-19, dist-tag `latest`)

- Merge pull request #31 from cyberskill-official/chore/audit-fix-loop
- fix: CI fixes and open follow-ups (schema on Windows, size, embed, a8, ops)
- fix: audit round 11 - BigQuery identifier rules and lone surrogates
- fix: audit round 10 - BigQuery table bytes and key column ownership
- fix: audit round 9 - identifier length limits and per-parent key columns
- fix: audit round 8 - foreign keys always target a typed key
- fix: audit round 7 - SQL key targets, BigQuery precision, per-repo edges
- fix: audit round 6 - line separators, BigQuery types and generic 403s
- fix: audit round 5 - edge ownership, generic denials and SQL grammar gaps
- fix: audit round 4 - URN ownership, id integrity and type grammar
- fix: audit round 3 - allowlists, unique ids and hub scope checks
- fix: audit round 2 - harden round 1 fixes and close follow-ups
- fix: audit round 1 - security, correctness and docs fixes

---
## v2026.12.7 (2026-12-16, dist-tag `latest`) - A Faster Render, Step Numbers When Zoomed Out and Typed Views That Open Once

Small follow-ups to 2026.12.6. A model lays out exactly as before: the same cells, the same pictures.

- **`umlimator.py render` is faster on a view its layout search changes.** The search ends by laying out the view's first way in full to check the way it found is better; that layout now runs in a worker while the search runs, so it costs no time of its own. On the cross-tool benchmark, the 26-card home graph takes 2.5 s where it took 3.2 s, and the 60-card graph with compact cards 2.6 s where it took 2.9 s; a view the search leaves as it was takes about as long as before. The baked layout is the same, byte for byte, on every benchmark model.
- **A card's step number stays when a map is zoomed out.** Below 69% zoom, a numbered card (a process view, `mainSteps`) shows its step number ahead of its name, in the larger far type, where it was hidden with the card's other details.
- **A typed view's entrance plays when the view opens, as a map view's does.** It played on every redraw, so an edit or a late font made the whole picture fade in again; it now plays when the view is first shown or moved to, and `"motion": { "intro": false }` turns it off too. A recording still plays it.
- **Docs.** [Views and layers](https://umlimator.cyberskill.world/maps/views-and-layers.html) shows a view before and after `density: "compact"` and `aspect: "screen"`.

---

## v2026.12.6 (2026-12-16, dist-tag `latest`) - Readable at First Sight: Names When Zoomed Out, an Opening Motion, Compact Cards and Screen-Shaped Views

Four additions for the first look at a map. A model that sets none of the new fields lays out exactly as before: `layout()`, stills, checks, recordings and exports are unchanged.

- **Card names stay readable when a map is zoomed out.** A map fitted to the window is often shown at 40 to 60% zoom, where a 13 px name is 5 to 8 px on screen. Below 69% zoom each card now shows its name alone, about 10.5 px on screen and as large as the card's body holds; its mark, sub-line, chips and step number come back when you zoom in past 76%. Cards and lines do not move.
- **A view opens with motion.** On the first render and when you navigate to a view, boxes fade in, cards appear in reading order (or the view's `tour` order), lines draw in and their labels follow, in under a second. It does not play under reduced motion, in stills, checks or recordings, or in typed views; `"motion": { "intro": false }` in the model turns it off.
- **`density: "compact"`** on a map view, or on the model for all its map views: narrower cards with a 16 px name where it was 13 px. On the benchmark's 16-card graph the mean card is 118 px wide where it was 170 px and the picture is about a sixth narrower, so its names are about 15 px when fitted to a 1920x1080 window where they were about 10 px. A name too long for two lines at 16 px keeps 13 px and is drawn whole; a sub-line that would be cut is left out.
- **`aspect: "screen"`** on a map view: a view much flatter than a screen also tries its columns wrapped onto two or three bands, and keeps a wrapped way only where it reads better: no overlap, no line through a card, every label drawn, at most a quarter more crossings than flat. A box is never split between bands. It is tried on views of under 30 cards; a pinned view, a hub view and a typed view are left alone.
- **The benchmark has a second umlimator column, `umlimator-screen`:** the same code with both options on its view, a variant in a column of its own as the other tools' variants are. It passes all 13 scored tasks with a mean of 96.6, where the default column has 95.7 (13 of 13) and the best mean in the table is 96.6 with 11 of 13 passed (unrounded, 96.56 to 96.64). On the graphs of up to 60 nodes its names are 6 to 16 px once fitted to 1920x1080, where the default's are 4 to 13 px. The `umlimator` column stays the tool at its defaults. The [Benchmarks](https://umlimator.cyberskill.world/benchmarks.html) page has the tables.
- **`validate()` warns** about a `density` other than `"compact"`, an `aspect` other than `"screen"` and a `motion.intro` that is not true or false (`invalid-value`); the JSON schema and the TypeScript types have the three fields.

---

## v2026.12.5 (2026-12-15, dist-tag `latest`) - No Line Through a Card in Big Views

One layout fix, found by rerunning the cross-tool benchmark after 2026.12.4.

- **A big view no longer leaves a line through a card.** A view of more than 260 lines skipped the router's last resort for every line, so a line whose first searches found no route kept the plain elbow, which can run through cards. That was 1 of the 1,700 lines of the benchmark's 1,000-card graph (through six cards), and at least one line in 15 of 102 generated maps of 60 to 600 cards. Such a line is now routed again round the cards, first near its ends and then over the whole view. All 102 maps draw with no line through a card, in the same layout time (within 1%), and no view of 260 lines or fewer changes.
- **The benchmark's 400, 600 and 1,000-card graphs all pass** its hard criteria now (no overlap, no line through a box, no label clash, every element drawn); 1,000 cards failed on that one line. The [Benchmarks](https://umlimator.cyberskill.world/benchmarks.html) page has the rerun.

---

## v2026.12.4 (2026-12-15, dist-tag `latest`) - Big Views, Faster CLI, Problem Codes & a Cross-Tool Benchmark

The fixes from the 15 Dec 2026 audit and cross-tool benchmark. On that benchmark's 13 scored tasks the release before drew 12 in full; this one draws all 13, and `render` takes 0.6 to 3.3 s where it took 1.8 to 6.0 s (same machine, same way of starting Python). The method and the numbers are on the docs site's Benchmarks page.

### Behaviour changes to know before upgrading

- **`apply()` refuses a new line to a missing end.** An `add` whose `from` or `to` names no element or box at the end of the transaction throws with `code: 'edge-unknown-end'` (it was accepted, and `validate()` then reported it).
- **Parallel lines are drawn one each.** Two lines from A to B were one line labelled "first +1"; each is now its own line with its own label. A->B with B->A is still one two-headed line.
- **A line from a card to itself is drawn** as a small loop on the card's top right corner, with its label. `validate()` no longer warns about it (it still warns about a box's line to itself).
- **`lodThreshold` defaults to 1200** (it was 400). Below it a view is all SVG.
- **`check`, and `render` without `--no-check`, exit 1 when the page draws cards on top of each other** (`drawnOverlap`).
- **`export --format mermaid` of a view no Mermaid writer takes exits 1** and leaves the file as it was (it wrote a file of comments and exited 0).

### What is in it

- **Big views draw correctly.** With the default renderer a view of 400 or more cards drew as a pile, a view of about 500 drew blank, and from 1,000 WebGL failed. Every card is now drawn where `layout()` puts it; from 1,200 cards a map is laid out with layered-lod and drawn by the Canvas level-of-detail renderer (a 5,000-card view in about half a second). `renderer: 'webgl'` draws again.
- **Faster `render`.** Map layouts are baked in Node instead of a headless Chrome start, git is asked once per folder instead of five times, the layout check takes no screenshots nothing reads, and `render` and `check` read the page once instead of once per finding (a checked render of 300 cards: 7.7 s to 3.0 s). Pages are byte-identical to before apart from the time stamp.
- **Reproducible pages.** `render --no-stamp` leaves the time out of the page, and `SOURCE_DATE_EPOCH` sets it, so one model gives one set of bytes.
- **`validate()` problems have a stable `code`, the `ids` involved and a one-sentence `fix`**; the table of codes is in the API docs. New warnings: a misspelt field (with the nearest name), a typed `diagram` in a model without schema version 2 or 3, a map view's own card left out of its `nodeIds`. `validate(model, { strict: true })` turns the strict codes into errors and reports every unknown field.
- **The CLI says what `validate()` finds.** `render`, `check`, `stills` and `pdf` print each problem on stderr and list them in their JSON; `--strict` exits 1 on any.
- **Stable diff pages.** `umlimator.py diff` draws the page after against the cells `render` baked for the model before, so cards an edit left alone stay where they were.
- **Mermaid flowcharts round-trip as maps.** Import keeps each node's shape and the TD direction, and `writeMermaidFlowchart()` writes map views (shapes, nested subgraphs, dotted and thick links, the view's own labels), so import, export and import again gives the same model.
- **Accessibility.** Space selects a focused card or line, every element of a typed diagram is a Tab stop, a focused card has a 3 px ring, and the current breadcrumb is readable in the dark skins (it was 1.05:1). `<umlimator-map>` draws typed views of schema version 3 too.
- **Types and sizes per entry.** Each package entry has its own type declarations that match its runtime exports, a minified `umlimator-all.min.js` is built (about 27% smaller gzipped), and CI fails when an entry grows more than 5%.
- **Docs and site.** The README and site state the size of each entry and drop the wrapper-package and "under 80 KB" claims; the first-diagram samples run as written and are tested; new pages cover browser support, known limits, accessibility, the roadmap and the benchmark; each page has its own canonical URL, and the site has a sitemap, `robots.txt` and `llms.txt`; the home page shows a readable live diagram on its first screen and loads about 400 KB of JavaScript instead of 1.75 MB; the playground keeps a draft, shares short links and links to the docs.
- **Tests and CI.** Timed tests read the thread's CPU time and a failed one runs again; CI adds an OS and Node matrix, axe-core checks and a coverage summary; one render check covers every diagram type.
- **A cross-tool benchmark in `bench/competitive/`** (not in the npm package): pinned versions of each tool, fixed datasets, geometry read from what headless Chrome draws, one scorer, and a manual workflow that reruns it.

---

## v2026.12.3 (2026-12-10, dist-tag `latest`) - Universal Animated Docs, Web Component Embedding & Release Hardening

Documentation, npm package metadata, and release-pipeline alignment following `v2026.12.2` so `@cyberskill/umlimator` on npmjs.com ships the updated README, homepage, and docs site parity.

### What is in it

- **Universal animated docs & VitePress overhaul.** Updated `README.md` with 4 loopable APNG motion showcases (`ai.agent-graph`, `devops.blast-radius`, `sci.exploded`, `chart.sankey`), rebuilt the VitePress homepage with an interactive hero stage, 12-domain bento, motion archetype showcase, filterable 187-type catalog (`Diagrams`), and published live docs on `https://umlimator.cyberskill.world/`.
- **Web Component embedding in place of wrapper packages.** Removed unpublished `packages/{react,vue,svelte}` in favor of the built-in `<umlimator-map>` Web Component (`@cyberskill/umlimator/element`) alongside SSR-safe React, Vue 3, and Svelte 5 `render()` recipes in `docs/use/embedding.md`.
- **Synced metadata & 187-type docs.** Updated `package.json` description, keywords, and `homepage` (`https://umlimator.cyberskill.world/`), aligned remaining 85/88-type and pack counts in `docs/api/`, `docs/maps/`, `docs/use/`, `docs/compliance/`, and `docs/releasing.md` to 187 diagram types and all 25 modular subpaths.
- **Release & linkcheck hardening.** Added online npm `dist-tag` propagation polling and graceful org `lock-tags` handling in `.github/workflows/publish.yml`, plus Cloudflare `/cdn-cgi/` runtime-path filtering in `tools/linkcheck.mjs`.

---

## v2026.12.2 (2026-12-10, dist-tag `latest`) - 187 Diagram Types, 3-Tier Notation, Semantic Motion & Plugin Distribution

Expansion to **187 explicit diagram types** (**188 registered entries** including backward-compatible `strat.loop-venn-pyramid`) across **12 unified domains**, authentic domain geometry, semantic animation with deterministic 30fps video recording, and full Claude Plugin distribution automation.

### What is in it

- **99 net-new diagram types & 9 new modular packs.** Added `./ai`, `./fin`, `./cloudext`, `./devops`, `./proc`, `./charts2`, `./ux`, `./cs`, and `./hw` alongside existing packs (bringing total coverage to 187 explicit types / 181 type pages / 182 conformance notes across 12 unified domains), updated JSON Schema Draft 2020-12 (`lib/umlimator.schema.json`), TypeScript definitions (`lib/umlimator.d.ts`), and `umlimator.py` CLI routing.
- **3-tier authentic notation.** Added 18 shared geometric primitives and 60 inline `currentColor` pack glyphs in `src/typed/draw.js` plus shared notation helpers (`gatePath`, `pidSymbol`, `arcSlice`, `sparkPath`, `railroadTurn`), replacing plain-box fallbacks with authentic domain notation across all packs while preserving WCAG 2.2 AA contrast and all six editorial skins.
- **Semantic Motion Engine & 30fps video recording.** Implemented the 8-archetype `motion` SPI (`enter`, `ambient`, `interact`, `simulate`, `scrub`, `story`) with generic `trace`, `fault`, and `compare` runtime controls, `.um-still` and `prefers-reduced-motion: reduce` safety, and deterministic `at ∈ [0, 1]` virtual-clock stepping in `umlimator.py record --smooth --fps 30` (MP4, WebM, APNG).
- **Audit-100 hardening & CI scaling.** Hardened bounds, multi-port routing, `getBBox()` text clearances, and hostile-input stability with `tests/audit-100.test.mjs`, hardened `tools/linkcheck.mjs` with bounded transient retry (`429`/`502`/`503`/`504`), switched VitePress & gallery paths to root `/` for custom domain `umlimator.cyberskill.world`, and split `CI/node` into 4 shards.
- **Claude Plugin & release automation.** Added Anthropic Directory assets (`plugins/umlimator/.claude-plugin/icon.png`, `plugins/umlimator/README.md`), pinned `map-repo` CLI to `2026.12.2` (`95b2006`), automated `.plugin`/`.zip` GitHub Release uploads and `cyberskill-official/plugins` hub dispatch in `publish.yml`, and auto-promoted npm `latest` dist-tags.

---

## v2026.12.1 (2026-12-08, dist-tag `latest`) - CyberSkill initial release

First general-availability release under `cyberskill-official/umlimator` (`@cyberskill/umlimator` and the `@cyberskill/umlimator-*` workspace packages), adopting CyberSkill monotonic `YYYY.M.INT` versioning and OIDC Trusted Publishing.

### What is in it

- **Single zero-dependency ES module core & modular subpaths.** `@cyberskill/umlimator` exposes `.`, `./all`, `./core`, `./layout`, `./map`, `./analysis`, `./canvas`, `./page`, `./io`, `./sync`, `./element`, `./markdown-it`, `./remark`, `./theme.css`, `./schema.json`, plus 16 diagram-domain packs (`./uml`, `./sysml`, `./c4`, `./bpmn`, `./cloud`, `./data`, `./editorial`, `./ea`, `./sec`, `./charts`, `./ops`, `./strategy`, `./org`, `./tech`, `./sci`, `./sysml2`).
- **85 diagram types across 16 families.** Orthogonal obstacle-avoiding routing, deterministic coordinates, layered auto-layout, interactive SVG+DOM canvas, drill-down views, stories, and JSON Schema Draft 2020-12 validation (`lib/umlimator.schema.json`).
- **Framework wrappers & enterprise tooling (`2026.12.1`).** `@cyberskill/umlimator-react`, `@cyberskill/umlimator-vue`, `@cyberskill/umlimator-svelte`, `@cyberskill/umlimator-backstage`, `@cyberskill/umlimator-collab`, `@cyberskill/umlimator-hub`, `@cyberskill/umlimator-integrations`, `@cyberskill/umlimator-policy`, plus VS Code and JetBrains IDE plugins.
- **CLI, MCP server, Diff Action & Claude Code plugin.** `umlimator.py` (`render`, `check`, `stills`, `pdf`, `record`, `diff`, `drift`, `timelapse`, `import`, `export`, `pack`, `mcp`), reusable GitHub Diff Action (`cyberskill-official/umlimator@v2026`), and `/plugin marketplace add cyberskill-official/umlimator`.
- **Release & supply-chain hardening.** OIDC Trusted Publishing (`publish.yml`) gated on the full `ci.yml` suite and `npm-release` environment reviewer approval, tarball leak verification, isolated tarball smoke test, CycloneDX 1.5 / SPDX 2.3 SBOM generation, SLSA Level 3 provenance attestation (`supply-chain.yml`), and automatic floating major tag `v2026`.
