import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ApprovalWorkflow,
  CollabSession,
  CommentStore,
  PresenceManager,
  computeModelDigest,
  createYjsBridge,
  decodeUpdateBinary,
  encodeUpdateBinary,
  loadYjs,
  mergeUpdates,
  toGitJson
} from '../src/index.js';

function makeSampleModel() {
  return {
    schemaVersion: 2,
    title: 'Payments Platform',
    root: 'overview',
    nodes: [
      {
        id: 'web',
        type: 'c4.Container',
        label: 'Web Portal',
        props: { technology: 'React', tier: 'public' }
      },
      {
        id: 'api',
        type: 'c4.Container',
        label: 'Orders API',
        props: { technology: 'Node.js', tier: 'app' },
        members: [
          { id: 'm-charge', type: 'uml.Operation', label: 'charge()' }
        ]
      },
      {
        id: 'db',
        type: 'c4.Container',
        label: 'Ledger DB',
        props: { technology: 'PostgreSQL', tier: 'data' }
      }
    ],
    edges: [
      { id: 'e1', from: 'web', to: 'api', kind: 'calls', label: 'HTTPS' },
      { id: 'e2', from: 'api', to: 'db', kind: 'state', label: 'SQL' }
    ],
    views: [
      {
        id: 'overview',
        title: 'Overview',
        diagram: 'c4.container',
        nodeIds: ['web', 'api', 'db'],
        layout: {
          web: [0, 0],
          api: [1, 0],
          db: [2, 0]
        }
      }
    ]
  };
}

describe('@cyberskill/umlimator-collab CRDT adapter', () => {
  it('converges concurrent apply() edits across replicas while preserving pins and producing clean Git JSON', () => {
    const base = makeSampleModel();
    const alice = new CollabSession({ clientId: 'alice', model: base });
    const bob = new CollabSession({ clientId: 'bob', model: base });
    const carol = new CollabSession({ clientId: 'carol', model: base });

    // Alice renames api, updates its props.description, and moves its pin
    const uA = alice.applyLocal([
      { op: 'set', id: 'api', path: 'label', value: 'Checkout API' },
      { op: 'set', id: 'api', path: 'props.description', value: 'Handles payment intents' },
      { op: 'set', view: 'overview', path: ['layout', 'api'], value: [1, 2] }
    ]);

    // Bob concurrently adds a Redis cache node to the view, pins it, and updates db technology
    const uB = bob.applyLocal([
      { op: 'add', element: { id: 'cache', type: 'c4.Container', label: 'Redis Cache' }, view: 'overview' },
      { op: 'set', view: 'overview', path: ['layout', 'cache'], value: [3, 0] },
      { op: 'set', id: 'db', path: 'props.technology', value: 'PostgreSQL 16' }
    ]);

    // Carol concurrently edits the SAME node (api.props.tier) and adds a member
    const uC = carol.applyLocal([
      { op: 'set', id: 'api', path: 'props.tier', value: 'core' },
      { op: 'add', owner: 'api', element: { id: 'm-refund', type: 'uml.Operation', label: 'refund()' } }
    ]);

    // Deliver updates in different orders across all 3 replicas
    alice.applyUpdate(uB);
    alice.applyUpdate(uC);

    bob.applyUpdate(uC);
    bob.applyUpdate(uA);

    // Test binary transport + merged updates + idempotence on Carol
    const mergedAB = encodeUpdateBinary(mergeUpdates([uA, uB]));
    carol.applyUpdate(decodeUpdateBinary(mergedAB));
    carol.applyUpdate(uA); // duplicate delivery must be idempotent

    const jsonA = alice.toGitJson();
    const jsonB = bob.toGitJson();
    const jsonC = carol.toGitJson();

    assert.equal(jsonA, jsonB);
    assert.equal(jsonB, jsonC);

    const converged = alice.getModel();
    assert.equal(converged.nodes.find(n => n.id === 'api').label, 'Checkout API');
    assert.equal(converged.nodes.find(n => n.id === 'api').props.description, 'Handles payment intents');
    assert.equal(converged.nodes.find(n => n.id === 'api').props.tier, 'core');
    assert.equal(converged.nodes.find(n => n.id === 'api').members.length, 2);
    assert.equal(converged.nodes.find(n => n.id === 'db').props.technology, 'PostgreSQL 16');
    assert.ok(converged.nodes.some(n => n.id === 'cache'));

    // Pins preserved for existing & new nodes
    assert.deepEqual(converged.views[0].layout, {
      api: [1, 2],
      cache: [3, 0],
      db: [2, 0],
      web: [0, 0]
    });

    // Clean Git JSON: no internal CRDT metadata leaked
    assert.ok(!jsonA.includes('__owner'));
    assert.ok(!jsonA.includes('__hasNodeIds'));
    assert.equal(jsonA, toGitJson(converged));
  });

  it('resolves concurrent conflicting writes on the exact same field deterministically with zero conflicts', () => {
    const base = makeSampleModel();
    const s1 = new CollabSession({ clientId: 'replica-1', model: base });
    const s2 = new CollabSession({ clientId: 'replica-2', model: base });

    const u1 = s1.applyLocal([{ op: 'set', id: 'web', path: 'label', value: 'Storefront v1' }]);
    const u2 = s2.applyLocal([{ op: 'set', id: 'web', path: 'label', value: 'Storefront v2' }]);

    s1.applyUpdate(u2);
    s2.applyUpdate(u1);

    assert.equal(s1.toGitJson(), s2.toGitJson());
    assert.equal(s1.getModel().nodes.find(n => n.id === 'web').label, 'Storefront v2');
  });

  it('converges concurrent delete vs field edit without dangling view nodeIds or edges', () => {
    const base = makeSampleModel();
    const a = new CollabSession({ clientId: 'a', model: base });
    const b = new CollabSession({ clientId: 'b', model: base });

    const uA = a.applyLocal([{ op: 'delete', id: 'web' }]);
    const uB = b.applyLocal([{ op: 'set', id: 'web', path: 'label', value: 'Updated Web' }]);

    a.applyUpdate(uB);
    b.applyUpdate(uA);

    assert.equal(a.toGitJson(), b.toGitJson());
    const m = a.getModel();
    assert.equal(m.nodes.some(n => n.id === 'web'), false);
    assert.equal(m.views[0].nodeIds.includes('web'), false);
    assert.equal(m.edges.some(e => e.from === 'web' || e.to === 'web'), false);
    assert.equal(m.views[0].layout.web, undefined);
  });

  it('syncs a fresh empty replica via state-vector delta sync', () => {
    const base = makeSampleModel();
    const host = new CollabSession({ clientId: 'host', model: base });
    host.applyLocal([{ op: 'set', id: 'api', path: 'label', value: 'Synced API' }]);

    const joiner = new CollabSession({ clientId: 'joiner' });
    const delta = host.encodeStateAsUpdate(joiner.getStateVector());
    joiner.applyUpdate(delta);

    assert.equal(joiner.toGitJson(), host.toGitJson());
  });

  it('supports optional Y.Doc bridge gracefully offline and with a Y.Doc-compatible adapter', async () => {
    const base = makeSampleModel();
    const s1 = new CollabSession({ clientId: 'u1', model: base });
    const maybeYjs = await loadYjs();
    // In offline zero-dep mode, loadYjs returns null or yjs if installed
    if (!maybeYjs) {
      const bridge = await createYjsBridge(s1);
      assert.equal(bridge.mode, 'builtin-crdt');
      bridge.destroy();
    }

    // Also verify Y.Doc bridge protocol with a minimal duck-typed Y.Doc
    const createMockYDoc = () => {
      const store = new Map();
      const observers = new Set();
      const yMap = {
        has: k => store.has(k),
        get: k => store.get(k),
        set: (k, v) => {
          store.set(k, v);
          const changes = { keys: new Map([[k, { action: 'add' }]]) };
          for (const fn of observers) fn({ changes, transaction: { origin: 'remote-yjs' } });
        },
        observe: fn => observers.add(fn),
        unobserve: fn => observers.delete(fn)
      };
      return {
        getMap: () => yMap,
        transact: fn => fn()
      };
    };

    const yDoc = createMockYDoc();
    const bridge = await createYjsBridge(s1, { yDoc });
    assert.equal(bridge.mode, 'yjs');
    assert.ok(yDoc.getMap('umlimator_ops').has('__init__:1:1'));

    // Verify local edit propagates to Y.Doc and remote Y.Doc update propagates back into session
    const s2 = new CollabSession({ clientId: 'u2', model: base });
    const uRemote = s2.applyLocal([{ op: 'set', id: 'db', path: 'label', value: 'Primary Ledger' }]);
    for (const op of uRemote.ops) {
      yDoc.getMap('umlimator_ops').set(op.opId, JSON.stringify(op));
    }
    assert.equal(s1.getModel().nodes.find(n => n.id === 'db').label, 'Primary Ledger');
    bridge.destroy();
  });

  it('preserves schemaVersion 3 fields, containers, and nodeOverrides across concurrent edits', () => {
    const v3Base = {
      ...makeSampleModel(),
      schemaVersion: 3,
      skin: 'editorial-light',
      grid: 4,
      views: [
        {
          id: 'overview',
          title: 'Overview',
          diagram: 'c4.container',
          nodeIds: ['web', 'api', 'db'],
          containers: [{ id: 'zone-core', label: 'Core', nodeIds: ['api', 'db'] }],
          layout: { web: [0, 0], api: [1, 0], db: [2, 0] }
        }
      ]
    };
    const r1 = new CollabSession({ clientId: 'r1', model: v3Base });
    const r2 = new CollabSession({ clientId: 'r2', model: v3Base });

    const u1 = r1.applyLocal([{ op: 'set', view: 'overview', path: 'nodeOverrides.api.label', value: 'API Override' }]);
    const u2 = r2.applyLocal([{ op: 'set', view: 'overview', path: ['layout', 'db'], value: [4, 2] }]);

    r1.applyUpdate(u2);
    r2.applyUpdate(u1);

    assert.equal(r1.toGitJson(), r2.toGitJson());
    const m = r1.getModel();
    assert.equal(m.schemaVersion, 3);
    assert.equal(m.skin, 'editorial-light');
    assert.equal(m.grid, 4);
    assert.equal(m.views[0].nodeOverrides.api.label, 'API Override');
    assert.deepEqual(m.views[0].layout.db, [4, 2]);
    assert.deepEqual(m.views[0].containers[0].nodeIds, ['api', 'db']);
  });
});

describe('@cyberskill/umlimator-collab PresenceManager', () => {
  it('merges and broadcasts 60 concurrent cursors in under 50ms (timed)', () => {
    const host = new PresenceManager({
      clientId: 'host',
      user: { name: 'Host Architect', color: '#2563eb' },
      viewId: 'overview',
      cursor: { x: 100, y: 200 },
      selection: { type: 'node', id: 'api', view: 'overview' }
    });

    const peers = [];
    for (let i = 0; i < 60; i++) {
      const pm = new PresenceManager({
        clientId: `user-${i}`,
        user: { name: `Engineer ${i}`, avatar: `https://example.invalid/a/${i}.png` },
        viewId: i % 2 === 0 ? 'overview' : 'detail',
        cursor: { x: i * 10, y: i * 5 },
        selection: i % 3 === 0 ? { type: 'node', id: 'api', view: 'overview' } : null
      });
      peers.push(pm.encodePresenceUpdate());
    }

    const t0 = performance.now();
    for (const u of peers) {
      host.applyPresenceUpdate(u);
    }
    const broadcast = host.encodePresenceUpdate();
    const receiver = new PresenceManager({ clientId: 'observer' });
    receiver.applyPresenceUpdate(broadcast);
    const elapsedMs = performance.now() - t0;

    assert.ok(elapsedMs < 50, `Expected < 50ms for 60 concurrent cursors, got ${elapsedMs.toFixed(2)}ms`);
    assert.equal(receiver.getAll().length, 61);
    assert.equal(receiver.getPeersInView('overview').length, 31);
    assert.equal(receiver.getPeersInView('detail').length, 30);

    // Out-of-order stale update must not overwrite newer cursor
    const now = Date.now();
    host.setLocalState({ cursor: { x: 500, y: 600 }, updatedAt: now + 1000 });
    host.applyPresenceUpdate([{ clientId: 'host', cursor: { x: 1, y: 1 }, updatedAt: now - 5000, _seq: 1 }]);
    assert.deepEqual(host.getClient('host').cursor, { x: 500, y: 600 });

    // Stale peer pruning
    const pruned = receiver.prune(1000, Date.now() + 50000);
    assert.equal(pruned.length, 61);
  });
});

describe('@cyberskill/umlimator-collab CommentStore', () => {
  it('manages threads anchored to node, edge, member, and view Refs with resolve/reopen and merge', () => {
    const storeA = new CommentStore();
    const storeB = new CommentStore();

    const nodeRef = { type: 'node', id: 'api', view: 'overview' };
    const edgeRef = { type: 'edge', ids: ['e1'], view: 'overview' };
    const memberRef = { type: 'member', id: 'm-charge', node: 'api', view: 'overview' };
    const viewRef = { type: 'view', id: 'overview' };

    const tNode = storeA.addThread({ ref: nodeRef, author: 'alice', body: 'Check rate limiting here', createdAt: 1000 });
    storeA.addReply(tNode.id, { author: 'bob', body: 'Added 100 req/s cap', createdAt: 1010 });
    storeA.resolveThread(tNode.id, 'alice', 1020);

    const tEdge = storeA.addThread({ ref: edgeRef, author: 'carol', body: 'Should use mTLS', createdAt: 1030 });
    storeB.addThread({ ref: memberRef, author: 'dave', body: 'Idempotency key needed', createdAt: 1040 });
    storeB.addThread({ ref: viewRef, author: 'alice', body: 'Overall layout looks clean', createdAt: 1050 });

    // Merge bidirectional
    storeA.mergeState(storeB.exportState());
    storeB.mergeState(storeA.exportState());

    assert.equal(storeA.listThreads().length, 4);
    assert.equal(storeB.listThreads().length, 4);
    assert.equal(storeA.getThreadsByRef(nodeRef).length, 1);
    assert.equal(storeA.getThreadsByRef(nodeRef, { includeResolved: false }).length, 0);
    assert.equal(storeA.getThreadsByRef(edgeRef).length, 1);
    assert.equal(storeA.getThreadsByRef(memberRef).length, 1);
    assert.equal(storeA.getThreadsByRef(viewRef).length, 1);

    // Reopen resolved thread
    storeA.reopenThread(tNode.id, 'bob', 1060);
    assert.equal(storeA.getThreadsByRef(nodeRef, { includeResolved: false }).length, 1);
    assert.equal(storeA.getThread(tEdge.id).status, 'open');
  });
});

describe('@cyberskill/umlimator-collab ApprovalWorkflow', () => {
  it('enforces draft -> review -> approved -> deprecated transitions and detects tampering via SHA-256', () => {
    const model = makeSampleModel();
    const wf = new ApprovalWorkflow();

    assert.equal(wf.getStatus().state, 'draft');
    assert.throws(() => wf.approveBaseline('lead-architect', model), /expected "review"/);

    wf.submitForReview('alice', 'Ready for ARB review', 1000);
    assert.equal(wf.getStatus().state, 'review');

    const status = wf.approveBaseline('lead-architect', model, {
      timestamp: 2000,
      versionLabel: 'v2.1.0',
      secret: 'arb-signing-key'
    });
    assert.equal(status.state, 'approved');
    assert.equal(status.baseline.digest, computeModelDigest(model));

    // Verify clean model passes (even with reordered keys)
    const reordered = JSON.parse(toGitJson(model));
    const ok = wf.verifyBaseline(reordered, { secret: 'arb-signing-key' });
    assert.equal(ok.valid, true);

    // Tamper with a single label or pin -> detected immediately
    const tampered = structuredClone(model);
    tampered.views[0].layout.api = [9, 9];
    const bad = wf.verifyBaseline(tampered, { secret: 'arb-signing-key' });
    assert.equal(bad.valid, false);
    assert.match(bad.reason, /digest mismatch/i);

    // Wrong secret must fail
    const wrongSecret = wf.verifyBaseline(reordered, { secret: 'wrong-secret' });
    assert.equal(wrongSecret.valid, false);
    assert.match(wrongSecret.reason, /signature mismatch/i);

    // Regression: stripped/missing signature when secret is required must fail
    const strippedStatus = wf.getStatus();
    delete strippedStatus.baseline.signature;
    const wfStripped = new ApprovalWorkflow(strippedStatus);
    const missingSigRes = wfStripped.verifyBaseline(reordered, { secret: 'arb-signing-key' });
    assert.equal(missingSigRes.valid, false);
    assert.match(missingSigRes.reason, /signature missing/i);

    // Unsigned baseline verified with a secret must also fail
    const unsignedWf = new ApprovalWorkflow();
    unsignedWf.submitForReview('alice', 'Unsigned check', 1000);
    unsignedWf.approveBaseline('lead-architect', model, { timestamp: 2000 });
    assert.equal(unsignedWf.verifyBaseline(model).valid, true);
    assert.equal(unsignedWf.verifyBaseline(model, { secret: 'arb-signing-key' }).valid, false);

    // Deprecate
    wf.deprecate('lead-architect', 'Superseded by v3', 3000);
    assert.equal(wf.getStatus().state, 'deprecated');
    assert.equal(wf.verifyBaseline(model).valid, false);
    assert.equal(wf.getStatus().history.length, 3);
  });
});
