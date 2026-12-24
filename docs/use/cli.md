# Command line

`umlimator.py` turns a model into files: an interactive page, still pictures, a vector PDF, an animated APNG/MP4/WebM story, or a `16:9` PPTX deck. It also checks models, diagnoses architecture risks, syncs from infrastructure/API specs, imports existing diagrams, and compares versions.

**Requirements.** Python 3.9+ (standard library only); Google Chrome or Chromium for `stills`, `check`, `record` and `pdf` (plus `ffmpeg` on PATH when encoding MP4/WebM); Node 18+ for `diff`, `drift`, `trace`, `mcp` and `export`, and, when it is installed, for `render`'s layout search and the model's own check in `render`, `check`, `stills` and `pdf` (without Node, `render` searches in Chrome and the model's own check is skipped, or fails `--strict`), and for `import` of a Mermaid class, sequence, state, ER, requirement or mindmap diagram (or a flowchart with `--typed`), a Structurizr JSON workspace, DBML or BPMN XML (DBML and BPMN also need a package you install: [Import and export](./import-export.md) has each format's needs); and git for `diff --base` and `timelapse`. Each of these programs is looked for in the absolute entries of `PATH` only, and is started with a `PATH` of those entries: an entry of `.` or an empty one is not read, so a file of the repository being mapped that is named `node` or `git` is never started, by this CLI or by a program it starts. Get it by cloning the repository at a release tag:

```bash
git clone --depth 1 --branch v2026.12.9 https://github.com/cyberskill-official/umlimator.git
```

A command that fails leaves its previous output as it was.

## Pages and pictures

```bash
python3 umlimator.py render examples/umlimator-atlas.json --out page.html   # the interactive page, then its layout check
python3 umlimator.py stills page.html --out stills/                   # every view as SVG and PNG
python3 umlimator.py stills page.html --out stills/ --views overview,layers --scale 1.5 --theme light
python3 umlimator.py render examples/sales-classes.json --out classes.html   # a class diagram's page; stills, check and pdf take it too
```

- `render` writes [the standalone page](./standalone-page.md), then runs the layout check on it.
- `render --source-link URL` writes the model's `meta.sourceLink` into the page, so each cited path in the details panel links to the repository's file at that address, with its lines ([Code evidence](./code-evidence.md)); only an http(s) address is taken, a query in it follows the cited path, a fragment in it is left out, and a cited path with a `..` part is shown and not linked.
- `render --docs HREF` puts a Back to Docs link to HREF (a relative path or an http(s) address; protocol-relative `//host` URLs and control characters are refused) at the end of the page's header; the site's example pages link their type page or atlas page this way (`node tools/gallery.mjs --docs-of MODEL.json` prints the href).
- `stills` skips a view whose inputs have not changed since its last export (`--all` exports every view), and exits 1,
  saying why, when a view can't be exported.
- In `stills`, `check` and `pdf`, `--views` takes view ids, and a trailing `*` is a prefix; a name that matches no view
  is an error.

### Same model, same bytes

A page records when it was made, to the minute, in its model's `meta.generated` (shown in the page's footer), so two
renders a minute apart differ. For a page you commit or compare:

```bash
python3 umlimator.py render model.json --out page.html --no-check --no-stamp     # no time in the page at all
SOURCE_DATE_EPOCH=$(git log -1 --format=%ct) python3 umlimator.py render model.json --out page.html   # the last commit's time (UTC)
```

`SOURCE_DATE_EPOCH` (seconds since 1970-01-01 UTC, as [reproducible-builds.org](https://reproducible-builds.org/docs/source-date-epoch/)
defines it) is the time every page the CLI writes records (`render`, `diff`, `drift`, `timelapse`); a value that is not
a whole number is an error. `--no-stamp` leaves the time out of `render`'s page.

With the time fixed, the page is the same bytes for the same model, options and umlimator release. What else it records
comes from where it is rendered, so keep these the same too:

- `source`: the model's path in its git checkout (else `~/...` under your home folder, else the file's name).
- `meta.project`: the name of the checkout's folder (two clones in folders of different names differ here).
- `meta.root`: the checkout's top folder, relative to the page's folder (empty when the page is outside the model's
  checkout).
- The layouts baked into map views: `render` bakes them when it finds Chrome or Chromium (the search itself runs in Node
  when Node is installed). On a machine with neither browser, map views get no baked layout and draw by the page's own
  first layout.

## Checks & Diagnosis

```bash
python3 umlimator.py check page.html --views 'diff-*'             # the layout check on chosen views
python3 umlimator.py check page.html --expand                    # also each view with each stacked card unfolded
python3 umlimator.py diagnose model.json --format markdown       # SPOFs, dependency cycles (SCCs), hotspots & Well-Architected score
```

`render`, `check`, `stills` and `pdf` also run the model's own check (`validate()`, in Node) and say each problem it finds on stderr, one line each with where it is and the ids involved:

```text
render: warning at edges[10] (e11, billing): a line from the box "billing" to itself: not drawn
  fix: Point the line at another card or box, or remove it.
```

Under a problem is its `fix`: one sentence on what to change, said once however many problems share it. It names what was most likely meant where the model says enough (`Did you mean "loan"?` for a line that ends at `laon`, the view to move a model-level `diagram` to, the nearest icon ids of a fetched pack). A misspelt or misplaced name is printed first, since the problems after it are mostly what it led to.

`render`, `check` and `pdf` list them in their JSON report too, as `validate`: `[{"level", "path", "message", "code", "ids", "fix"}]` (`null` when Node is not installed); `stills` keeps its report a list of the stills.

What `render`'s exit status says of the model:

| Case | Page | Exit status |
|---|---|---|
| The model cannot be drawn: a line to an id that names nothing, an element with no `id`, a view's `nodes` holding ids | not written; the page already at `--out` is left as it was | 1 |
| A warning, or an error of a diagram type's own rule (the element is drawn as the message says) | written | 0, and with an error one last line counts the problems and names `--strict` |
| Any problem this check prints, with `--strict` | written | 1 |
| The page draws cards on top of each other, or its layout check did not complete (it timed out, or the page never reported) | written | 1, and the last line says which |
| Nothing found | written | 0 |

`check`, `stills` and `pdf` read a page that is already drawn, so the model's problems leave their exit status as it is; `--strict` exits 1 on any, after the pictures are written. Use `--strict` in CI and when an agent writes the model. A problem here is one this check prints: `--strict` does not turn on `validate()`'s `strict` option, so a field no release reads, and that is near no known name, is not reported and leaves the exit status at 0.

`check` reports crossings, shared lines, detours, labels on lines and text that overflows its card, and each rule the model breaks. It also reads the map view the page opens on as the page drew it, and reports cards drawn on top of each other there (`drawnOverlap`), whatever the layout says. It exits 1 when the model breaks a rule or the page draws cards on top of each other (unless `--ignore` leaves the kind out), or when the check itself fails; crossings, detours and the other layout problems are reported with exit 0. `render` without `--no-check` exits 1 on `drawnOverlap` too, after writing the page. Run it in CI to fail a build on a broken rule. For a model with cloud diagrams, it also compares the model's `iconPacks` with the release's ([Icons and icon packs](./icon-packs.md)).

`diagnose` analyzes architecture topology (Tarjan SPOFs, cyclic SCCs, high fan-in/out hubs, blast radius) on a view (`--view VIEW`) and outputs `--format json|markdown`.

## PDF

```bash
python3 umlimator.py pdf page.html --out map.pdf   # every view in one PDF: a cover, each view with its tables, the rules
```

`pdf` prints the map through Chrome's own print, as a document to hand in for a review ([the Umlimator atlas's](https://umlimator.cyberskill.world/examples/umlimator-atlas.pdf), as CI builds it). A cover has the title, the date, the model's file, a summary line and the contents with each view's page. Each view starts a page of its own, under its path ("Umlimator › The module's packages, in build order"): its picture in vectors, as large as the page allows, the legend of what it draws, and tables of its cards, lines and boxes, which go on over the next pages with their header row when they are long. The rules follow as a table, when the model has any, each holding or broken in the views printed. Every page ends in the title and "page N of M". It takes `--views` and `--theme`, as `stills` does, and `--paper a4|letter` (A4 is the default; both across).

## Record

```bash
python3 umlimator.py record page.html --story pull-request --out pr.png                        # animated PNG (APNG)
python3 umlimator.py record page.html --story pull-request --smooth --fps 30 --out pr.mp4      # smooth 1080p MP4 via virtual clock
python3 umlimator.py record page.html --story pull-request --smooth --format webm --out pr.webm  # WebM video
python3 umlimator.py record page.html --format pptx --views overview,layers --out slides.pptx  # 16:9 presentation deck
python3 umlimator.py record page.html --format og --view overview --out og-card.png            # 1200x630 social card
```

`record` renders deterministic story frames using `--smooth` (`window.__umSeek` virtual clock), configurable `--fps` (default `30`), `--size` (`1160x740` default for APNG, `1920x1080` for MP4/WebM), `--scale`, `--theme light|dark`, `--format {apng,mp4,webm,pptx,og}`, `--views` (for `pptx`), and `--view` (for `og`). See [Motion, animation & skins](../maps/motion-and-animation.md).

MP4 and WebM need `ffmpeg` on PATH. Without it (or when it cannot encode), `record` exits 1 and writes nothing. Pass `--fallback-bundle` to get something instead: an animated PNG and a ZIP of the frames, named as `--out` with its extension changed to `.png` and `.zip` (`tour.mp4` gives `tour.png` and `tour.zip`), and `record` exits 0. `--out` itself is never written with another format.

## Change over time & code sync

```bash
python3 umlimator.py diff before.json after.json --out diff.html --stills diff/   # what changed, marked and in words
python3 umlimator.py diff --base origin/main --out diff/              # every model changed since a ref, and a summary.md
python3 umlimator.py diff --base origin/main --out diff/ --no-stable  # each drawn fresh (by default each is drawn against the model before: untouched cards keep their places)
python3 umlimator.py diff before.json after.json --out diff.html --story   # and a story of each changed view in the page's Stories menu
python3 umlimator.py drift model.json traffic.json --out drift.html   # drawn vs. seen (a Jaeger or Tempo dependency list)
python3 umlimator.py timelapse model.json --out history.html          # the latest 30 versions in git history (--limit N), on a slider
python3 umlimator.py sync schema.sql --model model.json --out model.json   # pin-preserving sync (terraform, helm, kustomize, openapi, asyncapi, graphql, proto, sql)
```

`sync` supports `--source-type {auto,terraform,helm,kustomize,openapi,asyncapi,graphql,proto,sql}`, `--diagram`, `--prune {synced,all,false}`, and `--stable | --no-stable`. [GitHub Action and diff](./github-action.md) has the details for PR automation.

## Code evidence

```bash
python3 umlimator.py cite src/api/main.go:12-40 --anchor "func main"   # a citation to paste into a card's or a line's source
python3 umlimator.py evidence docs/architecture/map.json --strict       # every citation against the working tree; exit 1 on one that no longer holds
python3 umlimator.py evidence --models "docs/*.json" --markdown evidence.md   # every tracked map model git matches, and a section for a pull request
```

`evidence` names each citation that is missing, out of range or stale, and where the cited text went when it can find it. It reads nothing outside the repository root. [Code evidence](./code-evidence.md) has the citation's fields, each status and the JSON report.

## Traces

```bash
python3 umlimator.py trace model.json trace.json --view checkout --match match.json --out model.json   # an OTLP trace kept as a numbered view; match.json (your own) maps services to cards
python3 umlimator.py trace model.json trace.json --view checkout --match match.json --diagram uml.sequence --out traced.json  # ... as a UML sequence diagram, in a version-2 model
```

## Import, export & brand tokens

```bash
python3 umlimator.py import workspace.dsl --out model.json            # a diagram you have already, as a model
python3 umlimator.py import order.bpmn --out order.json               # BPMN XML, as a BPMN diagram (needs Node and bpmn-moddle, installed by you)
python3 umlimator.py export order.json --out order.bpmn               # a model's BPMN as BPMN XML, laid out (needs Node and bpmn-moddle)
python3 umlimator.py brand init https://example.com                   # extract design tokens into .umlimator/brand-profile.json (WCAG AA checked)
```

[Import and export](./import-export.md) lists every format.

## Icons

```bash
python3 umlimator.py pack list        # the cloud icon packs: each one's label, and whether it is fetched and accepted
python3 umlimator.py pack fetch gcp   # Google Cloud's icons: their terms first, then your yes
python3 umlimator.py pack ids gcp run # the icon ids of a fetched pack that hold "run": what a card writes in props.icon
python3 umlimator.py pin-icons        # records each new logo's sha256
```

See [Icons and icon packs](./icon-packs.md).

## An AI assistant

```bash
python3 umlimator.py mcp model.json   # an MCP server over stdio, for an AI assistant
python3 umlimator.py mcp model.json --transport http   # Streamable HTTP at http://127.0.0.1:7392/mcp
```

`--transport http` serves MCP over HTTP on a loopback `--host` (default `127.0.0.1`) and `--mcp-port` (default `7392`, `0` for any free port), and turns on the four enterprise tools (`diagnose`, `blast_radius`, `split_view`, `export_diagram`); on stdio, `--enterprise-tools` or `UMLIMATOR_MCP_ENTERPRISE=1` turns them on. See [MCP server](./mcp.md#transports-and-enterprise-tools).
