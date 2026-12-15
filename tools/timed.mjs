#!/usr/bin/env node
// Runs the timed tests (titles ending "(timed)") one file at a time, as `npm test` and CI's timed jobs do, and runs those
// that failed again, up to twice, before it fails. A timed test measures CPU time (tests/clock.mjs), which a loaded machine
// does not stretch the way it stretches wall time, yet a sample still varies with what shares the core's caches; a run
// that fails on noise passes on the next attempt, while code that grew slower (a quadratic step, say) fails every one.
// Every rerun is printed, and the tests it runs with it, so a test that needs one stays visible. Needs Node 24.7 or later for the
// reruns (--test-rerun-failures); on an older Node the timed tests run once.
//   node tools/timed.mjs [more node --test arguments: --test-shard=1/3, reporters, files]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ATTEMPTS = 3;
const args = process.argv.slice(2);
const dir = mkdtempSync(join(tmpdir(), 'umlimator-timed-')), state = join(dir, 'rerun.json');
const rerun = process.allowedNodeEnvironmentFlags.has('--test-rerun-failures');
const run = extra => spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-name-pattern=\\(timed\\)',
  ...(rerun ? [`--test-rerun-failures=${state}`] : []), ...extra], { stdio: 'inherit' }).status;
// a rerun reports to stdout only: the reporters the first run was given (a file list CI compares) keep what it wrote
const noReporters = args.filter((a, i) => !/^--test-reporter(-destination)?(=|$)/.test(a) && !/^--test-reporter(-destination)?$/.test(args[i - 1] || ''));
try {
  let status = run(args);
  for (let attempt = 2; status !== 0 && rerun && attempt <= ATTEMPTS; attempt++) {
    console.log(`\n# tools/timed.mjs: attempt ${attempt} of ${ATTEMPTS}: the timed tests that failed run again (those that passed say "passed on attempt")`);
    status = run(noReporters);
  }
  process.exitCode = status ?? 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
