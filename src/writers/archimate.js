const AMW_STR = s => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : '');
// characters XML 1.0 cannot hold (as XML_BADS in src/core/text.js) become U+FFFD
const AMW_BADS = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu;
const AMW_ESC = s => AMW_STR(s).replace(AMW_BADS, '\uFFFD').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// a geometry attribute: a whole number, the default for anything that is not a finite number
const AMW_NUM = (v, d) => (v != null && typeof v !== 'object' && typeof v !== 'boolean' && v !== '' && Number.isFinite(+v) && +v ? Math.round(+v) : d);
const AMW_NCNAME = /^[A-Za-z_][\w.-]*$/;
// each key's parent, with every loop of parents cut: up(k) gives k's parent key or null; a parent that would close a loop
// is dropped (the key then sits at the top), so no element or view node is its own ancestor (audit R4). Linear
function amwCutLoops(keys, up) {
  const out = new Map(), state = new Map();
  for (const k of keys) out.set(k, up(k));
  for (const k of keys) {
    const path = [];
    let x = k;
    while (x != null && out.has(x) && !state.has(x)) { state.set(x, 1); path.push(x); x = out.get(x); }
    if (x != null && state.get(x) === 1) out.set(path[path.length - 1], null);
    for (const y of path) state.set(y, 2);
  }
  return out;
}

const AMW_ARCHI_ELEMS = new Set([
  'Stakeholder', 'Driver', 'Goal', 'Requirement', 'Constraint',
  'Capability', 'ValueStream', 'CourseOfAction', 'Resource',
  'BusinessActor', 'BusinessRole', 'BusinessProcess', 'BusinessService', 'BusinessObject',
  'ApplicationComponent', 'ApplicationService', 'ApplicationInterface', 'DataObject',
  'Node', 'Device', 'SystemSoftware', 'TechnologyService', 'Artifact',
  'Equipment', 'Facility', 'Grouping', 'Location',
]);

const AMW_ARCHI_RELS = new Set([
  'Serving', 'Realization', 'Assignment', 'Composition', 'Aggregation',
  'Access', 'Flow', 'Triggering', 'Influence', 'Association',
]);

function writeArchimateXml(model, viewId) {
  const m = model && typeof model === 'object' ? model : {};
  const arr = x => (Array.isArray(x) ? x : []);
  const views = arr(m.views).filter(v => v && typeof v === 'object');
  const view = viewId != null ? views.find(v => v.id === viewId) : views.find(v => v.diagram === 'ea.archimate') || views[0];
  const title = (view && view.title) || m.title || 'ArchiMate Model';

  const nodeById = new Map();
  for (const n of arr(m.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  const shownIds = view && Array.isArray(view.nodeIds) ? view.nodeIds : [...nodeById.keys()];
  const shownSet = new Set(shownIds);
  const nodes = [...nodeById.values()];
  // a relationship whose end names no element would reference no identifier: it is not written (audit R4)
  const edges = arr(m.edges).filter(e => e && e.from != null && e.to != null && nodeById.has(e.from) && nodeById.has(e.to));
  // each edge's raw id, the same at its relationship and at every connection that draws it: its id, else "rel-" and its
  // place, with "-2", "-3"... where a node, edge or view id (or an earlier such fallback) holds that
  const named = new Set([...nodes.map(n => AMW_STR(n.id)), ...edges.map(e => AMW_STR(e.id)), ...views.map(v => AMW_STR(v.id))].filter(Boolean));
  const edgeRaw = new Map();
  edges.forEach((e, i) => {
    if (AMW_STR(e.id)) { edgeRaw.set(e, e.id); return; }
    const b = `rel-${i + 1}`;
    let r = b;
    for (let k = 2; named.has(r); k++) r = `${b}-${k}`;
    named.add(r);
    edgeRaw.set(e, r);
  });

  /* identifiers are xs:ID, so NCNames: an id that is one is written as is; any other "id-" and its letters (others "_"),
     a suffix where that is taken. The same id is written the same at every reference. */
  const sidOf = new Map(), sidUsed = new Set();
  const rawIds = [...nodes.map(n => n.id), ...edges.map(e => edgeRaw.get(e)), ...views.map((v, i) => v.id || `archimate-${i + 1}`), m.root || 'archimate-model'];
  for (const r of rawIds) { const t = AMW_STR(r); if (AMW_NCNAME.test(t)) { sidOf.set(t, t); sidUsed.add(t); } }
  const sid = raw => {
    const t = AMW_STR(raw);
    if (sidOf.has(t)) return sidOf.get(t);
    const b = `id-${t.replace(/[^\w.-]/g, '_')}`;
    let out = b, k = 2;
    while (sidUsed.has(out)) out = `${b}-${k++}`;
    sidOf.set(t, out); sidUsed.add(out);
    return out;
  };
  /* each identifier written once: an element first, then a relationship or view whose id one written before holds, and
     every derived one (a view's vn- node and vc- connection), takes the next free "-2", "-3"... */
  const defined = new Set();
  const fresh = base => {
    let out = base, k = 2;
    while (sidUsed.has(out) || defined.has(out)) out = `${base}-${k++}`;
    sidUsed.add(out); defined.add(out);
    return out;
  };
  const def = raw => { const x = sid(raw); if (!defined.has(x)) { defined.add(x); return x; } return fresh(x); };
  const nodeX = new Map(nodes.map(n => [n, def(n.id)]));
  const relX = new Map(edges.map(e => [e, def(edgeRaw.get(e))]));
  const elX = id => nodeX.get(nodeById.get(id)); // an element's identifier, as its <element> has it

  // the stereotype's property definition takes its identifier as every other one does, so no element, relationship or view
  // with id "prop-stereotype" shares it (audit R6)
  let propX = null;
  const elXml = nodes.map(n => {
    const p = n.props || {};
    const typeShort = typeof n.type === 'string' && n.type.startsWith('ea.') ? n.type.slice(3) : '';
    const xsi = typeShort && AMW_ARCHI_ELEMS.has(typeShort)
      ? (p.elementType && !AMW_ARCHI_ELEMS.has(p.elementType) ? p.elementType : typeShort)
      : (p.elementType || (n.kind === 'database' ? 'DataObject' : n.kind === 'frontend' ? 'BusinessActor' : 'ApplicationComponent'));
    const docText = p.documentation || p.description || '';
    const doc = docText ? `\n      <documentation xml:lang="en">${AMW_ESC(docText)}</documentation>` : '';
    let propXml = '';
    if (p.stereotype) {
      propX ??= fresh('prop-stereotype');
      propXml = `\n      <properties>\n        <property propertyDefinitionRef="${AMW_ESC(propX)}">\n          <value xml:lang="en">${AMW_ESC(p.stereotype)}</value>\n        </property>\n      </properties>`;
    }
    return `    <element identifier="${AMW_ESC(nodeX.get(n))}" xsi:type="${AMW_ESC(xsi)}">\n      <name xml:lang="en">${AMW_ESC(n.label ?? n.id)}</name>${doc}${propXml}\n    </element>`;
  });

  const relXml = edges.map((e, i) => {
    const eid = edgeRaw.get(e);
    const p = e.props || {};
    const relShort = typeof e.type === 'string' && e.type.startsWith('ea.') ? e.type.slice(3) : '';
    const xsi = relShort && AMW_ARCHI_RELS.has(relShort)
      ? (p.relationType && !AMW_ARCHI_RELS.has(p.relationType) ? p.relationType : relShort)
      : (p.relationType || 'Serving');
    const nm = e.label ? `\n      <name xml:lang="en">${AMW_ESC(e.label)}</name>` : '';
    return `    <relationship identifier="${AMW_ESC(relX.get(e))}" source="${AMW_ESC(elX(e.from))}" target="${AMW_ESC(elX(e.to))}" xsi:type="${AMW_ESC(xsi)}">${nm}\n    </relationship>`;
  });

  // Model-level organization tree if any nodes declare parents
  const orgKids = new Map();
  let hasParent = false;
  const orgUp = amwCutLoops(nodes.map(n => n.id), id => { const p = nodeById.get(id).parent; return p && nodeById.has(p) && p !== id ? p : null; });
  for (const n of nodes) {
    const p = orgUp.get(n.id);
    if (p != null) {
      hasParent = true;
      if (!orgKids.has(p)) orgKids.set(p, []);
      orgKids.get(p).push(n.id);
    }
  }
  const emitOrgItem = (id, pad) => {
    const kids = orgKids.get(id) || [];
    if (!kids.length) return `${pad}<item identifierRef="${AMW_ESC(elX(id))}" />`;
    return `${pad}<item identifierRef="${AMW_ESC(elX(id))}">\n${kids.map(k => emitOrgItem(k, pad + '  ')).join('\n')}\n${pad}</item>`;
  };
  const orgXml = hasParent
    ? `  <organizations>\n    <item>\n      <label xml:lang="en">Elements</label>\n${nodes.filter(n => orgUp.get(n.id) == null).map(n => emitOrgItem(n.id, '      ')).join('\n')}\n    </item>\n  </organizations>\n`
    : '';

  const targetViews = view ? [view] : [{ id: 'archimate-1', title, nodeIds: shownIds }];
  const viewXml = targetViews.map((v, vi) => {
    const vid = v.id || `archimate-${vi + 1}`, vx = def(vid);
    // a node's and a connection's identifiers in this view, each made once and named the same at every reference
    const vnOf = new Map(), vcOf = new Map();
    const vn = id => { if (!vnOf.has(id)) vnOf.set(id, fresh(`vn-${vx}-${sid(id)}`)); return vnOf.get(id); };
    const vc = e => { if (!vcOf.has(e)) vcOf.set(e, fresh(`vc-${vx}-${relX.get(e)}`)); return vcOf.get(e); };
    const vNodes = [...new Set(arr(v.nodeIds))].filter(id => nodeById.has(id)); // each once (audit R4)
    const vShown = new Set(vNodes);
    const vPins = (v.ext && v.ext.archimate && v.ext.archimate.pins) || {};
    const vKids = new Map();
    // a node under its parent's node when the view shows the parent, a loop of parents cut (audit R4)
    const vUp = amwCutLoops(vNodes, id => { const p = nodeById.get(id).parent; return p && vShown.has(p) && p !== id ? p : null; });
    for (const id of vNodes) {
      const p = vUp.get(id);
      if (p != null) {
        if (!vKids.has(p)) vKids.set(p, []);
        vKids.get(p).push(id);
      }
    }
    const vIndex = new Map(vNodes.map((id, i) => [id, i]));
    const emitViewNode = (id, pad) => {
      const idx = vIndex.get(id) || 0;
      const p = vPins[id] || (v.layout && Array.isArray(v.layout[id]) ? { x: v.layout[id][0] * 200 + 20, y: v.layout[id][1] * 120 + 20, w: 140, h: 64 } : { x: (idx % 4) * 200 + 20, y: Math.floor(idx / 4) * 120 + 20, w: 140, h: 64 });
      const kids = vKids.get(id) || [];
      const attrs = `identifier="${AMW_ESC(vn(id))}" elementRef="${AMW_ESC(elX(id))}" xsi:type="Element" x="${AMW_NUM(p.x, 0)}" y="${AMW_NUM(p.y, 0)}" w="${AMW_NUM(p.w, 140)}" h="${AMW_NUM(p.h, 64)}"`;
      if (!kids.length) return `${pad}<node ${attrs} />`;
      return `${pad}<node ${attrs}>\n${kids.map(k => emitViewNode(k, pad + '  ')).join('\n')}\n${pad}</node>`;
    };
    const rootIds = vNodes.filter(id => vUp.get(id) == null);
    const nodeXml = rootIds.map(id => emitViewNode(id, '        '));
    // a connection only between two nodes this view draws (every one of vNodes is, under its root)
    const connXml = edges.filter(e => vShown.has(e.from) && vShown.has(e.to)).map((e, ei) => {
      return `        <connection identifier="${AMW_ESC(vc(e))}" relationshipRef="${AMW_ESC(relX.get(e))}" xsi:type="Relationship" source="${AMW_ESC(vn(e.from))}" target="${AMW_ESC(vn(e.to))}" />`;
    });
    return `      <view identifier="${AMW_ESC(vx)}" xsi:type="Diagram">\n        <name xml:lang="en">${AMW_ESC(v.title || vid)}</name>\n${[...nodeXml, ...connXml].join('\n')}\n      </view>`;
  });

  const propDefsXml = propX
    ? `  <propertyDefinitions>\n    <propertyDefinition identifier="${AMW_ESC(propX)}" type="string">\n      <name xml:lang="en">stereotype</name>\n    </propertyDefinition>\n  </propertyDefinitions>\n`
    : '';

  const rootX = def(m.root || 'archimate-model');
  return `<?xml version="1.0" encoding="UTF-8"?>\n`
    + `<model xmlns="http://www.opengroup.org/xsd/archimate/3.0/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" identifier="${AMW_ESC(rootX)}">\n`
    + `  <name xml:lang="en">${AMW_ESC(title)}</name>\n`
    + `  <elements>\n${elXml.join('\n')}\n  </elements>\n`
    + `  <relationships>\n${relXml.join('\n')}\n  </relationships>\n`
    + orgXml
    + propDefsXml
    + `  <views>\n    <diagrams>\n${viewXml.join('\n')}\n    </diagrams>\n  </views>\n`
    + `</model>\n`;
}

export { writeArchimateXml };
