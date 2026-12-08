---
title: "User journey map"
description: "Staged customer journeys with emotion curve and pain points: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# User journey map

<p class="ex-lead">Staged customer journeys with emotion curve and pain points. A bookshop buyer journey across Discovery, Checkout and Delivery stages with emotion scores (-5..5) and a payment pain point. The page below opens on it, <a href="/umlimator/examples/types/strat-journey.html#view=journey" target="_self">Shopper journey map</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-journey.html" title="User journey map, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-journey.html" target="_self">Open full screen<span class="visually-hidden"> (User journey)</span></a><a href="/umlimator/examples/types/strat-journey.pdf" target="_self">PDF<span class="visually-hidden"> (User journey)</span></a><a href="/umlimator/examples/types/strat-journey.json" target="_self">Model<span class="visually-hidden"> (User journey)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Stage columns grouping journey steps</li>
<li>Emotion curve plotted from -5..5 scores with painPoint highlight</li>
<li>Shopper actor tags and sequential Flow links</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.journey'`.

| Type | Values |
|---|---|
| `StratJourneyElementType` | `strat.Stage`, `strat.Step`, `strat.PainPoint`, `uml.Comment` |
| `StratJourneyLineType` | `strat.Flow`, `uml.CommentLink` |
| `strat.Step` | `score`, `painPoint`, `actor` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-journey.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.journey"` is a user journey map. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.journey')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-journey.json`](../../examples/types/strat-journey.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stage | `strat.Stage` | drawn as user journey map stage shape with `var(--um-*)` skin tokens |
| Step | `strat.Step`; props `score`, `painPoint`, `actor` | drawn as user journey map step shape with `var(--um-*)` skin tokens |
| Pain point | `strat.PainPoint` | drawn as user journey map pain point shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as user journey map comment shape with `var(--um-*)` skin tokens |
| Flow | `strat.Flow` | routed connector styled for flow |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/strategy.js`): `journey-score` (journey step emotion score must be a number in [-5, 5]); `journey-pain` (steps with negative emotion score should flag painPoint or mitigation).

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
