# Release support and licensing

## Licensing

Everything in this repository is released under the MIT License in [`LICENSE`](https://github.com/cyberskill-official/umlimator/blob/main/LICENSE). That covers the core library (`src/`, `lib/`), the Python CLI and MCP server (`umlimator*.py`), the GitHub Action, the plugins, every package under `packages/` (including `packages/hub`, `packages/collab` and `packages/policy`), and the deployment files under `deploy/`. There is no separate commercial or enterprise license.

## Supported versions

Security fixes go into the latest `YYYY.M.INT` release only. Older releases do not receive backported fixes, and there are no long-term support lines. Upgrade to the latest release to receive fixes.

## Security response

Report vulnerabilities privately as [`SECURITY.md`](https://github.com/cyberskill-official/umlimator/blob/main/SECURITY.md) describes. The targets there are the only response commitments the project makes:

| Response milestone | Target timeline |
|---|---|
| Acknowledgement | Within 3 working days |
| Assessment and severity triage | Within 10 working days |
| Fix or mitigation (high severity) | Within 30 days |
| Public security advisory | Published with the patched release |

Everything else, including questions, bug reports and feature requests, is handled on a best-effort basis, as [`SUPPORT.md`](https://github.com/cyberskill-official/umlimator/blob/main/SUPPORT.md) says.

## Compatibility

- `migrate()` reads `schemaVersion` 1, 2 and 3 models without loss, preserving manual layout `pins`, `nodeOverrides`, `stories`, `lenses` and `rules`.
- Breaking changes to the public exports of `@cyberskill/umlimator` are called out in `RELEASE_NOTES.md`.
- Releases are built by the supply-chain workflow, which publishes SBOMs, SHA-256 checksums and build provenance attestations.
