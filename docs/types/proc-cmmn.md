---
title: "Case management (CMMN)"
description: "CMMN CasePlanModel folder frames, stages, discretionary tasks, and entry/exit sentries: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Case management (CMMN)

<p class="ex-lead">CMMN CasePlanModel folder frames, stages, discretionary tasks, and entry/exit sentries. An insurance claim adjudication CMMN case plan inside a CasePlanModel folder frame with Docs Uploaded listener, discretionary Fraud Investigation, and Claim Settled milestone. The page below opens on it, <a href="/umlimator/examples/types/proc-cmmn.html#view=cmmn" target="_self">Insurance claim CMMN model</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/proc-cmmn.html" title="Case management (CMMN), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/proc-cmmn.html" target="_self">Open full screen<span class="visually-hidden"> (Case management (CMMN))</span></a><a href="/umlimator/examples/types/proc-cmmn.pdf" target="_self">PDF<span class="visually-hidden"> (Case management (CMMN))</span></a><a href="/umlimator/examples/types/proc-cmmn.json" target="_self">Model<span class="visually-hidden"> (Case management (CMMN))</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>CasePlanModel folder-tab container holding tasks, listeners, and milestones</li>
<li>Hollow EntrySentry and filled ExitSentry diamond criteria markers</li>
<li>Dashed Discretionary task border and connector styling</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'proc.cmmn'`.

| Type | Values |
|---|---|
| `CmmnElementType` | `cmmn.CasePlanModel`, `cmmn.Stage`, `cmmn.HumanTask`, `cmmn.ProcessTask`, `cmmn.CaseTask`, `cmmn.Milestone`, `cmmn.EventListener` |
| `CmmnLineType` | `cmmn.EntrySentry`, `cmmn.ExitSentry`, `cmmn.Discretionary`, `cmmn.OnPart` |
| `CmmnProps` | `role`, `discretionary`, `condition` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/proc-cmmn.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.cmmn"` is a **Case Management Model and Notation (CMMN) diagram** (outer CasePlanModel folder frame, Stage containers, Human/Process/Case Tasks, Milestones, Event Listeners, Discretionary dashed items, and hollow Entry / filled Exit Sentry diamond criteria). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-cmmn.json`](../../examples/types/proc-cmmn.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| CasePlanModel / Stage | `cmmn.CasePlanModel`, `cmmn.Stage` | outer folder frame and stage containers |
| Tasks | `cmmn.HumanTask`, `cmmn.ProcessTask`, `cmmn.CaseTask`; props `role`, `discretionary` | role/glyph-badged task cards (dashed when discretionary) |
| Milestone / Listener | `cmmn.Milestone`, `cmmn.EventListener`; props `condition` | stadium milestone pill and double-ring event listener |
| Sentries / Discretionary | `cmmn.EntrySentry`, `cmmn.ExitSentry`, `cmmn.Discretionary`, `cmmn.OnPart` | hollow entry diamond, filled exit diamond, and dashed discretionary links |

Rules (`src/packs/proc.js`): `cmmn-case-plan` (case items reside inside a CasePlanModel or Stage when present); `cmmn-sentry-target` (sentries connect valid case plan items).

**Layout & flow:** Deterministic case container layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `state-transition` case tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
