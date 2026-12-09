---
title: "Dimensional star & snowflake schema"
description: "Warehouse Fact, Dimension, Outrigger, and Bridge schemas with crow's-foot joins: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Dimensional star &amp; snowflake schema

<p class="ex-lead">Warehouse Fact, Dimension, Outrigger, and Bridge schemas with crow's-foot joins. A retail warehouse star and snowflake schema centering on fact_sales joined to dim_date, dim_customer, dim_product, and normalized dim_category outrigger. The page below opens on it, <a href="/umlimator/examples/types/data-dimensional.html#view=dimensional" target="_self">Retail star &amp; snowflake schema</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/data-dimensional.html" title="Dimensional star &amp; snowflake schema, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/data-dimensional.html" target="_self">Open full screen<span class="visually-hidden"> (Dimensional star &amp; snowflake)</span></a><a href="/umlimator/examples/types/data-dimensional.pdf" target="_self">PDF<span class="visually-hidden"> (Dimensional star &amp; snowflake)</span></a><a href="/umlimator/examples/types/data-dimensional.json" target="_self">Model<span class="visually-hidden"> (Dimensional star &amp; snowflake)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Central FactTable with grain tag, foreign keys, and quantitative measure rows</li>
<li>Conformed DimensionTable and snowflake OutriggerTable cards with SCD metadata</li>
<li>Crow's-foot FactJoin and dashed SnowflakeJoin connectors</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'data.dimensional'`.

| Type | Values |
|---|---|
| `DimElementType` | `data.Schema`, `data.FactTable`, `data.DimensionTable`, `data.OutriggerTable`, `data.BridgeTable` |
| `DimLineType` | `data.FactJoin`, `data.SnowflakeJoin`, `data.BridgeJoin` |
| `DimProps` | `grain` (`data.FactTable`), `scd` (`1`/`2`/`3`/`6` on `data.DimensionTable`), column `primaryKey`, `foreignKey`, `measure` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/data-dimensional.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.dimensional"` is a **dimensional star or snowflake warehouse schema** (central Fact table with grain and measures radiating to conformed Dimension, Outrigger, and Bridge tables with crow's-foot PK/FK joins). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.dimensional')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/data-dimensional.json`](../../examples/types/data-dimensional.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Schema | `data.Schema` | container enclosing dimensional warehouse tables |
| Fact table | `data.FactTable`; props `grain` | chamfered central table with star tag, grain line, FK and measure rows |
| Dimension table | `data.DimensionTable`; props `scd` | octagonal dimension table with PK and descriptive attribute rows |
| Outrigger table | `data.OutriggerTable` | normalized snowflake sub-dimension table |
| Bridge table | `data.BridgeTable` | many-to-many bridge table |
| Fact / Snowflake / Bridge joins | `data.FactJoin`, `data.SnowflakeJoin`, `data.BridgeJoin` | crow's-foot many-to-one connectors (dashed for snowflake outriggers) |

Rules (`src/packs/data.js`): `dim-fact-present` (dimensional schema includes a Fact table); `dim-join-target` (dimension and outrigger tables join into the star/snowflake schema).

**Layout & flow:** Deterministic star/snowflake layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `hierarchy-unfold` story tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
