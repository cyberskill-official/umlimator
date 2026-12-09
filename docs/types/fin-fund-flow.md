---
title: "Payment clearing & fund flow"
description: "Payment clearing and settlement flows across payers, PSPs, escrow ledgers and clearing houses: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Payment clearing &amp; fund flow

<p class="ex-lead">Payment clearing and settlement flows across payers, PSPs, escrow ledgers and clearing houses. A card and instant ACH clearing flow tracing $250 USD from Buyer Account through Payment Gateway, Custody Escrow and FedNow Clearing to Merchant Settlement and a 2.8% Platform Fee Ledger. The page below opens on it, <a href="/umlimator/examples/types/fin-fund-flow.html#view=fund-flow" target="_self">Card &amp; instant ACH payment clearing</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/fin-fund-flow.html" title="Payment clearing &amp; fund flow, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/fin-fund-flow.html" target="_self">Open full screen<span class="visually-hidden"> (Fund flow)</span></a><a href="/umlimator/examples/types/fin-fund-flow.pdf" target="_self">PDF<span class="visually-hidden"> (Fund flow)</span></a><a href="/umlimator/examples/types/fin-fund-flow.json" target="_self">Model<span class="visually-hidden"> (Fund flow)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Actor silhouettes for Buyer and Merchant with stadium PSP Gateway</li>
<li>Double-walled Custody Escrow and Platform Fee Ledger accounts</li>
<li>Settlement and dashed fee-split edges with ISO currency and trace controls</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'fin.fund-flow'`.

| Type | Values |
|---|---|
| `FinFundElementType` | `fin.Payer`, `fin.Merchant`, `fin.PSP`, `fin.Escrow`, `fin.Ledger`, `fin.ClearingHouse`, `fin.Bank`, `fin.Rail` |
| `FinFundLineType` | `fin.Payment`, `fin.Settlement`, `fin.FeeSplit`, `fin.Reconcile` |
| `FinFundProps` | `rail`, `currency`, `settlement`, `amount`, `fee` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/fin-fund-flow.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/fin`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"fin.fund-flow"` is a payment clearing and fund flow diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/fin` (or loaded on demand via `loadDiagramPack('fin.fund-flow')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/fin-fund-flow.json`](../../examples/types/fin-fund-flow.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Parties & Custody | `fin.Payer`, `fin.Merchant`, `fin.PSP`, `fin.Escrow`, `fin.Ledger`, `fin.ClearingHouse`, `fin.Bank`, `fin.Rail`; props `rail`, `currency`, `settlement` | actor silhouettes for payer/merchant, stadium PSP gateway, double-walled escrow/ledger custody, and chamfered clearing house |
| Fund Transfers | `fin.Payment`, `fin.Settlement`, `fin.FeeSplit`, `fin.Reconcile`; props `amount`, `currency`, `fee` | directional settlement and dashed fee-split edges with currency and fee labels |

Rules (`src/packs/fin.js`): `fund-amount` (payment amount and fee must be non-negative finite numbers); `fund-currency` (currency code should be a 3-letter ISO-4217 code).

**Layout & flow:** Deterministic clearing pipeline honoring `direction`, `grid` snapping, and `view.layout` pins, with interactive `trace` motion controls.

### Left out

ISO 20022 XML message payloads and card-network clearing batch files are omitted. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m1.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
