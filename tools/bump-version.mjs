#!/usr/bin/env node
/**
 * Single source of truth for bumping and validating `YYYY.M.INT` release versions:
 *   node tools/bump-version.mjs --check        # verify versions & doc/package parity
 *   node tools/bump-version.mjs --next         # bump to YYYY.M.(INT+1) using current UTC date
 *   node tools/bump-version.mjs <YYYY.M.INT>   # bump explicitly (use --force to allow counter skip/override)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nextCalver, parseCalver } from './semver.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_FILES = new Set(['RELEASE_NOTES.md', 'CHANGELOG.md']);
const SKIP_DIRS = new Set(['node_modules', '.git', '.vitepress', 'engine', 'dist', '.cache']);
const TEXT_EXT = /\.(mjs|js|cjs|ts|json|md|yml|yaml|kts|html|css|txt)$/;

function readJson(rel) {
  return JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
}

function* walk(abs) {
  if (!existsSync(abs)) return;
  const st = statSync(abs);
  if (st.isFile()) {
    yield abs;
    return;
  }
  for (const name of readdirSync(abs).sort()) {
    if (SKIP_DIRS.has(name)) continue;
    yield* walk(join(abs, name));
  }
}

function collectVersionFiles() {
  const pkgRoot = readJson('package.json');
  const cur = pkgRoot.version;
  const dirs = readdirSync(join(ROOT, 'packages'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => `packages/${d.name}`)
    .sort();
  return { cur, dirs };
}

/** @param {string} [root] the repository root (a copy of it in tests) */
export function checkVersions(root = ROOT) {
  const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
  const errors = [];
  const rootPkg = readJson('package.json');
  const v = rootPkg.version;
  const parsed = parseCalver(v);
  if (!parsed) {
    errors.push(`package.json version "${v}" does not match YYYY.M.INT (e.g. 2026.12.1)`);
  }

  const pkgDirs = readdirSync(join(root, 'packages'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  for (const dir of pkgDirs) {
    const manifestRel = `packages/${dir}/package.json`;
    if (existsSync(join(root, manifestRel))) {
      const p = readJson(manifestRel);
      if (p.version !== v) {
        errors.push(`${manifestRel} version "${p.version}" != root "${v}"`);
      }
      if (p.peerDependencies && '@cyberskill/umlimator' in p.peerDependencies) {
        const wantPeer = `>=${v}`;
        if (p.peerDependencies['@cyberskill/umlimator'] !== wantPeer) {
          errors.push(`${manifestRel} peerDependencies["@cyberskill/umlimator"] = "${p.peerDependencies['@cyberskill/umlimator']}" != "${wantPeer}"`);
        }
      }
    }
    const gradleRel = `packages/${dir}/build.gradle.kts`;
    if (existsSync(join(root, gradleRel))) {
      const kt = readFileSync(join(root, gradleRel), 'utf8');
      const m = kt.match(/^version\s*=\s*"([^"]+)"/m);
      if (!m || m[1] !== v) {
        errors.push(`${gradleRel} version "${m?.[1]}" != root "${v}"`);
      }
    }
  }

  for (const [rel, re, minMatches = 1] of [
    ['packages/hub/src/security.js', /version\s*[:=]\s*['"](\d{4}\.\d+\.\d+)['"]/g],
    ['packages/vscode/src/extension.js', /version\s*:\s*'([^']+)'/g],
    ['plugins/umlimator/.claude-plugin/plugin.json', /"version"\s*:\s*"([^"]+)"/g],
    ['.claude-plugin/marketplace.json', /"version"\s*:\s*"([^"]+)"/g],
    // the SARIF tool driver's own version (the file's other `version: '2.1.0'` is the SARIF spec's)
    ['packages/policy/src/formatters.js', /name\s*:\s*'@cyberskill\/umlimator-policy'\s*,\s*version\s*:\s*'([^']+)'/g],
    // the hub's deploy artifacts pin the image tag and chart version
    ['deploy/helm/umlimator-hub/Chart.yaml', /^(?:version|appVersion):\s*"?([^"\s]+)"?\s*$/gm, 2],
    ['deploy/helm/umlimator-hub/values.yaml', /^\s+tag:\s*"?([^"\s]+)"?\s*$/gm],
    ['deploy/k8s/manifests.yaml', /app\.kubernetes\.io\/version:\s*"?([^"\s]+)"?/g],
    ['deploy/k8s/manifests.yaml', /image:\s*\S*\/umlimator\/hub:(\S+)/g],
  ]) {
    const txt = readFileSync(join(root, rel), 'utf8');
    const matches = [...txt.matchAll(re)];
    // A pattern that stops matching (the file was reworded or moved) must fail the check, not pass silently.
    if (matches.length < minMatches) {
      errors.push(`${rel}: expected ${minMatches} version pin(s) matching ${re}, found ${matches.length}`);
    }
    for (const m of matches) {
      if (m[1] !== v) errors.push(`${rel} version "${m[1]}" != root "${v}"`);
    }
  }

  for (const rel of ['README.md', 'docs/api/index.md', 'docs/use/cli.md', 'docs/use/github-action.md']) {
    const txt = readFileSync(join(root, rel), 'utf8');
    for (const m of txt.matchAll(/@cyberskill\/umlimator@(\d+\.\d+\.\d+)/g)) {
      if (m[1] !== v) errors.push(`${rel} pins @cyberskill/umlimator@${m[1]} != ${v}`);
    }
    for (const m of txt.matchAll(/cyberskill-official\/umlimator(?:\.git\b|\s+|#)v(\d+\.\d+\.\d+)/g)) {
      if (m[1] !== v) errors.push(`${rel} pins v${m[1]} != v${v}`);
    }
    // git clone --branch vX.Y.Z https://.../umlimator.git (the tag before the URL)
    for (const m of txt.matchAll(/--branch\s+v(\d+\.\d+\.\d+)\s+\S*cyberskill-official\/umlimator\b/g)) {
      if (m[1] !== v) errors.push(`${rel} pins --branch v${m[1]} != v${v}`);
    }
  }

  if (parsed) {
    const rn = readFileSync(join(root, 'RELEASE_NOTES.md'), 'utf8');
    if (!new RegExp(`^## v${v.replace(/\./g, '\\.')}\\b`, 'm').test(rn)) {
      errors.push(`RELEASE_NOTES.md missing "## v${v}" section`);
    }
  }

  return { ok: errors.length === 0, version: v, errors };
}

function collectGitReleaseBullets(targetVersion) {
  let range = '';
  try {
    const latestTag = execFileSync('git', ['describe', '--tags', '--abbrev=0', '--match', 'v*.*.*'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    if (latestTag) range = `${latestTag}..HEAD`;
  } catch {
    range = '';
  }
  const args = range ? ['log', range, '--pretty=format:%s'] : ['log', '-n', '20', '--pretty=format:%s'];
  try {
    const raw = execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const lines = raw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s && !/^chore\(release\):/i.test(s));
    if (lines.length > 0) {
      return lines.map((s) => `- ${s}`).join('\n');
    }
  } catch {
    // Fall back to default bullet if git history is unavailable.
  }
  return `- Release v${targetVersion}.`;
}

function updateReleaseNotes(targetVersion) {
  const notesPath = join(ROOT, 'RELEASE_NOTES.md');
  const todayIso = new Date().toISOString().slice(0, 10);
  const raw = existsSync(notesPath) ? readFileSync(notesPath, 'utf8') : '# Release Notes\n\n---\n';
  const escaped = targetVersion.replace(/\./g, '\\.');
  if (new RegExp(`^## v${escaped}\\b`, 'm').test(raw)) {
    return false;
  }

  const bullets = collectGitReleaseBullets(targetVersion);
  const section = `## v${targetVersion} (${todayIso}, dist-tag \`latest\`)\n\n${bullets}\n\n---\n`;
  const divider = /^---\s*\r?\n/m.exec(raw);
  if (divider) {
    const pos = divider.index + divider[0].length;
    writeFileSync(notesPath, `${raw.slice(0, pos)}\n${section}${raw.slice(pos)}`);
    return true;
  }

  const firstVersion = /^## v\d/m.exec(raw);
  if (firstVersion) {
    writeFileSync(notesPath, `${raw.slice(0, firstVersion.index)}${section}\n${raw.slice(firstVersion.index)}`);
  } else {
    const sep = raw.endsWith('\n') ? '\n' : '\n\n';
    writeFileSync(notesPath, `${raw}${sep}${section}`);
  }
  return true;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function replaceVersionInLine(line, current, target) {
  const re = new RegExp(`(?<![0-9])(?<!\\d\\.)${escapeRegExp(current)}(?![0-9]|\\.\\d)`, 'g');
  return line.replace(re, target);
}

function replaceAllOccurrences(current, target) {
  const roots = ['package.json', 'README.md', 'action.yml', '.claude-plugin', 'packages', 'plugins', 'docs', 'tools', 'deploy'];
  let fileCount = 0;
  let lineCount = 0;
  for (const r of roots) {
    for (const file of walk(join(ROOT, r))) {
      const rel = relative(ROOT, file).split('\\').join('/');
      if (SKIP_FILES.has(rel) || !TEXT_EXT.test(rel)) continue;
      const orig = readFileSync(file, 'utf8');
      if (!orig.includes(current)) continue;
      const lines = orig.split('\n');
      let changed = false;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(current) && !/^Since\b|since\s*:|Added in\b/.test(lines[i])) {
          const next = replaceVersionInLine(lines[i], current, target);
          if (next !== lines[i]) {
            lines[i] = next;
            lineCount++;
            changed = true;
          }
        }
      }
      if (changed) {
        writeFileSync(file, lines.join('\n'));
        fileCount++;
      }
    }
  }
  return { fileCount, lineCount };
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node tools/bump-version.mjs [--check | --next | <YYYY.M.INT> [--force]] [--release-notes]');
    process.exit(0);
  }
  if (args.includes('--check')) {
    const res = checkVersions();
    if (!res.ok) {
      for (const e of res.errors) console.error(`ERROR: ${e}`);
      process.exit(1);
    }
    console.log(`VERSION_CHECK_OK: @cyberskill/umlimator ${res.version}`);
    process.exit(0);
  }

  const { cur } = collectVersionFiles();
  const force = args.includes('--force');
  const useNext = args.includes('--next');
  const writeReleaseNotes = args.includes('--release-notes');
  const positional = args.filter((a) => !a.startsWith('-'));
  const target = useNext ? nextCalver(cur) : positional[0];
  if (!target) {
    console.error('Usage: node tools/bump-version.mjs [--check | --next | <YYYY.M.INT>] [--release-notes]');
    process.exit(2);
  }
  const pCur = parseCalver(cur);
  const pNext = parseCalver(target);
  if (!pNext) {
    console.error(`ERROR: "${target}" is not a valid YYYY.M.INT version (month without leading zero, positive monotonic INT).`);
    process.exit(2);
  }
  if (!force && pCur && pNext.counter <= pCur.counter) {
    console.error(`ERROR: INT counter must strictly increase (current ${cur} -> ${pCur.counter}, got ${target} -> ${pNext.counter}). Use --force only intentionally.`);
    process.exit(2);
  }
  if (target === cur) {
    console.error(`ERROR: version is already ${cur}.`);
    process.exit(2);
  }

  const { fileCount, lineCount } = replaceAllOccurrences(cur, target);
  console.log(`BUMPED ${cur} -> ${target}: ${lineCount} line(s) across ${fileCount} file(s).`);
  if (writeReleaseNotes) {
    const updated = updateReleaseNotes(target);
    console.log(updated ? `Updated RELEASE_NOTES.md with ## v${target}.` : `RELEASE_NOTES.md already contains ## v${target}.`);
  } else {
    console.log(`Next: add "## v${target}" to RELEASE_NOTES.md, then run "node tools/bump-version.mjs --check".`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
