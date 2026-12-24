// Enter and Escape typed while an input method composes (Chinese, Japanese, Korean, Vietnamese Telex) belong to the
// input method: Enter picks a candidate, Escape drops the composition. A keydown listener that acts on either key in a
// text field has to leave those alone (event.isComposing, and keyCode 229 for the browsers that report it late), or a
// name is committed half typed. The design audit names such a listener; this reads the sources for the same thing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../src/', import.meta.url);
const files = dir => readdirSync(new URL(dir, root), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? files(`${dir}${e.name}/`) : e.name.endsWith('.js') ? [`${dir}${e.name}`] : []);

// the whole call that starts at `at`, to the bracket that closes it: strings, templates and comments are passed over
const call = (text, at) => {
  let depth = 0;
  for (let i = text.indexOf('(', at); i < text.length; i++) { const c = text[i];
    if (c === '/' && text[i + 1] === '/') { i = text.indexOf('\n', i); continue; }
    if (c === '/' && text[i + 1] === '*') { i = text.indexOf('*/', i) + 1; continue; }
    if (c === "'" || c === '"' || c === '`') { for (i++; text[i] !== c; i++) if (text[i] === '\\') i++; continue; }
    if (c === '(') depth++; else if (c === ')' && !--depth) return text.slice(at, i + 1); }
  throw new Error('a listener with no end');
};

test('a keydown listener that acts on Enter or Escape leaves an input method\'s composition alone', () => {
  const unguarded = [], seen = [];
  for (const f of files('')) {
    const text = readFileSync(new URL(f, root), 'utf8');
    for (let at = text.indexOf("addEventListener('keydown'"); at >= 0; at = text.indexOf("addEventListener('keydown'", at + 1)) {
      const body = call(text, at), where = `${f}:${text.slice(0, at).split('\n').length}`;
      if (!/'Enter'|'Escape'/.test(body)) continue;
      seen.push(where);
      // the page's own listener on the document returns for a key typed in a field (inField) before it acts: nothing composes outside one
      if (/\binField\b\) return;/.test(body)) continue;
      // the type menu's listener acts on the menu's own buttons, and the menu holds no text field
      if (/items\.indexOf\(root\.activeElement\)/.test(body) && /items\[i\]\.click\(\)/.test(body)) continue;
      if (!/\bisComposing\b/.test(body) || !/keyCode\s*[!=]==\s*229/.test(body)) unguarded.push(where);
    }
  }
  for (const f of ['typed/edit.js', 'canvas/edit.js', 'canvas/render.js', 'page/page.js']) assert.ok(seen.some(s => s.startsWith(f + ':')), `${f}: its listener is read`);
  assert.deepEqual(unguarded, []);
});

test('the pause button says its state in its name alone: no aria-pressed beside a name that changes', () => {
  // "Pause" becomes "Play" when the page is paused; with aria-pressed as well a screen reader said "Play, pressed"
  const page = readFileSync(new URL('../src/page/page.js', import.meta.url), 'utf8');
  const button = page.match(/<button class="ibtn" id="m-pause"[^>]*>/);
  const listener = page.split('\n').find(l => l.includes("$('m-pause').addEventListener('click'"));
  assert.ok(button && listener, 'the pause button and its click listener are in src/page/page.js');
  assert.doesNotMatch(button[0], /aria-pressed/);
  assert.doesNotMatch(listener.replace(/\/\*.*?\*\//g, ''), /aria-pressed/);
  assert.match(listener, /paused \? 'Play' : 'Pause'/);
});
