---
title: "PERT / CPM schedule network"
description: "PERT/CPM activity networks with three-point estimates and slack: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# PERT / CPM schedule network

<p class="ex-lead">PERT/CPM activity networks with three-point estimates and slack. A launch PERT/CPM network computing expected durations from optimistic, most-likely and pessimistic estimates across parallel paths. The page below opens on it, <a href="/umlimator/examples/types/ops-schedule-network.html#view=pert" target="_self">Launch PERT network</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ops-schedule-network.html" title="PERT / CPM schedule network, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ops-schedule-network.html" target="_self">Open full screen<span class="visually-hidden"> (PERT / CPM)</span></a><a href="/umlimator/examples/types/ops-schedule-network.pdf" target="_self">PDF<span class="visually-hidden"> (PERT / CPM)</span></a><a href="/umlimator/examples/types/ops-schedule-network.json" target="_self">Model<span class="visually-hidden"> (PERT / CPM)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Start and End milestones bounding parallel activity paths</li>
<li>PERT three-point estimates (O/M/P) and critical path identification</li>
<li>Precedence edges forming an acyclic schedule DAG</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ops.schedule-network'`.

| Type | Values |
|---|---|
| `OpsScheduleNetworkElementType` | `ops.StartMilestone`, `ops.Activity`, `ops.EndMilestone` |
| `OpsScheduleNetworkLineType` | `ops.Precedence` |
| `ops.Activity` | `duration`, `optimistic`, `mostLikely`, `pessimistic` |
| `ops.Precedence` | `lag` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ops-schedule-network.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ops.schedule-network"` is a pert / cpm schedule network. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ops` (or loaded on demand via `loadDiagramPack('ops.schedule-network')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ops-schedule-network.json`](../../examples/types/ops-schedule-network.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Start Milestone | `ops.StartMilestone` | drawn as PERT / CPM schedule network start milestone shape with `var(--um-*)` skin tokens |
| Activity | `ops.Activity`; props `duration`, `optimistic`, `mostLikely`, `pessimistic` | drawn as PERT / CPM schedule network activity shape with `var(--um-*)` skin tokens |
| End Milestone | `ops.EndMilestone` | drawn as PERT / CPM schedule network end milestone shape with `var(--um-*)` skin tokens |
| Precedence | `ops.Precedence`; props `lag` | routed connector styled for precedence |

Rules (`src/packs/ops.js`): `pert-cycle` (schedule network must be a DAG); `pert-estimates` (PERT estimates satisfy Optimistic <= Most Likely <= Pessimistic).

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
