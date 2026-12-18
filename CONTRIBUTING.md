# Contributing to umlimator

Thanks for helping. Bug reports, fixes, new examples, docs and diagram-type work are all welcome. This file says how to set up, what a pull request must keep true, and how it is checked.

Before a large change (a new diagram type, a new export, a change to the public API), open an issue or a discussion first so the design can be agreed before the code is written. The API is additive only through 1.0.0: `render()`, `layout()`, the handle, the events and the `change` operations keep their shapes.

## Contributor License Agreement

Contributions to `umlimator` are governed by the org-wide [CyberSkill Individual Contributor License Agreement](https://github.com/cyberskill-official/.github/blob/main/docs/CLA.md) (summarized in [CLA.md](CLA.md)). CyberSkill organization members (same-repository branches or public `OWNER` / `MEMBER` association) and allowlisted automation bots pass the read-only `cla` check automatically (see the [Org-Wide CLA Workflow Standard](https://github.com/cyberskill-official/.github/blob/main/docs/standards/cla-workflow.md)). External contributors agree once per pull request by checking the CLA box in the pull request description:

```markdown
- [x] I have read the [CyberSkill CLA](https://github.com/cyberskill-official/.github/blob/main/docs/CLA.md) and agree to its terms
```

The `cla` check re-runs automatically whenever the pull request description is edited.

## Setup

You need Node 18 or later (CI uses Node 26, and the `--test-skip-pattern` flag below needs Node 22 or later), Python 3.9 or later for the CLI, and Chrome or Chromium for the browser tests, pictures and PDFs.

```bash
git clone https://github.com/cyberskill-official/umlimator.git
cd umlimator
node tools/build.mjs              # src/ into lib/ (npm run build does the same)
npm ci --prefix docs              # only to work on the documentation site
```

The module has no runtime dependencies, so the repository root needs no `npm install`.

## Tests

These are the commands CI runs (`.github/workflows/ci.yml`). Run the ones that cover what you changed before you open a pull request.

```bash
node --test --test-skip-pattern='\(timed\)'                                # layout() in Node: geometry, the layout rules, the docs
node tools/timed.mjs                                                       # the timed tests, one file at a time; a failed one runs again, up to 3 attempts
npm test                                                                  # both of the above
python3 tests/embed.py                                                    # render() in headless Chrome: events, keyboard, colours, editing
python3 tests/cli.py                                                      # the CLI's diff, drift, timelapse, pdf and the MCP server
python3 tests/mcp.py
python3 tests/packs.py
python3 tests/steps.py
python3 tests/outcomes.py
python3 tests/import.py
python3 bench/bench.py --check-determinism --expect bench/expected.json --max-ms m50=2000
python3 bench/bench.py --score --expect bench/score-expected.json        # the layout quality score, in Node
python3 bench/bench.py --score --corpus edits --expect bench/score-expected-edits.json   # the same on the edit corpus
npm --prefix docs run build && node --test tests/site.test.mjs            # the site builds with no dead links
```

A timed test asserts a CPU time (`tests/clock.mjs` reads the thread's own, so a busy machine counts less): a budget, or that twice the input takes at most a small multiple of the time. Run beside the rest of the suite, a loaded machine pushes it over and it fails there only, so its title ends with `(timed)` and it runs in a step of its own, one file at a time: `npm test` runs the suite without them and then the timed tests at `--test-concurrency=1`, and CI does the same (its `node` jobs skip them, its `timed` jobs run only them, each alone on its runner). Do not run `node --test tests/*.test.mjs` as a gate: it runs the timed tests beside everything else. `tests/timed-titles.test.mjs` fails when a test reads a clock (`performance.now()`, `process.hrtime`, `process.cpuUsage()` or `Date.now()`, in its body or a helper it calls) and its title lacks `(timed)`, or the other way round; a test that reads a clock but asserts no time is listed there with why. A test writes its scratch files to a folder of its own under the system's temporary folder, never into `examples/` or another folder of the repository that other tests list.

The BPMN XML tests need the optional `bpmn-moddle` library in a scratch folder, never as a dependency of the module:

```bash
npm install --no-save --prefix /tmp/moddle bpmn-moddle@10.3.1 moddle@8.2.1 moddle-xml@12.3.2 min-dash@5.1.0 saxen@11.2.0
UMLIMATOR_BPMN_MODDLE=/tmp/moddle npm test
```

The bench lays out fixed models in headless Chrome and fails on a view that no longer draws as recorded in `bench/expected.json`. A change that moves lines on purpose refreshes it with `--write-expected` and says why in the pull request.

The layout quality score (`python3 bench/bench.py --score`, which runs `bench/score.mjs`) lays out every view of the fixed corpus in Node with `lib/umlimator-all.js`, typed views included, and scores each with `src/layout/score.js`: hard issues, crossings, labels, how straight a main flow runs and lines against the reading direction, weighted by `bench/score-weights.json` (lower is better). With `--expect bench/score-expected.json` it fails when a view's hard count rises, a view's score rises by more than 2 percent or the total rises; with `--base REF` it also lays the corpus out with that commit's `lib/` in the same run and fails when the whole takes more than 1.10 times as long. `--views b10/overview,examples/bookshop-c4` narrows it. Only the maintainer changes the weights or rewrites the expect file (`--write-expected`), and says why in the pull request. See `docs/diagrams/notes/layout-flow.md` section 4.

One more corpus comes with it. The edit corpus, `bench/edits/edits.json`, holds five edits per bench map view as `apply()` commands (a card added with one line, a line removed, a card renamed, a line added, a card moved into a box); `node bench/gen-edits.mjs` writes it from a fixed seed and `--check` fails when the committed file differs, so change the generator, never the file. `--corpus edits` lays each edited model out against the model before (`stableFrom`), adds the `moved` share of untouched cards to the score, compares with `bench/score-expected-edits.json`, fails when a pair draws more hard issues than the same edit laid out fresh, and reports how many pairs keep every untouched card in place (section 8.4 asks 95 percent; it is reported, not enforced). The `layout-score` workflow runs the fixed and edit corpora on pull requests that touch the layout or the bench, and on pushes to `audit-loop`.

### Protected tests

Some tests hold the module's core promises: the bench hashes (`layout()` draws each benchmark view as recorded), `validate()` and `apply()`, `diff()`'s invariants, the readers' round trips, and the hostile-input and prototype-key tests. `tests/protected.json` lists them by file and title, with a hash of each test's body and of the file's top-level helpers it uses, and how many asserts it makes. `tests/protected.test.mjs` fails when a protected test is deleted, renamed or edited, an assertion dropped or weakened, the test skipped (by `test.skip`, a `skip` option, a skipped `describe`, an `if`, a loop or a function around it, or a `test` bound to anything but `node:test`'s own, such as `import { skip as test } from 'node:test'`, so that `node --test` no longer runs it), its `assert` no longer `node:assert`'s own (imported from another module, or patched or handed on in the file, as in `assert.equal = () => {}` or `const a = assert`, for a test that asserts in its body or through a helper), a name it imports taken from another module, or a helper it calls changed. A change of layout or of a comment is no change.

Their expectations change only with the maintainer's approval. When a pull request has to change one, say which and why in the pull request; after approving, the maintainer records it:

```bash
node tools/protect.mjs                                 # check every protected test; exit 1 on one gone or changed
node tools/protect.mjs --list                          # the protected tests, with their asserts and helpers
node tools/protect.mjs --update [file [title...]]      # the maintainer: record the approved change
node tools/protect.mjs --add tests/x.test.mjs "title"  # the maintainer: protect another test
node tools/protect.mjs --remove tests/x.test.mjs "title"
```

Only a test with a literal title can be protected. A renamed protected test is removed and added again under its new name.

## Rules a pull request must keep

- `lib/` is built and committed. Edit the sources in `src/`, run `node tools/build.mjs`, and commit `src/` and `lib/` together. CI fails when `lib/` is not what `src/` builds.
- `engine/scripts/`, `engine/references/` and `tools/fetch_icons.py` are copies of pinned upstream files (see `THIRD_PARTY_NOTICES.md`). Never edit them: CI checks that they are unmodified. Change behaviour around them in umlimator's own code instead.
- Examples are made-up systems. Do not name real host applications, companies or people in models, docs or tests.
- Cloud icon packs are fetched by each user after reading the vendor's terms. Do not commit vendor icons.
- A change in behaviour comes with a test, and with the docs that describe it (`docs/start/`, `docs/maps/`, `docs/use/`, `docs/api/`, a type's section of `tools/types.md` or its conformance note in `docs/diagrams/conformance/`; `node tools/gallery.mjs` then writes the type pages).
- Write docs in plain, direct English with plain keyboard characters: straight quotes, a hyphen for a dash, three periods for an ellipsis.

## How a pull request is checked

Every pull request runs the `cla` workflow (above) and the CI workflow (`ci.yml`), whose required job is `check`: the build check, the Node suite in shards, the timed tests, the examples' layout checks, the CLI, the embedded page in Chrome, the browser tests, the bench, and the documentation site build. The required check `check` passes only when every job did. A maintainer reviews the change once it is green.

## Commits

Write the subject as `Area: what changed`, in plain words, for example `Docs: the MCP guide names the page tools` or `Sequence: a self-message keeps its label`. Keep one change per pull request where you can, and do not rewrite history on a branch that is under review: add commits instead.

## Releases

Merging to `main` never triggers a publish or docs deploy. A maintainer releases by manually running **Release (npm, Tag, Pages & Plugins)** (`.github/workflows/publish.yml`), following [`docs/releasing.md`](docs/releasing.md) and the org-wide [CyberSkill Unified Release Standard](https://github.com/cyberskill-official/.github/blob/main/docs/standards/release.md):

1. If `package.json`'s `YYYY.M.INT` version is already tagged (or a custom `version` input is supplied), `publish.yml` bumps versions (`tools/bump-version.mjs --release-notes`), commits via `cyberskill-official/.github/actions/signed-commit@main` (GraphQL signed commit PR), merges to `main`, and dispatches the release run on the new commit SHA.
2. `ci` runs the full `.github/workflows/ci.yml` suite on the exact release commit SHA.
3. `publish` waits for approval on the `npm-release` environment, checks version parity (`tools/bump-version.mjs --check`), JSON Schema parity (`tools/generate-schema.mjs --check`), and tarball exclusions (`npm pack --dry-run`), runs `node tools/smoke.mjs` against the packed `.tgz` in an empty folder, checks bundled npm >= 11.5.1, verifies the commit is on `main`, and runs `npm publish --provenance --access public --tag "$NPM_TAG"` via OIDC Trusted Publishing.
4. `tag-and-release` creates tag `vYYYY.M.INT` and the GitHub Release (with `.plugin`, `-plugin.zip`, and `SHA256SUMS.txt`), and fans out in parallel to `update-floating-tag` (`v2026`), `deploy-pages` (calling `.github/workflows/pages.yml` via `workflow_call` to `https://umlimator.cyberskill.world/` and running `tools/linkcheck.mjs`), and `notify-plugins` (`cyberskill-official/plugins`).

`.github/workflows/pages.yml` only triggers via `workflow_call` (from `publish.yml`) or manual `workflow_dispatch` for docs-only hotfixes.

To try these before a release: `node tools/smoke.mjs <tarball from npm pack>` runs the smoke test on a local package, and `node tools/linkcheck.mjs <url>` checks any copy of the site, `https://umlimator.cyberskill.world/` included. `python3 tests/steps.py` validates the diff Action and workflow release checks, and `tests/release.test.mjs`, `tests/smoke.test.mjs`, and `tests/linkcheck.test.mjs` cover the tooling.

## Conduct

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md). Security problems go through [SECURITY.md](SECURITY.md), not a public issue.
