---
title: "Electronic circuit schematic"
description: "Electronic circuit schematics with zigzag resistors, capacitors, inductors, diodes, and VCC/GND rails: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Electronic circuit schematic

<p class="ex-lead">Electronic circuit schematics with zigzag resistors, capacitors, inductors, diodes, and VCC/GND rails. An RC low-pass filter and LED driver connecting a 5V VCC rail through resistor R1, capacitor C1, and diode D1 to GND. The page below opens on it, <a href="/umlimator/examples/types/hw-schematic.html#view=schematic" target="_self">RC filter &amp; LED schematic</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/hw-schematic.html" title="Electronic circuit schematic, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/hw-schematic.html" target="_self">Open full screen<span class="visually-hidden"> (Electronic schematic)</span></a><a href="/umlimator/examples/types/hw-schematic.pdf" target="_self">PDF<span class="visually-hidden"> (Electronic schematic)</span></a><a href="/umlimator/examples/types/hw-schematic.json" target="_self">Model<span class="visually-hidden"> (Electronic schematic)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>IEEE zigzag resistor, parallel-plate capacitor, and diode symbols</li>
<li>VCC power rail and 3-bar GND ground reference symbols</li>
<li>Component value labels (1kOhm, 100nF) on passive parts</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'hw.schematic'`.

| Type | Values |
|---|---|
| `HwSchematicElementType` | `hw.VCC`, `hw.Resistor`, `hw.Capacitor`, `hw.Inductor`, `hw.Diode`, `hw.IC`, `hw.GND`, `uml.Comment` |
| `HwSchematicLineType` | `hw.Net`, `hw.PowerNet`, `uml.CommentLink` |
| `hw.Resistor` | `value` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/hw-schematic.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/hw`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"hw.schematic"` is an electronic circuit schematic. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/hw` (or loaded on demand via `loadDiagramPack('hw.schematic')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/hw-schematic.json`](../../examples/types/hw-schematic.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Component | `hw.VCC`, `hw.Resistor`, `hw.Capacitor`, `hw.Inductor`, `hw.Diode`, `hw.IC`, `hw.GND` | IEEE zigzag resistor, capacitor plates, inductor coils, diode symbol, IC pinout, and VCC/GND rails with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Electrical net | `hw.Net`, `hw.PowerNet` | orthogonal net wire |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/hw.js`): `schematic-value` (warns when passive components omit their `value` prop).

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
