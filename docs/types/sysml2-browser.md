---
title: "SysML v2 model tree browser"
description: "Collapsible-style indented KerML model explorer showing packages, part definitions, usages, ports and attributes: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# SysML v2 model tree browser

<p class="ex-lead">Collapsible-style indented KerML model explorer showing packages, part definitions, usages, ports and attributes. A vehicle architecture model browser expanding from VehicleArchitecture through ChassisDef, curbMass, rearAxle and torqueOut to actions and requirements. The page below opens on it, <a href="/umlimator/examples/types/sysml2-browser.html#view=browser" target="_self">Vehicle Model Explorer</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sysml2-browser.html" title="SysML v2 model tree browser, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sysml2-browser.html" target="_self">Open full screen<span class="visually-hidden"> (SysML v2 Model Tree Browser)</span></a><a href="/umlimator/examples/types/sysml2-browser.pdf" target="_self">PDF<span class="visually-hidden"> (SysML v2 Model Tree Browser)</span></a><a href="/umlimator/examples/types/sysml2-browser.json" target="_self">Model<span class="visually-hidden"> (SysML v2 Model Tree Browser)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Indented tree rows with orthogonal parent-child elbow connectors</li>
<li>KerML kind icons and colored stereotype pills (pkg, part def, part, port, attr, req)</li>
<li>Type and multiplicity annotations aligned along the right gutter</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sysml2.browser'`.

| Type | Values |
|---|---|
| `Sysml2BrowserElementType` | `sysml2.Package`, `sysml2.PartDef`, `sysml2.PartUsage`, `sysml2.Port`, `sysml2.Attribute`, `sysml2.Action`, `sysml2.Requirement` |
| `Sysml2BrowserLineType` | `sysml2.Contains` |
| `sysml2.PartUsage` | `type`, `mult` |
| `sysml2.Requirement` | `reqId` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sysml2-browser.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.browser"` is a SysML v2 model tree browser. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.browser')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-browser.json`](../../examples/types/sysml2-browser.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Package | `sysml2.Package` | indented tree row with folder/capability icon and `pkg` pill |
| Part def | `sysml2.PartDef` | indented tree row with component icon and `part def` pill |
| Part usage | `sysml2.PartUsage`; props `type`, `mult` | indented tree row with node icon, type tag, and `part` pill |
| Port | `sysml2.Port`; props `type` | indented tree row with interface icon and `port` pill |
| Attribute | `sysml2.Attribute`; props `type` | indented tree row with tag icon and `attr` pill |
| Action | `sysml2.Action` | indented tree row with process icon and `action` pill |
| Requirement | `sysml2.Requirement`; props `reqId` | indented tree row with shield icon, reqId tag, and `req` pill |
| Contains | `sysml2.Contains` (or `parent` field) | orthogonal vertical/horizontal tree elbow connector |

Rules (`src/packs/sysml2.js`): `browser-cycle` (model browser parent hierarchy must not contain cycles).

**Layout & flow:** Deterministic pre-order DFS tree layout honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Interactive collapse/expand mutations in static SVG snapshots are represented at full tree expansion (`scrub(1)`). Styling uses `var(--um-*)` CSS custom properties exclusively.

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Tree rows, elbows, and icons | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn tree row carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
