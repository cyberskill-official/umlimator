#!/usr/bin/env node
// WCAG 2.2 AA / AAA contrast & SVG ARIA/keyboard conformance auditor for lib/umlimator-theme.css & src/.
// Zero external dependencies.
import { readFileSync } from 'node:fs';
import { isMain } from './main.mjs';

const ROOT = new URL('../', import.meta.url);

export const EDITORIAL_SKIN_NAMES = [
  'editorial-light',
  'editorial-dark',
  'executive-slide',
  'sketchy-handdrawn',
  'terminal-cli',
  'blueprint-cad',
];

function parseColor(raw, bgRgb = [255, 255, 255]) {
  const s = String(raw || '').trim();
  if (s.startsWith('#')) {
    const h = s.slice(1);
    if (h.length === 3) {
      return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
    }
    if (h.length === 6) {
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
  }
  const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(s);
  if (m) {
    const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
    const a = m[4] != null ? Number(m[4]) : 1;
    return [
      Math.round(r * a + bgRgb[0] * (1 - a)),
      Math.round(g * a + bgRgb[1] * (1 - a)),
      Math.round(b * a + bgRgb[2] * (1 - a)),
    ];
  }
  return null;
}

function luminance([r, g, b]) {
  const ch = v => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

export function contrastRatio(fgRaw, bgRaw) {
  const bg = parseColor(bgRaw);
  if (!bg) return null;
  const fg = parseColor(fgRaw, bg);
  if (!fg) return null;
  const l1 = luminance(fg), l2 = luminance(bg);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

function extractVars(block) {
  const out = {};
  for (const m of block.matchAll(/(--um-[\w-]+)\s*:\s*([^;]+);/g)) {
    out[m[1]] = m[2].trim();
  }
  return out;
}

function resolveVar(vars, name) {
  let v = vars[name];
  for (let i = 0; i < 6 && v && /^var\((--um-[\w-]+)\)$/.test(v); i++) {
    v = vars[v.match(/^var\((--um-[\w-]+)\)$/)[1]];
  }
  return v || null;
}

function blockFor(css, marker) {
  const i = css.indexOf(marker);
  if (i < 0) return '';
  const open = css.indexOf('{', i);
  const close = css.indexOf('}', open);
  return open >= 0 && close >= 0 ? css.slice(open + 1, close) : '';
}

export function auditWcag({ cssPath = 'lib/umlimator-theme.css' } = {}) {
  const css = readFileSync(new URL(cssPath, ROOT), 'utf8');
  const baseLight = extractVars(blockFor(css, ':root, umlimator-map[theme="light"]'));
  const baseDark = { ...baseLight, ...extractVars(blockFor(css, ':root[data-theme="dark"]')) };

  const themes = [
    ['default-light', baseLight],
    ['default-dark', baseDark],
    ...EDITORIAL_SKIN_NAMES.flatMap(skin => {
      const base = { ...baseLight, ...extractVars(blockFor(css, `[data-skin="${skin}"]`)) };
      const lightVars = {
        ...baseLight,
        ...base,
        ...extractVars(blockFor(css, `[data-skin="${skin}"][data-theme="light"]`)),
      };
      const darkVars = {
        ...baseDark,
        ...base,
        ...extractVars(blockFor(css, `[data-skin="${skin}"][data-theme="dark"]`)),
      };
      return [
        [`${skin}:light`, lightVars],
        [`${skin}:dark`, darkVars],
      ];
    }),
  ];

  const failures = [];
  const results = [];

  for (const [name, vars] of themes) {
    const bg = resolveVar(vars, '--um-bg');
    const panel = resolveVar(vars, '--um-panel') || bg;
    const stageBg = resolveVar(vars, '--um-stage-bg') || bg;
    const text = resolveVar(vars, '--um-text');
    const muted = resolveVar(vars, '--um-muted');
    const accent = resolveVar(vars, '--um-accent');

    const textOnBg = contrastRatio(text, bg);
    const textOnPanel = contrastRatio(text, panel);
    const mutedOnBg = contrastRatio(muted, bg);
    const accentOnBg = contrastRatio(accent, bg);
    const accentOnStage = contrastRatio(accent, stageBg);

    const stickyBg = resolveVar(vars, '--um-sticky-yellow');
    const stickyContrast = stickyBg ? contrastRatio(text, stickyBg) : null;
    const addTx = resolveVar(vars, '--um-add-tx');
    const delTx = resolveVar(vars, '--um-del-tx');
    const addContrast = addTx ? contrastRatio(addTx, bg) : null;
    const delContrast = delTx ? contrastRatio(delTx, bg) : null;

    const entry = {
      skin: name,
      textOnBg: Number(textOnBg?.toFixed(2)),
      textOnPanel: Number(textOnPanel?.toFixed(2)),
      mutedOnBg: Number(mutedOnBg?.toFixed(2)),
      accentOnBg: Number(accentOnBg?.toFixed(2)),
      accentOnStage: Number(accentOnStage?.toFixed(2)),
      stickyContrast: stickyContrast != null ? Number(stickyContrast.toFixed(2)) : null,
      aa: textOnBg >= 4.5 && textOnPanel >= 4.5 && mutedOnBg >= 4.5 && accentOnBg >= 3.0 && accentOnStage >= 3.0
        && (stickyContrast == null || stickyContrast >= 4.5)
        && (addContrast == null || addContrast >= 4.5)
        && (delContrast == null || delContrast >= 4.5),
      aaaPrimaryText: textOnBg >= 7.0 && textOnPanel >= 7.0,
    };

    if (!(textOnBg >= 4.5)) failures.push(`${name}: --um-text on --um-bg ${entry.textOnBg}:1 < 4.5:1 (AA)`);
    if (!(textOnPanel >= 4.5)) failures.push(`${name}: --um-text on --um-panel ${entry.textOnPanel}:1 < 4.5:1 (AA)`);
    if (!(textOnBg >= 7.0)) failures.push(`${name}: --um-text on --um-bg ${entry.textOnBg}:1 < 7.0:1 (AAA primary text)`);
    if (!(mutedOnBg >= 4.5)) failures.push(`${name}: --um-muted on --um-bg ${entry.mutedOnBg}:1 < 4.5:1 (AA)`);
    if (!(accentOnBg >= 3.0)) failures.push(`${name}: --um-accent on --um-bg ${entry.accentOnBg}:1 < 3.0:1 (AA UI)`);
    if (!(accentOnStage >= 3.0)) failures.push(`${name}: --um-accent on --um-stage-bg ${entry.accentOnStage}:1 < 3.0:1 (AA UI)`);
    if (stickyContrast != null && !(stickyContrast >= 4.5)) failures.push(`${name}: --um-text on --um-sticky-yellow ${entry.stickyContrast}:1 < 4.5:1 (AA)`);
    if (addContrast != null && !(addContrast >= 4.5)) failures.push(`${name}: --um-add-tx on --um-bg ${addContrast.toFixed(2)}:1 < 4.5:1 (AA)`);
    if (delContrast != null && !(delContrast >= 4.5)) failures.push(`${name}: --um-del-tx on --um-bg ${delContrast.toFixed(2)}:1 < 4.5:1 (AA)`);

    for (const key of ['--um-w-calls', '--um-w-feeds', '--um-w-triggers', '--um-w-guard']) {
      const col = resolveVar(vars, key);
      const r = contrastRatio(col, stageBg);
      if (!(r >= 3.0)) failures.push(`${name}: ${key} on --um-stage-bg ${r?.toFixed(2)}:1 < 3.0:1 (AA graphical)`);
    }

    results.push(entry);
  }

  // Verify SVG ARIA & keyboard focus hooks in src/draw/svg.js and src/canvas/render.js
  const svgSrc = readFileSync(new URL('src/draw/svg.js', ROOT), 'utf8');
  const renderSrc = readFileSync(new URL('src/canvas/render.js', ROOT), 'utf8');
  const hooks = {
    svgRoleImg: /role="img"/.test(svgSrc),
    svgAriaLabel: /aria-label=/.test(svgSrc),
    svgTabindex: /tabindex=/.test(svgSrc),
    liveRegion: /aria-live="polite"/.test(renderSrc),
    keyboardNav: /ArrowRight|ArrowLeft|Enter|Escape/.test(renderSrc),
  };
  for (const [hook, ok] of Object.entries(hooks)) {
    if (!ok) failures.push(`missing accessibility hook: ${hook}`);
  }

  return { ok: failures.length === 0, results, hooks, failures };
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const report = auditWcag();
  if (args.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    for (const r of report.results) {
      console.log(`${r.skin.padEnd(20)} text=${r.textOnBg}:1 (AAA:${r.aaaPrimaryText}) muted=${r.mutedOnBg}:1 accent=${r.accentOnBg}:1 AA=${r.aa}`);
    }
    console.log('a11y hooks:', JSON.stringify(report.hooks));
    if (!report.ok) {
      for (const f of report.failures) console.error('FAIL:', f);
    }
  }
  process.exit(report.ok ? 0 : 1);
}
