#!/usr/bin/env bash
# Installs every benchmarked tool at its pinned version, inside bench/competitive/ only (macOS or Linux; Node 24, git,
# curl, tar; Docker for graphviz-native and plantuml; Google Chrome for the browser). Safe to run again.
#   bash bench/competitive/setup.sh            # everything
#   SKIP_DOCKER=1 bash bench/competitive/setup.sh   # no container tools (graphviz-native, plantuml are then not run)
# Nothing here is part of the umlimator package and nothing it fetches is committed (see .gitignore).
set -euo pipefail
cd "$(dirname "$0")"
DEPS="$PWD/deps"

say() { printf '\n== %s\n' "$*"; }
sha256() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }

# 1. npm packages, each from its own lockfile (exact versions and integrity hashes). Install scripts are not run:
#    none of the tools needs one, and puppeteer's would download a browser.
for t in harness graphviz likec4 mermaid; do
  say "npm ci deps/$t"
  (cd "$DEPS/$t" && PUPPETEER_SKIP_DOWNLOAD=1 npm ci --ignore-scripts --no-audit --no-fund)
done

# 2. The Chrome the Mermaid CLI drives (the same system Chrome the harness uses). CHROME_PATH overrides.
CHROME="${CHROME_PATH:-}"
if [ -z "$CHROME" ]; then
  case "$(uname -s)" in
    Darwin) CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ;;
    *) CHROME="$(command -v google-chrome || command -v google-chrome-stable || true)" ;;
  esac
fi
[ -x "$CHROME" ] || { echo "Google Chrome not found (set CHROME_PATH)"; exit 1; }
printf '{ "executablePath": "%s" }\n' "$CHROME" > "$DEPS/mermaid/puppeteer.json"
say "Chrome: $("$CHROME" --version)"

# 3. D2 v0.11.0, official release binary (SHA-256 as GitHub's release API lists it).
D2V=0.11.0
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) D2A=macos-arm64; D2S=d36b9d028b62578224aae55c102a1919ef9dc77fb404723e488456aebafa676b ;;
  Darwin-x86_64) D2A=macos-amd64; D2S=bc9c3629aa76873f99049e6e2b82302856b2f99f44db8ddeaec3bb4a11d9994b ;;
  Linux-x86_64) D2A=linux-amd64; D2S=ea30b3d25ff70632f54f57d53970c8e782d50ae5448f3328897feea1fc280460 ;;
  Linux-aarch64|Linux-arm64) D2A=linux-arm64; D2S=8720aed8dde8b69508fb6d4dd860db1788bf22732cd2e08c127c1e7cdff59d8e ;;
  *) echo "no D2 release for $(uname -s)-$(uname -m)"; exit 1 ;;
esac
mkdir -p "$DEPS/d2"
TGZ="$DEPS/d2/d2-v$D2V-$D2A.tar.gz"
if [ ! -f "$TGZ" ] || [ "$(sha256 "$TGZ")" != "$D2S" ]; then
  say "download D2 $D2V $D2A"
  curl -fsSL -o "$TGZ" "https://github.com/terrastruct/d2/releases/download/v$D2V/d2-v$D2V-$D2A.tar.gz"
fi
[ "$(sha256 "$TGZ")" = "$D2S" ] || { echo "D2 archive SHA-256 mismatch"; exit 1; }
rm -rf "$DEPS/d2/d2-v$D2V" && tar -xzf "$TGZ" -C "$DEPS/d2"
say "D2: $("$DEPS/d2/d2-v$D2V/bin/d2" --version)"

# 4. Archify, cloned at the exact commit measured (Apache-2.0; nothing of it is committed here). A dot folder, so
#    `node --test` never runs its tests.
ARCHIFY_SHA=3383334ae2d443457af080e4f611e94c26cf12a6
A="$DEPS/.archify"
if [ "$(git -C "$A" rev-parse HEAD 2>/dev/null || true)" != "$ARCHIFY_SHA" ]; then
  say "fetch Archify $ARCHIFY_SHA"
  rm -rf "$A" && git init -q "$A"
  git -C "$A" fetch -q --depth 1 https://github.com/tt-a1i/archify.git "$ARCHIFY_SHA"
  git -C "$A" -c advice.detachedHead=false checkout -q FETCH_HEAD
fi
[ "$(git -C "$A" rev-parse HEAD)" = "$ARCHIFY_SHA" ] || { echo "Archify is not at $ARCHIFY_SHA"; exit 1; }
say "Archify: $(node -p "require('$A/archify/package.json').version") (git $(git -C "$A" rev-parse --short=7 HEAD))"

# 4b. The home_archify dataset is converted from Archify's own example at that commit (gen.mjs), so nothing of
#     Archify's is committed; it must match its line in data.sha256.
T="$(mktemp -d)"; node gen.mjs "$T" >/dev/null && cp "$T/home_archify.json" data/home_archify.json && rm -rf "$T"
grep ' data/home_archify.json$' data.sha256 | { if command -v sha256sum >/dev/null; then sha256sum -c -; else shasum -a 256 -c -; fi; }

# 5. Container tools: PlantUML's official image by digest; native Graphviz built from docker/graphviz/Dockerfile.
if [ -n "${SKIP_DOCKER:-}" ] || ! docker info >/dev/null 2>&1; then
  say "Docker not available: graphviz-native and plantuml are skipped"
else
  say "docker: PlantUML 1.2026.10"
  docker pull -q "plantuml/plantuml:1.2026.10@sha256:2cf2f097652701319e29b9e6a809e68d4ddb06fbeeb696705c097da8fa6d0507"
  say "docker: native Graphviz 16.1.2"
  docker build -q --platform linux/amd64 -t umlimator-bench-graphviz:16.1.2 docker/graphviz
  docker run --rm --platform linux/amd64 umlimator-bench-graphviz:16.1.2 -V
fi
say "setup done"
