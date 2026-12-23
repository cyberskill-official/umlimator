# Conformance: the SysML v2 action flow view

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.action-flow"` is a SysML v2 action flow view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.action-flow')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-action-flow.json`](../../../examples/types/sysml2-action-flow.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Start node | `sysml2.StartNode` | solid-core initial control circle |
| Action | `sysml2.Action`; props `duration`, `guard` | stadium rounded action block with parameter pin squares |
| Decision | `sysml2.Decision` | diamond conditional branch gateway |
| Fork / join | `sysml2.ForkJoin` | thick solid synchronization bar |
| Parameter pin | `sysml2.Pin` | square pin badge block |
| Done node | `sysml2.DoneNode` | bullseye activity final circle |
| Partition | `sysml2.Partition` | swimlane/partition frame |
| Succession | `sysml2.Succession` | solid control succession arrow |
| Item flow | `sysml2.ItemFlow` | dashed item/object flow arrow |
| Control flow | `sysml2.ControlFlow` | solid control flow arrow |

Rules (`src/packs/sysml2.js`): `action-self-control` (start, done, and fork/join nodes cannot self-loop).

**Layout & flow:** Deterministic layered layout with partition frames honoring `direction`, `grid` snapping, and `view.layout` pins.

**A decision's question:** drawn whole on one row where it is up to 108 px wide (about 18 letters), and on two rows of up to 132 px each past that, the diamond as wide as its rows need. A question longer than two rows hold has its second row cut, with an ellipsis; `describe()` and the accessible name say it whole.

## Left out

External behavioral semantics outside the listed element/line types are drawn with default action styling or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively.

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
