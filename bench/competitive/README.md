# Competitive benchmark

A reproducible comparison of umlimator with other diagrams-as-code tools on one shared task: given the same graph of
boxes, groups and labelled arrows, draw it with automatic layout at each tool's default settings. Every number comes
from the geometry headless Chrome actually draws. The published tables are on the site's
[Benchmarks](../../docs/benchmarks.md) page, from the snapshot in [results/](results/).

This folder is not part of the npm package (`package.json` `files` lists `lib/` and three text files only) and adds no
dependency to the library. Each tool is installed inside this folder by `setup.sh`; nothing it fetches is committed.

## What it measures

- Per task, a score from 0 to 100: `0.40 F + 0.35 R + 0.10 T + 0.15 S`, where F is fidelity to the source (nodes, edges,
  edge labels, group membership, no phantoms), R readability at natural size (overlaps, lines through boxes, crossings,
  label clashes, label size when fitted to 1920x1080, detours), T the time to a drawn picture and S the same geometry on
  every run. A task passes ("usable as delivered") when everything is drawn and attributed, nothing overlaps, no line
  runs through a box, no label clashes, every run draws the same, and the time is under the anchor.
- Edit stability on pairs of graphs, robustness on two invalid or trivial inputs.
- The rules were fixed before the first scored run: [PROTOCOL.md](PROTOCOL.md). Every change since, with its date and
  reason, is in [DEVIATIONS.md](DEVIATIONS.md). The adapter interface is [CONTRACT.md](CONTRACT.md).
- Not measured: typed diagrams (sequence, class, ER, BPMN), interactivity, animation, editing, breadth of diagram
  types, and anything a person would judge by eye. One neutral style per tool, no hand tuning.

## Reproduce

Needs Node 24, Python 3.9 or later (umlimator's CLI), git, curl, tar, Google Chrome (`CHROME_PATH` for another Chrome
binary) and, for the two container tools, Docker. macOS or Linux.

```bash
bash bench/competitive/setup.sh                       # every tool at its pinned version (SKIP_DOCKER=1: no containers)
node --test bench/competitive/metrics.test.mjs        # the scorer's known-answer test (npm test runs it too)
node bench/competitive/adapters/selftest.mjs plantuml # one render of data/sample.json, and what came back
node bench/competitive/run.mjs --tools umlimator,mermaid,d2 --data s8,m30,e_cycles,r_dangling [--runs 2] [--out out/raw]
node bench/competitive/extra-edit-stable.mjs          # optional: umlimator's opt-in stable layout on the edit pairs
node bench/competitive/report.mjs [--in out/raw] [--out out/results]
node bench/competitive/snapshot.mjs                   # out/results -> results/snapshot.* and the docs page's tables
```

`run.mjs` writes one raw record per tool and dataset (`out/raw/<tool>/<dataset>.json`, with the first two artifacts in
`work/` and a screenshot), and `machine.json`. `report.mjs` aggregates them into `results.md` and `results.json`.
`snapshot.mjs` runs nothing: it converts the report into the committed snapshot and rewrites the result tables of
`docs/benchmarks.md`. The `competitive-bench` workflow (`.github/workflows/competitive-bench.yml`, manual only) runs
setup, the known-answer test, every selftest, the full run, the report and uploads the results as an artifact, on
`ubuntu-latest`.

`UMLIMATOR_REPO=/path/to/checkout` measures another checkout of umlimator; by default the adapter measures the
checkout this folder is in, through `python3 umlimator.py render`.

## Conditions

One machine per run, every render a fresh process, 5 cold runs per task (3 above 200 nodes; `--runs` to change),
180 s timeout, a failed run retried once and recorded as a flake. Chrome at 1920x1080, device scale factor 1, reduced
motion. Timed runs one at a time with nothing else heavy running: on a busy machine the T term drops and some tasks
miss the time anchor, while F, R and S do not change.

## Datasets

`data/*.json`, the neutral graph of [CONTRACT.md](CONTRACT.md), all synthetic and written by `gen.mjs` from fixed seeds.
`data.sha256` covers the 17 scored datasets and `sample.json`; `data-additions.sha256` covers the additions.

| Block | Datasets |
|---|---|
| Scale ladder | `s8`, `s16`, `m30`, `l60`, `l120`, `xl300` |
| Home and away | `home_umlimator` (from `bench/models/b26.json`), `home_archify` (from Archify's own example; written by `setup.sh` from the pinned clone, not committed) |
| Edge cases | `e_cycles`, `e_labels`, `e_disconnected`, `e_hub`, `e_nested` |
| Robustness | `r_dangling`, `r_single` |
| Edit stability | `m30` -> `m30_add`, `m30_del` |
| Additions (2026-12-15, reported separately) | `big400`, `big600`, `big1000`; edit pairs `m30_ren`, `m30_edge`, `m30_move` |

Check them: `cd bench/competitive && shasum -a 256 -c data.sha256 data-additions.sha256` (after `setup.sh`).
Regenerate into a scratch folder with `node bench/competitive/gen.mjs /tmp/bench-data` after `setup.sh` (without the Archify clone it makes, `home_archify` is skipped).

## Tools and pinned versions

| Adapter | Tool | Version | Installed by `setup.sh` from | Selftest on `sample` |
|---|---|---|---|---|
| `umlimator` | umlimator | this checkout | the repository itself | 8/8 nodes, 3/3 groups, 10/10 edges (one two-headed line for the pair) |
| `umlimator-screen` | umlimator, its view asking for `density: "compact"` and `aspect: "screen"` (both off by default) | this checkout | the repository itself | as `umlimator` |
| `archify`, `archify-standard` | Archify | 3.3.5, git 3383334 | `git fetch` of that commit from github.com/tt-a1i/archify into `deps/.archify/` | 8/8, 3/3, 10/10 |
| `mermaid`, `mermaid-dagre` (`mermaid-elk` draws the same as `mermaid`) | Mermaid | 12.4.1 (mermaid-cli 12.2.0, puppeteer 25.19.0, system Chrome) | `deps/mermaid/package-lock.json` | 8/8, 3/3, 10/10 |
| `d2`, `d2-elk` | D2 | 0.11.0 | the official release archive for the platform, SHA-256 checked | 8/8, 3/3, 10/10 |
| `graphviz` | Graphviz, WASM build | 16.1.2 (@hpcc-js/wasm-graphviz 1.32.1) | `deps/graphviz/package-lock.json` | 8/8, 3/3, 10/10 |
| `likec4` | LikeC4 | 1.61.1 | `deps/likec4/package-lock.json` | 8/8, 3/3, 10/10 |
| `graphviz-native` (addition) | Graphviz, native build | 16.1.2 | `docker/graphviz/Dockerfile`: the official Ubuntu 24.04 `.deb` (SHA-256 checked) on `ubuntu:24.04` by digest, support libraries from the Ubuntu snapshot of 2026-12-15 | 8/8, 3/3, 10/10 |
| `plantuml` (addition) | PlantUML | 1.2026.10 (Java 21, bundled Graphviz 14.0.1) | the official image `plantuml/plantuml:1.2026.10` by digest | 8/8, 3/3, 10/10 |

The harness itself uses `playwright-core` 1.66.0 (`deps/harness/package-lock.json`) to drive the system Chrome.
Each adapter has a notes file (`adapters/<tool>.notes.md`) with how its input is written, where its ids come from and
what it cannot express.

The two container tools: their time includes starting a container (about 1.5-2.5 s on the bench machine) and, on an
arm64 machine, the native Graphviz image runs under amd64 emulation (the official `.deb` is amd64 only). Their T term is
therefore not comparable with the other tools'; F, R and S are.

Not run: Structurizr (a second Java tool; PlantUML covers that family here), D2's TALA layout (proprietary), and manual
editors (a different job).

## Licences

Nothing from the benchmarked tools is committed here: lockfiles and manifests name them, `setup.sh` fetches them, and
`home_archify.json` is converted from Archify's example by `setup.sh` at run time. The tools keep their own licences:
Archify Apache-2.0 (with historical MIT grants, see its `NOTICE`), Mermaid and its CLI MIT, D2 MPL-2.0, Graphviz
EPL-1.0, LikeC4 MIT, PlantUML GPL-3.0 (the official image's distribution), playwright-core and puppeteer Apache-2.0.

## Adding a tool

1. Write `adapters/<tool>.mjs` to [CONTRACT.md](CONTRACT.md): `meta` (exact version read from the installed tool),
   `toSource(graph)`, `cmd(src, out)` for one cold run, and `ready` and `extract` that read the drawn geometry back
   with the tool's own ids. Use the tool's documented default usage; no per-dataset tuning, no post-processing.
2. Pin the install in `setup.sh`: an npm lockfile in `deps/<tool>/`, a release URL with its SHA-256, a commit, or a
   container image by digest. Never commit the tool, its binaries or `node_modules`.
3. Run `node bench/competitive/adapters/selftest.mjs <tool>` until the sample's 8 nodes, 3 groups and 10 edges all come
   back with the right ids, and write `adapters/<tool>.notes.md` (install, version, id mapping, what it cannot express).
4. Add the tool to `ORDER` in `report.mjs` and to the workflow's default list, and record the addition, with its date,
   in `DEVIATIONS.md`.
