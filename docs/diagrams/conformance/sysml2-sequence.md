# Conformance: the SysML v2 sequence view

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.sequence"` is a SysML v2 sequence view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.sequence')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-sequence.json`](../../../examples/types/sysml2-sequence.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Part lifeline | `sysml2.PartLifeline` | `«part»` header box with dashed vertical lifeline stem and activation bars |
| Actor lifeline | `sysml2.ActorLifeline` | silhouette actor header with dashed vertical lifeline stem |
| Combined fragment | `sysml2.CombinedFragment`; props `operator`, `covers`, `fromMsg`, `toMsg` | pentagon-tabbed `loop` / `alt` / `opt` / `par` interaction frame |
| Message | `sysml2.Message`; props `sort` | horizontal/self message arrow styled by `sync`, `async`, `reply`, or `event` |

Rules (`src/packs/sysml2.js`): `seq-message-ends` (every sequence message must connect two lifelines in the view); `seq-sort` (message sort must be `sync`, `async`, `reply`, or `event`).

**Layout & flow:** Deterministic ordered lifeline columns and sequential top-to-bottom message rows honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Time-constraint rulers across messages are omitted; use `uml.timing` for metric timing rulers. Styling uses `var(--um-*)` CSS custom properties exclusively.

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
