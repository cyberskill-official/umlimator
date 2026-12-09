# Conformance: the user journey map

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.journey"` is a user journey map. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.journey')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-journey.json`](../../../examples/types/strat-journey.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stage | `strat.Stage` | drawn as user journey map stage shape with `var(--um-*)` skin tokens |
| Step | `strat.Step`; props `score`, `painPoint`, `actor` | drawn as user journey map step shape with `var(--um-*)` skin tokens |
| Pain point | `strat.PainPoint` | drawn as user journey map pain point shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as user journey map comment shape with `var(--um-*)` skin tokens |
| Flow | `strat.Flow` | routed connector styled for flow |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/strategy.js`): `journey-score` (journey step emotion score must be a number in [-5, 5]); `journey-pain` (steps with negative emotion score should flag painPoint or mitigation).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/packs-1.test.mjs`, `tests/packs-2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
