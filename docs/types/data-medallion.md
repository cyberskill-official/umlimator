---
title: "Lakehouse medallion architecture"
description: "Bronze, silver and gold lakehouse stages with data quality policies: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Lakehouse medallion architecture

<p class="ex-lead">Bronze, silver and gold lakehouse stages with data quality policies. A bookshop analytics lakehouse progressing from Kafka clickstream through bronze raw events, silver clean sessions with a quality policy, to gold daily revenue. The page below opens on it, <a href="/umlimator/examples/types/data-medallion.html#view=medallion" target="_self">Lakehouse medallion</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/data-medallion.html" title="Lakehouse medallion architecture, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/data-medallion.html" target="_self">Open full screen<span class="visually-hidden"> (Lakehouse medallion)</span></a><a href="/umlimator/examples/types/data-medallion.pdf" target="_self">PDF<span class="visually-hidden"> (Lakehouse medallion)</span></a><a href="/umlimator/examples/types/data-medallion.json" target="_self">Model<span class="visually-hidden"> (Lakehouse medallion)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Source, Bronze, Silver and Gold tables progressing left to right</li>
<li>Table formats (Delta, Iceberg), owners and SLAs</li>
<li>Data QualityPolicy enforcing checks with quarantine behavior</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'data.medallion'`.

| Type | Values |
|---|---|
| `DataMedallionElementType` | `data.Zone`, `data.Source`, `data.BronzeTable`, `data.SilverTable`, `data.GoldTable`, `data.QualityPolicy` |
| `DataMedallionLineType` | `data.Ingests`, `data.Transforms`, `data.EnforcesQuality`, `data.Publishes` |
| `data.Zone` | `tier` |
| `data.BronzeTable` | `format`, `owner` |
| `data.SilverTable` | `format`, `sla` |
| `data.GoldTable` | `format`, `sla` |
| `data.QualityPolicy` | `rules`, `onFail` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/data-medallion.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.medallion"` is a lakehouse medallion architecture. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.medallion')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/data-medallion.json`](../../examples/types/data-medallion.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Zone | `data.Zone`; props `tier` | drawn as lakehouse medallion architecture zone shape with `var(--um-*)` skin tokens |
| Source | `data.Source` | drawn as lakehouse medallion architecture source shape with `var(--um-*)` skin tokens |
| Bronze table | `data.BronzeTable`; props `format`, `owner` | drawn as lakehouse medallion architecture bronze table shape with `var(--um-*)` skin tokens |
| Silver table | `data.SilverTable`; props `format`, `sla` | drawn as lakehouse medallion architecture silver table shape with `var(--um-*)` skin tokens |
| Gold table | `data.GoldTable`; props `format`, `sla` | drawn as lakehouse medallion architecture gold table shape with `var(--um-*)` skin tokens |
| Quality policy | `data.QualityPolicy`; props `rules`, `onFail` | drawn as lakehouse medallion architecture quality policy shape with `var(--um-*)` skin tokens |
| Ingests | `data.Ingests` | routed connector styled for ingests |
| Transforms | `data.Transforms` | routed connector styled for transforms |
| Enforces quality | `data.EnforcesQuality` | routed connector styled for enforces quality |
| Publishes | `data.Publishes` | routed connector styled for publishes |

Rules (`src/packs/data.js`): `medallion-direction` (lakehouse data flows forward from Source -> Bronze -> Silver -> Gold); `medallion-quality` (Silver and Gold tables have a linked quality policy or upstream transform).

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
