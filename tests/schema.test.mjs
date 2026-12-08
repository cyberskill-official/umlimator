// Schema version 2 (work package 1.2): migrate(), the version check, and the typed core's structural checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { migrate, validate } from '../lib/umlimator.js';
import { typedProblems } from '../src/core/model.js'; // the typed core's checks; validate() runs them from 1.3
import { targets } from '../docs/diagrams/examples/check.mjs'; // the 28, those moved to examples/ too

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const jsons = dir => readdirSync(new URL(dir, import.meta.url)).filter(f => f.endsWith('.json')).map(f => dir + f);

test('every version-1 model migrates to itself, untouched: lines with no id keep their positional names (F9)', () => {
  const files = [...jsons('../examples/'), ...jsons('../bench/models/'), './fixtures/integration.json'];
  assert.ok(files.length > 10);
  for (const f of files) {
    const m = read(f), before = JSON.stringify(m);
    if (m.schemaVersion === 2) {
      const upgraded = migrate(m);
      assert.equal(upgraded.schemaVersion, 3, f);
      assert.deepEqual({ ...upgraded, schemaVersion: 2 }, m, f);
    } else {
      assert.equal(migrate(m), m, f);
    }
    assert.equal(JSON.stringify(m), before, f);
    assert.deepEqual(typedProblems(m), [], f); // nothing typed in a version-1 model, whatever its fields
  }
  const m = { nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }], views: [{ id: 'v', nodeIds: ['a', 'b'] }] };
  assert.equal(migrate(m).edges[0].id, undefined);
  assert.equal(migrate({ ...m, schemaVersion: 2 }).edges[0].id, undefined);
});

test('a newer schemaVersion is an error: migrate() throws and validate() says so (F6); other values read as a map', () => {
  const m = { schemaVersion: 4, nodes: [], views: [{ id: 'v', nodeIds: [] }] };
  assert.throws(() => migrate(m), /schemaVersion 4 is newer than this release reads \(3\)/);
  assert.deepEqual(validate(m).filter(p => p.path === 'schemaVersion').map(p => p.level), ['error']);
  // a host may have set a schemaVersion of its own before version 2 existed: a value that is not 1, 2 or 3, and not a whole
  // number above 3, reads as a map, with a warning
  for (const v of [0, 1.5, -2, '2', true, {}]) {
    const h = { ...m, schemaVersion: v };
    assert.equal(migrate(h), h, String(v));
    assert.deepEqual(validate(h).filter(p => p.path === 'schemaVersion').map(p => p.level), ['warning'], String(v));
  }
  for (const v of [1, 2, 3, null, undefined]) assert.deepEqual(validate({ ...m, schemaVersion: v }), [], String(v));
});

test('the 28 target examples pass the typed core\'s checks', () => {
  const files = targets();
  assert.equal(files.length, 28);
  for (const [f, url] of files) assert.deepEqual(typedProblems(JSON.parse(readFileSync(url))), [], f);
});

test('the typed core names each problem by where it is: ids, types, ownership, ends and typed views', () => {
  const bad = { schemaVersion: 2,
    nodes: [
      { id: 'a', type: 'uml.Class', members: [{ id: 'a.x', type: 'uml.Property' }, { id: 'b', type: 'uml.Property' }, { id: 'a.n' }] },
      { id: 'b', type: 'uml.Class', parent: 'a.x' },            // b: used twice (a member has it)
      { id: 'p', type: 'uml.Package', parent: 'q' }, { id: 'q', type: 'uml.Package', parent: 'p' }, // a cycle
      { id: 'c', type: 'uml.Class', parent: 'c.m', members: [{ id: 'c.m', type: 'uml.Property' }] }, // inside its own member (M7)
      { id: 'd->e', type: 'Class' }, { id: 'card' },             // a positional-looking id, a bad type; an untyped card is fine
      { id: 'lost', type: 'uml.Class', parent: 'nowhere' },
    ],
    edges: [
      { type: 'uml.Association', from: 'a', to: 'card' },        // a typed edge needs an id
      { id: 'e1', type: 'uml.Association', from: 'a.x', to: 'ghost', props: { ends: { from: { part: 'nope' } } } },
      { from: 'a', to: 'b' },                                    // untyped: a map line, not checked here
    ],
    views: [
      { id: 'v', diagram: 'uml.class', direction: 'up', nodeIds: ['a', 'a.x', 'zz'], edges: ['e1', 'e9', { id: 'm1', type: 'uml.Message', from: 'a', to: 'box' }],
        containers: [{ id: 'box' }], subject: 'nobody', layout: { a: [0, 0], ghost: [1, 0] }, present: { zz: { rows: 3 } } },
      { id: 'w', diagram: 'UML Class', nodeIds: [] },
      { id: 'map', nodeIds: ['a', 'missing'], edges: [{ from: 'x', to: 'y' }] }, // a map view: validate()'s map checks, not these
    ] };
  const got = typedProblems(bad).map(p => `${p.level} ${p.path}`).sort();
  assert.deepEqual(got, [
    'error edges[0].id', 'error edges[1].props.ends.from.part', 'error edges[1].to',
    'error nodes[1].id', 'error nodes[2].parent', 'error nodes[3].parent', 'error nodes[4].parent',
    'error nodes[5].id', 'error nodes[7].parent',
    'error views[0].edges[1]', 'error views[0].nodeIds[1]', 'error views[0].nodeIds[2]', 'error views[0].subject',
    'warning nodes[0].members[2].type', 'warning nodes[5].type',
    'warning views[0].direction', 'warning views[0].layout.ghost', 'warning views[0].present.zz',
    'warning views[1].diagram',
  ]);
  const says = path => typedProblems(bad).find(p => p.path === path).message;
  // from the review of #158: a type that is not text, a view's edge id that names a node, a fragment inside its own
  // operand, a parent that is an edge, and a member of an edge with a broken parent
  const v2 = (o = {}) => ({ schemaVersion: 2, nodes: [{ id: 'a', type: 'uml.Class' }], ...o });
  const paths = m => typedProblems(m).map(p => p.path);
  assert.deepEqual(paths(v2({ nodes: [{ id: 'a', type: { toString: 1 } }] })), ['nodes[0].type']);
  assert.deepEqual(paths(v2({ views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['a'], edges: ['a'] }] })), ['views[0].edges[0]']);
  assert.deepEqual(paths(v2({ views: [{ id: 'v', diagram: 'uml.sequence', nodeIds: [],
    fragments: [{ id: 'f', type: 'uml.CombinedFragment', parent: 'o', members: [{ id: 'o', type: 'uml.InteractionOperand' }] }] }] })), ['views[0].fragments[0].parent']);
  assert.match(typedProblems(v2({ nodes: [{ id: 'a', type: 'uml.Class', parent: 'e' }], edges: [{ id: 'e', type: 'uml.Dependency', from: 'a', to: 'a' }] }))[0].message, /is not an owner: it is an edge/);
  assert.deepEqual(paths(v2({ edges: [{ id: 'e', type: 'uml.Association', from: 'a', to: 'a', members: [{ id: 'q', type: 'uml.Property', parent: 'zz' }] }] })), ['edges[0].members[0].parent']);
  assert.match(says('nodes[1].id'), /id "b" is used twice \(also nodes\[0\]\.members\[1\]\)/);
  assert.match(says('nodes[4].parent'), /"c" ends up inside itself/);
  assert.match(says('nodes[5].id'), /contains "->"/);
  assert.match(says('edges[1].to'), /"ghost" is not an element or a box/);
});

test('migrate() upgrades schemaVersion 2 -> 3 while preserving nodes, edges, views, layout pins, overrides, stories, lenses, rules, icons, authors', () => {
  const v2 = {
    schemaVersion: 2,
    title: 'Preserved',
    nodes: [{ id: 'a', type: 'uml.Class', label: 'A' }, { id: 'b', type: 'uml.Class', label: 'B' }],
    edges: [{ id: 'e1', type: 'uml.Association', from: 'a', to: 'b' }],
    views: [{
      id: 'v', diagram: 'uml.class', nodeIds: ['a', 'b'], edges: ['e1'],
      layout: { a: [2, 1], b: [3, 2] },
      nodeOverrides: { a: { label: 'A*' } },
    }],
    stories: [{ id: 's1', title: 'S', steps: [{ view: 'v', select: 'a' }] }],
    lenses: [{ id: 'l1', title: 'L', pick: { id: 'a' } }],
    rules: [{ id: 'r1', title: 'R', from: { id: 'a' }, to: { id: 'b' } }],
    icons: { custom: { g: '<circle cx="12" cy="12" r="4"/>' } },
    authors: { alice: { name: 'Alice' } },
  };
  const before = JSON.stringify(v2);
  const v3 = migrate(v2);
  assert.equal(JSON.stringify(v2), before, 'input v2 model is not mutated');
  assert.equal(v3.schemaVersion, 3);
  assert.deepEqual(v3.nodes, v2.nodes);
  assert.deepEqual(v3.edges, v2.edges);
  assert.deepEqual(v3.views, v2.views);
  assert.deepEqual(v3.views[0].layout, { a: [2, 1], b: [3, 2] });
  assert.deepEqual(v3.views[0].nodeOverrides, { a: { label: 'A*' } });
  assert.deepEqual(v3.stories, v2.stories);
  assert.deepEqual(v3.lenses, v2.lenses);
  assert.deepEqual(v3.rules, v2.rules);
  assert.deepEqual(v3.icons, v2.icons);
  assert.deepEqual(v3.authors, v2.authors);
  assert.equal(migrate(v3), v3, 'v3 migrates to itself');
});

test('audit 96 [3]: migrate() handles revoked Proxies, throwing Proxy traps, and throwing schemaVersion getters without crashing', async () => {
  const { migrate: migrateAll } = await import('../lib/umlimator-all.js');
  const { proxy: revokedProxy, revoke: r1 } = Proxy.revocable({}, {});
  r1();
  const { proxy: revokedArr, revoke: r2 } = Proxy.revocable([], {});
  r2();
  const throwProxy = new Proxy({}, { get() { throw new Error('proxy-bomb'); } });
  const ownKeysProxy = new Proxy({ nodes: [], views: [] }, { ownKeys() { throw new Error('ownkeys-bomb'); } });
  const getProtoProxy = new Proxy({ nodes: [], views: [] }, { getPrototypeOf() { throw new Error('proto-bomb'); } });
  const selectiveProxy = new Proxy({ nodes: [{ id: 'a', label: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] }, {
    get(t, k) { if (k === 'schemaVersion') throw new Error('selective-schema-bomb'); return Reflect.get(t, k); },
  });
  const stealthSchemaProxy = new Proxy({ nodes: [{ id: 'a', label: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] }, {
    ownKeys: () => ['nodes', 'views'],
    getOwnPropertyDescriptor: (t, k) => Reflect.getOwnPropertyDescriptor(t, k),
    get: (t, k) => (k === 'schemaVersion' ? Symbol('sym-ver') : Reflect.get(t, k)),
  });
  class ProtoSchemaBomb { get schemaVersion() { throw new Error('proto-schema-bomb'); } }
  const nonEnumSchemaBomb = { nodes: [{ id: 'a', label: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] };
  Object.defineProperty(nonEnumSchemaBomb, 'schemaVersion', { enumerable: false, get() { throw new Error('nonenum-schema-bomb'); } });
  const badSchemaGetter = {
    get schemaVersion() { throw new Error('schemaVersion-bomb'); },
    nodes: [{ id: 'a', label: 'A' }],
    views: [{ id: 'v', nodeIds: ['a'] }],
  };
  let toctouReads = 0;
  const toctouSchema = {
    get schemaVersion() { if (toctouReads++) throw new Error('toctou-bomb'); return 2; },
    nodes: [{ id: 'a', label: 'A' }],
    views: [{ id: 'v', nodeIds: ['a'] }],
  };

  for (const mig of [migrate, migrateAll]) {
    for (const m of [revokedProxy, revokedArr, throwProxy, ownKeysProxy, getProtoProxy]) {
      const out = mig(m);
      assert.deepEqual(out, {});
    }
    for (const m of [
      badSchemaGetter,
      nonEnumSchemaBomb,
      Object.assign(new ProtoSchemaBomb(), { nodes: [{ id: 'a', label: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] }),
      selectiveProxy,
      stealthSchemaProxy,
    ]) {
      const out = mig(m);
      assert.equal(out.nodes[0].id, 'a');
      assert.equal(out.views[0].id, 'v');
    }
    toctouReads = 0;
    assert.doesNotThrow(() => mig(toctouSchema));
    assert.deepEqual(mig({ schemaVersion: revokedProxy }), {});
    assert.deepEqual(mig({ schemaVersion: { toString() { throw new Error('str-bomb'); } } }), {});
    assert.throws(() => mig({ schemaVersion: 4, get nodes() { throw new Error('nodes-bomb'); } }), /schemaVersion 4 is newer than this release reads \(3\)/);
  }
});
