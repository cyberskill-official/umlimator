const DWW_STR = s => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : '');
const DWW_ESC = s => DWW_STR(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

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
  const vPin = view && view.ext && view.ext.drawio && view.ext.drawio.pins && view.ext.drawio.pins[id];
  if (vPin && typeof vPin.x === 'number' && typeof vPin.y === 'number') {
    return { x: vPin.x, y: vPin.y, w: vPin.w || (n && n.w) || 180, h: vPin.h || (n && n.h) || 72 };
  }
  const nPin = n && n.ext && n.ext.drawio;
  if (nPin && typeof nPin.x === 'number' && typeof nPin.y === 'number') {
    return { x: nPin.x, y: nPin.y, w: nPin.w || n.w || 180, h: nPin.h || n.h || 72 };
  }
  const lay = view && view.layout && view.layout[id];
  if (lay && typeof lay === 'object' && !Array.isArray(lay) && typeof lay.x === 'number') {
    return { x: lay.x, y: lay.y || 0, w: lay.w || (n && n.w) || 180, h: lay.h || (n && n.h) || 72 };
  }
  if (Array.isArray(lay) && typeof lay[0] === 'number' && typeof lay[1] === 'number') {
    return { x: lay[0] * 240 + 40, y: lay[1] * 140 + 40, w: (n && n.w) || 180, h: (n && n.h) || 72 };
  }
  const col = idx % 4, row = Math.floor(idx / 4);
  return { x: col * 240 + 40, y: row * 140 + 40, w: (n && n.w) || 180, h: (n && n.h) || 72 };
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

  const diagXml = targetViews.map((v, vi) => {
    const localNodes = new Map(nodeById);
    for (const n of arr(v.nodes)) if (n && n.id != null) localNodes.set(n.id, n);
    const shownIds = arr(v.nodeIds).length ? arr(v.nodeIds) : [...localNodes.keys()];
    const shownSet = new Set(shownIds);
    const boxes = arr(v.containers).filter(c => c && c.id != null);
    const boxSet = new Set(boxes.map(b => b.id));
    const holderOf = new Map();
    for (const b of boxes) for (const nid of arr(b.nodeIds)) holderOf.set(nid, b.id);

    const cells = ['        <mxCell id="0" />', '        <mxCell id="1" parent="0" />'];
    const absPos = new Map();

    // Compute box bounds if no explicit pin
    const nodePos = new Map();
    shownIds.forEach((id, idx) => {
      const n = localNodes.get(id);
      if (n) nodePos.set(id, dwwGeom(id, n, v, idx));
    });

    boxes.forEach((b, bi) => {
      const explicit = v.ext && v.ext.drawio && v.ext.drawio.pins && v.ext.drawio.pins[b.id];
      let g;
      if (explicit && typeof explicit.x === 'number') {
        g = { x: explicit.x, y: explicit.y, w: explicit.w || 260, h: explicit.h || 180 };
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
      absPos.set(b.id, g);
      const parentId = b.parent && boxSet.has(b.parent) ? b.parent : '1';
      const pg = absPos.get(parentId) || { x: 0, y: 0 };
      const rx = g.x - pg.x, ry = g.y - pg.y;
      cells.push(`        <mxCell id="${DWW_ESC(b.id)}" value="${DWW_ESC(b.label || b.id)}" style="swimlane;whiteSpace=wrap;html=1;" vertex="1" parent="${DWW_ESC(parentId)}">`
        + `<mxGeometry x="${rx}" y="${ry}" width="${g.w}" height="${g.h}" as="geometry" /></mxCell>`);
    });

    shownIds.forEach(id => {
      const n = localNodes.get(id);
      if (!n) return;
      const g = nodePos.get(id);
      absPos.set(id, g);
      const pid = holderOf.get(id) || (n.parent && (boxSet.has(n.parent) || shownSet.has(n.parent)) ? n.parent : '1');
      const pg = absPos.get(pid) || { x: 0, y: 0 };
      const rx = g.x - pg.x, ry = g.y - pg.y;
      cells.push(`        <mxCell id="${DWW_ESC(id)}" value="${DWW_ESC(n.label ?? id)}" style="${DWW_ESC(dwwBoxStyle(n))}" vertex="1" parent="${DWW_ESC(pid)}">`
        + `<mxGeometry x="${rx}" y="${ry}" width="${g.w}" height="${g.h}" as="geometry" /></mxCell>`);
    });

    const rawEdges = Array.isArray(v.edges) ? v.edges.map(e => (typeof e === 'string' ? edgeById.get(e) : e)).filter(Boolean)
      : arr(m.edges).filter(e => e && (shownSet.has(e.from) || boxSet.has(e.from)) && (shownSet.has(e.to) || boxSet.has(e.to)));

    rawEdges.forEach((e, ei) => {
      const eid = e.id || `edge-${ei + 1}`;
      const pts = e.ext && e.ext.drawio && Array.isArray(e.ext.drawio.points) ? e.ext.drawio.points : [];
      const style = (e.ext && e.ext.drawio && e.ext.drawio.style) || `edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;${e.kind === 'state' || e.style === 'removed' || e.style === 'security' ? 'dashed=1;' : ''}`;
      const ptsXml = pts.length ? `<Array as="points">${pts.map(p => `<mxPoint x="${p.x}" y="${p.y}" />`).join('')}</Array>` : '';
      cells.push(`        <mxCell id="${DWW_ESC(eid)}" value="${DWW_ESC(e.label || '')}" style="${DWW_ESC(style)}" edge="1" parent="1" source="${DWW_ESC(e.from)}" target="${DWW_ESC(e.to)}">`
        + `<mxGeometry relative="1" as="geometry">${ptsXml}</mxGeometry></mxCell>`);
    });

    const dName = DWW_ESC(v.title || v.id || `Diagram ${vi + 1}`);
    const dId = DWW_ESC(v.id || `diagram-${vi + 1}`);
    return `  <diagram id="${dId}" name="${dName}">\n    <mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827">\n      <root>\n${cells.join('\n')}\n      </root>\n    </mxGraphModel>\n  </diagram>`;
  }).join('\n');

  return `<mxfile host="umlimator" version="24.0">\n${diagXml}\n</mxfile>\n`;
}

export { writeDrawio };
