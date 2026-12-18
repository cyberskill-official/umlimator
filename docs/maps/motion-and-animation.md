---
title: Motion, animation & skins
description: Semantic motion archetypes, 13 interactive runtime controls, 6 editorial skins, smooth 30 fps video/APNG export, and reduced-motion accessibility in umlimator.
---

# Motion, animation & skins

Umlimator does not layer generic UI bounce on top of static boxes. Every registered diagram type carries semantic motion metadata (`MOTION_ARCHETYPES` and `CONTROLS_FOR_TYPE` in `src/core/registry.js`), paired with 6 editorial visual skins (`EDITORIAL_SKINS` in `src/canvas/styles.js`) and deterministic virtual-clock rendering for 30 fps video export.

<MotionShowcase :compact="false" />

## Semantic motion archetypes

Every diagram view resolves its default archetype from the view's `diagram` identifier via `archetypeFor(diagram)` (`defaultMotionFor(diagram)` returns `{ archetype, controls }`).

| Archetype | Visual semantics | Representative diagram types |
|---|---|---|
| `packet-flow` | Continuous directional packets and animated flow dashes along conduits | `map`, `c4.*`, `aws`, `gcp`, `azure`, `ai.agent-graph`, `ai.rag-pipeline`, `chart.sankey`, `chart.alluvial`, `sec.threat-model`, `data.lineage` |
| `sequence-cascade` | Staggered chronological reveal across lifelines, protocol fields, or network layers | `uml.sequence`, `uml.communication`, `c4.dynamic`, `sec.auth-flow`, `ai.nn-arch`, `tech.packet`, `sysml2.sequence` |
| `state-transition` | Token handoffs and active state pulses across discrete states and gateways | `uml.state-machine`, `uml.activity`, `bpmn`, `flowchart`, `cs.automata`, `cs.statechart`, `proc.petri-net`, `ind.ladder`, `math.markov` |
| `timeline-sweep` | Playhead sweep lighting milestones, bars, and traces along a time axis | `ops.gantt`, `ops.schedule-network`, `ed.timeline`, `uml.timing`, `ea.arch-delta`, `tech.git-graph`, `lean.vsm`, `chart.candlestick` |
| `loop-circulation` | Closed circular feedback glow for reinforcing and balancing loops | `strat.causal-loop`, `sys.stock-flow`, `sci.sbgn`, `ops.kanban` |
| `data-morph` | Quantitative scale morphing, baseline comparisons, and Wardley evolution | `chart.bar`, `chart.line`, `chart.bullet`, `chart.slope`, `ai.eval-chart`, `ai.context-budget`, `strat.wardley`, `ea.rbac-matrix` |
| `hierarchy-unfold` | Structured branching expansion from roots to leaves or containment boxes | `org.chart`, `org.tree`, `mindmap`, `uml.package`, `sysml.block-definition`, `sysml2.general`, `sec.attack-tree`, `data.dimensional` |
| `topology-pulse` | Epicenter blast rings, neighborhood emphasis, and isometric part offsets | `devops.blast-radius`, `devops.telemetry`, `cloud.cncf`, `sci.exploded`, `sci.axonometric`, `uml.class`, `er`, `sci.network-graph` |

## Interactive runtime controls

When a diagram type registers controls in `CONTROLS_FOR_TYPE`, `render()` automatically mounts a contextual `.um-motion-ctl` control bar inside the canvas stage (except in static `#check` / `#still` export snapshots).

### Domain-specific controls (10)

| Control ID | Registered types | What it drives |
|---|---|---|
| `arch-delta` | `ea.arch-delta` | Scrubber switching / interpolating between decommissioned (`before`) and introduced (`after`) architecture states |
| `wardley-evolve` | `strat.wardley` | Evolution scrubber demonstrating component commodity movement with inertia damping |
| `explode` | `sci.exploded` | Assembly explosion slider separating isometric subsystem parts along their centerline axis |
| `playhead` | `ops.gantt`, `ed.timeline`, `tech.wavedrom`, `uml.timing` | Scrubbable horizontal time playhead across bars, milestones, and signal states |
| `critical-path` | `ops.schedule-network` | Toggle isolating the zero-slack critical path across tasks |
| `simulate` | `uml.state-machine` | Step-through state simulation highlighting active states and outgoing transitions |
| `replay` | `tech.git-graph` | Commit history replay across branches and merges |
| `attack-sim` | `sec.threat-model` | Live attack-path animation along exposed trust boundaries and threat vectors |
| `continuity` | `tech.wireviz` | Signal continuity pulse across harness connectors and cable cores |
| `crosshair` | `ea.rbac-matrix`, `chart.heatmap` | Synchronized row + column hover and focus crosshair across dense matrix cells |

### Generic simulation controls (3)

Across 30 Phase 4 diagram types, `CONTROLS_FOR_TYPE` mounts composable simulation toggles:

- **`trace`**: Animates active traversal along edges (`ai.agent-graph`, `ai.rag-pipeline`, `fin.fund-flow`, `devops.traffic-mesh`, `devops.blast-radius`, `sec.attack-tree`, `sec.attack-matrix`, `sec.auth-flow`, `sec.privacy-flow`, `data.lineage`, `data.query-plan`, `cs.automata`, `cs.railroad`, `math.markov`).
- **`fault`**: Propagates failure alerts across dependent paths and breakers (`sys.queuing`, `dist.consensus`, `devops.telemetry`, `devops.blast-radius`, `rel.fault-tree`, `sec.bowtie`, `rel.event-tree`, `ind.pid`, `ind.fluid`).
- **`compare`**: Compares baseline and target states or model variants (`ai.context-budget`, `ai.eval-chart`, `lean.vsm`, `chart.bullet`, `chart.slope`, `chart.bump`, `chart.dumbbell`, `strat.feature-matrix`).

Note that `devops.blast-radius` registers both `trace` and `fault` together (`['trace', 'fault']`).

## 6 editorial skins

Every skin swaps `--um-*` surface, typography, filter, and contrast tokens without changing model geometry or coordinates:

| Skin ID | Visual style | Typical use |
|---|---|---|
| `editorial-light` | Crisp paper light canvas with high-contrast ink borders | Documentation sites, RFC specs, print reviews |
| `editorial-dark` | Deep slate canvas tuned for dark interfaces and dashboards | Engineering consoles, dark-mode docs |
| `executive-slide` | Saturated presentation palette with bold hierarchy | Executive reviews, `16:9` PPTX exports |
| `sketchy-handdrawn` | Deterministic SVG turbulence filter (`#um-sketch`) + FNV-1a polyline wobble | Early design discussions, whiteboard workshops |
| `terminal-cli` | Monospace phosphor-inspired dark palette | CLI tools, SRE runbooks, developer blogs |
| `blueprint-cad` | Technical drafting grid aesthetic with high-precision hairlines | Systems engineering, SysML v2, P&ID, floorplans |

Apply a skin declaratively in the model or view (`schemaVersion: 3`), in the URL hash (`#skin=blueprint-cad`), or dynamically via `render()` and the map handle:

```js
import { render } from '@cyberskill/umlimator/all';
import '@cyberskill/umlimator/theme.css';

const map = render(document.getElementById('stage'), model, {
  skin: 'blueprint-cad',
  minimap: true,
});

// Change skin, flow, or motion speed at runtime:
map.skin = 'sketchy-handdrawn';
map.speed = 1.5;   // accepted range: 0.25 to 4 (null resets to model.motion.speed)
map.flow = true;   // toggle edge flow lines & particles (keyboard shortcut: F)
```

## Model & runtime motion configuration

You can set the default motion speed inside the model JSON (`"motion": { "speed": 1.5 }`), override it via URL fragment (`#speed=1.5`), or drive multi-step camera/tour walkthroughs programmatically via `map.play(storyId)`, `map.tour(nodeIds)`, `map.overlay(name, layer)`, and `map.replay(otlpSpans)`. See [Stories, lenses and live data](./stories-lenses-live.md) and [API overview](../api/render.md).

## Opening a view

When a map view is first shown, and when the reader moves to another map view, the view opens in about 900 ms at speed 1: its boxes and lanes fade in, then its cards in flow order (along the view's `tour` when it has one, else column by column from the left), then each line draws itself in from its later end's card, then its label. The usual flow along the lines carries on from there. The motion speed scales it: at `speed: 2` it takes about 450 ms.

It is opacity and a line's dash only, so nothing moves: a host that reads a card's position right after `render()` or `setView()` reads where it stays. It does not play on a redraw (an edit, `update()`, a theme change or a resize), under reduced motion, in a still or a check (`#still`, `#check`), in an export (`toSVG()` and the files draw the picture at rest, even mid-opening), or in `umlimator.py record`, whose frames come from its own clock. Typed views (UML, BPMN...) keep their own entrances, which follow the same rule: they play when the view is first shown or moved to, not on a redraw.

An author turns it off in the model, for map and typed views alike (a recording still plays a typed view's entrance, as its frames show it):

```json
"motion": { "intro": false }
```

`validate()` warns on an `intro` that is not `true` or `false`, and ignores it.

## Card names when zoomed out

Zoom works on the whole picture, so a card's 13 px name is about 5 px on screen when a large map is fitted to the window. When a map card's name would fall under about 9 px on screen (below 69% zoom), each card shows its name alone, centred in its body and about 10.5 px on screen, wrapped onto two lines where that makes it larger: as large as the card's body holds, never past its edges. The card's mark, sub-line, chips, tabs and badges give way while it does; a card's step number leads its name, and a line's step number stays; cards and lines stay where they are. Zooming back in past 76% brings the card back as drawn (two thresholds, so a zoom resting near one does not flicker).

A card whose body cannot hold its name at 13 px keeps it as drawn. Stills, checks, exports and recordings always draw the cards as they are at 100%. Typed views and line labels are unchanged.

## Smooth 30 fps Video, APNG, PPTX & OG export

`umlimator.py record` uses a deterministic headless Chromium CDP virtual clock (`window.__umSeek(at)` for `at ∈ [0, 1]`) so exported frames are jitter-free regardless of host CPU load:

```bash
# Smooth 30 fps APNG (plays inline in browsers & GitHub READMEs)
python3 umlimator.py record page.html --story showcase --smooth --fps 30 --out showcase.png

# 1080p MP4 or WebM video (requires ffmpeg on PATH; without it record exits 1 and writes nothing)
python3 umlimator.py record page.html --story showcase --smooth --fps 30 --size 1920x1080 --out showcase.mp4
python3 umlimator.py record page.html --story showcase --smooth --fps 30 --format webm --out showcase.webm

# No ffmpeg: write showcase.png (APNG) and showcase.zip (frames) instead, and exit 0
python3 umlimator.py record page.html --story showcase --smooth --fallback-bundle --out showcase.mp4

# 16:9 PowerPoint deck or 1200x630 Open Graph preview card
python3 umlimator.py record page.html --format pptx --views overview,context,containers --out deck.pptx
python3 umlimator.py record page.html --format og --view overview --theme dark --out og-card.png
```

## Reduced motion & accessibility

Umlimator checks `(prefers-reduced-motion: reduce)` inside `render()` and `styles.js`:

- Continuous edge flow particles, tour dot travel, WAAPI entrances, and node glow pulses automatically stop under reduced motion (`handle.motion === 'reduced'`).
- Interactive tours fall back to static numbered highlight rings and screen-reader live-region announcements (`"Tour: A -> B"`).
- Story captions, keyboard stepping (`ArrowLeft` / `ArrowRight` / `PageDown` / `Escape`), and duration timing continue to work predictably at every `speed`.
