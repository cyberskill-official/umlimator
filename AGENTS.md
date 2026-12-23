# Working in `cyberskill-official/umlimator` (Humans and AI Agents)

**PUBLIC** repository for `@cyberskill/umlimator`: zero-dependency deterministic diagramming library (`src/`, `lib/`), Python CLI and MCP server (`umlimator.py`, `umlimator_mcp.py`), GitHub Action (`action.yml`), Claude plugin (`plugins/umlimator/`), and VitePress documentation site (`docs/`).

## Directory Map (SSOT vs. Generated / Pinned Upstream)

| Path | Role | Edit Rule |
|---|---|---|
| `src/` | Canonical JavaScript module sources | Edit here, then rebuild `lib/` via `node tools/build.mjs` |
| `lib/` | Built bundles + `lib/umlimator.schema.json` | **Auto-generated** (`tools/build.mjs`, `tools/generate-schema.mjs`) - never hand-edit |
| `tools/schema-base.json` | Hand-authored base of `lib/umlimator.schema.json` | Edit schema text here, then run `node tools/generate-schema.mjs`; `--check` fails if `lib/umlimator.schema.json` differs byte-for-byte |
| `plugins/umlimator/` & `.claude-plugin/marketplace.json` | Native Claude plugin & universal skills (`map-repo`, `enterprise-diagramming`) | Author directly here; keep `SKILL.md` descriptions <= 1024 chars |
| `docs/` & `tools/gallery.mjs` | VitePress site, conformance notes, `docs/.vitepress/sidebar.json` | Every site page appears once in `sidebar.json`; rebuild type pages via `node tools/gallery.mjs` |
| `engine/scripts/`, `engine/references/`, `tools/fetch_icons.py` | **Pinned upstream copies** (see `THIRD_PARTY_NOTICES.md`) | **NEVER edit** - CI enforces they remain unmodified |
| `tests/protected.json` | Hash-locked core invariant tests | **NEVER alter** protected tests without maintainer approval and `node tools/protect.mjs --update` |

## Hard Invariants & Forbidden Edits

1. **Always commit `src/` and rebuilt `lib/` together:** CI fails if `lib/` differs from `node tools/build.mjs` or `node tools/generate-schema.mjs --check` fails.
2. **Timed test isolation:** Never run `node --test tests/*.test.mjs` directly. Always run `npm test` (which separates `(timed)` tests into `--test-concurrency=1`). Any test reading a clock must end its title with `(timed)`.
3. **Examples, icons & plain ASCII docs:** Never name real host applications, companies, or people in models, docs, or tests; never commit vendor cloud icon packs; write docs in plain direct English with straight quotes, `-`, and `...` (no smart quotes or em-dashes).
4. **Release, Pages, CLA & Signed Commits:** Merging to `main` never triggers npm publish or Pages deploys (`publish.yml` is manual `workflow_dispatch`; `pages.yml` is `workflow_call` / `workflow_dispatch`). Automated `prepare` commits use `cyberskill-official/.github/actions/signed-commit@main` with Monotonic CalVer (`YYYY.M.INT`). All PRs use merge commits only (`--merge`, never `--squash` or `--rebase`) so original signed commit SHAs stay intact on `main`. Keep `.github/workflows/cla.yml` read-only (`cla-check.yml@main`) and keep the CLA checkbox in `.github/pull_request_template.md`.

## Local Verification Commands

```sh
node tools/build.mjs
node tools/bump-version.mjs --check
node tools/generate-schema.mjs --check
node tools/protect.mjs
npm test
python3 tests/steps.py
node --test tests/release.test.mjs tests/site.test.mjs
npm --prefix docs run build
```

## Review Loop Before a Release

A release branch is reviewed in rounds ("review/audit, then fix") before its pull request is opened. Each round rates what it finds High, Medium or Low.

**Stop rule (temporary, set by the maintainer on 2026-12-23):** the loop stops when two rounds in a row find no High and no Medium finding. One such round is not enough: a second round must confirm it. Low findings do not hold the release: each is written up as a GitHub issue in this repository, and they are fixed first when the next loop starts. Until the maintainer withdraws this rule, do not keep the loop going for Low findings alone.

## Canonical References

- [Contributing Guide](CONTRIBUTING.md)
- [Releasing](docs/releasing.md)
- [CyberSkill Org Standards (`cyberskill-official/.github`)](https://github.com/cyberskill-official/.github/blob/main/docs/README.md#-organization-standards)
