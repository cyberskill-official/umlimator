# `umlimator-vscode`

VS Code Custom Text Editor, architecture diagnostics, click-to-source navigation, and local MCP bridge for `.umlimator` / `.umlimator.json` models.

## Features

- **Custom Text Editor (`umlimator.diagramEditor`)**: Live offline preview with strict Content-Security-Policy (`default-src 'none'`, nonce-scoped scripts/styles, zero external network calls).
- **Click-to-Source Navigation**: Clicking any card or element jumps directly to its JSON definition in the active model file.
- **Diagnostics**: Validates JSON syntax, `schemaVersion` (`<= 3`), duplicate node IDs, and dangling edge/view references.
- **MCP Bridge**: JSON-RPC 2.0 client helper for stdio and local HTTP/SSE Umlimator MCP servers.
