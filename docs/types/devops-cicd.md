---
title: "CI/CD pipeline & gates"
description: "CI/CD build, test, security scan stages, approval gates and rollback paths: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# CI/CD pipeline &amp; gates

<p class="ex-lead">CI/CD build, test, security scan stages, approval gates and rollback paths. A production release pipeline from Main Push through Build Container, Integration Suite, SBOM &amp; Trivy scan and Canary Release Gate to Production. The page below opens on it, <a href="/umlimator/examples/types/devops-cicd.html#view=cicd-pipe" target="_self">Production release pipeline</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/devops-cicd.html" title="CI/CD pipeline &amp; gates, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/devops-cicd.html" target="_self">Open full screen<span class="visually-hidden"> (CI/CD pipeline)</span></a><a href="/umlimator/examples/types/devops-cicd.pdf" target="_self">PDF<span class="visually-hidden"> (CI/CD pipeline)</span></a><a href="/umlimator/examples/types/devops-cicd.json" target="_self">Model<span class="visually-hidden"> (CI/CD pipeline)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Chevron Build, Test and Scan stages with pipeline glyphs and duration badges</li>
<li>Diamond Release Gate guarding Promotion to Production</li>
<li>Dashed Rollback arc from Production back to the Release Gate</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'devops.cicd'`.

| Type | Values |
|---|---|
| `CicdElementType` | `cicd.Stage`, `cicd.Trigger`, `cicd.Build`, `cicd.Test`, `cicd.Scan`, `cicd.Gate`, `cicd.Artifact`, `cicd.Environment` |
| `CicdLineType` | `cicd.Next`, `cicd.Promotes`, `cicd.Publishes`, `cicd.Rollback` |
| `CicdProps` | `duration`, `status` (`pass`, `warn`, `fail`, `pending`), `gateKind` (`manual`, `canary`, `policy`), `env` (`dev`, `staging`, `prod`), `version` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/devops-cicd.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"devops.cicd"` is a CI/CD pipeline & deployment gates diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('devops.cicd')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/devops-cicd.json`](../../examples/types/devops-cicd.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stage / Build / Test / Scan | `cicd.Stage`, `cicd.Build`, `cicd.Test`, `cicd.Scan`; props `duration`, `status` | chevron pipeline stages with `devops.pipeline` glyph and status pill |
| Trigger | `cicd.Trigger` | folded-document commit/webhook trigger card |
| Approval Gate | `cicd.Gate`; props `gateKind`, `status` | diamond manual/canary/policy approval gate |
| Artifact / Environment | `cicd.Artifact`, `cicd.Environment`; props `env`, `version` | stadium artifact and environment target badges |
| Connectors | `cicd.Next`, `cicd.Promotes`, `cicd.Publishes`, `cicd.Rollback` | forward pipeline transitions and dashed rollback arc |

Rules (`src/packs/devops.js`): `cicd-gate-prod` (prod environments preceded by a Gate or Scan); `cicd-rollback-target` (rollback connects back to an earlier stage).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the CI/CD subset fall back to plain `Stage` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `timeline-sweep` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
