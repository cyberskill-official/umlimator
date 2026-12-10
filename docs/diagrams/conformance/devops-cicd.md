# Conformance: the CI/CD pipeline & gates

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"devops.cicd"` is a CI/CD pipeline & deployment gates diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('devops.cicd')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/devops-cicd.json`](../../../examples/types/devops-cicd.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stage / Build / Test / Scan | `cicd.Stage`, `cicd.Build`, `cicd.Test`, `cicd.Scan`; props `duration`, `status` | chevron pipeline stages with `devops.pipeline` glyph and status pill |
| Trigger | `cicd.Trigger` | folded-document commit/webhook trigger card |
| Approval Gate | `cicd.Gate`; props `gateKind`, `status` | diamond manual/canary/policy approval gate |
| Artifact / Environment | `cicd.Artifact`, `cicd.Environment`; props `env`, `version` | stadium artifact and environment target badges |
| Connectors | `cicd.Next`, `cicd.Promotes`, `cicd.Publishes`, `cicd.Rollback` | forward pipeline transitions and dashed rollback arc |

Rules (`src/packs/devops.js`): `cicd-gate-prod` (prod environments preceded by a Gate or Scan); `cicd-rollback-target` (rollback connects back to an earlier stage).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Elements outside the CI/CD subset fall back to plain `Stage` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `timeline-sweep` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
