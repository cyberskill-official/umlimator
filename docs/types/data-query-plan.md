---
title: "SQL physical query execution plan"
description: "Physical execution DAGs for scans, joins, aggregates, and proportional operator cost bars: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# SQL physical query execution plan

<p class="ex-lead">Physical execution DAGs for scans, joins, aggregates, and proportional operator cost bars. A physical SQL query plan joining filtered orders SeqScan and idx_cust_tier IndexScan via HashJoin into GroupAggregate and Limit 10. The page below opens on it, <a href="/umlimator/examples/types/data-query-plan.html#view=query-plan" target="_self">Physical SQL query plan</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/data-query-plan.html" title="SQL physical query execution plan, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/data-query-plan.html" target="_self">Open full screen<span class="visually-hidden"> (SQL query execution plan)</span></a><a href="/umlimator/examples/types/data-query-plan.pdf" target="_self">PDF<span class="visually-hidden"> (SQL query execution plan)</span></a><a href="/umlimator/examples/types/data-query-plan.json" target="_self">Model<span class="visually-hidden"> (SQL query execution plan)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Physical operator cards (SeqScan, IndexScan, HashJoin, Aggregate, Limit)</li>
<li>Proportional cost meter bars highlighting bottleneck operators</li>
<li>Estimated row-count TupleFlow edges and interactive trace controls</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'data.query-plan'`.

| Type | Values |
|---|---|
| `QueryPlanElementType` | `qp.SeqScan`, `qp.IndexScan`, `qp.HashJoin`, `qp.MergeJoin`, `qp.NestedLoop`, `qp.Sort`, `qp.Aggregate`, `qp.Limit`, `qp.Exchange` |
| `QueryPlanLineType` | `qp.TupleFlow`, `qp.Broadcast` |
| `QueryPlanProps` | `cost`, `rows`, `relation`, `filter` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/data-query-plan.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.query-plan"` is a **SQL physical query execution plan DAG** (scan, join, sort, aggregate, limit, and exchange operators with relation/predicate tags, row/cost badges, and proportional operator cost bars). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data`. The example is [`examples/types/data-query-plan.json`](../../examples/types/data-query-plan.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Scan operators | `qp.SeqScan`, `qp.IndexScan` | operator cards with relation, predicate, row count, and proportional cost bar |
| Join operators | `qp.HashJoin`, `qp.MergeJoin`, `qp.NestedLoop` | join cards with filter condition and cost meter |
| Pipeline operators | `qp.Sort`, `qp.Aggregate`, `qp.Limit`, `qp.Exchange` | operator cards with bottleneck highlight on high-cost stages |
| Tuple flow | `qp.TupleFlow`, `qp.Broadcast`; props `rows` | directed tuple-stream arrows labeled with estimated row counts |

Rules (`src/packs/data.js`): `qp-cost-nonneg` (operator cost and row estimates are finite non-negative numbers); `qp-root-operator` (operators connect into an execution plan).

**Layout & flow:** Deterministic operator DAG layout honoring `direction`, `grid` snapping, `view.layout` pins, `stableFrom`, and `trace` motion controls.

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
