# Conformance: the corporate ownership & legal entity tree

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/fin`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"fin.entity-tree"` is a corporate ownership and legal entity hierarchy. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/fin` (or loaded on demand via `loadDiagramPack('fin.entity-tree')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/fin-entity-tree.json`](../../../examples/types/fin-entity-tree.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Legal Entities | `fin.HoldCo`, `fin.OpCo`, `fin.Subsidiary`, `fin.SPV`, `fin.Trust`, `fin.Branch`, `fin.Jurisdiction`; props `jurisdiction`, `equity`, `entityForm` | chamfered HoldCo, beveled OpCo/Subsidiary, double-walled SPV/Trust, folded-corner Branch, and jurisdiction containers |
| Ownership & Control | `fin.Owns`, `fin.Controls`, `fin.Fiduciary`; props `pct`, `votingPct` | orthogonal hierarchy connectors with ownership `%` labels and filled-diamond/dashed markers |

Rules (`src/packs/fin.js`): `entity-ownership-pct` (ownership percentage on `fin.Owns` edges must be in `0..100` and total equity into an entity must not exceed `100%`); `entity-cycle` (corporate ownership tree must be acyclic).

**Layout & flow:** Deterministic top-down (or right-flowing) hierarchy honoring `direction`, `grid` snapping, and `view.layout` pins, with `hierarchy-unfold` motion.

## Left out

Full cap-table share-class schedules and tax consolidation filings are left out. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m1.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
