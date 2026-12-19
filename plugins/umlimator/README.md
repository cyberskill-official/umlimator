# umlimator Plugin for Claude

`umlimator` models software architecture, C4 maps, UML, SysML, BPMN, cloud infrastructure, security threat models, data pipelines, and systems engineering diagrams from one validated JSON model, rendering zero-dependency interactive HTML maps and SVG/PNG stills with deterministic layout checks.

## What Is Included

- **`map-repo` skill**: Discovers repositories, entry points, services, data stores, and trust boundaries to generate a layered, clickable C4 architecture map (`map.json`, `map.html`, and SVG/PNG stills) whose cards and lines cite the files and lines they come from, verifies layout geometry, and checks every citation against the code (`umlimator.py evidence`).
- **`enterprise-diagramming` skill**: Guides 187+ enterprise, UML, SysML, C4, BPMN, cloud, security, AI, data, and chart diagram types, architecture diagnostics, brand token theming, bidirectional I/O, and schema validation (`verify_model.py`).

## Install & Requirements

- **Claude Code CLI**: `claude plugin install umlimator --marketplace cyberskill-official/umlimator`
- **Every agent**: the skills run a local umlimator installation and never download one. They find it through `UMLIMATOR_HOME` (a umlimator checkout's folder, for example `export UMLIMATOR_HOME=~/umlimator`), `UMLIMATOR_CLI_CACHE`, or `umlimator` on `PATH`, and nowhere else: never by where the skill's own files lie.
- **Other agents that read Agent Skills folders**: copy `skills/map-repo` and `skills/enterprise-diagramming` into the folder your agent reads skills from (its documentation names it), and set `UMLIMATOR_HOME` to a local umlimator checkout. Details: https://umlimator.cyberskill.world/use/mcp.html#other-agents
- **Claude.ai / Desktop / Team**: Install from the directory or upload the `.plugin`/`.zip` archive from GitHub Releases. Running local `render`, `check`, and `stills` CLI commands requires Python 3.9+, `git`, and Google Chrome or Chromium.

## Resources

- **Documentation**: https://umlimator.cyberskill.world/
- **Repository**: https://github.com/cyberskill-official/umlimator
- **License**: MIT
