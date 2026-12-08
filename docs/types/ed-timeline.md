---
title: "Editorial timeline"
description: "Chronological editorial timelines with eras and milestones: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Editorial timeline

<p class="ex-lead">Chronological editorial timelines with eras and milestones. Umlimator platform roadmap milestones arranged chronologically from Core Alpha through Enterprise Beta to GA Release. The page below opens on it, <a href="/umlimator/examples/types/ed-timeline.html#view=timeline" target="_self">Platform roadmap</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ed-timeline.html" title="Editorial timeline, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ed-timeline.html" target="_self">Open full screen<span class="visually-hidden"> (Timeline)</span></a><a href="/umlimator/examples/types/ed-timeline.pdf" target="_self">PDF<span class="visually-hidden"> (Timeline)</span></a><a href="/umlimator/examples/types/ed-timeline.json" target="_self">Model<span class="visually-hidden"> (Timeline)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Chronologically sorted Eras and Milestones with dates</li>
<li>Forward-validated causal Follows links</li>
<li>Parseable ISO-8601 date labels on each milestone</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ed.timeline'`.

| Type | Values |
|---|---|
| `EdTimelineElementType` | `ed.Milestone`, `ed.Era`, `uml.Comment` |
| `EdTimelineLineType` | `ed.Follows`, `uml.CommentLink` |
| `ed.Milestone` | `date` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ed-timeline.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ed.timeline"` is a editorial timeline. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('ed.timeline')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ed-timeline.json`](../../examples/types/ed-timeline.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Milestone | `ed.Milestone`; props `date` | drawn as editorial timeline milestone shape with `var(--um-*)` skin tokens |
| Era | `ed.Era` | drawn as editorial timeline era shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as editorial timeline comment shape with `var(--um-*)` skin tokens |
| Follows | `ed.Follows` | routed connector styled for follows |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/sysml2.js`): `timeline-date` (milestone should provide a parseable date or numeric timestamp); `timeline-order` (causal link should progress forward in chronological order).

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
