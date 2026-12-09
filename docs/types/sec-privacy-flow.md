---
title: "Privacy & PII data flow / GDPR"
description: "GDPR privacy and PII data flows with residency zones, consent and anonymization: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Privacy &amp; PII data flow / GDPR

<p class="ex-lead">GDPR privacy and PII data flows with residency zones, consent and anonymization. A GDPR PII lifecycle flow from EU Customer through Consent Gate, Checkout Service, PII Scrubber anonymizer and Encrypted PII Vault inside an EU-Central residency zone. The page below opens on it, <a href="/umlimator/examples/types/sec-privacy-flow.html#view=privacy-flow" target="_self">Privacy &amp; PII data flow / GDPR</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sec-privacy-flow.html" title="Privacy &amp; PII data flow / GDPR, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sec-privacy-flow.html" target="_self">Open full screen<span class="visually-hidden"> (Privacy &amp; PII flow)</span></a><a href="/umlimator/examples/types/sec-privacy-flow.pdf" target="_self">PDF<span class="visually-hidden"> (Privacy &amp; PII flow)</span></a><a href="/umlimator/examples/types/sec-privacy-flow.json" target="_self">Model<span class="visually-hidden"> (Privacy &amp; PII flow)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Wavy ResidencyZone boundary tagged with region and retention window</li>
<li>DataSubject, ConsentGate, Processor, Anonymizer and PIIVault shapes</li>
<li>PIIFlow edges carrying GDPR lawfulBasis and AnonymizedFlow output</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sec.privacy-flow'`.

| Type | Values |
|---|---|
| `SecPrivacyFlowElementType` | `sec.ResidencyZone`, `sec.RetentionZone`, `sec.DataSubject`, `sec.ConsentGate`, `sec.Processor`, `sec.Anonymizer`, `sec.PIIVault` |
| `SecPrivacyFlowLineType` | `sec.PIIFlow`, `sec.AnonymizedFlow`, `sec.CrossBorderTransfer` |
| `SecPrivacyFlowProps` | `region`, `retention`, `piiClass` (`special`, `pii`, `anon`), `lawfulBasis`, `safeguard` (`SCC`, `Adequacy`, `BCR`), `encrypted` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sec-privacy-flow.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.privacy-flow"` is a GDPR privacy and PII data flow diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.privacy-flow')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-privacy-flow.json`](../../examples/types/sec-privacy-flow.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Residency zone | `sec.ResidencyZone`; props `region`, `retention` | wavy violet boundary frame enclosing regional processors |
| Retention zone | `sec.RetentionZone`; props `retention` | wavy boundary frame marking data retention lifecycle |
| Data subject | `sec.DataSubject` | dashed actor silhouette |
| Consent gate | `sec.ConsentGate`; props `basis` | chamfered consent checkpoint with shield glyph |
| Processor | `sec.Processor`; props `piiClass`, `purpose` | browser/service card with PII sensitivity badge |
| Anonymizer | `sec.Anonymizer`; props `technique` | elongated hexagon de-identification stage |
| PII vault | `sec.PIIVault`; props `retention` | cylinder storage vault with lock glyph |
| PII flow | `sec.PIIFlow`; props `piiClass`, `lawfulBasis` | routed PII edge tagged with GDPR lawful basis |
| Anonymized flow | `sec.AnonymizedFlow` | dashed green non-PII flow |
| Cross-border transfer | `sec.CrossBorderTransfer`; props `safeguard`, `encrypted` | dashed security transfer arrow |

Rules (`src/packs/sec.js`): `privacy-lawful-basis` (personal data flows must declare a GDPR lawfulBasis); `privacy-cross-border` (cross-border PII transfers must specify a safeguard and encryption).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `stableFrom` pins.

### Left out

Jurisdiction-specific DPIA scoring templates are outside core validation. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
