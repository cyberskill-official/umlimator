# Releasing

How a version of `@cyberskill/umlimator` gets out, when the floating `v2026` GitHub Action tag moves, and how to roll back. This process follows the [**CyberSkill Unified Release Standard**](https://github.com/cyberskill-official/.github/blob/main/docs/standards/release.md), mirrored by [`cyberskill-official/dsaf`](https://github.com/cyberskill-official/dsaf) and verified against `.github/workflows/publish.yml`, `.github/workflows/ci.yml`, and `.github/workflows/pages.yml`.

## Version numbers (`YYYY.M.INT`)

Versions are `YYYY.M.INT`:

- `YYYY`: four-digit release year (`2026`).
- `M`: release month without a leading zero (`1`-`12`, because npm rejects leading zeros).
- `INT`: positive integer (`1`, `2`, `3`, ...) that **always increments monotonically** and **never resets** when the month or year changes (`2026.12.1` -> `2026.12.2` -> `2027.1.3`).

Use `tools/bump-version.mjs` to update versions everywhere and verify parity:

```bash
node tools/bump-version.mjs --next --release-notes   # increments INT, updates packages/docs/plugins, inserts RELEASE_NOTES.md section
node tools/bump-version.mjs 2026.12.9                # explicit YYYY.M.INT bump
node tools/bump-version.mjs --check                  # verifies package.json, packages/*, docs/, .claude-plugin/, plugins/, RELEASE_NOTES.md
```

The floating Action tag is `v<major>`, where `<major>` is the year (`cyberskill-official/umlimator@v2026`). Workflows tracking `@v2026` update the major tag each January.

## Channels

| Channel | What it is | Who moves it |
|---|---|---|
| npm dist-tag `latest` | The newest stable release | `publish.yml` for a stable release not older than an existing stable tag |
| npm dist-tag `next` | Pre-releases (when `publishConfig.tag` is `"next"` or `-pre` suffix) | `publish.yml` |
| npm dist-tag `maintenance-v<major>` | Stable patch on an older line | `publish.yml` when a stable version is behind an existing stable tag |
| Git tag `vYYYY.M.INT` | Immutable release tag (`v2026.12.9`), never moved or reused | `publish.yml` (`tag-and-release`) after npm publish succeeds |
| Git tag `v<year>` (`v2026`) | Floating major tag for `uses: cyberskill-official/umlimator@v2026` | `publish.yml` (`update-floating-tag`) after a GA publish |

## Workflows

1. **`.github/workflows/ci.yml`**: Runs on pull requests, pushes to `main`, weekly (`0 6 * * 1`), and as the mandatory `ci` job of `publish.yml` (`workflow_call`). Covers `gate`, `build` (`bump-version --check`, `generate-schema --check`, `tools/build.mjs`, `tsc` import check), `node` (4 shards), `timed` (3 shards), `shards`, `examples`, `cli` (5 shards), `embed` (3 shards), `browser`, `outcomes`, `bench` (2 shards), `docs`, and `check`.
2. **`.github/workflows/pages.yml`**: Triggered only via `workflow_call` (from `publish.yml`) or manual `workflow_dispatch` - merging to `main` never deploys Pages automatically. Builds and deploys the VitePress site and rendered examples to `https://umlimator.cyberskill.world/` and checks every internal link with `tools/linkcheck.mjs`.
3. **`.github/workflows/publish.yml`** (displayed as **`Release (npm, Tag, Pages & Plugins)`**): Triggered exclusively by manual `workflow_dispatch` on `main` (never on `push` to `main` or `v*.*.*` tags; filename retained as `publish.yml` for npm OIDC Trusted Publishing). Inputs: `version` (optional), `dry_run` (boolean), `skip_pages` (boolean), `promote_latest` (boolean):
   - **`plan`:** Requires `refs/heads/main`. Selects `mode=prepare` if `version` is passed or `v<current>` is already tagged; selects `mode=release` if `package.json` holds an untagged version (or `promote_latest=true`) and fails fast unless `bump-version.mjs --check` and `generate-schema.mjs --check` pass.
   - **`prepare` (`mode=prepare` - Run #1):** Runs `node tools/bump-version.mjs <target> --release-notes`, creates a GitHub-verified signed commit via `cyberskill-official/.github/actions/signed-commit@main` (`createCommitOnBranch`), opens PR `chore(release): v<target>`, waits for `commit-identity` and merges via the `CyberSkill Plugins Sync` GitHub App, then dispatches Run #2 (`publish.yml` on the new `main` SHA). Falls back cleanly to leaving the signed PR open if the App lacks repo write/actions access.
   - **`ci` (`mode=release` - Run #2):** Runs full `ci.yml` on the exact release commit SHA.
   - **`publish`:** Waits for reviewer approval in GitHub environment `npm-release` (configured to match the npm Trusted Publisher), verifies `bump-version.mjs --check`, `generate-schema.mjs --check`, release unit tests, tarball leak guard, isolated `tools/smoke.mjs`, npm >= `11.5.1` OIDC support, and `main` ancestry, then idempotently runs `npm publish --provenance --access public --tag "$NPM_TAG"` and ensures `dist-tags.latest` points to GA releases.
   - **`tag-and-release`:** Packages `umlimator-v<version>.plugin`, `umlimator-v<version>-plugin.zip`, and `SHA256SUMS.txt`, then creates tag `v<version>` and the GitHub Release from `RELEASE_NOTES.md`.
   - **Post-release fan-out (parallel):** moves floating `v<major>` (`update-floating-tag`), calls `.github/workflows/pages.yml` (`deploy-pages`, unless `skip_pages: true`), and dispatches `sync-plugin` to `cyberskill-official/plugins` (`notify-plugins`), followed by `$GITHUB_STEP_SUMMARY` (`summary`).

## Releasing a new version

1. Merge feature/fix pull requests into `main` (merges run `CI` only - no npm publish, tags, or Pages deploy).
2. Open **Actions -> Release (npm, Tag, Pages & Plugins) -> Run workflow** on `main`:
   - **1-click flow:** leave `version` blank (or enter an explicit `YYYY.M.INT`) and click **Run workflow**. Run #1 creates and merges the signed version-bump PR and triggers Run #2; approve `npm-release` when prompted.
   - **Manual PR prep flow (when writing custom release notes):** run `node tools/bump-version.mjs --next --release-notes`, refine `RELEASE_NOTES.md`, verify `node tools/bump-version.mjs --check` and tests pass, merge via PR, then run **`Release (npm, Tag, Pages & Plugins)`** on `main` and approve `npm-release`.
3. Verify `npm view @cyberskill/umlimator dist-tags`, the GitHub Release, and `https://umlimator.cyberskill.world/`.

## Initial npm Trusted Publisher setup (one-time)

Because npmjs.com configures Trusted Publishers per existing package:

1. Bootstrap the package name once under the `@cyberskill` npm scope (e.g., `npm stage publish` creating stub `0.0.0-stage`).
2. On npmjs.com -> `@cyberskill/umlimator` -> **Settings -> Trusted Publisher -> GitHub Actions**:
   - **Organization or user**: `cyberskill-official`
   - **Repository**: `umlimator`
   - **Workflow filename**: `publish.yml`
   - **Environment name**: `npm-release`
   - Enable **Allow npm publish** (and optionally **Allow npm dist-tag** if promoting an existing pre-release via `workflow_dispatch` `promote_latest` without an `NPM_TOKEN` secret).
3. Run **Actions -> Release (npm, Tag, Pages & Plugins)** on `main` and approve `npm-release` in GitHub Actions to publish `2026.12.9` with OIDC provenance (automatically setting/verifying `latest`).

## Rollback

1. Point `latest` back at the previous good version:
   ```bash
   npm dist-tag add @cyberskill/umlimator@<good> latest
   ```
2. Deprecate the bad version (never unpublish):
   ```bash
   npm deprecate @cyberskill/umlimator@<bad> "Regression: <reason>. Use <good>."
   ```
3. Reset the floating Action tag if a bad GA version moved `v2026`:
   ```bash
   git fetch --tags origin
   git tag -f v2026 v<good>
   git push origin refs/tags/v2026 --force
   ```
4. Leave `v<bad>` in place as an audit record and edit its GitHub Release notes, then release a fixed version with a higher `INT`.
