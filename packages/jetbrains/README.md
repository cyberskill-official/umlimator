# `umlimator-jetbrains`

JetBrains IntelliJ Platform plugin scaffold with an offline JCEF diagram preview tool window, live VFS/editor file listener, and click-to-source navigation for `.umlimator` and `.umlimator.json` models.

## Build

```bash
./gradlew buildPlugin
```

## Architecture

- `UmlimatorToolWindowFactory.kt`: Embeds a `JBCefBrowser` tool window on the right dock, listens to `FileEditorManagerListener` and `VirtualFileManager.VFS_CHANGES`, and bridges node clicks back to `OpenFileDescriptor` via `JBCefJSQuery`.
- Offline & CSP-enforced: `connect-src 'none'` ensures zero external network access inside the JCEF preview.
