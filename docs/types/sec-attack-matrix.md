---
title: "MITRE ATT&CK matrix coverage"
description: "Columnar MITRE ATT&CK tactic matrix with technique coverage and kill chains: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# MITRE ATT&amp;CK matrix coverage

<p class="ex-lead">Columnar MITRE ATT&amp;CK tactic matrix with technique coverage and kill chains. A MITRE ATT&amp;CK detection coverage matrix across Initial Access, Execution and Credential Access tactics with covered, partial and gap technique cells linked by a kill chain. The page below opens on it, <a href="/umlimator/examples/types/sec-attack-matrix.html#view=attack-matrix" target="_self">MITRE ATT&amp;CK matrix coverage</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sec-attack-matrix.html" title="MITRE ATT&amp;CK matrix coverage, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sec-attack-matrix.html" target="_self">Open full screen<span class="visually-hidden"> (MITRE ATT&amp;CK matrix)</span></a><a href="/umlimator/examples/types/sec-attack-matrix.pdf" target="_self">PDF<span class="visually-hidden"> (MITRE ATT&amp;CK matrix)</span></a><a href="/umlimator/examples/types/sec-attack-matrix.json" target="_self">Model<span class="visually-hidden"> (MITRE ATT&amp;CK matrix)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Tactic header columns ordered by ATT&amp;CK tactic ID</li>
<li>Technique and SubTechnique heatmap cells color-coded by coverage (covered, partial, gap)</li>
<li>Detection rule counts and kill-chain progression arrows across tactics</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sec.attack-matrix'`.

| Type | Values |
|---|---|
| `SecAttackMatrixElementType` | `sec.Tactic`, `sec.Technique`, `sec.SubTechnique` |
| `SecAttackMatrixLineType` | `sec.KillChain`, `sec.Detects` |
| `SecAttackMatrixProps` | `tacticId`, `order`, `techniqueId`, `coverage` (`covered`, `partial`, `gap`), `detections` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sec-attack-matrix.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.attack-matrix"` is a MITRE ATT&CK matrix coverage view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.attack-matrix')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-attack-matrix.json`](../../examples/types/sec-attack-matrix.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Tactic | `sec.Tactic`; props `tacticId`, `order` | chamfered column header card with `sec.mitre` glyph |
| Technique | `sec.Technique`; props `techniqueId`, `coverage`, `detections` | heatmap cell tinted by coverage (`covered`/`partial`/`gap`) with detection dot |
| Sub-technique | `sec.SubTechnique`; props `techniqueId`, `coverage`, `detections` | heatmap cell linked under its tactic column |
| Kill chain | `sec.KillChain` | routed adversary progression arrow across tactic columns |
| Detects | `sec.Detects` | dashed green detection telemetry edge |

Rules (`src/packs/sec.js`): `mitre-coverage` (technique coverage must be covered, partial, or gap); `mitre-technique-id` (techniqueId should follow MITRE ATT&CK format T1xxx or T1xxx.xxx).

**Layout & flow:** Columnar tactic matrix honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

External ATT&CK STIX bundle ingestion is out of scope for core rendering. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
