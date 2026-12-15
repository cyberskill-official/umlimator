# Adapter contract (cross-tool diagram benchmark)

Paths: in the repository this kit lives in `bench/competitive/`; `bench/X` below means `bench/competitive/X`.

Every tool gets one adapter: `bench/competitive/adapters/<tool>.mjs` (Node ESM, Node 24). The harness (`bench/run.mjs`) owns datasets,
timing, hashing, the browser and all metrics. An adapter only translates the neutral graph into the tool's native input,
says how to run the tool cold, and says how to read geometry back out of the tool's final artifact in a real browser.

## Neutral graph (input, same for every tool)

```json
{
  "id": "m30",
  "title": "Order platform",
  "direction": "LR",
  "groups": [{ "id": "g_edge", "label": "Edge", "parent": null }],
  "nodes":  [{ "id": "n_api", "label": "Orders API", "group": "g_edge" }],
  "edges":  [{ "id": "e1", "from": "n_api", "to": "n_db", "label": "writes" }]
}
```

- ids match `[a-z][a-z0-9_]*`. `group`, `parent` and an edge's `label` may be null/absent. Groups may nest (`parent`).
- Labels may hold any Unicode and characters that need escaping in the tool's syntax (`<`, `&`, `"`, `|`, `{`, backslash).
  The adapter must escape them correctly so the reader sees the label exactly as given.
- Edges may be self-loops (`from === to`), parallel (same pair twice), or bidirectional pairs. Edges only join nodes
  (never groups).
- A dataset may be deliberately invalid (an edge to a node id that does not exist). Do NOT repair it in the adapter:
  pass it through to the tool and let the tool react.
- `direction` is a hint (`LR` or `TB`). Use it only if the tool has a documented option for it.

## What an adapter exports

```js
export const meta = {
  tool: 'mermaid',                 // short name
  version: '11.x.y',               // exact version of the tool actually run (read it from its package.json / --version)
  role: 'direct',                  // 'direct' competitor or 'reference' (learn-from only)
  config: 'flowchart, default renderer, default theme',   // one line: every non-default setting used
  artifact: 'svg',                 // 'svg' or 'html': what the documented workflow hands to the reader
};

// Neutral graph -> the tool's native source. Use the tool's documented, idiomatic form for an architecture/flow
// diagram with groups. No hand-tuned positions, no per-dataset tweaks. Same code path for every dataset.
export function toSource(graph) { return { ext: 'mmd', text: '...' }; }

// argv for ONE cold run that turns `srcPath` into the final artifact at `outPath` (a fresh process every time; the
// harness measures its wall-clock and its exit code). Use the tool's documented CLI or the smallest possible
// node wrapper around its documented API (put wrappers next to the adapter as `<tool>-run.mjs`).
export function cmd(srcPath, outPath) { return ['node', '/abs/wrapper.mjs', srcPath, outPath]; }

// Source text of a function evaluated IN THE PAGE (Chrome) after the harness has opened the artifact
// (file:// URL, viewport 1920x1080, deviceScaleFactor 1, prefers-reduced-motion: reduce) and waited for `ready`.
// It receives the neutral graph and returns geometry in CSS pixels of the page (getBoundingClientRect space).
export const ready = `() => !!document.querySelector('svg .node')`;   // page predicate: the diagram is drawn
export const extract = `(graph) => ({ nodes: [...], groups: [...], edges: [...], texts: [...], size: {w, h} })`;
```

### Geometry the `extract` function returns

```js
{
  size:  { w, h },                         // bounding box of the whole drawn diagram, natural (unzoomed, 100%) size
  nodes: [{ id, x, y, w, h, text }],       // one per DRAWN leaf node; id = neutral id; text = label as drawn (textContent, whitespace-collapsed)
  groups:[{ id, x, y, w, h, text }],       // one per drawn group box
  edges: [{ from, to, label, pts }],       // one per DRAWN edge; from/to = neutral node ids the tool says it joins;
                                           // label = label as drawn or null; pts = [[x,y],...] sampled along the drawn
                                           // path every <= 6 px (path.getPointAtLength mapped through getScreenCTM), in
                                           // drawing order source -> target; include arrowhead-free main path only
  texts: [{ x, y, w, h, text, kind }],     // every drawn label box: kind 'node' | 'edge' | 'group'
  fontPx: 14                               // median computed font-size (px) of node labels at natural size
}
```

Rules for extraction:
- Report what is DRAWN, not what the source says. If the tool drew 9 of 10 nodes, return 9. If it merged two parallel
  edges into one line, return one edge. Never synthesise an entry from the neutral graph.
- Map drawn elements back to neutral ids through the tool's own ids/classes/titles/data attributes (document which).
  If the tool gives an edge no machine-readable endpoints, return `from: null, to: null` and the harness will
  attach it geometrically.
- If the tool's viewer starts zoomed/fitted, return coordinates at natural 100% size if the tool exposes it; otherwise
  return what is on screen and set `scale` (the on-screen zoom factor) in the result so the harness can undo it.
- Hidden / collapsed / off-canvas elements that a reader cannot see without interacting do not count as drawn; list
  them in `hidden: [ids]`.

## Ground rules

- Pin every tool version (npm `--save-exact`, a lockfile in `bench/competitive/deps/<tool>/`; a binary by URL and SHA-256;
  a git clone by commit; a container image by digest). Install only inside `bench/competitive/` and only through `setup.sh`.
- No network at render time if the tool can run offline; say so in `meta.config` if it cannot.
- Do not tune anything per dataset. Do not post-process the tool's output.
- Put a short `bench/competitive/adapters/<tool>.notes.md`: exact install commands, version, where the id mapping comes from,
  anything the tool could not express (nested groups, self-loops, parallel edges, edge labels) and what it does instead.
- Self-test: `node bench/competitive/adapters/selftest.mjs <tool>` (written by the harness owner) renders `bench/competitive/data/sample.json`
  and prints the extracted counts. An adapter is done when the sample's 8 nodes, 3 groups and 10 edges all come back
  with the right ids, or the notes explain exactly which do not and why.

## Additions (2026-12-15, before any scored run)

- An edge entry may carry `bidir: true` when the tool drew ONE line with arrowheads at both ends for an A->B / B->A
  pair. The harness then counts it for both source edges.
- `extract` may be an `async` function (for example to click the viewer's own "100%" control and wait before reading).
- `meta.artifact` may be `'json'` for a tool whose only headless output is computed layout; it then exports
  `extractFromFile(outPath, graph)` (Node side) instead of `ready` / `extract`.
- Optional `cmdValidated(srcPath, outPath)`: the tool's own render + layout-check mode, timed separately.
