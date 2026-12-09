---
title: "Compliance control crosswalk"
description: "Compliance framework control crosswalks bridging standards and audit evidence: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Compliance control crosswalk

<p class="ex-lead">Compliance framework control crosswalks bridging standards and audit evidence. A compliance crosswalk mapping SOC 2 Type II (CC6.1) and ISO/IEC 27001 (A.8.2) clauses into a verified NormalizedControl backed by an audit Evidence artifact. The page below opens on it, <a href="/umlimator/examples/types/sec-compliance-map.html#view=compliance-map" target="_self">Compliance control crosswalk</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sec-compliance-map.html" title="Compliance control crosswalk, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sec-compliance-map.html" target="_self">Open full screen<span class="visually-hidden"> (Compliance crosswalk)</span></a><a href="/umlimator/examples/types/sec-compliance-map.pdf" target="_self">PDF<span class="visually-hidden"> (Compliance crosswalk)</span></a><a href="/umlimator/examples/types/sec-compliance-map.json" target="_self">Model<span class="visually-hidden"> (Compliance crosswalk)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Framework boundary frames enclosing SOC 2 and ISO 27001 controls</li>
<li>NormalizedControl card with verified audit status and owner</li>
<li>Folded-corner Evidence artifact linked via Evidences edge</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sec.compliance-map'`.

| Type | Values |
|---|---|
| `SecComplianceMapElementType` | `sec.Framework`, `sec.FrameworkControl`, `sec.NormalizedControl`, `sec.Evidence` |
| `SecComplianceMapLineType` | `sec.MapsTo`, `sec.Evidences` |
| `SecComplianceMapProps` | `version`, `controlId`, `status` (`verified`, `in-progress`, `gap`), `owner`, `artifactType`, `collectedAt` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sec-compliance-map.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.compliance-map"` is a compliance control crosswalk diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.compliance-map')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-compliance-map.json`](../../examples/types/sec-compliance-map.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Framework | `sec.Framework`; props `version` | dashed cyan framework boundary enclosing framework clauses |
| Framework control | `sec.FrameworkControl`; props `controlId` | stadium clause card tagged with framework control ID |
| Normalized control | `sec.NormalizedControl`; props `status`, `owner` | chamfered unified control card with audit status badge |
| Evidence | `sec.Evidence`; props `artifactType`, `collectedAt` | folded document card for collected audit artifacts |
| Maps to | `sec.MapsTo` | routed crosswalk mapping arrow |
| Evidences | `sec.Evidences` | dashed green evidence link |

Rules (`src/packs/sec.js`): `compliance-status` (normalized control status must be verified, in-progress, or gap); `compliance-evidence` (verified normalized controls should link to at least one `sec.Evidence` artifact).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `stableFrom` pins.

### Left out

OSCAL JSON/XML export is left to external GRC pipelines. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m4.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
