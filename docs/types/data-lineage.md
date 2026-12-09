---
title: "Column-level data lineage"
description: "Upstream sources, SQL/dbt transforms, targets, and column-to-column curved splines: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Column-level data lineage

<p class="ex-lead">Upstream sources, SQL/dbt transforms, targets, and column-to-column curved splines. A column-level revenue lineage graph tracing raw_orders through stg_orders dbt transformations into mart_daily_revenue and Net Revenue KPI. The page below opens on it, <a href="/umlimator/examples/types/data-lineage.html#view=lineage" target="_self">Column-level revenue lineage</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/data-lineage.html" title="Column-level data lineage, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/data-lineage.html" target="_self">Open full screen<span class="visually-hidden"> (Column-level data lineage)</span></a><a href="/umlimator/examples/types/data-lineage.pdf" target="_self">PDF<span class="visually-hidden"> (Column-level data lineage)</span></a><a href="/umlimator/examples/types/data-lineage.json" target="_self">Model<span class="visually-hidden"> (Column-level data lineage)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Source, TransformJob, Target, and MetricAsset cards with column port dots</li>
<li>Curved cubic-Bezier column-to-column lineage splines between mapped columns</li>
<li>Interactive upstream-to-downstream column trace motion controls</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'data.lineage'`.

| Type | Values |
|---|---|
| `LineageElementType` | `data.SourceDataset`, `data.TransformJob`, `data.TargetDataset`, `data.MetricAsset` |
| `LineageLineType` | `data.ColumnLineage`, `data.TableLineage`, `data.MetricFeed` |
| `LineageProps` | `engine`, `model`, `fromColumn`, `toColumn`, `mappings: [{ from, to }]` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/data-lineage.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.lineage"` is a **column-level data lineage graph** (upstream source datasets, SQL/dbt transformation jobs, downstream target tables, and metric assets with column-level port dots and curved cubic-Bezier column-to-column splines). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.lineage')`). The example is [`examples/types/data-lineage.json`](../../examples/types/data-lineage.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Source dataset | `data.SourceDataset` | dataset table card with column port dots |
| Transform job | `data.TransformJob`; props `engine`, `model` | transformation table card with SQL/dbt metadata and column ports |
| Target dataset | `data.TargetDataset` | downstream target table with column port dots |
| Metric asset | `data.MetricAsset` | KPI/BI metric consumer card |
| Column / Table / Metric lineage | `data.ColumnLineage`, `data.TableLineage`, `data.MetricFeed`; props `fromColumn`, `toColumn`, `mappings` | directed lineage edges plus curved column-to-column Bezier splines |

Rules (`src/packs/data.js`): `lineage-column-ref` (column lineage references known columns when declared); `lineage-acyclic` (data lineage forms an acyclic DAG).

**Layout & flow:** Deterministic left-to-right or top-down DAG layout honoring `direction`, `grid` snapping, `view.layout` pins, `stableFrom`, and interactive `trace` motion controls.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `packet-flow` trace tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
