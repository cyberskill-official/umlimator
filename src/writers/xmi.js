const XMW_STR = s => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : '');
// characters XML 1.0 cannot hold (as XML_BADS in src/core/text.js) become U+FFFD
const XMW_BADS = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu;
// an attribute value: a line break or tab is written as its character reference, which a parser keeps (written as is,
// attribute-value normalization would read it as a space)
const XMW_ESC = s => XMW_STR(s).replace(XMW_BADS, '\uFFFD').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  .replace(/\n/g, '&#10;').replace(/\r/g, '&#13;').replace(/\t/g, '&#9;');
// the UML primitives the OMG's PrimitiveTypes library holds, named exactly (audit R5)
const XMW_UML_PRIMITIVES = new Set(['Integer', 'String', 'Boolean', 'Real', 'UnlimitedNatural']);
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
     a suffix where that is taken (as the ArchiMate writer's). The same id is written the same at every reference. Each
     xmi:id is written once: an element whose id another element already holds, and every id derived from another
     (a parameter's -p0, -ret, a default's -def, an end's -e1, a stereotype's st-), takes the next free "-2", "-3"... */
  const xidOf = new Map(), xidUsed = new Set();
  const rawIds = [m.root || 'model'];
  for (const n of nodeById.values()) { rawIds.push(n.id); for (const mem of arr(n.members)) if (mem && typeof mem === 'object') rawIds.push(mem.id); }
  for (const e of edges) rawIds.push(XMW_STR(e.id) || `${XMW_STR(e.from)}-${XMW_STR(e.to)}`);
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
  const defined = new Set();
  // a fresh xmi:id: base when no element holds it and no model id names it, else base-2, base-3...
  const FRESH = base => {
    let out = base, k = 2;
    while (xidUsed.has(out) || defined.has(out)) out = `${base}-${k++}`;
    xidUsed.add(out); defined.add(out);
    return out;
  };
  // the xmi:id an element is written with: its id's, unless an element written before holds that one
  const DEF = raw => {
    const x = XID(raw);
    if (!defined.has(x)) { defined.add(x); return x; }
    return FRESH(x);
  };
  // the xmi:id of an element with no id, from the fallback its place gives (A.m0, gen-0): as is when an NCName, else "id-"
  // and its letters, the next free "-2", "-3"... where that is taken
  const POS = raw => FRESH(XMW_NCNAME.test(raw) ? raw : `id-${raw.replace(/[^\w.-]/g, '_')}`);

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

  const gensByFrom = new Map(), realsByFrom = new Map(), usesByFrom = new Map(), extraEdges = [];
  const useCase = id => (nodeById.get(id) || {}).type === 'uml.UseCase';
  // the extension points that are written: an extend's extensionLocation names these and nothing else, so the file holds
  // no reference to an element it does not hold, nor one to an element of another kind
  const points = new Set(nodes.flatMap(n => arr(n.members)).filter(mem => mem && typeof mem === 'object' && mem.type === 'uml.ExtensionPoint' && XMW_STR(mem.id)).map(mem => mem.id));
  for (const e of edges) {
    if (e.type === 'uml.Generalization') {
      if (!gensByFrom.has(e.from)) gensByFrom.set(e.from, []);
      gensByFrom.get(e.from).push(e);
    } else if (e.type === 'uml.InterfaceRealization') {
      if (!realsByFrom.has(e.from)) realsByFrom.set(e.from, []);
      realsByFrom.get(e.from).push(e);
    } else if ((e.type === 'uml.Include' || e.type === 'uml.Extend') && useCase(e.from) && useCase(e.to)) {
      // an include and an extend are the including and the extending use case's own, as UML owns them: written as an
      // association they were read back as one between two use cases, which the use case diagram's rule refuses
      if (!usesByFrom.has(e.from)) usesByFrom.set(e.from, []);
      usesByFrom.get(e.from).push(e);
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
  // TOP: the key of the nodes with no parent written. No id can equal it: under '' a node whose id is '' was its own child,
  // and the walk of emitNode, which keeps a list where it once called itself, never ended
  const TOP = Symbol('top'), childrenOf = new Map();
  for (const n of nodes) {
    // a parent the view lists but no node has is no parent: filed under it, the node was never written
    const p = n.parent && exportSet.has(n.parent) && nodeById.has(n.parent) && !onCycle.has(n.id) ? n.parent : TOP;
    if (!childrenOf.has(p)) childrenOf.set(p, []);
    childrenOf.get(p).push(n);
  }

  // the nodes first, so an edge or member that shares a node's id never takes the id the edges point at
  const nodeX = new Map();
  for (const n of nodes) nodeX.set(n, DEF(n.id));
  /* a member's type (valueType, a parameter's, returnType): type="" is an IDREF, so it names an element only when the
     type is one this file writes, by its id, else by a label no other written node has; any other type (int, String) is
     a <type href="#..."/> child, which the reader reads back as the text after "#" (audit R4) */
  const typeNode = new Map(), byLabel = new Map();
  for (const n of nodes) {
    if (!typeNode.has(XMW_STR(n.id))) typeNode.set(XMW_STR(n.id), n);
    const l = XMW_STR(n.label);
    if (l) byLabel.set(l, byLabel.has(l) ? null : n);
  }
  const typeOf = v => {
    const t = XMW_STR(v);
    if (!t) return { attr: '', child: null };
    const n = typeNode.get(t) || byLabel.get(t);
    if (n) return { attr: ` type="${XMW_ESC(nodeX.get(n))}"`, child: null };
    // a UML primitive named exactly (Integer, not int) is the OMG's own, which the reader reads back as the same text
    if (XMW_UML_PRIMITIVES.has(t)) return { attr: '', child: `<type href="http://www.omg.org/spec/UML/20131001/PrimitiveTypes.xmi#${t}" />` };
    return { attr: '', child: `<type href="#${XMW_ESC(t)}" />` };
  };
  // an ownedParameter: self-closed, or holding its <type> child
  const param = (pad, head, ty) => (ty.child ? `${pad}<ownedParameter ${head}${ty.attr}>\n${pad}  ${ty.child}\n${pad}</ownedParameter>` : `${pad}<ownedParameter ${head}${ty.attr} />`);
  let genK = 0, realK = 0, useK = 0;
  const stereotypes = [];
  // what a node holds of its own, before the nodes inside it: its members, generalizations, realizations and includes
  const ownOf = (n, pad) => {
    const p = n.props || {};
    const nx = nodeX.get(n);
    if (n.type === 'sysml.Block') {
      stereotypes.push(`  <sysml:Block xmi:id="${FRESH(`st-${nx}`)}" base_Class="${nx}" />`);
    } else if (n.type === 'sysml.InterfaceBlock') {
      stereotypes.push(`  <sysml:InterfaceBlock xmi:id="${FRESH(`st-${nx}`)}" base_Class="${nx}" />`);
    } else if (n.type === 'sysml.ConstraintBlock') {
      const ca = p.constraint ? ` constraint="${XMW_ESC(p.constraint)}"` : '';
      stereotypes.push(`  <sysml:ConstraintBlock xmi:id="${FRESH(`st-${nx}`)}" base_Class="${nx}"${ca} />`);
    } else if (n.type === 'sysml.ValueType') {
      const ua = p.unit ? ` unit="${XMW_ESC(p.unit)}"` : '';
      const qa = p.quantityKind ? ` quantityKind="${XMW_ESC(p.quantityKind)}"` : '';
      stereotypes.push(`  <sysml:ValueType xmi:id="${FRESH(`st-${nx}`)}" base_DataType="${nx}"${ua}${qa} />`);
    } else if (n.type === 'sysml.Requirement') {
      stereotypes.push(`  <sysml:Requirement xmi:id="${FRESH(`st-${nx}`)}" base_Class="${nx}" id="${XMW_ESC(p.reqId || n.id)}" text="${XMW_ESC(p.text || '')}" />`);
    }
    const inner = [];
    for (const [mi, mem] of arr(n.members).entries()) {
      if (!mem || typeof mem !== 'object') continue;
      const mp = mem.props || {};
      // a member with no id: its owner's id and its place (A.m0)
      const mx = XMW_STR(mem.id) ? DEF(mem.id) : POS(`${XMW_STR(n.id)}.m${mi}`);
      if (mem.type === 'uml.EnumerationLiteral') {
        inner.push(`${pad}  <ownedLiteral xmi:type="uml:EnumerationLiteral" xmi:id="${mx}" name="${XMW_ESC(mem.label ?? mem.id)}" />`);
      } else if (mem.type === 'uml.ExtensionPoint') {
        inner.push(`${pad}  <extensionPoint xmi:type="uml:ExtensionPoint" xmi:id="${mx}" name="${XMW_ESC(mem.label ?? mem.id)}" />`);
      } else if (mem.type === 'uml.Operation') {
        const ps = arr(mp.parameters).filter(a => a && typeof a === 'object').map((a, pi) => param(`${pad}    `, `xmi:type="uml:Parameter" xmi:id="${FRESH(`${mx}-p${pi}`)}" name="${XMW_ESC(a.name || `p${pi}`)}"${a.direction ? ` direction="${XMW_ESC(a.direction)}"` : ''}`, typeOf(a.valueType)));
        if (mp.returnType) ps.push(param(`${pad}    `, `xmi:type="uml:Parameter" xmi:id="${FRESH(`${mx}-ret`)}" direction="return"`, typeOf(mp.returnType)));
        const vis = mp.visibility ? ` visibility="${XMW_ESC(mp.visibility)}"` : '';
        if (ps.length) inner.push(`${pad}  <ownedOperation xmi:type="uml:Operation" xmi:id="${mx}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis}>\n${ps.join('\n')}\n${pad}  </ownedOperation>`);
        else inner.push(`${pad}  <ownedOperation xmi:type="uml:Operation" xmi:id="${mx}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis} />`);
      } else if (mem.type === 'sysml.Port') {
        const vis = mp.visibility ? ` visibility="${XMW_ESC(mp.visibility)}"` : '';
        const rawVt = XMW_STR(mp.valueType);
        const conj = rawVt.startsWith('~');
        const cleanVt = conj ? rawVt.slice(1).trim() : rawVt;
        const ty = typeOf(cleanVt), vt = ty.attr;
        const conjAttr = conj ? ' isConjugated="true"' : '';
        const subEls = [...(ty.child ? [`${pad}    ${ty.child}`] : []), ...xmwMultXml(`${pad}    `, mp.multiplicity)];
        if (subEls.length) {
          inner.push(`${pad}  <ownedAttribute xmi:type="uml:Port" xmi:id="${mx}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis}${vt}${conjAttr}>\n${subEls.join('\n')}\n${pad}  </ownedAttribute>`);
        } else {
          inner.push(`${pad}  <ownedAttribute xmi:type="uml:Port" xmi:id="${mx}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis}${vt}${conjAttr} />`);
        }
        if (mp.kind === 'proxy') {
          stereotypes.push(`  <sysml:ProxyPort xmi:id="${FRESH(`st-${mx}`)}" base_Port="${mx}" />`);
        } else if (mp.kind === 'full') {
          stereotypes.push(`  <sysml:FullPort xmi:id="${FRESH(`st-${mx}`)}" base_Port="${mx}" />`);
        }
      } else {
        const vis = mp.visibility ? ` visibility="${XMW_ESC(mp.visibility)}"` : '';
        const ty = typeOf(mp.valueType), vt = ty.attr;
        const agg = mem.type === 'sysml.PartProperty' ? ' aggregation="composite"' : '';
        const subEls = [...(ty.child ? [`${pad}    ${ty.child}`] : []), ...xmwMultXml(`${pad}    `, mp.multiplicity)];
        if (mp.default != null && mp.default !== '') {
          subEls.push(`${pad}    <defaultValue xmi:type="uml:LiteralString" xmi:id="${FRESH(`${mx}-def`)}" value="${XMW_ESC(mp.default)}" />`);
        }
        if (subEls.length) {
          inner.push(`${pad}  <ownedAttribute xmi:type="uml:Property" xmi:id="${mx}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis}${agg}${vt}>\n${subEls.join('\n')}\n${pad}  </ownedAttribute>`);
        } else {
          inner.push(`${pad}  <ownedAttribute xmi:type="uml:Property" xmi:id="${mx}" name="${XMW_ESC(mem.label ?? mem.id)}"${vis}${agg}${vt} />`);
        }
        if (SYSML_PROP_STEREOTYPES.has(mem.type)) {
          const tag = mem.type.slice(6);
          const dirAttr = mem.type === 'sysml.FlowProperty' && mp.direction ? ` direction="${XMW_ESC(mp.direction)}"` : '';
          stereotypes.push(`  <sysml:${tag} xmi:id="${FRESH(`st-${mx}`)}" base_Property="${mx}"${dirAttr} />`);
        }
      }
    }
    for (const g of gensByFrom.get(n.id) || []) {
      inner.push(`${pad}  <generalization xmi:type="uml:Generalization" xmi:id="${XMW_STR(g.id) ? DEF(g.id) : POS(`gen-${genK++}`)}" general="${XID(g.to)}" />`);
    }
    for (const r of realsByFrom.get(n.id) || []) {
      inner.push(`${pad}  <interfaceRealization xmi:type="uml:InterfaceRealization" xmi:id="${XMW_STR(r.id) ? DEF(r.id) : POS(`real-${realK++}`)}" supplier="${XID(r.to)}" contract="${XID(r.to)}" />`);
    }
    for (const u of usesByFrom.get(n.id) || []) {
      const inc = u.type === 'uml.Include', ux = XMW_STR(u.id) ? DEF(u.id) : POS(`use-${useK++}`);
      const up = u.props && typeof u.props === 'object' ? u.props : {};
      // an extend names the extension points it is taken at, and holds its condition
      const at = inc ? '' : arr(up.extensionPoints).filter(x => XMW_STR(x) && points.has(x)).map(XID).join(' ');
      const cond = inc ? '' : XMW_STR(up.condition);
      const head = `${pad}  <${inc ? 'include' : 'extend'} xmi:type="uml:${inc ? 'Include' : 'Extend'}" xmi:id="${ux}"${XMW_STR(u.label) ? ` name="${XMW_ESC(u.label)}"` : ''} ${inc ? 'addition' : 'extendedCase'}="${XID(u.to)}"${at ? ` extensionLocation="${at}"` : ''}`;
      if (!cond) inner.push(`${head} />`);
      else inner.push(`${head}>\n${pad}    <condition xmi:type="uml:Constraint" xmi:id="${FRESH(`${ux}-cond`)}">\n${pad}      <specification xmi:type="uml:LiteralString" xmi:id="${FRESH(`${ux}-spec`)}" value="${XMW_ESC(cond)}" />\n${pad}    </condition>\n${pad}  </extend>`);
    }
    return inner;
  };
  const closed = (n, pad, inner) => {
    const xt = XMI_TYPES[n.type] || 'uml:Class', nx = nodeX.get(n);
    const abs = (n.props || {}).isAbstract ? ' isAbstract="true"' : '';
    if (!inner.length) return `${pad}<packagedElement xmi:type="${xt}" xmi:id="${nx}" name="${XMW_ESC(n.label ?? n.id)}"${abs} />`;
    return `${pad}<packagedElement xmi:type="${xt}" xmi:id="${nx}" name="${XMW_ESC(n.label ?? n.id)}"${abs}>\n${inner.join('\n')}\n${pad}</packagedElement>`;
  };
  // a node and all it holds, in the order a call a level wrote them (a node's own, then each node inside it), from a list
  // of the open ones: a nest is as deep as a model makes it, and a few thousand levels ended the call stack. A level is
  // two spaces further in up to a hundred levels and no further, so the text of a deep nest grows with its nodes and
  // not with their square (6000 levels were 72 MB of spaces)
  const inner2 = pad => (pad.length < 200 ? pad + '  ' : pad);
  const emitNode = (top, topPad) => {
    const open = [[top, topPad, ownOf(top, topPad), 0]];
    for (;;) {
      const at = open[open.length - 1], [n, pad, inner] = at, inside = childrenOf.get(n.id) || [];
      if (at[3] < inside.length) { const c = inside[at[3]++]; const deeper = inner2(pad); open.push([c, deeper, ownOf(c, deeper), 0]); continue; }
      const text = closed(n, pad, inner);
      open.pop();
      if (!open.length) return text;
      open[open.length - 1][2].push(text);
    }
  };

  const pkgBody = [];
  for (const n of childrenOf.get(TOP) || []) pkgBody.push(emitNode(n, '    '));
  for (const e of extraEdges) {
    const eid = XMW_STR(e.id) || `${XMW_STR(e.from)}-${XMW_STR(e.to)}`, ex = DEF(eid);
    const ep = e.props || {};
    if (typeof e.type === 'string' && e.type.startsWith('sysml.')) {
      // the stereotype's element name comes from the type: written only when it is a plain XML name
      const stTag = e.type.slice(6);
      pkgBody.push(`    <packagedElement xmi:type="uml:Abstraction" xmi:id="${ex}" client="${XID(e.from)}" supplier="${XID(e.to)}" />`);
      if (/^[A-Za-z_][\w-]*$/.test(stTag)) stereotypes.push(`  <sysml:${stTag} xmi:id="${FRESH(`st-${ex}`)}" base_Abstraction="${ex}" />`);
    } else if (e.type === 'uml.Dependency') {
      const sts = Array.isArray(ep.stereotypes) && ep.stereotypes.length ? ` stereotypes="${XMW_ESC(ep.stereotypes.join(','))}"` : '';
      const xt = Array.isArray(ep.stereotypes) && ep.stereotypes.includes('use') && ep.stereotypes.length === 1 ? 'uml:Usage' : 'uml:Dependency';
      pkgBody.push(`    <packagedElement xmi:type="${xt}" xmi:id="${ex}"${e.label ? ` name="${XMW_ESC(e.label)}"` : ''} client="${XID(e.from)}" supplier="${XID(e.to)}"${sts} />`);
    } else {
      const ends = ep.ends || {};
      const emitEnd = (idx, typeId, endObj) => {
        const eo = endObj && typeof endObj === 'object' ? endObj : {};
        const nm = eo.role ? ` name="${XMW_ESC(eo.role)}"` : '';
        const ag = eo.aggregation ? ` aggregation="${XMW_ESC(eo.aggregation)}"` : '';
        const nav = eo.navigable ? ' isNavigable="true"' : '';
        const sub = xmwMultXml('        ', eo.multiplicity);
        if (!sub.length) return `      <ownedEnd xmi:type="uml:Property" xmi:id="${FRESH(`${ex}-e${idx}`)}" type="${XID(typeId)}"${nm}${ag}${nav} />`;
        return `      <ownedEnd xmi:type="uml:Property" xmi:id="${FRESH(`${ex}-e${idx}`)}" type="${XID(typeId)}"${nm}${ag}${nav}>\n${sub.join('\n')}\n      </ownedEnd>`;
      };
      pkgBody.push(`    <packagedElement xmi:type="uml:Association" xmi:id="${ex}"${e.label ? ` name="${XMW_ESC(e.label)}"` : ''}>\n${emitEnd(1, e.from, ends.from)}\n${emitEnd(2, e.to, ends.to)}\n    </packagedElement>`);
    }
  }

  const rootX = DEF(XMW_STR(m.root) || 'model');
  return `<?xml version="1.0" encoding="UTF-8"?>\n`
    + `<xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.omg.org/spec/UML/20131001" xmlns:sysml="http://www.omg.org/spec/SysML/20150709">\n`
    + `  <uml:Model xmi:type="uml:Model" xmi:id="${rootX}" name="${XMW_ESC(title)}">\n`
    + `${pkgBody.join('\n')}\n`
    + `  </uml:Model>\n`
    + (stereotypes.length ? `${stereotypes.join('\n')}\n` : '')
    + `</xmi:XMI>\n`;
}

export { writeXmi };
