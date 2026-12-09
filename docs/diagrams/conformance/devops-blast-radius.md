# Conformance: the incident blast radius & failure propagation

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"devops.blast-radius"` is an incident blast radius & failure propagation diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('devops.blast-radius')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/devops-blast-radius.json`](../../../examples/types/devops-blast-radius.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Concentric Rings | computed from `blast.Origin` | dashed Tier 0 / Tier 1 / Tier 2 radial impact circles |
| Origin / Direct / Cascading | `blast.Origin`, `blast.DirectDep`, `blast.Cascading`; props `tier`, `severity`, `impactPct` | severity-colored cards with impact tier and `%` badges |
| Circuit Breaker / Fallback | `blast.CircuitBreaker`, `blast.Fallback`; props `tripped` | shield bulkhead isolation node and dashed stadium fallback |
| Connectors | `blast.Propagates`, `blast.Isolates`, `blast.Degrades`, `blast.FallbacksTo` | propagation failure paths and circuit-breaker isolation edges |

Rules (`src/packs/devops.js`): `blast-origin` (blast radius views identify a `blast.Origin`); `blast-circuit-breaker` (cascading dependencies guarded by a CircuitBreaker or Fallback).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Elements outside the blast radius subset fall back to plain `Direct Dep` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, interactive `trace` and `fault` simulations, and `topology-pulse` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
