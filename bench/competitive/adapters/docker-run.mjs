// node docker-run.mjs <src> <out> <docker run args...>
// One cold run of a tool in a container: `docker run --rm -i <args>` with <src> on stdin and stdout written to <out>
// (no volume mounts, so the container sees nothing but the source). Exit code and stderr are the container's; on a
// non-zero exit <out> is removed. The wall-clock the harness measures includes starting the container.
// ponytail: a SIGKILL on timeout kills this process but not the container; `docker ps` then shows it until it ends.
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream, rmSync } from 'node:fs';

const [src, out, ...args] = process.argv.slice(2);
const sink = createWriteStream(out);
const c = spawn('docker', ['run', '--rm', '-i', ...args], { stdio: ['pipe', 'pipe', 'inherit'] });
createReadStream(src).pipe(c.stdin);
c.stdout.pipe(sink);
c.on('error', (e) => { console.error(String(e)); process.exitCode = 1; });
c.on('close', (code) => sink.end(() => { if (code !== 0) rmSync(out, { force: true }); process.exitCode = code ?? 1; }));
