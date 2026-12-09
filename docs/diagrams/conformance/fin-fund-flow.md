# Conformance: the payment clearing & fund flow diagram

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/fin`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"fin.fund-flow"` is a payment clearing and fund flow diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/fin` (or loaded on demand via `loadDiagramPack('fin.fund-flow')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/fin-fund-flow.json`](../../../examples/types/fin-fund-flow.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Parties & Custody | `fin.Payer`, `fin.Merchant`, `fin.PSP`, `fin.Escrow`, `fin.Ledger`, `fin.ClearingHouse`, `fin.Bank`, `fin.Rail`; props `rail`, `currency`, `settlement` | actor silhouettes for payer/merchant, stadium PSP gateway, double-walled escrow/ledger custody, and chamfered clearing house |
| Fund Transfers | `fin.Payment`, `fin.Settlement`, `fin.FeeSplit`, `fin.Reconcile`; props `amount`, `currency`, `fee` | directional settlement and dashed fee-split edges with currency and fee labels |

Rules (`src/packs/fin.js`): `fund-amount` (payment amount and fee must be non-negative finite numbers); `fund-currency` (currency code should be a 3-letter ISO-4217 code).

**Layout & flow:** Deterministic clearing pipeline honoring `direction`, `grid` snapping, and `view.layout` pins, with interactive `trace` motion controls.

## Left out

ISO 20022 XML message payloads and card-network clearing batch files are omitted. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m1.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
