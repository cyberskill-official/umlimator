# umlimator Plugin for Claude

`umlimator` models software architecture, C4 maps, UML, SysML, BPMN, cloud infrastructure, security threat models, data pipelines, and systems engineering diagrams from one validated JSON model, rendering zero-dependency interactive HTML maps and SVG/PNG stills with deterministic layout checks.

## What Is Included

- **`map-repo` skill**: Discovers repositories, entry points, services, data stores, and trust boundaries to generate a layered, clickable C4 architecture map (`map.json`, `map.html`, and SVG/PNG stills) and verify layout geometry.
- **`enterprise-diagramming` skill**: Guides 187+ enterprise, UML, SysML, C4, BPMN, cloud, security, AI, data, and chart diagram types, architecture diagnostics, brand token theming, bidirectional I/O, and schema validation (`verify_model.py`).

## Install & Requirements

- **Claude Code CLI**: `/plugin install umlimator --marketplace cyberskill-official/umlimator`
- **Claude.ai / Desktop / Team**: Install from the directory or upload the `.plugin`/`.zip` archive from GitHub Releases. Running local `render`, `check`, and `stills` CLI commands requires Python 3.9+, `git`, and Google Chrome or Chromium.

## Resources

- **Documentation**: https://cyberskill-official.github.io/umlimator/
- **Repository**: https://github.com/cyberskill-official/umlimator
- **License**: MIT
