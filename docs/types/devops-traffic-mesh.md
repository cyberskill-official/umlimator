---
title: "Canary & traffic split mesh"
description: "Canary, blue/green weighted traffic splitting and shadow mirroring: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Canary &amp; traffic split mesh

<p class="ex-lead">Canary, blue/green weighted traffic splitting and shadow mirroring. An Envoy ingress VirtualService splitting 90% traffic to Checkout Stable and 10% to Checkout Canary while mirroring shadow requests. The page below opens on it, <a href="/umlimator/examples/types/devops-traffic-mesh.html#view=canary-mesh" target="_self">Canary 90/10 traffic split</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/devops-traffic-mesh.html" title="Canary &amp; traffic split mesh, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/devops-traffic-mesh.html" target="_self">Open full screen<span class="visually-hidden"> (Traffic split mesh)</span></a><a href="/umlimator/examples/types/devops-traffic-mesh.pdf" target="_self">PDF<span class="visually-hidden"> (Traffic split mesh)</span></a><a href="/umlimator/examples/types/devops-traffic-mesh.json" target="_self">Model<span class="visually-hidden"> (Traffic split mesh)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Ingress and VirtualService Splitter routing weighted 90% and 10% backend splits</li>
<li>Proportional traffic gauge bars inside Stable and Canary service cards</li>
<li>Dashed async Shadow traffic mirror and interactive Trace mode</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'devops.traffic-mesh'`.

| Type | Values |
|---|---|
| `TrafficMeshElementType` | `mesh.Ingress`, `mesh.Splitter`, `mesh.Service`, `mesh.Pod`, `mesh.Shadow` |
| `TrafficMeshLineType` | `mesh.Routes`, `mesh.Split`, `mesh.Mirror` |
| `TrafficMeshProps` | `version`, `weight`, `replicas`, `slo` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/devops-traffic-mesh.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"devops.traffic-mesh"` is a canary, blue/green & traffic split mesh diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('devops.traffic-mesh')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/devops-traffic-mesh.json`](../../examples/types/devops-traffic-mesh.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Ingress / Splitter | `mesh.Ingress`, `mesh.Splitter` | stadium ingress and hex traffic weight splitter |
| Service / Pod | `mesh.Service`, `mesh.Pod`; props `version`, `weight`, `replicas` | chamfer/octagon backend cards with proportional split gauge bar |
| Shadow | `mesh.Shadow` | dashed folded-doc shadow mirror receiver |
| Connectors | `mesh.Routes`, `mesh.Split`, `mesh.Mirror`; props `weight` | weighted traffic paths and dashed async mirror edge |

Rules (`src/packs/devops.js`): `mesh-split-sum` (outbound `mesh.Split` weights from a Splitter sum to 100%).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the traffic mesh subset fall back to plain `Service` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, interactive `trace` simulation, and `packet-flow` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
