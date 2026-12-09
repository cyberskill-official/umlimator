---
title: "Corporate ownership & legal entity tree"
description: "Corporate ownership hierarchies with HoldCos, OpCos, SPVs, jurisdictions and equity percentages: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Corporate ownership &amp; legal entity tree

<p class="ex-lead">Corporate ownership hierarchies with HoldCos, OpCos, SPVs, jurisdictions and equity percentages. A global FinTech corporate tree rooted at Apex Global Holdings (US-DE) owning Apex Payments Inc. (100%), Apex Europe S.a.r.l. (85%), Apex Safeguard Trust SPV and APAC Clearing Branch. The page below opens on it, <a href="/umlimator/examples/types/fin-entity-tree.html#view=entity-tree" target="_self">Global FinTech corporate ownership tree</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/fin-entity-tree.html" title="Corporate ownership &amp; legal entity tree, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/fin-entity-tree.html" target="_self">Open full screen<span class="visually-hidden"> (Entity ownership tree)</span></a><a href="/umlimator/examples/types/fin-entity-tree.pdf" target="_self">PDF<span class="visually-hidden"> (Entity ownership tree)</span></a><a href="/umlimator/examples/types/fin-entity-tree.json" target="_self">Model<span class="visually-hidden"> (Entity ownership tree)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Distinct chamfered HoldCo, beveled OpCo/Subsidiary and double-walled SPV shapes</li>
<li>Equity ownership percentages and jurisdiction badges on each entity</li>
<li>Validated cycle-free ownership hierarchy and 100% equity cap check</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'fin.entity-tree'`.

| Type | Values |
|---|---|
| `FinEntityElementType` | `fin.HoldCo`, `fin.OpCo`, `fin.Subsidiary`, `fin.SPV`, `fin.Trust`, `fin.Branch`, `fin.Jurisdiction` |
| `FinEntityLineType` | `fin.Owns`, `fin.Controls`, `fin.Fiduciary` |
| `FinEntityProps` | `jurisdiction`, `equity`, `entityForm`, `pct` (on `fin.Owns`) |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/fin-entity-tree.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/fin`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"fin.entity-tree"` is a corporate ownership and legal entity hierarchy. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/fin` (or loaded on demand via `loadDiagramPack('fin.entity-tree')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/fin-entity-tree.json`](../../examples/types/fin-entity-tree.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Legal Entities | `fin.HoldCo`, `fin.OpCo`, `fin.Subsidiary`, `fin.SPV`, `fin.Trust`, `fin.Branch`, `fin.Jurisdiction`; props `jurisdiction`, `equity`, `entityForm` | chamfered HoldCo, beveled OpCo/Subsidiary, double-walled SPV/Trust, folded-corner Branch, and jurisdiction containers |
| Ownership & Control | `fin.Owns`, `fin.Controls`, `fin.Fiduciary`; props `pct`, `votingPct` | orthogonal hierarchy connectors with ownership `%` labels and filled-diamond/dashed markers |

Rules (`src/packs/fin.js`): `entity-ownership-pct` (ownership percentage on `fin.Owns` edges must be in `0..100` and total equity into an entity must not exceed `100%`); `entity-cycle` (corporate ownership tree must be acyclic).

**Layout & flow:** Deterministic top-down (or right-flowing) hierarchy honoring `direction`, `grid` snapping, and `view.layout` pins, with `hierarchy-unfold` motion.

### Left out

Full cap-table share-class schedules and tax consolidation filings are left out. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m1.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
