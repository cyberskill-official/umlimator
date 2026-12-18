---
description: What the maintainers have decided about umlimator's next releases, and nothing more.
---

# Roadmap

This page lists only what the maintainers have decided and written down in the repository. Nothing here has a date: a release ships when the maintainer says it is ready.

## Decided

- **A stabilization release.** The repository's plan ([`docs/diagrams/plan.md`](../diagrams/plan.md) section 6) names a release that freezes and documents the API, the commands and the model's schema, with a migration guide. The plan calls it 1.0.0; it was written before releases moved to `YYYY.M.INT` version numbers ([Releasing](../releasing.md)). Its status in [`docs/diagrams/README.md`](../diagrams/README.md) is "not started". Its scope:
  - one conformance note per diagram type, and no claim beyond the tested subset
  - an accessibility pass over every diagram type with a screen reader, beyond the automated rules ([Accessibility](./accessibility.md))
  - performance budgets met on every stress fixture
  - size budgets: already in place. [`tools/size.json`](https://github.com/cyberskill-official/umlimator/blob/main/tools/size.json) records a raw and gzip budget for each package entry, and CI (`tools/size.mjs` in `.github/workflows/ci.yml`) fails when an entry grows more than 5% over its budget
  - the design notes under `docs/diagrams/` folded into these docs
- **Until then, the API only grows.** `render()`, `layout()`, the map handle, the events and the `change` operations keep their shapes; nothing in the public API is removed ([CONTRIBUTING.md](../../CONTRIBUTING.md)).
- **Releases.** Versions are `YYYY.M.INT`, published by hand from `main`; [Releasing](../releasing.md) has the process and the support channels.

## Not decided

Anything else: new diagram types, new exports, framework packages. Ideas and requests go to [GitHub Discussions](https://github.com/cyberskill-official/umlimator/discussions); [Known limits](./known-limits.md) lists what is known to be missing today.
