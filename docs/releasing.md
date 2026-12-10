# Releasing

How a version of `@cyberskill/umlimator` gets out, when the floating `v2026` GitHub Action tag moves, and how to roll back. This process mirrors [`cyberskill-official/dsaf`](https://github.com/cyberskill-official/dsaf) and is verified against `.github/workflows/publish.yml`, `.github/workflows/ci.yml`, and `.github/workflows/pages.yml`.

## Version numbers (`YYYY.M.INT`)

Versions are `YYYY.M.INT`:

- `YYYY`: four-digit release year (`2026`).
- `M`: release month without a leading zero (`1`–`12`, because npm rejects leading zeros).
- `INT`: positive integer (`1`, `2`, `3`, …) that **always increments monotonically** and **never resets** when the month or year changes (`2026.12.1` → `2026.12.3` → `2027.1.3`).

Use `tools/bump-version.mjs` to update versions and verify parity:

```bash
node tools/bump-version.mjs --next        # increments INT by 1 using the current UTC year/month
node tools/bump-version.mjs 2026.12.3     # explicit YYYY.M.INT bump
node tools/bump-version.mjs --check       # verifies package.json, packages/*, docs/, plugins/, RELEASE_NOTES.md
```

The floating Action tag is `v<major>`, where `<major>` is the year (`cyberskill-official/umlimator@v2026`). Workflows tracking `@v2026` update the major tag each January.

## Channels

| Channel | What it is | Who moves it |
|---|---|---|
| npm dist-tag `latest` | The newest stable release | `publish.yml` for a stable tag not older than an existing stable tag |
| npm dist-tag `next` | Pre-releases (when `publishConfig.tag` is `"next"` or `-pre` suffix) | `publish.yml` |
| npm dist-tag `maintenance-v<major>` | Stable patch on an older line | `publish.yml` when a stable tag is behind an existing stable tag |
| Git tag `vYYYY.M.INT` | Immutable release tag (`v2026.12.3`), never moved or reused | Maintainer |
| Git tag `v<year>` (`v2026`) | Floating major tag for `uses: cyberskill-official/umlimator@v2026` | `publish.yml` (`update-floating-tag`) after a GA publish |

## Workflows

1. **`.github/workflows/ci.yml`**: Runs on pull requests, pushes to `main`, weekly (`0 6 * * 1`), and as the mandatory `ci` job of `publish.yml` (`workflow_call`). Covers `gate`, `build` (`bump-version --check`, `generate-schema --check`, `tools/build.mjs`, `tsc` import check), `node` (4 shards), `timed` (3 shards), `shards`, `examples`, `cli` (5 shards), `embed` (3 shards), `browser`, `outcomes`, `bench` (2 shards), `docs`, and `check`.
2. **`.github/workflows/pages.yml`**: Deploys the VitePress site and rendered examples (including accepted cloud icon packs) to `https://umlimator.cyberskill.world/` and checks every internal link with `tools/linkcheck.mjs`.
3. **`.github/workflows/publish.yml`**: Triggered by pushing a tag matching `v*.*.*`, or by hand (`workflow_dispatch` on a tagged `HEAD`, with optional `promote_latest` input):
   - Runs full `ci.yml` on the tagged commit SHA.
   - Waits for reviewer approval in GitHub environment `npm-release` (configured to match the npm Trusted Publisher).
   - Verifies `node tools/bump-version.mjs --check`, `generate-schema.mjs --check`, and release unit tests.
   - Verifies the tag matches `v` + `package.json` version, runs `npm pack --dry-run --json` leak guard, and smoke-tests the packed tarball in isolation (`node tools/smoke.mjs`).
   - Checks npm >= `11.5.1` (OIDC Trusted Publishing) and verifies the tagged commit is an ancestor of `main`.
   - Idempotently runs `npm publish --provenance --access public --tag "$NPM_TAG"` via OIDC (skips publishing if that exact version is already on npm, zero stored npm secrets required).
   - Runs **Ensure npm dist-tag `latest` points to GA release**: polls `npm view @cyberskill/umlimator dist-tags.latest` and, when `latest` still points to a bootstrap stub (`0.0.0-stage`) or older release (never downgrading a newer `latest`), runs `npm dist-tag add @cyberskill/umlimator@<version> latest` (using OIDC `dist-tag` support with npm >= `11.21.0` when `Allow npm dist-tag` is enabled on the Trusted Publisher, or `NPM_TOKEN` if provided).
   - Creates the GitHub Release from `RELEASE_NOTES.md` (`github-release`) and force-moves `v<major>` (`update-floating-tag`) when publishing to `latest` — using `secrets.FLOATING_TAG_TOKEN` when configured, or emitting a `::warning::` with the one-line OrganizationAdmin command if an org `lock-tags` ruleset blocks `GITHUB_TOKEN`.

## Releasing a new version

1. Run `node tools/bump-version.mjs --next` (or specify `<YYYY.M.INT>`).
2. Add the `## v<version>` section to `RELEASE_NOTES.md`.
3. Rebuild schemas/bundles if needed (`node tools/generate-schema.mjs && npm run build`) and verify `node tools/bump-version.mjs --check` and tests pass.
4. Merge to `main` via pull request and wait for `CI` (`check`) to pass.
5. Tag and push:
   ```bash
   git pull --ff-only origin main
   git tag v2026.12.3
   git push origin v2026.12.3
   ```
6. Approve the `npm-release` environment deployment in GitHub Actions. `publish.yml` publishes `@cyberskill/umlimator` with provenance, creates the GitHub Release, and updates `v2026`.

## Initial npm Trusted Publisher setup (one-time)

Because npmjs.com configures Trusted Publishers per existing package:

1. Bootstrap the package name once under the `@cyberskill` npm scope (e.g., `npm stage publish` creating stub `0.0.0-stage`).
2. On npmjs.com → `@cyberskill/umlimator` → **Settings → Trusted Publisher → GitHub Actions**:
   - **Organization or user**: `cyberskill-official`
   - **Repository**: `umlimator`
   - **Workflow filename**: `publish.yml`
   - **Environment name**: `npm-release`
   - Enable **Allow npm publish** (and optionally **Allow npm dist-tag** if promoting an existing pre-release via `workflow_dispatch` `promote_latest` without an `NPM_TOKEN` secret).
3. Push `git tag v2026.12.3 && git push origin v2026.12.3` and approve `npm-release` in GitHub Actions to publish `2026.12.3` with OIDC provenance (automatically setting/verifying `latest`).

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
