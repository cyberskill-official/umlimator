---
title: "STRIDE threat model"
description: "STRIDE threat model with trust boundaries, threats and mitigations: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# STRIDE threat model

<p class="ex-lead">STRIDE threat model with trust boundaries, threats and mitigations. A bookshop API threat model showing a DMZ trust boundary, encrypted data flows, a STRIDE spoofing threat and its JWT mitigation. The page below opens on it, <a href="/umlimator/examples/types/sec-threat-model.html#view=threat-model" target="_self">STRIDE threat model</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sec-threat-model.html" title="STRIDE threat model, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sec-threat-model.html" target="_self">Open full screen<span class="visually-hidden"> (Threat model)</span></a><a href="/umlimator/examples/types/sec-threat-model.pdf" target="_self">PDF<span class="visually-hidden"> (Threat model)</span></a><a href="/umlimator/examples/types/sec-threat-model.json" target="_self">Model<span class="visually-hidden"> (Threat model)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Trust boundary container separating internet actors from internal processes</li>
<li>Encrypted and authenticated data flows across boundaries</li>
<li>Threat card tagged with STRIDE category (S) and severity (high)</li>
<li>Attack path into the target process and linked Mitigation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sec.threat-model'`.

| Type | Values |
|---|---|
| `SecThreatModelElementType` | `sec.TrustBoundary`, `sec.Actor`, `sec.Process`, `sec.DataStore`, `sec.Asset`, `sec.Threat`, `sec.Mitigation` |
| `SecThreatModelLineType` | `sec.DataFlow`, `sec.AttackPath`, `sec.Mitigates` |
| `sec.TrustBoundary` | `zone` |
| `sec.Threat` | `stride`, `severity`, `mitigated` |
| `sec.DataFlow` | `protocol`, `encrypted`, `authenticated` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sec-threat-model.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.threat-model"` is a stride threat model. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.threat-model')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-threat-model.json`](../../examples/types/sec-threat-model.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Trust boundary | `sec.TrustBoundary`; props `zone` | drawn as STRIDE threat model trust boundary shape with `var(--um-*)` skin tokens |
| Actor | `sec.Actor` | drawn as STRIDE threat model actor shape with `var(--um-*)` skin tokens |
| Process | `sec.Process` | drawn as STRIDE threat model process shape with `var(--um-*)` skin tokens |
| Data store | `sec.DataStore` | drawn as STRIDE threat model data store shape with `var(--um-*)` skin tokens |
| Asset | `sec.Asset` | drawn as STRIDE threat model asset shape with `var(--um-*)` skin tokens |
| Threat | `sec.Threat`; props `stride`, `severity`, `mitigated` | drawn as STRIDE threat model threat shape with `var(--um-*)` skin tokens |
| Mitigation | `sec.Mitigation` | drawn as STRIDE threat model mitigation shape with `var(--um-*)` skin tokens |
| Data Flow | `sec.DataFlow`; props `protocol`, `encrypted`, `authenticated` | routed connector styled for data flow |
| Attack Path | `sec.AttackPath` | routed connector styled for attack path |
| Mitigates | `sec.Mitigates` | routed connector styled for mitigates |

Rules (`src/packs/sec.js`): `stride-category` (threats specify a valid STRIDE category (S/T/R/I/D/E)); `trust-boundary-crossing` (data flows crossing trust boundaries should be encrypted and authenticated); `unmitigated-threat` (critical/high threats should link to a mitigation or be marked mitigated).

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
