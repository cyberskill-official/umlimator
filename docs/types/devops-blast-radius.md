---
title: "Incident blast radius & failure propagation"
description: "Concentric incident failure propagation rings, circuit breakers and fallbacks: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Incident blast radius &amp; failure propagation

<p class="ex-lead">Concentric incident failure propagation rings, circuit breakers and fallbacks. A Primary DB Pool SEV-1 incident radiating across Tier 1 Orders API and Tier 2 Storefront Cart while halted by Catalog Breaker and Read-Only Cache. The page below opens on it, <a href="/umlimator/examples/types/devops-blast-radius.html#view=blast-map" target="_self">DB pool incident blast radius</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/devops-blast-radius.html" title="Incident blast radius &amp; failure propagation, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/devops-blast-radius.html" target="_self">Open full screen<span class="visually-hidden"> (Blast radius)</span></a><a href="/umlimator/examples/types/devops-blast-radius.pdf" target="_self">PDF<span class="visually-hidden"> (Blast radius)</span></a><a href="/umlimator/examples/types/devops-blast-radius.json" target="_self">Model<span class="visually-hidden"> (Blast radius)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Concentric Tier 0, Tier 1 and Tier 2 dashed impact rings around Primary DB Pool</li>
<li>Severity and impact percentage badges across origin, direct and cascading nodes</li>
<li>Shield Circuit Breaker bulkhead and Fallback isolation with Trace and Fault modes</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'devops.blast-radius'`.

| Type | Values |
|---|---|
| `BlastRadiusElementType` | `blast.Origin`, `blast.DirectDep`, `blast.Cascading`, `blast.CircuitBreaker`, `blast.Fallback` |
| `BlastRadiusLineType` | `blast.Propagates`, `blast.Isolates`, `blast.Degrades`, `blast.FallbacksTo` |
| `BlastRadiusProps` | `tier`, `severity` (`sev1`, `sev2`, `sev3`), `tripped`, `impactPct` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/devops-blast-radius.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"devops.blast-radius"` is an incident blast radius & failure propagation diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('devops.blast-radius')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/devops-blast-radius.json`](../../examples/types/devops-blast-radius.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Concentric Rings | computed from `blast.Origin` | dashed Tier 0 / Tier 1 / Tier 2 radial impact circles |
| Origin / Direct / Cascading | `blast.Origin`, `blast.DirectDep`, `blast.Cascading`; props `tier`, `severity`, `impactPct` | severity-colored cards with impact tier and `%` badges |
| Circuit Breaker / Fallback | `blast.CircuitBreaker`, `blast.Fallback`; props `tripped` | shield bulkhead isolation node and dashed stadium fallback |
| Connectors | `blast.Propagates`, `blast.Isolates`, `blast.Degrades`, `blast.FallbacksTo` | propagation failure paths and circuit-breaker isolation edges |

Rules (`src/packs/devops.js`): `blast-origin` (blast radius views identify a `blast.Origin`); `blast-circuit-breaker` (cascading dependencies guarded by a CircuitBreaker or Fallback).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the blast radius subset fall back to plain `Direct Dep` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, interactive `trace` and `fault` simulations, and `topology-pulse` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
