const XMW_STR = s => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : '');
// characters XML 1.0 cannot hold (as XML_BADS in src/core/text.js) become U+FFFD
const XMW_BADS = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu;
// an attribute value: a line break or tab is written as its character reference, which a parser keeps (written as is,
// attribute-value normalization would read it as a space)
const XMW_ESC = s => XMW_STR(s).replace(XMW_BADS, '\uFFFD').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  .replace(/\n/g, '&#10;').replace(/\r/g, '&#13;').replace(/\t/g, '&#9;');
const XMW_NCNAME = /^[A-Za-z_][\w.-]*$/;

function xmwMultXml(pad, mult) {
  if (mult == null || mult === '') return [];
  const s = String(mult).trim();
  const m = /^([^.]+)\.\.(.+)$/.exec(s);
  const lo = m ? m[1] : s === '*' ? '0' : s;
  const hi = m ? m[2] : s;
  return [
    `${pad}<lowerValue xmi:type="uml:LiteralInteger" value="${XMW_ESC(lo)}" />`,
    `${pad}<upperValue xmi:type="uml:LiteralUnlimitedNatural" value="${XMW_ESC(hi)}" />`,
  ];
}

function writeXmi(model, viewId) {
  const m = model && typeof model === 'object' ? model : {};
  const arr = x => (Array.isArray(x) ? x : []);
  const views = arr(m.views).filter(v => v && typeof v === 'object');
  const view = viewId != null ? views.find(v => v.id === viewId) : views[0];
  const title = (view && view.title) || m.title || 'Model';

  const nodeById = new Map();
  for (const n of arr(m.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  const shownIds = view && Array.isArray(view.nodeIds) ? view.nodeIds : [...nodeById.keys()];
  const shownSet = new Set(shownIds);
  // Also include ancestor container nodes (e.g., uml.Package subject) when referenced via parent
  // (a walk stops at a node an earlier walk went up from: its ancestors are in already)
  const exportSet = new Set(shownSet), walked = new Set();
  for (const id of [...exportSet]) {
    let cur = nodeById.get(id);
    const seen = new Set([id]);
    while (cur && !walked.has(cur.id) && cur.parent && !seen.has(cur.parent) && nodeById.has(cur.parent)) {
      walked.add(cur.id);
      seen.add(cur.parent);
      exportSet.add(cur.parent);
      cur = nodeById.get(cur.parent);
    }
    if (cur) walked.add(cur.id);
  }
  const nodes = [...exportSet].map(id => nodeById.get(id)).filter(Boolean);
  const edges = arr(m.edges).filter(e => e && shownSet.has(e.from) && shownSet.has(e.to));

  /* xmi:id values are xs:ID, so NCNames: an id that is one is written as is; any other "id-" and its letters (others "_"),
     a suffix where that is taken (as the ArchiMate writer's). The same id is written the same at every reference. */
  const xidOf = new Map(), xidUsed = new Set();
  const rawIds = [m.root || 'model'];
  for (const n of nodeById.values()) { rawIds.push(n.id); for (const mem of arr(n.members)) if (mem && typeof mem === 'object') rawIds.push(mem.id); }
  for (const e of edges) rawIds.push(e.id || `${e.from}-${e.to}`);
  for (const r of rawIds) { const t = XMW_STR(r); if (XMW_NCNAME.test(t)) { xidOf.set(t, t); xidUsed.add(t); } }
  const XID = raw => {
    const t = XMW_STR(raw);
    if (!t) return '';
    if (xidOf.has(t)) return xidOf.get(t);
    const b = `id-${t.replace(/[^\w.-]/g, '_')}`;
    let out = b, k = 2;
    while (xidUsed.has(out)) out = `${b}-${k++}`;
    xidOf.set(t, out); xidUsed.add(out);
    return out;
  };

  const XMI_TYPES = {
    'uml.Package': 'uml:Package',
    'uml.Class': 'uml:Class',
    'uml.Interface': 'uml:Interface',
    'uml.Enumeration': 'uml:Enumeration',
    'uml.DataType': 'uml:DataType',
    'uml.PrimitiveType': 'uml:PrimitiveType',
    'uml.Component': 'uml:Component',
    'uml.Actor': 'uml:Actor',
    'uml.UseCase': 'uml:UseCase',
    'sysml.Block': 'uml:Class',
    'sysml.InterfaceBlock': 'uml:Class',
    'sysml.ConstraintBlock': 'uml:Class',
    'sysml.ValueType': 'uml:DataType',
    'sysml.Requirement': 'uml:Class',
  };

  const SYSML_PROP_STEREOTYPES = new Set([
    'sysml.PartProperty',
    'sysml.ReferenceProperty',
    'sysml.ValueProperty',
    'sysml.ConstraintProperty',
    'sysml.ConstraintParameter',
    'sysml.FlowProperty',
  ]);

  const gensByFrom = new Map(), realsByFrom = new Map(), extraEdges = [];
  for (const e of edges) {
    if (e.type === 'uml.Generalization') {
      if (!gensByFrom.has(e.from)) gensByFrom.set(e.from, []);
      gensByFrom.get(e.from).push(e);
    } else if (e.type === 'uml.InterfaceRealization') {
      if (!realsByFrom.has(e.from)) realsByFrom.set(e.from, []);
      realsByFrom.get(e.from).push(e);
    } else {
      extraEdges.push(e);
    }
  }

  // a node on a parent cycle (a holds b, b holds a, or a holds itself) is written at the top level, so every node the
  // edges name is in the file; the nodes it holds stay inside it
  // (each node walked once: a walk stops at a node an earlier walk settled, on a cycle or off one)
  const onCycle = new Set(), settled = new Set();
  for (const n of nodes) {
    const path = [], at = new Map();
    let cur = n;
    while (cur && !settled.has(cur.id) && !at.has(cur.id)) {
      at.set(cur.id, path.length); path.push(cur.id);
      cur = cur.parent && exportSet.has(cur.parent) ? nodeById.get(cur.parent) : null;
    }
    if (cur && at.has(cur.id)) for (const id of path.slice(at.get(cur.id))) onCycle.add(id);
    for (const id of path) settled.add(id);
  }
  const childrenOf = new Map();
  for (const n of nodes) {
    const p = n.parent && exportSet.has(n.parent) && !onCycle.has(n.id) ? n.parent : '';
    if (!childrenOf.has(p)) childrenOf.set(p, []);
    childrenOf.get(p).push(n);
  }

  const stereotypes = [];
  const emitNode = (n, pad) => {
    const xt = XMI_TYPES[n.type] || 'uml:Class';
    const p = n.props || {};
    if (n.type === 'sysml.Block') {
      stereotypes.push(`  <sysml:Block xmi:id="st-${XID(n.id)}" base_Class="${XID(n.id)}" />`);
    } else if (n.type === 'sysml.InterfaceBlock') {
      stereotypes.push(`  <sysml:InterfaceBlock xmi:id="st-${XID(n.id)}" base_Class="${XID(n.id)}" />`);
    } else if (n.type === 'sysml.ConstraintBlock') {
      const ca = p.constraint ? ` constraint="${XMW_ESC(p.constraint)}"` : '';
      stereotypes.push(`  <sysml:ConstraintBlock xmi:id="st-${XID(n.id)}" base_Class="${XID(n.id)}"${ca} />`);
    } else if (n.type === 'sysml.ValueType') {
      const ua = p.unit ? ` unit="${XMW_ESC(p.unit)}"` : '';
      const qa = p.quantityKind ? ` quantityKind="${XMW_ESC(p.quantityKind)}"` : '';
      stereotypes.push(`  <sysml:ValueType xmi:id="st-${XID(n.id)}" base_DataType="${XID(n.id)}"${ua}${qa} />`);
    } else if (n.type === 'sysml.Requirement') {
      stereotypes.push(`  <sysml:Requirement xmi:id="st-${XID(n.id)}" base_Class="${XID(n.id)}" id="${XMW_ESC(p.reqId || n.id)}" text="${XMW_ESC(p.text || '')}" />`);
    }
    const inner = [];
    for (const mem of arr(n.members)) {
      const mp = mem.props || {};
      if (mem.type === 'uml.EnumerationLiteral') {
        inner.push(`${pad}  <ownedLiteral xmi:type="uml:EnumerationLiteral" xmi:id="${XID(mem.id)}" name="${XMW_ESC(mem.label ?? mem.id)}" />`);
      } else if (mem.type === 'uml.Operation') {
        const ps = arr(mp.parameters).map((a, pi) => `${pad}    <ownedParameter xmi:type="uml:Parameter" xmi:id="${XID(mem.id)}-p${pi}" name="${XMW_ESC(a.name || `p${pi}`)}"${a.valueType ? ` type="${XMW_ESC(a.valueType)}"` : ''}${a.direction ? ` direction="${XMW_ESC(a.direction)}"` : ''} />`);
        if (mp.returnType) ps.push(`${pad}    <ownedParameter xmi:type="uml:Parameter" xmi:id="${XID(mem.id)}-ret" direction="return" type="${XMW_ESC(mp.returnType)}" />`);
        const vis = mp.visibility ? ` visibility="${XMW_ESC(mp.visibility)}"` : '';
        if (ps.length) inner.push(`${pad}  <ownedOperation xmi:type="uml:Operation" xmi:id="${XID(mem.id)}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis}>\n${ps.join('\n')}\n${pad}  </ownedOperation>`);
        else inner.push(`${pad}  <ownedOperation xmi:type="uml:Operation" xmi:id="${XID(mem.id)}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis} />`);
      } else if (mem.type === 'sysml.Port') {
        const vis = mp.visibility ? ` visibility="${XMW_ESC(mp.visibility)}"` : '';
        const rawVt = XMW_STR(mp.valueType);
        const conj = rawVt.startsWith('~');
        const cleanVt = conj ? rawVt.slice(1).trim() : rawVt;
        const vt = cleanVt ? ` type="${XMW_ESC(cleanVt)}"` : '';
        const conjAttr = conj ? ' isConjugated="true"' : '';
        const subEls = xmwMultXml(`${pad}    `, mp.multiplicity);
        if (subEls.length) {
          inner.push(`${pad}  <ownedAttribute xmi:type="uml:Port" xmi:id="${XID(mem.id)}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis}${vt}${conjAttr}>\n${subEls.join('\n')}\n${pad}  </ownedAttribute>`);
        } else {
          inner.push(`${pad}  <ownedAttribute xmi:type="uml:Port" xmi:id="${XID(mem.id)}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis}${vt}${conjAttr} />`);
        }
        if (mp.kind === 'proxy') {
          stereotypes.push(`  <sysml:ProxyPort xmi:id="st-${XID(mem.id)}" base_Port="${XID(mem.id)}" />`);
        } else if (mp.kind === 'full') {
          stereotypes.push(`  <sysml:FullPort xmi:id="st-${XID(mem.id)}" base_Port="${XID(mem.id)}" />`);
        }
      } else {
        const vis = mp.visibility ? ` visibility="${XMW_ESC(mp.visibility)}"` : '';
        const vt = mp.valueType ? ` type="${XMW_ESC(mp.valueType)}"` : '';
        const agg = mem.type === 'sysml.PartProperty' ? ' aggregation="composite"' : '';
        const subEls = xmwMultXml(`${pad}    `, mp.multiplicity);
        if (mp.default != null && mp.default !== '') {
          subEls.push(`${pad}    <defaultValue xmi:type="uml:LiteralString" xmi:id="${XID(mem.id)}-def" value="${XMW_ESC(mp.default)}" />`);
        }
        if (subEls.length) {
          inner.push(`${pad}  <ownedAttribute xmi:type="uml:Property" xmi:id="${XID(mem.id)}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis}${agg}${vt}>\n${subEls.join('\n')}\n${pad}  </ownedAttribute>`);
        } else {
          inner.push(`${pad}  <ownedAttribute xmi:type="uml:Property" xmi:id="${XID(mem.id)}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis}${agg}${vt} />`);
        }
        if (SYSML_PROP_STEREOTYPES.has(mem.type)) {
          const tag = mem.type.slice(6);
          const dirAttr = mem.type === 'sysml.FlowProperty' && mp.direction ? ` direction="${XMW_ESC(mp.direction)}"` : '';
          stereotypes.push(`  <sysml:${tag} xmi:id="st-${XID(mem.id)}" base_Property="${XID(mem.id)}"${dirAttr} />`);
        }
      }
    }
    for (const g of gensByFrom.get(n.id) || []) {
      inner.push(`${pad}  <generalization xmi:type="uml:Generalization" xmi:id="${XID(g.id)}" general="${XID(g.to)}" />`);
    }
    for (const r of realsByFrom.get(n.id) || []) {
      inner.push(`${pad}  <interfaceRealization xmi:type="uml:InterfaceRealization" xmi:id="${XID(r.id)}" supplier="${XID(r.to)}" contract="${XID(r.to)}" />`);
    }
    for (const c of childrenOf.get(n.id) || []) {
      inner.push(emitNode(c, pad + '  '));
    }
    const abs = p.isAbstract ? ' isAbstract="true"' : '';
    if (!inner.length) return `${pad}<packagedElement xmi:type="${xt}" xmi:id="${XID(n.id)}" name="${XMW_ESC(n.label ?? n.id)}"${abs} />`;
    return `${pad}<packagedElement xmi:type="${xt}" xmi:id="${XID(n.id)}" name="${XMW_ESC(n.label ?? n.id)}"${abs}>\n${inner.join('\n')}\n${pad}</packagedElement>`;
  };

  const pkgBody = [];
  for (const n of childrenOf.get('') || []) pkgBody.push(emitNode(n, '    '));
  for (const e of extraEdges) {
    const eid = e.id || `${e.from}-${e.to}`;
    const ep = e.props || {};
    if (typeof e.type === 'string' && e.type.startsWith('sysml.')) {
      // the stereotype's element name comes from the type: written only when it is a plain XML name
      const stTag = e.type.slice(6);
      pkgBody.push(`    <packagedElement xmi:type="uml:Abstraction" xmi:id="${XID(eid)}" client="${XID(e.from)}" supplier="${XID(e.to)}" />`);
      if (/^[A-Za-z_][\w-]*$/.test(stTag)) stereotypes.push(`  <sysml:${stTag} xmi:id="st-${XID(eid)}" base_Abstraction="${XID(eid)}" />`);
    } else if (e.type === 'uml.Dependency') {
      const sts = Array.isArray(ep.stereotypes) && ep.stereotypes.length ? ` stereotypes="${XMW_ESC(ep.stereotypes.join(','))}"` : '';
      const xt = Array.isArray(ep.stereotypes) && ep.stereotypes.includes('use') && ep.stereotypes.length === 1 ? 'uml:Usage' : 'uml:Dependency';
      pkgBody.push(`    <packagedElement xmi:type="${xt}" xmi:id="${XID(eid)}"${e.label ? ` name="${XMW_ESC(e.label)}"` : ''} client="${XID(e.from)}" supplier="${XID(e.to)}"${sts} />`);
    } else {
      const ends = ep.ends || {};
      const emitEnd = (idx, typeId, endObj) => {
        const eo = endObj && typeof endObj === 'object' ? endObj : {};
        const nm = eo.role ? ` name="${XMW_ESC(eo.role)}"` : '';
        const ag = eo.aggregation ? ` aggregation="${XMW_ESC(eo.aggregation)}"` : '';
        const nav = eo.navigable ? ' isNavigable="true"' : '';
        const sub = xmwMultXml('        ', eo.multiplicity);
        if (!sub.length) return `      <ownedEnd xmi:type="uml:Property" xmi:id="${XID(eid)}-e${idx}" type="${XID(typeId)}"${nm}${ag}${nav} />`;
        return `      <ownedEnd xmi:type="uml:Property" xmi:id="${XID(eid)}-e${idx}" type="${XID(typeId)}"${nm}${ag}${nav}>\n${sub.join('\n')}\n      </ownedEnd>`;
      };
      pkgBody.push(`    <packagedElement xmi:type="uml:Association" xmi:id="${XID(eid)}"${e.label ? ` name="${XMW_ESC(e.label)}"` : ''}>\n${emitEnd(1, e.from, ends.from)}\n${emitEnd(2, e.to, ends.to)}\n    </packagedElement>`);
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n`
    + `<xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.omg.org/spec/UML/20131001" xmlns:sysml="http://www.omg.org/spec/SysML/20150709">\n`
    + `  <uml:Model xmi:type="uml:Model" xmi:id="${XID(m.root || 'model')}" name="${XMW_ESC(title)}">\n`
    + `${pkgBody.join('\n')}\n`
    + `  </uml:Model>\n`
    + (stereotypes.length ? `${stereotypes.join('\n')}\n` : '')
    + `</xmi:XMI>\n`;
}

export { writeXmi };
