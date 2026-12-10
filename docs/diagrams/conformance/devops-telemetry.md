# Conformance: the observability & golden signals

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"devops.telemetry"` is an observability & golden signals telemetry diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('devops.telemetry')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/devops-telemetry.json`](../../../examples/types/devops-telemetry.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Service | `tel.Service`; props `slo`, `latencyMs`, `errorRate` | chamfer service card with SLO pill |
| Collector / Metrics / Logs / Traces | `tel.Collector`, `tel.Metrics`, `tel.Logs`, `tel.Traces`; props `series`, `slo`, `status` | telemetry cards embedding inline `sparkPath` sparklines and dashed SLO threshold lines |
| Alert Rule / Pager | `tel.AlertRule`, `tel.Pager`; props `threshold`, `status` | sparkline alert card and shield pager sink |
| Connectors | `tel.Emits`, `tel.Collects`, `tel.Evaluates`, `tel.Triggers` | telemetry emission and alert trigger connectors |

Rules (`src/packs/devops.js`): `tel-slo-threshold` (alert rules specify a numeric threshold or SLO target).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Elements outside the telemetry subset fall back to plain `Service` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, interactive `fault` spike simulation, and `topology-pulse` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
