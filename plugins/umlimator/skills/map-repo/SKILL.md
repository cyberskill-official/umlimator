---
name: map-repo
description: Maps a codebase as a layered, clickable architecture map with umlimator. Reads the repository (workspaces, packages, services, entry points, imports, docker-compose, Kubernetes, Terraform, CI), writes a C4-style model (context, containers, components) whose cards and lines cite the files and lines they come from, renders it to one self-contained HTML page plus SVG and PNG stills, fixes what the layout check reports, and checks every citation against the code. Use when the user asks to map, diagram, draw or visualise a repository's or system's architecture, wants a C4 diagram of a codebase, or asks how the parts of a repo fit together.
---

# Map a repository

Write, in `docs/architecture/` unless the repository or the user says otherwise:
- `map.json`: the model, the source to commit, each card and line citing the code it comes from;
- `map.html`: one self-contained page that opens from disk: pan, zoom, click a card for its details, double-click a stacked card to go in;
- `stills/<view>.svg` and `.png`: each view as a picture for READMEs and docs.

The CLI is `python3 <this skill's folder>/scripts/cli.py`, the `scripts/cli.py` next to this file (in Claude Code, `python3 "${CLAUDE_PLUGIN_ROOT}/skills/map-repo/scripts/cli.py"`; in another agent, the folder it installed this skill in); below it is `cli`. It runs your local `umlimator` installation, found in three places and no other: `UMLIMATOR_HOME` (a umlimator checkout's folder), `UMLIMATOR_CLI_CACHE`, or `umlimator` on `PATH`. A cache or a `PATH` hit inside the working directory is passed over, and a relative `PATH` entry is never searched. It never runs a `umlimator.py` because of where it lies: not one in the repository being mapped, not one beside or above this skill, not the checkout this skill may be a file of. With none of the three it says so and stops: set `UMLIMATOR_HOME`, for example `export UMLIMATOR_HOME=~/umlimator` (`UMLIMATOR_HOME=.` at a checkout's root; installation docs at https://umlimator.cyberskill.world/). It needs Python 3.9+ and Google Chrome or Chromium.

## 1. Read the codebase

Find what runs and what talks to what. Read; don't guess. Note the file and the lines each fact comes from: they become the model's citations.
- **Deployable units**: workspaces (package.json `workspaces`, pnpm-workspace.yaml, go.work, Cargo workspaces, pyproject), apps/ and services/ folders, Dockerfiles, docker-compose services, Kubernetes Deployments, Terraform resources, serverless and Procfile entries.
- **Entry points**: servers and their routes, CLIs, workers and the queues they consume, scheduled jobs.
- **Who calls whom**: HTTP clients and base URLs, gRPC stubs, queue topics produced and consumed, database URLs and ORMs, environment variables that name another service, imports between packages.
- **Outside**: people (users, operators), third-party APIs, managed services (payments, email, auth, storage).
- **CI/CD**: what each workflow builds and where it deploys.

Skip tests, fixtures, generated code and vendored copies unless they are the point.

## 2. Write the model

One view per level, C4-style:
1. **Context** (the root view): the people, the system as one card, and the outside systems. The system card opens the containers view (`opensView`).
2. **Containers**: each deployable unit (app, service, worker, database, queue, bucket) with the people and outside systems it touches. Boxes (`containers`) are optional: group by team or domain, so that lines run through a box, not back and forth between boxes. Tier boxes (apps / services / data) send a flow like service -> queue -> worker back across them. A line may end on a box.
3. **Components**: for the two to five containers that matter most, a view of their main modules and the neighbours they talk to; the container's card opens it. For the rest, give the card `opensView` and `opensCount` (its number of modules) without the view: the card still looks stacked, and a later run or a host app adds the view.

Draw only what you found, and cite it: give each card and each line a `source`, the file and lines that make it, with an anchor (text those lines hold, such as a function's name, a route or a config key) and the hash `cli cite` prints. Keep `how` for the explanation in words ("Postgres through DATABASE_URL"). Keep a view to about 15 cards: split a busy one by concern (what runs, and how it is built and checked), and let a card open the part you split off.

```jsonc
{ "title": "<repo>: architecture", "root": "context",
  "nodes": [ { "id": "api", "label": "API", "kind": "backend", "sublabel": "Go, REST", "icon": "server", "opensView": "api",
               "what": "...", "when": "...", "how": "...", "badges": [{ "text": "beta", "tone": "amber" }],
               "source": [{ "path": "services/api/main.go", "lines": "12-40", "anchor": "func main", "hash": "sha256:..." }] } ],
  "edges": [ { "id": "e1", "from": "web", "to": "api", "label": "calls", "sublabel": "REST", "kind": "calls", "weight": 2,
               "source": { "path": "apps/web/src/api.ts", "lines": 8, "anchor": "API_URL" } } ],
  "views": [ { "id": "context", "parent": null, "title": "...", "caption": "...", "nodeIds": ["..."] },
             { "id": "system", "parent": "context", "title": "...", "nodeIds": ["..."],
               "containers": [{ "id": "data", "label": "Data", "nodeIds": ["db", "queue"] }] } ] }
```
- Card `kind`: frontend, backend, ai, database, queue, security, cloud, external, file.
- Line `kind`, drawn as its colour: calls (the default), feeds (hands data on), triggers (fires or suggests), state (reads or writes a store), guard (a check steps in). `weight` 1 to 3: how much the line stands for.
- `icon`: a name from `icons/manifest.json` of the umlimator installation `cli` runs. Line icons ship (users, user, window, server, database, queue, network, key, lock, gauge, chart, webhook, layers, folder, package, terminal, settings, ...); brand logos (react, postgresql, docker, kubernetes, github, ...) download on first use.
- Cloud vendors' service icons (Google Cloud, Azure, AWS) are not logos: they come in packs the user fetches with `umlimator.py pack fetch gcp|azure|aws` after reading the vendor's terms. Never fetch one on your own: show the user the terms the command prints, and pass `--accept-terms <pack>@<label>` only on their yes.
- Text: a card's label up to 22 characters, its sublabel up to 26; a line's label a verb or protocol up to 18. Longer text goes in `what`, `when` and `how`, which the page shows on click.
- `source`: a citation `{ "path", "lines", "anchor", "hash" }`, or a list of them. Paths start at the repository root, use `/` and never `..`; `lines` is a line (`27`) or a range (`"12-40"`). Get each from `cli cite services/api/main.go:12-40 --anchor "func main"`, which prints the object to paste, hash included, and refuses lines past the end of the file or an anchor they lack. Cite the few lines that prove the fact (the route, the client call, the queue name), not a whole file; a path alone (`"services/api/"`) is fine for a card that is a folder.
- Lines run left to right in reading order: draw a request from caller to callee, data from producer to consumer. Mark the back line of a real cycle `"loop": true`.

Every field: `engine/references/schema.md` (Map model) and `lib/umlimator.d.ts` in your local `umlimator` checkout. Where each feature is used: https://github.com/cyberskill-official/umlimator/blob/main/examples/README.md.

## 3. Render and check

```bash
cli render docs/architecture/map.json --out docs/architecture/map.html   # writes the page, then its layout check
cli check docs/architecture/map.html                                    # the check alone, after a fix
```

The output lists `problems` (aim for none) and `errors` (the check itself failed: report them). Fix, render again, and stop after about five rounds; report what is left.

| The check says | Fix |
|---|---|
| map model problems: an unknown node, an edge with an unknown end | Fix the ids. |
| `edges A and B cross`, `takes a detour`, `runs round its own end` | Send one line out of another side (`fromSide`/`toSide`: top, bottom, left, right). If a view keeps failing, pin it: `"layout": { "<id>": [col, row], ... }`. |
| `runs right-to-left` | Draw the line in the flow's direction, or mark a real back line `"loop": true`. |
| `label ... lies on edge`, `leaves its line`, `sits on the border of family`, `has no room on edge` | Shorten the label, or drop it and say it in `what`. |
| `text ... overflows node` | Shorten the label, the sublabel or the chips. |
| `passes within 12px of node` | Give the view room (`gap`, `rgap`), or pin it. |

A pinned view keeps its positions whatever the code does next: pin only the views the automatic layout gets wrong.

## 4. Check the citations

```bash
cli evidence docs/architecture/map.json --strict   # every citation against the working tree
```

`cite` and `evidence` both read paths from the repository's top folder: the nearest folder that holds `.git`, at or above the working folder for `cite` and at or above the model for `evidence`. In a codebase with no `.git` (unpacked from an archive, or kept in another version control system) the two would start at different folders: run both from the codebase's top folder and give both `--root .`.

It names each citation that no longer holds: `missing` (no such file), `out-of-range`, `stale` (the anchor is gone or the hashed lines changed; it says where they are now), `outside` (a path that leaves the repository), `unreadable` (a file that cannot be read) or `invalid` (a path it does not take, a folder cited with lines, or fields that cannot be read; the message says why). Fix each: cite the lines it suggests and run `cli cite` again for the new hash, or drop the card or line the code no longer has. Stop when it exits 0.

## 5. Hand back

```bash
cli stills docs/architecture/map.html --out docs/architecture/stills
```

Tell the user:
- what the map shows: its views, cards and lines;
- what you left out, and why;
- any problems the layout check still reports, and any citation `evidence` still fails;
- where the files are: the page opens from disk in any browser, and a still goes in a README as `![...](docs/architecture/stills/<view>.png)`.

When the code changes, update the model and run steps 3 and 4 again. In CI, `umlimator.py evidence docs/architecture/map.json --strict` (or the umlimator GitHub Action's `evidence: strict`) fails a pull request that leaves a citation behind.
