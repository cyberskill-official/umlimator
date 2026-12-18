const DWW_STR = s => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : '');
// characters XML 1.0 cannot hold (as XML_BADS in src/core/text.js) become U+FFFD
const DWW_BADS = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu;
// (a tab written &#9;: written as is, attribute-value normalization would read it as a space)
const DWW_ESC = s => DWW_STR(s).replace(DWW_BADS, '\uFFFD').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\t/g, '&#9;');
// a number for a geometry attribute: anything else (a string that would end the attribute) becomes the default
const DWW_NUM = (v, d = 0) => (v != null && typeof v !== 'object' && typeof v !== 'boolean' && v !== '' && Number.isFinite(+v) ? +v : d);
// a cell's value: an html=1 style reads it as HTML (a line break a <br>, its markup escaped first), any other as plain text
// (a line break kept, written &#10; so the attribute holds it)
const DWW_HTML = style => /(?:^|;)\s*html\s*=\s*1\s*(?:;|$)/.test(DWW_STR(style));
const DWW_VAL = (s, style) => (DWW_HTML(style)
  ? DWW_ESC(DWW_ESC(s).replace(/\r\n?|[\n\u2028\u2029]/g, '<br>'))
  : DWW_ESC(s).replace(/\r\n?|[\n\u2028\u2029]/g, '&#10;'));

function dwwBoxStyle(n) {
  if (n && n.ext && n.ext.drawio && typeof n.ext.drawio.style === 'string') return n.ext.drawio.style;
  const sh = DWW_STR(n && (n.shape || (n.props && n.props.shape))).toLowerCase();
  const kind = DWW_STR(n && n.kind).toLowerCase();
  const type = DWW_STR(n && n.type).toLowerCase();
  if (sh === 'cylinder' || kind === 'database') return 'shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;size=14;';
  if (sh === 'person' || kind === 'person' || type.includes('person') || type.includes('actor')) return 'shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;';
  if (sh === 'hexagon' || type.includes('decision') || type.includes('gateway')) return 'rhombus;whiteSpace=wrap;html=1;';
  if (sh === 'document' || kind === 'file') return 'shape=document;whiteSpace=wrap;html=1;boundedLbl=1;';
  if (type.includes('terminator') || type.includes('state') || type.includes('usecase')) return 'rounded=1;arcSize=50;whiteSpace=wrap;html=1;';
  if (kind === 'external' || (n && n.props && n.props.external)) return 'rounded=1;whiteSpace=wrap;html=1;dashed=1;';
  return 'rounded=1;whiteSpace=wrap;html=1;';
}

function dwwGeom(id, n, view, idx) {
  const box = (x, y, w, h) => ({ x: DWW_NUM(x), y: DWW_NUM(y), w: DWW_NUM(w, 180), h: DWW_NUM(h, 72) });
  const vPin = view && view.ext && view.ext.drawio && view.ext.drawio.pins && view.ext.drawio.pins[id];
  if (vPin && typeof vPin.x === 'number' && typeof vPin.y === 'number') {
    return box(vPin.x, vPin.y, vPin.w || (n && n.w) || 180, vPin.h || (n && n.h) || 72);
  }
  const nPin = n && n.ext && n.ext.drawio;
  if (nPin && typeof nPin.x === 'number' && typeof nPin.y === 'number') {
    return box(nPin.x, nPin.y, nPin.w || n.w || 180, nPin.h || n.h || 72);
  }
  const lay = view && view.layout && view.layout[id];
  if (lay && typeof lay === 'object' && !Array.isArray(lay) && typeof lay.x === 'number') {
    return box(lay.x, lay.y || 0, lay.w || (n && n.w) || 180, lay.h || (n && n.h) || 72);
  }
  if (Array.isArray(lay) && typeof lay[0] === 'number' && typeof lay[1] === 'number') {
    return box(lay[0] * 240 + 40, lay[1] * 140 + 40, (n && n.w) || 180, (n && n.h) || 72);
  }
  const col = idx % 4, row = Math.floor(idx / 4);
  return box(col * 240 + 40, row * 140 + 40, (n && n.w) || 180, (n && n.h) || 72);
}

function writeDrawio(model, viewId) {
  const m = model && typeof model === 'object' ? model : {};
  const arr = x => (Array.isArray(x) ? x : []);
  const views = arr(m.views).filter(v => v && typeof v === 'object');
  const targetViews = viewId != null ? views.filter(v => v.id === viewId) : (views.length ? views : [{ id: 'diagram-1', title: m.title || 'Diagram', nodeIds: arr(m.nodes).map(n => n.id) }]);

  const nodeById = new Map();
  for (const n of arr(m.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  const edgeById = new Map();
  for (const e of arr(m.edges)) if (e && e.id != null) edgeById.set(e.id, e);

  // each <diagram> id once in the file: a view's own id first, then a view with none takes "diagram-" and its place, and
  // either the next free "-2", "-3"... where one before holds it (audit R6). An id is checked, and written, as the file's
  // reader reads it: a character XML cannot hold is U+FFFD and a line break or tab a space, as attribute-value
  // normalization makes them, so two ids that read as one never pass as two (audit R7)
  const dUsed = new Set(), dIds = new Array(targetViews.length);
  const dClaim = id => { const raw = id.replace(DWW_BADS, '\uFFFD').replace(/\r\n?|[\n\t]/g, ' '); let s = raw; for (let k = 2; dUsed.has(s); k++) s = `${raw}-${k}`; dUsed.add(s); return s; };
  targetViews.forEach((v, vi) => { if (DWW_STR(v.id)) dIds[vi] = dClaim(DWW_STR(v.id)); });
  targetViews.forEach((v, vi) => { if (dIds[vi] == null) dIds[vi] = dClaim(`diagram-${vi + 1}`); });
  const diagXml = targetViews.map((v, vi) => {
    const localNodes = new Map(nodeById);
    for (const n of arr(v.nodes)) if (n && n.id != null) localNodes.set(n.id, n);
    // each id once (a view that lists one twice draws it once), and only those the model or view holds (audit R4)
    const shownIds = [...new Set(arr(v.nodeIds).length ? arr(v.nodeIds) : [...localNodes.keys()])].filter(id => localNodes.has(id));
    const shownSet = new Set(shownIds);
    const boxes = [], boxSet = new Set();
    for (const c of arr(v.containers)) if (c && typeof c === 'object' && c.id != null && !boxSet.has(c.id)) { boxSet.add(c.id); boxes.push(c); }
    const holderOf = new Map();
    for (const b of boxes) for (const nid of arr(b.nodeIds)) holderOf.set(nid, b.id);

    const cells = ['        <mxCell id="0" />', '        <mxCell id="1" parent="0" />'];
    const listed = Array.isArray(v.edges) ? v.edges.map(e => (typeof e === 'string' ? edgeById.get(e) : e)) : arr(m.edges);
    const rawEdges = [...new Set(listed.filter(e => e && typeof e === 'object'))] // each edge once (audit R4)
      .filter(e => (shownSet.has(e.from) || boxSet.has(e.from)) && (shownSet.has(e.to) || boxSet.has(e.to))); // both ends drawn

    /* each cell's id unique in its diagram: "0" and "1" are the root and layer cells, and a box, node or edge whose id one
       written before holds (or that names "0" or "1") takes its id and the next free "-2", "-3"...; an edge with no id is
       "edge-" and its place (after the edges that have ids). A made id is never one the model names (a node's, the
       view's or an edge's or its ends', audit R4). Every parent, source and target names the cell id */
    const used = new Set(['0', '1']), named = new Set();
    for (const b of boxes) named.add(DWW_STR(b.id));
    for (const id of localNodes.keys()) named.add(DWW_STR(id));
    for (const e of listed) if (e && typeof e === 'object') { named.add(DWW_STR(e.id)); named.add(DWW_STR(e.from)); named.add(DWW_STR(e.to)); }
    for (const e of arr(m.edges)) if (e && typeof e === 'object') named.add(DWW_STR(e.id));
    // derived: a made id ("edge-" and its place), which also never takes one the model names, drawn or not (audit R5)
    const claim = (raw, derived = false) => {
      const s = DWW_STR(raw) || 'cell';
      if (!used.has(s) && !(derived && named.has(s))) { used.add(s); return s; }
      let k = 2;
      while (used.has(`${s}-${k}`) || named.has(`${s}-${k}`)) k++;
      used.add(`${s}-${k}`);
      return `${s}-${k}`;
    };
    // cells keyed by the box's id and by the node itself, never by its id's text: ids {} and [] are two cells (audit R4)
    const boxCid = new Map(), nodeCid = new Map();
    for (const b of boxes) boxCid.set(b.id, claim(b.id));
    for (const id of shownIds) nodeCid.set(localNodes.get(id), claim(id));
    const nodeRef = id => (shownSet.has(id) ? nodeCid.get(localNodes.get(id)) : undefined);
    const edgeCid = new Map();
    rawEdges.forEach(e => { if (DWW_STR(e.id)) edgeCid.set(e, claim(e.id)); });
    rawEdges.forEach((e, ei) => { if (!edgeCid.has(e)) edgeCid.set(e, claim(`edge-${ei + 1}`, true)); });
    // a node's or box's cell for an edge's end (both ends are drawn: rawEdges keeps no other)
    const endRef = id => nodeRef(id) ?? boxCid.get(id);

    /* parents, with no cell its own parent or ancestor: a box under a box, a node under its holding box, else under the
       box or shown node its parent names. A parent that is itself, or that closes a loop of parents, is dropped and the
       cell sits on the layer, as the XMI writer cuts one (audit R4) */
    const cutLoops = (keys, up) => { // up(k) -> the parent key or null; returns k -> parent key or null, loops cut
      const out = new Map(), state = new Map();
      for (const k of keys) out.set(k, up(k));
      for (const k of keys) {
        const path = [];
        let x = k;
        while (x != null && !state.has(x)) { state.set(x, 1); path.push(x); x = out.get(x) ?? null; }
        if (x != null && state.get(x) === 1) out.set(path[path.length - 1], null); // the loop closes here: cut its last link
        for (const y of path) state.set(y, 2);
      }
      return out;
    };
    const boxById = new Map(boxes.map(b => [b.id, b]));
    const boxUp = cutLoops(boxes.map(b => b.id), id => { const p = boxById.get(id).parent; return p != null && p !== id && boxSet.has(p) ? p : null; });
    const shownAt = new Map(shownIds.map((id, k) => [id, k])), nodeKey = id => `n:${shownAt.get(id)}`; // a node's key apart from any box's id
    const nodeParent = new Map(); // node id -> { box } | { node } | null, loops among nodes cut
    const rawUp = new Map();
    for (const id of shownIds) {
      const n = localNodes.get(id), h = holderOf.get(id);
      rawUp.set(nodeKey(id), h !== undefined ? { box: h } : n.parent != null && n.parent !== id && boxSet.has(n.parent) ? { box: n.parent }
        : n.parent != null && n.parent !== id && shownSet.has(n.parent) ? { node: n.parent } : null);
    }
    const nodeUp = cutLoops(shownIds.map(nodeKey), k => { const r = rawUp.get(k); return r && r.node !== undefined ? nodeKey(r.node) : null; });
    for (const id of shownIds) {
      const r = rawUp.get(nodeKey(id));
      nodeParent.set(id, r && r.node !== undefined && nodeUp.get(nodeKey(id)) == null ? null : r);
    }

    // every box's and node's absolute geometry first, so a child's coordinates relative to its parent do not depend on
    // which of the two the view lists first
    const nodePos = new Map();
    shownIds.forEach((id, idx) => {
      const n = localNodes.get(id);
      if (n) nodePos.set(id, dwwGeom(id, n, v, idx));
    });
    const boxPos = new Map();
    boxes.forEach((b, bi) => {
      const explicit = v.ext && v.ext.drawio && v.ext.drawio.pins && v.ext.drawio.pins[b.id];
      let g;
      if (explicit && typeof explicit.x === 'number') {
        g = { x: DWW_NUM(explicit.x), y: DWW_NUM(explicit.y), w: DWW_NUM(explicit.w || 260, 260), h: DWW_NUM(explicit.h || 180, 180) };
      } else {
        const kids = arr(b.nodeIds).map(id => nodePos.get(id)).filter(Boolean);
        if (kids.length) {
          const minX = Math.min(...kids.map(k => k.x)) - 24;
          const minY = Math.min(...kids.map(k => k.y)) - 40;
          const maxX = Math.max(...kids.map(k => k.x + k.w)) + 24;
          const maxY = Math.max(...kids.map(k => k.y + k.h)) + 24;
          g = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
        } else {
          g = { x: 40 + bi * 280, y: 40, w: 240, h: 160 };
        }
      }
      boxPos.set(b.id, g);
    });
    const absPos = new Map([...boxPos, ...nodePos]);

    boxes.forEach(b => {
      const g = boxPos.get(b.id);
      const parentId = boxUp.get(b.id);
      const pg = parentId != null ? boxPos.get(parentId) : { x: 0, y: 0 };
      const rx = g.x - pg.x, ry = g.y - pg.y, style = 'swimlane;whiteSpace=wrap;html=1;';
      const cid = boxCid.get(b.id), pcid = parentId != null ? boxCid.get(parentId) : '1';
      cells.push(`        <mxCell id="${DWW_ESC(cid)}" value="${DWW_VAL(b.label || b.id, style)}" style="${style}" vertex="1" parent="${DWW_ESC(pcid)}">`
        + `<mxGeometry x="${rx}" y="${ry}" width="${g.w}" height="${g.h}" as="geometry" /></mxCell>`);
    });

    shownIds.forEach(id => {
      const n = localNodes.get(id);
      const g = nodePos.get(id), up = nodeParent.get(id);
      const pg = (up && (up.box !== undefined ? boxPos.get(up.box) : nodePos.get(up.node))) || { x: 0, y: 0 };
      const rx = g.x - pg.x, ry = g.y - pg.y, style = dwwBoxStyle(n);
      const pcid = !up ? '1' : up.box !== undefined ? boxCid.get(up.box) : nodeRef(up.node);
      cells.push(`        <mxCell id="${DWW_ESC(nodeCid.get(n))}" value="${DWW_VAL(n.label ?? id, style)}" style="${DWW_ESC(style)}" vertex="1" parent="${DWW_ESC(pcid)}">`
        + `<mxGeometry x="${rx}" y="${ry}" width="${g.w}" height="${g.h}" as="geometry" /></mxCell>`);
    });

    rawEdges.forEach(e => {
      const eid = edgeCid.get(e);
      const pts = e.ext && e.ext.drawio && Array.isArray(e.ext.drawio.points) ? e.ext.drawio.points : [];
      const style = (e.ext && e.ext.drawio && e.ext.drawio.style) || `edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;${e.kind === 'state' || e.style === 'removed' || e.style === 'security' ? 'dashed=1;' : ''}`;
      const okPts = pts.filter(p => p && typeof p === 'object');
      const ptsXml = okPts.length ? `<Array as="points">${okPts.map(p => `<mxPoint x="${DWW_NUM(p.x)}" y="${DWW_NUM(p.y)}" />`).join('')}</Array>` : '';
      cells.push(`        <mxCell id="${DWW_ESC(eid)}" value="${DWW_VAL(e.label || '', style)}" style="${DWW_ESC(style)}" edge="1" parent="1" source="${DWW_ESC(endRef(e.from))}" target="${DWW_ESC(endRef(e.to))}">`
        + `<mxGeometry relative="1" as="geometry">${ptsXml}</mxGeometry></mxCell>`);
    });

    const dName = DWW_ESC(v.title || v.id || `Diagram ${vi + 1}`);
    const dId = DWW_ESC(dIds[vi]);
    return `  <diagram id="${dId}" name="${dName}">\n    <mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827">\n      <root>\n${cells.join('\n')}\n      </root>\n    </mxGraphModel>\n  </diagram>`;
  }).join('\n');

  return `<mxfile host="umlimator" version="24.0">\n${diagXml}\n</mxfile>\n`;
}

export { writeDrawio };
