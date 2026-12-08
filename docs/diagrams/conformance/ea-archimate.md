# Conformance: the archimate 3.2 diagram

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ea`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ea.archimate"` is a archimate 3.2 diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ea` (or loaded on demand via `loadDiagramPack('ea.archimate')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ea-archimate.json`](../../../examples/types/ea-archimate.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stakeholder | `ea.Stakeholder`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram stakeholder shape with `var(--um-*)` skin tokens |
| Driver | `ea.Driver`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram driver shape with `var(--um-*)` skin tokens |
| Goal | `ea.Goal`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram goal shape with `var(--um-*)` skin tokens |
| Requirement | `ea.Requirement`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram requirement shape with `var(--um-*)` skin tokens |
| Constraint | `ea.Constraint`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram constraint shape with `var(--um-*)` skin tokens |
| Capability | `ea.Capability`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram capability shape with `var(--um-*)` skin tokens |
| Value Stream | `ea.ValueStream`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram value stream shape with `var(--um-*)` skin tokens |
| Course of Action | `ea.CourseOfAction`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram course of action shape with `var(--um-*)` skin tokens |
| Resource | `ea.Resource`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram resource shape with `var(--um-*)` skin tokens |
| Business Actor | `ea.BusinessActor`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram business actor shape with `var(--um-*)` skin tokens |
| Business Role | `ea.BusinessRole`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram business role shape with `var(--um-*)` skin tokens |
| Business Process | `ea.BusinessProcess`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram business process shape with `var(--um-*)` skin tokens |
| Business Service | `ea.BusinessService`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram business service shape with `var(--um-*)` skin tokens |
| Business Object | `ea.BusinessObject`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram business object shape with `var(--um-*)` skin tokens |
| App Component | `ea.ApplicationComponent`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram app component shape with `var(--um-*)` skin tokens |
| App Service | `ea.ApplicationService`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram app service shape with `var(--um-*)` skin tokens |
| App Interface | `ea.ApplicationInterface`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram app interface shape with `var(--um-*)` skin tokens |
| Data Object | `ea.DataObject`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram data object shape with `var(--um-*)` skin tokens |
| Tech Node | `ea.Node`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram tech node shape with `var(--um-*)` skin tokens |
| Device | `ea.Device`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram device shape with `var(--um-*)` skin tokens |
| System Software | `ea.SystemSoftware`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram system software shape with `var(--um-*)` skin tokens |
| Tech Service | `ea.TechnologyService`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram tech service shape with `var(--um-*)` skin tokens |
| Artifact | `ea.Artifact`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram artifact shape with `var(--um-*)` skin tokens |
| Equipment | `ea.Equipment`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram equipment shape with `var(--um-*)` skin tokens |
| Facility | `ea.Facility`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram facility shape with `var(--um-*)` skin tokens |
| Grouping | `ea.Grouping`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram grouping shape with `var(--um-*)` skin tokens |
| Location | `ea.Location`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram location shape with `var(--um-*)` skin tokens |
| Serving | `ea.Serving` | routed connector styled for serving |
| Realization | `ea.Realization` | routed connector styled for realization |
| Assignment | `ea.Assignment` | routed connector styled for assignment |
| Composition | `ea.Composition` | routed connector styled for composition |
| Aggregation | `ea.Aggregation` | routed connector styled for aggregation |
| Access | `ea.Access` | routed connector styled for access |
| Flow | `ea.Flow` | routed connector styled for flow |
| Triggering | `ea.Triggering` | routed connector styled for triggering |
| Influence | `ea.Influence` | routed connector styled for influence |
| Association | `ea.Association` | routed connector styled for association |

Rules (`src/packs/ea.js`): `archimate-element` (every element uses a valid ArchiMate 3.2 element kind); `archimate-relationship` (every relationship uses a valid ArchiMate 3.2 relationship kind and joins distinct elements for structural containment); `archimate-label` (every ArchiMate element has a readable label).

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
