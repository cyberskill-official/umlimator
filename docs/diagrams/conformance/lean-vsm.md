# Conformance: Lean Value Stream Mapping (VSM)

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"lean.vsm"` is a **Rother & Shook Lean Value Stream Map** (sawtooth Supplier/Customer factory profiles, Process boxes with attached `C/T`, `C/O`, and `Uptime` Data Boxes, Inventory triangles, Production Control, Push/Pull/Electronic info flows, and a bottom sawtooth Lead-Time vs Value-Added timeline ladder). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/lean-vsm.json`](../../../examples/types/lean-vsm.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Supplier / Customer | `vsm.Supplier`, `vsm.Customer`; props `schedule` | sawtooth-roof factory cards |
| Production control | `vsm.ProductionControl`; props `schedule` | MRP/ERP scheduling box |
| Process box | `vsm.Process`; props `ct`, `co`, `uptime`, `operators` | process box with attached Data Box metrics |
| Inventory / Supermarket | `vsm.Inventory`, `vsm.Supermarket`; props `qty`, `waitDays` | inventory triangle with wait days |
| Shipment | `vsm.Ship` | chevron transport stage |
| Flows | `vsm.PushFlow`, `vsm.PullFlow`, `vsm.InfoFlow`, `vsm.ElectronicInfo` | push, dashed pull, and electronic information arrows |

Rules (`src/packs/proc.js`): `vsm-cycle-time` (process cycle time and changeover are non-negative); `vsm-value-stream` (stream connects material or info nodes).

**Layout & flow:** Deterministic Rother & Shook stream layout with bottom VA/NVA sawtooth timeline ladder, honoring `direction`, `grid` snapping, `view.layout` pins, `stableFrom`, and `compare` motion controls.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `timeline-sweep` tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
