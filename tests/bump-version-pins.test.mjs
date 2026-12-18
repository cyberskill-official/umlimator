// tools/bump-version.mjs --check covers the hub's deploy pins and fails when a version pattern stops matching.
// Each case runs checkVersions() on a copy of the files it reads, so the working tree is never touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkVersions } from '../tools/bump-version.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function copyTree() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'um-bump-'));
  const files = [
    'package.json', 'README.md', 'RELEASE_NOTES.md', 'docs/api/index.md', 'docs/use/cli.md', 'docs/use/github-action.md',
    'packages/hub/src/security.js', 'packages/vscode/src/extension.js', 'plugins/umlimator/.claude-plugin/plugin.json',
    '.claude-plugin/marketplace.json', 'packages/policy/src/formatters.js',
    'deploy/helm/umlimator-hub/Chart.yaml', 'deploy/helm/umlimator-hub/values.yaml', 'deploy/k8s/manifests.yaml'
  ];
  for (const d of fs.readdirSync(path.join(ROOT, 'packages'))) {
    for (const f of ['package.json', 'build.gradle.kts']) {
      if (fs.existsSync(path.join(ROOT, 'packages', d, f))) files.push(`packages/${d}/${f}`);
    }
  }
  for (const rel of files) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, rel), path.join(dir, rel));
  }
  return dir;
}

const edit = (dir, rel, fn) => fs.writeFileSync(path.join(dir, rel), fn(fs.readFileSync(path.join(dir, rel), 'utf8')));

test('bump-version --check: the copy of the tree passes as is', () => {
  const dir = copyTree();
  try {
    const res = checkVersions(dir);
    assert.deepEqual(res.errors, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bump-version --check: a stale Helm chart, image tag or k8s manifest pin fails', () => {
  const stale = '2026.12.1';
  for (const [rel, re] of [
    ['deploy/helm/umlimator-hub/Chart.yaml', /^appVersion: .*$/m],
    ['deploy/helm/umlimator-hub/Chart.yaml', /^version: .*$/m],
    ['deploy/helm/umlimator-hub/values.yaml', /^ {2}tag: .*$/m],
    ['deploy/k8s/manifests.yaml', /hub:\d+\.\d+\.\d+/]
  ]) {
    const dir = copyTree();
    try {
      edit(dir, rel, txt => txt.replace(re, m => m.replace(/\d{4}\.\d+\.\d+/, stale)));
      const res = checkVersions(dir);
      assert.ok(res.errors.some(e => e.startsWith(rel) && e.includes(stale)), `${rel}: ${res.errors.join('; ')}`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('bump-version --check: a version pattern with no match (formatters.js reworded) is an error, not a silent pass', () => {
  const dir = copyTree();
  try {
    edit(dir, 'packages/policy/src/formatters.js', txt => txt.replace(/name\s*:\s*'@cyberskill\/umlimator-policy'/, "name: 'renamed-tool'"));
    const res = checkVersions(dir);
    assert.ok(res.errors.some(e => e.startsWith('packages/policy/src/formatters.js') && /found 0/.test(e)), res.errors.join('; '));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
