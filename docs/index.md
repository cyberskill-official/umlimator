---
layout: home
title: Universal Animated Diagramming Engine
titleTemplate: umlimator - 187 Registered Diagram Types, 12 Domains, Semantic Motion
description: Universal animated diagramming across 187 registered diagram types and 12 unified domains, driven from one deterministic JSON model.

hero:
  name: "umlimator"
  text: "Universal Animated Diagramming"
  tagline: "187 registered diagram types across 12 unified domains with 8 semantic motion archetypes, 13 interactive runtime controls, and 6 editorial skins, from one deterministic JSON model."
  actions:
    - theme: brand
      text: Get Started
      link: /start/install
    - theme: alt
      text: Explore 187 Diagrams
      link: /types/
    - theme: alt
      text: Motion Engine
      link: /maps/motion-and-animation
    - theme: alt
      text: Live Playground
      link: /examples/playground.html
      target: _self

features:
  - title: 187 Registered Types, 12 Unified Domains
    details: UML 2.5.1, SysML v1.7 & v2, C4, BPMN, ER, AI Agents, Cloud & DevOps, Security, Data Engineering, 29 BI Charts, Strategy, Hardware & Science.
  - title: 8 Semantic Motion Archetypes
    details: Packet flow, sequence cascade, state transition, timeline sweep, loop circulation, data morph, hierarchy unfold, and topology pulse, with reduced-motion support.
  - title: Zero-Dependency ESM + Skins
    details: Modular ES modules (maps from 339 kB gzip, every type 1.83 MB gzip), the &lt;umlimator-map&gt; custom element for any framework, Canvas level-of-detail rendering (a 5,000-node view in about half a second), and 6 built-in editorial skins.
  - title: Multi-View Atlases, Video & PR Diffs
    details: Interactive drill-down atlases, stories, OTLP replay overlays, 30 fps APNG/MP4/WebM/PPTX export, vector PDFs, and automated PR diff comments.
---

<div class="um-home-sections">

<HomeHeroStage />

<DomainBento />

<MotionShowcase :compact="true" />

<section class="um-home-block" aria-label="Universal architecture statement and surfaces">
  <h2>One Model, Every Engineering Surface</h2>
  <p class="um-section-lead">
    One JSON model powers all <strong>187 registered diagram types across 12 unified domains</strong>: UML's 14 and its information flow diagram, SysML v1.7 &amp; v2, C4, ER, DFD, flowchart, BPMN, mindmaps, cloud providers, AI workflows, security trees, 29 BI charts, CS automata, schematics, and biological/3D pathways, deterministically in the browser, Node, CI, and AI assistants.
  </p>

  <div class="um-surface-grid">
    <div class="um-surface-card">
      <h3>Web &amp; Framework Modules</h3>
      <p>Zero-dependency ES modules (<code>@cyberskill/umlimator</code>, <code>/all</code>, <code>&lt;umlimator-map&gt;</code>) which any framework can use; React, Vue and Svelte need no wrapper package (<a href="/use/embedding.html#in-react-vue-and-svelte">recipes</a>).</p>
      <pre tabindex="0"><code>npm install @cyberskill/umlimator</code></pre>
    </div>
    <div class="um-surface-card">
      <h3>CLI, Stills, PDF &amp; 30 fps Video</h3>
      <p>Generate self-contained offline HTML viewers, vector SVGs, print-ready PDFs, and smooth APNG/MP4/WebM/PPTX recordings.</p>
      <pre tabindex="0"><code>python3 umlimator.py record page.html --story s --smooth --fps 30 --out demo.mp4</code></pre>
    </div>
    <div class="um-surface-card">
      <h3>GitHub Action &amp; CI Rules</h3>
      <p>Post visual PR diffs directly on pull requests, run architectural rule assertions (<code>check()</code>), and detect SPOFs (<code>diagnose()</code>).</p>
      <pre tabindex="0"><code>uses: cyberskill-official/umlimator@v2026</code></pre>
    </div>
    <div class="um-surface-card">
      <h3>MCP Server &amp; Claude Plugin</h3>
      <p>Let coding agents inspect paths, replay traces, generate C4 atlases via <code>map-repo</code>, and apply validated edits live in your browser.</p>
      <pre tabindex="0"><code>claude mcp add umlimator -- python3 umlimator.py mcp model.json</code></pre>
    </div>
  </div>
</section>

<section class="um-home-block" aria-label="Live interactive Umlimator atlas">
  <h2>Self-Documenting Multi-View Atlas</h2>
  <p class="um-section-lead">
    Every atlas opens on an interactive map uniting multiple diagram notations in one shared model. Click any card in the Umlimator atlas below or drill down into its sequence, component, package, and state-machine layers (<a href="/examples/umlimator-atlas.html" target="_self">open full screen</a> or read <a href="/atlas/umlimator.html">its atlas page</a>).
  </p>

<a class="um-skip" href="#after-atlas">Skip the atlas diagram</a>

```umlimator
src: /examples/umlimator-atlas.json
minimap: true
wheel: ctrl
height: 500
```

<span id="after-atlas"></span>

</section>

<section class="um-home-block" aria-label="Documentation navigation and support">
  <h2>Documentation Roadmap</h2>
  <p class="um-section-lead">
    The sidebar follows reading order across installation, diagram specs, motion authoring, CLI workflows, API contracts, and enterprise governance.
  </p>

| Section | What it covers |
|---|---|
| Start | This page, [Install](./start/install.md), and [A first diagram](./start/first-diagram.md): packages and a working model in two minutes |
| [Diagrams](./types/index.md) | Interactive searchable catalog of all 187 registered diagram types (`181` pages across 12 domains), each page ending with a conformance note on what is drawn and what is left out |
| [Motion &amp; Skins](./maps/motion-and-animation.md) | All 8 semantic motion archetypes, 13 runtime controls, 6 editorial skins, and 30 fps smooth video export |
| Maps &amp; Atlases | [The model](./maps/model.md), [Views and layers](./maps/views-and-layers.md), [Stories, lenses &amp; live data](./maps/stories-lenses-live.md), and [Atlases](./atlas/index.md) |
| Use it | [Command line](./use/cli.md), [Embedding](./use/embedding.md), [Standalone page](./use/standalone-page.md), [MCP server](./use/mcp.md), [GitHub Action](./use/github-action.md), [Code evidence](./use/code-evidence.md), [Import &amp; export](./use/import-export.md), [Icon packs](./use/icon-packs.md), [Editing](./use/editing.md) |
| Reference | [API overview](./api/index.md), [render()](./api/render.md), [Typed diagrams](./api/typed-diagrams.md), [Changelog](./changelog.md), [Releasing](./releasing.md) |
| Compliance &amp; Governance | Control mappings (not certifications) to [SOC 2](./compliance/SOC2_TYPE_II.md), [ISO/IEC 27001:2022](./compliance/ISO_27001_2022.md) and [ISO/IEC 42001](./compliance/ISO_42001.md), [release support &amp; licensing](./compliance/LTS_POLICY.md) |

  <p class="um-section-lead um-section-note">
    <strong>Open Source &amp; Neutral:</strong> umlimator is MIT licensed and not affiliated with, endorsed by, or sponsored by Amazon Web Services, Google, or Microsoft. Questions go to <a href="https://github.com/cyberskill-official/umlimator/discussions">GitHub Discussions</a>, and if umlimator saves you time, you can support it on <a href="https://buymeacoffee.com/cyberskill">Buy Me a Coffee</a>.
  </p>
</section>

</div>
