---
name: umlimator
description: Universal multi-agent entry skill for umlimator - codebase mapping, 187 enterprise/software/systems diagram types, architecture diagnostics, infrastructure/API sync, brand token theming, bidirectional I/O, offline HTML/MP4/PPTX/OG rendering, and stdio/HTTP MCP.
---

# umlimator Multi-Agent Skill Pack

`umlimator` models software, cloud, security, enterprise architecture, data pipelines, and systems engineering diagrams as single-source JSON (`schemaVersion: 3` or `2`), rendering zero-dependency offline `file://` HTML, SVG, APNG, 1080p MP4/WebM, 16:9 PPTX, and 1200x630 OG cards.

## Included Skills

1. **Repository Mapping (`plugins/umlimator/skills/map-repo/SKILL.md`)** - Discover a repository's runtime entry points, services, data stores, and trust boundaries, then produce a grounded `schemaVersion` model.
2. **Enterprise Diagramming (`plugins/umlimator/skills/enterprise-diagramming/SKILL.md`)** - Full guide for all 187 diagram types across the modular packs, 6 editorial skins, `--grid`, `brand init`, `diagnose`, `sync`, bidirectional `import`/`export`, `record`, stdio & Streamable HTTP/SSE MCP, starter examples (`plugins/umlimator/skills/enterprise-diagramming/examples/*.json`), and `plugins/umlimator/skills/enterprise-diagramming/scripts/verify_model.py`.

## Offline Self-Check

Always validate generated or edited models before presenting them. The paths below start at this file's folder, the umlimator checkout: run them from there, or write the checkout's path in front of each and in place of the `.` of `UMLIMATOR_HOME=.`. Each skill folder also works copied on its own (into `.agents/skills/` or `.claude/skills/`), with its `scripts/cli.py` and `scripts/verify_model.py` found next to its `SKILL.md` and `UMLIMATOR_HOME` naming this checkout. Run from this checkout, the skills' scripts need `UMLIMATOR_HOME` too (the first line below sets it): they never run a `umlimator.py` because of where it lies, since a repository being worked on may only look like a umlimator checkout.

```bash
UMLIMATOR_HOME=. python3 plugins/umlimator/skills/enterprise-diagramming/scripts/verify_model.py model.json --strict
python3 umlimator.py diagnose model.json --format markdown
python3 umlimator.py render model.json --out diagram.html
python3 umlimator.py check diagram.html
```

`verify_model.py` and `render` print each problem with a `fix:` line under it that says what to change. `render` exits 1 when the model cannot be drawn; a model it draws exits 0 even with a broken rule, unless `--strict` is given, or the written page draws cards on top of each other or its layout check did not complete (exit 1, and the last line says which).

## Multi-Agent Integration

Compatible with **Claude Code**, **Codex CLI**, **Cursor**, **GitHub Copilot**, **Gemini CLI**, **Windsurf**, and **Zed**:

- **Stdio MCP (27 core tools, default)**:
  `python3 umlimator.py mcp model.json`
- **Stdio MCP with enterprise tools (31 tools: adds `diagnose`, `blast_radius`, `split_view`, `export_diagram`)**:
  `python3 umlimator.py mcp model.json --enterprise-tools`
- **Streamable HTTP / SSE MCP (localhost-guarded `/mcp`)**:
  `python3 umlimator.py mcp model.json --transport http --host 127.0.0.1 --mcp-port 8765`

### Agent Configuration Paths

| Agent | Configuration File | Connection Mode |
| :--- | :--- | :--- |
| **Claude Code** | `.mcp.json` or `~/.claude.json` (`plugins/umlimator`) | `stdio` or `http://127.0.0.1:8765/mcp` |
| **Codex CLI** | `~/.codex/config.toml` (`[mcp_servers.umlimator]`) | `stdio` or `http` |
| **Cursor** | `.cursor/mcp.json` | `stdio` or `http` |
| **GitHub Copilot** | `.vscode/mcp.json` (`servers.umlimator`) | `stdio` or `http` |
| **Gemini CLI** | `.gemini/settings.json` (`mcpServers.umlimator`) | `stdio` or `http` |
| **Windsurf** | `~/.codeium/windsurf/mcp_config.json` | `stdio` or `http` |
| **Zed** | `~/.config/zed/settings.json` (`context_servers.umlimator`) | `stdio` |

For detailed prompts, schema examples, and CLI reference, read `plugins/umlimator/skills/enterprise-diagramming/SKILL.md`.
