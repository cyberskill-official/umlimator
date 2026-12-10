# Conformance: Competitive Feature Comparison Matrix

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.feature-matrix"` is a competitive feature comparison matrix. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-feature-matrix.json`](../../../examples/types/strat-feature-matrix.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Product / Competitor | `strat.Product`; props `isOurs`, `price` | top column header pill with highlighted "Our Product" styling |
| Feature Row | `strat.Feature`; props `category`, `scores` | row label card paired with vector Harvey Balls (`✓` Full, `◐` Partial, `○` None) |
| Compare | `strat.Compare` | optional comparison link |

Rules (`src/packs/strategy.js`): `feature-support` (support values must be `full`, `partial`, `none`, boolean, or tier string).

**Layout & flow:** Column × row comparison grid honoring `grid` snapping, `view.layout` pins, and `compare` simulation control.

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
