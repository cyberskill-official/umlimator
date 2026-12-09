---
title: "Data Vault 2.0 (Hub / Link / Satellite)"
description: "Hub, Link, Satellite, PIT, and Bridge ensemble models with hash and temporal keys: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Data Vault 2.0 (Hub / Link / Satellite)

<p class="ex-lead">Hub, Link, Satellite, PIT, and Bridge ensemble models with hash and temporal keys. A Data Vault 2.0 customer-order ensemble joining hub_customer and hub_product through lnk_order_item with temporal sat_customer_profile. The page below opens on it, <a href="/umlimator/examples/types/data-vault.html#view=vault" target="_self">Data Vault 2.0 ensemble</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/data-vault.html" title="Data Vault 2.0 (Hub / Link / Satellite), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/data-vault.html" target="_self">Open full screen<span class="visually-hidden"> (Data Vault 2.0)</span></a><a href="/umlimator/examples/types/data-vault.pdf" target="_self">PDF<span class="visually-hidden"> (Data Vault 2.0)</span></a><a href="/umlimator/examples/types/data-vault.json" target="_self">Model<span class="visually-hidden"> (Data Vault 2.0)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Color-coded H (Hub), L (Link), and S (Satellite) stereotype badges</li>
<li>Hash key (HK) and temporal load_dts (TS) member rows</li>
<li>One-to-many HubLink crow's-foot joins and dashed SatelliteOf attachments</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'data.vault'`.

| Type | Values |
|---|---|
| `VaultElementType` | `dv.Hub`, `dv.Link`, `dv.Satellite`, `dv.PointInTime`, `dv.Bridge`, `dv.Stage` |
| `VaultLineType` | `dv.HubLink`, `dv.SatelliteOf`, `dv.StageLoad` |
| `VaultProps` | `businessKey`, `temporal`, column `hashKey`, `temporal` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/data-vault.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.vault"` is a **Data Vault 2.0 ensemble model** (color-coded and stereotype-badged `H` Hubs, `L` Links, `S` Satellites, `PIT` Point-in-Time, `BRG` Bridge, and `STG` Staging tables with hash-key, business-key, and temporal `load_dts` rows). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data`. The example is [`examples/types/data-vault.json`](../../examples/types/data-vault.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Hub | `dv.Hub`; props `businessKey` | cyan-badged `H` table declaring hash and business keys |
| Link | `dv.Link` | orange-badged `L` intersection table |
| Satellite | `dv.Satellite`; props `temporal` | amber-badged `S` temporal attribute table |
| PIT / Bridge / Stage | `dv.PointInTime`, `dv.Bridge`, `dv.Stage` | specialized `PIT`, `BRG`, and `STG` vault tables |
| Connectors | `dv.HubLink`, `dv.SatelliteOf`, `dv.StageLoad` | one-to-many crow's-foot Hub-Link edges and dashed Satellite attachments |

Rules (`src/packs/data.js`): `dv-hub-bk` (Hubs declare a business key or hash key); `dv-sat-parent` (Satellites attach to a Hub or Link).

**Layout & flow:** Deterministic ensemble layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `hierarchy-unfold` ensemble tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
