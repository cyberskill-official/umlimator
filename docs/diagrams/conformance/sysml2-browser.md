# Conformance: the SysML v2 model tree browser

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.browser"` is a SysML v2 model tree browser. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.browser')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-browser.json`](../../../examples/types/sysml2-browser.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Package | `sysml2.Package` | indented tree row with folder/capability icon and `pkg` pill |
| Part def | `sysml2.PartDef` | indented tree row with component icon and `part def` pill |
| Part usage | `sysml2.PartUsage`; props `type`, `mult` | indented tree row with node icon, type tag, and `part` pill |
| Port | `sysml2.Port`; props `type` | indented tree row with interface icon and `port` pill |
| Attribute | `sysml2.Attribute`; props `type` | indented tree row with tag icon and `attr` pill |
| Action | `sysml2.Action` | indented tree row with process icon and `action` pill |
| Requirement | `sysml2.Requirement`; props `reqId` | indented tree row with shield icon, reqId tag, and `req` pill |
| Contains | `sysml2.Contains` (or `parent` field) | orthogonal vertical/horizontal tree elbow connector |

Rules (`src/packs/sysml2.js`): `browser-cycle` (model browser parent hierarchy must not contain cycles).

**Layout & flow:** Deterministic pre-order DFS tree layout honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Interactive collapse/expand mutations in static SVG snapshots are represented at full tree expansion (`scrub(1)`). Styling uses `var(--um-*)` CSS custom properties exclusively.

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Tree rows, elbows, and icons | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn tree row carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
