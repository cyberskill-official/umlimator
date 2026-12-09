---
title: "Six Sigma SIPOC diagram"
description: "Synchronized 5-column Supplier-Input-Process-Output-Customer process scope diagrams: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Six Sigma SIPOC diagram

<p class="ex-lead">Synchronized 5-column Supplier-Input-Process-Output-Customer process scope diagrams. An incident triage Six Sigma SIPOC map aligning Monitoring and Support suppliers across Pager Alerts, Triage/Fix processes, Restored Service outputs, and Users. The page below opens on it, <a href="/umlimator/examples/types/proc-sipoc.html#view=sipoc" target="_self">Incident triage SIPOC</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/proc-sipoc.html" title="Six Sigma SIPOC diagram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/proc-sipoc.html" target="_self">Open full screen<span class="visually-hidden"> (Six Sigma SIPOC)</span></a><a href="/umlimator/examples/types/proc-sipoc.pdf" target="_self">PDF<span class="visually-hidden"> (Six Sigma SIPOC)</span></a><a href="/umlimator/examples/types/proc-sipoc.json" target="_self">Model<span class="visually-hidden"> (Six Sigma SIPOC)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Five synchronized vertical S-I-P-O-C columns with chevron header banners</li>
<li>Stage cards carrying CTQ specification and SLA subtitles</li>
<li>Cross-column handoff flows validated for forward SIPOC progression</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'proc.sipoc'`.

| Type | Values |
|---|---|
| `SipocElementType` | `sipoc.Supplier`, `sipoc.Input`, `sipoc.Process`, `sipoc.Output`, `sipoc.Customer` |
| `SipocLineType` | `sipoc.Flow`, `sipoc.Feedback` |
| `SipocProps` | `spec` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/proc-sipoc.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.sipoc"` is a **Six Sigma SIPOC diagram** (five synchronized columns for Supplier, Input, Process, Output, and Customer with chevron column headers and cross-column handoff flows). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-sipoc.json`](../../examples/types/proc-sipoc.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Supplier / Input / Process / Output / Customer | `sipoc.Supplier`, `sipoc.Input`, `sipoc.Process`, `sipoc.Output`, `sipoc.Customer`; props `spec` | stage cards aligned inside 5 chevron-headed SIPOC columns |
| Flow / Feedback | `sipoc.Flow`, `sipoc.Feedback` | orthogonal cross-column arrows (dashed for feedback) |

Rules (`src/packs/proc.js`): `sipoc-five-columns` (all 5 SIPOC columns populated); `sipoc-forward-flow` (standard flows progress S -> I -> P -> O -> C).

**Layout & flow:** Synchronized 5-column layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `timeline-sweep` column tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
