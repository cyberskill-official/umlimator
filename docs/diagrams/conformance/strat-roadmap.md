# Conformance: Now / Next / Later Product Roadmap

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.roadmap"` is a horizon-based product roadmap. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-roadmap.json`](../../../examples/types/strat-roadmap.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Theme Lane | `strat.Theme`; props `tone` | horizontal theme swimlane across horizons |
| Initiative / Milestone | `strat.Initiative`, `strat.Milestone`; props `horizon`, `status`, `owner` | stadium pill or diamond milestone placed in its horizon column |
| Dependency | `strat.Dependency` | dashed red-yarn dependency arc |

Rules (`src/packs/strategy.js`): `roadmap-horizon` (horizon should match declared horizons); `roadmap-cycle` (dependencies must be acyclic).

**Layout & flow:** Swimlanes × horizons grid honoring `direction`, `grid` snapping, and `view.layout` pins.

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
