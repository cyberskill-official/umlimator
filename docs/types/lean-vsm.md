---
title: "Lean Value Stream Mapping (VSM)"
description: "Rother & Shook VSM with C/T & C/O data boxes, inventory triangles, and VA/NVA ladder: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Lean Value Stream Mapping (VSM)

<p class="ex-lead">Rother &amp; Shook VSM with C/T &amp; C/O data boxes, inventory triangles, and VA/NVA ladder. A current-state Lean Value Stream Map tracking steel coils through Stamping and Weld &amp; Coat with inventory buffers, EDI info flows, and VA/NVA timeline ladder. The page below opens on it, <a href="/umlimator/examples/types/lean-vsm.html#view=vsm" target="_self">Current-state Value Stream Map</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/lean-vsm.html" title="Lean Value Stream Mapping (VSM), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/lean-vsm.html" target="_self">Open full screen<span class="visually-hidden"> (Lean Value Stream Map)</span></a><a href="/umlimator/examples/types/lean-vsm.pdf" target="_self">PDF<span class="visually-hidden"> (Lean Value Stream Map)</span></a><a href="/umlimator/examples/types/lean-vsm.json" target="_self">Model<span class="visually-hidden"> (Lean Value Stream Map)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Process boxes with attached C/T, C/O, uptime, and operator count Data Boxes</li>
<li>Inventory triangles with NVA wait days and sawtooth Supplier/Customer roofs</li>
<li>Bottom sawtooth Lead-Time vs Value-Added timeline ladder with VA% summary</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'lean.vsm'`.

| Type | Values |
|---|---|
| `VsmElementType` | `vsm.Supplier`, `vsm.Customer`, `vsm.ProductionControl`, `vsm.Process`, `vsm.Inventory`, `vsm.Supermarket`, `vsm.Ship` |
| `VsmLineType` | `vsm.PushFlow`, `vsm.PullFlow`, `vsm.InfoFlow`, `vsm.ElectronicInfo` |
| `VsmProps` | `ct`, `co`, `uptime`, `operators`, `qty`, `waitDays`, `schedule` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/lean-vsm.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"lean.vsm"` is a **Rother & Shook Lean Value Stream Map** (sawtooth Supplier/Customer factory profiles, Process boxes with attached `C/T`, `C/O`, and `Uptime` Data Boxes, Inventory triangles, Production Control, Push/Pull/Electronic info flows, and a bottom sawtooth Lead-Time vs Value-Added timeline ladder). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/lean-vsm.json`](../../examples/types/lean-vsm.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Supplier / Customer | `vsm.Supplier`, `vsm.Customer`; props `schedule` | sawtooth-roof factory cards |
| Production control | `vsm.ProductionControl`; props `schedule` | MRP/ERP scheduling box |
| Process box | `vsm.Process`; props `ct`, `co`, `uptime`, `operators` | process box with attached Data Box metrics |
| Inventory / Supermarket | `vsm.Inventory`, `vsm.Supermarket`; props `qty`, `waitDays` | inventory triangle with wait days |
| Shipment | `vsm.Ship` | chevron transport stage |
| Flows | `vsm.PushFlow`, `vsm.PullFlow`, `vsm.InfoFlow`, `vsm.ElectronicInfo` | push, dashed pull, and electronic information arrows |

Rules (`src/packs/proc.js`): `vsm-cycle-time` (process cycle time and changeover are non-negative); `vsm-value-stream` (stream connects material or info nodes).

**Layout & flow:** Deterministic Rother & Shook stream layout with bottom VA/NVA sawtooth timeline ladder, honoring `direction`, `grid` snapping, `view.layout` pins, `stableFrom`, and `compare` motion controls.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `timeline-sweep` tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
