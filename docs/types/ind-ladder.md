---
title: "PLC ladder logic"
description: "Vertical L1/L2 power rails with horizontal rungs of NO/NC contacts, timers, and output coils: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# PLC ladder logic

<p class="ex-lead">Vertical L1/L2 power rails with horizontal rungs of NO/NC contacts, timers, and output coils. A two-rung motor start/stop latch and warmup timer ladder program with I0.0/I0.1 contacts, TON timer, and Q0.0/Q0.1 coils. The page below opens on it, <a href="/umlimator/examples/types/ind-ladder.html#view=ladder" target="_self">Start/stop latch &amp; timer</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ind-ladder.html" title="PLC ladder logic, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ind-ladder.html" target="_self">Open full screen<span class="visually-hidden"> (PLC ladder logic)</span></a><a href="/umlimator/examples/types/ind-ladder.pdf" target="_self">PDF<span class="visually-hidden"> (PLC ladder logic)</span></a><a href="/umlimator/examples/types/ind-ladder.json" target="_self">Model<span class="visually-hidden"> (PLC ladder logic)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>L1 and L2 vertical power rails framing horizontal logic rungs</li>
<li>NO -| |-, NC -|/|-, TON timer block, and output coil -( )- symbols</li>
<li>PLC I/O addresses (I0.0, I0.1, T4:0, Q0.0, Q0.1)</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ind.ladder'`.

| Type | Values |
|---|---|
| `IndLadderElementType` | `ind.NOContact`, `ind.NCContact`, `ind.Timer`, `ind.Coil`, `ind.ResetCoil`, `uml.Comment` |
| `IndLadderLineType` | `ind.RungWire`, `ind.BranchWire`, `uml.CommentLink` |
| `ind.NOContact` | `rung`, `address` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ind-ladder.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/hw`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ind.ladder"` is a PLC ladder logic diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/hw` (or loaded on demand via `loadDiagramPack('ind.ladder')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ind-ladder.json`](../../examples/types/ind-ladder.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Contact & coil | `ind.NOContact`, `ind.NCContact`, `ind.Timer`, `ind.Coil`, `ind.ResetCoil` | vertical `L1`/`L2` power rails with horizontal rungs holding NO/NC contacts, timers, and output coils using `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Rung wire | `ind.RungWire`, `ind.BranchWire` | rung wiring between contacts and coils |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/hw.js`): `ladder-coil` (warns when ladder rungs lack an output coil).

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
