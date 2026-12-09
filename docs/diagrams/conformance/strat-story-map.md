# Conformance: the user story map

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.story-map"` is a user story map. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.story-map')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-story-map.json`](../../../examples/types/strat-story-map.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Activity | `strat.Activity` | drawn as user story map activity shape with `var(--um-*)` skin tokens |
| Task | `strat.Task` | drawn as user story map task shape with `var(--um-*)` skin tokens |
| Story | `strat.Story`; props `release`, `points` | drawn as user story map story shape with `var(--um-*)` skin tokens |
| Release | `strat.Release` | drawn as user story map release shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as user story map comment shape with `var(--um-*)` skin tokens |
| Dependency | `strat.Dependency` | routed connector styled for dependency |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/strategy.js`): `story-orphan` (stories should belong to a parent task or activity); `story-release` (story release should name a declared release when releases are listed).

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
