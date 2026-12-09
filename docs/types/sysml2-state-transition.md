---
title: "SysML v2 state transition view"
description: "Operational state machines with entry/do/exit compartments, composite states and guarded transitions: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# SysML v2 state transition view

<p class="ex-lead">Operational state machines with entry/do/exit compartments, composite states and guarded transitions. A satellite state transition diagram moving from SafeMode into a composite NominalOps frame holding PayloadActive and Downlink states. The page below opens on it, <a href="/umlimator/examples/types/sysml2-state-transition.html#view=state-transition" target="_self">Satellite Operational States</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sysml2-state-transition.html" title="SysML v2 state transition view, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sysml2-state-transition.html" target="_self">Open full screen<span class="visually-hidden"> (SysML v2 State Transition View)</span></a><a href="/umlimator/examples/types/sysml2-state-transition.pdf" target="_self">PDF<span class="visually-hidden"> (SysML v2 State Transition View)</span></a><a href="/umlimator/examples/types/sysml2-state-transition.json" target="_self">Model<span class="visually-hidden"> (SysML v2 State Transition View)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>InitialState and FinalState pseudostates flanking operational states</li>
<li>Rounded State blocks with entry, do and exit action compartments</li>
<li>Composite NominalOps frame and trigger [guard] / effect transition labels</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sysml2.state-transition'`.

| Type | Values |
|---|---|
| `Sysml2StateTransitionElementType` | `sysml2.InitialState`, `sysml2.State`, `sysml2.CompositeState`, `sysml2.Decision`, `sysml2.FinalState` |
| `Sysml2StateTransitionLineType` | `sysml2.Transition`, `sysml2.Exhibits` |
| `sysml2.State` | `entry`, `do`, `exit` |
| `sysml2.Transition` | `trigger`, `guard`, `effect` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sysml2-state-transition.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.state-transition"` is a SysML v2 state transition view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.state-transition')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-state-transition.json`](../../examples/types/sysml2-state-transition.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Initial state | `sysml2.InitialState` | solid-core initial pseudostate circle |
| State | `sysml2.State`; props `entry`, `do`, `exit` | rounded state frame with `entry` / `do` / `exit` compartments |
| Composite state | `sysml2.CompositeState` | nested `«state»` composite frame |
| Choice | `sysml2.Decision` | diamond choice pseudostate |
| Final state | `sysml2.FinalState` | bullseye final state circle |
| Transition | `sysml2.Transition`; props `trigger`, `guard`, `effect` | directed transition formatted as `trigger [guard] / effect` |
| Exhibits | `sysml2.Exhibits` | dashed `exhibits` dependency connector |

Rules (`src/packs/sysml2.js`): `state-initial-in` (initial state pseudostate cannot have incoming transitions).

**Layout & flow:** Deterministic layered layout with composite state frames honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Orthogonal multi-region history states are simplified to composite frames; use `cs.statechart` for Harel orthogonal parallel regions. Styling uses `var(--um-*)` CSS custom properties exclusively.

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
