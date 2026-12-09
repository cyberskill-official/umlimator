---
title: "Finite automata (DFA / NFA)"
description: "Deterministic and non-deterministic finite automata (DFA/NFA/PDA/Turing) with accepting rings: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Finite automata (DFA / NFA)

<p class="ex-lead">Deterministic and non-deterministic finite automata (DFA/NFA/PDA/Turing) with accepting rings. An even-zeroes binary DFA showing start state q0, odd-parity state q1, accepting state q2, and epsilon transitions. The page below opens on it, <a href="/umlimator/examples/types/cs-automata.html#view=automata" target="_self">Even-zeroes DFA</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/cs-automata.html" title="Finite automata (DFA / NFA), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/cs-automata.html" target="_self">Open full screen<span class="visually-hidden"> (Finite automata)</span></a><a href="/umlimator/examples/types/cs-automata.pdf" target="_self">PDF<span class="visually-hidden"> (Finite automata)</span></a><a href="/umlimator/examples/types/cs-automata.json" target="_self">Model<span class="visually-hidden"> (Finite automata)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Incoming start arrow and double-ring accepting states</li>
<li>Circular state nodes with labeled symbol and epsilon transitions</li>
<li>Interactive input acceptance trace and state-transition motion</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cs.automata'`.

| Type | Values |
|---|---|
| `CsAutomataElementType` | `cs.StartState`, `cs.State`, `cs.AcceptState`, `cs.RejectState`, `uml.Comment` |
| `CsAutomataLineType` | `cs.Transition`, `cs.EpsilonTransition`, `uml.CommentLink` |
| `cs.State` | `initial`, `accepting`, `tone` |
| `cs.Transition` | `symbol` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cs-automata.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cs`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cs.automata"` is a finite automaton diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cs` (or loaded on demand via `loadDiagramPack('cs.automata')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/cs-automata.json`](../../examples/types/cs-automata.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| State | `cs.StartState`, `cs.State`, `cs.AcceptState`, `cs.RejectState` | circular state node, double-ring accepting state, and incoming start arrow with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Transition | `cs.Transition`, `cs.EpsilonTransition` | directed transition arc with symbol label |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/cs.js`): `automata-start` (warns when no initial state is designated), `automata-accept` (warns when no accepting state is designated), and `automata-symbol` (warns when a non-epsilon transition omits its symbol).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

### Left out

External non-standard extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m9a.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
