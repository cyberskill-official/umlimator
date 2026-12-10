# Release Notes

Version highlights for **umlimator (`@cyberskill/umlimator`)**. Versions follow `YYYY.M.INT`: year and month of the release, followed by a monotonic integer counter `INT` that only increases and never resets across months or years (`2026.12.1`, `2026.12.2`, `2027.1.3`).

---

## v2026.12.3 (2026-12-10, dist-tag `latest`) — Universal Animated Docs, Web Component Embedding & Release Hardening

Documentation, npm package metadata, and release-pipeline alignment following `v2026.12.2` so `@cyberskill/umlimator` on npmjs.com ships the updated README, homepage, and docs site parity.

### What is in it

- **Universal animated docs & VitePress overhaul.** Updated `README.md` with 4 loopable APNG motion showcases (`ai.agent-graph`, `devops.blast-radius`, `sci.exploded`, `chart.sankey`), rebuilt the VitePress homepage with an interactive hero stage, 12-domain bento, motion archetype showcase, filterable 187-type catalog (`Diagrams`), and published live docs on `https://umlimator.cyberskill.world/`.
- **Web Component embedding in place of wrapper packages.** Removed unpublished `packages/{react,vue,svelte}` in favor of the built-in `<umlimator-map>` Web Component (`@cyberskill/umlimator/element`) alongside SSR-safe React, Vue 3, and Svelte 5 `render()` recipes in `docs/use/embedding.md`.
- **Synced metadata & 187-type docs.** Updated `package.json` description, keywords, and `homepage` (`https://umlimator.cyberskill.world/`), aligned remaining 85/88-type and pack counts in `docs/api/`, `docs/maps/`, `docs/use/`, `docs/compliance/`, and `docs/releasing.md` to 187 diagram types and all 25 modular subpaths.
- **Release & linkcheck hardening.** Added online npm `dist-tag` propagation polling and graceful org `lock-tags` handling in `.github/workflows/publish.yml`, plus Cloudflare `/cdn-cgi/` runtime-path filtering in `tools/linkcheck.mjs`.

---

## v2026.12.2 (2026-12-10, dist-tag `latest`) — 187 Diagram Types, 3-Tier Notation, Semantic Motion & Plugin Distribution

Expansion to **187 explicit diagram types** (**188 registered entries** including backward-compatible `strat.loop-venn-pyramid`) across **12 unified domains**, authentic domain geometry, semantic animation with deterministic 30fps video recording, and full Claude Plugin distribution automation.

### What is in it

- **99 net-new diagram types & 9 new modular packs.** Added `./ai`, `./fin`, `./cloudext`, `./devops`, `./proc`, `./charts2`, `./ux`, `./cs`, and `./hw` alongside existing packs (bringing total coverage to 187 explicit types / 181 type pages / 182 conformance notes across 12 unified domains), updated JSON Schema Draft 2020-12 (`lib/umlimator.schema.json`), TypeScript definitions (`lib/umlimator.d.ts`), and `umlimator.py` CLI routing.
- **3-tier authentic notation.** Added 18 shared geometric primitives and 60 inline `currentColor` pack glyphs in `src/typed/draw.js` plus shared notation helpers (`gatePath`, `pidSymbol`, `arcSlice`, `sparkPath`, `railroadTurn`), replacing plain-box fallbacks with authentic domain notation across all packs while preserving WCAG 2.2 AA contrast and all six editorial skins.
- **Semantic Motion Engine & 30fps video recording.** Implemented the 8-archetype `motion` SPI (`enter`, `ambient`, `interact`, `simulate`, `scrub`, `story`) with generic `trace`, `fault`, and `compare` runtime controls, `.um-still` and `prefers-reduced-motion: reduce` safety, and deterministic `at ∈ [0, 1]` virtual-clock stepping in `umlimator.py record --smooth --fps 30` (MP4, WebM, APNG).
- **Audit-100 hardening & CI scaling.** Hardened bounds, multi-port routing, `getBBox()` text clearances, and hostile-input stability with `tests/audit-100.test.mjs`, hardened `tools/linkcheck.mjs` with bounded transient retry (`429`/`502`/`503`/`504`), switched VitePress & gallery paths to root `/` for custom domain `umlimator.cyberskill.world`, and split `CI/node` into 4 shards.
- **Claude Plugin & release automation.** Added Anthropic Directory assets (`plugins/umlimator/.claude-plugin/icon.png`, `plugins/umlimator/README.md`), pinned `map-repo` CLI to `2026.12.2` (`95b2006`), automated `.plugin`/`.zip` GitHub Release uploads and `cyberskill-official/plugins` hub dispatch in `publish.yml`, and auto-promoted npm `latest` dist-tags.

---

## v2026.12.1 (2026-12-08, dist-tag `latest`) — CyberSkill initial release

First general-availability release under `cyberskill-official/umlimator` (`@cyberskill/umlimator` and the `@cyberskill/umlimator-*` workspace packages), adopting CyberSkill monotonic `YYYY.M.INT` versioning and OIDC Trusted Publishing.

### What is in it

- **Single zero-dependency ES module core & modular subpaths.** `@cyberskill/umlimator` exposes `.`, `./all`, `./core`, `./layout`, `./map`, `./analysis`, `./canvas`, `./page`, `./io`, `./sync`, `./element`, `./markdown-it`, `./remark`, `./theme.css`, `./schema.json`, plus 16 diagram-domain packs (`./uml`, `./sysml`, `./c4`, `./bpmn`, `./cloud`, `./data`, `./editorial`, `./ea`, `./sec`, `./charts`, `./ops`, `./strategy`, `./org`, `./tech`, `./sci`, `./sysml2`).
- **85 diagram types across 16 families.** Orthogonal obstacle-avoiding routing, deterministic coordinates, layered auto-layout, interactive SVG+DOM canvas, drill-down views, stories, and JSON Schema Draft 2020-12 validation (`lib/umlimator.schema.json`).
- **Framework wrappers & enterprise tooling (`2026.12.1`).** `@cyberskill/umlimator-react`, `@cyberskill/umlimator-vue`, `@cyberskill/umlimator-svelte`, `@cyberskill/umlimator-backstage`, `@cyberskill/umlimator-collab`, `@cyberskill/umlimator-hub`, `@cyberskill/umlimator-integrations`, `@cyberskill/umlimator-policy`, plus VS Code and JetBrains IDE plugins.
- **CLI, MCP server, Diff Action & Claude Code plugin.** `umlimator.py` (`render`, `check`, `stills`, `pdf`, `record`, `diff`, `drift`, `timelapse`, `import`, `export`, `pack`, `mcp`), reusable GitHub Diff Action (`cyberskill-official/umlimator@v2026`), and `/plugin marketplace add cyberskill-official/umlimator`.
- **Release & supply-chain hardening.** OIDC Trusted Publishing (`publish.yml`) gated on the full `ci.yml` suite and `npm-release` environment reviewer approval, tarball leak verification, isolated tarball smoke test, CycloneDX 1.5 / SPDX 2.3 SBOM generation, SLSA Level 3 provenance attestation (`supply-chain.yml`), and automatic floating major tag `v2026`.
