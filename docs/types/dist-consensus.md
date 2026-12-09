---
title: "Distributed consensus (Raft / Paxos)"
description: "Raft / Paxos leader, followers, term badges and replicated commit log strips: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Distributed consensus (Raft / Paxos)

<p class="ex-lead">Raft / Paxos leader, followers, term badges and replicated commit log strips. A 3-node Raft quorum in Term 3 replicating client writes from Leader raft-node-1 to Followers with commit index bars. The page below opens on it, <a href="/umlimator/examples/types/dist-consensus.html#view=raft-cluster" target="_self">Raft log replication (Term 3)</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/dist-consensus.html" title="Distributed consensus (Raft / Paxos), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/dist-consensus.html" target="_self">Open full screen<span class="visually-hidden"> (Distributed consensus)</span></a><a href="/umlimator/examples/types/dist-consensus.pdf" target="_self">PDF<span class="visually-hidden"> (Distributed consensus)</span></a><a href="/umlimator/examples/types/dist-consensus.json" target="_self">Model<span class="visually-hidden"> (Distributed consensus)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Leader node with crown accent, dashed halo ring and Term 3 badge</li>
<li>Per-node replicated log slot strips with committed index bar</li>
<li>ClientWrite and AppendEntries edges with interactive Fault partition simulation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'dist.consensus'`.

| Type | Values |
|---|---|
| `ConsensusElementType` | `cons.Cluster`, `cons.Leader`, `cons.Follower`, `cons.Candidate`, `cons.Client` |
| `ConsensusLineType` | `cons.AppendEntries`, `cons.RequestVote`, `cons.Heartbeat`, `cons.ClientWrite` |
| `ConsensusProps` | `term`, `role` (`leader`, `follower`, `candidate`), `commitIndex`, `log` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/dist-consensus.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"dist.consensus"` is a distributed consensus (Raft / Paxos) diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('dist.consensus')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/dist-consensus.json`](../../examples/types/dist-consensus.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Cluster | `cons.Cluster` | consensus cluster frame with active term badge |
| Leader / Follower / Candidate | `cons.Leader`, `cons.Follower`, `cons.Candidate`; props `term`, `role`, `commitIndex`, `log` | consensus node cards with leader crown ring, term badge, log slot strip, and commit index bar |
| Client | `cons.Client` | external write proposer card |
| Connectors | `cons.AppendEntries`, `cons.RequestVote`, `cons.Heartbeat`, `cons.ClientWrite` | replication, election vote, and heartbeat connectors |

Rules (`src/packs/devops.js`): `consensus-single-leader` (at most one active Leader per term); `consensus-term` (positive integer term).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the consensus subset fall back to plain `Follower` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, interactive `fault` partition simulation, and `sequence-cascade` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
