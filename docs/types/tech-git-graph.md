---
title: "Git commit graph"
description: "Branching commit DAGs with branch lanes, tags and merges: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Git commit graph

<p class="ex-lead">Branching commit DAGs with branch lanes, tags and merges. A feature-branch workflow showing commits on main and feat/packs branches, a merge commit and release tags. The page below opens on it, <a href="/umlimator/examples/types/tech-git-graph.html#view=git-graph" target="_self">Release git graph</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/tech-git-graph.html" title="Git commit graph, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/tech-git-graph.html" target="_self">Open full screen<span class="visually-hidden"> (Git graph)</span></a><a href="/umlimator/examples/types/tech-git-graph.pdf" target="_self">PDF<span class="visually-hidden"> (Git graph)</span></a><a href="/umlimator/examples/types/tech-git-graph.json" target="_self">Model<span class="visually-hidden"> (Git graph)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Parallel branch lanes for main and feat/packs</li>
<li>Tagged commits (v0.1, v1.0) and multi-parent merge edge</li>
<li>Acyclic commit DAG validation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'tech.git-graph'`.

| Type | Values |
|---|---|
| `TechGitGraphElementType` | `tech.Commit`, `uml.Comment` |
| `TechGitGraphLineType` | `tech.Parent`, `tech.Merge`, `tech.Rebase`, `uml.CommentLink` |
| `tech.Commit` | `branch`, `tag`, `type` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/tech-git-graph.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/tech`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"tech.git-graph"` is a git commit graph. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/tech` (or loaded on demand via `loadDiagramPack('tech.git-graph')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/tech-git-graph.json`](../../examples/types/tech-git-graph.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Commit | `tech.Commit`; props `branch`, `tag`, `type` | drawn as git commit graph commit shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as git commit graph comment shape with `var(--um-*)` skin tokens |
| Parent | `tech.Parent` | routed connector styled for parent |
| Merge | `tech.Merge` | routed connector styled for merge |
| Rebase | `tech.Rebase` | routed connector styled for rebase |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/tech.js`): `git-cycle` (git commit history must be a DAG without cycles); `git-merge` (a merge commit should have at least 2 parent edges).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/packs-1.test.mjs`, `tests/packs-2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
