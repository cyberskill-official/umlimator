---
title: "UpSet set-intersection chart"
description: "Set-membership dot matrix paired with marginal set-size and intersection-cardinality bars: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# UpSet set-intersection chart

<p class="ex-lead">Set-membership dot matrix paired with marginal set-size and intersection-cardinality bars. An UpSet chart analyzing enterprise feature overlaps across SSO Auth, Audit Log, GraphQL API, and RBAC Policy. The page below opens on it, <a href="/umlimator/examples/types/chart-upset.html#view=upset" target="_self">Enterprise feature overlaps</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-upset.html" title="UpSet set-intersection chart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-upset.html" target="_self">Open full screen<span class="visually-hidden"> (UpSet intersection matrix)</span></a><a href="/umlimator/examples/types/chart-upset.pdf" target="_self">PDF<span class="visually-hidden"> (UpSet intersection matrix)</span></a><a href="/umlimator/examples/types/chart-upset.json" target="_self">Model<span class="visually-hidden"> (UpSet intersection matrix)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Left horizontal set-size bars for SSO Auth, Audit Log, GraphQL API, and RBAC Policy</li>
<li>Top vertical cardinality bars for each multi-set intersection</li>
<li>Connected membership dots linking active sets in the bottom matrix</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.upset'`.

| Type | Values |
|---|---|
| `ChartUpsetElementType` | `chart.Set`, `chart.Intersection` |
| `ChartUpsetLineType` | none |
| `chart.Set` | `size` |
| `chart.Intersection` | `sets`, `size` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-upset.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.upset"` is an UpSet set-intersection chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts2` (or loaded on demand via `loadDiagramPack('chart.upset')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-upset.json`](../../examples/types/chart-upset.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Set | `chart.Set`; props `size` | horizontal set-size bar aligned with matrix row |
| Intersection | `chart.Intersection`; props `sets`, `size` | vertical cardinality bar over connected membership dots |

Rules (`src/packs/charts2.js`): `upset-sets` (UpSet intersections must reference existing sets with non-negative sizes).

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

Every drawn node carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m7.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
