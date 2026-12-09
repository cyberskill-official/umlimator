---
title: "IDEF0 functional modeling (ICOM)"
description: "Stepped diagonal A-node Function boxes with strict 4-side Input/Control/Output/Mechanism routing: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# IDEF0 functional modeling (ICOM)

<p class="ex-lead">Stepped diagonal A-node Function boxes with strict 4-side Input/Control/Output/Mechanism routing. A CNC machining IDEF0 model stepping diagonally from A1 Machine Housing to A2 Inspect &amp; Certify with left Inputs, top Controls, bottom Mechanisms, and right Outputs. The page below opens on it, <a href="/umlimator/examples/types/proc-idef0.html#view=idef0" target="_self">CNC machining IDEF0 ICOM</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/proc-idef0.html" title="IDEF0 functional modeling (ICOM), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/proc-idef0.html" target="_self">Open full screen<span class="visually-hidden"> (IDEF0 (ICOM))</span></a><a href="/umlimator/examples/types/proc-idef0.pdf" target="_self">PDF<span class="visually-hidden"> (IDEF0 (ICOM))</span></a><a href="/umlimator/examples/types/proc-idef0.json" target="_self">Model<span class="visually-hidden"> (IDEF0 (ICOM))</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Stepped diagonal Function boxes numbered A1 and A2</li>
<li>Strict 4-side ICOM routing: Left Input, Top Control, Bottom Mechanism, Right Output</li>
<li>IDEF0 node-number and ICOM side completeness validation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'proc.idef0'`.

| Type | Values |
|---|---|
| `Idef0ElementType` | `idef0.Function`, `idef0.Input`, `idef0.Control`, `idef0.Mechanism`, `idef0.Output` |
| `Idef0LineType` | `idef0.InputArrow`, `idef0.ControlArrow`, `idef0.MechanismArrow`, `idef0.OutputArrow`, `idef0.CallArrow` |
| `Idef0Props` | `nodeNumber` (e.g. `A1`, `A2`) |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/proc-idef0.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.idef0"` is an **IDEF0 functional ICOM diagram** (stepped diagonal Function boxes labeled `A1`, `A2`, ... with strict 4-side ICOM arrow routing: Left Input, Top Control, Bottom Mechanism, and Right Output). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-idef0.json`](../../examples/types/proc-idef0.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Function | `idef0.Function`; props `nodeNumber` | sharp rectangular A-node box with 4-side ICOM port indicators |
| ICOM Nodes | `idef0.Input`, `idef0.Control`, `idef0.Mechanism`, `idef0.Output` | dashed-border ICOM role boxes positioned on their respective sides |
| ICOM Arrows | `idef0.InputArrow`, `idef0.ControlArrow`, `idef0.MechanismArrow`, `idef0.OutputArrow`, `idef0.CallArrow` | orthogonal arrows entering Left (Input), Top (Control), Bottom (Mechanism), and exiting Right (Output) |

Rules (`src/packs/proc.js`): `idef0-icom-sides` (functions have at least one Control or Output arrow); `idef0-node-number` (function node numbers follow `A1`, `A2`, ... notation).

**Layout & flow:** Stepped diagonal A-box layout with strict 4-side ICOM routing honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `packet-flow` ICOM tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
