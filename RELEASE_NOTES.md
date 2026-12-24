# Release Notes

Version highlights for **umlimator (`@cyberskill/umlimator`)**. Versions follow `YYYY.M.INT`: year and month of the release, followed by a monotonic integer counter `INT` that only increases and never resets across months or years (`2026.12.1`, `2026.12.2`, `2027.1.3`).

---



## v2026.12.9 (2026-12-22, dist-tag `latest`) - Code Evidence, Fixes Said With Each Problem, and Tighter Layouts

A map can now cite the code it describes and be checked against it, `validate()` and `render` say what a slip most likely meant, and layouts are narrower. Pictures change in this release: a row is centred under the rows it connects to, the gap between two ranks follows the labels that cross it, the ends of lines that carry labels stand as far apart as the labels take (an ER view keeps the gap it had), a decision's exits leave by its points, a use case view puts a secondary actor past its subject, an org chart reads a reporting line from the report to its manager, so one written the other way is drawn with its root at the bottom, and a shape that is not a rectangle loses the pale mark inside it. A pin a model holds is honoured as before, except on the thirteen types listed below that place their own elements.

**Code evidence**

- **A card or a line cites its source.** `source` takes a path, `path:12-40`, or a citation object `{ "path", "lines", "anchor", "hash" }`. `umlimator.py cite src/api.js:12-40 --anchor "function handle"` prints one, and `umlimator.py evidence map.json` checks each against the working tree and names each that no longer holds: `missing`, `out-of-range`, `stale` (with the lines to cite now), `outside`, `invalid` or `unreadable`. `--strict` exits 1 on any of them. An anchor is at most 1000 characters, each run of white space counted as one, and may run over a line end. The MCP server has `check_evidence`, the details panel links each citation under `sourceLink` (`render --source-link`: a query in the address follows the cited path, a fragment is left out, and a path with a `..` part is shown and not linked; a `#` or `?` in a cited path is part of the file's name, so `docs/guide.md#setup` no longer opens `docs/guide.md`: write lines as `path:12-20`), and `describe()` and the PDF tables list them, in a typed view for the cards and lines its type draws, a card drawn with no name by its kind. See [Code evidence](https://umlimator.cyberskill.world/use/code-evidence.html).
- **The GitHub Action checks citations on every pull request.** The new `evidence` input is `report` by default: each tracked map model the `models` pathspecs match is checked, changed or not, a citation that no longer holds is an annotation and a line under Code evidence in the comment (ten annotations and the first 30 lines of a run (fewer when they are long), with a count of the rest), and the job passes. `strict` fails the job, and `false` turns the check off. When the check itself ends before it has written its section, the comment says so and links the run. A comment that could not be written is put down to a fork's read-only token only where the pull request comes from another repository (it was said of every pull request inside a repository that is itself a fork).
- **The check treats a model as untrusted.** Paths with `..`, absolute paths, `.git` in any case, a link out of the checkout and a model that is itself a link are refused unread. The root is found by folders, never by asking git, and is never the home folder. Every git the Python tools start refuses a bare repository that a checkout ships. Text a model holds cannot start a workflow command, a link or a mention in the log or the comment, and the work of one run is bounded.

**Validation**

- **A slip says what it most likely meant.** A line end or a `nodeIds` entry that names nothing says the id (`Did you mean "loan"?`), a misspelt type or field says the one it is near, and `render` counts a drawn model's errors and names `--strict`. The skill's `verify_model.py` prints each problem's fix.
- **New warnings.** `unknown-type` for a type that is a slip of one a diagram reads, and for a type near none in a view of a notation that is one diagram; `pins-ignored` for pins on a view whose type places its own elements; `operation-brackets` for an operation whose label holds its own brackets; `diagram-on-model` for a diagram type written on the model, where no release reads it, when a view names none (its fix names the view to move it to); and a citation whose lines end before they start, whose path holds a line break, whose anchor is empty or over 1000 characters, or that holds a field other than `path`, `lines`, `anchor` and `hash` (`"line": 12` cites the whole file).
- **`render` warns of an icon id the fetched pack lacks**, and `pack ids` lists the ids a pack has.

**Layout**

- **A row is centred** under the rows it connects to, in views of up to 40 cards. A view whose rows hold cards of more than one height is laid out with each card at its row's top too where `check()` has something to say of it (a view that draws more than 8 crossings is not laid out a second time for this alone: where it is laid out with the gap it had between the ends, below, that picture is tried at its rows' tops too), and of the two pictures the one that draws more of the labels is kept, with no more lines on one line; then the one `check()` says less of.
- **The gap between two ranks follows the labels that cross it**, so a view with short labels is narrower, and the ends of lines that carry labels stand as far apart as the labels take. A label that finds no room in the narrower gap widens it: to its labels in full where one would still not be drawn or would lie on another line, and to the gap of the release before where one is not drawn even so. Of two such pictures that weigh the same the one that draws more of the labels is kept, only where it leaves no more for `check()` to say, and a wider gap made only for a label that lies on a line is kept where the view crosses no more and grows by at most 30%. A state machine is laid out a second time the plain way where `check()` has something to say of it, and keeps its first picture where the plain one draws fewer of its labels; neither picture's try without the port swap is taken where it draws fewer. An object, a state machine or an entity-relationship view in which a line's end was moved to another side is laid out without that too, and of two pictures that weigh the same the smaller is kept (it was the second, whatever its size). A small view's second layout, with lines round a card going over and under by turns, is taken with as many crossings too where it has fewer other faults and draws a label the first one lost. An ER view keeps the gap it had between the ends. Where moving the ends apart would draw a crossing, two lines on one line, two lines closer than 4 px side by side, a label with no room or a label on a line, the view keeps the gap it had, and two level lines whose labels fit between them stay straight. It keeps that gap too where it draws more of the labels than the ends moved apart do, no more lines on one line, and is no larger. A view of more than 32 lines that draws more than 8 crossings (lines through a card counted with them) is not laid out a second time for either, and keeps the ends moved apart.
- **A line's label keeps off its arrowhead and is whole where there is room**; the type pages say when one is cut.
- **A decision's exits leave by its points** in a flowchart and an interaction overview, where no other line of the decision shares the side, and a border port's line meets its part on the facing side. A view that draws a crossing, two lines on one line, a line through a card or a label on a line with its exits held so is laid out with them left to the router too, and that picture is kept where it is the better one: by its lines on one line first, then its crossings, then everything `check()` says of it.
- **A use case view puts a secondary actor past its subject**, and a specialized actor beside its general. An association read from XMI takes its direction from the order of its two ends, so a file that lists each use case's end first imports every actor as a secondary actor: `"zones": false` on the view, or `"zone": "first"` on an actor, keeps the actors together. An association keeps the direction it is drawn in, in every use case view: `edits.connect` no longer turns one drawn from a use case to an actor round in a view without `arrange: "flow"`.
- **A drop on the canvas** lands in the column and the row whose cards it is level with.

**Types and packs**

- **An org chart reads a reporting line from the report to its manager.** `org.ReportsTo`, `org.DottedLine`, `org.EscalatesTo` and a line with no type run from the report to the one reported to, as the type's name says and as the type page's own model was written. The last version ranked a line's source first and counted managers by its target, so a chart written from the manager to the report was drawn with its root at the top and `validate()` said nothing of it. That chart is now drawn with its root at the bottom, and `org-multi-manager` names each manager of two or more people. Swap `from` and `to` of those lines.
- **Thirteen types that place their own elements read no pins**: `strat.radar`, `strat.polar`, `strat.venn`, `strat.causal-loop`, `strat.loop-venn-pyramid`, `strat.pyramid`, `strat.funnel`, `chart.chord`, `sci.axonometric`, `sci.math-plot`, `cs.ast`, `math.markov` and `tech.packet`. A drag on one, or Alt and an arrow key, is put back (through the pack's own editor too) and a pin a model holds is not read: the pin drew the element somewhere else than where it was dropped. On any pack type, Alt and an arrow key with a line picked, and the up and down buttons of a member's row in the panel, store no pin under the line's or the member's id; the member moves in its list. `chart.sankey` keeps its pins. A `mindmap` and a `sysml2.grid` view read no pins before this release either, and `validate()` now says so for them too.
- **A pack's filled marks are painted in the page**, where the page style hid 66 of them.
- **Shapes that are not rectangles are drawn by their outline alone.** A flowchart terminator, data, manual input, delay, connector and decision, a UML initial node, decision, fork bar, use case, junction, history state and port, a BPMN event, gateway, data object, annotation and group, and a DFD process no longer carry a pale rule, a second ring or a caret inside (a BPMN start event with a second ring read as an intermediate event), and a Chen ER attribute and relationship, a genogram person and an SBGN process no longer carry a small filled mark. A flowchart decision's text is semibold, a C4 deployment node, a use case subject and a composite state lose the tick under their top border, and a SysML proxy port is a plain square. A profile member's tag values go on rows of their own where one row was cut, and a requirement's crosshair is 12 px (was 14). A map's hexagon card and a provided interface's ball lose their mark too. A SysML v2 start node and initial state, and a statechart's initial state, are one filled disc, and a data flow external entity has a rule under its top border where it had a corner mark. A unit grid's legend cards are 8 px wider, so a name keeps clear of the colour bar the page now paints.
- **UML.** An operation's row and its text form are one text, with no second pair of brackets after a label that ends with its own list. A long transition label takes rows of its own (a line break the author wrote ends a row, an empty line is no row, and a word wider than a row is broken between its characters; rows that find no room between the lines beside theirs give way to the rows the author wrote, one row where there is none, cut, as before; F2 on one sets the part that was edited and no other, a line break typed into a part or taken out of one included, and stores no break the rows made: the typed text is read against the drawn rows by the text they share, so a word changed in one row and Enter pressed in another store the one break typed, and on a label drawn on one row for want of room each break typed is stored: a type's `edits.rename` is handed the drawn picture as a fifth argument, `at.geo`), sequence guards and "ref" names keep off bars and stems, timing labels read clean, a port's name sits by its own port, and a component's icon is clear of its ports.
- **XMI and use cases.** `readXmi` reads a subject and the use cases in it (a class that holds use cases is their subject; a class or component model in which a class holds one stays such a model, read without it, and the report says so), extension points, and an include and an extend with its extension points and condition. `writeXmi` writes an include and an extend inside their use case, where it wrote an association. A subject's use cases and every line to one are read back, through a subject inside a subject too; before, they were left out with nothing in the report. What another classifier holds is still not read (a class in a class, the actor of a subject that holds no use case), and the report now says so, by the holder's name. Elements inside one another are read and written however deep the nest goes, in a text of up to the 4,194,304 characters `readXmi` reads, where a few thousand levels ended either with an error; `writeXmi` sets each level two spaces further in for a hundred levels and no further.
- **SysML.** Equations are drawn whole, a decision's question is drawn whole on up to two rows (the second row is cut where the question is longer still), and an item flow's triangle on a straight connector is drawn beside its label.
- **BPMN.** Lane and pool borders stay whole where flows cross them and stop at a node that stands on one, and the name of an event, a gateway or a data object stands inside its own pool wherever one of its places is clear there, the places tried 4 px apart and then, within 40 px of the shape, 1 px apart, clear of a shape that has no name as of any other.
- **Cloud.** A card with no icon pack shows a glyph of the service's kind, a group's title is whole in its box and on its closed card, and the legend shows the glyphs drawn.
- **Others.** ER crow's feet 16 px apart no longer overlap, a genogram person's affected quarters are seen, an org chart's assistant card holds the name beside its tag, and a mind map topic's rows read with a space between them. A pack's field that holds a list (a bullet chart's bands, a bump chart's ranks, a B-tree node's keys, a permission's actions, a part definition's attributes) is a list in the properties panel, shown joined by commas and written back as one: `validate()` said "is not text" of the type pages' own models, and the panel wrote one text the pack did not read. A bump chart's rank typed there is read as its number.

**Canvas and page**

- **`@cyberskill/umlimator/canvas` and `/page` draw again.** In 2026.12.8 `render()` from the split chunks ended in `ReferenceError: lodGeo is not defined` on the first view; `@cyberskill/umlimator` and `/all` were not affected.
- **Enter, Escape and the arrows are left to an input method while it composes** (Vietnamese, Chinese, Japanese, Korean), in the rename field, the finder, the recorder and the fields of the properties panel: the Enter that picked a candidate committed the name half typed.
- **The page's own controls are easier to read.** The key hints, the depth label, the lane numbers and the headings of the legend, the menus and the finder are 11 px (they were 9.5 to 10.5 px), the legend's fold button is a 24 px target, a flow button that is on has more contrast, the current breadcrumb and outline item take the accent's hue, and a screen reader hears a paused page's button as "Play", not "Play, pressed".
- **A skip button** is the first Tab stop where the zoom controls are shown: "Skip to the zoom controls".
- **The open tooltip names Enter**, and a line label's pill border reaches 3:1 contrast.
- **A view drawn again from its memo is the view drawn first**, for every type.

**Tools**

- **The skills' launcher runs no `umlimator.py` because of where it lies**: not one in the project it was copied into, not through a link or a relative `PATH` entry. A skill run out of a umlimator checkout no longer runs that checkout either (the last version found it in the folders above the script): set `UMLIMATOR_HOME` to it, `UMLIMATOR_HOME=.` at its root. Without it the launcher says so and stops, and `verify_model.py` says on stderr that `validate()` did not run and reports its own checks alone, so it can pass a model the last version failed.
- **The CLI, the MCP server and `verify_model.py` start no program because of where it lies.** Node.js, git, a browser and ffmpeg are looked for in the absolute entries of `PATH` only, and each is started with a `PATH` of those entries, so a file of the repository being mapped that is named `node` or `git` is never started through an entry of `.` or an empty one, by these tools or by a program they start.
- **No command of the CLI starts a workflow command in a job's log.** A file name or a model's text that reaches stderr with a line end in it had its next line read as `::warning ...` by the runner, in `diff --base` as the Action runs it and in every other command. A line's leading `::` is now written `: :` and each `##[` as `# #[` on stderr, and a report on stdout (`sync`'s, `record`'s and `cite`'s too) writes one `#` of a `##[` as JSON's `\u0023`, so what reads it back gets the model's text; a diagnosis in Markdown on stdout is written as stderr is, but for the three marks of direction a right-to-left label needs; the evidence check's own annotations are as they were.
- **`evidence` writes no report over a model it read**: `--out` or `--markdown` that names one ends the run and the model is as it was, and so do the two when their names differ in the case or the Unicode form of their letters only (where a file system takes such names for one, the second written was the only one left). A message names a path over 60 characters by its first 57, so the reason after it is said. `render` says the model's problems before it ends for cards drawn on top of each other or a layout check that did not complete. A cited path over 4096 characters or 256 parts is `invalid`, and so is one that leads through a link to a place that deep; a symbolic link on a cited path is followed once in a run (40 inside one another, and 10000 parts of their targets in all), the lines suggested for a moved anchor hold the whole anchor, and a run writes a line for each of its first 1000 failures and ten annotations of a kind at most, one of them the count when there are more failures than fit.
- **`verify_model.py`** works from its own folder in any agent, ends in no traceback on a model that holds the wrong kind of value, a lone surrogate or a nest deeper than Python writes (a finding names a list or an object where it quoted one, and `--json` reports such a `schemaVersion` as null), and reads UTF-16 and UTF-32 as the CLI does. It reads what Node answers as UTF-8 in any locale. Where `validate()` ran it says each place once, in `validate()`'s words, and an error of the script's own stays where `validate()` has none there: a `schemaVersion` that is no version, such as `"2"` in quotes, fails the check with the library found as it does without it. A `schemaVersion` written `2.0` is read as the 2 it is.
- **A usage error of the CLI is plain text on Python 3.14 and later.** argparse colours it there in a terminal, and the CLI's stderr showed each colour code as the text `\x1b[...`.

**Docs**

- The docs site is in the CyberSkill Design System (`@cyberskill/design`), with keyboard focus shown on every control, 44 px targets on a phone and its icons kept in forced colours.
- Each star type's page has a small complete model, and the type pages say what a first model had to guess.

## v2026.12.8 (2026-12-19, dist-tag `latest`)

- Merge pull request #31 from cyberskill-official/chore/audit-fix-loop
- fix: CI fixes and open follow-ups (schema on Windows, size, embed, a8, ops)
- fix: audit round 11 - BigQuery identifier rules and lone surrogates
- fix: audit round 10 - BigQuery table bytes and key column ownership
- fix: audit round 9 - identifier length limits and per-parent key columns
- fix: audit round 8 - foreign keys always target a typed key
- fix: audit round 7 - SQL key targets, BigQuery precision, per-repo edges
- fix: audit round 6 - line separators, BigQuery types and generic 403s
- fix: audit round 5 - edge ownership, generic denials and SQL grammar gaps
- fix: audit round 4 - URN ownership, id integrity and type grammar
- fix: audit round 3 - allowlists, unique ids and hub scope checks
- fix: audit round 2 - harden round 1 fixes and close follow-ups
- fix: audit round 1 - security, correctness and docs fixes

---
## v2026.12.7 (2026-12-16, dist-tag `latest`) - A Faster Render, Step Numbers When Zoomed Out and Typed Views That Open Once

Small follow-ups to 2026.12.6. A model lays out exactly as before: the same cells, the same pictures.

- **`umlimator.py render` is faster on a view its layout search changes.** The search ends by laying out the view's first way in full to check the way it found is better; that layout now runs in a worker while the search runs, so it costs no time of its own. On the cross-tool benchmark, the 26-card home graph takes 2.5 s where it took 3.2 s, and the 60-card graph with compact cards 2.6 s where it took 2.9 s; a view the search leaves as it was takes about as long as before. The baked layout is the same, byte for byte, on every benchmark model.
- **A card's step number stays when a map is zoomed out.** Below 69% zoom, a numbered card (a process view, `mainSteps`) shows its step number ahead of its name, in the larger far type, where it was hidden with the card's other details.
- **A typed view's entrance plays when the view opens, as a map view's does.** It played on every redraw, so an edit or a late font made the whole picture fade in again; it now plays when the view is first shown or moved to, and `"motion": { "intro": false }` turns it off too. A recording still plays it.
- **Docs.** [Views and layers](https://umlimator.cyberskill.world/maps/views-and-layers.html) shows a view before and after `density: "compact"` and `aspect: "screen"`.

---

## v2026.12.6 (2026-12-16, dist-tag `latest`) - Readable at First Sight: Names When Zoomed Out, an Opening Motion, Compact Cards and Screen-Shaped Views

Four additions for the first look at a map. A model that sets none of the new fields lays out exactly as before: `layout()`, stills, checks, recordings and exports are unchanged.

- **Card names stay readable when a map is zoomed out.** A map fitted to the window is often shown at 40 to 60% zoom, where a 13 px name is 5 to 8 px on screen. Below 69% zoom each card now shows its name alone, about 10.5 px on screen and as large as the card's body holds; its mark, sub-line, chips and step number come back when you zoom in past 76%. Cards and lines do not move.
- **A view opens with motion.** On the first render and when you navigate to a view, boxes fade in, cards appear in reading order (or the view's `tour` order), lines draw in and their labels follow, in under a second. It does not play under reduced motion, in stills, checks or recordings, or in typed views; `"motion": { "intro": false }` in the model turns it off.
- **`density: "compact"`** on a map view, or on the model for all its map views: narrower cards with a 16 px name where it was 13 px. On the benchmark's 16-card graph the mean card is 118 px wide where it was 170 px and the picture is about a sixth narrower, so its names are about 15 px when fitted to a 1920x1080 window where they were about 10 px. A name too long for two lines at 16 px keeps 13 px and is drawn whole; a sub-line that would be cut is left out.
- **`aspect: "screen"`** on a map view: a view much flatter than a screen also tries its columns wrapped onto two or three bands, and keeps a wrapped way only where it reads better: no overlap, no line through a card, every label drawn, at most a quarter more crossings than flat. A box is never split between bands. It is tried on views of under 30 cards; a pinned view, a hub view and a typed view are left alone.
- **The benchmark has a second umlimator column, `umlimator-screen`:** the same code with both options on its view, a variant in a column of its own as the other tools' variants are. It passes all 13 scored tasks with a mean of 96.6, where the default column has 95.7 (13 of 13) and the best mean in the table is 96.6 with 11 of 13 passed (unrounded, 96.56 to 96.64). On the graphs of up to 60 nodes its names are 6 to 16 px once fitted to 1920x1080, where the default's are 4 to 13 px. The `umlimator` column stays the tool at its defaults. The [Benchmarks](https://umlimator.cyberskill.world/benchmarks.html) page has the tables.
- **`validate()` warns** about a `density` other than `"compact"`, an `aspect` other than `"screen"` and a `motion.intro` that is not true or false (`invalid-value`); the JSON schema and the TypeScript types have the three fields.

---

## v2026.12.5 (2026-12-15, dist-tag `latest`) - No Line Through a Card in Big Views

One layout fix, found by rerunning the cross-tool benchmark after 2026.12.4.

- **A big view no longer leaves a line through a card.** A view of more than 260 lines skipped the router's last resort for every line, so a line whose first searches found no route kept the plain elbow, which can run through cards. That was 1 of the 1,700 lines of the benchmark's 1,000-card graph (through six cards), and at least one line in 15 of 102 generated maps of 60 to 600 cards. Such a line is now routed again round the cards, first near its ends and then over the whole view. All 102 maps draw with no line through a card, in the same layout time (within 1%), and no view of 260 lines or fewer changes.
- **The benchmark's 400, 600 and 1,000-card graphs all pass** its hard criteria now (no overlap, no line through a box, no label clash, every element drawn); 1,000 cards failed on that one line. The [Benchmarks](https://umlimator.cyberskill.world/benchmarks.html) page has the rerun.

---

## v2026.12.4 (2026-12-15, dist-tag `latest`) - Big Views, Faster CLI, Problem Codes & a Cross-Tool Benchmark

The fixes from the 15 Dec 2026 audit and cross-tool benchmark. On that benchmark's 13 scored tasks the release before drew 12 in full; this one draws all 13, and `render` takes 0.6 to 3.3 s where it took 1.8 to 6.0 s (same machine, same way of starting Python). The method and the numbers are on the docs site's Benchmarks page.

### Behaviour changes to know before upgrading

- **`apply()` refuses a new line to a missing end.** An `add` whose `from` or `to` names no element or box at the end of the transaction throws with `code: 'edge-unknown-end'` (it was accepted, and `validate()` then reported it).
- **Parallel lines are drawn one each.** Two lines from A to B were one line labelled "first +1"; each is now its own line with its own label. A->B with B->A is still one two-headed line.
- **A line from a card to itself is drawn** as a small loop on the card's top right corner, with its label. `validate()` no longer warns about it (it still warns about a box's line to itself).
- **`lodThreshold` defaults to 1200** (it was 400). Below it a view is all SVG.
- **`check`, and `render` without `--no-check`, exit 1 when the page draws cards on top of each other** (`drawnOverlap`).
- **`export --format mermaid` of a view no Mermaid writer takes exits 1** and leaves the file as it was (it wrote a file of comments and exited 0).

### What is in it

- **Big views draw correctly.** With the default renderer a view of 400 or more cards drew as a pile, a view of about 500 drew blank, and from 1,000 WebGL failed. Every card is now drawn where `layout()` puts it; from 1,200 cards a map is laid out with layered-lod and drawn by the Canvas level-of-detail renderer (a 5,000-card view in about half a second). `renderer: 'webgl'` draws again.
- **Faster `render`.** Map layouts are baked in Node instead of a headless Chrome start, git is asked once per folder instead of five times, the layout check takes no screenshots nothing reads, and `render` and `check` read the page once instead of once per finding (a checked render of 300 cards: 7.7 s to 3.0 s). Pages are byte-identical to before apart from the time stamp.
- **Reproducible pages.** `render --no-stamp` leaves the time out of the page, and `SOURCE_DATE_EPOCH` sets it, so one model gives one set of bytes.
- **`validate()` problems have a stable `code`, the `ids` involved and a one-sentence `fix`**; the table of codes is in the API docs. New warnings: a misspelt field (with the nearest name), a typed `diagram` in a model without schema version 2 or 3, a map view's own card left out of its `nodeIds`. `validate(model, { strict: true })` turns the strict codes into errors and reports every unknown field.
- **The CLI says what `validate()` finds.** `render`, `check`, `stills` and `pdf` print each problem on stderr and list them in their JSON; `--strict` exits 1 on any.
- **Stable diff pages.** `umlimator.py diff` draws the page after against the cells `render` baked for the model before, so cards an edit left alone stay where they were.
- **Mermaid flowcharts round-trip as maps.** Import keeps each node's shape and the TD direction, and `writeMermaidFlowchart()` writes map views (shapes, nested subgraphs, dotted and thick links, the view's own labels), so import, export and import again gives the same model.
- **Accessibility.** Space selects a focused card or line, every element of a typed diagram is a Tab stop, a focused card has a 3 px ring, and the current breadcrumb is readable in the dark skins (it was 1.05:1). `<umlimator-map>` draws typed views of schema version 3 too.
- **Types and sizes per entry.** Each package entry has its own type declarations that match its runtime exports, a minified `umlimator-all.min.js` is built (about 27% smaller gzipped), and CI fails when an entry grows more than 5%.
- **Docs and site.** The README and site state the size of each entry and drop the wrapper-package and "under 80 KB" claims; the first-diagram samples run as written and are tested; new pages cover browser support, known limits, accessibility, the roadmap and the benchmark; each page has its own canonical URL, and the site has a sitemap, `robots.txt` and `llms.txt`; the home page shows a readable live diagram on its first screen and loads about 400 KB of JavaScript instead of 1.75 MB; the playground keeps a draft, shares short links and links to the docs.
- **Tests and CI.** Timed tests read the thread's CPU time and a failed one runs again; CI adds an OS and Node matrix, axe-core checks and a coverage summary; one render check covers every diagram type.
- **A cross-tool benchmark in `bench/competitive/`** (not in the npm package): pinned versions of each tool, fixed datasets, geometry read from what headless Chrome draws, one scorer, and a manual workflow that reruns it.

---

## v2026.12.3 (2026-12-10, dist-tag `latest`) - Universal Animated Docs, Web Component Embedding & Release Hardening

Documentation, npm package metadata, and release-pipeline alignment following `v2026.12.2` so `@cyberskill/umlimator` on npmjs.com ships the updated README, homepage, and docs site parity.

### What is in it

- **Universal animated docs & VitePress overhaul.** Updated `README.md` with 4 loopable APNG motion showcases (`ai.agent-graph`, `devops.blast-radius`, `sci.exploded`, `chart.sankey`), rebuilt the VitePress homepage with an interactive hero stage, 12-domain bento, motion archetype showcase, filterable 187-type catalog (`Diagrams`), and published live docs on `https://umlimator.cyberskill.world/`.
- **Web Component embedding in place of wrapper packages.** Removed unpublished `packages/{react,vue,svelte}` in favor of the built-in `<umlimator-map>` Web Component (`@cyberskill/umlimator/element`) alongside SSR-safe React, Vue 3, and Svelte 5 `render()` recipes in `docs/use/embedding.md`.
- **Synced metadata & 187-type docs.** Updated `package.json` description, keywords, and `homepage` (`https://umlimator.cyberskill.world/`), aligned remaining 85/88-type and pack counts in `docs/api/`, `docs/maps/`, `docs/use/`, `docs/compliance/`, and `docs/releasing.md` to 187 diagram types and all 25 modular subpaths.
- **Release & linkcheck hardening.** Added online npm `dist-tag` propagation polling and graceful org `lock-tags` handling in `.github/workflows/publish.yml`, plus Cloudflare `/cdn-cgi/` runtime-path filtering in `tools/linkcheck.mjs`.

---

## v2026.12.2 (2026-12-10, dist-tag `latest`) - 187 Diagram Types, 3-Tier Notation, Semantic Motion & Plugin Distribution

Expansion to **187 explicit diagram types** (**188 registered entries** including backward-compatible `strat.loop-venn-pyramid`) across **12 unified domains**, authentic domain geometry, semantic animation with deterministic 30fps video recording, and full Claude Plugin distribution automation.

### What is in it

- **99 net-new diagram types & 9 new modular packs.** Added `./ai`, `./fin`, `./cloudext`, `./devops`, `./proc`, `./charts2`, `./ux`, `./cs`, and `./hw` alongside existing packs (bringing total coverage to 187 explicit types / 181 type pages / 182 conformance notes across 12 unified domains), updated JSON Schema Draft 2020-12 (`lib/umlimator.schema.json`), TypeScript definitions (`lib/umlimator.d.ts`), and `umlimator.py` CLI routing.
- **3-tier authentic notation.** Added 18 shared geometric primitives and 60 inline `currentColor` pack glyphs in `src/typed/draw.js` plus shared notation helpers (`gatePath`, `pidSymbol`, `arcSlice`, `sparkPath`, `railroadTurn`), replacing plain-box fallbacks with authentic domain notation across all packs while preserving WCAG 2.2 AA contrast and all six editorial skins.
- **Semantic Motion Engine & 30fps video recording.** Implemented the 8-archetype `motion` SPI (`enter`, `ambient`, `interact`, `simulate`, `scrub`, `story`) with generic `trace`, `fault`, and `compare` runtime controls, `.um-still` and `prefers-reduced-motion: reduce` safety, and deterministic `at ∈ [0, 1]` virtual-clock stepping in `umlimator.py record --smooth --fps 30` (MP4, WebM, APNG).
- **Audit-100 hardening & CI scaling.** Hardened bounds, multi-port routing, `getBBox()` text clearances, and hostile-input stability with `tests/audit-100.test.mjs`, hardened `tools/linkcheck.mjs` with bounded transient retry (`429`/`502`/`503`/`504`), switched VitePress & gallery paths to root `/` for custom domain `umlimator.cyberskill.world`, and split `CI/node` into 4 shards.
- **Claude Plugin & release automation.** Added Anthropic Directory assets (`plugins/umlimator/.claude-plugin/icon.png`, `plugins/umlimator/README.md`), pinned `map-repo` CLI to `2026.12.2` (`95b2006`), automated `.plugin`/`.zip` GitHub Release uploads and `cyberskill-official/plugins` hub dispatch in `publish.yml`, and auto-promoted npm `latest` dist-tags.

---

## v2026.12.1 (2026-12-08, dist-tag `latest`) - CyberSkill initial release

First general-availability release under `cyberskill-official/umlimator` (`@cyberskill/umlimator` and the `@cyberskill/umlimator-*` workspace packages), adopting CyberSkill monotonic `YYYY.M.INT` versioning and OIDC Trusted Publishing.

### What is in it

- **Single zero-dependency ES module core & modular subpaths.** `@cyberskill/umlimator` exposes `.`, `./all`, `./core`, `./layout`, `./map`, `./analysis`, `./canvas`, `./page`, `./io`, `./sync`, `./element`, `./markdown-it`, `./remark`, `./theme.css`, `./schema.json`, plus 16 diagram-domain packs (`./uml`, `./sysml`, `./c4`, `./bpmn`, `./cloud`, `./data`, `./editorial`, `./ea`, `./sec`, `./charts`, `./ops`, `./strategy`, `./org`, `./tech`, `./sci`, `./sysml2`).
- **85 diagram types across 16 families.** Orthogonal obstacle-avoiding routing, deterministic coordinates, layered auto-layout, interactive SVG+DOM canvas, drill-down views, stories, and JSON Schema Draft 2020-12 validation (`lib/umlimator.schema.json`).
- **Framework wrappers & enterprise tooling (`2026.12.1`).** `@cyberskill/umlimator-react`, `@cyberskill/umlimator-vue`, `@cyberskill/umlimator-svelte`, `@cyberskill/umlimator-backstage`, `@cyberskill/umlimator-collab`, `@cyberskill/umlimator-hub`, `@cyberskill/umlimator-integrations`, `@cyberskill/umlimator-policy`, plus VS Code and JetBrains IDE plugins.
- **CLI, MCP server, Diff Action & Claude Code plugin.** `umlimator.py` (`render`, `check`, `stills`, `pdf`, `record`, `diff`, `drift`, `timelapse`, `import`, `export`, `pack`, `mcp`), reusable GitHub Diff Action (`cyberskill-official/umlimator@v2026`), and `/plugin marketplace add cyberskill-official/umlimator`.
- **Release & supply-chain hardening.** OIDC Trusted Publishing (`publish.yml`) gated on the full `ci.yml` suite and `npm-release` environment reviewer approval, tarball leak verification, isolated tarball smoke test, CycloneDX 1.5 / SPDX 2.3 SBOM generation, SLSA Level 3 provenance attestation (`supply-chain.yml`), and automatic floating major tag `v2026`.
