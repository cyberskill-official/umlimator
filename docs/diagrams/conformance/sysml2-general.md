# Conformance: the SysML v2 general view

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.general"` is a SysML v2 general view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.general')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-general.json`](../../../examples/types/sysml2-general.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Part def | `sysml2.PartDef`; props `attributes` | sharp-cornered KerML definition block with attribute compartment and `var(--um-*)` skin tokens |
| Part usage | `sysml2.PartUsage` | rounded SysML v2 usage block with `«part»` stereotype |
| Attribute | `sysml2.Attribute`; props `valueType` | rounded attribute block with type annotation |
| Port | `sysml2.Port` | port block with boundary port square tab |
| Requirement | `sysml2.Requirement`; props `reqId` | requirement block with `REQ` identifier badge |
| Action def | `sysml2.ActionDef` | sharp-cornered action definition block |
| Item def | `sysml2.ItemDef` | sharp-cornered item definition block |
| Package | `sysml2.Package` | folder-tabbed package container frame |
| Specialize (:>) | `sysml2.Specialize` | routed connector with hollow triangle arrowhead |
| Subset | `sysml2.Subset` | routed connector with open arrowhead |
| Redefine (:>>) | `sysml2.Redefine` | dashed routed connector with hollow triangle arrowhead |
| Composite | `sysml2.Composite` | routed connector with filled composition diamond |
| Satisfy | `sysml2.Satisfy` | dashed routed connector with open arrowhead |

Rules (`src/packs/sysml2.js`): `general-cycle` (specialization (:>) and subsetting (:>) relationships must not form cycles); `general-req-id` (requirement reqId values must be unique within the view).

**Layout & flow:** Deterministic layered layout honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Vendor-specific profile extensions outside the listed element/line types are flagged by `validate()` or drawn with default part styling. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
