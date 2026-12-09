---
title: What umlimator is
titleTemplate: umlimator, architecture maps and diagrams from one JSON model
description: Layered architecture maps and 187 diagram types you can click through, from one JSON model.
---

# What umlimator is

umlimator draws layered architecture maps you can click through, and 187 diagram types across 181 type pages (12 unified domains), from one JSON model (`schemaVersion: 3`): UML's 14 and its information flow diagram, SysML v1.7's four & SysML v2, C4, entity-relationship, flowchart, data flow, BPMN, mindmaps, AWS, Google Cloud and Azure architecture diagrams, plus 19 modular packs (`ea`, `sec`, `data`, `charts`, `charts2`, `ops`, `strategy`, `org`, `tech`, `sci`, `sysml2`, `ai`, `fin`, `cloudext`, `devops`, `proc`, `ux`, `cs`, `hw`, including the backward-compatible `strat.loop-venn-pyramid` alias). One model drives all of it:

- an ES module with no dependencies and no build step, that any page embeds with `render()` or the `<umlimator-map>` element;
- a CLI that writes a self-contained HTML page, still pictures (SVG, PNG) and a PDF, and checks the layout;
- a GitHub Action that posts what a pull request changes in your maps, and an MCP server for AI assistants.

The layout is automatic: you name what is connected, umlimator places the cards and routes the lines, and the same model always gives the same picture.

## A live atlas

This is the Umlimator atlas, umlimator's own model, drawn on this page by `<umlimator-map>`. Click a card to select it, and open a stacked card to go one level down. [Open it full size](/examples/umlimator-atlas.html), or read [its page](./atlas/umlimator.md).

```umlimator
src: /umlimator/examples/umlimator-atlas.json
minimap: true
wheel: ctrl
height: 520
```

## How these docs read

The sidebar runs in reading order.

| Part | What it covers |
|---|---|
| Start | this page, [Install](./start/install.md), and [A first diagram](./start/first-diagram.md): a first model and a map in a page |
| [Diagrams](./types/index.md) | all 187 diagram types across 181 type pages (12 domains), each with a live example, checklist, how to write it, and conformance notes |
| Maps and atlases | [the model](./maps/model.md), [views and layers](./maps/views-and-layers.md), [stories, lenses and live data](./maps/stories-lenses-live.md), then [the atlases](./atlas/index.md): whole businesses in one model each, the Bookshop's overview the map's showcase |
| Use it | the [command line](./use/cli.md), [embedding](./use/embedding.md), [the standalone page](./use/standalone-page.md), the [MCP server](./use/mcp.md), the [GitHub Action](./use/github-action.md), [import and export](./use/import-export.md), [icon packs](./use/icon-packs.md) and [editing](./use/editing.md) |
| Reference | the [API](./api/index.md): every export, its options and its events, the [changelog](./changelog.md), and the [release process](./releasing.md) |
| Compliance & governance | [SOC 2 Type II](./compliance/SOC2_TYPE_II.md), [ISO/IEC 27001:2022](./compliance/ISO_27001_2022.md), [ISO/IEC 42001](./compliance/ISO_42001.md), and [LTS & licensing](./compliance/LTS_POLICY.md) |

## Support

umlimator is free and MIT licensed. It is not affiliated with, endorsed by or sponsored by Amazon Web Services, Google or Microsoft. Questions go to [GitHub Discussions](https://github.com/cyberskill-official/umlimator/discussions), and if it saves you time, you can support its development on [Buy Me a Coffee](https://buymeacoffee.com/cyberskill).
