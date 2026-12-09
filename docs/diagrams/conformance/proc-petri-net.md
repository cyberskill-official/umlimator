# Conformance: Petri net (places, transitions & tokens)

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.petri-net"` is a **Place/Transition Petri Net** (circular Places displaying discrete token dots, double-ring Sink Places, thick solid Transition bars, Timed Transitions, directed weighted Arcs, and hollow-circle Inhibitor Arcs). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-petri-net.json`](../../../examples/types/proc-petri-net.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Place / Sink Place | `petri.Place`, `petri.SinkPlace`; props `tokens` | circular place (double-ring for sink) with discrete token dots or count |
| Transition / Timed | `petri.Transition`, `petri.TimedTransition` | thick solid rectangular transition bar (hollow-accented for timed) |
| Arcs | `petri.Arc`, `petri.InhibitorArc`, `petri.ResetArc`; props `weight` | weighted arrow, hollow-circle inhibitor tip, and dashed reset arc |

Rules (`src/packs/proc.js`): `petri-bipartite` (arcs connect Place to Transition or Transition to Place); `petri-tokens-nonneg` (token markings are non-negative integers).

**Layout & flow:** Deterministic bipartite net layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `state-transition` firing tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
