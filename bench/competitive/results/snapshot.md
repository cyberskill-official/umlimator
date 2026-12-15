# Competitive benchmark snapshot, 2026-12-15

Machine: macOS 27 on arm64 (10 cores, 32 GB), Node 24.20, Chrome 159. umlimator 2026.12.3. Written by `node bench/competitive/snapshot.mjs` from report.mjs's output; see README.md.

## Tools

| Tool | Version | Role | Configuration | Artifact |
|---|---|---|---|---|
| umlimator | 2026.12.3 | direct | map model (no schemaVersion), every node kind "backend", containers for groups (nested by parent); CLI render --no-check; page set to 1:1 zoom before extraction | html |
| archify | 3.3.5 (git 3383334) | direct | architecture IR, layout.mode "auto" (no positions), every component type "backend", every boundary kind "region", quality showcase, default theme/preset/legend; CLI `render` (no browser gate); update check disabled; offline | html |
| archify-standard | 3.3.5 (git 3383334) | direct | architecture IR, layout.mode "auto" (no positions), every component type "backend", every boundary kind "region", quality standard, default theme/preset/legend; CLI `render` (no browser gate); update check disabled; offline | html |
| mermaid | 12.4.1 | direct | mermaid 12.4.1 via @mermaid-js/mermaid-cli 12.2.0, puppeteer 25.19.0 driving the system Chrome; flowchart, no config at all (in this version the default layout is ELK, bundled), default theme, fonts embedded (mmdc default), maxEdges 500 and maxTextSize 50000 left at default | svg |
| d2 | 0.11.0 | direct | official release binary, --layout dagre (the default engine), default theme, no sketch; direction from the hint | svg |
| d2-elk | 0.11.0 | direct | official release binary, --layout elk (bundled ELK, layered), default theme, no sketch; direction from the hint | svg |
| graphviz | 16.1.2 | direct | WASM build @hpcc-js/wasm-graphviz 1.32.1 (no native dot, no pango/cairo), layout dot, -Tsvg, rankdir from the hint, node [shape=box], groups as clusters, everything else default | svg |
| likec4 | 1.61.1 | direct | likec4 build --output-single-file (bundled Graphviz WASM); one element kind; one view `index` = include * + every top-level group.**; autoLayout from the direction hint; default theme | html |
| mermaid-dagre | 12.4.1 | direct | mermaid 12.4.1 via @mermaid-js/mermaid-cli 12.2.0, puppeteer 25.19.0 driving the system Chrome; flowchart, frontmatter config.layout: dagre (NOT this version's default, which is ELK), default theme, fonts embedded, maxEdges 500 and maxTextSize 50000 left at default | svg |

## Score per task (0-100; P = passes the "usable as delivered" criterion)

| Task | nodes/edges | umlimator | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre |
|---|---|---|---|---|---|---|---|---|---|---|
| s8 | 8/10 | 98.8 P | 99.8 P | 100.0 P | 99.9 P | 100.0 P | 100.0 P | 100.0 P | 98.3 | 99.1 |
| s16 | 16/24 | 94.6 P | 92.1 P | 91.7 P | 96.7 P | 93.9 | 96.3 P | 97.5 P | 95.5 P | 93.1 |
| m30 | 30/48 | 93.2 P | 92.2 P | 92.1 P | 94.2 P | 94.5 | 93.5 P | 95.6 P | 93.8 P | 93.3 |
| l60 | 60/110 | 90.2 P | 0 (exit 1) | 0 (exit 1) | 91.3 P | 90.4 | 91.5 P | 92.3 P | 82.5 | 89.5 |
| l120 | 120/220 | 89.9 P | 0 (exit 1) | 0 (exit 1) | 89.6 P | 86.4 | 89.2 P | 89.8 P | 83.5 | 84.0 |
| xl300 | 300/520 | 89.7 P | 0 (exit 1) | 0 (exit 1) | 0 (exit 1) | 81.1 | 87.2 | 87.7 | 0 (exit 1) | 0 (exit 1) |
| home_umlimator | 26/44 | 92.2 P | 0 (exit 1) | 0 (exit 1) | 94.2 P | 94.2 | 92.6 P | 96.0 P | 92.5 P | 92.9 |
| home_archify | 12/12 | 98.1 P | 99.2 P | 100.0 P | 99.2 P | 99.5 P | 99.2 P | 99.5 P | 98.3 P | 99.5 P |
| e_cycles | 12/20 | 92.6 | 99.2 P | 98.5 P | 99.0 P | 99.9 P | 99.6 P | 100.0 P | 93.0 | 99.6 P |
| e_labels | 10/12 | 95.9 P | 0 (exit 1) | 0 (exit 1) | 98.5 P | 96.5 P | 96.6 P | 99.4 | 98.3 P | 99.3 P |
| e_disconnected | 14/10 | 98.9 P | 100.0 P | 99.9 P | 99.9 P | 100.0 P | 100.0 P | 100.0 P | 99.5 P | 100.0 P |
| e_hub | 25/28 | 97.9 P | 0 (exit 1) | 93.7 P | 98.8 P | 92.3 | 99.5 P | 99.1 P | 95.7 P | 92.4 |
| e_nested | 12/14 | 96.0 P | 0 (exit 1) | 97.1 P | 96.8 P | 99.5 P | 97.1 P | 99.5 P | 99.0 P | 98.5 |

## Mean score and passes per block

| Block | umlimator | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre |
|---|---|---|---|---|---|---|---|---|---|
| Scale ladder (6) | 92.7 (6/6 pass) | 47.3 (3/6 pass) | 47.3 (3/6 pass) | 78.6 (5/6 pass) | 91.0 (1/6 pass) | 93.0 (5/6 pass) | 93.8 (5/6 pass) | 75.6 (2/6 pass) | 76.5 (0/6 pass) |
| Home and away (2) | 95.1 (2/2 pass) | 49.6 (1/2 pass) | 50.0 (1/2 pass) | 96.7 (2/2 pass) | 96.8 (1/2 pass) | 95.9 (2/2 pass) | 97.7 (2/2 pass) | 95.4 (2/2 pass) | 96.2 (1/2 pass) |
| Edge cases (5) | 96.3 (4/5 pass) | 39.8 (2/5 pass) | 77.8 (4/5 pass) | 98.6 (5/5 pass) | 97.7 (4/5 pass) | 98.6 (5/5 pass) | 99.6 (4/5 pass) | 97.1 (4/5 pass) | 98.0 (3/5 pass) |
| All graph tasks (13) | 94.5 (12/13) | 44.8 (6/13) | 59.5 (8/13) | 89.1 (12/13) | 94.5 (6/13) | 95.6 (12/13) | 96.6 (11/13) | 86.9 (8/13) | 87.8 (4/13) |

## Fidelity F and what was drawn (nodes, edges, edge labels, group membership; ph = phantom nodes+edges)

| Task | umlimator | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre |
|---|---|---|---|---|---|---|---|---|---|
| s8 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 | 100.0: n 8/8 e 10/10 l 9/9 g 6/6 |
| s16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 97.4: n 16/16 e 23/24 l 15/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 | 100.0: n 16/16 e 24/24 l 16/16 g 16/16 |
| m30 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 | 100.0: n 30/30 e 48/48 l 28/28 g 28/28 |
| l60 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 | exit 1 | exit 1 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 | 99.6: n 60/60 e 109/110 l 65/65 g 56/56 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 | 85.0: n 60/60 e 110/110 l 0/65 g 56/56 | 100.0: n 60/60 e 110/110 l 65/65 g 56/56 |
| l120 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | exit 1 | exit 1 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 | 85.0: n 120/120 e 220/220 l 0/128 g 112/112 | 100.0: n 120/120 e 220/220 l 128/128 g 112/112 |
| xl300 | 100.0: n 300/300 e 520/520 l 315/315 g 270/270 | exit 1 | exit 1 | exit 1 | 99.9: n 300/300 e 519/520 l 314/315 g 270/270 | 100.0: n 300/300 e 520/520 l 315/315 g 270/270 | 98.1: n 300/300 e 516/520 l 312/315 g 251/270 | exit 1 | exit 1 |
| home_umlimator | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | exit 1 | exit 1 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 | 100.0: n 26/26 e 44/44 l 18/18 g 14/14 |
| home_archify | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 | 100.0: n 12/12 e 12/12 l 10/10 g 11/11 |
| e_cycles | 88.8: n 12/12 e 16/20 l 15/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 | 87.3: n 12/12 e 16/20 l 13/19 g 6/6 | 100.0: n 12/12 e 20/20 l 19/19 g 6/6 |
| e_labels | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | exit 1 | exit 1 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 | 100.0: n 10/10 e 12/12 l 11/11 g 6/6 |
| e_disconnected | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 | 100.0: n 14/14 e 10/10 l 10/10 g 0/0 |
| e_hub | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | exit 1 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 | 100.0: n 25/25 e 28/28 l 11/11 g 0/0 |
| e_nested | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | exit 1 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 | 100.0: n 12/12 e 14/14 l 14/14 g 15/15 |

## Readability R and raw defects (ov = overlapping node pairs, th = lines through a box, x = crossings, cl = label clashes, fit = label px when fitted to 1920x1080, size in px)

| Task | umlimator | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre |
|---|---|---|---|---|---|---|---|---|---|
| s8 | 99.7: ov 0 th 0 x 0 cl 0 fit 12.25px, 2038x278 | 99.9: ov 0 th 0 x 0 cl 0 fit 12.1px, 755x666 | 99.9: ov 0 th 0 x 0 cl 0 fit 12.1px, 755x666 | 99.8: ov 0 th 0 x 0 cl 0 fit 11.96px, 2247x247 | 100.0: ov 0 th 0 x 0 cl 0 fit 16px, 1614x580 | 99.9: ov 0 th 0 x 0 cl 0 fit 13.36px, 2299x301 | 100.0: ov 0 th 0 x 0 cl 0 fit 18.67px, 1087x474 | 96.4: ov 0 th 0 x 1 cl 2 fit 19.2px, 1871x1057 | 97.5: ov 0 th 1 x 0 cl 0 fit 14px, 1419x503 |
| s16 | 90.3: ov 0 th 0 x 9 cl 0 fit 10.38px, 2406x554 | 93.0: ov 0 th 0 x 12 cl 0 fit 12px, 888x914 | 93.0: ov 0 th 0 x 12 cl 0 fit 12px, 888x914 | 90.6: ov 0 th 0 x 7 cl 0 fit 9.44px, 2849x579 | 85.5: ov 0 th 5 x 19 cl 1 fit 13.96px, 2201x1201 | 89.4: ov 0 th 0 x 7 cl 0 fit 8.69px, 3534x747 | 92.9: ov 0 th 0 x 13 cl 0 fit 18.67px, 1612x654 | 88.5: ov 0 th 0 x 11 cl 0 fit 9.18px, 3431x2259 | 80.2: ov 0 th 11 x 17 cl 0 fit 14px, 1896x1029 |
| m30 | 82.0: ov 0 th 0 x 38 cl 0 fit 6.67px, 3743x816 | 77.6: ov 0 th 0 x 86 cl 0 fit 6.42px, 1120x2020 | 77.5: ov 0 th 0 x 86 cl 0 fit 6.42px, 1136x2020 | 83.5: ov 0 th 0 x 21 cl 0 fit 5.35px, 5020x940 | 84.3: ov 0 th 7 x 42 cl 0 fit 10.38px, 2960x1532 | 81.6: ov 0 th 0 x 31 cl 0 fit 4.71px, 6521x1209 | 87.3: ov 0 th 0 x 75 cl 0 fit 14.87px, 2411x899 | 82.2: ov 0 th 0 x 35 cl 0 fit 6.44px, 4559x3219 | 80.8: ov 0 th 10 x 44 cl 0 fit 9.39px, 2514x1610 |
| l60 | 75.0: ov 0 th 0 x 266 cl 0 fit 4.11px, 6076x1378 | exit 1 | exit 1 | 75.2: ov 0 th 0 x 204 cl 0 fit 2.94px, 9147x2174 | 72.9: ov 0 th 16 x 204 cl 2 fit 4.81px, 6385x3524 | 75.8: ov 0 th 0 x 190 cl 0 fit 2.19px, 14037x2541 | 78.0: ov 0 th 0 x 451 cl 0 fit 9.06px, 3865x2225 | 67.2: ov 0 th 0 x 610 cl 0 fit 2.93px, 7575x7083 | 70.0: ov 0 th 31 x 192 cl 0 fit 4.39px, 5199x3446 |
| l120 | 71.0: ov 0 th 0 x 2317 cl 0 fit 2.63px, 9476x1916 | exit 1 | exit 1 | 70.2: ov 0 th 0 x 1707 cl 0 fit 1.72px, 15659x8310 | 61.1: ov 0 th 93 x 1907 cl 2 fit 1.91px, 10022x9039 | 69.1: ov 0 th 0 x 1948 cl 0 fit 1.08px, 28332x10860 | 70.8: ov 0 th 0 x 2712 cl 0 fit 4.42px, 3433x4559 | 70.1: ov 0 th 0 x 2437 cl 0 fit 1.45px, 7148x14337 | 54.4: ov 0 th 151 x 1646 cl 0 fit 2.03px, 8086x7441 |
| xl300 | 70.7: ov 0 th 0 x 8031 cl 0 fit 1.57px, 15932x3596 | exit 1 | exit 1 | exit 1 | 46.2: ov 0 th 540 x 5526 cl 6 fit 0.81px, 14418x21464 | 63.4: ov 0 th 0 x 6846 cl 75 fit 0.54px, 57354x27314 | 66.9: ov 3 th 39 x 10523 cl 14 [group boxes overlapping 2, nodes inside a foreign group 14] fit 3.44px, 5680x5854 | exit 1 | exit 1 |
| home_umlimator | 82.5: ov 0 th 0 x 82 cl 0 fit 10.28px, 2428x1006 | exit 1 | exit 1 | 83.5: ov 0 th 0 x 34 cl 0 fit 7.73px, 3477x1120 | 83.5: ov 0 th 2 x 45 cl 0 fit 8.9px, 3453x1375 | 78.9: ov 0 th 0 x 52 cl 0 fit 6.82px, 4507x1526 | 88.5: ov 0 th 0 x 59 cl 0 fit 18.67px, 818x906 | 78.5: ov 0 th 0 x 60 cl 0 fit 5.89px, 1929x3522 | 79.8: ov 0 th 7 x 40 cl 0 fit 8.04px, 3345x1586 |
| home_archify | 97.5: ov 0 th 0 x 0 cl 0 fit 10.6px, 2354x458 | 97.8: ov 0 th 0 x 0 cl 0 fit 10.69px, 643x1222 | 100.0: ov 0 th 0 x 0 cl 0 fit 12.37px, 651x1222 | 97.7: ov 0 th 0 x 0 cl 0 fit 10.64px, 2527x379 | 98.5: ov 0 th 0 x 1 cl 0 fit 13.07px, 2351x731 | 97.8: ov 0 th 0 x 0 cl 0 fit 10.69px, 2874x413 | 98.5: ov 0 th 0 x 1 cl 0 fit 18.67px, 1732x415 | 96.4: ov 0 th 0 x 1 cl 0 fit 10.75px, 3428x1257 | 98.5: ov 0 th 0 x 1 cl 0 fit 14px, 1895x582 |
| e_cycles | 94.8: ov 0 th 0 x 1 cl 0 fit 9.97px, 2504x402 | 99.9: ov 0 th 0 x 0 cl 0 fit 14px, 709x888 | 99.9: ov 0 th 0 x 0 cl 0 fit 14px, 709x888 | 97.2: ov 0 th 0 x 0 cl 0 fit 10.43px, 2578x414 | 99.8: ov 0 th 0 x 0 cl 0 fit 12.89px, 2383x658 | 98.9: ov 0 th 0 x 0 cl 0 fit 11.55px, 2659x476 | 100.0: ov 0 th 0 x 0 cl 0 fit 18.67px, 1650x379 | 96.0: ov 0 th 0 x 0 cl 0 fit 9.58px, 3848x932 | 98.9: ov 0 th 0 x 1 cl 0 fit 12.23px, 2198x496 |
| e_labels | 91.4: ov 0 th 0 x 0 cl 0 fit 6.94px, 3597x298 | exit 1 | exit 1 | 96.0: ov 0 th 0 x 0 cl 0 fit 9.64px, 2787x300 | 90.0: ov 0 th 0 x 0 cl 0 fit 4.97px, 6182x301 | 90.3: ov 0 th 0 x 1 cl 0 fit 7.16px, 4288x292 | 98.2: ov 0 th 0 x 0 cl 1 fit 11.33px, 3164x304 | 96.8: ov 0 th 0 x 0 cl 0 fit 10.09px, 3652x1007 | 98.1: ov 0 th 0 x 0 cl 0 fit 10.85px, 2477x324 |
| e_disconnected | 99.9: ov 0 th 0 x 0 cl 0 fit 13px, 966x523 | 99.9: ov 0 th 0 x 0 cl 0 fit 12px, 966x457 | 99.9: ov 0 th 0 x 0 cl 0 fit 12.3px, 971x457 | 99.8: ov 0 th 0 x 0 cl 0 fit 14px, 1020x520 | 100.0: ov 0 th 0 x 0 cl 0 fit 16px, 942x648 | 100.0: ov 0 th 0 x 0 cl 0 fit 16px, 1092x449 | 100.0: ov 0 th 0 x 0 cl 0 fit 18.67px, 810x483 | 100.0: ov 0 th 0 x 0 cl 0 fit 14.36px, 1831x1444 | 100.0: ov 0 th 0 x 0 cl 0 fit 14px, 930x579 |
| e_hub | 96.9: ov 0 th 0 x 0 cl 0 fit 10.4px, 1278x1350 | exit 1 | 81.9: ov 0 th 0 x 19 cl 0 fit 4.08px, 688x3180 | 96.6: ov 0 th 0 x 2 cl 0 fit 10.78px, 1120x1403 | 78.1: ov 0 th 14 x 14 cl 0 fit 10.38px, 766x1664 | 98.7: ov 0 th 0 x 2 cl 0 fit 16px, 1644x871 | 97.5: ov 0 th 0 x 4 cl 0 fit 18.67px, 693x848 | 87.8: ov 0 th 0 x 4 cl 0 fit 6.15px, 1335x3370 | 78.2: ov 0 th 8 x 16 cl 0 fit 7.54px, 679x2005 |
| e_nested | 91.9: ov 0 th 0 x 1 cl 0 fit 8.18px, 3053x360 | exit 1 | 93.9: ov 0 th 0 x 2 cl 0 fit 9.91px, 595x1308 | 90.8: ov 0 th 0 x 1 cl 0 fit 7.37px, 3650x339 | 98.7: ov 0 th 0 x 1 cl 0 fit 12.03px, 2554x904 | 91.7: ov 0 th 0 x 1 cl 0 fit 7.91px, 3884x544 | 98.7: ov 0 th 0 x 1 cl 0 fit 18.67px, 1664x516 | 98.6: ov 0 th 0 x 1 cl 0 fit 12.44px, 2964x1283 | 95.6: ov 0 th 1 x 2 cl 0 fit 11.92px, 2254x715 |

## Time: seconds to a usable picture = cold render + page draw (validated mode in brackets where the tool has one)

| Task | umlimator | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre |
|---|---|---|---|---|---|---|---|---|---|
| s8 | 1.967s = 1810+157 ms [4.1s] | 1.164s = 1095+69 ms [3.2s] | 0.671s = 602+69 ms | 0.979s = 979+0 ms | 0.037s = 37+0 ms | 0.04s = 40+0 ms | 0.086s = 86+0 ms | 1.42s = 870+550 ms | 0.883s = 883+0 ms |
| s16 | 2.849s = 2543+306 ms [5.6s] | 5.864s = 5783+81 ms [7.6s] | 6.264s = 6179+85 ms | 1.028s = 1028+0 ms | 0.044s = 44+0 ms | 0.046s = 46+0 ms | 0.102s = 102+0 ms | 1.445s = 875+570 ms | 0.89s = 890+0 ms |
| m30 | 2.898s = 2569+329 ms [6.0s] | 1.736s = 1644+92 ms [3.7s] | 1.697s = 1602+95 ms | 1.068s = 1068+0 ms | 0.043s = 43+0 ms | 0.047s = 47+0 ms | 0.107s = 107+0 ms | 1.498s = 891+607 ms | 1.241s = 1241+0 ms |
| l60 | 3.819s = 3107+712 ms [7.4s] | exit 1 | exit 1 | 1.338s = 1338+0 ms | 0.051s = 51+0 ms | 0.049s = 49+0 ms | 0.114s = 114+0 ms | 1.623s = 939+684 ms | 1.036s = 1036+0 ms |
| l120 | 3.424s = 3036+388 ms [6.2s] | exit 1 | exit 1 | 1.945s = 1945+0 ms | 0.061s = 61+0 ms | 0.062s = 62+0 ms | 0.134s = 134+0 ms | 1.914s = 1061+853 ms | 1.274s = 1274+0 ms |
| xl300 | 3.815s = 3112+703 ms [7.6s] | exit 1 | exit 1 | exit 1 | 0.116s = 116+0 ms | 0.117s = 117+0 ms | 0.187s = 187+0 ms | exit 1 | exit 1 |
| home_umlimator | 5.063s = 4409+654 ms [8.9s] | exit 1 | exit 1 | 1.06s = 1060+0 ms | 0.042s = 42+0 ms | 0.043s = 43+0 ms | 0.101s = 101+0 ms | 1.475s = 876+599 ms | 0.904s = 904+0 ms |
| home_archify | 1.954s = 1838+116 ms [4.1s] | 0.57s = 506+64 ms [2.3s] | 0.456s = 388+68 ms | 1.025s = 1025+0 ms | 0.042s = 42+0 ms | 0.043s = 43+0 ms | 0.093s = 93+0 ms | 1.418s = 858+560 ms | 0.871s = 871+0 ms |
| e_cycles | 1.994s = 1861+133 ms [4.2s] | 1.64s = 1561+79 ms [3.6s] | 2.296s = 2217+79 ms | 1.017s = 1017+0 ms | 0.04s = 40+0 ms | 0.045s = 45+0 ms | 0.096s = 96+0 ms | 1.423s = 872+551 ms | 0.876s = 876+0 ms |
| e_labels | 1.984s = 1857+127 ms [4.2s] | exit 1 | exit 1 | 1.033s = 1033+0 ms | 0.042s = 42+0 ms | 0.046s = 46+0 ms | 0.099s = 99+0 ms | 1.536s = 940+596 ms | 0.908s = 908+0 ms |
| e_disconnected | 1.976s = 1866+110 ms [4.2s] | 0.402s = 334+68 ms [2.3s] | 0.354s = 289+65 ms | 1.021s = 1021+0 ms | 0.04s = 40+0 ms | 0.045s = 45+0 ms | 0.097s = 97+0 ms | 1.414s = 852+562 ms | 0.872s = 872+0 ms |
| e_hub | 3.753s = 3400+353 ms [6.7s] | exit 1 | 0.771s = 696+75 ms | 1.034s = 1034+0 ms | 0.041s = 41+0 ms | 0.046s = 46+0 ms | 0.101s = 101+0 ms | 1.446s = 865+581 ms | 0.881s = 881+0 ms |
| e_nested | 2.036s = 1843+193 ms [4.2s] | exit 1 | 1.692s = 1625+67 ms | 0.989s = 989+0 ms | 0.043s = 43+0 ms | 0.042s = 42+0 ms | 0.097s = 97+0 ms | 1.429s = 865+564 ms | 0.866s = 866+0 ms |

## Stability: same geometry on every run / same bytes on every run; artifact size

| Task | umlimator | archify | archify-standard | mermaid | d2 | d2-elk | graphviz | likec4 | mermaid-dagre |
|---|---|---|---|---|---|---|---|---|---|
| s8 | same / same bytes; 1151 KB | same / same bytes; 920 KB | same / same bytes; 920 KB | same / same bytes; 208 KB | same / same bytes; 16 KB | same / same bytes; 16 KB | same / same bytes; 8 KB | same / bytes differ; 3971 KB | same / same bytes; 207 KB |
| s16 | same / same bytes; 1153 KB | same / same bytes; 941 KB | same / same bytes; 941 KB | same / same bytes; 233 KB | same / same bytes; 30 KB | same / same bytes; 28 KB | same / same bytes; 17 KB | same / bytes differ; 4001 KB | same / same bytes; 229 KB |
| m30 | same / same bytes; 1155 KB | same / same bytes; 979 KB | same / same bytes; 979 KB | same / same bytes; 273 KB | same / same bytes; 49 KB | same / same bytes; 48 KB | same / same bytes; 33 KB | same / bytes differ; 4052 KB | same / same bytes; 266 KB |
| l60 | same / same bytes; 1162 KB | exit 1 | exit 1 | same / same bytes; 401 KB | same / same bytes; 119 KB | same / same bytes; 113 KB | same / same bytes; 78 KB | same / bytes differ; 4199 KB | same / same bytes; 375 KB |
| l120 | same / same bytes; 1174 KB | exit 1 | exit 1 | same / same bytes; 716 KB | same / same bytes; 351 KB | same / same bytes; 315 KB | same / same bytes; 165 KB | same / bytes differ; 4486 KB | same / same bytes; 640 KB |
| xl300 | same / same bytes; 1209 KB | exit 1 | exit 1 | exit 1 | same / same bytes; 858 KB | same / same bytes; 871 KB | same / same bytes; 406 KB | exit 1 | exit 1 |
| home_umlimator | same / same bytes; 1154 KB | exit 1 | exit 1 | same / same bytes; 259 KB | same / same bytes; 48 KB | same / same bytes; 44 KB | same / same bytes; 28 KB | same / bytes differ; 4031 KB | same / same bytes; 264 KB |
| home_archify | same / same bytes; 1152 KB | same / same bytes; 926 KB | same / same bytes; 926 KB | same / same bytes; 211 KB | same / same bytes; 20 KB | same / same bytes; 19 KB | same / same bytes; 10 KB | same / bytes differ; 3980 KB | same / same bytes; 211 KB |
| e_cycles | same / same bytes; 1152 KB | same / same bytes; 933 KB | same / same bytes; 934 KB | same / same bytes; 226 KB | same / same bytes; 24 KB | same / same bytes; 23 KB | same / same bytes; 14 KB | same / bytes differ; 3983 KB | same / same bytes; 224 KB |
| e_labels | same / same bytes; 1152 KB | exit 1 | exit 1 | same / same bytes; 212 KB | same / same bytes; 24 KB | same / same bytes; 23 KB | same / same bytes; 10 KB | same / bytes differ; 3977 KB | same / same bytes; 211 KB |
| e_disconnected | same / bytes differ; 1151 KB | same / same bytes; 923 KB | same / same bytes; 923 KB | same / same bytes; 209 KB | same / same bytes; 16 KB | same / same bytes; 16 KB | same / same bytes; 9 KB | same / bytes differ; 3971 KB | same / same bytes; 208 KB |
| e_hub | same / same bytes; 1153 KB | exit 1 | same / same bytes; 948 KB | same / same bytes; 229 KB | same / same bytes; 30 KB | same / same bytes; 28 KB | same / same bytes; 19 KB | same / bytes differ; 4003 KB | same / same bytes; 232 KB |
| e_nested | same / bytes differ; 1152 KB | exit 1 | same / same bytes; 930 KB | same / same bytes; 218 KB | same / same bytes; 23 KB | same / same bytes; 22 KB | same / same bytes; 12 KB | same / bytes differ; 3991 KB | same / same bytes; 216 KB |

## Edit stability (m30 -> one node and two edges added; m30 -> one node removed)

| Tool | add: order kept | add: mean shift | add: nodes moved | del: order kept | del: mean shift | del: nodes moved | score (mean) |
|---|---|---|---|---|---|---|---|
| umlimator | 83% | 1% of diagonal | 27% | 93% | 1% of diagonal | 10% | 76.1 |
| archify | 100% | 2% of diagonal | 40% | 99% | 3% of diagonal | 45% | 99.3 |
| archify-standard | 100% | 2% of diagonal | 40% | 99% | 3% of diagonal | 45% | 99.3 |
| mermaid | 18% | 5% of diagonal | 90% | 18% | 5% of diagonal | 79% | 0.0 |
| d2 | 89% | 3% of diagonal | 57% | 75% | 6% of diagonal | 79% | 64.8 |
| d2-elk | 37% | 6% of diagonal | 87% | 66% | 4% of diagonal | 100% | 16.0 |
| graphviz | 90% | 1% of diagonal | 37% | 71% | 4% of diagonal | 48% | 61.1 |
| likec4 | 89% | 2% of diagonal | 33% | 68% | 8% of diagonal | 66% | 56.5 |
| mermaid-dagre | 74% | 8% of diagonal | 97% | 95% | 1% of diagonal | 35% | 69.1 |
| umlimator (CLI diff, opt-in stable layout) | 83% | 1% of diagonal | 27% | 77% | 1% of diagonal | 17% | 60.3 |

## Robustness

| Tool | r_dangling (edge to an undeclared node) | r_single (one node) |
|---|---|---|
| umlimator | PASS: refuses and names it ("map model problems: edge n_orders->n_ghost has an unknown end") | PASS |
| archify | PASS: refuses and names it ("e source, set /connections/10/to to verified node id "n_db"; if "n_gw" is the intended target in the source, set /connections/10/to to verified node id "n_gw".") | PASS |
| archify-standard | PASS: refuses and names it ("e source, set /connections/10/to to verified node id "n_db"; if "n_gw" is the intended target in the source, set /connections/10/to to verified node id "n_gw".") | PASS |
| mermaid | FAIL: silently draws a phantom node (1) | PASS |
| d2 | FAIL: silently draws a phantom node (1) | PASS |
| d2-elk | FAIL: silently draws a phantom node (1) | PASS |
| graphviz | FAIL: silently draws a phantom node (1) | PASS |
| likec4 | PASS: draws and warns ("bench/competitive/out/raw/likec4/work/r_dangling.c4.ws/model.c4 Line 29: Could not resolve reference to Referenceable named 'n_ghost'. Line 29: Target not resolved") | PASS |
| mermaid-dagre | FAIL: silently draws a phantom node (1) | PASS |

## Issues per task (first few, as read from the drawn picture)

### umlimator

- e_cycles: e11 n_retry>n_retry: not drawn; e14 n_review>n_review: not drawn; e16 n_sign>n_arch: not drawn; e18 n_ledger>n_audit: not drawn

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

- xl300: ules/@mermaid-js/mermaid-cli/src/index.js:690:22) at fromText (bench/competitive/deps/mermaid/node_modules/mermaid/dist/mermaid.esm.mjs:1340:17) 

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
- xl300: deps/likec4/node_modules/likec4/dist/cli/index.mjs:169:4028) at async Object.handler (bench/competitive/deps/likec4/node_modules/likec4/dist/cli/index.mjs:202:2861) 
- e_cycles: e11 n_retry>n_retry: not drawn; e14 n_review>n_review: not drawn; e15: label "files copy" drawn as "[...]"; e16 n_sign>n_arch: not drawn

### mermaid-dagre

- s8: n_orders>n_cache through n_mail
- s16: n002>n006 through n003; n004>n008 through n009; n004>n008 through n010
- m30: n005>n006 through n008; n000>n010 through n008; n011>n012 through n016
- l60: n007>n009 through n011; n006>n010 through n012; n003>n014 through n005
- l120: n001>n011 through n007; n001>n011 through n012; n001>n012 through n007
- xl300: ules/@mermaid-js/mermaid-cli/src/index.js:690:22) at fromText (bench/competitive/deps/mermaid/node_modules/mermaid/dist/mermaid.esm.mjs:1340:17) 
- home_umlimator: n19>n24 through n00; n19>n24 through n20; n20>n24 through n00
- e_hub: n_hub>n_s22 through n_s18; n_hub>n_s23 through n_s18; n_hub>n_s23 through n_s22
- e_nested: n_job>n_obj through n_api
