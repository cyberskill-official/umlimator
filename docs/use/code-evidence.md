# Code evidence

A map of a codebase is only as good as its last check against the code. Each card and each line can say where in the repository it comes from, down to the lines, and `umlimator.py evidence` checks every such citation against a working tree: in a terminal, in CI, and in the [GitHub Action](./github-action.md) on each pull request. A citation that no longer holds is named, with where the cited text went when it can be found.

## Cite the code

A card's or a line's `source` is a path as text, a citation object, or a list of them:

```json
{
  "nodes": [
    { "id": "api", "label": "API", "kind": "backend",
      "source": [
        { "path": "services/api/main.go", "lines": "12-40", "anchor": "func main", "hash": "sha256:5f2c0d7a91e4b3c8" },
        "services/api/routes.go"
      ] },
    { "id": "db", "label": "Orders database", "kind": "database" }
  ],
  "edges": [
    { "id": "e1", "from": "api", "to": "db", "label": "reads",
      "source": { "path": "services/api/store.go", "lines": 27, "anchor": "sql.Open" } }
  ],
  "views": [{ "id": "main", "nodeIds": ["api", "db"] }]
}
```

| Field | What it holds |
|---|---|
| `path` | The file (or folder) from the repository root, after the model's `sourcesBase` when it has one, written with `/` and no `..` segment. Required. |
| `lines` | The cited line, `27`, or an inclusive range, `"12-40"`, numbered as the forge numbers them. Absent: the whole file. |
| `anchor` | Text the cited lines hold, as a reader would search for it: a function's name, a route, a config key. White space is not compared exactly: a run of spaces, tabs and line ends reads as one space, so an anchor may run over a line end. At most 1000 characters, counted that way. |
| `hash` | `sha256:` and 8 to 64 hex digits of the SHA-256 of the cited lines, each with its line ending and trailing spaces and tabs dropped, joined by newlines. |

Text sources keep their meaning: `"services/api/main.go"`, `"services/api/main.go:12"` and `"services/api/main.go:12-40"` are citations without an anchor or a hash, and a web address or a `~/` path is shown and never checked. Older releases show a citation object as no source, and draw the rest of the model as before.

`umlimator.py cite` prints the object for lines of a file, with their hash, ready to paste:

```bash
python3 umlimator.py cite services/api/main.go:12-40 --anchor "func main"
```

```json
{
 "path": "services/api/main.go",
 "lines": "12-40",
 "anchor": "func main",
 "hash": "sha256:5f2c0d7a91e4b3c8"
}
```

It refuses lines past the end of the file, an anchor the lines do not hold and an anchor over 1000 characters. Where no folder at or above holds `.git`, `cite` starts its paths at the working folder and `evidence` at each model's own folder: give both the same `--root` there. `--root` names the repository root (default: the nearest folder at or above the working folder that holds `.git`, else that folder), and `--digits` keeps 8 to 64 hex digits of the hash (default 16). Several `PATH:LINES` at once print a list.

An anchor and a hash catch different changes. The anchor fails when the cited lines no longer hold the text, and survives an edit around it; the hash fails on any change to the cited lines, a comment or a renamed variable included. Use an anchor alone for a citation that should outlive small edits, and both where the exact lines matter.

## Check the citations

```bash
python3 umlimator.py evidence docs/architecture/map.json            # every citation, said on stderr and as JSON on stdout
python3 umlimator.py evidence docs/architecture/map.json --strict   # exit 1 when one no longer holds, for CI
python3 umlimator.py evidence --models "docs/*.json" --strict       # every tracked map model git matches
```

`--models` with no pathspec after it matches `*.json`, as `diff --models` does.

Each citation gets a status:

| Status | What it means |
|---|---|
| `ok` | The file is there, the lines are in it, the anchor is in them and they hash the same. |
| `missing` | No such file in the repository. |
| `out-of-range` | The cited lines run past the end of the file. |
| `stale` | The anchor is not in the cited lines, or the lines changed since they were hashed. The message says where the anchor or the same lines are now, and the report's `suggest.lines` gives the lines to cite instead: as many as were cited from where the anchor now starts, and more where the anchor now runs over more lines. The search for moved lines is bounded (a file of up to 20000 lines, a citation of up to 2000, a search of up to 2 million lines hashed for one citation, which is the places the lines may stand times the lines cited: a 100-line citation in a 20000-line file, or a 500-line one in a 4000-line file; 32 MiB of text for one citation; and 50 million lines for one run): past a bound the citation is stale with no hint. |
| `outside` | The path leaves the repository: absolute, a `..` segment, or a symbolic link that leads out. It is never read. |
| `invalid` | The path holds a backslash or a control character, is under `.git`, is over 4096 characters or 256 parts long (the model's `sourcesBase` likewise), leads through a loop of symbolic links or through more than 40 of them inside one another, leads (after `sourcesBase`, or through a symbolic link) to a place that much longer or deeper than the repository's top folder, or is a folder cited with lines; or the citation's fields cannot be read (`validate()` says why), as when its lines end before they start (`src/api.js:20-12`). |
| `unreadable` | The file is there and cannot be read; or the run has already read, checked and searched as much cited text as one run does (1024 MiB), and the citation fails unchecked; or the path runs through a symbolic link after the run has walked as much of the targets of links as one run walks (10000 parts of their paths). |
| `skipped` | A web address, a `~/` path, an absolute text path, a file over 8 MiB, or any citation of a model kept in the home folder: shown, not checked (a citation refused as it is written, for its path or for lines, an anchor or a hash that cannot be read, is still `outside` or `invalid`). |

Every status but `ok` and `skipped` is a failure. Without `--strict` they are reported and the exit status is 0. The JSON report is `{"checked", "ok", "failed", "skipped", "counts", "citations"}`, each citation with its `model`, `where` (`nodes[2].source[1]`), `of` (the card's or line's id), `source`, `status` and `message`. A model's own text in those fields is kept to 400 characters, with the count of the rest after it. A message names a path over 60 characters by its first 57 and `...` (counted as the message writes the path: where it is quoted, a character written as an escape counts as the escape does), so the reason after it is said whole; `source` holds the path. `--out FILE` writes it to a file instead, `--markdown FILE` writes a section for a pull request comment that names the first 30 failures, fewer when they are long, and counts the rest (neither may name a model the run reads, by any name of its place, nor a file `--models` matched by a name that differs from its own in the case or the Unicode form of its letters only, and the two name files that differ by more than that), and on GitHub Actions a failure is also an annotation (an error with `--strict`, else a warning). A run says a line for each of its first 1000 failures. GitHub shows ten annotations of a kind for one step, so a run of up to ten failures writes one for each, and a run of more writes one that counts them and one for each of the first nine. A model `--models` matched that is not read is a warning too. Without `--strict` a failure is a warning as well, and the two share the ten: with failures, the models not read have three of them at most (of more, one that counts them and the first two), and the failures have the rest. Under `--strict` a failure is an error and each kind has its own ten. The report lists every one. `--root` names the repository root for every model. Without it, each model's root is the nearest folder at or above the model that holds `.git`, else the model's own folder. The folders are looked at and git is not asked, since git answers from files a repository can ship. The home folder is never taken for a root: a model kept in it, or above it, has no citation looked up unless `--root` names one. A model that is a symbolic link is not read, nor one whose path runs through a linked folder at or below the folder that holds `.git` (below `--root`, when it is given), nor one whose whole path is over 4096 characters or 256 parts, or longer than the system looks at. With `--models`, a tracked file that is no map model, or is not in the working tree, is passed over; a file named on the command line that is no model ends the run. A `.json` file that holds the word `"nodes"` and is not valid JSON is most likely a map that broke, in a merge for one: it is not read, and is said and a warning as a link is. When `--models` reads no model at all, the run says that nothing is checked, and on GitHub Actions it is a warning when a pathspec other than `*.json` was given. With `--strict` that ends the run with exit status 1 and is an error on GitHub Actions, whatever the pathspec, since a gate that checked nothing would pass for good. A map that broke, or a link, beside a map that was read leaves the exit status as it is.

The check reads the working tree as it is, uncommitted changes included, so in CI it checks the commit under test. Paths are untrusted input: a citation is read only when it names a regular file inside the root after any symbolic link is followed. A link is followed once in a run, however many citations pass through it. The repository is untrusted too: git is asked only for the file names `--models` matches, and is told never to take a folder inside the repository for a repository of its own.

`validate()` checks a citation's shape without reading any file. Each of these is a `source-citation` warning: a citation object with no path, or with one that leaves the repository or holds a backslash; a path, as text too, that holds a line break; lines that are not a line or a range, or, as text too, that end before they start; an anchor that is empty, not text or over 1000 characters; a hash that is not `sha256:` and hex digits; and a field other than `path`, `lines`, `anchor` and `hash` (`"line": 12` is not read, so the whole file is cited). It says nothing of the rest: a path written as text that leaves the repository, for one, is found by `evidence` alone.

## Read them on the map

The details panel's Behind the scenes tab lists the card's citations as `path:12-40`, then those of each line to or from it, each after an arrow and the card at the line's other end, with the anchor in the link's title. Each is a link:

- under the host's `sourceLink` option to `render()`, or the model's `meta.sourceLink`, which `render --source-link` writes: a web address the repository's files are under, such as `https://forge.example/owner/repo/blob/<commit>/`. A cited path links to that address and its lines, `#L12-L40`; one with a `..` part, in it or in `sourcesBase`, is shown and not linked there, since the address would be outside the one given. Pin the address to a commit so the lines stay the ones cited. A query in the address (`?plain=1`) follows the cited path and comes before the lines, and a fragment in it is left out. A citation object whose path is a web address links to that address. Only an `http:` or `https:` address is taken;
- else to the file in the checkout the page sits in, as before.

A `#` or a `?` in a cited path is part of the file's name, so `docs/guide.md#setup` links to a file of that name, not to a place in `docs/guide.md`: write lines as `path:12-20` or in `lines`, and a place in the file as its `anchor`.

```bash
python3 umlimator.py render docs/architecture/map.json --out docs/architecture/map.html \
  --source-link "https://forge.example/owner/repo/blob/$(git rev-parse HEAD)/"
```

`describe()` ends a view's sentences with its sources ("Sources: API at services/api/main.go:12-40, services/api/routes.go; API to Orders database at services/api/store.go:27."), in a typed view for the cards and lines its type draws (a card drawn with no name, such as a choice, is named by its kind there; a type that draws its lines, lanes or bands as marks of its own, such as a Sankey or chord chart, a swimlane, a role matrix or a roadmap, leaves out the sources of those), and the [PDF](./cli.md#pdf) adds a Sources table to each view that cites any. The [MCP server](./mcp.md)'s `check_evidence` tool runs the check for an assistant.

## Keep a map true in CI

The [GitHub Action](./github-action.md) checks every map model its `models` input matches on each pull request, changed or not, since a change to the code can leave a map behind. `evidence: report` (the default) annotates the pull request and lists the failures in its comment (ten annotations and the first 30 lines of a run (fewer when they are long), with a count of the rest); `evidence: strict` also fails the job; `evidence: "false"` skips the check. Outside the Action, run `evidence --strict` in any CI job that has the checkout.

The `map-repo` skill tells an agent to cite each card and each line it draws with `cite`, and to run `evidence --strict` before it hands the map back.
