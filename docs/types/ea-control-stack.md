---
title: "Governance & security control stack"
description: "Layered security and compliance controls mapped to frameworks: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Governance &amp; security control stack

<p class="ex-lead">Layered security and compliance controls mapped to frameworks. A layered security control stack mapping identity, network and audit controls to SOC 2 and ISO 27001 frameworks with coverage status. The page below opens on it, <a href="/umlimator/examples/types/ea-control-stack.html#view=control-stack" target="_self">Governance control stack</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ea-control-stack.html" title="Governance &amp; security control stack, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ea-control-stack.html" target="_self">Open full screen<span class="visually-hidden"> (Control stack)</span></a><a href="/umlimator/examples/types/ea-control-stack.pdf" target="_self">PDF<span class="visually-hidden"> (Control stack)</span></a><a href="/umlimator/examples/types/ea-control-stack.json" target="_self">Model<span class="visually-hidden"> (Control stack)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Ordered control layers stacked vertically</li>
<li>Controls with controlId, framework, coverage and automation indicators</li>
<li>Policies linked to controls via Enforces and Mitigates edges</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ea.control-stack'`.

| Type | Values |
|---|---|
| `EaControlStackElementType` | `ea.ControlLayer`, `ea.Control`, `ea.Policy` |
| `EaControlStackLineType` | `ea.Enforces`, `ea.Mitigates` |
| `ea.ControlLayer` | `order`, `domain` |
| `ea.Control` | `controlId`, `framework`, `coverage`, `automated` |
| `ea.Policy` | `framework`, `coverage` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ea-control-stack.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ea`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ea.control-stack"` is a governance & security control stack. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ea` (or loaded on demand via `loadDiagramPack('ea.control-stack')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ea-control-stack.json`](../../examples/types/ea-control-stack.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Control Layer | `ea.ControlLayer`; props `order`, `domain` | drawn as governance & security control stack control layer shape with `var(--um-*)` skin tokens |
| Control | `ea.Control`; props `controlId`, `framework`, `coverage`, `automated` | drawn as governance & security control stack control shape with `var(--um-*)` skin tokens |
| Policy | `ea.Policy`; props `framework`, `coverage` | drawn as governance & security control stack policy shape with `var(--um-*)` skin tokens |
| Enforces | `ea.Enforces` | routed connector styled for enforces |
| Mitigates | `ea.Mitigates` | routed connector styled for mitigates |

Rules (`src/packs/ea.js`): `control-coverage` (control coverage is full, partial or planned); `control-layer` (every control sits inside a control layer when layers exist).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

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
