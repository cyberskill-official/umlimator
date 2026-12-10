# Conformance: Value Proposition Canvas

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.vpc"` is a Value Proposition Canvas. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-vpc.json`](../../../examples/types/strat-vpc.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Value Map items | `strat.Product`, `strat.GainCreator`, `strat.PainReliever` | sticky notes positioned in the square Value Map sectors |
| Customer Profile items | `strat.Job`, `strat.Gain`, `strat.Pain` | sticky notes positioned in the circular Customer Profile wedges |
| Fit bridge | `strat.Fit` | directed fit link across the center FIT bridge |

Rules (`src/packs/strategy.js`): `vpc-balance` (items should appear on both Value Map and Customer Profile sides).

**Layout & flow:** Dual square/circle Osterwalder canvas honoring `grid` snapping and `view.layout` pins.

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
