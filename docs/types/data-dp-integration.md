---
title: "Data product integration hub"
description: "Enterprise data products, ingestion pipelines, catalogs and consumers: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Data product integration hub

<p class="ex-lead">Enterprise data products, ingestion pipelines, catalogs and consumers. A commerce data mesh hub ingesting ERP changes into an Orders Data Product governed by a Data Catalog contract and served to BI consumers. The page below opens on it, <a href="/umlimator/examples/types/data-dp-integration.html#view=dp-hub" target="_self">Data product hub</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/data-dp-integration.html" title="Data product integration hub, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/data-dp-integration.html" target="_self">Open full screen<span class="visually-hidden"> (Data product hub)</span></a><a href="/umlimator/examples/types/data-dp-integration.pdf" target="_self">PDF<span class="visually-hidden"> (Data product hub)</span></a><a href="/umlimator/examples/types/data-dp-integration.json" target="_self">Model<span class="visually-hidden"> (Data product hub)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>SourceSystem feeding an IngestionPipeline into a DataProduct</li>
<li>DataProduct declaring domain, SLA and owner</li>
<li>Catalog schema contract and Consumer SQL API link</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'data.dp-integration'`.

| Type | Values |
|---|---|
| `DataDpIntegrationElementType` | `data.SourceSystem`, `data.IngestionPipeline`, `data.DataProduct`, `data.Catalog`, `data.Consumer` |
| `DataDpIntegrationLineType` | `data.Stream`, `data.Batch`, `data.API`, `data.Contract` |
| `data.DataProduct` | `domain`, `sla`, `owner`, `contract` |
| `data.SourceSystem` | `owner` |
| `data.Consumer` | `owner` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/data-dp-integration.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.dp-integration"` is a data product integration hub. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.dp-integration')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/data-dp-integration.json`](../../examples/types/data-dp-integration.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Source system | `data.SourceSystem`; props `owner` | drawn as data product integration hub source system shape with `var(--um-*)` skin tokens |
| Ingestion pipeline | `data.IngestionPipeline` | drawn as data product integration hub ingestion pipeline shape with `var(--um-*)` skin tokens |
| Data product | `data.DataProduct`; props `domain`, `sla`, `owner`, `contract` | drawn as data product integration hub data product shape with `var(--um-*)` skin tokens |
| Catalog | `data.Catalog` | drawn as data product integration hub catalog shape with `var(--um-*)` skin tokens |
| Consumer | `data.Consumer`; props `owner` | drawn as data product integration hub consumer shape with `var(--um-*)` skin tokens |
| Stream | `data.Stream` | routed connector styled for stream |
| Batch | `data.Batch` | routed connector styled for batch |
| API | `data.API` | routed connector styled for api |
| Contract | `data.Contract` | routed connector styled for contract |

Rules (`src/packs/data.js`): `dp-contract` (every Data Product declares an owner or SLA); `dp-flow` (sources and consumers connect to the integration hub).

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
