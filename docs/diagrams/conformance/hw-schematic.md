# Conformance: the electronic circuit schematic

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/hw`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"hw.schematic"` is an electronic circuit schematic. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/hw` (or loaded on demand via `loadDiagramPack('hw.schematic')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/hw-schematic.json`](../../../examples/types/hw-schematic.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Component | `hw.VCC`, `hw.Resistor`, `hw.Capacitor`, `hw.Inductor`, `hw.Diode`, `hw.IC`, `hw.GND` | IEEE zigzag resistor, capacitor plates, inductor coils, diode symbol, IC pinout, and VCC/GND rails with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Electrical net | `hw.Net`, `hw.PowerNet` | orthogonal net wire |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/hw.js`): `schematic-value` (warns when passive components omit their `value` prop).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

## Left out

External non-standard extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m9a.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
