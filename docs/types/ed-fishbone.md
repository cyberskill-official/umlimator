---
title: "Ishikawa fishbone diagram"
description: "Ishikawa cause-and-effect root-cause analysis diagrams: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Ishikawa fishbone diagram

<p class="ex-lead">Ishikawa cause-and-effect root-cause analysis diagrams. A post-mortem Ishikawa diagram tracing a P95 Latency Spike back to Machine, Method and Data categories and specific root causes. The page below opens on it, <a href="/umlimator/examples/types/ed-fishbone.html#view=fishbone" target="_self">Latency root-cause analysis</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ed-fishbone.html" title="Ishikawa fishbone diagram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ed-fishbone.html" target="_self">Open full screen<span class="visually-hidden"> (Fishbone)</span></a><a href="/umlimator/examples/types/ed-fishbone.pdf" target="_self">PDF<span class="visually-hidden"> (Fishbone)</span></a><a href="/umlimator/examples/types/ed-fishbone.json" target="_self">Model<span class="visually-hidden"> (Fishbone)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Central spine leading into the Effect head</li>
<li>Angled Category ribs holding specific Causes</li>
<li>Cycle-free root-cause validation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ed.fishbone'`.

| Type | Values |
|---|---|
| `EdFishboneElementType` | `ed.Effect`, `ed.Category`, `ed.Cause`, `uml.Comment` |
| `EdFishboneLineType` | `ed.Causes`, `uml.CommentLink` |
| `ed.Cause` | `category` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ed-fishbone.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ed.fishbone"` is a ishikawa fishbone diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('ed.fishbone')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ed-fishbone.json`](../../examples/types/ed-fishbone.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Effect | `ed.Effect` | drawn as Ishikawa fishbone diagram effect shape with `var(--um-*)` skin tokens |
| Category | `ed.Category` | drawn as Ishikawa fishbone diagram category shape with `var(--um-*)` skin tokens |
| Cause | `ed.Cause`; props `category` | drawn as Ishikawa fishbone diagram cause shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as Ishikawa fishbone diagram comment shape with `var(--um-*)` skin tokens |
| Causes | `ed.Causes` | routed connector styled for causes |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/sysml2.js`): `fishbone-effect` (fishbone diagram should define an Effect (problem statement) head); `fishbone-cycle` (cause hierarchy must not contain cycles).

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
