#!/usr/bin/env node
// Generates CycloneDX 1.5 (--format cyclonedx) or SPDX 2.3 (--format spdx) JSON SBOMs
// covering root `umlimator` and all workspace `packages/*`. Zero external dependencies.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from './main.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

function hashDir(dirPath) {
  const h = createHash('sha256');
  const files = readdirSync(dirPath, { recursive: true })
    .map(f => String(f).replaceAll('\\', '/'))
    .filter(f => !f.startsWith('node_modules/') && !f.startsWith('.git/'))
    .sort();
  for (const rel of files) {
    const full = join(dirPath, rel);
    try {
      const buf = readFileSync(full);
      h.update(rel + '\0');
      h.update(buf);
    } catch {}
  }
  return h.digest('hex');
}

function spdxId(name) {
  return 'SPDXRef-' + String(name).replace(/[^A-Za-z0-9.-]/g, '-');
}

function spdxLicense(raw) {
  if (!raw || typeof raw !== 'string') return 'NOASSERTION';
  if (/^SEE LICENSE/i.test(raw)) return 'LicenseRef-Commercial';
  return raw;
}

export function collectComponents(rootDir = ROOT) {
  const rootPkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'));
  const comps = [{
    id: rootPkg.name,
    name: rootPkg.name,
    version: rootPkg.version,
    description: rootPkg.description || '',
    license: rootPkg.license || 'MIT',
    purl: `pkg:npm/${encodeURIComponent(rootPkg.name)}@${rootPkg.version}`,
    path: '.',
    sha256: createHash('sha256').update(readFileSync(join(rootDir, 'package.json'))).digest('hex'),
    deps: Object.keys(rootPkg.dependencies || {}),
  }];

  const pkgDir = join(rootDir, 'packages');
  if (existsSync(pkgDir)) {
    for (const entry of readdirSync(pkgDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory()) continue;
      const subDir = join(pkgDir, entry.name);
      const manifestPath = join(subDir, 'package.json');
      if (existsSync(manifestPath)) {
        const pkg = JSON.parse(readFileSync(manifestPath, 'utf8'));
        const name = pkg.name || `@cyberskill/umlimator-${entry.name}`;
        const version = pkg.version || rootPkg.version;
        comps.push({
          id: name,
          name,
          version,
          description: pkg.description || '',
          license: pkg.license || 'MIT',
          purl: `pkg:npm/${name.startsWith('@') ? name.replace('/', '%2F') : encodeURIComponent(name)}@${version}`,
          path: `packages/${entry.name}`,
          sha256: hashDir(subDir),
          deps: Object.keys(pkg.dependencies || {}),
        });
      } else if (existsSync(join(subDir, 'build.gradle.kts'))) {
        comps.push({
          id: `umlimator-${entry.name}`,
          name: `umlimator-${entry.name}`,
          version: rootPkg.version,
          description: 'JetBrains IDE plugin for Umlimator',
          license: 'MIT',
          purl: `pkg:generic/umlimator-${entry.name}@${rootPkg.version}`,
          path: `packages/${entry.name}`,
          sha256: hashDir(subDir),
          deps: [],
        });
      }
    }
  }
  return comps;
}

export function generateCycloneDx(rootDir = ROOT) {
  const comps = collectComponents(rootDir);
  const root = comps[0];
  const digest = createHash('sha256').update(comps.map(c => `${c.name}@${c.version}:${c.sha256}`).join('\n')).digest('hex');
  const serialNumber = `urn:uuid:${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-8${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
  const toCdx = c => ({
    type: 'library',
    'bom-ref': c.purl,
    name: c.name,
    version: c.version,
    description: c.description,
    purl: c.purl,
    licenses: [/^SEE LICENSE/i.test(c.license) ? { license: { name: c.license } } : { license: { id: c.license } }],
    hashes: [{ alg: 'SHA-256', content: c.sha256 }],
  });
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber,
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      tools: [{ vendor: 'CyberSkill', name: 'tools/sbom.mjs', version: root.version }],
      component: { ...toCdx(root), type: 'application' },
    },
    components: comps.slice(1).map(toCdx),
    dependencies: comps.map(c => ({
      ref: c.purl,
      dependsOn: c.name === root.name ? comps.slice(1).map(x => x.purl) : [],
    })),
  };
}

export function generateSpdx(rootDir = ROOT) {
  const comps = collectComponents(rootDir);
  const root = comps[0];
  const created = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  return {
    spdxVersion: 'SPDX-2.3',
    dataLicense: 'CC0-1.0',
    SPDXID: 'SPDXRef-DOCUMENT',
    name: `${root.name}-${root.version}`,
    documentNamespace: `https://cyberskill-official.github.io/umlimator/spdx/${root.version}`,
    creationInfo: {
      created,
      creators: [`Tool: umlimator-sbom-${root.version}`],
    },
    packages: comps.map(c => ({
      name: c.name,
      SPDXID: spdxId(c.name),
      versionInfo: c.version,
      downloadLocation: 'https://github.com/cyberskill-official/umlimator',
      filesAnalyzed: false,
      licenseConcluded: spdxLicense(c.license),
      licenseDeclared: spdxLicense(c.license),
      checksums: [{ algorithm: 'SHA256', checksumValue: c.sha256 }],
      externalRefs: [{
        referenceCategory: 'PACKAGE-MANAGER',
        referenceType: 'purl',
        referenceLocator: c.purl,
      }],
    })),
    relationships: [
      {
        spdxElementId: 'SPDXRef-DOCUMENT',
        relationshipType: 'DESCRIBES',
        relatedSpdxElement: spdxId(root.name),
      },
      ...comps.slice(1).map(c => ({
        spdxElementId: spdxId(root.name),
        relationshipType: 'CONTAINS',
        relatedSpdxElement: spdxId(c.name),
      })),
    ],
  };
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const fmtIdx = args.indexOf('--format');
  const format = (fmtIdx >= 0 ? args[fmtIdx + 1] : 'cyclonedx')?.toLowerCase();
  const outIdx = args.indexOf('--out');
  const outPath = outIdx >= 0 ? args[outIdx + 1] : null;
  if (!['cyclonedx', 'spdx'].includes(format)) {
    console.error(`tools/sbom.mjs: unknown format "${format}" (use cyclonedx or spdx)`);
    process.exit(2);
  }
  const doc = format === 'spdx' ? generateSpdx() : generateCycloneDx();
  const json = JSON.stringify(doc, null, 2) + '\n';
  if (outPath) writeFileSync(outPath, json);
  else process.stdout.write(json);
}
