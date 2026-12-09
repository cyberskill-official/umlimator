# Conformance: Business Model / Lean Canvas

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.canvas"` is a 9-block Business Model or Lean Canvas. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.canvas')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-canvas.json`](../../../examples/types/strat-canvas.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Canvas Item | `strat.CanvasItem`, `strat.Sticky`; props `block`, `tone`, `metric` | sticky note card inside its assigned canonical 9-block cell (`vp`, `cs`, `ch`, `cr`, `ka`, `kr`, `kp`, `cost`, `rev`) |
| Dependency | `strat.Dependency` | directed connector between canvas items |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/strategy.js`): `canvas-block` (items should map to one of the 9 canonical BMC/Lean blocks); `canvas-coverage` (at least 3 blocks populated).

**Layout & flow:** Canonical asymmetric 9-block grid honoring `direction`, `grid` snapping, and `view.layout` pins.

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

`tests/phase4-m8.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
