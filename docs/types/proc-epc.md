---
title: "Event-Driven Process Chain (EPC)"
description: "Alternating hexagonal Events, stadium Functions, and circular AND/OR/XOR connectors: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Event-Driven Process Chain (EPC)

<p class="ex-lead">Alternating hexagonal Events, stadium Functions, and circular AND/OR/XOR connectors. An invoice processing EPC chain alternating hexagonal Events and stadium Functions across an XOR match connector with Accounts Payable org assignment. The page below opens on it, <a href="/umlimator/examples/types/proc-epc.html#view=epc" target="_self">Invoice processing EPC chain</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/proc-epc.html" title="Event-Driven Process Chain (EPC), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/proc-epc.html" target="_self">Open full screen<span class="visually-hidden"> (Event-Driven Process Chain)</span></a><a href="/umlimator/examples/types/proc-epc.pdf" target="_self">PDF<span class="visually-hidden"> (Event-Driven Process Chain)</span></a><a href="/umlimator/examples/types/proc-epc.json" target="_self">Model<span class="visually-hidden"> (Event-Driven Process Chain)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Elongated hexagonal Event triggers and rounded stadium Function nodes</li>
<li>Circular logical connector nodes displaying AND, OR, and XOR operators</li>
<li>Alternating control-flow validation and dashed OrgUnit association</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'proc.epc'`.

| Type | Values |
|---|---|
| `EpcElementType` | `epc.Event`, `epc.Function`, `epc.And`, `epc.Or`, `epc.Xor`, `epc.OrgUnit`, `epc.DataObject` |
| `EpcLineType` | `epc.ControlFlow`, `epc.OrgAssign`, `epc.DataLink` |
| `EpcProps` | `system` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/proc-epc.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.epc"` is an **Event-Driven Process Chain (EPC)** (hexagonal Events, rounded stadium Functions, circular AND/OR/XOR logic connectors, Organizational Units, and Data Objects). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-epc.json`](../../examples/types/proc-epc.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Event | `epc.Event` | elongated hexagonal event card |
| Function | `epc.Function`; props `system` | rounded stadium activity card |
| Logic Connectors | `epc.And`, `epc.Or`, `epc.Xor` | circular connector nodes with `∧`, `∨`, and `×` symbols |
| OrgUnit / DataObject | `epc.OrgUnit`, `epc.DataObject` | side organizational unit and folded data artifact badges |
| Links | `epc.ControlFlow`, `epc.OrgAssign`, `epc.DataLink` | solid control flow arrows and dashed org/data associations |

Rules (`src/packs/proc.js`): `epc-alternation` (Events and Functions alternate along control flow); `epc-start-end-event` (EPC chain includes at least one Event).

**Layout & flow:** Deterministic alternating chain layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `packet-flow` tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
