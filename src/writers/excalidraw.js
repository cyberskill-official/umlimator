// a finite number for a coordinate or size: anything else (a string, Infinity, NaN, an object) becomes the default, as
// DWW_NUM in the Draw.io writer
const EXW_NUM = (v, d = 0) => (v != null && typeof v !== 'object' && typeof v !== 'boolean' && v !== '' && Number.isFinite(+v) ? +v : d);
const exwBox = (x, y, w, h, dw = 180, dh = 72) => ({ x: EXW_NUM(x), y: EXW_NUM(y), w: EXW_NUM(w, dw), h: EXW_NUM(h, dh) });

function exwGeom(id, n, view, idx) {
  const vPin = view && view.ext && view.ext.excalidraw && view.ext.excalidraw.pins && view.ext.excalidraw.pins[id];
  if (vPin && typeof vPin.x === 'number' && typeof vPin.y === 'number') {
    return exwBox(vPin.x, vPin.y, vPin.w || (n && n.w) || 180, vPin.h || (n && n.h) || 72);
  }
  const nPin = n && n.ext && n.ext.excalidraw;
  if (nPin && typeof nPin.x === 'number' && typeof nPin.y === 'number') {
    return exwBox(nPin.x, nPin.y, nPin.w || n.w || 180, nPin.h || n.h || 72);
  }
  const lay = view && view.layout && view.layout[id];
  if (lay && typeof lay === 'object' && !Array.isArray(lay) && typeof lay.x === 'number') {
    return exwBox(lay.x, lay.y || 0, lay.w || (n && n.w) || 180, lay.h || (n && n.h) || 72);
  }
  if (Array.isArray(lay) && typeof lay[0] === 'number' && typeof lay[1] === 'number') {
    return exwBox(lay[0] * 240 + 40, lay[1] * 140 + 40, (n && n.w) || 180, (n && n.h) || 72);
  }
  const col = idx % 4, row = Math.floor(idx / 4);
  return exwBox(col * 240 + 40, row * 140 + 40, (n && n.w) || 180, (n && n.h) || 72);
}

const EXW_STR = (s, fb = '') => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : fb);

function exwShapeType(n) {
  const ex = n && n.ext && n.ext.excalidraw && n.ext.excalidraw.type;
  if (ex === 'diamond' || ex === 'ellipse' || ex === 'rectangle') return ex;
  const sh = EXW_STR(n && (n.shape || (n.props && n.props.shape))).toLowerCase();
  const type = EXW_STR(n && n.type).toLowerCase();
  if (sh === 'hexagon' || type.includes('decision') || type.includes('gateway')) return 'diamond';
  if (type.includes('terminator') || type.includes('state') || type.includes('usecase')) return 'ellipse';
  return 'rectangle';
}

function exwBaseEl(id, type, x, y, width, height, seed) {
  return {
    id,
    type,
    x,
    y,
    width,
    height,
    angle: 0,
    strokeColor: 'black',
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: type === 'rectangle' ? { type: 3 } : null,
    seed,
    version: 1,
    versionNonce: seed + 1,
    isDeleted: false,
    boundElements: [],
    updated: 1,
    link: null,
    locked: false,
  };
}

function writeExcalidraw(model, viewId) {
  const m = model && typeof model === 'object' ? model : {};
  const arr = x => (Array.isArray(x) ? x : []);
  const views = arr(m.views).filter(v => v && typeof v === 'object');
  const view = viewId != null ? views.find(v => v.id === viewId) : views[0];

  const nodeById = new Map();
  for (const n of arr(m.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  // each id once (a view that lists one twice draws it once), and only those the model or view holds (audit R4)
  const shownIds = [...new Set(view && Array.isArray(view.nodeIds) ? view.nodeIds : [...nodeById.keys()])].filter(id => nodeById.has(id));
  const shownSet = new Set(shownIds);
  const boxes = [], boxSet = new Set();
  if (view) for (const c of arr(view.containers)) if (c && typeof c === 'object' && c.id != null && !boxSet.has(c.id)) { boxSet.add(c.id); boxes.push(c); }
  const frameOf = new Map();
  for (const b of boxes) for (const nid of arr(b.nodeIds)) frameOf.set(nid, b.id);
  const edgeById = new Map();
  for (const e of arr(m.edges)) if (e && e.id != null) edgeById.set(e.id, e);
  const listed = view && Array.isArray(view.edges) ? view.edges.map(e => (typeof e === 'string' ? edgeById.get(e) : e)) : arr(m.edges);
  const rawEdges = [...new Set(listed.filter(e => e && typeof e === 'object'))] // each edge once, both ends drawn (audit R4)
    .filter(e => (shownSet.has(e.from) || boxSet.has(e.from)) && (shownSet.has(e.to) || boxSet.has(e.to)));

  /* every element's id unique in the file (audit R4): a frame, a node or an edge keeps its own id when no element before
     holds it, else takes the next free "-2", "-3"...; then each derived one (a node's "__text", an edge's "edge-" and its
     place when it has no id, a label's "__label") the same way. A made id is never one the model names. Every frameId,
     containerId, boundElements entry and binding names the element's id as written */
  const used = new Set(), named = new Set();
  for (const id of nodeById.keys()) named.add(EXW_STR(id));
  for (const b of boxes) named.add(EXW_STR(b.id));
  for (const e of listed) if (e && typeof e === 'object') { named.add(EXW_STR(e.id)); named.add(EXW_STR(e.from)); named.add(EXW_STR(e.to)); }
  for (const e of arr(m.edges)) if (e && typeof e === 'object') named.add(EXW_STR(e.id));
  named.delete('');
  // derived: a made id (__text, edge-, __label), which also never takes one the model names, drawn or not (audit R5)
  const claim = (raw, fb, derived = false) => {
    const s = EXW_STR(raw) || fb;
    if (!used.has(s) && !(derived && named.has(s))) { used.add(s); return s; }
    let k = 2;
    while (used.has(`${s}-${k}`) || named.has(`${s}-${k}`)) k++;
    used.add(`${s}-${k}`);
    return `${s}-${k}`;
  };
  const boxCid = new Map(), nodeCid = new Map(), edgeCid = new Map();
  for (const b of boxes) boxCid.set(b.id, claim(b.id, 'frame'));
  for (const id of shownIds) nodeCid.set(nodeById.get(id), claim(id, 'node'));
  for (const e of rawEdges) if (EXW_STR(e.id)) edgeCid.set(e, claim(e.id, 'edge'));
  const textCid = new Map();
  for (const id of shownIds) { const n = nodeById.get(id); textCid.set(n, claim(`${nodeCid.get(n)}__text`, 'text', true)); }
  rawEdges.forEach((e, ei) => { if (!edgeCid.has(e)) edgeCid.set(e, claim(`edge-${ei + 1}`, 'edge', true)); });

  const elements = [], elById = new Map(), posMap = new Map();
  let seed = 100;

  shownIds.forEach((id, idx) => posMap.set(id, exwGeom(id, nodeById.get(id), view, idx)));
  const boxPos = new Map();

  boxes.forEach((b, bi) => {
    const explicit = view && view.ext && view.ext.excalidraw && view.ext.excalidraw.pins && view.ext.excalidraw.pins[b.id];
    let g;
    if (explicit && typeof explicit.x === 'number') {
      g = exwBox(explicit.x, explicit.y, explicit.w || 280, explicit.h || 180, 280, 180);
    } else {
      const kids = arr(b.nodeIds).map(id => posMap.get(id)).filter(Boolean);
      if (kids.length) {
        const minX = Math.min(...kids.map(k => k.x)) - 24;
        const minY = Math.min(...kids.map(k => k.y)) - 40;
        const maxX = Math.max(...kids.map(k => k.x + k.w)) + 24;
        const maxY = Math.max(...kids.map(k => k.y + k.h)) + 24;
        g = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
      } else {
        g = { x: 40 + bi * 300, y: 40, w: 260, h: 160 };
      }
    }
    const frameEl = { ...exwBaseEl(boxCid.get(b.id), 'frame', g.x, g.y, g.w, g.h, seed += 7), name: b.label || b.id };
    elements.push(frameEl);
    elById.set(b.id, frameEl);
    boxPos.set(b.id, g);
  });

  shownIds.forEach(id => {
    const n = nodeById.get(id);
    const g = posMap.get(id), st = exwShapeType(n);
    const el = exwBaseEl(nodeCid.get(n), st, g.x, g.y, g.w, g.h, seed += 11);
    if (n.kind === 'external' || (n.props && n.props.external)) el.strokeStyle = 'dashed';
    if (frameOf.has(id)) el.frameId = boxCid.get(frameOf.get(id));
    el.customData = { umlimator: { ...(n.kind ? { kind: n.kind } : {}), ...(n.shape ? { shape: n.shape } : {}), label: n.label ?? id } };
    const labelStr = EXW_STR(n.label, EXW_STR(id));
    const tid = textCid.get(n);
    el.boundElements.push({ id: tid, type: 'text' });
    const txtEl = {
      ...exwBaseEl(tid, 'text', g.x + 8, g.y + Math.max(8, g.h / 2 - 10), Math.max(20, g.w - 16), 22, seed += 5),
      text: labelStr,
      fontSize: 16,
      fontFamily: 1,
      textAlign: 'center',
      verticalAlign: 'middle',
      containerId: el.id,
      originalText: labelStr,
      lineHeight: 1.25,
    };
    if (el.frameId) txtEl.frameId = el.frameId;
    elements.push(el, txtEl);
    elById.set(id, el);
  });
  for (const [id, g] of boxPos) if (!posMap.has(id)) posMap.set(id, g); // a node and a box of one id: the node's place, as its element

  rawEdges.forEach(e => {
    const s = posMap.get(e.from), t = posMap.get(e.to), sEl = elById.get(e.from), tEl = elById.get(e.to);
    if (!s || !t || !sEl || !tEl) return;
    const eid = edgeCid.get(e);
    const sx = s.x + s.w / 2, sy = s.y + s.h / 2, tx = t.x + t.w / 2, ty = t.y + t.h / 2;
    // the arrow's own points and origin, each coordinate a finite number (a point that is no pair is left out)
    const given = e.ext && e.ext.excalidraw && Array.isArray(e.ext.excalidraw.points)
      ? e.ext.excalidraw.points.filter(Array.isArray).map(p => [EXW_NUM(p[0]), EXW_NUM(p[1])]) : [];
    const pts = given.length ? given : [[0, 0], [tx - sx, ty - sy]];
    const ox = e.ext && e.ext.excalidraw && typeof e.ext.excalidraw.x === 'number' ? EXW_NUM(e.ext.excalidraw.x, sx) : sx;
    const oy = e.ext && e.ext.excalidraw && typeof e.ext.excalidraw.y === 'number' ? EXW_NUM(e.ext.excalidraw.y, sy) : sy;
    const ar = {
      ...exwBaseEl(eid, 'arrow', ox, oy, Math.abs(tx - sx), Math.abs(ty - sy), seed += 13),
      points: pts,
      startBinding: { elementId: sEl.id, focus: 0, gap: 4 },
      endBinding: { elementId: tEl.id, focus: 0, gap: 4 },
      startArrowhead: null,
      endArrowhead: 'arrow',
      ...(e.kind === 'state' || e.style === 'removed' || e.style === 'security' ? { strokeStyle: 'dashed' } : {}),
    };
    sEl.boundElements.push({ id: eid, type: 'arrow' });
    if (tEl !== sEl) tEl.boundElements.push({ id: eid, type: 'arrow' });
    elements.push(ar);
    const labelTxt = EXW_STR(e.label);
    if (labelTxt) {
      const tid = claim(`${eid}__label`, 'label', true);
      ar.boundElements.push({ id: tid, type: 'text' });
      elements.push({
        ...exwBaseEl(tid, 'text', ox + (tx - sx) / 2 - 40, oy + (ty - sy) / 2 - 10, 80, 20, seed += 3),
        text: labelTxt,
        fontSize: 14,
        fontFamily: 1,
        textAlign: 'center',
        verticalAlign: 'middle',
        containerId: eid,
        originalText: labelTxt,
        lineHeight: 1.25,
      });
    }
  });

  const doc = {
    type: 'excalidraw',
    version: 2,
    source: 'umlimator',
    elements,
    appState: {
      viewBackgroundColor: 'white',
      ...(view && view.id ? { viewId: view.id } : {}),
      ...(view && view.title ? { title: view.title } : m.title ? { title: m.title } : {}),
    },
    files: {},
  };
  return JSON.stringify(doc, null, 2) + '\n';
}

export { writeExcalidraw };
