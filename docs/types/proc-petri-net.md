---
title: "Petri net (places, transitions & tokens)"
description: "Bipartite Place/Transition nets with discrete token dots, timed bars, and inhibitor arcs: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Petri net (places, transitions &amp; tokens)

<p class="ex-lead">Bipartite Place/Transition nets with discrete token dots, timed bars, and inhibitor arcs. An order fulfillment Petri net modeling Orders Ready tokens, Hold Flag inhibitor arc, Allocate Stock transition, Packed place, and Dispatch timed transition. The page below opens on it, <a href="/umlimator/examples/types/proc-petri-net.html#view=petri-net" target="_self">Order fulfillment Petri net</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/proc-petri-net.html" title="Petri net (places, transitions &amp; tokens), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/proc-petri-net.html" target="_self">Open full screen<span class="visually-hidden"> (Petri net)</span></a><a href="/umlimator/examples/types/proc-petri-net.pdf" target="_self">PDF<span class="visually-hidden"> (Petri net)</span></a><a href="/umlimator/examples/types/proc-petri-net.json" target="_self">Model<span class="visually-hidden"> (Petri net)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Circular Places rendering discrete token dots and double-ring SinkPlace</li>
<li>Thick solid Transition bars and hollow-accented TimedTransition nodes</li>
<li>Bipartite validation and hollow-circle InhibitorArc markers</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'proc.petri-net'`.

| Type | Values |
|---|---|
| `PetriElementType` | `petri.Place`, `petri.SinkPlace`, `petri.Transition`, `petri.TimedTransition` |
| `PetriLineType` | `petri.Arc`, `petri.InhibitorArc`, `petri.ResetArc` |
| `PetriProps` | `tokens` (integer >= 0), `weight` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/proc-petri-net.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.petri-net"` is a **Place/Transition Petri Net** (circular Places displaying discrete token dots, double-ring Sink Places, thick solid Transition bars, Timed Transitions, directed weighted Arcs, and hollow-circle Inhibitor Arcs). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-petri-net.json`](../../examples/types/proc-petri-net.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Place / Sink Place | `petri.Place`, `petri.SinkPlace`; props `tokens` | circular place (double-ring for sink) with discrete token dots or count |
| Transition / Timed | `petri.Transition`, `petri.TimedTransition` | thick solid rectangular transition bar (hollow-accented for timed) |
| Arcs | `petri.Arc`, `petri.InhibitorArc`, `petri.ResetArc`; props `weight` | weighted arrow, hollow-circle inhibitor tip, and dashed reset arc |

Rules (`src/packs/proc.js`): `petri-bipartite` (arcs connect Place to Transition or Transition to Place); `petri-tokens-nonneg` (token markings are non-negative integers).

**Layout & flow:** Deterministic bipartite net layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `state-transition` firing tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
