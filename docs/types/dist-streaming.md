---
title: "Event streaming partitions & consumers"
description: "Partitioned streaming topics, offset lanes, producers and consumer group lag: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Event streaming partitions &amp; consumers

<p class="ex-lead">Partitioned streaming topics, offset lanes, producers and consumer group lag. An orders.events topic with P0 and P1 offset lanes fed by Order Service and consumed by billing-workers consumer instances. The page below opens on it, <a href="/umlimator/examples/types/dist-streaming.html#view=kafka-stream" target="_self">Partitioned streaming consumers</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/dist-streaming.html" title="Event streaming partitions &amp; consumers, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/dist-streaming.html" target="_self">Open full screen<span class="visually-hidden"> (Event streaming)</span></a><a href="/umlimator/examples/types/dist-streaming.pdf" target="_self">PDF<span class="visually-hidden"> (Event streaming)</span></a><a href="/umlimator/examples/types/dist-streaming.json" target="_self">Model<span class="visually-hidden"> (Event streaming)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Topic frame enclosing Partition P0 and P1 offset block lanes</li>
<li>Consumer Group boundary with per-consumer lag counter badges</li>
<li>Keyed Produces and parallel Consumes edges across partitions</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'dist.streaming'`.

| Type | Values |
|---|---|
| `StreamingElementType` | `stream.Producer`, `stream.Topic`, `stream.Partition`, `stream.ConsumerGroup`, `stream.Consumer` |
| `StreamingLineType` | `stream.Produces`, `stream.Assigns`, `stream.Consumes`, `stream.DLQ` |
| `StreamingProps` | `partitions`, `offset`, `lag`, `key`, `group` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/dist-streaming.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"dist.streaming"` is an event streaming partitions & consumer groups diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('dist.streaming')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/dist-streaming.json`](../../examples/types/dist-streaming.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Producer | `stream.Producer` | chevron producer card emitting keyed records |
| Topic / Consumer Group | `stream.Topic`, `stream.ConsumerGroup`; props `partitions` | container frames grouping partitions and consumer instances |
| Partition | `stream.Partition`; props `offset`, `lag` | offset lane strip with numbered block cells and lag badge |
| Consumer | `stream.Consumer`; props `lag`, `group` | chamfer consumer card with group and lag pill |
| Connectors | `stream.Produces`, `stream.Assigns`, `stream.Consumes`, `stream.DLQ` | partition write, rebalance assignment, read, and DLQ connectors |

Rules (`src/packs/devops.js`): `stream-lag-warn` (warns when partition or consumer lag exceeds 100).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the streaming subset fall back to plain `Consumer` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `packet-flow` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
