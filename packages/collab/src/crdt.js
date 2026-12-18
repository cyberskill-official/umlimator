import { readFileSync } from 'node:fs';

// apply() comes from the peer dependency @cyberskill/umlimator. Inside the
// source repository, where that package is not installed under node_modules,
// fall back to the repository's own built core bundle. The fallback is taken
// only when ../../../package.json is that repository's: in an install,
// ../../../ is node_modules itself, and node_modules/lib/ is not ours to load.
function inSourceRepository() {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
    return pkg?.name === '@cyberskill/umlimator';
  } catch {
    return false;
  }
}

let coreModule;
try {
  coreModule = await import('@cyberskill/umlimator/core');
} catch (err) {
  if (err?.code !== 'ERR_MODULE_NOT_FOUND') throw err;
  if (!inSourceRepository()) {
    throw new Error('@cyberskill/umlimator-collab needs its peer dependency @cyberskill/umlimator: install it (npm install @cyberskill/umlimator)', { cause: err });
  }
  coreModule = await import('../../../lib/umlimator-core.min.js');
}
const coreApply = coreModule.apply;

const INIT_CLIENT = '__init__';
const KEY_ORDER = [
  '$schema',
  'schemaVersion',
  'title',
  'root',
  'id',
  'type',
  'kind',
  'label',
  'sublabel',
  'parent',
  'owner',
  'from',
  'to',
  'diagram',
  'subject',
  'direction',
  'render',
  'arrange',
  'zones',
  'skin',
  'grid',
  'layoutEngine',
  'props',
  'members',
  'nodeIds',
  'nodes',
  'edges',
  'containers',
  'fragments',
  'layout',
  'nodeOverrides',
  'present',
  'lenses',
  'rules',
  'stories',
  'meta'
];
const KEY_RANK = new Map(KEY_ORDER.map((k, i) => [k, i]));

const isPlainObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);

export function deepClone(val) {
  if (val === null || typeof val !== 'object') return val;
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(val);
    } catch {
      // Fallback for non-cloneable fields
    }
  }
  if (Array.isArray(val)) return val.map(deepClone);
  const out = {};
  for (const k of Object.keys(val)) out[k] = deepClone(val[k]);
  return out;
}

export function canonicalizeValue(val) {
  if (val === undefined) return undefined;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(v => (v === undefined ? null : canonicalizeValue(v)));
  const keys = Object.keys(val)
    .filter(k => val[k] !== undefined)
    .sort((a, b) => {
      const ra = KEY_RANK.has(a) ? KEY_RANK.get(a) : 1000;
      const rb = KEY_RANK.has(b) ? KEY_RANK.get(b) : 1000;
      if (ra !== rb) return ra - rb;
      return a < b ? -1 : a > b ? 1 : 0;
    });
  const out = {};
  for (const k of keys) {
    const cv = canonicalizeValue(val[k]);
    if (cv !== undefined) out[k] = cv;
  }
  return out;
}

export function toGitJson(model, indent = 2) {
  return JSON.stringify(canonicalizeValue(model), null, indent) + '\n';
}

export function compareStamp(a, b) {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  if (a.clock !== b.clock) return a.clock - b.clock;
  if (a.clientId !== b.clientId) return a.clientId < b.clientId ? -1 : 1;
  return (a.opSeq || 0) - (b.opSeq || 0);
}

function edgeKeyOf(edge, indexFallback) {
  if (isPlainObj(edge) && typeof edge.id === 'string' && edge.id) return `id:${edge.id}`;
  if (isPlainObj(edge)) return `pos:${edge.from ?? ''}->${edge.to ?? ''}#${indexFallback}`;
  return `raw:${String(edge)}#${indexFallback}`;
}

function setNestedField(obj, path, value) {
  let cur = obj;
  for (let i = 0; i < path.length - 1; i++) {
    const k = path[i];
    if (!isPlainObj(cur[k])) cur[k] = {};
    cur = cur[k];
  }
  cur[path[path.length - 1]] = deepClone(value);
}

function deleteNestedField(obj, path) {
  let cur = obj;
  for (let i = 0; i < path.length - 1; i++) {
    if (!isPlainObj(cur[path[i]])) return;
    cur = cur[path[i]];
  }
  delete cur[path[path.length - 1]];
}

class RgaSequence {
  constructor() {
    this.items = new Map();
  }

  insert(itemId, origin, stamp) {
    const existing = this.items.get(itemId);
    if (!existing || compareStamp(stamp, existing.addedAt) > 0) {
      this.items.set(itemId, {
        itemId,
        origin: origin ?? null,
        addedAt: stamp,
        deletedAt: existing ? existing.deletedAt : null
      });
    }
  }

  remove(itemId, stamp) {
    const existing = this.items.get(itemId);
    if (!existing) {
      this.items.set(itemId, {
        itemId,
        origin: null,
        addedAt: { clock: 0, clientId: '', opSeq: 0 },
        deletedAt: stamp
      });
      return;
    }
    if (!existing.deletedAt || compareStamp(stamp, existing.deletedAt) > 0) {
      existing.deletedAt = stamp;
    }
  }

  isLive(item) {
    return !item.deletedAt || compareStamp(item.addedAt, item.deletedAt) > 0;
  }

  toArray() {
    if (!this.items.size) return [];
    const children = new Map();
    const addChild = (p, item) => {
      let list = children.get(p);
      if (!list) {
        list = [];
        children.set(p, list);
      }
      list.push(item);
    };

    for (const item of this.items.values()) {
      const parentKey = item.origin !== null && this.items.has(item.origin) ? item.origin : null;
      addChild(parentKey, item);
    }

    for (const list of children.values()) {
      list.sort((a, b) => {
        const cmp = compareStamp(b.addedAt, a.addedAt);
        if (cmp !== 0) return cmp;
        return a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0;
      });
    }

    const result = [];
    const visited = new Set();
    const walkFrom = rootKey => {
      const stack = [];
      const roots = children.get(rootKey) || [];
      for (let i = roots.length - 1; i >= 0; i--) stack.push(roots[i]);
      while (stack.length) {
        const cur = stack.pop();
        if (visited.has(cur.itemId)) continue;
        visited.add(cur.itemId);
        if (this.isLive(cur)) result.push(cur.itemId);
        const kids = children.get(cur.itemId);
        if (kids && kids.length) {
          for (let i = kids.length - 1; i >= 0; i--) {
            if (!visited.has(kids[i].itemId)) stack.push(kids[i]);
          }
        }
      }
    };

    walkFrom(null);

    if (visited.size < this.items.size) {
      const remaining = [...this.items.values()]
        .filter(it => !visited.has(it.itemId))
        .sort((a, b) => {
          const cmp = compareStamp(a.addedAt, b.addedAt);
          if (cmp !== 0) return cmp;
          return a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0;
        });
      for (const item of remaining) {
        if (visited.has(item.itemId)) continue;
        visited.add(item.itemId);
        if (this.isLive(item)) result.push(item.itemId);
        walkFrom(item.itemId);
      }
    }

    return result;
  }
}

class LwwEntity {
  constructor(id) {
    this.id = id;
    this.createdAt = null;
    this.deletedAt = null;
    this.fields = new Map(); // joinedPath -> { path, value, deleted, stamp }
  }

  touchCreate(stamp) {
    if (!this.createdAt || compareStamp(stamp, this.createdAt) > 0) {
      this.createdAt = stamp;
    }
  }

  touchDelete(stamp) {
    if (!this.deletedAt || compareStamp(stamp, this.deletedAt) > 0) {
      this.deletedAt = stamp;
    }
  }

  isAlive() {
    if (!this.createdAt) return false;
    return !this.deletedAt || compareStamp(this.createdAt, this.deletedAt) > 0;
  }

  setField(path, value, stamp) {
    const key = path.join('\u0000');
    const prev = this.fields.get(key);
    if (!prev || compareStamp(stamp, prev.stamp) > 0) {
      this.fields.set(key, { path: [...path], value: deepClone(value), deleted: false, stamp });
    }
  }

  deleteField(path, stamp) {
    const key = path.join('\u0000');
    const prev = this.fields.get(key);
    if (!prev || compareStamp(stamp, prev.stamp) > 0) {
      this.fields.set(key, { path: [...path], value: undefined, deleted: true, stamp });
    }
  }

  materialize() {
    const out = {};
    const entries = [...this.fields.values()].sort((a, b) => a.path.length - b.path.length);
    for (const entry of entries) {
      if (entry.deleted) deleteNestedField(out, entry.path);
      else setNestedField(out, entry.path, entry.value);
    }
    return out;
  }
}

function diffLeafFields(prevObj, nextObj, prefix, emitSet, emitDelete) {
  const prev = isPlainObj(prevObj) ? prevObj : {};
  const next = isPlainObj(nextObj) ? nextObj : {};
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  for (const k of keys) {
    const p = [...prefix, k];
    const hasPrev = Object.hasOwn(prev, k) && prev[k] !== undefined;
    const hasNext = Object.hasOwn(next, k) && next[k] !== undefined;
    if (!hasNext) {
      if (hasPrev) emitDelete(p);
      continue;
    }
    const pv = prev[k];
    const nv = next[k];
    if (isPlainObj(pv) && isPlainObj(nv)) {
      diffLeafFields(pv, nv, p, emitSet, emitDelete);
    } else if (isPlainObj(nv) && !hasPrev) {
      diffLeafFields({}, nv, p, emitSet, emitDelete);
    } else if (JSON.stringify(pv) !== JSON.stringify(nv)) {
      emitSet(p, nv);
    }
  }
}

function diffSequenceOps(seqId, prevIds, nextIds, makeOp) {
  const ops = [];
  const prevSet = new Set(prevIds);
  const nextSet = new Set(nextIds);
  for (const id of prevIds) {
    if (!nextSet.has(id)) ops.push(makeOp('listDelete', { seqId, itemId: id }));
  }
  const prevIndex = new Map(prevIds.map((id, idx) => [id, idx]));
  for (let i = 0; i < nextIds.length; i++) {
    const id = nextIds[i];
    const origin = i === 0 ? null : nextIds[i - 1];
    if (!prevSet.has(id)) {
      ops.push(makeOp('listInsert', { seqId, itemId: id, origin }));
    } else {
      const oldIdx = prevIndex.get(id);
      const oldOrigin = oldIdx === 0 ? null : prevIds[oldIdx - 1];
      if (oldOrigin !== origin && (prevIds.length !== nextIds.length || prevIds[i] !== id)) {
        ops.push(makeOp('listInsert', { seqId, itemId: id, origin }));
      }
    }
  }
  return ops;
}

function flattenMembers(ownerId, members, outMap, seqMap) {
  if (!Array.isArray(members)) return;
  const seqId = `members:${ownerId}`;
  const ids = [];
  for (const m of members) {
    if (!isPlainObj(m) || typeof m.id !== 'string') continue;
    ids.push(m.id);
    const copy = {};
    for (const k of Object.keys(m)) {
      if (k !== 'members') copy[k] = m[k];
    }
    outMap.set(m.id, { ownerId, data: copy });
    flattenMembers(m.id, m.members, outMap, seqMap);
  }
  seqMap.set(seqId, ids);
}

function extractModelSnapshot(model) {
  const m = isPlainObj(model) ? model : {};
  const rootFields = {};
  for (const k of Object.keys(m)) {
    if (k !== 'nodes' && k !== 'edges' && k !== 'views' && m[k] !== undefined) {
      rootFields[k] = m[k];
    }
  }
  const nodes = new Map();
  const nodeOrder = [];
  const members = new Map();
  const memberSeqs = new Map();

  for (const n of Array.isArray(m.nodes) ? m.nodes : []) {
    if (!isPlainObj(n) || typeof n.id !== 'string') continue;
    nodeOrder.push(n.id);
    const copy = {};
    for (const k of Object.keys(n)) {
      if (k !== 'members') copy[k] = n[k];
    }
    nodes.set(n.id, copy);
    flattenMembers(n.id, n.members, members, memberSeqs);
  }

  const edges = new Map();
  const edgeOrder = [];
  (Array.isArray(m.edges) ? m.edges : []).forEach((e, idx) => {
    if (!isPlainObj(e)) return;
    const ek = edgeKeyOf(e, idx);
    edgeOrder.push(ek);
    edges.set(ek, e);
  });

  const views = new Map();
  const viewOrder = [];
  for (const v of Array.isArray(m.views) ? m.views : []) {
    if (!isPlainObj(v) || typeof v.id !== 'string') continue;
    viewOrder.push(v.id);
    const scalar = {};
    for (const k of Object.keys(v)) {
      if (!['nodeIds', 'layout', 'nodeOverrides', 'present', 'nodes', 'edges', 'containers', 'fragments'].includes(k) && v[k] !== undefined) {
        scalar[k] = v[k];
      }
    }
    const viewNodes = new Map();
    const viewNodeOrder = [];
    for (const vn of Array.isArray(v.nodes) ? v.nodes : []) {
      if (!isPlainObj(vn) || typeof vn.id !== 'string') continue;
      viewNodeOrder.push(vn.id);
      const vnCopy = {};
      for (const k of Object.keys(vn)) if (k !== 'members') vnCopy[k] = vn[k];
      viewNodes.set(vn.id, vnCopy);
      flattenMembers(vn.id, vn.members, members, memberSeqs);
    }

    const viewEdges = new Map();
    const viewEdgeOrder = [];
    (Array.isArray(v.edges) ? v.edges : []).forEach((ve, idx) => {
      if (typeof ve === 'string') {
        const refKey = `ref:${ve}`;
        viewEdgeOrder.push(refKey);
        viewEdges.set(refKey, ve);
      } else if (isPlainObj(ve)) {
        const ek = edgeKeyOf(ve, idx);
        viewEdgeOrder.push(ek);
        viewEdges.set(ek, ve);
      }
    });

    const containers = new Map();
    const containerOrder = [];
    for (const c of Array.isArray(v.containers) ? v.containers : []) {
      if (!isPlainObj(c) || typeof c.id !== 'string') continue;
      containerOrder.push(c.id);
      const cCopy = {};
      for (const k of Object.keys(c)) if (k !== 'nodeIds') cCopy[k] = c[k];
      containers.set(c.id, { scalar: cCopy, nodeIds: Array.isArray(c.nodeIds) ? [...c.nodeIds] : [] });
    }

    const fragments = new Map();
    const fragmentOrder = [];
    for (const f of Array.isArray(v.fragments) ? v.fragments : []) {
      if (!isPlainObj(f) || typeof f.id !== 'string') continue;
      fragmentOrder.push(f.id);
      const fCopy = {};
      for (const k of Object.keys(f)) if (k !== 'members') fCopy[k] = f[k];
      fragments.set(f.id, fCopy);
      flattenMembers(f.id, f.members, members, memberSeqs);
    }

    views.set(v.id, {
      scalar,
      nodeIds: Array.isArray(v.nodeIds) ? [...v.nodeIds] : null,
      layout: isPlainObj(v.layout) ? { ...v.layout } : {},
      nodeOverrides: isPlainObj(v.nodeOverrides) ? { ...v.nodeOverrides } : {},
      present: isPlainObj(v.present) ? { ...v.present } : {},
      viewNodes,
      viewNodeOrder,
      viewEdges,
      viewEdgeOrder,
      containers,
      containerOrder,
      fragments,
      fragmentOrder
    });
  }

  return { rootFields, nodes, nodeOrder, members, memberSeqs, edges, edgeOrder, views, viewOrder };
}

function diffEntityMap(scope, prevMap, nextMap, prevOrder, nextOrder, seqId, makeOp) {
  const ops = [];
  for (const id of prevMap.keys()) {
    if (!nextMap.has(id)) {
      ops.push(makeOp('deleteEntity', { scope, id }));
    }
  }
  for (const [id, nextData] of nextMap.entries()) {
    const prevData = prevMap.get(id);
    if (!prevData) {
      ops.push(makeOp('upsertEntity', { scope, id }));
      diffLeafFields({}, nextData, [], (path, value) => ops.push(makeOp('setField', { scope, id, path, value })), () => {});
    } else {
      diffLeafFields(
        prevData,
        nextData,
        [],
        (path, value) => ops.push(makeOp('setField', { scope, id, path, value })),
        path => ops.push(makeOp('deleteField', { scope, id, path }))
      );
    }
  }
  ops.push(...diffSequenceOps(seqId, prevOrder, nextOrder, makeOp));
  return ops;
}

export function diffModelToCrdtOps(prevModel, nextModel, clientId, clock) {
  let seq = 0;
  const makeOp = (kind, payload) => {
    seq += 1;
    const stamp = { clock, clientId, opSeq: seq };
    return {
      ...payload,
      opId: `${clientId}:${clock}:${seq}`,
      kind,
      stamp
    };
  };

  const prev = extractModelSnapshot(prevModel);
  const next = extractModelSnapshot(nextModel);
  const ops = [];

  // Root scalar/object fields
  diffLeafFields(
    prev.rootFields,
    next.rootFields,
    [],
    (path, value) => ops.push(makeOp('setField', { scope: 'root', id: '__root__', path, value })),
    path => ops.push(makeOp('deleteField', { scope: 'root', id: '__root__', path }))
  );

  // Top-level nodes & edges
  ops.push(...diffEntityMap('node', prev.nodes, next.nodes, prev.nodeOrder, next.nodeOrder, 'model.nodes', makeOp));
  ops.push(...diffEntityMap('edge', prev.edges, next.edges, prev.edgeOrder, next.edgeOrder, 'model.edges', makeOp));

  // Members (across nodes, viewNodes, fragments)
  const prevMemOnly = new Map([...prev.members.entries()].map(([id, v]) => [id, { ...v.data, __owner: v.ownerId }]));
  const nextMemOnly = new Map([...next.members.entries()].map(([id, v]) => [id, { ...v.data, __owner: v.ownerId }]));
  for (const id of prevMemOnly.keys()) {
    if (!nextMemOnly.has(id)) ops.push(makeOp('deleteEntity', { scope: 'member', id }));
  }
  for (const [id, nextData] of nextMemOnly.entries()) {
    const prevData = prevMemOnly.get(id);
    if (!prevData) {
      ops.push(makeOp('upsertEntity', { scope: 'member', id }));
      diffLeafFields({}, nextData, [], (path, value) => ops.push(makeOp('setField', { scope: 'member', id, path, value })), () => {});
    } else {
      diffLeafFields(
        prevData,
        nextData,
        [],
        (path, value) => ops.push(makeOp('setField', { scope: 'member', id, path, value })),
        path => ops.push(makeOp('deleteField', { scope: 'member', id, path }))
      );
    }
  }
  const allMemberSeqs = new Set([...prev.memberSeqs.keys(), ...next.memberSeqs.keys()]);
  for (const seqId of allMemberSeqs) {
    ops.push(...diffSequenceOps(seqId, prev.memberSeqs.get(seqId) || [], next.memberSeqs.get(seqId) || [], makeOp));
  }

  // Views
  for (const vid of prev.views.keys()) {
    if (!next.views.has(vid)) ops.push(makeOp('deleteEntity', { scope: 'view', id: vid }));
  }
  for (const [vid, nv] of next.views.entries()) {
    const pv = prev.views.get(vid);
    if (!pv) {
      ops.push(makeOp('upsertEntity', { scope: 'view', id: vid }));
      diffLeafFields({}, nv.scalar, [], (path, value) => ops.push(makeOp('setField', { scope: 'view', id: vid, path, value })), () => {});
      if (nv.nodeIds) {
        ops.push(makeOp('setField', { scope: 'view', id: vid, path: ['__hasNodeIds'], value: true }));
        ops.push(...diffSequenceOps(`view.nodeIds:${vid}`, [], nv.nodeIds, makeOp));
      }
      for (const [k, val] of Object.entries(nv.layout)) {
        ops.push(makeOp('setMapEntry', { scope: 'viewMap', viewId: vid, map: 'layout', key: k, value: val }));
      }
      for (const [k, val] of Object.entries(nv.nodeOverrides)) {
        ops.push(makeOp('setMapEntry', { scope: 'viewMap', viewId: vid, map: 'nodeOverrides', key: k, value: val }));
      }
      for (const [k, val] of Object.entries(nv.present)) {
        ops.push(makeOp('setMapEntry', { scope: 'viewMap', viewId: vid, map: 'present', key: k, value: val }));
      }
      ops.push(...diffEntityMap(`viewNode:${vid}`, new Map(), nv.viewNodes, [], nv.viewNodeOrder, `view.nodes:${vid}`, makeOp));
      for (const ek of nv.viewEdgeOrder) {
        const ve = nv.viewEdges.get(ek);
        ops.push(makeOp('upsertEntity', { scope: `viewEdge:${vid}`, id: ek }));
        const data = typeof ve === 'string' ? { __ref: ve } : ve;
        diffLeafFields({}, data, [], (path, value) => ops.push(makeOp('setField', { scope: `viewEdge:${vid}`, id: ek, path, value })), () => {});
      }
      ops.push(...diffSequenceOps(`view.edges:${vid}`, [], nv.viewEdgeOrder, makeOp));
      for (const [cid, cVal] of nv.containers.entries()) {
        ops.push(makeOp('upsertEntity', { scope: `container:${vid}`, id: cid }));
        diffLeafFields({}, cVal.scalar, [], (path, value) => ops.push(makeOp('setField', { scope: `container:${vid}`, id: cid, path, value })), () => {});
        ops.push(...diffSequenceOps(`container.nodeIds:${vid}:${cid}`, [], cVal.nodeIds, makeOp));
      }
      ops.push(...diffSequenceOps(`view.containers:${vid}`, [], nv.containerOrder, makeOp));
      ops.push(...diffEntityMap(`fragment:${vid}`, new Map(), nv.fragments, [], nv.fragmentOrder, `view.fragments:${vid}`, makeOp));
    } else {
      diffLeafFields(
        pv.scalar,
        nv.scalar,
        [],
        (path, value) => ops.push(makeOp('setField', { scope: 'view', id: vid, path, value })),
        path => ops.push(makeOp('deleteField', { scope: 'view', id: vid, path }))
      );
      if (nv.nodeIds) {
        if (!pv.nodeIds) ops.push(makeOp('setField', { scope: 'view', id: vid, path: ['__hasNodeIds'], value: true }));
        ops.push(...diffSequenceOps(`view.nodeIds:${vid}`, pv.nodeIds || [], nv.nodeIds, makeOp));
      } else if (pv.nodeIds) {
        ops.push(makeOp('deleteField', { scope: 'view', id: vid, path: ['__hasNodeIds'] }));
      }

      for (const mapName of ['layout', 'nodeOverrides', 'present']) {
        const pm = pv[mapName];
        const nm = nv[mapName];
        const allKeys = new Set([...Object.keys(pm), ...Object.keys(nm)]);
        for (const k of allKeys) {
          if (!Object.hasOwn(nm, k) || nm[k] === undefined) {
            ops.push(makeOp('deleteMapEntry', { scope: 'viewMap', viewId: vid, map: mapName, key: k }));
          } else if (!Object.hasOwn(pm, k) || JSON.stringify(pm[k]) !== JSON.stringify(nm[k])) {
            ops.push(makeOp('setMapEntry', { scope: 'viewMap', viewId: vid, map: mapName, key: k, value: nm[k] }));
          }
        }
      }

      ops.push(...diffEntityMap(`viewNode:${vid}`, pv.viewNodes, nv.viewNodes, pv.viewNodeOrder, nv.viewNodeOrder, `view.nodes:${vid}`, makeOp));

      const pveMap = new Map([...pv.viewEdges.entries()].map(([k, v]) => [k, typeof v === 'string' ? { __ref: v } : v]));
      const nveMap = new Map([...nv.viewEdges.entries()].map(([k, v]) => [k, typeof v === 'string' ? { __ref: v } : v]));
      ops.push(...diffEntityMap(`viewEdge:${vid}`, pveMap, nveMap, pv.viewEdgeOrder, nv.viewEdgeOrder, `view.edges:${vid}`, makeOp));

      const pcScalar = new Map([...pv.containers.entries()].map(([k, v]) => [k, v.scalar]));
      const ncScalar = new Map([...nv.containers.entries()].map(([k, v]) => [k, v.scalar]));
      ops.push(...diffEntityMap(`container:${vid}`, pcScalar, ncScalar, pv.containerOrder, nv.containerOrder, `view.containers:${vid}`, makeOp));
      const allCids = new Set([...pv.containers.keys(), ...nv.containers.keys()]);
      for (const cid of allCids) {
        const pIds = pv.containers.get(cid)?.nodeIds || [];
        const nIds = nv.containers.get(cid)?.nodeIds || [];
        ops.push(...diffSequenceOps(`container.nodeIds:${vid}:${cid}`, pIds, nIds, makeOp));
      }

      ops.push(...diffEntityMap(`fragment:${vid}`, pv.fragments, nv.fragments, pv.fragmentOrder, nv.fragmentOrder, `view.fragments:${vid}`, makeOp));
    }
  }
  ops.push(...diffSequenceOps('model.views', prev.viewOrder, next.viewOrder, makeOp));
  return ops;
}

export class CollabSession {
  constructor(options = {}) {
    this.clientId = String(options.clientId || `client-${Math.random().toString(36).slice(2, 10)}`);
    this.applyFn = typeof options.apply === 'function' ? options.apply : coreApply;
    this.clock = 0;
    this.stateVector = Object.create(null);
    this.seenOps = new Map(); // opId -> op
    this.entities = new Map(); // scope -> Map<id, LwwEntity>
    this.sequences = new Map(); // seqId -> RgaSequence
    this.viewMaps = new Map(); // `${viewId}:${mapName}` -> Map<key, { value, deleted, stamp }>
    this.listeners = new Set();
    this.model = { schemaVersion: 2, nodes: [], edges: [], views: [] };

    if (options.model) {
      const seedOps = diffModelToCrdtOps({}, options.model, INIT_CLIENT, 1);
      this._integrateOps(seedOps, { isInit: true });
      this.model = this._materialize();
    }
  }

  on(event, fn) {
    if (event !== 'update' || typeof fn !== 'function') return () => {};
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit(detail) {
    for (const fn of this.listeners) fn(detail);
  }

  _entity(scope, id) {
    let map = this.entities.get(scope);
    if (!map) {
      map = new Map();
      this.entities.set(scope, map);
    }
    let ent = map.get(id);
    if (!ent) {
      ent = new LwwEntity(id);
      map.set(id, ent);
    }
    return ent;
  }

  _seq(seqId) {
    let seq = this.sequences.get(seqId);
    if (!seq) {
      seq = new RgaSequence();
      this.sequences.set(seqId, seq);
    }
    return seq;
  }

  _viewMap(viewId, mapName) {
    const key = `${viewId}\u0000${mapName}`;
    let m = this.viewMaps.get(key);
    if (!m) {
      m = new Map();
      this.viewMaps.set(key, m);
    }
    return m;
  }

  _integrateOps(ops) {
    const applied = [];
    for (const op of ops) {
      const uid = op && (op.opId || op.id);
      if (!op || typeof uid !== 'string' || this.seenOps.has(uid)) continue;
      this.seenOps.set(uid, op);
      applied.push(op);

      const stamp = op.stamp;
      if (stamp && typeof stamp.clientId === 'string' && typeof stamp.clock === 'number') {
        const prevMax = this.stateVector[stamp.clientId] || 0;
        if (stamp.clock > prevMax) this.stateVector[stamp.clientId] = stamp.clock;
        if (stamp.clientId !== INIT_CLIENT && stamp.clock > this.clock) {
          this.clock = stamp.clock;
        }
      }

      switch (op.kind) {
        case 'upsertEntity':
          this._entity(op.scope, op.id).touchCreate(stamp);
          break;
        case 'deleteEntity':
          this._entity(op.scope, op.id).touchDelete(stamp);
          break;
        case 'setField': {
          const ent = this._entity(op.scope, op.id);
          if (op.scope === 'root') ent.touchCreate(stamp);
          ent.setField(op.path, op.value, stamp);
          break;
        }
        case 'deleteField': {
          const ent = this._entity(op.scope, op.id);
          if (op.scope === 'root') ent.touchCreate(stamp);
          ent.deleteField(op.path, stamp);
          break;
        }
        case 'setMapEntry': {
          const vm = this._viewMap(op.viewId, op.map);
          const prev = vm.get(op.key);
          if (!prev || compareStamp(stamp, prev.stamp) > 0) {
            vm.set(op.key, { value: deepClone(op.value), deleted: false, stamp });
          }
          break;
        }
        case 'deleteMapEntry': {
          const vm = this._viewMap(op.viewId, op.map);
          const prev = vm.get(op.key);
          if (!prev || compareStamp(stamp, prev.stamp) > 0) {
            vm.set(op.key, { value: undefined, deleted: true, stamp });
          }
          break;
        }
        case 'listInsert':
          this._seq(op.seqId).insert(op.itemId, op.origin, stamp);
          break;
        case 'listDelete':
          this._seq(op.seqId).remove(op.itemId, stamp);
          break;
      }
    }
    return applied;
  }

  _buildMembersFor(ownerId, memberScope, deletedNodes) {
    const seq = this.sequences.get(`members:${ownerId}`);
    if (!seq) return undefined;
    const ids = seq.toArray();
    const out = [];
    for (const mid of ids) {
      const ent = memberScope.get(mid);
      if (!ent || !ent.isAlive()) continue;
      const obj = ent.materialize();
      if (obj.__owner != null && obj.__owner !== ownerId) continue;
      delete obj.__owner;
      const nested = this._buildMembersFor(mid, memberScope, deletedNodes);
      if (nested && nested.length) obj.members = nested;
      out.push(obj);
    }
    return out;
  }

  _materialize() {
    const rootEnt = this.entities.get('root')?.get('__root__');
    const out = rootEnt ? rootEnt.materialize() : { schemaVersion: 2 };
    if (out.schemaVersion == null) out.schemaVersion = 2;

    const memberMap = this.entities.get('member') || new Map();
    const nodeMap = this.entities.get('node') || new Map();
    const deletedNodeIds = new Set();
    const liveNodeIds = new Set();

    for (const [id, ent] of nodeMap.entries()) {
      if (ent.isAlive()) liveNodeIds.add(id);
      else deletedNodeIds.add(id);
    }

    const nodeOrder = this._seq('model.nodes').toArray();
    const nodes = [];
    const seenNodes = new Set();
    for (const id of nodeOrder) {
      const ent = nodeMap.get(id);
      if (!ent || !ent.isAlive()) continue;
      seenNodes.add(id);
      const n = ent.materialize();
      if (typeof n.parent === 'string' && deletedNodeIds.has(n.parent)) delete n.parent;
      const members = this._buildMembersFor(id, memberMap, deletedNodeIds);
      if (members && members.length) n.members = members;
      nodes.push(n);
    }
    for (const [id, ent] of [...nodeMap.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      if (seenNodes.has(id) || !ent.isAlive()) continue;
      const n = ent.materialize();
      if (typeof n.parent === 'string' && deletedNodeIds.has(n.parent)) delete n.parent;
      const members = this._buildMembersFor(id, memberMap, deletedNodeIds);
      if (members && members.length) n.members = members;
      nodes.push(n);
    }
    out.nodes = nodes;

    // Collect view-local node IDs & container IDs so edge filtering knows all live endpoints
    const viewMap = this.entities.get('view') || new Map();
    const viewOrder = this._seq('model.views').toArray();
    const allLiveViewNodeIds = new Set(liveNodeIds);
    const liveBoxIds = new Set();

    for (const vid of viewOrder) {
      const vent = viewMap.get(vid);
      if (!vent || !vent.isAlive()) continue;
      const vnMap = this.entities.get(`viewNode:${vid}`) || new Map();
      for (const [vnid, vnent] of vnMap.entries()) {
        if (vnent.isAlive()) allLiveViewNodeIds.add(vnid);
        else deletedNodeIds.add(vnid);
      }
      const cMap = this.entities.get(`container:${vid}`) || new Map();
      for (const [cid, cent] of cMap.entries()) {
        if (cent.isAlive()) liveBoxIds.add(cid);
      }
    }

    const edgeMap = this.entities.get('edge') || new Map();
    const edgeOrder = this._seq('model.edges').toArray();
    const edges = [];
    const seenEdges = new Set();
    const edgeAlive = e => {
      if (!e || typeof e !== 'object') return false;
      if (typeof e.from === 'string' && deletedNodeIds.has(e.from) && !allLiveViewNodeIds.has(e.from)) return false;
      if (typeof e.to === 'string' && deletedNodeIds.has(e.to) && !allLiveViewNodeIds.has(e.to)) return false;
      return true;
    };
    for (const ek of edgeOrder) {
      const ent = edgeMap.get(ek);
      if (!ent || !ent.isAlive()) continue;
      seenEdges.add(ek);
      const e = ent.materialize();
      if (edgeAlive(e)) edges.push(e);
    }
    for (const [ek, ent] of [...edgeMap.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      if (seenEdges.has(ek) || !ent.isAlive()) continue;
      const e = ent.materialize();
      if (edgeAlive(e)) edges.push(e);
    }
    if (edges.length || this.sequences.has('model.edges')) out.edges = edges;

    const views = [];
    const seenViews = new Set();
    const materializeView = vid => {
      const vent = viewMap.get(vid);
      if (!vent || !vent.isAlive()) return null;
      const v = vent.materialize();
      const hasNodeIds = !!v.__hasNodeIds;
      delete v.__hasNodeIds;

      const vnMap = this.entities.get(`viewNode:${vid}`) || new Map();
      const localLiveNodes = new Set(liveNodeIds);
      const localViewNodes = [];
      for (const vnid of this._seq(`view.nodes:${vid}`).toArray()) {
        const vnent = vnMap.get(vnid);
        if (!vnent || !vnent.isAlive()) continue;
        localLiveNodes.add(vnid);
        const vn = vnent.materialize();
        const members = this._buildMembersFor(vnid, memberMap, deletedNodeIds);
        if (members && members.length) vn.members = members;
        localViewNodes.push(vn);
      }
      if (localViewNodes.length) v.nodes = localViewNodes;

      if (hasNodeIds || this.sequences.has(`view.nodeIds:${vid}`)) {
        v.nodeIds = this._seq(`view.nodeIds:${vid}`)
          .toArray()
          .filter(id => localLiveNodes.has(id) || !deletedNodeIds.has(id));
      }

      for (const mapName of ['layout', 'nodeOverrides', 'present']) {
        const vm = this.viewMaps.get(`${vid}\u0000${mapName}`);
        if (!vm) continue;
        const obj = {};
        const keys = [...vm.keys()].sort();
        for (const k of keys) {
          const entry = vm.get(k);
          if (!entry || entry.deleted) continue;
          if (deletedNodeIds.has(k) && !localLiveNodes.has(k)) continue;
          obj[k] = deepClone(entry.value);
        }
        if (Object.keys(obj).length) v[mapName] = obj;
      }

      const veMap = this.entities.get(`viewEdge:${vid}`) || new Map();
      if (veMap.size || this.sequences.has(`view.edges:${vid}`)) {
        const veList = [];
        for (const ek of this._seq(`view.edges:${vid}`).toArray()) {
          const veEnt = veMap.get(ek);
          if (!veEnt || !veEnt.isAlive()) continue;
          const val = veEnt.materialize();
          if (typeof val.__ref === 'string') {
            if (edgeMap.get(`id:${val.__ref}`)?.isAlive() !== false) veList.push(val.__ref);
          } else if (edgeAlive(val)) {
            veList.push(val);
          }
        }
        v.edges = veList;
      }

      const cMap = this.entities.get(`container:${vid}`) || new Map();
      if (cMap.size || this.sequences.has(`view.containers:${vid}`)) {
        const cList = [];
        for (const cid of this._seq(`view.containers:${vid}`).toArray()) {
          const cent = cMap.get(cid);
          if (!cent || !cent.isAlive()) continue;
          const cObj = cent.materialize();
          const cNodeIds = this._seq(`container.nodeIds:${vid}:${cid}`)
            .toArray()
            .filter(id => localLiveNodes.has(id) || !deletedNodeIds.has(id));
          cObj.nodeIds = cNodeIds;
          cList.push(cObj);
        }
        if (cList.length) v.containers = cList;
      }

      const fMap = this.entities.get(`fragment:${vid}`) || new Map();
      if (fMap.size || this.sequences.has(`view.fragments:${vid}`)) {
        const fList = [];
        for (const fid of this._seq(`view.fragments:${vid}`).toArray()) {
          const fent = fMap.get(fid);
          if (!fent || !fent.isAlive()) continue;
          const fObj = fent.materialize();
          const members = this._buildMembersFor(fid, memberMap, deletedNodeIds);
          if (members && members.length) fObj.members = members;
          fList.push(fObj);
        }
        if (fList.length) v.fragments = fList;
      }

      return v;
    };

    for (const vid of viewOrder) {
      const v = materializeView(vid);
      if (v) {
        seenViews.add(vid);
        views.push(v);
      }
    }
    for (const [vid] of [...viewMap.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      if (seenViews.has(vid)) continue;
      const v = materializeView(vid);
      if (v) views.push(v);
    }
    out.views = views;

    return canonicalizeValue(out);
  }

  applyLocal(commands) {
    const prevModel = deepClone(this.model);
    const nextModel = this.applyFn(prevModel, commands);
    this.clock += 1;
    const ops = diffModelToCrdtOps(prevModel, nextModel, this.clientId, this.clock);
    const applied = this._integrateOps(ops);
    this.model = this._materialize();
    const update = {
      format: 'umlimator-crdt-v1',
      origin: this.clientId,
      stateVector: this.getStateVector(),
      ops: applied
    };
    if (applied.length) this._emit({ source: 'local', update, model: this.getModel() });
    return update;
  }

  transact(commands) {
    return this.applyLocal(commands);
  }

  getStateVector() {
    return { ...this.stateVector };
  }

  encodeStateAsUpdate(targetStateVector = {}) {
    const sv = targetStateVector && typeof targetStateVector === 'object' ? targetStateVector : {};
    const ops = [];
    for (const op of this.seenOps.values()) {
      const cid = op.stamp?.clientId;
      const clk = op.stamp?.clock || 0;
      if (clk > (sv[cid] || 0)) ops.push(deepClone(op));
    }
    ops.sort((a, b) => compareStamp(a.stamp, b.stamp));
    return {
      format: 'umlimator-crdt-v1',
      origin: this.clientId,
      stateVector: this.getStateVector(),
      ops
    };
  }

  applyUpdate(update) {
    if (!update) return { appliedOps: 0, model: this.getModel() };
    const decoded = update instanceof Uint8Array ? JSON.parse(new TextDecoder().decode(update)) : update;
    const ops = Array.isArray(decoded.ops) ? decoded.ops : [];
    const applied = this._integrateOps(ops);
    if (applied.length) {
      this.model = this._materialize();
      this._emit({ source: 'remote', update: decoded, model: this.getModel() });
    }
    return { appliedOps: applied.length, model: this.getModel() };
  }

  getModel() {
    return deepClone(this.model);
  }

  toGitJson(indent = 2) {
    return toGitJson(this.model, indent);
  }
}

export function mergeUpdates(updates) {
  const seen = new Map();
  const stateVector = Object.create(null);
  for (const u of updates || []) {
    const parsed = u instanceof Uint8Array ? JSON.parse(new TextDecoder().decode(u)) : u;
    for (const op of parsed?.ops || []) {
      const uid = op && (op.opId || op.id);
      if (op && typeof uid === 'string' && !seen.has(uid)) {
        seen.set(uid, deepClone(op));
        const cid = op.stamp?.clientId;
        const clk = op.stamp?.clock || 0;
        if (cid && clk > (stateVector[cid] || 0)) stateVector[cid] = clk;
      }
    }
  }
  const ops = [...seen.values()].sort((a, b) => compareStamp(a.stamp, b.stamp));
  return { format: 'umlimator-crdt-v1', stateVector, ops };
}

export function encodeUpdateBinary(update) {
  return new TextEncoder().encode(JSON.stringify(update));
}

export function decodeUpdateBinary(bytes) {
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function loadYjs() {
  try {
    return await import('yjs');
  } catch {
    return null;
  }
}

export async function createYjsBridge(session, options = {}) {
  const Y = options.yjs || (await loadYjs());
  const yDoc = options.yDoc || (Y ? new Y.Doc() : null);
  if (!yDoc) {
    return {
      mode: 'builtin-crdt',
      yDoc: null,
      syncToDoc() {},
      destroy() {}
    };
  }

  const yOps = yDoc.getMap('umlimator_ops');
  let applyingFromDoc = false;

  const syncToDoc = ops => {
    if (!ops || !ops.length || applyingFromDoc) return;
    yDoc.transact(() => {
      for (const op of ops) {
        const uid = op.opId || op.id;
        if (!yOps.has(uid)) yOps.set(uid, JSON.stringify(op));
      }
    }, session.clientId);
  };

  // Seed initial ops into Y.Doc
  syncToDoc(session.encodeStateAsUpdate({}).ops);

  const unsubSession = session.on('update', ({ update }) => {
    if (update?.ops) syncToDoc(update.ops);
  });

  const onYMapChange = event => {
    if (event?.transaction?.origin === session.clientId) return;
    const remoteOps = [];
    for (const [opId, change] of event.changes.keys) {
      if (change.action === 'add' || change.action === 'update') {
        const raw = yOps.get(opId);
        if (typeof raw === 'string') remoteOps.push(JSON.parse(raw));
      }
    }
    if (remoteOps.length) {
      applyingFromDoc = true;
      try {
        session.applyUpdate({ format: 'umlimator-crdt-v1', ops: remoteOps });
      } finally {
        applyingFromDoc = false;
      }
    }
  };

  yOps.observe(onYMapChange);

  return {
    mode: 'yjs',
    yDoc,
    syncToDoc,
    destroy() {
      unsubSession();
      if (typeof yOps.unobserve === 'function') yOps.unobserve(onYMapChange);
    }
  };
}
