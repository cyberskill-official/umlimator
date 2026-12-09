# Conformance: the System Dynamics stock & flow diagram

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sys.stock-flow"` is a System Dynamics stock & flow diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sys.stock-flow')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sys-stock-flow.json`](../../../examples/types/sys-stock-flow.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stock reservoir | `sys.Stock`; props `initial`, `unit`, `level` | double-walled reservoir box with proportional fill-level bar |
| Flow valve | `sys.FlowValve`; props `rate` | hourglass bowtie valve with T-stem handle |
| Auxiliary variable | `sys.Auxiliary`; props `rate` | circular converter node with inner dashed ring |
| Source / sink | `sys.SourceSink` | wavy cloud boundary node |
| Loop marker | `sys.LoopMarker`; props `polarity` | circular reinforcing/balancing (`R`/`B`) loop arc indicator |
| Material flow | `sys.MaterialFlow` | heavy flow pipe arrow |
| Causal info link | `sys.InfoLink`; props `polarity` | dashed causal link annotated with `+` or `-` |
| Delay link | `sys.DelayLink` | dotted delayed causal link |

Rules (`src/packs/sysml2.js`): `sd-polarity` (info link polarity must be `+` or `-` when specified).

**Layout & flow:** Deterministic layered layout honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Continuous ODE numerical simulation solvers are out of scope; the diagram visualizes structure, rates, and loop circulation motion. Styling uses `var(--um-*)` CSS custom properties exclusively.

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
