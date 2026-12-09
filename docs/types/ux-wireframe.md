---
title: "Low-Fidelity UI Wireframe & Screen Flow"
description: "Low-fidelity UI wireframe browser frames connected by user click transitions: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Low-Fidelity UI Wireframe &amp; Screen Flow

<p class="ex-lead">Low-fidelity UI wireframe browser frames connected by user click transitions. A SaaS checkout wireframe flow from Plan Pricing through Payment Details and 3DS Verification modal to Workspace Ready. The page below opens on it, <a href="/umlimator/examples/types/ux-wireframe.html#view=wireframe" target="_self">Checkout Screen Flow</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ux-wireframe.html" title="Low-Fidelity UI Wireframe &amp; Screen Flow, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ux-wireframe.html" target="_self">Open full screen<span class="visually-hidden"> (UI wireframe flow)</span></a><a href="/umlimator/examples/types/ux-wireframe.pdf" target="_self">PDF<span class="visually-hidden"> (UI wireframe flow)</span></a><a href="/umlimator/examples/types/ux-wireframe.json" target="_self">Model<span class="visually-hidden"> (UI wireframe flow)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Browser window wireframe cards with URL bars and skeleton UI blocks</li>
<li>Highlighted CTA button hotspots inside each screen</li>
<li>Labeled click and redirect transition arrows between screens and modals</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ux.wireframe'`.

| Type | Values |
|---|---|
| `UxWireframeElementType` | `ux.Screen`, `ux.Modal`, `ux.Drawer`, `uml.Comment` |
| `UxWireframeLineType` | `ux.Transition`, `ux.Click`, `ux.Redirect`, `uml.CommentLink` |
| `UxWireframeProps` | `url`, `cta`, `blocks` (array of skeleton block types), `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ux-wireframe.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ux`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ux.wireframe"` is a low-fidelity UI wireframe and screen flow diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ux` (or loaded on demand via `loadDiagramPack('ux.wireframe')`). The example is [`examples/types/ux-wireframe.json`](../../examples/types/ux-wireframe.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Screen / Modal / Drawer | `ux.Screen`, `ux.Modal`, `ux.Drawer`; props `url`, `cta`, `blocks` | browser wireframe window with skeleton UI blocks and highlighted CTA hotspot |
| Transition / Click / Redirect | `ux.Transition`, `ux.Click`, `ux.Redirect` | orthogonal click-flow connector between screens |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/ux.js`): `wireframe-flow` (transitions connect included screens); `wireframe-cta` (screens with outgoing transitions specify a CTA or action label).

**Layout & flow:** Left-to-right or top-down screen flow honoring `direction`, `grid` snapping, and `view.layout` pins.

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
