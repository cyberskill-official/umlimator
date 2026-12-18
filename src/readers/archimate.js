const AMR_LIMIT = 4 << 20;

// characters XML 1.0 cannot hold (as XML_BADS in src/core/text.js): a reference to one, or a lone surrogate, reads U+FFFD
const AMR_BADS = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu;

function amrDecodeXml(s) {
  return String(s ?? '').replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (all, e) => {
    if (e === 'amp') return '&';
    if (e === 'lt') return '<';
    if (e === 'gt') return '>';
    if (e === 'quot') return '"';
    if (e === 'apos') return "'";
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD';
  }).replace(AMR_BADS, '\uFFFD');
}

function amrParseAttrs(str) {
  const attrs = Object.create(null);
  const re = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(str))) attrs[m[1]] = amrDecodeXml(m[2] ?? m[3] ?? '');
  return attrs;
}

function amrParseXml(xml) {
  const root = { tag: '#root', attrs: Object.create(null), children: [], text: '' };
  const stack = [root], open = new Map();
  let i = 0;
  const n = xml.length;
  while (i < n) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) { stack[stack.length - 1].text += amrDecodeXml(xml.slice(i)); break; }
    if (lt > i) stack[stack.length - 1].text += amrDecodeXml(xml.slice(i, lt));
    if (xml.startsWith('<!--', lt)) { const end = xml.indexOf('-->', lt + 4); i = end < 0 ? n : end + 3; continue; }
    if (xml.startsWith('<![CDATA[', lt)) { const end = xml.indexOf(']]>', lt + 9); stack[stack.length - 1].text += end < 0 ? xml.slice(lt + 9) : xml.slice(lt + 9, end); i = end < 0 ? n : end + 3; continue; }
    if (xml.startsWith('<?', lt) || xml.startsWith('<!', lt)) { const end = xml.indexOf('>', lt + 2); i = end < 0 ? n : end + 1; continue; }
    if (xml.startsWith('</', lt)) {
      const end = xml.indexOf('>', lt + 2);
      if (end < 0) break;
      const tag = xml.slice(lt + 2, end).trim();
      // a close tag no open element names is skipped without a scan of the stack (per-tag counts of the open elements)
      if (open.get(tag)) {
        let k = stack.length - 1;
        while (k >= 1 && stack[k].tag !== tag) k--;
        for (let j = stack.length - 1; j >= k; j--) open.set(stack[j].tag, open.get(stack[j].tag) - 1);
        stack.length = k;
      }
      i = end + 1;
      continue;
    }
    let end = lt + 1, q = '';
    while (end < n) {
      const c = xml[end];
      if (q) { if (c === q) q = ''; }
      else if (c === '"' || c === "'") q = c;
      else if (c === '>') break;
      end++;
    }
    if (end >= n) break;
    const raw = xml.slice(lt + 1, end), selfClose = raw.endsWith('/'), body = selfClose ? raw.slice(0, -1).trim() : raw.trim();
    const sp = body.search(/[\s/]/), tag = sp < 0 ? body : body.slice(0, sp), attrStr = sp < 0 ? '' : body.slice(sp);
    const el = { tag, attrs: amrParseAttrs(attrStr), children: [], text: '' };
    stack[stack.length - 1].children.push(el);
    if (!selfClose && tag) { stack.push(el); open.set(tag, (open.get(tag) || 0) + 1); }
    i = end + 1;
  }
  return root;
}

const amrLocal = tag => { const idx = tag.indexOf(':'); return idx < 0 ? tag : tag.slice(idx + 1); };

function amrFindAll(el, localName, out = []) {
  const st = [el];
  while (st.length) {
    const cur = st.pop();
    if (amrLocal(cur.tag) === localName) out.push(cur);
    for (let k = cur.children.length - 1; k >= 0; k--) st.push(cur.children[k]);
  }
  return out;
}

function amrChildText(el, localName) {
  const ch = el.children.find(c => amrLocal(c.tag) === localName);
  return ch ? ch.text.trim() : '';
}

const AMR_KNOWN_ELEMS = new Set([
  'Stakeholder', 'Driver', 'Goal', 'Requirement', 'Constraint',
  'Capability', 'ValueStream', 'CourseOfAction', 'Resource',
  'BusinessActor', 'BusinessRole', 'BusinessProcess', 'BusinessService', 'BusinessObject',
  'ApplicationComponent', 'ApplicationService', 'ApplicationInterface', 'DataObject',
  'Node', 'Device', 'SystemSoftware', 'TechnologyService', 'Artifact',
  'Equipment', 'Facility', 'Grouping', 'Location',
]);

const AMR_ELEM_ALIASES = {
  Outcome: 'ea.Goal',
  Principle: 'ea.Constraint',
  Meaning: 'ea.Driver',
  Value: 'ea.Goal',
  Assessment: 'ea.Driver',
  Contract: 'ea.BusinessObject',
  Representation: 'ea.BusinessObject',
  Product: 'ea.BusinessService',
  BusinessFunction: 'ea.BusinessProcess',
  BusinessInteraction: 'ea.BusinessProcess',
  BusinessEvent: 'ea.BusinessProcess',
  BusinessCollaboration: 'ea.BusinessActor',
  ApplicationFunction: 'ea.ApplicationComponent',
  ApplicationInteraction: 'ea.ApplicationComponent',
  ApplicationProcess: 'ea.ApplicationComponent',
  ApplicationEvent: 'ea.ApplicationService',
  ApplicationCollaboration: 'ea.ApplicationComponent',
  TechnologyFunction: 'ea.Node',
  TechnologyProcess: 'ea.Node',
  TechnologyInteraction: 'ea.Node',
  TechnologyInterface: 'ea.TechnologyService',
  TechnologyCollaboration: 'ea.Node',
  TechnologyEvent: 'ea.TechnologyService',
  Path: 'ea.Node',
  CommunicationNetwork: 'ea.Node',
  DistributionNetwork: 'ea.Facility',
  Material: 'ea.Equipment',
  WorkPackage: 'ea.CourseOfAction',
  Deliverable: 'ea.Artifact',
  ImplementationEvent: 'ea.CourseOfAction',
  Plateau: 'ea.Grouping',
  Gap: 'ea.Constraint',
  Junction: 'ea.Grouping',
  AndJunction: 'ea.Grouping',
  OrJunction: 'ea.Grouping',
};

const AMR_KNOWN_RELS = new Set([
  'Serving', 'Realization', 'Assignment', 'Composition', 'Aggregation',
  'Access', 'Flow', 'Triggering', 'Influence', 'Association',
]);

const AMR_REL_ALIASES = {
  Realisation: 'ea.Realization',
  Specialization: 'ea.Realization',
  Specialisation: 'ea.Realization',
  UsedBy: 'ea.Serving',
};

function amrLayerOf(xsiType) {
  const t = String(xsiType || '').replace(/^.*:/, '');
  if (/^(Resource|Capability|ValueStream|CourseOfAction)$/i.test(t)) return 'strategy';
  if (/^(Business|Contract|Representation|Product)/i.test(t)) return 'business';
  if (/^(Application|DataObject)/i.test(t)) return 'application';
  if (/^(Node|Device|SystemSoftware|Technology|Path|CommunicationNetwork|Artifact)/i.test(t)) return 'technology';
  if (/^(Equipment|Facility|DistributionNetwork|Material)/i.test(t)) return 'physical';
  if (/^(Stakeholder|Driver|Assessment|Goal|Outcome|Principle|Requirement|Constraint|Meaning|Value)/i.test(t)) return 'motivation';
  if (/^(WorkPackage|Deliverable|ImplementationEvent|Plateau|Gap)/i.test(t)) return 'implementation';
  return 'composite';
}

function readArchimateXml(xml) {
  const report = [];
  const empty = () => ({ model: { schemaVersion: 2, root: 'archimate-1', nodes: [], edges: [], views: [{ id: 'archimate-1', diagram: 'ea.archimate', nodeIds: [] }] }, report });
  if (typeof xml !== 'string' || !xml.trim()) {
    report.push({ line: '', status: 'skipped', message: 'not ArchiMate XML: nothing read' });
    return empty();
  }
  if (xml.length > AMR_LIMIT) {
    report.push({ line: '', status: 'skipped', message: `over ${AMR_LIMIT} characters: nothing read` });
    return empty();
  }
  try {
    const doc = amrParseXml(xml);
    const modelEl = amrFindAll(doc, 'model')[0];
    if (!modelEl) {
      report.push({ line: '', status: 'skipped', message: 'no <model> element in ArchiMate XML' });
      return empty();
    }
    const title = amrChildText(modelEl, 'name') || modelEl.attrs.name || undefined;
    const cleanId = raw => String(raw || '').replace(/->+/g, '-') || 'el';
    const usedIds = new Set();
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

    const propDefNames = new Map();
    for (const pd of amrFindAll(modelEl, 'propertyDefinition')) {
      const pid = pd.attrs.identifier || pd.attrs.id;
      const nm = amrChildText(pd, 'name') || pd.attrs.name;
      if (pid && nm) propDefNames.set(pid, nm);
    }

    const idMap = new Map(), nodeById = new Map(), nodes = [], edges = [];
    for (const el of amrFindAll(modelEl, 'element')) {
      const rawId = el.attrs.identifier || el.attrs.id;
      if (!rawId) continue;
      const id = uniq(rawId);
      idMap.set(rawId, id);
      const xsi = el.attrs['xsi:type'] || el.attrs.type || 'Grouping';
      const elemType = xsi.replace(/^.*:/, '');
      const uType = AMR_KNOWN_ELEMS.has(elemType)
        ? `ea.${elemType}`
        : (AMR_ELEM_ALIASES[elemType] || 'ea.ApplicationComponent');
      const label = amrChildText(el, 'name') || id;
      const docText = amrChildText(el, 'documentation');
      let stereotype = '';
      for (const propEl of amrFindAll(el, 'property')) {
        const ref = propEl.attrs.propertyDefinitionRef;
        const pName = (propDefNames.get(ref) || ref || '').toLowerCase();
        if (pName === 'stereotype' || pName === 'prop-stereotype') {
          stereotype = amrChildText(propEl, 'value');
        }
      }
      const layer = amrLayerOf(elemType);
      const node = {
        id,
        type: uType,
        label,
        props: {
          layer,
          elementType: elemType,
          ...(stereotype ? { stereotype } : {}),
          ...(docText ? { documentation: docText } : {}),
        },
      };
      nodes.push(node);
      nodeById.set(id, node);
    }

    // Reconstruct parent hierarchy from <organizations> items
    const orgEls = amrFindAll(modelEl, 'organizations');
    const walkOrg = (el, parentId) => {
      for (const ch of el.children) {
        if (ch.tag.replace(/^.*:/, '') !== 'item') continue;
        const ref = ch.attrs.identifierRef;
        const nid = ref ? idMap.get(ref) : null;
        if (nid && parentId && nid !== parentId && nodeById.has(nid)) {
          nodeById.get(nid).parent = parentId;
        }
        walkOrg(ch, nid || parentId);
      }
    };
    for (const org of orgEls) walkOrg(org, null);

    for (const rel of amrFindAll(modelEl, 'relationship')) {
      const rawId = rel.attrs.identifier || rel.attrs.id;
      const from = idMap.get(rel.attrs.source), to = idMap.get(rel.attrs.target);
      if (!from || !to) {
        report.push({ line: rawId || '', status: 'skipped', message: `relationship ${rawId || ''} has missing source/target` });
        continue;
      }
      const id = uniq(rawId || `${from}-${to}`);
      const xsi = rel.attrs['xsi:type'] || rel.attrs.type || 'Association';
      const relType = xsi.replace(/^.*:/, '');
      const relBase = relType.replace(/Relationship$/, '');
      const uRelType = AMR_KNOWN_RELS.has(relBase)
        ? `ea.${relBase}`
        : (AMR_REL_ALIASES[relBase] || 'ea.Association');
      const label = amrChildText(rel, 'name');
      edges.push({
        id,
        type: uRelType,
        from,
        to,
        ...(label ? { label } : {}),
        props: { relationType: relType },
      });
    }

    const views = [];
    const viewEls = amrFindAll(modelEl, 'view');
    for (let vi = 0; vi < viewEls.length; vi++) {
      const vEl = viewEls[vi];
      const vid = uniq(vEl.attrs.identifier || vEl.attrs.id || `archimate-${vi + 1}`);
      const vTitle = amrChildText(vEl, 'name') || vEl.attrs.name || title;
      const nodeIds = [], seenShown = new Set(), layout = Object.create(null), pins = Object.create(null), occupied = new Map();
      // the first free row at or below the asked one in its column: per column, each taken row points past itself (with path
      // compression), the same slots a row-by-row probe finds without its quadratic cost
      const allocSlot = (x, y) => {
        const col = Math.max(0, Math.round(x / 200));
        let row = Math.max(0, Math.round(y / 120));
        let next = occupied.get(col);
        if (!next) occupied.set(col, (next = new Map()));
        const seen = [];
        while (next.has(row)) { seen.push(row); row = next.get(row); }
        for (const r of seen) next.set(r, row + 1);
        next.set(row, row + 1);
        return [col, row];
      };
      const walkViewNodes = (el, parentNid) => {
        for (const ch of el.children) {
          if (ch.tag.replace(/^.*:/, '') !== 'node') continue;
          const ref = ch.attrs.elementRef;
          const nid = ref ? idMap.get(ref) : null;
          if (nid) {
            if (parentNid && nid !== parentNid && nodeById.has(nid) && !nodeById.get(nid).parent) {
              nodeById.get(nid).parent = parentNid;
            }
            if (!seenShown.has(nid)) {
              seenShown.add(nid);
              nodeIds.push(nid);
            }
            const x = Number(ch.attrs.x), y = Number(ch.attrs.y), w = Number(ch.attrs.w), h = Number(ch.attrs.h);
            if (Number.isFinite(x) && Number.isFinite(y)) {
              pins[nid] = { x, y, ...(Number.isFinite(w) ? { w } : {}), ...(Number.isFinite(h) ? { h } : {}) };
              layout[nid] = allocSlot(x, y);
            }
          }
          walkViewNodes(ch, nid || parentNid);
        }
      };
      walkViewNodes(vEl, null);
      views.push({
        id: vid,
        diagram: 'ea.archimate',
        ...(vTitle ? { title: vTitle } : {}),
        nodeIds: nodeIds.length ? nodeIds : nodes.map(n => n.id),
        ...(Object.keys(layout).length ? { layout } : {}),
        ...(Object.keys(pins).length ? { ext: { archimate: { pins } } } : {}),
      });
    }

    if (!views.length) {
      views.push({ id: 'archimate-1', diagram: 'ea.archimate', ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id) });
    }
    return {
      model: {
        schemaVersion: 2,
        ...(title ? { title } : {}),
        root: views[0].id,
        nodes,
        edges,
        views,
      },
      report,
    };
  } catch (e) {
    report.push({ line: '', status: 'skipped', message: `ArchiMate XML parse error (${e && e.message || e})` });
    return empty();
  }
}

export { readArchimateXml };
