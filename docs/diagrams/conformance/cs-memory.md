# Conformance: the memory layout diagram

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cs`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cs.memory"` is a stack, heap, and struct alignment memory layout diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cs` (or loaded on demand via `loadDiagramPack('cs.memory')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/cs-memory.json`](../../../examples/types/cs-memory.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Region & slot | `cs.Region`, `cs.Frame`, `cs.Field`, `cs.Padding`, `cs.HeapBlock` | hex-addressed memory grid cells, hatched padding slots, and heap blocks with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Pointer | `cs.Pointer`, `cs.References` | routed pointer arrow from stack/struct slot to target block |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/cs.js`): `memory-size` (field size must be a positive byte count) and `memory-overlap` (explicit byte offsets within the same region must not overlap).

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
