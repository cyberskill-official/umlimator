import { spanCounts, textW, wrap2 } from '../core/text.js';

/* wire kinds on maps: colour says what the line means; state reads/writes stay light */
const WIRES = [['calls', 'calls', 'runs or invokes it'], ['feeds', 'feeds', 'hands work on'], ['triggers', 'triggers', 'suggests, offers, fires'], ['state', 'state', 'reads or writes a file, board, config'], ['guard', 'guard', 'a hook steps in']];
// a node's badges: `badges` (strings or {text, tone}), else the single `badge`
const badgesOf = n => (Array.isArray(n.badges) && n.badges.length ? n.badges : n.badge ? [n.badge] : [])
  .map(b => b && typeof b === 'object' ? { text: String(b.text ?? ''), tone: b.tone } : { text: String(b ?? '') }).filter(b => b.text);
const toneOf = b => { if (b.tone) return 'var(--um-' + String(b.tone).replace(/[^\w-]/g, '') + ')'; const w = b.text.toUpperCase().split('·')[0].trim();
  return 'var(--um-' + (['BUILT', 'DECIDED'].includes(w) ? 'green' : ['PARTIAL', 'OPEN', 'OPT-IN'].includes(w) ? 'amber' : w === 'NOT BUILT' ? 'rose'
    : ['PROPOSED', 'AGREED', 'TARGET'].includes(w) ? 'accent' : 'slate') + ')'; };
// wide-glyph / emoji-aware width for monospace UI text (.tab-tx 8px + .14em tracking; .family-title 11px) without altering ASCII Node layouts
const monoSpan = (s, narrow, wide, emo) => {
  const [nc, wc, ec] = spanCounts(String(s ?? ''));
  return [nc * narrow + (wc ? wc * wide : 0) + (ec ? ec * emo : 0), nc + wc + ec];
};
const tabW = t => { const u = String(t ?? '').toUpperCase(), [w, n] = monoSpan(u, 6.4, 10.2, 14.4); return Math.max(w, textW(u, 8) + n * 1.12) + 10; };
const boxTitleW = (s, narrow = 6.7) => Math.max(monoSpan(s, narrow, 12, 17.6)[0], textW(s, 11));
// the tabs on a card's top border, left to right: its badges, else what its kind says (public, external, lane)
const mapTabs = (n, c) => { const b = badgesOf(n); // the text as given: the sheet upper-cases it (#43)
  if (b.length) return b.map((x, i) => ({ text: x.text, fill: toneOf(x), badge: i, w: tabW(x.text) }));
  const t = n.k === 'm-public' ? 'PUBLIC' : n.k === 'm-ext' ? 'EXTERNAL' : n.k === 'm-lane' ? 'LANE' : ''; return t ? [{ text: t, fill: c, w: tabW(t) }] : []; };
const mapNodeW = n => {
  // a compact card (a view's density "compact", not a script card's): a 16 px name (18 emphasised) on two balanced lines once
  // it is wider than 60 px, a 20 px mark, 38 px in and 12 px right; the sub-line and chips take no width (svg.js drops them
  // under a two-line name)
  // (a name whose two lines pass the widest card at that size is measured 3 px smaller, as svg.js then draws it: whole)
  if (n.compact && n.k !== 'm-script') { const wide = px => { const one = textW(n.label, px), two = one > 60 && wrap2(n.label, px, Infinity); return [two ? Math.max(textW(two[0], px), textW(two[1], px)) : one, !!two]; };
    const px = n.emphasis ? 18 : 16, [w3, two] = wide(px), w = two && w3 > 336 ? wide(px - 3)[0] : w3, tabs = badgesOf(n);
    return Math.min(386, Math.max(110, Math.ceil(w + 50),
      tabs.length ? Math.ceil(tabs.reduce((a, b) => a + tabW(b.text), 0) + (tabs.length - 1) * 4 + 120) : 0)); }
  const px = n.emphasis ? 15 : 13, tabs = badgesOf(n);
  const sub = n.sub || n.sublabel || '', chips = (Array.isArray(n.verbs) ? n.verbs : []).reduce((a, v) => a + textW(v, 9.5) + 14, -4); // its chips as svgOf draws them: each verb and 10 px, 4 px apart (#84)
  return Math.min(n.emphasis ? 205 : 386, Math.max(n.emphasis ? 146 : 138,
    Math.ceil(textW(n.label, px) + 70), tabs.length ? Math.ceil(tabs.reduce((a, b) => a + tabW(b.text), 0) + (tabs.length - 1) * 4 + 120) : 0,
    Math.min(386, Math.ceil(Math.max(textW(sub, 10), chips) + 70))));
};

export { WIRES, badgesOf, toneOf, tabW, boxTitleW, mapTabs, mapNodeW };
