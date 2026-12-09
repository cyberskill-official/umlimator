---
title: "Toulmin Argument / Claim-Evidence Map"
description: "Toulmin claim-evidence argument maps with supporting reasons and objections: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Toulmin Argument / Claim-Evidence Map

<p class="ex-lead">Toulmin claim-evidence argument maps with supporting reasons and objections. An architectural decision argument map evaluating Modular Monolith adoption with supporting reasons, empirical evidence, an objection and a rebuttal. The page below opens on it, <a href="/umlimator/examples/types/ed-argument-map.html#view=argument-map" target="_self">Architecture Decision Argument Map</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ed-argument-map.html" title="Toulmin Argument / Claim-Evidence Map, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ed-argument-map.html" target="_self">Open full screen<span class="visually-hidden"> (Toulmin argument map)</span></a><a href="/umlimator/examples/types/ed-argument-map.pdf" target="_self">PDF<span class="visually-hidden"> (Toulmin argument map)</span></a><a href="/umlimator/examples/types/ed-argument-map.json" target="_self">Model<span class="visually-hidden"> (Toulmin argument map)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Chamfered CLAIM thesis card at the root of the reasoning tree</li>
<li>Solid green (+) Reason cards versus dashed rose (-) Objection and Rebuttal cards</li>
<li>Folded-document Evidence card citing the DORA deployment report</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ed.argument-map'`.

| Type | Values |
|---|---|
| `EdArgumentElementType` | `ed.Claim`, `ed.Reason`, `ed.Objection`, `ed.Rebuttal`, `ed.Evidence`, `uml.Comment` |
| `EdArgumentLineType` | `ed.Supports`, `ed.Objects`, `ed.Rebuts`, `ed.Cites`, `uml.CommentLink` |
| `EdArgumentProps` | `warrant`, `source`, `citation`, `stance` (`+`/`-`) |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ed-argument-map.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/org`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ed.argument-map"` is a Toulmin argument and claim-evidence map. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/org` (or loaded on demand via `loadDiagramPack('ed.argument-map')`). The example is [`examples/types/ed-argument-map.json`](../../examples/types/ed-argument-map.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Claim | `ed.Claim`; props `warrant` | chamfered central thesis card with `CLAIM` badge |
| Reason / Objection / Rebuttal | `ed.Reason`, `ed.Objection`, `ed.Rebuttal` | solid `+` reason card vs dashed `-` objection/rebuttal card |
| Evidence | `ed.Evidence`; props `source`, `citation` | folded-corner document card with source citation |
| Supports / Objects / Cites | `ed.Supports`, `ed.Objects`, `ed.Rebuts`, `ed.Cites` | polarity-coded support (`+`) and objection (`-`) arrows |

Rules (`src/packs/org.js`): `argument-cycle` (argument chains must be acyclic); `argument-evidence` (claims should have supporting reasons or evidence).

**Layout & flow:** Layered argument tree honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

External non-standard extensions outside the listed element/line types are flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively.

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m8.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
