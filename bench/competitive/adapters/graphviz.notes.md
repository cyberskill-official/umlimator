# Graphviz adapter notes

> In the repository `bench/competitive/setup.sh` installs this tool (from the committed lockfile, or the pinned URL and
> SHA-256, or the pinned commit). The commands below are how it was first installed for the kit, kept as a record.

Files: `graphviz.mjs` (adapter), `graphviz-run.mjs` (8-line wrapper: read .dot, write SVG), `deps/graphviz/`.

## Install and versions

```sh
cd bench/competitive/deps/graphviz
npm init -y
npm install --save-exact @hpcc-js/wasm-graphviz@1.32.1     # or: npm ci (package-lock.json is there)
```

- Graphviz **16.1.2** as reported by the WASM module (`graphviz.version()`), packaged as `@hpcc-js/wasm-graphviz` 1.32.1.
- There is no native Graphviz on the bench machine and no system package was installed. The WASM build is Graphviz
  compiled without pango/cairo: text width is estimated from built-in font tables, not measured (see "Wrong" below).
- Runs offline. A cold run of the sample is about 0.1-0.2 s wall-clock (node start + WASM load + layout).

## What is run

`node graphviz-run.mjs in.dot out.svg` = `Graphviz.load()` then `layout(dot, 'svg', 'dot')`, i.e. `dot -Tsvg`.
A DOT syntax error throws: exit 1, Graphviz's message on stderr, no artifact.

Source (same code path for every dataset):

```dot
digraph {
  rankdir=LR;                       // from the direction hint (LR or TB)
  node [shape=box];                 // the only styling
  "n_web" [label="Web shop"];
  subgraph "cluster_g_edge" {       // one cluster per group, nested where the neutral graph nests
    label="Edge";
    "n_gw" [label="API gateway"];
  }
  "n_web" -> "n_gw" [label="calls"];
}
```

- Ids are always quoted, so an id equal to a DOT keyword (`node`, `edge`, `graph`, `subgraph`, `strict`) is safe.
- Label escaping: `\` -> `\\` (keeps it out of escString sequences such as `\n`, `\l`, `\N`), `"` -> `\"`,
  `&` -> `&amp;` (Graphviz decodes HTML entities in plain labels, so a source label `a &lt; b` would otherwise be
  drawn as `a < b`), newline -> `\n`. `<`, `>`, `|`, `{`, `}` need nothing with `shape=box` and a quoted label.
- The neutral `title` is not drawn (no adapter draws it).

## Id mapping (extract)

All from the `<title>` Graphviz writes as first child of each group:

| drawn | selector | neutral id |
|---|---|---|
| node | `g.node > title` | the title text |
| group | `g.cluster > title` | title minus the `cluster_` prefix |
| edge | `g.edge > title` = `from->to` | split on `->` (ids cannot contain `-` or `>`) |

One `g.edge` per drawn edge, so parallel edges come back as separate edges. Edge label = the `<text>` children of that
`g.edge`. Boxes come from `getBBox()` of the shape (`polygon`) mapped through `getScreenCTM()`.

## Geometry conventions the harness should know

- The SVG has absolute `width`/`height` in **pt**, so Chrome draws it unfitted at 4/3 px per pt. Coordinates are page
  px as drawn, nothing is rescaled: a default 14 pt label is `fontPx` 18.67, a default node is 48 px high.
- `size` = bounding box of the ink; `canvas` (extra field) = the SVG element's size on the page (adds the 4 pt margin).
- Edge points: the `<path>` is sampled every <= 5 px on the page. Graphviz ends the path at the base of the arrowhead
  and draws the head as a separate `<polygon>` 10 pt (13.3 px) long, so the bare path stops 13.3-16.0 px short of the
  target box (measured on about 630 edges), right at the protocol's 16 px tolerance. The extractor therefore carries the
  line on, straight, to the arrowhead's tip (the polygon vertex farthest from the path end), in <= 5 px steps. With
  that the end is 1-3 px from the target box. The polygon outline itself is not sampled. This is the one place the
  extractor reads more than the main path; delete the `head` block in `graphviz.mjs` to go back to the bare path.
- A multi-line label is one `<text>` per line: each line is its own entry in `texts`, the element's `text` is the
  lines joined by a space.
- Big outputs are tall: the 300-node test is 1178 x 15214 px. Extraction of it takes about 7 s (450k points).

## Hand tests (16.1.2 WASM)

| input | result |
|---|---|
| sample (8/3/10) | exit 0; 8 nodes, 3 groups, 10 edges, all ids and labels exact |
| 60 nodes / 110 edges / 8 groups | exit 0 in 0.2 s; all drawn |
| 300 nodes / 520 edges / 24 groups | **exit 0 in 0.3-0.75 s, but 11 of 520 edges are silently not drawn** (509 `g.edge`; 6 of 172 labels lost with them). stderr has 22 lines from `lib/pathplan/shortest.c`: `triangulation failed` (11), `source point not in any triangle` (8), `destination point not in any triangle` (3). No error exit, nothing in the SVG marks the loss. Only stderr tells. |
| harness `xl300` (300 / 520 / 20) | **exit 0 in 0.2 s, but the picture is broken**: 4 of 520 edges have no line (3 `g.edge` missing entirely, 1 `g.edge` kept with its label and no `<path>`; the extractor lists that label in `texts` and reports no edge), and 19 of the grouped nodes are drawn outside their cluster's box (cluster `g10` "Async A" is drawn below several of its members, up to 470 px away), with two nodes drawn on top of each other. stderr: 8 lines (`triangulation failed` x4, `source point not in any triangle` x4). Checked on a screenshot: this is what Graphviz drew, not an extraction error. |
| self-loop (labelled and not) | drawn as a loop on the node's side; one edge each |
| two parallel edges | drawn as two separate curves; two `g.edge` with the same title |
| bidirectional pair | two separate edges, one arrowhead each |
| `<b>&"quotes"\|{x}\` as node, edge and group label | drawn exactly as given |
| `a &amp; b &lt; c #35; 50% ...`, `1. first step`, `end`, `x --> y; z %% c`, `C:\new\table` | drawn exactly as given |
| Vietnamese "Dịch vụ đặt hàng" | text exact, fits its box |
| CJK "注文サービス 订单服务" | text exact, but **wider than its node box** (sticks out both sides and runs into the neighbouring edge label): width is estimated, no font metrics in this build |
| emoji, RTL (Arabic + Hebrew) | text exact, drawn by Chrome's fallback fonts; box width is again an estimate |
| edge to an undeclared node id | exit 0, no warning: the node is auto-created with its id as label (a phantom node `n_ghost`) |
| 3-level nested groups | three nested cluster boxes, correct containment |
| group with no members | **not drawn at all** (an empty cluster is dropped silently) |
| empty graph | exit 0, an 8 x 8 pt blank SVG, nothing drawn |

Not expressible / not used: nothing in the neutral graph is inexpressible in DOT. Edges to groups are not needed.

## Flakiness and limits

- Deterministic: byte-identical SVG across two cold runs (checked on `m30`). No timeouts, no network, no size limit.
- The only failure mode seen is the silent one above: on the two 300-node inputs dot exits 0 while dropping edges
  (and, on `xl300`, misplacing a cluster). Only stderr (`lib/pathplan/shortest.c ... triangulation failed`) shows it.
  All inputs up to 120 nodes / 220 edges were complete and clean.
- Not verified against a native `dot` binary (none on this machine): the dropped edges may or may not be specific to
  the WASM build. The benchmark result should be labelled "Graphviz 16.1.2, WASM build".
