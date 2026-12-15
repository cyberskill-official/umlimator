// node likec4-run.mjs <src.c4> <out.html>
// `likec4 build` reads a source DIRECTORY and writes a site DIRECTORY, so this gives the one source file its own
// folder (<src>.ws/, the same path on every run of the same source: LikeC4 hashes the source path into relation ids),
// runs the documented CLI (`likec4 build --output-single-file -o <dir> <srcdir>`) and moves the untouched index.html
// to <out.html>. The CLI entry is imported into this process (no child), so killing this process on a timeout leaves
// nothing running.
import { copyFileSync, mkdirSync, renameSync, rmSync } from 'node:fs';

const [src, out] = process.argv.slice(2);
const ws = src + '.ws', site = out + '.site';
for (const d of [ws, site, out]) rmSync(d, { recursive: true, force: true });
mkdirSync(ws, { recursive: true });
copyFileSync(src, ws + '/model.c4');
process.on('exit', (code) => {
  try { renameSync(site + '/index.html', out); } catch { if (!code) process.exitCode = 1; }
  for (const d of [ws, site]) rmSync(d, { recursive: true, force: true });
});
process.env.NO_COLOR = '1';
process.argv = [process.argv[0], 'likec4', 'build', '--output-single-file', '-o', site, ws];
await import('../deps/likec4/node_modules/likec4/bin/likec4.mjs');
