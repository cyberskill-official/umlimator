# Competitive benchmark snapshot, 2026-12-16

Machine: Darwin 27.2.0 arm64 (10 cores, 32 GB), Node v24.20.0, Chrome 159.0.8154.59. umlimator 2026.12.6. Written by `node bench/competitive/snapshot.mjs` from report.mjs's output; see README.md.

Measured on Darwin 27.2.0 arm64 (10 cores, 32 GB), Node v24.20.0, Chrome 159.0.8154.59; last run 2026-12-16T08:15:20.175Z.

## Tools

| Tool | Version | Role | Configuration | Artifact |
|---|---|---|---|---|
| umlimator | 2026.12.6 | direct | map model (no schemaVersion), every node kind "backend", containers for groups (nested by parent); CLI render --no-check; page set to 1:1 zoom before extraction | html |
| umlimator-screen | 2026.12.6 | direct | map model (no schemaVersion), every node kind "backend", containers for groups (nested by parent); CLI render --no-check; page set to 1:1 zoom before extraction; the view sets density "compact" and aspect "screen" (both opt-in) | html |
| archify | 3.3.5 (git 3383334) | direct | architecture IR, layout.mode "auto" (no positions), every component type "backend", every boundary kind "region", quality showcase, default theme/preset/legend; CLI `render` (no browser gate); update check disabled; offline | html |
| archify-standard | 3.3.5 (git 3383334) | direct | architecture IR, layout.mode "auto" (no positions), every component type "backend", every boundary kind "region", quality standard, default theme/preset/legend; CLI `render` (no browser gate); update check disabled; offline | html |
| mermaid | 12.4.1 | direct | mermaid 12.4.1 via @mermaid-js/mermaid-cli 12.2.0, puppeteer 25.19.0 driving the system Chrome; flowchart, no config at all (in this version the default layout is ELK, bundled), default theme, fonts embedded (mmdc default), maxEdges 500 and maxTextSize 50000 left at default | svg |
| d2 | 0.11.0 | direct | official release binary, --layout dagre (the default engine), default theme, no sketch; direction from the hint | svg |
| d2-elk | 0.11.0 | direct | official release binary, --layout elk (bundled ELK, layered), default theme, no sketch; direction from the hint | svg |
| graphviz | 16.1.2 | direct | WASM build @hpcc-js/wasm-graphviz 1.32.1 (no native dot, no pango/cairo), layout dot, -Tsvg, rankdir from the hint, node [shape=box], groups as clusters, everything else default | svg |
| likec4 | 1.61.1 | direct | likec4 build --output-single-file (bundled Graphviz WASM); one element kind; one view `index` = include * + every top-level group.**; autoLayout from the direction hint; default theme | html |
| mermaid-dagre | 12.4.1 | direct | mermaid 12.4.1 via @mermaid-js/mermaid-cli 12.2.0, puppeteer 25.19.0 driving the system Chrome; flowchart, frontmatter config.layout: dagre (NOT this version's default, which is ELK), default theme, fonts embedded, maxEdges 500 and maxTextSize 50000 left at default | svg |
| graphviz-native | 16.1.2 | direct | official Graphviz build for Ubuntu 24.04 (cmake .deb) in a container (linux/amd64; emulated on arm64), pango/cairo text measurement, fonts-liberation + fonts-noto-cjk; dot -Tsvg; same DOT as graphviz (rankdir from the hint, node [shape=box], groups as clusters); time includes container start | svg |
| plantuml | 1.2026.10 | direct | official image plantuml/plantuml 1.2026.10 (Java 21, bundled Graphviz 14.0.1 for layout); component diagram: every node a `component`, groups as nested `package`, `left to right direction` from the hint; default skin; -tsvg -pipe; time includes container start | svg |

## Score per task (0-100; P = passes the "usable as delivered" criterion)

| Task | nodes/edges | umlimator | umlimator-screen | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre | graphviz-native | plantuml |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s8 | 8/10 | 99.9 P | 99.9 P | 99.5 P | 100.0 P | 99.9 P | 100.0 P | 100.0 P | 100.0 P | 98.3 | 99.1 | 100.0 P | 100.0 P |
| s16 | 16/24 | 96.3 P | 96.5 P | 90.7 P | 90.1 P | 96.7 P | 93.9 | 96.3 P | 97.5 P | 95.4 P | 93.1 | 97.5 P | 97.5 P |
| m30 | 30/48 | 93.7 P | 95.6 P | 92.1 P | 92.1 P | 94.2 P | 94.5 | 93.5 P | 95.6 P | 93.8 P | 93.3 | 95.6 P | 94.6 P |
| l60 | 60/110 | 91.2 P | 90.8 P | 0 (exit 1) | 0 (exit 1) | 91.3 P | 90.4 | 91.5 P | 92.3 P | 82.5 | 89.5 | 92.3 P | 90.5 P |
| l120 | 120/220 | 89.9 P | 89.8 P | 0 (exit 1) | 0 (exit 1) | 89.6 P | 86.4 | 89.2 P | 89.8 P | 83.5 | 84.0 | 89.8 P | 89.8 P |
| xl300 | 300/520 | 89.7 P | 89.8 P | 0 (exit 1) | 0 (exit 1) | 0 (exit 1) | 81.1 | 87.2 | 87.7 | 0 (exit 1) | 0 (exit 1) | 0 (exit 1) | 87.8 |
| home_umlimator | 26/44 | 93.2 P | 94.2 P | 0 (exit 1) | 0 (exit 1) | 94.2 P | 94.2 | 92.6 P | 96.0 P | 92.5 P | 92.9 | 96.0 P | 96.0 P |
| home_archify | 12/12 | 99.1 P | 99.9 P | 99.2 P | 100.0 P | 99.1 P | 99.5 P | 99.2 P | 99.5 P | 98.3 P | 99.5 P | 99.5 P | 97.9 |
| e_cycles | 12/20 | 97.6 P | 99.9 P | 98.8 P | 97.9 P | 99.0 P | 99.9 P | 99.6 P | 100.0 P | 93.0 | 99.6 P | 100.0 P | 100.0 P |
| e_labels | 10/12 | 97.0 P | 99.9 P | 0 (exit 1) | 0 (exit 1) | 98.5 P | 96.5 P | 96.6 P | 99.4 | 98.3 P | 99.3 P | 99.8 P | 98.1 P |
| e_disconnected | 14/10 | 100.0 P | 100.0 P | 100.0 P | 99.9 P | 99.9 P | 100.0 P | 100.0 P | 100.0 P | 99.5 P | 100.0 P | 100.0 P | 100.0 P |
| e_hub | 25/28 | 98.9 P | 99.7 P | 0 (exit 1) | 93.7 P | 98.8 P | 92.3 | 99.5 P | 99.1 P | 95.7 P | 92.4 | 99.1 P | 99.1 P |
| e_nested | 12/14 | 97.1 P | 99.4 P | 0 (exit 1) | 96.6 P | 96.6 P | 99.5 P | 97.1 P | 99.5 P | 98.9 P | 98.5 | 99.5 P | 99.5 P |

## Mean score and passes per block

| Block | umlimator | umlimator-screen | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre | graphviz-native | plantuml |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Scale ladder (6) | 93.4 (6/6 pass) | 93.7 (6/6 pass) | 47.0 (3/6 pass) | 47.0 (3/6 pass) | 78.6 (5/6 pass) | 91.0 (1/6 pass) | 93.0 (5/6 pass) | 93.8 (5/6 pass) | 75.6 (2/6 pass) | 76.5 (0/6 pass) | 79.2 (5/6 pass) | 93.4 (5/6 pass) |
| Home and away (2) | 96.2 (2/2 pass) | 97.1 (2/2 pass) | 49.6 (1/2 pass) | 50.0 (1/2 pass) | 96.7 (2/2 pass) | 96.8 (1/2 pass) | 95.9 (2/2 pass) | 97.7 (2/2 pass) | 95.4 (2/2 pass) | 96.2 (1/2 pass) | 97.7 (2/2 pass) | 96.9 (1/2 pass) |
| Edge cases (5) | 98.1 (5/5 pass) | 99.8 (5/5 pass) | 39.7 (2/5 pass) | 77.6 (4/5 pass) | 98.6 (5/5 pass) | 97.7 (4/5 pass) | 98.6 (5/5 pass) | 99.6 (4/5 pass) | 97.1 (4/5 pass) | 98.0 (3/5 pass) | 99.7 (5/5 pass) | 99.3 (5/5 pass) |
| All graph tasks (13) | 95.7 (13/13) | 96.6 (13/13) | 44.6 (6/13) | 59.2 (8/13) | 89.1 (12/13) | 94.5 (6/13) | 95.6 (12/13) | 96.6 (11/13) | 86.9 (8/13) | 87.8 (4/13) | 89.9 (12/13) | 96.2 (11/13) |

## Fidelity F and what was drawn (nodes, edges, edge labels, group membership; ph = phantom nodes+edges)

| Task | umlimator | umlimator-screen | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre | graphviz-native | plantuml |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s8 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 |
| s16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 97.4: n 16/16 e 23/24 l 15/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 |
| m30 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 |
| l60 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 | exit 1 | exit 1 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 | 99.6: n 60/60 e 109/110 l 65/65 g 56/56 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 | 85.0: n 60/60 e 110/110 l 0/65 g 56/56 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 |
| l120 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | exit 1 | exit 1 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | 85.0: n 120/120 e 220/220 l 0/128 g 112/112 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 |
| xl300 | 100.0: n 300/300 e 520/520 l 315/315 g 270/270 | 100.0: n 300/300 e 520/520 l 315/315 g 270/270 | exit 1 | exit 1 | exit 1 | 99.9: n 300/300 e 519/520 l 314/315 g 270/270 | 100.0: n 300/300 e 520/520 l 315/315 g 270/270 | 98.1: n 300/300 e 516/520 l 312/315 g 251/270 | exit 1 | exit 1 | exit 1 | 98.1: n 300/300 e 517/520 l 313/315 g 249/270 |
| home_umlimator | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | exit 1 | exit 1 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 |
| home_archify | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 96.0: n 12/12 e 12/12 l 10/10 g 11/11 ph 1+0 |
| e_cycles | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 87.3: n 12/12 e 16/20 l 13/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 |
| e_labels | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | exit 1 | exit 1 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 |
| e_disconnected | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 |
| e_hub | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | exit 1 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 |
| e_nested | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | exit 1 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 |

## Readability R and raw defects (ov = overlapping node pairs, th = lines through a box, x = crossings, cl = label clashes, fit = label px when fitted to 1920x1080, size in px)

| Task | umlimator | umlimator-screen | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre | graphviz-native | plantuml |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s8 | 99.7: ov 0 th 0 x 0 cl 0 fit 12.25px, 2038x278 | 99.6: ov 0 th 0 x 0 cl 0 fit 16px, 1801x278 | 99.9: ov 0 th 0 x 0 cl 0 fit 12.1px, 755x666 | 99.9: ov 0 th 0 x 0 cl 0 fit 12.1px, 755x666 | 99.8: ov 0 th 0 x 0 cl 0 fit 11.96px, 2247x247 | 100.0: ov 0 th 0 x 0 cl 0 fit 16px, 1614x580 | 99.9: ov 0 th 0 x 0 cl 0 fit 13.36px, 2299x301 | 100.0: ov 0 th 0 x 0 cl 0 fit 18.67px, 1087x474 | 96.4: ov 0 th 0 x 1 cl 2 fit 19.2px, 1871x1057 | 97.5: ov 0 th 1 x 0 cl 0 fit 14px, 1419x503 | 100.0: ov 0 th 0 x 0 cl 0 fit 18.67px, 1063x472 | 100.0: ov 0 th 0 x 0 cl 0 fit 14px, 1165x494 |
| s16 | 90.3: ov 0 th 0 x 9 cl 0 fit 10.38px, 2406x554 | 91.2: ov 0 th 0 x 15 cl 0 fit 15.2px, 2021x574 | 93.0: ov 0 th 0 x 12 cl 0 fit 12px, 888x914 | 93.0: ov 0 th 0 x 12 cl 0 fit 12px, 888x914 | 90.6: ov 0 th 0 x 7 cl 0 fit 9.44px, 2849x579 | 85.5: ov 0 th 5 x 19 cl 1 fit 13.96px, 2201x1201 | 89.4: ov 0 th 0 x 7 cl 0 fit 8.69px, 3534x747 | 92.9: ov 0 th 0 x 13 cl 0 fit 18.67px, 1612x654 | 88.5: ov 0 th 0 x 11 cl 0 fit 9.18px, 3431x2259 | 80.2: ov 0 th 11 x 17 cl 0 fit 14px, 1896x1029 | 92.9: ov 0 th 0 x 13 cl 0 fit 18.67px, 1576x653 | 92.9: ov 0 th 0 x 13 cl 0 fit 14px, 1736x712 |
| m30 | 82.0: ov 0 th 0 x 38 cl 0 fit 6.67px, 3743x816 | 87.3: ov 0 th 0 x 41 cl 0 fit 10.1px, 3042x800 | 77.6: ov 0 th 0 x 86 cl 0 fit 6.42px, 1120x2020 | 77.5: ov 0 th 0 x 86 cl 0 fit 6.42px, 1136x2020 | 83.5: ov 0 th 0 x 21 cl 0 fit 5.35px, 5020x940 | 84.3: ov 0 th 7 x 42 cl 0 fit 10.38px, 2960x1532 | 81.6: ov 0 th 0 x 31 cl 0 fit 4.71px, 6521x1209 | 87.3: ov 0 th 0 x 75 cl 0 fit 14.87px, 2411x899 | 82.2: ov 0 th 0 x 35 cl 0 fit 6.44px, 4559x3219 | 80.8: ov 0 th 10 x 44 cl 0 fit 9.39px, 2514x1610 | 87.3: ov 0 th 0 x 75 cl 0 fit 15.21px, 2357x885 | 84.5: ov 0 th 0 x 75 cl 0 fit 10.31px, 2607x1027 |
| l60 | 75.0: ov 0 th 0 x 266 cl 0 fit 4.11px, 6076x1378 | 75.3: ov 0 th 0 x 249 cl 0 fit 6px, 5119x1332 | exit 1 | exit 1 | 75.2: ov 0 th 0 x 204 cl 0 fit 2.94px, 9147x2174 | 72.9: ov 0 th 16 x 204 cl 2 fit 4.81px, 6385x3524 | 75.8: ov 0 th 0 x 190 cl 0 fit 2.19px, 14037x2541 | 78.0: ov 0 th 0 x 451 cl 0 fit 9.06px, 3865x2225 | 67.2: ov 0 th 0 x 610 cl 0 fit 2.93px, 7575x7083 | 70.0: ov 0 th 31 x 192 cl 0 fit 4.39px, 5199x3446 | 78.0: ov 0 th 0 x 453 cl 0 fit 9.07px, 3777x2223 | 72.9: ov 0 th 0 x 455 cl 0 fit 5.52px, 4134x2737 |
| l120 | 71.0: ov 0 th 0 x 2317 cl 0 fit 2.63px, 9476x1916 | 70.8: ov 0 th 0 x 2378 cl 0 fit 3.99px, 7698x1942 | exit 1 | exit 1 | 70.2: ov 0 th 0 x 1707 cl 0 fit 1.72px, 15659x8310 | 61.1: ov 0 th 93 x 1907 cl 2 fit 1.91px, 10022x9039 | 69.1: ov 0 th 0 x 1948 cl 0 fit 1.08px, 28332x10860 | 70.8: ov 0 th 0 x 2712 cl 0 fit 4.42px, 3433x4559 | 70.1: ov 0 th 0 x 2437 cl 0 fit 1.45px, 7148x14337 | 54.4: ov 0 th 151 x 1646 cl 0 fit 2.03px, 8086x7441 | 70.8: ov 0 th 0 x 2706 cl 0 fit 4.43px, 3354x4556 | 70.8: ov 0 th 0 x 2656 cl 0 fit 2.94px, 3602x5148 |
| xl300 | 70.7: ov 0 th 0 x 8031 cl 0 fit 1.57px, 15932x3596 | 70.7: ov 0 th 0 x 8031 cl 0 fit 2.3px, 13375x3596 | exit 1 | exit 1 | exit 1 | 46.2: ov 0 th 540 x 5526 cl 6 fit 0.81px, 14418x21464 | 63.4: ov 0 th 0 x 6846 cl 75 fit 0.54px, 57354x27314 | 66.9: ov 3 th 39 x 10523 cl 14 [group boxes overlapping 2, nodes inside a foreign group 14] fit 3.44px, 5680x5854 | exit 1 | exit 1 | exit 1 | 67.2: ov 7 th 39 x 9175 cl 9 [group boxes overlapping 1, nodes inside a foreign group 19] fit 2.71px, 5952x5573 |
| home_umlimator | 82.5: ov 0 th 0 x 82 cl 0 fit 10.28px, 2428x1006 | 85.6: ov 0 th 0 x 76 cl 0 fit 14.27px, 2153x986 | exit 1 | exit 1 | 83.5: ov 0 th 0 x 34 cl 0 fit 7.73px, 3477x1120 | 83.5: ov 0 th 2 x 45 cl 0 fit 8.9px, 3453x1375 | 78.9: ov 0 th 0 x 52 cl 0 fit 6.82px, 4507x1526 | 88.5: ov 0 th 0 x 59 cl 0 fit 18.67px, 818x906 | 78.5: ov 0 th 0 x 60 cl 0 fit 5.89px, 1929x3522 | 79.8: ov 0 th 7 x 40 cl 0 fit 8.04px, 3345x1586 | 88.5: ov 0 th 0 x 59 cl 0 fit 18.67px, 801x905 | 88.5: ov 0 th 0 x 59 cl 0 fit 14px, 892x992 |
| home_archify | 97.5: ov 0 th 0 x 0 cl 0 fit 10.6px, 2354x458 | 99.8: ov 0 th 0 x 0 cl 0 fit 14.59px, 2105x458 | 97.8: ov 0 th 0 x 0 cl 0 fit 10.69px, 643x1222 | 100.0: ov 0 th 0 x 0 cl 0 fit 12.37px, 651x1222 | 97.7: ov 0 th 0 x 0 cl 0 fit 10.64px, 2527x379 | 98.5: ov 0 th 0 x 1 cl 0 fit 13.07px, 2351x731 | 97.8: ov 0 th 0 x 0 cl 0 fit 10.69px, 2874x413 | 98.5: ov 0 th 0 x 1 cl 0 fit 18.67px, 1732x415 | 96.4: ov 0 th 0 x 1 cl 0 fit 10.75px, 3428x1257 | 98.5: ov 0 th 0 x 1 cl 0 fit 14px, 1895x582 | 98.5: ov 0 th 0 x 1 cl 0 fit 18.67px, 1690x415 | 98.5: ov 0 th 0 x 1 cl 0 fit 14px, 1821x447 |
| e_cycles | 93.1: ov 0 th 0 x 2 cl 0 fit 9.19px, 2715x455 | 99.8: ov 0 th 0 x 0 cl 0 fit 16px, 1608x683 | 99.9: ov 0 th 0 x 0 cl 0 fit 14px, 709x888 | 99.9: ov 0 th 0 x 0 cl 0 fit 14px, 709x888 | 97.2: ov 0 th 0 x 0 cl 0 fit 10.43px, 2578x414 | 99.8: ov 0 th 0 x 0 cl 0 fit 12.89px, 2383x658 | 98.9: ov 0 th 0 x 0 cl 0 fit 11.55px, 2659x476 | 100.0: ov 0 th 0 x 0 cl 0 fit 18.67px, 1650x379 | 96.0: ov 0 th 0 x 0 cl 0 fit 9.58px, 3848x932 | 98.9: ov 0 th 0 x 1 cl 0 fit 12.23px, 2198x496 | 100.0: ov 0 th 0 x 0 cl 0 fit 18.67px, 1616x376 | 100.0: ov 0 th 0 x 0 cl 0 fit 14px, 1789x411 |
| e_labels | 91.4: ov 0 th 0 x 0 cl 0 fit 6.94px, 3597x298 | 99.7: ov 0 th 0 x 0 cl 0 fit 14.99px, 2049x534 | exit 1 | exit 1 | 96.0: ov 0 th 0 x 0 cl 0 fit 9.64px, 2787x300 | 90.0: ov 0 th 0 x 0 cl 0 fit 4.97px, 6182x301 | 90.3: ov 0 th 0 x 1 cl 0 fit 7.16px, 4288x292 | 98.2: ov 0 th 0 x 0 cl 1 fit 11.33px, 3164x304 | 96.8: ov 0 th 0 x 0 cl 0 fit 10.09px, 3652x1007 | 98.1: ov 0 th 0 x 0 cl 0 fit 10.85px, 2477x324 | 99.4: ov 0 th 0 x 0 cl 0 fit 11.67px, 3073x303 | 94.5: ov 0 th 0 x 0 cl 0 fit 8.69px, 3093x339 |
| e_disconnected | 99.9: ov 0 th 0 x 0 cl 0 fit 13px, 966x523 | 99.9: ov 0 th 0 x 0 cl 0 fit 16px, 798x523 | 99.9: ov 0 th 0 x 0 cl 0 fit 12px, 966x457 | 99.9: ov 0 th 0 x 0 cl 0 fit 12.3px, 971x457 | 99.8: ov 0 th 0 x 0 cl 0 fit 14px, 1020x520 | 100.0: ov 0 th 0 x 0 cl 0 fit 16px, 942x648 | 100.0: ov 0 th 0 x 0 cl 0 fit 16px, 1092x449 | 100.0: ov 0 th 0 x 0 cl 0 fit 18.67px, 810x483 | 100.0: ov 0 th 0 x 0 cl 0 fit 14.36px, 1831x1444 | 100.0: ov 0 th 0 x 0 cl 0 fit 14px, 930x579 | 100.0: ov 0 th 0 x 0 cl 0 fit 18.67px, 793x483 | 100.0: ov 0 th 0 x 0 cl 0 fit 14px, 883x512 |
| e_hub | 96.9: ov 0 th 0 x 0 cl 0 fit 10.4px, 1278x1350 | 99.1: ov 0 th 0 x 1 cl 0 fit 12.96px, 1118x1333 | exit 1 | 81.9: ov 0 th 0 x 19 cl 0 fit 4.08px, 688x3180 | 96.6: ov 0 th 0 x 2 cl 0 fit 10.78px, 1120x1403 | 78.1: ov 0 th 14 x 14 cl 0 fit 10.38px, 766x1664 | 98.7: ov 0 th 0 x 2 cl 0 fit 16px, 1644x871 | 97.5: ov 0 th 0 x 4 cl 0 fit 18.67px, 693x848 | 87.8: ov 0 th 0 x 4 cl 0 fit 6.15px, 1335x3370 | 78.2: ov 0 th 8 x 16 cl 0 fit 7.54px, 679x2005 | 97.5: ov 0 th 0 x 4 cl 0 fit 18.67px, 678x848 | 97.5: ov 0 th 0 x 4 cl 0 fit 14px, 736x949 |
| e_nested | 91.9: ov 0 th 0 x 1 cl 0 fit 8.18px, 3053x360 | 98.4: ov 0 th 0 x 1 cl 0 fit 13.99px, 2196x548 | exit 1 | 93.9: ov 0 th 0 x 2 cl 0 fit 9.91px, 595x1308 | 90.8: ov 0 th 0 x 1 cl 0 fit 7.37px, 3650x339 | 98.7: ov 0 th 0 x 1 cl 0 fit 12.03px, 2554x904 | 91.7: ov 0 th 0 x 1 cl 0 fit 7.91px, 3884x544 | 98.7: ov 0 th 0 x 1 cl 0 fit 18.67px, 1664x516 | 98.6: ov 0 th 0 x 1 cl 0 fit 12.44px, 2964x1283 | 95.6: ov 0 th 1 x 2 cl 0 fit 11.92px, 2254x715 | 98.7: ov 0 th 0 x 1 cl 0 fit 18.67px, 1628x517 | 98.7: ov 0 th 0 x 1 cl 0 fit 14px, 1836x555 |

## Time: seconds to a usable picture = cold render + page draw (validated mode in brackets where the tool has one)

| Task | umlimator | umlimator-screen | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre | graphviz-native | plantuml |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s8 | 0.53s = 363+167 ms [1.2s] | 0.547s = 387+160 ms [1.2s] | 1.435s = 1350+85 ms | 0.833s = 749+84 ms | 1.001s = 1001+0 ms | 0.046s = 46+0 ms | 0.052s = 52+0 ms | 0.119s = 119+0 ms | 1.445s = 898+547 ms | 0.993s = 993+0 ms | 0.399s = 399+0 ms | 0.665s = 665+0 ms |
| s16 | 1.304s = 990+314 ms [2.2s] | 1.381s = 1009+372 ms [2.4s] | 7.202s = 7103+99 ms | 7.688s = 7592+96 ms | 1.001s = 1001+0 ms | 0.041s = 41+0 ms | 0.042s = 42+0 ms | 0.117s = 117+0 ms | 1.467s = 892+575 ms | 1.005s = 1005+0 ms | 0.403s = 403+0 ms | 0.679s = 679+0 ms |
| m30 | 1.478s = 1132+346 ms [2.5s] | 1.564s = 1206+358 ms [2.6s] | 2.202s = 2090+112 ms | 2.116s = 2003+113 ms | 1.128s = 1128+0 ms | 0.042s = 42+0 ms | 0.053s = 53+0 ms | 0.115s = 115+0 ms | 1.561s = 965+596 ms | 1.078s = 1078+0 ms | 0.479s = 479+0 ms | 0.702s = 702+0 ms |
| l60 | 1.507s = 796+711 ms [2.7s] | 2.926s = 2088+838 ms [4.3s] | exit 1 | exit 1 | 1.507s = 1507+0 ms | 0.049s = 49+0 ms | 0.052s = 52+0 ms | 0.125s = 125+0 ms | 1.774s = 1103+671 ms | 1.118s = 1118+0 ms | 0.434s = 434+0 ms | 0.731s = 731+0 ms |
| l120 | 1.886s = 1489+397 ms [2.7s] | 1.334s = 900+434 ms [2.3s] | exit 1 | exit 1 | 2.157s = 2157+0 ms | 0.067s = 67+0 ms | 0.066s = 66+0 ms | 0.153s = 153+0 ms | 2.051s = 1216+835 ms | 1.435s = 1435+0 ms | 0.477s = 477+0 ms | 0.818s = 818+0 ms |
| xl300 | 1.451s = 735+716 ms [3.1s] | 1.771s = 894+877 ms [3.1s] | exit 1 | exit 1 | exit 1 | 0.116s = 116+0 ms | 0.125s = 125+0 ms | 0.212s = 212+0 ms | exit 1 | exit 1 | exit 1 | 1.088s = 1088+0 ms |
| home_umlimator | 3.23s = 2511+719 ms [4.2s] | 3.431s = 2585+846 ms [5.0s] | exit 1 | exit 1 | 1.189s = 1189+0 ms | 0.044s = 44+0 ms | 0.052s = 52+0 ms | 0.122s = 122+0 ms | 1.528s = 929+599 ms | 0.971s = 971+0 ms | 0.399s = 399+0 ms | 0.702s = 702+0 ms |
| home_archify | 0.569s = 434+135 ms [1.2s] | 0.569s = 446+123 ms [1.3s] | 0.765s = 686+79 ms | 0.559s = 481+78 ms | 1.066s = 1066+0 ms | 0.043s = 43+0 ms | 0.044s = 44+0 ms | 0.106s = 106+0 ms | 1.426s = 868+558 ms | 0.907s = 907+0 ms | 0.398s = 398+0 ms | 0.695s = 695+0 ms |
| e_cycles | 0.547s = 379+168 ms [1.6s] | 0.71s = 572+138 ms [1.4s] | 2.044s = 1945+99 ms | 2.893s = 2793+100 ms | 1.019s = 1019+0 ms | 0.043s = 43+0 ms | 0.045s = 45+0 ms | 0.118s = 118+0 ms | 1.448s = 891+557 ms | 0.878s = 878+0 ms | 0.407s = 407+0 ms | 0.729s = 729+0 ms |
| e_labels | 0.603s = 459+144 ms [1.4s] | 0.673s = 532+141 ms [1.4s] | exit 1 | exit 1 | 1.091s = 1091+0 ms | 0.044s = 44+0 ms | 0.046s = 46+0 ms | 0.108s = 108+0 ms | 1.49s = 891+599 ms | 0.95s = 950+0 ms | 0.417s = 417+0 ms | 0.676s = 676+0 ms |
| e_disconnected | 0.633s = 514+119 ms [1.5s] | 0.629s = 506+123 ms [1.5s] | 0.5s = 416+84 ms | 0.433s = 354+79 ms | 1.03s = 1030+0 ms | 0.043s = 43+0 ms | 0.044s = 44+0 ms | 0.113s = 113+0 ms | 1.432s = 884+548 ms | 0.968s = 968+0 ms | 0.403s = 403+0 ms | 0.72s = 720+0 ms |
| e_hub | 2.072s = 1703+369 ms [3.2s] | 1.927s = 1482+445 ms [3.1s] | exit 1 | 0.986s = 899+87 ms | 1.117s = 1117+0 ms | 0.047s = 47+0 ms | 0.043s = 43+0 ms | 0.125s = 125+0 ms | 1.447s = 876+571 ms | 0.957s = 957+0 ms | 0.44s = 440+0 ms | 0.76s = 760+0 ms |
| e_nested | 0.677s = 461+216 ms [1.5s] | 0.789s = 611+178 ms [1.6s] | exit 1 | 2.142s = 2065+77 ms | 1.146s = 1146+0 ms | 0.043s = 43+0 ms | 0.048s = 48+0 ms | 0.117s = 117+0 ms | 1.551s = 989+562 ms | 1.002s = 1002+0 ms | 0.391s = 391+0 ms | 0.679s = 679+0 ms |

## Stability: same geometry on every run / same bytes on every run; artifact size

| Task | umlimator | umlimator-screen | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre | graphviz-native | plantuml |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s8 | same / same bytes; 1187 KB | same / same bytes; 1187 KB | same / same bytes; 920 KB | same / same bytes; 920 KB | same / same bytes; 208 KB | same / same bytes; 16 KB | same / same bytes; 16 KB | same / same bytes; 8 KB | same / bytes differ; 3971 KB | same / same bytes; 207 KB | same / same bytes; 8 KB | same / same bytes; 14 KB |
| s16 | same / same bytes; 1189 KB | same / same bytes; 1189 KB | same / same bytes; 941 KB | same / same bytes; 941 KB | same / same bytes; 233 KB | same / same bytes; 30 KB | same / same bytes; 28 KB | same / same bytes; 17 KB | same / bytes differ; 4002 KB | same / same bytes; 229 KB | same / same bytes; 17 KB | same / same bytes; 28 KB |
| m30 | same / same bytes; 1191 KB | same / same bytes; 1191 KB | same / same bytes; 979 KB | same / same bytes; 979 KB | same / same bytes; 273 KB | same / same bytes; 49 KB | same / same bytes; 48 KB | same / same bytes; 33 KB | same / bytes differ; 4052 KB | same / same bytes; 266 KB | same / same bytes; 33 KB | same / same bytes; 52 KB |
| l60 | same / same bytes; 1198 KB | same / same bytes; 1198 KB | exit 1 | exit 1 | same / same bytes; 401 KB | same / same bytes; 119 KB | same / same bytes; 113 KB | same / same bytes; 78 KB | same / bytes differ; 4199 KB | same / same bytes; 375 KB | same / same bytes; 78 KB | same / same bytes; 119 KB |
| l120 | same / same bytes; 1210 KB | same / same bytes; 1210 KB | exit 1 | exit 1 | same / same bytes; 716 KB | same / same bytes; 351 KB | same / same bytes; 315 KB | same / same bytes; 165 KB | same / bytes differ; 4486 KB | same / same bytes; 640 KB | same / same bytes; 164 KB | same / same bytes; 243 KB |
| xl300 | same / same bytes; 1245 KB | same / same bytes; 1245 KB | exit 1 | exit 1 | exit 1 | same / same bytes; 858 KB | same / same bytes; 871 KB | same / same bytes; 406 KB | exit 1 | exit 1 | exit 1 | same / same bytes; 593 KB |
| home_umlimator | same / same bytes; 1190 KB | same / same bytes; 1190 KB | exit 1 | exit 1 | same / same bytes; 259 KB | same / same bytes; 48 KB | same / same bytes; 44 KB | same / same bytes; 28 KB | same / bytes differ; 4031 KB | same / same bytes; 264 KB | same / same bytes; 27 KB | same / same bytes; 44 KB |
| home_archify | same / bytes differ; 1188 KB | same / same bytes; 1188 KB | same / same bytes; 926 KB | same / same bytes; 926 KB | same / same bytes; 211 KB | same / same bytes; 20 KB | same / same bytes; 19 KB | same / same bytes; 10 KB | same / bytes differ; 3980 KB | same / same bytes; 211 KB | same / same bytes; 10 KB | same / same bytes; 18 KB |
| e_cycles | same / same bytes; 1188 KB | same / bytes differ; 1188 KB | same / same bytes; 933 KB | same / same bytes; 934 KB | same / same bytes; 226 KB | same / same bytes; 24 KB | same / same bytes; 23 KB | same / same bytes; 14 KB | same / bytes differ; 3983 KB | same / same bytes; 224 KB | same / same bytes; 14 KB | same / same bytes; 22 KB |
| e_labels | same / same bytes; 1188 KB | same / same bytes; 1188 KB | exit 1 | exit 1 | same / same bytes; 212 KB | same / same bytes; 24 KB | same / same bytes; 23 KB | same / same bytes; 10 KB | same / bytes differ; 3977 KB | same / same bytes; 211 KB | same / same bytes; 10 KB | same / same bytes; 16 KB |
| e_disconnected | same / same bytes; 1187 KB | same / same bytes; 1187 KB | same / same bytes; 923 KB | same / same bytes; 923 KB | same / same bytes; 209 KB | same / same bytes; 16 KB | same / same bytes; 16 KB | same / same bytes; 9 KB | same / bytes differ; 3971 KB | same / same bytes; 208 KB | same / same bytes; 9 KB | same / same bytes; 15 KB |
| e_hub | same / same bytes; 1189 KB | same / same bytes; 1189 KB | exit 1 | same / same bytes; 948 KB | same / same bytes; 229 KB | same / same bytes; 30 KB | same / same bytes; 28 KB | same / same bytes; 19 KB | same / bytes differ; 4003 KB | same / same bytes; 232 KB | same / same bytes; 19 KB | same / same bytes; 32 KB |
| e_nested | same / same bytes; 1188 KB | same / same bytes; 1188 KB | exit 1 | same / same bytes; 930 KB | same / same bytes; 218 KB | same / same bytes; 23 KB | same / same bytes; 22 KB | same / same bytes; 12 KB | same / bytes differ; 3991 KB | same / same bytes; 216 KB | same / same bytes; 12 KB | same / same bytes; 21 KB |

## Edit stability (m30 -> one node and two edges added; m30 -> one node removed)

| Tool | add: order kept | add: mean shift | add: nodes moved | del: order kept | del: mean shift | del: nodes moved | score (mean) |
|---|---|---|---|---|---|---|---|
| umlimator | 83% | 1% of diagonal | 27% | 93% | 1% of diagonal | 10% | 76.1 |
| umlimator-screen | 83% | 1% of diagonal | 27% | 93% | 1% of diagonal | 10% | 76.1 |
| archify | 100% | 2% of diagonal | 40% | 99% | 3% of diagonal | 45% | 99.3 |
| archify-standard | 100% | 2% of diagonal | 40% | 99% | 3% of diagonal | 45% | 99.3 |
| mermaid | 18% | 5% of diagonal | 90% | 18% | 5% of diagonal | 79% | 0.0 |
| d2 | 89% | 3% of diagonal | 57% | 75% | 6% of diagonal | 79% | 64.8 |
| d2-elk | 37% | 6% of diagonal | 87% | 66% | 4% of diagonal | 100% | 16.0 |
| graphviz | 90% | 1% of diagonal | 37% | 71% | 4% of diagonal | 48% | 61.1 |
| likec4 | 89% | 2% of diagonal | 33% | 68% | 8% of diagonal | 66% | 56.5 |
| mermaid-dagre | 74% | 8% of diagonal | 97% | 95% | 1% of diagonal | 35% | 69.1 |
| graphviz-native | 90% | 1% of diagonal | 20% | 71% | 4% of diagonal | 48% | 61.1 |
| plantuml | 89% | 1% of diagonal | 17% | 67% | 4% of diagonal | 52% | 56.7 |
| umlimator (CLI diff, opt-in stable layout) | 100% | 0% of diagonal | 0% | 100% | 0% of diagonal | 0% | 100.0 |

## Robustness

| Tool | r_dangling (edge to an undeclared node) | r_single (one node) |
|---|---|---|
| umlimator | PASS: refuses and names it ("map model problems: edge n_orders->n_ghost has an unknown end") | PASS |
| umlimator-screen | PASS: refuses and names it ("map model problems: edge n_orders->n_ghost has an unknown end") | PASS |
| archify | PASS: refuses and names it ("e source, set /connections/10/to to verified node id "n_db"; if "n_gw" is the intended target in the source, set /connections/10/to to verified node id "n_gw".") | PASS |
| archify-standard | PASS: refuses and names it ("e source, set /connections/10/to to verified node id "n_db"; if "n_gw" is the intended target in the source, set /connections/10/to to verified node id "n_gw".") | PASS |
| mermaid | FAIL: silently draws a phantom node (1) | PASS |
| d2 | FAIL: silently draws a phantom node (1) | PASS |
| d2-elk | FAIL: silently draws a phantom node (1) | PASS |
| graphviz | FAIL: silently draws a phantom node (1) | PASS |
| likec4 | PASS: draws and warns ("h/competitive/out/raw/likec4/work/r_dangling.c4.ws/model.c4 Line 29: Could not resolve reference to Referenceable named 'n_ghost'. Line 29: Target not resolved") | PASS |
| mermaid-dagre | FAIL: silently draws a phantom node (1) | PASS |
| graphviz-native | FAIL: silently draws a phantom node (1) | PASS |
| plantuml | FAIL: silently draws a phantom node (1) | PASS |

## Addition: bigger graphs (2026-12-15; not in the blocks or means above)

| Task | nodes/edges | umlimator | umlimator-screen | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre | graphviz-native | plantuml |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| big400 | 400/700 | 89.8 P: n 400/400 e 700/700 ov 0 th 0 x 10481 cl 0, 2.054s | 89.8 P: n 400/400 e 700/700 ov 0 th 0 x 10463 cl 0, 2.062s | 0 (exit 1) | 0 (exit 1) | 0 (exit 1) | 80.9: n 400/400 e 700/700 ov 0 th 998 x 7312 cl 2, 0.142s | 87.8 P: n 400/400 e 700/700 ov 0 th 0 x 6297 cl 0, 0.123s | 89.4 P: n 400/400 e 700/700 ov 0 th 0 x 11565 cl 0, 0.309s | 82.8: n 400/400 e 700/700 ov 0 th 0 x 11984 cl 0, 3.161s | 0 (exit 1) | 89.4 P: n 400/400 e 700/700 ov 0 th 0 x 11541 cl 0, 1.004s | 89.3 P: n 400/400 e 700/700 ov 0 th 0 x 11409 cl 0, 1.062s |
| big600 | 600/1000 | 89.6 P: n 600/600 e 1000/1000 ov 0 th 0 x 20385 cl 0, 3.04s | 89.6 P: n 600/600 e 1000/1000 ov 0 th 0 x 20036 cl 0, 3.457s | 0 (exit 1) | 0 (exit 1) | 0 (exit 1) | 80.1: n 600/600 e 997/1000 ov 0 th 1810 x 14529 cl 2, 0.233s | 87.9: n 600/600 e 1000/1000 ov 0 th 0 x 13796 cl 2, 0.172s | 88.8: n 600/600 e 1000/1000 ov 0 th 1 x 25330 cl 2, 0.598s | 0 (exit 1) | 0 (exit 1) | 88.8: n 600/600 e 1000/1000 ov 0 th 1 x 25209 cl 2, 1.762s | 88.8 P: n 600/600 e 1000/1000 ov 0 th 0 x 24448 cl 0, 1.436s |
| big1000 | 1000/1700 | 88.9 P: n 1000/1000 e 1700/1700 ov 0 th 0 x 67941 cl 0, 7.784s | 88.9 P: n 1000/1000 e 1700/1700 ov 0 th 0 x 66972 cl 0, 8.02s | 0 (timeout) | 0 (timeout) | 60.0: n 0/1000 e 0/1700 ov 0 th 0 x 0 cl 0, 1.019s | 0 (exit 1) | 0 (exit 1) | 80.6: n 1000/1000 e 1689/1700 ov 27 th 577 x 114267 cl 17, 1.576s | 0 (exit 1) | 60.0: n 0/1000 e 0/1700 ov 0 th 0 x 0 cl 0, 0.824s | 0 (exit 1) | 83.4: n 1000/1000 e 1696/1700 ov 0 th 482 x 98705 cl 10, 2.866s |

## Addition: edit stability over five edits of m30 (2026-12-15; order kept / mean shift of the diagonal, score per pair, mean of the five)

| Tool | m30_add | m30_del | m30_ren | m30_edge | m30_move | mean score |
|---|---|---|---|---|---|---|
| umlimator | 83% / 1%, 66.0 | 93% / 1%, 86.2 | 89% / 2%, 77.0 | 84% / 1%, 67.4 | 71% / 4%, 42.1 | 67.7 |
| umlimator-screen | 83% / 1%, 66.0 | 93% / 1%, 86.2 | 100% / 1%, 100.0 | 93% / 1%, 86.7 | 77% / 4%, 54.9 | 78.8 |
| archify | 100% / 2%, 100.0 | 99% / 3%, 98.5 | not available | not available | not available | n/a |
| archify-standard | 100% / 2%, 100.0 | 99% / 3%, 98.5 | not available | not available | not available | n/a |
| mermaid | 18% / 5%, 0.0 | 18% / 5%, 0.0 | 100% / 0%, 100.0 | 72% / 2%, 44.8 | 72% / 4%, 44.8 | 37.9 |
| d2 | 89% / 3%, 78.9 | 75% / 6%, 50.7 | 100% / 2%, 100.0 | 94% / 1%, 87.6 | 75% / 7%, 50.8 | 73.6 |
| d2-elk | 37% / 6%, 0.0 | 66% / 4%, 32.0 | 100% / 1%, 100.0 | 39% / 6%, 0.0 | 80% / 6%, 60.5 | 38.5 |
| graphviz | 90% / 1%, 79.3 | 71% / 4%, 42.9 | 100% / 2%, 100.0 | 61% / 6%, 22.3 | 61% / 7%, 21.8 | 53.3 |
| likec4 | 89% / 2%, 77.0 | 68% / 8%, 36.0 | 100% / 0%, 100.0 | 14% / 23%, 0.0 | 33% / 19%, 0.0 | 42.6 |
| mermaid-dagre | 74% / 8%, 49.0 | 95% / 1%, 89.2 | 100% / 0%, 99.5 | 72% / 8%, 43.4 | 94% / 1%, 87.6 | 73.7 |
| graphviz-native | 90% / 1%, 79.3 | 71% / 4%, 42.9 | 100% / 2%, 100.0 | 61% / 6%, 22.3 | 61% / 7%, 21.8 | 53.3 |
| plantuml | 89% / 1%, 78.4 | 67% / 4%, 35.0 | 100% / 2%, 100.0 | 55% / 7%, 9.9 | 62% / 7%, 23.2 | 49.3 |
| umlimator (CLI diff, opt-in stable layout) | 100% / 0%, 100.0 | 100% / 0%, 100.0 | 100% / 1%, 100.0 | 100% / 0%, 100.0 | 94% / 3%, 87.1 | 97.4 |

## Issues per task (first few, as read from the drawn picture)

### umlimator


### umlimator-screen


### archify

- l60: nnections[91] id "e092" "n019" -> "n033" segment 0 [390.5, 1256] -> [660.3, 1256] (label rect [407, 1243, 58, 14]; minimum 4px) — adjust labelAt, labelDx, labelDy, or labelSegment; otherwise adjust the other relationship route/via/channel. 
- l120: gment 0 [430, 2274] -> [430, 3188] (2px clearance) — adjust fromSide/toSide, set route/via, or move the component. - [clean-flow/edge-through-node] architecture connections[88] id "e089" "n049" -> "n089" crosses component "n073" (unrelated 
- xl300: h-node] architecture connections[92] id "e093" "n030" -> "n093" crosses component "n046" (unrelated to this relationship) on segment 0 [1181, 1858] -> [1181, 3112] (2px clearance) — adjust fromSide/toSide, set route/via, or move the compone
- home_umlimator: osses component "n24" (unrelated to this relationship) on segment 1 [330, 985] -> [699, 985] (2px clearance) — adjust fromSide/toSide, set route/via, or move the component. Fix: adjust fromSide/toSide, set route/via, or move the component. 
- e_labels:  nightly finance close"]}] at /cards.; shorten component "n_long" label "Customer order reconciliation and settlement batch processor for the nightly finance close" while preserving its meaning; or set component "n_long" size to [586, 60]. 
- e_hub: tomatic connections "e11" and "e12" into "n_hub" have arrowheads 8px apart (minimum 10.5px) — enlarge or reposition the destination, or choose separate toSide ports. Fix: enlarge or reposition the destination; choose separate toSide ports. 
- e_nested: minimum 4px) — adjust labelAt, labelDx, labelDy, or labelSegment; otherwise adjust the other relationship route/via/channel. Fix: adjust labelAt, labelDx, labelDy, or labelSegment; otherwise adjust the other relationship route/via/channel. 

### archify-standard

- l60: elSegment or set labelAt. label rect: [407, 1243, 58, 14] component "n021" rect: [463, 1226, 135, 60] Suggested fix: move the label to an open area with labelAt and revalidate, shorten the label, move the component, or enlarge meta.viewBox 
- l120: gment 0 [430, 2274] -> [430, 3188] (2px clearance) — adjust fromSide/toSide, set route/via, or move the component. - [clean-flow/edge-through-node] architecture connections[88] id "e089" "n049" -> "n089" crosses component "n073" (unrelated 
- xl300: h-node] architecture connections[92] id "e093" "n030" -> "n093" crosses component "n046" (unrelated to this relationship) on segment 0 [1181, 1858] -> [1181, 3112] (2px clearance) — adjust fromSide/toSide, set route/via, or move the compone
- home_umlimator: osses component "n24" (unrelated to this relationship) on segment 1 [330, 985] -> [699, 985] (2px clearance) — adjust fromSide/toSide, set route/via, or move the component. Fix: adjust fromSide/toSide, set route/via, or move the component. 
- e_labels:  nightly finance close"]}] at /cards.; shorten component "n_long" label "Customer order reconciliation and settlement batch processor for the nightly finance close" while preserving its meaning; or set component "n_long" size to [586, 60]. 

### mermaid

- xl300: ules/@mermaid-js/mermaid-cli/src/index.js:690:22) at fromText (https://mermaid-cli-intercept.invalidbench/competitive/deps/mermaid/node_modules/mermaid/dist/mermaid.esm.mjs:1340:17) 

### d2

- s16: e017 n004>n013: line drawn but not attached to its boxes; n004>n008 through n011; n007>n009 through n008; n007>n010 through n008; edge label "publishes to" over node n011
- m30: n003>n014 through n004; n010>n017 through n012; n018>n026 through n024
- l60: e043 n026>n043: line drawn but not attached to its boxes; n007>n009 through n011; n006>n010 through n012; n012>n023 through n010; edge label "checks" over label "writes"; edge label "writes" over label "checks"
- l120: n009>n020 through n001; n024>n030 through n033; n019>n031 through n036; edge label "subscribes to" over node n005; edge label "fills" over node n051
- xl300: e375 n061>n119: line drawn but not attached to its boxes; n002>n003 through n012; n004>n005 through n013; n004>n006 through n013; edge label "routes to" over label "syncs with"; edge label "syncs with" over label "routes to"; edge label "checks" over node n248
- home_umlimator: n11>n20 through n12; n19>n00 through n24
- e_hub: n_s02>n_hub through n_s03; n_s02>n_hub through n_s04; n_s03>n_hub through n_s04

### d2-elk

- xl300: node label "Returns API 31" sticks out of n062; node label "Alerts store" sticks out of n074; node label "Offers store 52" sticks out of n147

### graphviz

- xl300: e157 n142>n157: not drawn; e205 n179>n205: not drawn; e354 n027>n042: not drawn; e363 n182>n160: not drawn; n097>n142 through n153; n134>n192 through n155; n107>n142 through n153; edge label "publishes to" over label "fills"; edge label "checks" over node n164; edge label "syncs with" over node n184
- e_labels: node label "注文サービス 订单服务" sticks out of n_cjk

### likec4

- s8: edge label "reserves" over label "stock changed"; edge label "stock changed" over label "reserves"
- l60: e002: label "writes" drawn as null; e003: label "syncs with" drawn as null; e011: label "checks" drawn as null; e013: label "reads" drawn as null
- l120: e001: label "publishes to" drawn as null; e002: label "checks" drawn as null; e004: label "reads" drawn as null; e005: label "writes" drawn as null
- xl300: mpetitive/deps/likec4/node_modules/likec4/dist/cli/index.mjs:169:4028) at async Object.handler (bench/competitive/deps/likec4/node_modules/likec4/dist/cli/index.mjs:202:2861) 
- e_cycles: e11 n_retry>n_retry: not drawn; e14 n_review>n_review: not drawn; e15: label "files copy" drawn as "[...]"; e16 n_sign>n_arch: not drawn

### mermaid-dagre

- s8: n_orders>n_cache through n_mail
- s16: n002>n006 through n003; n004>n008 through n009; n004>n008 through n010
- m30: n005>n006 through n008; n000>n010 through n008; n011>n012 through n016
- l60: n007>n009 through n011; n006>n010 through n012; n003>n014 through n005
- l120: n001>n011 through n007; n001>n011 through n012; n001>n012 through n007
- xl300: ules/@mermaid-js/mermaid-cli/src/index.js:690:22) at fromText (https://mermaid-cli-intercept.invalidbench/competitive/deps/mermaid/node_modules/mermaid/dist/mermaid.esm.mjs:1340:17) 
- home_umlimator: n19>n24 through n00; n19>n24 through n20; n20>n24 through n00
- e_hub: n_hub>n_s22 through n_s18; n_hub>n_s23 through n_s18; n_hub>n_s23 through n_s22
- e_nested: n_job>n_obj through n_api

### graphviz-native

- xl300: builds/graphviz/graphviz/lib/pathplan/shortest.c:182: source point not in any triangle Error: in routesplines, Pshortestpath failed Error: lost n142 n157 edge Error: lost n027 n042 edge Error: lost n179 n205 edge Error: lost n182 n160 edge 

### plantuml

- xl300: e264 n253>n264: not drawn; e266 n226>n266: not drawn; e468 n239>n262: not drawn; n225 not inside g15; n152>n228 through n170; n152>n228 through n179; n154>n232 through n170; edge label "syncs with" over node n170; edge label "publishes to" over node n259; edge label "reports to" over node n267
