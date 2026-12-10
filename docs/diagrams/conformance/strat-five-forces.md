# Conformance: Porter's Five Forces

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.five-forces"` is a Porter's Five Forces competitive analysis diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-five-forces.json`](../../../examples/types/strat-five-forces.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Industry Rivalry | `strat.Rivalry`; props `intensity`, `summary` | central beveled octagon with 5-segment pressure gauge |
| Competitive Force | `strat.Force`; props `force` (`entrants`/`buyers`/`suppliers`/`substitutes`), `intensity` | N/S/W/E force card with 1..5 intensity gauge |
| Force Pressure | `strat.Pressure` | inward-converging pressure arrow onto Rivalry |

Rules (`src/packs/strategy.js`): `forces-intensity` (intensity must be a finite number in `[1, 5]`).

**Layout & flow:** Symmetrical N/S/W/E radial convergence honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

External non-standard extensions outside the listed element/line types are flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively.

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m8.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
