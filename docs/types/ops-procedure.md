---
title: "Procedure & stage framework"
description: "Ordered procedural stages, automated steps, gates and rollback paths: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Procedure &amp; stage framework

<p class="ex-lead">Ordered procedural stages, automated steps, gates and rollback paths. A production release SOP structured into Pre-flight stage with automated checks, an approval gate, Canary Rollout and a rollback edge. The page below opens on it, <a href="/umlimator/examples/types/ops-procedure.html#view=procedure" target="_self">Production release SOP</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ops-procedure.html" title="Procedure &amp; stage framework, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ops-procedure.html" target="_self">Open full screen<span class="visually-hidden"> (Procedure / SOP)</span></a><a href="/umlimator/examples/types/ops-procedure.pdf" target="_self">PDF<span class="visually-hidden"> (Procedure / SOP)</span></a><a href="/umlimator/examples/types/ops-procedure.json" target="_self">Model<span class="visually-hidden"> (Procedure / SOP)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Stage frame holding ordered steps and an approval gate</li>
<li>Step numbers, automation flags and gate approvers</li>
<li>Forward Next flows and dashed Rollback abort path</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ops.procedure'`.

| Type | Values |
|---|---|
| `OpsProcedureElementType` | `ops.Stage`, `ops.Step`, `ops.Gate`, `ops.Checkpoint` |
| `OpsProcedureLineType` | `ops.Next`, `ops.Branch`, `ops.Rollback` |
| `ops.Stage` | `order`, `gate` |
| `ops.Step` | `stepNumber`, `owner`, `duration`, `automated`, `rollback` |
| `ops.Gate` | `owner` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ops-procedure.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ops.procedure"` is a procedure & stage framework. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ops` (or loaded on demand via `loadDiagramPack('ops.procedure')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ops-procedure.json`](../../examples/types/ops-procedure.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stage | `ops.Stage`; props `order`, `gate` | drawn as procedure & stage framework stage shape with `var(--um-*)` skin tokens |
| Step | `ops.Step`; props `stepNumber`, `owner`, `duration`, `automated`, `rollback` | drawn as procedure & stage framework step shape with `var(--um-*)` skin tokens |
| Gate | `ops.Gate`; props `owner` | drawn as procedure & stage framework gate shape with `var(--um-*)` skin tokens |
| Checkpoint | `ops.Checkpoint` | drawn as procedure & stage framework checkpoint shape with `var(--um-*)` skin tokens |
| Next Step | `ops.Next` | routed connector styled for next step |
| Branch | `ops.Branch` | routed connector styled for branch |
| Rollback | `ops.Rollback` | routed connector styled for rollback |

Rules (`src/packs/ops.js`): `procedure-stage-empty` (each procedure stage holds at least one step); `procedure-gate-owner` (approval gates name an owner or criteria).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `stableFrom` pins.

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
