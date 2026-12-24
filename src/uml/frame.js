import { esc, fit, textW, widest } from '../core/text.js';
import { SHAPE, r2, accentRing } from '../draw/shapes.js';
import { brLines } from '../typed/draw.js'; // SHAPE.classifier, the lifeline's head too
import { TA } from '../layout/timeaxis.js';

/* ---------- frames and lifelines (work package 3.2, notes/stage-3.md §4.2) ----------
   The shapes a time-axis view draws as nodes, so the canvas selects, names and focuses them as it does any node:
   - lifeline: the classifier with no compartment ("name : Type", «actor» over it), and inside its group a transparent strip
     24 px wide down its stem (n.stem: layoutTimeAxis's stem), cut at the stem's gaps, so a click on the stem lands on the
     lifeline and one on a message, its arrowhead or a loop lands on the message (S3);
   - frame: a combined fragment's pentagon tag (n.label, the operator) and a transparent outline to hit;
   - operand: its guard, "[label]", at (n.gx, n.gy), or "[guard]" where the type gives the label broken in rows (n.guard);
   - use: an interaction use's "ref" tag and its name, centred (or about n.nx), over a transparent box to hit.
   Outlines, dividers and a use's box are not the nodes': frame() draws them, in the type's `under` layer, before the bars.
   A tag's text sits on the tag. A guard and a use's name are drawn with a halo in the stage's colour (FR_HALO), not on a
   backing: a backing blotted out the activation bar or the stem under it, where a halo breaks their line only round the
   letters, and the type moves both clear of bars and stems where there is room (sequence.js sqClear). The sizes these draw
   are tagSize(), guardSize() and useSize(), which the type measures with and gives layoutTimeAxis. Only lib/umlimator-all.js
   holds this file. */

const FR = { tag: 11, guard: 10.5, name: 11, tagH: 17, guardH: 14, cut: 5, lh: 13 }; // font sizes; the tag's and the guard's height; the tag's cut corner; each line more
const FR_LINE = 'var(--um-muted)'; // 3:1 or more on the stage in both themes, as a typed view's lines (1.11)
// a text the author broke (a Mermaid <br>, F2's Shift+Enter) is a line each, every size grown by its lines (audit 22)
const frWide = (t, px) => widest(brLines(t), l => textW(l, px)), frMore = t => (brLines(t).length - 1) * FR.lh;
const tagSize = t => ({ w: Math.ceil(frWide(t, FR.tag) + 14), h: FR.tagH + frMore(t) });
const guardSize = t => (t == null || t === '' ? { w: 0, h: 0 } : { w: Math.ceil(frWide(`[${t}]`, FR.guard) + 6), h: FR.guardH + frMore(t) });
const useSize = t => ({ w: Math.ceil(2 * (tagSize('ref').w + TA.gx) + frWide(t, FR.name) + 6), h: 2 * FR.tagH + 4 + frMore(t) });
const FR_HALO = ';paint-order:stroke;stroke:var(--um-stage-bg);stroke-width:3px;stroke-linejoin:round';
const frText = (x, y, t, px, w = 600, a = 'start', halo = false) => `<text x="${r2(x)}" y="${r2(y)}" text-anchor="${a}" fill="var(--um-text)" style="font:${w} ${px}px var(--um-sans, sans-serif)${halo ? FR_HALO : ''}">${esc(t)}</text>`;
// a text a line each, the first at y, each cut to max
const frLines = (x, y, t, px, max, w, a, halo) => brLines(t).map((l, i) => frText(x, y + i * FR.lh, fit(l, px, max), px, w, a, halo)).join('');

// UML's frame without its tag: the outline and a dashed divider at each y, for the `under` layer. Stage 4's inline
// interactions, state regions and partitions draw theirs with it too
function frame(x, y, w, h, dividers = []) {
  return `<g class="frame-box"><rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" fill="none" stroke="${FR_LINE}" stroke-width="1.2"/>`
    + dividers.map(d => `<path d="M${r2(x)} ${r2(d)}H${r2(x + w)}" stroke="${FR_LINE}" stroke-width="1.2" stroke-dasharray="5 4"/>`).join('') + '</g>';
}
// the pentagon tag at a frame's top left corner, max: the room it may take (its text is cut to it)
function frameTag(x, y, t, max = Infinity) {
  const s = tagSize(t), w = Math.min(s.w, max), h = s.h;
  return `<path d="M${r2(x)} ${r2(y)}H${r2(x + w)}V${r2(y + h - FR.cut)}L${r2(x + w - FR.cut)} ${r2(y + h)}H${r2(x)}Z" class="n-body f-tag n-accent" fill="var(--um-stage-bg)" stroke="${FR_LINE}"/>`
    + frLines(x + 6, y + 12.5, t, FR.tag, w - 12);
}
const frameNode = (n, shape, said, inner) => `<g class="node ${shape}" data-id="${esc(n.id)}" data-shape="${shape}" tabindex="-1" role="img" aria-label="${esc(n.aria || said)}">${inner}</g>`;

SHAPE.lifeline = {
  size: n => SHAPE.classifier.size({ ...n, compartments: [] }),
  draw(n, c, f) {
    const one = y => SHAPE.classifier.draw({ ...n, y, compartments: [], type: n.type || 'uml.Lifeline' }, c, f), head = one(n.y), S = n.stem, cuts = [];
    // a head again at each later create's row (n.again: its tops; audit 16), over the stem, inside this lifeline's group
    const again = (Array.isArray(n.again) ? n.again : []).map(y => one(y).replace(/^<g [^>]*>|<\/g>$/g, '').replace(/ data-o="[^"]*"/g, '')).join('');
    if (S) { let at = S.y1; [...(S.gaps || []), { y1: S.y2, y2: S.y2 }].forEach(g => { if (g.y1 > at) cuts.push(`M${r2(S.x)} ${r2(at)}V${r2(g.y1)}`); at = Math.max(at, g.y2); }); }
    const strip = cuts.length ? `<path d="${cuts.join('')}" class="ll-hit" fill="none" stroke="transparent" stroke-width="${2 * TA.hit}"/>` : '';
    // the classifier's group, named a lifeline, with the strip inside it
    return head.replace('class="node classifier"', 'class="node lifeline"').replace('data-shape="classifier"', 'data-shape="lifeline"')
      .replace(/aria-label="[^"]*"/, m => (n.aria ? `aria-label="${esc(n.aria)}"` : m)).replace(/<\/g>$/, () => again + strip + '</g>');
  },
};
SHAPE.frame = {
  draw: n => frameNode(n, 'frame', `Combined fragment ${n.label ?? ''}`, `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" class="f-hit" fill="none" stroke="transparent" stroke-width="8"/>${frameTag(n.x, n.y, String(n.label ?? ''), n.w)}`),
};
SHAPE.operand = {
  draw(n) { const lab = n.guard ?? n.label, t = lab == null || lab === '' ? '' : `[${lab}]`, s = guardSize(lab), w = Math.min(s.w, n.x + n.w - n.gx - 2); // guard: the label on the rows the type broke it in (sequence.js sqGuards)
    const gw = r2(Math.max(w, 24)), gh = Math.max(FR.guardH, s.h); // the guard's box: to hit, and its accent (no rule over it: UML draws none)
    return frameNode(n, 'operand', `Operand ${n.label ?? ''}`, `<rect x="${r2(n.gx)}" y="${r2(n.gy)}" width="${gw}" height="${gh}" class="f-guard" fill="transparent"/>`
      + accentRing(`M${r2(n.gx)} ${r2(n.gy)}h${gw}v${gh}h${-gw}Z`, FR_LINE)
      + (t ? frLines(n.gx + 3, n.gy + 10.5, t, FR.guard, w - 6, 500, 'start', true) : '')); },
};
SHAPE.use = {
  draw(n) { const t = String(n.label ?? ''), cx = n.nx ?? n.x + n.w / 2, cy = n.y + n.h / 2, room = n.w - 2 * (tagSize('ref').w + TA.gx), nw = Math.min(frWide(t, FR.name), room), m = frMore(t);
    return frameNode(n, 'use', `Interaction use ${t}`, `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" class="f-hit" fill="transparent"/>${frameTag(n.x, n.y, 'ref')}`
      + `<rect x="${r2(cx - nw / 2 - 3)}" y="${r2(cy - 8 - m / 2)}" width="${r2(nw + 6)}" height="${16 + m}" class="f-name" fill="transparent"/>${frLines(cx, cy + 4 - m / 2, t, FR.name, room, 600, 'middle', true)}`); },
};

export { frame, frameTag, tagSize, guardSize, useSize, frLines, frWide, FR };
