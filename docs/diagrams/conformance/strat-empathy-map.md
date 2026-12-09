# Conformance: User Empathy Map

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.empathy-map"` is a 4-quadrant User Empathy Map with a bottom Pains/Gains tray. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-empathy-map.json`](../../../examples/types/strat-empathy-map.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Persona | `strat.Persona` | central actor silhouette at the quadrant intersection |
| Empathy Note | `strat.Insight`; props `quadrant` (`says`/`thinks`/`does`/`feels`/`pains`/`gains`) | sticky note packed inside its quadrant or Pains/Gains tray |
| Relation | `strat.Relation` | connector between empathy notes |

Rules (`src/packs/strategy.js`): `empathy-quadrant` (quadrant must be `says`, `thinks`, `does`, `feels`, `pains`, or `gains`).

**Layout & flow:** Central persona with 4 radial quadrants and Pains/Gains tray honoring `grid` snapping and `view.layout` pins.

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
