# Conformance: the freeform whiteboard

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ed.freeform"` is a freeform whiteboard. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('ed.freeform')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ed-freeform.json`](../../../examples/types/ed-freeform.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Sticky | `ed.Sticky`; props `x`, `y`, `tone` | drawn as freeform whiteboard sticky shape with `var(--um-*)` skin tokens |
| Card | `ed.Card` | drawn as freeform whiteboard card shape with `var(--um-*)` skin tokens |
| Frame | `ed.Frame` | drawn as freeform whiteboard frame shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as freeform whiteboard comment shape with `var(--um-*)` skin tokens |
| Connector | `ed.Connector` | routed connector styled for connector |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/sysml2.js`): `freeform-bounds` (whiteboard node x, y, w, h must be finite numbers when provided).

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
