# Conformance: column-level data lineage

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.lineage"` is a **column-level data lineage graph** (upstream source datasets, SQL/dbt transformation jobs, downstream target tables, and metric assets with column-level port dots and curved cubic-Bezier column-to-column splines). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.lineage')`). The example is [`examples/types/data-lineage.json`](../../../examples/types/data-lineage.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Source dataset | `data.SourceDataset` | dataset table card with column port dots |
| Transform job | `data.TransformJob`; props `engine`, `model` | transformation table card with SQL/dbt metadata and column ports |
| Target dataset | `data.TargetDataset` | downstream target table with column port dots |
| Metric asset | `data.MetricAsset` | KPI/BI metric consumer card |
| Column / Table / Metric lineage | `data.ColumnLineage`, `data.TableLineage`, `data.MetricFeed`; props `fromColumn`, `toColumn`, `mappings` | directed lineage edges plus curved column-to-column Bezier splines |

Rules (`src/packs/data.js`): `lineage-column-ref` (column lineage references known columns when declared); `lineage-acyclic` (data lineage forms an acyclic DAG).

**Layout & flow:** Deterministic left-to-right or top-down DAG layout honoring `direction`, `grid` snapping, `view.layout` pins, `stableFrom`, and interactive `trace` motion controls.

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
