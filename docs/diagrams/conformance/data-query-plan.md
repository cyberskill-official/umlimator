# Conformance: SQL physical query execution plan

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.query-plan"` is a **SQL physical query execution plan DAG** (scan, join, sort, aggregate, limit, and exchange operators with relation/predicate tags, row/cost badges, and proportional operator cost bars). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data`. The example is [`examples/types/data-query-plan.json`](../../../examples/types/data-query-plan.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Scan operators | `qp.SeqScan`, `qp.IndexScan` | operator cards with relation, predicate, row count, and proportional cost bar |
| Join operators | `qp.HashJoin`, `qp.MergeJoin`, `qp.NestedLoop` | join cards with filter condition and cost meter |
| Pipeline operators | `qp.Sort`, `qp.Aggregate`, `qp.Limit`, `qp.Exchange` | operator cards with bottleneck highlight on high-cost stages |
| Tuple flow | `qp.TupleFlow`, `qp.Broadcast`; props `rows` | directed tuple-stream arrows labeled with estimated row counts |

Rules (`src/packs/data.js`): `qp-cost-nonneg` (operator cost and row estimates are finite non-negative numbers); `qp-root-operator` (operators connect into an execution plan).

**Layout & flow:** Deterministic operator DAG layout honoring `direction`, `grid` snapping, `view.layout` pins, `stableFrom`, and `trace` motion controls.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `packet-flow` trace tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
