# Conformance: the procedure & stage framework

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ops.procedure"` is a procedure & stage framework. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ops` (or loaded on demand via `loadDiagramPack('ops.procedure')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ops-procedure.json`](../../../examples/types/ops-procedure.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stage | `ops.Stage`; props `order`, `gate` | drawn as procedure & stage framework stage shape with `var(--um-*)` skin tokens |
| Step | `ops.Step`; props `stepNumber`, `owner`, `duration`, `automated`, `rollback` | drawn as procedure & stage framework step shape with `var(--um-*)` skin tokens |
| Gate | `ops.Gate`; props `owner` | drawn as procedure & stage framework gate shape with `var(--um-*)` skin tokens |
| Checkpoint | `ops.Checkpoint` | drawn as procedure & stage framework checkpoint shape with `var(--um-*)` skin tokens |
| Next Step | `ops.Next` | routed connector styled for next step |
| Branch | `ops.Branch` | routed connector styled for branch |
| Rollback | `ops.Rollback` | routed connector styled for rollback |

Rules (`src/packs/ops.js`): `procedure-stage-empty` (each procedure stage holds at least one step); `procedure-gate-owner` (approval gates name an owner or criteria).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `stableFrom` pins.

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
