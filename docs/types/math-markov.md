---
title: "Markov chain transition graph"
description: "Discrete Markov chain transition graphs with self-loops and stationary distributions: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Markov chain transition graph

<p class="ex-lead">Discrete Markov chain transition graphs with self-loops and stationary distributions. A three-state weather Markov chain (Sunny, Cloudy, Rainy) showing self-loops, bowed transition probabilities and a stationary distribution bar strip. The page below opens on it, <a href="/examples/types/math-markov.html#view=markov" target="_self">3-state weather Markov chain</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/math-markov.html" title="Markov chain transition graph, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/math-markov.html" target="_self">Open full screen<span class="visually-hidden"> (Markov chain)</span></a><a href="/examples/types/math-markov.pdf" target="_self">PDF<span class="visually-hidden"> (Markov chain)</span></a><a href="/examples/types/math-markov.json" target="_self">Model<span class="visually-hidden"> (Markov chain)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Circular MarkovState vertices with initial marker and steady-state arc rings</li>
<li>Bowed bidirectional transition arcs and self-loops with probability labels</li>
<li>Stationary distribution bar panel and interactive trace simulation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'math.markov'`.

| Type | Values |
|---|---|
| `MathMarkovElementType` | `math.MarkovState`, `uml.Comment` |
| `MathMarkovLineType` | `math.Transition`, `uml.CommentLink` |
| `math.MarkovState` | `stationary`, `initial`, `absorbing`, `tone` |
| `math.Transition` | `prob` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/math-markov.md -->

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"math.markov"` is a Markov chain transition graph. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('math.markov')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/math-markov.json`](../../examples/types/math-markov.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Markov state | `math.MarkovState`; props `stationary`, `initial`, `absorbing`, `tone` | circular state vertex with steady-state arc ring, initial arrow or double absorbing ring, and stationary distribution bar |
| Comment | `uml.Comment` | comment note attached via comment link |
| Transition | `math.Transition`; props `prob`, `p` | weighted curved transition arc or self-loop with probability label |
| Comment link | `uml.CommentLink` | dashed connector styled for comment link |

Rules (`src/packs/sci.js`): `markov-prob` (transition probability must be in `[0, 1]`); `markov-row-sum` (outgoing transition probabilities from a state should sum to `1.0`).

**Layout & flow:** Deterministic ring layout with bowed bidirectional transition arcs, self-loops, stationary distribution strip, interactive `trace` simulation, and `direction` and `grid` support. A state is placed on the ring in its order. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

### Left out

Continuous-time infinitesimal generator matrices and hidden emission layers outside the listed element/line types are left out or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m9b.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
