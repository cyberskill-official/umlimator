---
title: "DMN decision requirements & decision table"
description: "DMN Decision Requirements Diagrams paired with Hit-Policy decision table grids: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# DMN decision requirements &amp; decision table

<p class="ex-lead">DMN Decision Requirements Diagrams paired with Hit-Policy decision table grids. A loan underwriting DMN model linking Credit Score, Debt-to-Income, Risk Tier Table BKM, and Underwriting Policy to a First-hit (F) Decision Table. The page below opens on it, <a href="/umlimator/examples/types/proc-dmn.html#view=dmn" target="_self">Loan underwriting DRD &amp; table</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/proc-dmn.html" title="DMN decision requirements &amp; decision table, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/proc-dmn.html" target="_self">Open full screen<span class="visually-hidden"> (DMN decision &amp; table)</span></a><a href="/umlimator/examples/types/proc-dmn.pdf" target="_self">PDF<span class="visually-hidden"> (DMN decision &amp; table)</span></a><a href="/umlimator/examples/types/proc-dmn.json" target="_self">Model<span class="visually-hidden"> (DMN decision &amp; table)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>DRD nodes for Decision, InputData, BusinessKnowledgeModel, and KnowledgeSource</li>
<li>Information, Knowledge, and Authority requirement connectors</li>
<li>Integrated bottom Hit-Policy Decision Table grid with numbered rule rows</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'proc.dmn'`.

| Type | Values |
|---|---|
| `DmnElementType` | `dmn.Decision`, `dmn.InputData`, `dmn.KnowledgeSource`, `dmn.BusinessKnowledgeModel`, `dmn.TextAnnotation` |
| `DmnLineType` | `dmn.InformationRequirement`, `dmn.KnowledgeRequirement`, `dmn.AuthorityRequirement` |
| `DmnProps` | `hitPolicy` (`U`/`F`/`P`/`A`/`C`/`R`/`O`), `output`, `inputs`, `rules`, `source` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/proc-dmn.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.dmn"` is a **Decision Model and Notation (DMN) Decision Requirements Diagram (DRD) and Hit-Policy Decision Table** (Decision boxes, Input Data ovals, Knowledge Sources, Business Knowledge Models, requirement edges, and an integrated bottom Hit-Policy Decision Table grid). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-dmn.json`](../../examples/types/proc-dmn.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Decision | `dmn.Decision`; props `hitPolicy`, `output`, `inputs`, `rules` | rectangular decision node with hit-policy badge and bottom decision table |
| Input Data | `dmn.InputData` | stadium oval input node |
| Knowledge Source | `dmn.KnowledgeSource`; props `source` | folded document authority source |
| Business Knowledge Model | `dmn.BusinessKnowledgeModel` | clipped-corner BKM box |
| Text Annotation | `dmn.TextAnnotation` | open bracket annotation |
| Requirements | `dmn.InformationRequirement`, `dmn.KnowledgeRequirement`, `dmn.AuthorityRequirement` | solid, dashed open, and dashed circle requirement connectors |

Rules (`src/packs/proc.js`): `dmn-hit-policy` (hitPolicy is a valid DMN code); `dmn-decision-inputs` (decisions receive at least one requirement).

**Layout & flow:** Deterministic DRD + decision table layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `hierarchy-unfold` tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
