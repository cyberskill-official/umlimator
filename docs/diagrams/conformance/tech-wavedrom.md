# Conformance: the digital timing waveform

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/tech`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"tech.wavedrom"` is a digital timing waveform. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/tech` (or loaded on demand via `loadDiagramPack('tech.wavedrom')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/tech-wavedrom.json`](../../../examples/types/tech-wavedrom.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Signal | `tech.Signal`; props `wave` | drawn as digital timing waveform signal shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as digital timing waveform comment shape with `var(--um-*)` skin tokens |
| Timing edge | `tech.Trigger` | routed connector styled for timing edge |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/tech.js`): `wavedrom-wave` (signal wave string must only contain valid waveform tokens (0,1,x,z,p,n,h,l,.,=)); `wavedrom-data` (data array should supply labels for all = data segments).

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
