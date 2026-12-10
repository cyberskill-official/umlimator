# Conformance: the context window & token budget diagram

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.context-budget"` is a proportional token budget allocation diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.context-budget')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-context-budget.json`](../../../examples/types/ai-context-budget.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Token Allocation Slice | `ai.BudgetSegment`; props `category` (`system`, `rag`, `tools`, `history`, `output`, `free`), `tokens`, `beforeTokens` | proportional segmented bar slices with top accent rail, token count, and percentage label |
| Window Ceiling | `view.props.limit` / `view.props.maxTokens` | dashed ceiling marker line with total vs capacity readout |

Rules (`src/packs/ai.js`): `budget-tokens` (budget segment token counts must be non-negative finite numbers); `budget-overflow` (allocated tokens should not exceed context window capacity).

**Layout & flow:** Proportional stacked linear layout honoring `direction` (`right` horizontal or `down` vertical), `grid` snapping, and `view.layout` pin ordering, with `compare` before/after morph controls.

## Left out

Per-token BPE subword splits are not rendered. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m1.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
