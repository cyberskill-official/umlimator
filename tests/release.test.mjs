import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareSemver, determineReleasePolicy, nextCalver, parseCalver, parseSemver } from '../tools/semver.mjs';
import { checkVersions, replaceVersionInLine } from '../tools/bump-version.mjs';

test('replaceVersionInLine replaces exact CalVer tokens without corrupting supersets like 2026.12.10', () => {
  assert.equal(replaceVersionInLine('version: "2026.12.1", tag: "v2026.12.1"', '2026.12.1', '2026.12.2'), 'version: "2026.12.2", tag: "v2026.12.2"');
  assert.equal(replaceVersionInLine('umlimator-v2026.12.1.plugin and umlimator-v2026.12.1-plugin.zip', '2026.12.1', '2026.12.2'), 'umlimator-v2026.12.2.plugin and umlimator-v2026.12.2-plugin.zip');
  assert.equal(replaceVersionInLine('previous v2026.12.10 and 1.2026.12.1 and 2026.12.1.2 stay untouched', '2026.12.1', '2026.12.2'), 'previous v2026.12.10 and 1.2026.12.1 and 2026.12.1.2 stay untouched');
});

test('parseSemver and compareSemver handle stable, pre-release, and CalVer triplets', () => {
  assert.deepEqual(parseSemver('v2026.12.1'), { major: 2026, minor: 12, patch: 1, pre: [] });
  assert.deepEqual(parseSemver('2026.12.1-next.2'), { major: 2026, minor: 12, patch: 1, pre: ['next', '2'] });
  assert.equal(parseSemver('v2026.1'), null);
  assert.ok(compareSemver('2026.12.2', '2026.12.1') > 0);
  assert.ok(compareSemver('2026.12.1-next.1', '2026.12.1') < 0);
  assert.equal(compareSemver('2026.12.1', '0.0.0-stage'), 1);
  assert.equal(compareSemver('2026.12.1', '2026.12.2'), -1);
});

test('parseCalver accepts YYYY.M.INT and rejects leading-zero months, zero counters, and pre-2026', () => {
  assert.deepEqual(parseCalver('2026.12.1'), { year: 2026, month: 12, counter: 1, pre: [] });
  assert.deepEqual(parseCalver('v2027.1.14'), { year: 2027, month: 1, counter: 14, pre: [] });
  assert.equal(parseCalver('2026.01.1'), null);
  assert.equal(parseCalver('2026.13.1'), null);
  assert.equal(parseCalver('2026.12.0'), null);
  assert.equal(parseCalver('2025.12.1'), null);
  assert.equal(parseCalver('0.49.0'), null);
});

test('nextCalver increments INT monotonically across month and year transitions without resetting', () => {
  const jan2027 = new Date(Date.UTC(2027, 0, 15));
  const feb2027 = new Date(Date.UTC(2027, 1, 2));
  assert.equal(nextCalver('2026.12.1', new Date(Date.UTC(2026, 11, 20))), '2026.12.2');
  assert.equal(nextCalver('2026.12.2', jan2027), '2027.1.3');
  assert.equal(nextCalver('2027.1.3', feb2027), '2027.2.4');
  assert.ok(compareSemver('2027.1.3', '2026.12.2') > 0);
});

test('determineReleasePolicy routes GA latest, next channel, maintenance tags, and floating vYYYY', () => {
  assert.deepEqual(
    determineReleasePolicy({
      version: '2026.12.1',
      publishConfigTag: '',
      allTags: [],
      refType: 'tag',
      refName: 'v2026.12.1',
    }),
    { npmTag: 'latest', major: 'v2026', shouldUpdateFloating: true, skipReason: '' },
  );

  assert.deepEqual(
    determineReleasePolicy({
      version: '2026.12.2',
      publishConfigTag: 'next',
      allTags: ['v2026.12.1'],
      refType: 'tag',
      refName: 'v2026.12.2',
    }),
    { npmTag: 'next', major: 'v2026', shouldUpdateFloating: false, skipReason: 'is not a general-availability release' },
  );

  assert.deepEqual(
    determineReleasePolicy({
      version: '2026.12.1',
      publishConfigTag: '',
      allTags: ['v2026.12.2'],
      refType: 'tag',
      refName: 'v2026.12.1',
    }),
    { npmTag: 'maintenance-v2026', major: 'v2026', shouldUpdateFloating: false, skipReason: 'is not a general-availability release' },
  );

  assert.deepEqual(
    determineReleasePolicy({
      version: '2026.12.2',
      publishConfigTag: '',
      allTags: ['v2026.12.1', 'v2026.12.2'],
      refType: 'branch',
      refName: 'main',
    }),
    { npmTag: 'latest', major: 'v2026', shouldUpdateFloating: false, skipReason: 'is not a tag push' },
  );
});

test('tools/bump-version.mjs --check confirms package, packages/*, docs, plugin, and RELEASE_NOTES parity', () => {
  const res = checkVersions();
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.match(res.version, /^\d{4}\.(?:1[0-2]|[1-9])\.[1-9]\d*$/);
});
