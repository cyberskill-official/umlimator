---
title: "P&ID (Piping & Instrumentation)"
description: "Process piping and instrumentation diagrams with vessels, pumps, valves, and ISA loop bubbles: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# P&amp;ID (Piping &amp; Instrumentation)

<p class="ex-lead">Process piping and instrumentation diagrams with vessels, pumps, valves, and ISA loop bubbles. An ISA-5.1 reactor feed flow control loop with Feed Tank, Pump, FIC-202 controller, Control Valve, and Preheater. The page below opens on it, <a href="/umlimator/examples/types/ind-pid.html#view=pid" target="_self">ISA-5.1 flow control P&amp;ID</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ind-pid.html" title="P&amp;ID (Piping &amp; Instrumentation), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ind-pid.html" target="_self">Open full screen<span class="visually-hidden"> (P&amp;ID (ISA-5.1))</span></a><a href="/umlimator/examples/types/ind-pid.pdf" target="_self">PDF<span class="visually-hidden"> (P&amp;ID (ISA-5.1))</span></a><a href="/umlimator/examples/types/ind-pid.json" target="_self">Model<span class="visually-hidden"> (P&amp;ID (ISA-5.1))</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>ISA-5.1 vessel, pump, valve, and heat-exchanger symbols</li>
<li>Solid process pipes and dashed 4-20mA / 3-15psi instrument signal lines</li>
<li>Fault simulation highlighting alarm instrumentation and valve</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ind.pid'`.

| Type | Values |
|---|---|
| `IndPidElementType` | `ind.Vessel`, `ind.Pump`, `ind.Valve`, `ind.HeatExchanger`, `ind.Instrument`, `ind.Sensor`, `uml.Comment` |
| `IndPidLineType` | `ind.ProcessPipe`, `ind.SignalLine`, `ind.PneumaticLine`, `uml.CommentLink` |
| `ind.Instrument` | `tag` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ind-pid.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/hw`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ind.pid"` is an ISA-5.1 Piping & Instrumentation Diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/hw` (or loaded on demand via `loadDiagramPack('ind.pid')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ind-pid.json`](../../examples/types/ind-pid.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Process & instrument | `ind.Vessel`, `ind.Pump`, `ind.Valve`, `ind.HeatExchanger`, `ind.Instrument`, `ind.Sensor` | ISA-5.1 equipment and instrument symbols via `TYPED_SHAPES.pidSymbol` and `ind.valve`/`ind.pump` glyphs with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Pipe & signal | `ind.ProcessPipe`, `ind.SignalLine`, `ind.PneumaticLine` | solid process pipes and dashed instrument signal lines |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/hw.js`): `pid-tag` (warns when instruments or valves omit an ISA-5.1 loop tag).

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
