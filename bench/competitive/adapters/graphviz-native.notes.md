# Graphviz adapter notes, native build (`graphviz-native.mjs`)

Added 2026-12-15 (DEVIATIONS.md 12). Same DOT source, page `ready` and `extract` as `graphviz.mjs` (see
`graphviz.notes.md`); only the program that draws differs.

## Why a container

The WASM build in `graphviz.mjs` estimates text width from built-in tables (CJK labels stick out of their boxes) and
dropped 4 edges at 300 nodes. A native build measures text with pango/cairo. The bench machine has no native Graphviz,
and the official macOS build (`Darwin_24.6.0_Graphviz-16.1.2-Darwin.zip`) links pango, cairo, gd, glib and others from
Homebrew at unpinned versions, so it is not a pinned route. The adapter runs the official Linux build in a container on
every OS, so macOS and Linux draw with the same binary.

## Install (`setup.sh`, `docker/graphviz/Dockerfile`)

- Base: `ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391`, built and run with
  `--platform linux/amd64`.
- Graphviz: `ubuntu_24.04_graphviz-16.1.2-cmake.deb` from the Graphviz project's GitLab release 16.1.2, SHA-256
  `512a25f915f767da8618ad1a11a3b8d78ae8fba05137f0a16eea6da8760945db` (checked in the build). The package declares no
  dependencies, so its libraries (cairo, pango, gd, gts, ltdl, expat, rsvg, webp, gdk-pixbuf, X11 libs, poppler,
  ghostscript) and fonts (`fonts-liberation`, `fonts-noto-cjk`) come from the Ubuntu archive as of snapshot
  `20261215T000000Z`. `dot -c` registers the plugins.
- Image tag `umlimator-bench-graphviz:16.1.2`. `dot -V`: `dot - graphviz version 16.1.2 (20261121.0218)`.

## What is run

`node adapters/docker-run.mjs <src.dot> <out.svg> --platform linux/amd64 umlimator-bench-graphviz:16.1.2 -Tsvg`:
`docker run --rm -i ...` with the source on stdin and the SVG from stdout, no volume mounted. A DOT error exits
non-zero with Graphviz's message on stderr and no artifact.

- The measured time includes starting the container (about 1.5-2.5 s on the bench machine, where the amd64 image runs
  under emulation on arm64). T is not comparable with tools that run as a local process.
- The SVG says `font-family="Times,serif"`; dot measured it with Liberation Serif (metric-compatible with Times New
  Roman) and Noto CJK, and Chrome draws it with its own serif font.

## Selftest (2026-12-15)

`node bench/competitive/adapters/selftest.mjs graphviz-native`: exit 0, nodes 8/8, groups 3/3, edges 10/10, no
missing or unknown ids, no label mismatch.
