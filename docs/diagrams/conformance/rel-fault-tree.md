# Conformance: the fault tree analysis

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"rel.fault-tree"` is an IEC 61025 fault tree analysis diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('rel.fault-tree')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/rel-fault-tree.json`](../../../examples/types/rel-fault-tree.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Top event | `rel.TopEvent`; props `p` | chamfered top failure box with probability badge |
| Intermediate event | `rel.IntermediateEvent`; props `p` | subsystem fault card with probability badge |
| Logic gate | `rel.Gate`; props `gate` (`AND`, `OR`, `NAND`, `NOR`, `XOR`, `INHIBIT`, `PRIORITY-AND`) | IEC 61025 gate symbol (`TYPED_SHAPES.gatePath`) |
| Basic event | `rel.BasicEvent`; props `p` | IEC 61025 circular basic fault node |
| Undeveloped event | `rel.UndevelopedEvent`; props `p` | IEC 61025 diamond undeveloped event |
| House event | `rel.HouseEvent`; props `state` | IEC 61025 pentagon house event |
| Fault input | `rel.FaultInput` | routed fault dependency arrow |
| Conditioning | `rel.Conditioning` | dashed conditioning input edge |

Rules (`src/packs/sec.js`): `fta-probability` (event failure probability p must be between 0 and 1); `fta-gate-kind` (gate must be a valid IEC 61025 kind); `fta-acyclic` (fault tree cannot contain cycles).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `stableFrom` pins.

## Left out

Monte Carlo time-dependent failure simulation is left to external reliability solvers. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m4.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
