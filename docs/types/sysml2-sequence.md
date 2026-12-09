---
title: "SysML v2 sequence view"
description: "Part and actor lifelines with activation bars, sync/async/reply messages and combined loop/alt fragments: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# SysML v2 sequence view

<p class="ex-lead">Part and actor lifelines with activation bars, sync/async/reply messages and combined loop/alt fragments. An EV charging handshake sequence between Driver, ChargerEVSE, OnboardCharger and BatteryBMS wrapped in a while SOC &lt; 80% loop fragment. The page below opens on it, <a href="/umlimator/examples/types/sysml2-sequence.html#view=sequence" target="_self">EV Charging Handshake Sequence</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sysml2-sequence.html" title="SysML v2 sequence view, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sysml2-sequence.html" target="_self">Open full screen<span class="visually-hidden"> (SysML v2 Sequence View)</span></a><a href="/umlimator/examples/types/sysml2-sequence.pdf" target="_self">PDF<span class="visually-hidden"> (SysML v2 Sequence View)</span></a><a href="/umlimator/examples/types/sysml2-sequence.json" target="_self">Model<span class="visually-hidden"> (SysML v2 Sequence View)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>ActorLifeline and PartLifeline headers with dashed vertical axes</li>
<li>Synchronous, asynchronous and dashed reply messages with activation bars</li>
<li>Pentagon-tabbed loop CombinedFragment framing iterative charging messages</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sysml2.sequence'`.

| Type | Values |
|---|---|
| `Sysml2SequenceElementType` | `sysml2.PartLifeline`, `sysml2.ActorLifeline`, `sysml2.CombinedFragment` |
| `Sysml2SequenceLineType` | `sysml2.Message` |
| `sysml2.Message` | `sort` |
| `sysml2.CombinedFragment` | `operator`, `covers`, `fromMsg`, `toMsg` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sysml2-sequence.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.sequence"` is a SysML v2 sequence view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.sequence')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-sequence.json`](../../examples/types/sysml2-sequence.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Part lifeline | `sysml2.PartLifeline` | `«part»` header box with dashed vertical lifeline stem and activation bars |
| Actor lifeline | `sysml2.ActorLifeline` | silhouette actor header with dashed vertical lifeline stem |
| Combined fragment | `sysml2.CombinedFragment`; props `operator`, `covers`, `fromMsg`, `toMsg` | pentagon-tabbed `loop` / `alt` / `opt` / `par` interaction frame |
| Message | `sysml2.Message`; props `sort` | horizontal/self message arrow styled by `sync`, `async`, `reply`, or `event` |

Rules (`src/packs/sysml2.js`): `seq-message-ends` (every sequence message must connect two lifelines in the view); `seq-sort` (message sort must be `sync`, `async`, `reply`, or `event`).

**Layout & flow:** Deterministic ordered lifeline columns and sequential top-to-bottom message rows honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Time-constraint rulers across messages are omitted; use `uml.timing` for metric timing rulers. Styling uses `var(--um-*)` CSS custom properties exclusively.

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
