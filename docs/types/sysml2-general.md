---
title: "SysML v2 general view"
description: "KerML part definitions, usages, attributes, ports and requirements with specialization and satisfaction: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# SysML v2 general view

<p class="ex-lead">KerML part definitions, usages, attributes, ports and requirements with specialization and satisfaction. An EV powertrain SysML v2 general view showing ElectricDrive and TractionInverter definitions, frontAxleDrive usage, hvBusPort and PeakPowerReq. The page below opens on it, <a href="/umlimator/examples/types/sysml2-general.html#view=general" target="_self">EV Powertrain General View</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sysml2-general.html" title="SysML v2 general view, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sysml2-general.html" target="_self">Open full screen<span class="visually-hidden"> (SysML v2 General View)</span></a><a href="/umlimator/examples/types/sysml2-general.pdf" target="_self">PDF<span class="visually-hidden"> (SysML v2 General View)</span></a><a href="/umlimator/examples/types/sysml2-general.json" target="_self">Model<span class="visually-hidden"> (SysML v2 General View)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Sharp-cornered PartDef blocks with attribute compartments vs rounded PartUsage blocks</li>
<li>Package container enclosing definitions, usages, ports and requirements</li>
<li>Composite, Specialize (:&gt;) and Satisfy traceability connectors</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sysml2.general'`.

| Type | Values |
|---|---|
| `Sysml2GeneralElementType` | `sysml2.PartDef`, `sysml2.PartUsage`, `sysml2.Attribute`, `sysml2.Port`, `sysml2.Requirement`, `sysml2.ActionDef`, `sysml2.ItemDef`, `sysml2.Package` |
| `Sysml2GeneralLineType` | `sysml2.Specialize`, `sysml2.Subset`, `sysml2.Redefine`, `sysml2.Composite`, `sysml2.Satisfy` |
| `sysml2.PartDef` | `attributes` |
| `sysml2.Attribute` | `valueType` |
| `sysml2.Requirement` | `reqId` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sysml2-general.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.general"` is a SysML v2 general view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.general')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-general.json`](../../examples/types/sysml2-general.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Part def | `sysml2.PartDef`; props `attributes` | sharp-cornered KerML definition block with attribute compartment and `var(--um-*)` skin tokens |
| Part usage | `sysml2.PartUsage` | rounded SysML v2 usage block with `«part»` stereotype |
| Attribute | `sysml2.Attribute`; props `valueType` | rounded attribute block with type annotation |
| Port | `sysml2.Port` | port block with boundary port square tab |
| Requirement | `sysml2.Requirement`; props `reqId` | requirement block with `REQ` identifier badge |
| Action def | `sysml2.ActionDef` | sharp-cornered action definition block |
| Item def | `sysml2.ItemDef` | sharp-cornered item definition block |
| Package | `sysml2.Package` | folder-tabbed package container frame |
| Specialize (:>) | `sysml2.Specialize` | routed connector with hollow triangle arrowhead |
| Subset | `sysml2.Subset` | routed connector with open arrowhead |
| Redefine (:>>) | `sysml2.Redefine` | dashed routed connector with hollow triangle arrowhead |
| Composite | `sysml2.Composite` | routed connector with filled composition diamond |
| Satisfy | `sysml2.Satisfy` | dashed routed connector with open arrowhead |

Rules (`src/packs/sysml2.js`): `general-cycle` (specialization (:>) and subsetting (:>) relationships must not form cycles); `general-req-id` (requirement reqId values must be unique within the view).

**Layout & flow:** Deterministic layered layout honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Vendor-specific profile extensions outside the listed element/line types are flagged by `validate()` or drawn with default part styling. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
