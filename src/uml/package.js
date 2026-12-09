import { elName, isGone } from '../core/model.js';
import { registerDiagramType } from '../core/registry.js';
import { CLASS_DEF, RULES, classAdd, classDefField, classOwner, classOwners, classProblems, classRename, commentConnect, describeAs, drawnLines, typeGeo } from './class.js';
import { OWNER_RULES, OWN_BOXES, PROFILE_OWNED, ownerProblems, ownersOn, umlPassMemo } from './owners.js';

/* ---------- the package diagram, uml.package (work package 2.2, notes/stage-2.md §10.2, §10.3) ----------
   Packages and the classifiers of the class diagram, drawn by the class view's code with their names only: a package holding
   what it owns that the view shows is a box (src/uml/owners.js); package imports («import», or «access» when private),
   merges («merge») and dependencies, dashed with an open arrow; comments. A view with no `edges` list draws these line
   types only. Ships in lib/umlimator-all.js only. */

// a profile application too, drawn where a view shows a package and a profile (notes/stage-6.md §14); its palette is the profile view's
const PACKAGE_LINES = ['uml.PackageImport', 'uml.PackageMerge', 'uml.Dependency', 'uml.CommentLink', 'uml.ProfileApplication'];
const PACKAGE_LOOK = { members: false, own: PACKAGE_LINES, word: 'package diagram', kinds: true };
const PACKAGE_RULES = {
  'import-ends': 'a package import or a package merge runs from a package to another package',
  'package-names': 'packages in one owner have different names',
};

// the package type's own rules (the class type's and the owners' run too): each problem { level, rule, path, message, ids }
const pkCtx = umlPassMemo(model => {
  const safeM = model && typeof model === 'object' ? model : {}, rawNodes = Array.isArray(safeM.nodes) ? safeM.nodes : [], rawEdges = Array.isArray(safeM.edges) ? safeM.edges : [];
  const nodes = rawNodes.filter(n => n && typeof n === 'object' && typeof n.id === 'string');
  const at = new Map(nodes.map(n => [n.id, n])), q = id => JSON.stringify(elName(at.get(id) || { id }));
  const taken = new Set(), viewIdx = new Map();
  rawNodes.forEach(n => { if (n && typeof n === 'object' && n.id != null) taken.add(n.id); });
  rawEdges.forEach(e => { if (e && typeof e === 'object' && e.id != null) taken.add(e.id); });
  (Array.isArray(safeM.views) ? safeM.views : []).forEach((v, i) => { if (v && typeof v === 'object' && !viewIdx.has(v)) viewIdx.set(v, i); });
  const pk = id => { const n = at.get(id); return !!(n && !isGone(n) && OWN_BOXES.includes(n.type)); }; // a profile is a package
  const checkEdge = (e, path, list) => {
    if (!e || typeof e !== 'object' || isGone(e) || (e.type !== 'uml.PackageImport' && e.type !== 'uml.PackageMerge')) return;
    if (!pk(e.from) || !pk(e.to) || e.from === e.to) list.push({ level: 'error', rule: 'import-ends', path, ids: [e.id, e.from, e.to].filter(x => x != null), message: `import-ends: ${e.id} runs from ${q(e.from)} to ${q(e.to)}: from a package to another package` });
  };
  const modelImportProbs = [];
  rawEdges.forEach((e, i) => checkEdge(e, `edges[${i}]`, modelImportProbs));
  const seen = new Map(), pkgNameProbs = []; // a profile is a package too; two profiles alone are the profile type's stereotype-names
  const nodeSet = new Set(nodes);
  rawNodes.forEach((n, i) => {
    if (!nodeSet.has(n) || isGone(n) || !OWN_BOXES.includes(n.type)) return;
    const k = (n.parent ?? '') + '\u0000' + elName(n), was = seen.get(k);
    if (was && (n.type === 'uml.Package' || was.type === 'uml.Package')) pkgNameProbs.push({ level: 'error', rule: 'package-names', path: `nodes[${i}]`, ids: [was.id, n.id], message: `package-names: ${q(n.id)} is named twice in ${n.parent != null ? q(n.parent) : 'the model'} (${was.id}, ${n.id})` });
    else seen.set(k, n);
  });
  return { taken, viewIdx, modelImportProbs, pkgNameProbs, checkEdge };
});
function packageProblems(model, view) {
  const ctx = pkCtx(model, view, 0), out = [...ctx.modelImportProbs];
  const vi = view && typeof view === 'object' && ctx.viewIdx.has(view) ? ctx.viewIdx.get(view) : -1;
  if (vi >= 0) {
    const seenV = new Set();
    (Array.isArray(view.edges) ? view.edges : []).forEach((e, j) => {
      if (e && typeof e === 'object' && typeof e.id === 'string' && !ctx.taken.has(e.id) && !seenV.has(e.id) && String(e.type || '').startsWith('uml.')) {
        seenV.add(e.id);
        ctx.checkEdge(e, `views[${vi}].edges[${j}]`, out);
      }
    });
  }
  out.push(...ctx.pkgNameProbs);
  return out;
}

// connect: a package import or merge import-ends calls an error is refused, in its words, as the profile view's (audit 38)
function packageConnect(model, view, from, to, at, line) {
  const t = line && typeof line === 'object' ? line.type : null; if (t !== 'uml.PackageImport' && t !== 'uml.PackageMerge') return commentConnect(model, view, from, to, line); // audit 44
  const ty = new Map((Array.isArray(model && model.nodes) ? model.nodes : []).filter(n => n && typeof n === 'object' && typeof n.id === 'string').map(n => [n.id, n.type]));
  const pk = id => OWN_BOXES.includes(ty.get(id)); // a profile is a package
  return pk(from) && pk(to) && from !== to ? null : { error: `A package ${t === 'uml.PackageImport' ? 'import' : 'merge'} runs from a package to another package` };
}

const PK_MOTION = (() => {
  const clamp = v => Math.max(0, Math.min(1, Number(v) || 0));
  return {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || (opts && (opts.still || opts.seekMode))) return [];
      const spd = Math.max(0.25, Math.min(4, Number(opts && opts.speed) || 1));
      const anims = [];
      [...svg.querySelectorAll('.family, .node')].slice(0, 32).forEach((el, i) => {
        if (typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(
            [{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'scale(1)' }],
            { duration: Math.max(1, Math.round(300 / spd)), delay: Math.round((i * 24) / spd), fill: 'backwards', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          ));
        } catch {}
      });
      return anims;
    },
    ambient(svg, _geo, opts) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || (opts && opts.still)) return { stop() {} };
      const spd = Math.max(0.25, Math.min(4, Number(opts && opts.speed) || 1));
      const anims = [];
      [...svg.querySelectorAll('.n-accent')].slice(0, 24).forEach((el, i) => {
        if (typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(
            [{ opacity: 1 }, { opacity: 0.58 }, { opacity: 1 }],
            { duration: Math.max(600, Math.round(2400 / spd)), delay: (i % 6) * 160, iterations: Infinity, easing: 'ease-in-out' },
          ));
        } catch {}
      });
      return { stop() { anims.forEach(a => { try { a.cancel(); } catch {} }); } };
    },
    interact(svg, _geo, targetId, active) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || targetId == null) return;
      const tid = String(targetId);
      svg.querySelectorAll('.node, .family').forEach(el => {
        const d = /** @type {SVGElement} */ (el).dataset;
        if (d && (d.id === tid || d.family === tid)) el.classList.toggle('um-wave', !!active);
      });
      svg.querySelectorAll('.edge-g').forEach(el => {
        const d = /** @type {SVGElement} */ (el).dataset;
        if (d && (d.from === tid || d.to === tid)) el.classList.toggle('um-trace-hot', !!active);
      });
    },
    scrub(svg, geo, t) {
      if (!svg || typeof svg.querySelectorAll !== 'function') return;
      const u = clamp(t), byId = (geo && geo.byId) || {};
      if (u >= 0.999) {
        svg.querySelectorAll('.family, .node, .edge-g').forEach(el => {
          if ('style' in el) { const st = /** @type {SVGElement} */ (el).style; st.opacity = ''; st.transform = ''; }
        });
        svg.querySelectorAll('.um-wave, .um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
        svg.querySelectorAll('.um-token-layer, .um-playhead-layer').forEach(el => { el.innerHTML = ''; if (typeof el.remove === 'function') el.remove(); });
        return;
      }
      const fams = [...svg.querySelectorAll('.family')];
      const fCut = Math.max(1, Math.ceil(u * Math.max(1, fams.length)));
      fams.forEach((el, idx) => {
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = idx < fCut ? '1' : '0.3';
      });
      const ordered = [...svg.querySelectorAll('.node')].sort((a, b) => {
        const na = byId[/** @type {SVGElement} */ (a).dataset?.id], nb = byId[/** @type {SVGElement} */ (b).dataset?.id];
        return ((na && na.y) || 0) - ((nb && nb.y) || 0) || ((na && na.x) || 0) - ((nb && nb.x) || 0);
      });
      const cut = Math.max(1, Math.ceil(u * Math.max(1, ordered.length)));
      ordered.forEach((el, idx) => {
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = idx < cut ? '1' : '0.22';
      });
    },
  };
})();
const PACKAGE_TYPE = registerDiagramType('uml.package', {
  untyped: 'Class', untypedAs: 'uml.Class', // an element of no type (or ""): a class, as drawn, named, edited and judged (audit 30)
  title: 'package diagram',
  elements: [['Package', 'Package'], ['Class', 'Class'], ['Interface', 'Interface'], ['Enumeration', 'Enumeration'], ['DataType', 'Data type'], ['PrimitiveType', 'Primitive type'], ['Comment', 'Comment']]
    .map(([t, label]) => ({ type: 'uml.' + t, label })),
  lines: [['PackageImport', 'Import'], ['PackageMerge', 'Merge'], ['Dependency', 'Dependency'], ['CommentLink', 'Comment link']].map(([t, label]) => ({ type: 'uml.' + t, label })),
  props: { ...CLASS_DEF.props, 'uml.PackageImport': [{ key: 'visibility', label: 'Visibility', kind: 'enum', options: ['public', 'private'] }], 'uml.PackageMerge': [] },
  rankFlip: e => e.type === 'uml.Generalization' || e.type === 'uml.InterfaceRealization',
  layout: typeGeo(PACKAGE_LOOK),
  boxes: (model, view) => ownersOn(model, view).boxes,
  owners: classOwners,
  ownerRequired: PROFILE_OWNED,
  member: { holds: () => false }, // a classifier is drawn by its name here; its members are edited in a class view
  rows: () => [], // so the PDF lists no members
  validate: (model, view) => [...classProblems(model, view), ...packageProblems(model, view), ...ownerProblems(model, view, drawnLines(model, view, PACKAGE_LINES).lines)],
  rules: { ...RULES, ...OWNER_RULES, ...PACKAGE_RULES },
  describe: describeAs(PACKAGE_LOOK),
  edits: { add: classAdd, connect: packageConnect, rename: classRename, field: classDefField, owner: classOwner },
  motion: PK_MOTION,
});

export { PACKAGE_TYPE, PACKAGE_RULES, packageProblems };
