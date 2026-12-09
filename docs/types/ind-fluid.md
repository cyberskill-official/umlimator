---
title: "Hydraulic & pneumatic circuit"
description: "ISO 1219 hydraulic and pneumatic circuits with spool valves, cylinders, pumps, and relief valves: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Hydraulic &amp; pneumatic circuit

<p class="ex-lead">ISO 1219 hydraulic and pneumatic circuits with spool valves, cylinders, pumps, and relief valves. An ISO 1219 hydraulic clamp circuit with reservoir, 160-bar pump, relief valve, 4/2 solenoid spool valve, and cylinder actuator. The page below opens on it, <a href="/umlimator/examples/types/ind-fluid.html#view=fluid" target="_self">ISO 1219 hydraulic clamp</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ind-fluid.html" title="Hydraulic &amp; pneumatic circuit, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ind-fluid.html" target="_self">Open full screen<span class="visually-hidden"> (Fluid power circuit)</span></a><a href="/umlimator/examples/types/ind-fluid.pdf" target="_self">PDF<span class="visually-hidden"> (Fluid power circuit)</span></a><a href="/umlimator/examples/types/ind-fluid.json" target="_self">Model<span class="visually-hidden"> (Fluid power circuit)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>ISO 1219 4/2 directional spool valve and piston cylinder symbols</li>
<li>Supply lines, pilot lines, pump source, and oil tank reservoir</li>
<li>Fault simulation highlighting pressure relief path</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ind.fluid'`.

| Type | Values |
|---|---|
| `IndFluidElementType` | `ind.PumpSource`, `ind.Reservoir`, `ind.SpoolValve`, `ind.ReliefValve`, `ind.Cylinder`, `uml.Comment` |
| `IndFluidLineType` | `ind.SupplyLine`, `ind.ReturnLine`, `ind.PilotLine`, `uml.CommentLink` |
| `ind.SpoolValve` | `ports`, `pressure` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ind-fluid.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/hw`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ind.fluid"` is an ISO 1219 hydraulic and pneumatic circuit diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/hw` (or loaded on demand via `loadDiagramPack('ind.fluid')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ind-fluid.json`](../../examples/types/ind-fluid.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Fluid element | `ind.PumpSource`, `ind.Reservoir`, `ind.SpoolValve`, `ind.ReliefValve`, `ind.Cylinder` | ISO 1219 spool valve boxes, piston cylinders, pumps, and reservoirs with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Fluid line | `ind.SupplyLine`, `ind.ReturnLine`, `ind.PilotLine` | solid supply/return lines and dashed pilot lines |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/hw.js`): `fluid-source` (warns when the circuit omits a pump or compressor source).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

### Left out

External non-standard extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m9a.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
