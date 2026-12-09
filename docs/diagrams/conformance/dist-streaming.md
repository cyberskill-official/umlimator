# Conformance: the event streaming partitions & consumers

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"dist.streaming"` is an event streaming partitions & consumer groups diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('dist.streaming')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/dist-streaming.json`](../../../examples/types/dist-streaming.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Producer | `stream.Producer` | chevron producer card emitting keyed records |
| Topic / Consumer Group | `stream.Topic`, `stream.ConsumerGroup`; props `partitions` | container frames grouping partitions and consumer instances |
| Partition | `stream.Partition`; props `offset`, `lag` | offset lane strip with numbered block cells and lag badge |
| Consumer | `stream.Consumer`; props `lag`, `group` | chamfer consumer card with group and lag pill |
| Connectors | `stream.Produces`, `stream.Assigns`, `stream.Consumes`, `stream.DLQ` | partition write, rebalance assignment, read, and DLQ connectors |

Rules (`src/packs/devops.js`): `stream-lag-warn` (warns when partition or consumer lag exceeds 100).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Elements outside the streaming subset fall back to plain `Consumer` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `packet-flow` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
