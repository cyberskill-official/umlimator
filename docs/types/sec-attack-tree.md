---
title: "Attack tree (AND / OR threat decomposition)"
description: "AND/OR threat decomposition trees with exploit leaves and countermeasures: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Attack tree (AND / OR threat decomposition)

<p class="ex-lead">AND/OR threat decomposition trees with exploit leaves and countermeasures. An adversary attack tree decomposing Customer PII exfiltration across OR and AND gates, exploit steps with likelihood and cost tags, and a mitigating countermeasure. The page below opens on it, <a href="/umlimator/examples/types/sec-attack-tree.html#view=attack-tree" target="_self">Attack tree (AND / OR threat decomposition)</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sec-attack-tree.html" title="Attack tree (AND / OR threat decomposition), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sec-attack-tree.html" target="_self">Open full screen<span class="visually-hidden"> (Attack tree)</span></a><a href="/umlimator/examples/types/sec-attack-tree.pdf" target="_self">PDF<span class="visually-hidden"> (Attack tree)</span></a><a href="/umlimator/examples/types/sec-attack-tree.json" target="_self">Model<span class="visually-hidden"> (Attack tree)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Root ThreatGoal shield card with likelihood indicator</li>
<li>Boolean AND and OR gate symbols rendered via TYPED_SHAPES.gatePath</li>
<li>Leaf AttackStep cards with likelihood and cost tags</li>
<li>Countermeasure linked by dashed Mitigates edge</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sec.attack-tree'`.

| Type | Values |
|---|---|
| `SecAttackTreeElementType` | `sec.ThreatGoal`, `sec.AndGate`, `sec.OrGate`, `sec.AttackStep`, `sec.Countermeasure` |
| `SecAttackTreeLineType` | `sec.Decomposes`, `sec.Requires`, `sec.Mitigates` |
| `SecAttackTreeProps` | `likelihood` (`low`, `medium`, `high`, `critical`), `cost`, `feasible` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sec-attack-tree.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.attack-tree"` is an AND / OR attack tree. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.attack-tree')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-attack-tree.json`](../../examples/types/sec-attack-tree.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Threat goal | `sec.ThreatGoal`; props `likelihood` | shield card with threat badge and `var(--um-*)` skin tokens |
| AND gate | `sec.AndGate` | IEC/ANSI boolean AND gate geometry (`TYPED_SHAPES.gatePath`) |
| OR gate | `sec.OrGate` | IEC/ANSI boolean OR gate geometry (`TYPED_SHAPES.gatePath`) |
| Attack step | `sec.AttackStep`; props `likelihood`, `cost`, `feasible` | chamfered step card with likelihood and cost tags |
| Countermeasure | `sec.Countermeasure` | dashed green mitigation shield card |
| Decomposes | `sec.Decomposes` | routed decomposition arrow |
| Requires | `sec.Requires` | dashed security dependency arrow into AND gate inputs |
| Mitigates | `sec.Mitigates` | dashed green control edge |

Rules (`src/packs/sec.js`): `attack-tree-cycle` (attack tree decomposition cannot contain cycles); `attack-tree-likelihood` (likelihood must be low, medium, high, or critical when specified); `attack-tree-gate-children` (AND/OR attack gates should decompose into at least 2 child nodes).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `stableFrom` pins.

### Left out

Quantitative Bayesian belief propagation is not auto-computed. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
