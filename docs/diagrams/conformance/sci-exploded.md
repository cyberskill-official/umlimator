# Conformance: the exploded subsystem view

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.exploded"` is a exploded subsystem view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.exploded')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-exploded.json`](../../../examples/types/sci-exploded.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Assembly | `sci.Assembly` | drawn as exploded subsystem view assembly shape with `var(--um-*)` skin tokens |
| Part | `sci.Part`; props `offset` | drawn as exploded subsystem view part shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as exploded subsystem view comment shape with `var(--um-*)` skin tokens |
| Explode axis | `sci.ExplodeAxis` | routed connector styled for explode axis |
| Fastener | `sci.Fastener` | routed connector styled for fastener |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/sci.js`): `exploded-offset` (part explosion offset must be a finite number).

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
