const AMW_STR = s => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : '');
const AMW_ESC = s => AMW_STR(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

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
  const edges = arr(m.edges).filter(e => e && e.from != null && e.to != null);

  let hasStereotype = false;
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
      hasStereotype = true;
      propXml = `\n      <properties>\n        <property propertyDefinitionRef="prop-stereotype">\n          <value xml:lang="en">${AMW_ESC(p.stereotype)}</value>\n        </property>\n      </properties>`;
    }
    return `    <element identifier="${AMW_ESC(n.id)}" xsi:type="${AMW_ESC(xsi)}">\n      <name xml:lang="en">${AMW_ESC(n.label ?? n.id)}</name>${doc}${propXml}\n    </element>`;
  });

  const relXml = edges.map((e, i) => {
    const eid = e.id || `rel-${i + 1}`;
    const p = e.props || {};
    const relShort = typeof e.type === 'string' && e.type.startsWith('ea.') ? e.type.slice(3) : '';
    const xsi = relShort && AMW_ARCHI_RELS.has(relShort)
      ? (p.relationType && !AMW_ARCHI_RELS.has(p.relationType) ? p.relationType : relShort)
      : (p.relationType || 'Serving');
    const nm = e.label ? `\n      <name xml:lang="en">${AMW_ESC(e.label)}</name>` : '';
    return `    <relationship identifier="${AMW_ESC(eid)}" source="${AMW_ESC(e.from)}" target="${AMW_ESC(e.to)}" xsi:type="${AMW_ESC(xsi)}">${nm}\n    </relationship>`;
  });

  // Model-level organization tree if any nodes declare parents
  const orgKids = new Map();
  let hasParent = false;
  for (const n of nodes) {
    if (n.parent && nodeById.has(n.parent) && n.parent !== n.id) {
      hasParent = true;
      if (!orgKids.has(n.parent)) orgKids.set(n.parent, []);
      orgKids.get(n.parent).push(n.id);
    }
  }
  const emitOrgItem = (id, pad) => {
    const kids = orgKids.get(id) || [];
    if (!kids.length) return `${pad}<item identifierRef="${AMW_ESC(id)}" />`;
    return `${pad}<item identifierRef="${AMW_ESC(id)}">\n${kids.map(k => emitOrgItem(k, pad + '  ')).join('\n')}\n${pad}</item>`;
  };
  const orgXml = hasParent
    ? `  <organizations>\n    <item>\n      <label xml:lang="en">Elements</label>\n${nodes.filter(n => !n.parent || !nodeById.has(n.parent) || n.parent === n.id).map(n => emitOrgItem(n.id, '      ')).join('\n')}\n    </item>\n  </organizations>\n`
    : '';

  const targetViews = view ? [view] : [{ id: 'archimate-1', title, nodeIds: shownIds }];
  const viewXml = targetViews.map((v, vi) => {
    const vid = v.id || `archimate-${vi + 1}`;
    const vNodes = arr(v.nodeIds).filter(id => nodeById.has(id));
    const vShown = new Set(vNodes.length ? vNodes : shownSet);
    const vPins = (v.ext && v.ext.archimate && v.ext.archimate.pins) || {};
    const vKids = new Map();
    for (const id of vNodes) {
      const n = nodeById.get(id);
      if (n && n.parent && vShown.has(n.parent) && n.parent !== id) {
        if (!vKids.has(n.parent)) vKids.set(n.parent, []);
        vKids.get(n.parent).push(id);
      }
    }
    const vIndex = new Map(vNodes.map((id, i) => [id, i]));
    const emitViewNode = (id, pad) => {
      const idx = vIndex.get(id) || 0;
      const p = vPins[id] || (v.layout && Array.isArray(v.layout[id]) ? { x: v.layout[id][0] * 200 + 20, y: v.layout[id][1] * 120 + 20, w: 140, h: 64 } : { x: (idx % 4) * 200 + 20, y: Math.floor(idx / 4) * 120 + 20, w: 140, h: 64 });
      const kids = vKids.get(id) || [];
      const attrs = `identifier="vn-${AMW_ESC(vid)}-${AMW_ESC(id)}" elementRef="${AMW_ESC(id)}" xsi:type="Element" x="${Math.round(p.x || 0)}" y="${Math.round(p.y || 0)}" w="${Math.round(p.w || 140)}" h="${Math.round(p.h || 64)}"`;
      if (!kids.length) return `${pad}<node ${attrs} />`;
      return `${pad}<node ${attrs}>\n${kids.map(k => emitViewNode(k, pad + '  ')).join('\n')}\n${pad}</node>`;
    };
    const rootIds = vNodes.filter(id => {
      const n = nodeById.get(id);
      return !n || !n.parent || !vShown.has(n.parent) || n.parent === id;
    });
    const nodeXml = rootIds.map(id => emitViewNode(id, '        '));
    const connXml = edges.filter(e => vShown.has(e.from) && vShown.has(e.to)).map((e, ei) => {
      const eid = e.id || `rel-${ei + 1}`;
      return `        <connection identifier="vc-${AMW_ESC(vid)}-${AMW_ESC(eid)}" relationshipRef="${AMW_ESC(eid)}" xsi:type="Relationship" source="vn-${AMW_ESC(vid)}-${AMW_ESC(e.from)}" target="vn-${AMW_ESC(vid)}-${AMW_ESC(e.to)}" />`;
    });
    return `      <view identifier="${AMW_ESC(vid)}" xsi:type="Diagram">\n        <name xml:lang="en">${AMW_ESC(v.title || vid)}</name>\n${[...nodeXml, ...connXml].join('\n')}\n      </view>`;
  });

  const propDefsXml = hasStereotype
    ? `  <propertyDefinitions>\n    <propertyDefinition identifier="prop-stereotype" type="string">\n      <name xml:lang="en">stereotype</name>\n    </propertyDefinition>\n  </propertyDefinitions>\n`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>\n`
    + `<model xmlns="http://www.opengroup.org/xsd/archimate/3.0/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" identifier="${AMW_ESC(m.root || 'archimate-model')}">\n`
    + `  <name xml:lang="en">${AMW_ESC(title)}</name>\n`
    + `  <elements>\n${elXml.join('\n')}\n  </elements>\n`
    + `  <relationships>\n${relXml.join('\n')}\n  </relationships>\n`
    + orgXml
    + propDefsXml
    + `  <views>\n    <diagrams>\n${viewXml.join('\n')}\n    </diagrams>\n  </views>\n`
    + `</model>\n`;
}

export { writeArchimateXml };
