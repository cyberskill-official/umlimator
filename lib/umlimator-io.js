import { _um } from './umlimator-core.min.js';
const { migrate, canon, canonDeep, jsonText, labelOr, elName, oneNamed, isGone, labelProblem, markedCopy, propTextProblems, versionProblem, typedProblems, lineNames, namesOf, listOf, unreadable, copyOf, tooBigList, hasBadList, textOf, nameTable, usedIds, isTypedModel, normalizeGrid, registerDiagramType, loadDiagramPack, loadSubsystem, diagramOf, kindWord, untypedKind, untypedLine, aWord, aKind, countOf, drawnKind, propRefs, idTable, TYPED, ownNodes, everyOwn, heldBy, ownGuard, validatePass, withValidatePass, passCtx, CONTROLS_FOR_TYPE, warn, held, history, references, apply, trimDash, measureText, measured, esc, XML_BAD, inline, md, firstSentence, unstop, mdPlain, spanCounts, textW, widest, brLines, linesW, sansW, hostMeasure, graphemeEnds, firstGrapheme, joinWords, wrapLines, wrap2, clauseFit, fit, lastOk, glyph, EDGE_BREAK, EDGE_LH, markShape, num, r2, accentRing, boxOut, portsOn, sidePorts, SHAPE, SHAPE_NAMES, shapeOf, cardLook, tabAfter, boxTabAt, tabLine, drawnPts, trimLine, roundPath, svgOf, BARY_SWEEPS, ROW_SWEEPS, FLOW_MIN, FLOW_CAP, FLOW_WAYS, FAN_IN, FAN_TRIES, CROSS_CAP, OUTSIDE_TRIES, SCORE_WEIGHTS, LABEL_PASSES, BRANCH_BALANCE, STABLE_SLACK, STABLE_WEIGHTS, SNAKE_AT, SNAKE_SLACK, SHUT_BOXES, boxPassType, throughBoxes, onBorder, detour, behind, boxClash, boxThroughIssues, routeAudit, overlapIssues, throughIssues, leaveIssues, setDefaultLayoutRunner, registerLayoutEngine, getLayoutEngine, listLayoutEngines, runLayeredLod, KIND, MAPK, ALIAS, hasKey, kindOf, SIGIL, NOTED, plainViews, WIRES, badgesOf, toneOf, tabW, boxTitleW, mapTabs, mapNodeW, layout, check, edgeRefIds, lodGeo, layoutAsync } = _um;
const { TR_MAX, trScan, parseTransition, printTransition, transitionText } = (() => {
/* ---------- the transition micro-syntax (work package 4.2, notes/stage-4.md §7) ----------
   UML's `trigger-list ['[' guard ']'] ['/' effect]`, shared by the state machine's transitions and internal transitions,
   the activity's and the overview's flow labels (src/uml/flow.js) and the Mermaid state reader:
   - the trigger runs to the first [ or / outside brackets and parentheses: evt(a/b), pay(amount[0]), after 30 days, a, b;
   - the guard runs from that [ to its matching ], brackets and parentheses nested in it (max(a, b[1]) > 2, x / y > 1);
   - the effect is everything after the first / outside the guard: any text.
   Each part is trimmed text, or undefined when absent or empty. Refused, as { error }: an unbalanced or crossed [, ], ( or
   ) in the trigger or the guard; a second guard, or any text between the guard and the /; a text over 4,096 characters.
   Hand-written and linear, no regular expression (risks.md R2, E3). Ships in lib/umlimator-all.js only. */

const TR_MAX = 4096, TR_OPEN = { '[': ']', '(': ')' }, TR_CLOSE = { ']': '[', ')': '(' };
const trPart = x => { const s = x == null ? '' : String(x).trim(); return s === '' ? undefined : s; };

// the parts and where the effect's / is (-1 for none), so a caller can tell "a /" from "a / x"; form: what the error says the text should be; allowEffect: false for flows
function trScan(text, form = 'a transition is trigger [guard] / effect', allowEffect = true) {
  const s = String(text ?? ''), fail = why => ({ error: `${form}: ${why}` });
  if (s.length > TR_MAX) return fail(`the text is over ${TR_MAX} characters`);
  const stack = []; let i = 0, guardAt = -1, guardEnd = -1, slash = -1;
  for (; i < s.length && slash < 0; i++) { const c = s[i];
    if (guardEnd >= 0) { // after the guard: spaces, then (for transitions) the effect's /
      if (c === '/') slash = i; else if (c === '[') return fail('it has a second guard'); else if (c.trim()) return fail(allowEffect ? `"${c}" after the guard, where only / effect may follow` : `"${c}" after the guard: nothing may follow the guard`);
    } else if (TR_OPEN[c]) { if (!stack.length && c === '[' && guardAt < 0) guardAt = i; stack.push(c); }
    else if (TR_CLOSE[c]) { const o = stack.pop(); if (o !== TR_CLOSE[c]) return fail(`the ${c} at ${i + 1} ${o ? `meets an open ${o}` : 'closes nothing'}`); if (!stack.length && guardAt >= 0) guardEnd = i; }
    else if (c === '/' && !stack.length) slash = i;
  }
  if (stack.length) return fail(`the ${stack[stack.length - 1]} it opens is not closed`);
  const tEnd = guardAt >= 0 ? guardAt : slash >= 0 ? slash : s.length;
  return { trigger: trPart(s.slice(0, tEnd)), guard: guardAt >= 0 ? trPart(s.slice(guardAt + 1, guardEnd)) : undefined, effect: slash >= 0 ? trPart(s.slice(slash + 1)) : undefined, slash };
}
function parseTransition(text, form) { const r = trScan(text, form); return r.error ? r : { trigger: r.trigger, guard: r.guard, effect: r.effect }; }

// the parts as drawn: "trigger [guard] / effect", each part left out when absent. A text the parser may read otherwise
// (a host wrote "[" or "/" into a trigger) is drawn so too: printTransition says whether it reads back
const transitionText = p => [trPart(p && p.trigger), trPart(p && p.guard) && `[${trPart(p.guard)}]`, trPart(p && p.effect) && `/ ${trPart(p.effect)}`].filter(Boolean).join(' ');

// the text that reads back as the same parts (trimmed, an empty part absent), or null when none does (§7.1): the line is
// then drawn by transitionText, warned of by label-syntax, and edited part by part in the properties panel
function printTransition(p) {
  const t = transitionText(p), r = parseTransition(t);
  return !r.error && ['trigger', 'guard', 'effect'].every(k => r[k] === trPart(p && p[k])) ? t : null;
}
return { TR_MAX, trScan, parseTransition, printTransition, transitionText };
})();
const { interactionProblems } = (() => {
/* ---------- interaction semantics, shared by uml.sequence and uml.communication (work package 3.1) ----------
   What a view's messages mean, with no layout and no DOM (notes/stage-3.md §3.2, §5.2, §6.3; model.md rows 11 and 12):
   the occurrences in time order with the operands they lie in, the activation bars by the five rules of
   notes/spike-sequence.md §2.3, the message numbers (S8), the call a new reply answers, and the rules both types check.
   A sequence view's `edges` holds its occurrences inline; a communication view's names model edges, connectors first,
   which the walk passes over. Ships in lib/umlimator-all.js only. */

const IA_ARR = x => (Array.isArray(x) ? x : []), IA_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const SORTS = ['call', 'async', 'reply', 'create', 'delete'];

/* The occurrence walk: { occ, ops }. occ, in time order: { id, i, r, path, el, message, from, to, sort, replyTo, parent },
   where i is the entry's index in view.edges (a slot's index), r its row among the occurrences, path where validate()
   finds it, sort one of SORTS (any other is a call) and null on an interaction use. ops: operand id → { id, el, fragment } */
function interactionWalk(model, view, byIdOpt = null, viOpt = null) {
  const views = viOpt != null ? null : IA_ARR(model && model.views);
  const vi = viOpt != null ? viOpt : (views.includes(view) ? views.indexOf(view) : views.findIndex(v => IA_OBJ(v) && IA_OBJ(view) && v.id === view.id));
  const byId = byIdOpt || new Map(), ops = new Map(), occ = [], seen = new Set();
  if (!byIdOpt) IA_ARR(model && model.edges).forEach((e, k) => { if (IA_OBJ(e) && !byId.has(e.id)) byId.set(e.id, [e, `edges[${k}]`]); });
  IA_ARR(view && view.fragments).forEach(f => { if (IA_OBJ(f)) IA_ARR(f.members).forEach(o => { if (IA_OBJ(o) && !ops.has(o.id)) ops.set(o.id, { id: o.id, el: o, fragment: f }); }); });
  IA_ARR(view && view.edges).forEach((x, i) => {
    const [el, path] = typeof x === 'string' ? byId.get(x) || [] : [x, `views[${vi}].edges[${i}]`];
    const message = IA_OBJ(el) && el.type === 'uml.Message'; // one with no id, or a message with no ends, is the core's error (src/core/model.js)
    if (!IA_OBJ(el) || seen.has(el) || !seen.add(el) || el.id == null || (message ? el.from == null || el.to == null : el.type !== 'uml.InteractionUse')) return;
    const p = IA_OBJ(el.props) ? el.props : {};
    occ.push({ id: el.id, i, r: occ.length, path, el, message, from: el.from, to: el.to,
      sort: message ? (SORTS.includes(p.sort) ? p.sort : 'call') : null, replyTo: p.replyTo ?? null, parent: el.parent ?? null });
  });
  return { occ, ops };
}

// an operand and every operand around it, innermost first (a cycle in `parent` stops the walk)
function operandChain(w, id) {
  const out = []; while (id != null && w.ops.has(id) && !out.includes(id)) { out.push(id); id = w.ops.get(id).fragment.parent; }
  return out;
}
/* whether what lies in operand p, first, and what lies in operand q, after it, never both happen (null: the top level): they
   lie in different operands of one alt, or p in a break that q follows in the operand around it, or at the top level for a
   break there. UML 2.5.1 17.6.3: a break operand is performed instead of the rest of the fragment around it (audit 55) */
const apart = (w, p, q) => { const cq = operandChain(w, q);
  return operandChain(w, p).some(a => { const F = w.ops.get(a).fragment, op = IA_OBJ(F.props) ? F.props.operator : null, inF = cq.some(b => w.ops.get(b).fragment === F);
    return op === 'alt' ? inF && !cq.includes(a) : op === 'break' && !inF && (!w.ops.has(F.parent) || cq.includes(F.parent)); }); };

/* Activations, derived by intervals (notes/spike-sequence.md §2.3): { head, call, to, a, b, depth }, a and b the rows of
   the call that opens it and the message that closes it */
function iaMinPush(h, x) {
  let i = h.length; h.push(x);
  while (i > 0) { const p = (i - 1) >> 1; if (h[p] <= x) break; h[i] = h[p]; i = p; }
  h[i] = x;
}
function iaMinPop(h) {
  const last = h.pop();
  if (!h.length) return;
  let i = 0; const n = h.length;
  while (true) {
    const l = i * 2 + 1, r = l + 1; let s = i;
    if (l < n && h[l] < last) s = l;
    if (r < n && h[r] < (s === i ? last : h[l])) s = r;
    if (s === i) break;
    h[i] = h[s]; i = s;
  }
  h[i] = last;
}
function iaMaxPush(h, x) {
  let i = h.length; h.push(x);
  while (i > 0) { const p = (i - 1) >> 1; if (h[p].a >= x.a) break; h[i] = h[p]; i = p; }
  h[i] = x;
}
function iaMaxPop(h) {
  const top = h[0], last = h.pop();
  if (h.length) {
    let i = 0; const n = h.length;
    while (true) {
      const l = i * 2 + 1, r = l + 1; let s = i;
      if (l < n && h[l].a > last.a) s = l;
      if (r < n && h[r].a > (s === i ? last.a : h[l].a)) s = r;
      if (s === i) break;
      h[i] = h[s]; i = s;
    }
    h[i] = last;
  }
  return top;
}
function barsOf(w) {
  const ms = w.occ.filter(o => o.message), bars = [];
  // Pre-index replies, per-lifeline touching messages, and next sent row per caller in O(N) so each call resolves in O(log N)
  const lastReply = new Map(), touch = new Map(), nextR = new Array(ms.length);
  const putTouch = (id, m) => { let a = touch.get(id); if (!a) { a = []; touch.set(id, a); } a.push(m); };
  for (let k = 0; k < ms.length; k++) {
    const m = ms[k];
    if (m.sort === 'reply' && m.replyTo != null) lastReply.set(m.replyTo, m);
    putTouch(m.from, m);
    if (m.to !== m.from) putTouch(m.to, m);
  }
  const nextFrom = new Map();
  for (let k = ms.length - 1; k >= 0; k--) {
    const m = ms[k];
    nextR[k] = nextFrom.get(m.from);
    nextFrom.set(m.from, m.r);
  }
  for (let k = 0; k < ms.length; k++) {
    const c = ms[k];
    if (c.sort !== 'call') continue; // 1: a call opens one on its receiver at its row; 4: nothing else opens one
    let end = lastReply.get(c.id);
    if (end && end.r <= c.r) end = undefined; // 2: the last reply naming it, in any operand
    if (!end && c.from !== c.to) { // 3: back when its caller next sends, after the receiver's own last message before that; a self-call at once
      const until = nextR[k] ?? Infinity, T = touch.get(c.to);
      if (T && T.length) {
        let idx = -1;
        if (T[T.length - 1].r < until) idx = T.length - 1;
        else {
          let lo = 0, hi = T.length - 1;
          while (lo <= hi) { const mid = (lo + hi) >> 1; if (T[mid].r < until) { idx = mid; lo = mid + 1; } else hi = mid - 1; }
        }
        if (idx >= 0 && T[idx].r > c.r) end = T[idx];
      }
    }
    end = end || c; bars.push({ head: c.to, call: c.id, to: end.id, a: c.r, b: end.r, self: c.from === c.to });
  }
  /* 5: one level deeper for each bar of its lifeline it starts inside (for bars that nest, the ones that contain it). A bar
     that opens on the row another closes on (rule 3 closes one on an incoming call) only touches it, unless it is a
     self-call: that one is sent from inside the bar and comes back into it */
  const open = new Map();
  for (const x of bars) {
    let h = open.get(x.head);
    if (!h) { h = []; open.set(x.head, h); }
    while (h.length && (h[0] < x.a || (!x.self && h[0] === x.a))) iaMinPop(h);
    x.depth = 1 + h.length;
    iaMinPush(h, x.b);
  }
  return bars;
}

/* The bars of a view, time-axis input (notes/stage-3.md §3.2): [{ head, from, to, depth }], from and to occurrence ids,
   depth 1 for a bar inside no other */
const activationBars = (model, view) => barsOf(interactionWalk(model, view)).map(({ head, call, to, depth }) => ({ head, from: call, to, depth }));

/* Message numbers (S8): a message's place among the messages sent in the activation it is sent from, replies included,
   after that activation's call's number; 1, 2 … at the top level. Map: message id → '1.1.2'. On the diff page a message
   diff() put back removed (change "removed") takes no place: the live ones are numbered as the model after the change numbers
   them, and a removed one keeps the number it had among them all, as before (audit 48). "removed" in any letter case, as it is
   drawn (audit 50: "Removed" drawn removed and numbered live) */
const IA_GONE = x => x !== null && typeof x === 'object' && typeof x.change === 'string' && x.change.toLowerCase() === 'removed';
function messageNumbers(model, view) {
  const E = Array.isArray(model && model.edges) ? model.edges : [], V = view && Array.isArray(view.edges) ? view.edges : null;
  if (E.some(IA_GONE) || (V && V.some(IA_GONE))) {
    const gone = new Set([...E, ...(V || [])].filter(IA_GONE).map(e => e.id)), live = e => !(IA_GONE(e) || (typeof e === 'string' && gone.has(e)));
    const all = ianumber({ ...model, edges: E.filter(live) }, V ? { ...view, edges: V.filter(live) } : view), was = ianumber(model, view);
    gone.forEach(id => { if (was.has(id) && !all.has(id)) all.set(id, was.get(id)); });
    return all;
  }
  return ianumber(model, view);
}
function ianumber(model, view) {
  const w = interactionWalk(model, view), bars = barsOf(w), num = new Map(), count = new Map();
  // Sweep active bars per lifeline using a max-heap by start row (a) with lazy deletion of ended bars (b < m.r)
  const open = new Map();
  let bi = 0;
  w.occ.forEach(m => { if (!m.message) return;
    while (bi < bars.length && bars[bi].a <= m.r) {
      const b = bars[bi++];
      let h = open.get(b.head); if (!h) { h = []; open.set(b.head, h); }
      iaMaxPush(h, b);
    }
    const h = open.get(m.from);
    let act = null;
    if (h) {
      let skipped;
      while (h.length) {
        if (h[0].b < m.r) { iaMaxPop(h); continue; }
        if (h[0].call === m.id) { (skipped ||= []).push(iaMaxPop(h)); continue; }
        act = h[0]; break;
      }
      if (skipped) for (const b of skipped) iaMaxPush(h, b);
    }
    const k = act ? act.call : null, n = (count.get(k) || 0) + 1; count.set(k, n);
    num.set(m.id, act ? `${num.get(act.call)}.${n}` : `${n}`); });
  return num;
}

/* The call a new reply from `from` to `to` answers (§5.2): the latest call from its receiver to its sender before the
   slot `at` ({ index, parent }; absent: the end) that no reply answers, where a reply, or a call, that never happens with
   the slot (another operand of an alt, a break the slot follows, or one the slot lies in and the reply follows) does not
   count. Its id, or null */
function replyCallFor(model, view, from, to, at) {
  const w = interactionWalk(model, view), ms = w.occ.filter(o => o.message), idx = at && at.index != null ? at.index : Infinity, where = at ? at.parent ?? null : null;
  const repliesByCall = new Map();
  for (const r of ms) if (r.sort === 'reply' && r.replyTo != null) {
    let a = repliesByCall.get(r.replyTo); if (!a) { a = []; repliesByCall.set(r.replyTo, a); } a.push(r);
  }
  for (let k = ms.length - 1; k >= 0; k--) { const c = ms[k];
    if (c.i < idx && c.sort === 'call' && c.from === to && c.to === from && !apart(w, c.parent, where)
      && !(repliesByCall.get(c.id) || []).some(r => r.r > c.r && !(r.i < idx ? apart(w, r.parent, where) : apart(w, where, r.parent)))) return c.id; }
  return null;
}

/* ---- the shared validators (notes/stage-3.md §4.3, §6.4). Each problem: { level, rule, path, message, ids }, as in
   src/uml/class.js. In a communication view there are no operands, so reply-once holds a call to one reply ---- */
const INTERACTION_RULES = {
  'reply-call': 'a reply names an earlier call of the view in replyTo, and goes back along it',
  'reply-once': 'two replies to one call lie in different operands of one alt, or the first in a break the second follows',
  'create-once': 'a lifeline is created at most once, by the first message to or from it, never by itself',
  'delete-once': 'a lifeline is deleted at most once, by the last message to or from it, never by itself',
  sort: 'a message\'s sort is call, async, reply, create or delete; any other is drawn as a call',
};
const iaRemoved = (view, e) => isGone(e) || (IA_OBJ(e) && typeof e.id === 'string' && IA_OBJ(view) && IA_OBJ(view.diffMarks) && IA_OBJ(view.diffMarks.marks) && Object.hasOwn(view.diffMarks.marks, e.id) && view.diffMarks.marks[e.id] === 'removed');
function interactionProblems(model, view, w = interactionWalk(model, view)) {
  if (IA_OBJ(view) && isGone(view)) return [];
  const ms = w.occ.filter(o => o.message && !iaRemoved(view, o.el)), byId = new Map(ms.map(m => [m.id, m])), replies = new Map(), out = [];
  const nm = m => `${m.id}${m.el.label != null && m.el.label !== '' ? ` ("${m.el.label}")` : ''}`;
  const say = (rule, m, at, ids, msg, level = 'error') => out.push({ level, rule, path: m.path + at, ids: ids.filter(x => x != null), message: `${rule}: ${msg}` });
  // each lifeline's messages in row order (ms is), a message's place among its receiver's, and its first create: create-once and
  // delete-once look at the receiver's earlier or later messages alone, not every message (audit 68: linear in creates and deletes)
  const along = new Map(), place = new Map(), firstMade = new Map(), put = (k, m) => { if (!along.has(k)) along.set(k, []); along.get(k).push(m); };
  ms.forEach(m => { put(m.from, m); if (m.to !== m.from) put(m.to, m); place.set(m, along.get(m.to).length - 1); if (m.sort === 'create' && !firstMade.has(m.to)) firstMade.set(m.to, m); });
  ms.forEach(m => {
    const raw = IA_OBJ(m.el.props) ? m.el.props.sort : undefined, c = byId.get(m.replyTo);
    if (!SORTS.includes(raw)) say('sort', m, '.props.sort', [m.id], `${nm(m)} has ${raw === undefined ? 'no sort' : `sort ${jsonText(raw)}`}, not one of ${SORTS.join(', ')}: it is drawn as a call`, 'warning');
    if (m.sort === 'reply') {
      if (m.replyTo == null) say('reply-call', m, '.props', [m.id], `${nm(m)} names no call in replyTo`, 'warning');
      else if (!c || c.r > m.r || c.sort !== 'call') say('reply-call', m, '.props.replyTo', [m.id, c && c.id], `${nm(m)} answers ${jsonText(m.replyTo)}, which is not an earlier call of this view`);
      else if (m.from !== c.to || m.to !== c.from) say('reply-call', m, '', [m.id, c.id], `${nm(m)} runs from ${m.from} to ${m.to}, not back along ${nm(c)} (${c.from} to ${c.to})`);
      if (c && c.sort === 'call' && c.r < m.r) {
        const was = replies.get(c.id), e = was && was.find(o => !apart(w, o.parent, m.parent));
        if (e) say('reply-once', m, '.props.replyTo', [c.id, e.id, m.id], `${nm(e)} and ${nm(m)} both answer ${nm(c)}, and do not lie in different operands of one alt, nor the first in a break the second follows`);
        if (was) was.push(m); else replies.set(c.id, [m]); } }
    // a lifeline does not create or delete itself: the connect hook refuses one, so validate reports one (audit 12)
    // one alt's operands exclude each other, as for reply-once, and a break what follows it; but the head is drawn at the first create, so nothing reaches
    // the lifeline before that, in any operand (audit 10)
    if ((m.sort === 'create' || m.sort === 'delete') && m.to != null && m.from === m.to) say(m.sort + '-once', m, '', [m.id, m.to], `${nm(m)} ${m.sort}s ${m.to}, its own sender: a lifeline does not ${m.sort} itself`);
    else if (m.sort === 'create' && m.to != null) { const head = firstMade.get(m.to) === m, L = along.get(m.to), p = place.get(m);
      let e; for (let k = 0; k < p && !e; k++) if (head || !apart(w, L[k].parent, m.parent)) e = L[k];
      if (e) say('create-once', m, '', [m.id, m.to, e.id], e.sort === 'create' && e.to === m.to ? `${m.to} is created twice, by ${nm(e)} and ${nm(m)}` : `${nm(m)} creates ${m.to}, but ${nm(e)} reaches it first`); }
    else if (m.sort === 'delete' && m.to != null) { const L = along.get(m.to); let e; for (let k = place.get(m) + 1; k < L.length && !e; k++) if (!apart(w, m.parent, L[k].parent)) e = L[k];
      if (e) say('delete-once', m, '', [m.id, m.to, e.id], e.sort === 'delete' && e.to === m.to ? `${m.to} is deleted twice, by ${nm(m)} and ${nm(e)}` : `${nm(m)} deletes ${m.to}, but ${nm(e)} reaches it later`); }
  });
  return out;
}

/* ---- what a delete takes from every view (audit 34): one count for the sequence, communication and timing hint lines ---- */
// every change, message and constraint in the model, by kind, once each by id: the timing views' timelines, and the messages of its
// edges and every view's. A lifeline's states and the core's cascade reach all of them, not one view's (audit 33)
const interactionEvery = model => { const vs = IA_ARR(model && model.views).filter(IA_OBJ), tl = vs.filter(v => v.diagram === 'uml.timing' && IA_OBJ(v.timeline)).map(v => v.timeline);
  const one = xs => [...new Map(xs.filter(x => IA_OBJ(x) && typeof x.id === 'string').map(x => [x.id, x])).values()];
  return { change: one(tl.flatMap(t => IA_ARR(t.changes))), constraint: one(tl.flatMap(t => IA_ARR(t.constraints))),
    message: one([...IA_ARR(model && model.edges), ...vs.flatMap(v => IA_ARR(v.edges))]).filter(e => e.type === 'uml.Message'),
    // and every connector, the model's and a view's own: a deleted lifeline takes its connectors from every communication view (audit 35)
    connector: one([...IA_ARR(model && model.edges), ...vs.flatMap(v => IA_ARR(v.edges))]).filter(e => e.type === 'uml.Connector') }; };
// what the commands took, read off the model after (next): each kind's elements the model held and holds no more, anywhere
const interactionGone = (model, next) => { const was = interactionEvery(model), still = new Set(Object.values(interactionEvery(next)).flat().map(x => x.id));
  return Object.fromEntries(Object.entries(was).map(([w, xs]) => [w, xs.filter(x => !still.has(x.id))])); };
// "4 changes and 1 constraint": the counts that are not 0, in that order (k: kind → count)
const interactionCounts = (k, kinds = ['message', 'connector', 'change', 'constraint']) => kinds.filter(w => k[w]).map(w => countOf(k[w], w)).join(', ').replace(/, ([^,]*)$/, ' and $1');
return { interactionProblems };
})();
/* ---------- What the seven Mermaid readers share (audit 24): a front-matter title, and text cut to a length ----------
   They share one scope in lib/umlimator-all.js, so this file is loaded before them.
   Mermaid reads front matter with js-yaml: a value is plain, "double quoted" (with backslash escapes) or 'single quoted'
   ('' is a quote), and a # after a space, or at the start, begins a comment.

   mermaidTitle(val) -> { title, rest }: val is the text after `title:`, trimmed. title is the value; rest is what a
   line holds after a closed quote that is no comment (the caller says it is not read), cut to 60 letters, or null. A
   plain value ends at its comment. A double-quoted value is read as JSON reads it, which covers YAML's common escapes;
   one JSON does not read keeps its text between the quotes. A quote never closed on its line is read to the line's end.

   mermaidFrontTitle(lines, j) -> { title, rest, end }: the title whose key is on lines[j], read over the lines that
   carry it as js-yaml reads them (audit 25), and end, the last of them. A block scalar (`title: >`, `title: |-`, with
   an indentation digit or not) holds the more-indented lines under it: | keeps their line breaks, > folds them with
   spaces, as YAML folds (a blank line, or a more-indented line, keeps its break). A plain or quoted value goes on over
   the indented lines after it, each joined with one space (a blank line with a line break). Line breaks at the start
   and end of the title are dropped, whatever the chomping indicator says, as a title is drawn on its own. */
function mermaidTitle(val) {
  const q = val[0];
  if (q !== '"' && q !== "'") return { title: val.replace(/(^|\s)#.*$/s, '').trim(), rest: null };
  let k = 1;
  for (; k < val.length; k++) {
    if (q === '"' && val[k] === '\\') k++;
    else if (val[k] === q) { if (q === "'" && val[k + 1] === "'") k++; else break; }
  }
  const span = val.slice(1, k), after = val.slice(k + 1).trim();
  let title = span;
  if (q === "'") title = span.replaceAll("''", "'");
  else { try { title = JSON.parse(`"${span}"`); } catch { /* YAML's own escape, \x41 say: the text as written */ } }
  return { title, rest: after && !after.startsWith('#') ? mermaidClip(after) : null };
}

function mermaidFrontTitle(lines, j) {
  const l = lines[j], val = l.slice(l.indexOf(':') + 1).trim();
  const more = k => k < lines.length && lines[k].trim() !== '---' && (!lines[k].trim() || /^\s/.test(lines[k]));
  let end = j;
  while (more(end + 1)) end++;
  while (end > j && !lines[end].trim()) end--; // blank lines after the value are not its own
  const body = lines.slice(j + 1, end + 1), block = /^([|>])(?:([1-9])[+-]?|[+-]([1-9])?)?(?:\s+#.*)?$/.exec(val);
  if (block) {
    const digit = block[2] || block[3], first = body.find(x => x.trim()); // the indicator's own digit, never one in a comment
    const base = digit ? +digit : first ? first.length - first.trimStart().length : 0;
    let out = '', prev = null, blanks = 0;
    for (let k = 0; k < body.length; k++) {
      const x = body[k];
      if (!x.trim()) { blanks++; continue; }
      if (x.length - x.trimStart().length < base) { end = j + k; break; } // less indented: the block ends (YAML refuses what follows)
      const t = x.slice(base), wide = /^\s/.test(t);
      if (prev === null) out = '\n'.repeat(blanks) + t;
      else if (block[1] === '>' && prev && !wide) out += blanks ? '\n'.repeat(blanks) + t : ' ' + t;
      else out += '\n'.repeat(blanks + 1) + t;
      prev = !wide; blanks = 0;
    }
    return { title: out.replace(/^\n+|\n+$/g, ''), rest: null, end };
  }
  let parts = [val], held = !!val, nl = false; // held: a word read so far; nl: a blank line since the last
  for (const x of body) { // in parts, joined once: a title over many lines is read in linear time (hostile input, R2)
    const y = x.trim();
    if (!y) { parts.push('\n'); nl = true; continue; }
    if (!held) parts = []; // what came before held no word: the title starts here
    parts.push(nl || !held ? y : ` ${y}`);
    held = true; nl = false;
  }
  const ft = mermaidTitle(parts.join(''));
  return { title: ft.title.replace(/^\n+|\n+$/g, ''), rest: ft.rest, end };
}

// s cut to its first n UTF-16 units, one less where the cut would fall between the two halves of an astral letter, so
// an id or a report never ends in a lone surrogate, which no UTF-8 file, SVG or XML holds
const mermaidCut = (s, n) => (s.length > n && /[\uD800-\uDBFF]/.test(s[n - 1]) ? s.slice(0, n - 1) : s.slice(0, n));
// the character a numeric entity code (#n;) names, above U+10FFFF as U+10FFFF; one that XML 1.0 cannot hold (#0;, a C0
// control other than tab, line feed and carriage return, a lone surrogate, U+FFFE or U+FFFF) as U+FFFD, and bad(code)
// told, as the BPMN reader does: a raw one would make the model's SVG and XML exports not well-formed (audit 47)
function mermaidChar(n, code, bad) {
  const v = Math.min(n, 0x10ffff);
  if (v === 9 || v === 10 || v === 13 || (v >= 0x20 && v <= 0xd7ff) || (v >= 0xe000 && v <= 0xfffd) || v >= 0x10000) return String.fromCodePoint(v);
  bad?.(code);
  return '\uFFFD';
}
// the report's message for such a code, said as approximated
const mermaidBadChar = code => `${mermaidClip(code)} names no character SVG or XML can hold: read as U+FFFD`;

// a character written as itself that XML 1.0 cannot hold (a C0 control other than tab, line feed and carriage return,
// U+FFFE, U+FFFF, a lone surrogate): mermaidLegal(s, bad) gives s with each as U+FFFD, and bad(what) told once, naming the
// first, when s held one. The entity codes' rule (mermaidChar) for the raw spelling, which reached the model unsaid: every
// reader (the seven Mermaid ones, Structurizr's, DBML's, BPMN's) passes its text through it (audit 48). Linear
const MERMAID_RAW = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/u, MERMAID_RAWS = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu;
function mermaidLegal(s, bad) {
  const m = MERMAID_RAW.exec(s);
  if (!m) return s;
  bad?.(`the character U+${m[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`);
  return s.replace(MERMAID_RAWS, '\uFFFD');
}
// the report's message for such a character, said as approximated
const mermaidRawChar = what => `${what}, which SVG or XML cannot hold, is read as U+FFFD`;
// a Mermaid reader's whole text through mermaidLegal, each line that held one said once by say(line, ...)
function mermaidScrub(text, say) {
  if (!MERMAID_RAW.test(text)) return text;
  const parts = text.split(/(\r\n?|\n)/);
  for (let k = 0; k < parts.length; k += 2) parts[k] = mermaidLegal(parts[k], what => say(k / 2 + 1, 'approximated', mermaidRawChar(what)));
  return parts.join('');
}

// Mermaid's "string" token ("[^"]*") runs over line breaks (audit 49). mermaidOver(lines, say) -> over(i, s): s is line
// i's statement, trimmed, with a string left open; over gives { s, i, rest }: s and the lines after it joined with line
// feeds, to the first that closes every string (an odd count of " on it), its own indent kept, i that line's index, and
// rest the lines after s that are joined; or null when no later line closes it. Which line closes from where is found
// once, on first use: linear in the text. Mermaid takes out a %% comment line (/^\s*%%(?!{)[^\n]+\n?/gm, with the blank
// lines before it) before it reads any string, so such a line is not joined and its " count nothing; said, when a
// say(line, status, message) is given, once per string at its first such line (audit 51)
const MERMAID_COMMENT = /^\s*%%(?!\{)./s, mermaidComment = l => MERMAID_COMMENT.test(l);
// the lines of a string after its first, less each %% comment line and the blank lines before it: { kept, cut }, cut the
// index of the first comment line or -1
function mermaidUncomment(ls) {
  const kept = [];
  let cut = -1;
  ls.forEach((l, k) => {
    if (!mermaidComment(l)) { kept.push(l); return; }
    while (kept.length && !kept.at(-1).trim()) kept.pop();
    if (cut < 0) cut = k;
  });
  return { kept, cut };
}
const MERMAID_IN_STRING = 'a %% line inside a "string" is a comment to Mermaid, which takes it out first: not read';
function mermaidOver(lines, say) {
  let next;
  return (i, s) => {
    if (!next) {
      next = new Int32Array(lines.length + 1).fill(-1);
      for (let k = lines.length - 1; k >= 0; k--) next[k] = !mermaidComment(lines[k]) && (lines[k].split('"').length - 1) % 2 ? k : next[k + 1];
    }
    const m = next[i + 1];
    if (m < 0) return null;
    const { kept: rest, cut } = mermaidUncomment(lines.slice(i + 1, m + 1)), kept = [s, ...rest];
    if (cut >= 0 && say) say(i + 2 + cut, 'approximated', MERMAID_IN_STRING);
    return { s: kept.join('\n').trim(), i: m, rest: kept.slice(1) };
  };
}
// whether a " opened in s is left open; stop(k) says where reading ends outside a string (a label's : say); with ticks, a
// `name` outside a string is its own token, as in Mermaid's class lexer, so a " inside it is a plain character (audit 60)
function mermaidOpen(s, stop = () => false, ticks = false, from = 0) {
  let open = false;
  for (let k = from; k < s.length; k++) {
    if (s[k] === '"') open = !open;
    else if (!open && ticks && s[k] === '`' && s.indexOf('`', k + 1) > k) k = s.indexOf('`', k + 1);
    else if (!open && stop(k)) break;
  }
  return open;
}

// a report's quote of the source: up to 60, else its first 57 and ...
const mermaidClip = s => (s.length > 60 ? mermaidCut(s, 57) + '...' : s);

// a reader's say(line, status, message) into report, which lists MERMAID_REPORT_MAX items, then counts the rest in one
// last item, kept current as more come (audit 30): a report stays proportionate to the input, as DBML's and BPMN's do (R2)
// mermaidSort(report) sorts the items by line, stable, the counting item kept last
// a label that is a number or true is written as its text, as the model draws it (audit 30) and every writer writes it (audit 31);
// any other value is returned as it is, for the writer to refuse
const mermaidText = x => (typeof x === 'number' || typeof x === 'boolean' ? String(x) : x);
// text of any value for writer comments: an object whose String() and Symbol.toStringTag throw gives '(unreadable)'
const mermaidTxt = s => { try { if (Array.isArray(s) && tooBigList(s, false)) return Object.prototype.toString.call(s); return String(s); } catch { try { return Object.prototype.toString.call(s); } catch { return '(unreadable)'; } } };
// a value quoted for a writer's %% not written: comment: strings as they are, non-text via jsonText (never [object Object])
// a writer's text with no %%{...}%% directive in its notes: Mermaid reads one anywhere in a file, inside a comment or a
// string too. A hint or a name that would hold "%%{" is never written (mermaidHintOk: the writer names it in a note
// instead), and a label writes % as an entity, so only a `%% not written:` note can hold one: there it is cut as "#37;%{",
// as a note is read by people, not by the reader (audit R4). No other line is changed, so a hint reads back as written
// The note runs to the next \r or \n: `.` and `$` would stop at U+2028 or U+2029 and leave a "%%{" after them (audit R6)
const MERMAID_NOTE = /^[ \t]*%% not written:[^\r\n]*/gm;
const mermaidNoDirective = text => text.replace(MERMAID_NOTE, l => l.replace(/%%\{/g, '#37;%{'));
// whether a writer may write s as a hint's value or a name: not when it holds "%%{", a directive to Mermaid, nor NEL, VT
// or FF, which other readers take as line ends, nor "%%" after U+2028 or U+2029 (and spaces): Mermaid's comment cleanup is
// /^\s*%%.../m, whose ^ starts a line there, so it would cut the rest of the line and join the next one to it (audit R6).
// U+2028 and U+2029 stay otherwise, as a hint keeps them (audit 97). A writer's flat() writes all five as spaces in a
// note, where `.` and `$` would stop at U+2028 and U+2029
const mermaidHintOk = s => typeof s !== 'string' || (!s.includes('%%{') && !/[\u0085\v\f]|[\u2028\u2029]\s*%%/.test(s));
// a front matter title as a YAML double-quoted string: JSON's, its "%%{" written %\u0025{, which YAML and the readers'
// JSON read back as %, so the title holds no directive; U+2028, U+2029 and NEL, which JSON leaves raw and YAML 1.1 and
// JavaScript's ^ take as line ends, are written as \u escapes too, so the title stays on its line (audit R6)
const mermaidYamlJson = t => JSON.stringify(t).replace(/%(?=%\{)/g, '\\u0025').replace(/[\u2028\u2029\u0085]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const mermaidSaid = v => (typeof v === 'string' ? v : jsonText(v) ?? mermaidTxt(v));
const MERMAID_REPORT_MAX = 1000, MERMAID_TAILS = new WeakSet();
function mermaidSort(report) {
  report.sort((a, b) => a.line - b.line); // stable: one line's items keep their order
  const k = report.findIndex(x => MERMAID_TAILS.has(x));
  if (k >= 0) report.push(report.splice(k, 1)[0]);
  return report;
}
function mermaidSay(report) {
  let tail = null, at = -1, more = 0;
  return (line, status, message) => {
    if (report.length < MERMAID_REPORT_MAX) { report.push({ line, status, message }); return; }
    if (report[at] !== tail || !tail) { tail = { line: '', status: 'skipped', message: '' }; MERMAID_TAILS.add(tail); at = report.push(tail) - 1; more = 0; }
    tail.message = `${++more} more items like these: not listed`;
  };
}
/* ---------- Mermaid classDiagram: a reader and a writer (plan.md 1.10; risks.md R1 to R4, R7) ----------
   Written against Mermaid 12.3.0's class diagram page (docs/syntax/classDiagram.md, read 11 Nov 2026). Internal: the CLI
   (`umlimator.py import`) imports this file through Node; a host gets it once the registry is public.

   readMermaidClass(text) -> { model, report }: a version-2 model with one `uml.class` view, in docs/diagrams/model.md's
   vocabulary, and a report of what was not read as written, each item { line, status, message }, status `skipped` or
   `approximated` (R1). The reader is hand-written and linear, and refuses text over MC_LIMIT characters (R2). Ids come
   from the source's names (a class's, a namespace's; a member is <class>.<name>, a relation <from>-<to>, a note
   note-<n>; a repeated one -2, -3 ...; a name with "->" has it as "-", reported), so the same source always gives the
   same ids (R3). It never throws.

   writeMermaidClass(model, viewId?) -> text: one class view as Mermaid. What Mermaid cannot carry is kept in its comments:
   an id the reader would not derive, as `%% id: <id>` (and `%% link-id:` for a note's line) above its statement; an
   element the subset leaves out, as `%% not written: <id> (<type>)`, and a property of one Mermaid has no place for, as
   `%% not written: <id>: <what>` (navigable on an end with a diamond, a parent the view does not show or that is not a
   namespace, a note's parent, an unknown visibility, a stereotype the reader would read as something else, an association
   class's tie to its association). A namespace
   with no class in it is not written, as Mermaid reads no empty one. A member whose text has a line break is not
   written, nor one holding a { or }, nor a line that ends on a member. A model with views is written through its uml.class view; with none of them,
   the text is one `%% not written:` line. A view's layout and present are not written.

   How UML maps onto Mermaid's text, both ways:
   - classes: `<<interface>>`, `<<enumeration>>`, `<<dataType>>`, `<<primitive>>` pick the type, `<<abstract>>` sets
     isAbstract; any other annotation is a stereotype. As Mermaid's addMember, a member's text (a body line, a one-line
     body, `Name : text`) that both starts with << and ends with >> is an annotation, and a `<<x>>` in front of any
     other is the member's stereotype (written back so);
   - attributes: `+name : Type[0..1] = default`, `/` for derived, a closing `$` for static; Mermaid's own `Type name`
     is read too (a :: is part of a type: `-std::string owner`). Operations: `+name(p : T, out q : U) Return` (a parameter's
     `= default`, as `int amount = 0`, is cut off and reported, a parameter having none in the model), a closing `*` abstract, `$` static, or one right after
     the `)` (`draw()$ bool`). `List~int~` is List<int>. In an enumeration a bare name is a literal;
   - relations: `--` an association (`*`, `o` its aggregation, `<`, `>` its navigability, a quoted cardinality
     "role multiplicity" by each end), `--|>` a generalization, `..|>` an interface realization, `..>` a dependency,
     its label `«stereotype» text` after `:`. A relation runs left to right, so a child is on the left of `--|>`;
   - what `..|>` and a lollipop point to is an interface, reported when it is not declared one; Mermaid's `n` and `many`
     are the multiplicity *, reported;
   - a member named twice in one class (an operation with the same parameters' types) is read once, the other reported;
     an interface that realizes another specializes it, and a class that specializes an interface realizes it, reported;
     any other inheritance between two kinds (an interface specializing a class) is skipped, reported;
   - namespaces are packages, dotted (`A.B`) or nested by braces. Mermaid 12.3.0 draws nested braces as nested
     namespaces (docs/syntax/classDiagram.md, "Nested Namespaces (v11.15.0+)"; ClassDB.addNamespace, which names one
     inside P as P.<name>), so a namespace is known by its parent and its name here too. The writer nests by braces, and
     writes dotted, at the top, a namespace whose id is its parent's dotted path (what the reader makes of `A.B`). Mermaid
     splits any namespace's name at its dots, in backticks too, so a dotted id written otherwise (in braces, or at the top
     under a parent the view does not show, which its `%% not written:` line then says Mermaid draws) gives Mermaid a
     namespace the reader does not. Namespaces nest MC_DEEP deep at most: one deeper is read beside the one MC_DEEP deep (flat, in its parent), reported once;
   - notes are comments, `note for` a comment with its line; `direction TB` is down (the default),
     `LR` right; a %%{ ... }%% directive, on one line or several, is passed over. */
const MC_LIMIT = 1 << 20; // characters; a class diagram a person writes is a few kilobytes
const MC_DEEP = 64; // namespaces nest MC_DEEP deep at most (by braces or dots): a deeper one is read beside the one MC_DEEP deep, as the Structurizr reader's SZ_DEEP (R2, audit 72)
const MC_DOTS = 32; // a dotted namespace name's parts: each is a namespace whose id is its path, so a name of n parts costs n * n (R2)
const mcTable = o => Object.assign(Object.create(null), o); // a lookup table: "constructor" or "__proto__" finds nothing in it
// the words the reader dispatches on at a line's start: a class so named is written in backticks
const MC_KEYWORDS = new Set(['note', 'class', 'classDef', 'cssClass', 'direction', 'namespace', 'style', 'click', 'link', 'callback', 'accTitle', 'accDescr']);
const MC_VIS = mcTable({ '+': 'public', '-': 'private', '#': 'protected', '~': 'package' });
const MC_TYPES = mcTable({ interface: 'uml.Interface', enumeration: 'uml.Enumeration', enum: 'uml.Enumeration', datatype: 'uml.DataType', primitive: 'uml.PrimitiveType', primitivetype: 'uml.PrimitiveType' });
const MC_VIEW = 'class-diagram'; // the view's id when the source does not name it
const mcWord = c => c != null && /[\p{L}\p{N}_]/u.test(c);
const mcId = name => String(name).replace(/->+/g, '-'); // an id never holds "->", which names a map's lines by position ("->>" too)

// the first of base, base-2, base-3 ... not in used; where it stopped is kept in next, so asking for one base again
// resumes there and n repeats of a name cost n steps, not n * n (R2)
function mcFree(used, next, base) {
  let k = next.get(base) || 1, id = k > 1 ? `${base}-${k}` : base;
  while (used.has(id)) id = `${base}-${++k}`;
  next.set(base, k);
  return id;
}

// a multiplicity as UML writes it, Mermaid's n and many read as *; null when the text is not one, or its lower bound is
// above its upper
function mcBounds(t) {
  const m = /^(\d+|\*|n|many)(?:\.\.(\d+|\*|n|many))?$/.exec(t);
  if (!m) return null;
  const star = x => (x === 'n' || x === 'many' ? '*' : x), lo = star(m[1]), hi = m[2] == null ? null : star(m[2]);
  if (hi != null && (lo === '*' || (hi !== '*' && +lo > +hi))) return null;
  return hi == null ? lo : `${lo}..${hi}`;
}

// Mermaid's ~generic~ as <generic>: a ~ between two word characters opens, any other one closes an open one
function mcGeneric(s) {
  let out = '', depth = 0;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c !== '~') out += c;
    else if (mcWord(s[k - 1]) && mcWord(s[k + 1])) { out += '<'; depth++; }
    else if (depth > 0) { out += '>'; depth--; }
    else out += c;
  }
  return out;
}

// text in a label, a note or a cardinality: Mermaid's line breaks and entity codes (#quot; #lt; #35;)
function mcText(s, bad) {
  return s.replace(/<br\s?\/?>/gi, '\n').replace(/\\n/g, '\n').replace(/#(quot|lt|gt|amp|\d{1,6});/g, (all, e) =>
    ({ quot: '"', lt: '<', gt: '>', amp: '&' })[e] ?? mermaidChar(Number(e), all, bad));
}

// where whitespace ends, and skipping all whitespace (including newlines/unicode) across statements on a line
function mcSkip(s, k) { while (k < s.length && (s[k] === ' ' || s[k] === '\t')) k++; return k; }
function mcSkipWs(s, k) {
  while (k < s.length) {
    const c = s.charCodeAt(k);
    if (c === 32 || c === 9 || (c > 8 && c < 14) || (c >= 128 && /\s/.test(s[k]))) k++;
    else break;
  }
  return k;
}

// end of a statement outside a class body: stops before an unmatched } outside quotes, backticks before :, and balanced {...}
// after a : at top level (relation label or member), only a trailing } with no { is treated as a block end (audit 15, 19, 58)
function mcStmtEnd(s, from, lastQuote, lastTick, inPkg) {
  let colon = false, hasBrace = false;
  for (let k = from, depth = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '"' && k < lastQuote) k = s.indexOf('"', k + 1);
    else if (c === '`' && !colon && k < lastTick) k = s.indexOf('`', k + 1);
    else if (c === '{') { depth++; hasBrace = true; }
    else if (c === '}') {
      if (depth > 0) depth--;
      else if (!colon || inPkg || (!hasBrace && mcSkipWs(s, k + 1) === s.length)) return k;
    } else if (c === ':' && depth === 0 && s[k + 1] !== ':' && s[k - 1] !== ':') colon = true;
  }
  return s.length;
}

// scan a line inside an open class body: returns { close, reopen }, where close is an unmatched } ending the body or
// -1, and reopen is true when a class/namespace statement opens { before any unmatched } (audit 47, 48)
function mcClassScan(s, from, lastQuote, isDecl) {
  for (let k = from, depth = 0, q = false; k < s.length; k++) {
    const c = s[k];
    if (isDecl && c === '"') { q = !q; continue; }
    if (!isDecl && c === '"' && k < lastQuote) { k = s.indexOf('"', k + 1); continue; }
    if (c === '{') {
      if (isDecl && !q && depth === 0) return { close: -1, reopen: true };
      depth++;
    } else if (c === '}') {
      if (depth > 0) depth--;
      else return { close: k, reopen: false };
    }
  }
  return { close: -1, reopen: false };
}

// a name at k: `quoted in backticks`, or word characters with single dashes (and dots, for a namespace) between them
function mcName(s, k, dots) {
  if (s[k] === '`') { const e = s.indexOf('`', k + 1); return e > k + 1 ? [s.slice(k + 1, e), e + 1, true] : null; }
  let e = k;
  while (e < s.length && (mcWord(s[e]) || ((s[e] === '-' || (dots && s[e] === '.')) && mcWord(s[e - 1]) && mcWord(s[e + 1])))) e++;
  return e > k ? [s.slice(k, e), e, false] : null;
}

// where a ~generic~ that opens at k ends (after its last ~), or -1: a ~ between word characters opens one more
function mcTilde(s, k) {
  for (let e = k, depth = 0; e < s.length; e++) {
    const c = s[e];
    if (c === '~') { if (mcWord(s[e - 1]) && mcWord(s[e + 1]) || e === k) depth++; else if (--depth === 0) return e + 1; }
    else if (c === '{' || c === '}' || c === '\n') return -1;
  }
  return -1;
}

// a name at k as a relation or a member line writes it, its ~generic~ (Square~Shape~) after it: [name, after, generic]
function mcNameG(s, k) {
  const n = mcName(s, k), e = n && !n[2] && s[n[1]] === '~' ? mcTilde(s, n[1]) : -1;
  return e < 0 ? n && [n[0], n[1], ''] : [n[0], e, s.slice(n[1], e)];
}

// a "quoted" string at k: [text, after]
function mcQuoted(s, k) { if (s[k] !== '"') return null; const e = s.indexOf('"', k + 1); return e < 0 ? null : [s.slice(k + 1, e), e + 1]; }

// the last whitespace outside <...>, or -1: where `Type name` splits
function mcLastSpace(s) {
  let depth = 0, at = -1;
  for (let k = 0; k < s.length; k++) { const c = s[k]; if ('<[('.includes(c)) depth++; else if ('>])'.includes(c)) depth = Math.max(0, depth - 1); else if ((c === ' ' || c === '\t') && depth === 0) at = k; }
  return at;
}

// a type with its multiplicity: "String[0..1]" -> ["String", "0..1"], "int[0..n]" -> ["int", "0..*", "0..n"] (as
// written, when that differs); "int[]" and "int[5..2]" stay types
function mcMult(type) {
  const t = type.trim(), lb = t.lastIndexOf('[');
  if (!t.endsWith(']') || lb < 0) return [t, undefined];
  const inner = t.slice(lb + 1, -1).replace(/\s/g, ''), mult = mcBounds(inner);
  return mult ? [t.slice(0, lb).trim(), mult, mult === inner ? undefined : inner] : [t, undefined];
}

// the first : that is not one of a :: (C++'s std::string is a type, so `-std::string owner` is Mermaid's `Type name`), or -1:
// where `name : Type` splits (audit 42)
function mcColon(s) { const m = /(?<!:):(?!:)/.exec(s); return m ? m.index : -1; }

// the first = outside <...> [...] (...) {...} that is not one of => == != (a function type, a comparison), or -1: where a
// default value begins (audit 42). A quote opens a string only in the default, after this =, so a Rust lifetime's ' in
// the type (&'a str) is not one (audit 43)
function mcIsEq(s, k) { return s[k] === '=' && s[k + 1] !== '>' && s[k + 1] !== '=' && s[k - 1] !== '=' && s[k - 1] !== '!'; }
function mcEq(s) {
  for (let k = 0, depth = 0; k < s.length; k++) {
    const c = s[k];
    if ('<[({'.includes(c)) depth++; else if ('>])}'.includes(c)) depth = Math.max(0, depth - 1);
    else if (depth === 0 && mcIsEq(s, k)) return k;
  }
  return -1;
}

// `name : Type` or Mermaid's `Type name` or `name`, generics already turned to <>: { name, valueType?, multiplicity? }
function mcTyped(s, colonFirst) {
  let name, type = '';
  const colon = colonFirst ? mcColon(s) : -1;
  if (colon >= 0) { name = s.slice(0, colon).trim(); type = s.slice(colon + 1); }
  else { const sp = mcLastSpace(s.trim()); name = sp < 0 ? s.trim() : s.trim().slice(sp + 1); type = sp < 0 ? '' : s.trim().slice(0, sp); }
  const [valueType, multiplicity, written] = mcMult(type);
  return { name, ...(valueType ? { valueType } : {}), ...(multiplicity ? { multiplicity } : {}), ...(written ? { written } : {}) };
}

// one member's text: an operation (it has parentheses), a literal (a bare name in an enumeration) or an attribute
function mcMember(raw, inEnum) {
  let t = raw.trim();
  if (inEnum && /^[\p{L}\p{N}_]+$/u.test(t)) return { type: 'uml.EnumerationLiteral', label: t };
  let isStatic = false, isAbstract = false;
  for (;;) {
    if (t.endsWith('$')) isStatic = true; else if (t.endsWith('*')) isAbstract = true; else break;
    t = t.slice(0, -1).trimEnd();
  }
  const props = {};
  if (MC_VIS[t[0]]) { props.visibility = MC_VIS[t[0]]; t = t.slice(1).trimStart(); }
  t = mcGeneric(t);
  const open = t.indexOf('(');
  if (open >= 0) {
    const close = t.lastIndexOf(')'), inner = t.slice(open + 1, close > open ? close : t.length);
    let ret = close > open ? t.slice(close + 1) : '', mk = ret[0];
    if (mk == '$' || mk == '*') { mk == '$' ? isStatic = true : isAbstract = true; ret = ret.slice(1); } // Mermaid's marker right after )
    ret = ret.trim();
    if (ret.startsWith(':')) ret = ret.slice(1).trim();
    const parameters = [], dropped = []; // dropped: a parameter's default, which the model has no place for, reported
    // a , in a quoted default does not split (audit 42); a quote counts only after the parameter's = and when it closes,
    // so the ' of a lifetime in `x : &'a str, y : &'a str` joins nothing (audit 43)
    let depth = 0, from = 0, q = '', inDefault = false;
    for (let k = 0; k <= inner.length; k++) {
      const c = inner[k];
      if (q && k < inner.length) { if (c === q) q = ''; continue; }
      if (inDefault && (c === '"' || c === "'") && inner.indexOf(c, k + 1) >= 0) q = c;
      else if (c && '<[('.includes(c)) depth++; else if (c && '>])'.includes(c)) depth = Math.max(0, depth - 1); // Dict[str, int], (a, b) => c
      else if (c && depth === 0 && mcIsEq(inner, k)) inDefault = true;
      else if (k === inner.length || (c === ',' && depth === 0)) {
        let p = inner.slice(from, k).trim(); from = k + 1; inDefault = false;
        if (!p) continue;
        const sp = p.search(/\s/), first = sp < 0 ? '' : p.slice(0, sp), direction = ['in', 'out', 'inout', 'return'].includes(first) ? first : undefined;
        if (direction) p = p.slice(sp).trim();
        // `int amount = 0` and `amount : int = 0`: the default is cut off before the name and type split (audit 42)
        const eq = mcEq(p);
        if (eq >= 0) { dropped.push(['', p.slice(eq + 1).trim()]); p = p.slice(0, eq).trim(); if (!p) continue; } // `= 5` names none
        const { name, valueType } = mcTyped(p, true);
        if (eq >= 0) dropped[dropped.length - 1][0] = name;
        parameters.push({ name, ...(valueType ? { valueType } : {}), ...(direction ? { direction } : {}) });
      }
    }
    if (parameters.length) props.parameters = parameters;
    if (ret) props.returnType = ret;
    if (isStatic) props.isStatic = true;
    if (isAbstract) props.isAbstract = true;
    return { type: 'uml.Operation', label: t.slice(0, open).trim(), props, ...(dropped.length ? { paramDefaults: dropped } : {}) };
  }
  if (t.startsWith('/')) { props.isDerived = true; t = t.slice(1).trimStart(); }
  const eq = mcEq(t), colon = mcColon(t);
  let head = t, def;
  if (colon >= 0 && (eq < 0 || colon < eq)) { const r = t.slice(colon + 1), e = mcEq(r); head = t.slice(0, colon + 1) + (e < 0 ? r : r.slice(0, e)); def = e < 0 ? undefined : r.slice(e + 1).trim(); }
  else if (eq >= 0) { head = t.slice(0, eq); def = t.slice(eq + 1).trim(); }
  const { name, valueType, multiplicity, written } = mcTyped(head, true);
  Object.assign(props, valueType ? { valueType } : {}, multiplicity ? { multiplicity } : {}, def !== undefined ? { default: def } : {}, isStatic ? { isStatic: true } : {});
  return { type: 'uml.Property', label: name, props, abstractField: isAbstract, multWritten: written };
}

// a relation: A ["c1"] arrow ["c2"] B [: label], or null when the text is not one
function mcRelation(s) {
  const a = mcNameG(s, 0); if (!a) return null;
  let k = mcSkip(s, a[1]), c1, c2, left = '', right = '';
  const q1 = mcQuoted(s, k); if (q1) { c1 = q1[0]; k = mcSkip(s, q1[1]); }
  for (const m of ['<|', '()', '*', 'o', '<']) if (s.startsWith(m, k)) { left = m; k += m.length; break; }
  const line = s.startsWith('--', k) ? 'solid' : s.startsWith('..', k) ? 'dashed' : null;
  if (!line) return null;
  k += 2;
  for (const m of ['|>', '()', '*', 'o', '>']) if (s.startsWith(m, k) && (!'*o'.includes(m) || k + 1 >= s.length || ' \t"'.includes(s[k + 1]))) { right = m; k += m.length; break; }
  k = mcSkip(s, k);
  const q2 = mcQuoted(s, k); if (q2) { c2 = q2[0]; k = mcSkip(s, q2[1]); }
  const b = mcNameG(s, k); if (!b) return null;
  k = mcSkip(s, b[1]);
  if (k < s.length && s[k] !== ':') return null;
  return { a: a[0], b: b[0], ga: a[2], gb: b[2], c1, c2, left, right, line, label: k < s.length ? s.slice(k + 1).trim() : '', style: s.startsWith(':::', k) };
}

// a cardinality's text as an end: "1", "0..*", "lines 1..*", "lines"; Mermaid's "many" and "n" are *
function mcEnd(text, say) {
  const t = mcText(text, code => say('approximated', mermaidBadChar(code))).trim(), sp = t.lastIndexOf(' '), last = sp < 0 ? t : t.slice(sp + 1), role = sp < 0 ? '' : t.slice(0, sp).trim();
  const mult = mcBounds(last);
  if (mult && mult !== last) say('approximated', `cardinality "${last}" is read as the multiplicity ${mult}`);
  return mult ? { ...(role ? { role } : {}), multiplicity: mult } : t ? { role: t } : {};
}

function readMermaidClass(text) {
  const report = [], say = mermaidSay(report);
  const empty = () => ({ model: { schemaVersion: 2, root: MC_VIEW, nodes: [], edges: [], views: [{ id: MC_VIEW, diagram: 'uml.class', nodeIds: [] }] }, report });
  if (typeof text !== 'string') { say(1, 'skipped', 'the input is not text: nothing read'); return empty(); }
  if (text.length > MC_LIMIT) { say(1, 'skipped', `the input is ${text.length} characters, over the limit of ${MC_LIMIT}: nothing read`); return empty(); }
  text = mermaidScrub(text, say); // a raw character XML cannot hold as U+FFFD, said (audit 48)
  const lines = text.split(/\r\n?|\n/);
  let i = 0, title;

  // front matter: its title; Mermaid's configuration is not read
  while (i < lines.length && !lines[i].trim()) i++;
  if (lines[i] && lines[i].trim() === '---') {
    let j = i + 1;
    for (; j < lines.length && lines[j].trim() !== '---'; j++) {
      const l = lines[j];
      if (!l.trim() || l.trim().startsWith('#') || /^\s/.test(l)) continue;
      const c = l.indexOf(':'), key = (c < 0 ? l : l.slice(0, c)).trim(), val = c < 0 ? '' : l.slice(c + 1).trim();
      if (key === 'title') {
        const ft = mermaidFrontTitle(lines, j); // a comment after it is not the title (audit 24); over its lines (audit 25)
        title = ft.title;
        if (ft.rest) say(j + 1, 'skipped', `front matter title: ${ft.rest}, after the quoted title, is not read`);
        j = ft.end;
      } else say(j + 1, 'skipped', `front matter ${key}: Mermaid's configuration is not read`);
    }
    if (j >= lines.length) { say(i + 1, 'skipped', 'the front matter is never closed with ---: nothing read'); return empty(); }
    i = j + 1;
  }

  const classes = new Map(), packages = [], topNs = new Map(), order = [], relations = [], notes = [], stack = [];
  let viewId, direction = 'down', started = false, hint = {}, block = null;
  // classes and namespaces by their names, their ids given once all are read (a name that is not an id needs the others)
  const cls = (name, no) => {
    if (!classes.has(name)) { const rec = { kind: 'class', name, no, node: { id: undefined, type: 'uml.Class', label: name }, anns: [], raw: [] }; classes.set(name, rec); order.push(rec); }
    return classes.get(name);
  };
  let flatSaid = false; // namespaces past MC_DEEP, reported once
  const where = () => { for (let k = stack.length - 1; k >= 0; k--) if (stack[k].kind === 'package') return stack[k]; return null; };
  const annotate = (rec, s, k = 0, end = s.length) => {
    const e = s.indexOf('>>', k + 2);
    if (e < 0 || e >= end) { rec.anns.push(s.slice(k + 2, end).trim()); return end; }
    rec.anns.push(s.slice(k + 2, e).trim());
    return e + 2;
  };
  const generic = (rec, g, no, again) => { // a class's ~generic~ in its label, once (its class line's, else the first that names it)
    if (!g || !again && rec.node.label !== rec.name) return rec;
    rec.node.label = mcGeneric(rec.name + g);
    say(no, 'approximated', `class ${rec.name}'s type parameter is kept in its name only, ${rec.node.label} (templates are not in the subset)`);
    return rec;
  };
  const take = k => { const h = hint[k]; delete hint[k]; return h; }; // a hint its line uses; one left is said where it is dropped
  const drop = no => { for (const k in hint) say(no, 'skipped', `%% ${k === 'id' ? 'id' : 'link-id'}: ${hint[k]} is above a line that takes none: not read`); hint = {}; };
  /* a member's text, from a body line, a one-line body or `Name : text`, as Mermaid's classDb.addMember takes it: one that
     starts with << and ends with >> is an annotation of the class; any other is a member, a <<x>> in front of it read as
     its stereotype (audit 17) */
  const member = (rec, s, no) => {
    let t = s.trim();
    if (!t) return;
    if (t.length >= 4 && t.startsWith('<<') && t.endsWith('>>')) { rec.anns.push(t.slice(2, -2).trim()); return; }
    const st = [];
    for (let e; t.startsWith('<<') && (e = t.indexOf('>>', 2)) >= 0;) { st.push(t.slice(2, e).trim()); t = t.slice(e + 2).trimStart(); }
    rec.raw.push({ text: t, line: no, hint: take('id'), st: st.filter(Boolean) });
  };

  const trailing = (head, rest, no) => {
    if (!rest) return false;
    if (!rest.startsWith('%%')) { say(no, 'skipped', `${head}: "${mermaidClip(rest)}" is not read`); return false; }
    if (rest.slice(2).trim().startsWith('{')) {
      say(no, 'skipped', 'a %%{init}%% directive: Mermaid\'s configuration is not read');
      if (!rest.includes('}%%')) { while (i + 1 < lines.length && !lines[++i].includes('}%%')); return true; }
    }
    return false;
  };

  const over = mermaidOver(lines, say);
  for (; i < lines.length; i++) {
    let buf = lines[i], pos = mcSkipWs(buf, 0);
    if (pos >= buf.length) continue;
    let lastQuote = buf.lastIndexOf('"'), lastTick = buf.lastIndexOf('`');
    while (pos < buf.length) {
      const no = i + 1;
      if (block) { // inside accDescr { ... }
        const c = buf.indexOf('}', pos);
        if (c < 0) break;
        block = null;
        pos = mcSkipWs(buf, c + 1);
        continue;
      }
      if (buf.startsWith('%%', pos)) {
        const s = buf.slice(pos).trim(), c = s.slice(2).trim();
        if (c.startsWith('{')) {
          say(no, 'skipped', 'a %%{init}%% directive: Mermaid\'s configuration is not read');
          if (!s.includes('}%%')) while (i + 1 < lines.length && !lines[++i].includes('}%%')); // over several lines: to its }%%
        }
        else if (/^(id|link-id):\s*$/.test(c)) say(no, 'skipped', `%% ${c} holds no id: not read`); // a blank hint is none (audit 19)
        else if (c.startsWith('id:')) hint.id = c.slice(3).trim();
        else if (c.startsWith('link-id:')) hint.link = c.slice(8).trim();
        break;
      }
      if (!started) {
        const s = buf.slice(pos).trim();
        if (!/^classDiagram(-v2)?$/.test(s)) { say(no, 'skipped', 'not a Mermaid classDiagram: nothing read'); return empty(); }
        started = true; viewId = hint.id; hint = {};
        if (viewId != null && mcId(viewId) !== viewId) { say(no, 'approximated', `%% id: ${viewId}: an id holds no "->", so the view is ${mcId(viewId)}`); viewId = mcId(viewId); }
        break;
      }
      // a "string" left open before any label's : (a class's or namespace's ["label"], a note, a cardinality, a link) goes on
      // over the lines to its closing quote, as Mermaid's string token; a member's text never does (audit 49)
      if (stack.at(-1)?.kind !== 'class' && lastQuote >= pos && mermaidOpen(buf, k => { const c = buf[k]; return c === ':' || c === '{' || c === '}'; }, true, pos)) {
        const o = over(i, buf.slice(pos).trimStart());
        if (o) { buf = o.s; pos = 0; lastQuote = buf.lastIndexOf('"'); lastTick = buf.lastIndexOf('`'); i = o.i; }
      }
      const top = stack[stack.length - 1];
      if (top && top.kind === 'class') { // a class body
        if (buf[pos] === '}') { stack.pop(); pos = mcSkipWs(buf, pos + 1); drop(no); continue; }
        // Mermaid closes a block at any unmatched }, as a member is [^{}\n]* (audit 15), while preserving balanced {...}
        // in defaults like `tags : Set = {}` (audit 48); a class or namespace opening { closes an unclosed body (audit 47)
        const isDecl = (buf.startsWith('class', pos) && /\s/.test(buf[pos + 5] || ''))
          || (buf.startsWith('namespace', pos) && /\s/.test(buf[pos + 9] || ''));
        const { close, reopen } = mcClassScan(buf, pos, lastQuote, isDecl);
        if (reopen) {
          stack.pop();
          say(no, 'approximated', `class ${top.rec.name} is not closed before this line: closed here`);
          drop(no);
          continue;
        }
        member(top.rec, buf.slice(pos, close < 0 ? buf.length : close), no);
        if (close >= 0) { stack.pop(); pos = mcSkipWs(buf, close + 1); }
        else pos = buf.length;
        drop(no);
        continue;
      }
      if (buf[pos] === '}') {
        if (top) stack.pop(); else say(no, 'skipped', 'a } that closes nothing');
        pos = mcSkipWs(buf, pos + 1);
        drop(no);
        continue;
      }
      let cut = pos;
      while (cut < buf.length && !/[\s{:("[<`}]/.test(buf[cut])) cut++;
      const word = buf.slice(pos, cut), stmtEnd = (k = pos) => mcStmtEnd(buf, k, lastQuote, lastTick, !!top);
      if (word === 'direction') {
        const end = stmtEnd(), d = buf.slice(pos + 9, end).trim();
        if (d === 'TB' || d === 'TD') direction = 'down';
        else if (d === 'LR') direction = 'right';
        else if (d === 'BT' || d === 'RL') { direction = d === 'BT' ? 'down' : 'right'; say(no, 'approximated', `direction ${d} is drawn ${direction === 'down' ? 'top to bottom' : 'left to right'}`); }
        else say(no, 'skipped', `direction ${d}: not a direction`);
        pos = mcSkipWs(buf, end);
      } else if (word === 'class') {
        const n = mcName(buf, mcSkip(buf, pos + 5));
        if (!n) { say(no, 'skipped', 'a class with no name'); pos = mcSkipWs(buf, stmtEnd(pos + 5)); drop(no); continue; }
        const rec = cls(n[0], no), pkg = where();
        if (pkg) rec.pkg = pkg;
        let k = n[1], rest = '';
        while (k < buf.length) {
          k = mcSkip(buf, k);
          if (k >= buf.length) break;
          if (buf[k] === '~') {
            const e = mcTilde(buf, k), end = e < 0 ? stmtEnd(k) : e;
            generic(rec, buf.slice(k, end), no, true);
            k = end;
          } else if (buf.startsWith('["', k)) {
            const q = mcQuoted(buf, k + 1);
            if (!q || buf[q[1]] !== ']') { const end = stmtEnd(k); rest = buf.slice(k, end).trim(); k = end; break; }
            rec.node.label = mcText(q[0], code => say(no, 'approximated', mermaidBadChar(code))); k = q[1] + 1;
          } else if (buf.startsWith('<<', k)) {
            let end = buf.indexOf('>>', k + 2);
            if (end < 0) end = stmtEnd(k + 2);
            else { for (let j = k + 2; j < end; j++) if (buf[j] === '}') { end = j; break; } if (buf[end] !== '}') end += 2; }
            k = annotate(rec, buf, k, end);
          } else if (buf.startsWith(':::', k)) {
            const c = mcName(buf, k + 3); say(no, 'skipped', `:::${c ? c[0] : ''} on class ${n[0]}: styling is not read`); k = c ? c[1] : k + 3;
          } else if (buf[k] === '{') {
            // balanced {...} and quoted strings stay inside the member; an unmatched } closes the body (audit 16, 48, 96)
            const { close: c } = mcClassScan(buf, k + 1, lastQuote, false);
            if (c < 0) { stack.push({ kind: 'class', rec }); member(rec, buf.slice(k + 1), no); k = buf.length; break; }
            member(rec, buf.slice(k + 1, c), no);
            k = c + 1;
            break;
          } else if (buf[k] === '}') {
            break;
          } else {
            const end = stmtEnd(k);
            rest = buf.slice(k, end).trim();
            k = end;
            break;
          }
        }
        if (rest) say(no, 'skipped', `class ${n[0]}: "${rest}" is not read`);
        pos = mcSkipWs(buf, k);
      } else if (word === 'namespace') {
        const n = mcName(buf, mcSkip(buf, pos + 9), true);
        if (!n) { say(no, 'skipped', 'a namespace with no name'); pos = mcSkipWs(buf, stmtEnd(pos + 9)); drop(no); continue; }
        let k = mcSkip(buf, n[1]), label;
        if (buf.startsWith('["', k)) { const q = mcQuoted(buf, k + 1); if (q && buf[q[1]] === ']') { label = mcText(q[0], code => say(no, 'approximated', mermaidBadChar(code))); k = mcSkip(buf, q[1] + 1); } }
        let segs = n[2] ? [n[0]] : n[0].split('.');
        if (segs.length > MC_DOTS) { say(no, 'approximated', `namespace ${n[0]}: over ${MC_DOTS} dotted parts, so read as one name`); segs = [n[0]]; }
        // a namespace is known by its parent and its name, as Mermaid's own qualified id (A inside P is P.A); its id is
        // the name as written, a dotted path from its first part
        let parent = where(), path = '';
        for (const seg of segs) {
          path = path ? `${path}.${seg}` : seg;
          if (parent && parent.depth >= MC_DEEP) { // deeper than MC_DEEP: beside the one MC_DEEP deep, in its parent
            parent = parent.pkg;
            if (!flatSaid) { flatSaid = true; say(no, 'approximated', `namespace ${path} is nested over ${MC_DEEP} deep: it and the namespaces deeper still are read flat, ${MC_DEEP} deep, in ${parent ? parent.name : 'the top'}`); } }
          const kids = parent ? (parent.kids ??= new Map()) : topNs;
          if (!kids.has(seg)) {
            const rec = { kind: 'package', name: path, no, pkg: parent, depth: (parent ? parent.depth : 0) + 1, node: { id: undefined, type: 'uml.Package', label: seg } };
            kids.set(seg, rec); packages.push(rec); order.push(rec);
          }
          parent = kids.get(seg);
        }
        if (label) parent.node.label = label;
        if (buf[k] === '{') { // what follows its { on the line is read inside it at the next column (audit 15)
          stack.push(parent);
          pos = mcSkipWs(buf, k + 1);
        } else {
          say(no, 'skipped', `namespace ${n[0]} has no {: what follows is not inside it`);
          pos = mcSkipWs(buf, stmtEnd(k));
        }
      } else if (word === 'note') {
        const end = stmtEnd();
        let k = mcSkip(buf, pos + 4), target;
        if (buf.startsWith('for', k) && (buf[k + 3] === ' ' || buf[k + 3] === '\t')) {
          const n = mcName(buf, mcSkip(buf, k + 4));
          if (n && n[1] <= end) { target = cls(n[0], no); k = mcSkip(buf, n[1]); }
        }
        const q = k < end ? mcQuoted(buf, k) : null;
        if (!q || q[1] > end) say(no, 'skipped', 'a note with no "text"');
        else {
          if (where()) say(no, 'approximated', `a note in namespace ${where().name} is read outside it`);
          const rec = { kind: 'note', node: { type: 'uml.Comment', label: mcText(q[0], code => say(no, 'approximated', mermaidBadChar(code))) }, target, hint: take('id'), linkHint: take('link'), no };
          notes.push(rec); order.push(rec);
          if (trailing(mermaidClip(`note${target ? ` for ${target.name}` : ''}`), buf.slice(q[1], end).trim(), no)) { drop(no); break; }
        }
        pos = mcSkipWs(buf, end);
      } else if (buf.startsWith('<<', pos)) {
        const end = stmtEnd(), s = buf.slice(pos, end).trim();
        const e = s.indexOf('>>'), n = e < 0 ? null : mcName(s, mcSkip(s, e + 2));
        if (n) {
          annotate(cls(n[0], no), s, 0, e + 2);
          if (trailing(mermaidClip(s.slice(0, n[1])), s.slice(n[1]).trim(), no)) { drop(no); break; }
        } else say(no, 'skipped', `${mermaidClip(s)}: an annotation names no class`);
        pos = mcSkipWs(buf, end);
      } else if (['click', 'link', 'callback'].includes(word)) {
        say(no, 'skipped', `${word}: links and callbacks are not read`);
        pos = mcSkipWs(buf, stmtEnd());
      } else if (['style', 'classDef', 'cssClass'].includes(word)) {
        say(no, 'skipped', `${word}: styling is not read`);
        pos = mcSkipWs(buf, stmtEnd());
      } else if (word.startsWith('accTitle') || word.startsWith('accDescr')) {
        say(no, 'skipped', `${word.startsWith('accTitle') ? 'accTitle' : 'accDescr'}: accessibility text is not read`);
        if (word.startsWith('accDescr')) {
          const k0 = mcSkip(buf, pos + word.length);
          if (buf[k0] === '{') {
            const c = buf.indexOf('}', k0 + 1);
            if (c < 0) { block = true; pos = buf.length; }
            else pos = mcSkipWs(buf, c + 1);
          } else {
            const end = stmtEnd();
            if (buf.slice(pos, end).includes('{')) block = true;
            pos = mcSkipWs(buf, end);
          }
        } else pos = mcSkipWs(buf, stmtEnd());
      } else {
        const end = stmtEnd(), s = buf.slice(pos, end).trim();
        pos = mcSkipWs(buf, end);
        // ::: after a name outside `class A:::foo`, as a flowchart takes it, is a parse error to Mermaid: said, not read as a
        // member or a label (audit 54)
        const r = mcRelation(s), style = () => say(no, 'skipped', `"${mermaidClip(s)}": Mermaid reads ::: only in a class statement, as class A:::foo: not read`);
        if (r && r.style) { style(); drop(no); continue; }
        if (r) { relations.push({ ...r, no, hint: take('id'), from: generic(cls(r.a, no), r.ga, no), to: generic(cls(r.b, no), r.gb, no) }); drop(no); continue; }
        const n = mcNameG(s, 0), k = n ? mcSkip(s, n[1]) : -1;
        if (n && s.startsWith(':::', k)) style();
        else if (n && s[k] === ':') member(generic(cls(n[0], no), n[2], no), s.slice(k + 1), no);
        else if (n && k >= s.length) generic(cls(n[0], no), n[2], no);
        else say(no, 'skipped', `"${mermaidClip(s)}" is not understood`);
      }
      drop(no);
    }
  }
  if (!started) { say(1, 'skipped', 'not a Mermaid classDiagram: nothing read'); return empty(); }
  for (const open of stack) say(lines.length, 'approximated', `${open.kind === 'class' ? 'class ' + open.rec.name : 'namespace ' + open.name} is never closed: read to the end`);

  // ids: a class's name, then a namespace's; a namespace with a class's name is <name>-namespace, and one with another
  // namespace's name (inside another parent) or a name the id rule changes (no "->") is made unique, each reported. Later
  // members, relations and notes, in the order they come, made unique
  const used = new Set(), next = new Map(), uniq = name => { const id = mcFree(used, next, mcId(name)); used.add(id); return id; };
  const hinted = (h, base, no, what) => { // a %% id: that is taken or holds "->" is said, as the state reader says it
    const id = uniq(h ?? base);
    if (h != null && id !== h) say(no, 'approximated', mcId(h) === h ? `%% id: ${h} is taken, so ${what} is ${id}` : `%% id: ${h}: an id holds no "->", so ${what} is ${id}`);
    return id;
  };
  const named = [...classes.values(), ...packages];
  for (const rec of named) if (mcId(rec.name) === rec.name && !used.has(rec.name)) { rec.node.id = rec.name; used.add(rec.name); }
  for (const rec of named) if (rec.node.id === undefined) {
    const kept = mcId(rec.name) === rec.name, cls = kept && classes.has(rec.name);
    const what = rec.kind === 'class' ? `class ${rec.name}` : `namespace ${rec.name}${rec.pkg ? ' in ' + rec.pkg.node.id : ''}`;
    rec.node.id = uniq(cls ? rec.name + '-namespace' : rec.name);
    say(rec.no, 'approximated', cls ? `${what} has a class's name: it is ${rec.node.id}` : kept ? `${what} has another namespace's name: it is ${rec.node.id}` : `${what}: an id holds no "->", so it is ${rec.node.id}`);
  }
  for (const rec of named) if (rec.pkg) rec.node.parent = rec.pkg.node.id;

  // the relations, as UML's
  const edges = [];
  for (const r of relations) {
    const at = (status, message) => say(r.no, status, message), tri = x => x === '<|' || x === '|>', what = `${r.a} ${r.left}${r.line === 'solid' ? '--' : '..'}${r.right} ${r.b}`;
    let e = null;
    if (r.left === '()' || r.right === '()') {
      const [iface, impl] = r.left === '()' ? [r.from, r.to] : [r.to, r.from];
      if ((r.left && r.right) || r.line === 'dashed') at('skipped', `${what}: a lollipop joins a class by a solid line`);
      else { iface.forced = 'uml.Interface'; e = { type: 'uml.InterfaceRealization', from: impl.node.id, to: iface.node.id }; at('approximated', `${what}: the lollipop ${iface.node.id} is an interface ${impl.node.id} realizes, drawn as a box`); }
    } else if (r.line === 'solid' && !tri(r.left) && !tri(r.right)) {
      const ends = {};
      [['from', r.left, r.c1], ['to', r.right, r.c2]].forEach(([k, mark, card]) => {
        const end = card != null ? mcEnd(card, at) : {};
        if (mark === '*') end.aggregation = 'composite'; else if (mark === 'o') end.aggregation = 'shared'; else if (mark) end.navigable = true;
        if (Object.keys(end).length) ends[k] = end;
      });
      e = { type: 'uml.Association', from: r.from.node.id, to: r.to.node.id, ...(Object.keys(ends).length ? { props: { ends } } : {}) };
    } else {
      const kind = r.line === 'solid' ? 'uml.Generalization' : tri(r.left) || tri(r.right) ? 'uml.InterfaceRealization' : 'uml.Dependency';
      const mark = kind === 'uml.Generalization' || kind === 'uml.InterfaceRealization' ? tri : x => x === '<' || x === '>';
      if (mark(r.left) && !r.right) e = { type: kind, from: r.to.node.id, to: r.from.node.id };
      else if (mark(r.right) && !r.left) e = { type: kind, from: r.from.node.id, to: r.to.node.id };
      else if (!r.left && !r.right) { e = { type: kind, from: r.from.node.id, to: r.to.node.id }; at('approximated', `${what}: a dashed link with no arrow is read as a dependency from ${r.a} to ${r.b}`); }
      else at('skipped', `${what}: ${r.left && r.right ? 'a two-way' : 'this'} ${kind === 'uml.Dependency' ? 'dashed relation' : kind === 'uml.Generalization' ? 'inheritance' : 'realization'} has no counterpart in UML's class diagram`);
      if (e && (r.c1 != null || r.c2 != null)) at('skipped', `${what}: a cardinality is read on an association only`);
      if (e && kind === 'uml.InterfaceRealization') { // what is realized is an interface, as a lollipop's is
        const sup = mark(r.left) ? r.from : r.to;
        if (!sup.forced && !sup.anns.some(a => a.toLowerCase() === 'interface')) at('approximated', `${what}: ${sup.node.id} is realized, so it is read as an interface`);
        sup.forced = 'uml.Interface';
      }
    }
    if (!e) continue;
    let label = r.label;
    const bad = code => at('approximated', mermaidBadChar(code));
    const stereotypes = []; // taken before the text is decoded: an encoded #lt;#lt; or « is the label's own text
    for (;;) {
      label = label.trim();
      const [o, c] = label.startsWith('«') ? ['«', '»'] : label.startsWith('<<') ? ['<<', '>>'] : [];
      const end = o ? label.indexOf(c, o.length) : -1;
      if (end < 0) break;
      stereotypes.push(mcText(label.slice(o.length, end), bad).trim()); label = label.slice(end + c.length);
    }
    label = mcText(label, bad);
    if (stereotypes.length) e.props = { ...e.props, stereotypes };
    if (label) e.label = label;
    edges.push({ e, hint: r.hint, at, no: r.no, what });
  }

  // finish the classes: their type from the annotations, then their members
  for (const rec of classes.values()) {
    const n = rec.node, stereotypes = [];
    let type = rec.forced;
    for (const a of rec.anns) {
      const k = a.toLowerCase();
      if (k === 'abstract') n.props = { ...n.props, isAbstract: true };
      else if (MC_TYPES[k]) type = type || MC_TYPES[k];
      else stereotypes.push(a);
    }
    if (type) n.type = type;
    if (stereotypes.length) n.props = { ...n.props, stereotypes };
  }
  // an interface does not realize one: it specializes it (an interface by its annotation, or as what is realized elsewhere)
  const typeOf = new Map([...classes.values()].map(c => [c.node.id, c.node.type]));
  for (const { e, at, what } of edges) if (e.type === 'uml.InterfaceRealization' && typeOf.get(e.from) === 'uml.Interface') {
    e.type = 'uml.Generalization'; at('approximated', `${what}: ${e.from} is an interface, so it specializes ${e.to}`);
  }
  // a generalization joins two classifiers of one kind: one to an interface from what is not one is a realization;
  // any other mismatch (an interface or enumeration specializing a class...) has no counterpart, so it is skipped (audit 38)
  const kindWord = t => (t || 'uml.Class').slice(4).replace(/^[A-Z]/, c => c.toLowerCase()).replace(/Type$/, ' type');
  for (const x of edges) { const { e, at, what } = x, a = typeOf.get(e.from), b = typeOf.get(e.to);
    if (e.type !== 'uml.Generalization' || a === b) continue;
    if (b === 'uml.Interface') { e.type = 'uml.InterfaceRealization'; at('approximated', `${what}: ${e.to} is an interface, so ${e.from} realizes it`); }
    else { x.drop = true; at('skipped', `${what}: ${kindWord(a)} ${e.from} cannot specialize ${kindWord(b)} ${e.to}`); }
  }
  // a generalization that closes a cycle makes a classifier its own ancestor, which UML refuses (generalization-cycle):
  // skipped (audit 44). In source order, the line whose parent already reaches its child (or is it) closes the cycle;
  // those walks share a budget, so a hostile chain of a hundred thousand lines is not walked once per line, and what is
  // left past it is settled by one walk on a stack over the lines still kept, whose line back onto the walk is skipped
  const ups = new Map(), gens = edges.filter(x => !x.drop && x.e.type === 'uml.Generalization');
  const cycle = x => { x.drop = true; x.at('skipped', `${x.what}: ${x.e.from === x.e.to ? `${x.e.from} would specialize itself` : `${x.e.from} would be its own ancestor`}, a generalization cycle UML refuses`); };
  let budget = 1 << 17, done = 0;
  for (; done < gens.length && budget > 0; done++) { const x = gens[done], { from, to } = x.e;
    let found = from === to;
    for (const seen = new Set([to]), st = [to]; !found && st.length && budget > 0; budget--) for (const y of ups.get(st.pop()) || []) {
      if (y === from) { found = true; break; } if (!seen.has(y)) { seen.add(y); st.push(y); } }
    if (budget <= 0 && !found) break; // undecided: left to the walk below
    if (found) cycle(x); else { if (!ups.has(from)) ups.set(from, []); ups.get(from).push(to); } }
  if (done < gens.length) { const outs = new Map(), walked = new Map(); // 1 on the walk, 2 done
    for (const x of gens) if (!x.drop) { if (!outs.has(x.e.from)) outs.set(x.e.from, []); outs.get(x.e.from).push(x); }
    for (const start of outs.keys()) { if (walked.has(start)) continue;
      const stack = [start], at = [0]; walked.set(start, 1);
      while (stack.length) { const top = stack[stack.length - 1], ls = outs.get(top) || [];
        if (at[at.length - 1] === ls.length) { stack.pop(); at.pop(); walked.set(top, 2); continue; }
        const x = ls[at[at.length - 1]++], p = x.e.to;
        if (walked.get(p) === 1) cycle(x);
        else if (!walked.has(p)) { walked.set(p, 1); stack.push(p); at.push(0); } } } }

  for (const rec of classes.values()) {
    const members = [], seen = new Set(); // a member's name, an operation's with its parameters' types (overloading)
    for (const r of rec.raw) {
      const { abstractField, multWritten, paramDefaults, ...x } = mcMember(r.text, rec.node.type === 'uml.Enumeration');
      if (!x.label) { say(r.line, 'skipped', `"${r.text.trim()}": a member with no name`); continue; }
      if (abstractField) say(r.line, 'approximated', `${rec.node.id}.${x.label}: an attribute is not abstract, so its * is not read`);
      if (multWritten) say(r.line, 'approximated', `${rec.node.id}.${x.label}: multiplicity [${multWritten}] is read as [${x.props.multiplicity}]`);
      for (const [p, d] of paramDefaults || []) p ? say(r.line, 'approximated', `${rec.node.id}.${x.label}: parameter ${p}'s default ${d} is not kept, as a parameter has no default in the model`)
        : say(r.line, 'skipped', `${rec.node.id}.${x.label}: a parameter with no name, = ${d}, is not read`);
      const key = x.type === 'uml.Operation' ? `${x.label}(${(x.props.parameters || []).map(a => a.valueType ?? '').join(',')})` : x.label;
      if (seen.has(key)) { say(r.line, 'skipped', `${rec.node.id}.${x.label}: ${rec.node.id} has a member ${key} already`); continue; }
      seen.add(key);
      if (r.st.length) {
        x.props = { ...x.props, stereotypes: [...r.st, ...((x.props && x.props.stereotypes) || [])] };
        say(r.line, 'approximated', `${rec.node.id}.${x.label}: ${r.st.map(t => `<<${t}>>`).join(' ')} in front of it is read as its stereotype${r.st.length > 1 ? 's' : ''}`);
      }
      if (x.props && !Object.keys(x.props).length) delete x.props;
      members.push({ id: hinted(r.hint, `${rec.node.id}.${x.label}`, r.line, `${rec.node.id}.${x.label}`), ...x });
    }
    if (members.length) rec.node.members = members;
  }
  const out = edges.filter(x => !x.drop).map(({ e, hint, no, what }) => ({ id: hinted(hint, `${e.from}-${e.to}`, no, what), ...e }));
  notes.forEach((rec, k) => {
    rec.node = { id: hinted(rec.hint, `note-${k + 1}`, rec.no, `note ${k + 1}`), ...rec.node };
    if (rec.target) out.push({ id: hinted(rec.linkHint, `${rec.node.id}-link`, rec.no, `note ${k + 1}'s link`), type: 'uml.CommentLink', from: rec.node.id, to: rec.target.node.id });
  });

  const nodes = order.map(x => x.node), view = { id: viewId || MC_VIEW, diagram: 'uml.class', ...(title ? { title } : {}), ...(direction === 'down' ? { direction } : {}), nodeIds: nodes.map(n => n.id) };
  mermaidSort(report); // by line, stable: one line's items keep their order
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: view.id, nodes, edges: out, views: [view] }, report };
}

function writeMermaidClass(model, viewId) { // it never throws: what a host built that breaks it is said in one comment
  try { return mermaidNoDirective(mcWrite(model, viewId)); } catch (e) {
    let why = '(unreadable)';
    try { why = mermaidTxt(e && e.message || e).split('\n')[0]; } catch { try { why = mermaidTxt(e).split('\n')[0]; } catch {} }
    return mermaidNoDirective(`%% not written: the model (${why})\n`);
  }
}

function mcWrite(model, viewId) {
  // the model as validate() reads it: a value String() throws on (JSON's {"toString":1}) left out (audit 23)
  model = unreadable(model).model;
  const m = model && typeof model === 'object' ? model : {}, arr = x => (Array.isArray(x) ? x : []), isObj = x => !!x && typeof x === 'object';
  // text of any value: an object whose toString is no function (JSON's {"toString":1}) gives its tag, not a throw (audit 23)
  const txt = mermaidTxt;
  const flat = s => txt(s).replace(/\r\n|\r|\n/g, '\\n').replace(/[\u2028\u2029\u0085\v\f]/g, ' '), nl = s => /[\r\n\u0085\v\f]/.test(txt(s)); // a comment is one line
  const badStr = id => typeof id !== 'string' || id === '' || nl(id) || id.trim() !== id;
  const badId = id => badStr(id) || id.includes('->') || !mermaidHintOk(id); // the reader trims a hint and a name, and rejects "->"; a directive is never written
  const views = arr(m.views).filter(isObj);
  const view = viewId != null ? views.find(v => v.id === viewId) : views.find(v => v.diagram === 'uml.class');
  // a model with views is written through its class view; one with none, whole
  if (viewId != null && !view) return `%% not written: view ${flat(viewId)}, which the model does not have\n`;
  if (views.length && !view) return '%% not written: the model, which has no uml.class view\n';
  if (view && view.diagram !== 'uml.class') return `%% not written: view ${flat(view.id)}, a ${flat(mermaidSaid(view.diagram))} view, not a uml.class one\n`;
  const byId = new Map();
  for (const n of arr(m.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n); // a card the view alone holds (view.nodes), written as a model one (audit 22)
  const shown = [...new Set(view ? arr(view.nodeIds) : byId.keys())].filter(id => byId.has(id));
  const KIND = mcTable({ 'uml.Class': '', 'uml.Interface': 'interface', 'uml.Enumeration': 'enumeration', 'uml.DataType': 'dataType', 'uml.PrimitiveType': 'primitive' });
  const VIS = mcTable({ public: '+', private: '-', protected: '#', package: '~' });
  const ARROW = mcTable({ 'uml.Generalization': '--|>', 'uml.InterfaceRealization': '..|>', 'uml.Dependency': '..>' });
  const has = x => x != null && x !== '', gen = s => txt(s).replace(/[<>]/g, '~');
  const enc = s => txt(s).replace(/[#%\\]/g, c => (c === '#' ? '#35;' : c === '%' ? '#37;' : '#92;')).replace(/"/g, '#quot;').replace(/</g, '#lt;').replace(/>/g, '#gt;').replace(/\r/g, '#13;').replace(/\n/g, '<br>');
  // a statement keyword in backticks too: the reader takes a line's first word as one (`note -- Order` is a note)
  const name = id => (/^[\p{L}\p{N}_]+(-[\p{L}\p{N}_]+)*$/u.test(id) && !MC_KEYWORDS.has(id) && !id.startsWith('accTitle') && !id.startsWith('accDescr') ? id : '`' + id + '`');
  // what Mermaid cannot carry: an element, as `<id> (<type>)`, or one property of one, as `<id>: <what>`
  const out = [], notWritten = [], skip = x => notWritten.push(`${flat(x.id)} (${flat(x.type)})`), lose = (id, what) => notWritten.push(`${flat(id)}: ${flat(what)}`);
  // the keys and props Mermaid has a place for; any other (ext, tags) is named, as the ER writer does
  const extra = (x, keys, props = []) => { for (const k of Object.keys(x)) if (!keys.includes(k)) {
    if (k === 'props' && isObj(x.props)) { for (const p of Object.keys(x.props)) if (!props.includes(p)) lose(x.id, `property ${p}`); } else lose(x.id, k); } };
  // a value written as text: a number or true is (audit 30); another (an object, a list) is not written and is said, as
  // validate() quotes it, never as [object Object] (audit 89)
  const str = v => typeof mermaidText(v) === 'string', said = (id, what, v, at = '', then = '') => (has(v) && !str(v) ? (lose(id, `${what} ${jsonText(v)}${at}, which is not text${then}`), undefined) : v);
  // the title as text (a number or true too, audit 23), as it is only when YAML reads it as text: a letter first, and
  // not one of YAML's null or boolean words; a title that is no text is not written
  const word = x => ['string', 'number', 'boolean'].includes(typeof x) ? String(x) : '', title = word(view && view.title) || word(m.title);
  const yamlText = t => /^\p{L}[\p{L}\p{N} _.,()-]*$/u.test(t) && !t.endsWith(' ') && !/^(null|true|false|yes|no|on|off|y|n)$/i.test(t) ? t : mermaidYamlJson(t);
  if (title) out.push('---', `title: ${yamlText(title)}`, '---');
  if (view && view.id !== MC_VIEW) { if (badId(view.id)) lose(view.id, "the view's id, which a hint cannot carry"); else out.push(`%% id: ${view.id}`); }
  out.push('classDiagram', view && view.direction === 'down' ? '  direction TB' : '  direction LR');

  // what is written, in the reader's order: namespaces and classes as a tree, then relations, then notes
  const shownSet = new Set(), refId = id => typeof id === 'string' && id !== '';
  for (const id of shown) if (refId(id)) shownSet.add(id);
  const isPkg = n => n.type === 'uml.Package';
  // an element of no type (or ""), which the class view draws as a class (untypedAs, audit 30), is written as one (audit 43)
  const untyped = n => n.type == null || n.type === '';
  const kids = new Map(), roots = [], notes = [], tree = [], boxes = [], splits = [];
  for (const id of shown) {
    const n = byId.get(id), up = refId(n.parent) && shownSet.has(n.parent) ? byId.get(n.parent) : null;
    // an owner the view does not show is not written, and the element is written at the top (notes/stage-2.md §11)
    const hidden = has(n.parent) && !up && `its parent ${mermaidSaid(n.parent)}, which the ${refId(n.parent) && byId.has(n.parent) ? 'view does not show' : 'model does not have'}`;
    if (n.type === 'uml.Comment') {
      if (badId(n.id)) skip(n);
      else { notes.push(n); if (has(n.parent)) lose(n.id, hidden || `its parent ${mermaidSaid(n.parent)}: a note is written outside namespaces`); }
    } else if ((!isPkg(n) && !(n.type in KIND) && !untyped(n)) || badId(n.id) || String(n.id).includes('`')) skip(n); // a name is one line, in `...` at most
    else if (up && isPkg(up)) { boxes.push(n); if (!kids.has(n.parent)) kids.set(n.parent, []); kids.get(n.parent).push(n); }
    else {
      // Mermaid splits a namespace's name at its dots, in backticks too, so one whose id is its hidden parent's dotted path
      // has that parent drawn all the same; the line says so once the namespace is known to be written
      if (hidden && isPkg(n) && typeof n.parent === 'string' && String(n.id).startsWith(`${n.parent}.`)) splits.push([notWritten.length, n]);
      if (up || hidden) lose(n.id, hidden || `its parent ${mermaidSaid(n.parent)}, a ${flat(up.type)}, which only a namespace can be`);
      roots.push(n);
    }
  }
  // parents first, by a stack: a model nested thousands deep is written, not a call stack overflowed
  for (const st = [...roots].reverse(); st.length;) { const n = st.pop(), ks = kids.get(n.id) || []; tree.push(n); for (let k = ks.length - 1; k >= 0; k--) st.push(ks[k]); }
  const inTree = new Set(tree);
  for (const n of boxes) if (!inTree.has(n)) skip(n); // under a namespace that is not written, or in a cycle of parents
  // Mermaid reads no empty namespace (its grammar wants a statement between the braces): one with no class in it, at any
  // depth, is not written. The tree is parents first, so read backwards a namespace's contents come before it
  const full = new Set();
  for (let k = tree.length - 1; k >= 0; k--) if (!isPkg(tree[k]) || full.has(tree[k].id)) full.add(tree[k].parent);
  for (const n of tree) if (isPkg(n)) { if (full.has(n.id)) { if (!has(n.label)) lose(n.id, 'no label, read as its name'); said(n.id, 'label', n.label, '', ', read as its name'); extra(n, ['id', 'type', 'label', 'parent']); } else skip(n); }
  for (const [at, n] of splits) if (full.has(n.id)) notWritten[at] += `, though Mermaid draws ${mermaidSaid(n.parent)}, as it splits ${flat(n.id)} at its dots`;
  const written = new Set(tree.filter(n => !isPkg(n)).map(n => n.id));
  const used = new Set(tree.filter(n => !isPkg(n) || full.has(n.id)).map(n => n.id)), next = new Map();
  const idOf = (id, base) => { const d = mcFree(used, next, mcId(base)); used.add(id); return d === id ? null : id; }; // the hint, if one is needed

  const heads = new Map(); // a class's annotations and member rows
  // a class or member <<stereotype>> sits inside a { ... } class body: no >>, trailing >, or { / } (which ends the body in Mermaid / mcClassScan)
  const okSte = s => !badStr(s) && !s.includes('>>') && !s.endsWith('>') && !/[{}]/.test(s);
  for (const n of tree) if (!isPkg(n)) {
    const rows = [], np = isObj(n.props) ? n.props : {};
    if (!has(n.label)) lose(n.id, 'no label, read as its name');
    said(n.id, 'label', n.label, '', ', read as its name');
    if (untyped(n)) lose(n.id, 'no type, written as a class (uml.Class)');
    extra(n, ['id', 'type', 'label', 'members', 'parent'], ['isAbstract', 'stereotypes', 'associationClass']);
    // an association class (props.associationClass): Mermaid has no notation for one, so the class and its association are written
    // apart, and the tie between them is said
    if (np.associationClass != null) lose(n.id, `association class of ${mermaidSaid(np.associationClass)}, which Mermaid has no notation for: the class and the association are written apart`);
    const anns = [...(KIND[n.type] ? [KIND[n.type]] : []), ...(np.isAbstract ? ['abstract'] : []), ...arr(np.stereotypes).filter(s => {
      const k = typeof s === 'string' ? s.toLowerCase() : '', ok = okSte(s) && k !== 'abstract' && !(k in MC_TYPES); // one the reader reads back as itself
      if (!ok) lose(n.id, `stereotype ${mermaidSaid(s)}`);
      return ok;
    })];
    for (const x of arr(n.members).filter(isObj)) {
      const p = { ...(isObj(x.props) ? x.props : {}) }; // its text fields as text: another is not written, and is said (audit 89)
      for (const k of ['valueType', 'returnType', 'default', 'multiplicity']) if (k in p) p[k] = said(x.id, k.endsWith('Type') ? 'type' : k, p[k]);
      if (Array.isArray(p.parameters)) p.parameters = p.parameters.filter(isObj).map(a => ({ ...a, name: said(x.id, 'parameter', a.name), valueType: said(x.id, 'type', a.valueType), direction: said(x.id, 'direction', a.direction) }));
      for (const t of [p.valueType, p.returnType, ...arr(p.parameters).filter(isObj).map(a => a.valueType)]) if (has(t) && txt(t).trim() !== txt(t)) lose(x.id, `type ${txt(t)}, read back trimmed`);
      let text, vis = '';
      if (has(p.visibility)) { if (typeof p.visibility === 'string' && p.visibility in VIS) vis = VIS[p.visibility]; else lose(x.id, `visibility ${mermaidSaid(p.visibility)}`); }
      // a label that is a number or true is written as its text, as the other writers write one (audit 30); another value
      // (an object) is not text a member line holds, so the member is not written and is said
      const lab = mermaidText(x.label);
      if (x.type === 'uml.EnumerationLiteral') text = typeof lab === 'string' ? lab : null;
      else if (x.type === 'uml.Operation') {
        const params = arr(p.parameters).filter(isObj).map(a => (has(a.direction) ? txt(a.direction) + ' ' : '') + txt(a.name ?? '') + (has(a.valueType) ? ' : ' + gen(a.valueType) : ''));
        text = `${vis}${txt(x.label)}(${params.join(', ')})${has(p.returnType) ? ' ' + gen(p.returnType) : ''}${p.isAbstract ? '*' : ''}${p.isStatic ? '$' : ''}`;
      } else if (x.type === 'uml.Property') {
        const colon = has(p.valueType) || has(p.multiplicity) || /\s/.test(txt(x.label));
        // a type ending in * or $ would read as the abstract or static marker at the line's end: Mermaid's `char* data` keeps it
        if (/[*$]$/.test(txt(p.valueType ?? '').trim())) text = `${vis}${p.isDerived ? '/' : ''}${gen(p.valueType)}${has(p.multiplicity) ? `[${txt(p.multiplicity)}]` : ''} ${txt(x.label)}${p.default != null ? ' = ' + txt(p.default) : ''}${p.isStatic ? '$' : ''}`;
        else text = `${vis}${p.isDerived ? '/' : ''}${txt(x.label)}${colon ? ' :' + (has(p.valueType) ? ' ' + gen(p.valueType) : '') : ''}${has(p.multiplicity) ? `[${txt(p.multiplicity)}]` : ''}${p.default != null ? ' = ' + txt(p.default) : ''}${p.isStatic ? '$' : ''}`;
      }
      // a member is one line of the class's body, which a line break, a lone }, a << or a %% would end or turn into another
      // statement (as does a } at its end with no { before it, which the reader takes for the body's end, audit 19), and
      // which holds no { or }, as Mermaid's member is [^{}\n]*: a brace in it would end the body there (audit 48); and one the
      // reader would read as another member (a name holding : ( ) ~ =, or led by + - # ~) is not written
      const back = text != null && mcMember(text, n.type === 'uml.Enumeration');
      // and one that reads back with another type, default, static or abstract mark or parameters (a return type char* reads
      // as abstract; a default en~US reads as en<US, as Mermaid reads ~ between letters across the line, audit 48)
      const bp = back ? back.props ?? {} : {}, same = (a, b) => (has(a) ? txt(a).trim() : '') === (has(b) ? txt(b).trim() : '');
      const drift = back && x.type !== 'uml.EnumerationLiteral' && (!!bp.isStatic !== !!p.isStatic || (x.type === 'uml.Property' ? back.abstractField || !same(bp.valueType, p.valueType) || !same(bp.default, p.default)
        : !!bp.isAbstract !== !!p.isAbstract || !same(bp.returnType, p.returnType) || JSON.stringify(arr(bp.parameters).map(a => [a.name ?? '', a.valueType ?? ''])) !== JSON.stringify(arr(p.parameters).filter(isObj).map(a => [txt(a.name ?? '').trim(), has(a.valueType) ? txt(a.valueType).trim() : '']))));
      if (!lab || !back || drift || back.type !== x.type || back.label !== lab || badId(x.id) || nl(text) || /^(<<|%%)/.test(text.trim()) || /[{}]/.test(text)) { skip(x); continue; }
      // its stereotypes as <<x>> in front, which the reader takes off as them (audit 17); one it would not read back as itself is said
      const st = arr(p.stereotypes).filter(s => { const ok = okSte(s) && !s.startsWith('<') && !text.trim().endsWith('>>');
        if (!ok) lose(x.id, `stereotype ${mermaidSaid(s)}`); return ok; });
      extra(x, ['id', 'type', 'label'], [...(x.type === 'uml.Property' ? ['visibility', 'valueType', 'multiplicity', 'default', 'isStatic', 'isDerived']
        : x.type === 'uml.Operation' ? ['visibility', 'parameters', 'returnType', 'isAbstract', 'isStatic'] : []), 'stereotypes']);
      rows.push([idOf(x.id, `${n.id}.${x.label}`), st.map(s => `<<${s}>> `).join('') + text]);
    }
    heads.set(n.id, [anns, rows]);
  }

  const byEdge = new Map();
  for (const x of arr(m.edges)) if (isObj(x) && refId(x.id) && !byEdge.has(x.id)) byEdge.set(x.id, x); // the first of an id, as find gave
  const edgeOf = e => (typeof e === 'string' ? byEdge.get(e) : e);
  const owner = new Map();
  for (const id of shown) for (const x of arr(byId.get(id).members)) if (isObj(x) && refId(x.id)) owner.set(x.id, id);
  const inView = id => refId(id) && (shownSet.has(id) || owner.has(id)); // a line may end on a member, which Mermaid cannot draw
  const listed = view && Array.isArray(view.edges);
  const rawEdges = listed ? view.edges.map(edgeOf) : arr(m.edges);
  const seenObjs = new Set(), seenIds = new Set(), relations = [], links = [];
  for (const e of rawEdges) {
    if (!isObj(e) || seenObjs.has(e)) continue;
    seenObjs.add(e);
    if (!listed && !(inView(e.from) && inView(e.to))) {
      if (typeof e.id === 'string' && e.id !== '') seenIds.add(e.id);
      continue;
    }
    if (typeof e.id === 'string' && e.id !== '') {
      if (seenIds.has(e.id)) { skip(e); continue; }
      seenIds.add(e.id);
    }
    if (e.type === 'uml.CommentLink') { if (badId(e.id)) skip(e); else links.push(e); continue; }
    if (!(written.has(e.from) && written.has(e.to)) || !(e.type === 'uml.Association' || e.type in ARROW) || badId(e.id)) { skip(e); continue; }
    const p = isObj(e.props) ? e.props : {}, ends = isObj(p.ends) ? p.ends : {};
    extra(e, ['id', 'type', 'from', 'to', 'label'], ['ends', 'stereotypes']);
    // the label's own « and its spaces at either end as entities: the reader takes its «stereotypes» before it decodes, and trims
    // a stereotype's » as an entity too, or it would end there; the reader trims one, so one with spaces at its ends is not written;
    // and a } at its end, which the reader would take for a block's end (audit 19)
    const label = [...arr(p.stereotypes).filter(s => !badStr(s) || (lose(e.id, `stereotype ${mermaidSaid(s)}`), false)).map(s => `«${enc(s).replace(/»/g, c => `#${c.codePointAt(0)};`)}»`), ...(has(said(e.id, 'label', e.label)) ? [enc(e.label).replace(/^\s|\s$|«|\}$/g, c => `#${c.codePointAt(0)};`)] : [])].join(' ');
    let arrow = ARROW[e.type], c1 = '', c2 = '';
    if (!arrow) { // an end has one mark: a diamond, or else an arrowhead
      const mark = (end, nav, w) => {
        const dia = end.aggregation === 'composite' ? '*' : end.aggregation === 'shared' ? 'o' : '';
        if (dia && end.navigable) lose(e.id, `navigable at the ${w} end, which has a ${end.aggregation} diamond`);
        return dia || (end.navigable ? nav : '');
      };
      // an end's role and multiplicity as one cardinality, which the reader splits at its last word: a multiplicity it
      // would not read as one, or a role it would read back as another (its last word a number, many or n), is not
      // written and is said (audit 51). The written text is read back once and must give both: a multiplicity is written
      // without its spaces, which a cardinality's grammar has none of ("0 .. 1" read as the role "0 .." and 1), and must
      // read back as itself, and the role as the model's, none when it has none (audit 52)
      const card = (end, w) => {
        const em = said(e.id, 'multiplicity', end.multiplicity, ` at the ${w} end`), er = said(e.id, 'role', end.role, ` at the ${w} end`);
        const was = has(em) ? txt(em) : null;
        let role = has(er) ? txt(er) : null, mult = was == null ? null : was.replace(/\s+/g, '');
        const back = () => mcEnd(enc([role, mult].filter(x => x != null).join(' ')), () => {});
        if (mult != null && (!mcBounds(mult) || back().multiplicity !== mcBounds(mult))) { lose(e.id, `multiplicity ${was} at the ${w} end, which Mermaid's cardinality does not read as one`); mult = null; }
        if ((back().role ?? null) !== role) { if (role != null) lose(e.id, `role ${role} at the ${w} end, which Mermaid's cardinality reads as another role or a multiplicity`); role = null; }
        const t = [role, mult].filter(x => x != null).join(' ');
        return t ? ` "${enc(t)}"` : '';
      };
      const f = isObj(ends.from) ? ends.from : {}, t = isObj(ends.to) ? ends.to : {};
      arrow = mark(f, '<', 'from') + '--' + mark(t, '>', 'to'); c1 = card(f, 'from'); c2 = card(t, 'to');
    }
    relations.push([idOf(e.id, `${e.from}-${e.to}`), `${name(e.from)}${c1} ${arrow}${c2} ${name(e.to)}${label ? ' : ' + label : ''}`]);
  }
  const linksFrom = new Map(), noteIds = new Set(notes.map(n => n.id)); // by note, once: a note's links are not a scan of all
  for (const e of links) { if (!linksFrom.has(e.from)) linksFrom.set(e.from, []); linksFrom.get(e.from).push(e); }
  const noteLines = notes.map((n, k) => {
    const its = linksFrom.get(n.id) || [], mine = its.filter(e => written.has(e.to));
    its.filter(e => e !== mine[0]).forEach(skip);
    const hint = idOf(n.id, `note-${k + 1}`), link = mine[0] ? idOf(mine[0].id, `${n.id}-link`) : null;
    extra(n, ['id', 'type', 'label', 'parent']); if (mine[0]) extra(mine[0], ['id', 'type', 'from', 'to']);
    return [hint, link, `note ${mine[0] ? `for ${name(mine[0].to)} ` : ''}"${enc(said(n.id, 'label', n.label) ?? '')}"`];
  });
  links.filter(e => !noteIds.has(e.from)).forEach(skip);

  const labelled = (n, as = n.id) => (has(n.label) && str(n.label) && n.label !== as ? `["${enc(n.label)}"]` : '');
  // Mermaid names a namespace inside P as P.<name>, and splits a name at its dots, in backticks too. So a namespace whose
  // id is its parent's, a dot and a plain name, under a parent written so too or plain at the top, is written at the top
  // by that dotted id, which Mermaid and the reader both read as that nesting with those ids; and one whose block would
  // hold only such namespaces is written by them alone
  // a written namespace's name clashes only with a written namespace beside it: the reader, as Mermaid, keys namespaces
  // by their parent and their name, apart from classes
  const plain = id => /^[\p{L}\p{N}_]+(-[\p{L}\p{N}_]+)*$/u.test(id), top = new Set(roots), dotted = new Set();
  const nsKids = new Map([...kids].map(([p, ks]) => [p, new Set(ks.filter(k => isPkg(k) && full.has(k.id)).map(k => String(k.id)))]));
  for (const n of tree) if (isPkg(n) && full.has(n.id) && !top.has(n)) {
    const id = String(n.id), up = String(n.parent), seg = id.slice(up.length + 1), parts = id.split('.').length; // the reader reads MC_DOTS at most
    if (id === `${up}.${seg}` && plain(seg) && parts <= MC_DOTS && (dotted.has(n.parent) || (top.has(byId.get(n.parent)) && plain(up))) && !nsKids.get(n.parent).has(seg)) dotted.add(n.id);
  }
  // by a stack, as the tree is walked: a namespace's opening line, what it holds, then its } (a string on the stack)
  const emit = (first, pad0) => {
    for (const st = [[first, pad0]]; st.length;) {
      const [n, pad] = st.pop();
      if (typeof n === 'string') { out.push(n); continue; }
      if (isPkg(n)) {
        const inner = (kids.get(n.id) || []).filter(k => !isPkg(k) || (full.has(k.id) && !dotted.has(k.id)));
        const as = dotted.has(n.id) ? String(n.id).slice(String(n.parent).length + 1) : n.id; // the name the reader gives its label
        if (!full.has(n.id)) continue;
        if (!inner.length) { if (has(n.label) && str(n.label) && n.label !== as) lose(n.id, `its label ${mermaidSaid(n.label)}: it holds only namespaces, written by their dotted names`); continue; }
        out.push(`${pad}namespace ${dotted.has(n.id) ? n.id : name(n.id)}${labelled(n, as)} {`);
        st.push([`${pad}}`]);
        const in2 = pad.length < 64 ? pad + '  ' : pad; // indented 32 deep at most, so a deep model's text is not deep * deep long
        for (let k = inner.length - 1; k >= 0; k--) st.push([inner[k], in2]);
        continue;
      }
      const [anns, rows] = heads.get(n.id), head = `${pad}class ${name(n.id)}${labelled(n)}`;
      if (!anns.length && !rows.length) { out.push(head); continue; }
      out.push(head + ' {', ...anns.map(a => `${pad}  <<${a}>>`));
      for (const [hint, text] of rows) out.push(...(hint ? [`${pad}  %% id: ${hint}`] : []), `${pad}  ${text}`);
      out.push(`${pad}}`);
    }
  };
  roots.forEach(n => emit(n, '  '));
  for (const n of tree) if (dotted.has(n.id)) emit(n, '  ');
  for (const [hint, text] of relations) out.push(...(hint ? [`  %% id: ${hint}`] : []), `  ${text}`);
  for (const [hint, link, text] of noteLines) out.push(...(hint ? [`  %% id: ${hint}`] : []), ...(link ? [`  %% link-id: ${link}`] : []), `  ${text}`);
  for (const x of notWritten) out.push(`  %% not written: ${x}`);
  // unindented when indented text would be over the reader's own limit; text still over it (long ids, a state or class
  // declared again) cannot be read again, and says so in its last line
  const text = mermaidNoDirective(out.join('\n') + '\n'), t = text.length > MC_LIMIT ? text.replace(/^[ \t]+/gm, '') : text;
  return t.length > MC_LIMIT ? t + `%% not written: text the reader reads back: this is ${t.length} characters, over its limit of ${MC_LIMIT}\n` : t;
}
/* ---------- Mermaid sequenceDiagram: a reader and a writer (notes/stage-3.md §8, S10; risks.md R1 to R4, R7) ----------
   Written against Mermaid 12.3.0's sequence diagram page (docs/syntax/sequenceDiagram.md, read 12 Nov 2026), as the class
   reader is against its class page. Internal: the CLI (`umlimator.py import`) imports this file through Node; a host
   gets it once the registry is public. Its helpers are its own (ms...): mermaid-class.js exports only its two functions,
   and both files share one scope in lib/umlimator-all.js.

   readMermaidSequence(text) -> { model, report }: a version-2 model with one `uml.sequence` view, in model.md row 11's
   vocabulary, and a report of what was not read as written, each item { line, status, message }, status `skipped` or
   `approximated` (R1). The reader is hand-written and linear, and refuses text over MS_LIMIT characters (R2); fragments
   nested deeper than MS_DEEP are read as their content, in the fragment at that depth (reported once). Ids come
   from the source's names (R3): a lifeline's is its name; a message is <from>-<to>, then -2, -3 ... for each pair, so
   inserting one renames only the later messages of its own pair; a fragment <operator>-<n>, an operand <fragment>.<k>.
   `%% id: <id>` above a statement gives that element its id instead (`%% operand-id:` the first operand of a fragment's
   line); `%% reply-to: <id>` above a reply names its call, when that is not the one found below; `%% represents: <type>`
   above a participant is its `represents`. It never throws.

   writeMermaidSequence(model, viewId?) -> text: one sequence view as Mermaid. What Mermaid cannot carry is kept in its
   comments, as the class writer does: an id the reader would not derive as `%% id:`, a reply's call it would not find as
   `%% reply-to:`, a lifeline's `represents` as `%% represents:` (and in its alias, `as <label> : <type>`, for Mermaid to
   show); an interaction use as `%% use: <id> refersTo=<id>` above `Note over <first>,<last>: ref <label>`; a space at
   either end of a text as an entity (#32;), which Mermaid shows and the reader's trim keeps; an element the subset leaves out as
   `%% not written: <id> (<type>)`, and a property Mermaid has no place for as `%% not written: <id>: <what>`.

   How UML maps onto Mermaid's text, both ways:
   - `participant A`, `actor A` (stereotype actor), `as <label>`: the alias is the label, as Mermaid shows it; under a
     `%% represents:` comment it is `<label> : <type>`, split at its first colon (an encoded one, #58;, stays in the
     label). `@{ "type": ... }` is read as a stereotype, approximated, and a participant's first stereotype that is one of
     Mermaid's types (boundary, control, entity, database, collections, queue) is written so;
   - `->>` call, `-)` async, `-->>` reply, its `replyTo` the latest unanswered call from its receiver to its sender (a
     call answered only in another operand of an alt is unanswered); `create participant B` makes the next message to
     B a create, `destroy B` the next message to B a delete (an ordinary message, or the create, reported, when a later one still reaches B or sends from it; a self-message after either is an ordinary message, the create or destroy reported). Other arrows are read as the nearest, approximated;
   - `+`, `-`, `activate`, `deactivate`: activations are derived, so nothing is read; reported where they disagree;
   - `alt`/`else`, `opt`, `loop`, `par`/`and`, `break` ... `end` are fragments and operands (`par_over` is read as `par`, reported), the text their guard (a bare
     `else` is the guard else). `critical`/`option` and `rect` are read as their content; `box` as its participants;
   - `;` ends a statement as a line does (an entity such as #59; does not); `<br>` is a line break in text. */
const MS_LIMIT = 1 << 20; // characters; a sequence diagram a person writes is a few kilobytes
const MS_DEEP = 64; // fragments nested deeper are read as their content (R2); the writer indents at most this deep
const MS_VIEW = 'sequence-diagram'; // the view's id when the source does not name it
const MS_OPS = ['alt', 'opt', 'loop', 'par', 'break'];
// arrows, a longer one before its prefix: [text, sort, what is not drawn]
const MS_ARROWS = [['<<-->>', 'reply', 'its arrowhead at the sender is not drawn'], ['<<->>', 'call', 'its arrowhead at the sender is not drawn'],
  ['-->>', 'reply'], ['->>', 'call'], ['--)', 'async', 'its dotted line is drawn solid'], ['-)', 'async'],
  ['--x', 'async', 'its dotted line and its cross are not drawn'], ['-x', 'async', 'its cross is not drawn'],
  ['-->', 'reply', 'it has no arrowhead, and is drawn with one'], ['->', 'call', 'it has no arrowhead, and is drawn with one']];
// Mermaid 12.3.0's lexer keywords (sequenceDiagram.jison; case-insensitive, whole words): a lifeline's name the writer gives never starts with one
const MS_KEYWORDS = new Set(['participant', 'actor', 'create', 'destroy', 'activate', 'deactivate', 'note', 'alt', 'else', 'opt', 'loop', 'par', 'par_over', 'and',
  'break', 'critical', 'option', 'rect', 'box', 'end', 'autonumber', 'title', 'acctitle', 'accdescr', 'link', 'links', 'properties', 'details',
  'left', 'right', 'over', 'as', 'off', 'sequencediagram']);
const msId = name => String(name).replace(/->+/g, '-'); // an id never holds "->" (model.md rule 5)

// the first of base, base-2, base-3 ... not in used, resuming where the last ask for base stopped (R2)
function msFree(used, next, base) {
  let k = next.get(base) || 1, id = k > 1 ? `${base}-${k}` : base;
  while (used.has(id)) id = `${base}-${++k}`;
  next.set(base, k);
  return id;
}

// text: Mermaid's line breaks and entity codes (#quot; #lt; #59; ...); a named one Mermaid knows and this does not stays
function msDecode(s, bad) {
  return s.replace(/<br\s?\/?>/gi, '\n').replace(/\\n/g, '\n').replace(/#(quot|lt|gt|amp|\d{1,6});/g, (all, e) =>
    ({ quot: '"', lt: '<', gt: '>', amp: '&' })[e] ?? mermaidChar(Number(e), all, bad));
}

// a line's statements: `;` ends one, unless it closes an entity such as #59;
function msStatements(line) {
  const out = [];
  let from = 0, ent = -1;
  for (let k = 0; k < line.length; k++) {
    const c = line[k];
    if (c === '#') ent = k;
    else if (c === ';') { if (!(ent >= 0 && k - ent > 1)) { out.push(line.slice(from, k)); from = k + 1; } ent = -1; }
    else if (!/\w/.test(c)) ent = -1;
  }
  out.push(line.slice(from));
  return out.map(x => x.trim()).filter(Boolean);
}

// the keyword a statement starts with, lower-case, or '' (a keyword is a whole word, as Mermaid's lexer reads it: par_over is one)
function msWord(s) {
  let e = 0;
  while (e < s.length && /[A-Za-z_]/.test(s[e])) e++;
  return e && !/\w/.test(s[e] ?? ' ') ? s.slice(0, e).toLowerCase() : '';
}

// a message: A [()] arrow [+|-] [()] B : text, or null
function msMessage(s) {
  let k = 0, arrow;
  for (; k < s.length && s[k] !== ':'; k++) if ((s[k] === '-' || s[k] === '<') && (arrow = MS_ARROWS.find(a => s.startsWith(a[0], k)))) break;
  if (!arrow) return null;
  let a = s.slice(0, k).trim(), j = k + arrow[0].length, central = false, plus = false, minus = false;
  if (a.endsWith('()')) { central = true; a = a.slice(0, -2).trim(); }
  for (;; j++) {
    while (s[j] === ' ' || s[j] === '\t') j++;
    if (s[j] === '+') plus = true; else if (s[j] === '-') minus = true; else if (s.startsWith('()', j)) { central = true; j++; } else break;
  }
  const colon = s.indexOf(':', j), b = (colon < 0 ? s.slice(j) : s.slice(j, colon)).trim();
  return a && b ? { a, b, arrow, central, plus, minus, text: colon < 0 ? '' : s.slice(colon + 1).trim() } : null;
}

// Mermaid 12.3.0's participant types, which `participant NAME@{ "type": ... }` gives (the writer writes a stereotype so)
const MS_TYPES = new Set(['boundary', 'control', 'entity', 'database', 'collections', 'queue']);
// participant NAME [@{ ... }] [as ALIAS]: { name, type, alias }
function msParticipant(rest) {
  let name = rest, type, alias, after = '';
  const at = rest.indexOf('@{');
  if (at >= 0) {
    const close = rest.indexOf('}', at), cfg = rest.slice(at + 2, close < 0 ? rest.length : close);
    name = rest.slice(0, at); after = close < 0 ? '' : rest.slice(close + 1).trim();
    type = /"type"\s*:\s*"([^"]*)"/.exec(cfg)?.[1];
    alias = /"alias"\s*:\s*"([^"]*)"/.exec(cfg)?.[1];
    if (after.startsWith('as ')) alias = after.slice(3);
  } else {
    const m = /\sas\s/.exec(rest);
    if (m) { name = rest.slice(0, m.index); alias = rest.slice(m.index + m[0].length); }
  }
  return { name: name.trim(), type, alias: alias?.trim() };
}

// which call each reply answers, the same for the reader and the writer: the latest call from the reply's receiver to its
// sender that has no reply yet, where a call, or a reply, in another operand of an alt, or in a break the reply follows, does not count (as the
// editor's replyCallFor, audit 56); or the call its `want` names,
// when that is an earlier call the reply goes back along (the writer's `%% reply-to:`). occ: [{ x, id, from, to, sort,
// parent, want }] in time order; fragments: [{ parent, props: { operator }, members: [{ id }] }]. Returns
// [Map reply -> call, Set of the replies (their x) whose call is their want and not the latest unanswered one].
// ponytail: an operand's chain stops at 64 levels and one reply looks at 256 earlier calls and answers at most, so hostile text
// stays linear (R2); past that a reply finds no call, which the reader reports. Raise both if real diagrams need it
function msMatch(occ, fragments) {
  const fragOf = new Map();
  for (const f of fragments) if (Array.isArray(f?.members)) for (const o of f.members) if (o && typeof o === 'object' && !Array.isArray(o) && typeof o.id === 'string') fragOf.set(o.id, f);
  const chain = p => { const c = [], seen = new Set(); while (fragOf.has(p) && !seen.has(p) && c.length < 64) { seen.add(p); c.push(p); p = fragOf.get(p).parent; } return c; };
  // each pair's calls in time order; up[k] is k while call k is open and a lower index once it is closed (a union-find
  // with path halving), so a reply passes each closed call once, wherever it lies in the stack (R2)
  const stacks = new Map(), byId = new Map(), out = new Map(), forced = new Set();
  const open = (st, k) => { const up = st.up; while (k >= 0 && up[k] !== k) { if (up[k] >= 0) up[k] = up[up[k]]; k = up[k]; } return k; };
  for (const x of occ) {
    if (x.sort === 'call') {
      const key = `${x.from}\0${x.to}`;
      if (!stacks.has(key)) stacks.set(key, { calls: [], up: [] });
      const st = stacks.get(key), call = { x, st, k: st.calls.length, key, chain: new Set(chain(x.parent)), ops: chain(x.parent), answers: [] };
      st.calls.push(call); st.up.push(call.k);
      if (x.id != null) byId.set(x.id, call);
    } else if (x.sort === 'reply') {
      const key = `${x.to}\0${x.from}`, st = stacks.get(key), c = chain(x.parent), at = new Map(c.map(o => [fragOf.get(o), o]));
      // two answers are apart when they lie in different operands of one alt, or the earlier in a break the later follows in
      // the operand around it (or at the top level): a break operand is performed instead of the rest (UML 2.5.1 17.6.3, audit 55)
      const apart = a => a.some(o => { const f = fragOf.get(o), y = at.get(f), op = f.props?.operator;
        return op === 'alt' ? y !== undefined && y !== o : op === 'break' && y === undefined && (!fragOf.has(f.parent) || c.includes(f.parent)); });
      let budget = 256, found;
      if (st) for (let k = open(st, st.calls.length - 1); k >= 0 && budget > 0; k = open(st, k - 1)) {
        const call = st.calls[k];
        if (--budget < 0) break; // each call passed is charged, so a reply walks past 256 at most, apart or not (R2)
        if (apart(call.ops)) continue; // the call itself never happens with the reply: a break it lies in, which the reply follows (audit 56)
        if (call.answers.some(a => --budget < 0 || !apart(a))) continue;
        found = call; break;
      }
      const want = x.want != null ? byId.get(x.want) : undefined;
      if (want && want.key === key && want !== found) { found = want; forced.add(x.x); }
      if (!found) continue;
      out.set(x, found.x); found.answers.push(c);
      if (c.every(o => found.chain.has(o))) found.st.up[found.k] = found.k - 1; // answered where it was made, or outside it: no later reply sees it
    }
  }
  return [out, forced];
}

function readMermaidSequence(text) {
  const report = [], say = mermaidSay(report);
  const empty = () => ({ model: { schemaVersion: 2, root: MS_VIEW, nodes: [], edges: [], views: [{ id: MS_VIEW, diagram: 'uml.sequence', nodeIds: [], edges: [] }] }, report });
  if (typeof text !== 'string') { say(1, 'skipped', 'the input is not text: nothing read'); return empty(); }
  if (text.length > MS_LIMIT) { say(1, 'skipped', `the input is ${text.length} characters, over the limit of ${MS_LIMIT}: nothing read`); return empty(); }
  text = mermaidScrub(text, say); // a raw character XML cannot hold as U+FFFD, said (audit 48)
  const lines = text.split(/\r\n?|\n/);
  let i = 0, title;

  // front matter: its title; Mermaid's configuration is not read
  while (i < lines.length && !lines[i].trim()) i++;
  if (lines[i] && lines[i].trim() === '---') {
    let j = i + 1;
    for (; j < lines.length && lines[j].trim() !== '---'; j++) {
      const l = lines[j];
      if (!l.trim() || l.trim().startsWith('#') || /^\s/.test(l)) continue;
      const c = l.indexOf(':'), key = (c < 0 ? l : l.slice(0, c)).trim(), val = c < 0 ? '' : l.slice(c + 1).trim();
      if (key === 'title') {
        const ft = mermaidFrontTitle(lines, j); // a comment after it is not the title (audit 24); over its lines (audit 25)
        title = ft.title;
        if (ft.rest) say(j + 1, 'skipped', `front matter title: ${ft.rest}, after the quoted title, is not read`);
        j = ft.end;
      } else say(j + 1, 'skipped', `front matter ${key}: Mermaid's configuration is not read`);
    }
    if (j >= lines.length) { say(i + 1, 'skipped', 'the front matter is never closed with ---: nothing read'); return empty(); }
    i = j + 1;
  }

  const lifelines = new Map(), order = [], items = [], stack = [], creating = new Map(), destroying = new Map();
  let viewId, started = false, hint = {}, block = false, last = null, frames = 0, deep = false; // frames: fragments open on the stack
  const life = (name, no) => {
    if (!lifelines.has(name)) { const rec = { name, no, node: { id: undefined, type: 'uml.Lifeline', label: name } }; lifelines.set(name, rec); order.push(rec); }
    return lifelines.get(name);
  };
  const cur = () => (stack.length ? stack[stack.length - 1].cur : null); // the operand an element lies in
  const declare = (rest, actor, no, created) => {
    const p = msParticipant(rest);
    if (!p.name) return say(no, 'skipped', `${actor ? 'an actor' : 'a participant'} with no name`);
    if (created && lifelines.has(p.name)) return say(no, 'skipped', `create ${p.name}: ${p.name} is in the diagram already, so it is not created`);
    const rec = life(p.name, no), n = rec.node, stereotypes = [...(actor ? ['actor'] : []), ...(p.type ? [p.type] : [])];
    if (hint.id != null) rec.hint = hint.id;
    if (p.type) say(no, 'approximated', `${p.name}'s type ${p.type} is read as a stereotype, shown as text`);
    if (p.alias != null) { const c = hint.represents ? p.alias.indexOf(':') : -1; n.label = msDecode((c < 0 ? p.alias : p.alias.slice(0, c)).trim(), code => say(no, 'approximated', mermaidBadChar(code))); }
    if (hint.represents) n.props = { ...n.props, represents: msDecode(hint.represents, code => say(no, 'approximated', mermaidBadChar(code))) };
    if (stereotypes.length) n.props = { ...n.props, stereotypes };
    if (created) creating.set(p.name, no);
  };
  const open = (operator, guard, no) => {
    if (frames >= MS_DEEP) { // hostile nesting (R2): read as its content, as a rect is
      stack.push({ what: operator, cur: cur(), no });
      if (!deep) { deep = true; say(no, 'approximated', `${operator} ${guard}: fragments nested deeper than ${MS_DEEP} are read as their content, with no frame`); }
      return;
    }
    frames++;
    const frag = { kind: 'frag', operator, no, hint: hint.id, parent: cur(), ops: [] };
    const op = { kind: 'op', no, frag, k: 1, label: guard ? msDecode(guard, code => say(no, 'approximated', mermaidBadChar(code))) : undefined, hint: hint.operand };
    frag.ops.push(op); items.push(frag, op); stack.push({ frag, cur: op, no });
  };

  for (; i < lines.length; i++) {
    const no = i + 1, line = lines[i].trim();
    if (!line) continue;
    if (block) { if (line.includes('}')) block = false; continue; } // inside accDescr { ... }
    if (line.startsWith('%%')) {
      const c = line.slice(2).trim();
      if (c.startsWith('{')) {
        say(no, 'skipped', 'a %%{init}%% directive: Mermaid\'s configuration is not read');
        if (!line.includes('}%%')) while (i + 1 < lines.length && !lines[++i].includes('}%%')); // over several lines: to its }%%
      }
      else if (/^(id|operand-id):\s*$/.test(c)) say(no, 'skipped', `%% ${c} holds no id: not read`); // a blank hint is none (audit 19)
      else if (c.startsWith('id:')) hint.id = c.slice(3).trim();
      else if (c.startsWith('operand-id:')) hint.operand = c.slice(11).trim();
      else if (c.startsWith('represents:')) hint.represents = c.slice(11).trim();
      else if (c.startsWith('reply-to:')) hint.replyTo = c.slice(9).trim();
      else if (c.startsWith('refers-to:')) hint.refersTo = c.slice(10).trim();
      else if (c.startsWith('use:')) {
        const u = c.slice(4).trim(), r = u.indexOf(' refersTo=');
        hint.use = r < 0 ? { id: u } : { id: u.slice(0, r).trim(), refersTo: u.slice(r + 10).trim() };
      }
      continue;
    }
    for (const s of msStatements(line)) {
      if (!started) {
        if (s !== 'sequenceDiagram') { say(no, 'skipped', 'not a Mermaid sequenceDiagram: nothing read'); return empty(); }
        started = true; viewId = hint.id; hint = {};
        if (viewId != null && msId(viewId) !== viewId) { say(no, 'approximated', `%% id: ${viewId}: an id holds no "->", so the view is ${msId(viewId)}`); viewId = msId(viewId); }
        continue;
      }
      const word = msWord(s), rest = s.slice(word.length).trim(), was = last, top = stack[stack.length - 1];
      last = null;
      if (word === 'participant' || word === 'actor') declare(rest, word === 'actor', no, false);
      else if (word === 'create') {
        const w = msWord(rest);
        if (w === 'participant' || w === 'actor') declare(rest.slice(w.length).trim(), w === 'actor', no, true);
        else say(no, 'skipped', `create ${rest}: not a participant or an actor`);
      } else if (word === 'destroy') { if (rest) destroying.set(rest, no); else say(no, 'skipped', 'destroy names no participant'); }
      else if (word === 'activate' || word === 'deactivate') {
        const on = was && (word === 'activate' ? was.to : was.from).name === rest;
        if (on) { was[word === 'activate' ? 'plus' : 'minus'] = true; last = was; }
        else say(no, 'approximated', `${word} ${rest}: activations are derived from the messages, so it is not read`);
      } else if (MS_OPS.includes(word)) open(word, rest, no);
      else if (word === 'par_over') { open('par', rest, no); say(no, 'approximated', `par_over ${rest}: read as par (a par drawn over its participants only)`); }
      else if (word === 'else' || word === 'and') {
        if (top && top.frag && top.frag.operator === (word === 'else' ? 'alt' : 'par')) {
          const op = { kind: 'op', no, frag: top.frag, k: top.frag.ops.length + 1, label: rest ? msDecode(rest, code => say(no, 'approximated', mermaidBadChar(code))) : word === 'else' ? 'else' : undefined, hint: hint.id };
          top.frag.ops.push(op); items.push(op); top.cur = op;
        } else say(no, 'skipped', `${word} outside ${word === 'else' ? 'an alt' : 'a par'}: not read`);
      } else if (word === 'critical') { stack.push({ what: 'critical', cur: cur(), no }); say(no, 'approximated', `critical ${rest}: its content is read, with no frame (critical is not in the subset)`); }
      else if (word === 'option') {
        if (top && top.what === 'critical') say(no, 'approximated', `option ${rest}: read as the critical region's content, with no frame`);
        else say(no, 'skipped', 'option outside a critical region: not read');
      } else if (word === 'rect') { stack.push({ what: 'rect', cur: cur(), no }); say(no, 'skipped', `rect ${rest}: a background colour is not read; its content is`); }
      else if (word === 'box') { stack.push({ what: 'box', cur: cur(), no }); say(no, 'skipped', `box ${rest}: a group of participants is not read; the participants are`); }
      else if (word === 'end') {
        if (top) { if (stack.pop().frag) frames--; } else say(no, 'skipped', 'an end that closes nothing');
        if (rest) say(no, 'skipped', `"${s}": the text after end is not read`);
      }
      else if (word === 'note') {
        const c = rest.indexOf(':'), where = (c < 0 ? rest : rest.slice(0, c)).trim(), body = c < 0 ? '' : rest.slice(c + 1).trim();
        const names = where.replace(/^(over|left of|right of)\s+/i, '').split(',').map(x => x.trim()).filter(Boolean);
        if (hint.use && names.length) {
          const t = body === 'ref' ? '' : body.startsWith('ref ') ? body.slice(4).trim() : body, label = msDecode(t, code => say(no, 'approximated', mermaidBadChar(code)));
          const id = hint.use.id || hint.id, hintKind = hint.use.id ? '%% use:' : hint.id ? '%% id:' : undefined;
          const refersTo = hint.use.refersTo || hint.refersTo || undefined;
          items.push({ kind: 'use', no, id, hintKind, refersTo, label, covers: names.map(x => life(x, no)), parent: cur() });
        } else say(no, 'skipped', 'a note is not read (notes are not in the subset)');
      } else if (word === 'title') title = msDecode(rest.replace(/^:/, '').trim(), code => say(no, 'approximated', mermaidBadChar(code)));
      else if (word === 'autonumber') say(no, 'skipped', 'autonumber: message numbers are not drawn in a sequence view');
      else if (['link', 'links', 'properties', 'details'].includes(word)) say(no, 'skipped', `${word}: actor menus are not read`);
      else if (word === 'acctitle' || word === 'accdescr') {
        say(no, 'skipped', `${word === 'acctitle' ? 'accTitle' : 'accDescr'}: accessibility text is not read`);
        if (word === 'accdescr' && s.includes('{') && !s.includes('}')) block = true;
      } else {
        const m = msMessage(s), what = m && `${m.a}${m.arrow[0]}${m.b}`;
        if (!m) {
          const half = /-(\|[\\/]|\\\\|\/\/)|(\/\||\/\/|\\\\)-/.test(s); // Mermaid's half arrows (v11.12.3+)
          say(no, 'skipped', `"${mermaidClip(s)}" is not understood${half ? ': a half arrow is not in the subset' : ''}`); hint = {}; continue;
        }
        const from = life(m.a, no), to = life(m.b, no);
        let sort = m.arrow[1];
        // a self-message after create or destroy creates or deletes nothing: a lifeline does neither to itself (audit 58)
        const self = from === to ? ` to itself` : '';
        if (creating.has(from.name)) { say(creating.get(from.name), 'skipped', `create ${from.name}: the next message is from it${self}, so nothing creates it`); creating.delete(from.name); }
        let cno, dno;
        if (creating.has(to.name)) { sort = 'create'; cno = creating.get(to.name); creating.delete(to.name); }
        if (destroying.has(to.name) && !self) { sort = 'delete'; dno = destroying.get(to.name); destroying.delete(to.name); }
        else if (destroying.has(from.name)) { say(destroying.get(from.name), 'skipped', `destroy ${from.name}: the next message is from it${self}, so its stem is not ended`); destroying.delete(from.name); }
        if (sort === m.arrow[1] && m.arrow[2]) say(no, 'approximated', `${what}: read as ${sort === 'async' ? 'an' : 'a'} ${sort}; ${m.arrow[2]}`);
        if (m.central) say(no, 'approximated', `${what}: the central connection is not drawn`);
        const msg = { kind: 'msg', no, what, from, to, sort, label: msDecode(m.text, code => say(no, 'approximated', mermaidBadChar(code))), hint: hint.id, want: hint.replyTo || undefined, parent: cur(), plus: m.plus, minus: m.minus, arrow: m.arrow, cno, dno };
        items.push(msg); last = msg;
      }
      hint = {};
    }
  }
  if (!started) { say(1, 'skipped', 'not a Mermaid sequenceDiagram: nothing read'); return empty(); }
  for (const o of stack) say(o.no, 'approximated', `${o.frag ? o.frag.operator : o.what} is never closed: read to the end`);
  for (const [name, no] of creating) say(no, 'skipped', `create ${name}: no message to it follows`);
  for (const [name, no] of destroying) say(no, 'skipped', `destroy ${name}: no message to it follows`);

  // ids: lifelines first, by name; then, in the order they come, messages, uses, fragments and operands
  // a name or %% id: that holds "->" or is taken is said, with the reason it has (audit 18), as the state and ER readers say it
  const used = new Set(), next = new Map(), uniq = name => { const id = msFree(used, next, msId(name)); used.add(id); return id; };
  const why = h => msId(h) !== h ? ': an id holds no "->"' : ' is taken';
  const hinted = (h, base, no, what, how = '%% id:') => {
    const id = uniq(h ?? base);
    if (h != null && h !== '' && id !== h) say(no, 'approximated', `${how} ${h}${why(h)}, so ${what} is ${id}`);
    return id;
  };
  for (const rec of order) {
    rec.node.id = hinted(rec.hint, rec.name, rec.no, `participant ${rec.name}`);
    if (rec.hint == null && rec.node.id !== rec.name)
      say(rec.no, 'approximated', `participant ${rec.name}: ${msId(rec.name) !== rec.name ? 'an id holds no "->"' : 'its name is another\'s id'}, so it is ${rec.node.id}`);
  }
  const seen = new Map();
  for (const x of items) {
    if (x.kind === 'msg') x.id = hinted(x.hint, `${x.from.node.id}-${x.to.node.id}`, x.no, 'the message');
    else if (x.kind === 'use') x.id = hinted(x.id || undefined, 'use', x.no, 'the use', x.hintKind || '%% use:');
    else if (x.kind === 'frag') { const n = (seen.get(x.operator) || 0) + 1; seen.set(x.operator, n); x.id = hinted(x.hint, `${x.operator}-${n}`, x.no, `the ${x.operator}`); }
    else x.id = hinted(x.hint, `${x.frag.id}.${x.k}`, x.no, `the ${x.frag.operator}'s operand ${x.k}`, x.k === 1 ? '%% operand-id:' : '%% id:');
  }

  const nodes = order.map(r => r.node), at = new Map(nodes.map((n, k) => [n.id, k]));
  const frags = items.filter(x => x.kind === 'frag').map(f => ({ id: f.id, type: 'uml.CombinedFragment', ...(f.parent ? { parent: f.parent.id } : {}), props: { operator: f.operator },
    members: f.ops.map(o => ({ id: o.id, type: 'uml.InteractionOperand', ...(o.label != null ? { label: o.label } : {}) })) }));
  const occ = items.filter(x => x.kind === 'msg' || x.kind === 'use');
  // a destroy a later message still reaches (one not in another operand of an alt, nor after a break) ends no stem: the delete
  // is read as its arrow says and reported, as a create after a message is (audit 57), so validate's delete-once finds nothing
  if (occ.some(x => x.sort === 'delete')) {
    const msgs = occ.filter(x => x.kind === 'msg'), byId = new Map(msgs.map(x => [x.id, x]));
    const draft = { id: MS_VIEW, diagram: 'uml.sequence', nodeIds: nodes.map(n => n.id), fragments: frags,
      edges: msgs.map(x => ({ id: x.id, type: 'uml.Message', from: x.from.node.id, to: x.to.node.id, ...(x.parent ? { parent: x.parent.id } : {}), props: { sort: x.sort } })) };
    for (const p of interactionProblems({ schemaVersion: 2, nodes, edges: [], views: [draft] }, draft)) {
      const x = p.rule === 'delete-once' && byId.get(p.ids[0]), e = byId.get(p.ids[2]);
      if (!x || x.sort !== 'delete' || x.from === x.to) continue;
      // a message that also creates goes back to the create (audit 58); the report says which way the later message runs
      x.sort = x.cno ? 'create' : x.arrow[1];
      say(x.dno, 'skipped', `destroy ${x.to.name}: ${e && e.to !== x.to ? `${x.to.name} sends a later message` : `a later message reaches ${x.to.name}`}, so its stem is not ended`);
      if (!x.cno && x.arrow[2]) say(x.no, 'approximated', `${x.what}: read as ${x.sort === 'async' ? 'an' : 'a'} ${x.sort}; ${x.arrow[2]}`);
    }
  }
  // one message both created and destroyed is read as the delete: the create is reported (audit 58)
  for (const x of occ) if (x.sort === 'delete' && x.cno) say(x.cno, 'skipped', `create ${x.to.name}: the next message to it also destroys it, so it is read as a delete`);
  const [replies] = msMatch(occ.filter(x => x.kind === 'msg').map(x => ({ x, id: x.id, from: x.from.node.id, to: x.to.node.id, sort: x.sort, parent: x.parent?.id, want: x.want })), frags);
  const answer = new Map([...replies].map(([r, c]) => [r.x, c.x])), lastReply = new Map();
  for (const [r, c] of answer) lastReply.set(c, r);
  const edges = occ.map(x => {
    if (x.kind === 'use') {
      const ks = x.covers.map(r => at.get(r.node.id)), lo = ks.reduce((a, b) => Math.min(a, b)), hi = ks.reduce((a, b) => Math.max(a, b));
      return { id: x.id, type: 'uml.InteractionUse', ...(x.label ? { label: x.label } : {}), ...(x.parent ? { parent: x.parent.id } : {}),
        props: { covers: nodes.slice(lo, hi + 1).map(n => n.id), ...(x.refersTo ? { refersTo: x.refersTo } : {}) } };
    }
    const call = answer.get(x);
    if (x.sort === 'reply' && !call) say(x.no, 'approximated', `${x.what}: a reply with no call from ${x.to.name} to ${x.from.name} before it answers none`);
    if (x.want != null && call?.id !== x.want) say(x.no, 'approximated', `${x.what}: reply-to ${x.want} is not an earlier call from ${x.to.name} to ${x.from.name}, so it is not read`);
    if (x.plus && x.sort !== 'call') say(x.no, 'approximated', `${x.what}: its + is not read: activations are derived, and ${x.sort === 'async' ? 'an' : 'a'} ${x.sort} opens none`);
    if (x.minus && !(call && lastReply.get(call) === x)) say(x.no, 'approximated', `${x.what}: its - is not read: activations are derived, and a bar ends at the last reply to its call`);
    return { id: x.id, type: 'uml.Message', from: x.from.node.id, to: x.to.node.id, ...(x.label ? { label: x.label } : {}), ...(x.parent ? { parent: x.parent.id } : {}),
      props: { sort: x.sort, ...(call ? { replyTo: call.id } : {}) } };
  });

  const view = { id: viewId || MS_VIEW, diagram: 'uml.sequence', ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id), edges, ...(frags.length ? { fragments: frags } : {}) };
  mermaidSort(report); // by line, stable: one line's items keep their order
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: view.id, nodes, edges: [], views: [view] }, report };
}

function writeMermaidSequence(model, viewId) { // it never throws: what a host built that breaks it is said in one comment
  try { return mermaidNoDirective(msWrite(model, viewId)); } catch (e) {
    let why = '(unreadable)';
    try { why = mermaidTxt(e && e.message || e).split('\n')[0]; } catch { try { why = mermaidTxt(e).split('\n')[0]; } catch {} }
    return mermaidNoDirective(`%% not written: the model (${why})\n`);
  }
}

function msWrite(model, viewId) {
  // the model as validate() reads it: a value String() throws on (JSON's {"toString":1}) left out (audit 23)
  model = unreadable(model).model;
  const m = model && typeof model === 'object' ? model : {}, arr = x => (Array.isArray(x) ? x : []), isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  // text of any value: an object whose toString is no function (JSON's {"toString":1}) gives its tag, not a throw (audit 23)
  const txt = mermaidTxt;
  const flat = s => txt(s).replace(/\r\n|\r|\n/g, '\\n').replace(/[\u2028\u2029\u0085\v\f]/g, ' '), nl = s => /[\r\n\u0085\v\f]/.test(txt(s)), badId = id => typeof id !== 'string' || id === '' || nl(id) || id.trim() !== id || id.includes('->') || !mermaidHintOk(id), has = x => x != null && x !== '';
  const views = arr(m.views).filter(isObj);
  const view = viewId != null ? views.find(v => v.id === viewId) : views.find(v => v.diagram === 'uml.sequence');
  if (viewId != null && !view) return `%% not written: view ${flat(viewId)}, which the model does not have\n`;
  if (!view) return '%% not written: the model, which has no uml.sequence view\n';
  if (view.diagram !== 'uml.sequence') return `%% not written: view ${flat(view.id)}, a ${flat(mermaidSaid(view.diagram))} view, not a uml.sequence one\n`;
  // text: Mermaid's own characters as entities, a line break as <br>, and a space at either end as an entity, which the reader's trim keeps
  const enc = s => txt(s).replace(/[#%;<>\\\r]/g, c => ({ '#': '#35;', '%': '#37;', ';': '#59;', '<': '#lt;', '>': '#gt;', '\\': '#92;', '\r': '#13;' })[c]).replace(/\n/g, '<br>')
    .replace(/^\s|\s$/g, c => `#${c.codePointAt(0)};`);
  const encA = s => enc(s).replace(/:/g, '#58;').replace(/@\{/g, '#64;{'); // an alias: under %% represents:, its first colon ends the label; @{ starts a config
  const out = [], notWritten = [], skip = x => { if (isObj(x)) notWritten.push(`${flat(x.id)} (${flat(x.type)})`); }, lose = (id, what) => notWritten.push(`${flat(id)}: ${flat(what)}`);
  // the keys and props Mermaid has a place for; any other (ext, tags) is named, as the ER writer does
  const extra = (x, keys, props = []) => { for (const k of Object.keys(x)) if (!keys.includes(k)) {
    if (k === 'props' && isObj(x.props)) { for (const p of Object.keys(x.props)) if (!props.includes(p)) lose(x.id, `property ${p}`); } else lose(x.id, k); } };
  // a value written as text: a number or true is (audit 30); another (an object, a list) is not written and is said, as
  // validate() quotes it, never as [object Object] (audit 89)
  const said = (id, what, v, then = '') => (has(v) && typeof mermaidText(v) !== 'string' ? (lose(id, `${what} ${jsonText(v)}, which is not text${then}`), undefined) : v);
  // the title as text (a number or true too, audit 23), as it is only when YAML reads it as text: a letter first, and
  // not one of YAML's null or boolean words; a title that is no text is not written
  const word = x => ['string', 'number', 'boolean'].includes(typeof x) ? String(x) : '', title = word(view.title) || word(m.title);
  const yamlText = t => /^\p{L}[\p{L}\p{N} _.,()-]*$/u.test(t) && !t.endsWith(' ') && !/^(null|true|false|yes|no|on|off|y|n)$/i.test(t) ? t : mermaidYamlJson(t);
  if (title) out.push('---', `title: ${yamlText(title)}`, '---');
  if (view.id !== MS_VIEW) { if (badId(view.id)) lose(view.id, "the view's id, which a hint cannot carry"); else out.push(`%% id: ${view.id}`); }
  out.push('sequenceDiagram');

  // what is written: lifelines, occurrences (messages and uses) and fragments of the view
  const byId = new Map();
  for (const n of arr(m.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n); // a card the view alone holds (view.nodes), written as a model one (audit 22)
  const lifes = [], seenNodes = new Set();
  for (const id of arr(view.nodeIds)) {
    if (seenNodes.has(id)) continue;
    const n = byId.get(id); if (!n) continue;
    seenNodes.add(id);
    if (n.type === 'uml.Lifeline' && !badId(n.id)) lifes.push(n); else skip(n);
  }
  const isLife = new Set(lifes.map(n => n.id));
  const edgeById = new Map();
  for (const x of arr(m.edges)) if (isObj(x) && typeof x.id === 'string' && x.id !== '' && !edgeById.has(x.id)) edgeById.set(x.id, x);
  const edgeOf = e => (typeof e === 'string' ? edgeById.get(e) : e);
  const occ = [], seenEdges = new Set(), seenEdgeIds = new Set(), labs = new Map(); // labs: an occurrence's or operand's label as text
  for (const raw of arr(view.edges)) {
    const x = edgeOf(raw);
    if (!isObj(x) || seenEdges.has(x)) continue;
    seenEdges.add(x);
    if (typeof x.id === 'string' && x.id !== '') {
      if (seenEdgeIds.has(x.id)) { skip(x); continue; }
      seenEdgeIds.add(x.id);
    }
    const ok = !badId(x.id) && (x.type === 'uml.Message' ? isLife.has(x.from) && isLife.has(x.to)
      : x.type === 'uml.InteractionUse' && arr(x.props?.covers).length > 0 && arr(x.props.covers).every(c => isLife.has(c)) && !nl(x.props.refersTo ?? ''));
    if (ok) { occ.push(x); labs.set(x, said(x.id, 'label', x.label)); extra(x, ['id', 'type', 'from', 'to', 'label', 'parent'], x.type === 'uml.Message' ? ['sort', 'replyTo'] : ['covers', 'refersTo']); } else skip(x);
  }
  const SORTS = ['call', 'async', 'reply', 'create', 'delete'];
  const frags = [], opOf = new Map(), ownOps = new Set(), opsOf = new Map(), seenFrags = new Set(), seenFragIds = new Set();
  for (const f of arr(view.fragments)) {
    if (!isObj(f) || seenFrags.has(f)) continue;
    seenFrags.add(f);
    if (typeof f.id === 'string' && f.id !== '' && seenFragIds.has(f.id)) { skip(f); arr(f.members).filter(isObj).forEach(skip); continue; }
    if (typeof f.id === 'string' && f.id !== '') seenFragIds.add(f.id);
    const ops = arr(f.members).filter(isObj), op = f.props?.operator;
    if (!MS_OPS.includes(op) || !ops.length || (ops.length > 1 && op !== 'alt' && op !== 'par') || badId(f.id) || ops.some(o => badId(o.id))) { skip(f); ops.forEach(skip); continue; }
    if (has(f.label)) lose(f.id, `label ${mermaidSaid(f.label)}`); // as validate() quotes it (audit 32)
    frags.push(f); opsOf.set(f, ops); ops.forEach((o, i) => { if (!opOf.has(o.id)) { opOf.set(o.id, { f, i }); ownOps.add(o); } });
    extra(f, ['id', 'type', 'label', 'members', 'parent'], ['operator']); ops.forEach(o => { extra(o, ['id', 'type', 'label']); if (!labs.has(o)) labs.set(o, said(o.id, 'guard', o.label)); });
  }
  // fragments with an occurrence in them, and the empty ones by the operand they end (null: the top)
  const full = new Set(), kids = new Map();
  for (const x of occ) for (let p = x.parent; opOf.has(p) && !full.has(opOf.get(p).f); p = opOf.get(p).f.parent) full.add(opOf.get(p).f);
  for (const f of frags) if (!full.has(f)) { const p = opOf.has(f.parent) ? f.parent : null; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(f); }

  // the sorts as written
  const sortOf = new Map(), touched = new Set(), created = [];
  for (const x of occ) {
    if (x.type !== 'uml.Message') { arr(x.props.covers).forEach(c => touched.add(c)); continue; }
    let s = x.props?.sort;
    if (!SORTS.includes(s)) { lose(x.id, has(s) ? `sort ${mermaidSaid(s)}, written as a call` : 'no sort, written as a call'); s = 'call'; }
    if (s === 'create' && (touched.has(x.to) || x.from === x.to)) { lose(x.id, 'sort create: the lifeline is in the diagram before it, written as a call'); s = 'call'; }
    if (s === 'create') created.push(x.to);
    touched.add(x.from); touched.add(x.to); sortOf.set(x, s);
  }
  const replySlot = notWritten.length; // a reply's call is found once the fragments are placed; what is lost about it goes here

  // lifelines: those not created up front, in the view's order, then the created ones where they are created
  const isCreated = new Set(created), written = [...lifes.filter(n => !isCreated.has(n.id)), ...created.map(id => byId.get(id))];
  if (written.some((n, k) => n !== lifes[k])) lose(view.id, 'the order of its lifelines: Mermaid places a lifeline a message creates after the others');
  const used = new Set(), next = new Map(), names = new Map(), taken = new Set(lifes.map(n => n.id)), takenNext = new Map();
  const idOf = (id, base) => { const d = msFree(used, next, msId(base)); used.add(id); return d === id ? null : id; }; // the hint, if one is needed
  const safe = id => /^[\p{L}\p{N}_]+(?:[.-][\p{L}\p{N}_]+)*$/u.test(id) && !/-x/i.test(id) && !MS_KEYWORDS.has(msWord(id));
  const heads = new Map();
  for (const n of written) {
    let name = String(n.id);
    if (!safe(name)) { let base = name.replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, ''); if (!safe(base)) base = 'L_' + base; name = msFree(taken, takenNext, base); taken.add(name); }
    names.set(n.id, name);
    const p = isObj(n.props) ? n.props : {}, st = arr(p.stereotypes), actor = st[0] === 'actor', rep = has(said(n.id, 'represents', p.represents));
    // a participant's first stereotype that is one of Mermaid's participant types is written as its @{ "type" } (audit 17)
    const type = !actor && MS_TYPES.has(st[0]) ? st[0] : null;
    st.slice(actor || type ? 1 : 0).forEach(s => lose(n.id, `stereotype ${mermaidSaid(s)}`));
    // the reader takes the alias as the label, and splits it at its first colon only under a %% represents: comment
    const lab = said(n.id, 'label', n.label, ', read as its name'), label = has(lab) ? txt(lab) : name, alias = label !== name || rep ? encA(label) + (rep ? ' : ' + encA(p.represents) : '') : '';
    if (!has(n.label)) lose(n.id, 'no label, read as its name');
    extra(n, ['id', 'type', 'label'], ['represents', 'stereotypes']);
    heads.set(n.id, [...(idOf(n.id, name) != null ? [`%% id: ${n.id}`] : []), ...(rep ? [`%% represents: ${enc(p.represents)}`] : []),
      `${actor ? 'actor' : 'participant'} ${name}${type ? `@{ "type": "${type}" }` : ''}${alias ? ' as ' + alias : ''}`]);
  }
  for (const n of lifes) if (!isCreated.has(n.id)) out.push(...heads.get(n.id).map(l => '  ' + l));

  // the occurrences in time order, opening and closing fragments around them; an empty fragment ends its operand
  const stack = [], on = new Map(), done = new Set(), broken = new Set(), cycled = new Set(), badParent = new Set(), count = new Map(), parentOf = new Map(); // on: fragment -> its place in the stack
  const put = (depth, ...xs) => out.push(...xs.map(x => '  '.repeat(Math.min(depth, MS_DEEP) + 1) + x)); // capped: text linear in the model
  const top = () => (stack.length ? opsOf.get(stack.at(-1).f)[stack.at(-1).i].id : undefined); // the operand being written
  const empty = (x, what) => { if (x.label === '') lose(x.id, `an empty ${what}, read as none`); };
  const guard = o => (has(labs.get(o)) ? ' ' + enc(labs.get(o)) : '');
  const opHint = (o, base) => { if (ownOps.has(o)) return idOf(o.id, base); const d = msFree(used, next, msId(base)); used.add(d); lose(o.id, `duplicate operand id, written as ${d}`); return null; };
  const begin = f => {
    const op = f.props.operator, n = (count.get(op) || 0) + 1, o = opsOf.get(f)[0], fh = idOf(f.id, `${op}-${n}`), oh = opHint(o, `${f.id}.1`);
    count.set(op, n); empty(o, 'guard');
    if (has(f.parent) && !opOf.has(f.parent) && !badParent.has(f)) { badParent.add(f); lose(f.id, `parent ${mermaidSaid(f.parent)}, which is not an operand in this view`); }
    put(stack.length, ...(fh ? [`%% id: ${fh}`] : []), ...(oh ? [`%% operand-id: ${oh}`] : []), op + guard(o));
    parentOf.set(f, top()); on.set(f, stack.length); stack.push({ f, i: 0, k: 0 }); done.add(f);
  };
  const step = t => {
    const f = t.f, o = opsOf.get(f)[++t.i], h = opHint(o, `${f.id}.${t.i + 1}`), alt = f.props.operator === 'alt';
    t.k = 0;
    if (alt && !has(labs.get(o))) lose(o.id, 'no guard, read as else'); else empty(o, 'guard');
    put(stack.length - 1, ...(h ? [`%% id: ${h}`] : []), alt ? (o.label === 'else' ? 'else' : 'else' + guard(o)) : 'and' + guard(o));
  };
  // iterative stack drain (depth <= stopLen; or advance stack[stopLen - 1].i to stopI) so deep empty fragments never overflow
  const drain = (stopLen, stopI = Infinity) => {
    while (stack.length > stopLen || (stopI < Infinity && stack.length === stopLen && stack.at(-1).i < stopI)) {
      const t = stack.at(-1), ops = opsOf.get(t.f), ks = kids.get(ops[t.i].id);
      if (ks && t.k < ks.length) { const c = ks[t.k++]; if (!done.has(c)) begin(c); continue; }
      if (stack.length > stopLen && t.i >= ops.length - 1) { stack.pop(); on.delete(t.f); put(stack.length, 'end'); continue; }
      step(t);
    }
  };
  const at = new Map(written.map((n, k) => [n.id, k])), msgAt = new Map(); // msgAt: a message -> its line, written once its call is known
  // ponytail: an occurrence walks up from its operand to the first fragment open on the stack, so a model written in order
  // costs its size; one whose fragments are not one run (named below) can cost its depth per occurrence
  for (const x of occ) {
    const path = [], seenF = new Set(); // the operands to open, innermost first
    if (has(x.parent) && !opOf.has(x.parent) && !badParent.has(x)) { badParent.add(x); lose(x.id, `parent ${mermaidSaid(x.parent)}, which is not an operand in this view`); }
    let p = x.parent, keep = 0, later = false;
    while (opOf.has(p)) {
      const o = opOf.get(p), s = on.get(o.f);
      if (s !== undefined) { keep = s; if (o.i === stack[s].i) keep++; else { later = o.i > stack[s].i; path.push(o); } break; }
      if (seenF.has(o.f)) {
        const cyc = path.at(-1).f;
        if (!done.has(cyc) && !cycled.has(cyc)) { cycled.add(cyc); lose(cyc.id, `parent ${mermaidSaid(cyc.parent)}, which is in a cycle of parents`); }
        break;
      }
      seenF.add(o.f); path.push(o); p = o.f.parent;
    }
    drain(keep + (later ? 1 : 0));
    if (later) { const o = path.pop(); drain(stack.length, o.i); }
    for (let j = path.length - 1; j >= 0; j--) {
      const o = path[j];
      if (done.has(o.f)) { if (!broken.has(o.f)) { broken.add(o.f); lose(o.f.id, 'its occurrences are not one run in the view\'s edges'); } break; }
      begin(o.f);
      drain(stack.length, o.i);
    }
    const d = stack.length;
    if (x.type === 'uml.InteractionUse') {
      const cov = x.props.covers, ks = cov.map(id => at.get(id)), lo = ks.reduce((a, b) => Math.min(a, b)), hi = ks.reduce((a, b) => Math.max(a, b));
      if (cov.length !== hi - lo + 1 || written.slice(lo, hi + 1).some((n, j) => n.id !== cov[j])) lose(x.id, `covers ${cov.join(', ')}, which are not lifelines next to each other in order`);
      idOf(x.id, x.id); empty(x, 'label');
      const rawRef = x.props.refersTo, ref = has(rawRef) && typeof rawRef === 'string' && rawRef.trim() === rawRef && !nl(rawRef) && mermaidHintOk(rawRef) ? rawRef : null; // a hint holds it whole
      if (has(rawRef) && !ref) lose(x.id, `refersTo ${mermaidSaid(rawRef)}`);
      const ends2 = lo === hi ? names.get(written[lo].id) : `${names.get(written[lo].id)},${names.get(written[hi].id)}`;
      if (x.id.includes(' refersTo=')) {
        put(d, `%% id: ${x.id}`, ...(ref ? [`%% refers-to: ${ref}`] : []), '%% use:', `Note over ${ends2}: ref${has(labs.get(x)) ? ' ' + enc(labs.get(x)) : ''}`);
      } else {
        put(d, `%% use: ${x.id}${ref ? ' refersTo=' + ref : ''}`, `Note over ${ends2}: ref${has(labs.get(x)) ? ' ' + enc(labs.get(x)) : ''}`);
      }
      continue;
    }
    const s = sortOf.get(x);
    if (s === 'create') put(d, ...heads.get(x.to).map((l, k, a) => (k === a.length - 1 ? 'create ' + l : l)));
    empty(x, 'label');
    msgAt.set(x, { line: out.length, pad: '  '.repeat(Math.min(d, MS_DEEP) + 1), h: idOf(x.id, `${x.from}-${x.to}`), parent: top() });
    out.push(null);
  }
  drain(0);
  for (const f of kids.get(null) || []) if (!done.has(f)) { begin(f); drain(0); }
  for (const f of frags) if (!done.has(f)) { skip(f); opsOf.get(f).forEach(skip); } // inside a fragment that is not one run

  // the replies' calls and valid deletes as the reader will find them, from where the messages are written
  const msgs = [...msgAt.keys()], placed = frags.filter(f => done.has(f)).map(f => ({ ...f, members: opsOf.get(f), parent: parentOf.get(f) }));
  if (msgs.some(x => sortOf.get(x) === 'delete')) {
    const byMsgId = new Map(msgs.map(x => [x.id, x]));
    const draft = { id: view.id || MS_VIEW, diagram: 'uml.sequence', nodeIds: written.map(n => n.id), fragments: placed,
      edges: msgs.map(x => ({ id: x.id, type: 'uml.Message', from: x.from, to: x.to, ...(msgAt.get(x).parent ? { parent: msgAt.get(x).parent } : {}), props: { sort: sortOf.get(x) } })) };
    for (const pr of interactionProblems({ schemaVersion: 2, nodes: written, edges: [], views: [draft] }, draft)) {
      if (pr.rule !== 'delete-once') continue;
      const x = byMsgId.get(pr.ids[0]);
      if (!x || sortOf.get(x) !== 'delete') continue;
      const e = byMsgId.get(pr.ids[2]);
      sortOf.set(x, 'async');
      lose(x.id, x.from === x.to ? 'sort delete: a lifeline does not delete itself, written as an async'
        : `sort delete: ${e && e.from === x.to ? `${flat(x.to)} sends a later message` : `a later message reaches ${flat(x.to)}`}, written as an async`);
    }
  }
  const [found, forced] = msMatch(msgs.map(x => ({ x, id: x.id, from: x.from, to: x.to, sort: sortOf.get(x), parent: msgAt.get(x).parent,
    want: sortOf.get(x) === 'reply' && has(x.props?.replyTo) ? x.props.replyTo : undefined })), placed);
  const callOf = new Map([...found].map(([r, c]) => [r.x, c.x])), lastReply = new Map(), lost = [];
  for (const [r, c] of callOf) lastReply.set(c, r);
  const arrows = { call: '->>', async: '-)', reply: '-->>', create: '->>', delete: '-x' };
  for (const x of msgs) {
    const s = sortOf.get(x), { line, pad, h } = msgAt.get(x), plus = s === 'call' && lastReply.has(x) ? '+' : '', minus = s === 'reply' && lastReply.get(callOf.get(x)) === x ? '-' : '';
    if (s === 'reply' && (callOf.get(x)?.id ?? undefined) !== (x.props?.replyTo ?? undefined)) {
      lost.push(`${flat(x.id)}: ${flat(has(x.props?.replyTo) ? `replyTo ${mermaidSaid(x.props.replyTo)}, which is not an earlier call the reply goes back along` : 'no replyTo, though the reader finds a call')}`);
    }
    out[line] = [...(s === 'delete' ? [`destroy ${names.get(x.to)}`] : []), ...(h ? [`%% id: ${h}`] : []), ...(forced.has(x) ? [`%% reply-to: ${callOf.get(x).id}`] : []),
      `${names.get(x.from)}${arrows[s]}${plus}${minus}${names.get(x.to)}:${has(labs.get(x)) ? ' ' + enc(labs.get(x)) : ''}`].map(l => pad + l).join('\n');
  }
  notWritten.splice(replySlot, 0, ...lost);
  for (const x of notWritten) out.push(`  %% not written: ${x}`);
  // unindented when indented text would be over the reader's own limit; text still over it (long ids, a state or class
  // declared again) cannot be read again, and says so in its last line
  const text = mermaidNoDirective(out.join('\n') + '\n'), t = text.length > MS_LIMIT ? text.replace(/^[ \t]+/gm, '') : text;
  return t.length > MS_LIMIT ? t + `%% not written: text the reader reads back: this is ${t.length} characters, over its limit of ${MS_LIMIT}\n` : t;
}
/* ---------- Mermaid stateDiagram: a reader and a writer (notes/stage-4.md §13, S12, S22; risks.md R1 to R4, R7) ----------
   Written against Mermaid 12.3.0's state diagram page (docs/syntax/stateDiagram.md, read 13 Nov 2026) and its lexer, as
   the class and sequence readers are against theirs. Internal: the CLI (`umlimator.py import`) imports this file through
   Node; a host gets it once the registry is public. Its helpers are its own (mt...), since the readers share one scope in
   lib/umlimator-all.js.

   readMermaidState(text) -> { model, report }: a version-2 model with one `uml.state-machine` view, in model.md row 10's
   vocabulary, and a report of what was not read as written, each item { line, status, message }, status `skipped` or
   `approximated` (R1). The reader is hand-written and linear, and refuses text over MT_LIMIT characters (R2). Ids come
   from the source's names (R3): states take their names first; then, in the order they come, a scope's initial
   pseudostate is <scope>.start (the top's `start`), its final state <scope>.end, a region <state>.r<k>, a transition
   <from>-<to>, an internal transition <state>.t<k>, a note note-<n> and its line <note>-link, each the next free of
   base, base-2, base-3 ... `%% id: <id>` above a statement gives that element its id instead (`%% link-id:` a note's
   line, `%% start-id:` and `%% end-id:` the scope's [*] first named below, `%% region: <id> [name]` the region it opens),
   and `%% kind: <kind>` above a state makes it a junction, a history, a terminate, an initial pseudostate or a final
   state. It never throws.

   writeMermaidState(model, viewId?) -> text: one state machine view as Mermaid. What Mermaid cannot carry is kept in its
   comments, as the other writers do: an id the reader would not derive, as the hints above; a pseudostate Mermaid has
   no notation for under `%% kind:`, labelled ●, H, H*, ×, as is an initial pseudostate or a final state that is not the
   first of its scope, or whose lines would make [*] name another; `%% warning: Mermaid may not draw this` above a
   transition whose ends lie in different scopes (S22); an element the subset leaves out as `%% not written: <id> (<type>)`,
   and a property Mermaid has no place for as `%% not written: <id>: <what>`.

   How UML maps onto Mermaid's text, both ways:
   - `s1`, `state "Long name" as s1` a state; `state s1 { ... }` a composite state, whose body's `--` divides it into
     regions. Mermaid's names are global: a state's parent is the first body that names it, even when the top named it
     first; a body that names it again, other than one around its own, is reported;
   - `[*] --> s1` the scope's initial pseudostate, `s1 --> [*]` its final state, one of each per scope (a region is a
     scope); `<<fork>>`, `<<join>>`, `<<choice>>` those pseudostates;
   - `s1 --> s2 : text` a transition, its text read as trigger [guard] / effect (§7); `s1 : entry / x` (do, exit) that
     activity; `s1 : evt [g] / act` an internal transition; any other `s1 : text` a comment linked to s1, marked
     ext.mermaid.description, written back as it came; `note right of s1` a comment and its line;
   - `direction LR` right, `TB` down (Mermaid's default); text is decoded from Mermaid's entities (#59; #quot;) and
     <br>, which the writer uses for ; : # " < > \ and line breaks, and for a space at either end. */
const MT_LIMIT = 1 << 20; // characters; a state diagram a person writes is a few kilobytes
const MT_VIEW = 'state-diagram'; // the view's id when the source does not name it
const MT_DEEP = 64; // composites nested deeper are read flat from there (R2)
const MT_WALK = 256; // the most scopes a check walks up; past it, nothing is moved (R2)
const MT_KINDS = { junction: '●', shallowHistory: 'H', deepHistory: 'H*', terminate: '×', initial: '●', final: '◉' }; // %% kind:, and the label Mermaid shows
const MT_FORKS = ['fork', 'join', 'choice'];
const MT_ACTS = ['entry', 'do', 'exit'];
// words a line starts with that Mermaid's lexer (stateDiagram.jison) or this reader take as a statement: no state name the writer gives is one
const MT_KEYWORDS = new Set(['state', 'note', 'direction', 'title', 'classdef', 'class', 'style', 'scale', 'click', 'href', 'default', 'hide', 'acctitle', 'accdescr', 'statediagram']);
const mtId = name => String(name).replace(/->+/g, '-'); // an id never holds "->" (model.md rule 5)
const mtWord = s => { let e = 0; while (e < s.length && /[A-Za-z_]/.test(s[e])) e++; return e && !/\w/.test(s[e] ?? ' ') ? s.slice(0, e).toLowerCase() : ''; };

// the first of base, base-2, base-3 ... not in used, resuming where the last ask for base stopped (R2)
function mtFree(used, next, base) {
  let k = next.get(base) || 1, id = k > 1 ? `${base}-${k}` : base;
  while (used.has(id)) id = `${base}-${++k}`;
  next.set(base, k);
  return id;
}

// text: Mermaid's line breaks and entity codes (#quot; #lt; #59; ...); a named one Mermaid knows and this does not stays
function mtDecode(s, bad) {
  return s.replace(/<br\s?\/?>/gi, '\n').replace(/\\n/g, '\n').replace(/#(quot|lt|gt|amp|\d{1,6});/g, (all, e) =>
    ({ quot: '"', lt: '<', gt: '>', amp: '&' })[e] ?? mermaidChar(Number(e), all, bad));
}

// trigger [guard] / effect is src/uml/transition.js's (notes/stage-4.md §7.1); its parts here, the absent ones left out
const mtParts = p => { const o = {}; for (const k of ['trigger', 'guard', 'effect']) if (p[k] !== undefined) o[k] = p[k]; return o; };
const mtSame = (a, b) => a.trigger === b.trigger && a.guard === b.guard && a.effect === b.effect;
// the text of a transition's parts, or null when it would not read back as them exactly (printTransition trims them)
function mtPrint(p) {
  const text = printTransition(p);
  return text !== null && mtSame(parseTransition(text), p) ? text : null;
}
// what `s1 : text` is (§7.2): an activity, an internal transition (a trigger and a /, maybe with nothing after it), or a description
function mtLine(text) {
  const p = trScan(text);
  if (p.error || p.trigger === undefined || p.slash < 0) return { description: true };
  if (MT_ACTS.includes(p.trigger) && p.guard === undefined) return { activity: p.trigger, value: p.effect ?? '' };
  return { internal: mtParts(p) };
}

function readMermaidState(text) {
  const report = [], say = mermaidSay(report);
  const empty = () => ({ model: { schemaVersion: 2, root: MT_VIEW, nodes: [], edges: [], views: [{ id: MT_VIEW, diagram: 'uml.state-machine', direction: 'down', nodeIds: [] }] }, report });
  if (typeof text !== 'string') { say(1, 'skipped', 'the input is not text: nothing read'); return empty(); }
  if (text.length > MT_LIMIT) { say(1, 'skipped', `the input is ${text.length} characters, over the limit of ${MT_LIMIT}: nothing read`); return empty(); }
  text = mermaidScrub(text, say); // a raw character XML cannot hold as U+FFFD, said (audit 48)
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  let i = 0, title;

  // front matter: its title; Mermaid's configuration is not read
  while (i < lines.length && !lines[i].trim()) i++;
  if (lines[i] && lines[i].trim() === '---') {
    let j = i + 1;
    for (; j < lines.length && lines[j].trim() !== '---'; j++) {
      const l = lines[j];
      if (!l.trim() || l.trim().startsWith('#') || /^\s/.test(l)) continue;
      const c = l.indexOf(':'), key = (c < 0 ? l : l.slice(0, c)).trim(), val = c < 0 ? '' : l.slice(c + 1).trim();
      if (key === 'title') {
        const ft = mermaidFrontTitle(lines, j); // a comment after it is not the title (audit 24); over its lines (audit 25)
        title = ft.title;
        if (ft.rest) say(j + 1, 'skipped', `front matter title: ${ft.rest}, after the quoted title, is not read`);
        j = ft.end;
      } else say(j + 1, 'skipped', `front matter ${key}: Mermaid's configuration is not read`);
    }
    if (j >= lines.length) { say(i + 1, 'skipped', 'the front matter is never closed with ---: nothing read'); return empty(); }
    i = j + 1;
  }

  // a scope is the top or one part of a composite's body: { owner, k, hint, start, end }; a state's body is the scope
  // that first named it (null: the top)
  const top = { owner: null }, states = new Map(), order = [], items = [], stack = [];
  let viewId, direction = 'down', started = false, hint = {}, block = false, note = null, flat = 0;
  const cur = () => (stack.length ? stack[stack.length - 1].cur : top);
  const up = s => s.owner.body || top;
  const depthOf = s => { let d = 0; for (; s !== top && d <= MT_DEEP + 1; d++) s = up(s); return d; };
  const inside = (s, a) => { for (let n = 0; n < MT_WALK; n++) { if (s === a) return true; if (s === top) return false; s = up(s); } return false; }; // a holds s
  const under = (s, rec) => { if (!rec.parts) return false; for (let n = 0; n < MT_WALK; n++) { if (s === top) return false; if (s.owner === rec) return true; s = up(s); } return true; }; // s is in rec's body
  const mention = (name, no) => {
    let rec = states.get(name);
    if (!rec) { rec = { name, no, node: { type: 'uml.State', label: name }, body: null, parts: null, internal: 0, acts: [] }; states.set(name, rec); order.push(rec); }
    const s = cur();
    if (s !== top && rec.body !== s) {
      if (!rec.body) { if (!under(s, rec)) rec.body = s; }
      else if (!inside(rec.body, s) && !under(s, rec)) say(no, 'approximated', `${name} is named in ${rec.body.owner.name}'s body and in ${s.owner.name}'s: it is kept in the first`);
    }
    return rec;
  };
  // the first : that starts a text, past each :::class (-1 for none)
  const textColon = t => { for (let k = 0; k < t.length; k++) if (t[k] === ':') {
    if (!t.startsWith(':::', k)) return k;
    for (k += 2; k + 1 < t.length && !/[\s:]/.test(t[k + 1]); k++);
  } return -1; };
  // a name as written: a style class after ::: is not read; null when it is not one word
  const nameOf = (raw, no, star) => { // star: [*] may stand for itself
    let s = raw.trim();
    const c = s.indexOf(':::');
    if (c >= 0) { say(no, 'skipped', `${s}: a style class is not read`); s = s.slice(0, c).trim(); }
    if (s === '[*]') return star ? s : null;
    return s && !/[\s"{}]/.test(s) ? s : null;
  };
  const open = (rec, no) => {
    const where = rec.body || cur(), dw = depthOf(where);
    if (stack.length >= MT_DEEP || dw >= MT_DEEP || depthOf(cur()) >= MT_DEEP) {
      let target = dw >= MT_DEEP ? where : cur(), dt = depthOf(target);
      while (dt > MT_DEEP && target !== top) { target = up(target); dt--; }
      if (!flat++) say(no, 'approximated', `state ${rec.name} is nested over ${MT_DEEP} deep: what it holds is read flat from there`);
      stack.push({ flat: true, cur: target, no, rec });
      return;
    }
    if (rec.parts) say(no, 'approximated', `state ${rec.name} { is opened again: what it holds is read into its last region`);
    else { rec.parts = [{ owner: rec, k: 1 }]; rec.opened = no; items.push({ kind: 'region', part: rec.parts[0] }); }
    stack.push({ rec, cur: rec.parts.at(-1), no });
  };
  const kindOf = (rec, no) => {
    const k = hint.kind;
    if (k == null) return;
    if (!Object.hasOwn(MT_KINDS, k)) return say(no, 'skipped', `%% kind: ${k}: not a kind of pseudostate`);
    rec.node = k === 'final' ? { type: 'uml.FinalState' } : { type: 'uml.Pseudostate', props: { kind: k } };
    rec.symbol = MT_KINDS[k]; rec.kindNo = no;
  };
  const declare = (rec) => { if (hint.id != null && rec.hint === undefined) rec.hint = hint.id; };
  // [*] in the current scope: its initial pseudostate as a source, its final state as a target
  const star = (from, no) => {
    const s = cur(), key = from ? 'start' : 'end';
    if (!s[key]) { s[key] = { kind: key, scope: s, no, hint: from ? hint.start : hint.end, node: from ? { type: 'uml.Pseudostate', props: { kind: 'initial' } } : { type: 'uml.FinalState' } }; items.push(s[key]); }
    return s[key];
  };

  const over = mermaidOver(lines, say);
  for (; i < lines.length; i++) {
    const no = i + 1;
    let s = lines[i].trim();
    if (note) { // a note's lines, to its end note
      if (/^end note\b/i.test(s)) { items.push(note); note = null; } else note.text.push(s);
      continue;
    }
    if (!s) continue;
    if (block) { if (s.includes('}')) block = false; continue; } // inside accDescr { ... }
    if (s.startsWith('%%')) {
      const c = s.slice(2).trim(), after = w => c.slice(w.length).trim();
      if (c.startsWith('row:') && started && /^[^:\s]+\s*:/.test(after('row:'))) s = after('row:'); // a composite state's text: Mermaid refuses it on the state
      else if (c.startsWith('{')) {
        say(no, 'skipped', 'a %%{init}%% directive: Mermaid\'s configuration is not read');
        if (!s.includes('}%%')) while (i + 1 < lines.length && !lines[++i].includes('}%%')); // over several lines: to its }%%
      } else if (/^(id|link-id|start-id|end-id):\s*$/.test(c)) say(no, 'skipped', `%% ${c} holds no id: not read`); // a blank hint is none (audit 19)
      else if (c.startsWith('id:')) hint.id = after('id:');
      else if (c.startsWith('link-id:')) hint.link = after('link-id:');
      else if (c.startsWith('start-id:')) hint.start = after('start-id:');
      else if (c.startsWith('end-id:')) hint.end = after('end-id:');
      else if (c.startsWith('kind:')) hint.kind = after('kind:');
      else if (c.startsWith('region:')) {
        const r = after('region:'), sp = r.search(/\s/), part = cur();
        if (part === top || stack.at(-1).flat) say(no, 'skipped', '%% region: outside a composite state: not read');
        else part.hint = { id: sp < 0 ? r : r.slice(0, sp), name: sp < 0 ? undefined : mtDecode(r.slice(sp).trim(), code => say(no, 'approximated', mermaidBadChar(code))) };
      }
      if (s.startsWith('%%')) continue;
    }
    if (!started) {
      if (!/^stateDiagram(-v2)?$/i.test(s)) { say(no, 'skipped', 'not a Mermaid stateDiagram: nothing read'); return empty(); }
      started = true; viewId = hint.id; hint = {};
      if (viewId != null && mtId(viewId) !== viewId) { say(no, 'approximated', `%% id: ${viewId}: an id holds no "->", so the view is ${mtId(viewId)}`); viewId = mtId(viewId); }
      continue;
    }
    // state "description" as name: a description left open goes on over the lines to its closing quote, as Mermaid's
    // string token; a state's : text and a note's never do (audit 49)
    if (/^state\s+"/i.test(s) && mermaidOpen(s)) { const raw = lines[i].trimStart(), o = over(i, raw.startsWith('%%') ? s : raw); if (o) ({ s, i } = o); }
    const word = mtWord(s), rest = s.slice(word.length).trim(), arrow = s.indexOf('-->'), colon = textColon(s);
    if (s.startsWith('}')) {
      const o = stack.pop();
      if (!o) say(no, 'skipped', 'a } that closes nothing');
      else if (o.flat) flat--;
      const tail = s.slice(1).trim();
      if (tail) say(no, 'skipped', `"${s}": the text after } is not read`);
    } else if (s === '--') {
      const o = stack.at(-1);
      if (!o || o.flat) say(no, 'skipped', '-- outside a composite state: not read');
      else { const part = { owner: o.rec, k: o.rec.parts.length + 1 }; o.rec.parts.push(part); items.push({ kind: 'region', part }); o.cur = part; }
    } else if (word === 'state') {
      let label, k = 0, name;
      if (rest.startsWith('"')) {
        const q = rest.indexOf('"', 1), as = q < 0 ? null : /^\s*as\s+/i.exec(rest.slice(q + 1));
        if (!as) { say(no, 'skipped', `state ${rest}: a "description" with no as <name>`); hint = {}; continue; }
        label = mtDecode(rest.slice(1, q), code => say(no, 'approximated', mermaidBadChar(code))); k = q + 1 + as[0].length;
      }
      let e = k;
      while (e < rest.length && !/[\s{]/.test(rest[e])) e++;
      name = nameOf(rest.slice(k, e), no);
      const tail = rest.slice(e).trim(), fork = /^(?:<<(fork|join|choice)>>|\[\[(fork|join|choice)\]\])$/i.exec(tail);
      if (!name || (tail && tail !== '{' && !fork)) { say(no, 'skipped', `state ${rest} is not understood`); hint = {}; continue; }
      const rec = mention(name, no);
      declare(rec);
      if (fork) rec.node = { type: 'uml.Pseudostate', props: { kind: (fork[1] || fork[2]).toLowerCase() } };
      else kindOf(rec, no);
      if (label !== undefined && rec.node.type === 'uml.State') rec.node.label = label;
      else if (label !== undefined && label !== rec.symbol) rec.node.label = label;
      if (tail === '{') open(rec, no);
    } else if (word === 'note') {
      const side = /^(left|right) of\s+/i.exec(rest);
      if (!side) { say(no, 'skipped', `note ${rest}: a note not beside a state is not read`); hint = {}; continue; }
      const after = rest.slice(side[0].length), c = after.indexOf(':'), name = nameOf(c < 0 ? after : after.slice(0, c), no);
      if (!name) { say(no, 'skipped', `note ${rest}: names no state`); hint = {}; continue; }
      if (side[1].toLowerCase() === 'left') say(no, 'approximated', `note left of ${name}: the side is not kept`);
      const rec = { kind: 'note', target: mention(name, no), no, hint: hint.id, link: hint.link, text: [] };
      if (c >= 0) { rec.text.push(after.slice(c + 1).trim()); items.push(rec); } else note = rec;
    } else if (word === 'direction') {
      const d = rest.toUpperCase();
      if (stack.length) say(no, 'approximated', `direction ${rest} inside a composite state is not kept: the view has one direction`);
      else if (d === 'TB' || d === 'TD') direction = 'down';
      else if (d === 'LR') direction = 'right';
      else if (d === 'BT' || d === 'RL') { direction = d === 'BT' ? 'down' : 'right'; say(no, 'approximated', `direction ${d} is drawn ${direction === 'down' ? 'top to bottom' : 'left to right'}`); }
      else say(no, 'skipped', `direction ${rest}: not a direction`);
    } else if (word === 'title') title = mtDecode(rest.replace(/^:/, '').trim(), code => say(no, 'approximated', mermaidBadChar(code)));
    else if (['classdef', 'class', 'style'].includes(word)) say(no, 'skipped', `${word === 'classdef' ? 'classDef' : word} ${rest}: styles are not read`);
    else if (word === 'hide' || word === 'scale' || word === 'click') say(no, 'skipped', `${s}: not read`);
    else if (word === 'acctitle' || word === 'accdescr') {
      say(no, 'skipped', `${word === 'acctitle' ? 'accTitle' : 'accDescr'}: accessibility text is not read`);
      if (word === 'accdescr' && s.includes('{') && !s.includes('}')) block = true;
    } else if (arrow >= 0 && !(colon >= 0 && colon < arrow)) { // a transition: its label starts at the first : after the target
      const left = s.slice(0, arrow), after = s.slice(arrow + 3);
      const c = textColon(after);
      let target = c < 0 ? after : after.slice(0, c);
      const pct = target.indexOf('%%');
      if (pct >= 0) target = target.slice(0, pct);
      const a = nameOf(left, no, true), b = nameOf(target, no, true);
      if (!a || !b) { say(no, 'skipped', `"${mermaidClip(s)}" is not understood`); hint = {}; continue; }
      const from = a === '[*]' ? star(true, no) : mention(a, no), to = b === '[*]' ? star(false, no) : mention(b, no);
      items.push({ kind: 'trans', no, from, to, what: `${a} --> ${b}`, text: c < 0 ? '' : mtDecode(after.slice(c + 1).trim(), code => say(no, 'approximated', mermaidBadChar(code))), hint: hint.id });
    } else if (colon > 0) { // s1 : text
      const name = nameOf(s.slice(0, colon), no), codes = [], rawText = s.slice(colon + 1).trim(), t = mtDecode(rawText, code => codes.push(code));
      if (!name) { say(no, 'skipped', `"${mermaidClip(s)}" is not understood`); hint = {}; continue; }
      if (!rawText) { say(no, 'skipped', `${name} : has no text: not read`); hint = {}; continue; } // no empty description (audit 56)
      const rec = mention(name, no), line = mtLine(t);
      if (line.activity || line.internal) for (const code of codes) say(no, 'approximated', mermaidBadChar(code)); // a description's are said when its note is read
      if (line.activity) {
        if (rec.acts.some(a => a.activity === line.activity)) say(no, 'approximated', `${name} : ${line.activity}: a second ${line.activity} replaces the first`);
        rec.acts.push({ ...line, no });
      } else if (line.internal) items.push({ kind: 'internal', rec, no, props: line.internal, hint: hint.id });
      else items.push({ kind: 'note', target: rec, no, hint: hint.id, link: hint.link, text: [rawText], desc: true });
    } else {
      const pct = s.indexOf('%%'), name = nameOf(pct < 0 ? s : s.slice(0, pct), no);
      if (!name) say(no, 'skipped', `"${mermaidClip(s)}" is not understood`);
      else { const rec = mention(name, no); declare(rec); kindOf(rec, no); }
    }
    hint = {};
  }
  if (!started) { say(1, 'skipped', 'not a Mermaid stateDiagram: nothing read'); return empty(); }
  if (note) { say(note.no, 'approximated', 'a note with no end note: read to the end'); items.push(note); }
  for (const o of stack) if (!o.flat) say(o.no, 'approximated', `state ${o.rec.name} { is never closed: read to the end`);
  // reverse-grafting (a composite opened before being placed in a deep state) can push its subtree past MT_DEEP: cap once in linear time
  const dp = new Map([[top, 0]]);
  const sDepth = s0 => {
    if (!s0) return 0;
    if (dp.has(s0)) return dp.get(s0);
    const path = [], on = new Set();
    let s = s0;
    while (!dp.has(s)) { if (on.has(s)) { dp.set(s, Infinity); break; } on.add(s); path.push(s); s = up(s); }
    let d = dp.get(s);
    for (let k = path.length - 1; k >= 0; k--) dp.set(path[k], d = d + 1);
    return dp.get(s0);
  };
  let needCap = false;
  for (const rec of order) if ((rec.body && sDepth(rec.body) > MT_DEEP) || (rec.parts && rec.parts.some(p => sDepth(p) > MT_DEEP))) { needCap = true; break; }
  if (needCap) {
    const capped = new Map([[top, top]]);
    const capScope = s0 => {
      if (!s0 || s0 === top) return top;
      if (sDepth(s0) <= MT_DEEP) return s0;
      if (capped.has(s0)) return capped.get(s0);
      const path = [], on = new Set();
      let s = s0;
      while (s !== top && sDepth(s) > MT_DEEP && !capped.has(s) && !on.has(s)) { on.add(s); path.push(s); s = up(s); }
      const target = on.has(s) ? top : sDepth(s) <= MT_DEEP ? s : capped.get(s);
      for (const x of path) capped.set(x, target);
      return target;
    };
    for (const rec of order) {
      if (rec.parts && rec.parts.some(p => sDepth(p) > MT_DEEP)) {
        if (!flat++) say(rec.no, 'approximated', `state ${rec.name} is nested over ${MT_DEEP} deep: what it holds is read flat from there`);
        rec.parts = null;
        rec.opened = 0;
      }
      if (rec.body && sDepth(rec.body) > MT_DEEP) rec.body = capScope(rec.body);
    }
    const seenStar = { start: new Map(), end: new Map() }, starMap = new Map(), kept = [];
    for (const x of items) {
      if (x.kind === 'region') {
        if (sDepth(x.part) <= MT_DEEP) kept.push(x);
        continue;
      }
      if (x.kind === 'start' || x.kind === 'end') {
        if (sDepth(x.scope) > MT_DEEP) x.scope = capScope(x.scope);
        const bucket = seenStar[x.kind], prev = bucket.get(x.scope);
        if (prev) { starMap.set(x, prev); continue; }
        bucket.set(x.scope, x);
      }
      kept.push(x);
    }
    if (starMap.size) {
      const nodeMap = new Map([...starMap].map(([a, b]) => [a.node, b]));
      for (const x of kept) if (x.kind === 'trans') {
        if (starMap.has(x.from)) x.from = starMap.get(x.from);
        else if (nodeMap.has(x.from.node)) x.from = nodeMap.get(x.from.node);
        if (starMap.has(x.to)) x.to = starMap.get(x.to);
        else if (nodeMap.has(x.to.node)) x.to = nodeMap.get(x.to.node);
      }
    }
    items.length = 0;
    items.push(...kept);
  }
  // only a state holds activities, internal transitions and a body: on a pseudostate or a final state they are reported,
  // and what its body holds is read into the scope around it
  const isState = rec => rec.node.type === 'uml.State', what = rec => (rec.node.type === 'uml.FinalState' ? 'a final state' : `${/^[aeiou]/.test(rec.node.props.kind) ? 'an' : 'a'} ${rec.node.props.kind} pseudostate`);
  const real = s => { for (let n = 0; n < MT_WALK && s !== top && !isState(s.owner); n++) s = up(s); return s === top || isState(s.owner) ? s : top; }; // the scope a body of a non-state stands for
  // a kind its scope cannot hold, from a %% kind: hint (by hand, or the text of a view that hides a composite but shows
  // what it holds): a history at the top, or a second initial (after the scope's [*]) or history of one kind in a scope, is
  // read as a state and said (history-owner, initial-one, history-one; audit 44). Again until none is left, as a state
  // that held a body makes that body a scope of its own
  for (let again = true; again;) { again = false;
    const held = new Map(), hold = (s, k) => { const h = held.get(s) || new Set(); held.set(s, h); return !h.has(k) && !!h.add(k); };
    for (const x of items) if (x.kind === 'start') hold(real(x.scope), 'initial');
    for (const rec of order) { const k = rec.kindNo != null && rec.node.type === 'uml.Pseudostate' ? rec.node.props.kind : null;
      if (k !== 'initial' && k !== 'shallowHistory' && k !== 'deepHistory') continue;
      const s = real(rec.body || top), where = s === top ? 'at the top' : `in ${s.owner.name}`;
      const why = k !== 'initial' && s === top ? 'a history at the top, and only a state or a region holds one' : hold(s, k) ? null : `a second ${k} pseudostate ${where}`;
      if (!why) continue;
      rec.node = { type: 'uml.State', label: rec.node.label ?? rec.symbol }; again = true;
      say(rec.kindNo, 'approximated', `%% kind: ${k}: ${rec.name} would be ${why}: it is read as a state`); } }
  for (const rec of order) {
    if (isState(rec)) { for (const a of rec.acts) rec.node.props = { ...rec.node.props, [a.activity]: a.value }; continue; }
    for (const a of rec.acts) say(a.no, 'approximated', `${rec.name} : ${a.activity}: ${rec.name} is ${what(rec)}, which has no activity: not read`);
    if (rec.opened) say(rec.opened, 'approximated', `state ${rec.name} {: ${rec.name} is ${what(rec)}, which holds nothing: what its body holds is read into the scope around it`);
  }

  // ids: states by their names first; then, in the order they come, regions, [*], transitions, internal transitions, notes
  const used = new Set(), next = new Map();
  const take = (h, base, no, what) => {
    if (h != null && h !== '') {
      const t = mtId(h);
      if (t !== h) say(no, 'approximated', `%% id: ${h}: an id holds no "->", so it is ${t}`);
      if (!used.has(t)) { used.add(t); return t; }
      const id = mtFree(used, next, base); used.add(id);
      say(no, 'approximated', `%% id: ${t} is taken, so ${what} is ${id}`);
      return id;
    }
    const id = mtFree(used, next, base); used.add(id);
    return id;
  };
  for (const rec of order) {
    rec.node.id = take(rec.hint, mtId(rec.name), rec.no, `state ${rec.name}`);
    if (rec.hint == null && rec.node.id !== rec.name) say(rec.no, 'approximated', `state ${rec.name}: ${mtId(rec.name) !== rec.name ? 'an id holds no "->"' : 'its name is another\'s id'}, so it is ${rec.node.id}`);
  }
  const regioned = rec => isState(rec) && rec.parts && (rec.parts.length > 1 || !!rec.parts[0].hint);
  const scopeId = s => (s = real(s), s === top ? '' : regioned(s.owner) ? s.id : s.owner.node.id);
  const nodes = order.map(r => r.node), edges = [];
  let notes = 0;
  for (const x of items) {
    if (x.kind === 'region') {
      if (!regioned(x.part.owner)) continue;
      const p = x.part, o = p.owner.node;
      p.id = take(p.hint?.id, `${o.id}.r${p.k}`, p.owner.no, `a region of ${o.id}`);
      (o.members ||= []).push({ id: p.id, type: 'uml.Region', ...(p.hint?.name ? { label: p.hint.name } : {}) });
    } else if (x.kind === 'start' || x.kind === 'end') {
      const sid = scopeId(x.scope);
      x.node.id = take(x.hint, sid ? `${sid}.${x.kind}` : x.kind, x.no, `the ${x.kind === 'start' ? 'initial' : 'final'} state of ${sid || 'the top'}`);
      if (sid) x.node.parent = sid;
      nodes.push(x.node);
    } else if (x.kind === 'trans') {
      const e = { id: take(x.hint, mtId(`${x.from.node.id}-${x.to.node.id}`), x.no, x.what), type: 'uml.Transition', from: x.from.node.id, to: x.to.node.id };
      if (x.text) {
        const p = parseTransition(x.text, 'its text is not trigger [guard] / effect');
        if (p.error) { e.props = { trigger: x.text }; e.ext = { mermaid: { label: x.text } }; say(x.no, 'approximated', `${x.what}: ${p.error}: it is kept as its trigger`); }
        else if (Object.keys(mtParts(p)).length) e.props = mtParts(p);
      }
      edges.push(e);
    } else if (x.kind === 'internal') {
      const o = x.rec.node;
      if (!isState(x.rec)) { say(x.no, 'approximated', `${x.rec.name} : ${mtPrint(x.props) ?? 'an internal transition'}: ${x.rec.name} is ${what(x.rec)}, which has no internal transition: not read`); continue; }
      (o.members ||= []).push({ id: take(x.hint, `${o.id}.t${++x.rec.internal}`, x.rec.no, `an internal transition of ${o.id}`), type: 'uml.InternalTransition', props: x.props });
    } else {
      const label = mtDecode(x.text.join('\n'), code => say(x.no, 'approximated', mermaidBadChar(code))), c = { id: take(x.hint, `note-${++notes}`, x.no, 'a note'), type: 'uml.Comment', ...(label ? { label } : {}), ...(x.desc ? { ext: { mermaid: { description: true } } } : {}) };
      nodes.push(c);
      edges.push({ id: take(x.link, `${c.id}-link`, x.no, "a note's line"), type: 'uml.CommentLink', from: c.id, to: x.target.node.id });
    }
  }
  for (const rec of order) if (rec.body && scopeId(rec.body)) rec.node.parent = scopeId(rec.body);
  for (const n of nodes) if (n.members) n.members.sort((a, b) => (a.type === b.type ? 0 : a.type === 'uml.Region' ? -1 : 1)); // regions, then internal transitions

  const view = { id: viewId || MT_VIEW, diagram: 'uml.state-machine', ...(title ? { title } : {}), ...(direction === 'down' ? { direction } : {}), nodeIds: nodes.map(n => n.id) };
  mermaidSort(report); // by line, stable: one line's items keep their order
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: view.id, nodes, edges, views: [view] }, report };
}

function writeMermaidState(model, viewId) { // it never throws: what a host built that breaks it is said in one comment
  try { return mermaidNoDirective(mtWrite(model, viewId)); } catch (e) {
    let why = '(unreadable)';
    try { why = mermaidTxt(e && e.message || e).split('\n')[0]; } catch { try { why = mermaidTxt(e).split('\n')[0]; } catch {} }
    return mermaidNoDirective(`%% not written: the model (${why})\n`);
  }
}

function mtWrite(model, viewId) {
  // the model as validate() reads it: a value String() throws on (JSON's {"toString":1}) left out (audit 23)
  model = unreadable(model).model;
  const m = model && typeof model === 'object' ? model : {}, arr = x => (Array.isArray(x) ? x : []), isObj = x => !!x && typeof x === 'object';
  // text of any value: an object whose toString is no function (JSON's {"toString":1}) gives its tag, not a throw (audit 23)
  const txt = mermaidTxt;
  const flat = s => txt(s).replace(/\r\n|\r|\n/g, '\\n').replace(/[\u2028\u2029\u0085\v\f]/g, ' '), has = x => x != null && x !== '', str = x => typeof x === 'string';
  const views = arr(m.views).filter(isObj);
  const view = viewId != null ? views.find(v => v.id === viewId) : views.find(v => v.diagram === 'uml.state-machine');
  if (viewId != null && !view) return `%% not written: view ${flat(viewId)}, which the model does not have\n`;
  if (!view) return '%% not written: the model, which has no uml.state-machine view\n';
  if (view.diagram !== 'uml.state-machine') return `%% not written: view ${flat(view.id)}, a ${flat(mermaidSaid(view.diagram))} view, not a uml.state-machine one\n`;
  // text: Mermaid's own characters as entities, a line break as <br>, a space at either end as an entity, which the
  // reader's trim keeps, and the space after "direction", which Mermaid's lexer takes anywhere in a line
  const ent = c => `#${c.codePointAt(0)};`;
  const enc = s => txt(s).replace(/[#%;:"<>\\\r]/g, ent).replace(/\n/g, '<br>').replace(/^\s|\s$/g, ent).replace(/(direction)(\s)/gi, (_, w, c) => w + ent(c));
  const okId = id => str(id) && id !== '' && id.trim() === id && !/[\r\n\u0085\v\f]/.test(id) && !id.includes('->') && mermaidHintOk(id); // a hint keeps it
  const out = [], notWritten = [], skip = x => notWritten.push(`${flat(x.id)} (${flat(x.type)})`), lose = (id, what) => notWritten.push(`${flat(id)}: ${flat(what)}`);
  // a label written as text: a number or true is (audit 30); another (an object, a list) is not written and is said, as
  // validate() quotes it, never as [object Object] (audit 89)
  const said = (x, then = '') => (has(x.label) && !str(mermaidText(x.label)) ? (lose(x.id, `label ${jsonText(x.label)}, which is not text${then}`), undefined) : x.label);
  // the title as text (a number or true too, audit 23), as it is only when YAML reads it as text: a letter first, and
  // not one of YAML's null or boolean words; a title that is no text is not written
  const word = x => ['string', 'number', 'boolean'].includes(typeof x) ? String(x) : '', title = word(view.title) || word(m.title);
  const yamlText = t => /^\p{L}[\p{L}\p{N} _.,()-]*$/u.test(t) && !t.endsWith(' ') && !/^(null|true|false|yes|no|on|off|y|n)$/i.test(t) ? t : mermaidYamlJson(t);
  if (title) out.push('---', `title: ${yamlText(title)}`, '---');
  if (view.id !== MT_VIEW) { if (!okId(view.id)) lose(view.id, "the view's id, which a hint cannot carry"); else out.push(`%% id: ${view.id}`); }
  out.push('stateDiagram-v2', view.direction === 'down' ? '  direction TB' : '  direction LR');

  // what is written: the view's states, pseudostates, final states and comments
  const byId = new Map();
  for (const n of arr(m.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n); // a card the view alone holds (view.nodes), written as a model one (audit 22)
  const nodes = [], comments = [], shown = new Set();
  for (const id of arr(view.nodeIds)) {
    const n = byId.get(id);
    if (!n || shown.has(id)) continue;
    const kind = n.props?.kind, ok = okId(n.id) && (n.type === 'uml.State' || n.type === 'uml.FinalState' || n.type === 'uml.Comment'
      || (n.type === 'uml.Pseudostate' && (MT_FORKS.includes(kind) || (kind !== 'final' && Object.hasOwn(MT_KINDS, kind)))));
    if (!ok) { skip(n); continue; }
    shown.add(id); (n.type === 'uml.Comment' ? comments : nodes).push(n);
  }
  const isNode = new Set(nodes.map(n => n.id)), stateOf = new Map(nodes.filter(n => n.type === 'uml.State').map(n => [n.id, n]));
  const regionsOf = new Map(), regionAt = new Map(); // a state's regions; a region's id -> its state
  for (const st of stateOf.values()) {
    let rs = arr(st.members).filter(x => isObj(x) && x.type === 'uml.Region');
    rs = rs.filter(r => { const bad = !str(r.id) || r.id === '' || regionAt.has(r.id) || isNode.has(r.id); if (bad) lose(st.id, `region ${mermaidSaid(r.id)}, whose id the reader cannot carry`); else regionAt.set(r.id, st); return !bad; });
    // a %% region: hint (one region, an id not the reader's own <state>.r<k>, a label) is split at its first space, so only
    // a region that needs one must have an id with no space; one the reader derives is written as a plain -- (audit 31).
    // Each refusal moves the regions after it, so again until none is refused
    for (let again = true; again;) { again = false;
      rs = rs.filter((r, k) => { const hint = rs.length === 1 || r.id !== `${st.id}.r${k + 1}` || has(r.label); if (!hint || (okId(r.id) && !/\s/.test(r.id))) return true;
        lose(st.id, `region ${mermaidSaid(r.id)}, whose id the reader cannot carry`); regionAt.delete(r.id); again = true; return false; }); }
    regionsOf.set(st.id, rs);
  }
  // each node's scope: '' the top, a state's id (no regions), or a region's id; a parent the view does not show is the top
  const keyOf = new Map();
  for (const n of nodes) {
    let k = n.parent ?? '';
    if (regionAt.has(k)) { /* a region */ } else if (stateOf.has(k) && k !== n.id) { const rs = regionsOf.get(k); if (rs.length) { lose(n.id, `its parent ${k} has regions: written in the first`); k = rs[0].id; } }
    else { if (k !== '') lose(n.id, `parent ${mermaidSaid(k)}, not a state in the view: written at the top`); k = ''; }
    keyOf.set(n.id, k);
  }
  const ownerOf = k => (regionAt.has(k) ? regionAt.get(k) : stateOf.get(k)); // the state a scope is in
  const outer = k => keyOf.get(ownerOf(k).id); // the scope around the state that holds k
  const depth = new Map([['', 0]]); // a scope's depth in composites, each worked out once; Infinity in a cycle of parents
  const depthOf = k0 => {
    const path = [], on = new Set();
    for (let k = k0; !depth.has(k); k = outer(k)) { if (on.has(k)) { depth.set(k, Infinity); break; } on.add(k); path.push(k); }
    for (let j = path.length - 1; j >= 0; j--) if (!depth.has(path[j])) depth.set(path[j], depth.get(outer(path[j])) + 1);
    return depth.get(k0);
  };
  // collect all deep/cyclic nodes before mutating keyOf so unvisited descendants do not recompute against reset parents
  for (const n of nodes.filter(n => depthOf(keyOf.get(n.id)) > MT_DEEP)) { // a cycle of parents, or a nest too deep for the reader, is written at the top
    lose(n.id, `parent ${flat(n.parent)}: it is nested over ${MT_DEEP} deep or in itself, so it is written at the top`); keyOf.set(n.id, '');
  }
  const chain = k => { const c = [k]; while (k !== '' && c.length <= MT_DEEP + 1) c.push(k = outer(k)); return c; };
  const kids = new Map();
  for (const n of nodes) { const k = keyOf.get(n.id); if (!kids.has(k)) kids.set(k, []); kids.get(k).push(n); }

  // the transitions; each initial pseudostate and final state that can be its scope's [*]
  const edgeById = new Map(), trans = [], links = new Map(), inView = new Set(arr(view.nodeIds).filter(id => str(id) && id !== ''));
  for (const x of arr(m.edges)) if (isObj(x) && str(x.id) && x.id !== '' && !edgeById.has(x.id)) edgeById.set(x.id, x);
  // the lines the view draws (stLines): those it lists, a model one by id and one of its own as itself, each id once; with
  // no list, the model's (audit 22: a list was not read, so a line it hid was written and one of its own was lost)
  const hasList = Array.isArray(view.edges), seenObjs = new Set(), seenIds = new Set();
  const rawEdges = hasList ? view.edges.map(e => (typeof e === 'string' ? edgeById.get(e) : e)) : arr(m.edges);
  for (const x of rawEdges) {
    if (!isObj(x)) continue;
    if (hasList) {
      if (seenObjs.has(x)) continue;
      seenObjs.add(x);
    }
    if (str(x.id) && x.id !== '') {
      if (seenIds.has(x.id)) {
        if (hasList || inView.has(x.from) || inView.has(x.to)) skip(x);
        continue;
      }
      seenIds.add(x.id);
    }
    if (x.type === 'uml.CommentLink' && shown.has(x.from) && shown.has(x.to)) { if (!links.has(x.from)) links.set(x.from, []); links.get(x.from).push(x); continue; }
    if (!hasList && !(inView.has(x.from) || inView.has(x.to))) continue; // a line between two skipped nodes is still the view's, and reported
    if (x.type === 'uml.Transition' && isNode.has(x.from) && isNode.has(x.to) && okId(x.id)) trans.push(x); else skip(x);
  }
  const ins = new Map(), outs = new Map(), push = (map, k, x) => { if (!map.has(k)) map.set(k, []); map.get(k).push(x); };
  for (const t of trans) { push(outs, t.from, t); push(ins, t.to, t); }
  const stars = new Map(), scopeStar = new Set(); // node -> 'start' | 'end'; the scopes whose [*] is taken
  // of two that can be one scope's [*], the one with the id the reader gives [*] (start, end, <scope>.start, ...), else the
  // lowest id, so a write -> read -> write cycle picks the same one (audit 75: node order chose it, and the reader puts
  // the one written as a state first, so the choice flipped on every cycle)
  const own = (n, pass) => { const k = keyOf.get(n.id); return n.id === (k ? `${k}.${pass}` : pass) ? 0 : 1; };
  const rank = pass => [...nodes].sort((a, b) => own(a, pass) - own(b, pass) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const pass of ['start', 'end']) for (const n of rank(pass)) {
    const k = keyOf.get(n.id), initial = pass === 'start';
    if (!(initial ? n.type === 'uml.Pseudostate' && n.props.kind === 'initial' : n.type === 'uml.FinalState') || has(n.label) || n.members || Object.keys(n.props || {}).some(p => p !== 'kind')) continue;
    const mine = initial ? outs.get(n.id) : ins.get(n.id), others = initial ? ins.get(n.id) : outs.get(n.id), key = `${k}\0${pass}`;
    const near = t => { const o = initial ? t.to : t.from; return chain(keyOf.get(o)).includes(k) && (initial || stars.get(o) !== 'start' || keyOf.get(o) === k); };
    if (!mine || others || scopeStar.has(key) || !mine.every(near)) continue;
    stars.set(n.id, pass); scopeStar.add(key);
  }
  // a pseudostate the reader would read as a second initial, or history of its kind, in its scope, or a history at the
  // top (where a view that hides a composite but shows what it holds puts them): written as a state, and said (audit 44)
  const plain = new Map(), held = new Set([...scopeStar].filter(x => x.endsWith('\0start')).map(x => x.slice(0, -5) + 'initial'));
  for (const n of nodes) { const k = n.type === 'uml.Pseudostate' && !stars.has(n.id) ? n.props.kind : null, key = `${keyOf.get(n.id)}\0${k}`;
    if (k !== 'initial' && k !== 'shallowHistory' && k !== 'deepHistory') continue;
    if (k !== 'initial' && keyOf.get(n.id) === '') plain.set(n.id, 'a history at the top, and only a state or a region holds one');
    else if (held.has(key)) plain.set(n.id, `a second ${k} pseudostate ${keyOf.get(n.id) === '' ? 'at the top' : `in ${keyOf.get(n.id)}`}`);
    else held.add(key); }
  // each transition where the reader finds its ends: [*] in its own scope; any other in the scope around both ends (and
  // around a state whose regions it crosses), so it names no state in a body that is not around it
  const transAt = new Map();
  for (const t of trans) {
    let k;
    if (stars.get(t.from) === 'start') k = keyOf.get(t.from);
    else if (stars.get(t.to) === 'end') k = keyOf.get(t.to);
    else { const a = new Set(chain(keyOf.get(t.from))); k = chain(keyOf.get(t.to)).find(x => a.has(x)) ?? ''; }
    push(transAt, k, t);
  }

  // names: an id Mermaid reads as one word, else one made of it (and its id as a hint)
  const safe = id => /^[\p{L}\p{N}_.]+$/u.test(id) && !MT_KEYWORDS.has(mtWord(id));
  const names = new Map(), taken = new Set(nodes.map(n => n.id).filter(safe));
  for (const n of nodes) {
    if (stars.has(n.id)) continue;
    if (safe(n.id)) { names.set(n.id, n.id); continue; }
    let base = n.id.replace(/[^\p{L}\p{N}_.]+/gu, '_').replace(/^[_.]+|[_.]+$/g, ''), name, k = 1;
    if (!safe(base)) base = 'S_' + base;
    for (name = base; taken.has(name); name = `${base}_${++k}`);
    taken.add(name); names.set(n.id, name);
  }

  // the ids as the reader derives them, in the order it meets them: the hint, when one is needed
  const used = new Set(nodes.filter(n => !stars.has(n.id)).map(n => n.id)), next = new Map();
  const idOf = (id, base) => { const d = mtFree(used, next, base); used.add(id); return d === id ? null : id; };
  const put = (depth, ...xs) => out.push(...xs.map(x => '  '.repeat(depth + 1) + x));
  const internals = new Map(), seenStar = new Set();
  let notes = 0;
  const inners = new Set(); // composites, whose text Mermaid 12.3.0 refuses beside a label ("Group nodes can only have label"): written as %% row:
  const textLine = (n, text) => `${inners.has(n.id) ? '%% row: ' : ''}${names.get(n.id)} : ${enc(text)}`;
  const notesOn = new Map(); // a written node -> the comments on it: each with one line, from it
  for (const c of comments) {
    const ls = links.get(c.id) || [], to = ls[0]?.to;
    if (ls.length !== 1 || !okId(ls[0].id) || !isNode.has(to) || stars.has(to)) { skip(c); ls.forEach(skip); continue; }
    push(notesOn, to, c);
  }
  // ext: what the reader keeps under ext.mermaid (one key) is written back; anything else under ext is named
  const lostExt = (x, keep) => { const e = x.ext; if (e === undefined) return; const me = isObj(e) && isObj(e.mermaid) ? e.mermaid : {};
    if (!isObj(e) || Object.keys(e).some(k => k !== 'mermaid') || Object.keys(me).some(k => k !== keep)) lose(x.id, keep ? `ext, but for ext.mermaid.${keep}` : 'ext'); };
  const writeComments = (n, d) => {
    for (const c of notesOn.get(n.id) || []) {
      const link = links.get(c.id)[0], ch = idOf(c.id, `note-${++notes}`), lh = idOf(link.id, `${c.id}-link`), desc = c.ext?.mermaid?.description === true;
      const heads = [...(ch ? [`%% id: ${ch}`] : []), ...(lh ? [`%% link-id: ${lh}`] : [])], cl = said(c);
      if (desc && has(cl) && mtLine(txt(cl)).description) put(d, ...heads, textLine(n, cl));
      else {
        // a note with no text reads back as the comment it is: said only of a description, which is written as a note (audit 56)
        if (desc) lose(c.id, has(cl) ? 'its text reads as an activity or a transition, so it is written as a note' : 'a description with no text, so it is written as a note');
        put(d, ...heads, `note right of ${names.get(n.id)} : ${has(cl) ? enc(cl) : ''}`);
      }
      Object.keys(c).filter(p => !['id', 'type', 'label', 'ext'].includes(p)).forEach(p => lose(c.id, p));
      lostExt(c, 'description');
      // its line carries only its ends: anything else on it named too (audit 78: a label, props or ext went without a word)
      Object.keys(link).filter(p => !['id', 'type', 'from', 'to', 'ext'].includes(p)).forEach(p => lose(link.id, p));
      lostExt(link);
    }
  };
  // a key Mermaid has no place for on a state, a pseudostate, a region or an internal transition (opensView, what, change,
  // sublabel, stereotype ...): named, as the transitions' and comments' are, never dropped without a word (audit 56)
  const MT_MORE = q => Object.keys(q).filter(x => !['trigger', 'guard', 'effect'].includes(x)); // what a transition's text holds no place for
  const lostKeys = (x, keys) => Object.keys(x).filter(k => !keys.includes(k)).forEach(k => lose(x.id, k));
  const NODE_KEYS = ['id', 'type', 'label', 'parent', 'props', 'members', 'ext'];
  const writeNode = (n, d) => {
    lostKeys(n, NODE_KEYS);
    const name = names.get(n.id), heads = n.id !== name ? [`%% id: ${n.id}`] : [], kind = n.props?.kind;
    if (n.type === 'uml.Pseudostate' && MT_FORKS.includes(kind)) {
      if (has(n.label)) lose(n.id, `label ${mermaidSaid(n.label)}`); // as validate() quotes it (audit 32)
      put(d, ...heads, `state ${name} <<${kind}>>`);
    } else if (plain.has(n.id)) {
      lose(n.id, `it would be ${plain.get(n.id)}: written as a state`);
      const l = said(n);
      put(d, ...heads, `state "${enc(has(l) ? l : MT_KINDS[kind])}" as ${name}`);
    } else if (n.type !== 'uml.State') {
      const k = n.type === 'uml.FinalState' ? 'final' : kind, l = said(n, ', read as none');
      if (has(l) && l === MT_KINDS[k]) lose(n.id, `label ${flat(l)}, read as none`);
      put(d, ...heads, `%% kind: ${k}`, `state "${enc(has(l) ? l : MT_KINDS[k])}" as ${name}`);
    } else {
      const rs = regionsOf.get(n.id), inner = rs.length > 0 || kids.has(n.id);
      if (inner) inners.add(n.id);
      if (!has(n.label)) lose(n.id, 'no label, read as its name');
      const l = said(n, ', read as its name'), head = has(l) && l !== name ? `state "${enc(l)}" as ${name}` : inner ? `state ${name}` : name;
      if (!inner) put(d, ...heads, head);
      else {
        put(d, ...heads, head + ' {');
        if (!rs.length) writeScope(n.id, d + 1);
        rs.forEach((r, k) => {
          if (k) put(d + 1, '--');
          const h = idOf(r.id, `${n.id}.r${k + 1}`);
          if (r.label === '') lose(r.id, 'an empty label');
          lostKeys(r, ['id', 'type', 'label']);
          const rl = said(r);
          if (rs.length === 1 || h || has(r.label)) put(d + 1, `%% region: ${r.id}${has(rl) ? ' ' + enc(rl) : ''}`);
          writeScope(r.id, d + 1);
        });
        put(d, '}');
      }
      const p = isObj(n.props) ? n.props : {};
      for (const a of MT_ACTS) if (p[a] !== undefined) {
        const v = p[a], line = str(v) && mtLine(`${a} / ${v}`);
        if (line && line.activity === a && line.value === v) put(d, textLine(n, `${a} / ${v}`)); else lose(n.id, `${a} ${mermaidSaid(v)}`);
      }
      Object.keys(p).filter(a => !MT_ACTS.includes(a)).forEach(a => lose(n.id, `property ${a}`));
      for (const x of arr(n.members)) {
        if (!isObj(x) || x.type === 'uml.Region') continue;
        const q = isObj(x.props) ? x.props : {}, parts = { trigger: q.trigger, guard: q.guard, effect: q.effect };
        const printed = x.type === 'uml.InternalTransition' && okId(x.id) && [q.trigger, q.guard, q.effect].every(v => v === undefined || str(v)) && mtPrint(parts);
        const text = printed && (q.effect === undefined ? printed + ' /' : printed), line = text && mtLine(text);
        if (!line?.internal || !mtSame(line.internal, parts)) { skip(x); continue; }
        const k = (internals.get(n.id) || 0) + 1, h = idOf(x.id, `${n.id}.t${k}`);
        internals.set(n.id, k); lostKeys(x, ['id', 'type', 'props']); MT_MORE(q).forEach(a => lose(x.id, `property ${a}`)); // as a transition's (audit 79)
        put(d, ...(h ? [`%% id: ${h}`] : []), textLine(n, text));
      }
    }
    if (n.type !== 'uml.State' && (n.members || Object.keys(n.props || {}).some(p => p !== 'kind'))) lose(n.id, 'its properties and members');
    lostExt(n);
    writeComments(n, d);
  };
  const writeTrans = (t, d) => {
    const lines = [], end = x => {
      const s = stars.get(x);
      if (!s) return names.get(x);
      // a node written as [*] keeps no key or ext beyond its kind: named, as writeNode names a state's (audit 78)
      if (!seenStar.has(x)) { seenStar.add(x); lostKeys(byId.get(x), NODE_KEYS); lostExt(byId.get(x)); const k = keyOf.get(x), h = idOf(x, k ? `${k}.${s}` : s); if (h) lines.push(`%% ${s}-id: ${h}`); }
      return '[*]';
    };
    const a = end(t.from), b = end(t.to), h = idOf(t.id, mtId(`${t.from}-${t.to}`)), p = isObj(t.props) ? t.props : {};
    let label = '';
    const raw = t.ext?.mermaid?.label;
    if (str(raw) && raw === p.trigger && p.guard === undefined && p.effect === undefined && parseTransition(raw).error) label = raw;
    else if (Object.keys(p).length) {
      const parts = { trigger: p.trigger, guard: p.guard, effect: p.effect }, printed = [p.trigger, p.guard, p.effect].every(v => v === undefined || str(v)) && mtPrint(parts);
      if (printed) label = printed; else lose(t.id, `its label, which does not read back as trigger [guard] / effect`);
    }
    // a label kept as written (no trigger [guard] / effect read from it) writes the trigger only: the rest named too (audit 79)
    MT_MORE(p).forEach(x => lose(t.id, `property ${x}`));
    Object.keys(t).filter(x => !['id', 'type', 'from', 'to', 'parent', 'props', 'ext'].includes(x)).forEach(x => lose(t.id, x)); lostExt(t, 'label');
    if (keyOf.get(t.from) !== keyOf.get(t.to)) lines.unshift('%% warning: Mermaid may not draw this');
    put(d, ...lines, ...(h ? [`%% id: ${h}`] : []), `${a} --> ${b}${label ? ' : ' + enc(label) : ''}`);
  };
  function writeScope(k, d) {
    for (const n of kids.get(k) || []) if (!stars.has(n.id)) writeNode(n, d);
    for (const t of transAt.get(k) || []) writeTrans(t, d);
  }
  writeScope('', 0);
  for (const x of notWritten) out.push(`  %% not written: ${x}`);
  // unindented when indented text would be over the reader's own limit; text still over it (long ids, a state or class
  // declared again) cannot be read again, and says so in its last line
  const text = mermaidNoDirective(out.join('\n') + '\n'), t = text.length > MT_LIMIT ? text.replace(/^[ \t]+/gm, '') : text;
  return t.length > MT_LIMIT ? t + `%% not written: text the reader reads back: this is ${t.length} characters, over its limit of ${MT_LIMIT}\n` : t;
}
/* ---------- Mermaid erDiagram: a reader and a writer (notes/milestone-2.md §8.1, M2.8; risks.md R1 to R4, R7) ----------
   Written against Mermaid 12.3.0's entity relationship page (docs/syntax/entityRelationshipDiagram.md, read 14 Nov 2026)
   and its lexer (packages/mermaid/src/diagrams/er/parser/erDiagram.jison), as the other readers are against theirs.
   Internal: the CLI (`umlimator.py import`) imports this file through Node (M2.12); a host gets it once the registry is
   public. Its helpers are its own (me...), since the readers share one scope in lib/umlimator-all.js.

   readMermaidEr(text) -> { model, report }: a version-2 model with one `er` view, in model.md row 20's vocabulary, and a
   report of what was not read as written, each item { line, status, message }, status `skipped` or `approximated` (R1).
   The reader is hand-written and linear, and refuses text over ME_LIMIT characters (R2). Ids come from the source's
   names (R3): an entity's name is its id, a column is <entity>.<name>, a relationship <from>-<to>, each the next free of
   base, base-2, base-3 ... (an id holds no "->": a name with one has it as "-"). `%% id: <id>` above a statement or a
   column gives that element its id instead, and above `erDiagram` the view's; `%% references: <column id>` above a
   column sets its `references`, which Mermaid's text has no place for. Every lookup table is keyed by Map or has no
   prototype, so `__proto__` and `constructor` are ordinary names. It never throws.

   writeMermaidEr(model, viewId?) -> text: one er view as Mermaid. What Mermaid cannot carry is kept in its comments, as
   the other writers do: an id the reader would not derive, as `%% id:` (an entity whose id Mermaid cannot write as a
   name is written as `entity`, `entity-2` ... under its `%% id:`), a column's `references` as `%% references:`; an element
   the subset leaves out as `%% not written: <id> (<type>)`, and a property Mermaid has no place for as
   `%% not written: <id>: <what>` (a multiplicity other than the four, written as the nearest; the notation idef1x, as
   Mermaid draws crow's foot). A column is written only when the reader reads its row back as it is; one of no type (the
   panel's row `id PK`) as of type `untyped`, named, since Mermaid's row needs a type; one left out says why (audit 32).

   How ER maps onto Mermaid's text, both ways:
   - `NAME`, `"a name"`, `NAME[Alias]`, `NAME["An alias"]` an entity, its label the alias, else its name; `NAME { ... }`
     its columns, each `type name [PK, FK, UK] ["comment"]`: a type ending `?` is nullable (v11.16.0+), a name starting
     `*` a primary key, either in backticks taken as written; the comment kept under ext.mermaid.comment (reported once);
   - `A ||--o{ B : label` a relationship from A to B, each end's marker its multiplicity there, on either side: `||` 1,
     `|o` `o|` 0..1, `}|` `|{` 1..*, `}o` `o{` 0..*, and the word forms (`only one`, `one or more`, `many(0)`, `1+`, ...);
     `--` and `to` identifying, `..` `.-` `-.` and `optionally to` not; Mermaid's `u` (a parent marker its page does not
     show) approximated as 1. Mermaid says nothing of which column a foreign key references: `references` is left out,
     reported once (the ER type's fk-flag warns of each);
   - `direction TB` (Mermaid's default) is down, `LR` right (left unset: core's default, so a view's `right` reads back
     unset, drawn the same); BT and RL approximated; subgraphs are not read, the entities in them are, and a
     relationship with a subgraph is skipped; styles, classes and accessibility text are skipped. */
const ME_LIMIT = 1 << 20; // characters; an ER diagram a person writes is a few kilobytes
const ME_VIEW = 'er-diagram'; // the view's id when the source does not name it
const meTable = o => Object.assign(Object.create(null), o); // a lookup table: "constructor" or "__proto__" finds nothing in it
// each end's marker, both sides' forms, and the word forms (Mermaid's lexer reads any of them on either side)
const ME_MULT = meTable({ '|o': '0..1', 'o|': '0..1', '||': '1', '}o': '0..*', 'o{': '0..*', '}|': '1..*', '|{': '1..*', 'zero or more': '0..*',
  'zero or many': '0..*', 'zero or one': '0..1', 'one or zero': '0..1', 'one or more': '1..*', 'one or many': '1..*', 'only one': '1',
  'many(0)': '0..*', 'many(1)': '1..*', many: '0..*', one: '1', '0+': '0..*', '1+': '1..*', 1: '1', u: '1' });
const ME_CARD = /(\|o|o\||\|\||\}o|o\{|\}\||\|\{)|(zero or (?:more|many|one)|one or (?:zero|more|many)|only one|many\([01]\)|many|one)(?!\w)|([01]\+)|(1)(?![\w.])|(u)(?=[.|-])/iy;
const ME_REL = /(--|\.\.|\.-|-\.)|(optionally to|to)(?!\w)/iy;
const ME_SYM = meTable({ 1: ['||', '||'], '0..1': ['|o', 'o|'], '0..*': ['}o', 'o{'], '1..*': ['}|', '|{'] }); // the writer's marker, left and right
const ME_NAME = /(?:(?!\s)[^\x00-\x7F]|[\w.*-])+/y; // a name not in quotes (the lexer's UNICODE_TEXT; a Unicode space is whitespace, as \s+ in the lexer)
const ME_WORD = /[*A-Za-z_\u00C0-\uFFFF][A-Za-z0-9\-_[\]().,\u00C0-\uFFFF*]*/y; // a column's type or name (ATTRIBUTE_WORD)
const ME_KEY = /(?:PK|FK|UK)\b/iy;
const ME_UNTYPED = 'untyped'; // the type the writer writes for a column of none: Mermaid's row needs one (audit 32)
// a statement's first word that Mermaid's lexer takes as a keyword: the writer writes no name that starts with one
const ME_KEYWORDS = new Set(['one', 'many', 'to', 'end', 'class', 'classdef', 'style', 'subgraph', 'erdiagram', 'accdescr', 'acctitle']);
const ME_DIRECTION = /direction\s+(TB|BT|RL|LR)/gi; // the lexer takes any line holding this as a direction statement
const meId = name => String(name).replace(/->+/g, '-'); // an id never holds "->" (model.md rule 5)
const meSkip = (s, k) => { while (k < s.length && /\s/.test(s[k])) k++; return k; }; // the lexer's \s+: a no-break space too
const meAt = (re, s, k) => { re.lastIndex = k; const m = re.exec(s); return m; };
const meShort = mermaidClip;

// the first of base, base-2, base-3 ... not in used, resuming where the last ask for base stopped (R2)
function meFree(used, next, base) {
  let k = next.get(base) || 1, id = k > 1 ? `${base}-${k}` : base;
  while (used.has(id)) id = `${base}-${++k}`;
  next.set(base, k);
  return id;
}

// text: Mermaid's line breaks and entity codes (#quot; #lt; #35;)
function meDecode(s, bad) {
  return s.replace(/<br\s?\/?>/gi, '\n').replace(/#(quot|lt|gt|amp|\d{1,6});/g, (all, e) =>
    ({ quot: '"', lt: '<', gt: '>', amp: '&' })[e] ?? mermaidChar(Number(e), all, bad));
}
// the writer's text in quotes: what would end the quotes, start a comment or an entity code, or make the line a direction
// statement, as entity codes, which Mermaid draws as the characters and the reader decodes
function meEncode(s) {
  return String(s).replace(/[#"%\\<>~]|[\x00-\x09\x0b-\x1f]/g, c => (c === '"' ? '#quot;' : c === '<' ? '#lt;' : c === '>' ? '#gt;' : `#${c.codePointAt(0)};`))
    .replace(/\n/g, '<br>').replace(/(direction)(\s+)(?=TB|BT|RL|LR)/gi, (_, d, w) => d + [...w].map(c => `#${c.codePointAt(0)};`).join(''));
}
// a name the writer writes as it is, or in quotes; else it needs an %% id:
const meBare = id => /^(?!\s)[A-Za-z_\u0080-\uFFFF](?:(?!\s)[^\x00-\x7F]|[\w.*-])*$/.test(id) && !ME_KEYWORDS.has(/^\w*/.exec(id)[0].toLowerCase()) && !/^u[.-]/i.test(id);
const meQuoted = id => /^[^"%\r\n\v\x08\\]+$/.test(id) && !/direction\s+(TB|BT|RL|LR)/i.test(id);

// a name at k: "in quotes" (not empty), or the lexer's UNICODE_TEXT: { text, end }
function meName(s, k) {
  if (s[k] === '"') { const e = s.indexOf('"', k + 1); return e > k + 1 ? { text: s.slice(k + 1, e), end: e + 1 } : null; }
  const m = meAt(ME_NAME, s, k);
  return m ? { text: m[0], end: k + m[0].length } : null;
}

// a column block's attributes from k, as Mermaid's lexer reads them in its block state: { cols, end, closed, bad }, each
// col { type, nullable, name, keys, comment, at }; bad is where an attribute that is not one starts, open set when it is
// one whose comment's quote is left open on the line
function meRow(s, k, tilde = s.lastIndexOf('~')) {
  const cols = [];
  let nt = -2, nw = -2; // the next ~ and the next whitespace at or after k, found once each as k moves on (linear)
  const nextTilde = () => { if (nt < k && nt !== -1) nt = s.indexOf('~', k); return nt; };
  const nextWs = () => { if (nw < k) { nw = k; while (nw < s.length && !/\s/.test(s[nw])) nw++; } return nw; };
  const ws = () => { while (k < s.length && /\s/.test(s[k])) k++; };
  const isKey = () => (k === 0 || !/\w/.test(s[k - 1])) && !!meAt(ME_KEY, s, k);
  const word = () => {
    if (isKey()) return null;
    const t = tilde > k ? nextTilde() : -1; // ([^\s]*)~.*~([^\s]*): a ~ in this run and another after it on the line
    if (t >= 0 && t < nextWs() && tilde > t) { let e = tilde + 1; while (e < s.length && !/\s/.test(s[e])) e++; const w = s.slice(k, e); k = e; return { text: w }; }
    if (s[k] === '`') { const e = s.indexOf('`', k + 1); if (e <= k + 1) return null; const w = s.slice(k + 1, e); k = e + 1; return { text: w, quoted: true }; }
    const m = meAt(ME_WORD, s, k); if (!m) return null;
    k += m[0].length;
    return { text: m[0] };
  };
  for (;;) {
    ws();
    if (k >= s.length) return { cols, end: k, closed: false };
    if (s[k] === '}') return { cols, end: k + 1, closed: true };
    const at = k, type = word();
    if (!type) return { cols, end: k, closed: false, bad: at };
    ws();
    let nullable = false;
    if (s[k] === '?') { nullable = true; k++; ws(); }
    const name = word();
    if (!name) return { cols, end: k, closed: false, bad: at };
    const keys = [];
    for (ws(); isKey(); ws()) {
      keys.push(s.slice(k, k + 2).toUpperCase()); k += 2; ws();
      if (s[k] !== ',') break;
      k++; ws();
      if (!isKey()) return { cols, end: k, closed: false, bad: at };
    }
    let comment;
    if (s[k] === '"') { const e = s.indexOf('"', k + 1); if (e < 0) return { cols, end: k, closed: false, bad: at, open: true }; comment = s.slice(k + 1, e); k = e + 1; }
    cols.push({ type, nullable, name, keys, comment, at });
  }
}

// a row as the model has it: its label, its props, its comment
function meColumn(c, bad) {
  const star = !c.name.quoted && c.name.text.length > 1 && c.name.text[0] === '*', props = { dataType: c.type.text };
  if (star || c.keys.includes('PK')) props.primaryKey = true;
  if (c.keys.includes('FK')) props.foreignKey = true;
  if (c.keys.includes('UK')) props.unique = true;
  if (c.nullable) props.nullable = true;
  return { label: star ? c.name.text.slice(1) : c.name.text, props, ...(c.comment !== undefined ? { comment: meDecode(c.comment, bad) } : {}) };
}

function readMermaidEr(text) {
  const report = [], say = mermaidSay(report);
  const empty = () => ({ model: { schemaVersion: 2, root: ME_VIEW, nodes: [], edges: [], views: [{ id: ME_VIEW, diagram: 'er', nodeIds: [] }] }, report });
  if (typeof text !== 'string') { say(1, 'skipped', 'the input is not text: nothing read'); return empty(); }
  if (text.length > ME_LIMIT) { say(1, 'skipped', `the input is ${text.length} characters, over the limit of ${ME_LIMIT}: nothing read`); return empty(); }
  text = mermaidScrub(text, say); // a raw character XML cannot hold as U+FFFD, said (audit 48)
  const lines = text.split(/\r\n?|\n/);
  let i = 0, title;

  // front matter: its title; Mermaid's configuration is not read
  while (i < lines.length && !lines[i].trim()) i++;
  if (lines[i] && lines[i].trim().replace(/^\uFEFF/, '') === '---') {
    let j = i + 1;
    for (; j < lines.length && lines[j].trim() !== '---'; j++) {
      const l = lines[j];
      if (!l.trim() || l.trim().startsWith('#') || /^\s/.test(l)) continue;
      const c = l.indexOf(':'), key = (c < 0 ? l : l.slice(0, c)).trim(), val = c < 0 ? '' : l.slice(c + 1).trim();
      if (key === 'title') {
        const ft = mermaidFrontTitle(lines, j); // a comment after it is not the title (audit 24); over its lines (audit 25)
        title = ft.title;
        if (ft.rest) say(j + 1, 'skipped', `front matter title: ${ft.rest}, after the quoted title, is not read`);
        j = ft.end;
      } else say(j + 1, 'skipped', `front matter ${key}: Mermaid's configuration is not read`);
    }
    if (j >= lines.length) { say(i + 1, 'skipped', 'the front matter is never closed with ---: nothing read'); return empty(); }
    i = j + 1;
  }

  const ents = new Map(), seen = [], rels = [], groups = new Set(), once = new Set();
  // Mermaid's string token runs over line breaks (audit 49): a relationship's "label" or a column's "comment" left open
  // on its line goes on over the lines to its closing quote (audit 50). grow(s) is s with those lines joined on, and the
  // loop's i moved to the last of them, or null when no later line closes it
  const over = mermaidOver(lines, say);
  let grow;
  let viewId, viewNo, direction = 'down', started = false, hint = {}, acc = false, depth = 0, block = null;
  const ent = (name, no) => { let r = ents.get(name); if (!r) { r = { name, no, cols: [], names: new Set() }; ents.set(name, r); seen.push(r); } return r; };
  const column = (rec, c, no) => {
    const col = meColumn(c, code => say(no, 'approximated', mermaidBadChar(code))), h = hint;
    hint = {};
    if (rec.names.has(col.label)) { say(no, 'skipped', `${rec.name}.${col.label}: ${rec.name} has a column ${col.label} already`); return; }
    rec.names.add(col.label);
    if (h.references !== undefined) col.props.references = h.references;
    rec.cols.push({ ...col, hint: h.id, no, refNo: h.refNo });
    if (col.comment !== undefined && !once.has('comment')) { once.add('comment'); say(no, 'approximated', `${rec.name}.${col.label}: a column's comment is kept under ext.mermaid.comment and not drawn, as every other column's`); }
    if (col.props.foreignKey && h.references === undefined && !once.has('fk')) { once.add('fk'); say(no, 'approximated', `${rec.name}.${col.label}: Mermaid does not say which column a foreign key references, so references is left out, as for every other (fk-flag warns of each)`); }
  };
  // :::a,b after a name: styling, skipped
  const styled = (s, k, name, no) => {
    if (!s.startsWith(':::', k)) return k;
    let e = k + 3; while (e < s.length && !/[\s{[:]/.test(s[e])) e++;
    say(no, 'skipped', `${s.slice(k, e)} on ${name}: styling is not read`);
    return meSkip(s, e);
  };

  // one statement from k on line s (dir: where the line's last direction statement starts, or -1): where reading goes on
  const statement = (s, k, no, dir) => {
    const st = meSkip(s, k);
    if (st >= s.length) return s.length;
    // a line not understood adds nothing: no entity, and the %% id: hint over it is used up, not given to the next (audit 43)
    const notRead = () => { say(no, 'skipped', `"${meShort(s.slice(st).trim())}" is not understood`); hint = {}; return s.length; };
    if (dir >= st) {
      const d = meAt(/direction\s+(TB|BT|RL|LR)/iy, s, dir)[1].toUpperCase();
      if (depth) say(no, 'skipped', `direction ${d} inside a subgraph is not kept: the view has one direction`);
      else if (d === 'TB') direction = 'down';
      else if (d === 'LR') direction = 'right';
      else { direction = d === 'BT' ? 'down' : 'right'; say(no, 'approximated', `direction ${d} is drawn ${direction === 'down' ? 'top to bottom' : 'left to right'}`); }
      return s.length;
    }
    const kw = meAt(/(classDef|class|style|subgraph|end)\b|(accTitle)\s*:|(accDescr)\s*([:{])/iy, s, st);
    if (kw) {
      const w = (kw[1] || kw[2] || kw[3]).toLowerCase();
      if (w === 'subgraph') {
        const n = meName(s, meSkip(s, st + 8));
        if (!n) return notRead();
        groups.add(n.text); depth++;
        say(no, 'skipped', `subgraph ${n.text}: a group is not read; the entities in it are`);
      } else if (w === 'end') { if (depth) depth--; else say(no, 'skipped', 'an end that closes no subgraph'); }
      else if (w === 'acctitle' || w === 'accdescr') {
        say(no, 'skipped', `${kw[2] || kw[3]}: accessibility text is not read`);
        if (kw[4] === '{' && !s.includes('}', st)) acc = true;
      } else say(no, 'skipped', `${kw[1]}: styling is not read`);
      return s.length;
    }
    const a = meName(s, st);
    if (!a) return notRead();
    let k2 = styled(s, meSkip(s, a.end), a.text, no);
    const card = meAt(ME_CARD, s, k2);
    if (!card) { // an entity: its alias, its classes, its block; the whole line read before the entity is kept, so a line
      // that is not understood (title Orders, A |-o{ B, A[a] extra) adds none (audit 43)
      let alias;
      if (s[k2] === '[') {
        const q = meSkip(s, k2 + 1), n = s[q] === '"' ? meName(s, q) : null, e = n ? meSkip(s, n.end) : s.indexOf(']', q);
        if (e < 0 || s[e] !== ']' || (!n && !s.slice(q, e).trim())) return notRead();
        alias = meDecode(n ? n.text : s.slice(q, e).trim(), code => say(no, 'approximated', mermaidBadChar(code)));
        k2 = styled(s, meSkip(s, e + 1), a.text, no);
      }
      if (s[k2] !== '{' && k2 < s.length) return notRead();
      const rec = ent(a.text, no);
      rec.declared = true;
      if (hint.id !== undefined && rec.hint === undefined) { rec.hint = hint.id; rec.hintNo = no; }
      hint = {};
      if (alias !== undefined) {
        if (rec.label === undefined) rec.label = alias;
        else if (rec.label !== alias) say(no, 'skipped', `${a.text}[${alias}]: ${a.text} has an alias already`);
      }
      if (s[k2] === '{') { block = rec; return k2 + 1; }
      return s.length;
    }
    // a relationship: A card rel card B [: label]
    const end = m => k2 + m[0].length, mult = m => ME_MULT[m[0].toLowerCase()];
    k2 = meSkip(s, end(card));
    const rel = meAt(ME_REL, s, k2);
    if (!rel) return notRead();
    k2 = meSkip(s, end(rel));
    const card2 = meAt(ME_CARD, s, k2);
    if (!card2) return notRead();
    k2 = meSkip(s, end(card2));
    const b = meName(s, k2);
    if (!b) return notRead();
    k2 = styled(s, meSkip(s, b.end), b.text, no);
    let label;
    if (s[k2] === ':') {
      if (/^\s*"/.test(s.slice(k2 + 1)) && mermaidOpen(s.slice(k2 + 1))) { const g = grow(s); if (g !== null) s = g; }
      const t = s.slice(k2 + 1).trim(), q = /^"([^"]*)"$/.exec(t); label = meDecode(q ? q[1] : t, code => say(no, 'approximated', mermaidBadChar(code))); }
    else if (k2 < s.length) return notRead();
    else say(no, 'approximated', `${a.text} ${card[0]}${rel[0]}${card2[0]} ${b.text}: no : label, which Mermaid asks for, so it has none`);
    if (card[5] || card2[5]) say(no, 'approximated', `${a.text} ${card[0]}${rel[0]}${card2[0]} ${b.text}: u, a parent marker Mermaid's page does not show, is read as 1`);
    ent(a.text, no); ent(b.text, no);
    rels.push({ a: a.text, b: b.text, from: mult(card), to: mult(card2), identifying: rel[1] ? rel[1] === '--' : /^to$/i.test(rel[2]), label, no, hint: hint.id });
    hint = {};
    return s.length;
  };

  for (; i < lines.length; i++) {
    const no = i + 1, t = lines[i].trim();
    let s = lines[i];
    if (!t) continue;
    if (acc) { if (t.includes('}')) acc = false; continue; }
    if (t.startsWith('%%')) {
      const c = t.slice(2).trim();
      if (c.startsWith('{')) {
        say(no, 'skipped', 'a %%{init}%% directive: Mermaid\'s configuration is not read');
        if (!t.includes('}%%')) while (i + 1 < lines.length && !lines[++i].includes('}%%')); // over several lines: to its }%%
      } else if (/^(id|references):\s*$/.test(c)) say(no, 'skipped', `%% ${c} holds no id: not read`); // a blank hint is none (audit 19)
      else if (c.startsWith('id:')) { hint.id = c.slice(3).trim(); hint.no = no; }
      else if (c.startsWith('references:')) { hint.references = c.slice(11).trim(); hint.refNo = no; }
      continue;
    }
    if (!started) {
      if (!/^\uFEFF?erDiagram$/i.test(t)) { say(no, 'skipped', 'not a Mermaid erDiagram: nothing read'); return empty(); }
      started = true; viewId = hint.id; viewNo = hint.no; hint = {}; continue;
    }
    let tilde = s.lastIndexOf('~'), dir = -1;
    if (!block) for (const m of s.matchAll(ME_DIRECTION)) dir = m.index;
    grow = cur => {
      const o = over(i, cur.trim());
      if (!o) return null;
      s = [cur, ...o.rest].join('\n'); i = o.i; tilde = s.lastIndexOf('~');
      return s;
    };
    for (let k = 0; k < s.length;) {
      if (!block) { k = statement(s, k, no, dir); continue; }
      const r = meRow(s, k, tilde);
      for (const c of r.cols) column(block, c, no);
      if (r.open && grow(s) !== null) { k = r.bad; continue; } // the row whose comment was left open read again, joined
      if (r.bad !== undefined) {
        const e = s.indexOf('}', r.end);
        say(no, 'skipped', `"${meShort(s.slice(r.bad, e < 0 ? s.length : e).trim())}" in ${block.name}'s block is not a column`);
        if (e >= 0) block = null;
        k = e < 0 ? s.length : e + 1;
      } else { k = r.end; if (r.closed) block = null; }
    }
    hint = {};
  }
  if (!started) { say(1, 'skipped', 'not a Mermaid erDiagram: nothing read'); return empty(); }
  if (block) say(lines.length, 'approximated', `${block.name}'s { is never closed: read to the end`);
  if (depth) say(lines.length, 'approximated', `${depth} subgraph${depth > 1 ? 's are' : ' is'} never closed with end: read to the end`);

  // ids: an entity's hint or name, then the next free of it, each reported; then columns and relationships in the order
  // they come, made unique, a hint that is taken or holds -> reported
  const used = new Set(), next = new Map(), list = seen.filter(r => r.declared || !groups.has(r.name));
  for (const r of list) { const want = r.hint ?? r.name; if (meId(want) === want && !used.has(want)) { r.id = want; used.add(want); } }
  for (const r of list) if (r.id === undefined) {
    const want = r.hint ?? r.name;
    r.id = meFree(used, next, meId(want)); used.add(r.id);
    say(r.hintNo ?? r.no, 'approximated', r.hint !== undefined ? `%% id: ${want}${meId(want) !== want ? ': an id holds no "->"' : ' is taken'}, so entity ${r.name} is ${r.id}`
      : `entity ${r.name}${meId(want) !== want ? ': an id holds no "->"' : "'s name is another's id"}, so it is ${r.id}`);
  }
  const take = (h, base, no, what) => {
    const id = meFree(used, next, meId(h ?? base));
    used.add(id);
    if (h !== undefined && id !== h) say(no, 'approximated', `%% id: ${h}${meId(h) !== h ? ': an id holds no "->"' : ' is taken'}, so ${what} is ${id}`);
    return id;
  };
  const nodes = list.map(r => {
    const members = r.cols.map(c => ({ id: take(c.hint, `${r.id}.${c.label}`, c.no, `${r.name}.${c.label}`), type: 'er.Column', label: c.label, props: c.props,
      ...(c.comment !== undefined ? { ext: { mermaid: { comment: c.comment } } } : {}) }));
    return { id: r.id, type: 'er.Entity', label: r.label ?? r.name, ...(members.length ? { members } : {}) };
  });
  // a %% references: names a column read here, else it is dropped: the model would reference no column (fk-target)
  const colIds = new Set(nodes.flatMap(n => (n.members || []).map(c => c.id)));
  for (const r of list) for (const c of r.cols) if (c.props.references !== undefined && !colIds.has(c.props.references)) {
    say(c.refNo, 'skipped', `%% references: ${c.props.references} on ${r.name}.${c.label}: no column read here is ${c.props.references}`); delete c.props.references; }
  const byName = new Map(list.map(r => [r.name, r.id])), edges = [];
  for (const r of rels) {
    const g = [r.a, r.b].find(x => !byName.has(x));
    if (g !== undefined) { say(r.no, 'skipped', `${r.a} -- ${r.b}: ${g} is a subgraph, and a relationship with a group is not read`); continue; }
    const from = byName.get(r.a), to = byName.get(r.b);
    edges.push({ id: take(r.hint, `${from}-${to}`, r.no, `${r.a} -- ${r.b}`), type: 'er.Relationship', from, to, ...(r.label ? { label: r.label } : {}),
      props: { identifying: r.identifying, ends: { from: { multiplicity: r.from }, to: { multiplicity: r.to } } } });
  }
  let vid = viewId || ME_VIEW;
  if (meId(vid) !== vid) { say(viewNo, 'approximated', `%% id: ${vid}: an id holds no "->", so the view is ${meId(vid)}`); vid = meId(vid); }
  const view = { id: vid, diagram: 'er', ...(title ? { title } : {}), ...(direction === 'down' ? { direction } : {}), nodeIds: nodes.map(n => n.id) };
  mermaidSort(report); // by line, stable: one line's items keep their order
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: view.id, nodes, edges, views: [view] }, report };
}

function writeMermaidEr(model, viewId) { // it never throws: what a host built that breaks it is said in one comment
  try { return mermaidNoDirective(meWrite(model, viewId)); } catch (e) {
    let why = '(unreadable)';
    try { why = mermaidTxt(e && e.message || e).split('\n')[0]; } catch { try { why = mermaidTxt(e).split('\n')[0]; } catch {} }
    return mermaidNoDirective(`%% not written: the model (${why})\n`);
  }
}

function meWrite(model, viewId) {
  // the model as validate() reads it: a value String() throws on (JSON's {"toString":1}) left out (audit 23)
  model = unreadable(model).model;
  const m = model && typeof model === 'object' ? model : {}, arr = x => (Array.isArray(x) ? x : []), isObj = x => !!x && typeof x === 'object';
  // text of any value: an object whose toString is no function (JSON's {"toString":1}) gives its tag, not a throw (audit 23)
  const txt = mermaidTxt;
  const has = x => x != null && x !== '', flat = s => txt(s).replace(/\r\n|\r|\n/g, '\\n').replace(/[\u2028\u2029\u0085\v\f]/g, ' '), nl = s => /[\r\n\u0085\v\f]/.test(txt(s)); // a comment is one line
  const views = arr(m.views).filter(isObj);
  const view = viewId != null ? views.find(v => v.id === viewId) : views.find(v => v.diagram === 'er');
  // a model with views is written through its er view; one with none, whole
  if (viewId != null && !view) return `%% not written: view ${flat(viewId)}, which the model does not have\n`;
  if (views.length && !view) return '%% not written: the model, which has no er view\n';
  if (view && view.diagram !== 'er') return `%% not written: view ${flat(view.id)}, a ${flat(mermaidSaid(view.diagram))} view, not an er one\n`;
  const byId = new Map();
  for (const n of arr(m.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n); // a card the view alone holds (view.nodes), written as a model one (audit 22)
  const out = [], notWritten = [], skip = x => notWritten.push(`${flat(x.id)} (${flat(x.type)})`), lose = (id, what) => notWritten.push(`${flat(id)}: ${flat(what)}`);
  const once = (seen, id) => { if (!seen.has(id)) return seen.add(id); lose(id, 'listed twice in the view, written once'); return false; };
  const seenBlank = new Set(), onceKey = (seen, id) => (typeof id === 'string' && id !== '' ? once(seen, id) : !seenBlank.has(id) && seenBlank.add(id));
  const shownSet = new Set(), shown = (view ? arr(view.nodeIds) : [...byId.keys()]).filter(id => byId.has(id) && onceKey(shownSet, id));
  // an id the reader keeps as it is: a string of one line, trimmed (as a hint is read), with no ->
  const keeps = id => typeof id === 'string' && id !== '' && !nl(id) && id.trim() === id && meId(id) === id && mermaidHintOk(id);
  const derives = id => typeof id === 'string' && id !== '' && !nl(id) && meId(id) === id; // an id the reader may derive, needing no hint
  // the keys and props Mermaid has a place for; any other is named
  const extra = (x, keys, props = []) => {
    for (const k of Object.keys(x)) if (!keys.includes(k)) {
      if (k === 'props' && isObj(x.props)) { for (const p of Object.keys(x.props)) if (!props.includes(p)) lose(x.id, `property ${p}`); }
      else lose(x.id, k);
    }
  };
  // the title as text (a number or true too, audit 23), as it is only when YAML reads it as text: a letter first, and
  // not one of YAML's null or boolean words; a title that is no text is not written
  const word = x => ['string', 'number', 'boolean'].includes(typeof x) ? String(x) : '', title = word(view && view.title) || word(m.title);
  const yamlText = t => /^\p{L}[\p{L}\p{N} _.,()-]*$/u.test(t) && !t.endsWith(' ') && !/^(null|true|false|yes|no|on|off|y|n)$/i.test(t) ? t : mermaidYamlJson(t);
  if (title) out.push('---', `title: ${yamlText(title)}`, '---');
  if (view && view.id !== ME_VIEW) { if (keeps(view.id)) out.push(`%% id: ${view.id}`); else lose(view.id, "the view's id, which the reader would not keep"); }
  out.push('erDiagram', view && view.direction === 'down' ? '  direction TB' : '  direction LR');
  if (view && has(view.notation) && view.notation !== 'crowsfoot') lose(view.id, `notation ${mermaidSaid(view.notation)}: Mermaid draws crow's foot`);

  // entities: a name Mermaid writes as it is or in quotes is the id; another id is an %% id: over a name the writer makes
  const ents = shown.map(id => byId.get(id)).filter(n => {
    // a node of no type (or ""), which the er view draws as a table (erTable, audit 30), is written as an entity (audit 43)
    const untyped = n.type == null || n.type === '';
    const ok = (untyped || n.type === 'er.Entity') && typeof n.id === 'string' && n.id !== '' && !nl(n.id) && meId(n.id) === n.id && mermaidHintOk(n.id) && (meBare(n.id) || meQuoted(n.id) || n.id.trim() === n.id);
    if (!ok) skip(n); else if (untyped) lose(n.id, 'no type, written as an entity (er.Entity)');
    return ok;
  });
  const names = new Map(), taken = new Set(ents.filter(n => meBare(n.id) || meQuoted(n.id)).map(n => n.id)), made = new Map();
  for (const n of ents) {
    if (meBare(n.id)) names.set(n.id, [n.id, false]);
    else if (meQuoted(n.id)) names.set(n.id, [`"${n.id}"`, false]);
    else { const w = meFree(taken, made, 'entity'); taken.add(w); names.set(n.id, [w, true]); }
  }
  const used = new Set(ents.map(n => n.id)), next = new Map(), written = new Set();
  // the hint, if one is needed: null when the reader derives the id, undefined when it would need one it cannot keep
  const idOf = (id, base) => { const d = meFree(used, next, meId(base)); if (d !== id && !keeps(id)) return undefined; used.add(id); return d === id ? null : id; };
  for (const n of ents) {
    const [name, hinted] = names.get(n.id);
    extra(n, ['id', 'type', 'label', 'members']);
    let alias = '';
    const lab = mermaidText(n.label); // a number or true as its text (audit 31)
    if (typeof lab === 'string' && lab !== '') { if (hinted || lab !== n.id) alias = `["${meEncode(lab)}"]`; }
    else lose(n.id, lab === '' ? 'an empty label, read as its name' : lab == null ? 'no label, read as its name' : `label ${jsonText(lab)}, which is not text`);
    const rows = [], labels = new Set();
    for (const x of arr(n.members).filter(isObj)) {
      const p = isObj(x.props) ? x.props : {}, ext = isObj(x.ext) ? x.ext : {}, me = isObj(ext.mermaid) ? ext.mermaid : {};
      // a column is left out only when the reader cannot read it back, and says why (audit 32)
      const why = x.type !== 'er.Column' ? '' : !derives(x.id) ? 'an id the reader would not keep' : null;
      if (why != null) { if (why) lose(x.id, why); else skip(x); continue; }
      // the label as its text, a number too (audit 31, 32), as the view draws it
      const cl = mermaidText(x.label);
      if (typeof cl !== 'string' || !cl || labels.has(cl)) { lose(x.id, cl == null || cl === '' ? 'a column with no name' : typeof cl !== 'string' ? `name ${jsonText(cl)}, which is not text` : `name ${cl}, which another column of ${flat(n.id)} has`); continue; }
      // a column of no type (the panel's row "id PK", whose type is optional) is written with a type Mermaid needs, named
      const dt = mermaidText(p.dataType), typed = typeof dt === 'string' && dt !== '', type = typed ? dt : ME_UNTYPED;
      const comment = typeof me.comment === 'string' ? me.comment : undefined;
      const keys = [p.primaryKey === true && 'PK', p.foreignKey === true && 'FK', p.unique === true && 'UK'].filter(Boolean);
      const want = JSON.stringify(Object.entries({ dataType: type, ...Object.fromEntries(['primaryKey', 'foreignKey', 'unique', 'nullable'].filter(f => p[f] === true).map(f => [f, true])) }).sort());
      // the type and the name as they are, else in backticks (and a ? apart, which a generic type's word would take in):
      // the first row the reader reads back as the column is written
      // (a row is one line: a type or name in backticks holding a line break would be read as two)
      const row = [[0, 0, ''], [1, 0, ''], [0, 1, ''], [1, 1, ''], [0, 0, ' '], [0, 1, ' ']].map(([q, r, sp]) => `${q ? '`' + type + '`' : type}${p.nullable === true ? sp + '?' : ''} ${r ? '`' + cl + '`' : cl}${keys.length ? ' ' + keys.join(', ') : ''}${comment !== undefined ? ` "${meEncode(comment)}"` : ''}`).find(row => {
        if (nl(row) || !mermaidHintOk(row)) return false; // a directive in a backticked name or type is never written
        const r = meRow(row, 0), c = r.cols.length === 1 && r.bad === undefined && r.end === row.length ? meColumn(r.cols[0]) : null;
        return c && c.label === cl && c.comment === comment && JSON.stringify(Object.entries(c.props).sort()) === want;
      });
      if (!row) { lose(x.id, `a row Mermaid would not read back as the column (${flat(type)} ${flat(cl)})`); continue; }
      const hint = idOf(x.id, `${n.id}.${cl}`);
      if (hint === undefined) { lose(x.id, 'an id the reader would not keep'); continue; }
      labels.add(cl);
      if (!typed) lose(x.id, p.dataType == null || p.dataType === '' ? `no type, written as ${ME_UNTYPED}` : `type ${jsonText(p.dataType)}, which is not text, written as ${ME_UNTYPED}`);
      extra(x, ['id', 'type', 'label', 'ext'], ['dataType', 'primaryKey', 'foreignKey', 'unique', 'nullable', 'references']);
      for (const f of ['primaryKey', 'foreignKey', 'unique', 'nullable']) if (p[f] !== undefined && p[f] !== true) lose(x.id, `${f} ${mermaidSaid(p[f])}, read as absent`);
      if (Object.keys(ext).some(k => k !== 'mermaid') || Object.keys(me).some(k => k !== 'comment') || (me.comment !== undefined && comment === undefined)) lose(x.id, 'ext, but for ext.mermaid.comment');
      let ref = null;
      if (p.references !== undefined) { if (keeps(p.references)) ref = p.references; else lose(x.id, `references ${mermaidSaid(p.references)}, which the reader would not keep`); }
      rows.push([hint, ref, row, x.id]); written.add(x.id);
    }
    if (hinted) out.push(`  %% id: ${n.id}`);
    if (!rows.length) { out.push(`  ${name}${alias}`); continue; }
    out.push(`  ${name}${alias} {`);
    for (const [hint, ref, row, id] of rows) out.push(...(hint ? [`    %% id: ${hint}`] : []), ...(ref ? [{ ref, id }] : []), `    ${row}`);
    out.push('  }');
  }
  // a reference is written only to a column this text writes: the reader would find no other (fk-target)
  let w = 0;
  for (const l of out) { if (typeof l === 'string') out[w++] = l; else if (written.has(l.ref)) out[w++] = `    %% references: ${l.ref}`; else lose(l.id, `references ${l.ref}, a column this view does not show`); }
  out.length = w;

  const byEdge = new Map();
  for (const x of arr(m.edges)) if (isObj(x) && typeof x.id === 'string' && x.id !== '' && !byEdge.has(x.id)) byEdge.set(x.id, x); // the first of an id, as find gave
  const edgeOf = e => (typeof e === 'string' ? byEdge.get(e) : e);
  const listed = view && Array.isArray(view.edges);
  const rawEdges = listed ? view.edges.map(edgeOf) : arr(m.edges);
  const seenEdges = new Set(), seenObjs = new Set();
  for (const e of rawEdges) {
    if (!isObj(e)) continue;
    if (!listed) {
      const hasId = typeof e.id === 'string' && e.id !== '';
      if (!shownSet.has(e.from) || !shownSet.has(e.to)) { if (hasId) seenEdges.add(e.id); continue; }
      if (seenObjs.has(e)) continue;
      seenObjs.add(e);
      if (hasId) {
        if (seenEdges.has(e.id)) { skip(e); continue; }
        seenEdges.add(e.id);
      }
    } else if (typeof e.id === 'string' && e.id !== '') {
      if (!once(seenEdges, e.id)) continue;
      seenObjs.add(e);
    } else {
      if (seenObjs.has(e)) continue;
      seenObjs.add(e);
    }
    const hint = e.type === 'er.Relationship' && derives(e.id) && names.has(e.from) && names.has(e.to) ? idOf(e.id, `${e.from}-${e.to}`) : undefined;
    if (hint === undefined) { skip(e); continue; }
    const p = isObj(e.props) ? e.props : {}, ends = isObj(p.ends) ? p.ends : {};
    extra(e, ['id', 'type', 'from', 'to', 'label'], ['identifying', 'ends']);
    // each end's marker: one of the four, else the nearest by its bounds (0 or 1 below; 1 or many above), named
    const mark = (w, side) => {
      const end = isObj(ends[w]) ? ends[w] : {}, mult = mermaidText(end.multiplicity); // the number 1 as '1', as the view reads it (audit 32)
      for (const k of Object.keys(end)) if (k !== 'multiplicity') lose(e.id, `${k} at its ${w} end`);
      if (typeof mult === 'string' && ME_SYM[mult]) return ME_SYM[mult][side];
      const b = /^\s*(\d+|\*)\s*(?:\.\.\s*(\d+|\*)\s*)?$/.exec(typeof mult === 'string' ? mult : ''), lo = b && (b[1] === '*' ? 0 : +b[1]), hi = b && (b[2] ?? b[1]);
      const near = !b ? '1' : (lo === 0 ? '0' : '1') + (hi === '*' || +hi > 1 ? '..*' : lo === 0 ? '..1' : '');
      lose(e.id, `multiplicity ${mermaidSaid(mult ?? 'none')} at its ${w} end, written as ${near}`);
      return ME_SYM[near][side];
    };
    const left = mark('from', 0), right = mark('to', 1);
    if (typeof p.identifying !== 'boolean') lose(e.id, `identifying ${mermaidSaid(p.identifying ?? 'unset')}, written as non-identifying`);
    const el = mermaidText(e.label);
    if (el === '' || (el != null && typeof el !== 'string')) lose(e.id, el === '' ? 'an empty label, read as none' : `label ${jsonText(el)}, which is not text`);
    const label = typeof el === 'string' ? meEncode(el) : '';
    out.push(...(hint ? [`  %% id: ${hint}`] : []), `  ${names.get(e.from)[0]} ${left}${p.identifying === true ? '--' : '..'}${right} ${names.get(e.to)[0]} : "${label}"`);
  }
  for (const x of notWritten) out.push(`  %% not written: ${x}`);
  // unindented when indented text would be over the reader's own limit; text still over it cannot be read again, and
  // says so in its last line, as the class, state and sequence writers do (audit 26)
  const text = mermaidNoDirective(out.join('\n') + '\n'), t = text.length > ME_LIMIT ? text.replace(/^[ \t]+/gm, '') : text;
  return t.length > ME_LIMIT ? t + `%% not written: text the reader reads back: this is ${t.length} characters, over its limit of ${ME_LIMIT}\n` : t;
}
/* ---------- Mermaid flowchart: a reader and a writer (notes/milestone-2.md §8, §8.2, M2.9; risks.md R1 to R4, R7) ----------
   Written against Mermaid 12.3.0's flowchart page (docs/syntax/flowchart.md) and its shapes' names and aliases
   (rendering-elements/shapes.ts), both read on Mermaid's repository 14 Nov 2026, and ported from the map
   importer's grammar (`flowchart()` in umlimator_import.py): node groups with &, links with their text in pipes or inline,
   subgraphs, statements split by ; outside quotes. On the file of every construct (tests/import/flowchart.mmd) it reads
   every node and link the importer reads, with the same ids; it reads more (Mermaid's @{ shape: ... } form and edge ids),
   and keeps each node's shape as its flowchart type. Internal: the CLI imports it through Node (M2.12); its helpers are
   its own (mf...), since the readers share one scope in lib/umlimator-all.js.

   readMermaidFlowchart(text) -> { model, report }: a version-2 model with one `flowchart` view, in model.md row 21's
   vocabulary, and a report of what was not read as written, each item { line, status, message }, status `skipped` or
   `approximated` (R1). Hand-written and linear; text over MF_LIMIT characters is refused, and links past MF_FLOWS are not
   read (R2). Ids come from the source's names (R3): a node is its Mermaid id, a link its edge id (`A e1@--> B`), else
   <from>-<to>, the next free of base, base-2, base-3 ... `%% id: <id>` above a statement gives its first link that id, or,
   when it has no link, its first node; above the header, the view. It never throws.

   writeMermaidFlowchart(model, viewId?) -> text: one flowchart view as Mermaid: each node declared on its own line, then
   each flow, its label quoted in pipes. An id Mermaid cannot carry as a name is written as a name made of it with
   `%% id:` above, as is a flow's id the reader would not derive; an element or property the subset leaves out is named in
   `%% not written:` lines (a comment: Mermaid's flowchart has no note).

   How the flowchart's symbols map onto Mermaid's shapes, both ways (§8.2): ([ ]) a terminator, [ ] a process, { } a
   decision, [/ /] and [\ \] input/output, [[ ]] a predefined process, [( )] a database, (( )) a connector; doc,
   manual-input and delay by @{ shape: ... } only, with the aliases Mermaid's page lists. Mermaid's other shapes are read
   as processes, approximated. A link is a flow; one with no arrowhead, dotted, thick, or with a circle or cross end is
   approximated, <-->, o--o and x--x are two flows, ~~~ is not read. A subgraph's nodes are read, the group is not (row 21 has none). */
const MF_LIMIT = 1 << 20; // characters; a flowchart a person writes is a few kilobytes
const MF_FLOWS = 100000; // the most links read: a & b & ... --> c & d & ... makes the product of its groups (R2)
const MF_VIEW = 'flowchart'; // the view's id when the source does not name it, as the importer's
const mfTable = o => Object.assign(Object.create(null), o); // a lookup table: "constructor" or "__proto__" finds nothing in it
// the bracket forms, longest first, as the importer's SHAPES: open, close, type (null: a process, approximated) and what Mermaid calls it
const MF_BRACKETS = [['(((', ')))', null, 'a double circle'], ['([', '])', 'flow.Terminator'], ['[[', ']]', 'flow.PredefinedProcess'], ['[(', ')]', 'flow.Database'],
  ['((', '))', 'flow.Connector'], ['{{', '}}', null, 'a hexagon'], ['[/', '/]', 'flow.InputOutput'], ['[/', '\\]', null, 'a trapezoid'], ['[\\', '\\]', 'flow.InputOutput'],
  ['[\\', '/]', null, 'an upside-down trapezoid'], ['[', ']', 'flow.Process'], ['(-', '-)', null, 'an ellipse'], ['(', ')', null, 'a rounded box'], ['{', '}', 'flow.Decision'], ['>', ']', null, 'an asymmetric shape']];
// @{ shape: ... }: the names and aliases in Mermaid's shapes.ts of the shapes a flowchart symbol has; any other is a process, approximated
const MF_SHAPES = mfTable({
  stadium: 'flow.Terminator', terminal: 'flow.Terminator', pill: 'flow.Terminator',
  rect: 'flow.Process', rectangle: 'flow.Process', proc: 'flow.Process', process: 'flow.Process',
  diam: 'flow.Decision', diamond: 'flow.Decision', decision: 'flow.Decision', question: 'flow.Decision',
  'lean-r': 'flow.InputOutput', 'lean-right': 'flow.InputOutput', 'in-out': 'flow.InputOutput', 'lean-l': 'flow.InputOutput', 'lean-left': 'flow.InputOutput', 'out-in': 'flow.InputOutput',
  subproc: 'flow.PredefinedProcess', subprocess: 'flow.PredefinedProcess', subroutine: 'flow.PredefinedProcess', 'fr-rect': 'flow.PredefinedProcess', 'framed-rectangle': 'flow.PredefinedProcess',
  doc: 'flow.Document', document: 'flow.Document',
  cyl: 'flow.Database', cylinder: 'flow.Database', database: 'flow.Database', db: 'flow.Database',
  'manual-input': 'flow.ManualInput', 'sl-rect': 'flow.ManualInput', 'sloped-rectangle': 'flow.ManualInput',
  delay: 'flow.Delay', 'half-rounded-rectangle': 'flow.Delay',
  circle: 'flow.Connector', circ: 'flow.Connector' });
// what the writer writes for each type: a bracket form, or a shape name for the three the brackets lack
const MF_WRITE = mfTable({ 'flow.Terminator': ['([', '])'], 'flow.Process': ['[', ']'], 'flow.Decision': ['{', '}'], 'flow.InputOutput': ['[/', '/]'], 'flow.PredefinedProcess': ['[[', ']]'],
  'flow.Database': ['[(', ')]'], 'flow.Connector': ['((', '))'], 'flow.Document': 'doc', 'flow.ManualInput': 'manual-input', 'flow.Delay': 'delay' });
const MF_NODE = /\s*([\p{L}\p{N}_$]+(?:[.-][\p{L}\p{N}_$]+)*)/uy; // a node's id, as the importer's NODE (Python's \w)
const MF_NAME = /^[\p{L}\p{N}_$]+(?:[.-][\p{L}\p{N}_$]+)*$/u;
const MF_PLAIN = /\s*([<ox]?(?:-{2,}[->ox]|={2,}[=>ox]|-?\.+-[>ox]?|~{3,}))/y; // a link with no text in it
const MF_OPEN = /\s*([<ox]?(?:--|==|-\.))\s*/y; // a link's start, its text after it (-- text -->)
const MF_PIPE = /\s*(?:\|("[^"]*"|[^|]*)\|)?/y; // a quoted text may hold |
// A e1@--> B: an edge id is what runs from the link's start to the next @, holding no space, " & or | (Mermaid's LINK_ID), with no
// { or " after the @. Found by the next @ and the next break, each kept while the statement is read left to right: a regex run at
// each link scanned the rest of a chained line (A-->B-->C...), quadratic in it
const MF_WS = /\s*/y, MF_BRK = /[\s"&|]/g;
// statements Mermaid reads and this reader does not; the importer passes over the same words (FLOW_QUIET)
const MF_QUIET = /^(classDef|class|style|linkStyle|click|direction|accTitle|accDescr)(?![\p{L}\p{N}_])/u;
const MF_WORDS = /^(end|subgraph|graph|flowchart|classDef|class|style|linkStyle|click|direction|accTitle|accDescr|default|call|href)(?![\p{L}\p{N}_])/u; // no name the writer gives starts so
const mfId = s => String(s).replace(/->+/g, '-'); // an id never holds "->" (model.md rule 5)
const mfClip = mermaidClip;

function mfFree(used, next, base) { // the first of base, base-2, ... not in used, resuming where the last ask stopped (R2)
  let k = next.get(base) || 1, id = k > 1 ? `${base}-${k}` : base;
  while (used.has(id)) id = `${base}-${++k}`;
  next.set(base, k);
  return id;
}

// text: quotes and a Markdown string's backticks taken off (as the importer's text()), Mermaid's <br> and entity codes read
function mfText(raw, md, bad) {
  let s = raw.trim();
  if (s.length > 1 && s[0] === '"' && s.at(-1) === '"') {
    s = s.slice(1, -1);
    if (s.length > 1 && s[0] === '`' && s.at(-1) === '`') { s = s.slice(1, -1); md?.(); }
  }
  return s.replace(/<br\s?\/?>/gi, '\n').replace(/\\n/g, '\n').replace(/#(quot|lt|gt|amp|\d{1,6});/g, (all, e) =>
    ({ quot: '"', lt: '<', gt: '>', amp: '&' })[e] ?? mermaidChar(Number(e), all, bad));
}

// where a link's close (-->, ==>, .->, ---) ends when it starts at p, else -1: -{2,}[->ox], ={2,}[=>ox] or \.+-[>ox]?, greedy
function mfCloseAt(s, p) {
  const c = s[p];
  if (c !== '-' && c !== '=' && c !== '.') return -1; // before the run: a long run of any other character is not rescanned at each place (audit 37)
  let q = p;
  while (s[q] === c) q++;
  if (c === '.') return s[q] !== '-' ? -1 : q + 1 + (q + 1 < s.length && '>ox'.includes(s[q + 1]) ? 1 : 0);
  if (q - p >= 2 && q < s.length && '>ox'.includes(s[q])) return q + 1;
  return q - p >= 3 ? q : -1;
}
// a link at i: { arrow, text, pipe, end }, or null. The importer's LINK, with its text's close found by one scan: the
// first close after the text and outside quotes, a | in the text kept (audit 34)
function mfLink(s, i) {
  MF_PLAIN.lastIndex = i;
  let m = MF_PLAIN.exec(s), arrow, text, j;
  if (m) { arrow = m[1]; j = MF_PLAIN.lastIndex; } else {
    MF_OPEN.lastIndex = i;
    if (!(m = MF_OPEN.exec(s))) return null;
    const a = MF_OPEN.lastIndex, from = m.index + m[0].trimEnd().length; // the text starts at a; it may start in the spaces before
    let at = -1, end = -1;
    // the text, Mermaid's edgeText, holds any character, | too, up to the first close outside quotes (audit 34); a quote
    // with no partner is one character
    for (let p = a; p < s.length;) {
      if (s[p] === '"') { const q = s.indexOf('"', p + 1); p = q < 0 ? p + 1 : q + 1; continue; }
      if (p > a && (end = mfCloseAt(s, p)) >= 0) { at = p; break; }
      const c = s[p];
      if (c === '-' || c === '=' || c === '.') while (s[p] === c) p++; else p++; // no close starts inside a run that fails
    }
    if (at < 0 && a > from && s[a] !== '|' && (end = mfCloseAt(s, a)) >= 0) at = a; // text of spaces only
    if (at < 0) return null;
    text = s.slice(a, at); arrow = m[1] + s.slice(at, end); j = end;
  }
  MF_PIPE.lastIndex = j;
  const p = MF_PIPE.exec(s);
  return { arrow, text, pipe: p[1], end: MF_PIPE.lastIndex, raw: s.slice(i, MF_PIPE.lastIndex).trim() };
}

// @{ key: value, ... } at i (the @ itself): its fields and where it ends, or null when it is not closed
function mfFields(s, i) {
  const out = new Map();
  // full: val holds a character that is not blank, kept as it grows: a val.trim() at each quote cost val's length (audit 65)
  let k = i + 2, key = '', val = '', inKey = true, q = null, quoted = false, full = false, closed = false, wsFrom = -1;
  const put = () => { if (key.trim()) out.set(key.trim(), quoted ? val : val.trim()); key = ''; val = ''; inKey = true; quoted = false; full = false; closed = false; wsFrom = -1; };
  const add = c => { val += c; if (!full && /\S/.test(c)) full = true; };
  for (; k < s.length; k++) {
    const c = s[k];
    if (q) { if (c === '\\' && k + 1 < s.length) add(s[++k]); else if (c === q) { q = null; closed = true; wsFrom = -1; } else add(c); continue; }
    if (c === '}') { put(); return { fields: out, end: k + 1 }; }
    if (inKey) { if (c === ':') inKey = false; else if (c === ',') put(); else key += c; continue; }
    if (c === ',') put();
    else if ((c === '"' || c === "'") && !full) { q = c; quoted = true; closed = false; wsFrom = -1; val = ''; }
    else if (closed && /\s/.test(c)) { if (wsFrom < 0) wsFrom = k; }
    else { if (wsFrom >= 0) { val += s.slice(wsFrom, k); wsFrom = -1; } closed = false; add(c); }
  }
  return null;
}

// a node at i: { id, label, type, odd, fields, cls, end }, or null (the importer's fnode, with @{ } read too). find is
// the statement's indexOf, which remembers where each string was not found, so unclosed brackets cost one scan (R2)
function mfNode(s, i, find) {
  MF_NODE.lastIndex = i;
  const n = MF_NODE.exec(s);
  if (!n) return null;
  const out = { id: n[1], end: MF_NODE.lastIndex };
  i = out.end;
  for (const [o] of MF_BRACKETS) {
    if (!s.startsWith(o, i)) continue;
    const q = s[i + o.length] === '"' ? find('"', i + o.length + 1) : -1;
    let k = -1, c, type, odd; // of the closers this opener takes ([/ takes /] and \]), the nearest: [/a\] --> B[\b/] is two trapezoids
    for (const b of MF_BRACKETS) {
      const at = b[0] === o ? find(b[1], q >= 0 ? q + 1 : i + o.length) : -1;
      if (at > 0 && (k < 0 || at < k)) [k, , c, type, odd] = [at, ...b];
    }
    if (k > 0) { out.label = s.slice(i + o.length, k); out.type = type || 'flow.Process'; out.odd = type ? null : odd; i = k + c.length; break; }
  }
  if (out.label === undefined && s.startsWith('@{', i)) {
    const f = mfFields(s, i);
    if (f) { out.fields = f.fields; i = f.end; }
  }
  if (s.startsWith(':::', i)) {
    let k = i + 3;
    while (k < s.length && /[\p{L}\p{N}_-]/u.test(s[k])) k++;
    if (k > i + 3) { out.cls = s.slice(i + 3, k); i = k; }
  }
  out.end = i;
  return out;
}

// node groups (a & b) joined by links, or null: the importer's statement()
function mfStatement(s) {
  const groups = [], links = [], miss = new Map();
  let at = -1, brk = -1; // the next @ and the next character an edge id does not hold
  const find = (c, from) => {
    if (from >= (miss.get(c) ?? Infinity)) return -1;
    const k = s.indexOf(c, from);
    if (k < 0) miss.set(c, from);
    return k;
  };
  let i = 0;
  for (;;) {
    const grp = [];
    for (let n; (n = mfNode(s, i, find));) {
      grp.push(n); i = n.end;
      const amp = /\s*&/y; amp.lastIndex = i;
      if (!amp.exec(s)) break;
      i = amp.lastIndex;
    }
    if (!grp.length) return null;
    groups.push(grp);
    MF_WS.lastIndex = i; MF_WS.exec(s); const j = MF_WS.lastIndex;
    if (j === s.length) return { groups, links };
    if (at < j) { at = s.indexOf('@', j); if (at < 0) at = Infinity; }
    if (brk < j) { MF_BRK.lastIndex = j; brk = MF_BRK.exec(s) ? MF_BRK.lastIndex - 1 : Infinity; }
    const eid = at > j && at < brk && at + 1 < s.length && s[at + 1] !== '{' && s[at + 1] !== '"', lk = mfLink(s, eid ? at + 1 : i);
    if (!lk) return null;
    if (eid) lk.id = s.slice(j, at);
    links.push(lk); i = lk.end;
  }
}

// ; outside quotes and entity codes (#35;) ends a statement, as the importer splits a line
const MF_ENT = /#\w+;/y;
function mfSplit(line) {
  const out = [];
  let from = 0, q = false;
  for (let k = 0; k < line.length; k++) {
    if (line[k] === '"') q = !q;
    else if (line[k] === '#' && !q && ((MF_ENT.lastIndex = k), MF_ENT.test(line))) k = MF_ENT.lastIndex - 1;
    else if (line[k] === ';' && !q) { out.push(line.slice(from, k)); from = k + 1; }
  }
  out.push(line.slice(from));
  return out.map(x => x.trim());
}

function readMermaidFlowchart(text) {
  const report = [], say = mermaidSay(report);
  const empty = () => ({ model: { schemaVersion: 2, root: MF_VIEW, nodes: [], edges: [], views: [{ id: MF_VIEW, diagram: 'flowchart', direction: 'down', nodeIds: [] }] }, report });
  if (typeof text !== 'string') { say(1, 'skipped', 'the input is not text: nothing read'); return empty(); }
  if (text.length > MF_LIMIT) { say(1, 'skipped', `the input is ${text.length} characters, over the limit of ${MF_LIMIT}: nothing read`); return empty(); }
  text = mermaidScrub(text, say); // a raw character XML cannot hold as U+FFFD, said (audit 48)
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  let i = 0, title;

  // front matter: its title; Mermaid's configuration is not read
  while (i < lines.length && !lines[i].trim()) i++;
  if (lines[i] && lines[i].trim() === '---') {
    let j = i + 1;
    for (; j < lines.length && lines[j].trim() !== '---'; j++) {
      const l = lines[j];
      if (!l.trim() || l.trim().startsWith('#') || /^\s/.test(l)) continue;
      const c = l.indexOf(':'), key = (c < 0 ? l : l.slice(0, c)).trim(), val = c < 0 ? '' : l.slice(c + 1).trim();
      if (key === 'title') {
        const ft = mermaidFrontTitle(lines, j); // a comment after it is not the title (audit 24); over its lines (audit 25)
        title = ft.title;
        if (ft.rest) say(j + 1, 'skipped', `front matter title: ${ft.rest}, after the quoted title, is not read`);
        j = ft.end;
      } else say(j + 1, 'skipped', `front matter ${key}: Mermaid's configuration is not read`);
    }
    if (j >= lines.length) { say(i + 1, 'skipped', 'the front matter is never closed with ---: nothing read'); return empty(); }
    i = j + 1;
  }

  const nodes = new Map(), links = [], subs = [], closed = new Set(), edgeIds = new Set();
  let viewId, direction = 'down', started = false, hint = null, hintNo = 0, block = false, flows = 0, over = false, nsub = 0;
  const statement = (s, no) => {
    if (!s) return;
    const bad = code => say(no, 'approximated', mermaidBadChar(code));
    const sg = /^subgraph(?:\s+(?:([^\s["]+)\s*\[([^\]]*)\]|"(.+)"|(\S+)$|(.+))|$)/s.exec(s);
    if (sg) { // its id as the importer's ident(): the name when it is plain, else a slug of its title; Mermaid's subGraph<n>
      // for a bare one, and for a title with no id of its own that holds whitespace, which flowDb.addSubGraph takes for no id (audit 51)
      const label = mfText(sg[2] ?? sg[3] ?? sg[4] ?? sg[5] ?? '', undefined, bad), raw = (sg[1] ?? sg[4] ?? label).trim();
      const none = s === 'subgraph' || (sg[1] == null && /\s/.test(sg[3] ?? sg[5] ?? ''));
      subs.push({ id: none ? `subGraph${nsub}` : /^[\p{L}\p{N}_.-]+$/u.test(raw) ? raw : raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'x', no });
      nsub++;
      say(no, 'skipped', `subgraph ${subs.at(-1).id}: the group is not read, the nodes in it are`);
      return;
    }
    if (s === 'end') { if (subs.length) closed.add(subs.pop().id); else say(no, 'skipped', 'an end that closes no subgraph'); return; }
    const quiet = MF_QUIET.exec(s);
    if (quiet) {
      const w = quiet[1];
      if (w === 'direction') {
        const d = s.slice(9).trim().toUpperCase();
        if (subs.length) say(no, 'approximated', `direction ${d} inside a subgraph is not kept: the view has one direction`);
        else say(no, 'skipped', `direction ${d} outside a subgraph is not read: the header gives the view's direction`);
      } else if (w === 'accTitle' || w === 'accDescr') {
        say(no, 'skipped', `${w}: accessibility text is not read`);
        if (w === 'accDescr' && /^accDescr\s*\{/.test(s) && !s.includes('}')) block = true;
      } else say(no, 'skipped', `${mfClip(s)}: styles and interaction are not read`);
      return;
    }
    const p = mfStatement(s);
    if (!p) { say(no, 'skipped', `not read: ${mfClip(s)}`); return; }
    if (p.groups.length === 1 && p.groups[0].length === 1 && edgeIds.has(p.groups[0][0].id) && p.groups[0][0].fields) { // e1@{ animate: true }
      // each field named for what it is: animate and animation are its animation, curve and the rest by their key (audit 18)
      const { id, fields } = p.groups[0][0], keys = [...fields.keys()];
      if (keys.some(k => k === 'animate' || k === 'animation')) say(no, 'skipped', `${id}@{ ... }: a link's animation is not read`);
      for (const k of keys) if (k !== 'animate' && k !== 'animation') say(no, 'skipped', `${id}: ${k} is not read`);
      return;
    }
    for (const n of p.groups.flat()) {
      let rec = nodes.get(n.id);
      if (!rec) { rec = { name: n.id, no, label: n.id, type: 'flow.Process' }; nodes.set(n.id, rec); }
      if (hint != null && !p.links.length && rec.hint === undefined) { rec.hint = hint; rec.hintNo = no; hint = null; }
      if (n.cls) say(no, 'skipped', `${n.id}:::${n.cls}: a style class is not read`);
      if (n.label !== undefined) {
        rec.label = mfText(n.label, () => say(no, 'approximated', `${n.id}: a Markdown string is read as plain text`), bad); rec.type = n.type;
        if (n.odd) say(no, 'approximated', `${n.id}: ${n.odd} is read as a process`);
      } else if (n.fields) {
        for (const [k, v] of n.fields) {
          if (k === 'label') rec.label = mfText(v, () => say(no, 'approximated', `${n.id}: a Markdown string is read as plain text`), bad);
          else if (k === 'shape') {
            const t = MF_SHAPES[v];
            rec.type = t || 'flow.Process';
            if (!t) say(no, 'approximated', `${n.id}: shape ${v} is read as a process`);
          } else say(no, 'skipped', `${n.id}: ${k} is not read`);
        }
      }
    }
    p.links.forEach((lk, k) => {
      const arrow = lk.arrow;
      if (arrow.startsWith('~')) { say(no, 'skipped', `${p.groups[k].map(n => n.id).join(' & ')} ~~~ ${p.groups[k + 1].map(n => n.id).join(' & ')}: an invisible link is not read`); return; }
      if (lk.id) edgeIds.add(lk.id);
      const md = () => say(no, 'approximated', `${p.groups[k].map(n => n.id).join(' & ')} -> ${p.groups[k + 1].map(n => n.id).join(' & ')}: a Markdown string is read as plain text`); // audit 25
      const label = lk.pipe !== undefined ? mfText(lk.pipe, md, bad) : lk.text !== undefined ? mfText(lk.text, md, bad) : undefined, head = arrow.at(-1), tail = arrow[0];
      // as in Mermaid, a link is two only when its start matches its end (< with >, o with o, x with x); another start is
      // not drawn there, and is said (audit 62)
      const two = tail === '<' ? head === '>' : 'ox'.includes(tail) && tail === head;
      const how = [...(arrow.includes('.') ? ['dotted'] : []), ...(arrow.includes('=') ? ['thick'] : []), ...('>ox'.includes(head) ? [] : ['no arrowhead']),
        ...(head === 'o' ? ['a circle end'] : []), ...(head === 'x' ? ['a cross end'] : []), ...(two ? ['an arrowhead at each end'] : []),
        ...('<ox'.includes(tail) && !two ? [`the ${tail} at its start is not drawn, as in Mermaid`] : [])];
      for (const a of p.groups[k]) for (const b of p.groups[k + 1]) {
        if (flows >= MF_FLOWS) { if (!over) { over = true; say(no, 'skipped', `over ${MF_FLOWS} links: the rest are not read`); } return; }
        flows++;
        if (how.length) say(no, 'approximated', `${a.id} ${lk.raw} ${b.id}: ${how.join(', ')}: read as ${two ? 'two flows' : 'a flow'}`);
        links.push({ from: a.id, to: b.id, label, no, hint: hint ?? lk.id, eid: hint == null && lk.id != null }); hint = null;
        if (two) links.push({ from: b.id, to: a.id, label, no });
      }
    });
  };
  // a hint applies to the statement directly below it; one that statement does not take is reported, not carried on
  const unused = () => { if (hint != null) say(hintNo, 'skipped', `%% id: ${hint}: the statement below it takes no id from it`); hint = null; };

  // a quoted label over several lines (Mermaid's lexer allows it) is one line: its close is the next line with an odd count
  // of quotes; none, it is left as it is. Joined in place, the later lines left empty, so the scan is linear. A %% comment
  // line between is taken out, as Mermaid does before it reads, its quotes not counted, and said (audit 51)
  const odd = l => !mermaidComment(l) && (l.split('"').length - 1) % 2 === 1;
  for (let k = i; k < lines.length; k++) {
    if (lines[k].trimStart().startsWith('%%') || !odd(lines[k])) continue;
    let j = k + 1;
    while (j < lines.length && !odd(lines[j])) j++;
    if (j === lines.length) break; // no later line has an odd count
    const { kept, cut } = mermaidUncomment(lines.slice(k + 1, j + 1));
    if (cut >= 0) say(k + 2 + cut, 'approximated', MERMAID_IN_STRING);
    lines[k] = [lines[k], ...kept].map(l => l.trim()).join('\n');
    lines.fill('', k + 1, j + 1);
    k = j;
  }
  for (; i < lines.length; i++) {
    const no = i + 1, s = lines[i].trim();
    if (!s) continue;
    if (block) { if (s.includes('}')) block = false; continue; } // inside accDescr { ... }
    if (s.startsWith('%%')) {
      const c = s.slice(2).trim();
      if (c.startsWith('{')) {
        say(no, 'skipped', 'a %%{init}%% directive: Mermaid\'s configuration is not read');
        if (!s.includes('}%%')) while (i + 1 < lines.length && !lines[++i].includes('}%%')); // over several lines: to its }%%
      } else if (/^id:\s*$/.test(c)) say(no, 'skipped', `%% ${c} holds no id: not read`); // a blank hint is none (audit 19)
      else if (c.startsWith('id:')) { unused(); hint = c.slice(3).trim(); hintNo = no; }
      continue;
    }
    if (!started) {
      const h = /^(flowchart-elk|flowchart|graph)(?![\w-])\s*(TB|TD|BT|RL|LR)?\s*;?/.exec(s);
      if (!h) { say(no, 'skipped', 'not a Mermaid flowchart: nothing read'); return empty(); }
      started = true; viewId = hint; hint = null;
      if (viewId != null && mfId(viewId) !== viewId) { say(no, 'approximated', `%% id: ${viewId}: an id holds no "->", so the view is ${mfId(viewId)}`); viewId = mfId(viewId); }
      const d = h[2];
      if (d === 'LR') direction = 'right';
      else if (d === 'BT' || d === 'RL') { direction = d === 'BT' ? 'down' : 'right'; say(no, 'approximated', `direction ${d} is drawn ${direction === 'down' ? 'top to bottom' : 'left to right'}`); }
      for (const x of mfSplit(s.slice(h[0].length))) { statement(x, no); unused(); }
      continue;
    }
    for (const x of mfSplit(s)) { statement(x, no); unused(); }
  }
  unused();
  if (!started) { say(1, 'skipped', 'not a Mermaid flowchart: nothing read'); return empty(); }
  for (const sg of subs) say(sg.no, 'approximated', `subgraph ${sg.id} is never closed: read to the end`);

  // ids: nodes by their names first, a subgraph's id naming none (the importer's box); then the links in order
  const used = new Set(), next = new Map();
  const take = (h, base, no, what, how = '%% id:') => {
    if (h != null && h !== '') {
      const t = mfId(h);
      if (t !== h) say(no, 'approximated', `${how} ${h}: an id holds no "->", so it is ${t}`);
      if (!used.has(t)) { used.add(t); return t; }
      const id = mfFree(used, next, base); used.add(id);
      say(no, 'approximated', `${how} ${t} is taken, so ${what} is ${id}`);
      return id;
    }
    const id = mfFree(used, next, base); used.add(id);
    return id;
  };
  const out = [], idOf = new Map();
  for (const rec of nodes.values()) {
    if (closed.has(rec.name)) continue;
    const id = take(rec.hint, rec.name, rec.hintNo ?? rec.no, `node ${rec.name}`);
    if (rec.hint == null && id !== rec.name) say(rec.no, 'approximated', `node ${rec.name}: its name is another's id, so it is ${id}`);
    idOf.set(rec.name, id);
    out.push({ id, type: rec.type, label: rec.label });
  }
  const edges = [];
  for (const l of links) {
    const bad = [l.from, l.to].find(x => !idOf.has(x));
    if (bad) { say(l.no, 'skipped', `${l.from} --> ${l.to}: ${bad} is a subgraph, which is not read`); continue; }
    const from = idOf.get(l.from), to = idOf.get(l.to);
    const e = { id: take(l.hint, mfId(`${from}-${to}`), l.no, `${l.from} --> ${l.to}`, l.eid ? 'the edge id' : undefined), type: 'flow.Flow', from, to };
    if (l.label !== undefined) e.label = l.label;
    edges.push(e);
  }
  const view = { id: viewId || MF_VIEW, diagram: 'flowchart', ...(title ? { title } : {}), direction, nodeIds: out.map(n => n.id) };
  mermaidSort(report); // by line, stable: one line's items keep their order
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: view.id, nodes: out, edges, views: [view] }, report };
}

function writeMermaidFlowchart(model, viewId) { // it never throws: what a host built that breaks it is said in one comment
  try { return mermaidNoDirective(mfWrite(model, viewId)); } catch (e) {
    let why = '(unreadable)';
    try { why = mermaidTxt(e && e.message || e).split('\n')[0]; } catch { try { why = mermaidTxt(e).split('\n')[0]; } catch {} }
    return mermaidNoDirective(`%% not written: the model (${why})\n`);
  }
}

function mfWrite(model, viewId) {
  // the model as validate() reads it: a value String() throws on (JSON's {"toString":1}) left out (audit 23)
  model = unreadable(model).model;
  const m = model && typeof model === 'object' ? model : {}, arr = x => (Array.isArray(x) ? x : []), isObj = x => !!x && typeof x === 'object';
  // text of any value: an object whose toString is no function (JSON's {"toString":1}) gives its tag, not a throw (audit 23)
  const txt = mermaidTxt;
  const flat = s => txt(s).replace(/\r\n|\r|\n/g, '\\n').replace(/[\u2028\u2029\u0085\v\f]/g, ' '), has = x => x != null && x !== '', str = x => typeof x === 'string';
  const views = arr(m.views).filter(isObj);
  const isMap = v => v.diagram == null || v.diagram === 'map';
  const view = viewId != null ? views.find(v => v.id === viewId) : views.find(v => v.diagram === 'flowchart') || views.find(isMap);
  if (viewId != null && !view) return `%% not written: view ${flat(viewId)}, which the model does not have\n`;
  if (!view) return '%% not written: the model, which has no flowchart view\n';
  if (isMap(view)) return mfWriteMap(m, view);
  if (view.diagram !== 'flowchart') return `%% not written: view ${flat(view.id)}, a ${flat(mermaidSaid(view.diagram))} view, not a flowchart one\n`;
  // text, always quoted: Mermaid's own characters as entity codes, a line break as <br>, a space at either end as an
  // entity, which the reader's trim keeps; # first, so no other text reads as a code
  const ent = c => `#${c.codePointAt(0)};`;
  const enc = s => `"${String(s).replace(/[#"%|;<>\\`\r]/g, ent).replace(/\n/g, '<br>').replace(/^\s|\s$/g, ent)}"`; // \r too, so it reads back
  const okId = id => str(id) && id !== '' && id.trim() === id && !/[\r\n\u0085\v\f]/.test(id) && !id.includes('->') && mermaidHintOk(id); // a hint keeps it
  const out = [], notWritten = [], skip = x => notWritten.push(`${flat(x.id)} (${flat(x.type)})`), lose = (id, what) => notWritten.push(`${flat(id)}: ${flat(what)}`);
  // the title as text (a number or true too, audit 23), as it is only when YAML reads it as text: a letter first, and
  // not one of YAML's null or boolean words; a title that is no text is not written
  const word = x => ['string', 'number', 'boolean'].includes(typeof x) ? String(x) : '', title = word(view.title) || word(m.title);
  const yamlText = t => /^\p{L}[\p{L}\p{N} _.,()-]*$/u.test(t) && !t.endsWith(' ') && !/^(null|true|false|yes|no|on|off|y|n)$/i.test(t) ? t : mermaidYamlJson(t);
  if (title) out.push('---', `title: ${yamlText(title)}`, '---');
  if (view.id != null && view.id !== MF_VIEW) { if (!okId(view.id)) lose(view.id, "the view's id, which a hint cannot carry"); else out.push(`%% id: ${view.id}`); }
  out.push(`flowchart ${view.direction == null || view.direction === 'down' ? 'TD' : 'LR'}`); // the layout's rule: else drawn right

  const byId = new Map();
  for (const n of arr(m.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n); // a card the view alone holds (view.nodes), written as a model one (audit 22)
  const nodes = [], shown = new Set(), seenBlank = new Set();
  for (const id of arr(view.nodeIds)) {
    const n = byId.get(id);
    if (!n || (str(id) && id !== '' ? shown.has(id) : seenBlank.has(id))) continue;
    if (str(id) && id !== '') shown.add(id); else seenBlank.add(id);
    // a node of no type (or ""), which the flowchart draws as a process (fcNode, audit 42), is written as one, and said (audit 43)
    const untyped = n.type == null || n.type === '';
    if (okId(n.id) && (untyped || MF_WRITE[n.type])) { nodes.push(n); if (untyped) lose(n.id, 'no type, written as a process (flow.Process)'); } else skip(n);
  }
  // names: an id Mermaid and the reader read as one name, else one made of it (and its id as a hint)
  const safe = id => MF_NAME.test(id) && !MF_WORDS.test(id);
  const names = new Map(), taken = new Set(nodes.map(n => n.id).filter(safe));
  for (const n of nodes) {
    if (safe(n.id)) { names.set(n.id, n.id); continue; }
    let base = n.id.replace(/[^\p{L}\p{N}_$]+/gu, '_').replace(/^_+|_+$/g, ''), name, k = 1;
    if (!safe(base)) base = 'N_' + base;
    for (name = base; taken.has(name); name = `${base}_${++k}`);
    taken.add(name); names.set(n.id, name);
  }
  for (const n of nodes) {
    const w = MF_WRITE[n.type == null || n.type === '' ? 'flow.Process' : n.type], name = names.get(n.id);
    const lab = mermaidText(n.label); // a number or true as its text (audit 31)
    if (!str(lab)) lose(n.id, has(lab) ? 'its label, which is not text' : 'no label, read as an empty one');
    const label = enc(str(lab) ? lab : '');
    out.push(...(name !== n.id ? [`  %% id: ${n.id}`] : []), `  ${name}${typeof w === 'string' ? `@{ shape: ${w}, label: ${label} }` : w[0] + label + w[1]}`);
    for (const k of Object.keys(n)) if (!['id', 'type', 'label'].includes(k)) lose(n.id, k === 'props' || k === 'ext' ? `its ${k}` : `property ${k}`);
  }
  // the flows, each with its id when the reader would derive another (it derives them in this order, after the nodes)
  const isNode = new Set(nodes.map(n => n.id)), used = new Set(isNode), next = new Map();
  // the flows the view draws: its own list (ids, or flows written inline), else every flow (as fcIndex chooses them)
  const byEdge = new Map();
  for (const x of arr(m.edges)) if (isObj(x) && str(x.id) && x.id !== '' && !byEdge.has(x.id)) byEdge.set(x.id, x);
  const listed = Array.isArray(view.edges);
  const flows = listed ? view.edges.map(x => (typeof x === 'string' ? byEdge.get(x) : x)) : arr(m.edges);
  const seenObjs = new Set(), seenIds = new Set();
  for (const e of flows) {
    if (!isObj(e)) continue;
    if (listed) {
      if (seenObjs.has(e)) continue;
      seenObjs.add(e);
    }
    if (!listed && !(shown.has(e.from) || shown.has(e.to))) { if (str(e.id) && e.id !== '') seenIds.add(e.id); continue; }
    if (str(e.id) && e.id !== '') {
      if (seenIds.has(e.id)) { skip(e); continue; }
      seenIds.add(e.id);
    }
    if (e.type !== 'flow.Flow' || !isNode.has(e.from) || !isNode.has(e.to) || !okId(e.id) || used.has(e.id)) { skip(e); continue; }
    const d = mfFree(used, next, mfId(`${e.from}-${e.to}`));
    used.add(e.id);
    const el = mermaidText(e.label);
    if (has(el) && !str(el)) lose(e.id, 'its label, which is not text');
    out.push(...(d !== e.id ? [`  %% id: ${e.id}`] : []), `  ${names.get(e.from)} -->${str(el) ? `|${enc(el)}|` : ''} ${names.get(e.to)}`);
    for (const k of Object.keys(e)) if (!['id', 'type', 'from', 'to', 'label'].includes(k)) lose(e.id, k === 'props' || k === 'ext' ? `its ${k}` : `property ${k}`);
  }
  for (const x of notWritten) out.push(`  %% not written: ${x}`);
  // unindented when indented text would be over the reader's own limit; text still over it cannot be read again, and
  // says so in its last line, as the class, state and sequence writers do (audit 26)
  const text = mermaidNoDirective(out.join('\n') + '\n'), t = text.length > MF_LIMIT ? text.replace(/^[ \t]+/gm, '') : text;
  return t.length > MF_LIMIT ? t + `%% not written: text the reader reads back: this is ${t.length} characters, over its limit of ${MF_LIMIT}\n` : t;
}

/* A map view as a flowchart (the map importer's model, umlimator_import.py flowchart(), read back by it): each card in the
   Mermaid shape it came from (props.mermaidShape), else its own (a hexagon, a database's cylinder, a document), else a box;
   each box a subgraph, nested by parent, with the cards it holds first; each line with its label, dotted when its style is
   async or dashed, thick at weight 2 or more. What Mermaid cannot carry is named in %% not written: lines */
const MF_MAP_SHAPES = mfTable({ 'double-circle': ['(((', ')))'], stadium: ['([', '])'], subroutine: ['[[', ']]'], cylinder: ['[(', ')]'], circle: ['((', '))'],
  hexagon: ['{{', '}}'], 'lean-right': ['[/', '/]'], trapezoid: ['[/', '\\]'], 'lean-left': ['[\\', '\\]'], 'inv-trapezoid': ['[\\', '/]'], ellipse: ['(-', '-)'],
  rounded: ['(', ')'], diamond: ['{', '}'], asymmetric: ['>', ']'], rect: ['[', ']'] });
const MF_MAP_KEEP = new Set(['id', 'label', 'kind', 'shape', 'props']);
function mfWriteMap(m, view) {
  const arr = x => (Array.isArray(x) ? x : []), isObj = x => !!x && typeof x === 'object' && !Array.isArray(x), str = x => typeof x === 'string';
  const flat = s => mermaidTxt(s).replace(/\r\n|\r|\n/g, '\\n').replace(/[\u2028\u2029\u0085\v\f]/g, ' '), ent = c => `#${c.codePointAt(0)};`;
  const enc = s => `"${String(s).replace(/[#"%|;<>\\`\r]/g, ent).replace(/\n/g, '<br>').replace(/^\s|\s$/g, ent)}"`;
  const out = [], lost = [], lose = (id, what) => lost.push(`${flat(id)}: ${what}`);
  // the title, as the typed writer writes it (the view's, else the model's)
  const word = x => ['string', 'number', 'boolean'].includes(typeof x) ? String(x) : '', title = word(view.title) || word(m.title);
  const yamlText = t => /^\p{L}[\p{L}\p{N} _.,()-]*$/u.test(t) && !t.endsWith(' ') && !/^(null|true|false|yes|no|on|off|y|n)$/i.test(t) ? t : mermaidYamlJson(t);
  if (title) out.push('---', `title: ${yamlText(title)}`, '---');
  // an id a hint keeps whole: one line, no space at either end, no "->", no directive (as the typed writer's okId)
  const okId = id => str(id) && id !== '' && id.trim() === id && !/[\r\n\u0085\v\f]/.test(id) && !id.includes('->') && mermaidHintOk(id);
  if (view.id != null && view.id !== MF_VIEW && str(view.id)) { if (okId(view.id)) out.push(`%% id: ${view.id}`); else lose(view.id, "the view's id, which a hint cannot carry"); }
  out.push(`flowchart ${view.direction === 'down' ? 'TD' : 'LR'}`);
  const byId = new Map(), dropped = new Set();
  for (const n of [...arr(m.nodes), ...arr(view.nodes)]) if (isObj(n) && str(n.id) && n.id !== '' && !byId.has(n.id) && !dropped.has(n.id)) { if (okId(n.id)) byId.set(n.id, n); else { dropped.add(n.id); lose(n.id, 'its id, which a hint cannot carry: not written'); } }
  const shown = [...new Set(arr(view.nodeIds).filter(id => byId.has(id)))];
  // names Mermaid reads as one: the id when it is one, else one made of it, with its id as a hint
  const safe = id => MF_NAME.test(id) && !MF_WORDS.test(id), names = new Map(), taken = new Set(shown.filter(safe));
  const nameOf = id => { if (names.has(id)) return names.get(id); let base = String(id).replace(/[^\p{L}\p{N}_$]+/gu, '_').replace(/^_+|_+$/g, ''), k = 1, name;
    if (!safe(base)) base = 'N_' + base; if (safe(id)) name = id; else { for (name = base; taken.has(name); name = `${base}_${++k}`); taken.add(name); } names.set(id, name); return name; };
  const hint = id => (nameOf(id) !== id ? [`%% id: ${id}`] : []);
  const card = (n, pad) => {
    if (isObj(view.nodeOverrides) && isObj(view.nodeOverrides[n.id])) n = { ...n, ...view.nodeOverrides[n.id], id: n.id }; // the view's own label, as the page draws it
    const ms = isObj(n.props) && str(n.props.mermaidShape) ? n.props.mermaidShape : null, sh = String(n.shape ?? '').toLowerCase(), k = String(n.kind ?? '').toLowerCase();
    const [o, c] = MF_MAP_SHAPES[ms] || (sh === 'hexagon' ? MF_MAP_SHAPES.hexagon : sh === 'cylinder' || ['database', 'db', 'store', 'storage', 'cache', 'table', 'data'].includes(k) ? MF_MAP_SHAPES.cylinder : MF_MAP_SHAPES.rect);
    const doc = !ms && sh === 'document', label = mermaidText(n.label ?? n.id);
    if (sh && !['hexagon', 'cylinder', 'document', 'box'].includes(sh) && !ms) lose(n.id, `shape ${flat(sh)}, which Mermaid has no shape for`);
    for (const f of Object.keys(n)) if (!MF_MAP_KEEP.has(f)) lose(n.id, `property ${flat(f)}`);
    return [...hint(n.id).map(h => pad + h), `${pad}${nameOf(n.id)}${doc ? `@{ shape: doc, label: ${enc(str(label) ? label : '')} }` : o + enc(str(label) ? label : '') + c}`];
  };
  // boxes: each card in the deepest box that lists it (the first of those), a box under its parent; a box that holds no
  // card is not drawn
  const boxes = arr(view.containers).filter(b => isObj(b) && str(b.id) && b.id !== '' && (okId(b.id) || (lose(b.id, 'its id, which a hint cannot carry: not written'), false))), boxOf = new Map(), kids = new Map();
  const known = new Set(boxes.map(b => b.id)), up = b => (known.has(b.parent) && b.parent !== b.id ? b.parent : null);
  const byBox = new Map(boxes.map(b => [b.id, b])), depth = b => { let d = 0; for (const on = new Set([b.id]); up(b) && !on.has(up(b)); d++) { on.add(up(b)); b = byBox.get(up(b)); } return d; };
  const deep = new Map(); for (const b of boxes) { const d = depth(b);
    for (const id of arr(b.nodeIds)) if (shown.includes(id) && (!boxOf.has(id) || d > deep.get(id))) { boxOf.set(id, b.id); deep.set(id, d); } }
  for (const b of boxes) { const p = up(b); if (!kids.has(p)) kids.set(p, []); kids.get(p).push(b); }
  const holds = new Map(); const full = b => { if (holds.has(b.id)) return holds.get(b.id); holds.set(b.id, false);
    const r = shown.some(id => boxOf.get(id) === b.id) || (kids.get(b.id) || []).some(full); holds.set(b.id, r); return r; };
  // every card first, in the view's order (so a reader meets them in it), then each box naming its cards: Mermaid, and the
  // importer, put a card in the subgraph that names it
  for (const id of shown) out.push(...card(byId.get(id), '  '));
  const seen = new Set(), sub = (b, pad) => { if (seen.has(b.id) || !full(b)) return; seen.add(b.id);
    out.push(...hint(b.id).map(h => pad + h), `${pad}subgraph ${nameOf(b.id)} [${enc(mermaidText(b.label ?? b.id))}]`);
    for (const id of shown) if (boxOf.get(id) === b.id) out.push(`${pad}  ${nameOf(id)}`);
    for (const k of kids.get(b.id) || []) sub(k, pad + '  ');
    out.push(`${pad}end`); };
  for (const b of kids.get(null) || []) sub(b, '  ');
  for (const b of boxes) if (!seen.has(b.id) && full(b)) sub(b, '  '); // a parent loop: at the top
  // the lines the view draws: its list, else every model line between its cards and boxes
  const ends = new Set([...shown, ...boxes.filter(full).map(b => b.id)]), byEdge = new Map(arr(m.edges).filter(e => isObj(e) && str(e.id)).map(e => [e.id, e]));
  const lines = Array.isArray(view.edges) ? view.edges.map(e => (str(e) ? byEdge.get(e) : e)) : arr(m.edges);
  for (const e of lines) {
    if (!isObj(e) || !ends.has(e.from) || !ends.has(e.to)) continue;
    const st = String(e.style ?? '').toLowerCase(), dotted = st === 'async' || st === 'dashed', thick = Number(e.weight) >= 2, label = mermaidText(e.label);
    const arrow = dotted ? '-.->' : thick ? '==>' : '-->';
    if (dotted && thick) lose(e.id ?? `${e.from}-${e.to}`, 'its weight, as a dotted line');
    if (st && !dotted) lose(e.id ?? `${e.from}-${e.to}`, `style ${flat(st)}`);
    for (const f of Object.keys(e)) if (!['id', 'from', 'to', 'label', 'style', 'weight'].includes(f)) lose(e.id ?? `${e.from}-${e.to}`, `property ${flat(f)}`);
    out.push(`  ${nameOf(e.from)} ${arrow}${str(label) && label !== '' ? `|${enc(label)}|` : ''} ${nameOf(e.to)}`);
  }
  for (const x of lost) out.push(`  %% not written: ${x}`);
  return mermaidNoDirective(out.join('\n') + '\n');
}
/* ---------- Mermaid requirementDiagram: a reader and a writer (notes/milestone-3.md §12, M3.6; risks.md R1 to R4, R7) ----------
   Written against Mermaid 12.3.0's requirement diagram page (docs/syntax/requirementDiagram.md, read 14 Nov 2026), as the
   other readers are against theirs. Internal: the CLI (`umlimator.py import`) imports this file through Node; a host gets it
   once the registry is public. Its helpers are its own (mq...), since the readers share one scope in lib/umlimator-all.js.

   readMermaidRequirement(text) -> { model, report }: a version-2 model with one `sysml.requirement` view, `requirements`,
   listing every element, in model.md row 16's vocabulary, and a report of what was not read as written, each item { line,
   status, message }, status `skipped` or `approximated` (R1). The reader is hand-written and linear, one pass over the
   lines and no regular expression with nested repetition, and refuses text over MQ_LIMIT characters (R2). Ids come from
   the source's names (R3): the name itself when it is an id (letters, digits, _ . -), else a slug of it; when that is taken,
   the next free of base-2, base-3 ...; a relationship <from>-<kind>-<to>. `%% id: <id>` above a definition, a relationship
   or `requirementDiagram` gives that element (or the view) its id instead, before any id is derived; `%% name: <JSON>` and
   `%% text: <JSON>` above a definition give its label and its text, which Mermaid's quotes cannot hold whole. The comments
   are untrusted: a bad one is reported and not applied. Every lookup table is a Map or a Set, so `__proto__` and
   `constructor` are ordinary names. It never throws.

   writeMermaidRequirement(model, viewId?) -> text: one sysml.requirement view as Mermaid. What Mermaid cannot carry is kept
   in the comments above, and what the subset leaves out is named as `%% not written: <id> (<type>)` or `%% not written:
   <id>: <what>` (a comment and its link, a package, a parent that is not written, a relationship or a containment whose
   ends the reader refuses, audit 34, a containment that would close a cycle, audit 35).

   How the requirement diagram maps onto Mermaid's text, both ways (§12.1):
   - `requirement name { id: …, text: …, risk: …, verifymethod: … }` and its five other kinds a sysml.Requirement, a kind
     other than `requirement` stored as its stereotype; risk and verify method lowercased when they are Mermaid's words,
     else kept as written and reported;
   - `element name { type: …, docref: … }` a sysml.TestCase when its type starts `test` (case ignored), else a sysml.Block;
     the type (but Block and TestCase) and docref kept under ext.mermaid, reported once;
   - `a - contains -> b` (or `b <- contains - a`) b's parent a; a second container, or one that would close a cycle (one
     colouring pass after reading), skipped; the six other relationships edges from the arrow's tail to its head, skipped
     when their ends break the requirement type's errors (notes/milestone-3.md §6.3), so an import passes check.mjs but for
     one: a copy between requirements whose texts differ is read as written, reported, and left to check's copy-text error;
   - `direction TB` down, `LR` right (none: unset, Mermaid's TB); BT and RL approximated; styling skipped, once per kind;
     quoted names and text kept as written, Markdown and all (reported once), but for Mermaid's entity codes (#quot; #lt;
     #gt; #amp; #35;), which a name or a field's value reads as their characters, as Mermaid draws them and the other
     Mermaid readers read them (audit 48); a code naming a character XML cannot hold is U+FFFD, said. The writer writes a #
     that would read as a code as #35;. */
const MQ_LIMIT = 1 << 20; // characters; a requirement diagram a person writes is a few kilobytes
const MQ_VIEW = 'requirements'; // the view's id when the source does not name it
const MQ_DIAGRAM = 'sysml.requirement';
const MQ_KINDS = new Map(['requirement', 'functionalRequirement', 'interfaceRequirement', 'performanceRequirement', 'physicalRequirement', 'designConstraint'].map(k => [k.toLowerCase(), k]));
const MQ_TYPE = new Map([['contains', ''], ['copies', 'sysml.Copy'], ['derives', 'sysml.DeriveReqt'], ['satisfies', 'sysml.Satisfy'], ['verifies', 'sysml.Verify'], ['refines', 'sysml.Refine'], ['traces', 'sysml.Trace']]);
const MQ_WORD = new Map([...MQ_TYPE].filter(([, t]) => t).map(([w, t]) => [t, w])); // the writer's word for each edge type
const MQ_FIELDS = { requirement: ['id', 'text', 'risk', 'verifymethod'], element: ['type', 'docref'] };
const MQ_RISK = ['low', 'medium', 'high'], MQ_METHOD = ['analysis', 'inspection', 'test', 'demonstration'];
const MQ_SHOWN = ['sysml.Requirement', 'sysml.Block', 'sysml.TestCase'];
// the words of Mermaid's grammar: the writer writes no bare name that is one
const MQ_WORDS = new Set([...MQ_KINDS.keys(), ...MQ_TYPE.keys(), ...MQ_FIELDS.requirement, ...MQ_FIELDS.element, ...MQ_RISK, ...MQ_METHOD,
  'element', 'style', 'classdef', 'class', 'direction', 'requirementdiagram', 'acctitle', 'accdescr']);
// the rules of notes/milestone-3.md §6.3 a relationship's ends can break as errors: its word, the rule, what it says, the test
const MQ_REQ = r => r.kind === 'requirement';
const MQ_RULE = new Map([['derives', ['derive-ends', 'a deriveReqt runs from a requirement to a requirement', (a, b) => MQ_REQ(a) && MQ_REQ(b)]],
  ['copies', ['copy-ends', 'a copy runs from a requirement to a requirement', (a, b) => MQ_REQ(a) && MQ_REQ(b)]],
  ['satisfies', ['satisfy-ends', 'a satisfy runs to a requirement', (a, b) => MQ_REQ(b)]], ['verifies', ['verify-ends', 'a verify runs to a requirement', (a, b) => MQ_REQ(b)]],
  ['contains', ['requirement-nested', 'what a requirement contains is a requirement', (a, b) => !MQ_REQ(a) || MQ_REQ(b)]]]);
const mqSkip = (s, k) => { while (k < s.length && (s[k] === ' ' || s[k] === '\t')) k++; return k; };
const mqShort = mermaidClip;
const mqMarkdown = s => /\*\*|__|`|(?:^|\s)[*_]\S/.test(s); // emphasis or code: reported once, kept as written
// Mermaid's entity codes in a name or a field's value as their characters; a code naming none XML holds as U+FFFD, bad(code) told
const MQ_CODE = /#(quot|lt|gt|amp|\d{1,6});/g;
const mqText = (s, bad) => s.replace(MQ_CODE, (all, e) => ({ quot: '"', lt: '<', gt: '>', amp: '&' })[e] ?? mermaidChar(Number(e), all, bad));
// a # the reader would read as the start of a code, written as #35; (audit 48), and the "%" that opens "%%{" as #37;, so no
// text holds a %%{...}%% directive, which Mermaid reads anywhere in the file (a "%%" at a line's start is refused above)
const mqCode = s => s.replace(/#(?=(?:quot|lt|gt|amp|\d{1,6});)/g, '#35;').replace(/%(?=%\{)/g, '#37;');
// a %% name: or %% text: hint's JSON string, its "%%{" written %\u0025{ (JSON reads it back), so it holds no directive
const mqJson = s => JSON.stringify(s).replace(/%(?=%\{)/g, '\\u0025');
// the id a name gives: the name when it is one, else a slug of it
const mqWant = name => (/^[\p{L}\p{N}_.-]+$/u.test(name) ? name : trimDash(name.replace(/[^\p{L}\p{N}_.-]+/gu, '-')) || 'element');
// a name Mermaid reads bare: a word of letters, digits, _ and ., not one of its grammar's
const mqBare = name => /^\w[\w.]*$/.test(name) && !MQ_WORDS.has(name.toLowerCase());

// the first of base, base-2, base-3 ... not in used, resuming where the last ask for base stopped (R2)
function mqFree(used, next, base) {
  let k = next.get(base) || 1, id = k > 1 ? `${base}-${k}` : base;
  while (used.has(id)) id = `${base}-${++k}`;
  next.set(base, k);
  return id;
}

// a name at k: "in quotes" (not empty), or bare up to one of { < > - = or ::: (Mermaid's unqString), trimmed: { text, end,
// quoted }, its text through decode (its entity codes read) when one is given
function mqName(s, k, decode = x => x) {
  if (s[k] === '"') { const e = s.indexOf('"', k + 1); return e > k + 1 ? { text: decode(s.slice(k + 1, e)), end: e + 1, quoted: true } : null; }
  let e = k;
  while (e < s.length && !'{<>-='.includes(s[e]) && !(s[e] === ':' && s.startsWith(':::', e))) e++;
  const t = s.slice(k, e).trim();
  return t ? { text: decode(t), end: e } : null;
}

function readMermaidRequirement(text) {
  const report = [], say = mermaidSay(report);
  const empty = () => ({ model: { schemaVersion: 2, root: MQ_VIEW, nodes: [], edges: [], views: [{ id: MQ_VIEW, diagram: MQ_DIAGRAM, nodeIds: [] }] }, report });
  if (typeof text !== 'string') { say(1, 'skipped', 'the input is not text: nothing read'); return empty(); }
  if (text.length > MQ_LIMIT) { say(1, 'skipped', `the input is ${text.length} characters, over the limit of ${MQ_LIMIT}: nothing read`); return empty(); }
  text = mermaidScrub(text, say); // a raw character XML cannot hold as U+FFFD, said (audit 48)
  const lines = text.split(/\r\n?|\n/);
  let i = 0, title;

  // front matter: its title; Mermaid's configuration is not read
  while (i < lines.length && !lines[i].trim()) i++;
  if (lines[i] && lines[i].trim().replace(/^﻿/, '') === '---') {
    let j = i + 1;
    for (; j < lines.length && lines[j].trim() !== '---'; j++) {
      const l = lines[j];
      if (!l.trim() || l.trim().startsWith('#') || /^\s/.test(l)) continue;
      const c = l.indexOf(':'), key = (c < 0 ? l : l.slice(0, c)).trim(), val = c < 0 ? '' : l.slice(c + 1).trim();
      if (key === 'title') {
        const ft = mermaidFrontTitle(lines, j); // a comment after it is not the title (audit 24); over its lines (audit 25)
        title = ft.title;
        if (ft.rest) say(j + 1, 'skipped', `front matter title: ${ft.rest}, after the quoted title, is not read`);
        j = ft.end;
      } else say(j + 1, 'skipped', `front matter ${key}: Mermaid's configuration is not read`);
    }
    if (j >= lines.length) { say(i + 1, 'skipped', 'the front matter is never closed with ---: nothing read'); return empty(); }
    i = j + 1;
  }

  const defs = new Map(), list = [], rels = [], once = new Set();
  let started = false, viewHint = {}, direction, hint = null, block = null, acc = false;
  const sayOnce = (key, no, status, message) => { if (!once.has(key)) { once.add(key); say(no, status, message); } };
  const markdown = (s, no) => { if (mqMarkdown(s)) sayOnce('md', no, 'approximated', 'Markdown in quoted text is kept as written, its marks and all'); };
  // the hints above a statement it does not take: reported, not applied
  const WHAT = { id: 'definition or relationship', name: 'definition', text: 'requirement' };
  const leftover = (h, keep) => { for (const k of ['id', 'name', 'text']) if (h[k] !== undefined && !keep.includes(k)) say(h[k + 'No'], 'skipped', `%% ${k}: ${mqShort(h[k])} is above no ${WHAT[k]}: not read`); };
  // %% name: and %% text: hold a JSON string
  const json = (raw, no, what) => {
    let v;
    try { v = JSON.parse(raw); } catch { /* reported below */ }
    if (typeof v === 'string') return v;
    say(no, 'skipped', `%% ${what}: ${mqShort(raw)} is not a JSON string: ${what === 'text' ? "the field's own text" : 'the name'} is kept`);
  };
  const notRead = (t, no) => say(no, 'skipped', `"${mqShort(t)}" is not understood`);
  const decode = (s, no) => mqText(s, code => say(no, 'approximated', mermaidBadChar(code)));

  // a line in a definition's block: a field, or its }
  const field = (t, no) => {
    if (t === '}') { block = null; return; }
    if (block.skip) return;
    const c = t.indexOf(':'), key = c < 0 ? '' : t.slice(0, c).trim().toLowerCase();
    if (!MQ_FIELDS[block.kind].includes(key)) { say(no, 'skipped', `"${mqShort(t)}" in ${block.name}'s block is not a field of ${block.kind === 'element' ? 'an element' : 'a requirement'}`); return; }
    let v = t.slice(c + 1).trim();
    if (v.length > 1 && v[0] === '"' && v.endsWith('"')) { v = v.slice(1, -1); markdown(v, no); }
    v = decode(v, no);
    if (block.f.has(key)) say(no, 'approximated', `${block.name}'s ${key} is given twice: the last is kept`);
    block.f.set(key, [v, no]);
  };

  // one statement: a definition, a relationship, a direction, styling or accessibility text
  const statement = (t, no, h) => {
    const word = /^[A-Za-z]+/.exec(t), w = word ? word[0].toLowerCase() : '', after = word ? t[word[0].length] : '';
    const d = /^direction\s+(TB|BT|LR|RL)$/i.exec(t);
    if (d) {
      const v = d[1].toUpperCase();
      direction = v === 'TB' || v === 'BT' ? 'down' : 'right';
      if (v === 'BT' || v === 'RL') say(no, 'approximated', `direction ${v} is drawn ${direction === 'down' ? 'top to bottom' : 'left to right'}`);
      return leftover(h, []);
    }
    const a11y = /^(accTitle|accDescr)\s*([:{])/i.exec(t);
    if (a11y) {
      say(no, 'skipped', `${a11y[1]}: accessibility text is not read`);
      if (a11y[2] === '{' && !t.includes('}')) acc = true;
      return leftover(h, []);
    }
    if ((w === 'style' || w === 'classdef' || w === 'class') && /\s/.test(after || '')) {
      sayOnce(w, no, 'skipped', `${word[0]}: styling is not read`);
      return leftover(h, []);
    }
    const style = (k, name) => { // :::a,b after a name: styling, skipped; where reading goes on
      if (!t.startsWith(':::', k)) return k;
      let e = k + 3;
      while (e < t.length && !/[\s{]/.test(t[e])) e++;
      sayOnce(':::', no, 'skipped', `${t.slice(k, e)} on ${name}: styling is not read`);
      return mqSkip(t, e);
    };
    if (word && t.endsWith('{') && /\s/.test(after || '')) { // a definition: kind name [:::class] {
      const n = mqName(t, mqSkip(t, word[0].length), s => decode(s, no)), kind = w === 'element' ? 'element' : MQ_KINDS.has(w) ? 'requirement' : null;
      block = { skip: true, no, name: n ? n.text : t };
      if (!n || style(mqSkip(t, n.end), n.text) !== t.length - 1) { notRead(t, no); return leftover(h, []); }
      if (!kind) { say(no, 'skipped', `${word[0]} ${n.text}: ${word[0]} is no kind of Mermaid's requirement diagram: its block is not read`); return leftover(h, []); }
      if (defs.has(n.text)) { say(no, 'skipped', `${n.text} is defined twice: the first (line ${defs.get(n.text).no}) is kept`); return leftover(h, []); }
      const r = { name: n.text, kind, word: kind === 'element' ? 'element' : MQ_KINDS.get(w), no, f: new Map() };
      if (n.quoted) markdown(n.text, no);
      if (h.id !== undefined) { r.hint = h.id; r.hintNo = h.idNo; }
      if (h.name !== undefined) r.label = json(h.name, h.nameNo, 'name');
      if (h.text !== undefined && kind === 'requirement') r.text = json(h.text, h.textNo, 'text');
      leftover(h, kind === 'requirement' ? ['id', 'name', 'text'] : ['id', 'name']);
      defs.set(r.name, r); list.push(r); block = r;
      return;
    }
    // a relationship, a - kind -> b or b <- kind - a; or a name and its classes
    const a = mqName(t, 0, s => decode(s, no));
    if (!a) { notRead(t, no); return leftover(h, []); }
    let k = mqSkip(t, a.end);
    if (t.startsWith(':::', k)) { if (style(k, a.text) !== t.length) notRead(t, no); return leftover(h, []); }
    const back = t.startsWith('<-', k);
    if (!back && t[k] !== '-') { notRead(t, no); return leftover(h, []); }
    k = mqSkip(t, k + (back ? 2 : 1));
    const kw = /[A-Za-z]+/y;
    kw.lastIndex = k;
    const rw = kw.exec(t);
    if (rw) k = mqSkip(t, k + rw[0].length);
    const arrow = back ? '-' : '->';
    const b = rw && t.startsWith(arrow, k) ? mqName(t, mqSkip(t, k + arrow.length), s => decode(s, no)) : null;
    if (!b || mqSkip(t, b.end) !== t.length) { notRead(t, no); return leftover(h, []); }
    const kind = rw[0].toLowerCase();
    if (!MQ_TYPE.has(kind)) { say(no, 'skipped', `${rw[0]}: no relationship of Mermaid's requirement diagram is called that`); return leftover(h, []); }
    if (a.quoted) markdown(a.text, no);
    if (b.quoted) markdown(b.text, no);
    rels.push({ from: back ? b.text : a.text, to: back ? a.text : b.text, kind, no, hint: h.id, hintNo: h.idNo });
    leftover(h, ['id']);
  };

  const over = mermaidOver(lines, say);
  for (; i < lines.length; i++) {
    const no = i + 1;
    let t = lines[i].trim();
    if (!t) continue;
    if (acc) { if (t.includes('}')) acc = false; continue; }
    if (t.startsWith('%%')) {
      const c = t.slice(2).trim(), m = /^(id|name|text):/.exec(c);
      if (c.startsWith('{')) {
        say(no, 'skipped', "a %%{init}%% directive: Mermaid's configuration is not read");
        if (!t.includes('}%%')) while (i + 1 < lines.length && !lines[++i].includes('}%%')); // over several lines: to its }%%
      } else if (m) { hint ??= {}; hint[m[1]] = c.slice(m[0].length).trim(); hint[m[1] + 'No'] = no; }
      continue;
    }
    const h = hint || {};
    hint = null;
    if (!started) {
      if (!/^﻿?requirementDiagram$/i.test(t)) { say(no, 'skipped', 'not a Mermaid requirementDiagram: nothing read'); return empty(); }
      started = true; viewHint = h; leftover(h, ['id']); continue;
    }
    // a "string" left open (a name, or a field's quoted value) goes on over the lines to its closing quote, as Mermaid's
    // qString (audit 49)
    if (block ? /^[^:]*:\s*"/.test(t) && mermaidOpen(t) : mermaidOpen(t)) { const o = over(i, lines[i].trimStart()); if (o) ({ s: t, i } = o); }
    if (block) { leftover(h, []); field(t, no); } else statement(t, no, h);
  }
  if (!started) { say(1, 'skipped', 'not a Mermaid requirementDiagram: nothing read'); return empty(); }
  if (block) say(lines.length, 'approximated', `${block.name}'s { (line ${block.no}) is never closed: read to the end`);
  if (hint) leftover(hint, []);

  // fields as props
  for (const r of list) {
    const f = key => (r.f.has(key) ? r.f.get(key)[0] : undefined), at = key => r.f.get(key)[1];
    r.props = {};
    if (r.kind === 'requirement') {
      r.type = 'sysml.Requirement';
      if (f('id') !== undefined) r.props.reqId = f('id');
      if (r.text !== undefined) r.props.text = r.text; else if (f('text') !== undefined) r.props.text = f('text');
      for (const [key, prop, words] of [['risk', 'risk', MQ_RISK], ['verifymethod', 'verifyMethod', MQ_METHOD]]) {
        const v = f(key);
        if (v === undefined) continue;
        if (words.includes(v.toLowerCase())) { r.props[prop] = v.toLowerCase(); continue; }
        r.props[prop] = v;
        say(at(key), 'approximated', `${r.name}'s ${key} ${mqShort(v)} is none of ${words.join(', ')}: kept as written`);
      }
      if (r.word !== 'requirement') r.props.stereotypes = [r.word];
    } else {
      const ty = f('type'), me = {};
      r.type = ty !== undefined && ty.toLowerCase().startsWith('test') ? 'sysml.TestCase' : 'sysml.Block';
      if (ty !== undefined && ty !== 'Block' && ty !== 'TestCase') me.type = ty;
      if (f('docref') !== undefined) me.docref = f('docref');
      if (Object.keys(me).length) {
        r.ext = { mermaid: me };
        sayOnce('ext', r.no, 'approximated', `${r.name}: an element's type and docref are kept under ext.mermaid and not drawn, as every other element's`);
      }
    }
  }

  // relationships: both ends defined, and not breaking the type's errors; a contains is a parent, one per element. A contains
  // that would close a cycle (its container's topmost owner is the element, which has none yet) is skipped as it is met, so a
  // later contains of the same element is still read, and a report never names an owner the model drops (audit 36). The
  // topmost owner by union-find (up links, halved as they are walked): near linear, with no recursion
  const edges0 = [];
  const top = x => { while (x.up) { if (x.up.up) x.up = x.up.up; x = x.up; } return x; };
  for (const r of rels) {
    const says = `${r.from} - ${r.kind} -> ${r.to}`, a = defs.get(r.from), b = defs.get(r.to), rule = MQ_RULE.get(r.kind);
    if (!a || !b) { say(r.no, 'skipped', `${says}: ${!a ? r.from : r.to} is not defined`); continue; }
    if (rule && !rule[2](a, b)) { say(r.no, 'skipped', `${says}: ${rule[1]} (${rule[0]})`); continue; }
    if (r.kind === 'copies' && a.props.text !== b.props.text) say(r.no, 'approximated', `${says}: ${r.from}'s text is not ${r.to}'s, which a copy's client has (copy-text): read as written`);
    if (r.kind !== 'contains') { r.a = a; r.b = b; edges0.push(r); continue; }
    if (r.hint !== undefined) say(r.hintNo, 'skipped', `%% id: ${mqShort(r.hint)} is above a contains, which is a parent, not an element: not read`);
    if (b.owner) say(r.no, 'skipped', `${says}: ${r.to} is contained by ${b.owner.name} already, and an element has one owner`);
    else if (top(a) === b) say(r.no, 'skipped', `${says}: it would close a cycle of containment`);
    else { b.owner = a; b.up = a; }
  }
  // ids: the hints first, each one valid and free; then each definition's name, each relationship's ends and kind
  const used = new Set(), next = new Map();
  const hinted = (x, what) => {
    if (x.hint === undefined) return;
    const bad = x.hint === '' || x.hint.includes('->');
    if (bad || used.has(x.hint)) say(x.hintNo, 'skipped', `%% id: ${mqShort(x.hint)} ${bad ? 'breaks the id rule (not empty, no "->")' : 'is taken'}: ${what} takes its own`);
    else { x.id = x.hint; used.add(x.id); }
  };
  for (const r of list) hinted(r, r.name);
  for (const e of edges0) hinted(e, `${e.from} - ${e.kind} -> ${e.to}`);
  for (const r of list) if (r.id === undefined) { r.id = mqFree(used, next, mqWant(r.name)); used.add(r.id); }
  for (const e of edges0) if (e.id === undefined) { e.id = mqFree(used, next, `${e.a.id}-${e.kind}-${e.b.id}`); used.add(e.id); }

  const nodes = list.map(r => ({ id: r.id, type: r.type, label: r.label ?? r.name, ...(r.owner ? { parent: r.owner.id } : {}),
    ...(Object.keys(r.props).length ? { props: r.props } : {}), ...(r.ext ? { ext: r.ext } : {}) }));
  const edges = edges0.map(e => ({ id: e.id, type: MQ_TYPE.get(e.kind), from: e.a.id, to: e.b.id }));
  let vid = MQ_VIEW;
  if (viewHint.id !== undefined) {
    if (viewHint.id !== '' && !viewHint.id.includes('->')) vid = viewHint.id;
    else say(viewHint.idNo, 'skipped', `%% id: ${mqShort(viewHint.id)} breaks the id rule (not empty, no "->"): the view is ${MQ_VIEW}`);
  }
  const view = { id: vid, diagram: MQ_DIAGRAM, ...(title ? { title } : {}), ...(direction ? { direction } : {}), nodeIds: nodes.map(n => n.id) };
  mermaidSort(report); // by line, stable: one line's items keep their order
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: view.id, nodes, edges, views: [view] }, report };
}

function writeMermaidRequirement(model, viewId) { // it never throws: what a host built that breaks it is said in one comment
  try { return mermaidNoDirective(mqWrite(model, viewId)); } catch (e) {
    let why = '(unreadable)';
    try { why = mermaidTxt(e && e.message || e).split('\n')[0]; } catch { try { why = mermaidTxt(e).split('\n')[0]; } catch {} }
    return mermaidNoDirective(`%% not written: the model (${why})\n`);
  }
}

function mqWrite(model, viewId) {
  // the model as validate() reads it: a value String() throws on (JSON's {"toString":1}) left out (audit 23)
  model = unreadable(model).model;
  const m = model && typeof model === 'object' ? model : {}, arr = x => (Array.isArray(x) ? x : []), isObj = x => !!x && typeof x === 'object';
  // text of any value: an object whose toString is no function (JSON's {"toString":1}) gives its tag, not a throw (audit 23)
  const txt = mermaidTxt;
  const flat = s => txt(s).replace(/\r\n|\r|\n/g, '\\n').replace(/[\u2028\u2029\u0085\v\f]/g, ' '), nl = s => /[\r\n\u0085\v\f]/.test(txt(s)); // a comment is one line
  const views = arr(m.views).filter(isObj);
  const view = viewId != null ? views.find(v => v.id === viewId) : views.find(v => v.diagram === MQ_DIAGRAM);
  // a model with views is written through its requirement view; one with none, whole
  if (viewId != null && !view) return `%% not written: view ${flat(viewId)}, which the model does not have\n`;
  if (views.length && !view) return `%% not written: the model, which has no ${MQ_DIAGRAM} view\n`;
  if (view && view.diagram !== MQ_DIAGRAM) return `%% not written: view ${flat(view.id)}, a ${flat(mermaidSaid(view.diagram))} view, not a ${MQ_DIAGRAM} one\n`;
  const byId = new Map();
  for (const n of arr(m.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n); // a card the view alone holds (view.nodes), written as a model one (audit 22)
  const out = [], notWritten = [], skip = x => notWritten.push(`${flat(x.id)} (${flat(x.type)})`), lose = (id, what) => notWritten.push(`${flat(id)}: ${flat(what)}`);
  const once = (seen, id) => { if (!seen.has(id)) return seen.add(id); lose(id, 'listed twice in the view, written once'); return false; };
  const seenBlank = new Set(), onceKey = (seen, id) => (typeof id === 'string' && id !== '' ? once(seen, id) : !seenBlank.has(id) && seenBlank.add(id));
  const said = mermaidSaid; // a value in a note: text as it is, else as validate() quotes it (audit 32)
  const seenNodes = new Set(), shown = (view ? arr(view.nodeIds) : [...byId.keys()]).filter(id => byId.has(id) && onceKey(seenNodes, id));
  // an id the reader keeps as a hint: a string of one line, trimmed (as a hint is read), not empty, with no ->
  const keeps = id => typeof id === 'string' && id !== '' && !nl(id) && id.trim() === id && !id.includes('->') && mermaidHintOk(id);
  // the keys and props Mermaid has a place for; any other is named
  const extra = (x, keys, props = []) => {
    for (const k of Object.keys(x)) if (!keys.includes(k)) {
      if (k === 'props' && isObj(x.props)) { for (const p of Object.keys(x.props)) if (!props.includes(p)) lose(x.id, `property ${p}`); }
      else lose(x.id, k);
    }
  };
  // a field's value: bare when Mermaid's unquoted string reads it (a word character first), else in quotes, a line feed
  // in it kept, as Mermaid's qString and the reader read a quoted value over lines (audit 50); one holding a quote, a
  // carriage return (a line's \r the reader drops) or a line that starts %% (Mermaid takes it out as a comment before it
  // reads the text), or empty (Mermaid's quotes hold no empty string), is not written
  const value = (id, what, v) => {
    v = mermaidText(v); // a number or true as its text, as the view draws it (audit 33)
    if (v === '') { lose(id, `${what} "", which Mermaid cannot write empty`); return null; }
    if (typeof v === 'string' && !/["\r]|\n\s*%%/.test(v)) return /^\w[\w./]*$/.test(v) ? v : `"${mqCode(v)}"`;
    lose(id, `${what} ${said(v)}, which Mermaid's quotes cannot hold`);
    return null;
  };
  // the title as text (a number or true too, audit 23), as it is only when YAML reads it as text: a letter first, and
  // not one of YAML's null or boolean words; a title that is no text is not written
  const word = x => ['string', 'number', 'boolean'].includes(typeof x) ? String(x) : '', title = word(view && view.title) || word(m.title);
  const yamlText = t => /^\p{L}[\p{L}\p{N} _.,()-]*$/u.test(t) && !t.endsWith(' ') && !/^(null|true|false|yes|no|on|off|y|n)$/i.test(t) ? t : mermaidYamlJson(t);
  if (title) out.push('---', `title: ${yamlText(title)}`, '---');
  if (m.title != null && word(m.title) !== title) notWritten.push(`the model's title ${flat(said(m.title))}, read back as the view's`);
  if (m.root != null && m.root !== (view ? view.id : MQ_VIEW)) notWritten.push(`the model's root ${flat(said(m.root))}, read back as the view's id`);
  if (view && view.id !== MQ_VIEW) { if (keeps(view.id)) out.push(`%% id: ${view.id}`); else lose(view.id, "the view's id, which the reader would not keep"); }
  out.push('requirementDiagram');
  if (view && view.direction != null) {
    const d = view.direction === 'down' ? 'TB' : view.direction === 'right' ? 'LR' : null; // no table: "constructor" is no direction
    if (!d) lose(view.id, `direction ${said(view.direction)}: written as Mermaid's LR, as it is drawn`);
    out.push(`  direction ${d || 'LR'}`);
  }

  // each element's name: its label with what Mermaid's quotes cannot hold taken out, made unique; the label whole in %% name:
  const nodes = shown.map(id => byId.get(id)).filter(n => { const ok = MQ_SHOWN.includes(n.type) && keeps(n.id); if (!ok) skip(n); return ok; });
  const names = new Map(), taken = new Set(), made = new Map();
  for (const n of nodes) {
    const lab = mermaidText(n.label); // a number or true as its text (audit 31)
    let name = (typeof lab === 'string' ? lab : n.id).replace(/["\r\n]/g, '') || 'element';
    if (taken.has(name)) name = mqFree(taken, made, name);
    taken.add(name);
    names.set(n.id, name);
  }
  const tok = id => { const name = names.get(id); return mqBare(name) ? name : `"${mqCode(name)}"`; };
  for (const n of nodes) {
    const name = names.get(n.id), p = isObj(n.props) ? n.props : {}, req = n.type === 'sysml.Requirement', head = [], body = [];
    if (n.id !== mqWant(name)) head.push(`%% id: ${n.id}`);
    const lab = mermaidText(n.label);
    if (typeof lab !== 'string') lose(n.id, lab == null ? 'no label, read as its name' : `label ${said(lab)}, which is not text`);
    else if (lab !== name) head.push(`%% name: ${mqJson(lab)}`);
    if (isObj(n.props) && !Object.keys(n.props).length) lose(n.id, 'props, which are empty');
    if (Array.isArray(p.stereotypes) && !p.stereotypes.length) lose(n.id, 'stereotypes, an empty list');
    extra(n, ['id', 'type', 'label', 'parent', ...(req ? [] : ['ext'])], req ? ['reqId', 'text', 'risk', 'verifyMethod', 'stereotypes'] : []);
    let word = 'element';
    if (req) {
      const kinds = arr(p.stereotypes).filter(s => MQ_KINDS.get(String(s).toLowerCase()) === s && s !== 'requirement');
      word = kinds[0] || 'requirement';
      for (const s of arr(p.stereotypes)) if (s !== kinds[0]) lose(n.id, `stereotype ${said(s)}`);
      if (p.stereotypes !== undefined && !Array.isArray(p.stereotypes)) lose(n.id, 'stereotypes, which are not a list');
      if (p.reqId !== undefined) { const v = value(n.id, 'reqId', p.reqId); if (v !== null) body.push(`id: ${v}`); }
      const text = mermaidText(p.text); // a number or true as its text, as the view draws it (audit 33)
      if (typeof text === 'string') {
        const clean = text.replace(/["\r\n]/g, '');
        if (clean !== text || clean === '') head.push(`%% text: ${mqJson(text)}`);
        if (clean !== '') body.push(`text: "${mqCode(clean)}"`); // Mermaid's quotes hold no empty string: %% text: carries it
      } else if (p.text !== undefined) lose(n.id, `text ${said(p.text)}, which is not text`);
      for (const [prop, key, words] of [['risk', 'risk', MQ_RISK], ['verifyMethod', 'verifymethod', MQ_METHOD]]) if (p[prop] !== undefined) {
        if (words.includes(p[prop])) body.push(`${key}: ${p[prop]}`); else lose(n.id, `${prop} ${said(p[prop])}, which is none of Mermaid's ${words.join(', ')}`);
      }
    } else {
      // the type: ext.mermaid's when the reader reads it back as this element's kind, else Block or TestCase
      const ext = isObj(n.ext) ? n.ext : {}, me = isObj(ext.mermaid) ? ext.mermaid : {}, test = n.type === 'sysml.TestCase', t = me.type;
      if (Object.keys(ext).some(k => k !== 'mermaid') || Object.keys(me).some(k => k !== 'type' && k !== 'docref')) lose(n.id, 'ext, but for ext.mermaid.type and docref');
      const kind = typeof t === 'string' && t.trim() === t && t !== '' && t.toLowerCase().startsWith('test') === test, fits = kind && t !== 'Block' && t !== 'TestCase';
      if (kind && !fits) lose(n.id, `ext.mermaid.type ${t}, which the reader reads back as none`);
      else if (t !== undefined && !fits) lose(n.id, `ext.mermaid.type ${said(t)}, which the reader would not read back as a ${test ? 'test case' : 'block'}`);
      const v = fits ? value(n.id, 'ext.mermaid.type', t) : null;
      body.push(`type: ${v ?? (test ? 'TestCase' : 'Block')}`);
      if (me.docref !== undefined) { const d = typeof me.docref === 'string' && me.docref.trim() === me.docref ? value(n.id, 'ext.mermaid.docref', me.docref) : (lose(n.id, `ext.mermaid.docref ${said(me.docref)}`), null); if (d !== null) body.push(`docref: ${d}`); }
    }
    out.push(...head.map(l => '  ' + l), `  ${word} ${tok(n.id)} {`, ...body.map(l => '    ' + l), '  }');
  }
  // a relationship the reader refuses for its ends (MQ_RULE, §6.3's errors) is named, not written as a line that reads back as
  // nothing: each written element as the reader defines it, a requirement or an element (audit 34)
  const def = id => ({ kind: byId.get(id).type === 'sysml.Requirement' ? 'requirement' : 'element' });
  const refused = (word, from, to) => { const rule = MQ_RULE.get(word); return rule && !rule[2](def(from), def(to)) ? `${rule[1]} (${rule[0]})` : ''; };
  // containment: each written element's parent, when it is written
  const own = new Map();
  for (const n of nodes) if (n.parent != null) {
    const no = names.has(n.parent) && refused('contains', n.parent, n.id);
    if (no) lose(n.id, `parent ${said(n.parent)}: ${no}`);
    else if (names.has(n.parent)) own.set(n.id, { n, k: own.size });
    else lose(n.id, `parent ${said(n.parent)}, which is not written`);
  }
  // a cycle of parents (one a parent of itself too) loses its last contains in the text, as the reader drops it: named, not
  // written, so the text reads back with nothing skipped (audit 35); one colouring pass, linear, as the reader's
  const colour = new Map(), cut = new Set();
  for (const id of own.keys()) {
    const path = [];
    let x = id;
    while (own.has(x) && !colour.has(x)) { colour.set(x, 1); path.push(x); x = own.get(x).n.parent; }
    if (colour.get(x) === 1) {
      let last = x;
      for (let k = path.indexOf(x); k < path.length; k++) if (own.get(path[k]).k > own.get(last).k) last = path[k];
      cut.add(last);
    }
    for (const p of path) colour.set(p, 2);
  }
  for (const [id, { n }] of own) {
    if (cut.has(id)) lose(id, `parent ${said(n.parent)}: it would close a cycle of containment`);
    else out.push(`  ${tok(n.parent)} - contains -> ${tok(id)}`);
  }

  const byEdge = new Map();
  for (const x of arr(m.edges)) if (isObj(x) && typeof x.id === 'string' && x.id !== '' && !byEdge.has(x.id)) byEdge.set(x.id, x); // the first of an id, as find gave
  const edgeOf = e => (typeof e === 'string' ? byEdge.get(e) : e);
  const listed = view && Array.isArray(view.edges);
  const rawEdges = listed ? view.edges.map(edgeOf) : arr(m.edges);
  const seenEdges = new Set(), seenObjs = new Set();
  for (const e of rawEdges) {
    if (!isObj(e)) continue;
    if (!listed) {
      const hasId = typeof e.id === 'string' && e.id !== '';
      if (!seenNodes.has(e.from) || !seenNodes.has(e.to)) { if (hasId) seenEdges.add(e.id); continue; }
      if (seenObjs.has(e)) continue;
      seenObjs.add(e);
      if (hasId) {
        if (seenEdges.has(e.id)) { skip(e); continue; }
        seenEdges.add(e.id);
      }
    } else if (typeof e.id === 'string' && e.id !== '') {
      if (!once(seenEdges, e.id)) continue;
      seenObjs.add(e);
    } else {
      if (seenObjs.has(e)) continue;
      seenObjs.add(e);
    }
    const word = MQ_WORD.get(e.type);
    if (!word || !keeps(e.id) || !names.has(e.from) || !names.has(e.to)) { skip(e); continue; }
    const no = refused(word, e.from, e.to);
    if (no) { lose(e.id, no); continue; }
    extra(e, ['id', 'type', 'from', 'to']);
    if (e.id !== `${e.from}-${word}-${e.to}`) out.push(`  %% id: ${e.id}`);
    out.push(`  ${tok(e.from)} - ${word} -> ${tok(e.to)}`);
  }
  for (const x of notWritten) out.push(`  %% not written: ${x}`);
  const t = mermaidNoDirective(out.join('\n') + '\n'); // over the reader's limit, it cannot be read again, and says so in its last line
  return t.length > MQ_LIMIT ? t + `%% not written: text the reader reads back: this is ${t.length} characters, over its limit of ${MQ_LIMIT}\n` : t;
}
/* ---------- Mermaid mindmap: a reader and a writer (notes/milestone-4a.md §8, 4a.5; risks.md R1 to R4, R7) ----------
   Written against Mermaid 12.3.0's mindmap page (docs/syntax/mindmap.md) and its lexer and database
   (diagrams/mindmap/parser/mindmap.jison, mindmapDb.ts), read on Mermaid's repository 14 Nov 2026. Internal: the CLI
   imports it through Node (umlimator_import.py's TYPED); its helpers are its own (mmr...), since the readers share one
   scope in lib/umlimator-all.js.

   readMermaidMindmap(text) -> { model, report }: a version-2 model with one `mindmap` view, in model.md row 25's
   vocabulary, and a report of what was not read as written, each item { line, status, message }, status `skipped` or
   `approximated` (R1). Hand-written and linear; text over MMR_LIMIT characters is refused (R2). Indentation is the tree:
   a line's parent is the nearest earlier topic with a smaller indent, as mindmapDb's getParent. A tab counts one, as a
   space does: the lexer's indent is a run of [\s]+ and its level that run's length. Topics deeper than MMR_DEEP hang at
   that depth, one report item. Ids (R3): a topic's own (`id[text]`), else one from its text's words, the next free of
   base, base-2 ... `%% id: <id>` above a topic gives it that id, above the header the view's; `%% side: left|right` gives
   a topic `present.<id>.side`, `%% opens: <viewId>` its `opensView`. `[ ]` is the topic itself (the writer's form for an
   id), as are `(- )` and, opening a line, `-) )`, which Mermaid draws with no border (reported); `( )`, `(( ))`, `)) ((`, `) (` and `{{ }}`, `::icon()`, `:::classes` and a Markdown string are kept under
   `ext.mermaid` and written back, each kind reported `approximated` once. It never throws.

   writeMermaidMindmap(model, viewId?) -> text: one mindmap view, two spaces a level, in `nodeIds` order. A topic is bare
   text when the reader would derive its id from it, else `id[text]`; text quoted with Mermaid's entities where it needs
   it. What Mermaid cannot hold is named in `%% not written:` lines, never written invalid: a further root and what it
   holds, a topic deeper than MMR_DEEP (written at that depth), an element or field the subset leaves out. */
const MMR_LIMIT = 1 << 20; // characters; a mindmap a person writes is a few kilobytes
const MMR_VIEW = 'mindmap'; // the view's id when the source does not name it
const MMR_DEEP = 64; // levels below the root that are read as written; deeper hang at this one (R2)
// the shapes, longest open first: open, close, what ext.mermaid.shape keeps (null: the topic itself), what Mermaid calls it
// (-, and -) opening a line, are openers in Mermaid's lexer too: a topic with no border (getType's default), read as a plain
// one, said (audit 54). Their closer here is ) only: Mermaid's -) closer ends a text only where it is quoted or empty
const MMR_SHAPES = [['((', '))', 'circle', 'a circle'], ['))', '((', 'bang', 'a bang'], ['{{', '}}', 'hexagon', 'a hexagon'], ['(-', ')', null, 'no border'],
  ['-)', ')', null, 'no border'], ['(', ')', 'rounded', 'a rounded rectangle'], [')', '(', 'cloud', 'a cloud'], ['[', ']', null]];
const MMR_OPEN = new Map(MMR_SHAPES.filter(s => s[2]).map(s => [s[2], s]));
const MMR_ENT = new Map([['quot', '"'], ['lt', '<'], ['gt', '>'], ['amp', '&']]); // a Map: #constructor; is no entity
const MMR_LEAD = /^(%%|:::|::icon\(|mindmap)/i; // a line that starts so is not a topic's name or bare text
const mmrId = s => String(s).replace(/->+/g, '-'); // an id never holds "->" (model.md rule 5)
const mmrClip = mermaidClip;
// the id a topic's text gives: its words, lower case, joined by -; at most 60 characters
const mmrSlug = s => mermaidCut(String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-'), 60).replace(/^-+|-+$/g, '') || 'topic';

function mmrFree(used, next, base) { // the first of base, base-2, ... not in used, resuming where the last ask stopped (R2)
  let k = next.get(base) || 1, id = k > 1 ? `${base}-${k}` : base;
  while (used.has(id)) id = `${base}-${++k}`;
  next.set(base, k);
  return id;
}

// text as Mermaid shows it: <br> a line break, its entity codes read; one it does not know kept as written, reported;
// one naming a character XML cannot hold read as U+FFFD, reported through badChar (audit 47)
function mmrText(s, bad, badChar) {
  return s.replace(/<br\s*\/?>/gi, '\n').replace(/#([a-z]+|\d+);/gi, (all, e) => {
    const n = /^\d/.test(e) ? Number(e) : -1, c = n >= 0 ? (n <= 0x10ffff ? mermaidChar(n, all, badChar) : undefined) : MMR_ENT.get(e.toLowerCase());
    if (c === undefined) bad(all);
    return c ?? all;
  });
}

// a topic's line (indent taken off): { id, text, shape, md, quote, after, bare } or { unclosed }. ahead(stops, exact?):
// { line, p, take } for the next line holding stops (exact substring when exact is true, else one of stops), or null;
// take() its lines from the next on, the reader moved past them. Each search is one indexOf or one look-up (R2)
function mmrTopic(s, ahead) {
  let k = 0;
  if (!s.startsWith('-)')) while (k < s.length && !'()[]{}'.includes(s[k])) k++; // -) opens a line with no id (Mermaid's id text takes a -)
  if (k === s.length) return { text: s.trim(), bare: true };
  const id = s.slice(0, k).trim(), sh = MMR_SHAPES.find(([o]) => s.startsWith(o, k));
  if (!sh) return { text: s.trim(), bare: true, unclosed: `${s[k]} opens no shape` };
  const [o, c, shape, what] = sh, j = k + o.length, out = { id, shape, ...(!shape && what ? { plain: o } : {}) };
  // Mermaid's Markdown string ("`...`"), string ("[^"]+) and a shape's bare text ([^)\](}]+) run over line breaks
  // (audit 49): when the line holds no stop, the text goes on to the next stop, if that stop is followed by the closer
  const over = (stops, q, exact = false) => {
    const n = ahead(stops, exact);
    if (!n) return null;
    const p = n.p;
    if (!n.line.startsWith(c, p + q)) return null;
    const parts = n.take();
    return { text: [s.slice(j + q), ...parts.slice(0, -1), n.line.slice(0, p)].join('\n'), after: n.line.slice(p + q + c.length).trim() };
  };
  let end, x;
  if (s.startsWith('"`', j)) { // a Markdown string: to its `", over lines if it must
    const q = s.indexOf('`"', j + 2);
    if (q < 0 && (x = over('`"', 2, true))) return Object.assign(out, { text: x.text, md: true, after: x.after });
    if (q >= 0 && s.startsWith(c, q + 2)) { out.text = s.slice(j + 2, q); out.md = true; end = q + 2 + c.length; }
    else return { text: s.trim(), bare: true, unclosed: `${o}"\` is not closed by \`"${c}` };
  } else if (s[j] === '"') {
    const q = s.indexOf('"', j + 1);
    if (q < 0 && (x = over('"', 1))) return Object.assign(out, { text: x.text, quote: true, after: x.after });
    if (q >= 0 && s.startsWith(c, q + 1)) { out.text = s.slice(j + 1, q); out.quote = true; end = q + 1 + c.length; }
    else { const e = s.indexOf(c, j); if (e < 0) return { text: s.trim(), bare: true, unclosed: `${o} is not closed by ${c}` }; out.text = s.slice(j, e).trim(); out.openQuote = true; end = e + c.length; }
  } else {
    const e = s.indexOf(c, j);
    if (e < 0 && !/[)\](}]/.test(s.slice(j)) && (x = over(')](}', 0))) return Object.assign(out, { text: x.text.trim(), after: x.after });
    if (e < 0) return { text: s.trim(), bare: true, unclosed: `${o} is not closed by ${c}` };
    out.text = s.slice(j, e).trim(); end = e + c.length;
  }
  out.after = s.slice(end).trim();
  return out;
}

function readMermaidMindmap(text) {
  const report = [], say = mermaidSay(report);
  const empty = () => ({ model: { schemaVersion: 2, root: MMR_VIEW, nodes: [], edges: [], views: [{ id: MMR_VIEW, diagram: 'mindmap', nodeIds: [] }] }, report });
  if (typeof text !== 'string') { say(1, 'skipped', 'the input is not text: nothing read'); return empty(); }
  if (text.length > MMR_LIMIT) { say(1, 'skipped', `the input is ${text.length} characters, over the limit of ${MMR_LIMIT}: nothing read`); return empty(); }
  try { return mmrRead(text, report, say, empty); } catch (e) {
    report.length = 0; say(1, 'skipped', `the reader failed (${mmrClip(mermaidTxt(e && e.message || e))}): nothing read`); return empty();
  }
}

function mmrRead(text, report, say, empty) {
  text = mermaidScrub(text, say); // a raw character XML cannot hold as U+FFFD, said (audit 48)
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  let i = 0, title;
  // front matter: its title; Mermaid's configuration (config.layout among it) is not read
  while (i < lines.length && !lines[i].trim()) i++;
  if (lines[i] && lines[i].trim() === '---') {
    let j = i + 1, top = '';
    for (; j < lines.length && lines[j].trim() !== '---'; j++) {
      const l = lines[j], t = l.trim();
      if (!t || t.startsWith('#')) continue;
      const c = t.indexOf(':'), key = (c < 0 ? t : t.slice(0, c)).trim(), val = c < 0 ? '' : t.slice(c + 1).trim();
      if (/^\s/.test(l)) { if (top && top !== 'title' && c > 0) say(j + 1, 'skipped', `front matter ${top}.${key}: Mermaid's configuration is not read`); continue; }
      top = val ? '' : key;
      if (key === 'title') {
        const ft = mermaidFrontTitle(lines, j); // a comment after it is not the title (audit 24); over its lines (audit 25)
        title = ft.title;
        if (ft.rest) say(j + 1, 'skipped', `front matter title: ${ft.rest}, after the quoted title, is not read`);
        j = ft.end;
      } else if (val) say(j + 1, 'skipped', `front matter ${key}: Mermaid's configuration is not read`);
    }
    if (j >= lines.length) { say(i + 1, 'skipped', 'the front matter is never closed with ---: nothing read'); return empty(); }
    i = j + 1;
  }

  // for each stop set, the first line at or after each line that holds one of them, found once on first use (audit 49).
  // A %% comment line inside a string is taken out by Mermaid before it reads (audit 51): its stops are no stops, and it
  // is not part of the text; cut is the first such line a topic took, said once the topic is read
  let cut = -1;
  const nextAt = new Map(), ahead = (stops, exact = false) => {
    const key = exact ? `\0${stops}` : stops;
    let entry = nextAt.get(key);
    if (!entry) {
      const next = new Int32Array(lines.length + 1).fill(-1), pos = new Int32Array(lines.length).fill(-1);
      for (let k = lines.length - 1; k >= 0; k--) {
        const hit = !mermaidComment(lines[k]) && (exact ? lines[k].includes(stops) : [...stops].some(ch => lines[k].includes(ch)));
        next[k] = hit ? k : next[k + 1];
      }
      entry = { next, pos };
      nextAt.set(key, entry);
    }
    const m = entry.next[i + 1];
    if (m < 0) return null;
    let p = entry.pos[m];
    if (p < 0) {
      const ln = lines[m];
      if (exact) p = ln.indexOf(stops);
      else { p = 0; while (p < ln.length && !stops.includes(ln[p])) p++; }
      entry.pos[m] = p;
    }
    return { line: lines[m], p, take: () => { const u = mermaidUncomment(lines.slice(i + 1, m + 1)); if (u.cut >= 0 && cut < 0) cut = i + 1 + u.cut; i = m; return u.kept; } };
  };
  const topics = [], stack = [], once = new Set(), hints = new Map();
  const first = (key, no, message) => { if (!once.has(key)) { once.add(key); say(no, 'approximated', message); } };
  const unused = () => { for (const [k, h] of hints) say(h.no, 'skipped', `%% ${k}: ${h.v}: no topic below it takes it`); hints.clear(); };
  let started = false, viewId, deep = false;
  for (; i < lines.length; i++) {
    const no = i + 1, line = lines[i], s = line.trim();
    if (!s) continue;
    if (s.startsWith('%%')) {
      const c = s.slice(2).trim(), h = /^(id|side|opens):(.*)$/s.exec(c);
      if (c.startsWith('{')) {
        say(no, 'skipped', 'a %%{init}%% directive: Mermaid\'s configuration is not read');
        if (!s.includes('}%%')) while (i + 1 < lines.length && !lines[++i].includes('}%%')); // over several lines: to its }%%
      } else if (h) {
        const k = h[1], v = h[2].trim(), was = hints.get(k);
        if (!v) { say(no, 'skipped', `%% ${k}: holds nothing: not read`); continue; } // a blank hint is none (audit 19)
        if (was) say(was.no, 'skipped', `%% ${k}: ${was.v}: no topic below it takes it`);
        if (k === 'side' && v !== 'left' && v !== 'right') { hints.delete(k); say(no, 'skipped', `%% side: ${v}: a side is left or right`); } else hints.set(k, { v, no });
      }
      continue;
    }
    if (!started) {
      if (!/^mindmap$/i.test(s)) { say(no, 'skipped', /^mindmap\b/i.test(s) ? `text after mindmap on its line is not read: ${mmrClip(s)}` : 'not a Mermaid mindmap: nothing read'); if (!/^mindmap\b/i.test(s)) return empty(); }
      started = true;
      const h = hints.get('id');
      if (h) { hints.delete('id'); viewId = mmrId(h.v); if (viewId !== h.v) say(h.no, 'approximated', `%% id: ${h.v}: an id holds no "->", so the view is ${viewId}`); }
      unused();
      continue;
    }
    const last = topics.at(-1);
    if (s.startsWith('::icon(')) {
      const e = s.indexOf(')');
      if (!last) { say(no, 'skipped', `${mmrClip(s)}: no topic above it`); continue; }
      (last.mer ||= {}).icon = e < 0 ? s.slice(7) : s.slice(7, e);
      if (e < 0) say(no, 'approximated', `${mmrClip(s)}: ::icon( is not closed, read to the end of the line`);
      first('icon', no, '::icon(): an icon is kept, not drawn');
      continue;
    }
    if (s.startsWith(':::')) {
      if (!last) { say(no, 'skipped', `${mmrClip(s)}: no topic above it`); continue; }
      (last.mer ||= {}).classes = s.slice(3).trim();
      first('classes', no, ':::classes: a class is kept, not drawn');
      continue;
    }
    let ind = 0;
    while (/\s/.test(line[ind])) ind++;
    cut = -1;
    const t = mmrTopic(line.slice(ind), ahead);
    if (cut >= 0) say(cut + 1, 'approximated', MERMAID_IN_STRING);
    if (t.unclosed) say(no, 'approximated', `${mmrClip(t.text)}: ${t.unclosed}, read as text`);
    if (t.after) say(no, 'skipped', `${mmrClip(t.after)}: text after the topic is not read`);
    const bad = e => say(no, 'skipped', `${e}: an entity Mermaid does not know, kept as written`);
    const rec = { no, label: mmrText(t.text, bad, code => say(no, 'approximated', mermaidBadChar(code))), name: t.id || null };
    if (t.openQuote) say(no, 'approximated', `${mmrClip(t.text)}: a quote is not closed, kept as written`);
    if (t.shape) { (rec.mer = {}).shape = t.shape; first(t.shape, no, `${MMR_OPEN.get(t.shape)[3]} ${MMR_OPEN.get(t.shape)[0]} ${MMR_OPEN.get(t.shape)[1]} is kept, drawn as a rounded box`); }
    if (t.plain) first(t.plain, no, `${t.plain} opens a topic Mermaid draws with no border: read as a plain topic`);
    if (t.md) { (rec.mer ||= {}).markdown = true; first('markdown', no, 'a Markdown string is kept, drawn as plain text'); }
    for (const [k, h] of hints) rec[k] = h;
    hints.clear();
    while (stack.length && stack.at(-1).ind >= ind) stack.pop();
    if (!stack.length && topics.length) say(no, 'approximated', `${mmrClip(rec.label)}: a second root, which Mermaid refuses: read as a topic with no parent`);
    rec.parent = stack.length > MMR_DEEP ? stack[MMR_DEEP - 1] : stack.at(-1) || null;
    if (stack.length > MMR_DEEP && !deep) { deep = true; say(no, 'approximated', `deeper than ${MMR_DEEP} levels: read at level ${MMR_DEEP}`); }
    rec.ind = ind;
    stack.push(rec); topics.push(rec);
  }
  unused();
  if (!started) { say(1, 'skipped', 'not a Mermaid mindmap: nothing read'); return empty(); }

  // ids: a topic's own and hinted ids first, in order; then the rest from their text (or a taken id), in order
  const used = new Set(), next = new Map();
  for (const r of topics) {
    const h = r.id?.v, own = h != null && h !== '' ? h : r.name;
    if (own == null || own === '') continue;
    const t = mmrId(own);
    if (t !== own) say(r.id ? r.id.no : r.no, 'approximated', `${r.id ? '%% id:' : 'topic'} ${own}: an id holds no "->", so it is ${t}`);
    r.base = t;
    if (!used.has(t)) { used.add(t); r.out = t; }
  }
  for (const r of topics) {
    if (r.out) continue;
    r.out = mmrFree(used, next, r.base ?? mmrSlug(r.label)); used.add(r.out);
    if (r.base != null) say(r.id ? r.id.no : r.no, 'approximated', `${r.id ? '%% id:' : 'topic'} ${r.base} is taken, so it is ${r.out}`);
  }
  const vid = viewId || MMR_VIEW, present = new Map();
  const nodes = topics.map(r => {
    const n = { id: r.out, type: 'mindmap.Topic', label: r.label };
    if (r.parent) n.parent = r.parent.out;
    if (r.opens) n.opensView = r.opens.v;
    if (r.mer) n.ext = { mermaid: r.mer };
    if (r.side) present.set(r.out, { side: r.side.v });
    return n;
  });
  const view = { id: vid, diagram: 'mindmap', ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id), ...(present.size ? { present: Object.fromEntries(present) } : {}) };
  mermaidSort(report); // by line, stable: one line's items keep their order
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes, edges: [], views: [view] }, report };
}

function writeMermaidMindmap(model, viewId) { // it never throws: what a host built that breaks it is said in one comment
  try { return mermaidNoDirective(mmrWrite(model, viewId)); } catch (e) {
    let why = '(unreadable)';
    try { why = mermaidTxt(e && e.message || e).split('\n')[0]; } catch { try { why = mermaidTxt(e).split('\n')[0]; } catch {} }
    return mermaidNoDirective(`%% not written: the model (${why})\n`);
  }
}

function mmrWrite(model, viewId) {
  // the model as validate() reads it: a value String() throws on (JSON's {"toString":1}) left out (audit 23)
  model = unreadable(model).model;
  const m = model && typeof model === 'object' ? model : {}, arr = x => (Array.isArray(x) ? x : []), isObj = x => !!x && typeof x === 'object';
  // text of any value: an object whose toString is no function (JSON's {"toString":1}) gives its tag, not a throw (audit 23)
  const txt = mermaidTxt;
  const flat = s => txt(s).replace(/\r\n|\r|\n/g, '\\n').replace(/[\u2028\u2029\u0085\v\f]/g, ' '), has = x => x != null && x !== '', str = x => typeof x === 'string';
  const views = arr(m.views).filter(isObj);
  const view = viewId != null ? views.find(v => v.id === viewId) : views.find(v => v.diagram === 'mindmap');
  if (viewId != null && !view) return `%% not written: view ${flat(viewId)}, which the model does not have\n`;
  if (!view) return '%% not written: the model, which has no mindmap view\n';
  if (view.diagram !== 'mindmap') return `%% not written: view ${flat(view.id)}, a ${flat(mermaidSaid(view.diagram))} view, not a mindmap one\n`;
  const out = [], notWritten = [], lose = (id, what) => notWritten.push(`${flat(id)}: ${flat(what)}`);
  // the title as text (a number or true too, audit 23), as it is only when YAML reads it as text: a letter first, and
  // not one of YAML's null or boolean words; a title that is no text is not written
  const word = x => ['string', 'number', 'boolean'].includes(typeof x) ? String(x) : '', title = word(view.title) || word(m.title);
  const yamlText = t => /^\p{L}[\p{L}\p{N} _.,()-]*$/u.test(t) && !t.endsWith(' ') && !/^(null|true|false|yes|no|on|off|y|n)$/i.test(t) ? t : mermaidYamlJson(t);
  if (title) out.push('---', `title: ${yamlText(title)}`, '---');
  const hintable = s => str(s) && s !== '' && s.trim() === s && !/[\r\n\u0085\v\f]/.test(s) && mermaidHintOk(s);
  const okId = s => hintable(s) && !s.includes('->');
  if (view.id != null && view.id !== MMR_VIEW) { if (okId(view.id)) out.push(`%% id: ${view.id}`); else lose(view.id, "the view's id, which a comment cannot hold"); }
  out.push('mindmap');

  // the shown topics, their children in nodeIds order; the first with no shown parent is the root
  const byId = new Map(), shown = new Map(), kids = new Map(), roots = [];
  for (const n of arr(m.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (isObj(n) && !byId.has(n.id)) byId.set(n.id, n); // a card the view alone holds (view.nodes), written as a model one (audit 22)
  for (const id of arr(view.nodeIds)) {
    const n = byId.get(id);
    if (!n || shown.has(id)) continue;
    if (n.type !== 'mindmap.Topic' || !okId(n.id)) { notWritten.push(`${flat(n.id)} (${flat(n.type)})`); continue; }
    shown.set(id, n);
  }
  // each one hangs from its nearest shown ancestor, as the view draws it (mmIndex.up); each hidden one walked once
  const A = new Map(), CYC = Symbol(), parentOf = id => { const p = byId.get(id).parent; return typeof p === 'string' && p !== '' && byId.has(p) && byId.get(p).type === 'mindmap.Topic' ? p : null; };
  const up = id => { const path = [id], seen = new Set(path); let p = parentOf(id);
    while (p != null && !shown.has(p) && !A.has(p) && !seen.has(p)) { path.push(p); seen.add(p); p = parentOf(p); }
    const r = p == null ? null : seen.has(p) ? CYC : shown.has(p) ? p : A.get(p); path.slice(1).forEach(x => A.set(x, r)); return r; };
  for (const n of shown.values()) {
    const u = up(n.id);
    if (u === CYC) continue;
    if (u != null) { if (!kids.has(u)) kids.set(u, []); kids.get(u).push(n); } else roots.push(n);
  }
  for (const r of roots.slice(1)) lose(r.id, 'a further root, which Mermaid refuses: it and what it holds');
  const ent = c => `#${c.codePointAt(0)};`, enc = s => s.replace(/[#"%<`]/g, c => (c === '"' ? '#quot;' : ent(c)));
  const bareOk = s => s !== '' && s.trim() === s && !/[()[\]{}\r\n#%<]/.test(s) && !MMR_LEAD.test(s);
  const idOk = s => s.trim() === s && !/[()[\]{}\r\n]/.test(s) && !MMR_LEAD.test(s) && s !== '';
  const present = isObj(view.present) ? view.present : {};
  const stack = roots.map((r, k) => [r, 0, !k]).reverse(), done = new Set(); // a further root's branch is walked, not written
  let deep = false;
  while (stack.length) {
    const [n, d, w] = stack.pop();
    if (done.has(n.id)) continue;
    done.add(n.id);
    if (!w) { for (const k of kids.get(n.id) || []) stack.push([k, d + 1, false]); continue; }
    const pad = '  '.repeat(Math.min(d, MMR_DEEP) + 1), mer = isObj(n.ext) && isObj(n.ext.mermaid) ? n.ext.mermaid : {};
    if (d > MMR_DEEP && !deep) { deep = true; lose(n.id, `deeper than ${MMR_DEEP} levels, so it and what lies below it are written at level ${MMR_DEEP}`); }
    const lab = mermaidText(n.label), label = str(lab) ? lab : ''; // a number or true as its text (audit 31)
    if (!str(lab)) lose(n.id, has(lab) ? 'its label, which is not text' : 'no label, read as an empty one');
    let pEntry; try { pEntry = Object.hasOwn(present, n.id) ? present[n.id] : undefined; } catch {}
    let pSide; if (isObj(pEntry)) { try { pSide = Object.hasOwn(pEntry, 'side') ? pEntry.side : undefined; } catch {} }
    const sh = MMR_OPEN.get(mer.shape), md = mer.markdown === true, side = pSide;
    if (/\r/.test(label)) lose(n.id, 'a carriage return in its label, written as a line break');
    if (has(mer.shape) && !sh) lose(n.id, `shape ${mermaidSaid(mer.shape)}, which Mermaid's mindmap does not have`);
    if (side === 'left' || side === 'right') out.push(`${pad}%% side: ${side}`);
    if (has(n.opensView)) { if (hintable(n.opensView)) out.push(`${pad}%% opens: ${n.opensView}`); else lose(n.id, 'its opensView, which a comment cannot hold'); }
    if (!sh && !md && bareOk(label) && n.id === mmrSlug(label)) out.push(pad + label);
    else {
      const [o, c] = sh || ['[', ']'];
      const body = md ? `"\`${enc(label).replace(/\r\n|\r/g, '\n').replace(/\n(\s*)%%/g, '\n$1#37;%')}\`"` : /^[^()[\]{}"#%<`\r\n]+$/.test(label) && label.trim() === label && !(o === '(' && label[0] === '-') ? label : `"${enc(label).replace(/\r\n|\r|\n/g, '<br>')}"`;
      const safeId = idOk(n.id) && !(n.id === '-' && o.startsWith(')')) && !MMR_LEAD.test(n.id + o);
      if (!safeId) out.push(`${pad}%% id: ${n.id}`);
      out.push(`${pad}${safeId ? n.id : 't'}${o}${body}${c}`);
    }
    if (has(mer.icon)) { if (str(mer.icon) && !/[)\r\n]/.test(mer.icon) && mermaidHintOk(mer.icon)) out.push(`${pad}::icon(${mer.icon})`); else lose(n.id, 'its icon, which ::icon() cannot hold'); }
    if (has(mer.classes)) { if (str(mer.classes) && mer.classes.trim() === mer.classes && !/[\r\n\u0085\v\f]/.test(mer.classes) && mermaidHintOk(mer.classes)) out.push(`${pad}:::${mer.classes}`); else lose(n.id, 'its classes, which ::: cannot hold'); }
    for (const k of Object.keys(n)) if (!['id', 'type', 'label', 'parent', 'opensView', 'ext'].includes(k)) lose(n.id, k === 'props' ? 'its props' : `property ${k}`);
    if (isObj(n.ext)) for (const k of Object.keys(n.ext)) if (k !== 'mermaid') lose(n.id, `its ext.${k}`);
    for (const k of Object.keys(mer)) if (!['shape', 'icon', 'classes', 'markdown'].includes(k)) lose(n.id, `its ext.mermaid.${k}`);
    const ks = kids.get(n.id) || [];
    for (let k = ks.length - 1; k >= 0; k--) stack.push([ks[k], d + 1, true]);
  }
  for (const n of shown.values()) if (!done.has(n.id)) lose(n.id, 'in a cycle of parents, so no root holds it');
  for (const e of arr(m.edges)) if (isObj(e) && (shown.has(e.from) || shown.has(e.to))) notWritten.push(`${flat(e.id)} (${flat(e.type)}): a mindmap has no lines`);
  for (const x of notWritten) out.push(`%% not written: ${x}`);
  const t = mermaidNoDirective(out.join('\n') + '\n'); // over the reader's limit, it cannot be read again, and says so in its last line
  return t.length > MMR_LIMIT ? t + `%% not written: text the reader reads back: this is ${t.length} characters, over its limit of ${MMR_LIMIT}\n` : t;
}
/* ---------- Structurizr JSON: a reader (notes/milestone-2.md §8.3, M2.10; risks.md R1 to R3) ----------
   Written against Structurizr's workspace JSON (the workspace's published schema, structurizr/json), as the Structurizr
   CLI's `export -f json` writes it. Internal: the CLI (`umlimator.py import`) imports this file through Node; a host gets
   it once the registry is public. Its helpers are its own (sz...), since the readers share one scope in
   lib/umlimator-all.js. There is no writer (§13).

   readStructurizr(workspace) -> { model, report }: a version-2 model in model.md row 23's vocabulary, typed C4, and a
   report of what was not read as written, each item { path, status, message }: `path` where in the workspace it is
   (`model.softwareSystems[0].containers[2]`), status `skipped` or `approximated` (R1). `workspace` is the parsed JSON, or
   its text (refused over SZ_LIMIT characters). It never throws, and reads at most SZ_MAX elements and SZ_MAX
   relationships, deployment nodes SZ_DEEP deep (deeper read flat from there), whatever the input (R2); its report lists
   SZ_MAX_SAID items, then counts the rest in one. A parsed object
   may hold one list or string in many places, so every list entry and every character of text read is also counted, each
   time it is reached, against SZ_WORK and SZ_CHARS: the counts alone would not bound the work. Every table keyed
   by a name or an id is a Map, so `__proto__` and `constructor` are ordinary names, and the input's fields are read as
   own properties only.

   - People, software systems, their containers and those containers' components are c4.Person, c4.SoftwareSystem,
     c4.Container and c4.Component, owned by `parent`; deployment nodes c4.DeploymentNode, nested by `parent`; container
     instances c4.ContainerInstance, labelled as their container, `props.container` naming it. `description` and
     `technology` go to props; `location: "External"` or the tag External sets `external`.
   - Ids (R3): an element's `properties["structurizr.dsl.identifier"]` when the DSL wrote one (and it is not a UUID the DSL
     made up for an unnamed element), else its name slugged; an instance's `<container>-<instanceId>`; a relationship's
     identifier, else `<from>-<to>`; each the next free of base, base-2, base-3 ..., identifiers first. Never Structurizr's
     numeric ids, which change when the workspace is regenerated, so two exports of one DSL file read to one model.
   - Shapes: as Structurizr finds an element's style, its tags in order, each tag's styles in the order written, a later
     shape winning over an earlier (views.configuration.styles.elements); the map's shape it names goes to `props.shape`
     when it is not the type's own (a person's person, the rest's box). A shape the map lacks is a box, approximated.
   - Views: each kind as its c4 view, its key slugged as id, its `subject` the software system or container it is scoped
     to, `nodeIds` its elements; a container, component or dynamic view lists its subject, as Structurizr draws it as a
     boundary; an element of a level the view does not draw (validate's c4-level: a container in a landscape view) is left
     out, skipped, and so is an owner listed with what it holds unless it is the subject (only the subject is a boundary);
     a dynamic view's steps, ordered by `order`, are its `edges`, each relationship once (S13); a step naming an implied
     relationship is the relationship it is implied by when the view draws that one's ends, else the implied one, kept as a
     relationship of the model when the view draws its ends (approximated either way); a deployment view's
     environment is in its title; a view's automatic layout gives its direction.
   - Skipped, each reported: implied relationships but those a dynamic view's step keeps (`linkedRelationshipId`: the C4
     type works them out, §5.2), software
     system instances, infrastructure nodes and custom elements and their relationships, groups, filtered, custom and
     image views, perspectives, element properties but the identifier, urls, documentation and decisions, themes,
     animations, element positions, style fields but an element's shape, relationship styles, a deployment node's shape,
     an instance's own tags, a relationship between an element and its own owner or between a static element and a
     deployment one (validate's c4-relationship refuses both); an asynchronous relationship is drawn as any other (approximated). A static view's own list
     of relationships is not read: the type draws a view's lines from the model. */
const SZ_LIMIT = 1 << 20; // characters of JSON text; a parsed object is held to counts instead
const SZ_MAX = 10000; // the most elements, and the most relationships, read (R2)
const SZ_MAX_SAID = 1000; // the most report items listed; the rest are counted in one
const SZ_DEEP = 64; // deployment nodes nested deeper are read flat from there (R2)
const SZ_WORK = 500000; // the most list entries walked in all, a shared list counted each time it is reached (R2)
const SZ_CHARS = 16 * SZ_LIMIT; // the most characters of text read in all, counted the same way (R2)
const SZ_SHAPE = new Map(Object.entries({ person: 'person', robot: 'robot', webbrowser: 'browser', window: 'window', terminal: 'terminal', shell: 'terminal',
  mobiledevicelandscape: 'mobile', mobiledeviceportrait: 'mobile', cylinder: 'cylinder', pipe: 'pipe', folder: 'folder', hexagon: 'hexagon', box: 'box', roundedbox: 'box' }));
// [the workspace's list, the view's diagram, its field naming the subject, the word in a title made for it]
const SZ_VIEWS = [['systemLandscapeViews', 'c4.landscape', null, 'system landscape'], ['systemContextViews', 'c4.context', 'softwareSystemId', 'system context'],
  ['containerViews', 'c4.container', 'softwareSystemId', 'containers'], ['componentViews', 'c4.component', 'containerId', 'components'],
  ['dynamicViews', 'c4.dynamic', 'elementId', 'dynamic'], ['deploymentViews', 'c4.deployment', 'softwareSystemId', 'deployment']];
const SZ_SUBJECT = { 'c4.context': ['c4.SoftwareSystem'], 'c4.container': ['c4.SoftwareSystem'], 'c4.component': ['c4.Container'], 'c4.dynamic': ['c4.SoftwareSystem', 'c4.Container'], 'c4.deployment': ['c4.SoftwareSystem'] };
// what each level of view draws, as validate()'s c4-level has it: a dynamic view the level of its subject (c4.dynamic's
// dynLevel), a component view only its subject's components, a deployment view of a system only its containers' instances
const SZ_LEVEL = { 'c4.landscape': ['c4.Person', 'c4.SoftwareSystem'], 'c4.context': ['c4.Person', 'c4.SoftwareSystem'], 'c4.container': ['c4.Person', 'c4.SoftwareSystem', 'c4.Container'],
  'c4.component': ['c4.Person', 'c4.SoftwareSystem', 'c4.Container', 'c4.Component'], 'c4.deployment': ['c4.DeploymentNode', 'c4.ContainerInstance'] };
const SZ_WORD = { 'c4.Person': 'a person', 'c4.SoftwareSystem': 'a software system', 'c4.Container': 'a container', 'c4.Component': 'a component', 'c4.DeploymentNode': 'a deployment node', 'c4.ContainerInstance': 'a container instance' };
const SZ_ID = 'structurizr.dsl.identifier';
// a deployment-side element (a deployment node, a container instance), which a relationship joins only to another
const szDeploy = r => r.node.type === 'c4.DeploymentNode' || r.node.type === 'c4.ContainerInstance';
const szOrder = new Intl.Collator('en', { numeric: true }).compare; // a dynamic view's steps: 2 before 10
const SZ_UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const szOwn = (o, k) => (o !== null && typeof o === 'object' && Object.hasOwn(o, k) ? o[k] : undefined);
const szSlug = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_.]+/gu, '-').replace(/^[-.]+|[-.]+$/g, '');
const szDocumented = x => ['sections', 'decisions'].some(k => { const v = szOwn(szOwn(x, 'documentation'), k); return Array.isArray(v) && v.length > 0; });
const szKey = x => (typeof x === 'string' || typeof x === 'number' ? String(x) : undefined); // Structurizr's ids are text; a number is read as its text

// the first of base, base-2, base-3 ... not in used, resuming where the last ask for base stopped (R2)
function szFree(used, next, base) {
  let k = next.get(base) || 1, id = k > 1 ? `${base}-${k}` : base;
  while (used.has(id)) id = `${base}-${++k}`;
  next.set(base, k); used.add(id);
  return id;
}

function readStructurizr(workspace) {
  const report = [], recs = [], rels = [], views = [];
  try { return szRead(workspace, report, recs, rels, views); } catch { // a getter that throws, a revoked proxy: what a host built
    report.length = recs.length = rels.length = views.length = 0;
    report.push({ path: '', status: 'skipped', message: 'the input threw when it was read: nothing read' });
    return { model: { schemaVersion: 2, root: 'landscape', nodes: [], edges: [], views: [{ id: 'landscape', diagram: 'c4.landscape', nodeIds: [] }] }, report };
  }
}

function szRead(workspace, report, recs, rels, views) {
  // the report lists SZ_MAX_SAID items, then counts the rest in one last item kept current (audit 30), as DBML's does (R2)
  let tail = null, at = -1, more = 0;
  const say = (path, status, message) => {
    if (report.length < SZ_MAX_SAID) { report.push({ path, status, message }); return; }
    if (report[at] !== tail || !tail) { tail = { path: '', status: 'skipped', message: '' }; at = report.push(tail) - 1; more = 0; }
    tail.message = `${++more} more items like these: not listed`;
  };
  const pending = [], bySid = new Map(), relBySid = new Map(), implied = new Map(), groups = new Set();
  let title;
  const done = () => {
    const nodes = recs.map(r => r.node), edges = rels.map(r => r.edge);
    if (!views.length) {
      if (nodes.length) say('views', 'approximated', 'the workspace has no view that is read: a landscape view shows its people and software systems');
      views.push({ id: 'landscape', diagram: 'c4.landscape', ...(title ? { title: `${title}: system landscape` } : {}),
        nodeIds: nodes.filter(n => n.type === 'c4.Person' || n.type === 'c4.SoftwareSystem').map(n => n.id) });
    }
    return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: views[0].id, nodes, edges, views }, report };
  };
  // what is walked, counted against SZ_WORK and SZ_CHARS; past either, nothing more is read (reported once)
  let work = SZ_WORK, chars = SZ_CHARS, spent = false;
  const over = path => { if (!spent) { spent = true; say(path, 'skipped', `over ${SZ_WORK} list entries or ${SZ_CHARS} characters read in all, a shared one counted each time: this and the rest are not read`); } };
  const str = (v, path) => { // text within the budget, else undefined; a character XML cannot hold as U+FFFD, said (audit 48)
    if (typeof v !== 'string') return;
    if (v.length > chars) { chars = 0; over(path); return; }
    chars -= v.length;
    return mermaidLegal(v, what => say(path, 'approximated', mermaidRawChar(what)));
  };
  const clean = (s, at) => mermaidLegal(s, what => say(at, 'approximated', mermaidRawChar(what)));
  // a field of the wrong kind is reported and read as absent
  const list = (o, k, path) => {
    const v = szOwn(o, k), at = path ? `${path}.${k}` : k;
    if (Array.isArray(v)) {
      if (v.length <= work) { work -= v.length; return v; }
      const some = v.slice(0, work);
      work = 0; over(`${at}[${some.length}]`);
      return some;
    }
    if (v != null) say(at, 'skipped', `${k} is not a list: not read`);
    return [];
  };
  const keys = (o, path) => { // an object's own keys, counted as list entries (a shared object, each time it is reached)
    if (spent || o === null || typeof o !== 'object') return [];
    const ks = Object.keys(o);
    if (ks.length > work) { work = 0; over(path); return []; }
    work -= ks.length;
    return ks;
  };
  const text = (o, k, path) => {
    const v = szOwn(o, k);
    if (typeof v === 'string') return str(v, path ? `${path}.${k}` : k) || undefined;
    if (v != null) say(path ? `${path}.${k}` : k, 'skipped', `${k} is not text: not read`);
  };

  if (typeof workspace === 'string') {
    if (workspace.length > SZ_LIMIT) { say('', 'skipped', `the input is ${workspace.length} characters, over the limit of ${SZ_LIMIT}: nothing read`); return done(); }
    try { workspace = JSON.parse(workspace); } catch (e) { say('', 'skipped', `the input is not JSON (${e.message}): nothing read`); return done(); }
  }
  const model = szOwn(workspace, 'model');
  if (Array.isArray(workspace) || model === null || typeof model !== 'object' || Array.isArray(model)) { say('', 'skipped', 'not a Structurizr workspace (no model): nothing read'); return done(); }
  title = text(workspace, 'name', '');

  // ---- elements ----
  let fullE = false;
  const add = (path, node, base, ident) => {
    if (recs.length >= SZ_MAX) { if (!fullE) { fullE = true; say(path, 'skipped', `over ${SZ_MAX} elements: this and the rest are not read`); } return null; }
    const rec = { node, base, ident };
    recs.push(rec);
    return rec;
  };
  const unread = (x, path, what) => { // what an element holds that the model has no place for
    const other = keys(szOwn(x, 'properties'), `${path}.properties`).filter(k => k !== SZ_ID);
    if (other.length) say(`${path}.properties`, 'skipped', `${what}: properties ${other.slice(0, 5).map(k => clean(k, `${path}.properties`)).join(', ')}${other.length > 5 ? ` and ${other.length - 5} more` : ''} are not read`);
    if (list(x, 'perspectives', path).length) say(`${path}.perspectives`, 'skipped', `${what}: perspectives are not read`);
    const g = szOwn(x, 'group');
    if (typeof g === 'string' && !groups.has(g)) { groups.add(g); say(`${path}.group`, 'skipped', `group ${str(g, `${path}.group`) ?? ''}: groups are not read`); }
    if (szDocumented(x)) say(`${path}.documentation`, 'skipped', `${what}: documentation and decisions are not read`);
    if (str(szOwn(x, 'url'), `${path}.url`)) say(`${path}.url`, 'skipped', `${what}: its url is not read`);
  };
  const ident = x => { const v = str(szOwn(szOwn(x, 'properties'), SZ_ID), 'properties'); return v && !SZ_UUID.test(v) ? v : undefined; };
  const sid = (x, rec, path) => { // Structurizr's id, by which relationships and views name the element
    const k = szKey(szOwn(x, 'id'));
    if (k === undefined) return;
    if (bySid.has(k)) say(`${path}.id`, 'approximated', `id ${clean(k, `${path}.id`)} is used twice: relationships and views find the first`);
    else bySid.set(k, rec);
  };
  const relsOf = (x, path, from) => list(x, 'relationships', path).forEach((r, k) => pending.push({ x: r, path: `${path}.relationships[${k}]`, from }));
  const element = (x, path, type, parent) => {
    if (x === null || typeof x !== 'object' || Array.isArray(x)) { say(path, 'skipped', 'not an element: not read'); return null; }
    const name = text(x, 'name', path);
    if (name === undefined) { say(path, 'skipped', 'an element with no name: it and what it holds are not read'); return null; }
    const tags = (text(x, 'tags', path) || '').split(',').map(t => t.trim()).filter(Boolean), props = {};
    const description = text(x, 'description', path), technology = text(x, 'technology', path);
    if (description) props.description = description;
    if (technology) props.technology = technology;
    if (szOwn(x, 'location') === 'External' || tags.includes('External')) props.external = true;
    const rec = add(path, { type, label: name, props }, name, ident(x));
    if (!rec) return null;
    rec.parent = parent; rec.tags = tags; rec.path = path;
    sid(x, rec, path); unread(x, path, name); relsOf(x, path, rec);
    return rec;
  };

  list(model, 'people', 'model').forEach((x, k) => element(x, `model.people[${k}]`, 'c4.Person'));
  list(model, 'softwareSystems', 'model').forEach((x, k) => {
    const p = `model.softwareSystems[${k}]`, s = element(x, p, 'c4.SoftwareSystem');
    if (s) list(x, 'containers', p).forEach((y, j) => {
      const q = `${p}.containers[${j}]`, c = element(y, q, 'c4.Container', s);
      if (c) list(y, 'components', q).forEach((z, i) => element(z, `${q}.components[${i}]`, 'c4.Component', c));
    });
  });
  // deployment nodes, by a stack (never recursion): `holder` owns a node; past SZ_DEEP a node's children take its holder
  const stack = list(model, 'deploymentNodes', 'model').map((x, k) => ({ x, path: `model.deploymentNodes[${k}]`, holder: null, depth: 1 })).reverse();
  let flat = false;
  while (stack.length && !fullE) {
    const { x, path, holder, depth } = stack.pop(), d = element(x, path, 'c4.DeploymentNode', holder);
    if (!d) continue;
    const deep = depth >= SZ_DEEP, kids = list(x, 'children', path);
    if (deep && !flat && kids.length) { flat = true; say(path, 'approximated', `deployment node ${d.node.label} is nested ${SZ_DEEP} deep: the nodes it holds are read flat from there`); }
    const instances = szKey(szOwn(x, 'instances'));
    if (instances !== undefined && instances !== '1') say(`${path}.instances`, 'approximated', `deployment node ${d.node.label} stands for ${clean(instances, `${path}.instances`)} instances: it is drawn once`);
    for (const [k, what] of [['infrastructureNodes', 'an infrastructure node'], ['softwareSystemInstances', 'a software system instance']])
      list(x, k, path).forEach((y, j) => {
        const nm = str(szOwn(y, 'name'), `${path}.${k}[${j}].name`);
        say(`${path}.${k}[${j}]`, 'skipped', `${what} ${nm ? nm + ' ' : ''}is not read, nor its relationships`);
      });
    list(x, 'containerInstances', path).forEach((y, j) => {
      const q = `${path}.containerInstances[${j}]`, c = bySid.get(szKey(szOwn(y, 'containerId')));
      if (y === null || typeof y !== 'object' || !c || c.node.type !== 'c4.Container') { say(q, 'skipped', 'a container instance whose container is not read: not read'); return; }
      const n = szKey(szOwn(y, 'instanceId')) || '1', i = add(q, { type: 'c4.ContainerInstance', label: c.node.label, props: {} }, null, ident(y));
      if (!i) return;
      i.parent = d; i.container = c; i.instance = n;
      const ni = clean(n, `${q}.instanceId`);
      if (str(szOwn(y, 'tags'), q)?.split(',').some(t => t.trim() && t.trim() !== 'Container Instance')) say(`${q}.tags`, 'skipped', `instance ${ni} of ${c.node.label}: its own tags are not read (its container's are)`);
      sid(y, i, q); unread(y, q, `instance ${ni} of ${c.node.label}`); relsOf(y, q, i);
    });
    for (let k = kids.length - 1; k >= 0; k--) stack.push({ x: kids[k], path: `${path}.children[${k}]`, holder: deep ? holder : d, depth: deep ? depth : depth + 1 });
  }
  for (const [k, what] of [['softwareSystemInstances', 'a software system instance'], ['infrastructureNodes', 'an infrastructure node'], ['customElements', 'a custom element']])
    if (list(model, k, 'model').length) say(`model.${k}`, 'skipped', `${what} is not read`);

  // ---- relationships ----
  let fullR = false, impliedCount = 0;
  for (const { x, path, from } of pending) {
    if (x === null || typeof x !== 'object' || Array.isArray(x)) { say(path, 'skipped', 'not a relationship: not read'); continue; }
    // a static element's linked relationship is implied; an instance's is replicated from its container's, and read (§7.5.3)
    const k = szKey(szOwn(x, 'id')), linked = szKey(szOwn(x, 'linkedRelationshipId'));
    if (linked !== undefined && from.node.type !== 'c4.ContainerInstance' && from.node.type !== 'c4.DeploymentNode') { if (k !== undefined) implied.set(k, { linked, x, from }); impliedCount++; continue; }
    if (rels.length === SZ_MAX) { if (!fullR) { fullR = true; say(path, 'skipped', `over ${SZ_MAX} relationships: this and the rest are not read`); } continue; }
    const to = bySid.get(szKey(szOwn(x, 'destinationId')));
    if (!to) { say(path, 'skipped', `a relationship from ${from.node.label} whose destination is not read: not read`); continue; }
    // one between an element and its own owner, or its owner's owner (Structurizr refuses it; the C4 type can not hold it)
    const owner = [[from, to], [to, from]].find(([a, b]) => { for (let p = a.parent, n = 0; p && n <= SZ_DEEP + 4; p = p.parent, n++) if (p === b) return true; return false; });
    if (owner) { say(path, 'skipped', `a relationship between ${owner[0].node.label} and its own owner ${owner[1].node.label}: not read`); continue; }
    // one between a static element and a deployment one (validate's c4-relationship refuses it, audit 69)
    if (szDeploy(from) !== szDeploy(to)) { say(path, 'skipped', `a relationship between ${from.node.label}, ${szDeploy(from) ? 'a deployment element' : 'a static element'}, and ${to.node.label}, ${szDeploy(to) ? 'a deployment element' : 'a static element'}: a relationship joins two static elements or two deployment elements: not read`); continue; }
    const description = text(x, 'description', path), technology = text(x, 'technology', path);
    const edge = { type: 'c4.Relationship', from, to, ...(description ? { label: description } : {}), ...(technology ? { props: { technology } } : {}) };
    const r = { edge, ident: ident(x) };
    if (k !== undefined) { if (relBySid.has(k)) say(`${path}.id`, 'approximated', `relationship id ${clean(k, `${path}.id`)} is used twice: views find the first`); else relBySid.set(k, r); }
    rels.push(r);
    unread(x, path, `relationship ${from.node.label} → ${to.node.label}`);
    if (szOwn(x, 'interactionStyle') === 'Asynchronous') say(`${path}.interactionStyle`, 'approximated', `relationship ${from.node.label} → ${to.node.label} is asynchronous: it is drawn as any other`);
  }
  // (the count is said here and set when the views are read: a dynamic view's step may keep one)
  const impliedSaid = impliedCount ? report[report.push({ path: 'model', status: 'skipped' }) - 1] : null;

  // ---- ids (R3): identifiers first, so a name never takes one; then the rest in order ----
  const used = new Set(), next = new Map(), plain = /^[A-Za-z0-9_.-]+$/;
  const fallback = { 'c4.Person': 'person', 'c4.SoftwareSystem': 'system', 'c4.Container': 'container', 'c4.Component': 'component', 'c4.DeploymentNode': 'node' };
  const baseOf = r => (r.node.type === 'c4.ContainerInstance' ? `${r.container.node.id}-${szSlug(r.instance) || '1'}` : szSlug(r.base) || fallback[r.node.type]);
  for (const r of recs) if (r.ident && plain.test(r.ident) && !used.has(r.ident)) { r.node.id = r.ident; used.add(r.ident); }
  for (const r of rels) if (r.ident && plain.test(r.ident) && !used.has(r.ident)) { r.edge.id = r.ident; used.add(r.ident); }
  for (const r of recs) if (r.node.id === undefined) r.node.id = szFree(used, next, baseOf(r));
  for (const r of rels) if (r.edge.id === undefined) r.edge.id = szFree(used, next, `${r.edge.from.node.id}-${r.edge.to.node.id}`);
  // ends, owners and references by id, now that every element has one; a shape from the styles
  const styles = new Map(), vs = szOwn(workspace, 'views'), conf = szOwn(vs, 'configuration'); // a tag's shape: its last style's, mapped once
  const looks = new Set();
  list(szOwn(conf, 'styles'), 'elements', 'views.configuration.styles').forEach(s => {
    const tag = str(szOwn(s, 'tag'), 'views.configuration.styles.elements'), shape = str(szOwn(s, 'shape'), 'views.configuration.styles.elements');
    if (tag !== undefined && shape !== undefined) styles.set(tag, { shape, mapped: SZ_SHAPE.get(shape.toLowerCase()) });
    for (const k of keys(s, 'views.configuration.styles.elements')) if (k !== 'tag' && k !== 'shape') looks.add(k);
  });
  if (looks.size) say('views.configuration.styles.elements', 'skipped', `element styles: only shape is read, not ${[...looks].slice(0, 20).map(k => clean(k, 'views.configuration.styles.elements')).join(', ')}`);
  if (list(szOwn(conf, 'styles'), 'relationships', 'views.configuration.styles').length) say('views.configuration.styles.relationships', 'skipped', 'relationship styles are not read');
  if (list(conf, 'themes', 'views.configuration').length) say('views.configuration.themes', 'skipped', 'themes are not read: shapes come from the workspace\'s own styles');
  for (const r of recs) {
    const n = r.node;
    if (r.parent) n.parent = r.parent.node.id;
    if (r.container) n.props.container = r.container.node.id;
    if (r.tags) {
      let style;
      for (const t of r.tags) style = styles.get(t) ?? style;
      if (style && n.type === 'c4.DeploymentNode') { say(r.path, 'skipped', `${n.label}: a deployment node's shape ${style.shape} is not read`); style = undefined; }
      const own = n.type === 'c4.Person' ? 'person' : 'box', { shape, mapped } = style || {};
      if (shape && !mapped) say(r.path, 'approximated', `${n.label}: shape ${shape} is drawn as a box`);
      if (shape && (mapped || 'box') !== own) n.props.shape = mapped || 'box';
    }
    if (!Object.keys(n.props).length) delete n.props;
  }
  for (const r of rels) { r.edge.from = r.edge.from.node.id; r.edge.to = r.edge.to.node.id; }

  // ---- views ----
  const vused = new Set(), vnext = new Map(), kept = new Map(), heldBy = new Map(), recById = new Map(recs.map(r => [r.node.id, r]));
  /* a dynamic view's step naming an implied relationship (Structurizr's, a level above the relationship it is implied by): the
     relationship it is implied by when the view draws both its ends; else the implied one, kept as a relationship of the
     model, when the view draws both of its ends (a dynamic view's steps are never lifted, notes/milestone-2.md §7.5.2);
     else the one it is implied by, reported as not drawn. An end is drawn when the view shows it and it is not drawn as a
     boundary: the view's subject, or an element owning another the view shows */
  const first = (s, k = 5) => { const out = []; for (const x of s) { out.push(x); if (out.length === k) break; } return out; };
  const impliedStep = (k, v, shown, q, id, n) => {
    const { linked, x, from } = implied.get(k), r = relBySid.get(linked);
    if (!heldBy.has(v)) { const held = new Set(); heldBy.set(v, held);
      for (const sid of shown) { const s = recById.get(sid); if (s) for (let p = s.parent; p && !held.has(p.node.id); p = p.parent) held.add(p.node.id); } }
    const held = heldBy.get(v), drawn = rec => !!rec && shown.has(rec.node.id) && rec.node.id !== v.subject && !held.has(rec.node.id);
    if (r && drawn(recById.get(r.edge.from)) && drawn(recById.get(r.edge.to))) { say(q, 'approximated', `view ${id}: step ${clean(String(n), q)} is an implied relationship: the relationship it is implied by, ${r.edge.id}, is the step`); return r; }
    const to = bySid.get(szKey(szOwn(x, 'destinationId')));
    if (drawn(from) && drawn(to) && szDeploy(from) === szDeploy(to)) {
      if (!kept.has(k)) {
        const description = text(x, 'description', q), technology = text(x, 'technology', q);
        const edge = { id: szFree(used, next, `${from.node.id}-${to.node.id}`), type: 'c4.Relationship', from: from.node.id, to: to.node.id, ...(description ? { label: description } : {}), ...(technology ? { props: { technology } } : {}) };
        kept.set(k, { edge }); rels.push(kept.get(k));
      }
      const e = kept.get(k).edge;
      say(q, 'approximated', `view ${id}: step ${clean(String(n), q)} is an implied relationship: it is kept as the model's relationship ${e.id}, ${from.node.label} → ${to.node.label}`);
      return kept.get(k);
    }
    if (r) say(q, 'skipped', `view ${id}: step ${clean(String(n), q)} is an implied relationship: neither it nor the relationship it is implied by, ${r.edge.id}, is between two elements the view draws, so the step is not drawn`);
    return r;
  };
  for (const [key, diagram, field, word] of SZ_VIEWS) list(vs, key, 'views').forEach((x, k) => {
    const path = `views.${key}[${k}]`;
    if (x === null || typeof x !== 'object' || Array.isArray(x)) { say(path, 'skipped', 'not a view: not read'); return; }
    const vkey = text(x, 'key', path), id = szFree(vused, vnext, (vkey && szSlug(vkey)) || szSlug(word));
    const v = { id, diagram };
    let subject = field && bySid.get(szKey(szOwn(x, field)));
    if (subject && !SZ_SUBJECT[diagram].includes(subject.node.type)) { say(`${path}.${field}`, 'skipped', `view ${id}: ${subject.node.label} is not what a ${word} view is scoped to`); subject = null; }
    else if (!subject && field && szOwn(x, field) != null) say(`${path}.${field}`, 'skipped', `view ${id}: its scope is not read`);
    const env = text(x, 'environment', path), named = subject ? subject.node.label : title;
    v.title = text(x, 'title', path) || `${named ? named + ': ' : ''}${word}${env ? ', ' + env : ''}`;
    if (subject) v.subject = subject.node.id;
    const dir = szOwn(szOwn(x, 'automaticLayout'), 'rankDirection');
    if (dir != null && (typeof dir !== 'string' || !/^(TopBottom|BottomTop|LeftRight|RightLeft)$/.test(dir))) {
      const ds = szKey(dir);
      say(`${path}.automaticLayout.rankDirection`, 'skipped', `view ${id}: rank direction ${ds !== undefined ? clean(ds, `${path}.automaticLayout.rankDirection`) : ''} is not one Structurizr has: not read`);
    } else if (dir != null) {
      v.direction = /^(TopBottom|BottomTop)$/.test(dir) ? 'down' : 'right';
      if (dir === 'BottomTop' || dir === 'RightLeft') say(`${path}.automaticLayout`, 'approximated', `view ${id}: ${dir} is drawn ${v.direction === 'down' ? 'top to bottom' : 'left to right'}`);
    }
    const shown = new Set(subject && diagram !== 'c4.context' && diagram !== 'c4.deployment' ? [subject.node.id] : []);
    let lost = 0, placed = 0;
    // an element of a level the view does not draw (a container in a landscape view) is left out and said, once a view (audit 56)
    const level = diagram !== 'c4.dynamic' ? diagram : !subject ? 'c4.landscape' : subject.node.type === 'c4.SoftwareSystem' ? 'c4.container' : 'c4.component';
    const draws = r => SZ_LEVEL[level].includes(r.node.type) && !(level === 'c4.component' && r.node.type === 'c4.Component' && r.parent !== subject)
      && !(level === 'c4.deployment' && subject && r.node.type === 'c4.ContainerInstance' && r.container.parent !== subject);
    const wrong = new Set(), recs = new Map(subject ? [[subject.node.id, subject]] : []);
    for (const e of list(x, 'elements', path)) {
      const r = bySid.get(szKey(szOwn(e, 'id')));
      if (!r) lost++; else if (draws(r)) { shown.add(r.node.id); recs.set(r.node.id, r); } else wrong.add(r);
      if (szOwn(e, 'x') != null || szOwn(e, 'y') != null) placed++;
    }
    // c4-level's other half: only the subject is drawn as a boundary, so an owner listed with what it holds is left out and
    // said, as Structurizr will not add a parent and its child to one view; the child, the finer element, is kept (audit 57)
    const owners = new Set();
    if (level !== 'c4.deployment') for (const nid of shown) {
      const r = recs.get(nid);
      for (let p = r && r.parent, seen = new Set(); p && !seen.has(p); p = p.parent) {
        seen.add(p);
        if (p !== subject && shown.has(p.node.id)) owners.add(p);
      }
    }
    for (const o of owners) shown.delete(o.node.id);
    if (owners.size) say(`${path}.elements`, 'skipped', `view ${id}: ${first(owners).map(o => `${o.node.label}, ${SZ_WORD[o.node.type]}`).join('; ')}${owners.size > 5 ? `; and ${owners.size - 5} more` : ''}, ${owners.size > 1 ? 'are' : 'is'} listed with what ${owners.size > 1 ? 'they hold' : 'it holds'}, and only the view's subject is drawn as a boundary: not shown`);
    if (lost) say(`${path}.elements`, 'skipped', `view ${id}: ${lost} element${lost > 1 ? 's' : ''} not read ${lost > 1 ? 'are' : 'is'} not shown`);
    if (wrong.size) say(`${path}.elements`, 'skipped', `view ${id}: ${first(wrong).map(r => `${r.node.label}, ${SZ_WORD[r.node.type]}${r.node.type === 'c4.ContainerInstance' ? ` of ${r.container.node.label}` : ''}`).join('; ')}${wrong.size > 5 ? `; and ${wrong.size - 5} more` : ''}, ${wrong.size > 1 ? 'are' : 'is'} not drawn in a ${word} view${subject && level !== 'c4.context' ? ` of ${subject.node.label}` : ''}: not shown`);
    if (placed) say(`${path}.elements`, 'skipped', `view ${id}: element positions are not read; the view is laid out`);
    v.nodeIds = [...shown];
    if (diagram === 'c4.dynamic') {
      const steps = list(x, 'relationships', path).map((s, j) => ({ s, j, order: szKey(szOwn(s, 'order')) ?? '' }));
      steps.sort((a, b) => szOrder(a.order, b.order) || a.j - b.j);
      const seen = new Set();
      v.edges = [];
      for (const { s, j, order } of steps) {
        const q = `${path}.relationships[${j}]`, k = szKey(szOwn(s, 'id'));
        let r = relBySid.get(k);
        if (!r && implied.has(k)) r = impliedStep(k, v, shown, q, id, order || j + 1);
        if (!r) { say(q, 'skipped', `view ${id}: a step whose relationship is not read`); continue; }
        if (seen.has(r)) { say(q, 'approximated', `view ${id}: ${r.edge.id} is a step twice: the first is kept (each relationship is one step)`); continue; }
        seen.add(r); v.edges.push(r.edge.id);
        const d = str(szOwn(s, 'description'), `${q}.description`);
        if (d && d !== (r.edge.label || '')) say(q, 'approximated', `view ${id}: step ${r.edge.id} says "${d}": the relationship's own description is drawn`);
        if (szOwn(s, 'response') === true) say(q, 'approximated', `view ${id}: step ${r.edge.id} is a response: it is drawn the relationship's way`);
      }
    }
    if (list(x, 'animations', path).length) say(`${path}.animations`, 'skipped', `view ${id}: animations are not read`);
    views.push(v);
  });
  if (impliedSaid) { const n = impliedCount - kept.size;
    if (n) impliedSaid.message = `${n} implied relationship${n > 1 ? 's are' : ' is'} not read: the C4 type works them out when it draws`;
    else report.splice(report.indexOf(impliedSaid), 1); }
  for (const [key, word] of [['filteredViews', 'a filtered view'], ['customViews', 'a custom view'], ['imageViews', 'an image view']])
    list(vs, key, 'views').forEach((x, k) => {
      const vk = str(szOwn(x, 'key'), `views.${key}[${k}].key`);
      say(`views.${key}[${k}]`, 'skipped', `${word}${vk ? ' ' + vk : ''} is not read`);
    });
  if (szDocumented(workspace)) say('documentation', 'skipped', 'documentation and decisions are not read');
  return done();
}
/* ---------- DBML: an adapter over @dbml/core's parsed Database (notes/milestone-2.md §8.4, M2.11; risks.md R1 to R3) ---
   It imports nothing: a host parses DBML with @dbml/core, which it installs (`Parser.parse(text, 'dbmlv2')`), and hands
   this the Database or what `database.export()` gives (plain JSON, which drops the project, its note and database type,
   diagram views and a table's `checks {}`). Tested against the export() of a Database parsed by @dbml/core 11.0.0
   (tests/import/dbml.json): the Database-only paths (the project, diagram views, a table's checks) have no captured fixture. Internal: the CLI (`umlimator.py import x.dbml`) runs it through Node; its helpers are its
   own (db...), since the readers share one scope in lib/umlimator-all.js.

   readDbml(database) -> { model, report }: a version-2 model with one `er` view of every table, in model.md row 20's
   vocabulary, and a report of what was not read as written, each item { line, status, message }, status `skipped` or
   `approximated` (R1). A parsed object keeps no line numbers, so `line` is the item's path in the Database
   (`schemas[0].tables[2].fields[1]`), as the CLI names a JSON source's items. Ids come from the source's names (R3): a
   table's name, a column `<table>.<column>`, a relationship `<from>-<to>`, each the next free of base, base-2, ...

   - a table is an `er.Entity`; every schema's tables are read, a table of a schema other than `public` under its own
     name, reported;
   - a field is an `er.Column`: `dataType` its type's name, `primaryKey` from `pk` or the table's `[pk]` index (a
     composite key), `unique`, and `nullable` when it is neither `not null` nor a key, as SQL has it; a partial's fields
     are the table's own (@dbml/core injects them), reported;
   - a ref is an `er.Relationship` from its `1` end (the referenced columns) to its `*` end (the referring ones), `1` to
     `0..*`. In a one-to-one (`-`, both ends `1`), `1` to `0..1`, the referring end is the second, as @dbml/core's SQL
     exporters read it: of a standalone ref (`Ref: a.id - b.a_id`, the DBML documentation's form) and of an inline one
     (`a_id int [ref: - a.id]`, which @dbml/core writes referenced end first). The referring columns take `foreignKey`
     and `references`, pair by pair; it is identifying when they lie in the child's key, and its parent end is `0..1` when one of them is nullable
     (an optional parent). A many-to-many (`<>`) is one relationship `0..*` to `0..*` with no foreign key, approximated
     (DBML builds a junction table for it);
   - enums, notes, the project's note and database type, table groups, other indexes, defaults, increments, checks, a
     ref's name, note and actions, colours, records, sticky notes and diagram views are reported, not read.

   Hostile input (§8, R2): at most DB_MAX tables, DB_MAX columns and DB_MAX refs are read, and DB_NAMES column names in
   ref ends and key indexes, the rest reported once each; the report lists DB_MAX items, then counts the rest in one; no
   nesting is followed (the walk is a fixed depth: schemas, tables, fields), so a deep object costs nothing; anything
   that is not an object, or a field of the wrong kind, is skipped and reported; names are looked up in Maps, so
   `__proto__` and `constructor` are ordinary names. It never throws. */
const DB_MAX = 10000; // tables, columns, refs and report items each (§8)
const DB_NAMES = 10 * DB_MAX; // column names in ref ends and [pk] indexes, all together
const DB_WORK = 500000; // total list entries walked across the Database (R2)
const DB_VIEW = 'schema'; // the view's id (views keep their own ids, model.md rule 5)
const DB_SCHEMA = 'public'; // @dbml/core's default schema
const dbObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const dbName = x => (typeof x === 'string' && x ? x : null);

// a character written as itself that XML 1.0 cannot hold (a C0 control but tab, line feed and carriage return, U+FFFE,
// U+FFFF, a lone surrogate): dbLegal(s, bad) gives s with each as U+FFFD, bad(what) told once, naming the first, when s held
// one, as the Mermaid readers' mermaidLegal (this file imports nothing, D8), a raw one would make the model's SVG and XML
// exports not well-formed (audit 48). Linear
const DB_RAW = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/u, DB_RAWS = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu;
function dbLegal(s, bad) {
  const m = DB_RAW.exec(s);
  if (!m) return s;
  bad?.(`the character U+${m[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}, which SVG or XML cannot hold, is read as U+FFFD`);
  return s.replace(DB_RAWS, '\uFFFD');
}

function readDbml(database) {
  const report = [], nodes = [], edges = [], used = new Set(), next = new Map();
  let title = null, more = 0;
  const say = (line, status, message) => {
    if (report.length < DB_MAX) report.push({ line, status, message }); else more++;
  };
  const model = () => ({ schemaVersion: 2, ...(title ? { title } : {}), root: DB_VIEW, nodes, edges,
    views: [{ id: DB_VIEW, diagram: 'er', nodeIds: nodes.map(n => n.id) }] });
  const free = base => { // the first of base, base-2, ... not taken; an id never holds "->" (model.md rule 5)
    base = base.replace(/->+/g, '-');
    let k = next.get(base) || 1, id = k > 1 ? `${base}-${k}` : base;
    while (used.has(id)) id = `${base}-${++k}`;
    next.set(base, k); used.add(id);
    return id;
  };
  // a name or type as the model keeps it: a character XML cannot hold as U+FFFD, said (audit 48); the source's own text
  // stays the key refs and indexes look it up by
  const legal = (v, at) => v && dbLegal(v, message => say(at, 'approximated', message));
  const clean = s => (typeof s === 'string' ? dbLegal(s) : s);
  const named = () => { // columns after every table (names first, R3)
    for (const n of nodes) for (const c of n.members) if (!c.id) c.id = free(`${n.id}.${c.label}`);
  };
  try {
    if (!dbObj(database) || !Array.isArray(database.schemas)) {
      say('', 'skipped', 'not a parsed DBML Database (parse the text with @dbml/core first): nothing read');
      return { model: model(), report };
    }
    title = legal(dbName(database.name), 'name'); // a project's name: a Database has it, its export() does not
    // `schema.table` and an alias -> { node, cols: Map name -> column }
    const tables = new Map(), aliases = new Map(), refs = [], notNull = new Set();
    const count = { tables: 0, columns: 0, refs: 0, names: 0 };
    const full = (what, at) => {
      const n = count[what]++;
      if (n === DB_MAX) say(at, 'skipped', `over ${DB_MAX} ${what}: the rest are not read`);
      return n >= DB_MAX;
    };
    const names = (n, at) => { // n more column names in a ref or a key index: over DB_NAMES, it and the rest not read
      if (!Number.isInteger(n) || n < 0) { say(at, 'skipped', 'a column list with an invalid length: not read'); return true; }
      if (count.names + n <= DB_NAMES) { count.names += n; return false; }
      if (count.names <= DB_NAMES) {
        say(at, 'skipped', `over ${DB_NAMES} column names in refs and keys: the rest are not read`);
      }
      count.names = DB_NAMES + 1;
      return true;
    };
    let work = DB_WORK, spent = false;
    const over = at => { if (!spent) { spent = true; say(at, 'skipped', `over ${DB_WORK} list entries: the rest are not read`); } };
    const list = (v, at, fn) => {
      const n = v.length;
      if (!Number.isInteger(n) || n < 0) { say(at, 'skipped', 'a list with an invalid length: not read'); return; }
      for (let i = 0; i < n; i++) {
        if (work <= 0) { over(`${at}[${i}]`); return; }
        work--;
        if (!(i in v)) continue;
        fn(v[i], i);
      }
    };
    const extra = (x, at, what, keys) => {
      for (const [k, word] of keys) {
        const v = x[k];
        if (v == null || v === false || (Array.isArray(v) && !v.length)) continue;
        say(at, 'skipped', `${what}: ${word} not read`);
      }
    };
    extra(database, '', 'the database', [['notes', 'its sticky notes are'], ['records', 'its records are'],
      ['note', 'its note is'], ['databaseType', 'its database type is'], ['diagramViews', 'its diagram views are']]);
    list(database.schemas, 'schemas', (s, si) => {
      const sat = `schemas[${si}]`;
      if (!dbObj(s)) return say(sat, 'skipped', 'a schema that is not an object');
      const sname = dbName(s.name) || DB_SCHEMA, safeSname = clean(sname);
      for (const [k, word] of [['enums', 'enum'], ['tableGroups', 'table group']]) {
        if (s[k] == null) continue;
        if (!Array.isArray(s[k])) { say(`${sat}.${k}`, 'skipped', `${k} is not a list`); continue; }
        list(s[k], `${sat}.${k}`, (x, i) => {
          const ename = dbName(x && x.name);
          say(`${sat}.${k}[${i}]`, 'skipped', `${word} ${ename ? clean(ename) : '(unnamed)'}: not read`);
        });
      }
      if (Array.isArray(s.deps) && s.deps.length) {
        say(`${sat}.deps`, 'skipped', `schema ${safeSname}: its dependencies are not read`);
      }
      if (s.refs != null && !Array.isArray(s.refs)) say(`${sat}.refs`, 'skipped', 'refs is not a list');
      else if (s.refs != null) list(s.refs, `${sat}.refs`, (r, i) => refs.push([r, `${sat}.refs[${i}]`]));
      if (s.tables == null) return;
      if (!Array.isArray(s.tables)) return say(`${sat}.tables`, 'skipped', 'tables is not a list');
      list(s.tables, `${sat}.tables`, (t, ti) => {
        const at = `${sat}.tables[${ti}]`, name = dbObj(t) && dbName(t.name);
        if (!name) return say(at, 'skipped', 'a table with no name');
        if (full('tables', at)) return;
        const key = `${sname}.${name}`, safeName = clean(name), safeKey = `${safeSname}.${safeName}`;
        if (tables.has(key)) return say(at, 'skipped', `table ${safeKey} is named twice: the second is not read`);
        if (sname !== DB_SCHEMA) {
          say(at, 'approximated', `table ${safeKey}: its schema is not kept, so it is read as ${safeName}`);
        }
        extra(t, at, `table ${safeName}`,
          [['note', 'its note is'], ['headerColor', 'its header colour is'], ['checks', 'its checks are']]);
        if (Array.isArray(t.partials) && t.partials.length) {
          say(at, 'approximated', `table ${safeName}: its partials' fields are read as its own`);
        }
        const label = legal(name, at), node = { id: free(label), type: 'er.Entity', label, members: [] };
        const cols = new Map(), rec = { node, cols };
        tables.set(key, rec);
        if (dbName(t.alias) && !aliases.has(t.alias)) aliases.set(t.alias, rec);
        nodes.push(node);
        if (!Array.isArray(t.fields)) {
          if (t.fields != null) say(`${at}.fields`, 'skipped', `table ${safeName}: fields is not a list`);
        }
        else list(t.fields, `${at}.fields`, (f, fi) => {
          const fat = `${at}.fields[${fi}]`, fname = dbObj(f) && dbName(f.name);
          if (!fname) return say(fat, 'skipped', `table ${safeName}: a field with no name`);
          if (full('columns', fat)) return;
          const safeFname = clean(fname);
          if (cols.has(fname)) {
            return say(fat, 'skipped', `${safeName}.${safeFname} is named twice: the second is not read`);
          }
          const type = dbObj(f.type) ? legal(dbName(f.type.type_name), fat) : null, props = {};
          if (type) props.dataType = type;
          else say(fat, 'approximated', `${safeName}.${safeFname}: its type is not text, so it has none`);
          if (f.pk === true) props.primaryKey = true;
          if (f.unique === true) props.unique = true;
          extra(f, fat, `${safeName}.${safeFname}`, [['note', 'its note is'], ['dbdefault', 'its default is'],
            ['increment', 'its increment is'], ['checks', 'its checks are'], ['checkIds', 'its checks are']]);
          const col = { id: '', type: 'er.Column', label: legal(fname, fat), props }; // its id by named()
          if (f.not_null === true) notNull.add(col);
          cols.set(fname, col); node.members.push(col);
        });
        if (t.indexes != null && !Array.isArray(t.indexes)) {
          say(`${at}.indexes`, 'skipped', `table ${safeName}: indexes is not a list`);
        }
        else if (t.indexes != null) list(t.indexes, `${at}.indexes`, (x, xi) => { // a [pk] index is the table's key; any other index is not read
          const xat = `${at}.indexes[${xi}]`, pk = dbObj(x) && x.pk === true;
          const rawCols = pk && Array.isArray(x.columns) ? x.columns : null, colLen = rawCols ? rawCols.length : 0;
          const colsList = rawCols && !names(colLen, xat) ? rawCols : null;
          const picked = colsList && Array.from({ length: colLen }, (_, j) => {
            const c = j in colsList ? colsList[j] : undefined;
            return dbObj(c) && c.type === 'column' ? cols.get(c.value) : undefined;
          });
          if (!picked || !picked.length || picked.includes(undefined)) {
            const what = pk ? 'a primary key index not of its columns' : 'an index';
            return say(xat, 'skipped', `table ${safeName}: ${what} is not read`);
          }
          picked.forEach(c => { c.props.primaryKey = true; });
        });
        for (const c of cols.values()) if (!notNull.has(c) && !c.props.primaryKey) c.props.nullable = true;
      });
    });
    named();
    const end = e => { // a ref's end: { rec, cols, one, name } or null
      if (!dbObj(e) || !dbName(e.tableName) || !Array.isArray(e.fieldNames)) return null;
      const fn = e.fieldNames, flen = fn.length;
      if (!Number.isInteger(flen) || flen < 1 || flen > DB_NAMES) return null;
      if ((e.relation !== '1' && e.relation !== '*') || (e.schemaName != null && !dbName(e.schemaName))) return null;
      const rec = tables.get(`${dbName(e.schemaName) || DB_SCHEMA}.${e.tableName}`)
        || (e.schemaName == null ? aliases.get(e.tableName) : undefined);
      const fnames = Array.from({ length: flen }, (_, j) => (j in fn ? fn[j] : undefined));
      const cols = rec && fnames.map(n => rec.cols.get(n));
      if (!cols || cols.includes(undefined)) return null;
      return { rec, cols, one: e.relation === '1', name: clean(`${e.tableName}.(${fnames.join(', ')})`) };
    };
    const width = e => {
      if (!dbObj(e) || !Array.isArray(e.fieldNames)) return 0;
      const n = e.fieldNames.length;
      return Number.isInteger(n) && n >= 0 ? n : NaN;
    };
    for (const [r, at] of refs) {
      if (full('refs', at)) continue;
      const eps = dbObj(r) && Array.isArray(r.endpoints) && r.endpoints.length === 2 && 0 in r.endpoints && 1 in r.endpoints ? r.endpoints : null;
      if (eps && names(width(eps[0]) + width(eps[1]), at)) continue;
      const ends = eps ? [end(eps[0]), end(eps[1])] : [null];
      if (ends.includes(null)) {
        say(at, 'skipped', 'a ref whose ends are not two columns of tables read: not read');
        continue;
      }
      if (r.inactive === true) {
        say(at, 'skipped', `ref ${ends[0].name} - ${ends[1].name}: inactive, so not read`);
        continue;
      }
      // the `*` end refers; in a one-to-one the second, standalone or inline, as @dbml/core's own SQL exporters have it
      // (`Ref: a.id - b.a_id`: b.a_id refers, audit 59); a many-to-many is drawn from the end written first
      let [child, parent] = r.name === undefined || ends.every(e => e.one) ? [ends[1], ends[0]] : ends;
      if (child.one && !parent.one) [child, parent] = [parent, child];
      const what = `ref ${child.name} -> ${parent.name}`;
      extra(r, at, what, [['name', 'its name is'], ['note', 'its note is'], ['onDelete', 'its delete action is'],
        ['onUpdate', 'its update action is'], ['color', 'its colour is']]);
      if (!child.one && !parent.one) { // many-to-many: no column refers; drawn first end to second
        say(at, 'approximated', `${what}: a many-to-many is one relationship with no foreign key`);
        edges.push({ id: free(`${child.rec.node.id}-${parent.rec.node.id}`), type: 'er.Relationship',
          from: child.rec.node.id, to: parent.rec.node.id,
          props: { identifying: false, ends: { from: { multiplicity: '0..*' }, to: { multiplicity: '0..*' } } } });
        continue;
      }
      if (child.cols.length !== parent.cols.length) {
        say(at, 'skipped', `${what}: its two ends name different numbers of columns: not read`);
        continue;
      }
      child.cols.forEach((c, i) => {
        const to = parent.cols[i].id;
        if (c.props.references && c.props.references !== to) {
          return say(at, 'approximated', `${what}: ${c.label} refers to ${c.props.references} already, which it keeps`);
        }
        c.props.foreignKey = true; c.props.references = to;
      });
      const optional = child.cols.some(c => c.props.nullable);
      edges.push({ id: free(`${parent.rec.node.id}-${child.rec.node.id}`), type: 'er.Relationship',
        from: parent.rec.node.id, to: child.rec.node.id,
        props: { identifying: child.cols.every(c => c.props.primaryKey === true),
          ends: { from: { multiplicity: optional ? '0..1' : '1' },
            to: { multiplicity: parent.one && child.one ? '0..1' : '0..*' } } } });
    }
  } catch (e) { // a host's object whose getter throws: what was read is kept
    let why = 'an error';
    try { if (e && typeof e.message === 'string') why = clean(e.message); } catch { /* a getter that throws again */ }
    say('', 'skipped', `the Database could not be read to its end (${why}): the rest is not read`);
  }
  named();
  for (const n of nodes) if (!n.members.length) delete n.members;
  if (more) report.push({ line: '', status: 'skipped', message: `${more} more items like these: not listed` });
  return { model: model(), report };
}
/* ---------- BPMN XML: a reader and a writer through bpmn-moddle (notes/milestone-4b.md §12, 4b.4; risks.md R1 to R5) ---
   It imports nothing: the caller makes a `bpmn-moddle` instance (`BpmnModdle()` from bpmn-moddle 10.3.1, which it
   installs) and passes it in, as the markdown-it plugin takes the host's markdown-it. Internal: the CLI
   (`umlimator.py import x.bpmn`, `umlimator.py export`) imports this file through Node; its helpers are its own (bx...),
   since the readers share one scope in lib/umlimator-all.js. The vocabulary is model.md row 24's, as the note's §3.1
   maps it onto BPMN 2.0.2's Table 2.1, with the extras S1 and decision 21 name.

   readBpmnXml(xml, moddle) -> promise of { model, report }: a version-2 model with one `bpmn` view per BPMNDiagram, its
   `nodeIds` the plane's shapes (a sub-process's own plane is a view with it as `subject`, which the sub-process
   `opensView`; an element with no shape goes to the first view; a file with no diagram interchange is one view), and a
   report of what was not read as written, each item { line, status, message }: `line` the element's id, status
   `skipped` or `weakened`. Ids are the file's, or its `umlimator:id` (R3). Read as written: participants (a lane of
   theirs a member, nested by `parent`), tasks (user, service), sub-processes, call activities, start, end, intermediate
   and boundary events with the definitions their kind may take, exclusive and parallel gateways, data object references
   (with their data object) and data store references, text annotations, groups (a category value names its group in
   `categoryValueRef`), documentation, sequence and message flows, associations and data associations, an exclusive
   gateway's or an activity's default flow (`props.default`, the flow's id; one that is no sequence flow out of it read is
   weakened). Weakened, kept under the element's `ext.bpmn`: a sequence flow's condition, a send or receive task's kind, a
   timer's time. A none end or throw event a message flow leaves, or a none start event one arrives at (bpmn-js draws
   them), is read as a message event and reported weakened (audit 44). Anything else (an element, an event definition or
   a marker outside the subset, an extension) is reported `skipped` and kept under the model's `ext.bpmn.skipped` as
   moddle's JSON with its parent's id; a line to it is reported too. An attribute outside the subset (startQuantity, isForCompensation, isCollection, ...) set to other
   than its default is reported once per file, by its name, and not kept; isExecutable, an engine's only, is passed over.
   A process in no pool has no place in the model: its name, its documentation, or an id the writer would not make again,
   is reported, and a second such process is read into the first and reported (audit 32); a pool's process's name and
   documentation are reported too (audit 45), and a collaboration's and a lane set's (audit 46). Positions and sizes are not
   kept (R5): the report says so once per file.

   writeBpmnXml(model, viewId, geo, moddle) -> promise of { xml, report }: every `bpmn.*` element of the model in one
   definitions, a collaboration when it has a participant, a process per participant (its `processRef`, else
   <participant>-process) that holds anything and one for what is in no pool, and one BPMNDiagram per `bpmn` view. Its
   shapes and edges take their bounds and points from `geo` ({ nodes: [{ id, x, y, w, h }], edges: [{ id, pts }] }, the
   layout of `viewId`), any other on a plain grid. A `props.default` is written as its node's `default`. An id that is not an XML name is written escaped (`_` and its code
   points), the model's id in `umlimator:id`. Not written, and reported: what `ext.bpmn` holds, other diagrams' elements
   and views, a property or field outside row 24 or on a type it is not for, a data association against BPMN's direction
   (§4's data-ends), and whatever a reader would read back otherwise (note §12.5: a cycle of lanes, a lane as the parent
   of data or an artifact, a process id taken, a view's subject or parent, an opensView, a node in no view). XML over
   BX_LIMIT characters indented is written unindented; over it still, it is written and reported, as no reader reads it
   back. The root's diagram is written first. The reader fills in the defaults: taskType none, definition none, cancelActivity true.

   Hostile input (§12.2; a departure from R2, which asks for hand-written linear readers): text over BX_LIMIT characters
   is refused; moddle's parser and handlers and this file's walk run inside one `try`, so a throw (a RangeError at depth
   among them) is a report item, never a throw; the walk over moddle's tree is iterative, a skipped element's JSON is cut
   at BX_DEEP levels, lookups are by Set and Map (no scan per element), and either report lists BX_MAX items, then counts
   the rest in one. Neither function ever throws. A tab
   or carriage return in a name or id reads back as a space (XML's attribute rule). A character XML 1.0 cannot hold (a
   control character such as U+000B, a lone surrogate) is written as a space, and said once per element. */
const BX_BAD = /[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu; // outside XML 1.0's Char
const BX_LIMIT = 1 << 20; // characters of XML read (R2)
const bxList = x => (Array.isArray(x) ? x : []); // a list the model gives, else none (a lone id is no list: audit 27)
const BX_MAX = 1000; // report items listed; the rest counted in one
const BX_DEEP = 32; // levels of a skipped element kept under ext.bpmn
// sub-processes and lanes nested deeper are read flat from there, as the Mermaid and Structurizr readers' (R2, audit bh1:
// 27,000 nested sub-processes read in a second, then kept validate() busy for minutes and overflowed layout's call stack)
const BX_NEST = 64;
const BX_NS = 'https://cyberskill-official.github.io/umlimator/bpmn'; // the umlimator: attributes' namespace
const BX_VIEW = 'process'; // the view of a file with no diagram interchange
const BX_TASK = { 'bpmn:Task': 'none', 'bpmn:UserTask': 'user', 'bpmn:ServiceTask': 'service', 'bpmn:SendTask': 'send', 'bpmn:ReceiveTask': 'receive' };
const BX_TASK_OUT = { none: 'bpmn:Task', user: 'bpmn:UserTask', service: 'bpmn:ServiceTask' };
const BX_DIR_OUT = { none: undefined, one: 'One', both: 'Both' };
const BX_DEFS = { // the definitions each kind of event may take (§3.2)
  StartEvent: ['none', 'message', 'timer'], EndEvent: ['none', 'message', 'terminate'], IntermediateCatchEvent: ['message', 'timer'],
  IntermediateThrowEvent: ['none', 'message'], BoundaryEvent: ['message', 'timer'] };
const BX_DEF = { 'bpmn:MessageEventDefinition': 'message', 'bpmn:TimerEventDefinition': 'timer', 'bpmn:TerminateEventDefinition': 'terminate' };
const BX_DEF_OUT = { message: 'bpmn:MessageEventDefinition', timer: 'bpmn:TimerEventDefinition', terminate: 'bpmn:TerminateEventDefinition' };
const BX_SAME = new Set(['Participant', 'SubProcess', 'CallActivity', 'ExclusiveGateway', 'ParallelGateway', 'DataStoreReference',
  'TextAnnotation', 'Group', ...Object.keys(BX_DEFS)]); // bpmn.X is bpmn:X
const BX_ACTIVITY = new Set(['bpmn.Task', 'bpmn.SubProcess', 'bpmn.CallActivity']);
const BX_PROPS = { 'bpmn.Participant': ['processRef'], 'bpmn.Task': ['taskType', 'default'], 'bpmn.SubProcess': ['default'], 'bpmn.CallActivity': ['calledElement', 'default'],
  'bpmn.ExclusiveGateway': ['default'], 'bpmn.Association': ['direction'],
  'bpmn.BoundaryEvent': ['definition', 'attachedTo', 'cancelActivity'], 'bpmn.DataStoreReference': ['dataStoreRef'] }; // and documentation on any
const bxProp = (t, k) => k === 'documentation' || (Object.hasOwn(BX_PROPS, t) ? BX_PROPS[t] : Object.hasOwn(BX_DEFS, t.slice(5)) ? ['definition'] : []).includes(k)
  || k === 'categoryValueRef' && !['bpmn.Group', 'bpmn.Lane'].includes(t) && !/(Flow|Association)$/.test(t); // a node's groups (row 24)
const BX_LOOSE = new Set(['bpmn.DataObject', 'bpmn.DataStoreReference', 'bpmn.TextAnnotation', 'bpmn.Group']); // in a pool, never a lane
const BX_ATTRS = new Set(['id', 'name', 'calledElement', 'cancelActivity', 'associationDirection', 'triggeredByEvent', 'isExecutable']); // read, or an engine's only
const BX_FIELDS = new Set(['id', 'type', 'label', 'parent', 'props', 'members', 'opensView', 'ext', 'from', 'to']);
const BX_SIZE = { 'bpmn.Participant': [600, 200], 'bpmn.Lane': [570, 100], 'bpmn.Group': [200, 120], 'bpmn.TextAnnotation': [120, 40],
  'bpmn.DataObject': [36, 50], 'bpmn.DataStoreReference': [50, 50], 'bpmn.ExclusiveGateway': [50, 50], 'bpmn.ParallelGateway': [50, 50] };
const bxEvent = t => (t || '').endsWith('Event');
const bxStr = x => (typeof x === 'string' && x ? x : null);
// a value set but not text (a number, a list, an object): no attribute takes it, so the writer says it left it out (audit 44)
const bxOdd = x => x != null && typeof x !== 'string';
// a label, a view's title or the model's title as the writer gives it to moddle: text as it is, any other value as the picture
// draws it (String(), as labelOr's callers do; validate() warns of one that is not a number). moddle escapes a body's text
// with String.prototype.search, so a number or true as an annotation's text threw and the whole export was lost (audit 45)
const bxText = x => { if (x == null || typeof x === 'string') return x ?? undefined; try { if (Array.isArray(x) && bxTooBig(x, false)) return Object.prototype.toString.call(x); return String(x); } catch { return ''; } };
const bxTxt = x => { if (typeof x === 'string') return x; if (x == null) return ''; try { if (Array.isArray(x) && bxTooBig(x, false)) return Object.prototype.toString.call(x); return String(x); } catch { try { return Object.prototype.toString.call(x); } catch { return '(unreadable)'; } } };
const bxMsg = e => { try { return String(e && e.message || e).split('\n')[0]; } catch { return 'an error'; } };
// moddle's warning or error with its cause: the first line, and the "nested error:" line it ends with when that says more than
// the first (audit 31: a duplicate id was said only as "unparsable content <bpmn:task> detected")
const bxWhy = e => { const first = bxMsg(e); let why = null; try { const m = /\n\s*nested error: ([^\n]*)\s*$/.exec(String(e && e.message || e)); why = m && m[1].trim(); } catch { /* none */ }
  const tag = why && /<[^>]*>/.exec(why); return why && !(tag && first.includes(tag[0])) ? `${first}: ${why}` : first; };
const bxDup = e => { try { const m = /\n\s*nested error: duplicate ID <([^>\n]*)>\s*$/.exec(String(e && e.message || e)); return m ? m[1] : null; } catch { return null; } };

// a moddle element as JSON: its own properties, a reference by its id (or a list of ids), a generic (foreign) element's
// children and body; cut at BX_DEEP levels. moddle defines a reference as a non-enumerable own property and keeps a generic
// element's children in $children, so its descriptor's properties are read by name, not by Object.keys (audit 17). An
// attribute named toString (on the element or a foreign one in it) is no key a model holds (validate() leaves out an object
// with one), nor is __proto__: each is left out and given to lost(name), for the reader to say (audit 65)
const BX_NOKEY = new Set(['toString', '__proto__']);
const bxKeys = (o, lost) => { const out = {}; for (const k of Object.keys(o)) if (BX_NOKEY.has(k)) lost(k); else out[k] = o[k]; return out; };
function bxJson(el, depth = 0, lost = () => {}) {
  if (!el || typeof el !== 'object') return el;
  if (Array.isArray(el)) return el.map(x => bxJson(x, depth, lost));
  if (depth >= BX_DEEP) return { $type: el.$type, id: el.id, cut: true };
  const d = el.$descriptor || {}, props = d.properties || [], refs = new Set(props.filter(p => p.isReference).map(p => p.name));
  const out = { $type: el.$type }, keys = new Set([...props.map(p => p.name).filter(k => Object.hasOwn(el, k)), ...Object.keys(el), '$attrs', '$body', ...(d.isGeneric ? ['$children'] : [])]);
  for (const k of keys) {
    const v = el[k];
    if (k.startsWith('$') && k !== '$attrs' && k !== '$body' && k !== '$children') continue;
    if (BX_NOKEY.has(k)) { lost(k); continue; }
    if (v == null || k === '$attrs' && !Object.keys(v).length || Array.isArray(v) && !v.length) continue;
    out[k] = refs.has(k) ? (Array.isArray(v) ? v.map(x => (x && typeof x === 'object' ? x.id : x)) : typeof v === 'object' ? v.id : v) : k === '$attrs' ? bxKeys(v, lost) : bxJson(v, depth + 1, lost);
    if (k === '$attrs' && !Object.keys(out[k]).length) delete out[k];
  }
  return out;
}

// a character written as itself that XML 1.0 cannot hold (a C0 control but tab, line feed and carriage return, U+FFFE,
// U+FFFF, a lone surrogate): bxLegal(s, bad) gives s with each as U+FFFD, bad(what) told once, naming the first, when s held
// one, as the Mermaid readers' mermaidLegal (this file imports nothing, D8), a raw one would make the model's SVG and XML
// exports not well-formed (audit 48). Linear
const BX_RAW = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/u, BX_RAWS = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu;
function bxLegal(s, bad) {
  const m = BX_RAW.exec(s);
  if (!m) return s;
  bad(`the character U+${m[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}, which SVG or XML cannot hold, is read as U+FFFD`);
  return s.replace(BX_RAWS, '\uFFFD');
}

// numeric character references as XML 1.0 reads them (audit 43): moddle's sax decodes one with String.fromCharCode, so
// one above U+FFFF (&#x1F4E6;) would be its low 16 bits. Each such reference outside CDATA, comments and processing
// instructions is given to moddle as its character; one that names no character XML can hold (&#0;, &#xD800;,
// &#x110000;) as U+FFFD, and said. A section never closed ends the scan, so the scan is linear in hostile text
const BX_REF = /<!\[CDATA\[|<!--|<\?|&#(?:x([0-9a-fA-F]+)|([0-9]+));/g;
function bxRefs(xml, say) {
  if (!xml.includes('&#')) return xml;
  const out = [], bad = new Set();
  let at = 0, m;
  BX_REF.lastIndex = 0;
  while ((m = BX_REF.exec(xml))) {
    if (m[1] === undefined && m[2] === undefined) { // a section: passed over whole, to its close
      const close = m[0] === '<?' ? '?>' : m[0] === '<!--' ? '-->' : ']]>', e = xml.indexOf(close, BX_REF.lastIndex);
      if (e < 0) break;
      BX_REF.lastIndex = e + close.length;
      continue;
    }
    const digits = (m[1] ?? m[2]).replace(/^0+(?=.)/, ''), v = digits.length > 8 ? Infinity : parseInt(digits, m[1] !== undefined ? 16 : 10);
    const ok = v === 0x9 || v === 0xA || v === 0xD || (v >= 0x20 && v <= 0xD7FF) || (v >= 0xE000 && v <= 0xFFFD) || (v >= 0x10000 && v <= 0x10FFFF);
    if (ok && v <= 0xFFFF) continue; // moddle reads it right
    out.push(xml.slice(at, m.index), ok ? String.fromCodePoint(v) : '\uFFFD');
    at = BX_REF.lastIndex;
    if (!ok && !bad.has(m[0])) { bad.add(m[0]); say('', 'weakened', `the character reference ${m[0].length > 40 ? m[0].slice(0, 37) + '...' : m[0]} names no character XML can hold: read as U+FFFD`); }
  }
  return at ? out.join('') + xml.slice(at) : xml;
}

async function readBpmnXml(xml, moddle) {
  const report = [], nodes = [], edges = [], views = [], skipped = [], byId = new Map();
  let title = null, more = 0, droppedReport = 0;
  const say = (line, status, message) => { if (report.length - droppedReport < BX_MAX) report.push({ line: bxTxt(line), status, message }); else more++; };
  const result = () => {
    if (more) report.push({ line: '', status: 'skipped', message: `${more} more items like these: not listed` });
    return { model: { schemaVersion: 2, ...(title ? { title } : {}), ...(views.length ? { root: views[0].id } : {}), nodes, edges, views,
      ...(skipped.length ? { ext: { bpmn: { skipped } } } : {}) }, report };
  };
  if (typeof xml !== 'string') { say('', 'skipped', 'not text: nothing read'); return result(); }
  if (xml.length > BX_LIMIT) { say('', 'skipped', `over ${BX_LIMIT} characters: nothing read (R2)`); return result(); }
  try {
    if (!moddle || typeof moddle.fromXML !== 'function') {
      say('', 'skipped', 'no bpmn-moddle instance given (npm install bpmn-moddle@10.3.1): nothing read');
      return result();
    }
    // a raw character XML cannot hold, which moddle's sax passes: as U+FFFD, said once, as a reference to one is (audit 48)
    const legal = bxLegal(xml, message => say('', 'weakened', message));
    const { rootElement: defs, warnings, elementsById } = await moddle.fromXML(bxRefs(legal, say));
    for (const w of warnings || []) { const dup = bxDup(w), tag = /^unparsable content <([^>\s]+)>/.exec(bxMsg(w));
      // a second element with an id the file already gave: moddle drops it, so it is said by that id (audit 31)
      if (dup != null) say(dup, 'skipped', `a second element with the id ${dup}${tag ? ` (${tag[1]})` : ''}: not read`);
      else say((w.element && w.element.id) || '', 'skipped', `${bxWhy(w)}: not read`); }
    if (!defs || defs.$type !== 'bpmn:Definitions') { say('', 'skipped', 'no BPMN definitions: nothing read'); return result(); }
    title = bxStr(defs.name);
    const ns = Object.keys(defs.$attrs || {}).find(k => k.startsWith('xmlns:') && defs.$attrs[k] === BX_NS), pre = ns ? ns.slice(6) + ':' : null;
    const attr = (el, k) => (pre && el.$attrs && typeof el.$attrs[pre + k] === 'string' ? el.$attrs[pre + k] : null);
    const fixed = new Set(); // an umlimator:id holding "->" (model.md rule 5) is read with "-", once said; a blank one is none
    const idOf = el => {
      const a = attr(el, 'id');
      if (a == null || !a.trim()) return el.id;
      const id = a.replace(/->+/g, '-');
      if (id !== a && !fixed.has(el)) { fixed.add(el); say(id, 'weakened', `umlimator:id ${a} holds "->", which names a map's lines by position: read as ${id}`); }
      return id;
    };
    const said = new Set(); // BPMN's own attributes set and not read (startQuantity, isForCompensation, ...): each said once
    // and, for a line said at a boundary event later dropped (its host not read), the next element read with that attribute
    // to say it at in its place: a line -> its attribute, an attribute -> [element, id, value] of each element after the first (audit 64)
    const onceOf = new Map(), later = new Map();
    const once = k => `the attribute ${k}: not read, here or elsewhere in the file`;
    const foreign = (el, id) => {
      for (const k of Object.keys(el.$attrs || {})) if (!k.startsWith('xmlns') && !(pre && k.startsWith(pre))) say(id, 'skipped', `the attribute ${k}: not read`);
      for (const k of Object.keys(el)) {
        const p = el.$type !== 'bpmn:Definitions' && el.$descriptor?.propertiesByName?.[k];
        if (!p || !p.isAttr || p.isReference || BX_ATTRS.has(k) || el[k] === p.default) continue;
        if (said.has(k)) { if (!later.has(k)) later.set(k, []); later.get(k).push([el, id, el[k]]); continue; }
        said.add(k); const r0 = report.length; say(id, 'skipped', once(`${k}="${el[k]}"`)); if (report.length > r0) onceOf.set(report.at(-1), k);
      }
    };
    foreign(defs, '');
    const elOf = new Map(); // a moddle element -> its node or lane
    const skip = (el, parent, why = 'outside the subset') => {
      const id = el.id || '';
      say(id || parent || '', 'skipped', `${(el.$type || 'an element').replace('bpmn:', '')} ${why}: kept under ext.bpmn, not read`);
      skipped.push({ ...(parent ? { parent } : {}), element: keep(el, id || parent || '') });
    };
    // an element as JSON for ext.bpmn, an attribute no model key can hold (toString, __proto__) left out of it and said (audit 65)
    const keep = (el, line) => { const lost = new Set(), j = bxJson(el, 0, k => lost.add(k));
      for (const k of lost) say(line, 'skipped', `the attribute ${k}, a name no model key holds: not kept`); return j; };
    const ext = (el, parent) => { if (el.extensionElements) skip(el.extensionElements, parent, '(an extension)'); };
    ext(defs, null);
    const add = (el, type, parent, props = {}, label = el.name) => {
      const id = idOf(el);
      if (!bxStr(id) || byId.has(id)) { skip(el, parent, id ? `has the id ${id}, taken` : 'has no id'); return null; }
      const doc = (el.documentation || []).map(d => d.text).filter(bxStr).join('\n');
      if (doc) props.documentation = doc;
      const n = { id, type, ...(bxStr(label) ? { label } : {}), ...(parent ? { parent } : {}), ...(Object.keys(props).length ? { props } : {}) };
      nodes.push(n); byId.set(id, n); elOf.set(el, n); foreign(el, id);
      ext(el, id);
      return n;
    };
    const weak = (n, what, key, value) => { (n.ext ??= { bpmn: {} }).bpmn[key] = value; say(n.id, 'weakened', `${what}: kept under ext.bpmn, read as plain`); };
    const pending = []; // [moddle element, model type, from element, to element, parent]
    const defaults = [], lineOf = new Map(); // [node, its default flow's moddle element]; a sequence flow's moddle element -> its line
    const groups = [], tagged = [], hosts = []; // groups by their category value; elements naming category values; boundary events' hosts

    // a process's (a collaboration's, a lane set's) name and documentation the model has no place for (audits 45 and 46)
    const procLost = c => [bxStr(c.name) && 'name', (c.documentation || []).some(d => bxStr(d.text)) && 'documentation'].filter(Boolean);
    const both = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);
    // participants, their message flows and artifacts
    const owner = new Map(), queue = [];
    for (const r of defs.rootElements || []) {
      if (r.$type === 'bpmn:Collaboration') {
        ext(r, null);
        // its name and documentation: the model has no collaboration to hold them (the writer makes its own), said (audit 46)
        if (procLost(r).length) say(idOf(r) || '', 'skipped', `collaboration ${idOf(r) || '(no id)'}${bxStr(r.name) ? ` ("${r.name}")` : ''}: its ${both(procLost(r))} not kept`);
        for (const p of r.participants || []) {
          const n = add(p, 'bpmn.Participant', null); if (!n) continue;
          tagged.push([p, n]);
          if (p.processRef && owner.has(p.processRef)) { // the first keeps it, as the writer gives each pool its own
            const first = owner.get(p.processRef).id;
            say(n.id, 'skipped', `its process ${p.processRef.id} is also ${first}'s: its content is read into ${first}`);
          } else if (p.processRef) {
            owner.set(p.processRef, n);
            const base = p.id + '-process', ref = p.processRef.id;
            if (ref !== base && !(ref.startsWith(base + '-') && /^\d+$/.test(ref.slice(base.length + 1)))) n.props = { ...n.props, processRef: ref };
          }
        }
        for (const f of r.messageFlows || []) pending.push([f, 'bpmn.MessageFlow', f.sourceRef, f.targetRef, null]);
        queue.push([{ artifacts: r.artifacts }, null]);
        for (const x of [...(r.conversations || []), ...(r.conversationLinks || [])]) skip(x, null);
      } else if (r.$type === 'bpmn:Process') queue.push([r, null]);
      else if (r.$type !== 'bpmn:DataStore' && r.$type !== 'bpmn:Category') skip(r, null);
    }
    // a process with no pool: the model has no place for its id or name (the writer writes one process for what is in no pool,
    // §12.3), so a name, or an id other than one the writer makes, is said; a second such process is read into the first, said
    // too (audit 32: bpmn.io's Process_1 "Order handling" and two processes in no pool were read with nothing said)
    // a process's name and documentation the model has no place for, in a pool or not (audit 45: a pool's process "Order
    // handling" and its documentation were read with nothing said, and a process in no pool said its name, not its documentation)
    const unpooled = queue.map(([c]) => c).filter(c => c.$type === 'bpmn:Process' && !owner.has(c));
    // the first one's id is lost only where the writer would not make it again: it writes "process", else the next free id
    // ("process-2" when the model reads an element or a view by that id), worked out once the whole file is read, its line put
    // in its place (audit 46: "process" with a name was said to lose its id, and "process-3", written back "process", was not)
    let firstLost = null;
    unpooled.forEach((c, k) => { const id = idOf(c) || '', nm = bxStr(c.name) ? ` ("${c.name}")` : '', first = idOf(unpooled[0]) || '(no id)';
      if (k) say(id, 'skipped', `process ${id || '(no id)'}${nm}, a second in no pool: read into one process with ${first}, its ${both(['id', ...procLost(c)])} not kept`);
      else firstLost = { at: report.length, id, nm, lost: procLost(c) }; });
    for (const [c, n] of owner) { const lost = procLost(c), id = idOf(c) || '(no id)';
      if (lost.length) say(n.id, 'skipped', `process ${id}${bxStr(c.name) ? ` ("${c.name}")` : ''}, ${n.id}'s: its ${both(lost)} not kept`); }
    // a process's lanes are its participant's members, nested by parent; a flow node is in the deepest lane naming it
    const laneOf = new Map(), depth = new Map(); let flatLane = 0;
    // every lane naming a flow node, and the lanes read in order (each lane's own after it): a node named by two lanes, neither
    // inside the other, which BPMN's partition refuses, is read in one and the rest said (audit 80)
    const namedBy = new Map(), laneUp = new Map(), laneAt = new Map(), lanesRead = [];
    for (const [proc] of queue) {
      if (proc.$type !== 'bpmn:Process') continue;
      const pool = owner.get(proc), stack = (proc.laneSets || []).flatMap(s => (s.lanes || []).map(l => [l, null, 0])).reverse();
      // a lane set's name and documentation, a child lane set's too: the model keeps lanes, not their sets (audit 46)
      const setLost = (s, by) => { if (s && procLost(s).length) say(idOf(s) || '', 'skipped', `lane set ${idOf(s) || '(no id)'}${bxStr(s.name) ? ` ("${s.name}")` : ''}${by}: its ${both(procLost(s))} not kept`); };
      (proc.laneSets || []).forEach(s => setLost(s, ''));
      while (stack.length) {
        const [l, up, d] = stack.pop();
        if (!pool) { skip(l, null, 'of a process with no pool'); continue; }
        setLost(l.childLaneSet, ` in lane ${idOf(l) || '(no id)'}`);
        const id = idOf(l);
        if (!bxStr(id) || byId.has(id)) { skip(l, pool.id, id ? `has the id ${id}, taken` : 'has no id'); continue; }
        const doc = (l.documentation || []).map(x => x.text).filter(bxStr).join('\n');
        const m = { id, type: 'bpmn.Lane', ...(bxStr(l.name) ? { label: l.name } : {}), ...(up ? { parent: up } : {}), ...(doc ? { props: { documentation: doc } } : {}) };
        (pool.members ??= []).push(m); byId.set(id, m); foreign(l, id); ext(l, id);
        for (const f of l.flowNodeRef || []) {
          if (f.$parent && f.$parent.$type === 'bpmn:Process' && f.$parent !== proc) say(id, 'skipped', `flowNodeRef ${f.id}: a flow node of another process, left in its own`);
          else { if (!namedBy.has(f)) namedBy.set(f, []); namedBy.get(f).push(l); if (!(depth.get(f) >= d)) { laneOf.set(f, id); depth.set(f, d); } }
        }
        laneAt.set(l, lanesRead.length); lanesRead.push(l); for (const c of l.childLaneSet?.lanes || []) laneUp.set(c, l);
        const flat = d + 1 >= BX_NEST; // a lane BX_NEST deep: the lanes it holds are read beside it
        if (flat && (l.childLaneSet?.lanes || []).length && !flatLane++) say(id, 'approximated', `lane ${id} is nested ${BX_NEST} deep: the lanes it holds are read flat from there`);
        if (l.childLaneSet) stack.push(...(l.childLaneSet.lanes || []).map(c => flat ? [c, up, d] : [c, id, d + 1]).reverse());
      }
    }
    // flow elements and artifacts, container by container (iterative: a sub-process queues its own)
    const objects = new Set(), refd = new Set(); let flatSub = 0;
    for (let q = 0; q < queue.length; q++) {
      const [c, inner, deep = 0] = queue[q], pool = c.$type === 'bpmn:Process' ? owner.get(c) : null, parent = inner || (pool && pool.id) || null;
      if (c.$type === 'bpmn:Process') { foreign(c, c.id || ''); ext(c, parent); }
      else for (const s of c.laneSets || []) skip(s, inner, 'of a sub-process');
      for (const el of c.flowElements || []) {
        const t = el.$type, kind = t.replace('bpmn:', ''), at = (pool && laneOf.get(el)) || parent;
        let n = null;
        const r0 = report.length, s0 = skipped.length, p0 = pending.length; // what reading it says, keeps and links: a boundary event's, taken back if it is dropped
        if (t in BX_TASK) {
          n = add(el, 'bpmn.Task', at, { taskType: BX_TASK[t] in BX_TASK_OUT ? BX_TASK[t] : 'none' });
          if (n && el.default) defaults.push([n, el.default]);
          if (n && !(BX_TASK[t] in BX_TASK_OUT)) weak(n, `a ${BX_TASK[t]} task`, 'task', BX_TASK[t]);
        } else if (t === 'bpmn:SubProcess' && !el.triggeredByEvent) {
          n = add(el, 'bpmn.SubProcess', at);
          if (n && deep >= BX_NEST && !flatSub++) say(n.id, 'approximated', `sub-process ${n.id} is nested over ${BX_NEST} deep: what it holds is read flat from there`);
          if (n) queue.push(deep >= BX_NEST ? [el, inner, deep] : [el, n.id, deep + 1]);
          if (n && el.default) defaults.push([n, el.default]);
        } else if (t === 'bpmn:CallActivity') { n = add(el, 'bpmn.CallActivity', at, bxStr(el.calledElement) ? { calledElement: el.calledElement } : {}); if (n && el.default) defaults.push([n, el.default]); }
        else if (kind in BX_DEFS) {
          const ds = el.eventDefinitions || [], def = ds.length ? BX_DEF[ds[0].$type] : 'none';
          if (ds.length > 1 || !BX_DEFS[kind].includes(def)) { skip(el, at, `with ${ds.map(d => d.$type.replace('bpmn:', '')).join(', ') || 'no definition'}`); continue; }
          const props = { definition: def };
          if (t === 'bpmn:BoundaryEvent') props.cancelActivity = el.cancelActivity !== false;
          n = add(el, `bpmn.${kind}`, at, props);
          const time = ds[0] && ['timeDate', 'timeDuration', 'timeCycle'].filter(k => ds[0][k]).map(k => [k, ds[0][k].body ?? '']);
          if (n && time && time.length) weak(n, `a timer's ${time.map(x => x[0]).join(', ')}`, 'timer', Object.fromEntries(time));
        } else if (t === 'bpmn:ExclusiveGateway' || t === 'bpmn:ParallelGateway') {
          n = add(el, `bpmn.${kind}`, at);
          if (n && el.default) defaults.push([n, el.default]); // a parallel gateway has none (moddle reads no default on one)
        } else if (t === 'bpmn:DataObjectReference') {
          n = add(el, 'bpmn.DataObject', parent, {}, bxStr(el.name) || (el.dataObjectRef && el.dataObjectRef.name));
          if (el.dataObjectRef) refd.add(el.dataObjectRef);
        } else if (t === 'bpmn:DataObject') { objects.add([el, parent]); continue; }
        else if (t === 'bpmn:DataStoreReference') {
          const s = el.dataStoreRef, ref = s && (bxStr(s.name) || s.id);
          n = add(el, 'bpmn.DataStoreReference', parent, ref ? { dataStoreRef: ref } : {});
        } else if (t === 'bpmn:SequenceFlow') {
          pending.push([el, 'bpmn.SequenceFlow', el.sourceRef, el.targetRef, parent]);
          if (el.conditionExpression) pending.at(-1).push(['a condition', 'condition', el.conditionExpression.body ?? '']);
          continue;
        } else { skip(el, at); continue; }
        if (!n) continue;
        tagged.push([el, n]);
        if (el.loopCharacteristics) skip(el.loopCharacteristics, n.id, '(a marker outside the subset)');
        const ends = new Set((el.dataInputAssociations || []).map(a => a.targetRef)); // the writer's placeholder ends
        for (const x of [el.ioSpecification, el.inputSet, el.outputSet, ...(el.properties || []), ...(el.dataInputs || []), ...(el.dataOutputs || [])]) if (x && !ends.has(x)) skip(x, n.id);
        for (const a of el.dataInputAssociations || []) {
          pending.push([a, 'bpmn.DataAssociation', (a.sourceRef || [])[0], el, null]);
          if (a.sourceRef?.length > 1) { // a line has one source: the rest are said and kept
            say(a.id || n.id, 'skipped', `its sources after the first (${a.sourceRef.slice(1).map(x => x.id).join(', ')}): kept under ext.bpmn, not read`);
            skipped.push({ parent: n.id, element: keep(a, a.id || n.id) });
          }
        }
        for (const a of el.dataOutputAssociations || []) pending.push([a, 'bpmn.DataAssociation', el, a.targetRef, null]);
        // its lines, its kept parts (an output set, a data output, a marker) and its data associations, all inside its own
        // ext.bpmn entry if it is dropped: the snapshot is taken once they are all read (audit 64)
        if (t === 'bpmn:BoundaryEvent') hosts.push([n, el.attachedToRef, el, at, report.slice(r0), skipped.slice(s0), pending.slice(p0)]);
      }
      for (const a of c.artifacts || []) {
        if (a.$type === 'bpmn:TextAnnotation') { const n = add(a, 'bpmn.TextAnnotation', parent, {}, a.text); if (n) tagged.push([a, n]); }
        else if (a.$type === 'bpmn:Group') {
          const n = add(a, 'bpmn.Group', parent, {}, a.categoryValueRef && a.categoryValueRef.value);
          if (n && a.categoryValueRef) groups.push([a.categoryValueRef, n.id]);
        } else if (a.$type === 'bpmn:Association') pending.push([a, 'bpmn.Association', a.sourceRef, a.targetRef, null]);
        else skip(a, parent);
      }
    }
    for (const [o, parent] of objects) if (!refd.has(o)) add(o, 'bpmn.DataObject', parent);
    // a boundary event's host is an activity read; else the event is kept whole under ext.bpmn, as a line to an end not read
    // is, and its lines go the same way: a boundary event on nothing is no model validate() takes (audit 63)
    const dropped = new Set(hosts.filter(([n, h]) => { const a = h && elOf.get(h); return !(a && BX_ACTIVITY.has(a.type)); }).map(x => x[2]));
    if (dropped.size) {
      const dropNodes = new Set(), dropSkipped = new Set(), dropPending = new Set(), dropReport = new Set();
      const reportAt = new Map(report.map((x, i) => [x, i])), firstAt = firstLost ? firstLost.at : -1;
      const compact = (arr, drop, key = x => x) => {
        if (!drop.size) return;
        let w = 0;
        for (let i = 0; i < arr.length; i++) if (!drop.has(key(arr[i]))) arr[w++] = arr[i];
        arr.length = w;
      };
      for (const [n, h, el, at, lines, kept, links] of hosts) {
        if (!dropped.has(el)) { n.props.attachedTo = elOf.get(h).id; continue; }
        dropNodes.add(n); byId.delete(n.id); elOf.delete(el); // what was said of it as read goes too
        for (const x of lines) { const i = reportAt.get(x); if (i === undefined) continue;
          // an attribute said once for the file: said at the next element read with it, in the same place (audit 64)
          const k = onceOf.get(x), next = k && (later.get(k) || []).find(([e]) => !dropped.has(e));
          if (next) { const y = { line: next[1], status: 'skipped', message: once(`${k}="${next[2]}"`) }; onceOf.set(y, k); report[i] = y; reportAt.delete(x); reportAt.set(y, i); continue; }
          dropReport.add(x); droppedReport++; reportAt.delete(x); if (firstLost && i < firstAt) firstLost.at--; }
        for (const x of kept) dropSkipped.add(x);
        for (const x of links) dropPending.add(x);
        skip(el, at, h ? `whose host ${idOf(h) || '(no id)'} is not read` : 'on no host');
      }
      compact(nodes, dropNodes);
      compact(report, dropReport);
      droppedReport = 0;
      compact(skipped, dropSkipped);
      compact(pending, dropPending);
      compact(tagged, dropNodes, t => t[1]);
    } else {
      for (const [n, h] of hosts) n.props.attachedTo = elOf.get(h).id;
    }
    // a lane holds the lanes read after it up to its count, as they are read depth first (no walk up a chain per node)
    const laneCount = new Map(); for (let i = lanesRead.length; i--;) { const l = lanesRead[i], u = laneUp.get(l), k = (laneCount.get(l) || 0) + 1;
      laneCount.set(l, k); if (u && laneAt.has(u)) laneCount.set(u, (laneCount.get(u) || 0) + k); }
    const holds = (x, y) => laneAt.get(x) <= laneAt.get(y) && laneAt.get(y) < laneAt.get(x) + laneCount.get(x);
    for (const [f, ls] of namedBy) { const n = elOf.get(f), at = laneOf.get(f); if (!n || n.parent !== at || ls.length < 2) continue;
      const read = ls.find(l => idOf(l) === at), also = [...new Set(ls.filter(l => !holds(l, read)).map(idOf))];
      if (also.length) say(n.id, 'approximated', `${n.id} is in lanes ${both([at, ...also])}: read in ${at} (a flow node is in one lane of a lane set)`); }
    // the groups an element is in: its category values', or for an artifact its umlimator:groups
    const groupOf = new Map(groups);
    for (const [el, n] of tagged) {
      const vals = el.categoryValueRef || (attr(el, 'groups') || '').split(' ').map(v => elementsById && elementsById[v]).filter(Boolean);
      const ids = [...new Set(vals.map(v => groupOf.get(v)).filter(Boolean))];
      if (ids.length) n.props = { ...n.props, categoryValueRef: ids };
    }
    // a node's pool and process level as validate() finds them (sequence-scope, message-scope, data-ends): up its parents, a
    // lane's parent lane, else its pool
    const laneIn = new Map(); for (const n of nodes) if (n.type === 'bpmn.Participant') for (const m of n.members || []) laneIn.set(m.id, n.id);
    const upFind = (x, ok) => { for (let p = x, seen = new Set(); p && !seen.has(p); p = byId.get(laneIn.has(p.id) ? p.parent ?? laneIn.get(p.id) : p.parent)) { seen.add(p); if (ok(p)) return p.id; } return null; };
    const poolOf = x => upFind(x, p => p.type === 'bpmn.Participant'), levelOf = x => upFind(x, p => p !== x && (p.type === 'bpmn.SubProcess' || p.type === 'bpmn.Participant'));
    const isData = x => x.type === 'bpmn.DataObject' || x.type === 'bpmn.DataStoreReference';
    // a line whose ends validate() refuses (sequence-ends, message-ends, data-ends): the same, after the none event a message flow
    // leaves or arrives at is read as a message one below (audit 80: a flow into a start or boundary event, out of an end
    // event, to data or an annotation, a message flow at a gateway or a timer start were read and failed validate())
    const flowKind = x => BX_ACTIVITY.has(x.type) || x.type.replace('bpmn.', '') in BX_DEFS || x.type === 'bpmn.ExclusiveGateway' || x.type === 'bpmn.ParallelGateway';
    const what = x => { const d = x.props && x.props.definition, w = `${d && d !== 'none' ? d + ' ' : ''}${x.type.replace('bpmn.', '').replace(/(?<=.)([A-Z])/g, ' $1').toLowerCase()}`;
      return `the ${w} ${x.id}`; };
    const msgOr = (x, kinds, none) => kinds.includes(x.type) && x.props && (x.props.definition === 'message' || (none && x.props.definition === 'none'));
    const badEnds = (type, from, to) => {
      if (type === 'bpmn.SequenceFlow') {
        if (!flowKind(from) || !flowKind(to)) return `joining ${what(flowKind(from) ? to : from)} (sequence-ends: a sequence flow joins activities, events and gateways)`;
        if (to.type === 'bpmn.StartEvent' || to.type === 'bpmn.BoundaryEvent') return `into ${what(to)} (sequence-ends: nothing flows into one)`;
        if (from.type === 'bpmn.EndEvent') return `out of ${what(from)} (sequence-ends: nothing flows out of one)`;
      }
      if (type === 'bpmn.MessageFlow') { const end = x => x.type === 'bpmn.Participant' || BX_ACTIVITY.has(x.type);
        if (!end(from) && !msgOr(from, ['bpmn.EndEvent', 'bpmn.IntermediateThrowEvent'], true)) return `leaving ${what(from)} (message-ends: a message flow leaves a pool, an activity or a message throw or end event)`;
        if (!end(to) && !msgOr(to, ['bpmn.StartEvent'], true) && !msgOr(to, ['bpmn.IntermediateCatchEvent', 'bpmn.BoundaryEvent'], false)) return `arriving at ${what(to)} (message-ends: a message flow arrives at a pool, an activity or a message start, catch or boundary event)`;
      }
      if (type === 'bpmn.DataAssociation') { const d = [from, to].filter(isData), o = isData(from) ? to : from, ev = o.type.replace('bpmn.', '') in BX_DEFS;
        if (d.length !== 1 || !(BX_ACTIVITY.has(o.type) || ev)) return `joining ${what(from)} and ${what(to)} (data-ends: a data association joins a data object or store with an activity or an event)`;
        if (o === to && ['bpmn.StartEvent', 'bpmn.IntermediateCatchEvent', 'bpmn.BoundaryEvent'].includes(o.type)) return `into ${what(o)} (data-ends: a catch event only gives data)`;
        if (o === from && ['bpmn.EndEvent', 'bpmn.IntermediateThrowEvent'].includes(o.type)) return `out of ${what(o)} (data-ends: a throw event only takes data)`;
      }
      return null;
    };
    // a line no model holds, which BPMN refuses too, as validate() words it: kept whole under ext.bpmn and said, as a line to an end
    // not read is, so the model read passes validate() (audit 65: a sequence flow across pools, a message flow inside one pool or
    // to a process in no pool, an association with no text annotation were read and the model failed validate(), nothing said)
    const outOfScope = (type, from, to) => {
      if (type === 'bpmn.SequenceFlow' && levelOf(from) !== levelOf(to)) return poolOf(from) !== poolOf(to) ? 'across pools (a message flow joins pools)' : 'across sub-processes';
      if (type === 'bpmn.MessageFlow') { const p = poolOf(from), q = poolOf(to); if (p == null || q == null) return 'with an end in no pool'; if (p === q) return 'inside one pool (a sequence flow joins it)'; }
      if (type === 'bpmn.Association' && from.type !== 'bpmn.TextAnnotation' && to.type !== 'bpmn.TextAnnotation') return 'with no text annotation at either end';
      if (type === 'bpmn.DataAssociation') { const d = isData(from) ? from : to, o = d === from ? to : from, p = poolOf(d), q = poolOf(o);
        if (p != null && q != null && p !== q) return 'from data of one pool to another pool (data stays in its pool)'; }
      return null;
    };
    // lines, once every node is known: an end that is not read is said
    for (const [el, type, a, b, , w] of pending) {
      const id = idOf(el), from = a && elOf.get(a), to = b && elOf.get(b);
      if (!from || !to) { skip(el, null, `whose ${!from ? 'source' : 'target'} is not read`); continue; }
      if (!bxStr(id) || byId.has(id)) { skip(el, null, id ? `has the id ${id}, taken` : 'has no id'); continue; }
      const why = badEnds(type, from, to) || outOfScope(type, from, to);
      if (why) { skip(el, null, why); continue; }
      const doc = (el.documentation || []).map(x => x.text).filter(bxStr).join('\n'), props = {};
      if (doc) props.documentation = doc;
      if (type === 'bpmn.Association' && el.associationDirection && el.associationDirection !== 'None') props.direction = el.associationDirection.toLowerCase();
      const e = { id, type, from: from.id, to: to.id, ...(bxStr(el.name) && type.endsWith('Flow') ? { label: el.name } : {}), ...(Object.keys(props).length ? { props } : {}) };
      edges.push(e); byId.set(id, e); lineOf.set(el, e); foreign(el, id); ext(el, id);
      if (w) weak(e, w[0], w[1], w[2]);
      // what the diagram keeps and does not draw (notes/milestone-4b.md §8.3): said, never shown as nothing (audit 27)
      const on = x => (x.type === 'bpmn.BoundaryEvent' && x.props && x.props.attachedTo) || null; // a boundary event's activity
      if (type === 'bpmn.MessageFlow' && from.type === 'bpmn.Participant' && to.type === 'bpmn.Participant') say(id, 'weakened', 'a message flow between two pools: kept, not drawn (it needs an activity or event at one end)');
      else if ((on(from) || on(to)) && (on(from) || from.id) === (on(to) || to.id)) say(id, 'weakened', 'a line from a boundary event to its own activity: kept, not drawn');
      // a message flow out of a none end or throw event, or into a none start event, as bpmn-js lets a user draw: the
      // event read as a message one, which the flow makes it, and said (message-ends, audit 44)
      if (type === 'bpmn.MessageFlow') for (const [x, kinds, how] of [[from, ['bpmn.EndEvent', 'bpmn.IntermediateThrowEvent'], 'leaves'], [to, ['bpmn.StartEvent'], 'arrives at']])
        if (kinds.includes(x.type) && x.props && x.props.definition === 'none') { const w = x.type === 'bpmn.StartEvent' ? 'start' : x.type === 'bpmn.EndEvent' ? 'end' : 'intermediate throw';
          x.props.definition = 'message'; say(x.id, 'weakened', `a none ${w} event the message flow ${id} ${how}: read as a message ${w} event`); }
      if ((el.categoryValueRef || []).length) {
        (e.ext ??= { bpmn: {} }).bpmn.categoryValueRef = el.categoryValueRef.map(v => v.id);
        say(id, 'skipped', 'its groups (categoryValueRef, which row 24 gives no line): kept under ext.bpmn, not read');
      }
      // an association with a pool or a group is kept and not drawn (notes/milestone-4b.md §8.3; connect refuses it): said,
      // as the lane case is (audit 28)
      const ends = [from.type, to.type];
      if (type === 'bpmn.Association' && (ends.includes('bpmn.Participant') || ends.includes('bpmn.Group'))) say(id, 'weakened', `an association with a ${ends.includes('bpmn.Group') ? 'group' : 'pool'}: kept, not drawn`);
    }
    // a default flow (an exclusive gateway's or an activity's `default`): props.default, the id of that sequence flow, once
    // the lines are read; one that is not a sequence flow out of it read is kept under ext.bpmn and said, as validate()'s
    // default-flow refuses it
    for (const [n, d] of defaults) { const e = lineOf.get(d);
      if (e && e.type === 'bpmn.SequenceFlow' && e.from === n.id) n.props = { ...n.props, default: e.id };
      else weak(n, `a default flow, ${idOf(d) || '(no id)'}, that is no sequence flow out of it read`, 'default', idOf(d)); }
    // views: one per diagram, its shapes in order; what no plane shows goes to the first
    const shown = new Set(), seen = new Set(), first = new Map(); // nodes in a plane; view ids; a node -> the first two views showing it
    let placed = false;
    for (const d of defs.diagrams || []) {
      const plane = d.plane || {}, id = idOf(d);
      if (!bxStr(id) || seen.has(id)) { skip(d, null, id ? `has the id ${id}, taken` : 'has no id'); continue; }
      const subject = plane.bpmnElement && elOf.get(plane.bpmnElement), v = { id, diagram: 'bpmn', ...(bxStr(d.name) ? { title: d.name } : {}), parent: null, nodeIds: [] };
      if (subject && subject.type === 'bpmn.SubProcess') { v.subject = subject.id; subject.opensView ??= id; }
      const ids = new Set();
      for (const s of plane.planeElement || []) {
        placed = true;
        const n = s.bpmnElement && elOf.get(s.bpmnElement);
        if (s.$type === 'bpmndi:BPMNShape' && n && !ids.has(n.id)) { ids.add(n.id); v.nodeIds.push(n.id); shown.add(n.id); const f = first.get(n.id) || []; if (f.length < 2) first.set(n.id, [...f, v]); }
      }
      views.push(v); seen.add(id);
    }
    for (const v of views) if (v.subject) { // the first other view that shows its subject
      const w = (first.get(v.subject) || []).find(x => x !== v);
      v.parent = w ? w.id : null;
    }
    if (placed) say('', 'skipped', 'positions and sizes in the diagram interchange are not kept: umlimator lays each view out (R5)');
    // the ids the model keeps, a pool's processRef among them, which the writer writes back as they are
    const kept = new Set();
    for (const n of nodes) { kept.add(n.id); if (n.props && typeof n.props.processRef === 'string') kept.add(n.props.processRef); for (const m of bxList(n.members)) if (m) kept.add(m.id); }
    for (const e of edges) kept.add(e.id);
    if (!views.length) { // its view: the next free of BX_VIEW, so it takes no id the writer must write back, a processRef "process"
      // say, nor the id of the process in no pool, which the writer then gives back to it (audit 48)
      let id = BX_VIEW;
      for (let k = 2; kept.has(id) || (firstLost && firstLost.id === id); k++) id = `${BX_VIEW}-${k}`;
      views.push({ id, diagram: 'bpmn', parent: null, nodeIds: [] }); seen.add(id);
      if (nodes.length) say('', 'skipped', `no diagram interchange: every element is in one view, ${id}`);
    }
    for (const n of nodes) if (!shown.has(n.id)) views[0].nodeIds.push(n.id);
    if (firstLost) { // the id the writer gives the process in no pool (writeBpmnXml's free('process')): taken by an id the model keeps?
      const taken = id => kept.has(id) || seen.has(id);
      const { at, id, nm, lost } = firstLost, remade = (() => { let r = 'process', k = 1; while (taken(r)) r = `process-${++k}`; return r; })(), idLost = id !== remade;
      if (idLost || lost.length) { const line = { line: id, status: 'skipped', message: `process ${id || '(no id)'}${nm}, in no pool: its elements are read in no pool, its ${both([...(idLost ? ['id'] : []), ...lost])} not kept` };
        if (report.length < BX_MAX) report.splice(at, 0, line); else more++; } }
  } catch (e) { // moddle's parser or handlers, or a getter, threw (a RangeError at depth among them): nothing is kept
    droppedReport = 0; nodes.length = edges.length = views.length = skipped.length = 0;
    say('', 'skipped', `the file could not be read (${bxWhy(e)}): nothing read`);
  }
  return result();
}

const BX_PROTOS = new Set([Object.prototype, Array.prototype, Function.prototype, Date.prototype, Map.prototype, Set.prototype, RegExp.prototype, Error.prototype]);
const BX_IS_PROXY = (() => { try { const p = globalThis['process'], u = p && typeof p.getBuiltinModule === 'function' ? p.getBuiltinModule('node:util') : null; return u && u.types && typeof u.types.isProxy === 'function' ? u.types.isProxy : null; } catch { return null; } })();
const BX_MAX_ARR = 1e6;
const BX_INDEX = /^(?:0|[1-9]\d*)$/;
const bxTooBig = (x, proxy = !!(BX_IS_PROXY && BX_IS_PROXY(x)), keys = null, len = null) => {
  try {
    const n = len ?? x.length;
    if (!Number.isInteger(n) || n < 0 || n > BX_MAX_ARR) return true;
    if (n <= 65536) return false;
    const ks = keys ?? Object.keys(x), minIdx = n - 65536;
    if (ks.length < minIdx) return true;
    if (!proxy && BX_INDEX.test(ks[minIdx - 1]) && +ks[minIdx - 1] < n) return false;
    let idx = 0;
    for (let i = 0; i < ks.length; i++) { const k = ks[i]; if (BX_INDEX.test(k) && +k < n) idx++; }
    return idx < minIdx;
  } catch { return true; }
};
const BX_PROBE = ['id', 'type', 'label', 'parent', 'props', 'members', 'opensView', 'ext', 'from', 'to', 'diagram', 'title', 'subject', 'nodeIds', 'nodes', 'edges', 'views', 'root', 'documentation', 'taskType', 'default', 'processRef', 'calledElement', 'direction', 'definition', 'attachedTo', 'cancelActivity', 'dataStoreRef', 'categoryValueRef', 'pts', 'x', 'y', 'w', 'h', 'bpmn'];
const BX_COLL = new Set(['nodes', 'members', 'edges', 'views']);
const bxOwnKey = (o, k, value) => Object.defineProperty(o, k, { value, writable: true, enumerable: true, configurable: true });
function bxNeedsCopy(root) {
  if (!root || typeof root !== 'object') return false;
  const todo = [root], seen = new Set();
  while (todo.length) {
    const o = todo.pop();
    if (seen.has(o)) continue; seen.add(o);
    let list, keys, names, proto, len = 0, proxy = false;
    try { list = Array.isArray(o);
      if (list) { len = o.length; void o[Symbol.iterator]; proxy = !!(BX_IS_PROXY && BX_IS_PROXY(o)); if (!Number.isInteger(len) || len < 0 || len > BX_MAX_ARR) return true; }
      keys = Object.keys(o);
      if (list && bxTooBig(o, proxy, keys, len)) return true;
      names = Object.getOwnPropertyNames(o); proto = Object.getPrototypeOf(o);
    } catch { return true; }
    const keySet = keys.length > 12 ? new Set(keys) : null;
    const hasKey = k => (keySet ? keySet.has(k) : keys.includes(k));
    if (names.length > keys.length + (list ? 1 : 0)) {
      for (const k of names) {
        if ((list && k === 'length') || hasKey(k)) continue;
        let d; try { d = Object.getOwnPropertyDescriptor(o, k); } catch { return true; }
        if (d && typeof d.get === 'function') { let v; try { v = o[k]; } catch { return true; } if (v && typeof v === 'object') todo.push(v); }
      }
    }
    if (proto !== null && !BX_PROTOS.has(proto)) {
      const seenP = new Set(), checked = new Set(names);
      for (let cur = proto; cur && !BX_PROTOS.has(cur) && !seenP.has(cur);) {
        seenP.add(cur);
        let pnames; try { pnames = Object.getOwnPropertyNames(cur); } catch { return true; }
        for (const k of pnames) {
          if (k === 'constructor' || checked.has(k)) continue;
          checked.add(k);
          let d; try { d = Object.getOwnPropertyDescriptor(cur, k); } catch { return true; }
          if (d && typeof d.get === 'function') { let v; try { v = o[k]; } catch { return true; } if (v && typeof v === 'object') todo.push(v); }
        }
        try { cur = Object.getPrototypeOf(cur); } catch { return true; }
      }
    }
    if (!list) {
      const nameSet = names.length > 12 ? new Set(names) : null;
      for (const k of BX_PROBE) {
        if (nameSet ? nameSet.has(k) : names.includes(k)) continue;
        let v; try { v = o[k]; } catch { return true; }
        if (v && typeof v === 'object') return true;
      }
    } else if (len > 0 && (proxy || names.length > keys.length + 1 || (proto !== null && !BX_PROTOS.has(proto)) || (!BX_IS_PROXY && (len > keys.length || !hasKey('0'))))) {
      const lim = proxy ? len : Math.min(len, 65536);
      for (let i = 0; i < lim; i++) {
        const k = String(i);
        if (hasKey(k)) continue;
        let v; try { v = o[i]; } catch { return true; }
        if (v !== undefined) return true;
        try { if (k in o) return true; } catch { return true; }
      }
    }
    for (let i = keys.length - 1; i >= 0; i--) {
      let x; try { x = o[keys[i]]; } catch { return true; }
      if (x && typeof x === 'object') todo.push(x);
    }
  }
  return false;
}
function bxSnap(root, say, isModel) {
  if (!bxNeedsCopy(root)) return root;
  if (isModel) {
    Array.isArray(root); Object.keys(root); Object.getPrototypeOf(root);
    void root.nodes; void root.edges; void root.views;
  }
  const obj = x => x !== null && typeof x === 'object', made = new Map(), badArr = new Set(), todo = [], DROP = {};
  const badElem = (x, coll) => {
    try {
      if (Array.isArray(x)) return null;
      Object.keys(x); Object.getPrototypeOf(x);
      void x.id; void (coll === 'views' ? x.diagram : x.type);
      return null;
    } catch (e) { return e; }
  };
  const take = (x, elId, path) => {
    if (!obj(x)) return x;
    if (made.has(x)) return made.get(x);
    if (badArr.has(x)) { if (path) say(elId, `${path} (array too large)`); return DROP; }
    let list, keys, proto, n = 0, scan = false, proxy = false;
    try { list = Array.isArray(x);
      if (list) { n = x.length; proxy = !!(BX_IS_PROXY && BX_IS_PROXY(x));
        if (!Number.isInteger(n) || n < 0 || n > BX_MAX_ARR) { badArr.add(x); if (path) say(elId, `${path} (array too large)`); return DROP; } }
      proto = Object.getPrototypeOf(x); keys = Object.keys(x);
      if (list && bxTooBig(x, proxy, keys, n)) { badArr.add(x); if (path) say(elId, `${path} (array too large)`); return DROP; }
      if (list && n > 0) {
        const namesLen = proxy ? keys.length + 1 : Object.getOwnPropertyNames(x).length;
        scan = proxy || namesLen > keys.length + 1 || (proto !== null && !BX_PROTOS.has(proto)) || (!BX_IS_PROXY && n <= 65536 && (n > keys.length || !keys.includes('0')));
      }
    } catch (e) {
      if (path) say(elId, `${path} (${bxMsg(e)})`);
      return DROP;
    }
    if (!list) {
      const extra = [], keySet = keys.length > 12 ? new Set(keys) : null;
      for (const k of BX_PROBE) {
        if (keySet ? keySet.has(k) : keys.includes(k)) continue;
        try { if (x[k] !== undefined) extra.push(k); } catch {}
      }
      if (extra.length) keys = [...keys, ...extra];
    }
    const y = list ? new Array(n) : {};
    made.set(x, y); todo.push([x, y, keys, list, elId, path, scan ? n : -1]);
    return y;
  };
  const out = take(root, '', '');
  if (out === DROP) { if (isModel) throw new Error('the model cannot be read'); return null; }
  while (todo.length) {
    const [x, y, keys, list, elId, path, sn] = todo.pop();
    let off = 0;
    const isColl = list && BX_COLL.has(path);
    const step = (k, at, i) => {
      if (isColl && at) {
        let el, has = false; try { el = i != null ? x[i] : x[k]; } catch (e) { off++; say('', `an element that throws when read (${bxMsg(e)})`); return; }
        if (i != null && el === undefined) { try { has = k in x; } catch (e) { off++; say('', `an element that throws when read (${bxMsg(e)})`); return; } if (!has) return; }
        if (obj(el)) {
          const err = badElem(el, path);
          if (err) { off++; say('', `an element that throws when read (${bxMsg(err)})`); return; }
        }
        let eid = ''; try { eid = obj(el) && typeof el.id === 'string' ? el.id : ''; } catch {}
        const v = take(el, eid, '');
        if (v === DROP) { off++; if (Array.isArray(el)) say('', `${path}[${k}] (array too large)`); return; }
        bxOwnKey(y, off ? String(+k - off) : k, v);
        return;
      }
      const nextPath = list ? path : path ? `${path}.${k}` : k;
      let val, has = false; try { val = i != null ? x[i] : x[k]; } catch (e) { if (at) off++; else say(elId, `${nextPath} (${bxMsg(e)})`); return; }
      if (i != null && val === undefined) { try { has = k in x; } catch { if (at) off++; else say(elId, `${nextPath} (cannot read)`); return; } if (!has) return; }
      const nextId = !list && path === '' && k === 'id' ? '' : elId;
      const v = take(val, nextId, list ? k : nextPath);
      if (v === DROP) { if (at) off++; return; }
      bxOwnKey(y, at && off ? String(+k - off) : k, v);
    };
    if (sn >= 0) {
      for (let i = 0; i < sn; i++) step(String(i), true, i);
      for (const k of keys) if (!(BX_INDEX.test(k) && +k < sn)) step(k, BX_INDEX.test(k), null);
    } else {
      for (const k of keys) step(k, list && BX_INDEX.test(k), null);
    }
    if (off) y.length -= off;
  }
  return out;
}

async function writeBpmnXml(model, viewId, geo, moddle) {
  const report = [];
  let more = 0;
  const say = (line, message) => { if (report.length < BX_MAX) report.push({ line: bxTxt(line), status: 'skipped', message: `${message}: not written` }); else more++; };
  const result = xml => {
    if (more) report.push({ line: '', status: 'skipped', message: `${more} more items like these: not listed` });
    return { xml, report };
  };
  try {
    if (!moddle || typeof moddle.create !== 'function') { say('', 'no bpmn-moddle instance given (npm install bpmn-moddle@10.3.1)'); return result(''); }
    model = bxSnap(model, say, true);
    geo = bxSnap(geo, () => {}, false);
    const M = (type, props) => { const el = moddle.create(type); for (const [k, v] of Object.entries(props)) if (v != null) el[k] = v; return el; };
    const all = bxList(model && model.nodes), rawNodes = all.filter(n => n && typeof n === 'object' && typeof n.type === 'string' && n.type.startsWith('bpmn.'));
    const rawEdges = bxList(model && model.edges).filter(e => e && typeof e === 'object' && typeof e.type === 'string' && e.type.startsWith('bpmn.'));
    const allViews = bxList(model && model.views), rawViews = allViews.filter(v => v && typeof v === 'object' && v.diagram === 'bpmn'), root = model && bxStr(model.root) ? rawViews.findIndex(v => v.id === model.root) : -1;
    if (root > 0) rawViews.unshift(...rawViews.splice(root, 1)); // a reader takes the first diagram for the root
    if (all.length > rawNodes.length) say('', `elements of other diagrams (${all.length - rawNodes.length})`);
    if (allViews.length > rawViews.length) say('', `views of other diagrams (${allViews.length - rawViews.length})`);
    if (model && model.ext && model.ext.bpmn) say('', 'what the model keeps under ext.bpmn (elements a reader skipped)');
    for (const k of Object.keys(model && typeof model.ext === 'object' && model.ext || {})) if (k !== 'bpmn') say('', `what the model keeps under ext.${k}`);
    // element ids (nodes, lanes, edges) share one first-wins id space; views have their own (matching readBpmnXml and validate)
    const els = new Map(), byId = new Map(), laneOf = new Map(), poolMembers = new Map(), seenEl = new Set(), seenElObj = new Set();
    const take = (x, kind, seen, seenObj) => {
      const id = bxStr(x.id);
      if (id && seen.has(id)) { say(id, `${kind} has a duplicate id, already taken`); return false; }
      if (seenObj.has(x)) { say(bxTxt(x.id), `${kind} is listed twice`); return false; }
      if (id) seen.add(id);
      seenObj.add(x);
      return true;
    };
    const nodes = [], pools = [], members = [], edges = [], views = [];
    for (const n of rawNodes) {
      if (!take(n, n.type, seenEl, seenElObj)) {
        if (n.type === 'bpmn.Participant' && bxStr(n.id)) for (const m of bxList(n.members)) if (m && typeof m === 'object' && m.type === 'bpmn.Lane' && !seenElObj.has(m)) say(bxTxt(m.id), `bpmn.Lane of skipped participant ${n.id}`);
        continue;
      }
      if (bxStr(n.id)) byId.set(n.id, n);
      nodes.push(n);
      if (n.type === 'bpmn.Participant') {
        pools.push(n);
        for (const m of bxList(n.members)) {
          if (!m || typeof m !== 'object' || m.type !== 'bpmn.Lane' || !take(m, 'bpmn.Lane', seenEl, seenElObj)) continue;
          if (bxStr(m.id)) laneOf.set(m.id, [m, n]);
          members.push([m, n]);
          let a = poolMembers.get(n); if (!a) poolMembers.set(n, a = []); a.push(m);
        }
      }
    }
    for (const e of rawEdges) if (take(e, e.type, seenEl, seenElObj)) edges.push(e);
    const seenViews = new Set(), seenViewObj = new Set();
    for (const v of rawViews) if (take(v, 'bpmn view', seenViews, seenViewObj)) views.push(v);
    // ids: a model id that is an XML name is the element's; the others escaped, after them, so none takes a model's id
    const used = new Set(), next = new Map(), xid = new Map(), vxid = new Map(), ok = id => typeof id === 'string' && /^[A-Za-z_][\w.-]*$/.test(id);
    const free = base => { let k = next.get(base) || 1, id = k > 1 ? `${base}-${k}` : base; while (used.has(id)) id = `${base}-${++k}`; next.set(base, k); used.add(id); return id; };
    const elThings = [...nodes, ...members.map(x => x[0]), ...edges];
    for (const [list, map] of [[elThings, xid], [views, vxid]]) for (const x of list) if (ok(x.id) && !used.has(x.id)) { used.add(x.id); map.set(x, x.id); }
    for (const [list, map] of [[elThings, xid], [views, vxid]]) for (const x of list) if (!map.has(x)) map.set(x, free('_' + [...bxTxt(x.id)].map(c => (/[A-Za-z0-9.-]/.test(c) ? c : `_${c.codePointAt(0).toString(16)}_`)).join('')));
    const setId = (el, x) => {
      if (el.id === x.id) return;
      if (typeof x.id === 'string' && x.id.trim()) { el.$attrs['umlimator:id'] = x.id; return; }
      const blank = typeof x.id === 'string' || x.id == null;
      say(typeof x.id === 'string' ? x.id : bxTxt(x.id), blank ? 'a blank id, which a reader reads as none' : 'an id that is not text, which a reader reads as none');
    };
    const mk = (type, x, props = {}) => {
      const el = M(type, { id: xid.get(x), ...props }), doc = x.props && x.props.documentation;
      setId(el, x);
      if (bxStr(doc)) el.documentation = [M('bpmn:Documentation', { text: doc })];
      if (bxOdd(doc)) say(x.id, 'props.documentation, which is not text'); // dropped: said, as every other loss (audit 44)
      for (const k of Object.keys(x)) if (!BX_FIELDS.has(k)) say(x.id, k);
      for (const k of Object.keys(x.props || {})) if (!bxProp(x.type, k)) say(x.id, `props.${k}`);
      for (const k of Object.keys(typeof x.ext === 'object' && x.ext || {})) say(x.id, `what it keeps under ext.${k}`);
      if (x.label === '') say(x.id, 'an empty label, which a reader reads as none');
      return el;
    };
    // containers: a participant's process, made when something sits in it; a sub-process; the process for no pool
    const roots = [], procs = new Map(), stores = new Map();
    const collab = pools.length ? M('bpmn:Collaboration', { id: free('collaboration'), participants: [], messageFlows: [], artifacts: [] }) : null;
    let loose = null;
    const proc = p => {
      if (!p) return loose ??= (roots.push(M('bpmn:Process', { id: free('process'), flowElements: [], artifacts: [] })), roots.at(-1));
      if (!procs.has(p)) {
        const r = p.props && p.props.processRef, has = r != null && r !== '';
        const base = `${xid.get(p)}-process`, id = free(ok(r) ? r : base);
        if (has && !ok(r)) say(p.id, 'props.processRef, which is not an XML name');
        else if (has && id !== r) say(p.id, `props.processRef ${r}, an id already taken (written as ${id})`);
        else if (has && r.startsWith(base + '-') && /^\d+$/.test(r.slice(base.length + 1))) say(p.id, `props.processRef ${r}, which a reader takes for ${base} made unique`);
        procs.set(p, M('bpmn:Process', { id, flowElements: [], artifacts: [] })); roots.push(procs.get(p));
        els.get(p).processRef = procs.get(p);
      }
      return procs.get(p);
    };
    const subRing = new Set(), color = new Map();
    for (const start of nodes) {
      if (color.has(start)) continue;
      const path = [];
      let cur = start;
      while (cur && !color.has(cur)) {
        color.set(cur, 1);
        path.push(cur);
        const p = cur.parent;
        if (!bxStr(p) || laneOf.has(p)) { cur = null; break; }
        const q = byId.get(p);
        if (!q || q.type === 'bpmn.Participant') { cur = null; break; }
        cur = q;
      }
      if (cur && color.get(cur) === 1) for (let k = path.indexOf(cur); k < path.length; k++) subRing.add(path[k]);
      for (const n of path) color.set(n, 2);
    }
    for (const n of nodes) if (subRing.has(n)) {
      say(n.id, `parent ${bxTxt(n.parent)}, which leads round to this ${n.type === 'bpmn.SubProcess' ? 'sub-process' : 'element'} (written at the top of its process)`);
    }
    const holderTarget = new Map();
    const findHolder = n => {
      if (subRing.has(n)) return null;
      if (holderTarget.has(n)) return holderTarget.get(n);
      const path = [];
      let cur = n, res = null;
      while (cur && !subRing.has(cur) && path.length <= all.length) {
        if (holderTarget.has(cur)) { res = holderTarget.get(cur); break; }
        path.push(cur);
        const up = cur.parent;
        if (!bxStr(up)) { res = null; break; }
        if (laneOf.has(up)) { res = laneOf.get(up)[1]; break; }
        const q = byId.get(up);
        if (!q || subRing.has(q)) { res = null; break; }
        if (q.type === 'bpmn.Participant' || q.type === 'bpmn.SubProcess') { res = q; break; }
        cur = q;
      }
      for (const x of path) holderTarget.set(x, res);
      return res;
    };
    const holder = n => { const t = findHolder(n); return !t ? null : t.type === 'bpmn.SubProcess' ? els.get(t) : proc(t); }; // the process or sub-process n sits in (lanes are its pool's), or null at the top
    for (const n of nodes) {
      const t = n.type, k = t.slice(5), pr = n.props || {};
      if (t === 'bpmn.Task') {
        const tt = pr.taskType ?? 'none', ok = typeof tt === 'string' && Object.hasOwn(BX_TASK_OUT, tt); // own keys only: "constructor" is no task type
        if (!ok) say(n.id, `props.taskType ${bxTxt(tt)}`);
        els.set(n, mk(ok ? BX_TASK_OUT[tt] : 'bpmn:Task', n, { name: bxText(n.label) }));
      }
      else if (t === 'bpmn.DataObject') els.set(n, mk('bpmn:DataObjectReference', n, { name: bxText(n.label) }));
      else if (t === 'bpmn.TextAnnotation') els.set(n, mk('bpmn:TextAnnotation', n, { text: bxText(n.label) }));
      else if (t === 'bpmn.Group') {
        const el = mk('bpmn:Group', n), value = M('bpmn:CategoryValue', { id: free(`${el.id}-value`), value: bxText(n.label) });
        roots.push(M('bpmn:Category', { id: free(`${el.id}-category`), categoryValue: [value] })); el.categoryValueRef = value; els.set(n, el);
      } else if (BX_SAME.has(k)) {
        const el = mk(`bpmn:${k}`, n, { name: bxText(n.label), ...(k === 'SubProcess' ? { flowElements: [], artifacts: [] } : {}) });
        if (k in BX_DEFS) {
          const def = pr.definition ?? 'none';
          if (!BX_DEFS[k].includes(def)) say(n.id, `the definition ${bxTxt(def)}, which a ${k} may not take`);
          else if (def !== 'none') el.eventDefinitions = [M(BX_DEF_OUT[def], {})];
          if (k === 'BoundaryEvent' && pr.cancelActivity === false) el.cancelActivity = false;
        }
        if (k === 'CallActivity' && bxStr(pr.calledElement)) el.calledElement = pr.calledElement;
        if (k === 'CallActivity' && bxOdd(pr.calledElement)) say(n.id, 'props.calledElement, which is not text');
        if (k === 'DataStoreReference' && bxOdd(pr.dataStoreRef)) say(n.id, 'props.dataStoreRef, which is not text');
        if (k === 'DataStoreReference' && bxStr(pr.dataStoreRef)) {
          if (!stores.has(pr.dataStoreRef)) { stores.set(pr.dataStoreRef, M('bpmn:DataStore', { id: free(`${el.id}-store`), name: pr.dataStoreRef })); roots.push(stores.get(pr.dataStoreRef)); }
          el.dataStoreRef = stores.get(pr.dataStoreRef);
        }
        els.set(n, el);
      } else say(n.id, `${t}, outside the subset`);
    }
    for (const [m] of members) els.set(m, mk('bpmn:Lane', m, { name: bxText(m.label), flowNodeRef: [] }));
    const el = id => (bxStr(id) ? els.get(byId.get(id) || (laneOf.get(id) || [])[0]) : undefined);
    const ring = new Set(), badLane = new Set(), cycleLane = new Set(), laneColor = new Map(); // lanes whose parents lead round to them, or are no lane of their pool: written at the top of their pool
    for (const [m, p] of members) {
      if (m.parent != null && !(bxStr(m.parent) && laneOf.has(m.parent) && laneOf.get(m.parent)[1] === p)) {
        badLane.add(m); ring.add(m);
        say(m.id, `parent ${bxTxt(m.parent)}, which is no lane of its pool (written at the top of its pool)`);
      }
    }
    for (const [start, p] of members) {
      if (badLane.has(start) || laneColor.has(start)) continue;
      const path = [];
      let cur = start;
      while (cur && !badLane.has(cur) && !laneColor.has(cur)) {
        laneColor.set(cur, 1);
        path.push(cur);
        if (cur.parent == null) { cur = null; break; }
        const nextLane = laneOf.get(cur.parent);
        if (!nextLane || nextLane[1] !== p) { cur = null; break; }
        cur = nextLane[0];
      }
      if (cur && laneColor.get(cur) === 1) for (let k = path.indexOf(cur); k < path.length; k++) { cycleLane.add(path[k]); ring.add(path[k]); }
      for (const l of path) laneColor.set(l, 2);
    }
    for (const [m] of members) if (cycleLane.has(m)) say(m.id, `parent ${bxTxt(m.parent)}, which leads round to this lane (written at the top of its pool)`);
    const upOf = m => (ring.has(m) ? null : m.parent);
    // place each node; a flow node in a lane is named by it and every lane around it
    for (const n of nodes) {
      const e = els.get(n); if (!e) continue;
      // a lone id, not a list, is no group (validate's group-ref says so): said, the model written all the same (audit 27)
      const refs = n.props && n.props.categoryValueRef;
      if (refs != null && !Array.isArray(refs) && bxProp(n.type, 'categoryValueRef')) say(n.id, 'props.categoryValueRef, which is not a list of group ids');
      const groups = bxProp(n.type, 'categoryValueRef') ? bxList(refs).map(g => el(g) && el(g).categoryValueRef).filter(Boolean) : [];
      if (groups.length && e.$descriptor.properties.some(p => p.name === 'categoryValueRef')) e.categoryValueRef = groups;
      else if (groups.length) e.$attrs['umlimator:groups'] = groups.map(g => g.id).join(' ');
      if (n.type === 'bpmn.Participant') {
        if (n.parent != null) say(n.id, `parent ${bxTxt(n.parent)}, which BPMN gives no Participant (written at the top level)`);
        collab.participants.push(e); const r = n.props && n.props.processRef; if ((r != null && r !== '') || poolMembers.has(n)) proc(n); continue;
      }
      if (BX_LOOSE.has(n.type) && bxStr(n.parent) && laneOf.has(n.parent)) say(n.id, `parent ${bxTxt(n.parent)}, a lane, which BPMN gives no ${n.type.slice(5)} (written in its pool)`);
      else if (n.parent != null && !subRing.has(n) && !(bxStr(n.parent) && laneOf.has(n.parent))) {
        const q = bxStr(n.parent) ? byId.get(n.parent) : null, qe = q && els.get(q);
        if (!qe || (q.type !== 'bpmn.Participant' && q.type !== 'bpmn.SubProcess')) {
          say(n.id, qe ? `parent ${bxTxt(n.parent)}, a ${q.type.slice(5)}, which is no container (written outside it)`
            : `parent ${bxTxt(n.parent)}, which is no element written (written at the top of its process)`);
        }
      }
      const c = holder(n), art = n.type === 'bpmn.TextAnnotation' || n.type === 'bpmn.Group';
      if (art) (c || collab || proc(null)).artifacts.push(e);
      else {
        (c || proc(null)).flowElements.push(e);
        if (n.type === 'bpmn.DataObject') { e.dataObjectRef = M('bpmn:DataObject', { id: free(`${e.id}-object`) }); (c || proc(null)).flowElements.push(e.dataObjectRef); }
      }
      if (n.type === 'bpmn.BoundaryEvent') {
        const at = n.props && n.props.attachedTo, host = bxStr(at) ? byId.get(at) : null, target = host && els.get(host);
        if (target && BX_ACTIVITY.has(host.type)) e.attachedToRef = target;
        else say(n.id, at != null ? `props.attachedTo ${bxTxt(at)}, which is no activity written` : 'no props.attachedTo (a reader drops an unattached boundary event)');
      }
      const laneAt = id => (bxStr(id) ? laneOf.get(id) : null);
      if (!BX_LOOSE.has(n.type)) for (let l = laneAt(n.parent), k = 0; l && k <= members.length; l = laneAt(upOf(l[0])), k++) els.get(l[0]).flowNodeRef.push(e);
    }
    for (const p of pools) { // lane sets, nested by parent, in members order
      const ms = poolMembers.get(p); if (!ms) continue;
      const own = new Set(), set = (ls, base) => (ls && ls.length ? M('bpmn:LaneSet', { id: free(`${base}-lanes`), lanes: ls.map(m => els.get(m)) }) : null);
      for (const m of ms) if (bxStr(m.id)) own.add(m.id);
      const tops = [], childLanes = new Map();
      for (const m of ms) { const u = upOf(m); if (!bxStr(u) || !own.has(u)) tops.push(m); else { let a = childLanes.get(u); if (!a) childLanes.set(u, a = []); a.push(m); } }
      const ls = set(tops, xid.get(p));
      proc(p).laneSets = ls ? [ls] : [];
      for (const m of ms) { const s = bxStr(m.id) ? set(childLanes.get(m.id), xid.get(m)) : null; if (s) els.get(m).childLaneSet = s; }
    }
    // lines: each where BPMN keeps it
    const lines = new Map();
    for (const e of edges) {
      const a = bxStr(e.from) ? byId.get(e.from) : null, b = bxStr(e.to) ? byId.get(e.to) : null, A = a && els.get(a), B = b && els.get(b), pr = e.props || {};
      if (!A || !B) { say(e.id, `${e.type} whose ${A ? 'target' : 'source'} is not written`); continue; }
      let x = null;
      if (e.type === 'bpmn.SequenceFlow') { x = mk('bpmn:SequenceFlow', e, { name: bxText(e.label), sourceRef: A, targetRef: B }); (holder(a) || proc(null)).flowElements.push(x); }
      else if (e.type === 'bpmn.MessageFlow') {
        if (!collab) { say(e.id, 'a message flow in a model with no participant'); continue; }
        collab.messageFlows.push(x = mk('bpmn:MessageFlow', e, { name: bxText(e.label), sourceRef: A, targetRef: B }));
      } else if (e.type === 'bpmn.Association') {
        const dir = pr.direction ?? 'none', okDir = typeof dir === 'string' && Object.hasOwn(BX_DIR_OUT, dir);
        if (!okDir) say(e.id, `props.direction ${bxTxt(dir)}`);
        x = mk('bpmn:Association', e, { sourceRef: A, targetRef: B, associationDirection: okDir ? BX_DIR_OUT[dir] : undefined });
        const at = [a, b].find(n => n.type === 'bpmn.TextAnnotation') || a;
        (holder(at) || collab || proc(null)).artifacts.push(x);
      } else if (e.type === 'bpmn.DataAssociation') {
        const data = n => n.type === 'bpmn.DataObject' || n.type === 'bpmn.DataStoreReference';
        const takes = (n, dir) => BX_ACTIVITY.has(n.type) || (dir === 'in' ? ['bpmn.EndEvent', 'bpmn.IntermediateThrowEvent'] : ['bpmn.StartEvent', 'bpmn.IntermediateCatchEvent', 'bpmn.BoundaryEvent']).includes(n.type);
        if (data(a) && takes(b, 'in')) {
          const target = BX_ACTIVITY.has(b.type) ? M('bpmn:Property', { id: free(`${xid.get(e)}-target`), name: '__targetRef_placeholder' }) : M('bpmn:DataInput', { id: free(`${xid.get(e)}-target`) });
          (BX_ACTIVITY.has(b.type) ? (B.properties ??= []) : (B.dataInputs ??= [])).push(target);
          (B.dataInputAssociations ??= []).push(x = mk('bpmn:DataInputAssociation', e, { sourceRef: [A], targetRef: target }));
        } else if (data(b) && takes(a, 'out')) (A.dataOutputAssociations ??= []).push(x = mk('bpmn:DataOutputAssociation', e, { targetRef: B }));
        else { say(e.id, 'a data association against BPMN\'s direction (data-ends)'); continue; }
      } else { say(e.id, `${e.type}, outside the subset`); continue; }
      if (e.label != null && (e.type === 'bpmn.Association' || e.type === 'bpmn.DataAssociation')) say(e.id, 'label, which BPMN gives no association');
      lines.set(e, x);
    }
    // a default flow: the gateway's or activity's `default`, the sequence flow written for its props.default; one that names
    // no sequence flow out of it written is said (validate()'s default-flow)
    const flowOf = new Map();
    for (const [e, x] of lines) if (bxStr(e.id) && !flowOf.has(e.id)) flowOf.set(e.id, [e, x]);
    for (const n of nodes) { if (!bxProp(n.type, 'default') || !n.props || n.props.default == null) continue;
      const d = n.props.default, f = bxStr(d) ? flowOf.get(d) : null, A = els.get(n);
      if (A && f && f[0].type === 'bpmn.SequenceFlow' && bxStr(n.id) && f[0].from === n.id) A.default = f[1];
      else say(n.id, typeof d === 'string' ? `props.default ${d}, which is no sequence flow out of it` : 'props.default, which is not a sequence flow\'s id'); }
    // what a reader derives from the diagrams, against the model: a view's subject (a sub-process), its parent (the first
    // other view showing its subject), a sub-process's opensView (the first view with it as subject), a node in no view
    const sub = v => { const s = bxStr(v.subject) ? byId.get(v.subject) : null; return s && s.type === 'bpmn.SubProcess' && els.get(s) ? s : null; };
    const opens = new Map(), showing = new Map(); // a sub-process -> the view it opens; a node -> the first two views showing it
    for (const v of views) {
      if (sub(v) && !opens.has(v.subject)) opens.set(v.subject, v.id);
      for (const id of bxList(v.nodeIds)) { if (!bxStr(id)) continue; const f = showing.get(id) || []; if (f.length < 2 && !f.includes(v)) showing.set(id, [...f, v]); }
    }
    for (const v of views) {
      if (v.subject != null && !sub(v)) say(v.id, `the view's subject ${bxTxt(v.subject)}, which is no sub-process written`);
      const w = sub(v) && (showing.get(v.subject) || []).find(x => x !== v), parent = w ? w.id : null;
      if ((v.parent ?? null) !== parent) say(v.id, `the view's parent ${v.parent == null ? null : bxTxt(v.parent)} (a reader takes ${parent == null ? null : bxTxt(parent)} from its subject)`);
      for (const id of bxList(v.nodeIds)) if (!els.get(bxStr(id) ? byId.get(id) : null)) say(v.id, `the view's node ${bxTxt(id)}, which is no element written`);
    }
    for (const n of nodes) {
      const openV = bxStr(n.id) ? opens.get(n.id) : undefined;
      if ((n.opensView ?? null) !== (openV ?? null)) say(n.id, `opensView ${n.opensView == null ? 'none' : bxTxt(n.opensView)} (a reader takes ${openV == null ? null : bxTxt(openV)}, the first view with it as subject)`);
      if (els.get(n) && views.length && (!bxStr(n.id) || !showing.has(n.id))) say(n.id, `in no view (a reader puts it in the first, ${bxTxt(views[0].id)})`);
    }
    // diagram interchange: a diagram per view, viewId's from geo, the others on a plain grid
    const G = new Map(), GE = new Map();
    for (const g of bxList(geo && geo.nodes)) if (g && typeof g === 'object' && bxStr(g.id)) G.set(g.id, g);
    for (const g of bxList(geo && geo.edges)) if (g && typeof g === 'object' && bxStr(g.id)) GE.set(g.id, g);
    const subChildren = new Map();
    for (const c of nodes) if (bxStr(c.parent) && bxStr(c.id)) {
      const p = byId.get(c.parent);
      if (p && p.type === 'bpmn.SubProcess') { let a = subChildren.get(c.parent); if (!a) subChildren.set(c.parent, a = []); a.push(c.id); }
    }
    const linesByFrom = new Map();
    if (views.length > 1) {
      let idx = 0;
      for (const [e, x] of lines) { let a = linesByFrom.get(e.from); if (!a) linesByFrom.set(e.from, a = []); a.push([e, x, idx++]); }
    }
    const diagrams = views.map(v => {
      for (const k of Object.keys(v)) if (!['id', 'diagram', 'title', 'parent', 'subject', 'nodeIds'].includes(k)) say(v.id, `the view's ${k}`);
      const box = new Map(), ids = new Set(bxList(v.nodeIds)), planeElement = [], mine = v.id === viewId;
      const shape = (x, more) => {
        const g = mine && bxStr(x.id) ? G.get(x.id) : null, [w, h] = BX_SIZE[x.type] || (bxEvent(x.type) ? [36, 36] : [100, 80]), k = box.size;
        const b = g ? { x: g.x, y: g.y, w: g.w, h: g.h } : { x: 40 + (k % 8) * 180, y: 40 + Math.floor(k / 8) * 140, w, h };
        if (bxStr(x.id)) box.set(x.id, b);
        planeElement.push(M('bpmndi:BPMNShape', { id: free(`${els.get(x).id}_di`), bpmnElement: els.get(x), ...more,
          bounds: M('dc:Bounds', { x: b.x, y: b.y, width: b.w, height: b.h }) }));
      };
      for (const id of bxList(v.nodeIds)) {
        const n = bxStr(id) ? byId.get(id) : null; if (!n || !els.get(n) || box.has(id)) continue;
        shape(n, n.type === 'bpmn.Participant' ? { isHorizontal: true } : n.type === 'bpmn.SubProcess' ? { isExpanded: (subChildren.get(id) || []).some(cid => ids.has(cid)) } : {});
        if (n.type === 'bpmn.Participant') for (const m of poolMembers.get(n) || []) shape(m, { isHorizontal: true });
      }
      let viewLines = lines;
      if (views.length > 1) {
        const hit = [];
        for (const [id] of box) for (const pair of linesByFrom.get(id) || []) if (box.has(pair[0].to)) hit.push(pair);
        hit.sort((a, b) => a[2] - b[2]);
        viewLines = hit;
      }
      const bxPts = pts => { if (!Array.isArray(pts) || pts.length <= 1) return false;
        for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (!Array.isArray(p) || p.length < 2) return false; } return true; };
      for (const [e, x] of viewLines) {
        const a = box.get(e.from), b = box.get(e.to), g = mine && bxStr(e.id) ? GE.get(e.id) : null; if (!a || !b) continue;
        const pts = g && bxPts(g.pts) ? g.pts : [[a.x + a.w / 2, a.y + a.h / 2], [b.x + b.w / 2, b.y + b.h / 2]];
        planeElement.push(M('bpmndi:BPMNEdge', { id: free(`${x.id}_di`), bpmnElement: x, waypoint: pts.map(([px, py]) => M('dc:Point', { x: px, y: py })) }));
      }
      const subject = bxStr(v.subject) ? byId.get(v.subject) : null, d = M('bpmndi:BPMNDiagram', { id: vxid.get(v), name: bxText(v.title) });
      setId(d, v);
      d.plane = M('bpmndi:BPMNPlane', { id: free(`${d.id}-plane`), bpmnElement: (subject && els.get(subject)) || collab || proc(null), planeElement });
      return d;
    });
    if (collab) roots.unshift(collab);
    // the model's title: a number or true written as its text, as a view's title is; any other value that is not text said (audit 45)
    const title = model && model.title, named = typeof title === 'number' || typeof title === 'boolean' ? String(title) : bxStr(title);
    if (bxOdd(title) && named == null) say('', 'the model title, which is not text');
    const defs = M('bpmn:Definitions', { id: free('definitions'), name: named, targetNamespace: BX_NS, exporter: 'umlimator', rootElements: roots, diagrams });
    defs.$attrs['xmlns:umlimator'] = BX_NS;
    // indented only when shallow: moddle indents each level, so a model nested thousands deep would be depth * depth long
    const level = new Map(); // an element -> how deep it sits, by its parents (sub-processes, lanes), each walked once
    let most = 0;
    for (const n of [...nodes, ...members.map(x => x[0])]) {
      const path = [], on = new Set();
      let x = n;
      for (; x && !level.has(x) && !on.has(x); x = bxStr(x.parent) ? (byId.get(x.parent) || (laneOf.get(x.parent) || [])[0]) : null) { path.push(x); on.add(x); }
      let d = level.get(x) || 0;
      while (path.length) level.set(path.pop(), ++d);
      most = Math.max(most, d);
    }
    // a character XML cannot hold: a space, said for each element whose own text or props hold one (one level: what is written)
    const bad = v => typeof v === 'string' && v.search(BX_BAD) >= 0, holds = x => { try { return !!x && typeof x === 'object' && Object.values(x).some(bad); } catch { return false; } };
    for (const x of [model, ...elThings, ...views]) if (holds(x) || (x && holds(x.props))) if (report.length < BX_MAX) report.push({ line: x === model ? '' : bxTxt(x.id), status: 'weakened', message: 'a character XML cannot hold: written as a space' }); else more++;
    // unindented when indented XML would be over the reader's limit; XML still over it cannot be read again, and says so
    // in the report, as the Mermaid writers do (audit 27)
    let xml = (await moddle.toXML(defs, { format: most <= BX_DEEP })).xml;
    if (xml.length > BX_LIMIT && most <= BX_DEEP) xml = (await moddle.toXML(defs, { format: false })).xml;
    if (xml.length > BX_LIMIT) report.push({ line: '', status: 'skipped', message: `the XML is ${xml.length} characters, over the reader's limit of ${BX_LIMIT}: a reader reads none of it` });
    return result(xml.replace(BX_BAD, ' '));
  } catch (e) {
    say('', `the model (${bxMsg(e)})`);
    return result('');
  }
}
const { readDrawio } = (() => {
const DW_LIMIT = 4 << 20;

// characters XML 1.0 cannot hold (as XML_BADS in src/core/text.js): a reference to one, or a lone surrogate, reads U+FFFD
const DW_BADS = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu;

function dwDecodeXml(s) {
  return String(s ?? '').replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (all, e) => {
    if (e === 'amp') return '&';
    if (e === 'lt') return '<';
    if (e === 'gt') return '>';
    if (e === 'quot') return '"';
    if (e === 'apos') return "'";
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD';
  }).replace(DW_BADS, '\uFFFD');
}

// the HTML entities a draw.io label holds most (an html=1 cell's value is HTML), decoded once
const DW_HTML_ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
function dwDecodeHtml(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[A-Za-z]+);/g, (all, e) => {
    if (e[0] !== '#') return Object.hasOwn(DW_HTML_ENT, e) ? DW_HTML_ENT[e] : all;
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD';
  }).replace(DW_BADS, '\uFFFD');
}

/* a cell's label from its value attribute, already XML-decoded by dwParseAttrs: an html=1 cell's value is HTML (its line
   breaks <br> or block ends, its markup dropped, its entities decoded once); any other cell's is the text as written */
function dwCleanText(s, html) {
  let t = String(s ?? '');
  if (html) {
    t = dwDecodeHtml(t
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(?:div|p|li|tr)\s*>/gi, '\n')
      .replace(/<[^>]+>/g, ''));
  }
  return t.replace(/\n+$/g, '').trim();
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
  const stack = [root], open = new Map();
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
    if (!selfClose && tag) { stack.push(el); open.set(tag, (open.get(tag) || 0) + 1); }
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
  // whole words only, a camelCase name split into its words first and "_" and digits read as breaks between words:
  // "Feedback" is no database, "Business" no bus, "PowerBus", "event_bus" and "db01" are
  const words = String(value || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_\d]+/g, ' ');
  if (/\b(?:queues?|kafka|mq|rabbitmq|bus)\b/i.test(words)) return { kind: 'queue' };
  if (/\b(?:db|dbs|databases?|sql|mysql|postgres(?:ql)?|redis)\b/i.test(words)) return { kind: 'database', shape: 'cylinder' };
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

      const idMap = new Map(), layout = Object.create(null), pins = Object.create(null), occupied = new Map();
      const containers = [], nodeIds = [], containerSet = new Set();

      // the first free row at or below the asked one in its column: per column, each taken row points past itself (with path
      // compression), the same slots a row-by-row probe finds without its quadratic cost
      const allocSlot = (x, y) => {
        const col = Math.max(0, Math.round(x / 220));
        let row = Math.max(0, Math.round(y / 120));
        let next = occupied.get(col);
        if (!next) occupied.set(col, (next = new Map()));
        const seen = [];
        while (next.has(row)) { seen.push(row); row = next.get(row); }
        for (const r of seen) next.set(r, row + 1);
        next.set(row, row + 1);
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
      const ownGeom = cid => {
        const item = rawVertices.get(cid);
        const geo = item.cell.children.find(c => c.tag === 'mxGeometry');
        const g = geo ? geo.attrs : Object.create(null);
        return { x: dwNum(g.x, 0), y: dwNum(g.y, 0), w: dwNum(g.width, 180), h: dwNum(g.height, 72) };
      };
      // iterative, up the parent chain: a chain that comes back to a cell is cut there, that cell drawn as having no parent
      const getGeom = cid => {
        if (absGeom.has(cid)) return absGeom.get(cid);
        if (!rawVertices.has(cid)) return { x: 0, y: 0, w: 180, h: 72 };
        const chain = [], onChain = new Set();
        let cur = cid;
        while (cur != null && rawVertices.has(cur) && !absGeom.has(cur)) {
          if (onChain.has(cur)) {
            report.push({ line: cur, status: 'changed', message: `cell ${cur}: its parent chain loops; drawn without a parent` });
            parentOf.delete(cur);
            chain.length = chain.indexOf(cur) + 1; // the cells above it on the loop are now below it, drawn when reached
            break;
          }
          onChain.add(cur); chain.push(cur);
          cur = parentOf.get(cur);
        }
        for (let k = chain.length - 1; k >= 0; k--) {
          const c = chain[k], g = ownGeom(c), p = parentOf.get(c), pg = p != null && rawVertices.has(p) ? absGeom.get(p) : null;
          absGeom.set(c, pg ? { ...g, x: g.x + pg.x, y: g.y + pg.y } : g);
        }
        return absGeom.get(cid);
      };

      for (const [cid, item] of rawVertices) {
        const a = item.attrs, id = idMap.get(cid), st = dwStyleMap(a.style), label = dwCleanText(a.label ?? a.value ?? '', st.html === '1') || id;
        const g = getGeom(cid);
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
        const st = dwStyleMap(a.style);
        const label = dwCleanText(a.label ?? a.value ?? '', st.html === '1');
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
return { readDrawio };
})();
const { readExcalidraw } = (() => {
const EXR_LIMIT = 4 << 20;

// a text from JSON: a string as is, a number or boolean written out, anything else (an object, even one whose toString is
// not a function) empty
const exrStr = v => (typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '');

function exrNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function readExcalidraw(json) {
  const report = [];
  const empty = () => ({ model: { schemaVersion: 2, root: 'excalidraw-1', nodes: [], edges: [], views: [{ id: 'excalidraw-1', nodeIds: [] }] }, report });
  let doc = json;
  if (typeof json === 'string') {
    if (json.length > EXR_LIMIT) {
      report.push({ line: '', status: 'skipped', message: `over ${EXR_LIMIT} characters: nothing read` });
      return empty();
    }
    try { doc = JSON.parse(json); } catch (e) {
      report.push({ line: '', status: 'skipped', message: `invalid Excalidraw JSON (${e && e.message || e})` });
      return empty();
    }
  }
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.elements)) {
    report.push({ line: '', status: 'skipped', message: 'not an Excalidraw v2 document (missing elements array)' });
    return empty();
  }

  try {
    return exrRead(doc, report);
  } catch (e) {
    report.push({ line: '', status: 'skipped', message: `failed to read Excalidraw JSON (${exrStr(e && e.message) || 'unreadable value'})` });
    return empty();
  }
}

function exrRead(doc, report) {
  const elements = doc.elements.filter(e => e && typeof e === 'object' && !e.isDeleted);
  const usedIds = new Set(), idMap = new Map();
  const cleanId = raw => exrStr(raw || '').replace(/->+/g, '-') || 'el';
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

  // Bound texts by containerId
  const boundText = new Map();
  for (const el of elements) {
    if (el.type === 'text' && el.containerId) {
      const prev = boundText.get(el.containerId);
      const t = exrStr(el.text);
      boundText.set(el.containerId, prev ? `${prev}\n${t}` : t);
    }
  }

  const shapes = [], frames = [], arrows = [], looseTexts = [];
  for (const el of elements) {
    if (el.type === 'frame') frames.push(el);
    else if (el.type === 'arrow' || el.type === 'line') arrows.push(el);
    else if (el.type === 'text') { if (!el.containerId) looseTexts.push(el); }
    else if (['rectangle', 'diamond', 'ellipse', 'image'].includes(el.type)) shapes.push(el);
  }

  for (const el of [...frames, ...shapes, ...looseTexts]) {
    if (el.id != null) idMap.set(el.id, uniq(el.id));
  }

  const occupied = new Map();
  // the first free row at or below the asked one in its column: per column, each taken row points past itself (with path
  // compression), the same slots a row-by-row probe finds without its quadratic cost
  const allocSlot = (x, y) => {
    const col = Math.max(0, Math.round(x / 220));
    let row = Math.max(0, Math.round(y / 120));
    let next = occupied.get(col);
    if (!next) occupied.set(col, (next = new Map()));
    const seen = [];
    while (next.has(row)) { seen.push(row); row = next.get(row); }
    for (const r of seen) next.set(r, row + 1);
    next.set(row, row + 1);
    return [col, row];
  };

  const nodes = [], nodeIds = [], layout = Object.create(null), pins = Object.create(null), containers = [];
  const frameMap = new Map();

  for (const f of frames) {
    const id = idMap.get(f.id) || uniq('frame');
    const c = { id, label: exrStr(f.name || '') || exrStr(f.id || '') || id, nodeIds: [] };
    containers.push(c);
    frameMap.set(f.id, c);
    pins[id] = { x: exrNum(f.x, 0), y: exrNum(f.y, 0), w: exrNum(f.width, 280), h: exrNum(f.height, 180) };
  }

  for (const el of shapes) {
    const id = idMap.get(el.id) || uniq('shape');
    const x = exrNum(el.x, 0), y = exrNum(el.y, 0), w = exrNum(el.width, 180), h = exrNum(el.height, 72);
    const label = (boundText.get(el.id) || exrStr(el.customData?.umlimator?.label) || id).trim() || id;
    const uMeta = el.customData && typeof el.customData.umlimator === 'object' ? el.customData.umlimator : null;
    const kind = (uMeta && uMeta.kind) || (el.type === 'diamond' ? 'backend' : el.type === 'ellipse' ? 'frontend' : el.strokeStyle === 'dashed' ? 'external' : 'backend');
    const shape = (uMeta && uMeta.shape) || (el.type === 'diamond' ? 'hexagon' : undefined);
    const node = {
      id,
      label,
      kind,
      ...(shape ? { shape } : {}),
      w: Math.max(80, Math.round(w)),
      h: Math.max(40, Math.round(h)),
      ext: { excalidraw: { x, y, w, h, type: el.type, ...(el.roundness ? { roundness: el.roundness } : {}) } },
    };
    nodes.push(node);
    nodeIds.push(id);
    pins[id] = { x, y, w, h };
    layout[id] = allocSlot(x, y);
    if (el.frameId && frameMap.has(el.frameId)) frameMap.get(el.frameId).nodeIds.push(id);
  }

  for (const el of looseTexts) {
    const id = idMap.get(el.id) || uniq('text');
    const x = exrNum(el.x, 0), y = exrNum(el.y, 0), w = exrNum(el.width, 160), h = exrNum(el.height, 44);
    const label = exrStr(el.text || '').trim() || id;
    nodes.push({ id, label, kind: 'file', shape: 'document', w: Math.max(80, Math.round(w)), h: Math.max(40, Math.round(h)), ext: { excalidraw: { x, y, w, h, type: 'text' } } });
    nodeIds.push(id);
    pins[id] = { x, y, w, h };
    layout[id] = allocSlot(x, y);
    if (el.frameId && frameMap.has(el.frameId)) frameMap.get(el.frameId).nodeIds.push(id);
  }

  const edges = [];
  for (const ar of arrows) {
    const fromRaw = ar.startBinding && ar.startBinding.elementId;
    const toRaw = ar.endBinding && ar.endBinding.elementId;
    const from = idMap.get(fromRaw), to = idMap.get(toRaw);
    if (!from || !to) {
      report.push({ line: exrStr(ar.id), status: 'skipped', message: `arrow ${exrStr(ar.id)} has unbound endpoint` });
      continue;
    }
    const eid = uniq(ar.id || `${from}-${to}`);
    const label = (boundText.get(ar.id) || '').trim();
    const pts = Array.isArray(ar.points) ? ar.points.filter(Array.isArray).map(p => [exrNum(p[0], 0), exrNum(p[1], 0)]) : [];
    edges.push({
      id: eid,
      from,
      to,
      ...(label ? { label } : {}),
      ...(ar.strokeStyle === 'dashed' || ar.strokeStyle === 'dotted' ? { kind: 'state' } : {}),
      ...(pts.length ? { ext: { excalidraw: { x: exrNum(ar.x, 0), y: exrNum(ar.y, 0), points: pts } } } : {}),
    });
  }

  const keptContainers = containers.filter(c => c.nodeIds.length > 0);
  const title = doc.appState && typeof doc.appState.title === 'string' ? doc.appState.title : undefined;
  const viewId = doc.appState && typeof doc.appState.viewId === 'string' ? cleanId(doc.appState.viewId) : 'excalidraw-1';
  const view = {
    id: viewId,
    ...(title ? { title } : {}),
    nodeIds,
    ...(keptContainers.length ? { containers: keptContainers } : {}),
    ...(Object.keys(layout).length ? { layout } : {}),
    ext: { excalidraw: { pins } },
  };

  return {
    model: {
      schemaVersion: 2,
      ...(title ? { title } : {}),
      root: viewId,
      nodes,
      edges,
      views: [view],
    },
    report,
  };
}
return { readExcalidraw };
})();
const { readPlantUml } = (() => {
const PUR_LIMIT = 2 << 20;

function purCleanId(raw) {
  return String(raw ?? '').trim().replace(/->+/g, '-') || 'el';
}

function purMakeIdGen() {
  const used = new Set(), next = new Map();
  return base => {
    const b = purCleanId(base);
    if (!used.has(b)) { used.add(b); return b; }
    let k = next.get(b) || 2;
    while (used.has(`${b}-${k}`)) k++;
    next.set(b, k + 1);
    const id = `${b}-${k}`;
    used.add(id);
    return id;
  };
}

function purSplitArgs(s) {
  const out = [];
  let cur = '', q = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '\\' && i + 1 < s.length) { cur += s[++i]; continue; }
      if (c === q) { q = ''; continue; }
      cur += c;
    } else if (c === '"' || c === "'") {
      q = c;
    } else if (c === ',') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += c;
    }
  }
  if (cur.trim() || out.length) out.push(cur.trim());
  return out;
}

function purStripComments(lines) {
  const out = [];
  let block = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], t = raw.trim();
    if (block) {
      if (t.includes("'/")) block = false;
      continue;
    }
    if (t.startsWith("/'")) {
      if (!t.includes("'/")) block = true;
      continue;
    }
    if (t.startsWith("'") || t.startsWith('skinparam') || t.startsWith('!theme') || t.startsWith('hide ') || t.startsWith('show ') || t === 'SHOW_LEGEND()') {
      continue;
    }
    out.push({ no: i + 1, raw, t });
  }
  return out;
}

function purDetectKind(items) {
  let hasC4 = false, hasSeq = false, hasState = false, hasAct = false, hasClass = false, hasComp = false;
  for (const { t } of items) {
    if (/^!include\b.*C4_/i.test(t) || /^(?:Person|System|Container|Component|Deployment_Node|System_Boundary|Container_Boundary|Enterprise_Boundary|Rel|BiRel)(?:_Ext|_Db|_Queue|_U|_D|_L|_R|_Back)?\s*\(/i.test(t)) {
      hasC4 = true;
    }
    if (/^(?:participant|actor|boundary|control|entity|database|collections|queue|autonumber|activate|deactivate)\b/i.test(t) && !/\{$/.test(t)) {
      hasSeq = true;
    }
    if (/^(?:state\b|\[\*\]\s*-+>|.*-->\s*\[\*\])/.test(t)) {
      hasState = true;
    }
    if (/^(?:start|stop|if\s*\(.*\)\s*then\b|endif\b|while\s*\(|endwhile\b|fork\b|end\s+fork\b|partition\b|:[^;]+;)/.test(t)) {
      hasAct = true;
    }
    if (/^(?:abstract\s+class|class|interface|enum)\s+/i.test(t)) {
      hasClass = true;
    }
    if (/^(?:component|node|cloud|folder|frame)\s+/i.test(t) || /^\[[^\]]+\]/.test(t) || /^\(\)\s+/.test(t)) {
      hasComp = true;
    }
    if (/->>|-->>|<<-|<<--/.test(t)) hasSeq = true;
  }
  if (hasC4) return 'c4';
  if (hasState) return 'state';
  if (hasAct) return 'activity';
  if (hasSeq) return 'sequence';
  if (hasClass) return 'class';
  if (hasComp) return 'component';
  // Fallback check on arrows
  for (const { t } of items) {
    if (/--\|>|<\|--|\.\.\|>|<\|\.\.|\*--|o--/.test(t)) return 'class';
    if (/:/.test(t) && /->|-->/.test(t)) return 'sequence';
  }
  return 'class';
}

function purReadC4(items, title, viewId, report) {
  const uniq = purMakeIdGen();
  const nodes = [], edges = [], byAlias = new Map(), stack = [];
  let hasComponent = false, hasContainer = false, hasDeploy = false;

  for (const { no, t } of items) {
    if (t.startsWith('!include') || /^Lay_/.test(t)) continue;
    if (t.startsWith('note ')) continue;
    if (t === '}') { if (stack.length) stack.pop(); continue; }

    const bm = /^(System_Boundary|Container_Boundary|Enterprise_Boundary|Boundary)\s*\(([^)]*)\)\s*\{?$/.exec(t);
    if (bm) {
      const args = purSplitArgs(bm[2]);
      const alias = args[0] || uniq('boundary'), label = args[1] || alias;
      const id = purCleanId(alias);
      const isCont = bm[1] === 'Container_Boundary';
      const type = isCont ? 'c4.Container' : 'c4.SoftwareSystem';
      if (isCont) hasContainer = true;
      const parent = stack.length ? stack[stack.length - 1] : undefined;
      const n = { id, type, label, ...(parent ? { parent } : {}) };
      nodes.push(n);
      byAlias.set(alias, n);
      if (t.endsWith('{')) stack.push(id);
      continue;
    }

    const dm = /^(Deployment_Node|Node)\s*\(([^)]*)\)\s*\{?$/.exec(t);
    if (dm) {
      hasDeploy = true;
      const args = purSplitArgs(dm[2]);
      const alias = args[0] || uniq('node'), label = args[1] || alias, tech = args[2], desc = args[3];
      const id = purCleanId(alias);
      const parent = stack.length ? stack[stack.length - 1] : undefined;
      const props = { ...(tech ? { technology: tech } : {}), ...(desc ? { description: desc } : {}) };
      const n = { id, type: 'c4.DeploymentNode', label, ...(parent ? { parent } : {}), ...(Object.keys(props).length ? { props } : {}) };
      nodes.push(n);
      byAlias.set(alias, n);
      if (t.endsWith('{')) stack.push(id);
      continue;
    }

    const em = /^(Person|System|Container|Component)(Db|Queue)?(_Ext)?\s*\(([^)]*)\)$/.exec(t);
    if (em) {
      const [, base, sub, ext, rawArgs] = em;
      const args = purSplitArgs(rawArgs);
      const alias = args[0] || uniq(base.toLowerCase()), label = args[1] || alias;
      let tech = '', desc = '';
      if (base === 'Person') { desc = args[2] || ''; }
      else if (base === 'System') { desc = args[2] || ''; }
      else { tech = args[2] || ''; desc = args[3] || ''; }

      const typeMap = { Person: 'c4.Person', System: 'c4.SoftwareSystem', Container: 'c4.Container', Component: 'c4.Component' };
      const type = typeMap[base];
      if (base === 'Component') hasComponent = true;
      else if (base === 'Container') hasContainer = true;

      const props = {};
      if (tech) props.technology = tech;
      if (desc) props.description = desc;
      if (ext) props.external = true;
      if (sub === 'Db') props.shape = 'cylinder';
      else if (sub === 'Queue') props.shape = 'pipe';

      const parent = stack.length ? stack[stack.length - 1] : undefined;
      const n = { id: purCleanId(alias), type, label, ...(parent ? { parent } : {}), ...(Object.keys(props).length ? { props } : {}) };
      nodes.push(n);
      byAlias.set(alias, n);
      continue;
    }

    const rm = /^(BiRel|Rel(?:_[UDLR]|_Back)?)\s*\(([^)]*)\)$/.exec(t);
    if (rm) {
      const [, kind, rawArgs] = rm;
      const args = purSplitArgs(rawArgs);
      let fromAlias = args[0], toAlias = args[1];
      if (kind === 'Rel_Back') [fromAlias, toAlias] = [toAlias, fromAlias];
      const label = args[2] || '', tech = args[3] || '';
      const fromNode = byAlias.get(fromAlias), toNode = byAlias.get(toAlias);
      if (fromNode && toNode) {
        const props = tech ? { technology: tech } : undefined;
        edges.push({ id: uniq(`${fromNode.id}-${toNode.id}`), type: 'c4.Relationship', from: fromNode.id, to: toNode.id, ...(label ? { label } : {}), ...(props ? { props } : {}) });
        if (kind === 'BiRel') {
          edges.push({ id: uniq(`${toNode.id}-${fromNode.id}`), type: 'c4.Relationship', from: toNode.id, to: fromNode.id, ...(label ? { label } : {}), ...(props ? { props } : {}) });
        }
      } else {
        report.push({ line: no, status: 'skipped', message: `Rel(${fromAlias}, ${toAlias}): unknown endpoint` });
      }
    }
  }

  const diagram = hasDeploy ? 'c4.deployment' : hasComponent ? 'c4.component' : hasContainer ? 'c4.container' : 'c4.context';
  const vid = purCleanId(viewId || 'c4-view');
  // Show leaf/non-container nodes plus top-level nodes unless subject
  const parentIds = new Set(nodes.map(n => n.parent).filter(Boolean));
  const nodeIds = nodes.filter(n => !parentIds.has(n.id)).map(n => n.id);
  const view = { id: vid, diagram, ...(title ? { title } : {}), nodeIds };
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes, edges, views: [view] }, report };
}

function purReadClass(items, title, viewId) {
  const uniq = purMakeIdGen();
  const classes = new Map(), packages = new Map(), edges = [], pkgStack = [];
  let curCls = null;

  const ensureCls = (rawName, type = 'uml.Class', label) => {
    const id = purCleanId(rawName);
    if (!classes.has(id)) {
      const parent = pkgStack.length ? pkgStack[pkgStack.length - 1] : undefined;
      classes.set(id, { id, type, label: label || rawName, ...(parent ? { parent } : {}), members: [] });
    } else if (type !== 'uml.Class' && classes.get(id).type === 'uml.Class') {
      classes.get(id).type = type;
      if (label) classes.get(id).label = label;
    }
    return classes.get(id);
  };

  for (const { t } of items) {
    if (t === '}') {
      if (curCls) curCls = null;
      else if (pkgStack.length) pkgStack.pop();
      continue;
    }

    if (curCls) {
      if (!t || t === '--' || t === '..' || t === '==') continue;
      if (curCls.type === 'uml.Enumeration' && !t.includes('(') && !t.includes(':')) {
        curCls.members.push({ id: uniq(`${curCls.id}.${t}`), type: 'uml.EnumerationLiteral', label: t });
        continue;
      }
      let s = t, vis;
      const vm = /^([+\-#~])\s*(.*)$/.exec(s);
      if (vm) { vis = { '+': 'public', '-': 'private', '#': 'protected', '~': 'package' }[vm[1]]; s = vm[2].trim(); }
      const om = /^([\w$]+)\s*\(([^)]*)\)\s*(?::\s*(.+))?$/.exec(s);
      if (om) {
        const params = om[2].trim() ? om[2].split(',').map(p => {
          const pm = /^([^:]+):\s*(.+)$/.exec(p.trim());
          return pm ? { name: pm[1].trim(), valueType: pm[2].trim() } : { name: p.trim() };
        }) : [];
        const props = { ...(vis ? { visibility: vis } : {}), ...(params.length ? { parameters: params } : {}), ...(om[3] ? { returnType: om[3].trim() } : {}) };
        curCls.members.push({ id: uniq(`${curCls.id}.${om[1]}`), type: 'uml.Operation', label: om[1], ...(Object.keys(props).length ? { props } : {}) });
      } else {
        const am = /^([^:]+):\s*(.+)$/.exec(s);
        const label = am ? am[1].trim() : s;
        const valueType = am ? am[2].trim() : undefined;
        const props = { ...(vis ? { visibility: vis } : {}), ...(valueType ? { valueType } : {}) };
        curCls.members.push({ id: uniq(`${curCls.id}.${label}`), type: 'uml.Property', label, ...(Object.keys(props).length ? { props } : {}) });
      }
      continue;
    }

    const pm = /^(?:package|namespace)\s+(?:"([^"]+)"\s+as\s+([^\s{]+)|([^\s{]+))(?:\s*\{)?$/i.exec(t);
    if (pm) {
      const id = purCleanId(pm[2] || pm[3]), label = pm[1] || pm[3] || id;
      const parent = pkgStack.length ? pkgStack[pkgStack.length - 1] : undefined;
      if (!packages.has(id)) packages.set(id, { id, type: 'uml.Package', label, ...(parent ? { parent } : {}) });
      if (t.endsWith('{')) pkgStack.push(id);
      continue;
    }

    const cm = /^(abstract\s+)?(class|interface|enum|entity)\s+(?:"([^"]+)"\s+as\s+([^\s<{]+)|([^\s<{]+))(?:\s*<<([^>]+)>>)?(?:\s*\{)?$/i.exec(t);
    if (cm) {
      const isAbs = !!cm[1], kw = cm[2].toLowerCase(), label = cm[3] || cm[5], rawId = cm[4] || cm[5], st = cm[6];
      const type = kw === 'interface' ? 'uml.Interface' : kw === 'enum' ? 'uml.Enumeration' : 'uml.Class';
      const node = ensureCls(rawId, type, label);
      const props = { ...(node.props || {}) };
      if (isAbs) props.isAbstract = true;
      if (st) props.stereotypes = [st.trim()];
      if (Object.keys(props).length) node.props = props;
      if (t.endsWith('{')) curCls = node;
      continue;
    }

    const rm = /^([^\s"]+)(?:\s+"([^"]*)")?\s+(<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o|-->|<--|\.\.>|\.\.>|<\.\.|--|\.\.)\s+(?:"([^"]*)"\s+)?([^\s:]+)(?:\s*:\s*(.+))?$/.exec(t);
    if (rm) {
      const [, a, c1, arrow, c2, b, lbl] = rm;
      const na = ensureCls(a), nb = ensureCls(b);
      let from = na.id, to = nb.id, type = 'uml.Association';
      const ends = {};
      if (arrow === '--|>') { type = 'uml.Generalization'; }
      else if (arrow === '<|--') { type = 'uml.Generalization'; [from, to] = [to, from]; }
      else if (arrow === '..|>') { type = 'uml.InterfaceRealization'; if (nb.type === 'uml.Class') nb.type = 'uml.Interface'; }
      else if (arrow === '<|..') { type = 'uml.InterfaceRealization'; [from, to] = [to, from]; if (na.type === 'uml.Class') na.type = 'uml.Interface'; }
      else if (arrow === '..>' || arrow === '..>') { type = 'uml.Dependency'; }
      else if (arrow === '<..') { type = 'uml.Dependency'; [from, to] = [to, from]; }
      else {
        if (c1) ends.from = { multiplicity: c1 };
        if (c2) ends.to = { multiplicity: c2 };
        if (arrow.startsWith('*')) ends.from = { ...(ends.from || {}), aggregation: 'composite' };
        else if (arrow.endsWith('*')) ends.to = { ...(ends.to || {}), aggregation: 'composite' };
        else if (arrow.startsWith('o')) ends.from = { ...(ends.from || {}), aggregation: 'shared' };
        else if (arrow.endsWith('o')) ends.to = { ...(ends.to || {}), aggregation: 'shared' };
        else if (arrow === '-->') ends.to = { ...(ends.to || {}), navigable: true };
        else if (arrow === '<--') ends.from = { ...(ends.from || {}), navigable: true };
      }
      const props = Object.keys(ends).length ? { ends } : undefined;
      edges.push({ id: uniq(`${from}-${to}`), type, from, to, ...(lbl ? { label: lbl.trim() } : {}), ...(props ? { props } : {}) });
    }
  }

  const nodes = [...packages.values(), ...classes.values()].map(n => {
    if (n.members && !n.members.length) { const { members, ...rest } = n; return rest; }
    return n;
  });
  const vid = purCleanId(viewId || 'class-diagram');
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes, edges, views: [{ id: vid, diagram: 'uml.class', ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id) }] }, report: [] };
}

function purReadSequence(items, title, viewId) {
  const uniq = purMakeIdGen();
  const lifelines = new Map(), edges = [], fragments = [], stack = [];
  const ensureLife = (name, label, stereo) => {
    const id = purCleanId(name);
    if (!lifelines.has(id)) {
      lifelines.set(id, { id, type: 'uml.Lifeline', label: label || name, ...(stereo ? { props: { stereotypes: [stereo] } } : {}) });
    }
    return lifelines.get(id);
  };
  const curParent = () => (stack.length ? stack[stack.length - 1].curOpId : undefined);
  let creating = null;

  for (const { t } of items) {
    if (/^(?:autonumber|activate|deactivate|note)\b/i.test(t)) continue;
    const pm = /^(participant|actor|boundary|control|entity|database|collections|queue)\s+(?:"([^"]+)"\s+as\s+(\S+)|(\S+)(?:\s+as\s+"?([^"]+)"?)?)/i.exec(t);
    if (pm) {
      const kw = pm[1].toLowerCase();
      const id = pm[3] || pm[4], label = pm[2] || pm[5] || id;
      ensureLife(id, label, kw !== 'participant' ? kw : undefined);
      continue;
    }
    if (/^create\s+/i.test(t)) { creating = t.replace(/^create\s+(?:participant|actor)?\s*/i, '').trim(); continue; }
    const fm = /^(alt|opt|loop|par|break)\b(.*)$/i.exec(t);
    if (fm) {
      const op = fm[1].toLowerCase(), fid = uniq(op), oid = uniq(`${fid}.1`), guard = fm[2].trim();
      const frag = { id: fid, type: 'uml.CombinedFragment', ...(curParent() ? { parent: curParent() } : {}), props: { operator: op }, members: [{ id: oid, type: 'uml.InteractionOperand', ...(guard ? { label: guard } : {}) }] };
      fragments.push(frag);
      stack.push({ frag, curOpId: oid });
      continue;
    }
    if (/^(else|and)\b/i.test(t) && stack.length) {
      const top = stack[stack.length - 1], guard = t.replace(/^(?:else|and)\s*/i, '').trim();
      const oid = uniq(`${top.frag.id}.${top.frag.members.length + 1}`);
      top.frag.members.push({ id: oid, type: 'uml.InteractionOperand', ...(guard ? { label: guard } : {}) });
      top.curOpId = oid;
      continue;
    }
    if (t === 'end' && stack.length) { stack.pop(); continue; }

    const mm = /^([^\s<-]+)\s*(<<?--|<<?-|->>|-->>|->|-->|<-|<--)\s*([^\s:]+)(?:\s*:\s*(.*))?$/.exec(t);
    if (mm) {
      let [, a, arrow, b, lbl] = mm;
      if (arrow.startsWith('<')) [a, b] = [b, a];
      const la = ensureLife(a), lb = ensureLife(b);
      let sort = arrow.includes('--') ? 'reply' : arrow.includes('->>') ? 'call' : 'call';
      if (creating && (creating === b || creating === lb.id)) { sort = 'create'; creating = null; }
      const parent = curParent();
      edges.push({ id: uniq(`${la.id}-${lb.id}`), type: 'uml.Message', from: la.id, to: lb.id, ...(lbl ? { label: lbl.trim() } : {}), ...(parent ? { parent } : {}), props: { sort } });
    }
  }

  const nodes = [...lifelines.values()], vid = purCleanId(viewId || 'sequence-diagram');
  const view = { id: vid, diagram: 'uml.sequence', ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id), edges, ...(fragments.length ? { fragments } : {}) };
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes, edges: [], views: [view] }, report: [] };
}

function purReadComponent(items, title, viewId) {
  const uniq = purMakeIdGen();
  const nodes = new Map(), edges = [], stack = [];
  const ensure = (raw, type = 'uml.Component', label) => {
    const id = purCleanId(raw);
    if (!nodes.has(id)) {
      const parent = stack.length ? stack[stack.length - 1] : undefined;
      nodes.set(id, { id, type, label: label || raw, ...(parent ? { parent } : {}) });
    }
    return nodes.get(id);
  };

  for (const { t } of items) {
    if (t === '}') { if (stack.length) stack.pop(); continue; }
    const gm = /^(package|node|cloud|folder|frame)\s+(?:"([^"]+)"\s+as\s+([^\s{]+)|([^\s{]+))(?:\s*\{)?$/i.exec(t);
    if (gm) {
      const kw = gm[1].toLowerCase(), id = purCleanId(gm[3] || gm[4]), label = gm[2] || gm[4] || id;
      const type = kw === 'package' || kw === 'folder' || kw === 'frame' ? 'uml.Package' : 'uml.Node';
      ensure(id, type, label);
      if (t.endsWith('{')) stack.push(id);
      continue;
    }
    const cm = /^(component|interface|database)\s+(?:"([^"]+)"|\[([^\]]+)\]|(\S+))(?:\s+as\s+(\S+))?/i.exec(t);
    if (cm && !t.includes('->') && !t.includes('..')) {
      const kw = cm[1].toLowerCase(), label = cm[2] || cm[3] || cm[4], id = cm[5] || label;
      const type = kw === 'interface' ? 'uml.Interface' : 'uml.Component';
      ensure(id, type, label);
      continue;
    }
    const bm = /^\[([^\]]+)\](?:\s+as\s+(\S+))?$/.exec(t);
    if (bm) { ensure(bm[2] || bm[1], 'uml.Component', bm[1]); continue; }
    const im = /^\(\)\s+"?([^"]+)"?(?:\s+as\s+(\S+))?$/.exec(t);
    if (im) { ensure(im[2] || im[1], 'uml.Interface', im[1]); continue; }

    const rm = /^(?:\[([^\]]+)\]|([^\s-]+))\s*(-->|\.\.>|->|--|\.\.)\s*(?:\[([^\]]+)\]|([^\s:]+))(?:\s*:\s*(.+))?$/.exec(t);
    if (rm) {
      const a = rm[1] || rm[2], arrow = rm[3], b = rm[4] || rm[5], lbl = rm[6];
      const na = ensure(a), nb = ensure(b);
      const type = arrow.includes('..') ? 'uml.Dependency' : 'uml.Dependency';
      edges.push({ id: uniq(`${na.id}-${nb.id}`), type, from: na.id, to: nb.id, ...(lbl ? { label: lbl.trim() } : {}) });
    }
  }

  const list = [...nodes.values()], vid = purCleanId(viewId || 'component-diagram');
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes: list, edges, views: [{ id: vid, diagram: 'uml.component', ...(title ? { title } : {}), nodeIds: list.map(n => n.id) }] }, report: [] };
}

function purReadActivity(items, title, viewId) {
  const uniq = purMakeIdGen();
  const nodes = [], edges = [], partStack = [];
  let prevId = null;
  const ifStack = [];

  const addNode = (type, label, idHint) => {
    const id = uniq(idHint || type.split('.').pop().toLowerCase());
    const parent = partStack.length ? partStack[partStack.length - 1] : undefined;
    const n = { id, type, ...(label ? { label } : {}), ...(parent ? { parent } : {}) };
    nodes.push(n);
    return n;
  };
  const link = (from, to, label) => {
    if (from && to) edges.push({ id: uniq(`${from}-${to}`), type: 'uml.ControlFlow', from, to, ...(label ? { label } : {}) });
  };

  for (const { t } of items) {
    if (t === '}') { if (partStack.length) partStack.pop(); continue; }
    const pm = /^partition\s+"?([^"{]+)"?\s*\{?$/i.exec(t);
    if (pm) {
      const p = addNode('uml.ActivityPartition', pm[1].trim(), pm[1].trim());
      if (t.endsWith('{')) partStack.push(p.id);
      continue;
    }
    if (t === 'start') { prevId = addNode('uml.InitialNode', undefined, 'start').id; continue; }
    if (t === 'stop' || t === 'end') {
      const f = addNode(t === 'stop' ? 'uml.ActivityFinalNode' : 'uml.FlowFinalNode', undefined, t);
      link(prevId, f.id);
      prevId = null;
      continue;
    }
    const am = /^:([^;]+);$/.exec(t);
    if (am) {
      const act = addNode('uml.Action', am[1].trim(), am[1].trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'));
      const topIf = ifStack[ifStack.length - 1];
      const guard = topIf && topIf.pendingGuard ? topIf.pendingGuard : undefined;
      if (topIf) topIf.pendingGuard = null;
      link(prevId, act.id, guard);
      prevId = act.id;
      continue;
    }
    const im = /^if\s*\(([^)]*)\)\s*then(?:\s*\(([^)]*)\))?/i.exec(t);
    if (im) {
      const dec = addNode('uml.DecisionNode', im[1].trim(), 'decision');
      link(prevId, dec.id);
      ifStack.push({ decId: dec.id, branchEnds: [], pendingGuard: im[2] ? im[2].trim() : null });
      prevId = dec.id;
      continue;
    }
    const em = /^else(?:\s*\(([^)]*)\))?/i.exec(t);
    if (em && ifStack.length) {
      const top = ifStack[ifStack.length - 1];
      if (prevId) top.branchEnds.push(prevId);
      top.pendingGuard = em[1] ? em[1].trim() : 'else';
      prevId = top.decId;
      continue;
    }
    if (t === 'endif' && ifStack.length) {
      const top = ifStack.pop();
      if (prevId) top.branchEnds.push(prevId);
      const merge = addNode('uml.MergeNode', undefined, 'merge');
      for (const b of top.branchEnds) link(b, merge.id);
      prevId = merge.id;
      continue;
    }
  }

  const vid = purCleanId(viewId || 'activity-diagram');
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes, edges, views: [{ id: vid, diagram: 'uml.activity', ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id) }] }, report: [] };
}

function purReadState(items, title, viewId) {
  const uniq = purMakeIdGen();
  const states = new Map(), edges = [], stack = [];
  const scopeKey = () => (stack.length ? stack[stack.length - 1].scopeId : '');
  const ensureState = (raw, label) => {
    const id = purCleanId(raw);
    if (!states.has(id)) {
      const parent = scopeKey() || undefined;
      states.set(id, { id, type: 'uml.State', label: label || raw, ...(parent ? { parent } : {}) });
    } else if (label) {
      states.get(id).label = label;
    }
    return states.get(id);
  };
  const starNodes = new Map();
  const getStar = isStart => {
    const k = `${scopeKey()}\0${isStart ? 'start' : 'end'}`;
    if (!starNodes.has(k)) {
      const parent = scopeKey() || undefined;
      const id = uniq(parent ? `${parent}.${isStart ? 'start' : 'end'}` : (isStart ? 'start' : 'end'));
      const n = isStart ? { id, type: 'uml.Pseudostate', ...(parent ? { parent } : {}), props: { kind: 'initial' } }
        : { id, type: 'uml.FinalState', ...(parent ? { parent } : {}) };
      starNodes.set(k, n);
      states.set(id, n);
    }
    return starNodes.get(k);
  };

  for (const { t } of items) {
    if (t === '}') { if (stack.length) stack.pop(); continue; }
    if (t === '--' && stack.length) {
      const top = stack[stack.length - 1];
      if (!top.regions) {
        const r1 = uniq(`${top.state.id}.r1`);
        top.state.members = [...(top.state.members || []), { id: r1, type: 'uml.Region' }];
        top.regions = [r1];
        for (const s of states.values()) if (s.parent === top.state.id) s.parent = r1;
      }
      const rk = uniq(`${top.state.id}.r${top.regions.length + 1}`);
      top.state.members.push({ id: rk, type: 'uml.Region' });
      top.regions.push(rk);
      top.scopeId = rk;
      continue;
    }
    const sm = /^state\s+(?:"([^"]+)"\s+as\s+(\S+)|(\S+))(?:\s*<<(fork|join|choice)>>)?(\s*\{)?$/i.exec(t);
    if (sm) {
      const id = sm[2] || sm[3], label = sm[1] || id, pseudo = sm[4];
      const st = ensureState(id, label);
      if (pseudo) { st.type = 'uml.Pseudostate'; st.props = { kind: pseudo.toLowerCase() }; delete st.label; }
      if (sm[5]) stack.push({ state: st, scopeId: st.id, regions: null });
      continue;
    }
    const tm = /^(\[\*\]|\S+)\s*-+>\s*(\[\*\]|[^\s:]+)(?:\s*:\s*(.+))?$/.exec(t);
    if (tm) {
      const [, a, b, lbl] = tm;
      const na = a === '[*]' ? getStar(true) : ensureState(a);
      const nb = b === '[*]' ? getStar(false) : ensureState(b);
      edges.push({ id: uniq(`${na.id}-${nb.id}`), type: 'uml.Transition', from: na.id, to: nb.id, ...(lbl ? { label: lbl.trim() } : {}) });
      continue;
    }
    const am = /^([^\s:]+)\s*:\s*(entry|do|exit)\s*\/\s*(.+)$/i.exec(t);
    if (am) {
      const st = ensureState(am[1]);
      st.props = { ...(st.props || {}), [am[2].toLowerCase()]: am[3].trim() };
    }
  }

  const nodes = [...states.values()], vid = purCleanId(viewId || 'state-diagram');
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes, edges, views: [{ id: vid, diagram: 'uml.state-machine', ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id) }] }, report: [] };
}

function readPlantUml(text) {
  const report = [];
  const empty = () => ({ model: { schemaVersion: 2, root: 'plantuml-1', nodes: [], edges: [], views: [{ id: 'plantuml-1', nodeIds: [] }] }, report });
  if (typeof text !== 'string' || !text.trim()) {
    report.push({ line: 1, status: 'skipped', message: 'not PlantUML text: nothing read' });
    return empty();
  }
  if (text.length > PUR_LIMIT) {
    report.push({ line: 1, status: 'skipped', message: `over ${PUR_LIMIT} characters: nothing read` });
    return empty();
  }
  try {
    const lines = text.split(/\r\n?|\n/);
    let viewId, title;
    const body = [];
    for (const item of purStripComments(lines)) {
      const { t } = item;
      const sm = /^@startuml(?:\s+(\S+))?/i.exec(t);
      if (sm) { if (sm[1]) viewId = sm[1]; continue; }
      if (/^@enduml\b/i.test(t)) break;
      const tm = /^title\s*:?\s*(.+)$/i.exec(t);
      if (tm) { title = tm[1].trim().replace(/^"|"$/g, ''); continue; }
      body.push(item);
    }
    const kind = purDetectKind(body);
    if (kind === 'c4') return purReadC4(body, title, viewId, report);
    if (kind === 'sequence') return purReadSequence(body, title, viewId);
    if (kind === 'state') return purReadState(body, title, viewId);
    if (kind === 'activity') return purReadActivity(body, title, viewId);
    if (kind === 'component') return purReadComponent(body, title, viewId);
    return purReadClass(body, title, viewId);
  } catch (e) {
    report.push({ line: 1, status: 'skipped', message: `PlantUML parse error (${e && e.message || e})` });
    return empty();
  }
}
return { readPlantUml };
})();
const { readArchimateXml } = (() => {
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
return { readArchimateXml };
})();
const { readXmi } = (() => {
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
return { readXmi };
})();
const { writeDrawio } = (() => {
const DWW_STR = s => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : '');
// characters XML 1.0 cannot hold (as XML_BADS in src/core/text.js) become U+FFFD
const DWW_BADS = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu;
// (a tab written &#9;: written as is, attribute-value normalization would read it as a space)
const DWW_ESC = s => DWW_STR(s).replace(DWW_BADS, '\uFFFD').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\t/g, '&#9;');
// a number for a geometry attribute: anything else (a string that would end the attribute) becomes the default
const DWW_NUM = (v, d = 0) => (v != null && typeof v !== 'object' && typeof v !== 'boolean' && v !== '' && Number.isFinite(+v) ? +v : d);
// a cell's value: an html=1 style reads it as HTML (a line break a <br>, its markup escaped first), any other as plain text
// (a line break kept, written &#10; so the attribute holds it)
const DWW_HTML = style => /(?:^|;)\s*html\s*=\s*1\s*(?:;|$)/.test(DWW_STR(style));
const DWW_VAL = (s, style) => (DWW_HTML(style)
  ? DWW_ESC(DWW_ESC(s).replace(/\r\n?|[\n\u2028\u2029]/g, '<br>'))
  : DWW_ESC(s).replace(/\r\n?|[\n\u2028\u2029]/g, '&#10;'));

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
  const box = (x, y, w, h) => ({ x: DWW_NUM(x), y: DWW_NUM(y), w: DWW_NUM(w, 180), h: DWW_NUM(h, 72) });
  const vPin = view && view.ext && view.ext.drawio && view.ext.drawio.pins && view.ext.drawio.pins[id];
  if (vPin && typeof vPin.x === 'number' && typeof vPin.y === 'number') {
    return box(vPin.x, vPin.y, vPin.w || (n && n.w) || 180, vPin.h || (n && n.h) || 72);
  }
  const nPin = n && n.ext && n.ext.drawio;
  if (nPin && typeof nPin.x === 'number' && typeof nPin.y === 'number') {
    return box(nPin.x, nPin.y, nPin.w || n.w || 180, nPin.h || n.h || 72);
  }
  const lay = view && view.layout && view.layout[id];
  if (lay && typeof lay === 'object' && !Array.isArray(lay) && typeof lay.x === 'number') {
    return box(lay.x, lay.y || 0, lay.w || (n && n.w) || 180, lay.h || (n && n.h) || 72);
  }
  if (Array.isArray(lay) && typeof lay[0] === 'number' && typeof lay[1] === 'number') {
    return box(lay[0] * 240 + 40, lay[1] * 140 + 40, (n && n.w) || 180, (n && n.h) || 72);
  }
  const col = idx % 4, row = Math.floor(idx / 4);
  return box(col * 240 + 40, row * 140 + 40, (n && n.w) || 180, (n && n.h) || 72);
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

  // each <diagram> id once in the file: a view's own id first, then a view with none takes "diagram-" and its place, and
  // either the next free "-2", "-3"... where one before holds it (audit R6). An id is checked, and written, as the file's
  // reader reads it: a character XML cannot hold is U+FFFD and a line break or tab a space, as attribute-value
  // normalization makes them, so two ids that read as one never pass as two (audit R7)
  const dUsed = new Set(), dIds = new Array(targetViews.length);
  const dClaim = id => { const raw = id.replace(DWW_BADS, '\uFFFD').replace(/\r\n?|[\n\t]/g, ' '); let s = raw; for (let k = 2; dUsed.has(s); k++) s = `${raw}-${k}`; dUsed.add(s); return s; };
  targetViews.forEach((v, vi) => { if (DWW_STR(v.id)) dIds[vi] = dClaim(DWW_STR(v.id)); });
  targetViews.forEach((v, vi) => { if (dIds[vi] == null) dIds[vi] = dClaim(`diagram-${vi + 1}`); });
  const diagXml = targetViews.map((v, vi) => {
    const localNodes = new Map(nodeById);
    for (const n of arr(v.nodes)) if (n && n.id != null) localNodes.set(n.id, n);
    // each id once (a view that lists one twice draws it once), and only those the model or view holds (audit R4)
    const shownIds = [...new Set(arr(v.nodeIds).length ? arr(v.nodeIds) : [...localNodes.keys()])].filter(id => localNodes.has(id));
    const shownSet = new Set(shownIds);
    const boxes = [], boxSet = new Set();
    for (const c of arr(v.containers)) if (c && typeof c === 'object' && c.id != null && !boxSet.has(c.id)) { boxSet.add(c.id); boxes.push(c); }
    const holderOf = new Map();
    for (const b of boxes) for (const nid of arr(b.nodeIds)) holderOf.set(nid, b.id);

    const cells = ['        <mxCell id="0" />', '        <mxCell id="1" parent="0" />'];
    const listed = Array.isArray(v.edges) ? v.edges.map(e => (typeof e === 'string' ? edgeById.get(e) : e)) : arr(m.edges);
    const rawEdges = [...new Set(listed.filter(e => e && typeof e === 'object'))] // each edge once (audit R4)
      .filter(e => (shownSet.has(e.from) || boxSet.has(e.from)) && (shownSet.has(e.to) || boxSet.has(e.to))); // both ends drawn

    /* each cell's id unique in its diagram: "0" and "1" are the root and layer cells, and a box, node or edge whose id one
       written before holds (or that names "0" or "1") takes its id and the next free "-2", "-3"...; an edge with no id is
       "edge-" and its place (after the edges that have ids). A made id is never one the model names (a node's, the
       view's or an edge's or its ends', audit R4). Every parent, source and target names the cell id */
    const used = new Set(['0', '1']), named = new Set();
    for (const b of boxes) named.add(DWW_STR(b.id));
    for (const id of localNodes.keys()) named.add(DWW_STR(id));
    for (const e of listed) if (e && typeof e === 'object') { named.add(DWW_STR(e.id)); named.add(DWW_STR(e.from)); named.add(DWW_STR(e.to)); }
    for (const e of arr(m.edges)) if (e && typeof e === 'object') named.add(DWW_STR(e.id));
    // derived: a made id ("edge-" and its place), which also never takes one the model names, drawn or not (audit R5)
    const claim = (raw, derived = false) => {
      const s = DWW_STR(raw) || 'cell';
      if (!used.has(s) && !(derived && named.has(s))) { used.add(s); return s; }
      let k = 2;
      while (used.has(`${s}-${k}`) || named.has(`${s}-${k}`)) k++;
      used.add(`${s}-${k}`);
      return `${s}-${k}`;
    };
    // cells keyed by the box's id and by the node itself, never by its id's text: ids {} and [] are two cells (audit R4)
    const boxCid = new Map(), nodeCid = new Map();
    for (const b of boxes) boxCid.set(b.id, claim(b.id));
    for (const id of shownIds) nodeCid.set(localNodes.get(id), claim(id));
    const nodeRef = id => (shownSet.has(id) ? nodeCid.get(localNodes.get(id)) : undefined);
    const edgeCid = new Map();
    rawEdges.forEach(e => { if (DWW_STR(e.id)) edgeCid.set(e, claim(e.id)); });
    rawEdges.forEach((e, ei) => { if (!edgeCid.has(e)) edgeCid.set(e, claim(`edge-${ei + 1}`, true)); });
    // a node's or box's cell for an edge's end (both ends are drawn: rawEdges keeps no other)
    const endRef = id => nodeRef(id) ?? boxCid.get(id);

    /* parents, with no cell its own parent or ancestor: a box under a box, a node under its holding box, else under the
       box or shown node its parent names. A parent that is itself, or that closes a loop of parents, is dropped and the
       cell sits on the layer, as the XMI writer cuts one (audit R4) */
    const cutLoops = (keys, up) => { // up(k) -> the parent key or null; returns k -> parent key or null, loops cut
      const out = new Map(), state = new Map();
      for (const k of keys) out.set(k, up(k));
      for (const k of keys) {
        const path = [];
        let x = k;
        while (x != null && !state.has(x)) { state.set(x, 1); path.push(x); x = out.get(x) ?? null; }
        if (x != null && state.get(x) === 1) out.set(path[path.length - 1], null); // the loop closes here: cut its last link
        for (const y of path) state.set(y, 2);
      }
      return out;
    };
    const boxById = new Map(boxes.map(b => [b.id, b]));
    const boxUp = cutLoops(boxes.map(b => b.id), id => { const p = boxById.get(id).parent; return p != null && p !== id && boxSet.has(p) ? p : null; });
    const shownAt = new Map(shownIds.map((id, k) => [id, k])), nodeKey = id => `n:${shownAt.get(id)}`; // a node's key apart from any box's id
    const nodeParent = new Map(); // node id -> { box } | { node } | null, loops among nodes cut
    const rawUp = new Map();
    for (const id of shownIds) {
      const n = localNodes.get(id), h = holderOf.get(id);
      rawUp.set(nodeKey(id), h !== undefined ? { box: h } : n.parent != null && n.parent !== id && boxSet.has(n.parent) ? { box: n.parent }
        : n.parent != null && n.parent !== id && shownSet.has(n.parent) ? { node: n.parent } : null);
    }
    const nodeUp = cutLoops(shownIds.map(nodeKey), k => { const r = rawUp.get(k); return r && r.node !== undefined ? nodeKey(r.node) : null; });
    for (const id of shownIds) {
      const r = rawUp.get(nodeKey(id));
      nodeParent.set(id, r && r.node !== undefined && nodeUp.get(nodeKey(id)) == null ? null : r);
    }

    // every box's and node's absolute geometry first, so a child's coordinates relative to its parent do not depend on
    // which of the two the view lists first
    const nodePos = new Map();
    shownIds.forEach((id, idx) => {
      const n = localNodes.get(id);
      if (n) nodePos.set(id, dwwGeom(id, n, v, idx));
    });
    const boxPos = new Map();
    boxes.forEach((b, bi) => {
      const explicit = v.ext && v.ext.drawio && v.ext.drawio.pins && v.ext.drawio.pins[b.id];
      let g;
      if (explicit && typeof explicit.x === 'number') {
        g = { x: DWW_NUM(explicit.x), y: DWW_NUM(explicit.y), w: DWW_NUM(explicit.w || 260, 260), h: DWW_NUM(explicit.h || 180, 180) };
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
      boxPos.set(b.id, g);
    });
    const absPos = new Map([...boxPos, ...nodePos]);

    boxes.forEach(b => {
      const g = boxPos.get(b.id);
      const parentId = boxUp.get(b.id);
      const pg = parentId != null ? boxPos.get(parentId) : { x: 0, y: 0 };
      const rx = g.x - pg.x, ry = g.y - pg.y, style = 'swimlane;whiteSpace=wrap;html=1;';
      const cid = boxCid.get(b.id), pcid = parentId != null ? boxCid.get(parentId) : '1';
      cells.push(`        <mxCell id="${DWW_ESC(cid)}" value="${DWW_VAL(b.label || b.id, style)}" style="${style}" vertex="1" parent="${DWW_ESC(pcid)}">`
        + `<mxGeometry x="${rx}" y="${ry}" width="${g.w}" height="${g.h}" as="geometry" /></mxCell>`);
    });

    shownIds.forEach(id => {
      const n = localNodes.get(id);
      const g = nodePos.get(id), up = nodeParent.get(id);
      const pg = (up && (up.box !== undefined ? boxPos.get(up.box) : nodePos.get(up.node))) || { x: 0, y: 0 };
      const rx = g.x - pg.x, ry = g.y - pg.y, style = dwwBoxStyle(n);
      const pcid = !up ? '1' : up.box !== undefined ? boxCid.get(up.box) : nodeRef(up.node);
      cells.push(`        <mxCell id="${DWW_ESC(nodeCid.get(n))}" value="${DWW_VAL(n.label ?? id, style)}" style="${DWW_ESC(style)}" vertex="1" parent="${DWW_ESC(pcid)}">`
        + `<mxGeometry x="${rx}" y="${ry}" width="${g.w}" height="${g.h}" as="geometry" /></mxCell>`);
    });

    rawEdges.forEach(e => {
      const eid = edgeCid.get(e);
      const pts = e.ext && e.ext.drawio && Array.isArray(e.ext.drawio.points) ? e.ext.drawio.points : [];
      const style = (e.ext && e.ext.drawio && e.ext.drawio.style) || `edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;${e.kind === 'state' || e.style === 'removed' || e.style === 'security' ? 'dashed=1;' : ''}`;
      const okPts = pts.filter(p => p && typeof p === 'object');
      const ptsXml = okPts.length ? `<Array as="points">${okPts.map(p => `<mxPoint x="${DWW_NUM(p.x)}" y="${DWW_NUM(p.y)}" />`).join('')}</Array>` : '';
      cells.push(`        <mxCell id="${DWW_ESC(eid)}" value="${DWW_VAL(e.label || '', style)}" style="${DWW_ESC(style)}" edge="1" parent="1" source="${DWW_ESC(endRef(e.from))}" target="${DWW_ESC(endRef(e.to))}">`
        + `<mxGeometry relative="1" as="geometry">${ptsXml}</mxGeometry></mxCell>`);
    });

    const dName = DWW_ESC(v.title || v.id || `Diagram ${vi + 1}`);
    const dId = DWW_ESC(dIds[vi]);
    return `  <diagram id="${dId}" name="${dName}">\n    <mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827">\n      <root>\n${cells.join('\n')}\n      </root>\n    </mxGraphModel>\n  </diagram>`;
  }).join('\n');

  return `<mxfile host="umlimator" version="24.0">\n${diagXml}\n</mxfile>\n`;
}
return { writeDrawio };
})();
const { writeExcalidraw } = (() => {
// a finite number for a coordinate or size: anything else (a string, Infinity, NaN, an object) becomes the default, as
// DWW_NUM in the Draw.io writer
const EXW_NUM = (v, d = 0) => (v != null && typeof v !== 'object' && typeof v !== 'boolean' && v !== '' && Number.isFinite(+v) ? +v : d);
const exwBox = (x, y, w, h, dw = 180, dh = 72) => ({ x: EXW_NUM(x), y: EXW_NUM(y), w: EXW_NUM(w, dw), h: EXW_NUM(h, dh) });

function exwGeom(id, n, view, idx) {
  const vPin = view && view.ext && view.ext.excalidraw && view.ext.excalidraw.pins && view.ext.excalidraw.pins[id];
  if (vPin && typeof vPin.x === 'number' && typeof vPin.y === 'number') {
    return exwBox(vPin.x, vPin.y, vPin.w || (n && n.w) || 180, vPin.h || (n && n.h) || 72);
  }
  const nPin = n && n.ext && n.ext.excalidraw;
  if (nPin && typeof nPin.x === 'number' && typeof nPin.y === 'number') {
    return exwBox(nPin.x, nPin.y, nPin.w || n.w || 180, nPin.h || n.h || 72);
  }
  const lay = view && view.layout && view.layout[id];
  if (lay && typeof lay === 'object' && !Array.isArray(lay) && typeof lay.x === 'number') {
    return exwBox(lay.x, lay.y || 0, lay.w || (n && n.w) || 180, lay.h || (n && n.h) || 72);
  }
  if (Array.isArray(lay) && typeof lay[0] === 'number' && typeof lay[1] === 'number') {
    return exwBox(lay[0] * 240 + 40, lay[1] * 140 + 40, (n && n.w) || 180, (n && n.h) || 72);
  }
  const col = idx % 4, row = Math.floor(idx / 4);
  return exwBox(col * 240 + 40, row * 140 + 40, (n && n.w) || 180, (n && n.h) || 72);
}

const EXW_STR = (s, fb = '') => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : fb);

function exwShapeType(n) {
  const ex = n && n.ext && n.ext.excalidraw && n.ext.excalidraw.type;
  if (ex === 'diamond' || ex === 'ellipse' || ex === 'rectangle') return ex;
  const sh = EXW_STR(n && (n.shape || (n.props && n.props.shape))).toLowerCase();
  const type = EXW_STR(n && n.type).toLowerCase();
  if (sh === 'hexagon' || type.includes('decision') || type.includes('gateway')) return 'diamond';
  if (type.includes('terminator') || type.includes('state') || type.includes('usecase')) return 'ellipse';
  return 'rectangle';
}

function exwBaseEl(id, type, x, y, width, height, seed) {
  return {
    id,
    type,
    x,
    y,
    width,
    height,
    angle: 0,
    strokeColor: 'black',
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: type === 'rectangle' ? { type: 3 } : null,
    seed,
    version: 1,
    versionNonce: seed + 1,
    isDeleted: false,
    boundElements: [],
    updated: 1,
    link: null,
    locked: false,
  };
}

function writeExcalidraw(model, viewId) {
  const m = model && typeof model === 'object' ? model : {};
  const arr = x => (Array.isArray(x) ? x : []);
  const views = arr(m.views).filter(v => v && typeof v === 'object');
  const view = viewId != null ? views.find(v => v.id === viewId) : views[0];

  const nodeById = new Map();
  for (const n of arr(m.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  // each id once (a view that lists one twice draws it once), and only those the model or view holds (audit R4)
  const shownIds = [...new Set(view && Array.isArray(view.nodeIds) ? view.nodeIds : [...nodeById.keys()])].filter(id => nodeById.has(id));
  const shownSet = new Set(shownIds);
  const boxes = [], boxSet = new Set();
  if (view) for (const c of arr(view.containers)) if (c && typeof c === 'object' && c.id != null && !boxSet.has(c.id)) { boxSet.add(c.id); boxes.push(c); }
  const frameOf = new Map();
  for (const b of boxes) for (const nid of arr(b.nodeIds)) frameOf.set(nid, b.id);
  const edgeById = new Map();
  for (const e of arr(m.edges)) if (e && e.id != null) edgeById.set(e.id, e);
  const listed = view && Array.isArray(view.edges) ? view.edges.map(e => (typeof e === 'string' ? edgeById.get(e) : e)) : arr(m.edges);
  const rawEdges = [...new Set(listed.filter(e => e && typeof e === 'object'))] // each edge once, both ends drawn (audit R4)
    .filter(e => (shownSet.has(e.from) || boxSet.has(e.from)) && (shownSet.has(e.to) || boxSet.has(e.to)));

  /* every element's id unique in the file (audit R4): a frame, a node or an edge keeps its own id when no element before
     holds it, else takes the next free "-2", "-3"...; then each derived one (a node's "__text", an edge's "edge-" and its
     place when it has no id, a label's "__label") the same way. A made id is never one the model names. Every frameId,
     containerId, boundElements entry and binding names the element's id as written */
  const used = new Set(), named = new Set();
  for (const id of nodeById.keys()) named.add(EXW_STR(id));
  for (const b of boxes) named.add(EXW_STR(b.id));
  for (const e of listed) if (e && typeof e === 'object') { named.add(EXW_STR(e.id)); named.add(EXW_STR(e.from)); named.add(EXW_STR(e.to)); }
  for (const e of arr(m.edges)) if (e && typeof e === 'object') named.add(EXW_STR(e.id));
  named.delete('');
  // derived: a made id (__text, edge-, __label), which also never takes one the model names, drawn or not (audit R5)
  const claim = (raw, fb, derived = false) => {
    const s = EXW_STR(raw) || fb;
    if (!used.has(s) && !(derived && named.has(s))) { used.add(s); return s; }
    let k = 2;
    while (used.has(`${s}-${k}`) || named.has(`${s}-${k}`)) k++;
    used.add(`${s}-${k}`);
    return `${s}-${k}`;
  };
  const boxCid = new Map(), nodeCid = new Map(), edgeCid = new Map();
  for (const b of boxes) boxCid.set(b.id, claim(b.id, 'frame'));
  for (const id of shownIds) nodeCid.set(nodeById.get(id), claim(id, 'node'));
  for (const e of rawEdges) if (EXW_STR(e.id)) edgeCid.set(e, claim(e.id, 'edge'));
  const textCid = new Map();
  for (const id of shownIds) { const n = nodeById.get(id); textCid.set(n, claim(`${nodeCid.get(n)}__text`, 'text', true)); }
  rawEdges.forEach((e, ei) => { if (!edgeCid.has(e)) edgeCid.set(e, claim(`edge-${ei + 1}`, 'edge', true)); });

  const elements = [], elById = new Map(), posMap = new Map();
  let seed = 100;

  shownIds.forEach((id, idx) => posMap.set(id, exwGeom(id, nodeById.get(id), view, idx)));
  const boxPos = new Map();

  boxes.forEach((b, bi) => {
    const explicit = view && view.ext && view.ext.excalidraw && view.ext.excalidraw.pins && view.ext.excalidraw.pins[b.id];
    let g;
    if (explicit && typeof explicit.x === 'number') {
      g = exwBox(explicit.x, explicit.y, explicit.w || 280, explicit.h || 180, 280, 180);
    } else {
      const kids = arr(b.nodeIds).map(id => posMap.get(id)).filter(Boolean);
      if (kids.length) {
        const minX = Math.min(...kids.map(k => k.x)) - 24;
        const minY = Math.min(...kids.map(k => k.y)) - 40;
        const maxX = Math.max(...kids.map(k => k.x + k.w)) + 24;
        const maxY = Math.max(...kids.map(k => k.y + k.h)) + 24;
        g = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
      } else {
        g = { x: 40 + bi * 300, y: 40, w: 260, h: 160 };
      }
    }
    const frameEl = { ...exwBaseEl(boxCid.get(b.id), 'frame', g.x, g.y, g.w, g.h, seed += 7), name: b.label || b.id };
    elements.push(frameEl);
    elById.set(b.id, frameEl);
    boxPos.set(b.id, g);
  });

  shownIds.forEach(id => {
    const n = nodeById.get(id);
    const g = posMap.get(id), st = exwShapeType(n);
    const el = exwBaseEl(nodeCid.get(n), st, g.x, g.y, g.w, g.h, seed += 11);
    if (n.kind === 'external' || (n.props && n.props.external)) el.strokeStyle = 'dashed';
    if (frameOf.has(id)) el.frameId = boxCid.get(frameOf.get(id));
    el.customData = { umlimator: { ...(n.kind ? { kind: n.kind } : {}), ...(n.shape ? { shape: n.shape } : {}), label: n.label ?? id } };
    const labelStr = EXW_STR(n.label, EXW_STR(id));
    const tid = textCid.get(n);
    el.boundElements.push({ id: tid, type: 'text' });
    const txtEl = {
      ...exwBaseEl(tid, 'text', g.x + 8, g.y + Math.max(8, g.h / 2 - 10), Math.max(20, g.w - 16), 22, seed += 5),
      text: labelStr,
      fontSize: 16,
      fontFamily: 1,
      textAlign: 'center',
      verticalAlign: 'middle',
      containerId: el.id,
      originalText: labelStr,
      lineHeight: 1.25,
    };
    if (el.frameId) txtEl.frameId = el.frameId;
    elements.push(el, txtEl);
    elById.set(id, el);
  });
  for (const [id, g] of boxPos) if (!posMap.has(id)) posMap.set(id, g); // a node and a box of one id: the node's place, as its element

  rawEdges.forEach(e => {
    const s = posMap.get(e.from), t = posMap.get(e.to), sEl = elById.get(e.from), tEl = elById.get(e.to);
    if (!s || !t || !sEl || !tEl) return;
    const eid = edgeCid.get(e);
    const sx = s.x + s.w / 2, sy = s.y + s.h / 2, tx = t.x + t.w / 2, ty = t.y + t.h / 2;
    // the arrow's own points and origin, each coordinate a finite number (a point that is no pair is left out)
    const given = e.ext && e.ext.excalidraw && Array.isArray(e.ext.excalidraw.points)
      ? e.ext.excalidraw.points.filter(Array.isArray).map(p => [EXW_NUM(p[0]), EXW_NUM(p[1])]) : [];
    const pts = given.length ? given : [[0, 0], [tx - sx, ty - sy]];
    const ox = e.ext && e.ext.excalidraw && typeof e.ext.excalidraw.x === 'number' ? EXW_NUM(e.ext.excalidraw.x, sx) : sx;
    const oy = e.ext && e.ext.excalidraw && typeof e.ext.excalidraw.y === 'number' ? EXW_NUM(e.ext.excalidraw.y, sy) : sy;
    const ar = {
      ...exwBaseEl(eid, 'arrow', ox, oy, Math.abs(tx - sx), Math.abs(ty - sy), seed += 13),
      points: pts,
      startBinding: { elementId: sEl.id, focus: 0, gap: 4 },
      endBinding: { elementId: tEl.id, focus: 0, gap: 4 },
      startArrowhead: null,
      endArrowhead: 'arrow',
      ...(e.kind === 'state' || e.style === 'removed' || e.style === 'security' ? { strokeStyle: 'dashed' } : {}),
    };
    sEl.boundElements.push({ id: eid, type: 'arrow' });
    if (tEl !== sEl) tEl.boundElements.push({ id: eid, type: 'arrow' });
    elements.push(ar);
    const labelTxt = EXW_STR(e.label);
    if (labelTxt) {
      const tid = claim(`${eid}__label`, 'label', true);
      ar.boundElements.push({ id: tid, type: 'text' });
      elements.push({
        ...exwBaseEl(tid, 'text', ox + (tx - sx) / 2 - 40, oy + (ty - sy) / 2 - 10, 80, 20, seed += 3),
        text: labelTxt,
        fontSize: 14,
        fontFamily: 1,
        textAlign: 'center',
        verticalAlign: 'middle',
        containerId: eid,
        originalText: labelTxt,
        lineHeight: 1.25,
      });
    }
  });

  const doc = {
    type: 'excalidraw',
    version: 2,
    source: 'umlimator',
    elements,
    appState: {
      viewBackgroundColor: 'white',
      ...(view && view.id ? { viewId: view.id } : {}),
      ...(view && view.title ? { title: view.title } : m.title ? { title: m.title } : {}),
    },
    files: {},
  };
  return JSON.stringify(doc, null, 2) + '\n';
}
return { writeExcalidraw };
})();
const { writePlantUml } = (() => {
const PUW_STR = s => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : '');
// a value on one line: every line break (CR, LF, U+2028, U+2029) a space, so no value starts a line of its own (a
// directive such as !include), every other control character but tab dropped (so none hides a line's real first
// character), and the invisible bidirectional controls, zero-width characters and byte order mark (U+202A-202E,
// U+2066-2069, U+200B-200F, U+FEFF) dropped too, so no text reads other than it runs (audit R4); no double quote to end
// the quoted string it sits in (each written "'"), and no "/'" anywhere, which opens a block comment mid-line: its quote
// is written as the character reference &#x27;, which PlantUML draws as "'" (audit R4); and no "%" that starts a call
// the preprocessor runs (%getenv(...)): that one is written as the character reference &#x25;, which PlantUML draws as "%"
const PUW_SAFE = s => PUW_STR(s).replace(/"/g, "'").replace(/\r\n?|[\n\u2028\u2029]/g, ' ')
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/%(?=[\w$])/g, '&#x25;')
  .replace(/\/'/g, '/&#x27;');
// a line of a class body whose text starts (after spaces) with "!" (a directive), "@" (@enduml), "}" (the body's end),
// "'" (a comment) or "/'" (a block comment): that first character is written as its character reference, which
// PlantUML draws as the character itself
const PUW_LEAD = { '!': '&#x21;', '@': '&#x40;', '}': '&#x7D;', "'": '&#x27;', '/': '&#x2F;' };
const puwLead = s => s.replace(/^(\s*)([!@}']|\/(?='))/, (_, ws, c) => ws + PUW_LEAD[c]);

function puwId(id) {
  const s = PUW_STR(id);
  return /^[A-Za-z_][\w.-]*$/.test(s) ? s : `"${PUW_SAFE(s)}"`;
}

function writePlantUml(model, viewId) {
  const m = model && typeof model === 'object' ? model : {};
  const arr = x => (Array.isArray(x) ? x : []);
  const views = arr(m.views).filter(v => v && typeof v === 'object');
  const view = viewId != null ? views.find(v => v.id === viewId) : views[0];
  const diagram = (view && view.diagram) || '';
  const title = (view && view.title) || m.title;

  const nodeById = new Map();
  for (const n of arr(m.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  const shownIds = view && Array.isArray(view.nodeIds) ? view.nodeIds : [...nodeById.keys()];
  const shownSet = new Set(shownIds);
  const nodes = shownIds.map(id => nodeById.get(id)).filter(Boolean);
  const edgeById = new Map();
  for (const e of arr(m.edges)) if (e && e.id != null) edgeById.set(e.id, e);
  const edges = view && Array.isArray(view.edges)
    ? view.edges.map(e => (typeof e === 'string' ? edgeById.get(e) : e)).filter(Boolean)
    : arr(m.edges).filter(e => e && shownSet.has(e.from) && shownSet.has(e.to));

  const out = [`@startuml${view && PUW_SAFE(view.id) ? ' ' + PUW_SAFE(view.id) : ''}`];
  if (PUW_SAFE(title).trim()) out.push(`title ${PUW_SAFE(title)}`);

  if (diagram.startsWith('c4.')) {
    // PlantUML's bundled standard library, so rendering fetches nothing over the network
    out.push('!include <C4/C4_Component>');
    // a deployment node's macros (Deployment_Node) are C4_Deployment's, which C4_Component does not include (audit R4)
    if (nodes.some(n => n.type === 'c4.DeploymentNode')) out.push('!include <C4/C4_Deployment>');
    const c4Nodes = nodes.filter(n => n.type !== 'uml.Comment');
    const c4ShownSet = new Set(c4Nodes.map(n => n.id));
    const childrenOf = new Map();
    for (const n of c4Nodes) {
      if (n.parent && c4ShownSet.has(n.parent) && n.parent !== n.id) {
        if (!childrenOf.has(n.parent)) childrenOf.set(n.parent, []);
        childrenOf.get(n.parent).push(n);
      }
    }
    const emitC4 = (n, pad) => {
      const p = n.props || {}, ext = p.external ? '_Ext' : '';
      const sub = p.shape === 'cylinder' ? 'Db' : p.shape === 'pipe' ? 'Queue' : '';
      const kids = childrenOf.get(n.id) || [];
      if (kids.length) {
        const bMacro = n.type === 'c4.DeploymentNode' ? 'Deployment_Node' : n.type === 'c4.Container' ? 'Container_Boundary' : 'System_Boundary';
        out.push(`${pad}${bMacro}(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}") {`);
        for (const k of kids) emitC4(k, pad + '  ');
        out.push(`${pad}}`);
        return;
      }
      if (n.type === 'c4.Person') {
        out.push(`${pad}Person${ext}(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}", "${PUW_SAFE(p.description || '')}")`);
      } else if (n.type === 'c4.SoftwareSystem') {
        out.push(`${pad}System${sub}${ext}(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}", "${PUW_SAFE(p.description || '')}")`);
      } else if (n.type === 'c4.Container' || n.type === 'c4.ContainerInstance') {
        out.push(`${pad}Container${sub}${ext}(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}", "${PUW_SAFE(p.technology || '')}", "${PUW_SAFE(p.description || '')}")`);
      } else if (n.type === 'c4.DeploymentNode') {
        out.push(`${pad}Deployment_Node(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}", "${PUW_SAFE(p.technology || '')}", "${PUW_SAFE(p.description || '')}")`);
      } else {
        out.push(`${pad}Component${sub}${ext}(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}", "${PUW_SAFE(p.technology || '')}", "${PUW_SAFE(p.description || '')}")`);
      }
    };
    const roots = c4Nodes.filter(n => !n.parent || !c4ShownSet.has(n.parent));
    for (const r of roots) emitC4(r, '');
    for (const n of nodes.filter(x => x.type === 'uml.Comment')) {
      const link = edges.find(e => (e.from === n.id || e.to === n.id) && (e.from === n.id ? c4ShownSet.has(e.to) : c4ShownSet.has(e.from)));
      const target = link ? (link.from === n.id ? link.to : link.from) : '';
      if (target) out.push(`note right of ${puwId(target)} : ${PUW_SAFE(n.label || '')}`);
    }
    for (const e of edges) {
      if (e.type && e.type !== 'c4.Relationship') continue;
      if (!c4ShownSet.has(e.from) || !c4ShownSet.has(e.to)) continue;
      const p = e.props || {};
      out.push(`Rel(${puwId(e.from)}, ${puwId(e.to)}, "${PUW_SAFE(e.label || '')}"${p.technology ? `, "${PUW_SAFE(p.technology)}"` : ''})`);
    }
  } else if (diagram === 'uml.sequence') {
    for (const n of nodes) {
      const st = n.props && Array.isArray(n.props.stereotypes) && n.props.stereotypes[0];
      const kw = ['actor', 'boundary', 'control', 'entity', 'database', 'collections', 'queue'].includes(st) ? st : 'participant';
      out.push(`${kw} "${PUW_SAFE(PUW_STR(n.label) || n.id)}" as ${puwId(n.id)}`);
    }
    for (const e of edges) {
      if (e.type !== 'uml.Message') continue;
      const sort = e.props && e.props.sort;
      const arrow = sort === 'reply' ? '-->>' : sort === 'async' ? '->>' : '->';
      if (sort === 'create') out.push(`create ${puwId(e.to)}`);
      out.push(`${puwId(e.from)} ${arrow} ${puwId(e.to)}${PUW_STR(e.label) ? ' : ' + PUW_SAFE(e.label) : ''}`);
    }
  } else if (diagram === 'uml.state-machine') {
    const kidsOf = new Map();
    for (const n of nodes) {
      const p = n.parent || '';
      if (!kidsOf.has(p)) kidsOf.set(p, []);
      kidsOf.get(p).push(n);
    }
    const isStar = n => !!n && (n.type === 'uml.FinalState' || (n.type === 'uml.Pseudostate' && n.props && n.props.kind === 'initial'));
    const starName = id => (isStar(nodeById.get(id)) ? '[*]' : puwId(id));
    const line = e => `${starName(e.from)} --> ${starName(e.to)}${e.label ? ' : ' + PUW_SAFE(e.label) : ''}`;
    // a transition from a nested initial state or to a nested final one is written inside its composite state's block,
    // where [*] means that state's own start or end (at the top level it would mean the machine's)
    const ownerOf = new Map(); // a region's id -> the state that holds it
    for (const n of nodes) for (const r of arr(n.members)) if (r && r.type === 'uml.Region' && r.id != null) ownerOf.set(r.id, n.id);
    // whether a state sits (at any depth, through regions) inside the composite state holder
    const within = (id, holder) => {
      const seen = new Set();
      for (let n = nodeById.get(id); n && n.parent != null && n.parent !== '' && !seen.has(n);) {
        seen.add(n);
        const owner = ownerOf.get(n.parent) || n.parent;
        if (owner === holder) return true;
        n = nodeById.get(owner);
      }
      return false;
    };
    const inside = new Map(), written = new Set();
    for (const e of edges) {
      const star = isStar(nodeById.get(e.from)) ? nodeById.get(e.from) : isStar(nodeById.get(e.to)) ? nodeById.get(e.to) : null;
      const holder = star && star.parent ? (ownerOf.get(star.parent) || star.parent) : '';
      // only when the other end is inside the same composite state too; else the line is written at the top level
      if (!holder || !within(star.id === e.from ? e.to : e.from, holder)) continue;
      if (!inside.has(holder)) inside.set(holder, []);
      inside.get(holder).push(e);
    }
    const emitState = (n, pad) => {
      if (isStar(n)) return;
      if (n.type === 'uml.Pseudostate') {
        out.push(`${pad}state ${puwId(n.id)} <<${PUW_SAFE(n.props && n.props.kind || 'choice')}>>`);
        return;
      }
      const sub = kidsOf.get(n.id) || [];
      const regs = arr(n.members).filter(m => m && m.type === 'uml.Region');
      if (sub.length || regs.length) {
        out.push(`${pad}state "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)} {`);
        for (const s of sub) emitState(s, pad + '  ');
        for (const r of regs) for (const s of kidsOf.get(r.id) || []) emitState(s, pad + '  ');
        for (const e of inside.get(n.id) || []) if (!written.has(e)) { written.add(e); out.push(`${pad}  ${line(e)}`); }
        out.push(`${pad}}`);
      } else {
        out.push(`${pad}state "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}`);
      }
      const p = n.props || {};
      for (const k of ['entry', 'do', 'exit']) if (p[k]) out.push(`${pad}${puwId(n.id)} : ${k} / ${PUW_SAFE(p[k])}`);
    };
    for (const n of kidsOf.get('') || []) emitState(n, '');
    for (const e of edges) if (!written.has(e)) out.push(line(e));
  } else if (diagram === 'uml.activity') {
    for (const n of nodes) {
      if (n.type === 'uml.InitialNode') out.push('start');
      else if (n.type === 'uml.ActivityFinalNode') out.push('stop');
      else if (n.type === 'uml.FlowFinalNode') out.push('end');
      else if (n.type === 'uml.Action') out.push(`:${PUW_SAFE(n.label || n.id)};`);
    }
  } else if (diagram === 'uml.component') {
    for (const n of nodes) {
      if (n.type === 'uml.Interface') out.push(`interface "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}`);
      else if (n.type === 'uml.Package') out.push(`package "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)} { }`);
      else out.push(`component "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}`);
    }
    for (const e of edges) {
      out.push(`${puwId(e.from)} ..> ${puwId(e.to)}${e.label ? ' : ' + PUW_SAFE(e.label) : ''}`);
    }
  } else {
    // uml.class or generic map
    const visChar = { public: '+', private: '-', protected: '#', package: '~' };
    for (const n of nodes) {
      if (n.type === 'uml.Package') { out.push(`package "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}`); continue; }
      const kw = n.type === 'uml.Interface' ? 'interface' : n.type === 'uml.Enumeration' ? 'enum' : n.props && n.props.isAbstract ? 'abstract class' : 'class';
      const st = n.props && Array.isArray(n.props.stereotypes) && PUW_SAFE(n.props.stereotypes[0]) ? ` <<${PUW_SAFE(n.props.stereotypes[0])}>>` : '';
      const ms = arr(n.members);
      if (!ms.length) {
        out.push(`${kw} "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}${st}`);
      } else {
        out.push(`${kw} "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}${st} {`);
        for (const mem of ms) {
          const p = mem.props || {}, v = visChar[p.visibility] || '';
          if (mem.type === 'uml.EnumerationLiteral') out.push(`  ${puwLead(PUW_SAFE(mem.label))}`);
          else if (mem.type === 'uml.Operation') {
            const ps = arr(p.parameters).filter(a => a && typeof a === 'object').map(a => `${PUW_SAFE(a.name)}${PUW_SAFE(a.valueType) ? ': ' + PUW_SAFE(a.valueType) : ''}`).join(', ');
            out.push(`  ${puwLead(`${v}${PUW_SAFE(mem.label)}(${ps})${PUW_SAFE(p.returnType) ? ': ' + PUW_SAFE(p.returnType) : ''}`)}`);
          } else {
            out.push(`  ${puwLead(`${v}${PUW_SAFE(mem.label)}${PUW_SAFE(p.valueType) ? ': ' + PUW_SAFE(p.valueType) : ''}`)}`);
          }
        }
        out.push('}');
      }
    }
    for (const e of edges) {
      const arrow = e.type === 'uml.Generalization' ? '--|>' : e.type === 'uml.InterfaceRealization' ? '..|>' : e.type === 'uml.Dependency' ? '..>' : '-->';
      const ends = (e.props && e.props.ends) || {};
      const c1 = ends.from && PUW_SAFE(ends.from.multiplicity) ? ` "${PUW_SAFE(ends.from.multiplicity)}"` : '';
      const c2 = ends.to && PUW_SAFE(ends.to.multiplicity) ? `"${PUW_SAFE(ends.to.multiplicity)}" ` : '';
      out.push(`${puwId(e.from)}${c1} ${arrow} ${c2}${puwId(e.to)}${PUW_STR(e.label) ? ' : ' + PUW_SAFE(e.label) : ''}`);
    }
  }

  out.push('@enduml', '');
  return out.join('\n');
}
return { writePlantUml };
})();
const { writeArchimateXml } = (() => {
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
return { writeArchimateXml };
})();
const { writeXmi } = (() => {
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
return { writeXmi };
})();
const { exportSqlDdl } = (() => {
const SQW_DIALECTS = ['postgres', 'mysql', 'sqlserver', 'oracle', 'snowflake', 'bigquery'];

const SQW_STR = (s, fb = '') => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : fb);

// line breaks, NUL and the other control characters, which no quoted name or one-line comment should carry, and the
// invisible format characters that would make a name or comment read other than it runs: the bidirectional embeddings,
// overrides and isolates (U+202A-202E, U+2066-2069), zero-width spaces and joiners and the direction marks
// (U+200B-200F), the line and paragraph separators (U+2028, U+2029) and the byte order mark (U+FEFF) (audit R4)
const SQW_CTRL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g;

// the longest name each dialect takes: Postgres 63 bytes, MySQL 64 characters, SQL Server 128 (UTF-16 units), Oracle 128
// bytes, Snowflake 255 characters; BigQuery 1024 bytes for a table, 300 characters for a column and 128 for anything
// else (audit R9, R10)
// BigQuery: a column (or STRUCT field) name holds only letters, marks, numbers, connectors, dashes, spaces and
// & % = + : ' < > # |, and a table name only letters, marks, numbers, connectors, dashes and spaces; any other character
// is written "_" (audit R15, R16, R17). A column name never starts with one of the prefixes BigQuery keeps for itself
const SQW_BQ_COL_BAD = /[^\p{L}\p{M}\p{N}\p{Pc}\p{Pd}\p{Zs}&%=+:'<>#|]/gu;
const SQW_BQ_COL_PREFIX = /^(?:_TABLE_|_FILE_|_PARTITION|_ROW_TIMESTAMP|__ROOT__|_COLIDENTIFIER|_CHANGE_)/i;
const sqwBqSafe = s => (SQW_BQ_COL_PREFIX.test(s) ? `c${s}` : s);
const sqwBqCol = s => sqwBqSafe(s.replace(SQW_BQ_COL_BAD, '_'));
const SQW_BQ_TABLE_BAD = /[^\p{L}\p{M}\p{N}\p{Pc}\p{Pd}\p{Zs}]/gu;
const SQW_NAME_MAX = { postgres: 63, mysql: 64, sqlserver: 128, oracle: 128, snowflake: 255, bigquery: 128 };
const SQW_BQ_NAME_MAX = { table: 1024, column: 300 };
const sqwNameLen = (s, dialect, kind) => {
  if (dialect === 'sqlserver') return s.length;
  const bytes = dialect === 'postgres' || dialect === 'oracle' || (dialect === 'bigquery' && kind === 'table');
  let n = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    n += bytes ? (cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4) : 1;
  }
  return n;
};
// 32-bit FNV-1a of a name's UTF-16 units, as 8 hex digits
const sqwHash = s => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
};
// a name the dialect takes as it is, else as much of it as fits, whole characters only, then "_" and the hash of the
// whole name, so two long names with one start stay apart (audit R9)
function sqwFitName(s, dialect, kind) {
  const max = (dialect === 'bigquery' && SQW_BQ_NAME_MAX[kind]) || SQW_NAME_MAX[dialect];
  if (sqwNameLen(s, dialect, kind) <= max) return s;
  const tail = `_${sqwHash(s)}`, room = max - tail.length;
  let head = '', n = 0;
  for (const ch of s) {
    const w = sqwNameLen(ch, dialect, kind);
    if (n + w > room) break;
    head += ch; n += w;
  }
  return head + tail;
}

// a quoted identifier, escaped the way each dialect reads it: the closing quote doubled ("" for ANSI, Postgres and
// Snowflake, `` for MySQL, ]] for SQL Server); for Oracle, whose quoted names cannot hold a double quote at all, each
// one taken out (audit R4); and for BigQuery, whose quoted names take string escapes, a backslash before each backtick
// and backslash
function sqwQuote(name, dialect) {
  // a lone surrogate half is no character, so no name holds one, on any path (audit R18, R19)
  const s = SQW_STR(name, 'col').replace(SQW_CTRL, '').replace(/\p{Cs}/gu, '_') || 'col';
  if (dialect === 'mysql') return '`' + s.replace(/`/g, '``') + '`';
  if (dialect === 'bigquery') return '`' + s.replace(/[\\`]/g, '\\$&') + '`';
  if (dialect === 'sqlserver') return '[' + s.replace(/\]/g, ']]') + ']';
  if (dialect === 'oracle') return '"' + (s.replace(/"/g, '') || 'col') + '"';
  return '"' + s.replace(/"/g, '""') + '"';
}

// a column type as written, kept only when it reads as one type by this grammar, so nothing can end the column and
// start another column, clause or statement (audit R4: a grammar, not a character allowlist, so a type cannot carry
// MASKING POLICY, SRID, INVISIBLE, ENCRYPT, SPARSE, ROWGUIDCOL, FILESTREAM or any other column option):
//   type  := head [args] [generic] array*            then, at the top, tail*
//   head  := word (" " varying | " " precision)*      (national char..., long raw|varchar too); a word is
//            [A-Za-z_][A-Za-z0-9_]* with "."-joined parts (a schema's type), never a keyword that would extend the column
//   args  := "(" arg ("," arg)* ")"                    arg: words and numbers ([A-Za-z0-9_.]) apart by spaces, or a
//            single-quoted literal of [A-Za-z0-9 _.-]
//   generic := "<" item ("," item)* ">"               item: [name (" " | ":")] type
//   array := "[" digits "]"
//   interval := interval [field [args] [to field [args]]]   field: year | month | day | hour | minute | second
//   tail  := unsigned | zerofill | signed | varying | precision | char | byte | binary | array array* |
//            (with time zone | without time zone | with local time zone) array*
// Spaces may sit between tokens. A type over SQW_TYPE_MAX characters is not written; the check is one pass, linear in
// the type. Kept: enum('a','b'), timestamp(3) with time zone, decimal(10,2) unsigned, geometry(Point, 4326),
// ARRAY<STRING>, STRUCT<a INT64, b STRING>, numeric(10,2)[], varchar2(100 char), varchar(max), double precision,
// character varying(255)
const SQW_TYPE_STOP = new Set(['references', 'constraint', 'primary', 'foreign', 'key', 'unique', 'check', 'default', 'not', 'null', 'generated', 'as', 'on',
  'collate', 'identity', 'auto_increment', 'autoincrement', 'charset', 'with', 'without', 'using', 'comment', 'encode', 'compression', 'virtual', 'stored',
  'masking', 'policy', 'srid', 'invisible', 'visible', 'encrypt', 'sparse', 'rowguidcol', 'filestream', 'tag', 'projection']);
const SQW_TYPE_MODS = new Set(['varying', 'precision']);
const SQW_TYPE_TAILS = new Set(['unsigned', 'zerofill', 'signed', 'varying', 'precision', 'char', 'byte', 'binary']);
const SQW_INTERVAL_FIELDS = new Set(['year', 'month', 'day', 'hour', 'minute', 'second']);
const SQW_TYPE_MAX = 1024, SQW_TYPE_DEPTH = 32;
// whether the word m goes on a type's head whose last word is prev: character varying, double precision, national char,
// long raw. Inside "<...>" a first word the next one goes on with is the type's head, never a field's name (audit R7)
const sqwHeadMore = (prev, m) => SQW_TYPE_MODS.has(m) || (prev === 'national' && /^(?:char|character|nchar|varchar)$/.test(m)) || (prev === 'long' && /^(?:raw|varchar)$/.test(m));
const sqwIsAlpha = c => (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || c === '_';
const sqwIsDigit = c => c >= '0' && c <= '9';
const sqwIsWordCh = c => sqwIsAlpha(c) || sqwIsDigit(c);
const sqwIsLit = c => sqwIsWordCh(c) || c === ' ' || c === '.' || c === '-';
function sqwTypeOk(raw) {
  const t = SQW_STR(raw), n = t.length;
  if (!t.trim() || n > SQW_TYPE_MAX) return false;
  let i = 0;
  const sp = () => { const s = i; while (i < n && t[i] === ' ') i++; return i > s; };
  // a word at i (letters, digits, "_", "."-joined parts), lower case, or null with i unmoved
  const word = () => {
    if (i >= n || !sqwIsAlpha(t[i])) return null;
    const s = i;
    for (;;) {
      while (i < n && sqwIsWordCh(t[i])) i++;
      if (i + 1 < n && t[i] === '.' && sqwIsAlpha(t[i + 1])) { i++; continue; }
      break;
    }
    return t.slice(s, i).toLowerCase();
  };
  // the word at i when it is the next one after spaces, else null with i unmoved
  const nextWord = () => { const s = i; if (!sp()) return null; const w = word(); if (w === null) i = s; return w; };
  const args = () => { // at "("
    i++;
    for (;;) {
      sp();
      if (t[i] === "'") {
        i++;
        while (i < n && t[i] !== "'") { if (!sqwIsLit(t[i])) return false; i++; }
        if (i >= n) return false;
        i++;
      } else {
        if (i >= n || !(sqwIsWordCh(t[i]) || t[i] === '.')) return false;
        for (;;) { // words and numbers apart by spaces: 10, max, 100 char, Point
          while (i < n && (sqwIsWordCh(t[i]) || t[i] === '.')) i++;
          const s = i;
          sp();
          if (i < n && (sqwIsWordCh(t[i]) || t[i] === '.')) continue;
          i = s;
          break;
        }
      }
      sp();
      if (t[i] === ',') { i++; continue; }
      if (t[i] === ')') { i++; return true; }
      return false;
    }
  };
  let type;
  const generic = depth => { // at "<"
    i++;
    for (;;) {
      sp();
      const w = word();
      if (w === null) return false;
      // a field's name before its type (STRUCT<a INT64>, struct<a:int>), else the word is the type's own head
      if (t[i] === ':') { i++; sp(); if (!type(depth + 1)) return false; } else {
        const s = i;
        sp();
        if (i > s && i < n && sqwIsAlpha(t[i]) && !sqwHeadMore(w, peek())) { if (!type(depth + 1)) return false; } else { i = s; if (!type(depth + 1, w)) return false; }
      }
      sp();
      if (t[i] === ',') { i++; continue; }
      if (t[i] === '>') { i++; return true; }
      return false;
    }
  };
  const peek = () => { const s = i, w = word(); i = s; return w; };
  type = (depth, head) => {
    if (depth > SQW_TYPE_DEPTH) return false;
    const w = head ?? word();
    if (w === null || (SQW_TYPE_STOP.has(w) && w !== 'character')) return false;
    let prev = w;
    for (;;) { // the words of a type's head: character varying, double precision, national char, long raw
      const s = i, m = nextWord();
      if (m !== null && sqwHeadMore(prev, m)) { prev = m; continue; }
      i = s;
      break;
    }
    // an interval's fields: interval day, interval day(3) to second(6), interval year to month
    const fieldArgs = () => { const s = i; sp(); if (t[i] === '(') return args(); i = s; return true; };
    let fielded = false;
    if (prev === 'interval') {
      const s0 = i, f = nextWord();
      if (f !== null && SQW_INTERVAL_FIELDS.has(f)) {
        fielded = true;
        if (!fieldArgs()) return false;
        const s1 = i;
        if (nextWord() === 'to') { if (!SQW_INTERVAL_FIELDS.has(nextWord()) || !fieldArgs()) return false; } else i = s1;
      } else i = s0;
    }
    let s = i;
    sp();
    if (!fielded && t[i] === '(') { if (!args()) return false; s = i; sp(); }
    if (!fielded && t[i] === '<') { if (!generic(depth)) return false; s = i; sp(); }
    i = s;
    return arrays();
  };
  // array suffixes ([] or [n], any number), spaces allowed before each; i is left after the last one
  const arrays = () => {
    let s = i;
    sp();
    while (t[i] === '[') {
      i++;
      while (i < n && sqwIsDigit(t[i])) i++;
      if (t[i] !== ']') return false;
      i++;
      s = i;
      sp();
    }
    i = s;
    return true;
  };
  sp();
  if (!type(0)) return false;
  for (;;) { // the words allowed after a type
    const w = nextWord();
    if (w === null) break;
    if (SQW_TYPE_TAILS.has(w)) continue;
    if (w === 'array') { if (!arrays()) return false; continue; } // integer ARRAY, integer ARRAY[4]
    if (w === 'with' || w === 'without') {
      let z = nextWord();
      if (w === 'with' && z === 'local') z = nextWord();
      if (z !== 'time' || nextWord() !== 'zone') return false;
      if (!arrays()) return false; // timestamp with time zone[]
      continue;
    }
    return false;
  }
  sp();
  return i === n;
}
const SQW_ACTIONS = new Set(['CASCADE', 'SET NULL', 'SET DEFAULT', 'RESTRICT', 'NO ACTION']);
// the referential actions each dialect accepts, for ON DELETE and ON UPDATE (Oracle has no ON UPDATE)
const SQW_DIALECT_ACTIONS = {
  mysql: { 'ON DELETE': new Set(['CASCADE', 'SET NULL', 'RESTRICT', 'NO ACTION']), 'ON UPDATE': new Set(['CASCADE', 'SET NULL', 'RESTRICT', 'NO ACTION']) },
  sqlserver: { 'ON DELETE': new Set(['NO ACTION', 'CASCADE', 'SET NULL', 'SET DEFAULT']), 'ON UPDATE': new Set(['NO ACTION', 'CASCADE', 'SET NULL', 'SET DEFAULT']) },
  oracle: { 'ON DELETE': new Set(['CASCADE', 'SET NULL']), 'ON UPDATE': new Set() },
};
const SQW_METHODS = new Set(['btree', 'hash', 'gin', 'gist', 'brin', 'spgist']);
// a referential action, upper case with single spaces, when it is one SQL names; else ''
const sqwAction = v => { const a = SQW_STR(v).trim().replace(/\s+/g, ' ').toUpperCase(); return SQW_ACTIONS.has(a) ? a : ''; };
// a comment's text on one line, with no control characters, no "$" (so no dollar quote can open) and no start or end of
// comment in it (Postgres and SQL Server nest comments, so a "/*" in the text would keep the comment open past its own "*/")
const sqwComment = v => {
  // a lone surrogate half (no character on its own, and no valid UTF-8) is written as "?" (audit R18)
  let s = SQW_STR(v).replace(SQW_CTRL, ' ').replace(/\$/g, '').replace(/\p{Cs}/gu, '?');
  while (/\/\*|\*\//.test(s)) s = s.replace(/\*\//g, '* /').replace(/\/\*/g, '/ *');
  return s;
};

// a type that passed sqwTypeOk as a tree: { head: lower-case head words joined by " ", args: the text inside "(...)" or
// null, items: [{ name, type }] inside "<...>" or null, arrays: how many array levels it has, zone: 'with', 'without',
// 'local' or null } (audit R6)
function sqwTypeTree(t) {
  const n = t.length;
  let i = 0;
  const sp = () => { while (i < n && t[i] === ' ') i++; };
  const word = () => { const s = i; while (i < n && (sqwIsWordCh(t[i]) || (t[i] === '.' && sqwIsAlpha(t[i + 1] || '')))) i++; return t.slice(s, i); };
  const peekWord = () => { const s = i; sp(); const w = i < n && sqwIsAlpha(t[i]) ? word() : ''; i = s; return w.toLowerCase(); };
  const nextWord = () => { sp(); return word(); };
  const brackets = () => { let k = 0; for (;;) { const s = i; sp(); if (t[i] !== '[') { i = s; return k; } while (t[i] !== ']') i++; i++; k++; } };
  const args = () => { const s = ++i; let q = false; while (q || t[i] !== ')') { if (t[i] === "'") q = !q; i++; } return t.slice(s, i++); };
  let node;
  const items = () => { // at "<"
    i++;
    const list = [];
    for (;;) {
      sp();
      const s = i, w = word();
      let name = null;
      if (t[i] === ':') { i++; name = w; } else {
        const s2 = i;
        sp();
        if (i > s2 && i < n && sqwIsAlpha(t[i]) && !sqwHeadMore(w.toLowerCase(), peekWord())) name = w; else i = s;
      }
      sp();
      list.push({ name, type: node() });
      sp();
      if (t[i++] === '>') return list;
    }
  };
  node = () => {
    const words = [nextWord().toLowerCase()];
    for (;;) {
      const m = peekWord(), prev = words[words.length - 1];
      if (m && sqwHeadMore(prev, m)) { words.push(nextWord().toLowerCase()); continue; }
      break;
    }
    if (words[0] === 'interval') {
      const s = i, f = peekWord();
      if (SQW_INTERVAL_FIELDS.has(f)) { // an interval's fields are only its kind: INTERVAL either way
        nextWord(); { const s1 = i; sp(); if (t[i] === '(') args(); else i = s1; }
        if (peekWord() === 'to') { nextWord(); nextWord(); const s1 = i; sp(); if (t[i] === '(') args(); else i = s1; }
        return { head: 'interval', args: null, items: null, arrays: brackets(), zone: null };
      }
      i = s;
    }
    const r = { head: words.join(' '), args: null, items: null, arrays: 0, zone: null };
    let s = i;
    sp();
    if (t[i] === '(') { r.args = args(); s = i; sp(); }
    if (t[i] === '<') { r.items = items(); s = i; }
    i = s;
    r.arrays = brackets();
    return r;
  };
  sp();
  const root = node();
  for (;;) { // the words after a type at the top: its tails
    const w = nextWord().toLowerCase();
    if (!w) break;
    if (w === 'array') { root.arrays += Math.max(1, brackets()); continue; }
    if (w === 'with' || w === 'without') {
      let z = nextWord().toLowerCase();
      if (z === 'local') { root.zone = 'local'; nextWord(); } else root.zone = w;
      nextWord();
      root.arrays += brackets();
      continue;
    }
    root.tails = [...(root.tails || []), w];
  }
  return root;
}

// a type as BigQuery writes it, or null when it names no BigQuery type, for the caller to write as STRING with a
// "type not written" comment: a scalar's head is mapped to BigQuery's name (INT64, FLOAT64, NUMERIC, STRING, BYTES,
// TIMESTAMP ...); text[], integer ARRAY, integer ARRAY[4] and ARRAY<integer> are ARRAY<INT64>, the element mapped too; a
// STRUCT's fields keep their names and map their types; BigQuery has no array of arrays, so an array of an array is null,
// as is any type BigQuery lacks (MAP<...>, MONEY, INET, a schema's own type ...). Literals are never upper-cased: an
// enum or set is STRING (audit R6)
// BigQuery's reserved keywords, which a STRUCT field's name can only be when quoted (audit R8)
const SQW_BQ_RESERVED = new Set(('ALL AND ANY ARRAY AS ASC ASSERT_ROWS_MODIFIED AT BETWEEN BY CASE CAST COLLATE CONTAINS CREATE CROSS CUBE CURRENT ' +
  'DEFAULT DEFINE DESC DISTINCT ELSE END ENUM ESCAPE EXCEPT EXCLUDE EXISTS EXTRACT FALSE FETCH FOLLOWING FOR FROM FULL GROUP GROUPING GROUPS ' +
  'HASH HAVING IF IGNORE IN INNER INTERSECT INTERVAL INTO IS JOIN LATERAL LEFT LIKE LIMIT LOOKUP MERGE NATURAL NEW NO NOT NULL NULLS OF ON ' +
  'OR ORDER OUTER OVER PARTITION PRECEDING PROTO QUALIFY RANGE RECURSIVE RESPECT RIGHT ROLLUP ROWS SELECT SET SOME STRUCT TABLESAMPLE THEN ' +
  'TO TREAT TRUE UNBOUNDED UNION UNNEST USING WHEN WHERE WINDOW WITH WITHIN').split(' '));
function sqwBqType(raw) {
  const t = SQW_STR(raw).trim();
  if (!sqwTypeOk(t)) return null;
  const scalar = x => {
    const h = x.head, a = x.args, num = a !== null && /^\s*\d+\s*$/.test(a);
    if (x.items) return null;
    if (h === 'interval') return 'INTERVAL';
    if (/^(?:(?:big|small|tiny|medium)?int(?:eger)?\d*|(?:big|small)?serial\d*|int64|byteint)$/.test(h)) return 'INT64';
    if (/^(?:float\d*|double(?: precision)?|real|float64)$/.test(h)) return 'FLOAT64';
    // a precision and scale: NUMERIC holds a scale up to 9 and 29 digits before the point, BIGNUMERIC a scale up to 38 and
    // 38 digits before it; a precision alone has scale 0; a number either cannot hold is not written (audit R7)
    const ps = () => {
      const g = /^\s*(\d+)\s*(?:,\s*(\d+)\s*)?$/.exec(a);
      if (!g) return null;
      const p = +g[1], sc = g[2] === undefined ? 0 : +g[2];
      return p >= 1 && sc <= p ? { p, sc, txt: g[2] === undefined ? `${p}` : `${p},${sc}` } : null;
    };
    const big = q => (q && q.sc <= 38 && q.p - q.sc <= 38 ? `BIGNUMERIC(${q.txt})` : null);
    if (/^(?:decimal|numeric|dec|number)$/.test(h)) {
      if (a === null) return 'NUMERIC';
      const q = ps();
      return q && q.sc <= 9 && q.p - q.sc <= 29 ? `NUMERIC(${q.txt})` : big(q);
    }
    if (/^(?:bignumeric|bigdecimal)$/.test(h)) return a === null ? 'BIGNUMERIC' : big(ps());
    if (/^bool(?:ean)?$/.test(h)) return 'BOOL';
    if (h === 'string') return num ? `STRING(${a.trim()})` : a === null ? 'STRING' : null;
    if (h === 'bytes') return num ? `BYTES(${a.trim()})` : a === null ? 'BYTES' : null;
    if (/^(?:national )?(?:n?varchar2?|n?char(?:acter)?)(?: varying)?$|^(?:national )?(?:char|character|nchar|varchar)$|^long varchar$/.test(h)) return 'STRING';
    if (/^(?:(?:tiny|medium|long|ci|n)?text|uuid|n?clob|enum|set)$/.test(h)) return 'STRING';
    if (/^(?:bytea|(?:tiny|medium|long)?blob|binary|varbinary|raw|long raw)$/.test(h)) return 'BYTES';
    if (/^jsonb?$/.test(h)) return 'JSON';
    if (h === 'date') return 'DATE';
    if (/^(?:datetime2?|smalldatetime|timestamp_ntz)$/.test(h)) return 'DATETIME';
    if (h === 'timestamp' && x.zone === 'without') return 'DATETIME'; // a time of day with no zone is BigQuery's DATETIME (audit R7)
    if (/^(?:timestamptz|timestamp|datetimeoffset|timestamp_tz|timestamp_ltz)$/.test(h)) return 'TIMESTAMP';
    if (h === 'time') return x.zone === 'with' ? null : 'TIME';
    if (h === 'geography') return a === null ? 'GEOGRAPHY' : null;
    return null;
  };
  const map = (x, top) => {
    let el;
    if (x.items && x.head === 'array') {
      if (x.items.length !== 1 || x.items[0].name !== null || x.arrays) return null;
      const inner = map(x.items[0].type, false);
      return inner === null || inner.startsWith('ARRAY<') ? null : `ARRAY<${inner}>`;
    }
    if (x.items && x.head === 'struct') {
      // a field's name is written as it is when it is a plain name and no reserved word, else quoted (from) (audit R7, R8);
      // a character BigQuery refuses in a name is "_" (a.b is a_b), and two fields never share a name in any case (audit R16)
      const seen = new Set();
      const fname = raw => {
        const base = sqwBqCol(raw) || '_';
        let f = base;
        for (let n = 2; seen.has(f.toLowerCase()); n++) f = sqwBqSafe(`${base}_${n}`); // _file_2 is no _FILE_ name (audit R18)
        seen.add(f.toLowerCase());
        return /^[A-Za-z_][A-Za-z0-9_]*$/.test(f) && !SQW_BQ_RESERVED.has(f.toUpperCase()) ? f : sqwQuote(f, 'bigquery');
      };
      const fs = x.items.map(f => { const ft = map(f.type, false); return ft === null ? null : f.name === null ? ft : `${fname(f.name)} ${ft}`; });
      if (fs.includes(null)) return null;
      el = `STRUCT<${fs.join(', ')}>`;
    } else if (x.items && x.head === 'range') {
      const inner = x.items.length === 1 && x.items[0].name === null ? map(x.items[0].type, false) : null;
      if (!/^(?:DATE|DATETIME|TIMESTAMP)$/.test(inner || '')) return null;
      el = `RANGE<${inner}>`;
    } else {
      el = scalar(x);
      if (el === null) return null;
    }
    if (top && x.tails && x.tails.some(w => !/^(?:unsigned|signed|zerofill|binary)$/.test(w) || (w === 'binary' && el !== 'STRING'))) return null;
    if (x.arrays > 1) return null; // BigQuery has no array of arrays
    return x.arrays === 1 ? `ARRAY<${el}>` : el;
  };
  return map(sqwTypeTree(t), true);
}

function sqwMapType(raw, dialect) {
  const t = SQW_STR(raw).trim() || 'varchar(255)';
  const low = t.toLowerCase();
  if (dialect === 'postgres') {
    if (low === 'int64') return 'BIGINT';
    if (low === 'string') return 'TEXT';
    if (low === 'bool') return 'BOOLEAN';
    return t;
  }
  if (dialect === 'mysql') {
    if (low === 'text') return 'TEXT';
    if (low === 'boolean' || low === 'bool') return 'TINYINT(1)';
    if (low === 'jsonb') return 'JSON';
    if (low === 'uuid') return 'CHAR(36)';
    if (low === 'serial') return 'INT AUTO_INCREMENT';
    if (low === 'bigserial') return 'BIGINT AUTO_INCREMENT';
    return t;
  }
  if (dialect === 'sqlserver') {
    if (low === 'boolean' || low === 'bool') return 'BIT';
    if (low === 'text') return 'NVARCHAR(MAX)';
    if (/^varchar\((\d+)\)$/i.test(t)) return t.replace(/^varchar/i, 'NVARCHAR');
    if (low === 'timestamp' || low === 'timestamptz') return 'DATETIME2';
    if (low === 'uuid') return 'UNIQUEIDENTIFIER';
    if (low === 'json' || low === 'jsonb') return 'NVARCHAR(MAX)';
    if (low === 'serial') return 'INT IDENTITY(1,1)';
    if (low === 'bigserial') return 'BIGINT IDENTITY(1,1)';
    return t;
  }
  if (dialect === 'oracle') {
    if (low === 'boolean' || low === 'bool') return 'NUMBER(1)';
    if (low === 'int' || low === 'integer') return 'NUMBER(10)';
    if (low === 'bigint' || low === 'int64') return 'NUMBER(19)';
    if (low === 'text') return 'CLOB';
    if (/^varchar\((\d+)\)$/i.test(t)) return t.replace(/^varchar/i, 'VARCHAR2');
    if (low === 'json' || low === 'jsonb') return 'CLOB';
    if (low === 'serial') return 'NUMBER(10) GENERATED BY DEFAULT AS IDENTITY';
    if (low === 'bigserial') return 'NUMBER(19) GENERATED BY DEFAULT AS IDENTITY';
    return t;
  }
  if (dialect === 'snowflake') {
    if (low === 'json' || low === 'jsonb') return 'VARIANT';
    if (low === 'text') return 'VARCHAR';
    if (low === 'serial' || low === 'bigserial') return 'NUMBER AUTOINCREMENT';
    return t;
  }
  if (dialect === 'bigquery') return sqwBqType(t);
  return t;
}

function exportSqlDdl(model, dialect = 'postgres') {
  const d = String(dialect || 'postgres').toLowerCase();
  if (!SQW_DIALECTS.includes(d)) {
    throw new Error(`Unsupported SQL dialect "${dialect}". Expected one of: ${SQW_DIALECTS.join(', ')}`);
  }
  const m = model && typeof model === 'object' ? model : {};
  const arr = x => (Array.isArray(x) ? x : []);
  const nodes = arr(m.nodes).filter(n => n && typeof n === 'object');
  const edges = arr(m.edges).filter(e => e && typeof e === 'object');

  const tables = nodes.filter(n => !n.type || n.type === 'er.Entity' || n.type === 'data.Table' || n.type === 'uml.Class');
  const colTypes = new Set(['data.Column', 'er.Column', 'uml.Property']);
  const isColMember = c => c && typeof c === 'object' && (!c.type || colTypes.has(c.type));
  const colName = c => SQW_STR(c.label) || SQW_STR(c.id, 'col');
  const colType = c => { const p = c.props || {}; return SQW_STR(p.dataType || p.valueType || 'varchar(255)').trim() || 'varchar(255)'; };
  const tRaw = t => SQW_STR(t.label) || SQW_STR(t.id, 'table');

  // each name as it is written, once its control characters are out and the dialect has its say (for BigQuery a "." in a
  // table's name is "_", as a quoted name with one is a path, and the other characters BigQuery refuses in a name are
  // "_" too; Oracle's quoted names hold no double quote) (audit R4, R5, R15, R16)
  const finalName = (raw, isTable) => {
    let s = raw.replace(SQW_CTRL, '').replace(/\p{Cs}/gu, '_'); // a lone surrogate half is no character (audit R18)
    if (d === 'bigquery') s = isTable ? s.replace(SQW_BQ_TABLE_BAD, '_') : sqwBqCol(s);
    if (d === 'oracle') s = s.replace(/"/g, '');
    return s || 'col';
  };
  // two tables, or two columns of one table, never share a written name: a name the dialect leaves as it is keeps its
  // own, first come first served, and the others take the next free of base, base_2, base_3 ..., in order; the same name
  // in CREATE, ALTER, REFERENCES and INDEX. MySQL and SQL Server match names in any case, as BigQuery does columns
  // (audit R5, R6). A name longer than the dialect takes is cut to fit with a hash of the whole name, and so is each
  // base_2 ... that would run over (audit R9)
  const caseFree = isTable => d === 'mysql' || d === 'sqlserver' || (d === 'bigquery' && !isTable);
  const assign = (items, isTable, taken = new Set(), kind = isTable ? 'table' : 'column') => {
    const key = s => (caseFree(isTable) ? s.toLowerCase() : s), names = new Map();
    const fit = s => sqwFitName(s, d, kind);
    for (const pass of [true, false]) {
      for (const [obj, raw] of items) {
        const full = finalName(raw, isTable), base = fit(full);
        if ((base === raw) !== pass || names.has(obj)) continue;
        let x = base;
        // a numbered BigQuery column name is checked for a reserved prefix again (_file_2 starts with _FILE_) (audit R18)
        for (let k = 2; taken.has(key(x)); k++) x = fit(d === 'bigquery' && !isTable ? sqwBqSafe(`${full}_${k}`) : `${full}_${k}`);
        taken.add(key(x));
        names.set(obj, x);
      }
    }
    return names;
  };
  const tName = assign(tables.map(t => [t, tRaw(t)]), true);
  // two column names are one when the dialect reads them as one (audit R7)
  const ckey = s => (caseFree(false) ? s.toLowerCase() : s);
  const colsOf = t => arr(t.members).filter(isColMember);
  const tbl = t => sqwQuote(tName.get(t), d);
  const colLookup = new Map();
  for (const t of tables) {
    for (const c of arr(t.members)) {
      if (isColMember(c) && c.id != null) colLookup.set(c.id, { table: t, col: c });
    }
  }

  const out = [`-- Generated by Umlimator (${d})`];
  // each foreign key: its table, the constraint name it is written with before that name is made to fit and kept apart
  // from the others, and the statement's text after the name; the same statement twice is written once (audit R9)
  const alterFks = [];
  const fkEntry = (t, raw, body) => ({ t, raw, body, key: `${tName.get(t)}\u0000${d === 'bigquery' ? '' : raw}\u0000${body}` });
  const createIndexes = [];

  // a type as the dialect writes it, and whether it was written as it came: a type out of the grammar, or one BigQuery
  // has no form for, is written as the dialect's varchar(255) with a comment
  const typeOf = raw => {
    const mapped = sqwTypeOk(raw) ? sqwMapType(raw, d) : null;
    return mapped === null ? [sqwMapType('varchar(255)', d), false] : [mapped, true];
  };
  // a BigQuery ARRAY column (a repeated field), which can be neither a key nor referenced by one (audit R7, R8)
  const bqArr = c => d === 'bigquery' && typeOf(colType(c))[0].startsWith('ARRAY<');
  // a table's primary-key columns, in order, as its CREATE TABLE writes them
  const pkOf = t => colsOf(t).filter(c => c.props && c.props.primaryKey && !bqArr(c));
  // whether a foreign key may reference column c of t alone: t's whole primary key, or a column written UNIQUE (audit R8)
  const isKeyCol = (t, c) => { const pk = pkOf(t); return (pk.length === 1 && pk[0] === c) || (d !== 'bigquery' && !!c.props && !!c.props.unique && !c.props.primaryKey); };
  // the type a key column takes for the column it references: the type that column is written as (a type not written is
  // the dialect's varchar(255)), a serial as the integer it counts in; the generated id is a bigint
  const keyTypeRaw = raw => (typeOf(raw)[1] ? raw : 'varchar(255)')
    .replace(/^(?:bigserial|serial8)$/i, 'bigint').replace(/^(?:serial|serial4)$/i, 'integer').replace(/^(?:smallserial|serial2)$/i, 'smallint');
  const keyType = c => (c ? keyTypeRaw(colType(c)) : 'bigint');
  // a type as it is written, in one spelling, to tell whether two columns hold the same values: lower case, an identity
  // clause out, and the integer names one type goes by taken as one (audit R8)
  const sameType = (a, b) => {
    const norm = raw => typeOf(keyTypeRaw(raw))[0].toLowerCase().replace(/\s+/g, ' ')
      .replace(/ (?:auto_increment|autoincrement|identity\(1,1\)|generated by default as identity)$/, '')
      .replace(/^(?:int|int4|integer)$/, 'integer').replace(/^(?:int8|bigint)$/, 'bigint').replace(/^(?:int2|smallint)$/, 'smallint');
    return norm(a) === norm(b);
  };
  // the column of t named raw, matched first as written, then as the dialect reads names
  const colByName = (cols, raw) => cols.find(c => colName(c) === raw) || cols.find(c => ckey(colName(c)) === ckey(raw));

  // relationship edges not already drawn by a column's props.references: each a foreign key on the edge's target table,
  // named for its table, the table it references and its columns (two edges between the same tables keep apart). With no
  // fromColumn the key references the parent's primary key, all its columns in order, else its generated id (a table with
  // no columns), else a column named id written UNIQUE; a parent with none of these, a fromColumn it lacks, or a toColumn
  // for a key of more than one column, takes no key and a comment says so (audit R7, R8). A key column the target table
  // lacks is added to it, typed as the column it references
  const edgeFks = [], addedCols = new Map(), keyOwner = new Map();
  // a column that already references a parent through props.references is that parent's key column: no other parent's
  // default-named edge takes it (an explicit toColumn is used as declared) (audit R12, R14)
  for (const t of tables) for (const c of arr(t.members)) {
    const ref = c && c.props && c.props.references != null ? colLookup.get(c.props.references) : null;
    if (isColMember(c) && ref) keyOwner.set(c, ref.table);
  }
  for (const e of edges) {
    if (e.type && e.type !== 'er.Relationship' && e.type !== 'data.Relation' && e.type !== 'data.ForeignKey') continue;
    const fromT = tables.find(t => t.id === e.from), toT = tables.find(t => t.id === e.to);
    if (!fromT || !toT) continue;
    // the parent's name as it is written, so two parents that share a label name their key columns apart (audit R9)
    const fromName = tName.get(fromT);
    const hasColRef = arr(toT.members).some(c => c && c.props && c.props.references && colLookup.get(c.props.references)?.table === fromT);
    if (hasColRef) continue;
    const ep = e.props || {};
    const skip = why => edgeFks.push({ fromT, toT, skip: why });
    const fromCols = colsOf(fromT), toCols = colsOf(toT), fromColumn = SQW_STR(ep.fromColumn), toColumn = SQW_STR(ep.toColumn);
    // refs: the parent's columns the key references, null for its generated id
    let refs;
    if (!fromCols.length) {
      if (fromColumn && ckey(fromColumn) !== ckey('id')) { skip(`which has no column ${sqwComment(fromColumn)}`); continue; }
      refs = [null];
    } else if (fromColumn) {
      const c = colByName(fromCols, fromColumn);
      if (!c || bqArr(c)) { skip(c ? `whose column ${sqwComment(fromColumn)} is an ARRAY` : `which has no column ${sqwComment(fromColumn)}`); continue; }
      refs = [c];
    } else {
      const pk = pkOf(fromT);
      if (pk.length) refs = pk;
      else {
        const idc = colByName(fromCols, 'id');
        if (!idc || !isKeyCol(fromT, idc)) { skip('which has no key column'); continue; }
        refs = [idc];
      }
    }
    if (refs.length > 1 && toColumn) { skip(`whose key has ${refs.length} columns, more than the one toColumn names`); continue; }
    const added = addedCols.get(toT) || [];
    addedCols.set(toT, added);
    // a key column added to the target table, or one an earlier edge from the same parent added by that name and type;
    // two parents never share one (audit R9)
    const addCol = (name, type) => {
      let x = added.find(y => ckey(y.name) === ckey(name) && y.type === type && y.from === fromT);
      if (!x) { x = { name, type, from: fromT }; added.push(x); }
      return { added: x };
    };
    let kids;
    if (refs.length > 1) {
      // one column per primary-key column, named <parent>_<column> and never an existing column's name (audit R8)
      kids = refs.map(c => addCol(`${fromName.toLowerCase()}_${colName(c)}`, keyType(c)));
    } else {
      const fkCol = toColumn || `${fromName.toLowerCase()}_id`, type = keyType(refs[0]);
      // the default name follows the parent's written name; when that was cut or renamed, a column the author named
      // after the parent's label is still the key column, as long as no other table carries that label (audit R10)
      const label = tRaw(fromT), labelCol = `${label.toLowerCase()}_id`;
      const lk = x => ckey(String(x).toLowerCase());
      const labelOnly = !toColumn && label !== fromName
        && !tables.some(t => t !== fromT && (lk(tRaw(t)) === lk(label) || lk(tName.get(t)) === lk(label)));
      const found = toCols.length ? (colByName(toCols, fkCol) || (labelOnly ? colByName(toCols, labelCol) : null)) : null;
      // a child column that another parent's key already uses is never shared by a default-named key: the second parent
      // gets a column of its own. A column an explicit toColumn names (a keyless child's generated id included) is the
      // author's choice and is used as declared (audit R11, R13)
      const free = k => !keyOwner.has(k) || keyOwner.get(k) === fromT;
      const own = found && (toColumn || free(found)) ? found : null;
      // the child's own column the edge's toColumn names is the key column, as the author chose it; the one the default
      // name finds, or for a table with no columns its generated id, is the key column only when it is written as the type
      // of the column it references, else the key column is a new one beside it (audit R7, R8)
      const genKey = `gen:${toT.id}`;
      if (own && (toColumn || sameType(colType(own), type))) { kids = [{ own }]; if (!keyOwner.has(own)) keyOwner.set(own, fromT); }
      else if (!toCols.length && ckey(fkCol) === ckey('id') && sameType('bigint', type) && (toColumn || free(genKey))) { kids = [{ gen: true }]; if (!keyOwner.has(genKey)) keyOwner.set(genKey, fromT); }
      else kids = [addCol(fkCol, type)];
    }
    edgeFks.push({ fromT, toT, refs, kids, onDelete: sqwAction(ep.onDelete), onUpdate: sqwAction(ep.onUpdate) });
  }

  // each table's columns' written names: its own columns first, then the key columns edges add to it
  const colNames = new Map(), cName = c => colNames.get(c);
  for (const t of tables) {
    const own = assign(colsOf(t).map(c => [c, colName(c)]), false);
    // a table with no columns has the generated id, which no added column takes (audit R7)
    const taken = new Set(own.size ? [...own.values()].map(ckey) : [ckey('id')]);
    const extra = assign((addedCols.get(t) || []).map(x => [x, x.name]), false, taken);
    colNames.set(t, { own, extra });
  }
  // the written name of a table's column named raw (its first one by that name, matched as the dialect matches names; a
  // table with no columns has its generated id), else raw as it is
  const colIn = (t, raw) => {
    const { own, extra } = colNames.get(t);
    for (const [c, s] of own) if (colName(c) === raw) return s; // the same name as written first, then as the dialect reads it
    for (const [x, s] of extra) if (x.name === raw) return s;
    for (const [c, s] of own) if (ckey(colName(c)) === ckey(raw)) return s;
    for (const [x, s] of extra) if (ckey(x.name) === ckey(raw)) return s;
    if (!own.size && ckey(raw) === ckey('id')) return 'id';
    return raw;
  };
  // every index's written name, once in the schema: MySQL and SQL Server match them in any case, and Postgres keeps them
  // in one namespace with the tables (Oracle, like the others, gives indexes a namespace of their own) (audit R7, R8)
  const idxMems = tables.flatMap(t => arr(t.members).filter(mem => mem && typeof mem === 'object' && mem.type === 'data.Index'));
  const idxTaken = new Set(d === 'postgres' ? [...tName.values()] : []);
  const idxName = assign(idxMems.map(mem => [mem, SQW_STR(mem.label) || SQW_STR(mem.id, 'idx')]), true, idxTaken, 'index');

  for (const t of tables) {
    const cols = arr(t.members).filter(isColMember);
    const { own, extra } = colNames.get(t);
    const pkCols = [];
    const lines = [];

    for (const c of cols) {
      const p = c.props || {};
      const name = own.get(c);
      const rawType = colType(c);
      const [dtype, typeOk] = typeOf(rawType);
      const parts = [`  ${sqwQuote(name, d)} ${dtype}${typeOk ? '' : ` /* type not written: ${sqwComment(rawType)} */`}`];
      // a BigQuery array (a repeated field) can neither be NOT NULL nor a key (audit R7)
      const bqArray = d === 'bigquery' && dtype.startsWith('ARRAY<');
      if (p.primaryKey && !bqArray) pkCols.push(name);
      if (!bqArray && (p.nullable === false || (!p.nullable && p.primaryKey))) {
        parts.push('NOT NULL');
      }
      if (bqArray && p.primaryKey) parts.push('/* not a primary key: BigQuery cannot key an ARRAY column */');
      if (p.unique && !p.primaryKey && d !== 'bigquery') parts.push('UNIQUE');
      if (p.references && colLookup.has(p.references)) {
        const ref = colLookup.get(p.references), refName = colNames.get(ref.table).own.get(ref.col);
        // BigQuery uses table-level NOT ENFORCED constraints, with no name
        alterFks.push(fkEntry(t, `fk_${tName.get(t)}_${name}`, `FOREIGN KEY (${sqwQuote(name, d)}) REFERENCES ${tbl(ref.table)} (${sqwQuote(refName, d)})${d === 'bigquery' ? ' NOT ENFORCED' : ''};`));
      }
      lines.push(parts.join(' '));
    }
    if (!cols.length) lines.push(`  ${sqwQuote('id', d)} ${sqwMapType('bigint', d)} PRIMARY KEY${d === 'bigquery' ? ' NOT ENFORCED' : ''}`);
    for (const x of addedCols.get(t) || []) lines.push(`  ${sqwQuote(extra.get(x), d)} ${typeOf(x.type)[0]}`);

    if (pkCols.length) {
      const pkExpr = `PRIMARY KEY (${pkCols.map(c => sqwQuote(c, d)).join(', ')})`;
      lines.push(d === 'bigquery' ? `  ${pkExpr} NOT ENFORCED` : `  ${pkExpr}`);
    }
    out.push(`CREATE TABLE ${tbl(t)} (\n${lines.join(',\n')}\n);`);

    // Emit CREATE INDEX for data.Index members (skipping data.Constraint / er.Key from table columns)
    const rawCols = cols.map(colName).filter(Boolean);
    for (const mem of arr(t.members)) {
      if (!mem || typeof mem !== 'object' || mem.type !== 'data.Index') continue;
      const ip = mem.props || {};
      const rawIdx = SQW_STR(mem.label) || SQW_STR(mem.id, 'idx');
      let idxCols = Array.isArray(ip.columns) ? ip.columns.map(x => SQW_STR(x)).filter(Boolean)
        : typeof ip.column === 'string' && ip.column.trim() ? [ip.column.trim()]
        : [];
      let written;
      if (!idxCols.length) {
        const lowIdx = rawIdx.toLowerCase();
        const matches = rawCols.filter(cn => lowIdx.includes(cn.toLowerCase())).sort((a, b) => b.length - a.length);
        written = [matches.length ? colIn(t, matches[0]) : pkCols[0] || (cols.length ? own.get(cols[0]) : 'id')];
      } else written = idxCols.map(cn => colIn(t, cn));
      const method = SQW_STR(ip.method).trim().toLowerCase();
      const using = d === 'postgres' && SQW_METHODS.has(method) ? ` USING ${method}` : '';
      // BigQuery has no CREATE INDEX (only search and vector indexes), so a comment stands in for it (audit R16)
      if (d === 'bigquery') { createIndexes.push(`-- index not written: ${sqwComment(rawIdx)} on ${sqwComment(tName.get(t))}, BigQuery has no CREATE INDEX`); continue; }
      createIndexes.push(`CREATE${ip.unique ? ' UNIQUE' : ''} INDEX ${sqwQuote(idxName.get(mem), d)} ON ${tbl(t)}${using} (${written.map(cn => sqwQuote(cn, d)).join(', ')});`);
    }
  }

  const seenPairs = new Set(alterFks.map(x => x.key)), edgeOut = [];
  for (const fk of edgeFks) {
    if (fk.skip) { edgeOut.push(`-- foreign key not written: ${sqwComment(tName.get(fk.toT))} -> ${sqwComment(tName.get(fk.fromT))}, ${fk.skip}`); continue; }
    const { fromT, toT } = fk;
    const kidNames = fk.kids.map(k => (k.gen ? 'id' : k.own ? colNames.get(toT).own.get(k.own) : colNames.get(toT).extra.get(k.added)));
    const refNames = fk.refs.map(c => (c ? colNames.get(fromT).own.get(c) : 'id'));
    const kq = kidNames.map(n => sqwQuote(n, d)).join(', '), rq = refNames.map(n => sqwQuote(n, d)).join(', ');
    // an action the dialect has no form for is left out, and a comment says so
    let actions = '', skipped = [];
    if (d !== 'bigquery' && d !== 'snowflake') {
      for (const [kw, a] of [['ON DELETE', fk.onDelete], ['ON UPDATE', fk.onUpdate]]) {
        if (!a) continue;
        const ok = SQW_DIALECT_ACTIONS[d] ? SQW_DIALECT_ACTIONS[d][kw].has(a) : true;
        if (ok) actions += ` ${kw} ${a}`; else skipped.push(`${kw} ${a}`);
      }
      if (skipped.length) actions += ` /* not supported by ${d}: ${skipped.join(', ')} */`;
    }
    const entry = fkEntry(toT, `fk_${tName.get(toT)}_${tName.get(fromT)}_${kidNames.join('_')}`,
      `FOREIGN KEY (${kq}) REFERENCES ${tbl(fromT)} (${rq})${d === 'bigquery' ? ' NOT ENFORCED' : actions};`);
    if (!seenPairs.has(entry.key)) { seenPairs.add(entry.key); edgeOut.push(entry); }
  }
  // every constraint name made to fit the dialect and once in the schema (MySQL, Oracle and SQL Server want that; SQL
  // Server keeps them in one namespace with the tables) (audit R9)
  const fkAll = [...alterFks, ...edgeOut.filter(x => typeof x !== 'string')];
  const conTaken = new Set(d === 'sqlserver' ? [...tName.values()].map(s => s.toLowerCase()) : []);
  const conName = d === 'bigquery' ? new Map() : assign(fkAll.map(x => [x, x.raw]), true, conTaken, 'constraint');
  const fkStmt = x => `ALTER TABLE ${tbl(x.t)} ADD ${d === 'bigquery' ? '' : `CONSTRAINT ${sqwQuote(conName.get(x), d)} `}${x.body}`;
  for (const x of alterFks) out.push(fkStmt(x));
  for (const ix of createIndexes) out.push(ix);
  for (const x of edgeOut) out.push(typeof x === 'string' ? x : fkStmt(x));
  return out.join('\n\n') + '\n';
}
return { exportSqlDdl };
})();
export { readMermaidClass, writeMermaidClass, readMermaidEr, writeMermaidEr, readMermaidFlowchart, writeMermaidFlowchart, readMermaidMindmap, writeMermaidMindmap, readMermaidRequirement, writeMermaidRequirement, readMermaidSequence, writeMermaidSequence, readMermaidState, writeMermaidState, readStructurizr, readDbml, readBpmnXml, writeBpmnXml, readDrawio, writeDrawio, readExcalidraw, writeExcalidraw, readPlantUml, writePlantUml, readArchimateXml, writeArchimateXml, readXmi, writeXmi, exportSqlDdl };
