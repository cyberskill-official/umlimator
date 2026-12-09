---
title: "System Dynamics stock & flow"
description: "System Dynamics double-walled stock reservoirs, hourglass flow valves, cloud sources/sinks and causal +/- links: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# System Dynamics stock &amp; flow

<p class="ex-lead">System Dynamics double-walled stock reservoirs, hourglass flow valves, cloud sources/sinks and causal +/- links. A supply chain stock-and-flow loop tracking Finished Inventory between Production Rate and Shipment Rate valves with a balancing feedback loop. The page below opens on it, <a href="/umlimator/examples/types/sys-stock-flow.html#view=stock-flow" target="_self">Supply Chain Stock &amp; Flow</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sys-stock-flow.html" title="System Dynamics stock &amp; flow, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sys-stock-flow.html" target="_self">Open full screen<span class="visually-hidden"> (System Dynamics Stock &amp; Flow)</span></a><a href="/umlimator/examples/types/sys-stock-flow.pdf" target="_self">PDF<span class="visually-hidden"> (System Dynamics Stock &amp; Flow)</span></a><a href="/umlimator/examples/types/sys-stock-flow.json" target="_self">Model<span class="visually-hidden"> (System Dynamics Stock &amp; Flow)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Double-walled Finished Inventory stock reservoir with proportional level gauge</li>
<li>Hourglass Production Rate and Shipment Rate flow valves on heavy material pipes</li>
<li>Wavy Source/Sink clouds, Inventory Gap auxiliary and Balancing Loop marker with +/- causal links</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sys.stock-flow'`.

| Type | Values |
|---|---|
| `SysStockFlowElementType` | `sys.Stock`, `sys.FlowValve`, `sys.Auxiliary`, `sys.SourceSink`, `sys.LoopMarker` |
| `SysStockFlowLineType` | `sys.MaterialFlow`, `sys.InfoLink`, `sys.DelayLink` |
| `sys.Stock` | `initial`, `unit`, `level` |
| `sys.FlowValve` | `rate` |
| `sys.LoopMarker` | `polarity` |
| `sys.InfoLink` | `polarity` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sys-stock-flow.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sys.stock-flow"` is a System Dynamics stock & flow diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sys.stock-flow')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sys-stock-flow.json`](../../examples/types/sys-stock-flow.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stock reservoir | `sys.Stock`; props `initial`, `unit`, `level` | double-walled reservoir box with proportional fill-level bar |
| Flow valve | `sys.FlowValve`; props `rate` | hourglass bowtie valve with T-stem handle |
| Auxiliary variable | `sys.Auxiliary`; props `rate` | circular converter node with inner dashed ring |
| Source / sink | `sys.SourceSink` | wavy cloud boundary node |
| Loop marker | `sys.LoopMarker`; props `polarity` | circular reinforcing/balancing (`R`/`B`) loop arc indicator |
| Material flow | `sys.MaterialFlow` | heavy flow pipe arrow |
| Causal info link | `sys.InfoLink`; props `polarity` | dashed causal link annotated with `+` or `-` |
| Delay link | `sys.DelayLink` | dotted delayed causal link |

Rules (`src/packs/sysml2.js`): `sd-polarity` (info link polarity must be `+` or `-` when specified).

**Layout & flow:** Deterministic layered layout honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Continuous ODE numerical simulation solvers are out of scope; the diagram visualizes structure, rates, and loop circulation motion. Styling uses `var(--um-*)` CSS custom properties exclusively.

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
