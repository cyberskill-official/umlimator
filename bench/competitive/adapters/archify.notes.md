# Archify adapter notes

> In the repository `bench/competitive/setup.sh` installs this tool (from the committed lockfile, or the pinned URL and
> SHA-256, or the pinned commit). The commands below are how it was first installed for the kit, kept as a record.

Tool: Archify 3.3.5 (`archify/package.json`), git 3383334ae2d443457af080e4f611e94c26cf12a6
(https://github.com/tt-a1i/archify, Apache-2.0), cloned at that commit by `setup.sh` into `deps/.archify/` (never
committed). All facts below were measured on
2026-12-15 (Node 24.20, Chrome headless via playwright-core) unless marked READ.

Files: `archify.mjs` (default, quality `showcase`), `archify-standard.mjs` (same code, quality `standard`, a labelled
variant). No `archify-run.mjs` wrapper is needed. The throwaway probes used while writing
it were not kept.

## Install

None. The skill package runs from the clone with plain Node (>= 18), no `node_modules`
(`node archify/bin/archify.mjs doctor` prints 28 `[ok]` lines and "Archify is ready."). Nothing was installed and no
Archify installer or updater was run.

## How the neutral graph is expressed

`architecture` JSON IR with `"layout": {"mode": "auto"}`, which is what `archify/SKILL.md` step 2 prescribes for a new
Architecture ("use `"layout": {"mode": "auto"}` and leave component positions to the renderer"). No `pos`, `row`,
`col`, `size`, `fromSide`, `toSide`, `via` or label offsets are ever written.

| Neutral | Archify IR | Fixed default (same for every dataset) |
|---|---|---|
| node | `components[] {id, type, label}` | `type: "backend"` (the schema requires one of frontend, backend, database, cloud, security, messagebus, external) |
| group | `boundaries[] {kind, label, wraps}` | `kind: "region"` (the schema allows only `region` or `security-group`); `wraps` = every node inside the group or its sub-groups |
| edge | `connections[] {id, from, to, label?}` | default variant, automatic route and sides |
| title | `meta.title` | `meta.output: "<id>.html"` (required by the schema), `meta.quality_profile` = the adapter's quality |
| direction | not expressible | auto mode has no direction option (`layout` may only hold `mode`); the hint is ignored |

Side effects of the fixed defaults that are part of the drawn picture: every card carries the small "backend" sigil
and Archify draws its own in-diagram legend row ("Legend / Backend N") under the diagram; the page also has a "Node
index" panel and a footer with Star/Feedback links (default `meta.feedback_links`). None of these are returned as
nodes, groups or edges. `size` is the ink bounding box; `canvas` is the svg viewBox (margins and legend included).

## Commands

- `cmd` (render only): `env ARCHIFY_UPDATE_CHECK_DISABLED=1 node archify/bin/archify.mjs render architecture <src> <out.html> --quality showcase`
- `cmdValidated` (the documented agent flow): `... finalize architecture <src> <out.html> --quality showcase --json --no-update-notice`
  = validate + deliver + strict `check` + real-browser `browser-check` (system Chrome, raw CDP pipe, 4 viewports).
  It writes receipts next to the output (`<stem>.finalize.json`, `.finalize-summary.json`, `.browser-check.json`,
  `.delivery.json`; the stem is lower-cased) and can be re-run onto the same path.
- The two modes write byte-identical HTML (sha256 equal for the sample), and repeated renders are byte-identical.
  The browser gate is mandatory for `finalize` to report pass (no Chrome = status skipped, exit 2, READ), but it is
  not needed to obtain the artifact.
- Important: `render` is NOT validation-free. The renderer runs its own schema and geometry validation and exits 1
  with no file when it fails. There is no flag or env switch to emit a rejected layout. So "render only" versus
  "validated" differ only by the extra compile and the browser pass, not by what gets rejected. `finalize` passed on
  every graph that `render` accepted in my runs (sample, nested, self-loop, parallel, labels2, hub, 16 and 24 nodes).
- Network: `render` does no network. `finalize`/`deliver` spawn an update check (GET
  `https://archify.si/skill-updates/archify/stable.json`, READ); `ARCHIFY_UPDATE_CHECK_DISABLED=1` turns it off and
  is pinned on both commands. The rendered page made zero non-file requests in Chrome.
- The output path must end in `.html`.

Cost (machine was shared and loaded, so treat wall-clock as rough; `user` CPU is steadier):

| Graph | render wall / user CPU | finalize wall |
|---|---|---|
| 1 node | 0.4 s / 0.2 s | - |
| sample 8 n / 10 e | 1.9-2.0 s / 3.5 s | 6.5 s |
| 16 n / 24 e | 7.6 s / 11.2 s | 13.9 s |
| 24 n / 38 e | 11.3 s / 15.9 s | 22.9 s |
| 300 n / 520 e (rejected) | 62 s to fail | - |

Artifact size is 0.92-0.98 MB for any small graph (the whole viewer runtime is inlined).

## Id mapping (extract)

All from Archify's own data attributes in the single inline `svg[data-node-ui]`:

- node: `g[data-node-id="<id>"]`; box = its `rect:not(.c-mask)`; label = `text[data-node-label]`.
- group: `rect[data-graph-role="structural-frame"][data-composition-frame-id="N"]`; N is the index into the emitted
  `boundaries` array, which is the list of neutral groups that hold at least one node, in source order (the same
  function builds the list in `toSource` and in the page). Label = the `text[data-boundary-label]` of the matching
  `g[data-graph-role="structural-frame-label"]`.
- edge: `path[data-edge-id][data-edge-from][data-edge-to]` (the neutral edge id is passed through as the connection
  id). The arrowhead is an SVG marker, so the path is the bare line, drawn source to target. Its label is the
  `g[data-edge-key=K][data-detail] > text` with the same `data-edge-key`; an unlabelled edge has no label group.
  A second path `[data-graph-role="automatic-crossover-underlay"]` is a halo and is ignored.
- Coordinates are SVG user units mapped through the svg's inverse screen matrix = CSS px at natural size.
- `viewerScale` (extra field): on-screen px per natural px. The viewer's own "100%" is fit-to-reader-column (about
  937-967 px wide on a 1920 viewport), so there is no separate 1:1 control: small diagrams are enlarged (1.1-1.5x),
  large ones shrunk (0.83x at 24-30 nodes, 0.54x for a 3820 px tall hub). `fontPx` is the natural size.
- Hidden elements: the viewer hides `data-detail="context"` (edge labels) when zoomed below 100% and
  `data-detail="fine"` below 175%; at the default 100% edge labels are visible. `extract` checks computed
  display/visibility/opacity and lists anything hidden in `hidden`.
- Archify shrinks node label font to fit the card (14 px down to 8 px) and squeezes some labels with
  `textLength`/`lengthAdjust`, so `minFontPx` (extra field) can be well below `fontPx`.

## Self-test

`node bench/competitive/adapters/selftest.mjs archify` : exit 0, nodes 8/8, groups 3/3, edges 10/10, no missing or unknown ids,
no label mismatches, 20 texts. Same for `archify-standard`.

## What Archify does with each case

| Case | Result |
|---|---|
| Sample 8/10/3 | Drawn completely. Flow is laid out top to bottom although the hint is LR. |
| Self-loop | Drawn as a small loop on top of the card; label drawn. 11/11 edges. |
| Two parallel edges | Drawn as two separate lines with two labels (one straight, one dog-leg). |
| Bidirectional pair | Two separate lines. |
| `<b>&"quotes"\|{x}`, Vietnamese, CJK, emoji, backslash, RTL | All drawn exactly as given (textContent equals the source) in nodes, edges and group labels; JSON escaping only. |
| Long node label | Hard limit. A label needing more than 248 px at the 8 px floor (about 4.8 px per ASCII unit, CJK counts twice, so more than about 51 ASCII or 25 CJK characters) fails: `[architecture/component-label-overflow] Label "..." needs ~288px at the 8px legible minimum, but component "n_stock" provides 248px - shorten the label or provide a wider size.` Exit 1, no file. 50 characters passes at font 8.2 px. The harness dataset `e_labels` fails this way. |
| Long edge label | 80 characters accepted on the sample (the canvas widens). |
| Empty node label | `[schema/minLength] /components/4/label ... must NOT have fewer than 1 characters`. Exit 1. |
| Edge to a missing node id | Refused, names the id: `[architecture/unknown-endpoint] Connection "lost" references unknown target "n_ghost".` plus guessed fixes. Exit 1, no file. |
| 3-level nested groups | Drawn nested (5/5 frames on my case). Nesting is inferred from `wraps` subsets; there is no parent field. In `showcase` the harness `e_nested` (12/14/6) fails on `composition/label-route-clearance`; in `standard` it draws 6/6. |
| Empty group | Cannot be expressed (`wraps` needs >= 1 id); the adapter omits it, so it is not drawn. This is why `home_archify` returns 3 of 4 groups: its 4th neutral group has no node. |
| Single node | Drawn. |
| Hub, 24 spokes out | Drawn, as one column 420 x 3820 px (viewerScale 0.54). The harness `e_hub` (25/28, edges into the hub) fails in `showcase` on `composition/arrowhead-collision` ("arrowheads 8px apart (minimum 10.5px)"), and draws in `standard` (776 x 3296). |
| 10-24 nodes, random layered, 3 seeds each (15 graphs) | All drawn, all ids correct. 24 nodes: canvas about 1090 x 1450, 56 crossings accepted and drawn with halos (finalize passes and returns an advisory `visualReviewRecommendation: inspect-route-readability`). |
| Harness `m30` (30/48/5), `m30_add`, `m30_del` | Drawn (1208 x 2104). |
| My 30 n / 48 e, harness `home_umlimator` (26/44/2) | Rejected in both profiles: `[clean-flow/edge-through-node] ... connections[24] id "e25" "n11" -> "n13" crosses component "n16" (unrelated to this relationship) ... - adjust fromSide/toSide, set route/via, or move the component.` |
| 60 n / 110 e, 120 / 220, 300 / 520 | Rejected the same way in both profiles (`l60`, `l120`, `xl300`). No artifact. |

## Key finding on layout

Archify has a real automatic layout for `architecture` (layered ranking plus routing, no positions needed), and it
works unaided up to roughly 24-30 nodes. Beyond that the automatic layout routes an edge through an unrelated card,
Archify's own validator rejects its own layout, and the documented remedy is for the agent to edit the IR
(`fromSide`/`toSide`, `via`, or move the component, i.e. manual positions and routing hints) and rerun. The adapter
does not do that: it would be inventing positions. So for those datasets the honest result is "exit 1, nothing drawn".
There is no schema cap on node or edge count; the limit is this geometry gate. README guidance is "Show 8-12 core
components" (READ). All 9 architecture examples shipped in the skill (`archify/examples/*.architecture.json`) carry hand-authored `pos`;
none uses `mode: "auto"`.

## Not expressible

Layout direction (LR/TB), empty groups, node labels longer than about 51 ASCII characters. Everything else in the
neutral graph (nested groups, self-loops, parallel edges, edge labels, Unicode) is expressed and drawn.
