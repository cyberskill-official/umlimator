# Release Notes

Version highlights for **umlimator (`@cyberskill/umlimator`)**. Versions follow `YYYY.M.INT`: year and month of the release, followed by a monotonic integer counter `INT` that only increases and never resets across months or years (`2026.12.1`, `2026.12.2`, `2027.1.3`).

---

## v2026.12.1 (2026-12-08, dist-tag `latest`) — CyberSkill initial release

First general-availability release under `cyberskill-official/umlimator` (`@cyberskill/umlimator` and the `@cyberskill/umlimator-*` workspace packages), adopting CyberSkill monotonic `YYYY.M.INT` versioning and OIDC Trusted Publishing.

### What is in it

- **Single zero-dependency ES module core & modular subpaths.** `@cyberskill/umlimator` exposes `.`, `./all`, `./core`, `./layout`, `./map`, `./analysis`, `./canvas`, `./page`, `./io`, `./sync`, `./element`, `./markdown-it`, `./remark`, `./theme.css`, `./schema.json`, plus 16 diagram-domain packs (`./uml`, `./sysml`, `./c4`, `./bpmn`, `./cloud`, `./data`, `./editorial`, `./ea`, `./sec`, `./charts`, `./ops`, `./strategy`, `./org`, `./tech`, `./sci`, `./sysml2`).
- **85 diagram types across 16 families.** Orthogonal obstacle-avoiding routing, deterministic coordinates, layered auto-layout, interactive SVG+DOM canvas, drill-down views, stories, and JSON Schema Draft 2020-12 validation (`lib/umlimator.schema.json`).
- **Framework wrappers & enterprise tooling (`2026.12.1`).** `@cyberskill/umlimator-react`, `@cyberskill/umlimator-vue`, `@cyberskill/umlimator-svelte`, `@cyberskill/umlimator-backstage`, `@cyberskill/umlimator-collab`, `@cyberskill/umlimator-hub`, `@cyberskill/umlimator-integrations`, `@cyberskill/umlimator-policy`, plus VS Code and JetBrains IDE plugins.
- **CLI, MCP server, Diff Action & Claude Code plugin.** `umlimator.py` (`render`, `check`, `stills`, `pdf`, `record`, `diff`, `drift`, `timelapse`, `import`, `export`, `pack`, `mcp`), reusable GitHub Diff Action (`cyberskill-official/umlimator@v2026`), and `/plugin marketplace add cyberskill-official/umlimator`.
- **Release & supply-chain hardening.** OIDC Trusted Publishing (`publish.yml`) gated on the full `ci.yml` suite and `npm-release` environment reviewer approval, tarball leak verification, isolated tarball smoke test, CycloneDX 1.5 / SPDX 2.3 SBOM generation, SLSA Level 3 provenance attestation (`supply-chain.yml`), and automatic floating major tag `v2026`.
