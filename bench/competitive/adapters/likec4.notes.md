# LikeC4 adapter notes (`likec4.mjs`, `likec4-run.mjs`)

> In the repository `bench/competitive/setup.sh` installs this tool (from the committed lockfile, or the pinned URL and
> SHA-256, or the pinned commit). The commands below are how it was first installed for the kit, kept as a record.

## Tool and install

- LikeC4 **1.61.1** from the public npm registry, pinned exactly, only inside `deps/likec4/`.
  npm integrity: `sha512-RYbwrhl2EpwH69r6oL7C3lyDSilX1jcEu4nL6QQD08+XCCff3ZDkhHXvoPAX9h+cKjRNBuF1TMJ2JRLjS981Qw==`.

```sh
cd bench/competitive/deps/likec4
npm init -y
npm install --save-exact likec4@1.61.1      # 103 packages, 191 MB; the fsevents install script was blocked (not needed)
npx likec4 --version                        # 1.61.1
```

- Layout engine: **Graphviz `dot`**, compiled to WASM and bundled (`@hpcc-js/wasm-graphviz` 1.29.2, Graphviz 16.1.0).
  No system Graphviz is used (`--use-dot` is off, the default). The picture is drawn by a React Flow viewer.
- Offline: the built page made no network request when opened from `file://` (checked with a request listener).
  The build needs nothing from the network for its work; that was not checked with the network switched off.

## Route taken: static single-file HTML, geometry from the DOM

`likec4 build --output-single-file -o <dir> <srcdir>` is a documented command that writes one self-contained
`index.html` (about 4 MB) with no dev server. That is the artifact (`meta.artifact = 'html'`), so the standard
`ready` / `extract` path is used and `extractFromFile` is not needed.

- Not taken: `likec4 export json` (computed layout only, not the final picture; it was used once as a cross-check:
  on the sample every node box and every edge end point read from the DOM equals the JSON layout exactly);
  `likec4 export png` (raster, nothing to extract).
- `likec4-run.mjs <src.c4> <out.html>` is the wrapper: the CLI takes a source directory and an output directory, so
  it copies the source to `<src>.ws/model.c4`, runs the command above with `-o <out>.site`, renames the untouched
  `index.html` to `<out.html>` and deletes both folders. The CLI entry is imported in-process (no child process), so
  a SIGKILL on timeout leaves nothing running. No post-processing.
- The built page opens on a **project overview** (one card with a small thumbnail of the view), not on the diagram.
  The diagram is the hash route `#/view/index/`. `ready` sets that hash (the one click a reader makes), then waits
  until every React Flow node is measured and the fit-to-window transform has been stable for 300 ms. Decide whether
  that click is acceptable for "what the reader gets"; without it only a thumbnail at about 0.25 zoom is on screen.

## Source produced

```likec4
specification {
  element node
}
model {
  node n_web 'Web shop'
  node g_edge 'Edge' {
    node n_gw 'API gateway'
  }
  n_web -> g_edge.n_gw 'calls'
}
views {
  view index {
    include *, g_edge.**, g_core.**, g_data.**
    autoLayout LeftRight          // LR -> LeftRight, TB -> TopBottom
  }
}
```

- One element kind (`node`) for everything. Groups are parent elements, nested as the neutral graph nests; LikeC4
  draws an element with visible children as a compound box.
- `include *` only brings in top-level elements; a bare `include **` is a parse error. `<group>.**` (all descendants)
  is added for every top-level group, which shows every leaf expanded (verified: all leaves drawn, also 3 levels deep).
- Relationships use fully qualified names (`g_edge.n_gw`); the edge label is the relationship title.
- Strings are single-quoted with `\\` and `\'` escaped. No view title (a `/` in a view title means a folder).

## Id mapping

- Node: `.react-flow__node[data-id="<FQN>"]`; neutral id = last dotted segment; group vs node by `graph.groups`.
  Box = the node element's rect. Text = `.likec4-element-title` / `.likec4-compound-title` (textContent; the
  compound title is shown in capitals by CSS `text-transform`, so "Edge" is drawn as "EDGE").
- Edge: `g.react-flow__edge[data-id]`, curve = `path.likec4-edge__path` (a cubic bezier `M ... C ...` built from
  Graphviz's control points; it is sampled from the DOM with `getPointAtLength` every <= 6 px, so no bezier maths in
  the adapter). Label = `.likec4-edge-label[data-edge-id]`.
- **Edge ends: the DOM has no endpoint ids.** The edge id is an opaque hash; the only link is
  `aria-label="Relationship from <source title> to <target title>[. Label: <label>]."`. `extract` resolves `from`/`to`
  through that string when exactly one ordered pair of drawn leaf nodes has those two titles; otherwise it returns
  `from: null, to: null` (duplicate labels, e.g. two nodes both called "Same": checked, all three edges came back
  null) and the harness has to attach them geometrically. Path drawing order is source -> target (checked against
  the JSON layout, including a back edge).

## Coordinates

- The viewer starts fitted to the window. `extract` maps everything through the inverse of the
  `.react-flow__viewport` transform, so all numbers are natural size (zoom 100%) and `scale` is left unset.
  Extra fields: `screenScale` (the zoom on a 1920x1080 window: 0.91 for the sample, 0.066 for 60 nodes),
  `reducedGraphics`, `hiddenEdgeLabels`.
- `size` = bounding box of the ink (nodes, groups, labels, edge paths). Default leaf box is 320x180 px, `fontPx` 19.2.

## Hand tests (LikeC4 1.61.1, this machine, one cold process; other agents were using the CPU)

| Case | Result |
|---|---|
| sample (8 nodes, 3 groups, 10 edges) | exit 0, 0.9-2.1 s build, ~0.55 s to ready; all ids and edge ends back |
| 60 nodes / 6 groups / 110 edges | exit 0, 1.3-1.9 s; all 60 nodes, 6 groups, 110 edges drawn (2355x14845 px, zoom 0.066). The viewer switches itself to "reduced graphics" (`data-likec4-reduced-graphics="true"`): **all 37 edge labels are `display: none`**; reported as `label: null`, `hiddenEdgeLabels: 37` |
| 300 nodes / 12 groups / 520 edges | **fails: exit 1 after 294 s (325 s on a second run), no artifact.** 142 Graphviz lines such as `lib/pathplan/.../shortest.c:333: triangulation failed`, `shortest.c:182: source point not in any triangle`, then `WRN ... Cannot read properties of undefined (reading 'filter')`, `failed on parsing view index edge 52es81 _draw_`, `WRN ... 0 of 1 views were layouted`, `Error: no views found` |
| 150 nodes / 8 groups / 260 edges (extra) | **fails the same way in about 1 s**: exit 1, no artifact, `triangulation failed` ... `failed on parsing view index edge 1q8ofps _draw_` ... `Error: no views found` (3 of 3 runs). So this is Graphviz's spline router giving up on one edge and LikeC4 then dropping the whole view, not only a time limit |
| self-loop | **not expressible.** `ERR likec4 Invalid .../model.c4  Line 7: Invalid parent-child relationship`; exit code still 0; the loop is silently absent from the picture (1 of 2 edges drawn) |
| two parallel edges | **merged into one line** whose label is the literal `[...]`; both titles are lost from the drawing (1 edge returned) |
| bidirectional pair | two separate edges, two labels |
| labels `<b>&"quotes"\|{x}\`, Vietnamese, CJK, emoji, Arabic/Hebrew, `${x} $y # ; ' \`` | all drawn exactly as given (textContent equal); group titles shown in capitals |
| edge to undeclared node | `ERR likec4 Invalid .../model.c4  Line 8: Could not resolve reference to Referenceable named 'n_ghost'.` and `Line 8: Target not resolved`; **exit code still 0**; that edge is dropped, the rest is drawn |
| 3-level nested groups | drawn nested, all leaves expanded, nodes inside their boxes |
| empty graph | exit 0, artifact written, an empty canvas (0 nodes) |

Other limits seen:

- Ids that are LikeC4 keywords (tried `style`, `model`, `view` as element names) cannot be used: there is no quoting
  for identifiers. The parser reports `Expecting token of type '}' but found ...`, exit code is still 0 and the view
  comes out empty. The adapter does not rename ids.
- Exit code 0 does not mean the model was accepted: validation errors are only printed (`ERR likec4 Invalid ...`).
  Compare drawn counts, not the exit code.
- The direction hint only sets Graphviz `rankdir`; with clusters the result can still be tall for `LeftRight`
  (60 nodes: 2355 wide, 14845 high).

## Harness warnings

- The built HTML is **not byte-reproducible** (two builds of the same source differ in an embedded compressed blob;
  relation ids also hash the source path, which is why the wrapper keeps that path fixed per source). The extracted
  geometry is identical across builds (same SHA-256 of the extract result on three loads of two builds).
- Cold run cost is dominated by Node start plus the Vite single-file build (about 1 s floor), not by layout, up to
  at least 60 nodes. At 300 nodes Graphviz WASM ran about 5 minutes before failing, past the 180 s harness timeout.
- One edge Graphviz cannot route loses the whole view (exit 1, no artifact): expect "no result" rather than a
  partial drawing on dense grouped graphs.
- `ready` changes `location.hash` once; it must be polled (it returns false on the first call).
