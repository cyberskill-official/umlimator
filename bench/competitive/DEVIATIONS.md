# Deviations from PROTOCOL.md

1. 2026-12-15, after the functional dry run on umlimator (2 runs per dataset, not scored, kept in `out/dry/`) and before
   any scored run: two raw observations were added to the output, NOT to the score, because the dry run's screenshot of
   `m30` showed group boxes overlapping each other, which no pre-registered measure covers:
   `groupOverlapPairs` (boxes of two groups, neither inside the other, overlapping by more than 1% of the smaller) and
   `foreignInGroup` (a node more than half inside the box of a group it does not belong to). They apply to every tool
   alike and are reported next to the readability defects. Weights, formulas and the pass criterion are unchanged.
2. Screenshots are taken when the artifact has drawn, before the adapter changes any zoom, so they show what a reader
   sees on opening. Geometry is still read at 100% as the protocol says.
3. 2026-12-15, before any scored run: a run that fails is tried once more. If the second try succeeds, the first is
   recorded as a flake (`flakes` in the raw record, with the error text) and the second try's time is used; if it fails
   again the task fails. Reason: the Mermaid CLI was seen to fail about once in 100 launches with a Chrome start-up
   timeout, which says nothing about its diagrams. Flakes are reported per tool.
4. Mermaid's latest stable release (12.4.1) lays out with ELK by default, so the `mermaid` row is ELK and the labelled
   variant is `mermaid-dagre` (the protocol had assumed the opposite). `mermaid-elk` is the same picture as `mermaid`
   and is not reported.
5. Graphviz draws an arrowhead as a separate polygon and ends the line 13-16 px before the box; its adapter extends
   the sampled path to the arrowhead tip so that the 16 px attachment test measures the arrow a reader sees.
6. 2026-12-15, before any scored run (implementation, not a rule change): a tool's 300-node picture can be 56,000 px
   wide, which is 3 million sampled points. The harness now thins every sampled path to the same shape within 0.25 px
   before storing it, and the "line through a box" test intersects line segments with the box (shrunk by 4 px) instead
   of testing sampled points, so the result does not depend on sampling density. The known-answer checks still pass.
7. LikeC4's static page opens on an index of views; its adapter opens the one view (one click for a reader) before
   geometry is read.
8. 2026-12-15, after the first scored run: the D2 adapter read back only some of D2's lines (11 of 24 on `s16`), while
   the SVG file held all 24. Cause: D2 wraps a line's path in a `<g mask>` when it crosses a container border, and the
   adapter only looked for a direct child path. The adapter was fixed (one selector) and the `d2` and `d2-elk` rows
   were run again in full; the first, wrong records are kept in `out/raw-first-d2/`. No other tool's rows changed.
   Every other tool's shortfalls were then checked against its artifact or its error text before being reported.

## After the baseline: the kit moves into the repository, and additions (all 2026-12-15)

None of the items below changes a weight, a formula, the pass criterion or one of the 17 datasets (`data.sha256` still
matches). Each addition is reported in a section of its own, never in the per-block means, so the baseline numbers stay
comparable.

9. Ported into the repository as `bench/competitive/`. Local paths became relative (`UMLIMATOR_REPO` still selects
   another checkout); the tools are installed by `setup.sh` from the committed lockfiles (the same resolved package
   versions as the kit's installs, checked package by package), the D2 release by URL and SHA-256, and Archify by
   cloning commit 3383334. `run.mjs` also writes `machine.json` (OS, CPU, memory, Node, Chrome) and `report.mjs`
   writes local paths relative to `bench/competitive/`. No measure changed.
10. Addition, bigger graphs: `big400` (400 nodes, 700 edges, 20 groups), `big600` (600/1000/24) and `big1000`
    (1000/1700/30), written by the generator first used as an unscored probe (now at the end of `gen.mjs`, unchanged,
    same bytes). Scored with the same formula, reported in their own table.
11. Addition, three more edit pairs on `m30`, the kinds of edit `bench/edits` uses: `m30_ren` (node `n007` renamed),
    `m30_edge` (an edge `n002 -> n022` added between two nodes that were not joined), `m30_move` (node `n009` moved from
    group `g01` to `g03`). Edit stability is reported over all five pairs in its own table; the two-pair table is kept
    as it was. `extra-edit-stable.mjs` runs umlimator's opt-in stable layout on every pair present.
12. Addition, two more tools, each in a container because the bench machine has no Java and no pinned native
    Graphviz build that runs without Homebrew libraries (the official macOS build links them):
    `graphviz-native` (the official Graphviz 16.1.2 build for Ubuntu 24.04, with pango/cairo text measurement; same
    DOT source and extraction as `graphviz`) and `plantuml` (the official PlantUML 1.2026.10 image; a component
    diagram with packages for groups). Their time includes starting the container (about 1.5-2.5 s on the bench
    machine, where the Graphviz image also runs under amd64 emulation), so their T is not comparable with the other
    tools' and is labelled so in the README; their F, R and S are.
13. 2026-12-15, after the scored baseline run: the bench machine's `python3` is a pyenv shim that takes about 1.1 s to
    start (`python3 -c pass`: 1.07, 1.23, 1.10 s; the interpreter it resolves to: 0.06 s), so every umlimator time in
    the baseline holds about 1.1 s that is the machine's wrapper, not the tool. No other tool is started through such
    a wrapper. `adapters/umlimator.mjs` and `extra-edit-stable.mjs` now read `UMLIMATOR_PYTHON` (default `python3`,
    as before). Runs made with it set to the interpreter's own path are labelled "direct interpreter"; the baseline
    records made through the shim are kept as they were, and the released version was measured again both ways so a
    before and after pair uses one way of starting Python. F, R and S do not depend on this.

## A second umlimator row (2026-12-16)

14. `adapters/umlimator-screen.mjs` is umlimator with two view options that are off by default: `density: "compact"`
    (narrower cards, a 16 px name) and `aspect: "screen"` (a flat view's columns wrapped onto bands when that reads
    better). It is a row of its own, as `d2-elk`, `archify-standard` and `mermaid-dagre` are; the `umlimator` row stays
    the tool at its defaults, and what the site says about the default tool is read from that row only. No weight,
    formula, pass criterion or dataset changes. The adapter reads the name's size as drawn (the median of the cards'
    names, as before), so the row's fitted label size is 16 px times the fit, not 13.
