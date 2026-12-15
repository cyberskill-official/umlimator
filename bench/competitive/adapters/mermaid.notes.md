# Mermaid adapter notes

> In the repository `bench/competitive/setup.sh` installs this tool (from the committed lockfile, or the pinned URL and
> SHA-256, or the pinned commit). The commands below are how it was first installed for the kit, kept as a record.

Files: `mermaid.mjs` (tool default), `mermaid-elk.mjs` and `mermaid-dagre.mjs` (same adapter plus one frontmatter
line), `deps/mermaid/` (packages, `puppeteer.json`).

## READ FIRST: the default layout of this Mermaid version is ELK, not dagre

The brief assumed "default renderer (dagre)" with ELK as an add-on package. That was true up to Mermaid 11. In the
latest stable release, Mermaid 12.4.1:

- `layout` defaults to `"elk"` (`mermaid/dist/config.type.d.ts`: "Defaults to `elk`, which is bundled with mermaid").
- ELK is bundled in the main package (`elkjs` is a dependency of `mermaid`). `@mermaid-js/layout-elk` is not needed
  and was not installed. mmdc needs no wrapper to use it.
- dagre is still shipped and is selected with `layout: dagre`.

So the three adapters are:

| adapter | source | what it measures |
|---|---|---|
| `mermaid.mjs` | no config at all | Mermaid at its documented default = ELK layout |
| `mermaid-elk.mjs` | frontmatter `config: { layout: elk }` | ELK chosen explicitly. Same picture as `mermaid.mjs` (checked on the sample: the two SVG files are byte-identical). Redundant as a row; kept because the brief asked for the file. |
| `mermaid-dagre.mjs` | frontmatter `config: { layout: dagre }` | the pre-12 default, now a non-default variant. Added because the brief's intent was "default + the other layout". |

Frontmatter `config.layout` is the documented way to select a layout per diagram.

## Install and versions

```sh
cd bench/competitive/deps/mermaid
npm init -y
PUPPETEER_SKIP_DOWNLOAD=1 npm install --save-exact @mermaid-js/mermaid-cli@12.2.0 puppeteer@25.19.0 mermaid@12.4.1
# or: PUPPETEER_SKIP_DOWNLOAD=1 npm ci   (package-lock.json is there)
```

- `@mermaid-js/mermaid-cli` **12.2.0** (latest stable; `mmdc`), which loads `mermaid` **12.4.1** (latest stable; pinned
  as a direct dependency so the caret range in mermaid-cli cannot move it), `puppeteer` 25.19.0 (peer dependency).
- No browser download: `puppeteer.json` = `{ "executablePath": "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }`
  passed with `-p`. npm also blocked puppeteer's postinstall script here, so nothing was fetched.
- Runs offline: mmdc serves Mermaid from `node_modules` and embeds the webfont (Recursive Variable) in the SVG as
  `data:` URLs (mmdc default; about 170 kB of every SVG is the font).

## What is run

`node deps/mermaid/node_modules/@mermaid-js/mermaid-cli/src/cli.js -i in.mmd -o out.svg -p puppeteer.json -q`

Every run starts a headless Chrome, so a cold run is about 0.9-2.5 s for small graphs. No `-c` config file, no theme
flag, no CSS: theme, look, fonts, spacing, `maxEdges` (500) and `maxTextSize` (50000) are all at their defaults.

Source (same code path for every dataset):

```
flowchart LR
  n_web["Web shop"]
  subgraph g_edge["Edge"]
    n_gw["API gateway"]
  end
  n_web -->|"calls"| n_gw
  n_stock --> n_db
```

- `flowchart LR` / `flowchart TB` from the direction hint. `subgraph ... end` per group, nested where the graph nests.
- Label escaping: every label is a double-quoted string and `# " < > & \ backtick` are written as Mermaid entity
  codes (`#35;`, `#34;`, `#60;` ...), the documented escape. Everything else is passed as is.
- Ids are passed as is (Mermaid has no way to quote an id). The harness ids (`n_...`, `g_...`) are safe. An id that is
  a Mermaid keyword (`end`, `subgraph`, `class`, `style` ...) would be a syntax error; not tested, not worked around.
- The neutral `title` is not drawn (no adapter draws it).

## Id mapping (extract)

mmdc gives the root `<svg>` the id `my-svg`; Mermaid prefixes every element id with it.

| drawn | selector | neutral id |
|---|---|---|
| node | `g.node`, id `my-svg-flowchart-<nodeId>-<n>` | `<nodeId>` |
| group | `g.cluster`, id `my-svg-<subgraphId>` | `<subgraphId>` |
| group with no members, dagre only | `g.node`, id `my-svg-<subgraphId>` (no `flowchart-` part) | reported as a group |
| edge | `path[data-edge="true"]`, `data-id="L_<from>_<to>_<n>"` | see below |
| edge label | `g.edgeLabel g.label[data-id]` = the edge's `data-id` | text of that label |

This version no longer writes `LS-<from>` / `LE-<to>` classes, so the only machine-readable endpoints are inside
`L_<from>_<to>_<n>`. Ids contain `_`, so the extractor tries every `_` as the split point and keeps the split whose two
halves are both ids of drawn nodes. If no split or more than one split fits (possible only when one id is a prefix
chain of others, e.g. `a`, `a_b`, `b_c`, `c`), it returns `from: null, to: null` and the harness attaches the edge
geometrically. It never happened in any test. Each edge also carries `toolId` (the raw `data-id`).

Parallel edges get their own path and their own `data-id` (`..._0`, `..._2`), so they come back separately.

## Geometry conventions the harness should know

- The root is `width="100%"` + `viewBox` + `style="max-width: <W>px"` and no height, so as a file:// document Chrome
  fits it into the 1920x1080 window whenever it is larger (the sample is 2263 px wide and is shown at 0.85). The
  extractor maps everything back through the root's inverse screen matrix: all coordinates are **natural size**
  (1 viewBox unit = 1 px = the size Mermaid's own `max-width` asks for). No `scale` field is set.
- `size` = bounding box of the ink; `canvas` (extra field) = the viewBox size (adds Mermaid's 8 px padding).
- Node box = the node's shape element (`getBBox` through the matrix), without the drop shadow. Label boxes = a DOM
  Range over the label's `foreignObject` content (HTML labels are the default), so they are tight to the glyphs.
- Edge points: `getPointAtLength` every <= 5 px, source to target. The path ends 2-4 px before the target box (the
  arrowhead is an SVG marker on the path, not separate geometry).
- `fontPx` 14 (Recursive Variable 14 px). Node labels wrap inside a 120 px wide label box; node boxes are 152 x 45
  for one line.
- `ready` waits for `readyState === 'complete'` and, after forcing layout, for `document.fonts.status === 'loaded'`
  (checked: the embedded font faces in use are loaded at that point and label widths do not change afterwards).

## Hand tests (mermaid 12.4.1, mmdc 12.2.0)

Same result for `mermaid.mjs` (ELK) and `mermaid-dagre.mjs` unless a cell says otherwise. Times are single cold runs
on a busy machine, for orientation only.

| input | default (ELK) | dagre |
|---|---|---|
| sample (8/3/10) | exit 0; 8 nodes, 3 groups, 10 edges, ids and labels exact; canvas 2263 x 263 | same counts; canvas 1435 x 519 |
| 60 nodes / 110 edges / 8 groups | exit 0, 1.5-3.4 s; all drawn; canvas 7905 x 3199 | exit 0, 1.1-2.1 s; all drawn; canvas 3766 x 3200 |
| 120 / 220 / 12 (harness `l120`) | exit 0, 2.3 s; all drawn; canvas 15675 x 8326 | exit 0, 1.4 s; all drawn; canvas 8102 x 7457 |
| 300 / 500 / 24 (exactly at the limit) | exit 0, 12.8 s; all 300 / 24 / 500 drawn; canvas 26117 x 18580, SVG 2 MB, 7.4 million px of edge line (extraction alone takes 170 s) | **exit 1**, `TypeError: Cannot set properties of undefined (setting 'order')` (dagre crashes; also with 300 edges, also with the groups flattened) |
| 300 / 501 and 300 / 520 (and harness `xl300`) | **exit 1** in about 1 s, no artifact. stderr: `Error: Edge limit exceeded. 500 edges found, but the limit is 500.` / `Initialize mermaid with maxEdges set to a higher number to allow more edges.` / `You cannot set this config via configuration inside the diagram as it is a secure config.` So 500 edges render, the 501st fails the whole diagram. | same |
| source longer than `maxTextSize` (59.5 kB, 300 edges) | **exit 0**, and the SVG holds one node with the text `Maximum text size in diagram exceeded` (drawn node id `a`) and nothing else. No error exit: the harness sees 1 phantom node, 0 of everything else. | same |
| self-loop (labelled and not) | one path per loop (`L_n_a_n_a_0`), label drawn | same (the empty helper labels `n_a---n_a---1` dagre adds are not nodes and are not reported) |
| two parallel edges | two separate paths (`..._0`, `..._2`), both labels drawn | same |
| bidirectional pair | two separate edges | same |
| `<b>&"quotes"\|{x}\` as node, edge and group label | text exact; the node label wraps to two lines inside its box | same |
| `a &amp; b &lt; c #35; 50% ...` with backticks, `*star*`, `_under_`; `1. first step`; `end`; `x --> y; z %% c`; `C:\new\table` | all drawn literally, text exact (no markdown formatting, no entity decoding) | same |
| Vietnamese, CJK, emoji, RTL (Arabic + Hebrew) | text exact, measured by Chrome so boxes fit; CJK wraps to two lines | same |
| edge to an undeclared node id | exit 0, no warning: the node is auto-created with its id as label (phantom node `n_ghost`) | same |
| 3-level nested groups | three nested boxes, correct containment | same |
| group with no members | drawn as its **label only**: the cluster rect has height 0, so the label floats with no box. Reported as a group with `h: 0`. | drawn as a small box with the label (a `g.node`), reported as a group |
| empty graph (`flowchart LR` only) | exit 0, a blank 16 x 16 SVG | same |

Not expressible: nothing in the neutral graph. Not drawn: the diagram title.

## Flakiness, timeouts, limits

- **Chrome launch flake, seen once in about 100 mmdc runs**: exit 1 after 30 s with
  `TimeoutError: Timed out after 30000 ms while waiting for the WS endpoint URL to appear in stdout!` (puppeteer could
  not start Chrome; other agents were launching Chrome at that moment). The same input passed on retry. It is not a
  Mermaid result: a run with this stderr should be rerun, not scored as a failure.
- Output was byte-identical across two cold runs (checked on `m30`, both layouts).
- Diagrams get very large at natural size (ELK: 60 nodes = 7900-9200 px wide, 120 nodes = 15700 px), so they are shown
  heavily shrunk in a 1920 px window. Coordinates are reported at natural size regardless.
- Extraction cost grows with total edge length (`getPointAtLength` is O(length) per call in Chrome). Up to `l120` it
  is a few seconds; the 300 / 500 ELK case took 170 s and returned 1.48 million points (26 MB of JSON).
- Limits left at default as asked: `maxEdges` 500 (hard error above), `maxTextSize` 50000 characters (soft error
  picture with exit 0).
