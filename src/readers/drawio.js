const DW_LIMIT = 4 << 20;

function dwDecodeXml(s) {
  return String(s ?? '').replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (all, e) => {
    if (e === 'amp') return '&';
    if (e === 'lt') return '<';
    if (e === 'gt') return '>';
    if (e === 'quot') return '"';
    if (e === 'apos') return "'";
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD';
  });
}

function dwCleanText(s) {
  const dec = dwDecodeXml(s);
  return dec
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(?:div|p|li|tr)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n+$/g, '')
    .trim();
}

function dwParseAttrs(str) {
  const attrs = Object.create(null);
  const re = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(str))) {
    attrs[m[1]] = dwDecodeXml(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

function dwParseXml(xml) {
  const root = { tag: '#root', attrs: Object.create(null), children: [], text: '' };
  const stack = [root];
  let i = 0;
  const n = xml.length;
  while (i < n) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) {
      stack[stack.length - 1].text += dwDecodeXml(xml.slice(i));
      break;
    }
    if (lt > i) {
      stack[stack.length - 1].text += dwDecodeXml(xml.slice(i, lt));
    }
    if (xml.startsWith('<!--', lt)) {
      const end = xml.indexOf('-->', lt + 4);
      i = end < 0 ? n : end + 3;
      continue;
    }
    if (xml.startsWith('<![CDATA[', lt)) {
      const end = xml.indexOf(']]>', lt + 9);
      const val = end < 0 ? xml.slice(lt + 9) : xml.slice(lt + 9, end);
      stack[stack.length - 1].text += val;
      i = end < 0 ? n : end + 3;
      continue;
    }
    if (xml.startsWith('<?', lt) || xml.startsWith('<!', lt)) {
      const end = xml.indexOf('>', lt + 2);
      i = end < 0 ? n : end + 1;
      continue;
    }
    if (xml.startsWith('</', lt)) {
      const end = xml.indexOf('>', lt + 2);
      if (end < 0) break;
      const tag = xml.slice(lt + 2, end).trim();
      for (let k = stack.length - 1; k >= 1; k--) {
        if (stack[k].tag === tag) { stack.length = k; break; }
      }
      i = end + 1;
      continue;
    }
    // Find closing '>' outside quotes
    let end = lt + 1, q = '';
    while (end < n) {
      const c = xml[end];
      if (q) { if (c === q) q = ''; }
      else if (c === '"' || c === "'") q = c;
      else if (c === '>') break;
      end++;
    }
    if (end >= n) break;
    const raw = xml.slice(lt + 1, end);
    const selfClose = raw.endsWith('/');
    const body = selfClose ? raw.slice(0, -1).trim() : raw.trim();
    const sp = body.search(/[\s/]/);
    const tag = sp < 0 ? body : body.slice(0, sp);
    const attrStr = sp < 0 ? '' : body.slice(sp);
    const el = { tag, attrs: dwParseAttrs(attrStr), children: [], text: '' };
    stack[stack.length - 1].children.push(el);
    if (!selfClose && tag) stack.push(el);
    i = end + 1;
  }
  return root;
}

function dwFindAll(el, tag, out = []) {
  const st = [el];
  while (st.length) {
    const cur = st.pop();
    if (cur.tag === tag) out.push(cur);
    for (let k = cur.children.length - 1; k >= 0; k--) st.push(cur.children[k]);
  }
  return out;
}

function dwStyleMap(style) {
  const m = Object.create(null);
  for (const part of String(style || '').split(';')) {
    const t = part.trim();
    if (!t) continue;
    const eq = t.indexOf('=');
    if (eq < 0) m[t] = '1';
    else m[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
  }
  return m;
}

function dwKindFromStyle(st, value) {
  const s = st || Object.create(null);
  const sh = String(s.shape || '').toLowerCase();
  if (sh.includes('cylinder') || sh === 'datastore') return { kind: 'database', shape: 'cylinder' };
  if (sh.includes('actor') || sh === 'umlactor') return { kind: 'frontend', shape: 'person' };
  if (sh === 'rhombus' || s.rhombus === '1') return { kind: 'backend', shape: 'hexagon' };
  if (sh === 'note' || sh === 'document') return { kind: 'file', shape: 'document' };
  if (s.ellipse === '1' || sh === 'ellipse') return { kind: 'frontend', shape: 'box' };
  if (s.dashed === '1') return { kind: 'external', shape: 'box' };
  if (/queue|kafka|mq|bus/i.test(value || '')) return { kind: 'queue' };
  if (/db|database|sql|postgres|redis/i.test(value || '')) return { kind: 'database', shape: 'cylinder' };
  return { kind: 'backend' };
}

function dwNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function readDrawio(xml) {
  const report = [];
  const empty = () => ({ model: { schemaVersion: 2, root: 'drawio-1', nodes: [], edges: [], views: [{ id: 'drawio-1', nodeIds: [] }] }, report });
  if (typeof xml !== 'string' || !xml.trim()) {
    report.push({ line: '', status: 'skipped', message: 'not Draw.io XML: nothing read' });
    return empty();
  }
  if (xml.length > DW_LIMIT) {
    report.push({ line: '', status: 'skipped', message: `over ${DW_LIMIT} characters: nothing read` });
    return empty();
  }
  try {
    const doc = dwParseXml(xml);
    const diagrams = dwFindAll(doc, 'diagram');
    const graphs = diagrams.length ? diagrams.map((d, idx) => ({ id: d.attrs.id || `diagram-${idx + 1}`, name: d.attrs.name || d.attrs.id || `Diagram ${idx + 1}`, model: dwFindAll(d, 'mxGraphModel')[0], rawText: d.text }))
      : dwFindAll(doc, 'mxGraphModel').map((g, idx) => ({ id: `diagram-${idx + 1}`, name: `Diagram ${idx + 1}`, model: g, rawText: '' }));
    if (!graphs.length) {
      report.push({ line: '', status: 'skipped', message: 'no mxGraphModel found in Draw.io XML' });
      return empty();
    }

    const allNodes = new Map(), allEdges = [], views = [], usedIds = new Set();
    const cleanId = raw => String(raw || '').replace(/->+/g, '-') || 'el';
    const uniq = base => {
      const b = cleanId(base);
      if (!usedIds.has(b)) { usedIds.add(b); return b; }
      let k = 2;
      while (usedIds.has(`${b}-${k}`)) k++;
      const id = `${b}-${k}`;
      usedIds.add(id);
      return id;
    };

    for (const diag of graphs) {
      if (!diag.model) {
        report.push({ line: diag.id, status: 'skipped', message: `diagram ${diag.name}: compressed or missing mxGraphModel is not supported offline` });
        continue;
      }
      const rootCell = dwFindAll(diag.model, 'root')[0] || diag.model;
      const cells = [];
      for (const ch of rootCell.children) {
        if (ch.tag === 'mxCell') cells.push({ cell: ch, attrs: ch.attrs });
        else if (ch.tag === 'UserObject' || ch.tag === 'object') {
          const inner = ch.children.find(c => c.tag === 'mxCell');
          if (inner) {
            const merged = Object.assign(Object.create(null), inner.attrs, ch.attrs);
            if (!merged.id && ch.attrs.id) merged.id = ch.attrs.id;
            cells.push({ cell: inner, attrs: merged });
          }
        }
      }

      const rawVertices = new Map(), rawEdges = [], childCount = new Map(), parentOf = new Map();
      for (const item of cells) {
        const a = item.attrs;
        const cid = a.id;
        if (!cid || cid === '0' || cid === '1') continue;
        if (a.edge === '1' || (a.source && a.target && a.vertex !== '1')) {
          rawEdges.push(item);
        } else if (a.vertex === '1' || a.value != null || a.style != null) {
          rawVertices.set(cid, item);
          const p = a.parent;
          if (p && p !== '0' && p !== '1') {
            parentOf.set(cid, p);
            childCount.set(p, (childCount.get(p) || 0) + 1);
          }
        }
      }

      const isContainer = (cid, item) => {
        const st = dwStyleMap(item.attrs.style);
        return (childCount.get(cid) || 0) > 0 || st.swimlane === '1' || st.group === '1' || st.container === '1';
      };

      const idMap = new Map(), layout = Object.create(null), pins = Object.create(null), occupied = new Set();
      const containers = [], nodeIds = [], containerSet = new Set();

      const allocSlot = (x, y) => {
        let col = Math.max(0, Math.round(x / 220));
        let row = Math.max(0, Math.round(y / 120));
        while (occupied.has(`${col},${row}`)) row++;
        occupied.add(`${col},${row}`);
        return [col, row];
      };

      // Assign IDs for vertices & containers
      for (const [cid, item] of rawVertices) {
        const mappedId = uniq(cid);
        idMap.set(cid, mappedId);
        if (isContainer(cid, item)) containerSet.add(cid);
      }

      // Compute absolute geometry (draw.io child coordinates are relative to parent)
      const absGeom = new Map();
      const getGeom = cid => {
        if (absGeom.has(cid)) return absGeom.get(cid);
        const item = rawVertices.get(cid);
        if (!item) return { x: 0, y: 0, w: 180, h: 72 };
        const geo = item.cell.children.find(c => c.tag === 'mxGeometry');
        const g = geo ? geo.attrs : Object.create(null);
        let x = dwNum(g.x, 0), y = dwNum(g.y, 0), w = dwNum(g.width, 180), h = dwNum(g.height, 72);
        const p = parentOf.get(cid);
        if (p && rawVertices.has(p)) {
          const pg = getGeom(p);
          x += pg.x; y += pg.y;
        }
        const res = { x, y, w, h };
        absGeom.set(cid, res);
        return res;
      };

      for (const [cid, item] of rawVertices) {
        const a = item.attrs, id = idMap.get(cid), label = dwCleanText(a.label ?? a.value ?? '') || id;
        const g = getGeom(cid), st = dwStyleMap(a.style);
        pins[id] = { x: g.x, y: g.y, w: g.w, h: g.h };
        const p = parentOf.get(cid), pId = p && idMap.has(p) ? idMap.get(p) : undefined;
        if (containerSet.has(cid)) {
          containers.push({ id, label, nodeIds: [], ...(pId && containerSet.has(p) ? { parent: pId } : {}) });
        } else {
          const ks = dwKindFromStyle(st, label);
          const node = { id, label, kind: ks.kind, ...(ks.shape ? { shape: ks.shape } : {}), w: Math.max(80, Math.round(g.w)), h: Math.max(40, Math.round(g.h)), ext: { drawio: { x: g.x, y: g.y, w: g.w, h: g.h, ...(a.style ? { style: a.style } : {}) } } };
          if (!allNodes.has(id)) allNodes.set(id, node);
          nodeIds.push(id);
          layout[id] = allocSlot(g.x, g.y);
          if (pId && containerSet.has(p)) {
            const box = containers.find(c => c.id === pId);
            if (box) box.nodeIds.push(id);
          }
        }
      }

      // Ensure nested containers hold children or populate container memberships cleanly
      const viewEdges = [];
      for (const item of rawEdges) {
        const a = item.attrs;
        const from = idMap.get(a.source), to = idMap.get(a.target);
        if (!from || !to) {
          report.push({ line: a.id || '', status: 'skipped', message: `edge ${a.id || ''} has missing endpoint` });
          continue;
        }
        const eid = uniq(a.id || `${from}-${to}`);
        const label = dwCleanText(a.label ?? a.value ?? '');
        const geo = item.cell.children.find(c => c.tag === 'mxGeometry');
        const pts = [];
        if (geo) {
          for (const arrEl of geo.children) {
            if (arrEl.tag === 'Array' && arrEl.attrs.as === 'points') {
              for (const pt of arrEl.children) {
                if (pt.tag === 'mxPoint') pts.push({ x: dwNum(pt.attrs.x, 0), y: dwNum(pt.attrs.y, 0) });
              }
            }
          }
        }
        const st = dwStyleMap(a.style);
        const edge = {
          id: eid, from, to,
          ...(label ? { label } : {}),
          ...(st.dashed === '1' ? { kind: 'state' } : {}),
          ...(pts.length || a.style ? { ext: { drawio: { ...(pts.length ? { points: pts } : {}), ...(a.style ? { style: a.style } : {}) } } } : {}),
        };
        allEdges.push(edge);
        viewEdges.push(eid);
      }

      const vid = cleanId(diag.id);
      const keptContainers = containers.filter(c => c.nodeIds.length > 0 || containers.some(k => k.parent === c.id));
      const view = {
        id: vid,
        title: diag.name,
        nodeIds,
        ...(keptContainers.length ? { containers: keptContainers } : {}),
        ...(viewEdges.length ? { edges: viewEdges } : {}),
        ...(Object.keys(layout).length ? { layout } : {}),
        ext: { drawio: { pins } },
      };
      views.push(view);
    }

    if (!views.length) return empty();
    return {
      model: {
        schemaVersion: 2,
        title: views[0].title,
        root: views[0].id,
        nodes: [...allNodes.values()],
        edges: allEdges,
        views,
      },
      report,
    };
  } catch (e) {
    report.push({ line: '', status: 'skipped', message: `failed to parse Draw.io XML (${e && e.message || e})` });
    return empty();
  }
}

export { readDrawio };
