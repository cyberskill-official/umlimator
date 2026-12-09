# Conformance: the SysML v2 interconnection view

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.interconnection"` is a SysML v2 interconnection view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.interconnection')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-interconnection.json`](../../../examples/types/sysml2-interconnection.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Part | `sysml2.Part`; props `type` | nested `«part»` boundary frame or part block with side port squares |
| Boundary port | `sysml2.Port`; props `dir`, `item` | directional boundary port card (`in`/`out`/`inout`) with directional arrow badge |
| Interface | `sysml2.Interface` | chamfered octagon interface block |
| Flow item | `sysml2.Item` | stadium flow item pill |
| Package | `sysml2.Package` | nested `«package»` boundary frame |
| Flow | `sysml2.Flow` | directed solid flow arrow |
| Binding (=) | `sysml2.Binding` | solid binding connector labeled `=` |
| Interface connector | `sysml2.InterfaceConn` | open-arrow interface link |
| Allocation | `sysml2.Allocation` | dashed allocation connector |

Rules (`src/packs/sysml2.js`): `ic-port-dir` (port direction must be `in`, `out`, or `inout` when specified).

**Layout & flow:** Deterministic layered layout with nested boundary containers honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

External non-standard connectors outside the listed element/line types are left as default flow links or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively.

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
