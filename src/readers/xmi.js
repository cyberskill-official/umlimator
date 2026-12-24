const XMR_LIMIT = 4 << 20;

// characters XML 1.0 cannot hold (as XML_BADS in src/core/text.js): a reference to one, or a lone surrogate, reads U+FFFD
const XMR_BADS = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu;

function xmrDecodeXml(s) {
  return String(s ?? '').replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (all, e) => {
    if (e === 'amp') return '&';
    if (e === 'lt') return '<';
    if (e === 'gt') return '>';
    if (e === 'quot') return '"';
    if (e === 'apos') return "'";
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD';
  }).replace(XMR_BADS, '\uFFFD');
}

function xmrParseAttrs(str) {
  const attrs = Object.create(null);
  const re = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(str))) attrs[m[1]] = xmrDecodeXml(m[2] ?? m[3] ?? '');
  return attrs;
}

function xmrParseXml(xml) {
  const root = { tag: '#root', attrs: Object.create(null), children: [], text: '' };
  const stack = [root], open = new Map();
  let i = 0;
  const n = xml.length;
  while (i < n) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) { stack[stack.length - 1].text += xmrDecodeXml(xml.slice(i)); break; }
    if (lt > i) stack[stack.length - 1].text += xmrDecodeXml(xml.slice(i, lt));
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
    const el = { tag, attrs: xmrParseAttrs(attrStr), children: [], text: '' };
    stack[stack.length - 1].children.push(el);
    if (!selfClose && tag) { stack.push(el); open.set(tag, (open.get(tag) || 0) + 1); }
    i = end + 1;
  }
  return root;
}

const xmrXmiType = el => el.attrs['xmi:type'] || el.attrs.type || '';
// a <type href="..."/> (or xmi:idref) child's type: the text after the "#" of a same-file reference ("#int", as the XMI
// writer writes a type no element is, whole even when it holds a "#"), else after the last "#" (a library's
// PrimitiveTypes.xmi#Integer)
const xmrTypeRef = el => { const h = el.attrs.href || el.attrs['xmi:idref']; return h.startsWith('#') ? h.slice(1) : h.split('#').pop(); };
const xmrXmiId = el => el.attrs['xmi:id'] || el.attrs.id || '';
const xmrLocal = tag => { const idx = tag.indexOf(':'); return idx < 0 ? tag : tag.slice(idx + 1); };

function xmrWalk(el, fn) {
  const st = [el];
  while (st.length) {
    const cur = st.pop();
    fn(cur);
    for (let k = cur.children.length - 1; k >= 0; k--) st.push(cur.children[k]);
  }
}

const readXmi = xml => xmrRead(xml, false);
// asClasses: the use cases a classifier holds are left out, for a file that is a class or a component model (see below)
function xmrRead(xml, asClasses) {
  const report = [];
  const empty = () => ({ model: { schemaVersion: 2, root: 'xmi-class', nodes: [], edges: [], views: [{ id: 'xmi-class', diagram: 'uml.class', nodeIds: [] }] }, report });
  if (typeof xml !== 'string' || !xml.trim()) {
    report.push({ line: '', status: 'skipped', message: 'not XMI XML: nothing read' });
    return empty();
  }
  if (xml.length > XMR_LIMIT) {
    report.push({ line: '', status: 'skipped', message: `over ${XMR_LIMIT} characters: nothing read` });
    return empty();
  }
  try {
    const doc = xmrParseXml(xml);
    let modelEl = null;
    xmrWalk(doc, el => {
      if (!modelEl && (el.tag === 'uml:Model' || xmrXmiType(el) === 'uml:Model' || xmrLocal(el.tag) === 'Model')) modelEl = el;
    });
    if (!modelEl) {
      report.push({ line: '', status: 'skipped', message: 'no uml:Model found in XMI' });
      return empty();
    }

    const title = modelEl.attrs.name || undefined;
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

    // Collect SysML stereotypes applied outside uml:Model
    const sysmlBlocks = new Set(), sysmlInterfaces = new Set(), sysmlConstraints = new Map(), sysmlValueTypes = new Map();
    const sysmlReqs = new Map(), sysmlEdges = new Map(), sysmlMembers = new Map();
    const sysmlPropTagMap = {
      partproperty: 'sysml.PartProperty',
      referenceproperty: 'sysml.ReferenceProperty',
      valueproperty: 'sysml.ValueProperty',
      constraintproperty: 'sysml.ConstraintProperty',
      constraintparameter: 'sysml.ConstraintParameter',
      flowproperty: 'sysml.FlowProperty',
    };
    const readMult = el => {
      const loEl = el.children.find(c => xmrLocal(c.tag) === 'lowerValue');
      const hiEl = el.children.find(c => xmrLocal(c.tag) === 'upperValue');
      const lo = loEl && loEl.attrs.value != null ? String(loEl.attrs.value) : null;
      const hi = hiEl && hiEl.attrs.value != null ? String(hiEl.attrs.value) : null;
      if (lo == null && hi == null) return undefined;
      if (lo != null && hi != null) return lo === hi ? lo : `${lo}..${hi}`;
      return hi ?? lo;
    };

    xmrWalk(doc, el => {
      const tag = el.tag;
      if (/^sysml:Block$/i.test(tag) && el.attrs.base_Class) sysmlBlocks.add(el.attrs.base_Class);
      else if (/^sysml:InterfaceBlock$/i.test(tag) && el.attrs.base_Class) sysmlInterfaces.add(el.attrs.base_Class);
      else if (/^sysml:ConstraintBlock$/i.test(tag) && el.attrs.base_Class) {
        sysmlConstraints.set(el.attrs.base_Class, { constraint: el.attrs.constraint || '' });
      } else if (/^sysml:ValueType$/i.test(tag)) {
        const ref = el.attrs.base_DataType || el.attrs.base_Class;
        if (ref) sysmlValueTypes.set(ref, { unit: el.attrs.unit || '', quantityKind: el.attrs.quantityKind || '' });
      } else if (/^sysml:Requirement$/i.test(tag) && el.attrs.base_Class) {
        sysmlReqs.set(el.attrs.base_Class, { reqId: el.attrs.id || '', text: el.attrs.text || '' });
      } else if (/^sysml:(ProxyPort|FullPort)$/i.test(tag)) {
        const ref = el.attrs.base_Port || el.attrs.base_Property;
        if (ref) sysmlMembers.set(ref, { mType: 'sysml.Port', kind: /^sysml:ProxyPort$/i.test(tag) ? 'proxy' : 'full' });
      } else if (/^sysml:([^:]+)$/i.test(tag)) {
        const shortLow = tag.split(':')[1].toLowerCase();
        if (Object.hasOwn(sysmlPropTagMap, shortLow)) {
          const ref = el.attrs.base_Property || el.attrs.base_Port || el.attrs.base_StructuralFeature;
          if (ref) sysmlMembers.set(ref, { mType: sysmlPropTagMap[shortLow], ...(el.attrs.direction ? { direction: el.attrs.direction } : {}) });
        } else if (/^sysml:(Satisfy|Verify|DeriveReqt|Refine|Copy|Trace)$/i.test(tag)) {
          const ref = el.attrs.base_Abstraction || el.attrs.base_Dependency;
          if (ref) sysmlEdges.set(ref, `sysml.${tag.split(':')[1]}`);
        }
      }
    });

    const UML_NODE_TYPES = {
      'uml:Package': 'uml.Package',
      'uml:Class': 'uml.Class',
      'uml:Interface': 'uml.Interface',
      'uml:Enumeration': 'uml.Enumeration',
      'uml:DataType': 'uml.DataType',
      'uml:PrimitiveType': 'uml.PrimitiveType',
      'uml:Component': 'uml.Component',
      'uml:Actor': 'uml.Actor',
      'uml:UseCase': 'uml.UseCase',
      'uml:State': 'uml.State',
      'uml:FinalState': 'uml.FinalState',
      'uml:Pseudostate': 'uml.Pseudostate',
    };

    const idMap = new Map(), typeNames = new Map(), nodes = [], rawEdges = [];
    const laterTypes = []; // [holder, key, ref]: a parameter's or return type="" naming an element read after it (audit R4)

    // the tags a holder's elements come under: a package's and a model's, a subject's use cases, and a class inside a
    // class as UML names it (nestedClassifier), which another tool writes where writeXmi writes packagedElement
    const OWNED = ['packagedElement', 'ownedMember', 'ownedUseCase', 'nestedClassifier'];
    const pointIds = new Map(); // an extension point's xmi:id -> the member id it is read with
    const kindOf = c => xmrXmiType(c) || (xmrLocal(c.tag) === 'ownedUseCase' ? 'uml:UseCase' : '');
    // whether a classifier holds a use case: its own, or one of a class inside it, however deep (a subject may hold a
    // subject). Worked out once for the whole file, each element after the ones inside it and with no call of itself:
    // a file may nest classes as deep as it is long, which is deeper than the stack goes
    const held = new Map();
    { const all = [], todo = [modelEl];
      while (todo.length) { const e = todo.pop(); all.push(e); for (const c of e.children) todo.push(c); }
      for (let i = all.length - 1; i >= 0; i--) { const kids = all[i].children.filter(c => OWNED.includes(xmrLocal(c.tag)));
        held.set(all[i], kids.some(c => kindOf(c) === 'uml:UseCase') || kids.some(c => kindOf(c) === 'uml:Class' && held.get(c))); } }
    const holdsUseCase = el => !asClasses && held.get(el) === true, ownCases = new Set(), holders = new Set();
    // what a holder holds is read after the holder, one level at a time from a list of the holders still open (packages
    // and subjects nest as deep as a file is long: each level was a call of itself, and a deep file read nothing)
    const visitPackaged = (top, topParent) => {
      const open = [[top, topParent, 0]];
      while (open.length) {
        const at = open[open.length - 1], el = at[0], parentId = at[1];
        if (at[2] >= el.children.length) { open.pop(); continue; }
        const ch = el.children[at[2]++];
        const loc = xmrLocal(ch.tag);
        if (!OWNED.includes(loc)) continue;
        const xt = xmrXmiType(ch) || (loc === 'ownedUseCase' ? 'uml:UseCase' : ''), rawId = xmrXmiId(ch) || ch.attrs.name;
        if (!rawId) continue;

        if (UML_NODE_TYPES[xt]) {
          const id = uniq(rawId);
          idMap.set(rawId, id);
          if (ch.attrs.name) typeNames.set(rawId, ch.attrs.name);
          let uType = UML_NODE_TYPES[xt];
          const props = {};
          if (ch.attrs.isAbstract === 'true') props.isAbstract = true;
          if (sysmlReqs.has(rawId)) {
            uType = 'sysml.Requirement';
            const r = sysmlReqs.get(rawId);
            if (r.reqId) props.reqId = r.reqId;
            if (r.text) props.text = r.text;
          } else if (sysmlInterfaces.has(rawId)) {
            uType = 'sysml.InterfaceBlock';
          } else if (sysmlConstraints.has(rawId)) {
            uType = 'sysml.ConstraintBlock';
            const c = sysmlConstraints.get(rawId);
            if (c.constraint) props.constraint = c.constraint;
          } else if (sysmlValueTypes.has(rawId)) {
            uType = 'sysml.ValueType';
            const vtInfo = sysmlValueTypes.get(rawId);
            if (vtInfo.unit) props.unit = vtInfo.unit;
            if (vtInfo.quantityKind) props.quantityKind = vtInfo.quantityKind;
          } else if (sysmlBlocks.has(rawId)) {
            uType = 'sysml.Block';
          }
          // a classifier that holds use cases is their subject: a class is read as uml.Subject, which is how writeXmi
          // writes one (its use cases inside it), and its use cases are read with it as their parent. They were not
          // read at all, and every line that ends at one went with them, with nothing in the report
          const owns = xt !== 'uml:Package' && holdsUseCase(ch);
          if (owns) holders.add(id);
          if (owns && uType === 'uml.Class') uType = 'uml.Subject';
          const members = [];
          for (const sub of ch.children) {
            const sloc = xmrLocal(sub.tag), sxt = xmrXmiType(sub);
            if (sloc === 'ownedAttribute' || sloc === 'ownedPort') {
              const rawMid = xmrXmiId(sub);
              const mid = uniq(`${id}.${sub.attrs.name || rawMid || 'attr'}`);
              const sm = rawMid ? sysmlMembers.get(rawMid) : null;
              let mType = 'uml.Property';
              if (sm) mType = sm.mType;
              else if (sxt === 'uml:Port' || sloc === 'ownedPort') mType = 'sysml.Port';
              else if (sub.attrs.aggregation === 'composite' && uType === 'sysml.Block') mType = 'sysml.PartProperty';

              const mp = {};
              if (sub.attrs.visibility) mp.visibility = sub.attrs.visibility;
              if (sm && sm.kind) mp.kind = sm.kind;
              if (sm && sm.direction) mp.direction = sm.direction;
              else if (mType === 'sysml.FlowProperty' && sub.attrs.direction) mp.direction = sub.attrs.direction;
              const mult = readMult(sub);
              if (mult != null) mp.multiplicity = mult;
              const defEl = sub.children.find(c => xmrLocal(c.tag) === 'defaultValue');
              if (defEl && defEl.attrs.value != null) mp.default = defEl.attrs.value;

              // a type="" or <type xmi:idref> or href="#id" names an element in this file: its name, also when it comes
              // later; a <type href> into another file keeps its own name, never matched to an id here; and only a ref
              // not yet resolved is looked up at the end, so a name is never read again as an id (audit R6)
              const tRef = sub.attrs.type;
              const tEl = tRef ? null : sub.children.find(c => xmrLocal(c.tag) === 'type' && (c.attrs.href || c.attrs['xmi:idref']));
              const vLocal = !tEl || (tEl.attrs.href ? tEl.attrs.href.startsWith('#') : true);
              const vRef = tEl ? xmrTypeRef(tEl) : tRef;
              if (vRef) {
                mp.valueType = vLocal ? typeNames.get(vRef) || vRef : vRef;
                if (vLocal && !typeNames.has(vRef)) laterTypes.push([mp, 'valueType', vRef]);
              }
              const isConj = sub.attrs.isConjugated === 'true';
              members.push({ id: mid, type: mType, label: sub.attrs.name || mid, ...(isConj ? { _conjugated: true } : {}), ...(Object.keys(mp).length ? { props: mp } : {}) });
            } else if (sloc === 'ownedOperation') {
              const mid = uniq(`${id}.${sub.attrs.name || xmrXmiId(sub) || 'op'}`);
              const mp = {};
              if (sub.attrs.visibility) mp.visibility = sub.attrs.visibility;
              const params = [];
              for (const pEl of sub.children) {
                if (xmrLocal(pEl.tag) !== 'ownedParameter') continue;
                const pTel = pEl.attrs.type ? null : pEl.children.find(c => xmrLocal(c.tag) === 'type' && (c.attrs.href || c.attrs['xmi:idref']));
                // a <type xmi:idref> or href="#id" naming an element in this file reads as its name, as a property's does,
                // also when the element comes later (audit R5)
                const pLocal = pTel && (pTel.attrs.href ? pTel.attrs.href.startsWith('#') : true);
                const pRef = pTel ? xmrTypeRef(pTel) : pEl.attrs.type;
                const pType = pTel && !pLocal ? pRef : typeNames.get(pRef) || pRef;
                const later = pRef && (!pTel || pLocal) && !typeNames.has(pRef);
                if (pEl.attrs.direction === 'return') { if (pType) { mp.returnType = pType; if (later) laterTypes.push([mp, 'returnType', pType]); } }
                else {
                  const prm = { name: pEl.attrs.name || 'arg', ...(pType ? { valueType: pType } : {}), ...(pEl.attrs.direction ? { direction: pEl.attrs.direction } : {}) };
                  if (later) laterTypes.push([prm, 'valueType', pType]);
                  params.push(prm);
                }
              }
              if (params.length) mp.parameters = params;
              members.push({ id: mid, type: 'uml.Operation', label: sub.attrs.name || mid, ...(Object.keys(mp).length ? { props: mp } : {}) });
            } else if (sloc === 'ownedLiteral' || sxt === 'uml:EnumerationLiteral') {
              const mid = uniq(`${id}.${sub.attrs.name || 'lit'}`);
              members.push({ id: mid, type: 'uml.EnumerationLiteral', label: sub.attrs.name || mid });
            } else if (sloc === 'generalization') {
              if (sub.attrs.general) rawEdges.push({ rawId: xmrXmiId(sub), type: 'uml.Generalization', from: rawId, to: sub.attrs.general });
            } else if (sloc === 'interfaceRealization') {
              const tgt = sub.attrs.supplier || sub.attrs.contract;
              if (tgt) rawEdges.push({ rawId: xmrXmiId(sub), type: 'uml.InterfaceRealization', from: rawId, to: tgt });
            } else if (sloc === 'include' && uType === 'uml.UseCase') {  // the including use case owns it, and names the included one
              if (sub.attrs.addition) rawEdges.push({ rawId: xmrXmiId(sub), type: 'uml.Include', from: rawId, to: sub.attrs.addition, label: sub.attrs.name });
            } else if (sloc === 'extend' && uType === 'uml.UseCase') {  // the extending use case owns it, and names the extended one
              // its extension points (an attribute of ids, or a child for each) and its condition's text
              const at = (sub.attrs.extensionLocation || '').split(/\s+/).filter(Boolean), ep = {};
              for (const c of sub.children) if (xmrLocal(c.tag) === 'extensionLocation' && (c.attrs.href || c.attrs['xmi:idref'])) at.push(xmrTypeRef(c));
              if (at.length) ep.extensionPoints = at;
              const spec = (sub.children.find(c => xmrLocal(c.tag) === 'condition') || { children: [] }).children.find(c => xmrLocal(c.tag) === 'specification');
              const said = spec && (spec.attrs.value ?? spec.attrs.body ?? (spec.children.find(c => xmrLocal(c.tag) === 'body') || {}).text);
              if (typeof said === 'string' && said.trim()) ep.condition = said.trim();
              if (sub.attrs.extendedCase) rawEdges.push({ rawId: xmrXmiId(sub), type: 'uml.Extend', from: rawId, to: sub.attrs.extendedCase, label: sub.attrs.name, ...(Object.keys(ep).length ? { props: ep } : {}) });
            } else if (sloc === 'extensionPoint' && uType === 'uml.UseCase') {
              const rawMid = xmrXmiId(sub), mid = uniq(`${id}.${sub.attrs.name || rawMid || 'point'}`);
              if (rawMid) pointIds.set(rawMid, mid);
              members.push({ id: mid, type: 'uml.ExtensionPoint', label: sub.attrs.name || mid });
            }
          }
          if (uType === 'uml.UseCase' && el !== modelEl && xmrXmiType(el) !== 'uml:Package') ownCases.add(id);
          nodes.push({
            id,
            type: uType,
            label: ch.attrs.name || id,
            ...(parentId ? { parent: parentId } : {}),
            ...(Object.keys(props).length ? { props } : {}),
            ...(members.length ? { members } : {}),
          });
          // (the use cases of another kind of classifier stand beside it: only a uml.Subject is a use case's parent)
          if (xt === 'uml:Package' || owns) open.push([ch, xt === 'uml:Package' || uType === 'uml.Subject' ? id : parentId, 0]);
          else {
            // what another classifier holds is not read (a class in a class, the actor or the comment of a subject that
            // holds no use case), and a line to one goes with it: the report says so, by the holder's name
            const left = ch.children.filter(c => OWNED.includes(xmrLocal(c.tag)) && (xmrXmiId(c) || c.attrs.name)).length;
            if (left) report.push({ line: '', status: 'skipped', message: `${ch.attrs.name || id} holds ${left} element${left === 1 ? '' : 's'} that ${left === 1 ? 'is' : 'are'} not read, with the lines to ${left === 1 ? 'it' : 'them'}: ${asClasses && held.get(ch) ? 'the file is read as a model of classes, and only a use case model is read with the use cases a class holds' : 'only a package and a class that holds a use case are read with what they hold'}` });
          }
        } else if (xt === 'uml:Association') {
          const ends = ch.children.filter(c => xmrLocal(c.tag) === 'ownedEnd' && c.attrs.type);
          if (ends.length >= 2) {
            const parseEnd = endEl => {
              const o = {};
              if (endEl.attrs.name) o.role = endEl.attrs.name;
              if (endEl.attrs.aggregation) o.aggregation = endEl.attrs.aggregation;
              if (endEl.attrs.isNavigable === 'true') o.navigable = true;
              const mult = readMult(endEl);
              if (mult != null) o.multiplicity = mult;
              return o;
            };
            const fe = parseEnd(ends[0]), te = parseEnd(ends[1]);
            const ep = Object.keys(fe).length || Object.keys(te).length ? { ends: { from: fe, to: te } } : undefined;
            rawEdges.push({ rawId, type: 'uml.Association', from: ends[0].attrs.type, to: ends[1].attrs.type, label: ch.attrs.name, ...(ep ? { props: ep } : {}) });
          }
        } else if (xt === 'uml:Dependency' || xt === 'uml:Usage' || xt === 'uml:Abstraction') {
          const from = ch.attrs.client, to = ch.attrs.supplier;
          if (from && to) {
            const type = sysmlEdges.get(rawId) || 'uml.Dependency';
            const sts = ch.attrs.stereotypes ? ch.attrs.stereotypes.split(',').filter(Boolean) : (xt === 'uml:Usage' ? ['use'] : []);
            const ep = sts.length ? { stereotypes: sts } : undefined;
            rawEdges.push({ rawId, type, from, to, label: ch.attrs.name, ...(ep ? { props: ep } : {}) });
          }
        }
      }
    };

    visitPackaged(modelEl, null);

    // Resolve type names on attributes if referenced class was parsed later
    for (const [holder, key, ref] of laterTypes) {
      if (typeNames.has(ref)) holder[key] = typeNames.get(ref);
      else if (idMap.has(ref)) { const target = nodes.find(x => x.id === idMap.get(ref)); if (target) holder[key] = target.label; }
    }
    for (const n of nodes) {
      for (const m of n.members || []) {
        if (m._conjugated) {
          if (m.props && m.props.valueType && !String(m.props.valueType).startsWith('~')) {
            m.props.valueType = `~${m.props.valueType}`;
          }
          delete m._conjugated;
        }
      }
    }

    const edges = [];
    for (const re of rawEdges) {
      const from = idMap.get(re.from), to = idMap.get(re.to);
      if (!from || !to) continue;
      if (re.type === 'uml.Extend' && re.props && re.props.extensionPoints) {  // the points by the ids their members were read with
        const pts = re.props.extensionPoints.map(x => pointIds.get(x)).filter(Boolean);
        if (pts.length) re.props.extensionPoints = pts; else delete re.props.extensionPoints;
        if (!Object.keys(re.props).length) delete re.props;
      }
      edges.push({ id: uniq(re.rawId || `${from}-${to}`), type: re.type, from, to, ...(re.label ? { label: re.label } : {}), ...(re.props ? { props: re.props } : {}) });
    }

    // when every use case is held by a classifier, the file may be a class or a component model all the same. A use case view draws
    // a classifier as a box with its name and an association as a bare line. So a file is read without its use cases, and the report
    // says so, when a classifier that holds none has a member, or two classifiers are joined by a dependency or by an association
    // with something at an end (a diamond, a multiplicity, a role, an arrow). When no line ends at a use case, anything that view
    // leaves out is enough: a member of a subject, any other such line, an abstract classifier or one of another kind than a class that holds none.
    // A file that stays a use case model has these named in the report as not shown
    let unseen = '';
    if (ownCases.size && !nodes.some(n => n.type === 'uml.UseCase' && !ownCases.has(n.id))) {
      const cls = nodes.filter(n => !['uml.Actor', 'uml.UseCase', 'uml.Package'].includes(n.type)), ids = new Set(cls.map(n => n.id)), joins = e => ids.has(e.from) && ids.has(e.to);
      const listed = cls.filter(n => (n.members || []).length), odd = cls.filter(n => (n.props || {}).isAbstract || (n.type !== 'uml.Class' && !holders.has(n.id)));
      const hidden = edges.filter(e => !['uml.Association', 'uml.Generalization', 'uml.Include', 'uml.Extend'].includes(e.type));
      const toCase = e => ownCases.has(e.from) || ownCases.has(e.to), ended = edges.filter(e => e.type === 'uml.Association' && !toCase(e) && Object.values((e.props || {}).ends || {}).some(o => o.role || o.navigable || o.multiplicity != null || (o.aggregation && o.aggregation !== 'none')));
      if (ended.some(joins) || hidden.some(joins) || listed.some(n => !holders.has(n.id))
        || (listed.length || hidden.length || odd.length || ended.length) && !edges.some(toCase)) return xmrRead(xml, true);
      const names = ns => ns.slice(0, 5).map(n => n.label).join(', ') + (ns.length > 5 ? ` and ${ns.length - 5} more` : '');
      unseen = [listed.length ? `the members of ${names(listed)}` : '', hidden.length ? `${hidden.length} dependenc${hidden.length === 1 ? 'y' : 'ies'}` : '', ended.length ? `what ${ended.length} association${ended.length === 1 ? ' has at its' : 's have at their'} ends` : '', odd.length ? `that ${names(odd)} ${odd.length === 1 ? 'is' : 'are'} abstract or no class` : ''].filter(Boolean).join('; '); }

    const hasSysml = nodes.some(n => n.type.startsWith('sysml.')) || edges.some(e => e.type.startsWith('sysml.'));
    const diagram = hasSysml && nodes.some(n => n.type === 'sysml.Requirement') ? 'sysml.requirement'
      : hasSysml ? 'sysml.block-definition'
      : nodes.some(n => n.type === 'uml.UseCase') ? 'uml.use-case'
      : nodes.some(n => n.type === 'uml.Component') ? 'uml.component'
      : 'uml.class';
    if (unseen && diagram === 'uml.use-case') report.push({ line: '', status: 'weakened', message: `the file is read as a use case model, and its view does not show ${unseen}` });
    const vid = uniq(diagram === 'uml.class' ? 'xmi-class' : 'xmi-diagram');
    const rootPkgs = diagram === 'sysml.block-definition' ? nodes.filter(n => n.type === 'uml.Package' && !n.parent) : [];
    const subjectPkg = rootPkgs.length === 1 && nodes.some(n => n.parent === rootPkgs[0].id) ? rootPkgs[0].id : undefined;
    const shownNodeIds = subjectPkg ? nodes.filter(n => n.id !== subjectPkg).map(n => n.id) : nodes.map(n => n.id);
    return {
      model: {
        schemaVersion: 2,
        ...(title ? { title } : {}),
        root: vid,
        nodes,
        edges,
        views: [{ id: vid, diagram, ...(title ? { title } : {}), ...(subjectPkg ? { subject: subjectPkg } : {}), nodeIds: shownNodeIds }],
      },
      report,
    };
  } catch (e) {
    report.push({ line: '', status: 'skipped', message: `XMI parse error (${e && e.message || e})` });
    return empty();
  }
}

export { readXmi };
