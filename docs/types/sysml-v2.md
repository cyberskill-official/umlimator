---
title: "SysML v2 KerML & traceability"
description: "SysML v2 KerML part definitions, requirements, specialization (:>) and verification: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# SysML v2 KerML &amp; traceability

<p class="ex-lead">SysML v2 KerML part definitions, requirements, specialization (:&gt;) and verification. A SysML v2 model of an e-bike braking system with RequirementDef, PartDef, PartUsage, VerificationCase and KerML snippets. The page below opens on it, <a href="/umlimator/examples/types/sysml-v2.html#view=sysmlv2" target="_self">SysML v2 traceability</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sysml-v2.html" title="SysML v2 KerML &amp; traceability, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sysml-v2.html" target="_self">Open full screen<span class="visually-hidden"> (SysML v2)</span></a><a href="/umlimator/examples/types/sysml-v2.pdf" target="_self">PDF<span class="visually-hidden"> (SysML v2)</span></a><a href="/umlimator/examples/types/sysml-v2.json" target="_self">Model<span class="visually-hidden"> (SysML v2)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>SysML v2 Package holding PartDef, PartUsage, RequirementDef and VerificationCase</li>
<li>KerML textual snippets validated for SysML v2 keywords</li>
<li>Specialize (:&gt;), Satisfy and Verify traceability relationships</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sysml.v2'`.

| Type | Values |
|---|---|
| `SysmlV2ElementType` | `sysml2.PartDef`, `sysml2.PartUsage`, `sysml2.RequirementDef`, `sysml2.RequirementUsage`, `sysml2.ActionDef`, `sysml2.PortDef`, `sysml2.ConstraintDef`, `sysml2.VerificationCase`, `sysml2.Package`, `uml.Comment` |
| `SysmlV2LineType` | `sysml2.Satisfy`, `sysml2.Verify`, `sysml2.Specialize`, `sysml2.Redefine`, `sysml2.Connect`, `uml.CommentLink` |
| `sysml2.RequirementDef` | `reqId`, `kerml` |
| `sysml2.PartDef` | `kerml` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sysml-v2.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml.v2"` is a sysml v2 kerml & traceability. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml.v2')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml-v2.json`](../../examples/types/sysml-v2.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Part def | `sysml2.PartDef`; props `kerml` | drawn as SysML v2 KerML & traceability part def shape with `var(--um-*)` skin tokens |
| Part usage | `sysml2.PartUsage` | drawn as SysML v2 KerML & traceability part usage shape with `var(--um-*)` skin tokens |
| Requirement def | `sysml2.RequirementDef`; props `reqId`, `kerml` | drawn as SysML v2 KerML & traceability requirement def shape with `var(--um-*)` skin tokens |
| Requirement usage | `sysml2.RequirementUsage` | drawn as SysML v2 KerML & traceability requirement usage shape with `var(--um-*)` skin tokens |
| Action def | `sysml2.ActionDef` | drawn as SysML v2 KerML & traceability action def shape with `var(--um-*)` skin tokens |
| Port def | `sysml2.PortDef` | drawn as SysML v2 KerML & traceability port def shape with `var(--um-*)` skin tokens |
| Constraint def | `sysml2.ConstraintDef` | drawn as SysML v2 KerML & traceability constraint def shape with `var(--um-*)` skin tokens |
| Verification case | `sysml2.VerificationCase` | drawn as SysML v2 KerML & traceability verification case shape with `var(--um-*)` skin tokens |
| Package | `sysml2.Package` | drawn as SysML v2 KerML & traceability package shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as SysML v2 KerML & traceability comment shape with `var(--um-*)` skin tokens |
| Satisfy | `sysml2.Satisfy` | routed connector styled for satisfy |
| Verify | `sysml2.Verify` | routed connector styled for verify |
| Specialize (:>) | `sysml2.Specialize` | routed connector styled for specialize (:>) |
| Redefine (:>>) | `sysml2.Redefine` | routed connector styled for redefine (:>>) |
| Connect | `sysml2.Connect` | routed connector styled for connect |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/sysml2.js`): `sysml2-kerml` (KerML textual snippet should align with a valid SysML v2 keyword (part/requirement/action/port/constraint/package/satisfy/verify)); `sysml2-satisfy` (sysml2.Satisfy must target a RequirementDef or RequirementUsage); `sysml2-verify` (sysml2.Verify must target a RequirementDef or RequirementUsage); `sysml2-specialize-cycle` (specialization (:>) hierarchy must not form a cycle); `sysml2-req-id` (requirement reqId values must be unique).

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
