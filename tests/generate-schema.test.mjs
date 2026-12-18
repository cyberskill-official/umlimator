import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GENERATED, buildSchema, renderSchema } from '../tools/generate-schema.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

test('lib/umlimator.schema.json is exactly what tools/generate-schema.mjs builds from tools/schema-base.json', () => {
  assert.equal(renderSchema(buildSchema()), readFileSync(join(ROOT, 'lib/umlimator.schema.json'), 'utf8'));
  assert.ok(readFileSync(join(ROOT, 'tools/schema-base.json'), 'utf8').includes(GENERATED), 'the base keeps its placeholders');
  assert.ok(!readFileSync(join(ROOT, 'lib/umlimator.schema.json'), 'utf8').includes(GENERATED), 'the output fills every placeholder');
});

test('generate-schema --check fails on a hand edit to lib/umlimator.schema.json', () => {
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-schema-'));
  try {
    for (const rel of ['tools/generate-schema.mjs', 'tools/main.mjs', 'tools/schema-base.json', 'src', 'examples']) {
      cpSync(join(ROOT, rel), join(dir, rel), { recursive: true });
    }
    mkdirSync(join(dir, 'lib'));
    const good = readFileSync(join(ROOT, 'lib/umlimator.schema.json'), 'utf8');
    const run = () => spawnSync(process.execPath, [join(dir, 'tools/generate-schema.mjs'), '--check'], { cwd: dir, encoding: 'utf8' });

    writeFileSync(join(dir, 'lib/umlimator.schema.json'), good);
    assert.equal(run().status, 0);

    writeFileSync(join(dir, 'lib/umlimator.schema.json'), good.replace('"umlimator map model"', '"umlimator map model (edited)"'));
    const bad = run();
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /differs from what tools\/generate-schema\.mjs generates/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
