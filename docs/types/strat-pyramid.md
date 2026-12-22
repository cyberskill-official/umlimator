---
title: "Pyramid diagram"
description: "Stacked hierarchy and maturity pyramids with percentage tiers: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Pyramid diagram

<p class="ex-lead">Stacked hierarchy and maturity pyramids with percentage tiers. A four-tier reliability engineering hierarchy from foundational Monitoring, SLOs &amp; Telemetry up to Product Innovation. The page below opens on it, <a href="/examples/types/strat-pyramid.html#view=pyramid" target="_self">Reliability engineering hierarchy</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/strat-pyramid.html" title="Pyramid diagram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/strat-pyramid.html" target="_self">Open full screen<span class="visually-hidden"> (Pyramid diagram)</span></a><a href="/examples/types/strat-pyramid.pdf" target="_self">PDF<span class="visually-hidden"> (Pyramid diagram)</span></a><a href="/examples/types/strat-pyramid.json" target="_self">Model<span class="visually-hidden"> (Pyramid diagram)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Stacked trapezoid pyramid tiers expanding from apex to base</li>
<li>Inline tier labels and percentages with side leader callout on narrow apex</li>
<li>Ordered hierarchy from Monitoring &amp; Telemetry to Product Innovation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.pyramid'`.

| Type | Values |
|---|---|
| `StratPyramidElementType` | `strat.Tier`, `strat.Node`, `uml.Comment` |
| `StratPyramidLineType` | `strat.Supports`, `strat.Dependency`, `uml.CommentLink` |
| `strat.Tier` | `level`, `pct`, `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-pyramid.md -->

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.pyramid"` is a tiered pyramid diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.pyramid')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. (The legacy unified id `"strat.loop-venn-pyramid"` remains supported as a backward-compatible alias.) The example is [`examples/types/strat-pyramid.json`](../../examples/types/strat-pyramid.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Tier | `strat.Tier`, `strat.Node`; props `level`, `pct`, `tone` | stacked trapezoid tier with title/percentage inside or via side leader callout using `var(--um-*)` skin tokens |
| Supports / Dependency | `strat.Supports`, `strat.Dependency` | routed connector between tiers |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/strategy.js`): `lvp-mode` (mode must be one of loop, venn, pyramid or funnel); `lvp-items` (diagram should contain at least 2 elements).

**Layout & flow:** Deterministic stacked trapezoid geometry honoring `direction` and `grid` snapping. A tier is placed by its order, the first at the top. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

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
