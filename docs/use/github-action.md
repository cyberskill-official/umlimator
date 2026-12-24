# GitHub Action and diff

A map is only useful while it matches the system. umlimator can show what a pull request changes in your models,
check rules in CI, and compare a map with the traffic actually seen.

## The diff Action

On pull requests, the Action posts what they change in your maps and diagrams (every type): one comment with the
summary and a sketch, and the pictures as the run's artifact. The comment names the commit it describes, only the run
for the pull request's latest commit writes it, and it says so when the diff fails.

```yaml
on: pull_request
permissions: { contents: read, pull-requests: write }
concurrency: { group: "maps-${{ github.event.pull_request.number }}", cancel-in-progress: true }   # one run per pull request
jobs:
  maps:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: cyberskill-official/umlimator@v2026
        with:
          models: "docs/*.json"   # optional: where the models are (default: every .json that is a map model)
```

| Input | Default | What it does |
|---|---|---|
| `models` | `*.json` | git pathspecs of the model files, separated by spaces; only files that are models count |
| `stable` | `true` | draw each changed model against its version on the base branch, so the cards the pull request left alone keep their places and the pictures show only what moved; `"false"` draws each model fresh, as before 0.46.0 |
| `comment` | `true` | post one comment on the pull request with the summary, and update it on later pushes |
| `github-token` | the job's token | the token that posts the comment (`pull-requests: write`) |
| `evidence` | `report` | check every map model's source citations against the checkout, changed or not ([Code evidence](./code-evidence.md)): `report` annotates the pull request and lists those that no longer hold in the comment, `strict` also fails the job, then and when no map model is read, `"false"` skips the check |
| `artifact-name` | `umlimator-diff` | the name of the run's artifact of pages and stills, which the comment links to; an artifact name can be used once per workflow run, so give each job or matrix leg that runs the Action its own (for example `umlimator-diff-linux` and `umlimator-diff-macos`, built from the matrix values) |

| Output | What it holds |
|---|---|
| `changed` | how many model files the pull request changes |
| `summary` | the summary, as a Markdown file |
| `evidence-failed` | how many source citations no longer hold (empty when the check is skipped) |

- For each model file the pull request changes, the Action writes a page with each change marked, stills of the views
  that show one, and a summary in words with a mermaid sketch, which GitHub draws in the comment, so no picture needs
  hosting.
- The comment is the bot's own and is updated on each push; the same text goes in the job summary.
- A pull request from a fork gets a read-only token: there is no comment, and the job summary still has everything.
- Each map model the pathspecs match has its cards' and lines' source citations checked against the pull request's checkout, since a change to the code can leave a map behind that the pull request never touched. The check reads inside the workspace only (`--root "$GITHUB_WORKSPACE"`), and never reads a model that is a symbolic link: a link the pathspecs match is a warning on the pull request, so a change that turns a model into a link is seen. So is a map that is no longer valid JSON, and `models` pathspecs that match no map model (the maps moved to another folder, say). A broken map or a link does not fail the job by itself, with `strict` too. Pathspecs that match no map model fail it with `strict`, in a repository that has no map yet as well: a check that read nothing would pass for good. A citation that no longer holds is an annotation on the pull request (ten of a run at most, a link's warning among them when `evidence` is `report`: of more failures, one that counts them and the first of them) and a line under Code evidence in the comment (the first 30, fewer when they are long, and a count of the rest), even when no model changed. The job's log names the first 1000 of a run. When the check itself ends before it has written that section, the comment says the check failed and links its run, as it does for a failed diff.

## diff() and the CLI

`diff(before, after)` returns `{ model, summary, views, stableFrom }` (`stableFrom` left out with `{ stable: false }`, below): the `after` model with each card and line marked added, changed or removed (and only those: a mark the model carries of its own, such as a NEW tab an author put on a card, is dropped where the change leaves the card or line as it was, and a planned mark stays), what changed in words (for example "adds Readers, from umlimator.py"), and the views that show it. On a typed diagram, a reordered member or message reads "moves". On any view whose picture follows the order of its cards (a map's ranks, a sequence view's lifelines, a timing view's lanes, an activity's partitions, a mindmap's subtopics), cards in a new order read "moves X after Y" or "moves X to the start", or "reorders N cards" when more than three move. A reorder that leaves the picture as it was, such as one on a view whose cards are all pinned, is not said and its view is not listed. The marks are the model's own fields, so a page or a still the CLI makes shows them with nothing to call.

```bash
python3 umlimator.py diff before.json after.json --out diff.html --stills diff/   # what changed, marked and in words
python3 umlimator.py diff --base origin/main --out diff/              # every model changed since a ref, and a summary.md
python3 umlimator.py diff --base origin/main --out diff/ --no-stable  # the same, each page drawn fresh
```

`diff --base` is what the Action runs, against the merge commit's first parent. Each page is drawn against the model before (stable, the default since 0.46.0): the cards the change left alone keep the places they had there, and a removed card comes back where it was, so the picture moves only where the change does. A view whose stable picture would draw worse than a fresh one (a new crossing, a line through a card) is drawn fresh. `--no-stable` (the Action's `stable: "false"`) draws each page fresh, as before 0.46.0; `--stable` says the default. In code, `diff(before, after)` returns the model before as `stableFrom`, which `render()`, `layout()` and `check()` take as an option of the same name, and `diff(before, after, { stable: false })` leaves it out.

With `--story`, each page has a story of each view that shows a change, in its Stories menu: a step per card and line the change adds, changes or removes, along the view's main flow, captioned Added, Changed or Removed ([`storyFromDiff()`](../api/apply-and-commands.md#storyfromdiff)). The JSON the command prints names them under `stories`. Without it the pages are as before.

## Rules in CI

`umlimator.py check` reports each rule the model breaks and exits 1, so a step that runs it fails the build when a
change breaks a rule such as "apps never call a database directly". [Views and layers](../maps/views-and-layers.md#rules)
shows how to write rules.

## Drift and time-lapse

```bash
python3 umlimator.py drift model.json traffic.json --out drift.html   # drawn vs. seen (a Jaeger or Tempo dependency list)
python3 umlimator.py timelapse model.json --out history.html          # the model's versions in git history, on a slider
```

- **Drift**, `drift(model, observed, { match })`, is the map against the traffic seen. `observed` is
  `[{ from, to, count }]`, or a Jaeger or Tempo dependency list. A line that ran but is not drawn comes in rose and
  dashed, labelled "not drawn" with its calls; a drawn line that carried nothing fades. `counts` says how many lines
  were carried, undrawn, idle or not judged. [`examples/drift.html`](../../examples/drift.html) shows a week of made-up
  traffic.
- **The time-lapse** puts the model's latest 30 versions in git history (`--limit N` for more or fewer), oldest first, on a slider, saying what changed at
  each step. `update()` eases into each next model: cards that moved glide, new cards fade in, and cards that left fade
  out. [`examples/timelapse.html`](../../examples/timelapse.html) shows four made-up releases.
