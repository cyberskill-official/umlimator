# Conformance: the distributed consensus (Raft / Paxos)

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"dist.consensus"` is a distributed consensus (Raft / Paxos) diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('dist.consensus')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/dist-consensus.json`](../../../examples/types/dist-consensus.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Cluster | `cons.Cluster` | consensus cluster frame with active term badge |
| Leader / Follower / Candidate | `cons.Leader`, `cons.Follower`, `cons.Candidate`; props `term`, `role`, `commitIndex`, `log` | consensus node cards with leader crown ring, term badge, log slot strip, and commit index bar |
| Client | `cons.Client` | external write proposer card |
| Connectors | `cons.AppendEntries`, `cons.RequestVote`, `cons.Heartbeat`, `cons.ClientWrite` | replication, election vote, and heartbeat connectors |

Rules (`src/packs/devops.js`): `consensus-single-leader` (at most one active Leader per term); `consensus-term` (positive integer term).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Elements outside the consensus subset fall back to plain `Follower` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, interactive `fault` partition simulation, and `sequence-cascade` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
