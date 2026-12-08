/**
 * Zero-dependency SemVer & CalVer (`YYYY.M.N`) helpers shared by
 * `tools/bump-version.mjs`, `.github/workflows/publish.yml`, and tests.
 */

export function parseSemver(raw) {
  const clean = String(raw || '').trim().replace(/^v/i, '');
  const m = clean.match(
    /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/,
  );
  if (!m) return null;
  return {
    major: Number.parseInt(m[1], 10),
    minor: Number.parseInt(m[2], 10),
    patch: Number.parseInt(m[3], 10),
    pre: m[4] ? m[4].split('.') : [],
  };
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return null;
  for (const k of ['major', 'minor', 'patch']) {
    if (pa[k] !== pb[k]) return pa[k] < pb[k] ? -1 : 1;
  }
  if (pa.pre.length === 0 && pb.pre.length === 0) return 0;
  if (pa.pre.length === 0) return 1;
  if (pb.pre.length === 0) return -1;
  const maxLen = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < maxLen; i++) {
    const ia = pa.pre[i];
    const ib = pb.pre[i];
    if (ia === undefined) return -1;
    if (ib === undefined) return 1;
    const na = /^\d+$/.test(ia) ? Number(ia) : null;
    const nb = /^\d+$/.test(ib) ? Number(ib) : null;
    if (na !== null && nb !== null) {
      if (na !== nb) return na < nb ? -1 : 1;
    } else if (na !== null) {
      return -1;
    } else if (nb !== null) {
      return 1;
    } else if (ia !== ib) {
      return ia < ib ? -1 : 1;
    }
  }
  return 0;
}

/**
 * Parses a calendar release version `YYYY.M.INT` (optional leading `v`):
 * - `YYYY`: 4 digits >= 2026
 * - `M`: `1..12` with NO leading zero (npm rejects leading zeros)
 * - `INT`: positive integer >= 1 with NO leading zero, monotonically increasing
 */
export function parseCalver(raw) {
  const clean = String(raw || '').trim().replace(/^v/i, '');
  const m = clean.match(
    /^(\d{4})\.(1[0-2]|[1-9])\.([1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/,
  );
  if (!m) return null;
  const year = Number.parseInt(m[1], 10);
  if (year < 2026) return null;
  const month = Number.parseInt(m[2], 10);
  const counter = Number.parseInt(m[3], 10);
  return {
    year,
    month,
    counter,
    pre: m[4] ? m[4].split('.') : [],
  };
}

/**
 * Computes the next `YYYY.M.INT` version from the current CalVer string:
 * year and month follow UTC wall clock (no leading zero on month), while `INT`
 * increments strictly (`counter + 1`) and never resets on a new month or year.
 */
export function nextCalver(current, now = new Date()) {
  const parsed = parseCalver(current);
  if (!parsed) {
    throw new Error(`Invalid CalVer version "${current}"; expected YYYY.M.INT (e.g. 2026.12.1)`);
  }
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  return `${year}.${month}.${parsed.counter + 1}`;
}

/**
 * Determines npm dist-tag and floating major tag (`v<year>`) policy for a release,
 * mirroring `cyberskill-official/dsaf`'s `.github/workflows/publish.yml`.
 */
export function determineReleasePolicy({
  version,
  publishConfigTag = '',
  allTags = [],
  refType = 'tag',
  refName = '',
}) {
  const pkgTag = `v${String(version || '').replace(/^v/i, '')}`;
  const pPkg = parseSemver(pkgTag);
  if (!pPkg) {
    throw new Error(`Invalid package.json version: ${version}`);
  }
  const major = `v${pPkg.major}`;
  const stableTags = allTags.filter((t) => {
    const p = parseSemver(t);
    return Boolean(p && p.pre.length === 0);
  });

  let npmTag = 'latest';
  const channel = publishConfigTag;
  if (channel && channel !== 'latest') {
    npmTag = channel;
  } else if (pPkg.pre.length > 0) {
    npmTag = 'next';
  } else if (stableTags.some((t) => compareSemver(pkgTag, t) === -1)) {
    npmTag = `maintenance-${major}`;
  }

  const pRef = parseSemver(refName);
  let shouldUpdateFloating = false;
  let skipReason = 'is not a tag push';
  if (refType === 'tag') {
    if (!pRef) {
      skipReason = 'is not a valid semver tag';
    } else if (pRef.pre.length > 0 || npmTag !== 'latest') {
      skipReason = 'is not a general-availability release';
    } else {
      const sameMajorStable = stableTags.filter((t) => {
        const pt = parseSemver(t);
        return pt && `v${pt.major}` === `v${pRef.major}`;
      });
      const behindMajor = sameMajorStable.some((t) => compareSemver(refName, t) === -1);
      if (behindMajor) {
        skipReason = `is older than an existing v${pRef.major}.* tag`;
      } else {
        shouldUpdateFloating = true;
        skipReason = '';
      }
    }
  }

  return { npmTag, major, shouldUpdateFloating, skipReason };
}
