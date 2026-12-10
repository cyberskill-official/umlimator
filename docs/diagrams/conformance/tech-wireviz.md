# Conformance: the wireviz harness & pinout

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/tech`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"tech.wireviz"` is a wireviz harness & pinout. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/tech` (or loaded on demand via `loadDiagramPack('tech.wireviz')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/tech-wireviz.json`](../../../examples/types/tech-wireviz.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Connector | `tech.Connector`; props `pinCount`, `gender` | drawn as wireviz harness & pinout connector shape with `var(--um-*)` skin tokens |
| Cable | `tech.Cable`; props `wireCount`, `gauge` | drawn as wireviz harness & pinout cable shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as wireviz harness & pinout comment shape with `var(--um-*)` skin tokens |
| Wire | `tech.Wire` | routed connector styled for wire |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/tech.js`): `wireviz-pin` (wire endpoint pin must be within connector pin list); `wireviz-ends` (wires must connect valid connectors or cables).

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
