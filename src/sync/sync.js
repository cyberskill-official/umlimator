import { copyOf } from '../core/model.js';

const SY_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const SY_ARR = x => (Array.isArray(x) ? x : []);

function sySourceKey(x) {
  if (!SY_OBJ(x)) return null;
  if (SY_OBJ(x.meta) && typeof x.meta.sourceKey === 'string' && x.meta.sourceKey) return x.meta.sourceKey;
  if (SY_OBJ(x.ext) && typeof x.ext.sourceKey === 'string' && x.ext.sourceKey) return x.ext.sourceKey;
  return null;
}

function syIsSynced(x) {
  if (!SY_OBJ(x)) return false;
  if (sySourceKey(x)) return true;
  return !!(SY_OBJ(x.meta) && x.meta.synced === true);
}

function syMergeMembers(oldList, newList) {
  const oldArr = SY_ARR(oldList).filter(SY_OBJ), newArr = SY_ARR(newList).filter(SY_OBJ);
  if (!newArr.length) return oldArr.length ? copyOf(oldArr) : undefined;
  const byKey = new Map(), byId = new Map(), byLabel = new Map();
  for (const m of oldArr) {
    const sk = sySourceKey(m);
    if (sk) byKey.set(sk, m);
    if (m.id != null) byId.set(m.id, m);
    if (m.label != null) byLabel.set(String(m.label), m);
  }
  return newArr.map(nm => {
    const sk = sySourceKey(nm);
    const om = (sk && byKey.get(sk)) || (nm.id != null && byId.get(nm.id)) || (nm.label != null && byLabel.get(String(nm.label))) || null;
    if (!om) return copyOf(nm);
    const merged = { ...copyOf(om), ...copyOf(nm), id: om.id };
    if (SY_OBJ(om.props) || SY_OBJ(nm.props)) merged.props = { ...(om.props || {}), ...(nm.props || {}) };
    if (SY_OBJ(om.meta) || SY_OBJ(nm.meta)) merged.meta = { ...(om.meta || {}), ...(nm.meta || {}) };
    if (SY_OBJ(om.ext) && !nm.ext) merged.ext = copyOf(om.ext);
    return merged;
  });
}

function syMergeNode(oldNode, newNode, idRemap) {
  const merged = copyOf(oldNode);
  const preserveKeys = ['badge', 'badges', 'note', 'notes', 'tags', 'w', 'h', 'opensView', 'zone', 'author', 'icon'];
  const preserved = {};
  for (const k of preserveKeys) if (oldNode[k] !== undefined) preserved[k] = copyOf(oldNode[k]);
  const oldExt = SY_OBJ(oldNode.ext) ? copyOf(oldNode.ext) : null;
  const oldMeta = SY_OBJ(oldNode.meta) ? copyOf(oldNode.meta) : null;

  for (const [k, v] of Object.entries(newNode)) {
    if (k === 'id' || k === 'members' || k === 'props' || k === 'meta' || k === 'ext') continue;
    merged[k] = copyOf(v);
  }
  merged.id = oldNode.id;
  if (merged.parent != null && idRemap.has(merged.parent)) merged.parent = idRemap.get(merged.parent);

  if (SY_OBJ(oldNode.props) || SY_OBJ(newNode.props)) {
    merged.props = { ...(SY_OBJ(oldNode.props) ? copyOf(oldNode.props) : {}), ...(SY_OBJ(newNode.props) ? copyOf(newNode.props) : {}) };
  }
  const mems = syMergeMembers(oldNode.members, newNode.members);
  if (mems && mems.length) merged.members = mems;
  else if (!newNode.members && !oldNode.members) delete merged.members;

  if (oldMeta || SY_OBJ(newNode.meta)) {
    merged.meta = { ...(oldMeta || {}), ...(SY_OBJ(newNode.meta) ? copyOf(newNode.meta) : {}) };
  }
  if (oldExt || SY_OBJ(newNode.ext)) {
    merged.ext = { ...(oldExt || {}), ...(SY_OBJ(newNode.ext) ? copyOf(newNode.ext) : {}) };
  }
  for (const [k, v] of Object.entries(preserved)) {
    if (merged[k] === undefined || k === 'w' || k === 'h' || k === 'badge' || k === 'badges' || k === 'note' || k === 'notes' || k === 'tags' || k === 'opensView' || k === 'zone') {
      merged[k] = v;
    }
  }
  return merged;
}

function syncModel(existingModel, extractedModel, options = {}) {
  const opts = SY_OBJ(options) ? options : {};
  const prune = opts.prune ?? 'synced'; // 'synced' | 'all' | false
  const stable = opts.stable !== false;

  const ext = SY_OBJ(extractedModel) ? copyOf(extractedModel) : { schemaVersion: 2, nodes: [], edges: [], views: [] };
  if (!SY_OBJ(existingModel)) {
    const out = {
      schemaVersion: ext.schemaVersion || 2,
      ...(ext.title ? { title: ext.title } : {}),
      ...(ext.root ? { root: ext.root } : {}),
      nodes: SY_ARR(ext.nodes),
      edges: SY_ARR(ext.edges),
      views: SY_ARR(ext.views),
    };
    return {
      model: out,
      stats: { added: out.nodes.length, updated: 0, removed: 0, preservedPins: 0, matchedBy: {} },
      ...(stable ? { stableFrom: null } : {}),
    };
  }

  const base = copyOf(existingModel);
  const stableFrom = stable ? copyOf(existingModel) : null;
  const oldNodes = SY_ARR(base.nodes).filter(SY_OBJ);
  const newNodes = SY_ARR(ext.nodes).filter(SY_OBJ);

  const oldByKey = new Map(), oldById = new Map();
  for (const n of oldNodes) {
    const sk = sySourceKey(n);
    if (sk) oldByKey.set(sk, n);
    if (n.id != null) oldById.set(n.id, n);
  }

  const idRemap = new Map(), matchedOldIds = new Set(), matchedBy = {};
  let added = 0, updated = 0, removed = 0;

  // First pass: resolve ID mapping so parent/edge references resolve accurately
  const matchPairs = newNodes.map(nn => {
    const sk = sySourceKey(nn);
    let old = null, how = null;
    if (sk && oldByKey.has(sk)) { old = oldByKey.get(sk); how = 'sourceKey'; }
    else if (nn.id != null && oldById.has(nn.id)) { old = oldById.get(nn.id); how = 'id'; }
    if (old) {
      matchedOldIds.add(old.id);
      if (nn.id != null) idRemap.set(nn.id, old.id);
      matchedBy[old.id] = how;
    } else if (nn.id != null) {
      idRemap.set(nn.id, nn.id);
    }
    return { old, nn };
  });

  const mergedNodes = [];
  for (const { old, nn } of matchPairs) {
    if (old) {
      mergedNodes.push(syMergeNode(old, nn, idRemap));
      updated++;
    } else {
      const addedNode = copyOf(nn);
      if (addedNode.parent != null && idRemap.has(addedNode.parent)) addedNode.parent = idRemap.get(addedNode.parent);
      mergedNodes.push(addedNode);
      added++;
    }
  }

  for (const on of oldNodes) {
    if (matchedOldIds.has(on.id)) continue;
    const drop = prune === true || prune === 'all' || (prune === 'synced' && syIsSynced(on));
    if (drop) removed++;
    else mergedNodes.push(copyOf(on));
  }

  const liveNodeIds = new Set(mergedNodes.map(n => n.id));

  // Edges
  const oldEdges = SY_ARR(base.edges).filter(SY_OBJ);
  const newEdges = SY_ARR(ext.edges).filter(SY_OBJ);
  const oldEdgeByKey = new Map(), oldEdgeById = new Map(), oldEdgeBySig = new Map();
  for (const e of oldEdges) {
    const sk = sySourceKey(e);
    if (sk) oldEdgeByKey.set(sk, e);
    if (e.id != null) oldEdgeById.set(e.id, e);
    const sigKey = `${e.from}\0${e.to}\0${e.type || ''}`;
    if (!oldEdgeBySig.has(sigKey)) oldEdgeBySig.set(sigKey, []);
    oldEdgeBySig.get(sigKey).push(e);
  }

  // Each old edge is claimed at most once, so two incoming edges never inherit the same id.
  const matchedOldEdges = new Set(), mergedEdges = [], edgeIdRemap = new Map();
  const freeEdge = e => (e && !matchedOldEdges.has(e) ? e : null);
  for (const ne of newEdges) {
    const from = idRemap.get(ne.from) ?? ne.from;
    const to = idRemap.get(ne.to) ?? ne.to;
    const sk = sySourceKey(ne);
    const sig = `${from}\0${to}\0${ne.type || ''}`;
    const oe = (sk && freeEdge(oldEdgeByKey.get(sk))) || (ne.id != null && freeEdge(oldEdgeById.get(ne.id))) || (oldEdgeBySig.get(sig) || []).find(e => !matchedOldEdges.has(e)) || null;
    if (oe) {
      matchedOldEdges.add(oe);
      if (ne.id != null) edgeIdRemap.set(ne.id, oe.id);
      const me = { ...copyOf(oe), ...copyOf(ne), id: oe.id, from, to };
      for (const k of ['style', 'flow', 'weight', 'fromSide', 'toSide']) if (oe[k] !== undefined) me[k] = oe[k];
      if (SY_OBJ(oe.props) || SY_OBJ(ne.props)) me.props = { ...(oe.props || {}), ...(ne.props || {}) };
      if (SY_OBJ(oe.meta) || SY_OBJ(ne.meta)) me.meta = { ...(oe.meta || {}), ...(ne.meta || {}) };
      if (SY_OBJ(oe.ext) && !ne.ext) me.ext = copyOf(oe.ext);
      mergedEdges.push(me);
    } else {
      const ae = { ...copyOf(ne), from, to };
      if (ae.id != null) edgeIdRemap.set(ae.id, ae.id);
      mergedEdges.push(ae);
    }
  }
  for (const oe of oldEdges) {
    if (matchedOldEdges.has(oe)) continue;
    const drop = prune === true || prune === 'all' || (prune === 'synced' && syIsSynced(oe));
    if (!drop && liveNodeIds.has(oe.from) && liveNodeIds.has(oe.to)) mergedEdges.push(copyOf(oe));
  }

  // Views & 100% Pin Preservation
  const oldViews = SY_ARR(base.views).filter(SY_OBJ);
  const newViews = SY_ARR(ext.views).filter(SY_OBJ);
  const newViewById = new Map(), newViewByDiag = new Map();
  for (const nv of newViews) {
    if (nv.id != null) newViewById.set(nv.id, nv);
    if (nv.diagram != null && !newViewByDiag.has(nv.diagram)) newViewByDiag.set(nv.diagram, nv);
  }

  let preservedPins = 0;
  const usedNewViews = new Set();
  const mergedViews = oldViews.map(ov => {
    const nv = (ov.id != null && newViewById.get(ov.id)) || (ov.diagram != null && newViewByDiag.get(ov.diagram)) || null;
    if (!nv) {
      // Unmatched existing view: keep all its pins & filter nodeIds to live nodes
      const keptIds = SY_ARR(ov.nodeIds).filter(id => liveNodeIds.has(id));
      if (SY_OBJ(ov.layout)) preservedPins += Object.keys(ov.layout).length;
      return { ...copyOf(ov), nodeIds: keptIds };
    }
    usedNewViews.add(nv);
    const outV = copyOf(ov);
    // Preserve layout pins (100% of pins for existing/kept nodes)
    if (SY_OBJ(ov.layout)) {
      const nextLayout = {};
      for (const [k, pin] of Object.entries(ov.layout)) {
        if (liveNodeIds.has(k) || opts.keepOrphanPins) {
          nextLayout[k] = copyOf(pin);
          preservedPins++;
        }
      }
      outV.layout = nextLayout;
    }
    // Preserve nodeOverrides
    if (SY_OBJ(ov.nodeOverrides)) {
      const nextOv = {};
      for (const [k, val] of Object.entries(ov.nodeOverrides)) {
        if (liveNodeIds.has(k)) nextOv[k] = copyOf(val);
      }
      if (Object.keys(nextOv).length) outV.nodeOverrides = nextOv;
      else delete outV.nodeOverrides;
    }
    // Merge nodeIds: keep existing order for retained nodes, append newly added extracted nodes
    const oldSet = new Set(SY_ARR(ov.nodeIds).filter(id => liveNodeIds.has(id)));
    const remappedNewIds = SY_ARR(nv.nodeIds).map(id => idRemap.get(id) ?? id).filter(id => liveNodeIds.has(id));
    const remappedSet = new Set(remappedNewIds);
    const keptExisting = SY_ARR(ov.nodeIds).filter(id => {
      if (!liveNodeIds.has(id)) return false;
      const node = mergedNodes.find(n => n.id === id);
      if (remappedSet.has(id)) return true;
      return !(node && syIsSynced(node) && (prune === true || prune === 'all' || prune === 'synced'));
    });
    const combined = [...keptExisting];
    for (const id of remappedNewIds) if (!oldSet.has(id)) combined.push(id);
    outV.nodeIds = [...new Set(combined)];

    // Merge containers if extracted view supplies them, preserving old container titles/tones/badges
    if (Array.isArray(nv.containers) || Array.isArray(ov.containers)) {
      const oldCMap = new Map(SY_ARR(ov.containers).filter(SY_OBJ).map(c => [c.id, c]));
      const mergedCs = [], seenC = new Set();
      for (const nc of SY_ARR(nv.containers).filter(SY_OBJ)) {
        const oc = oldCMap.get(nc.id);
        const mappedNodeIds = SY_ARR(nc.nodeIds).map(id => idRemap.get(id) ?? id).filter(id => liveNodeIds.has(id));
        if (oc) {
          mergedCs.push({ ...copyOf(oc), ...copyOf(nc), nodeIds: mappedNodeIds, ...(oc.tone ? { tone: oc.tone } : {}), ...(oc.badges ? { badges: copyOf(oc.badges) } : {}), ...(oc.label ? { label: oc.label } : {}) });
        } else {
          mergedCs.push({ ...copyOf(nc), nodeIds: mappedNodeIds });
        }
        seenC.add(nc.id);
      }
      for (const oc of SY_ARR(ov.containers).filter(SY_OBJ)) {
        if (seenC.has(oc.id)) continue;
        const keptC = SY_ARR(oc.nodeIds).filter(id => liveNodeIds.has(id));
        if (keptC.length) mergedCs.push({ ...copyOf(oc), nodeIds: keptC });
      }
      if (mergedCs.length) outV.containers = mergedCs;
    }

    if (Array.isArray(nv.edges)) {
      outV.edges = nv.edges.map(e => (typeof e === 'string' ? (edgeIdRemap.get(e) ?? e) : { ...copyOf(e), from: idRemap.get(e.from) ?? e.from, to: idRemap.get(e.to) ?? e.to }));
    }
    return outV;
  });

  for (const nv of newViews) {
    if (usedNewViews.has(nv)) continue;
    const addV = copyOf(nv);
    if (Array.isArray(addV.nodeIds)) addV.nodeIds = [...new Set(addV.nodeIds.map(id => idRemap.get(id) ?? id).filter(id => liveNodeIds.has(id)))];
    if (Array.isArray(addV.edges)) addV.edges = addV.edges.map(e => (typeof e === 'string' ? (edgeIdRemap.get(e) ?? e) : { ...e, from: idRemap.get(e.from) ?? e.from, to: idRemap.get(e.to) ?? e.to }));
    mergedViews.push(addV);
  }

  const schemaVersion = Math.max(Number(base.schemaVersion) || 2, Number(ext.schemaVersion) || 2);
  const outModel = {
    ...base,
    schemaVersion,
    ...(base.title || ext.title ? { title: base.title || ext.title } : {}),
    ...(base.root || (mergedViews[0] && mergedViews[0].id) ? { root: base.root || mergedViews[0].id } : {}),
    nodes: mergedNodes,
    edges: mergedEdges,
    views: mergedViews,
  };

  return {
    model: outModel,
    stats: { added, updated, removed, preservedPins, matchedBy },
    ...(stable ? { stableFrom } : {}),
  };
}

export { syncModel };
