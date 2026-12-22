---
title: "Conversion funnel diagram"
description: "Inverted conversion funnels with stage values and drop-off percentages: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Conversion funnel diagram

<p class="ex-lead">Inverted conversion funnels with stage values and drop-off percentages. A five-stage bookshop checkout funnel tracking Storefront Visits through Product Views, Add to Cart and Checkout Started to Paid Orders. The page below opens on it, <a href="/examples/types/strat-funnel.html#view=funnel" target="_self">Bookshop checkout funnel</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/strat-funnel.html" title="Conversion funnel diagram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/strat-funnel.html" target="_self">Open full screen<span class="visually-hidden"> (Conversion funnel)</span></a><a href="/examples/types/strat-funnel.pdf" target="_self">PDF<span class="visually-hidden"> (Conversion funnel)</span></a><a href="/examples/types/strat-funnel.json" target="_self">Model<span class="visually-hidden"> (Conversion funnel)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Inverted trapezoid funnel stages narrowing from Visits to Paid Orders</li>
<li>Stage conversion percentage labels inside each tier</li>
<li>Automatic stage-to-stage drop-off conversion pills between funnel necks</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.funnel'`.

| Type | Values |
|---|---|
| `StratFunnelElementType` | `strat.Stage`, `strat.Tier`, `uml.Comment` |
| `StratFunnelLineType` | `strat.Flow`, `strat.Conversion`, `uml.CommentLink` |
| `strat.Stage` | `value`, `pct`, `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-funnel.md -->

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.funnel"` is a conversion funnel diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.funnel')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. (The legacy unified id `"strat.loop-venn-pyramid"` remains supported as a backward-compatible alias.) The example is [`examples/types/strat-funnel.json`](../../examples/types/strat-funnel.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stage | `strat.Stage`, `strat.Tier`; props `value`, `pct`, `tone` | inverted conversion trapezoid with title/rate and automatic stage-to-stage drop-off neck badges using `var(--um-*)` skin tokens |
| Flow / Conversion | `strat.Flow`, `strat.Conversion` | routed connector between stages |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/strategy.js`): `lvp-mode` (mode must be one of loop, venn, pyramid or funnel); `lvp-items` (diagram should contain at least 2 elements).

**Layout & flow:** Deterministic inverted trapezoid geometry honoring `direction` and `grid` snapping. A stage is placed by its order, the first at the top. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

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
