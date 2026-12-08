---
title: "IT current-state landscape"
description: "Current-state IT landscape with TIME lifecycle tiers and flows: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# IT current-state landscape

<p class="ex-lead">Current-state IT landscape with TIME lifecycle tiers and flows. A bookshop IT landscape showing applications, databases, external providers and legacy systems tagged by Gartner TIME lifecycle. The page below opens on it, <a href="/umlimator/examples/types/ea-it-state.html#view=it-state" target="_self">IT current-state landscape</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ea-it-state.html" title="IT current-state landscape, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ea-it-state.html" target="_self">Open full screen<span class="visually-hidden"> (IT current-state)</span></a><a href="/umlimator/examples/types/ea-it-state.pdf" target="_self">PDF<span class="visually-hidden"> (IT current-state)</span></a><a href="/umlimator/examples/types/ea-it-state.json" target="_self">Model<span class="visually-hidden"> (IT current-state)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Domain box grouping core sales applications and databases</li>
<li>TIME lifecycle badges: invest, tolerate and eliminate</li>
<li>Integration flows and data feeds with protocol labels</li>
<li>External system and legacy system with required owner</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ea.it-state'`.

| Type | Values |
|---|---|
| `EaItStateElementType` | `ea.Domain`, `ea.Application`, `ea.Platform`, `ea.Database`, `ea.Integration`, `ea.ExternalSystem`, `ea.LegacySystem` |
| `EaItStateLineType` | `ea.IntegrationFlow`, `ea.DataFeed` |
| `ea.Domain` | `owner` |
| `ea.Application` | `lifecycle`, `tech`, `owner` |
| `ea.Platform` | `lifecycle`, `tech` |
| `ea.Database` | `lifecycle`, `tech` |
| `ea.Integration` | `tech` |
| `ea.ExternalSystem` | `owner` |
| `ea.LegacySystem` | `lifecycle`, `owner` |
| `ea.IntegrationFlow` | `protocol` |
| `ea.DataFeed` | `protocol` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ea-it-state.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ea`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ea.it-state"` is a it current-state landscape. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ea` (or loaded on demand via `loadDiagramPack('ea.it-state')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ea-it-state.json`](../../examples/types/ea-it-state.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Domain | `ea.Domain`; props `owner` | drawn as IT current-state landscape domain shape with `var(--um-*)` skin tokens |
| Application | `ea.Application`; props `lifecycle`, `tech`, `owner` | drawn as IT current-state landscape application shape with `var(--um-*)` skin tokens |
| Platform | `ea.Platform`; props `lifecycle`, `tech` | drawn as IT current-state landscape platform shape with `var(--um-*)` skin tokens |
| Database | `ea.Database`; props `lifecycle`, `tech` | drawn as IT current-state landscape database shape with `var(--um-*)` skin tokens |
| Integration | `ea.Integration`; props `tech` | drawn as IT current-state landscape integration shape with `var(--um-*)` skin tokens |
| External system | `ea.ExternalSystem`; props `owner` | drawn as IT current-state landscape external system shape with `var(--um-*)` skin tokens |
| Legacy system | `ea.LegacySystem`; props `lifecycle`, `owner` | drawn as IT current-state landscape legacy system shape with `var(--um-*)` skin tokens |
| Integration Flow | `ea.IntegrationFlow`; props `protocol` | routed connector styled for integration flow |
| Data Feed | `ea.DataFeed`; props `protocol` | routed connector styled for data feed |

Rules (`src/packs/ea.js`): `it-lifecycle` (application lifecycle uses TIME values (invest, tolerate, migrate, eliminate)); `it-legacy-owner` (legacy or eliminate-tier systems name an owner).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `stableFrom` pins.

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
