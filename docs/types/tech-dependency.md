---
title: "Module dependency graph"
description: "Layered module dependency graphs with cycle and hotspot detection: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Module dependency graph

<p class="ex-lead">Layered module dependency graphs with cycle and hotspot detection. A layered package dependency graph from app/cli through core/layout down to core/model. The page below opens on it, <a href="/umlimator/examples/types/tech-dependency.html#view=dependency" target="_self">Module dependencies</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/tech-dependency.html" title="Module dependency graph, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/tech-dependency.html" target="_self">Open full screen<span class="visually-hidden"> (Dependency graph)</span></a><a href="/umlimator/examples/types/tech-dependency.pdf" target="_self">PDF<span class="visually-hidden"> (Dependency graph)</span></a><a href="/umlimator/examples/types/tech-dependency.json" target="_self">Model<span class="visually-hidden"> (Dependency graph)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Package and Module nodes grouped by architectural layer</li>
<li>Directed Imports edges with acyclic and fan-in checks</li>
<li>Top-down layering from app through engine to core</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'tech.dependency'`.

| Type | Values |
|---|---|
| `TechDependencyElementType` | `tech.Module`, `tech.Package`, `uml.Comment` |
| `TechDependencyLineType` | `tech.Imports`, `uml.CommentLink` |
| `tech.Module` | `layer` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/tech-dependency.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/tech`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"tech.dependency"` is a module dependency graph. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/tech` (or loaded on demand via `loadDiagramPack('tech.dependency')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/tech-dependency.json`](../../examples/types/tech-dependency.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Module | `tech.Module`; props `layer` | drawn as module dependency graph module shape with `var(--um-*)` skin tokens |
| Package | `tech.Package` | drawn as module dependency graph package shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as module dependency graph comment shape with `var(--um-*)` skin tokens |
| Imports | `tech.Imports` | routed connector styled for imports |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/tech.js`): `dep-cycle` (circular module dependency detected); `dep-hotspot` (high fan-in module (>= 5 incoming dependencies)).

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
