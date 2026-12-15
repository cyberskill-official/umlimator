# Benchmarks

How umlimator compares with other diagrams-as-code tools on one task: drawing a graph of boxes, groups and labelled arrows with automatic layout, at each tool's default settings. The kit that measures it is in the repository, in [bench/competitive/](https://github.com/cyberskill-official/umlimator/tree/main/bench/competitive), and anyone can run it again.

## What this does and does not show

- One task family: automatic layout of node, edge and group graphs at default settings. Typed diagrams (sequence, class, ER, BPMN), interactivity, animation, editing and the number of diagram types are not measured here.
- Geometric measures only, read from what headless Chrome draws. No person rated the pictures.
- The versions in the tables, on the machine named with them. Another version or another machine can give other numbers.
- What this site says about the comparison is limited to what these tables show.

## Method in brief

The rules were written before the first scored run ([PROTOCOL.md](https://github.com/cyberskill-official/umlimator/blob/main/bench/competitive/PROTOCOL.md)); every change since is listed with its date in [DEVIATIONS.md](https://github.com/cyberskill-official/umlimator/blob/main/bench/competitive/DEVIATIONS.md).

- **Datasets**: 17 synthetic graphs with fixed seeds. A scale ladder (8 to 300 nodes), two "home" fixtures (one from umlimator's own bench, one from Archify's examples), five edge cases (cycles and self-loops, hard labels, disconnected parts, a hub with 24 neighbours, three levels of nested groups), two robustness checks and one pair of edits.
- **Each tool** gets the same neutral graph, translated by a small adapter into its own input, drawn by its documented command at its default settings, with no hand-placed positions and no post-processing. A variant (another layout engine, another profile) is its own column.
- **Score per task** (0-100): `0.40 F + 0.35 R + 0.10 T + 0.15 S`.
  - F, fidelity: nodes, edges, edge labels and group membership drawn as the source says, with no phantom elements.
  - R, readability at natural size: node overlaps, lines through boxes, crossings, label clashes, label size when the whole picture is fitted to 1920x1080, and detours.
  - T, time from the source to a drawn picture, against fixed anchors by graph size.
  - S, the same geometry on every run.
- **Pass** ("usable as delivered"): everything drawn and attributed, no overlap, no line through a box, no label clash, the same geometry on every run, and time under the anchor.
- **Conditions**: one machine, every render a fresh process, 5 cold runs per task (3 above 200 nodes), 180 s timeout, Chrome at 1920x1080 and device scale 1.
- **Edit stability** (own table): for nodes present before and after an edit, the share of node pairs that keep their left/right and above/below order, and the mean shift.

## Reproduce

```bash
bash bench/competitive/setup.sh                                   # every tool at its pinned version, inside bench/competitive/
node --test bench/competitive/metrics.test.mjs                    # the scorer's known-answer test
node bench/competitive/run.mjs --tools umlimator,mermaid,d2 --data s8,m30   # cold runs; raw records in bench/competitive/out/raw
node bench/competitive/report.mjs                                 # results.md and results.json in bench/competitive/out/results
```

The [README](https://github.com/cyberskill-official/umlimator/blob/main/bench/competitive/README.md) lists every tool, its pinned version and how it is installed, and how to add a tool. The `competitive-bench` workflow runs the whole benchmark on a Linux runner on demand and keeps the results as an artifact.

## Results

<!-- snapshot:start -->

Snapshot of 2026-12-15: umlimator 2026.12.3, measured on macOS 27 on arm64 (10 cores, 32 GB), Node 24.20, Chrome 159. The full tables, with every raw count, are in [bench/competitive/results/snapshot.md](https://github.com/cyberskill-official/umlimator/blob/main/bench/competitive/results/snapshot.md).

### Tools and versions

| Tool | Version | Configuration |
|---|---|---|
| umlimator | 2026.12.3 | map model (no schemaVersion), every node kind "backend", containers for groups (nested by parent); CLI render --no-check; page set to 1:1 zoom before extraction |
| archify | 3.3.5 (git 3383334) | architecture IR, layout.mode "auto" (no positions), every component type "backend", every boundary kind "region", quality showcase, default theme/preset/legend; CLI `render` (no browser gate); update check disabled; offline |
| archify-standard | 3.3.5 (git 3383334) | architecture IR, layout.mode "auto" (no positions), every component type "backend", every boundary kind "region", quality standard, default theme/preset/legend; CLI `render` (no browser gate); update check disabled; offline |
| mermaid | 12.4.1 | mermaid 12.4.1 via @mermaid-js/mermaid-cli 12.2.0, puppeteer 25.19.0 driving the system Chrome; flowchart, no config at all (in this version the default layout is ELK, bundled), default theme, fonts embedded (mmdc default), maxEdges 500 and maxTextSize 50000 left at default |
| d2 | 0.11.0 | official release binary, --layout dagre (the default engine), default theme, no sketch; direction from the hint |
| d2-elk | 0.11.0 | official release binary, --layout elk (bundled ELK, layered), default theme, no sketch; direction from the hint |
| graphviz | 16.1.2 | WASM build @hpcc-js/wasm-graphviz 1.32.1 (no native dot, no pango/cairo), layout dot, -Tsvg, rankdir from the hint, node [shape=box], groups as clusters, everything else default |
| likec4 | 1.61.1 | likec4 build --output-single-file (bundled Graphviz WASM); one element kind; one view `index` = include \* + every top-level group.\*\*; autoLayout from the direction hint; default theme |
| mermaid-dagre | 12.4.1 | mermaid 12.4.1 via @mermaid-js/mermaid-cli 12.2.0, puppeteer 25.19.0 driving the system Chrome; flowchart, frontmatter config.layout: dagre (NOT this version's default, which is ELK), default theme, fonts embedded, maxEdges 500 and maxTextSize 50000 left at default |

### Score per task (0-100; P = usable as delivered)

| Task | umlimator | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre |
|---|---|---|---|---|---|---|---|---|---|
| s8 | 98.8 P | 99.8 P | 100.0 P | 99.9 P | 100.0 P | 100.0 P | 100.0 P | 98.3 | 99.1 |
| s16 | 94.6 P | 92.1 P | 91.7 P | 96.7 P | 93.9 | 96.3 P | 97.5 P | 95.5 P | 93.1 |
| m30 | 93.2 P | 92.2 P | 92.1 P | 94.2 P | 94.5 | 93.5 P | 95.6 P | 93.8 P | 93.3 |
| l60 | 90.2 P | 0 (exit 1) | 0 (exit 1) | 91.3 P | 90.4 | 91.5 P | 92.3 P | 82.5 | 89.5 |
| l120 | 89.9 P | 0 (exit 1) | 0 (exit 1) | 89.6 P | 86.4 | 89.2 P | 89.8 P | 83.5 | 84.0 |
| xl300 | 89.7 P | 0 (exit 1) | 0 (exit 1) | 0 (exit 1) | 81.1 | 87.2 | 87.7 | 0 (exit 1) | 0 (exit 1) |
| home_umlimator | 92.2 P | 0 (exit 1) | 0 (exit 1) | 94.2 P | 94.2 | 92.6 P | 96.0 P | 92.5 P | 92.9 |
| home_archify | 98.1 P | 99.2 P | 100.0 P | 99.2 P | 99.5 P | 99.2 P | 99.5 P | 98.3 P | 99.5 P |
| e_cycles | 92.6 | 99.2 P | 98.5 P | 99.0 P | 99.9 P | 99.6 P | 100.0 P | 93.0 | 99.6 P |
| e_labels | 95.9 P | 0 (exit 1) | 0 (exit 1) | 98.5 P | 96.5 P | 96.6 P | 99.4 | 98.3 P | 99.3 P |
| e_disconnected | 98.9 P | 100.0 P | 99.9 P | 99.9 P | 100.0 P | 100.0 P | 100.0 P | 99.5 P | 100.0 P |
| e_hub | 97.9 P | 0 (exit 1) | 93.7 P | 98.8 P | 92.3 | 99.5 P | 99.1 P | 95.7 P | 92.4 |
| e_nested | 96.0 P | 0 (exit 1) | 97.1 P | 96.8 P | 99.5 P | 97.1 P | 99.5 P | 99.0 P | 98.5 |

### Mean score and passes per block

| Block | umlimator | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre |
|---|---|---|---|---|---|---|---|---|---|
| Scale ladder | 92.7 (6/6) | 47.3 (3/6) | 47.3 (3/6) | 78.6 (5/6) | 91.0 (1/6) | 93.0 (5/6) | 93.8 (5/6) | 75.6 (2/6) | 76.5 (0/6) |
| Home and away | 95.1 (2/2) | 49.6 (1/2) | 50.0 (1/2) | 96.7 (2/2) | 96.8 (1/2) | 95.9 (2/2) | 97.7 (2/2) | 95.4 (2/2) | 96.2 (1/2) |
| Edge cases | 96.3 (4/5) | 39.8 (2/5) | 77.8 (4/5) | 98.6 (5/5) | 97.7 (4/5) | 98.6 (5/5) | 99.6 (4/5) | 97.1 (4/5) | 98.0 (3/5) |
| All | 94.5 (12/13) | 44.8 (6/13) | 59.5 (8/13) | 89.1 (12/13) | 94.5 (6/13) | 95.6 (12/13) | 96.6 (11/13) | 86.9 (8/13) | 87.8 (4/13) |

### Edit stability (m30 with one node and two edges added; m30 with one node removed)

| Tool | add: order kept | add: mean shift | del: order kept | del: mean shift | score |
|---|---|---|---|---|---|
| umlimator | 83% | 1% | 93% | 1% | 76.1 |
| archify | 100% | 2% | 99% | 3% | 99.3 |
| archify-standard | 100% | 2% | 99% | 3% | 99.3 |
| mermaid | 18% | 5% | 18% | 5% | 0.0 |
| d2 | 89% | 3% | 75% | 6% | 64.8 |
| d2-elk | 37% | 6% | 66% | 4% | 16.0 |
| graphviz | 90% | 1% | 71% | 4% | 61.1 |
| likec4 | 89% | 2% | 68% | 8% | 56.5 |
| mermaid-dagre | 74% | 8% | 95% | 1% | 69.1 |
| umlimator (diff, stableFrom) | 83% | 1% | 77% | 1% | 60.3 |

### Robustness (not scored)

| Tool | Edge to an undeclared node | One node |
|---|---|---|
| umlimator | PASS | PASS |
| archify | PASS | PASS |
| archify-standard | PASS | PASS |
| mermaid | FAIL | PASS |
| d2 | FAIL | PASS |
| d2-elk | FAIL | PASS |
| graphviz | FAIL | PASS |
| likec4 | PASS | PASS |
| mermaid-dagre | FAIL | PASS |

### Addition: bigger graphs

Not in this snapshot (added after it was measured).

### Addition: edit stability over five edits

Not in this snapshot (added after it was measured).

<!-- snapshot:end -->
