---
title: "Bow-Tie risk & barrier analysis"
description: "Symmetrical threat-barrier-hazard-recovery-consequence Bow-Tie analysis: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Bow-Tie risk &amp; barrier analysis

<p class="ex-lead">Symmetrical threat-barrier-hazard-recovery-consequence Bow-Tie analysis. A Bow-Tie risk model for Unauthorized Prod Access showing threat sources, preventive barriers with effectiveness meters, central hazard knot, recovery barriers and consequences. The page below opens on it, <a href="/umlimator/examples/types/sec-bowtie.html#view=bowtie" target="_self">Bow-Tie risk &amp; barrier analysis</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sec-bowtie.html" title="Bow-Tie risk &amp; barrier analysis, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sec-bowtie.html" target="_self">Open full screen<span class="visually-hidden"> (Bow-Tie risk)</span></a><a href="/umlimator/examples/types/sec-bowtie.pdf" target="_self">PDF<span class="visually-hidden"> (Bow-Tie risk)</span></a><a href="/umlimator/examples/types/sec-bowtie.json" target="_self">Model<span class="visually-hidden"> (Bow-Tie risk)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Symmetrical five-stage Bow-Tie silhouette pinching at the central HazardKnot</li>
<li>PreventiveBarrier and RecoveryBarrier cards with effectiveness gauges</li>
<li>ThreatSource causes on the left wing and Consequence impacts on the right wing</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sec.bowtie'`.

| Type | Values |
|---|---|
| `SecBowtieElementType` | `sec.ThreatSource`, `sec.PreventiveBarrier`, `sec.HazardKnot`, `sec.RecoveryBarrier`, `sec.Consequence` |
| `SecBowtieLineType` | `sec.EscalationPath`, `sec.ConsequencePath` |
| `SecBowtieProps` | `effectiveness` (`0..1`), `likelihood`, `severity`, `rate` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sec-bowtie.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.bowtie"` is a Bow-Tie risk and barrier analysis diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.bowtie')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-bowtie.json`](../../examples/types/sec-bowtie.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Threat source | `sec.ThreatSource`; props `likelihood` | left-wing chamfered threat card with likelihood tag |
| Preventive barrier | `sec.PreventiveBarrier`; props `effectiveness` | barrier rectangle with effectiveness gauge bar |
| Hazard knot | `sec.HazardKnot`; props `rate` | central beveled octagon top-event knot with inner ring |
| Recovery barrier | `sec.RecoveryBarrier`; props `effectiveness` | right-wing mitigation barrier with effectiveness gauge bar |
| Consequence | `sec.Consequence`; props `severity` | right-wing chamfered consequence card with severity tag |
| Escalation path | `sec.EscalationPath` | routed left-wing threat-to-knot connector |
| Consequence path | `sec.ConsequencePath` | routed right-wing knot-to-consequence connector |

Rules (`src/packs/sec.js`): `bowtie-hazard` (Bow-Tie diagram should include a central HazardKnot top event); `bowtie-effectiveness` (barrier effectiveness must be between 0 and 1 or 0..100).

**Layout & flow:** Symmetrical 5-stage Bow-Tie layout honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

LOPA quantitative risk frequency integration is not auto-summed. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
