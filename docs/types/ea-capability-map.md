---
title: "Capability heatmap"
description: "Business capability heatmaps with maturity, heat and disposition: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Capability heatmap

<p class="ex-lead">Business capability heatmaps with maturity, heat and disposition. A bookshop capability map grouped by Commerce and Fulfilment domains, showing capability levels, maturity scores, heat tiers and investment status. The page below opens on it, <a href="/umlimator/examples/types/ea-capability-map.html#view=capabilities" target="_self">Capability heatmap</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ea-capability-map.html" title="Capability heatmap, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ea-capability-map.html" target="_self">Open full screen<span class="visually-hidden"> (Capability map)</span></a><a href="/umlimator/examples/types/ea-capability-map.pdf" target="_self">PDF<span class="visually-hidden"> (Capability map)</span></a><a href="/umlimator/examples/types/ea-capability-map.json" target="_self">Model<span class="visually-hidden"> (Capability map)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Capability groups owning child capabilities by parent</li>
<li>Maturity ratings (1..5), heat tiers (medium, high, critical) and status tags</li>
<li>A cross-domain capability dependency</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ea.capability-map'`.

| Type | Values |
|---|---|
| `EaCapabilityMapElementType` | `ea.CapabilityGroup`, `ea.Capability` |
| `EaCapabilityMapLineType` | `ea.Dependency` |
| `ea.CapabilityGroup` | `owner` |
| `ea.Capability` | `level`, `maturity`, `heat`, `status`, `owner` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ea-capability-map.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ea`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ea.capability-map"` is a capability heatmap. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ea` (or loaded on demand via `loadDiagramPack('ea.capability-map')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ea-capability-map.json`](../../examples/types/ea-capability-map.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Capability Domain | `ea.CapabilityGroup`; props `owner` | drawn as capability heatmap capability domain shape with `var(--um-*)` skin tokens |
| Capability | `ea.Capability`; props `level`, `maturity`, `heat`, `status`, `owner` | drawn as capability heatmap capability shape with `var(--um-*)` skin tokens |
| Dependency | `ea.Dependency` | routed connector styled for dependency |

Rules (`src/packs/ea.js`): `capability-maturity` (capability maturity is between 1 and 5); `capability-heat` (capability heat/criticality is low, medium, high or critical (or 0..1)); `capability-unique` (sibling capability names under the same parent are unique).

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
