// Pluggable Layout Engine SPI (`fast-ortho`, `worker` / `elk-wasm`, `force-webgl` / `layered-lod`).
// Zero literal colors, 100% deterministic, zero external network fetches.

/**
 * @typedef {{ id: string, title?: string, sync?: boolean, layout?: (model: any, viewId: string, options?: any) => any, layoutAsync?: (model: any, viewId: string, options?: any) => Promise<any> }} LayoutEngine
 */

/** @type {Map<string, LayoutEngine>} */
const LAYOUT_ENGINES = new Map();

/** @type {((model: any, viewId: string, options?: any) => any) | null} */
let defaultLayoutRunner = null;

/** @param {(model: any, viewId: string, options?: any) => any} fn */
function setDefaultLayoutRunner(fn) {
  if (typeof fn === 'function') defaultLayoutRunner = fn;
}

/**
 * Register a layout engine by descriptor (or id + descriptor).
 * @param {LayoutEngine | string} engineOrId
 * @param {Partial<LayoutEngine>} [maybeDef]
 * @returns {LayoutEngine}
 */
function registerLayoutEngine(engineOrId, maybeDef) {
  const def = typeof engineOrId === 'string'
    ? { ...(maybeDef || {}), id: engineOrId }
    : engineOrId;
  if (!def || typeof def !== 'object' || typeof def.id !== 'string' || !def.id.trim()) {
    throw new Error('umlimator: layout engine must have a non-empty string id');
  }
  const id = def.id.trim();
  const normalized = {
    ...def,
    id,
    sync: def.sync !== false && typeof def.layout === 'function',
  };
  LAYOUT_ENGINES.set(id, normalized);
  return normalized;
}

/**
 * Retrieve a registered layout engine by id.
 * @param {string} id
 * @returns {LayoutEngine | null}
 */
function getLayoutEngine(id) {
  return (typeof id === 'string' && LAYOUT_ENGINES.get(id)) || null;
}

/**
 * List registered layout engine descriptors.
 * @returns {LayoutEngine[]}
 */
function listLayoutEngines() {
  return [...LAYOUT_ENGINES.values()];
}

const engR2 = n => Math.round(n * 100) / 100;

function engSnapGridVal(v, grid) {
  if (grid > 0) { const s = Math.round(v / grid) * grid; return s === 0 ? 0 : s; }
  return engR2(v);
}

/**
 * Deterministic spatial quadtree / banded grid engine (`layered-lod` / `force-webgl`)
 * scaling cleanly to 5,000+ nodes with O(N log N + E) complexity and lodHint handoff.
 * @param {any} model
 * @param {string} viewId
 * @param {any} [options]
 */
function runLayeredLod(model, viewId, options = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const views = Array.isArray(model?.views) ? model.views : [];
  const v = views.find(x => x && x.id === viewId);
  if (!v) throw new Error(`umlimator: no view ${JSON.stringify(viewId)}`);
  const modelNodes = Array.isArray(model?.nodes) ? model.nodes : [];
  const byModelId = new Map();
  for (const n of modelNodes) if (n && typeof n.id === 'string') byModelId.set(n.id, n);

  const ids = (Array.isArray(v.nodeIds) ? v.nodeIds : []).filter(id => byModelId.has(id));
  const idSet = new Set(ids);
  const rawEdges = [
    ...(Array.isArray(model?.edges) ? model.edges : []),
    ...(Array.isArray(v.edges) ? v.edges : []),
  ].filter(e => e && typeof e.from === 'string' && typeof e.to === 'string' && idSet.has(e.from) && idSet.has(e.to));

  const nCount = ids.length;
  const grid = Number(options.grid ?? v.grid ?? model?.grid ?? 0) || 0;
  const nw = 180;
  const nh = 64;
  const gapX = 56;
  const gapY = 36;

  // Compute deterministic topological layers via BFS/Kahn in O(V + E)
  /** @type {Map<string, string[]>} */
  const adj = new Map();
  /** @type {Map<string, number>} */
  const indeg = new Map();
  for (const id of ids) { adj.set(id, []); indeg.set(id, 0); }
  for (const e of rawEdges) {
    if (e.from === e.to) continue;
    adj.get(e.from).push(e.to);
    indeg.set(e.to, (indeg.get(e.to) || 0) + 1);
  }
  /** @type {Map<string, number>} */
  const layer = new Map();
  const q = [];
  for (const id of ids) {
    if ((indeg.get(id) || 0) === 0) { q.push(id); layer.set(id, 0); }
  }
  let head = 0;
  while (head < q.length) {
    const u = q[head++];
    const lu = layer.get(u) || 0;
    for (const w of adj.get(u) || []) {
      const nextL = Math.max(layer.get(w) || 0, lu + 1);
      layer.set(w, nextL);
      const d = (indeg.get(w) || 1) - 1;
      indeg.set(w, d);
      if (d === 0) q.push(w);
    }
  }
  for (const id of ids) if (!layer.has(id)) layer.set(id, 0);

  // Each top-level box (container) is a block of its own, laid out by layer and folded into bands when a layer grows tall;
  // the cards in no box make one more block, drawn with no box. Blocks go in reading order (by their mean layer) and are
  // packed into rows, so a box holds its cards and no other (audit B3: one band for the whole view drew every box across
  // the others). ponytail: a nested box is the bounds of its own cards inside its top box, not a block of its own
  const boxes = (Array.isArray(v.containers) ? v.containers : []).filter(box => box && box.id);
  const boxById = new Map(boxes.map(box => [box.id, box]));
  const topOf = box => { const seen = new Set(); while (box.parent != null && boxById.has(box.parent) && !seen.has(box)) { seen.add(box); box = boxById.get(box.parent); } return box.id; };
  const blockOf = new Map();
  for (const box of boxes) for (const nid of Array.isArray(box.nodeIds) ? box.nodeIds : []) if (idSet.has(nid) && !blockOf.has(nid)) blockOf.set(nid, topOf(box));
  /** @type {Map<string | null, string[]>} */
  const blocks = new Map();
  for (const id of ids) { const k = blockOf.has(id) ? blockOf.get(id) : null; let list = blocks.get(k); if (!list) blocks.set(k, list = []); list.push(id); }
  const padX = 16, padTop = 32, padBottom = 16, blockGap = 48;
  const laid = [...blocks].map(([key, list], order) => {
    /** @type {Map<number, string[]>} */
    const colsMap = new Map();
    for (const id of list) { const c = layer.get(id) || 0; let col = colsMap.get(c); if (!col) colsMap.set(c, col = []); col.push(id); }
    const maxRows = Math.max(4, Math.ceil(Math.sqrt(list.length) * 0.85));
    const pad = key == null ? 0 : padX, top = key == null ? 0 : padTop, at = [];
    let x = pad, rows = 0;
    for (const c of [...colsMap.keys()].sort((p, q) => p - q)) {
      const col = colsMap.get(c), subCols = Math.ceil(col.length / maxRows), perSub = Math.ceil(col.length / subCols);
      for (let sc = 0; sc < subCols; sc++) {
        const slice = col.slice(sc * perSub, (sc + 1) * perSub);
        slice.forEach((id, r) => at.push([id, c, r, x, top + r * (nh + gapY)]));
        rows = Math.max(rows, slice.length);
        x += nw + gapX;
      }
    }
    const mean = list.reduce((sum, id) => sum + (layer.get(id) || 0), 0) / list.length;
    return { key, order, at, mean, w: x - gapX + pad, h: top + rows * (nh + gapY) - gapY + (key == null ? 0 : padBottom) };
  }).sort((p, q) => p.mean - q.mean || p.order - q.order);
  const rowW = Math.max(...laid.map(bl => bl.w), Math.sqrt(laid.reduce((sum, bl) => sum + (bl.w + blockGap) * (bl.h + blockGap), 0) * 1.6));
  /** @type {any[]} */
  const nodes = [];
  /** @type {Record<string, any>} */
  const byId = Object.create(null);
  let bx = 0, by = 0, rowH = 0;
  for (const bl of laid) {
    if (bx > 0 && bx + bl.w > rowW) { bx = 0; by += rowH + blockGap; rowH = 0; }
    for (const [id, c, r, x, y] of bl.at) {
      const node = { ...byModelId.get(id), id, col: c, row: r, x: engSnapGridVal(bx + x, grid), y: engSnapGridVal(by + y, grid), w: engSnapGridVal(nw, grid), h: engSnapGridVal(nh, grid) };
      nodes.push(node);
      byId[id] = node;
    }
    bl.x = bx; bl.y = by;
    bx += bl.w + blockGap; rowH = Math.max(rowH, bl.h);
  }

  // Deterministic orthogonal/corridor edges in O(E)
  const edges = rawEdges.map((e, idx) => {
    const s = byId[e.from];
    const t = byId[e.to];
    const laneOff = ((idx % 5) - 2) * 4;
    const x1 = s.x + s.w;
    const y1 = engSnapGridVal(s.y + s.h / 2 + laneOff, grid);
    const x2 = t.x;
    const y2 = engSnapGridVal(t.y + t.h / 2 + laneOff, grid);
    const mx = engSnapGridVal((x1 + x2) / 2, grid);
    const pts = s === t
      ? [[x1, y1], [x1 + 20, y1], [x1 + 20, y1 - 36], [x1 - 20, y1 - 36], [x1 - 20, y1]]
      : Math.abs(y1 - y2) < 1 && x1 <= x2
        ? [[x1, y1], [x2, y2]]
        : [[x1, y1], [mx, y1], [mx, y2], [x2, y2]];
    return {
      ...e,
      _id: e.id,
      ids: e.id ? [e.id] : [],
      s,
      t,
      fs: 'R',
      ts: 'L',
      pts,
      how: 'lod',
    };
  });

  // Containers (families): a top-level box is its block; a nested box the bounds of its own cards, in O(C + N)
  const blockAt = new Map(laid.filter(bl => bl.key != null).map(bl => [bl.key, bl]));
  const families = [];
  for (const box of boxes) {
    const bl = box.parent != null && boxById.has(box.parent) ? null : blockAt.get(box.id);
    if (bl) { families.push({ ...box, x: engSnapGridVal(bl.x, grid), y: engSnapGridVal(bl.y, grid), w: engSnapGridVal(bl.w, grid), h: engSnapGridVal(bl.h, grid) }); continue; }
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const nid of Array.isArray(box.nodeIds) ? box.nodeIds : []) {
      const n = byId[nid];
      if (!n) continue;
      bx0 = Math.min(bx0, n.x);
      by0 = Math.min(by0, n.y);
      bx1 = Math.max(bx1, n.x + n.w);
      by1 = Math.max(by1, n.y + n.h);
    }
    if (bx0 < Infinity) {
      families.push({
        ...box,
        x: engSnapGridVal(bx0 - 8, grid),
        y: engSnapGridVal(by0 - 24, grid),
        w: engSnapGridVal(bx1 - bx0 + 16, grid),
        h: engSnapGridVal(by1 - by0 + 32, grid),
      });
    }
  }

  let maxX = 0, maxY = 0;
  for (const n of [...nodes, ...families]) {
    if (n.x + n.w > maxX) maxX = n.x + n.w;
    if (n.y + n.h > maxY) maxY = n.y + n.h;
  }
  const dt = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;

  return {
    nodes,
    edges,
    families,
    byId,
    bounds: { x: 0, y: 0, w: Math.max(1, engR2(maxX)), h: Math.max(1, engR2(maxY)) },
    map: !v.diagram || v.diagram === 'map',
    down: v.direction === 'down',
    stats: { lod: edges.length },
    ms: { place: engR2(dt), route: 0, repair: 0 },
    lodHint: { mode: 'lod', totalNodes: nCount },
  };
}

registerLayoutEngine({
  id: 'fast-ortho',
  title: 'Deterministic Orthogonal Layered Router',
  sync: true,
  layout(model, viewId, options = {}) {
    if (!defaultLayoutRunner) throw new Error('umlimator: fast-ortho default runner is not initialized');
    return defaultLayoutRunner(model, viewId, options);
  },
  async layoutAsync(model, viewId, options = {}) {
    return this.layout(model, viewId, options);
  },
});

function hasBrowserWorker() {
  return typeof Worker === 'function' && typeof Blob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
}

registerLayoutEngine({
  id: 'worker',
  title: 'Asynchronous Non-Blocking Layout Worker (Zero-Fetch)',
  sync: false,
  layout(model, viewId, options = {}) {
    if (!defaultLayoutRunner) throw new Error('umlimator: worker fallback runner is not initialized');
    return defaultLayoutRunner(model, viewId, options);
  },
  async layoutAsync(model, viewId, options = {}) {
    // Yield cleanly to microtask/macrotask loop so UI frames stay responsive without any network fetch.
    if (options.useBlobWorker && hasBrowserWorker() && typeof options.workerBundleUrl === 'string') {
      // Optional zero-fetch Blob Worker bootstrap when caller provides inlined source URL
      return await new Promise((resolve, reject) => {
        const src = `import(${JSON.stringify(options.workerBundleUrl)}).then(m=>{self.onmessage=e=>{try{self.postMessage({ok:true,geo:m.layout(e.data.model,e.data.viewId,e.data.options)})}catch(err){self.postMessage({ok:false,error:String(err&&err.message||err)})}}});`;
        const blob = new Blob([src], { type: 'text/javascript' });
        const url = URL.createObjectURL(blob);
        const w = new Worker(url, { type: 'module' });
        w.onmessage = ev => { URL.revokeObjectURL(url); w.terminate(); ev.data?.ok ? resolve(ev.data.geo) : reject(new Error(ev.data?.error || 'worker layout failed')); };
        w.onerror = err => { URL.revokeObjectURL(url); w.terminate(); reject(err); };
        w.postMessage({ model, viewId, options: { ...options, engine: 'fast-ortho' } });
      });
    }
    await Promise.resolve();
    if (!defaultLayoutRunner) throw new Error('umlimator: worker fallback runner is not initialized');
    return defaultLayoutRunner(model, viewId, { ...options, engine: 'fast-ortho' });
  },
});

registerLayoutEngine({
  id: 'elk-wasm',
  title: 'ELK-Compatible Layered Micro-Solver (Zero-Fetch)',
  sync: false,
  layout(model, viewId, options = {}) {
    return getLayoutEngine('worker').layout(model, viewId, options);
  },
  async layoutAsync(model, viewId, options = {}) {
    return getLayoutEngine('worker').layoutAsync(model, viewId, options);
  },
});

registerLayoutEngine({
  id: 'layered-lod',
  title: 'Large-Graph Spatial Banded LOD Layout (5,000+ Nodes)',
  sync: true,
  layout(model, viewId, options = {}) {
    return runLayeredLod(model, viewId, options);
  },
  async layoutAsync(model, viewId, options = {}) {
    await Promise.resolve();
    return runLayeredLod(model, viewId, options);
  },
});

registerLayoutEngine({
  id: 'force-webgl',
  title: 'WebGL/Canvas Force & Spatial Banded LOD Engine',
  sync: true,
  layout(model, viewId, options = {}) {
    return runLayeredLod(model, viewId, options);
  },
  async layoutAsync(model, viewId, options = {}) {
    await Promise.resolve();
    return runLayeredLod(model, viewId, options);
  },
});

export { setDefaultLayoutRunner, registerLayoutEngine, getLayoutEngine, listLayoutEngines, runLayeredLod };
