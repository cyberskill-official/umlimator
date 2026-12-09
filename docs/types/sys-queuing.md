---
title: "Queuing network (M/M/c)"
description: "Open-fronted buffered queues, circular server nodes (mu), probabilistic routers and overload fault simulation: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Queuing network (M/M/c)

<p class="ex-lead">Open-fronted buffered queues, circular server nodes (mu), probabilistic routers and overload fault simulation. An API checkout queuing network routing 180 req/s arrivals through an Ingress Buffer, 3-server Workers pool and Cache Hit? router to HTTP 200 or DB Queue. The page below opens on it, <a href="/umlimator/examples/types/sys-queuing.html#view=queuing" target="_self">API Worker &amp; DB Queuing Network</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sys-queuing.html" title="Queuing network (M/M/c), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sys-queuing.html" target="_self">Open full screen<span class="visually-hidden"> (Queuing Network (M/M/c))</span></a><a href="/umlimator/examples/types/sys-queuing.pdf" target="_self">PDF<span class="visually-hidden"> (Queuing Network (M/M/c))</span></a><a href="/umlimator/examples/types/sys-queuing.json" target="_self">Model<span class="visually-hidden"> (Queuing Network (M/M/c))</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Open-fronted FIFO and M/M/1 queue buffers with vertical slot bars and utilization gauges</li>
<li>Circular Workers server node (mu=75 c=3) with radial utilization arc</li>
<li>Arrival chevron, probabilistic Router diamond, feedback retry loop and Fault simulation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sys.queuing'`.

| Type | Values |
|---|---|
| `SysQueuingElementType` | `sys.Arrival`, `sys.Queue`, `sys.Server`, `sys.Router`, `sys.Sink` |
| `SysQueuingLineType` | `sys.ArrivalFlow`, `sys.ServiceFlow`, `sys.RouteFlow`, `sys.FeedbackFlow` |
| `sys.Arrival` | `rate` |
| `sys.Queue` | `rho`, `discipline` |
| `sys.Server` | `mu`, `servers`, `rho` |
| `sys.RouteFlow` | `prob` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sys-queuing.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sys.queuing"` is a queuing network (M/M/c). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sys.queuing')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sys-queuing.json`](../../examples/types/sys-queuing.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Arrival source | `sys.Arrival`; props `rate` | chevron arrival block showing arrival rate `λ` |
| Buffered queue | `sys.Queue`; props `rho`, `discipline` | open-fronted buffer tray with slot bars and utilization gauge |
| Server | `sys.Server`; props `mu`, `servers`, `rho` | circular server node `(μ)` with radial utilization arc |
| Router | `sys.Router` | diamond probabilistic routing fork |
| Departure sink | `sys.Sink` | chamfered octagon sink block |
| Arrival / Service flow | `sys.ArrivalFlow`, `sys.ServiceFlow` | directed solid flow arrow |
| Route / Feedback flow | `sys.RouteFlow`, `sys.FeedbackFlow`; props `prob` | solid route or dashed retry feedback arrow |

Rules (`src/packs/sysml2.js`): `queuing-rate` (arrival rate, service rate (`mu`), and utilization (`rho`) must be positive finite numbers).

**Layout & flow:** Deterministic layered layout honoring `direction`, `grid` snapping, and `view.layout` pins, with interactive `fault` bottleneck overload highlighting.

### Left out

Transient discrete-event Monte Carlo sampling is left to external solvers; the diagram visualizes steady-state `λ`, `μ`, `c`, `ρ`, and queue bottleneck behavior. Styling uses `var(--um-*)` CSS custom properties exclusively.

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
