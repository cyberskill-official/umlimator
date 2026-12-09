---
title: "SysML v2 interconnection view"
description: "Nested part frames with directional boundary ports and item/interface flows: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# SysML v2 interconnection view

<p class="ex-lead">Nested part frames with directional boundary ports and item/interface flows. A battery subsystem interconnection view linking BMSController and CellModulePack through directional out/in ports and a CANBusLink interface. The page below opens on it, <a href="/umlimator/examples/types/sysml2-interconnection.html#view=interconnection" target="_self">Battery Subsystem Interconnection</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sysml2-interconnection.html" title="SysML v2 interconnection view, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sysml2-interconnection.html" target="_self">Open full screen<span class="visually-hidden"> (SysML v2 Interconnection View)</span></a><a href="/umlimator/examples/types/sysml2-interconnection.pdf" target="_self">PDF<span class="visually-hidden"> (SysML v2 Interconnection View)</span></a><a href="/umlimator/examples/types/sysml2-interconnection.json" target="_self">Model<span class="visually-hidden"> (SysML v2 Interconnection View)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Nested BatterySubsystem frame enclosing parts, directional ports and interfaces</li>
<li>Directional out and in port cards with flow direction badges</li>
<li>Binding (=), directed item Flow and InterfaceConn connectors</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sysml2.interconnection'`.

| Type | Values |
|---|---|
| `Sysml2InterconnectionElementType` | `sysml2.Part`, `sysml2.Port`, `sysml2.Interface`, `sysml2.Item`, `sysml2.Package` |
| `Sysml2InterconnectionLineType` | `sysml2.Flow`, `sysml2.Binding`, `sysml2.InterfaceConn`, `sysml2.Allocation` |
| `sysml2.Port` | `dir`, `item` |
| `sysml2.Part` | `type` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sysml2-interconnection.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.interconnection"` is a SysML v2 interconnection view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.interconnection')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-interconnection.json`](../../examples/types/sysml2-interconnection.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Part | `sysml2.Part`; props `type` | nested `«part»` boundary frame or part block with side port squares |
| Boundary port | `sysml2.Port`; props `dir`, `item` | directional boundary port card (`in`/`out`/`inout`) with directional arrow badge |
| Interface | `sysml2.Interface` | chamfered octagon interface block |
| Flow item | `sysml2.Item` | stadium flow item pill |
| Package | `sysml2.Package` | nested `«package»` boundary frame |
| Flow | `sysml2.Flow` | directed solid flow arrow |
| Binding (=) | `sysml2.Binding` | solid binding connector labeled `=` |
| Interface connector | `sysml2.InterfaceConn` | open-arrow interface link |
| Allocation | `sysml2.Allocation` | dashed allocation connector |

Rules (`src/packs/sysml2.js`): `ic-port-dir` (port direction must be `in`, `out`, or `inout` when specified).

**Layout & flow:** Deterministic layered layout with nested boundary containers honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

External non-standard connectors outside the listed element/line types are left as default flow links or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively.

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
