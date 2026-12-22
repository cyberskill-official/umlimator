# Conformance: the SysML v2 grid / matrix view

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.grid"` is a SysML v2 grid / matrix view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.grid')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-grid.json`](../../../examples/types/sysml2-grid.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Row item | `sysml2.RowItem`; props `kind`, `reqId` | row header card with kind stereotype and optional requirement ID |
| Column item | `sysml2.ColItem`; props `kind` | column header card with target element stereotype |
| Satisfy | `sysml2.Satisfy` | matrix cell badge with `✓` (`satisfy`) |
| Verify | `sysml2.Verify` | matrix cell badge with `●` (`verify`) |
| Allocate | `sysml2.Allocate` | matrix cell badge with `→` (`alloc`) |

Rules (`src/packs/sysml2.js`): `grid-rel-type` (matrix relationship should use `sysml2.Satisfy`, `sysml2.Verify`, or `sysml2.Allocate`).

**Layout & flow:** Deterministic row-by-column traceability matrix honoring `direction` (transposing when `'down'`) and `grid` snapping. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

## Left out

Routed connector lines are suppressed in favor of crisp matrix cells (`untypedLine: null`). Styling uses `var(--um-*)` CSS custom properties exclusively.

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and matrix cells | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn header node carries an `aria-label` and participates in keyboard navigation, crosshair inspection, and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
