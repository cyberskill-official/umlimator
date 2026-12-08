---
title: "Physical SQL database schema"
description: "Physical SQL DDL tables, column datatypes, indexes, constraints and row-level foreign keys (see Conceptual & logical ER for Crow's Foot modeling): one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Physical SQL database schema

<p class="ex-lead">Physical SQL DDL tables, column datatypes, indexes, constraints and row-level foreign keys (see Conceptual &amp; logical ER for Crow's Foot modeling). A physical PostgreSQL DDL schema for customers and orders with primary keys, unique btree indexes and row-level typed foreign-key references (distinct from conceptual &amp; logical <code>er</code> modeling). The page below opens on it, <a href="/umlimator/examples/types/data-db-schema.html#view=db-schema" target="_self">Physical SQL schema</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/data-db-schema.html" title="Physical SQL database schema, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/data-db-schema.html" target="_self">Open full screen<span class="visually-hidden"> (Physical SQL schema)</span></a><a href="/umlimator/examples/types/data-db-schema.pdf" target="_self">PDF<span class="visually-hidden"> (Physical SQL schema)</span></a><a href="/umlimator/examples/types/data-db-schema.json" target="_self">Model<span class="visually-hidden"> (Physical SQL schema)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Physical SQL tables holding typed Column and Index members</li>
<li>Primary key, unique and foreign key column flags</li>
<li>ForeignKey edge naming source/target columns and ON DELETE behavior</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'data.db-schema'`.

| Type | Values |
|---|---|
| `DataDbSchemaElementType` | `data.Schema`, `data.Table`, `data.View`, `data.MaterializedView` |
| `DataDbSchemaLineType` | `data.ForeignKey`, `data.ViewSource` |
| `data.Column` | `dataType`, `primaryKey`, `foreignKey`, `references`, `unique`, `nullable` |
| `data.Index` | `method`, `unique` |
| `data.Constraint` | `kind`, `expression` |
| `data.ForeignKey` | `fromColumn`, `toColumn`, `onDelete` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/data-db-schema.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.db-schema"` is a **physical SQL database schema** (SQL datatypes, `NOT NULL` / `UNIQUE` / `INDEX` markers, and row-level FK column ports). For conceptual & logical Crow's Foot / IDEF1X entity-relationship modeling, see [`er`](./er.md#conformance). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.db-schema')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/data-db-schema.json`](../../examples/types/data-db-schema.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Schema | `data.Schema` | drawn as physical database schema schema shape with `var(--um-*)` skin tokens |
| Table | `data.Table` | drawn as physical database schema table shape with `var(--um-*)` skin tokens |
| View | `data.View` | drawn as physical database schema view shape with `var(--um-*)` skin tokens |
| Materialized view | `data.MaterializedView` | drawn as physical database schema materialized view shape with `var(--um-*)` skin tokens |
| Foreign Key | `data.ForeignKey`; props `fromColumn`, `toColumn`, `onDelete` | routed connector styled for foreign key |
| View Source | `data.ViewSource` | routed connector styled for view source |

Rules (`src/packs/data.js`): `sql-pk` (physical tables declare a primary key column); `sql-column-unique` (column names are unique within a table); `sql-fk-target` (foreign key references resolve to a known table or column).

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
