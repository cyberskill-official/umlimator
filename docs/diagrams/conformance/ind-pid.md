# Conformance: the P&ID (piping & instrumentation)

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/hw`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ind.pid"` is an ISA-5.1 Piping & Instrumentation Diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/hw` (or loaded on demand via `loadDiagramPack('ind.pid')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ind-pid.json`](../../../examples/types/ind-pid.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Process & instrument | `ind.Vessel`, `ind.Pump`, `ind.Valve`, `ind.HeatExchanger`, `ind.Instrument`, `ind.Sensor` | ISA-5.1 equipment and instrument symbols via `TYPED_SHAPES.pidSymbol` and `ind.valve`/`ind.pump` glyphs with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Pipe & signal | `ind.ProcessPipe`, `ind.SignalLine`, `ind.PneumaticLine` | solid process pipes and dashed instrument signal lines |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/hw.js`): `pid-tag` (warns when instruments or valves omit an ISA-5.1 loop tag).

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
