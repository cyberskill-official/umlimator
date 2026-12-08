---
title: "Wardley map"
description: "Value-chain visibility vs evolution maps with inertia and evolution arrows: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Wardley map

<p class="ex-lead">Value-chain visibility vs evolution maps with inertia and evolution arrows. A Wardley map of the bookshop platform from Shopper need through Storefront, Shop API (with inertia) and Cloud Compute. The page below opens on it, <a href="/umlimator/examples/types/strat-wardley.html#view=wardley" target="_self">Bookshop Wardley map</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-wardley.html" title="Wardley map, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-wardley.html" target="_self">Open full screen<span class="visually-hidden"> (Wardley map)</span></a><a href="/umlimator/examples/types/strat-wardley.pdf" target="_self">PDF<span class="visually-hidden"> (Wardley map)</span></a><a href="/umlimator/examples/types/strat-wardley.json" target="_self">Model<span class="visually-hidden"> (Wardley map)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Genesis -&gt; Custom -&gt; Product -&gt; Commodity horizontal evolution axis</li>
<li>Vertical visibility axis from UserNeed down to utility Compute</li>
<li>Inertia bar on Shop API and value-chain dependency lines</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.wardley'`.

| Type | Values |
|---|---|
| `StratWardleyElementType` | `strat.UserNeed`, `strat.Component`, `strat.Anchor`, `uml.Comment` |
| `StratWardleyLineType` | `strat.Dependency`, `strat.Evolution`, `uml.CommentLink` |
| `strat.Component` | `evolution`, `visibility`, `inertia`, `evolveTo` |
| `strat.UserNeed` | `evolution`, `visibility` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-wardley.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.wardley"` is a wardley map. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.wardley')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-wardley.json`](../../examples/types/strat-wardley.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| User need | `strat.UserNeed`; props `evolution`, `visibility` | drawn as Wardley map user need shape with `var(--um-*)` skin tokens |
| Component | `strat.Component`; props `evolution`, `visibility`, `inertia`, `evolveTo` | drawn as Wardley map component shape with `var(--um-*)` skin tokens |
| Anchor | `strat.Anchor` | drawn as Wardley map anchor shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as Wardley map comment shape with `var(--um-*)` skin tokens |
| Dependency | `strat.Dependency` | routed connector styled for dependency |
| Evolution | `strat.Evolution` | routed connector styled for evolution |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/strategy.js`): `wardley-range` (evolution and visibility must be numbers between 0 and 1); `wardley-ends` (dependencies connect elements present on the map); `wardley-self` (a component should not depend on itself).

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
