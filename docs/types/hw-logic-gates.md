---
title: "Digital logic circuit"
description: "IEEE/ANSI logic gate schematics with flip-flop clock triangles and logic level indicators: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Digital logic circuit

<p class="ex-lead">IEEE/ANSI logic gate schematics with flip-flop clock triangles and logic level indicators. A gated D flip-flop circuit combining Input pins, AND/NOT/OR ANSI gates, and a D flip-flop register. The page below opens on it, <a href="/umlimator/examples/types/hw-logic-gates.html#view=logic-gates" target="_self">Gated D flip-flop circuit</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/hw-logic-gates.html" title="Digital logic circuit, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/hw-logic-gates.html" target="_self">Open full screen<span class="visually-hidden"> (Digital logic circuit)</span></a><a href="/umlimator/examples/types/hw-logic-gates.pdf" target="_self">PDF<span class="visually-hidden"> (Digital logic circuit)</span></a><a href="/umlimator/examples/types/hw-logic-gates.json" target="_self">Model<span class="visually-hidden"> (Digital logic circuit)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>IEEE/ANSI gate geometry for AND, OR, and NOT gates</li>
<li>D flip-flop block with D, Q, Q' pins and clock triangle</li>
<li>Binary logic level badges (0/1) on inputs and gates</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'hw.logic-gates'`.

| Type | Values |
|---|---|
| `HwLogicGatesElementType` | `hw.Input`, `hw.AndGate`, `hw.OrGate`, `hw.NandGate`, `hw.NorGate`, `hw.XorGate`, `hw.NotGate`, `hw.FlipFlop`, `hw.Output`, `uml.Comment` |
| `HwLogicGatesLineType` | `hw.Wire`, `hw.Bus`, `hw.Clock`, `uml.CommentLink` |
| `hw.AndGate` | `level`, `kind` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/hw-logic-gates.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/hw`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"hw.logic-gates"` is an IEEE/ANSI digital logic circuit diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/hw` (or loaded on demand via `loadDiagramPack('hw.logic-gates')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/hw-logic-gates.json`](../../examples/types/hw-logic-gates.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Gate & register | `hw.Input`, `hw.Output`, `hw.AndGate`, `hw.OrGate`, `hw.NandGate`, `hw.NorGate`, `hw.XorGate`, `hw.NotGate`, `hw.FlipFlop` | IEEE/ANSI gate geometry via `TYPED_SHAPES.gatePath`, flip-flop clock triangles, and logic level badges with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Signal wire | `hw.Wire`, `hw.Bus`, `hw.Clock` | routed signal/bus/clock connector |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/hw.js`): `logic-level` (signal logic level must be `0`, `1`, or `X`).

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
