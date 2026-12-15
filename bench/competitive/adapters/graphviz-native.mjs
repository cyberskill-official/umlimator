// Graphviz adapter, native build: the same DOT source, page and extraction as graphviz.mjs (the WASM build), drawn
// by the official Graphviz 16.1.2 Linux build with pango/cairo text measurement, run in a container
// (docker/graphviz/Dockerfile, built by setup.sh). See graphviz-native.notes.md.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export { toSource, ready, extract } from './graphviz.mjs';
export const IMAGE = 'umlimator-bench-graphviz:16.1.2', PLATFORM = 'linux/amd64';
const WRAP = fileURLToPath(new URL('./docker-run.mjs', import.meta.url));

export const meta = {
  tool: 'graphviz-native',
  // `dot -V` prints `dot - graphviz version 16.1.2 (20261121.0218)` on stderr
  version: spawnSync('docker', ['run', '--rm', '--platform', PLATFORM, IMAGE, '-V'], { encoding: 'utf8' }).stderr.match(/version (\S+)/)?.[1] ?? 'not installed (run setup.sh)',
  role: 'direct',
  config: `official Graphviz build for Ubuntu 24.04 (cmake .deb) in a container (${PLATFORM}; emulated on arm64), pango/cairo text measurement, fonts-liberation + fonts-noto-cjk; dot -Tsvg; same DOT as graphviz (rankdir from the hint, node [shape=box], groups as clusters); time includes container start`,
  artifact: 'svg',
};

export function cmd(srcPath, outPath) {
  return ['node', WRAP, srcPath, outPath, '--platform', PLATFORM, IMAGE, '-Tsvg'];
}
