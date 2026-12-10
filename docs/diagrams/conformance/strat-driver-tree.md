# Conformance: KPI / Metric Driver Tree

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.driver-tree"` is a KPI / metric driver tree. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.driver-tree')`). The example is [`examples/types/strat-driver-tree.json`](../../../examples/types/strat-driver-tree.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Root KPI / Driver / Lever | `strat.Kpi`, `strat.Driver`, `strat.Lever`; props `value`, `delta`, `operator` | chamfered root card or rounded driver card with metric readout and delta pill |
| Formula link | `strat.Formula` | orthogonal tree branch with arithmetic operator badge (`+`, `-`, `×`, `/`, `=`) |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/strategy.js`): `driver-operator` (operator must be one of `+`, `-`, `*`, `×`, `/`, `=`); `driver-cycle` (tree must be acyclic).

**Layout & flow:** Balanced hierarchical tree honoring `direction` (`right` or `down`), `grid` snapping, and `view.layout` pins.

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
