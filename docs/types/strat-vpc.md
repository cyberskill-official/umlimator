---
title: "Value Proposition Canvas"
description: "Osterwalder Value Map square paired with circular Customer Profile and fit bridge: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Value Proposition Canvas

<p class="ex-lead">Osterwalder Value Map square paired with circular Customer Profile and fit bridge. A developer platform Value Proposition Canvas pairing Products, Gain Creators and Pain Relievers on the square Value Map with Customer Jobs, Gains and Pains on the circular profile. The page below opens on it, <a href="/umlimator/examples/types/strat-vpc.html#view=vpc" target="_self">Value Proposition Canvas</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-vpc.html" title="Value Proposition Canvas, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-vpc.html" target="_self">Open full screen<span class="visually-hidden"> (Value Proposition Canvas)</span></a><a href="/umlimator/examples/types/strat-vpc.pdf" target="_self">PDF<span class="visually-hidden"> (Value Proposition Canvas)</span></a><a href="/umlimator/examples/types/strat-vpc.json" target="_self">Model<span class="visually-hidden"> (Value Proposition Canvas)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Left square Value Map partitioned into Products, Gain Creators and Pain Relievers</li>
<li>Right circular Customer Profile partitioned into Jobs, Gains and Pains</li>
<li>Center FIT bridge linking matching value creators and customer needs</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.vpc'`.

| Type | Values |
|---|---|
| `StratVpcElementType` | `strat.Product`, `strat.GainCreator`, `strat.PainReliever`, `strat.Job`, `strat.Gain`, `strat.Pain`, `uml.Comment` |
| `StratVpcLineType` | `strat.Fit`, `uml.CommentLink` |
| `StratVpcProps` | `zone`, `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-vpc.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.vpc"` is a Value Proposition Canvas. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-vpc.json`](../../examples/types/strat-vpc.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Value Map items | `strat.Product`, `strat.GainCreator`, `strat.PainReliever` | sticky notes positioned in the square Value Map sectors |
| Customer Profile items | `strat.Job`, `strat.Gain`, `strat.Pain` | sticky notes positioned in the circular Customer Profile wedges |
| Fit bridge | `strat.Fit` | directed fit link across the center FIT bridge |

Rules (`src/packs/strategy.js`): `vpc-balance` (items should appear on both Value Map and Customer Profile sides).

**Layout & flow:** Dual square/circle Osterwalder canvas honoring `grid` snapping and `view.layout` pins.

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
