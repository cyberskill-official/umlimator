---
title: "Facility & datacenter floorplan"
description: "Architectural data center room walls, door swings, cold/hot aisles, racks, CRAC and PDU: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Facility &amp; datacenter floorplan

<p class="ex-lead">Architectural data center room walls, door swings, cold/hot aisles, racks, CRAC and PDU. A 24m x 16m data hall showing double-line room walls, mantrap door swing arc, CRAC cooling supply, cold aisle containment, rack row and PDU feed. The page below opens on it, <a href="/umlimator/examples/types/infra-floorplan.html#view=dc-floor" target="_self">Data hall floorplan</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/infra-floorplan.html" title="Facility &amp; datacenter floorplan, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/infra-floorplan.html" target="_self">Open full screen<span class="visually-hidden"> (DC floorplan)</span></a><a href="/umlimator/examples/types/infra-floorplan.pdf" target="_self">PDF<span class="visually-hidden"> (DC floorplan)</span></a><a href="/umlimator/examples/types/infra-floorplan.json" target="_self">Model<span class="visually-hidden"> (DC floorplan)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Architectural double-line Data Hall room perimeter with dimension ticks</li>
<li>Mantrap door swing arc, CRAC cooling unit and cold aisle airflow corridor</li>
<li>Compute rack row bay partitions fed by A+B PDU power distribution</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'infra.floorplan'`.

| Type | Values |
|---|---|
| `FloorplanElementType` | `dc.Room`, `dc.Aisle`, `dc.RackRow`, `dc.Rack`, `dc.CRAC`, `dc.PDU`, `dc.UPS`, `dc.Door` |
| `FloorplanLineType` | `dc.Airflow`, `dc.PowerFeed`, `dc.FiberTrunk` |
| `FloorplanProps` | `widthM`, `depthM`, `aisle` (`cold`, `hot`), `racks`, `kw`, `tons` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/infra-floorplan.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"infra.floorplan"` is a facility and data center floorplan diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('infra.floorplan')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/infra-floorplan.json`](../../examples/types/infra-floorplan.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Room | `dc.Room`; props `widthM`, `depthM` | architectural double-line wall container with dimension ticks |
| Door | `dc.Door` | architectural door leaf and quarter-circle swing arc |
| Aisle | `dc.Aisle`; props `aisle` (`cold`, `hot`) | thermal containment aisle corridor with airflow indicator |
| Rack Row / Rack | `dc.RackRow`, `dc.Rack`; props `racks`, `kw` | rack bay partitions with front intake accent bar |
| CRAC | `dc.CRAC`; props `tons` | cooling unit with fan/coil glyph and tonnage label |
| PDU / UPS | `dc.PDU`, `dc.UPS`; props `kw` | electrical distribution unit with power accent symbol |
| Connectors | `dc.Airflow`, `dc.PowerFeed`, `dc.FiberTrunk` | routed airflow, power feed, and fiber trunk paths |

Rules (`src/packs/cloudext.js`): `floorplan-cooling` (floorplans with racks include at least one CRAC unit); `floorplan-power` (floorplans with racks include PDU or UPS distribution).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the floorplan subset fall back to plain `Rack Row` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `topology-pulse` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
