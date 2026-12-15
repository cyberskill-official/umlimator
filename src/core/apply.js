import { diagramOf, propRefs } from './registry.js';
import { copyOf, hasBadList, isTypedModel, lineNames, namesOf, listOf, jsonText, textOf } from './model.js';
/* ---------- commands: apply() and references() (work package 1.6) ----------
   apply(model, commands) runs a transaction, one command or a list run in order, on a copy of the model and returns the
   new model; the one given is never changed. A command that cannot run throws, and none of the transaction is applied.
   Undo is the model before: history() keeps those, so undo and redo give back byte-identical models (risks.md P3:
   snapshots, until a model passes 2 MB).

   The commands, each { op, ... }:
     set       { id | view, path, value }   a field of an element or a view. path: 'label', 'props.visibility', or a
                                             list of keys when a key holds a dot (['present', 'order.total', 'rows']);
                                             value undefined removes it. Through objects only; id, members, parent,
                                             from and to change by their own commands. A label set also sets what
                                             a type's refs say is `named` as the element and was (C4's instances)
     add       { element, owner?, index?, view? }  a node (no from/to), a line, or with `owner` a member, at `index`
                                             among the owner's members, else among the view's; `view` shows it there;
                                             in 'view' (not 'model'): in its edges, nodes or fragments (registry.js)
     move      { id, index, owner? }         a member to another place among its owner's members, or to a new owner
               { id, view, index }           an element or line to another place in a view's order (its nodeIds or edges)
     hide      { id, view }                  out of one view, with all the view says of it: its place, pin, present,
                                             box, tour, the view's lines to it, the story steps on that view (on
                                             the lines to it it draws no more too, audit 36); the model
                                             keeps it (risks.md E5). A line that lives only in that view goes with it
                                             (a later delete of it in the transaction is passed over, audit 32).
                                             The view's subject (or what owns it) is refused (audit 17)
     delete    { id }                        out of the model, with its members, what it owns, the lines to them, and
                                             every place that names them (references()). One already gone in the same
                                             transaction is passed over, so a selection deletes in one transaction (E2).
                                             What it held and stays goes to its nearest owner left. A type's refs:
                                             'cascade' takes what names it; 'drop' takes it out of a list; with
                                             'empties', an element whose list it empties goes too (audit 19)
     reparent  { id, parent }                a new owner by `parent`, or none with parent null
   After any command but addView, on each view a story step or tour is on: a box no longer drawn takes the Refs to it
   with it, and a card that became a drawn box has its node and badge Refs made its box's, its chip Refs dropped (audit 88, 89)
     addView   { view, index? }              a view, added to views at index (else at the end); refused when its id is
                                             a view's already, or it is not an object with a string id. Nothing else is
                                             checked: validate() says what it lacks (notes/milestone-2.md §6.2)
   An element is a node, a member, a model line or a view's own line or item with an id, or a fragment (schema version 2's
   id space). */

const isArr = x => { try { return Array.isArray(x); } catch { return false; } };
const isObj = x => { try { return x !== null && typeof x === 'object' && !Array.isArray(x); } catch { return false; } };
const arr = x => (isArr(x) ? x : []);
const arrPut = (o, k) => (isArr(o[k]) ? o[k] : (o[k] = []));
const DROP = Symbol('drop');
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']); // never a field of an element or view (risks.md M3)
// a key below the first is an own key, whatever its name (layout.constructor, present.__proto__: an id): written as
// one, never through a prototype, so no path reaches Object.prototype
const putOwn = (o, k, value) => Object.defineProperty(o, k, { value, writable: true, enumerable: true, configurable: true });
const isLine = x => isObj(x) && (x.from != null || x.to != null);
const dig = (x, path) => path.split('.').reduce((o, k) => (isObj(o) ? o[k] : undefined), x);

function eachStep(m, f) {
  arr(m.stories).forEach((s, i) => {
    if (!isObj(s)) return;
    arr(s.steps).forEach((st, j) => { if (isObj(st)) f(st, ['stories', i, 'steps', j]); });
    arr(s.chapters).forEach((c, k) => {
      if (isObj(c)) arr(c.steps).forEach((st, j) => { if (isObj(st)) f(st, ['stories', i, 'chapters', k, 'steps', j]); });
    });
  });
}

function nodeSet(m) {
  const out = new Set();
  arr(m.nodes).forEach(n => { if (isObj(n) && typeof n.id === 'string') out.add(n.id); });
  arr(m.views).forEach(v => { if (isObj(v)) arr(v.nodes).forEach(n => { if (isObj(n) && typeof n.id === 'string') out.add(n.id); }); });
  return out;
}

/* Drawn box IDs of a view, matching validate.js checkSteps() (non-empty g.families on typed views, fullBoxes on map views);
   returns null when a typed diagram's box hook throws on a hostile/partial model. */
function drawnBoxes(m, v, allNodes) {
  if (!isObj(v)) return new Set();
  const typed = isTypedModel(m) && v.diagram != null && v.diagram !== 'map';
  const T = typed ? diagramOf(v) : null;
  const mine = new Set(arr(v.nodeIds).filter(id => typeof id === 'string'));
  if (T && typeof T.boxIds === 'function') {
    try { return new Set(arr(T.boxIds(m, v)).filter(id => typeof id === 'string' && !id.includes('->'))); } catch { return null; }
  }
  if (T && typeof T.boxes === 'function') {
    let raw; try { raw = arr(T.boxes(m, v)); } catch { return null; }
    const by = new Map();
    raw.forEach(b => { if (isObj(b) && typeof b.id === 'string' && !b.id.includes('->') && !by.has(b.id)) by.set(b.id, b); });
    const full = new Set();
    for (const [id, b] of by) {
      if (arr(b.nodeIds).some(x => typeof x === 'string' && mine.has(x))) {
        for (let p = id, seen = new Set(); typeof p === 'string' && by.has(p) && !seen.has(p); p = by.get(p).parent) { seen.add(p); full.add(p); }
      }
    }
    return full;
  }
  const mBy = new Map();
  arr(v.containers).forEach(c => { if (isObj(c) && typeof c.id === 'string' && c.id && !mBy.has(c.id) && !mine.has(c.id)) mBy.set(c.id, c); });
  const full = new Set();
  arr(v.containers).forEach(c => {
    if (!isObj(c) || typeof c.id !== 'string' || mBy.get(c.id) !== c) return;
    if (arr(c.nodeIds).some(id => typeof id === 'string' && mine.has(id) && allNodes.has(id))) {
      for (let p = c.id, seen = new Set(); typeof p === 'string' && mBy.has(p) && !seen.has(p); p = mBy.get(p).parent) { seen.add(p); full.add(p); }
    }
  });
  return full;
}

function boxCheckViews(m, onlyVi, allNodes0) {
  const stepViews = new Set();
  eachStep(m, st => { if (typeof st.view === 'string') stepViews.add(st.view); });
  const views = arr(m.views);
  const targets = onlyVi != null ? (isObj(views[onlyVi]) ? [[onlyVi, views[onlyVi]]] : []) : views.map((v, i) => [i, v]);
  const want = targets.filter(([, v]) => isObj(v) && (arr(v.tour).some(x => x !== DROP) || stepViews.has(v.id)));
  if (!want.length) return [];
  const allNodes = allNodes0 || nodeSet(m);
  return want.map(([vi, v]) => [vi, v, drawnBoxes(m, v, allNodes)]);
}

const BOXY = new Set(['set', 'add', 'move', 'reparent']);

const addTouched = (touched, dList, cur) => {
  if (!isObj(cur)) return;
  let l = touched.get(dList);
  if (!l) touched.set(dList, l = []);
  l.push(cur);
};

const followTouched = (tx, m, touched) => {
  for (const [eList, objs] of touched) {
    const L = eList === m.edges ? -1 : arr(m.views).findIndex(vw => isObj(vw) && vw.edges === eList);
    if (eList === m.edges || L >= 0) tx.followList(eList, L, objs, null);
  }
};

function clearBoxChanges(m, before, tx) {
  if (!before.length) return;
  const bs = tx ? tx.ensureBox() : null;
  if (tx && tx.dirty.size && before.some(([, v]) => bs.typedInfo.has(v))) tx.compactAll();
  const allNodes = bs ? bs.allNodes : nodeSet(m);
  for (const [vi, v, beforeBoxes] of before) {
    if (!beforeBoxes) continue;
    const afterBoxes = drawnBoxes(m, v, allNodes);
    if (!afterBoxes) continue;
    const bsInfo = bs && (bs.mapInfo.get(v) || bs.typedInfo.get(v));
    if (bsInfo) bsInfo.boxes = afterBoxes;
    const lostBox = new Set(), gainBox = new Set();
    beforeBoxes.forEach(id => { if (!afterBoxes.has(id)) lostBox.add(id); });
    afterBoxes.forEach(id => { if (!beforeBoxes.has(id)) gainBox.add(id); });
    // a card that became a drawn box (a child added or reparented under it, audit 89): its card Refs on the view become
    // its box's ({ type: 'node', id } a container Ref, a badge of the card the box's), a chip of it (a verb, no box has) goes
    if (gainBox.size) {
      const gained = x => isObj(x) && (x.type === 'node' ? typeof x.id === 'string' && gainBox.has(x.id) && x.node == null && x.container == null && x.ids == null
        : (x.type === 'badge' || x.type === 'chip') && typeof x.node === 'string' && gainBox.has(x.node) && x.id == null && x.container == null && x.ids == null);
      const boxOf = x => (x.type === 'node' ? { ...x, type: 'container' } : Object.fromEntries(Object.entries(x).map(([k, y]) => [k === 'node' ? 'container' : k, y])));
      const chips = [];
      const turn = (o, k, path) => { const x = o[k]; if (!gained(x)) return; if (x.type === 'chip') chips.push({ path, kind: 'story' }); else o[k] = boxOf(x); };
      if (isArr(v.tour)) v.tour.forEach((x, j) => turn(v.tour, j, ['views', vi, 'tour', j]));
      eachStep(m, (st, at) => {
        if (st.view !== v.id) return;
        turn(st, 'select', [...at, 'select']);
        ['highlight', 'tour'].forEach(k => { if (isArr(st[k])) st[k].forEach((x, n) => turn(st[k], n, [...at, k, n])); });
      });
      if (chips.length) clear(m, chips, tx);
    }
    if (!lostBox.size) continue;
    const mineAfter = new Set(arr(v.nodeIds).filter(id => typeof id === 'string'));
    const goneBox = new Set();
    lostBox.forEach(id => { if (!mineAfter.has(id)) goneBox.add(id); });
    const isBoxRef = x => isObj(x) && ((x.type === 'container' && typeof x.id === 'string' && lostBox.has(x.id))
      || (typeof x.container === 'string' && lostBox.has(x.container)));
    const isGoneRef = x => (typeof x === 'string' && goneBox.has(x)) || (isObj(x) && ((typeof x.id === 'string' && goneBox.has(x.id))
      || (typeof x.node === 'string' && goneBox.has(x.node)) || arr(x.ids).some(y => typeof y === 'string' && goneBox.has(y))));
    const drop = x => isBoxRef(x) || isGoneRef(x);
    const found = [];
    arr(v.tour).forEach((x, j) => { if ((goneBox.size && typeof x === 'string' && goneBox.has(x)) || isBoxRef(x)) found.push({ path: ['views', vi, 'tour', j], kind: 'view' }); });
    eachStep(m, (st, at) => {
      if (st.view !== v.id) return;
      if (drop(st.select)) found.push({ path: [...at, 'select'], kind: 'story' });
      ['highlight', 'tour'].forEach(k => arr(st[k]).forEach((x, n) => { if (drop(x)) found.push({ path: [...at, k, n], kind: 'story' }); }));
      if (isObj(st.camera) && drop(st.camera.card)) found.push({ path: [...at, 'camera'], kind: 'story' });
    });
    if (found.length) clear(m, found, tx);
  }
}

/* Every element by id: { x, list, kind, owner, view } (owner: the element whose member it is; view: the view a line or
   fragment of its own lives in) */
function index(m) {
  const at = new Map(), seen = new Set(); // seen: each element walked once, so a host's member that holds its owner ends (audit 28)
  // members on a stack of its own, in the order a recursion took: thousands deep are read, never a stack overflow (audit 35)
  const put = (x0, list0, kind0, owner0, view) => { for (const s = [[x0, list0, kind0, owner0]]; s.length;) { const [x, list, kind, owner] = s.pop();
    if (!isObj(x) || typeof x.id !== 'string' || seen.has(x)) continue; seen.add(x);
    if (!at.has(x.id)) at.set(x.id, { x, list, kind, owner, view }); const ms = arr(x.members); for (let j = ms.length - 1; j >= 0; j--) if (j in ms) s.push([ms[j], x.members, 'member', x]); } };
  arr(m.nodes).forEach(n => put(n, m.nodes, 'node'));
  arr(m.edges).forEach(e => put(e, m.edges, 'edge'));
  arr(m.views).forEach(v => { if (!isObj(v)) return; arr(v.nodes).forEach(n => put(n, v.nodes, 'node', undefined, v)); // a card of one view only
    arr(v.edges).forEach(e => put(e, v.edges, 'edge', undefined, v)); arr(v.fragments).forEach(f => put(f, v.fragments, 'fragment', undefined, v));
    ['changes', 'constraints'].forEach(k => arr(isObj(v.timeline) && v.timeline[k]).forEach(c => put(c, v.timeline[k], 'time', undefined, v))); });
  return at;
}

/* Where a model names any of `ids` (a Set): [{ path, kind }], path a list of keys from the model down. Kinds: end, parent,
   part, prop, view, pin, present, override, subject, story, lens, rule. Neither the element itself nor its members are listed.
   only(viewIndex): look in those views and their story steps only (hide), else in all of the model; top: also in what
   is not a view's (its nodes and lines, lenses, rules), by default when only is not given. */
function refs(m, ids, only, top = !only) {
  const out = [], say = (path, kind) => out.push({ path, kind }), has = id => typeof id === 'string' && ids.has(id), up = new Set();
  const named = x => has(x) || isObj(x) && (has(x.id) || has(x.node) || has(x.container) || arr(x.ids).some(has));
  // a member's path is kept as a link to its owner's, { p, j }, and written out only when said; members on a stack of its own,
  // in the order a recursion took: thousands deep are read, never a stack overflow (audit 35)
  const keys = a => { const ks = []; for (; !isArr(a); a = a.p) ks.push(a.j, 'members'); return [...a, ...ks.reverse()]; };
  const element = (x0, at0, line0) => { const todo = [() => one(x0, at0, line0)]; while (todo.length) todo.pop()();
  function one(x, a, line) { if (!isObj(x) || up.has(x)) return; // line: x is a line, not a node or member that has a field named to; up: the elements x is a member of (a host's cycle ends: audit 28)
    let kp; const at = () => (kp ||= keys(a)); // written out when said only
    if (has(x.parent)) say([...at(), 'parent'], 'parent');
    if (line) ['from', 'to'].forEach(k => { if (has(x[k])) say([...at(), k], 'end');
      if (has((((x.props || {}).ends || {})[k] || {}).part)) say([...at(), 'props', 'ends', k, 'part'], 'part'); });
    Object.keys(propRefs(x.type)).forEach(p => { const v = dig(x, p), ks = p.split('.');
      if (has(v)) say([...at(), ...ks], 'prop'); else arr(v).forEach((id, j) => { if (has(id)) say([...at(), ...ks, j], 'prop'); }); });
    up.add(x); todo.push(() => up.delete(x)); const ms = arr(x.members); for (let j = ms.length - 1; j >= 0; j--) if (j in ms) todo.push(() => one(ms[j], { p: a, j }, false)); } };
  if (top) { arr(m.nodes).forEach((n, i) => element(n, ['nodes', i], false)); arr(m.edges).forEach((e, i) => element(e, ['edges', i], true)); }
  const vids = new Set(), views = new Set(arr(m.views).map(v => isObj(v) && v.id));
  arr(m.views).forEach((v, i) => { if (!isObj(v) || (only && !only(i))) return; const at = ['views', i]; vids.add(v.id);
    ['nodeIds', 'tour', 'stepIds'].forEach(k => arr(v[k]).forEach((id, j) => { if ((k === 'tour' ? named : has)(id)) say([...at, k, j], 'view'); }));
    arr(v.nodes).forEach((n, j) => element(n, [...at, 'nodes', j], false));
    arr(v.edges).forEach((e, j) => { if (has(e)) say([...at, 'edges', j], 'view'); else element(e, [...at, 'edges', j], true); });
    arr(v.fragments).forEach((f, j) => element(f, [...at, 'fragments', j], false));
    ['changes', 'constraints'].forEach(k => arr(isObj(v.timeline) && v.timeline[k]).forEach((c, j) => isObj(c) && ['lifeline', 'from', 'to'].forEach(f => { if (has(c[f])) say([...at, 'timeline', k, j, f], 'end'); })));
    [['layout', 'pin'], ['present', 'present'], ['nodeOverrides', 'override']].forEach(([k, kind]) => Object.keys(isObj(v[k]) ? v[k] : {}).forEach(id => { if (has(id)) say([...at, k, id], kind); }));
    if (has(v.subject)) say([...at, 'subject'], 'subject');
    if (top) ['parent', 'node'].forEach(k => { if (has(v[k]) && !(k === 'parent' && views.has(v[k]))) say([...at, k], 'parent'); }); // a view opened from a card (a parent that is also a view's id names that view)
    ['containers', 'lanes'].forEach(k => arr(v[k]).forEach((b, j) => arr(isObj(b) && b.nodeIds).forEach((id, n) => { if (has(id)) say([...at, k, j, 'nodeIds', n], 'view'); })));
    arr(v.intake).forEach((x, j) => { if (isObj(x) && has(x.to)) say([...at, 'intake', j], 'view'); }); });
  // a step's select and highlight: an id or a Ref (a line's Ref names several edges: it goes with any of them)
  eachStep(m, (st, at) => {
    if (only && !vids.has(st.view)) return;
    if (named(st.select)) say([...at, 'select'], 'story');
    ['highlight', 'tour'].forEach(k => arr(st[k]).forEach((id, n) => { if (named(id)) say([...at, k, n], 'story'); }));
    if (isObj(st.camera) && named(st.camera.card)) say([...at, 'camera'], 'story');
  });
  if (!top) return out;
  const picks = (sel0, at0, kind) => {
    for (let sel = sel0, at = at0; isObj(sel); sel = sel.not, at = [...at, 'not']) {
      if (has(sel.id)) say([...at, 'id'], kind);
      else arr(sel.id).forEach((id, k) => { if (has(id)) say([...at, 'id', k], kind); });
    }
  };
  arr(m.lenses).forEach((l, i) => isObj(l) && picks(l.pick, ['lenses', i, 'pick'], 'lens'));
  arr(m.rules).forEach((r, i) => isObj(r) && ['from', 'to'].forEach(k => picks(r[k], ['rules', i, k], 'rule')));
  return out;
}

/* references(model, id): where the model names an element, other than the element itself: { path, kind }, path a list of
   keys from the model down (['views', 0, 'nodeIds', 2]). A host with a store of its own deletes what apply() would. */
export function references(model, id) {
  const ids = new Set([id]);
  if (!isObj(model)) return refs({}, ids);
  if (hasBadList(model)) return refs(copyOf(model, {}), ids);
  // a host's getter or Proxy that throws: read again in a copy where each value that cannot be read is an empty object in
  // its place, so every path still names the model's own place (audit 25: the host's error was thrown)
  try { return refs(model, ids); } catch { return refs(copyOf(model, {}), ids); }
}

const get = (m, path) => path.reduce((o, k) => o[k], m);

/* takes out what refs() found: an entry of a list, a key of an object; a line without an id to what is gone goes too */
function clear(m, found, tx) {
  const drop = new Map(), out = (a, k) => { if (!drop.has(a)) drop.set(a, new Set()); drop.get(a).add(k); };
  for (const { path, kind } of found) {
    const o = get(m, path.slice(0, -1)), k = path[path.length - 1];
    if (kind === 'end') out(get(m, path.slice(0, -2)), path[path.length - 2]); // the line itself
    else if (isArr(o)) out(o, k);
    else if (kind === 'lens' || kind === 'rule') o[k] = []; // it picked what is gone: now it picks nothing, not everything
    else delete o[k];
  }
  if (tx) drop.forEach((ks, a) => { for (const k of ks) a[k] = DROP; tx.dirty.add(a); });
  else drop.forEach((ks, a) => [...ks].sort((x, y) => y - x).forEach(k => a.splice(k, 1)));
}

/* after a delete or hide: what named a line with no id ("b->c#0", a step's select or highlight) goes with the line, or
   follows it to its new name when lines before it in its list went (names0: lineNames() before). A name counts in one list:
   the model's, named where a view with no edges list is and in what is not a view's; or a view's own, named in that view */
function follow(m, names0, only) {
  names0.forEach((was, L) => {
    const where = i => (!only || only(i)) && listOf(m, i) === L, top = L < 0 && !only;
    let now;
    for (;;) { now = new Map(); namesOf(L < 0 ? m.edges : m.views[L].edges).forEach((l, k) => now.set(l, k));
      const lost = new Set([...was].filter(([, l]) => !now.has(l)).map(([k]) => k)), found = lost.size ? refs(m, lost, where, top) : [];
      if (!found.length) break; clear(m, found); } // a line to a line that went goes too, and may move the names again
    const to = new Map(); was.forEach((l, k) => { const n = now.get(l); if (n && n !== k) to.set(k, n); });
    if (!to.size) return;
    const keys = [], name = x => typeof x === 'string' ? to.get(x) ?? x : !isObj(x) ? x
      : { ...x, ...('id' in x && { id: name(x.id) }), ...('node' in x && { node: name(x.node) }), ...(isArr(x.ids) && { ids: x.ids.map(name) }) };
    for (const { path, kind } of refs(m, new Set(to.keys()), where, top)) { const o = get(m, path.slice(0, -1)), k = path[path.length - 1];
      if (['pin', 'present', 'override'].includes(kind)) keys.push([o, k]); else o[k] = name(o[k]); }
    const vs = keys.map(([o, k]) => o[k]); keys.forEach(([o, k]) => delete o[k]); keys.forEach(([o, k], i) => { o[to.get(k)] = vs[i]; }); // all at once: names may swap
  });
}

/* registry.js ownGuard's rule, kept by apply() too (audit 24): what one view alone holds (its own node, a member of one) owns
   nothing of the model's nor of another view's; it is no owner in the other views, and goes with its view's nodes */
function ownParent(at, op, id, parent, home) {
  const p = at.get(parent); if (!p || !p.view) return;
  let t = p; for (let n = 0; t && t.kind === 'member' && t.owner && n++ < at.size;) t = at.get(t.owner.id);
  if (!t || t.kind !== 'node' || p.view === home) return;
  throw new Error(`${op}: ${jsonText(parent)} lives in view ${jsonText(p.view.id)} only: ${home ? `"${id}", an element of view ${jsonText(home.id)},` : `"${id}", an element of the model,`} cannot go under it`);
}

function checkNew(x, at) { // an element to add: an object with a new id that is not positional, and its members alike
  const seen = new Set(); // on a stack of its own, in the order a recursion took (audit 35)
  for (const s = [[x, () => 'the element']]; s.length;) { const [y, what] = s.pop();
    if (!isObj(y) || typeof y.id !== 'string' || !y.id) throw new Error(`add: ${what()} needs an id`);
    if (y.id.includes('->')) throw new Error(`add: id "${y.id}" contains "->"`);
    if (at.has(y.id) || seen.has(y.id)) throw new Error(`add: id "${y.id}" is used already`);
    seen.add(y.id); if (y.members != null && !isArr(y.members)) throw new Error(`add: members of "${y.id}" is not a list`);
    if (isArr(y.members) && hasBadList(y.members)) throw new Error(`add: members of "${y.id}" is too large`);
    const ms = arr(y.members); for (let j = ms.length - 1; j >= 0; j--) if (j in ms) s.push([ms[j], () => `member ${j} of "${y.id}"`]); }
}

const namedIn = (x, ids) => (typeof x === 'string' && ids.has(x)) || (isObj(x) && ((typeof x.id === 'string' && ids.has(x.id))
  || (typeof x.node === 'string' && ids.has(x.node)) || (typeof x.container === 'string' && ids.has(x.container))
  || arr(x.ids).some(y => typeof y === 'string' && ids.has(y))));

const namedIdsOf = x => {
  if (typeof x === 'string') return [x];
  if (!isObj(x)) return [];
  const out = [];
  if (typeof x.id === 'string') out.push(x.id);
  if (typeof x.node === 'string') out.push(x.node);
  if (typeof x.container === 'string') out.push(x.container);
  arr(x.ids).forEach(y => { if (typeof y === 'string') out.push(y); });
  return out;
};

/* Incremental transaction state for multi-command apply() batches: avoids rebuilding index(), refs(), lineNames(),
   boxCheckViews(), and compacting arrays on every command while preserving single-command semantics. */
function makeTx(m) {
  const pMetaCache = new Map();
  const pMeta = type0 => {
    const k = type0 ?? '';
    if (typeof k !== 'string') return [];
    let res = pMetaCache.get(k);
    if (!res) {
      res = Object.entries(propRefs(k)).map(([p, how]) => {
        const ks = p.split('.');
        return { p, ks, cascade: /\bcascade\b/.test(how), empties: /\bempties\b/.test(how), named: /\bnamed\b/.test(how), isCovers: ks[ks.length - 1] === 'covers' };
      });
      pMetaCache.set(k, res);
    }
    return res;
  };
  const digKs = (x, ks) => { let o = x; for (let i = 0; i < ks.length; i++) { if (!isObj(o)) return undefined; o = o[ks[i]]; } return o; };
  const digParentKs = (x, ks) => { let o = x; for (let i = 0; i < ks.length - 1; i++) { if (!isObj(o)) return undefined; o = o[ks[i]]; } return isObj(o) ? o : undefined; };

  const dirty = new Set(), dupIds = new Set();
  const tx = {
    dirty, dupIds, at: null, viewById: null, viewIdx: null, viewIds: null,
    namedByTarget: null, namedDeps: null, delState: null, refIdx: null, hideState: null, posState: null, boxState: null,
  };

  const mapAdd = (map, k, v) => { let s = map.get(k); if (!s) map.set(k, s = new Set()); s.add(v); };
  const mapDel = (map, k, v) => { const s = map.get(k); if (s) { s.delete(v); if (!s.size) map.delete(k); } };

  const ensureViews = () => {
    if (tx.viewById) return;
    const byId = new Map(), vIdx = new Map(), vIds = new Set(), vs = arr(m.views);
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (!isObj(v)) continue;
      if (!vIdx.has(v)) vIdx.set(v, i);
      if (typeof v.id === 'string') vIds.add(v.id);
      if (!byId.has(v.id)) byId.set(v.id, v);
    }
    tx.viewById = byId; tx.viewIdx = vIdx; tx.viewIds = vIds;
  };

  const ensureAt = () => {
    if (tx.at) return tx.at;
    const at = new Map(), seen = new Set();
    dupIds.clear();
    const putList = (xs, kind0, view) => {
      for (let i = 0; i < xs.length; i++) {
        if (!(i in xs)) continue;
        const x0 = xs[i];
        if (x0 === DROP) continue;
        for (const s = [[x0, xs, kind0, undefined, i]]; s.length;) {
          const [x, list, kind, owner, idx] = s.pop();
          if (!isObj(x) || typeof x.id !== 'string' || seen.has(x)) continue;
          seen.add(x);
          if (!at.has(x.id)) at.set(x.id, { x, list, kind, owner, view, idx });
          else dupIds.add(x.id);
          const ms = arr(x.members);
          for (let j = ms.length - 1; j >= 0; j--) if (j in ms && ms[j] !== DROP) s.push([ms[j], x.members, 'member', x, j]);
        }
      }
    };
    putList(arr(m.nodes), 'node', undefined);
    putList(arr(m.edges), 'edge', undefined);
    arr(m.views).forEach(v => {
      if (!isObj(v)) return;
      putList(arr(v.nodes), 'node', v);
      putList(arr(v.edges), 'edge', v);
      putList(arr(v.fragments), 'fragment', v);
      ['changes', 'constraints'].forEach(k => putList(arr(isObj(v.timeline) && v.timeline[k]), 'time', v));
    });
    tx.at = at;
    return at;
  };

  const idxRef = (id, entry) => {
    const ri = tx.refIdx;
    if (entry.list && entry.ver === undefined) {
      let v = ri.arrVer.get(entry.list);
      if (!v) ri.arrVer.set(entry.list, v = 1);
      entry.ver = v;
    }
    mapAdd(ri.byId, id, entry);
  };
  const bumpArrVer = a => {
    const ri = tx.refIdx;
    if (!ri) return;
    ri.arrVer.set(a, (ri.arrVer.get(a) || 0) + 1);
    if (ri.arrMeta.has(a)) ri.staleArrs.add(a);
  };

  const compact = a => {
    if (!dirty.has(a)) return a;
    dirty.delete(a);
    let j = 0;
    for (let i = 0; i < a.length; i++) {
      if (!(i in a)) delete a[j++];
      else if (a[i] !== DROP) a[j++] = a[i];
    }
    a.length = j;
    if (tx.refIdx) bumpArrVer(a);
    if (tx.hideState && tx.hideState.vByArr.has(a)) tx.hideState.toV.delete(tx.hideState.vByArr.get(a));
    return a;
  };
  const compactAll = () => { for (const a of [...dirty]) compact(a); };
  const reset = () => {
    flushTypedBoxes(false);
    compactAll();
    tx.at = null; dupIds.clear();
    tx.viewById = null; tx.viewIdx = null; tx.viewIds = null;
    tx.namedByTarget = null; tx.namedDeps = null;
    tx.delState = null; tx.refIdx = null; tx.hideState = null; tx.posState = null; tx.boxState = null;
  };

  const indexNamedRec = r => {
    const targets = [];
    for (const pm of pMeta(r.x.type)) {
      if (!pm.named) continue;
      const t = digKs(r.x, pm.ks);
      if (typeof t === 'string') { mapAdd(tx.namedByTarget, t, r); targets.push(t); }
    }
    if (targets.length) tx.namedDeps.set(r, targets);
  };
  const unindexNamedRec = r => {
    const ts = tx.namedDeps && tx.namedDeps.get(r);
    if (!ts) return;
    for (const t of ts) mapDel(tx.namedByTarget, t, r);
    tx.namedDeps.delete(r);
  };
  const ensureNamed = () => {
    if (tx.namedByTarget) return tx.namedByTarget;
    tx.namedByTarget = new Map(); tx.namedDeps = new Map();
    for (const [, r] of ensureAt()) indexNamedRec(r);
    return tx.namedByTarget;
  };

  const indexDelProps = (k, o) => {
    const ds = tx.delState, deps = [], emps = [];
    if (o.kind === 'edge') {
      if (o.x.from != null) { mapAdd(ds.by, o.x.from, k); deps.push(o.x.from); }
      if (o.x.to != null) { mapAdd(ds.by, o.x.to, k); deps.push(o.x.to); }
    } else if (o.kind === 'time') {
      for (const f of ['lifeline', 'from', 'to']) if (o.x[f] != null) { mapAdd(ds.by, o.x[f], k); deps.push(o.x[f]); }
    }
    for (const pm of pMeta(o.x.type)) {
      if (!pm.cascade && !pm.empties) continue;
      const v = digKs(o.x, pm.ks);
      if (pm.cascade) {
        for (const d of [].concat(v)) if (d !== undefined && d !== DROP) { mapAdd(ds.by, d, k); deps.push(d); }
      }
      if (pm.empties && isArr(v) && v.some(i => i !== DROP)) {
        const rec = { k, arr: v };
        emps.push(rec);
        for (const item of v) if (item !== DROP) mapAdd(ds.emptiesByItem, item, rec);
      }
    }
    if (deps.length) ds.depsOf.set(k, deps);
    if (emps.length) ds.emptiesOf.set(k, emps);
  };
  const unindexDelProps = k => {
    const ds = tx.delState;
    const deps = ds.depsOf.get(k);
    if (deps) { for (const d of deps) mapDel(ds.by, d, k); ds.depsOf.delete(k); }
    const emps = ds.emptiesOf.get(k);
    if (emps) {
      for (const rec of emps) for (const item of rec.arr) mapDel(ds.emptiesByItem, item, rec);
      ds.emptiesOf.delete(k);
    }
  };
  const ensureDel = () => {
    if (tx.delState) return tx.delState;
    const ds = tx.delState = { kids: new Map(), parentKids: new Map(), by: new Map(), depsOf: new Map(), emptiesByItem: new Map(), emptiesOf: new Map(), hc: new Map() };
    for (const [k, o] of ensureAt()) {
      if (o.x.parent != null) {
        mapAdd(ds.parentKids, o.x.parent, k);
        if (o.kind === 'node' || o.kind === 'member') mapAdd(ds.kids, o.x.parent, k);
      }
      indexDelProps(k, o);
    }
    return ds;
  };

  const indexElemPropsRef = (x, vi, line, arrList, pos) => {
    if (typeof x.parent === 'string') idxRef(x.parent, { kind: 'parent', vi, obj: x, key: 'parent' });
    if (line) {
      for (const k of ['from', 'to']) {
        if (typeof x[k] === 'string' && arrList) idxRef(x[k], { kind: 'end', vi, list: arrList, idx: pos, item: x });
        const part = (((x.props || {}).ends || {})[k] || {}).part;
        if (typeof part === 'string') idxRef(part, { kind: 'part', vi, obj: x.props.ends[k], key: 'part' });
      }
    }
    for (const pm of pMeta(x.type)) {
      const v = digKs(x, pm.ks);
      if (typeof v === 'string') {
        const po = digParentKs(x, pm.ks);
        if (po) idxRef(v, { kind: 'prop', vi, obj: po, key: pm.ks[pm.ks.length - 1], isCovers: pm.ks.length >= 2 && pm.ks[pm.ks.length - 2] === 'covers' });
      } else if (isArr(v)) {
        tx.refIdx.arrMeta.set(v, { type: 'propArr', vi, isCovers: pm.ks[pm.ks.length - 1] === 'covers' });
        for (let j = 0; j < v.length; j++) if (j in v && typeof v[j] === 'string') idxRef(v[j], { kind: 'prop', vi, list: v, idx: j, isCovers: pm.ks[pm.ks.length - 1] === 'covers' });
      }
    }
  };
  const indexElemTreeRef = (x0, vi, line0, arrList0, pos0) => {
    const up = new Set(), todo = [[x0, line0, arrList0, pos0]];
    while (todo.length) {
      const [x, line, arrList, pos] = todo.pop();
      if (x === null || x === DROP || typeof x !== 'object' || isArr(x) || up.has(x)) continue;
      if (!isObj(x)) continue;
      indexElemPropsRef(x, vi, line, arrList, pos);
      up.add(x);
      const ms = arr(x.members);
      for (let j = ms.length - 1; j >= 0; j--) if (j in ms && ms[j] !== DROP) todo.push([ms[j], false, null, -1]);
    }
  };
  const indexArrSlots = (a, meta) => {
    const ri = tx.refIdx, ver = (ri.arrVer.get(a) || 0) + 1;
    ri.arrVer.set(a, ver);
    ri.arrMeta.set(a, meta);
    for (let j = 0; j < a.length; j++) {
      if (!(j in a) || a[j] === DROP) continue;
      const item = a[j];
      if (meta.type === 'strList') {
        if (typeof item === 'string') idxRef(item, { kind: meta.kind, vi: meta.vi, list: a, idx: j, ver });
      } else if (meta.type === 'tour') {
        for (const id of namedIdsOf(item)) idxRef(id, { kind: 'view', isTour: true, vi: meta.vi, list: a, idx: j, ver });
      } else if (meta.type === 'storyList') {
        for (const id of namedIdsOf(item)) idxRef(id, { kind: 'story', stepView: meta.stepView, slot: meta.slot, list: a, idx: j, ver });
      } else if (meta.type === 'intake') {
        if (isObj(item) && typeof item.to === 'string') idxRef(item.to, { kind: 'view', vi: meta.vi, list: a, idx: j, ver });
      } else if (meta.type === 'propArr') {
        if (typeof item === 'string') idxRef(item, { kind: 'prop', vi: meta.vi, list: a, idx: j, ver, isCovers: meta.isCovers });
      } else if (meta.type === 'timeline') {
        if (isObj(item)) for (const f of ['lifeline', 'from', 'to']) if (typeof item[f] === 'string') idxRef(item[f], { kind: 'end', isTime: true, vi: meta.vi, list: a, idx: j, ver, item });
      } else if (meta.type === 'mEdges') {
        if (isObj(item)) for (const f of ['from', 'to']) if (typeof item[f] === 'string') idxRef(item[f], { kind: 'end', vi: -1, list: a, idx: j, ver, item });
      } else if (meta.type === 'vEdges') {
        if (typeof item === 'string') idxRef(item, { kind: 'view', isViewEdgesString: true, vi: meta.vi, list: a, idx: j, ver });
        else if (isObj(item)) for (const f of ['from', 'to']) if (typeof item[f] === 'string') idxRef(item[f], { kind: 'end', vi: meta.vi, list: a, idx: j, ver, item });
      }
    }
  };
  const indexViewRef = (v, vi) => {
    for (const k of ['nodeIds', 'stepIds']) {
      if (isArr(v[k])) indexArrSlots(v[k], { type: 'strList', kind: 'view', vi });
    }
    if (isArr(v.tour)) indexArrSlots(v.tour, { type: 'tour', vi });
    arr(v.nodes).forEach(n => { if (n !== DROP) indexElemTreeRef(n, vi, false, null, -1); });
    if (isArr(v.edges)) {
      indexArrSlots(v.edges, { type: 'vEdges', vi });
      v.edges.forEach(e => { if (isObj(e)) indexElemTreeRef(e, vi, true, null, -1); });
    }
    arr(v.fragments).forEach(f => { if (f !== DROP) indexElemTreeRef(f, vi, false, null, -1); });
    if (isObj(v.timeline)) for (const k of ['changes', 'constraints']) {
      if (isArr(v.timeline[k])) indexArrSlots(v.timeline[k], { type: 'timeline', vi });
    }
    for (const [k, kind] of [['layout', 'pin'], ['present', 'present'], ['nodeOverrides', 'override']]) {
      if (isObj(v[k])) for (const id of Object.keys(v[k])) idxRef(id, { kind, vi, obj: v[k], key: id });
    }
    if (typeof v.subject === 'string') idxRef(v.subject, { kind: 'subject', vi, obj: v, key: 'subject' });
    for (const k of ['parent', 'node']) if (typeof v[k] === 'string') idxRef(v[k], { kind: 'parent', vi: -1, obj: v, key: k, checkViewId: k === 'parent' });
    for (const k of ['containers', 'lanes']) arr(v[k]).forEach(b => {
      if (isObj(b) && isArr(b.nodeIds)) indexArrSlots(b.nodeIds, { type: 'strList', kind: 'view', vi });
    });
    if (isArr(v.intake)) indexArrSlots(v.intake, { type: 'intake', vi });
  };
  const indexStepRef = st => {
    for (const id of namedIdsOf(st.select)) idxRef(id, { kind: 'story', stepView: st.view, slot: 'select', obj: st, key: 'select' });
    for (const k of ['highlight', 'tour']) if (isArr(st[k])) indexArrSlots(st[k], { type: 'storyList', stepView: st.view, slot: k });
    if (isObj(st.camera)) for (const id of namedIdsOf(st.camera.card)) idxRef(id, { kind: 'story', stepView: st.view, slot: 'camera', obj: st, key: 'camera' });
  };
  const ensureRefIdx = () => {
    if (tx.refIdx) {
      if (tx.refIdx.staleArrs.size) {
        for (const a of tx.refIdx.staleArrs) { const meta = tx.refIdx.arrMeta.get(a); if (meta) indexArrSlots(a, meta); }
        tx.refIdx.staleArrs.clear();
      }
      return tx.refIdx;
    }
    tx.refIdx = { byId: new Map(), arrVer: new Map(), arrMeta: new Map(), staleArrs: new Set() };
    arr(m.nodes).forEach(n => { if (n !== DROP) indexElemTreeRef(n, -1, false, null, -1); });
    if (isArr(m.edges)) {
      indexArrSlots(m.edges, { type: 'mEdges', vi: -1 });
      m.edges.forEach(e => { if (isObj(e)) indexElemTreeRef(e, -1, true, null, -1); });
    }
    arr(m.views).forEach((v, i) => { if (isObj(v)) indexViewRef(v, i); });
    eachStep(m, indexStepRef);
    const picks = (sel0, kind) => {
      for (let sel = sel0; isObj(sel); sel = sel.not) {
        if (typeof sel.id === 'string') idxRef(sel.id, { kind, vi: -1, obj: sel, key: 'id' });
        else if (isArr(sel.id)) indexArrSlots(sel.id, { type: 'strList', kind, vi: -1 });
      }
    };
    arr(m.lenses).forEach(l => isObj(l) && picks(l.pick, 'lens'));
    arr(m.rules).forEach(r => isObj(r) && ['from', 'to'].forEach(k => picks(r[k], 'rule')));
    return tx.refIdx;
  };

  const ensureHide = () => {
    if (tx.hideState) return tx.hideState;
    const hs = tx.hideState = { toM: new Map(), cascadeM: new Map(), cDepsOf: new Map(), deletedEdges: new Set(), toV: new Map(), vByArr: new Map(), vDangling: new Map() };
    for (const l of arr(m.edges)) {
      if (!isObj(l)) continue;
      if (typeof l.from === 'string') mapAdd(hs.toM, l.from, l);
      if (typeof l.to === 'string') mapAdd(hs.toM, l.to, l);
      const deps = [];
      for (const pm of pMeta(l.type)) if (pm.cascade) for (const k of [].concat(digKs(l, pm.ks))) if (typeof k === 'string') { mapAdd(hs.cascadeM, k, l); deps.push(k); }
      if (deps.length) hs.cDepsOf.set(l, deps);
    }
    return hs;
  };
  const addHideRec = (vmap, rec, l) => {
    if (typeof rec.y === 'string') mapAdd(vmap, rec.y, rec);
    if (!isObj(l)) return;
    if (typeof l.id === 'string') mapAdd(vmap, l.id, rec);
    if (typeof l.from === 'string') mapAdd(vmap, l.from, rec);
    if (typeof l.to === 'string') mapAdd(vmap, l.to, rec);
    for (const pm of pMeta(l.type)) if (pm.cascade) for (const k of [].concat(digKs(l, pm.ks))) if (typeof k === 'string') mapAdd(vmap, k, rec);
  };
  const ensureHideView = v => {
    const hs = ensureHide();
    if (hs.toV.has(v)) return hs.toV.get(v);
    const at = ensureAt(), map = new Map(), dangling = new Set(), es = arr(v.edges);
    hs.vByArr.set(es, v);
    for (let idx = 0; idx < es.length; idx++) {
      if (!(idx in es) || es[idx] === DROP) continue;
      const y = es[idx], l = typeof y === 'string' ? (at.get(y) || {}).x : y;
      if (typeof y === 'string' && !l) dangling.add(y);
      addHideRec(map, { idx, y, l }, l);
    }
    hs.toV.set(v, map);
    hs.vDangling.set(v, dangling);
    return map;
  };

  const ensurePosList = (list, L) => {
    if (!tx.posState) tx.posState = new Map();
    let rec = tx.posState.get(list);
    if (!rec) {
      let idless = 0;
      for (const e of arr(list)) if (isObj(e) && e.id == null) idless++;
      rec = { list, L, idless, buckets: null, pairOf: null };
      tx.posState.set(list, rec);
    }
    return rec;
  };
  const ensurePosBuckets = rec => {
    if (rec.buckets) return rec;
    const buckets = new Map(), pairOf = new WeakMap();
    for (const e of arr(rec.list)) {
      if (!isObj(e)) continue;
      const pk = textOf(e.from) + '->' + textOf(e.to);
      pairOf.set(e, pk);
      let b = buckets.get(pk);
      if (!b) buckets.set(pk, b = []);
      b.push(e);
    }
    rec.buckets = buckets; rec.pairOf = pairOf;
    return rec;
  };
  const preparePos = (list, L) => {
    const rec = ensurePosList(list, L);
    if (rec.idless) ensurePosBuckets(rec);
    return rec;
  };
  const posKeyOf = (list, L, edge) => {
    const rec = ensurePosList(list, L);
    if (!rec.idless) return undefined;
    ensurePosBuckets(rec);
    const pk = rec.pairOf.get(edge);
    if (!pk) return undefined;
    const b = rec.buckets.get(pk), i = b ? b.indexOf(edge) : -1;
    return i >= 0 ? `${pk}#${i}` : undefined;
  };

  const dropFromState = (id, o, keepRefIdx) => {
    if (dupIds.has(id)) return false;
    const at = tx.at;
    if (at) at.delete(id);
    if (tx.namedByTarget && o) unindexNamedRec(o);
    if (tx.delState) {
      const ds = tx.delState;
      if (o && o.x.parent != null) { mapDel(ds.parentKids, o.x.parent, id); mapDel(ds.kids, o.x.parent, id); }
      ds.parentKids.delete(id); ds.kids.delete(id);
      unindexDelProps(id);
      ds.hc.delete(id);
    }
    if (tx.hideState && o && o.kind === 'edge') {
      const hs = tx.hideState;
      hs.deletedEdges.add(o.x);
      if (!o.view) {
        if (typeof o.x.from === 'string') mapDel(hs.toM, o.x.from, o.x);
        if (typeof o.x.to === 'string') mapDel(hs.toM, o.x.to, o.x);
        const deps = hs.cDepsOf.get(o.x);
        if (deps) { for (const d of deps) mapDel(hs.cascadeM, d, o.x); hs.cDepsOf.delete(o.x); }
      }
    }
    if (tx.boxState && o && o.kind === 'node' && !o.owner) tx.boxState.allNodes.delete(id);
    if (!keepRefIdx) { /* caller handles refIdx */ }
    return true;
  };

  const clearRefs = (idSet, filterFn, onDropEdge) => {
    if (!idSet.size) return;
    ensureViews();
    const ri = ensureRefIdx();
    for (const id of idSet) {
      const set = ri.byId.get(id);
      if (!set) continue;
      for (const e of [...set]) {
        if (e.list) {
          if (e.ver !== ri.arrVer.get(e.list) || e.list[e.idx] === DROP) { set.delete(e); continue; }
        }
        if (filterFn && !filterFn(e)) continue;
        if (e.obj) {
          if (!Object.hasOwn(e.obj, e.key)) { set.delete(e); continue; }
          const val = e.obj[e.key];
          if (e.kind === 'pin' || e.kind === 'present' || e.kind === 'override') {
            if (!idSet.has(e.key)) continue;
          } else if (e.kind === 'story') {
            if (e.slot === 'select') { if (!namedIn(val, idSet)) continue; }
            else if (e.slot === 'camera') { if (!isObj(val) || !namedIn(val.card, idSet)) continue; }
          } else {
            if (!idSet.has(val)) continue;
            if (e.checkViewId && tx.viewIds.has(val)) continue;
          }
          if (e.kind === 'lens' || e.kind === 'rule') e.obj[e.key] = [];
          else delete e.obj[e.key];
          set.delete(e);
        } else {
          const cur = e.list[e.idx];
          if (e.kind === 'end') {
            if (cur !== e.item) { set.delete(e); continue; }
            if (e.isTime) { if (!isObj(cur) || !['lifeline', 'from', 'to'].some(f => idSet.has(cur[f]))) continue; }
            else if (!isObj(cur) || (!idSet.has(cur.from) && !idSet.has(cur.to))) continue;
          } else if (e.kind === 'story' || e.isTour) {
            if (!namedIn(cur, idSet)) continue;
          } else {
            if (!idSet.has(cur)) continue;
          }
          if (onDropEdge && e.kind === 'end' && !e.isTime) preparePos(e.list, e.vi);
          e.list[e.idx] = DROP;
          dirty.add(e.list);
          set.delete(e);
          if (onDropEdge && (e.kind === 'end' && !e.isTime || e.isViewEdgesString)) onDropEdge(e.list, cur);
        }
      }
      if (!set.size) ri.byId.delete(id);
    }
  };

  const renameRefs = (to, filterFn) => {
    if (!to.size) return;
    ensureViews();
    const ri = ensureRefIdx(), toKeys = new Set(to.keys()), keys = [], seenObj = new Map(), seenArr = new Map(), rewriters = [];
    const name = x => typeof x === 'string' ? to.get(x) ?? x : !isObj(x) ? x
      : { ...x, ...('id' in x && { id: name(x.id) }), ...('node' in x && { node: name(x.node) }), ...(isArr(x.ids) && { ids: x.ids.map(name) }) };
    for (const id of toKeys) {
      const set = ri.byId.get(id);
      if (!set) continue;
      for (const e of [...set]) {
        if (e.list && (e.ver !== ri.arrVer.get(e.list) || e.list[e.idx] === DROP)) { set.delete(e); continue; }
        if (filterFn && !filterFn(e)) continue;
        if (e.obj) {
          if (!Object.hasOwn(e.obj, e.key)) { set.delete(e); continue; }
          const val = e.obj[e.key];
          if (e.kind === 'pin' || e.kind === 'present' || e.kind === 'override') {
            if (!toKeys.has(e.key)) continue;
            let ks = seenObj.get(e.obj); if (!ks) seenObj.set(e.obj, ks = new Set());
            if (!ks.has(e.key)) { ks.add(e.key); keys.push(e); }
            continue;
          }
          if (e.kind === 'story') {
            if (e.slot === 'select' && !namedIn(val, toKeys)) continue;
            if (e.slot === 'camera' && (!isObj(val) || !namedIn(val.card, toKeys))) continue;
          } else if (!toKeys.has(val) || (e.checkViewId && tx.viewIds.has(val))) continue;
          let ks = seenObj.get(e.obj); if (!ks) seenObj.set(e.obj, ks = new Set());
          if (!ks.has(e.key)) { ks.add(e.key); rewriters.push(e); }
        } else {
          const cur = e.list[e.idx];
          if (e.kind === 'end') continue; // follow() renames references, never edge objects themselves unless story/tour/etc.
          if (e.kind === 'story' || e.isTour) { if (!namedIn(cur, toKeys)) continue; }
          else if (!toKeys.has(cur)) continue;
          let idxs = seenArr.get(e.list); if (!idxs) seenArr.set(e.list, idxs = new Set());
          if (!idxs.has(e.idx)) { idxs.add(e.idx); rewriters.push(e); }
        }
      }
    }
    for (const e of rewriters) {
      if (e.obj) {
        const nv = e.slot === 'camera' ? { ...e.obj.camera, card: name(e.obj.camera.card) } : name(e.obj[e.key]);
        e.obj[e.key] = nv;
        const ids = e.slot === 'camera' ? namedIdsOf(nv.card) : e.kind === 'story' ? namedIdsOf(nv) : typeof nv === 'string' ? [nv] : [];
        for (const nid of ids) idxRef(nid, e);
      } else {
        const nv = name(e.list[e.idx]);
        e.list[e.idx] = nv;
        const ids = e.kind === 'story' || e.isTour ? namedIdsOf(nv) : typeof nv === 'string' ? [nv] : [];
        for (const nid of ids) idxRef(nid, { ...e });
      }
    }
    const vs = keys.map(e => e.obj[e.key]);
    keys.forEach(e => delete e.obj[e.key]);
    keys.forEach((e, i) => {
      const nk = to.get(e.key);
      e.obj[nk] = vs[i];
      idxRef(nk, { kind: e.kind, vi: e.vi, obj: e.obj, key: nk });
    });
  };

  const followList = (list, L, droppedObjs, onlyVi) => {
    const rec = ensurePosList(list, L);
    if (!rec.idless || !droppedObjs.length) return;
    ensurePosBuckets(rec);
    ensureViews();
    const droppedSet = new Set();
    const unlistedVids = L < 0 && onlyVi == null ? new Set(arr(m.views).filter(v => isObj(v) && !isArr(v.edges)).map(v => v.id)) : null;
    const targetVid = L >= 0 && isObj(arr(m.views)[L]) ? m.views[L].id : null;
    const filterFn = onlyVi != null
      ? (e => e.vi === onlyVi || (e.kind === 'story' && e.stepView === m.views[onlyVi].id))
      : L < 0
        ? (e => e.vi === -1 || (e.vi >= 0 && !isArr(m.views[e.vi].edges)) || (e.kind === 'story' && unlistedVids.has(e.stepView)))
        : (e => e.vi === L || (e.kind === 'story' && e.stepView === targetVid));

    const queue = [], inQ = new Set(), wasByPk = new Map(), clearedLost = new Set();
    const enqueue = pk => { if (pk && !inQ.has(pk)) { inQ.add(pk); queue.push(pk); } };
    for (const e of droppedObjs) if (isObj(e) && !droppedSet.has(e)) {
      droppedSet.add(e);
      if (e.id == null) rec.idless--;
      enqueue(rec.pairOf.get(e));
    }
    const onDropEdge = (dList, cur) => {
      if (isObj(cur) && typeof cur.id === 'string') {
        const hit = tx.at && tx.at.get(cur.id);
        if (hit && hit.x === cur) dropFromState(cur.id, hit, true);
      }
      if (dList === list && isObj(cur) && !droppedSet.has(cur)) {
        droppedSet.add(cur);
        if (cur.id == null) rec.idless--;
        enqueue(rec.pairOf.get(cur));
      }
    };
    while (queue.length) {
      const pk = queue.pop();
      inQ.delete(pk);
      const b0 = rec.buckets.get(pk);
      if (!b0) continue;
      if (!wasByPk.has(pk)) {
        const was = new Map();
        for (let i = 0; i < b0.length; i++) if (b0[i].id == null) was.set(b0[i], `${pk}#${i}`);
        wasByPk.set(pk, was);
      }
      const b1 = b0.filter(e => !droppedSet.has(e));
      if (b1.length) rec.buckets.set(pk, b1); else rec.buckets.delete(pk);
      const was = wasByPk.get(pk);
      if (!was.size) continue;
      const nowSet = new Set(b1), lost = new Set();
      for (const [edge, name] of was) if (!nowSet.has(edge) && !clearedLost.has(name)) { lost.add(name); clearedLost.add(name); }
      if (lost.size) clearRefs(lost, filterFn, onDropEdge);
    }
    const to = new Map();
    for (const [pk, was] of wasByPk) {
      if (!was.size) continue;
      const b = rec.buckets.get(pk) || [];
      for (let i = 0; i < b.length; i++) {
        const oldName = was.get(b[i]);
        if (oldName) { const newName = `${pk}#${i}`; if (newName !== oldName) to.set(oldName, newName); }
      }
    }
    if (to.size) renameRefs(to, filterFn);
  };

  const ensureBox = () => {
    if (tx.boxState) return tx.boxState;
    const stepViews = new Set(), refsByView = new Map(), allNodes = new Set(), mapInfo = new Map(), typedInfo = new Map(), views = arr(m.views);
    const recordRef = (vid, x) => {
      if (typeof vid !== 'string') return;
      let r = refsByView.get(vid);
      if (!r) refsByView.set(vid, r = { hasObjRef: false, refIds: new Set() });
      if (typeof x === 'string') r.refIds.add(x);
      else if (isObj(x)) { r.hasObjRef = true; for (const id of namedIdsOf(x)) r.refIds.add(id); }
    };
    eachStep(m, st => {
      if (typeof st.view !== 'string') return;
      stepViews.add(st.view);
      recordRef(st.view, st.select);
      arr(st.highlight).forEach(x => recordRef(st.view, x));
      arr(st.tour).forEach(x => recordRef(st.view, x));
      if (isObj(st.camera)) recordRef(st.view, st.camera.card);
    });
    arr(m.nodes).forEach(n => { if (n !== DROP && isObj(n) && typeof n.id === 'string') allNodes.add(n.id); });
    views.forEach(v => { if (isObj(v)) arr(v.nodes).forEach(n => { if (n !== DROP && isObj(n) && typeof n.id === 'string') allNodes.add(n.id); }); });
    let hasAny = false;
    const eagerTyped = [];
    views.forEach(v => {
      if (!isObj(v)) return;
      if (!(arr(v.tour).some(x => x !== DROP) || stepViews.has(v.id))) return;
      hasAny = true;
      const mine = new Set();
      for (const id of arr(v.nodeIds)) if (typeof id === 'string') mine.add(id);
      let hasObjRef = false;
      const nonMineIds = new Set();
      const addRef = x => {
        if (typeof x === 'string') { if (!mine.has(x)) nonMineIds.add(x); }
        else if (isObj(x)) { hasObjRef = true; for (const id of namedIdsOf(x)) if (!mine.has(id)) nonMineIds.add(id); }
      };
      arr(v.tour).forEach(x => x !== DROP && addRef(x));
      const sr = typeof v.id === 'string' ? refsByView.get(v.id) : null;
      if (sr) {
        if (sr.hasObjRef) hasObjRef = true;
        for (const id of sr.refIds) if (!mine.has(id)) nonMineIds.add(id);
      }
      const skipFast = !hasObjRef && !nonMineIds.size;
      const typed = isTypedModel(m) && v.diagram != null && v.diagram !== 'map';
      const T = typed ? diagramOf(v) : null;
      if (!(T && (typeof T.boxIds === 'function' || typeof T.boxes === 'function'))) {
        const rel = new Set();
        arr(v.containers).forEach(c => {
          if (!isObj(c)) return;
          if (typeof c.id === 'string' && c.id) rel.add(c.id);
          arr(c.nodeIds).forEach(id => { if (typeof id === 'string') rel.add(id); });
        });
        mapInfo.set(v, { boxes: drawnBoxes(m, v, allNodes), rel, skipFast, skipped: false });
      } else {
        const ti = { boxes: null, skipFast, skipped: false, dirtyDel: false };
        typedInfo.set(v, ti);
        if (!skipFast) eagerTyped.push([v, ti]);
      }
    });
    if (eagerTyped.length && dirty.size) compactAll();
    for (const [v, ti] of eagerTyped) ti.boxes = drawnBoxes(m, v, allNodes);
    tx.boxState = { stepViews, hasAny, allNodes, mapInfo, typedInfo, hasDirtyDel: false };
    return tx.boxState;
  };
  const flushTypedBoxes = atEnd => {
    const bs = tx.boxState;
    if (!bs || !bs.hasDirtyDel) return false;
    bs.hasDirtyDel = false;
    ensureViews();
    if (dirty.size) compactAll();
    const todo = [];
    for (const [v, ti] of bs.typedInfo) {
      if (!ti.dirtyDel) continue;
      ti.dirtyDel = false;
      const vi = tx.viewIdx.get(v);
      if (vi != null) todo.push([vi, v, ti.boxes]);
    }
    if (todo.length) clearBoxChanges(m, todo, tx);
    if (atEnd && dirty.size) compactAll();
    return todo.length > 0;
  };
  const boxCheck = (c, onlyVi) => {
    const bs = ensureBox();
    if (!bs.hasAny) return [];
    if (c.op !== 'delete' && bs.hasDirtyDel) flushTypedBoxes(false);
    const views = arr(m.views), targets = onlyVi != null ? (isObj(views[onlyVi]) ? [[onlyVi, views[onlyVi]]] : []) : views.map((v, i) => [i, v]);
    const out = [];
    for (const [vi, v] of targets) {
      if (!isObj(v) || !(arr(v.tour).some(x => x !== DROP) || bs.stepViews.has(v.id))) continue;
      const mi = bs.mapInfo.get(v);
      if (mi) {
        if (onlyVi != null || c.op === 'delete') { if (mi.skipFast) mi.skipped = true; continue; }
        if (c.op === 'reparent' || c.op === 'move') { if (mi.skipFast) mi.skipped = true; continue; }
        if (mi.skipFast && c.op !== 'set') { mi.skipped = true; continue; }
        if (c.op === 'add') {
          const el = c.element;
          if (c.owner != null || !isObj(el) || isLine(el) || !mi.rel.has(el.id)) continue;
        } else if (c.op === 'set') {
          if (c.view == null) continue;
          const k0 = typeof c.path === 'string' ? c.path.split('.')[0] : isArr(c.path) ? c.path[0] : '';
          if (k0 !== 'nodes' && !(c.view === v.id && (k0 === 'nodeIds' || k0 === 'containers' || k0 === 'diagram'))) continue;
          if (mi.skipped) { mi.boxes = drawnBoxes(m, v, bs.allNodes); mi.skipped = false; }
        }
        out.push([vi, v, mi.boxes]);
      } else {
        const ti = bs.typedInfo.get(v);
        if (!ti) continue;
        if (c.op === 'set' && c.view == null && (c.path === 'label' || (isArr(c.path) && c.path.length === 1 && c.path[0] === 'label'))) continue;
        if (c.op === 'set' && c.view != null && c.view !== v.id && c.path !== 'nodes' && !(isArr(c.path) && c.path[0] === 'nodes')) continue;
        if (c.op === 'delete') {
          if (ti.skipFast) { ti.skipped = true; continue; }
          if (ti.boxes === null) { if (dirty.size) compactAll(); ti.boxes = drawnBoxes(m, v, bs.allNodes); }
          ti.dirtyDel = true;
          bs.hasDirtyDel = true;
          continue;
        }
        if (ti.skipFast && c.op !== 'set') { ti.skipped = true; continue; }
        if (ti.boxes === null || ti.skipped) {
          if (dirty.size) compactAll();
          ti.boxes = drawnBoxes(m, v, bs.allNodes);
          ti.skipped = false;
        }
        out.push([vi, v, ti.boxes]);
      }
    }
    return out;
  };
  const boxCheckAfter = (affectedIds, onlyVi) => {
    const bs = tx.boxState;
    if (!bs || !bs.hasAny || !affectedIds.size) return;
    ensureViews();
    const todo = [];
    for (const [v, mi] of bs.mapInfo) {
      if (mi.skipFast) { mi.skipped = true; continue; }
      const vi = tx.viewIdx.get(v);
      if (onlyVi != null && vi !== onlyVi) continue;
      let hit = false;
      for (const id of affectedIds) if (mi.rel.has(id)) { hit = true; break; }
      if (hit) todo.push([vi, v, mi.boxes]);
    }
    if (todo.length) clearBoxChanges(m, todo, tx);
  };

  tx.ensureViews = ensureViews; tx.ensureAt = ensureAt; tx.compact = compact; tx.compactAll = compactAll; tx.reset = reset;
  tx.ensureNamed = ensureNamed; tx.ensureDel = ensureDel; tx.ensureRefIdx = ensureRefIdx;
  tx.ensureHide = ensureHide; tx.ensureHideView = ensureHideView;
  tx.ensurePosList = ensurePosList; tx.preparePos = preparePos; tx.posKeyOf = posKeyOf;
  tx.clearRefs = clearRefs; tx.followList = followList; tx.dropFromState = dropFromState;
  tx.ensureBox = ensureBox; tx.boxCheck = boxCheck; tx.boxCheckAfter = boxCheckAfter; tx.flushTypedBoxes = flushTypedBoxes;
  tx.pMeta = pMeta; tx.digKs = digKs;

  tx.onSetElem = (r, keys) => {
    const k0 = keys[0], isTimeLifeline = r.kind === 'time' && k0 === 'lifeline';
    if (k0 !== 'type' && k0 !== 'props' && !isTimeLifeline && !pMeta(r.x.type).some(pm => pm.ks[0] === k0)) return;
    if (tx.namedByTarget) { unindexNamedRec(r); indexNamedRec(r); }
    if (tx.delState) { unindexDelProps(r.x.id); indexDelProps(r.x.id, r); }
    if (tx.hideState && r.kind === 'edge') {
      const hs = tx.hideState;
      if (!r.view) {
        const old = hs.cDepsOf.get(r.x);
        if (old) { for (const d of old) mapDel(hs.cascadeM, d, r.x); hs.cDepsOf.delete(r.x); }
        const deps = [];
        for (const pm of pMeta(r.x.type)) if (pm.cascade) for (const k of [].concat(digKs(r.x, pm.ks))) if (typeof k === 'string') { mapAdd(hs.cascadeM, k, r.x); deps.push(k); }
        if (deps.length) hs.cDepsOf.set(r.x, deps);
      }
      hs.toV.clear();
    }
    if (tx.refIdx) {
      const vi = r.view ? (ensureViews(), tx.viewIdx.get(r.view)) : -1;
      indexElemPropsRef(r.x, vi, r.kind === 'edge', null, -1);
      if (isTimeLifeline && typeof r.x.lifeline === 'string' && isArr(r.list)) {
        if (r.list[r.idx] !== r.x) { const pos = r.list.indexOf(r.x); if (pos >= 0) r.idx = pos; }
        if (r.list[r.idx] === r.x) idxRef(r.x.lifeline, { kind: 'end', isTime: true, vi, list: r.list, idx: r.idx, item: r.x });
      }
    }
  };
  tx.onSetView = (v, keys) => {
    const k0 = keys[0];
    if (['nodes', 'edges', 'fragments', 'timeline'].includes(k0)) { reset(); return; }
    if (k0 === 'tour') { tx.boxState = null; compactAll(); tx.refIdx = null; return; }
    if (k0 === 'layout' || k0 === 'present' || k0 === 'nodeOverrides') {
      if (tx.refIdx && keys.length >= 2 && isObj(v[k0]) && Object.hasOwn(v[k0], keys[1])) {
        ensureViews();
        idxRef(keys[1], { kind: k0 === 'layout' ? 'pin' : k0 === 'present' ? 'present' : 'override', vi: tx.viewIdx.get(v), obj: v[k0], key: keys[1] });
      } else if (keys.length === 1) { compactAll(); tx.refIdx = null; }
      return;
    }
    if (['nodeIds', 'stepIds', 'containers', 'lanes', 'intake', 'subject', 'parent', 'node', 'diagram'].includes(k0)) {
      compactAll(); tx.refIdx = null; tx.boxState = null;
    }
  };
  tx.onAdd = (x, list0, kind0, owner0, view0, idx0, shown, sIdx, sView) => {
    ensureViews();
    const at = ensureAt(), vi = view0 ? tx.viewIdx.get(view0) : -1;
    if (tx.refIdx && kind0 === 'edge') {
      if (view0 && !tx.refIdx.arrMeta.has(list0)) tx.refIdx.arrMeta.set(list0, { type: 'vEdges', vi });
      else if (!view0 && !owner0 && !tx.refIdx.arrMeta.has(list0)) tx.refIdx.arrMeta.set(list0, { type: 'mEdges', vi: -1 });
    }
    for (const s = [[x, list0, kind0, owner0, idx0]]; s.length;) {
      const [cur, list, kind, owner, idx] = s.pop();
      const rec = { x: cur, list, kind, owner, view: view0, idx };
      at.set(cur.id, rec);
      if (tx.namedByTarget) indexNamedRec(rec);
      if (tx.delState) {
        if (cur.parent != null) {
          mapAdd(tx.delState.parentKids, cur.parent, cur.id);
          if (kind === 'node' || kind === 'member') mapAdd(tx.delState.kids, cur.parent, cur.id);
        }
        indexDelProps(cur.id, rec);
      }
      if (tx.refIdx) {
        if (idx >= 0) indexElemPropsRef(cur, vi, kind === 'edge', list, idx);
        else { indexElemPropsRef(cur, vi, kind === 'edge', null, -1); if (kind === 'edge') bumpArrVer(list); }
      }
      if (tx.hideState && kind === 'edge') {
        const hs = tx.hideState;
        for (const [vw, d] of hs.vDangling) if (d.has(cur.id)) { hs.toV.delete(vw); hs.vDangling.delete(vw); }
        if (!view0) {
          if (typeof cur.from === 'string') mapAdd(hs.toM, cur.from, cur);
          if (typeof cur.to === 'string') mapAdd(hs.toM, cur.to, cur);
          const deps = [];
          for (const pm of pMeta(cur.type)) if (pm.cascade) for (const k of [].concat(digKs(cur, pm.ks))) if (typeof k === 'string') { mapAdd(hs.cascadeM, k, cur); deps.push(k); }
          if (deps.length) hs.cDepsOf.set(cur, deps);
          if (sView && shown === sView.edges && hs.toV.has(sView)) {
            if (sIdx >= 0) addHideRec(hs.toV.get(sView), { idx: sIdx, y: cur.id, l: cur }, cur);
            else hs.toV.delete(sView);
          }
        } else if (hs.toV.has(view0)) {
          if (idx >= 0) addHideRec(hs.toV.get(view0), { idx, y: cur, l: cur }, cur);
          else hs.toV.delete(view0);
        }
      }
      if (tx.posState && kind === 'edge') {
        const prec = tx.posState.get(list);
        if (prec) {
          if (cur.id == null) prec.idless++;
          if (prec.buckets) {
            if (idx >= 0) {
              const pk = textOf(cur.from) + '->' + textOf(cur.to);
              prec.pairOf.set(cur, pk);
              let b = prec.buckets.get(pk); if (!b) prec.buckets.set(pk, b = []);
              b.push(cur);
            } else prec.buckets = null;
          }
        }
      }
      const ms = arr(cur.members);
      for (let j = ms.length - 1; j >= 0; j--) if (j in ms) s.push([ms[j], cur.members, 'member', cur, j]);
    }
    if (tx.boxState && kind0 === 'node' && !owner0) tx.boxState.allNodes.add(x.id);
    if (shown && tx.refIdx) {
      const sVi = shown === list0 ? vi : sView ? tx.viewIdx.get(sView) : -1;
      const isVEdges = !!(sView && shown === sView.edges);
      if (!tx.refIdx.arrMeta.has(shown)) {
        tx.refIdx.arrMeta.set(shown, isVEdges ? { type: 'vEdges', vi: sVi } : { type: 'strList', kind: 'view', vi: sVi });
      }
      if (sIdx >= 0) idxRef(x.id, { kind: 'view', ...(isVEdges ? { isViewEdgesString: true } : {}), vi: sVi, list: shown, idx: sIdx });
      else bumpArrVer(shown);
    }
  };
  tx.onMoveList = (v, list, isEdge) => {
    if (tx.refIdx) bumpArrVer(list);
    if (isEdge && tx.hideState) tx.hideState.toV.delete(v);
    if (isEdge && tx.posState && tx.posState.has(list)) tx.posState.get(list).buckets = null;
    if (isEdge && tx.at) for (let j = 0; j < list.length; j++) if (isObj(list[j]) && typeof list[j].id === 'string') { const r = tx.at.get(list[j].id); if (r && r.x === list[j]) r.idx = j; }
  };
  tx.onMoveOwner = (e, oldList, newList, toView, oldView) => {
    const at = ensureAt();
    e.list = newList;
    for (let j = 0; j < oldList.length; j++) if (isObj(oldList[j]) && typeof oldList[j].id === 'string') { const r = at.get(oldList[j].id); if (r && r.x === oldList[j]) r.idx = j; }
    for (let j = 0; j < newList.length; j++) if (isObj(newList[j]) && typeof newList[j].id === 'string') { const r = at.get(newList[j].id); if (r && r.x === newList[j]) r.idx = j; }
    if (oldView !== toView) {
      for (const s = [e.x]; s.length;) {
        const cur = s.pop();
        if (!isObj(cur) || typeof cur.id !== 'string') continue;
        const r = at.get(cur.id);
        if (r && r.x === cur) r.view = toView;
        arr(cur.members).forEach(y => s.push(y));
      }
      if (tx.delState) tx.delState.hc.clear();
      if (tx.refIdx) { compactAll(); tx.refIdx = null; }
    }
  };
  tx.onReparent = (id, e, oldP, newP) => {
    if (tx.delState) {
      const ds = tx.delState;
      if (oldP != null) { mapDel(ds.parentKids, oldP, id); mapDel(ds.kids, oldP, id); }
      if (newP != null) {
        mapAdd(ds.parentKids, newP, id);
        if (e.kind === 'node' || e.kind === 'member') mapAdd(ds.kids, newP, id);
      }
    }
    if (tx.refIdx && newP != null) {
      ensureViews();
      idxRef(newP, { kind: 'parent', vi: e.view ? tx.viewIdx.get(e.view) : -1, obj: e.x, key: 'parent' });
    }
  };
  tx.onAddView = (vCopy, atIdx, appended) => {
    const hasElems = arr(vCopy.nodes).length || arr(vCopy.edges).length || arr(vCopy.fragments).length
      || (isObj(vCopy.timeline) && (arr(vCopy.timeline.changes).length || arr(vCopy.timeline.constraints).length));
    if (hasElems) { reset(); return; }
    if (tx.viewById) {
      if (appended) {
        tx.viewIdx.set(vCopy, atIdx);
        if (typeof vCopy.id === 'string') tx.viewIds.add(vCopy.id);
        if (!tx.viewById.has(vCopy.id)) tx.viewById.set(vCopy.id, vCopy);
      } else {
        tx.viewById = null; ensureViews();
      }
    }
    if (tx.refIdx) {
      if (!appended) { compactAll(); tx.refIdx = null; }
      else indexViewRef(vCopy, atIdx);
    }
    if (tx.boxState && (arr(vCopy.tour).length > 0 || tx.boxState.stepViews.has(vCopy.id))) { flushTypedBoxes(false); tx.boxState = null; }
  };

  return tx;
}

const makeHeld = (at, hc = new Map()) => id => { // what one view alone holds (its own node, a member of one): once an id
  if (hc.has(id)) return hc.get(id);
  const way = []; let r = at.get(id), h;
  for (let n = 0; r && !hc.has(r.x.id) && r.owner && n++ < at.size;) { way.push(r.x.id); r = at.get(r.owner.id); }
  h = !r ? false : hc.has(r.x.id) ? hc.get(r.x.id) : !!(r.view && r.kind === 'node');
  [...way, ...r ? [r.x.id] : []].forEach(k => hc.set(k, h)); hc.set(id, h);
  return h;
};

const makeAbove = at => { // iterative nearest parent along member owners (cycle-safe, memoized)
  const abTop = new Map();
  return id => {
    let r = at.get(id);
    if (!r) return undefined;
    if (r.x.parent != null) return r.x.parent;
    const way = [], seen = new Set();
    let cur = id;
    while (r && r.x.parent == null) {
      if (abTop.has(cur)) {
        const cached = abTop.get(cur);
        if (!cached || seen.has(cached)) { r = null; break; }
        seen.add(cur); cur = cached; r = at.get(cur);
        if (!r || r.x.parent != null) break;
      }
      if (!r.owner || seen.has(cur)) { r = null; break; }
      seen.add(cur); way.push(cur); cur = r.owner.id; r = at.get(cur);
    }
    const target = r ? cur : null;
    for (const w of way) abTop.set(w, target);
    return r ? r.x.parent ?? undefined : undefined;
  };
};

function run(m, c, gone, tx) {
  if (!isObj(c)) throw new TypeError('a command is an object with an op');
  if (tx) tx.ensureViews();
  const at = tx ? tx.ensureAt() : index(m), need = id => { const e = at.get(id); if (!e) throw new Error(`${c.op}: ${jsonText(id)} is not an element`); return e; };
  const viewOf = id => { const v = tx ? tx.viewById.get(id) : arr(m.views).find(x => isObj(x) && x.id === id); if (!v) throw new Error(`${c.op}: ${jsonText(id)} is not a view`); return v; };
  const up = id => { const r = at.get(id); return r ? r.x.parent ?? (r.owner && r.owner.id) : undefined; }; // its owner: a parent, or the element it is a member of
  const inside = (id, of) => { for (let o = of, seen = new Set(); o != null && !seen.has(o); seen.add(o), o = up(o)) if (o === id) return true; return false; };
  const place = (list, i) => { if (i == null) return list.length; if (!Number.isInteger(i)) throw new Error(`${c.op}: index ${jsonText(i)} is not a whole number`); return Math.max(0, Math.min(list.length, i)); };
  switch (c.op) {
    case 'set': {
      if (c.id != null && c.view != null) throw new Error('set: an element (id) or a view, not both');
      const keys = typeof c.path === 'string' ? c.path.split('.') : isArr(c.path) && c.path.every(k => typeof k === 'string') ? c.path : null;
      if (!keys || !keys.length || keys.some(k => k === '') || UNSAFE.has(keys[0])) throw new Error(`set: ${jsonText(c.path)} is not a path of keys`);
      if (c.view == null && ['id', 'members', 'parent', 'from', 'to'].includes(keys[0])) throw new Error(`set: ${keys[0]} changes by its own command (add, move, delete, reparent), not set`);
      if (c.view != null && keys[0] === 'id') throw new Error('set: a view keeps its id');
      const targetRec = c.view != null ? null : need(c.id);
      let o = c.view != null ? viewOf(c.view) : targetRec.x;
      for (const k of keys.slice(0, -1)) {
        if (!Object.hasOwn(o, k) || o[k] === undefined) { if (c.value === undefined) return; putOwn(o, k, {}); } // an inherited key (toString) is none
        else if (!isObj(o[k])) throw new Error(`set: ${keys.join('.')} goes through ${k}, which is not an object`);
        o = o[k];
      }
      const last = keys[keys.length - 1], was = o[last];
      if (c.value === undefined) delete o[last]; else putOwn(o, last, copyOf(c.value)); // delete takes an own key only
      if (c.view == null && keys.length === 1 && last === 'label' && was !== undefined) {
        const cands = tx ? tx.ensureNamed().get(c.id) : at.values();
        if (cands) for (const r of cands)
          if (r.x !== o && r.x.label === was && Object.entries(propRefs(r.x.type)).some(([p, how]) => /\bnamed\b/.test(how) && dig(r.x, p) === c.id)) {
            if (c.value === undefined) delete r.x.label; else r.x.label = copyOf(c.value); }
      }
      if (tx) { if (c.view != null) tx.onSetView(o === viewOf(c.view) ? o : viewOf(c.view), keys); else tx.onSetElem(targetRec, keys); }
      return;
    }
    case 'add': {
      if ('to' in c) throw new Error('add: the owner of a member is `owner`');
      if (c.in != null && c.in !== 'view' && c.in !== 'model') throw new Error(`add: in is 'view' or 'model', not ${jsonText(c.in)}`);
      checkNew(c.element, at);
      const x = copyOf(c.element), owner = c.owner != null ? need(c.owner) : null;
      if (c.in === 'view') {
        if (c.view == null || owner) throw new Error('add: in \'view\' needs a view, and no owner');
        const v = viewOf(c.view), T = diagramOf(v) || {}, pal = arr(T.elements);
        if (x.parent != null) ownParent(at, 'add', x.id, x.parent, v);
        const k = isLine(x) || arr(T.items).includes(x.type) ? 'edges' : !pal.length || pal.some(t => isObj(t) && t.type === x.type) ? 'nodes' : 'fragments';
        if (k === 'edges' && !isArr(v.edges)) { if (tx) tx.compact(m.edges); if (arr(m.edges).length) throw new Error(`add: view "${c.view}" shows every line between its cards; list its lines first`); }
        const list = arrPut(v, k);
        if (k === 'nodes') {
          const shown = arrPut(v, 'nodeIds');
          if (tx && c.index != null) tx.compact(shown);
          const atIdx = place(shown, c.index);
          list.push(x); shown.splice(atIdx, 0, x.id);
          if (tx) tx.onAdd(x, list, 'node', undefined, v, list.length - 1, shown, c.index == null ? shown.length - 1 : -1, v);
        } else {
          if (tx && c.index != null) tx.compact(list);
          const atIdx = place(list, c.index);
          list.splice(atIdx, 0, x);
          if (tx) tx.onAdd(x, list, k === 'edges' ? 'edge' : 'fragment', undefined, v, c.index == null ? list.length - 1 : -1, null, -1, null);
        }
        return;
      }
      if (owner && owner.kind !== 'node' && owner.kind !== 'member' && owner.kind !== 'fragment') throw new Error(`add: "${c.owner}" holds no members`);
      if (!owner && x.parent != null) ownParent(at, 'add', x.id, x.parent, undefined);
      const v = c.view != null ? viewOf(c.view) : null, list = owner ? arrPut(owner.x, 'members') : isLine(x) ? arrPut(m, 'edges') : arrPut(m, 'nodes');
      if (tx && owner && c.index != null) tx.compact(list);
      const atIdx = owner ? place(list, c.index) : list.length;
      const shown = v && !owner ? (isLine(x) ? (isArr(v.edges) ? v.edges : null) : arrPut(v, 'nodeIds')) : null; // a view that lists no lines shows every line between its cards
      if (shown && tx && c.index != null) tx.compact(shown);
      const sIdx = shown ? place(shown, c.index) : -1;
      list.splice(atIdx, 0, x);
      if (shown) shown.splice(sIdx, 0, x.id);
      if (tx) tx.onAdd(x, list, owner ? 'member' : isLine(x) ? 'edge' : 'node', owner ? owner.x : undefined, owner ? owner.view : undefined, (!owner || c.index == null) ? list.length - 1 : -1, shown, (shown && c.index == null) ? shown.length - 1 : -1, v);
      return;
    }
    case 'move': {
      const e = need(c.id);
      if (c.view != null && c.owner != null) throw new Error('move: in a view\'s order (view) or to an owner (owner), not both');
      if (c.view != null) {
        const v = viewOf(c.view), list = e.kind === 'edge' ? arr(v.edges) : arr(v.nodeIds);
        if (tx) tx.compact(list);
        const i = list.findIndex(y => y === c.id || (isObj(y) && y.id === c.id));
        if (i < 0) throw new Error(`move: "${c.id}" is not in view "${c.view}"`);
        const [y] = list.splice(i, 1); list.splice(place(list, c.index), 0, y);
        if (tx) tx.onMoveList(v, list, e.kind === 'edge');
        return;
      }
      if (e.kind !== 'member') throw new Error(`move: "${c.id}" is not a member; with view, it moves in a view's order`);
      const to = c.owner != null ? need(c.owner) : { x: e.owner, kind: 'node', view: e.view };
      if (to.kind !== 'node' && to.kind !== 'member' && to.kind !== 'fragment') throw new Error(`move: "${c.owner}" holds no members`);
      if (inside(c.id, to.x.id)) throw new Error(`move: "${c.id}" would end up inside itself`);
      if (c.owner != null) ownParent(at, 'move', c.id, c.owner, e.view); // as reparent and add: a model member goes under no view's own node (audit 35)
      const list = arrPut(to.x, 'members'), oldList = e.list, oldView = e.view;
      if (tx) { tx.compact(oldList); tx.compact(list); }
      oldList.splice(oldList.indexOf(e.x), 1);
      const atIdx = place(list, c.index);
      list.splice(atIdx, 0, e.x);
      if (tx) { e.owner = to.x; tx.onMoveOwner(e, oldList, list, to.view, oldView); }
      return;
    }
    case 'hide': {
      const v = viewOf(c.view), vi = tx ? tx.viewIdx.get(v) : m.views.indexOf(v), e = need(c.id);
      if (e.kind === 'member') throw new Error(`hide: "${c.id}" is a member, shown with its owner: collapse its compartment with set present, or delete it`);
      if (e.view) throw new Error(`hide: "${c.id}" lives only in view "${e.view.id}": delete it`);
      if (e.kind === 'edge' && !isArr(v.edges)) throw new Error(`hide: view "${c.view}" shows every line between its cards; hide a card, or list its lines`);
      const ids = new Set(), own = x0 => { for (const s = [x0], seen = new Set(); s.length;) { const x = s.pop(); if (seen.has(x)) continue; seen.add(x); ids.add(x.id); // a stack: thousands deep (audit 35)
        arr(x.members).forEach(y => isObj(y) && typeof y.id === 'string' && s.push(y)); } }; own(e.x);
      if (ids.has(v.subject)) throw new Error(`hide: "${v.subject}" is the subject of view "${c.view}": change the view's subject, or delete it from the model (no command deletes a view)`); // audit 17, 18
      if (tx) {
        tx.ensureRefIdx();
        const beforeBoxes = tx.boxCheck(c, vi);
        const hs = tx.ensureHide(), hasVEdges = isArr(v.edges), vMap = hasVEdges ? tx.ensureHideView(v) : null;
        const mPosRec = !hasVEdges ? tx.ensurePosList(m.edges, -1) : null;
        const posIds = new Set(), vDropRecs = [], seenRecs = new Set();
        for (const q = [...ids]; q.length;) {
          const curId = q.pop();
          const mSet = hs.toM.get(curId);
          if (mSet) for (const l of mSet) {
            if (hs.deletedEdges.has(l)) continue;
            if (typeof l.id === 'string') { if (!ids.has(l.id)) { ids.add(l.id); q.push(l.id); } }
            else if (mPosRec && mPosRec.idless) { const pid = tx.posKeyOf(m.edges, -1, l); if (pid != null && !posIds.has(pid)) { posIds.add(pid); q.push(pid); } }
          }
          if (!hasVEdges) {
            const cSet = hs.cascadeM.get(curId);
            if (cSet) for (const l of cSet) {
              if (hs.deletedEdges.has(l)) continue;
              if (typeof l.id === 'string') { if (!ids.has(l.id)) { ids.add(l.id); q.push(l.id); } }
              else if (mPosRec && mPosRec.idless) { const pid = tx.posKeyOf(m.edges, -1, l); if (pid != null && !posIds.has(pid)) { posIds.add(pid); q.push(pid); } }
            }
          } else {
            const vSet = vMap.get(curId);
            if (vSet) for (const rec of vSet) {
              if (v.edges[rec.idx] === DROP || seenRecs.has(rec)) continue;
              seenRecs.add(rec);
              vDropRecs.push(rec);
              if (isObj(rec.l) && typeof rec.l.id === 'string' && !ids.has(rec.l.id)) { ids.add(rec.l.id); q.push(rec.l.id); }
            }
          }
        }
        const lost = new Set(), droppedVObjs = [];
        let needReset = false;
        if (hasVEdges && vDropRecs.length) {
          if (vDropRecs.some(rec => isObj(rec.y))) tx.preparePos(v.edges, vi);
          for (const rec of vDropRecs) {
            v.edges[rec.idx] = DROP;
            tx.dirty.add(v.edges);
            if (isObj(rec.y)) droppedVObjs.push(rec.y);
            if (isObj(rec.l) && typeof rec.l.id === 'string' && rec.l === rec.y) {
              gone.add(rec.l.id); lost.add(rec.l.id);
              if (!tx.dropFromState(rec.l.id, at.get(rec.l.id))) needReset = true;
            }
          }
        }
        tx.clearRefs(ids, r => (r.vi === vi || (r.kind === 'story' && r.stepView === v.id)) && !['end', 'parent', 'part'].includes(r.kind) && (r.kind !== 'prop' || r.isCovers));
        if (posIds.size) tx.clearRefs(posIds, r => (r.vi === vi && r.kind === 'present') || (r.kind === 'story' && r.stepView === v.id && (r.slot === 'select' || r.slot === 'highlight')));
        if (droppedVObjs.length) tx.followList(v.edges, vi, droppedVObjs, vi);
        if (lost.size) {
          const touchedLost = new Map();
          tx.clearRefs(lost, null, (dList, cur) => {
            if (isObj(cur) && typeof cur.id === 'string') { const hit = at.get(cur.id); if (hit && hit.x === cur) if (!tx.dropFromState(cur.id, hit)) needReset = true; }
            addTouched(touchedLost, dList, cur);
          });
          followTouched(tx, m, touchedLost);
        }
        clearBoxChanges(m, beforeBoxes, tx);
        tx.boxCheckAfter(ids, vi);
        if (needReset) tx.reset();
        return;
      }
      const names0 = lineNames(m), beforeBoxes = boxCheckViews(m, vi);
      // the lines that go with it, worked out whole before the view's list is filtered, whatever order it lists them in (audit 37):
      // the model lines to it, which the view draws no more, the view's own lines to it, and lines to those lines (audit 36).
      // What names them in this view (a story step's select or highlight) goes too, as the element's own
      // A line the view lists, its own or a model line by id, also goes with what a type's refs cascade it on (a reply with its call),
      // as a delete takes it (audit 66, 67)
      const posIds = new Set(), posKey = new Map();
      if (!isArr(v.edges)) (names0.get(-1) || new Map()).forEach((l, k) => posKey.set(l, k));
      { const to = new Map(), put = (k, x) => { if (typeof k === 'string') (to.get(k) || to.set(k, []).get(k)).push(x); };
        const add = (l, k) => { const pos = typeof l.id !== 'string', id = pos ? posKey.get(l) : l.id; if (id != null) put(k, { id, pos }); };
        [...arr(m.edges), ...arr(v.edges)].forEach(l => { if (isObj(l)) [l.from, l.to].forEach(k => add(l, k)); });
        (isArr(v.edges) ? arr(v.edges) : arr(m.edges)).map(y => (typeof y === 'string' ? (at.get(y) || {}).x : y)).forEach(l => {
          if (isObj(l)) Object.entries(propRefs(l.type)).forEach(([p, how]) => { if (/\bcascade\b/.test(how)) [].concat(dig(l, p)).forEach(k => add(l, k)); }); });
        for (const q = [...ids]; q.length;) arr(to.get(q.pop())).forEach(({ id, pos }) => { const S = pos ? posIds : ids; if (!S.has(id)) { S.add(id); q.push(id); } }); }
      const ends = l => isObj(l) && (ids.has(l.from) || ids.has(l.to) || (typeof l.id === 'string' && ids.has(l.id)));
      // a line the view holds goes for good: a later delete of it in this transaction finds it gone, as after a delete (audit 32)
      const lost = new Set(); // the view's own lines gone for good
      if (isArr(v.edges)) v.edges = v.edges.filter(y => { const l = typeof y === 'string' ? (at.get(y) || {}).x : y, out = y === c.id || ends(l);
        if (out && isObj(l) && typeof l.id === 'string') { ids.add(l.id); if (l === y) { gone.add(l.id); lost.add(l.id); } } return !out; });
      // a prop names model elements, kept, but for an interaction use's covers: lifelines of its view (audit 14)
      clear(m, refs(m, ids, i => i === vi).filter(r => !['end', 'parent', 'part'].includes(r.kind) && (r.kind !== 'prop' || r.path[r.path.length - 2] === 'covers')));
      if (posIds.size) clear(m, refs(m, posIds, i => i === vi).filter(r => r.kind === 'present' || (r.kind === 'story' && (r.path.at(-1) === 'select' || r.path.at(-2) === 'highlight'))));
      // what names a view's own line gone for good, anywhere, goes as after a delete of it: a class's associationClass (audit 66)
      if (lost.size) clear(m, refs(m, lost));
      follow(m, names0, i => i === vi);
      clearBoxChanges(m, beforeBoxes);
      return;
    }
    case 'delete': {
      if (!at.has(c.id) && gone.has(c.id)) return; // gone with an earlier command of this transaction
      need(c.id);
      const now = new Set();
      if (tx) {
        tx.ensureRefIdx();
        const ds = tx.ensureDel(), beforeBoxes = tx.boxCheck(c), nowList = [];
        const held = makeHeld(at, ds.hc), above = makeAbove(at);
        const take = id => { for (const s = [id]; s.length;) { const k = s.pop(), r = at.get(k); if (!r || now.has(k)) continue; now.add(k); nowList.push(k); const h = held(k);
          arr(r.x.members).forEach(y => isObj(y) && s.push(y.id)); const ks = ds.kids.get(k); if (ks) for (const x of ks) if (!h || held(x)) s.push(x); } };
        const cand = new Set();
        let qi = 0;
        const flushBy = () => {
          for (; qi < nowList.length; qi++) {
            const id = nowList[qi];
            const es = ds.emptiesByItem.get(id);
            if (es) for (const rec of es) if (!now.has(rec.k)) cand.add(rec);
            const b = ds.by.get(id);
            if (b) for (const dep of b) take(dep);
          }
        };
        take(c.id);
        flushBy();
        for (let more = true; more;) {
          more = false;
          for (const rec of cand) {
            if (now.has(rec.k)) { cand.delete(rec); continue; }
            let hasLive = false, allGone = true;
            const v = rec.arr;
            for (let i = 0; i < v.length; i++) {
              if (!(i in v) || v[i] === DROP) continue;
              hasLive = true;
              if (!now.has(v[i])) { allGone = false; break; }
            }
            if (hasLive && allGone) { cand.delete(rec); more = true; take(rec.k); flushBy(); }
          }
        }
        const left = new Map(), leftM = new Map(), toLift = [];
        for (const goneId of now) {
          const pks = ds.parentKids.get(goneId);
          if (pks) for (const k of pks) if (!now.has(k)) toLift.push(k);
        }
        for (const k of toLift) {
          const o = at.get(k);
          if (!o || !now.has(o.x.parent)) continue;
          const oldP = o.x.parent;
          let p = oldP; const way = [];
          if (!held(k)) {
            for (let n = 0; p != null && (now.has(p) || held(p)) && !leftM.has(p) && n++ < at.size;) way.push(p), p = above(p);
            if (leftM.has(p)) p = leftM.get(p); else if (p != null && (now.has(p) || held(p))) p = undefined; way.forEach(i => leftM.set(i, p));
            if (p === k) p = undefined;
          } else {
            for (let n = 0; p != null && now.has(p) && !left.has(p) && n++ < at.size;) way.push(p), p = above(p);
            if (left.has(p)) p = left.get(p); else if (now.has(p)) p = undefined; way.forEach(i => left.set(i, p));
          }
          if (p != null) { o.x.parent = p; tx.onReparent(k, o, oldP, p); }
          else { delete o.x.parent; tx.onReparent(k, o, oldP, null); }
        }
        const touchedEdges = new Map();
        for (const k of now) {
          const o = at.get(k);
          if (!o || (o.owner && now.has(o.owner.id))) continue;
          if (o.kind === 'edge') {
            tx.preparePos(o.list, o.view ? tx.viewIdx.get(o.view) : -1);
            let l = touchedEdges.get(o.list); if (!l) touchedEdges.set(o.list, l = []);
            l.push(o.x);
          }
          if (o.list[o.idx] === o.x) { o.list[o.idx] = DROP; tx.dirty.add(o.list); }
          else { tx.compact(o.list); const pos = o.list.indexOf(o.x); if (pos >= 0) { o.list[pos] = DROP; tx.dirty.add(o.list); } }
        }
        tx.clearRefs(now, null, (dList, cur) => addTouched(touchedEdges, dList, cur));
        let needReset = false;
        for (const k of now) if (!tx.dropFromState(k, at.get(k))) needReset = true;
        followTouched(tx, m, touchedEdges);
        clearBoxChanges(m, beforeBoxes, tx);
        tx.boxCheckAfter(now, null);
        now.forEach(id => gone.add(id));
        if (needReset) tx.reset();
        return;
      }
      const kids = new Map(), names0 = lineNames(m), beforeBoxes = boxCheckViews(m);
      for (const [k, o] of at) if ((o.kind === 'node' || o.kind === 'member') && o.x.parent != null) { if (!kids.has(o.x.parent)) kids.set(o.x.parent, []); kids.get(o.x.parent).push(k); }
      const held = makeHeld(at), above = makeAbove(at);
      const take = id => { for (const s = [id]; s.length;) { const k = s.pop(), r = at.get(k); if (!r || now.has(k)) continue; now.add(k); const h = held(k);
        arr(r.x.members).forEach(y => isObj(y) && s.push(y.id)); arr(kids.get(k)).forEach(x => (!h || held(x)) && s.push(x)); } }; // what it owns goes with it
      take(c.id);
      // lines to what is gone go too, lines to those lines, a timeline's items, and what a type's refs cascade (a reply with its call)
      const by = new Map(); for (const [k, o] of at) [...o.kind === 'edge' ? [o.x.from, o.x.to] : o.kind === 'time' ? [o.x.lifeline, o.x.from, o.x.to] : [],
        ...Object.entries(propRefs(o.x.type)).flatMap(([p, how]) => /\bcascade\b/.test(how) ? [].concat(dig(o.x, p)) : [])].forEach(i => by.has(i) ? by.get(i).push(k) : by.set(i, [k]));
      for (const id of now) arr(by.get(id)).forEach(take); // a Set's loop meets what take adds to it
      // a refs list marked `empties` (a flow's conveyed) takes its element when every id it lists is gone: never left naming nothing (audit 19)
      const lists = []; for (const [k, o] of at) Object.entries(propRefs(o.x.type)).forEach(([p, how]) => { const v = dig(o.x, p);
        if (/\bempties\b/.test(how) && isArr(v) && v.length) lists.push([k, v]); });
      for (let more = true; more;) { more = false; for (const [k, v] of lists) if (!now.has(k) && v.every(i => now.has(i))) { more = true; take(k); for (const id of now) arr(by.get(id)).forEach(take); } }
      // what stays in something gone goes to its nearest owner left; an operand's messages to its fragment's parent
      const left = new Map(); // a gone id's nearest owner left, once found
      const leftM = new Map(); // the same for a model element: past what one view alone holds too
      for (const [k, o] of at) if (!now.has(k) && now.has(o.x.parent)) { let p = o.x.parent; const way = [];
        if (!held(k)) { // a model element: to its nearest owner left that no view alone holds, else none (as mindmap's remove lifts a topic, audit 22)
          for (let n = 0; p != null && (now.has(p) || held(p)) && !leftM.has(p) && n++ < at.size;) way.push(p), p = above(p);
          if (leftM.has(p)) p = leftM.get(p); else if (p != null && (now.has(p) || held(p))) p = undefined; way.forEach(i => leftM.set(i, p));
          if (p === k) p = undefined; } // round a loop back to itself: none
        else { for (let n = 0; p != null && now.has(p) && !left.has(p) && n++ < at.size;) way.push(p), p = above(p);
          if (left.has(p)) p = left.get(p); else if (now.has(p)) p = undefined; way.forEach(i => left.set(i, p)); }
        if (p != null) o.x.parent = p; else delete o.x.parent; }
      const ls = new Map(); for (const [k, o] of at) if (now.has(k) && !(o.owner && now.has(o.owner.id))) (ls.get(o.list) || ls.set(o.list, new Set()).get(o.list)).add(o.x);
      ls.forEach((xs, l) => { let j = 0; for (let i = 0; i < l.length; i++) if (!(i in l)) delete l[j++]; else if (!xs.delete(l[i])) l[j++] = l[i]; l.length = j; }); // its first time in its list, as indexOf found
      for (let found = refs(m, now); found.length; found = refs(m, now)) clear(m, found); // a line without an id to a gone line goes in a second round
      follow(m, names0);
      clearBoxChanges(m, beforeBoxes);
      now.forEach(id => gone.add(id));
      return;
    }
    case 'reparent': {
      if (!('parent' in c)) throw new Error('reparent: give `parent`, or null for none');
      const e = need(c.id);
      if (e.kind === 'member') throw new Error(`reparent: "${c.id}" is a member of "${e.owner.id}": move it to another owner with move`);
      if (c.parent == null) { const oldP = e.x.parent; delete e.x.parent; if (tx && oldP != null) tx.onReparent(c.id, e, oldP, null); return; }
      const p = need(c.parent);
      if (p.kind === 'edge' || p.kind === 'time') throw new Error(`reparent: "${c.parent}" is not an owner`);
      if (inside(c.id, c.parent)) throw new Error(`reparent: "${c.id}" would end up inside itself`);
      ownParent(at, 'reparent', c.id, c.parent, e.view);
      const oldP = e.x.parent;
      e.x.parent = c.parent;
      if (tx) tx.onReparent(c.id, e, oldP, c.parent);
      return;
    }
    case 'addView': {
      const v = c.view, list = arrPut(m, 'views');
      if (!isObj(v) || typeof v.id !== 'string') throw new Error('addView: a view is an object with a string id');
      if (list.some(x => isObj(x) && x.id === v.id)) throw new Error(`addView: view "${v.id}" is there already`);
      const atIdx = place(list, c.index), vCopy = copyOf(v);
      if (tx) tx.flushTypedBoxes(false);
      list.splice(atIdx, 0, vCopy);
      if (tx) tx.onAddView(vCopy, atIdx, c.index == null);
      return;
    }
    default: throw new Error(`${jsonText(c.op)} is not a command (set, add, move, hide, delete, reparent, addView)`);
  }
}

/* A line the transaction added ends on an element (a node, a member, a line, a fragment) or a box of a view, at the end of the
   transaction (an end added after it counts), else the transaction throws with validate()'s code: a line to nothing drew as a
   hole and only validate() said so (audit A3). A line added and deleted again is not asked of */
function endsCheck(m, cmds) {
  const lines = cmds.filter(c => isObj(c) && c.op === 'add' && c.owner == null && isLine(c.element) && typeof c.element.id === 'string');
  if (!lines.length) return;
  const at = index(m), boxes = new Set(arr(m.views).flatMap(v => (isObj(v) ? arr(v.containers) : []).map(c => isObj(c) && c.id)));
  for (const c of lines) { const e = at.get(c.element.id); if (!e || e.kind !== 'edge') continue;
    for (const k of ['from', 'to']) { const id = e.x[k];
      if (!at.has(id) && !boxes.has(id)) { const err = new Error(`add: ${jsonText(id)} is neither a card nor a box: line ${jsonText(c.element.id)} would end on nothing`); err.code = 'edge-unknown-end'; throw err; } } }
}

/* apply(model, commands): the model after a transaction (a command, or a list of them run in order). See above. */
export function apply(model, commands) {
  if (!isObj(model)) throw new TypeError('apply() needs a model');
  let cmds;
  try {
    cmds = Array.isArray(commands) ? copyOf(commands) : [isObj(commands) ? copyOf(commands) : commands];
  } catch {
    throw new TypeError('apply() needs a command or a list of commands');
  }
  if (!isArr(cmds)) throw new TypeError('apply() needs a command or a list of commands');
  const m = copyOf(model), gone = new Set(); // a host's function stays as it is (audit 24)
  const tx = cmds.length > 1 ? makeTx(m) : null;
  for (const c of cmds) {
    // a command that can make a card a drawn box, or empty a box (add, reparent, move, set): the drawn boxes of each view a
    // story or tour is on, before and after, and what names them follows (delete and hide look for themselves; audit 88, 89)
    const before = isObj(c) && BOXY.has(c.op) ? (tx ? tx.boxCheck(c) : boxCheckViews(m)) : [];
    run(m, c, gone, tx); clearBoxChanges(m, before, tx);
  }
  if (tx) {
    tx.compactAll();
    tx.flushTypedBoxes(true);
  }
  endsCheck(m, cmds);
  return m;
}
