---
title: "Digital timing waveform"
description: "WaveDrom digital timing waveforms with clock, signals and trigger edges: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Digital timing waveform

<p class="ex-lead">WaveDrom digital timing waveforms with clock, signals and trigger edges. A hardware handshake waveform showing clk, valid, ready and labeled data bus transitions with a trigger edge. The page below opens on it, <a href="/umlimator/examples/types/tech-wavedrom.html#view=wavedrom" target="_self">Handshake waveform</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/tech-wavedrom.html" title="Digital timing waveform, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/tech-wavedrom.html" target="_self">Open full screen<span class="visually-hidden"> (Digital waveform)</span></a><a href="/umlimator/examples/types/tech-wavedrom.pdf" target="_self">PDF<span class="visually-hidden"> (Digital waveform)</span></a><a href="/umlimator/examples/types/tech-wavedrom.json" target="_self">Model<span class="visually-hidden"> (Digital waveform)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Clock (p), binary (0/1), high-Z/unknown (x) and data (=) waveform tracks</li>
<li>Labeled data segments and cross-signal timing trigger edge</li>
<li>Validated WaveDrom token strings</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'tech.wavedrom'`.

| Type | Values |
|---|---|
| `TechWavedromElementType` | `tech.Signal`, `uml.Comment` |
| `TechWavedromLineType` | `tech.Trigger`, `uml.CommentLink` |
| `tech.Signal` | `wave` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/tech-wavedrom.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/tech`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"tech.wavedrom"` is a digital timing waveform. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/tech` (or loaded on demand via `loadDiagramPack('tech.wavedrom')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/tech-wavedrom.json`](../../examples/types/tech-wavedrom.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Signal | `tech.Signal`; props `wave` | drawn as digital timing waveform signal shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as digital timing waveform comment shape with `var(--um-*)` skin tokens |
| Timing edge | `tech.Trigger` | routed connector styled for timing edge |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/tech.js`): `wavedrom-wave` (signal wave string must only contain valid waveform tokens (0,1,x,z,p,n,h,l,.,=)); `wavedrom-data` (data array should supply labels for all = data segments).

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
