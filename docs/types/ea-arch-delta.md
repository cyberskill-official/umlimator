---
title: "Architecture modernization delta"
description: "As-is vs to-be modernization delta with retain, modernize, introduce and decommission states: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Architecture modernization delta

<p class="ex-lead">As-is vs to-be modernization delta with retain, modernize, introduce and decommission states. A strangler-fig modernization plan showing a decommissioned monolith, a modernized API gateway, an introduced microservice and a retained database. The page below opens on it, <a href="/umlimator/examples/types/ea-arch-delta.html#view=arch-delta" target="_self">Modernization delta</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ea-arch-delta.html" title="Architecture modernization delta, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ea-arch-delta.html" target="_self">Open full screen<span class="visually-hidden"> (Architecture delta)</span></a><a href="/umlimator/examples/types/ea-arch-delta.pdf" target="_self">PDF<span class="visually-hidden"> (Architecture delta)</span></a><a href="/umlimator/examples/types/ea-arch-delta.json" target="_self">Model<span class="visually-hidden"> (Architecture delta)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>System, service and data nodes tagged by delta state (decommission, modernize, introduce, retain)</li>
<li>Transition phases (before, transition, after)</li>
<li>Delta flows showing retired, new and retained edges</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ea.arch-delta'`.

| Type | Values |
|---|---|
| `EaArchDeltaElementType` | `ea.Zone`, `ea.SystemNode`, `ea.ServiceNode`, `ea.DataNode` |
| `EaArchDeltaLineType` | `ea.DeltaFlow` |
| `ea.Zone` | `state` |
| `ea.SystemNode` | `state`, `phase`, `target` |
| `ea.ServiceNode` | `state`, `phase`, `target` |
| `ea.DataNode` | `state`, `phase` |
| `ea.DeltaFlow` | `state` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ea-arch-delta.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ea`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ea.arch-delta"` is a architecture modernization delta. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ea` (or loaded on demand via `loadDiagramPack('ea.arch-delta')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ea-arch-delta.json`](../../examples/types/ea-arch-delta.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Zone | `ea.Zone`; props `state` | drawn as architecture modernization delta zone shape with `var(--um-*)` skin tokens |
| System node | `ea.SystemNode`; props `state`, `phase`, `target` | drawn as architecture modernization delta system node shape with `var(--um-*)` skin tokens |
| Service node | `ea.ServiceNode`; props `state`, `phase`, `target` | drawn as architecture modernization delta service node shape with `var(--um-*)` skin tokens |
| Data node | `ea.DataNode`; props `state`, `phase` | drawn as architecture modernization delta data node shape with `var(--um-*)` skin tokens |
| Delta Flow | `ea.DeltaFlow`; props `state` | routed connector styled for delta flow |

Rules (`src/packs/ea.js`): `delta-state` (delta state is retain, modernize, introduce or decommission); `delta-retired-flow` (a decommissioned node does not originate new flows).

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
