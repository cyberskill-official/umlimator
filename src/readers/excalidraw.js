const EXR_LIMIT = 4 << 20;

// a text from JSON: a string as is, a number or boolean written out, anything else (an object, even one whose toString is
// not a function) empty
const exrStr = v => (typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '');

function exrNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function readExcalidraw(json) {
  const report = [];
  const empty = () => ({ model: { schemaVersion: 2, root: 'excalidraw-1', nodes: [], edges: [], views: [{ id: 'excalidraw-1', nodeIds: [] }] }, report });
  let doc = json;
  if (typeof json === 'string') {
    if (json.length > EXR_LIMIT) {
      report.push({ line: '', status: 'skipped', message: `over ${EXR_LIMIT} characters: nothing read` });
      return empty();
    }
    try { doc = JSON.parse(json); } catch (e) {
      report.push({ line: '', status: 'skipped', message: `invalid Excalidraw JSON (${e && e.message || e})` });
      return empty();
    }
  }
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.elements)) {
    report.push({ line: '', status: 'skipped', message: 'not an Excalidraw v2 document (missing elements array)' });
    return empty();
  }

  try {
    return exrRead(doc, report);
  } catch (e) {
    report.push({ line: '', status: 'skipped', message: `failed to read Excalidraw JSON (${exrStr(e && e.message) || 'unreadable value'})` });
    return empty();
  }
}

function exrRead(doc, report) {
  const elements = doc.elements.filter(e => e && typeof e === 'object' && !e.isDeleted);
  const usedIds = new Set(), idMap = new Map();
  const cleanId = raw => exrStr(raw || '').replace(/->+/g, '-') || 'el';
  const nextSuffix = new Map(); // per base id, the lowest suffix not yet tried: ids are never freed, so the search resumes there
  const uniq = base => {
    const b = cleanId(base);
    if (!usedIds.has(b)) { usedIds.add(b); return b; }
    let k = nextSuffix.get(b) || 2;
    while (usedIds.has(`${b}-${k}`)) k++;
    nextSuffix.set(b, k + 1);
    const id = `${b}-${k}`;
    usedIds.add(id);
    return id;
  };

  // Bound texts by containerId
  const boundText = new Map();
  for (const el of elements) {
    if (el.type === 'text' && el.containerId) {
      const prev = boundText.get(el.containerId);
      const t = exrStr(el.text);
      boundText.set(el.containerId, prev ? `${prev}\n${t}` : t);
    }
  }

  const shapes = [], frames = [], arrows = [], looseTexts = [];
  for (const el of elements) {
    if (el.type === 'frame') frames.push(el);
    else if (el.type === 'arrow' || el.type === 'line') arrows.push(el);
    else if (el.type === 'text') { if (!el.containerId) looseTexts.push(el); }
    else if (['rectangle', 'diamond', 'ellipse', 'image'].includes(el.type)) shapes.push(el);
  }

  for (const el of [...frames, ...shapes, ...looseTexts]) {
    if (el.id != null) idMap.set(el.id, uniq(el.id));
  }

  const occupied = new Map();
  // the first free row at or below the asked one in its column: per column, each taken row points past itself (with path
  // compression), the same slots a row-by-row probe finds without its quadratic cost
  const allocSlot = (x, y) => {
    const col = Math.max(0, Math.round(x / 220));
    let row = Math.max(0, Math.round(y / 120));
    let next = occupied.get(col);
    if (!next) occupied.set(col, (next = new Map()));
    const seen = [];
    while (next.has(row)) { seen.push(row); row = next.get(row); }
    for (const r of seen) next.set(r, row + 1);
    next.set(row, row + 1);
    return [col, row];
  };

  const nodes = [], nodeIds = [], layout = Object.create(null), pins = Object.create(null), containers = [];
  const frameMap = new Map();

  for (const f of frames) {
    const id = idMap.get(f.id) || uniq('frame');
    const c = { id, label: exrStr(f.name || '') || exrStr(f.id || '') || id, nodeIds: [] };
    containers.push(c);
    frameMap.set(f.id, c);
    pins[id] = { x: exrNum(f.x, 0), y: exrNum(f.y, 0), w: exrNum(f.width, 280), h: exrNum(f.height, 180) };
  }

  for (const el of shapes) {
    const id = idMap.get(el.id) || uniq('shape');
    const x = exrNum(el.x, 0), y = exrNum(el.y, 0), w = exrNum(el.width, 180), h = exrNum(el.height, 72);
    const label = (boundText.get(el.id) || exrStr(el.customData?.umlimator?.label) || id).trim() || id;
    const uMeta = el.customData && typeof el.customData.umlimator === 'object' ? el.customData.umlimator : null;
    const kind = (uMeta && uMeta.kind) || (el.type === 'diamond' ? 'backend' : el.type === 'ellipse' ? 'frontend' : el.strokeStyle === 'dashed' ? 'external' : 'backend');
    const shape = (uMeta && uMeta.shape) || (el.type === 'diamond' ? 'hexagon' : undefined);
    const node = {
      id,
      label,
      kind,
      ...(shape ? { shape } : {}),
      w: Math.max(80, Math.round(w)),
      h: Math.max(40, Math.round(h)),
      ext: { excalidraw: { x, y, w, h, type: el.type, ...(el.roundness ? { roundness: el.roundness } : {}) } },
    };
    nodes.push(node);
    nodeIds.push(id);
    pins[id] = { x, y, w, h };
    layout[id] = allocSlot(x, y);
    if (el.frameId && frameMap.has(el.frameId)) frameMap.get(el.frameId).nodeIds.push(id);
  }

  for (const el of looseTexts) {
    const id = idMap.get(el.id) || uniq('text');
    const x = exrNum(el.x, 0), y = exrNum(el.y, 0), w = exrNum(el.width, 160), h = exrNum(el.height, 44);
    const label = exrStr(el.text || '').trim() || id;
    nodes.push({ id, label, kind: 'file', shape: 'document', w: Math.max(80, Math.round(w)), h: Math.max(40, Math.round(h)), ext: { excalidraw: { x, y, w, h, type: 'text' } } });
    nodeIds.push(id);
    pins[id] = { x, y, w, h };
    layout[id] = allocSlot(x, y);
    if (el.frameId && frameMap.has(el.frameId)) frameMap.get(el.frameId).nodeIds.push(id);
  }

  const edges = [];
  for (const ar of arrows) {
    const fromRaw = ar.startBinding && ar.startBinding.elementId;
    const toRaw = ar.endBinding && ar.endBinding.elementId;
    const from = idMap.get(fromRaw), to = idMap.get(toRaw);
    if (!from || !to) {
      report.push({ line: exrStr(ar.id), status: 'skipped', message: `arrow ${exrStr(ar.id)} has unbound endpoint` });
      continue;
    }
    const eid = uniq(ar.id || `${from}-${to}`);
    const label = (boundText.get(ar.id) || '').trim();
    const pts = Array.isArray(ar.points) ? ar.points.filter(Array.isArray).map(p => [exrNum(p[0], 0), exrNum(p[1], 0)]) : [];
    edges.push({
      id: eid,
      from,
      to,
      ...(label ? { label } : {}),
      ...(ar.strokeStyle === 'dashed' || ar.strokeStyle === 'dotted' ? { kind: 'state' } : {}),
      ...(pts.length ? { ext: { excalidraw: { x: exrNum(ar.x, 0), y: exrNum(ar.y, 0), points: pts } } } : {}),
    });
  }

  const keptContainers = containers.filter(c => c.nodeIds.length > 0);
  const title = doc.appState && typeof doc.appState.title === 'string' ? doc.appState.title : undefined;
  const viewId = doc.appState && typeof doc.appState.viewId === 'string' ? cleanId(doc.appState.viewId) : 'excalidraw-1';
  const view = {
    id: viewId,
    ...(title ? { title } : {}),
    nodeIds,
    ...(keptContainers.length ? { containers: keptContainers } : {}),
    ...(Object.keys(layout).length ? { layout } : {}),
    ext: { excalidraw: { pins } },
  };

  return {
    model: {
      schemaVersion: 2,
      ...(title ? { title } : {}),
      root: viewId,
      nodes,
      edges,
      views: [view],
    },
    report,
  };
}

export { readExcalidraw };
