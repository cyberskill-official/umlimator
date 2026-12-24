#!/usr/bin/env python3
"""umlimator: layered, animated architecture maps, built on super-board's /visual renderer (MIT).

  umlimator.py render MODEL.json --out PAGE.html [--no-check] [--docs HREF] [--no-stamp]   # interactive drill-down page (one self-contained file);
                                                       # --docs: a "Back to Docs" link in its header to HREF; --no-stamp: no time
                                                       # in the page (SOURCE_DATE_EPOCH, when set, is the time it records)
  umlimator.py stills PAGE.html --out DIR [--views a,b] [--scale 2] [--theme light|dark] [--reader]   # each view as DIR/<view>.svg and .png;
                                                       # --reader: no CHECK tab and no drill-down pill (pictures for documents)
  umlimator.py check PAGE.html [--views a,pic-*] [--expand] [--ignore right-to-left] [--timeout 600]   # the layout check, on chosen views only;
                                                       # it exits 1 on a rule the model breaks (rules)
  render, check, stills and pdf say each problem validate() finds in the model on stderr (and in their JSON report but
  stills'), each with its fix; --strict makes any of them exit 1. Without it render exits 1 for a model it cannot draw
  (no page is written), and 0 for one it draws, a diagram type's broken rule included; it also exits 1, with the page
  written, when the page draws cards on top of each other or its layout check did not complete
  umlimator.py diff BEFORE.json AFTER.json --out PAGE.html [--stills DIR] [--no-stable]   # what changed, marked on one map, and in words
  umlimator.py diff --base REF --out DIR [--models 'docs/*.json'] [--no-stable]   # every model changed since a git ref (a pull request)
  umlimator.py drift MODEL.json OBSERVED.json --out PAGE.html [--match MATCH.json] [--stills DIR]   # drawn vs. traffic seen
  umlimator.py trace MODEL.json TRACE.json --view ID --out OUT.json [--match MATCH.json] [--title T] [--diagram uml.sequence]   # a trace (OTLP JSON) kept as a numbered view, or as a UML sequence diagram
  umlimator.py timelapse MODEL.json --out PAGE.html [--limit 30]   # the model's versions in git history, on a slider
  umlimator.py record PAGE.html --story ID --out STORY.png [--size 1160x740] [--scale 1] [--theme light|dark]   # a story as an animated PNG
  umlimator.py import FILE --out MODEL.json [--format structurizr|plantuml|mermaid|compose|kubernetes|structurizr-json|dbml|bpmn] [--typed] [--moddle DIR] [--arrange]   # a diagram you have, as a model
  umlimator.py export MODEL.json --out FILE.bpmn [--view ID] [--format bpmn] [--moddle DIR]   # a model's BPMN, as BPMN XML
  umlimator.py pdf PAGE.html --out MAP.pdf [--views a,b] [--theme light|dark] [--paper a4|letter]   # one PDF: a cover with the contents,
                                                       # each view with its legend and tables of its cards, lines and boxes, the rules
  umlimator.py mcp MODEL.json [--port 7391]   # an MCP server over stdio: an AI assistant reads the model and drives its page

MODEL.json is the map model in engine/references/schema.md (nodes, edges, views), plus umlimator's `badge` field on a
node (PROPOSED, TARGET, OFF ...). `stills` needs Google Chrome or Chromium; the PNGs are what a document that cannot
run the page (a wiki such as Confluence) shows. `diff`, `drift`, `trace` and `mcp` run the module's own functions in Node,
and so does `import` of a Mermaid classDiagram, sequenceDiagram, stateDiagram, erDiagram, requirementDiagram or mindmap, a
flowchart with --typed, a Structurizr JSON workspace or DBML (their readers are the module's, in src/readers/; DBML's
needs @dbml/core, which umlimator never installs).
BPMN XML is read and written by the module's adapter in Node through bpmn-moddle, which umlimator never installs: `npm
install bpmn-moddle@10.3.1` in the working folder, or name its folder with --moddle or UMLIMATOR_BPMN_MODDLE.
"""
import argparse, atexit, base64, contextlib, datetime, hashlib, html, inspect, io, itertools, json, math, os, re, shutil, signal, struct, subprocess, sys, tempfile, threading, urllib.parse, urllib.request, zipfile, zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
VISUAL = HERE / "engine" / "scripts" / "visual.py"
LIB = HERE / "lib" / "umlimator-all.js"        # the module with every diagram family, in one file with no imports (built: tools/build.mjs)
THEME = HERE / "lib" / "umlimator-theme.css"   # its default palette and fonts (--um-* variables)
PAGE = HERE / "engine" / "assets" / "template.html"  # the page around it; visual.py fills in the model


# C0 and C1 controls, but tab and newline; and the bidi marks, embeddings, overrides and isolates (U+061C, U+200E, U+200F,
# U+202A to U+202E, U+2066 to U+2069), which reorder what the terminal shows of the rest of the line (audit 27); and the
# line and paragraph separators (U+2028, U+2029), which a reader of the log may take for a line end
CONTROLS = re.compile("[\x00-\x08\x0b-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]")


def as_json(x, **how):
    """A report as JSON for stdout. In a job's log the runner reads ##[command] wherever it stands in a line, and a report
    holds a model's ids and labels: one # of each ##[ is written as JSON's own escape, so no line of the report starts a
    command and what reads the report back gets the text as it was."""
    return json.dumps(x, **how).replace("##[", "#\\u0023[")


def no_commands(text):
    """Text for stdout that holds a model's labels (a diagnosis in Markdown, made for a file or a comment): as stderr is
    written, but for the three marks of direction a right-to-left label needs beside Latin words (U+200E, U+200F, U+061C),
    which are the label's own here. Every other control is written as an escape, as on stderr: an escape sequence would
    reach the terminal, and an override, an embedding or an isolate of direction can show a line as another one. Each ##[
    is written # #[, and a line's leading :: is written : : (a line ends at a line feed here, a carriage return being
    escaped, and is trimmed of white space first, as the runner trims it)."""
    text = CONTROLS.sub(lambda c: c[0] if c[0] in "\u200e\u200f\u061c" else f"\\x{ord(c[0]):02x}" if ord(c[0]) < 0x100 else f"\\u{ord(c[0]):04x}", text)
    return re.sub(r"(^|[\r\n])(\s*)::", r"\1\2: :", text.replace("##[", "# #["))


def same_file(x, y):
    """Whether two names are one file: by what they resolve to, or by the file itself (another case, a hard link). A name
    that cannot be resolved (a loop of links raises before Python 3.13) or that the file system cannot hold is no file."""
    try:
        return Path(x).resolve() == Path(y).resolve() or os.path.exists(x) and os.path.exists(y) and os.path.samefile(x, y)
    except (OSError, RuntimeError, ValueError):
        return False


class Terminal:
    """stderr with each control character written as \\xNN, and each bidi control as \\uNNNN: every line the CLI says
    there (an importer's or a reader's report, which quote the source; a file name; a child's own error) may hold a
    hostile file's text, and its escape sequences would clear the reader's screen, retitle the window, draw a disguised
    link or set the clipboard (audit 26), and its bidi overrides would show the rest of the line reversed (audit 27).
    In a job's log a line that starts with :: is a workflow command, after any white space the runner trims (a tab, a
    no-break or an ideographic space: every kind), and so is ##[command] wherever it stands: a file name or a model's
    text with a line end in it would start one (an annotation on any file, or the end of every later one), so a line's
    leading :: is written apart (: :) and each ##[ as # #[, also where two writes cut one in two, and a line or paragraph
    separator is written as \\uNNNN. The commands this CLI means (the evidence check's annotations) are written to the
    stream's own bytes, past this."""
    def __init__(self, to):
        self.to = to
        self.head = ""  # the line being written, so far: "" (nothing but white space), ":" (white space and one colon), or None (more)
        self.tail = ""  # the last two characters written: a ##[ may come in two writes

    def write(self, s):
        text = CONTROLS.sub(lambda c: f"\\x{ord(c[0]):02x}" if ord(c[0]) < 0x100 else f"\\u{ord(c[0]):04x}", s).replace("##[", "# #[")
        if "##[" in self.tail + text[:2]:
            text = " " + text
        lines = text.split("\n")
        for i, line in enumerate(lines):
            if i:
                self.head = ""
            if self.head == "":
                rest = line.lstrip()  # every white space, as the runner trims
                if rest.startswith("::"):
                    lines[i] = line[:len(line) - len(rest)] + ": :" + rest[2:]
                self.head = "" if not rest else ":" if rest == ":" else None
            elif self.head == ":" and line:
                if line.startswith(":"):
                    lines[i] = " " + line
                self.head = None
        text = "\n".join(lines)
        self.tail = (self.tail + text)[-2:]
        self.to.write(text)
        return len(s)

    def flush(self):
        self.to.flush()

    def __getattr__(self, name):  # fileno, isatty, encoding: the stream's own
        return getattr(self.to, name)


PACK_FOR_TYPE = {
    "map": None, "er": "uml", "flowchart": "uml", "dfd": "uml", "mindmap": "uml",
    "bpmn": "bpmn", "gcp": "cloud", "azure": "cloud", "aws": "cloud",
    "ed.timeline": "sysml2", "ed.fishbone": "sysml2", "ed.freeform": "sysml2",
    "sysml.v2": "sysml2", "editorial": "sysml2",
    "strat.causal-loop": "strategy", "strat.venn": "strategy",
    "strat.pyramid": "strategy", "strat.funnel": "strategy",
    "strat.loop-venn-pyramid": "strategy",
    # Phase 4 overrides
    "ai.eval-chart": "ai",
    "ed.concept-map": "org",
    "ed.argument-map": "org",
    "infra.floorplan": "cloudext",
    "chart.ridgeline": "charts2",
    "chart.upset": "charts2",
    "chart.calendar": "charts2",
    "chart.candlestick": "charts2",
    "chart.parallel": "charts2",
    "chart.marimekko": "charts2",
    "chart.alluvial": "charts2",
    "chart.forest": "charts2",
    "chart.hexmap": "charts2",
}
PACK_BY_PREFIX = {
    "uml": "uml", "sysml": "sysml", "c4": "c4", "ea": "ea", "sec": "sec", "infra": "sec",
    "data": "data", "chart": "charts", "ops": "ops", "strat": "strategy", "org": "org",
    "tech": "tech", "sci": "sci", "ed": "sysml2",
    # Phase 4
    "ai": "ai", "fin": "fin", "sysml2": "sysml2", "sys": "sysml2",
    "cloud": "cloudext", "devops": "devops", "dist": "devops", "rel": "sec",
    "lean": "proc", "proc": "proc", "ux": "ux", "cs": "cs", "hw": "hw",
    "ind": "hw", "math": "sci",
}
PACK_DEPS = {"sysml": ["uml"], "c4": ["uml"], "bpmn": ["uml"], "cloud": ["uml"]}
ALL_PACK_ORDER = [
    "uml", "sysml", "c4", "bpmn", "cloud",
    "ea", "sec", "data", "charts", "ops", "strategy", "org", "tech", "sci", "sysml2",
    "ai", "fin", "cloudext", "devops", "proc", "charts2", "ux", "cs", "hw",
]
EDITORIAL_SKINS = ("editorial-light", "editorial-dark", "executive-slide", "sketchy-handdrawn", "terminal-cli", "blueprint-cad")
_CHUNK_IMPORT_RE = re.compile(r"""import\s*\{[^}]*\}\s*from\s*['"](?:\.\.?/)*(?:umlimator-[^'"]+|(?:packs/)?(?:_typed|uml))\.js['"]\s*;?""")
_CHUNK_EXPORT_RE = re.compile(r"""\s*export\s*(?:\{[^}]*\}|const\s+pack\s*=\s*"[^"]+")\s*;?\s*$""")


def is_typed_sv(d):
    sv = d.get("schemaVersion") if isinstance(d, dict) else None
    return isinstance(sv, (int, float)) and not isinstance(sv, bool) and sv in (2, 3)


def _strip_chunk(code):
    return _CHUNK_EXPORT_RE.sub("", _CHUNK_IMPORT_RE.sub("", code))


def _needed_packs(model_data, all_packs=False):
    if all_packs:
        return list(ALL_PACK_ORDER)
    if not isinstance(model_data, dict) or not is_typed_sv(model_data):
        return []
    wanted = []
    seen = set()
    def add_pack(pk):
        if not pk or pk in seen:
            return
        for dep in PACK_DEPS.get(pk, ()):
            add_pack(dep)
        if pk not in seen:
            seen.add(pk)
            wanted.append(pk)
    for v in model_data.get("views") or []:
        if not isinstance(v, dict):
            continue
        diag = v.get("diagram")
        if not isinstance(diag, str) or not diag.strip() or diag == "map":
            continue
        key = diag.strip()
        pk = PACK_FOR_TYPE.get(key) if key in PACK_FOR_TYPE else PACK_BY_PREFIX.get(key.split(".", 1)[0])
        if pk:
            add_pack(pk)
    return wanted


def inline_lib_for_model(model_data=None, all_packs=False):
    """Assemble an offline, zero-import ESM module string for <script type="module"> in file:// standalone pages,
    inlining core + subsystem chunks + only the lib/packs/*.js required by model_data (or all packs), with clean
    fallback to lib/umlimator-all.js when split chunks are absent."""
    lib_dir = HERE / "lib"
    chunks = ["umlimator-core.min.js", "umlimator-layout.min.js", "umlimator-map.min.js",
              "umlimator-analysis.min.js", "umlimator-canvas.min.js", "umlimator-page.min.js"]
    if not all((lib_dir / c).is_file() for c in chunks):
        return LIB.read_text(encoding="utf-8")
    packs_needed = _needed_packs(model_data, all_packs=all_packs)
    if packs_needed:
        if not (lib_dir / "packs" / "_typed.js").is_file() or not all((lib_dir / "packs" / f"{pk}.js").is_file() for pk in packs_needed):
            return LIB.read_text(encoding="utf-8")
    core_code = re.sub(r"\s*export\s*\{[^}]*\}\s*;?\s*$", "", (lib_dir / "umlimator-core.min.js").read_text(encoding="utf-8"))
    parts = []
    if LIB.is_file():
        all_txt = LIB.read_text(encoding="utf-8")
        banner = re.match(r"^\s*(/\*(?!\!)[\s\S]*?\*/)", all_txt)
        if banner and banner.group(1) not in core_code:
            parts.append(banner.group(1))
    parts.append(core_code)
    parts.append("const _layout = (() => {" + _strip_chunk((lib_dir / "umlimator-layout.min.js").read_text(encoding="utf-8")) + "\nreturn _layout;})(); const { layoutGraph } = _layout;")
    parts.append("const { boxHolds, elementCount } = (() => {" + _strip_chunk((lib_dir / "umlimator-map.min.js").read_text(encoding="utf-8")) + "\nreturn { boxHolds, elementCount };})();")
    parts.append("const _analysis = (() => {" + _strip_chunk((lib_dir / "umlimator-analysis.min.js").read_text(encoding="utf-8")) + "\nreturn _analysis;})(); const { rules, diagnose, splitView, diagnosisOverlayProvider } = _analysis;")
    parts.append("const _canvas = (() => {" + _strip_chunk((lib_dir / "umlimator-canvas.min.js").read_text(encoding="utf-8")) + "\nreturn _canvas;})(); const { Camera, sheet } = _canvas;")
    parts.append("const { mountPage, printDoc, tablesOf, wordOf } = (() => {" + _strip_chunk((lib_dir / "umlimator-page.min.js").read_text(encoding="utf-8")) + "\nreturn { mountPage, printDoc, tablesOf, wordOf };})();")
    if packs_needed:
        parts.append("const _typed = (() => {" + _strip_chunk((lib_dir / "packs" / "_typed.js").read_text(encoding="utf-8")) + "\nreturn _typed;})();")
        for pk in packs_needed:
            pcode = _strip_chunk((lib_dir / "packs" / f"{pk}.js").read_text(encoding="utf-8"))
            if pk == "uml":
                parts.append("const _uml = (() => {" + pcode + "\nreturn _uml;})();")
            else:
                parts.append("(() => {" + pcode + "})();")
    parts.append("export function render(c, m, o) { return _canvas.render(c, m, o); }")
    return "\n".join(parts)


def visual_cmd(tmp, *args, docs=None, model_data=None, all_packs=False, brand_css=None, skin=None):
    """The command that runs visual.py (unmodified, super-board's) on the page with offline modular chunks inlined:
    one self-contained HTML file that works 100% over file://. visual.py writes pages from its TEMPLATE path, so it runs
    with TEMPLATE pointed at that page, written into the directory `tmp`. docs: the href of render's "Back to Docs" link, or None."""
    page = Path(tmp) / "template.html"
    theme_txt = THEME.read_text(encoding="utf-8") + (brand_css or "")
    lib_txt = inline_lib_for_model(model_data, all_packs=all_packs) if (model_data is not None or all_packs) else LIB.read_text(encoding="utf-8")
    fill = {"/*__UMLIMATOR_THEME__*/": theme_txt,
            "/*__UMLIMATOR_LIB__*/": lib_txt,
            **({"/*__UMLIMATOR_DOCS__*/null": script_json(docs)} if docs is not None else {})}
    tpl = PAGE.read_text(encoding="utf-8")
    if skin:
        tpl = tpl.replace('<html lang="en">', f'<html lang="en" data-skin="{html.escape(skin, quote=True)}">', 1)
    page.write_text(re.sub("|".join(map(re.escape, fill)), lambda x: fill.pop(x.group(0), x.group(0)), tpl), encoding="utf-8")
    run = ("import importlib.util, pathlib, sys\n"
           "def load(name, path): s = importlib.util.spec_from_file_location(name, path); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m\n"
           "v, u = load('visual', sys.argv[1]), load('umlimator', sys.argv[2]); v.TEMPLATE = pathlib.Path(sys.argv[3])\n"
           "check = v.validate_map; v.validate_map = lambda d: u.not_objects(d) or check(u.upstream_view(d))\n"
           "v.write_page = lambda out, data: u.write_page(v, out, data); v.subprocess.run = u.soft_git(v.subprocess.run)\n"
           "e = v.embed_avatars; v.embed_avatars = lambda d: u.avatars(e, d)\n"
           "el = v.embed_logos; v.embed_logos = lambda d, base: u.logos(el, d, base)\n"
           "pl = v.page_layouts; v.page_layouts = lambda page: u.bake(pl, page)\n"
           # the check's screenshots (two to four Chrome starts) are read by nothing: render reports the check's findings only
           "ch = v.chrome; v.chrome = lambda b, *x, **k: '' if any(s.startswith('--screenshot=') for s in x) else ch(b, *x, **k)\n"
           # the engine's own lookup takes a file named chromium in the working folder for a browser, and gives its bare name
           "v.find_chrome = u.engine_chrome\n"
           "sys.argv = [sys.argv[1]] + sys.argv[4:]; v.main()")
    # -I: no folder of the caller's on sys.path, so a base64.py where it runs (a mapped repository, a pull request) never loads
    return [sys.executable, "-I", "-c", run, str(VISUAL), str(Path(__file__).resolve()), str(page), *args]


# a GitHub login: letters, digits and single hyphens inside, at most 39 (audit 40)
LOGIN = re.compile(r"[A-Za-z0-9](?:-?[A-Za-z0-9]){0,38}")
DATA_IMAGE = re.compile(r"data:image/[\w.+-]+[;,]", re.I | re.A)


def avatars(embed, d):
    """upstream's embed_avatars (`embed`), which makes its cache folder in the home folder on every render: only for a model
    with an author whose picture is not inlined yet, and a cache it cannot make (a read-only home on a CI runner or in a
    container) leaves the authors' initials, said in one line; it ended the render in a traceback (audit 26). An author whose
    key is no GitHub login is given no picture, as if none were found (audit 40): a name too long for a file ended the call
    for every author after it, and a '?', '/' or '#' fetched another address on github.com."""
    who = d.get("authors")
    if not isinstance(who, dict):
        return 0
    real = {k: x for k, x in who.items() if isinstance(k, str) and LOGIN.fullmatch(k)
            and isinstance(x, dict) and not str(x.get("avatar", "")).lower().startswith("data:")}
    if not real:
        return 0
    d["authors"] = real  # the same author objects, which embed fills in; then the whole table again, in its order
    try:
        return embed(d)
    except OSError as e:
        print(f"cannot keep the authors' pictures in {Path.home() / '.cache' / 'visual' / 'avatars'} ({e.strerror or e}): the page draws their initials",
              file=sys.stderr)
        return 0
    finally:
        d["authors"] = who


def logos(embed, d, base):
    """upstream's embed_logos (`embed`), but a data: URI in any case (DATA:IMAGE/...) stays as written: upstream checks
    startswith('data:') case-sensitively and calls is_file() on it, raising OSError File name too long on a realistic
    inlined image (audit 98 [20])."""
    views = d.get("views") if isinstance(d, dict) else None
    if not isinstance(views, list):
        return 0
    kept_views, saved_intakes = [], []
    for v in views:
        if not isinstance(v, dict) or not isinstance(intake := v.get("intake"), list):
            continue
        todo = [src for src in intake if isinstance(src, dict)
                and isinstance(logo := src.get("logo"), str) and logo
                and not logo.lower().startswith("data:")]
        if todo:
            saved_intakes.append((v, intake))
            v["intake"] = todo
            kept_views.append(v)
    if not kept_views:
        return 0
    before = {id(src): src["logo"] for v in kept_views for src in v["intake"]}
    d["views"] = kept_views
    try:
        return embed(d, base)
    except (OSError, ValueError):
        n, seen = 0, set()
        for v in kept_views:
            for src in list(v["intake"]):
                sid = id(src)
                if sid in seen:
                    continue
                seen.add(sid)
                if src.get("logo") != before[sid]:
                    n += 1
                    continue
                v["intake"] = [src]
                d["views"] = [v]
                try:
                    n += embed(d, base)
                except (OSError, ValueError):
                    pass
        return n
    finally:
        for v, intake in saved_intakes:
            v["intake"] = intake
        d["views"] = views


# the page's own bake (engine/assets/template.html, mapAudit with &optimize=1) run in Node on the same lib chunks the page
# inlines: mapContext with no measure is the font-independent estimate, so it is the layout Chrome bakes, without starting Chrome
BAKE = """import fs from 'node:fs';
import { Worker } from 'node:worker_threads';
const [page, lib, ...packs] = process.argv.slice(1);
const t = fs.readFileSync(page, 'utf8'), m = /<script id="visual-data" type="application\\/json">([\\s\\S]*?)<\\/script>/.exec(t);
const D = JSON.parse(m[1]) || {};
for (const c of ['core', 'layout', 'map', 'analysis', 'canvas', 'page']) await import(new URL(`umlimator-${c}.min.js`, lib));
if (packs.length) await import(new URL('packs/_typed.js', lib));
for (const p of packs) await import(new URL(`packs/${p}.js`, lib));
const { mapContext } = await import(new URL('umlimator-map.min.js', lib));
const approx = mapContext(D, { kinds: true, images: 'local' }), layouts = {};
const typed = id => { const v = D.schemaVersion === 2 && (D.views || []).find(x => x && x.id === id); return !!v && v.diagram != null && v.diagram !== 'map'; };
const ids = approx.views.filter(v => !v.layout && !typed(v.id) && !approx.planOf(v.id).hub).map(v => v.id), n = ids.length;
// a worker lays out each view's first way in full and scores it (startScore) while the search runs here; optimize takes
// that score when the worker's first way is this one's (the same hash), else, or when the worker fails, scores it itself
const sab = new SharedArrayBuffer(16 * Math.max(1, n)), done = new Int32Array(sab, 0, n), hash = new Int32Array(sab, 4 * n, n), score = new Float64Array(sab, 8 * n, n);
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return h | 0; };
const work = n > 0 && new Worker(`const { workerData: w } = require('node:worker_threads'), L = new URL(w.lib);
  const done = new Int32Array(w.sab, 0, w.ids.length), hash = new Int32Array(w.sab, 4 * w.ids.length, w.ids.length), score = new Float64Array(w.sab, 8 * w.ids.length, w.ids.length);
  const fnv = ${fnv.toString()}, end = (i, k) => { Atomics.store(done, i, k); Atomics.notify(done, i); };
  (async () => { try { for (const c of ['core', 'layout', 'map', 'analysis', 'canvas', 'page']) await import(new URL('umlimator-' + c + '.min.js', L));
    if (w.packs.length) await import(new URL('packs/_typed.js', L)); for (const p of w.packs) await import(new URL('packs/' + p + '.js', L));
    const ctx = (await import(new URL('umlimator-map.min.js', L))).mapContext(w.D, { kinds: true, images: 'local' });
    w.ids.forEach((id, i) => { try { const r = ctx.startScore(id); score[i] = r.score; hash[i] = fnv(r.start); end(i, 1); } catch { end(i, 2); } });
  } catch { w.ids.forEach((_, i) => { if (!Atomics.load(done, i)) end(i, 2); }); } })();`, { eval: true, execArgv: [], workerData: { D, lib, packs, ids, sab } }); // execArgv: not this run's --input-type=module (the source is a script)
if (work) { work.unref(); work.on('error', () => {}); }
const given = i => s => { if (!work || Atomics.wait(done, i, 0, 120000) === 'timed-out' || Atomics.load(done, i) !== 1 || hash[i] !== fnv(s)) return undefined; return score[i]; };
ids.forEach((id, i) => { layouts[id] = approx.optimize(id, undefined, { startScore: given(i) }).pos; });
process.stdout.write(JSON.stringify(layouts), () => process.exit(0)); // not waiting on a worker still laying out
"""


def bake(chrome_bake, page):
    """upstream's page_layouts (`chrome_bake`, which loads the page in headless Chrome with #check=1&optimize=1 and also
    audits every view, about a second before any work), as the page's own search in Node: the same code on the same model.
    No Node, or a split lib missing, or a Node run that fails: upstream's Chrome bake, as before."""
    node, lib = node_bin(), HERE / "lib"
    chunks = [lib / f"umlimator-{c}.min.js" for c in ("core", "layout", "map", "analysis", "canvas", "page")]
    if node and all(c.is_file() for c in chunks):
        data = DATA.search(Path(page).read_text(encoding="utf-8"))
        packs = _needed_packs(json.loads(data.group(1))) if data else []
        if data and all((lib / "packs" / f"{p}.js").is_file() for p in (["_typed", *packs] if packs else [])):
            r = run([node, "--input-type=module", "-e", BAKE, str(page), lib.as_uri() + "/", *packs])
            if r.returncode == 0:
                with contextlib.suppress(ValueError):
                    return json.loads(r.stdout)
    return chrome_bake(page)


def stamp(none=False):
    """The page's meta.generated: the time now to the minute, as the engine writes it; SOURCE_DATE_EPOCH's time in UTC when it is
    set (reproducible-builds.org), so a build of the same model gives the same bytes; "" (none at all) for --no-stamp."""
    if none:
        return ""
    if (epoch := os.environ.get("SOURCE_DATE_EPOCH")) is None:
        return datetime.datetime.now().isoformat(timespec="minutes")
    if not re.fullmatch(r"[0-9]+", epoch.strip()):
        sys.exit(f"SOURCE_DATE_EPOCH {epoch!r} is not a whole number of seconds since 1970-01-01 UTC")
    try:
        return datetime.datetime.fromtimestamp(int(epoch), datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M")
    except (OverflowError, OSError, ValueError):
        sys.exit(f"SOURCE_DATE_EPOCH {epoch!r} is out of range")


def script_json(x):
    """`x` as JSON to sit in a <script> block: every '<' escaped (the same value), so text such as '<!--' then '<script'
    in a label never opens a state where the block's own </script> no longer closes it (audit 8)."""
    return json.dumps(x, ensure_ascii=False).replace("<", "\\u003c")


def write_page(v, out, data):
    """upstream's write_page (visual.py `v`), with the model and the title filled in one pass: upstream fills the title after
    the model is in, so model text holding __VISUAL_TITLE__ took the title, and a backslash in it left the data block no
    JSON (audit 20). Skip #umlimator-docs and fill each placeholder once so substituted --docs or library text is never
    re-scanned (audit 91). Then data_lt."""
    t = v.TEMPLATE.read_text(encoding="utf8")
    if v.PLACEHOLDER not in t:
        sys.exit("template placeholder missing")
    if isinstance(meta := data.get("meta"), dict) and "generated" in meta and "UMLIMATOR_STAMP" in os.environ:  # render's own run
        if os.environ["UMLIMATOR_STAMP"]:
            meta["generated"] = os.environ["UMLIMATOR_STAMP"]
        else:
            del meta["generated"]
    fill = {v.PLACEHOLDER: json.dumps(data, ensure_ascii=False).replace("</", "<\\/"), "__VISUAL_TITLE__": v.escape(data.get("title", "Visual"))}
    pat = re.compile(r'<script id="umlimator-docs"[^>]*>.*?</script>|' + "|".join(map(re.escape, fill)), re.S)
    rendered = pat.sub(lambda x: fill.pop(x.group(0), x.group(0)), t)
    if v.PLACEHOLDER in fill:
        sys.exit("template placeholder missing")
    Path(out).write_text(rendered, encoding="utf8")
    data_lt(out)


def data_lt(out):
    """The page visual.py (upstream, escaping only '</') wrote, with its data block's every '<' escaped (see script_json)."""
    t = Path(out).read_text(encoding="utf-8")
    if m := DATA.search(t):
        Path(out).write_text(t[:m.start(1)] + m.group(1).replace("<", "\\u003c") + t[m.end(1):], encoding="utf-8")


def not_objects(d):
    """Each entry upstream's validate_map reads as an object and is not one, as its problems (it would end in a traceback)."""
    lst = lambda x: x if isinstance(x, list) else []
    name = lambda x: x is None or isinstance(x, str)  # a number id passed, then ended stills and MCP tools in a TypeError (audit 9)
    ids = lambda at, xs, ks: [f"{at}[{j}].{k} is not a string" for j, x in enumerate(lst(xs)) if isinstance(x, dict) for k in ks if not name(x.get(k))]
    out = [f"{k} is not a list" for k in ("nodes", "edges", "views") if k in d and not isinstance(d[k], list)]
    out += [f"{k}[{i}] is not an object" for k in ("nodes", "edges", "views") for i, x in enumerate(lst(d.get(k))) if not isinstance(x, dict)]
    # list_views and play_story read them (audit 16); a null is no list, as validate() and the page read it (audit 17)
    out += ["stories is not a list"] if d.get("stories") is not None and not isinstance(d["stories"], list) else []
    out += [f"stories[{i}] is not an object" if not isinstance(x, dict) else f"stories[{i}].steps is not a list"
            for i, x in enumerate(lst(d.get("stories"))) if not isinstance(x, dict) or x.get("steps") is not None and not isinstance(x["steps"], list)]
    # a story's id is a name the page and MCP's play_story and refit key on: a list there ended MCP in an internal error (audit 20)
    out += ids("stories", d.get("stories"), ("id",))
    # a story's, lens's, rule's or lane's title is drawn as text (the menus, a rule's mark): an object or a list there was drawn
    # "[object Object]", and render said nothing (audit 34); a number is drawn as written
    shown = lambda x: x is None or isinstance(x, str) or isinstance(x, (int, float)) and not isinstance(x, bool)
    out += [f"{k}[{j}].title is not text" for k in ("stories", "lenses", "rules") for j, x in enumerate(lst(d.get(k))) if isinstance(x, dict) and not shown(x.get("title"))]
    out += [f"views[{i}].lanes[{j}].{k} is not text" for i, v in enumerate(lst(d.get("views"))) if isinstance(v, dict) for j, x in enumerate(lst(v.get("lanes")))
            if isinstance(x, dict) for k in ("title", "label") if not shown(x.get(k))]
    out += ["meta is not an object"] if "meta" in d and not isinstance(d["meta"], dict) else []
    # upstream escapes the page's title and reads authors as an object: a number or a list there ended in a traceback (audit 18)
    out += ["title is not a string"] if not name(d.get("title")) else []
    out += ["authors is not an object"] if d.get("authors") is not None and not isinstance(d["authors"], dict) else []
    seen = set()
    for i, v in ((i, v) for i, v in enumerate(lst(d.get("views"))) if isinstance(v, dict)):
        out += [f"views[{i}].id is not a string"] if "id" in v and not isinstance(v["id"], str) else []  # the page's keys are strings (audit 6)
        # none, empty or repeated: validate() refuses them, and stills, check and pdf read the page by view id (audit 10)
        out += [f"views[{i}].id: a view needs an id"] if v.get("id", "") == "" else []
        out += [f'views[{i}].id "{v["id"]}" is used twice'] if isinstance(v.get("id"), str) and v["id"] in seen else []
        seen.add(v.get("id") if isinstance(v.get("id"), str) else None)
        out += [f"views[{i}].{k} is not a list" for k in ("nodes", "nodeIds", "edges", "containers", "stepIds", "browserOrder", "intake", "tour")
                if k in v and not isinstance(v[k], list)]
        # a view's "nodes" holding ids is its nodeIds under the other name: one line that says so, not one per id
        as_ids = bool(lst(v.get("nodes"))) and all(isinstance(n, str) for n in v["nodes"])
        out += [f'views[{i}].nodes holds ids, and a view lists the ids of what it draws in "nodeIds": rename "nodes" to "nodeIds" '
                '("nodes" holds cards of the view\'s own, each an object)'] if as_ids else []
        out += [f"views[{i}].{k}[{j}] is not an object" for k in ("nodes", "containers", "intake") for j, n in enumerate(lst(v.get(k)))
                if not isinstance(n, dict) and not (k == "nodes" and as_ids)]
        out += [f"views[{i}].containers[{j}].nodeIds is not a list" for j, c in enumerate(lst(v.get("containers")))
                if isinstance(c, dict) and "nodeIds" in c and not isinstance(c["nodeIds"], list)]
        o = v.get("nodeOverrides")
        out += [f"views[{i}].nodeOverrides is not an object"] if "nodeOverrides" in v and not isinstance(o, dict) else []
        out += [f"views[{i}].nodeOverrides.{k} is not an object" for k, x in (o.items() if isinstance(o, dict) else []) if not isinstance(x, dict)]
        out += [f"views[{i}].{k} is not a string" for k in ("parent", "title") if not name(v.get(k))]
        # a list's entry is never absent, so a null is no name either (it ended MCP tools in an internal error, audit 15)
        # tour and browserOrder too, and a box's cards: upstream hashes each (an unhashable one ended in a traceback, audit 17)
        out += [f"views[{i}].{k}[{j}] is not a string" for k in ("nodeIds", "stepIds", "tour", "browserOrder") for j, x in enumerate(lst(v.get(k))) if not isinstance(x, str)]
        out += [f"views[{i}].containers[{j}].nodeIds[{k}] is not a string" for j, c in enumerate(lst(v.get("containers"))) if isinstance(c, dict)
                for k, x in enumerate(lst(c.get("nodeIds"))) if not isinstance(x, str)]
        out += ids(f"views[{i}].containers", v.get("containers"), ("parent",)) + ids(f"views[{i}].intake", v.get("intake"), ("to", "logo"))
        out += ids(f"views[{i}].nodes", v.get("nodes"), ("id", "opensView", "view")) + ids(f"views[{i}].containers", v.get("containers"), ("id",))
        out += ids(f"views[{i}].edges", v.get("edges"), ("id", "from", "to"))
        out += [f"views[{i}].nodeOverrides.{k}.{f} is not a string" for k, x in (o.items() if isinstance(o, dict) else []) if isinstance(x, dict)
                for f in ("opensView", "view") if not name(x.get(f))]
    # an id, a line's end, a view a card opens: a list or an object there is no name, and ended in a TypeError (audit 7)
    out += ids("nodes", d.get("nodes"), ("id", "opensView", "view")) + ids("edges", d.get("edges"), ("id", "from", "to"))
    out += ["root is not a string"] if not name(d.get("root")) else []
    # a label is text or a number: an object there ({"toString": 1} is valid JSON) ended the page's drawing in a TypeError (audit 19)
    text = lambda x: x is None or isinstance(x, (str, int, float))
    out += [f"{at}[{j}].label is not text" for at, xs in [("edges", d.get("edges")), *((f"views[{i}].edges", v.get("edges"))
            for i, v in enumerate(lst(d.get("views"))) if isinstance(v, dict))] for j, x in enumerate(lst(xs)) if isinstance(x, dict) and not text(x.get("label"))]
    # a view's override of a card's label is the card's label there, and a box's label is drawn as one: an object in either was
    # drawn "[object Object]", while the same label on a card was refused (audit 38)
    out += [f"views[{i}].nodeOverrides.{k}.label is not text" for i, v in enumerate(lst(d.get("views"))) if isinstance(v, dict) and isinstance(v.get("nodeOverrides"), dict)
            for k, x in v["nodeOverrides"].items() if isinstance(x, dict) and not text(x.get("label"))]
    out += [f"views[{i}].containers[{j}].label is not text" for i, v in enumerate(lst(d.get("views"))) if isinstance(v, dict)
            for j, c in enumerate(lst(v.get("containers"))) if isinstance(c, dict) and not text(c.get("label"))]
    # a view's caption, description and note are drawn as text too (the About box, the PDF's contents and page header, a
    # walkthrough's note line): an object there was drawn "[object Object]" and render said nothing (audit 39)
    out += [f"views[{i}].{k} is not text" for i, v in enumerate(lst(d.get("views"))) if isinstance(v, dict)
            for k in ("caption", "description", "note") if not text(v.get(k))]
    # a card's members, and theirs, at any depth (a stack, not recursion: a deep model never ends in a RecursionError);
    # a view's own cards too, which MCP's refs walks (audit 9)
    todo = [(f"nodes[{i}]", n) for i, n in enumerate(lst(d.get("nodes"))) if isinstance(n, dict)]
    todo += [(f"views[{i}].nodes[{j}]", n) for i, v in enumerate(lst(d.get("views"))) if isinstance(v, dict)
             for j, n in enumerate(lst(v.get("nodes"))) if isinstance(n, dict)]
    while todo:
        at, n = todo.pop()
        out += [f"{at}.label is not text"] if not text(n.get("label")) else []
        if "members" in n and not isinstance(n["members"], list):
            out.append(f"{at}.members is not a list")
        # a member's id is a Ref's name and a key: a list there ended stills and MCP's highlight and tour in a TypeError (audit 18)
        out += [f"{at}.members[{j}].id is not a string" for j, x in enumerate(lst(n.get("members"))) if isinstance(x, dict) and not name(x.get("id"))]
        todo += [(f"{at}.members[{j}]", x) for j, x in enumerate(lst(n.get("members"))) if isinstance(x, dict)]
    # an object with a toString key anywhere ({"toString": 1}, valid JSON) is no text: the page's String() throws on it, as
    # unreadable() in src/core/model.js reads it; a map by id or name may have a key named toString (audit 19), and so may
    # one a level further down: tags.<stereotype>, present.<part>.ports (audit 20), and views[i].diffMarks.marks (audit 96 [19]). role: as unreadable()'s
    todo, said = [("", d, None)], {x.split(" ")[0] for x in out}  # a label said once
    while todo:
        at, o, role = todo.pop()
        for k, x in (enumerate(o) if isinstance(o, list) else o.items()):
            q = f"{at}[{k}]" if isinstance(o, list) else f"{at}.{k}" if at else str(k)
            named = isinstance(o, dict) and (k in BY_ID or role == "tags" or (role == "part" and k == "ports") or (role == "diffMarks" and k == "marks"))
            if isinstance(x, dict) and "toString" in x and not named:
                out += [] if q in said else [f"{q} is an object with a toString key, which is no text"]
            elif isinstance(x, (dict, list)):
                next_role = (
                    None if isinstance(o, list)
                    else "part" if role == "present"
                    else "ports" if role == "part" and k == "ports"
                    else "tagmap" if role == "tags"
                    else "idmap" if role == "diffMarks" and k == "marks"
                    else None if role
                    else k if k in ("tags", "present", "diffMarks")
                    else "idmap" if k in BY_ID
                    else None
                )
                todo.append((q, x, next_role))
    return out


BY_ID = {"layout", "nodeOverrides", "present", "authors", "icons", "tags", "cardSteps"}  # maps by id or name, as src/core/model.js's BY_ID


def upstream_view(d):
    """The model as upstream's validate_map is shown it. umlimator allows things that visual.py rejects: a card that
    opens a view the host loads later (#47), a line or map tour stop on a non-empty container (#28), and in schema
    version 2, a line that ends on a member and a sequence view's interaction use, which has no ends (F3). The copy it
    checks leaves out such an opensView, such a use, and validated non-empty container stops in map views' tour, and
    lists each container's and member's id as a card's, so a line's other end is still checked (and named)."""
    d = json.loads(json.dumps(d))
    views = d.get("views") or []
    vids = {v.get("id") for v in views if isinstance(v, dict)}
    for n in [*(d.get("nodes") or []), *(x for v in views if isinstance(v, dict) for x in [*(v.get("nodes") or []), *(v.get("nodeOverrides") or {}).values()])]:
        if isinstance(n, dict) and n.get("opensView") not in vids:
            n.pop("opensView", None)
    # ponytail: any view's box counts in every view, so a view's own line to another view's box passes; the map drops it
    all_nodes = cards(d)
    ids = {n.get("id") for n in all_nodes if isinstance(n, dict)}
    boxes = {c.get("id") for v in views if isinstance(v, dict) for c in v.get("containers") or [] if isinstance(c, dict) and c.get("id")}
    # schema version 2: a member (an attribute, a port) may be a line's end; upstream knows cards only, so each member is
    # listed as a card too (risks.md F3)
    members = []  # only in version 2: a version-1 model's own `members` field means nothing to the map
    # a stack, not recursion, in document order: members nested 1,000 deep ended render in a RecursionError (audit 36)
    kids = lambda x: [m for m in (x.get("members") if isinstance(x.get("members"), list) else []) if isinstance(m, dict) and isinstance(m.get("id"), str)]
    todo = [m for n in reversed(all_nodes) if isinstance(n, dict) for m in reversed(kids(n))] if is_typed_sv(d) else []
    while todo:
        m = todo.pop()
        members.append(m["id"])
        todo += reversed(kids(m))
    # map views allow non-empty container boxes (directly or transitively holding >= 1 visible card in nodeIds) in tour
    # (src/map/validate.js:229); leave empty, off-view, or unknown container ids intact so visual.py still rejects them
    for v in views:
        if not isinstance(v, dict) or (is_typed_sv(d) and v.get("diagram") not in (None, "map")):
            continue
        mine = {x for x in (v.get("nodeIds") if isinstance(v.get("nodeIds"), list) else ()) if isinstance(x, str)}
        view_boxes = {}
        for c in v.get("containers") if isinstance(v.get("containers"), list) else ():
            if isinstance(c, dict) and isinstance(cid := c.get("id"), str) and cid and cid not in view_boxes and cid not in mine:
                view_boxes[cid] = c
        full = set()
        for c in v.get("containers") if isinstance(v.get("containers"), list) else ():
            if not isinstance(c, dict):
                continue
            c_nids = c.get("nodeIds") if isinstance(c.get("nodeIds"), list) else ()
            if any(isinstance(nid, str) and nid in mine for nid in c_nids):
                p = c.get("id")
                while isinstance(p, str) and p in view_boxes and p not in full:
                    full.add(p)
                    p = view_boxes[p].get("parent")
        if isinstance(v.get("tour"), list) and full:
            v["tour"] = [x for x in v["tour"] if not (isinstance(x, str) and x in full)]
    # and a sequence view's interaction uses (between its messages in `edges`, with no ends) are not lines: upstream would
    # call each "an unknown end" (F3), so the copy leaves them out; any other line with no ends is still reported
    for v in views if is_typed_sv(d) else []:
        if isinstance(v, dict) and v.get("diagram") == "uml.sequence" and isinstance(v.get("edges"), list):
            v["edges"] = [e for e in v["edges"] if not (isinstance(e, dict) and e.get("type") == "uml.InteractionUse")]
    # a member that shares a node's id stays listed, so upstream says the id is used twice, as validate() does
    d["nodes"] = [*(d.get("nodes") or []), *({"id": b} for b in sorted(boxes - ids)), *({"id": m} for m in members if m not in boxes)]
    return d


# git rev-parse --show-toplevel's answer by folder, for one command (soft_git); the engine's run starts with the CLI's
TOPS = json.loads(os.environ.get("UMLIMATOR_GIT_TOPS") or "{}")


def path_entries():
    """PATH's absolute entries (the system's own where PATH is not set): where program() looks, and the PATH of every
    child process run() starts, so that what the pinned engine starts by name is looked for the same way."""
    return [e for e in os.environ.get("PATH", os.defpath).split(os.pathsep) if os.path.isabs(e)]


def child_env(env=None):
    """A child process's environment: this process's (or env), with a PATH of the absolute entries only. Whatever the
    child starts by name (git its helpers, the engine a browser, ffmpeg) is looked for as program() looks, never in the
    working folder through an entry of . or an empty one."""
    return {**(os.environ if env is None else env), "PATH": os.pathsep.join(path_entries()) or os.defpath}


def program(name):
    """A program by its name (node, git, a browser, ffmpeg): its whole path, looked for in the absolute entries of PATH
    only, or None. A relative entry (. or an empty one) is read against the working folder, which is the repository being
    read: a file there named node is one of its files, not an installation (as the skills' launcher looks for this CLI).
    Each entry is looked in here, not by shutil.which: on Windows that looks in the working folder first, whatever path
    it is given, and so does starting a program by its bare name there."""
    names = [name + e for e in os.environ.get("PATHEXT", ".COM;.EXE;.BAT;.CMD").split(os.pathsep) if e] if sys.platform == "win32" else [name]
    for entry in path_entries():
        for n in names:
            found = os.path.join(entry, n)
            if os.path.isfile(found) and os.access(found, os.X_OK):
                return found
    return None


def node_bin():
    """Node.js (program)."""
    return program("node")


# every git this file starts: a folder that holds HEAD, config, objects and refs is a repository to git, with no .git to
# show for it, and its core.worktree names any folder on the machine as its top. A repository can ship such a folder, so
# git is told to take a bare repository only where one is named to it (git 2.38 on; an older git ignores the setting).
# The git that is started is the one program() finds; where it finds none, no git is started (no_git, soft_git)
def git_cmd():
    return (program("git") or "git", "-c", "safe.bareRepository=explicit")


def soft_git(run):
    """subprocess.run, but a git that is not installed is a run that printed nothing (status 127), as git outside any
    checkout prints nothing: render, diff and drift need no git, which docs/use/cli.md does not ask for (audit 60).
    It wraps the engine's subprocess.run too (visual_cmd), so visual.py's load_map takes the model's folder as its root."""
    def soft(cmd, *a, **k):
        # the checkout around a folder, asked up to five times a render (page_model, linked_on_way, the engine's repo_root and
        # load_map), each a git start (50-250 ms): asked once per folder, the engine told the answers (TOPS, render)
        top = isinstance(cmd, list) and cmd == ["git", "rev-parse", "--show-toplevel"]
        at = os.path.realpath(k.get("cwd") or ".")
        if top and at in TOPS:
            code, said = TOPS[at]
            text = k.get("text") or k.get("universal_newlines") or k.get("encoding")
            return subprocess.CompletedProcess(cmd, code, said if text else os.fsencode(said), "" if text else b"")
        r = soft_run(cmd, *a, **k)
        if top and r.stdout is not None:
            TOPS[at] = [r.returncode, r.stdout if isinstance(r.stdout, str) else os.fsdecode(r.stdout)]
        return r

    def soft_run(cmd, *a, **k):
        # git's text is read as the file system names paths, never with the locale's code page: the engine's own
        # rev-parse --show-toplevel read a checkout path's letters as mojibake under Latin-1, and recorded a wrong root (audit 74)
        if isinstance(cmd, (list, tuple)) and cmd and cmd[0] == "git" and (k.get("text") or k.get("universal_newlines")) and not k.get("encoding"):
            k = {**k, "encoding": sys.getfilesystemencoding(), "errors": sys.getfilesystemencodeerrors()}
        git = isinstance(cmd, (list, tuple)) and bool(cmd) and cmd[0] == "git"
        try:
            if git and not program("git"):  # none installed: as one that could not be started
                raise FileNotFoundError("git")
            # the engine's own git calls come through here too: each is run as git_cmd runs it, with child_env's PATH
            return run([*git_cmd(), *cmd[1:]], *a, **{**k, "env": child_env(k.get("env"))}) if git else run(cmd, *a, **k)
        except FileNotFoundError:
            if not git:
                raise
            empty = "" if k.get("text") or k.get("universal_newlines") or k.get("encoding") else b""
            return subprocess.CompletedProcess(cmd, 127, empty, empty)
    return soft


def no_git(what):
    """diff --base and timelapse read git's history: without git, one line, never a traceback (audit 60)"""
    if not program("git"):
        sys.exit(f"{what} needs git, and none is installed")


def run(cmd, timeout=None, input=None, started=None, env=None):
    """A child process (Chrome, the engine, Node) in a session of its own, so that it and whatever it starts (Chrome's
    helpers, the engine's Chrome) end together: on a timeout, Ctrl-C or SIGTERM the whole group is killed. started: called
    with the process once it runs (the MCP server stops a cancelled call's child). env: variables added for the child."""
    # UTF-8 both ways, whatever the locale: Node writes UTF-8, and a locale's code page (Latin-1, Windows' ANSI page) read
    # its output as mojibake and could not encode a DBML file's letters (audit 73); a Python child (the engine) is told to
    # write UTF-8 too. A byte that is no UTF-8 is replaced, never a traceback
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE if input is not None else None, stdout=subprocess.PIPE,
                         stderr=subprocess.PIPE, encoding="utf-8", errors="replace", start_new_session=True,
                         env=child_env({**os.environ, "PYTHONIOENCODING": "utf-8", **(env or {})}))
    try:
        if started:
            started(p)
        out, err = p.communicate(input, timeout=timeout)
    except BaseException:
        with contextlib.suppress(ProcessLookupError):
            os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        raise
    return subprocess.CompletedProcess(cmd, p.returncode, out, err)


def _check_out_file(path):
    """Refuse folder targets and output paths whose parent traverses a directory symlink in a checkout or under cwd."""
    raw = os.fspath(path)
    p = Path(path)
    if p.is_dir() or p.name in ("", "..") or raw.endswith(("/", os.sep, "/.", os.sep + ".")):  # before any work is written (render: before the engine runs), not an IsADirectoryError at the end
        sys.exit(f"--out {path} is a folder: name a file")
    if (linked := linked_on_way(p.parent, leaf=False)) is not None:
        sys.exit(f"{linked} is a symbolic link: name a folder of its own")
    return p


@contextlib.contextmanager
def replacing(path):
    """A path beside `path` to write to, renamed over it when the block ends without an error and removed otherwise: the
    previous file stays until the new one is whole, and a reader never sees half of one."""
    path = _check_out_file(path)
    stem = path.stem
    if len(os.fsencode(stem)) > 180:  # a name the disk takes (255 bytes) is one the probe's, 10 bytes longer, overflows: cut as temp_json cuts (audit 32)
        stem = os.fsdecode(os.fsencode(stem)[:180].decode(errors="ignore").encode()) + "-" + hashlib.sha256(os.fsencode(stem)).hexdigest()[:8]
    suffix = path.suffix if len(os.fsencode(path.suffix)) <= 40 else ""  # a long "suffix" (a.<200 bytes>) is no extension: the probe's name stays short
    tmp = path.with_name(f".{stem}.{os.urandom(4).hex()}{suffix}")  # not mkstemp: the file takes the usual mode
    try:  # a folder that cannot be written, or a path under a file: one line before any work, never a traceback (audit 21)
        path.parent.mkdir(parents=True, exist_ok=True)  # as render's --out: a folder that is not there yet is made
        os.close(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600))
        os.unlink(tmp)  # only a probe: what writes the file (the engine, Chrome) makes it, so a file it never wrote is said
    except OSError as e:
        sys.exit(cannot_write(path, e))
    try:
        yield tmp
        try:
            os.replace(tmp, path)
        except OSError as e:
            sys.exit(cannot_write(path, e))
    finally:
        tmp.unlink(missing_ok=True)


def cannot_write(path, e):
    """An OSError writing `path` (or making its folder), as the one line the CLI ends with."""
    why = "a folder on its path is a file" if isinstance(e, (FileExistsError, NotADirectoryError)) else e.strerror or e
    return f"cannot write {path} ({why}): name a file in a folder you can write"


def linked_on_way(out, leaf=True):
    """The first folder that is a symbolic link among `out` and the folders above it, where the folder holding the link is
    in a checkout (any: the cwd's, or another, --out ../their-clone/docs/stills) or under the cwd, as diff --base's
    inside() walks them: a committed link could aim what is written there anywhere. A link in a folder outside every
    checkout and above the cwd (the system's /tmp, say) is a way there, not one a checkout put there; `out` itself is
    looked at wherever it is. None if none."""
    top = lambda at: os.fsdecode(soft_git(subprocess.run)(["git", "rev-parse", "--show-toplevel"], cwd=at, capture_output=True).stdout.strip())
    here = Path(top(None) or os.getcwd()).resolve()
    # the path walked as the system walks it, never folded by its text first (os.path.abspath would fold docs/../x to x,
    # while the system takes docs's target's parent for docs/.., audit 77): each folder named is looked at as reached, a
    # link not refused is followed to where it leads before what comes after it, '..' included, is applied
    # `via` holds, for each folder of the position reached, the link it was reached through (None: a folder of its own), so
    # a '..' that climbs back out of a folder below a link (L/sub/..) ends at that link, which is then `out` itself (audit 78)
    names = (Path.cwd() / out).parts
    at = Path(names[0])
    via = [None] * len(at.parts)
    for name in names[1:]:
        if name in (".", ".."):
            if name == ".." and len(via) > 1:
                at = at.parent
                via.pop()
            continue
        at = at / name
        via.append(None)
        try:
            if at.is_symlink():  # each folder named is looked at as reached, before a '..' after it is applied
                if at.parent.resolve().is_relative_to(here) or top(at.parent):
                    return at
                link, at = at, at.resolve(strict=True)
                via = [None] * (len(at.parts) - 1) + [link]
        except (OSError, RuntimeError):  # a loop of links, or a link to nothing, on the way: refused as one
            return at
    return via[-1] if leaf else None  # `out` itself, a link wherever it is


def make_folder(out):
    """`out` and the folders above it, made, or the one line the CLI ends with (stills' and diff --base's --out, audit 21).
    A folder that is a symbolic link is refused, `out` or any folder on its way down from the checkout's top (the cwd's,
    else the cwd): what is written in it would land in the link's target, outside --out, as a committed link in a
    checkout (docs/ for --out docs/stills) could aim it (audit cf1), wherever it sits in --out (docs/../x, audit 77)."""
    linked = linked_on_way(out)
    if linked is not None:
        sys.exit(f"{linked} is a symbolic link: name a folder of its own")
    try:
        out.mkdir(parents=True, exist_ok=True)
    except OSError as e:
        why = "a folder on its path is a file" if isinstance(e, (FileExistsError, NotADirectoryError)) else e.strerror or e
        sys.exit(f"cannot make the folder {out} ({why}): name a folder you can write")


def write(path, text):
    """text written as UTF-8 in place of path; a lone surrogate, which UTF-8 cannot hold, as U+FFFD (load_json has said
    the model's; this is the backstop for any other, never a UnicodeEncodeError, audit 30)."""
    with replacing(path) as tmp:
        tmp.write_text(re.sub("[\ud800-\udfff]", "\ufffd", text), encoding="utf-8")


class ChromeError(Exception):
    """Chrome is missing, did not finish, or failed: in its own words where it said any."""


def _headless_shell_candidates():
    """Return headless-shell candidates, preferring standalone shells on macOS to avoid Dock bounce."""
    out = []
    if env := os.environ.get("UMLIMATOR_CHROME"):
        out.append(env)
    out.append("chrome-headless-shell")
    if sys.platform == "darwin":
        homes = []
        try:
            homes.append(Path.home())
        except RuntimeError:
            pass
        try:
            import pwd
            real_home = Path(pwd.getpwuid(os.getuid()).pw_dir)
            if real_home not in homes:
                homes.append(real_home)
        except Exception:
            pass
        nat = lambda p: [(0, int(x)) if x.isdigit() else (1, x) for x in re.split(r"(\d+)", str(p))]
        seen = set(out)
        for home in homes:
            for base, pat in (
                (home / ".cache" / "puppeteer" / "chrome-headless-shell", "*/chrome-headless-shell-*/chrome-headless-shell"),
                (home / "Library" / "Caches" / "chrome-headless-shell", "*/chrome-headless-shell-*/chrome-headless-shell"),
                (home / "Library" / "Caches" / "ms-playwright", "chromium_headless_shell-*/chrome-*/headless_shell"),
            ):
                if base.is_dir():
                    found = [p for p in base.glob(pat) if p.is_file() and os.access(p, os.X_OK)]
                    for p in sorted(found, key=nat, reverse=True):
                        s = str(p)
                        if s not in seen:
                            seen.add(s)
                            out.append(s)
    return out


CHROMES = [
    *_headless_shell_candidates(),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium", "google-chrome", "chromium", "chromium-browser",
]


def chrome():
    for c in CHROMES:  # a whole path that is there, or a name program() finds: never a file of that name in the working folder
        found = (c if Path(c).exists() else None) if os.path.isabs(c) else program(c)
        if found:
            return found
    raise ChromeError("needs Google Chrome or Chromium, and none is installed")


def engine_chrome():
    """The engine's find_chrome (visual_cmd puts it in its place): the browser chrome() finds, by its whole path, or None.
    The engine's own takes any file of a candidate's name in the working folder for a browser and answers the bare name,
    which starts nothing where no browser is installed and, on Windows, starts that file."""
    try:
        return chrome()
    except ChromeError:
        return None


def headless(binary, *args, timeout=90):
    """Chrome's output (--dump-dom's page); a ChromeError when it does not finish in time or exits with an error, with the
    line of its log that says why (Chrome logs errors on success too, so its exit status decides)."""
    prof = tempfile.mkdtemp()
    try:
        r = run([binary, "--headless", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={prof}", "--no-first-run",
                 "--no-default-browser-check", "--use-mock-keychain", "--password-store=basic", *args], timeout=timeout)
    except subprocess.TimeoutExpired:
        raise ChromeError(f"Chrome did not finish in {timeout} s") from None
    finally:
        shutil.rmtree(prof, ignore_errors=True)
    if r.returncode:
        said = [s for s in r.stderr.splitlines() if s.strip()]
        why = next((s for s in reversed(said) if "FATAL" in s), said[-1] if said else "")
        raise ChromeError(f"Chrome failed (exit status {r.returncode}){': ' + why.strip() if why else ''}")
    return r.stdout


ICONS = HERE / "icons"  # Lucide line icons (ISC) and manifest.json: every icon's source, and a sha256 for each brand mark
CACHE = Path(os.environ.get("UMLIMATOR_ICON_CACHE", Path.home() / ".cache" / "umlimator" / "icons"))  # brand marks


def offline(*a, **k):
    raise OSError("UMLIMATOR_OFFLINE is set, so nothing is fetched")


if os.environ.get("UMLIMATOR_OFFLINE"):  # the MCP server's pages (#91): a logo not in the cache keeps its sigil, an avatar its initials
    urllib.request.urlopen = offline     # (visual.py's render loads this file too, so its fetches fail the same way)


def icon_bytes(e):
    """An icon's file: Lucide icons ship in icons/; a brand mark is not redistributed with umlimator, so it is read from
    the cache, fetched once from its official source (manifest `url`; `zip#member` reads one file from a package) and
    used only when its sha256 matches the manifest, so a picture never changes because a source did. The cached copy
    is checked too, each time: one cut short (a crash, a full disk) is fetched again. None if it cannot be had."""
    local = ICONS / e["file"]
    if local.is_file():
        return local.read_bytes()
    if e.get("pack"):  # Microsoft's icons come with the Azure pack, fetched after its terms, never by a render (milestone 4a, decision 7)
        if os.environ.get("UMLIMATOR_NO_PACKS"):
            print(f"icon {e['file']}: read from the {e['pack']} icon pack only, turned off by UMLIMATOR_NO_PACKS; the card keeps its kind sigil", file=sys.stderr)
            return None
        P = packs()
        row = P.rows()[e["pack"]]
        got = P.icon(e["pack"], e["id"], row)
        if not got and P.ids_of(e["pack"], row) is None:
            P.tell(e["pack"], row)  # one line per pack, shared with the pack entries' (§4.5)
        elif not got:
            print(f"icon {e['file']}: the {e['pack']} pack {row['label']} has no icon {e['id']!r}; the card keeps its kind sigil", file=sys.stderr)
        return got and got[0]
    cached = CACHE / e["file"]
    try:  # a copy that cannot be read is fetched again, never a traceback (audit 22)
        data = cached.read_bytes() if cached.is_file() else None
    except OSError:
        data = None
    if data is not None:
        if hashlib.sha256(data).hexdigest() == e.get("sha256"):
            return data
        print(f"icon {e['file']}: the copy in {CACHE} does not match its pinned sha256; fetching it again", file=sys.stderr)
    if e.get("render") == "cache":  # entra: Microsoft's package, whose terms were not read, is never downloaded by a render
        print(f"icon {e['file']}: used from {CACHE} only, never downloaded by a render; the card keeps its kind sigil", file=sys.stderr)
        return None
    try:
        url, _, member = e["url"].partition("#")
        req = urllib.request.Request(url, headers={"User-Agent": "umlimator"})
        data = urllib.request.urlopen(req, timeout=60).read()
        if member:  # the file's path in the package, or just its name (the package keeps it under folders)
            z, want = zipfile.ZipFile(io.BytesIO(data)), urllib.parse.unquote(member)
            data = z.read(next(n for n in z.namelist() if want in (n, n.rsplit("/", 1)[-1])))
    except (OSError, StopIteration, zipfile.BadZipFile) as err:
        print(f"icon {e['file']}: cannot fetch {e['url']} ({err}); the card keeps its kind sigil", file=sys.stderr)
        return None
    if hashlib.sha256(data).hexdigest() != e.get("sha256"):
        print(f"icon {e['file']}: {e['url']} no longer matches its pinned sha256; the card keeps its kind sigil "
              "(fetch it again with tools/fetch_icons.py and pin it with `umlimator.py pin-icons`)", file=sys.stderr)
        return None
    # a render reads a brand's logo from the cache only: one that cannot be kept there (a read-only home on a CI runner or
    # in a container) leaves the card its sigil, said in one line, and the render goes on (audit 22). Not replacing(): it
    # ends the command, and names --out
    tmp = cached.with_name(f".{cached.stem}.{os.urandom(4).hex()}{cached.suffix}")
    try:
        CACHE.mkdir(parents=True, exist_ok=True)
        tmp.write_bytes(data)
        os.replace(tmp, cached)  # two renders fetching one logo never read half of it
    except OSError as err:
        with contextlib.suppress(OSError):
            tmp.unlink(missing_ok=True)
        why = "a folder on its path is a file" if isinstance(err, (FileExistsError, NotADirectoryError)) else err.strerror or err
        print(f"icon {e['file']}: cannot keep it in the icon cache {CACHE} ({why}); the card keeps its kind sigil "
              "(UMLIMATOR_ICON_CACHE names a folder you can write)", file=sys.stderr)
        return None
    return data


def packs():
    """umlimator_packs.py, next to this file (the icon packs: `pack`, and the pack entries of a page's icons table)."""
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    import umlimator_packs
    return umlimator_packs


def cmd_pin_icons(a):
    """After tools/fetch_icons.py added a brand mark to icons/: record its sha256 and move it into the cache, so the
    repository never carries a brand's file. The hashes are written first: a run cut short leaves pinned files in icons/,
    which the next run moves."""
    man = json.loads((ICONS / "manifest.json").read_text())
    new = {name: ICONS / e["file"] for name, e in man.items() if e["source"] != "lucide" and (ICONS / e["file"]).is_file()}
    for name, f in new.items():
        man[name]["sha256"] = hashlib.sha256(f.read_bytes()).hexdigest()
    write(ICONS / "manifest.json", json.dumps(man, indent=2) + "\n")
    for name, f in new.items():
        CACHE.mkdir(parents=True, exist_ok=True)
        shutil.move(str(f), CACHE / man[name]["file"])
        print(f"pinned {name} ({man[name]['source']}) -> {CACHE / man[name]['file']}")
    for dark in ICONS.glob("*_dark.*"):  # dark variants are for stack-diagram's group labels; umlimator has none
        dark.unlink()


# in JSON text, a backslash escape (a surrogate pair's two escapes as one) or a raw surrogate code point (bytes decoded
# with surrogatepass, as json.loads decodes them, give one)
_ESCAPE = re.compile(r"\\u[dD][89abAB][0-9a-fA-F]{2}\\u[dD][c-fC-F][0-9a-fA-F]{2}|\\u[dD][89a-fA-F][0-9a-fA-F]{2}|\\[\s\S]|[\ud800-\udfff]")


# the deepest nesting a model file may have, on every Python: 3.12 and 3.13 raise RecursionError near 10,000 and 3.14
# never does, while the module in Node overflows its stack diffing a model about 6,000 deep, and diff --base wrote Node's
# stack trace into the summary (audit 74). Members nested 2,500 deep (5,003 levels) are drawn and diffed
DEEPEST = 5500
_TOKENS = re.compile(r'"(?:[^"\\]+|\\[\s\S])*"?|[\[\]{}]')  # a string (to its end, if it has none: linear), or a bracket
_STEP = {"[": 1, "{": 1, "]": -1, "}": -1}  # a bracket's step in depth; a string's is 0


def _finite(s):
    x = float(s)
    if not math.isfinite(x):
        raise ValueError(f"the number {s[:40]} is out of range")
    return x


def _whole(s):
    # past 1.8e308 JavaScript reads it as Infinity. More than 309 digits always is, and is refused before int(), whose
    # 4,300-digit limit made a valid file "not valid JSON ... is it cut short?" (audit 79)
    if len(s.lstrip("-")) > 309 or abs(x := int(s)) > sys.float_info.max:
        raise ValueError(f"the number {s[:40]}... is out of range")
    return x


def _no_constant(c):
    raise ValueError(f"{c} is not a JSON number")


def load_json(src, where=None):
    """JSON text (str, or bytes as json.loads takes them) as every command reads it (audit 30). A number out of range
    (1e400) and Python's NaN and Infinity raise ValueError: a page's data block, which JavaScript's JSON.parse reads,
    could not hold them. A lone surrogate (\\ud800, which no UTF-8 file holds) is read as U+FFFD, said once on stderr
    naming `where`, as import says it."""
    if isinstance(src, (bytes, bytearray)):
        src = src.decode(json.detect_encoding(src), "surrogatepass")
    lone = []
    def fix(e):
        t = e[0]
        if len(t) == 1 or (len(t) == 6 and t[1] in "uU"):
            lone.append(t)
            return "\\ufffd" if len(t) == 6 else "\ufffd"
        return t
    src = _ESCAPE.sub(fix, src)
    # deeper than DEEPEST: refused as Python's own parser refuses a nest too deep, which every caller says in one line
    if src.count("[") + src.count("{") > DEEPEST and max(itertools.accumulate(map(_STEP.get, _TOKENS.findall(src), itertools.repeat(0)))) > DEEPEST:
        raise RecursionError(f"it nests deeper than {DEEPEST}")
    m = json.loads(src, parse_float=_finite, parse_int=_whole, parse_constant=_no_constant)
    if lone and where:
        print(f"{where}: a lone surrogate code point (U+D800 to U+DFFF), which no UTF-8 file holds: read as U+FFFD", file=sys.stderr)
    return m


def read_json(path, model=True, read=lambda p: Path(p).read_bytes()):
    """A JSON file as every command reads one: a BOM too; a model is an object. Else one line, exit 1. read: its bytes (the
    MCP server reads only a regular file, an OSError else)."""
    try:
        m = load_json(read(path), path)  # UTF-8 (a BOM too), UTF-16 and UTF-32, as diff --base and the MCP page read it (audit 31)
    except OSError as e:
        sys.exit(f"cannot read {path} ({e.strerror or e})")
    except ValueError as e:
        sys.exit(f"{path} is not valid JSON ({e})")
    except RecursionError:  # too deep for Python's parser, as import says it (audit 20)
        sys.exit(f"{path} nests too deep to read")
    if model and not isinstance(m, dict):
        sys.exit(f"{path} is not a model: its JSON is not an object")
    return m


def read_model(path):
    """A model as render reads it: read_json, then refused in one line naming the file when not_objects finds a problem
    (diff, drift, trace and export read it as render does, audit 11)."""
    m = read_json(path)
    sv = m.get("schemaVersion")
    int_sv = (isinstance(sv, int) or (isinstance(sv, float) and sv.is_integer())) and not isinstance(sv, bool)
    if int_sv and sv > 3:
        sys.exit(f"{path}: schemaVersion {int(sv)} is newer than this release reads (3): upgrade umlimator to read it")
    if bad := not_objects(m) or ([] if "views" in m else ["no views: not a map model"]):  # a trace, say: render refuses it too (audit 14)
        sys.exit(f"{path}: " + "; ".join(bad))
    return m


def page_model(model_path, out, source=None, view_sources=None, skin=None, grid=None, source_link=None):
    """The model as rendered: with an `icons` table of every icon its nodes name (`icon`): a Lucide line icon as its
    inner markup, drawn in the card's kind colour; a brand mark as a data URI on a white tile, never recoloured.
    Returns the path of a temporary copy next to the model, so relative paths still resolve. The copy's name is its
    own (renders of one model can run at once), and the page records the model's path (or `source`) as its source."""
    TOPS.clear()  # a long-lived caller (the MCP server) asks git again for each page: a folder may have become a checkout
    m = read_json(model_path)
    if bad := not_objects(m):  # before the engine, whose loader reads a view as an object before it checks anything
        sys.exit(f"{source or model_path}: " + "; ".join(bad))
    orig = json.loads(json.dumps(m))  # the model as written, which the page's Export > Map model (JSON) gives back (WRITTEN)
    if skin:
        m["skin"] = skin
    if grid is not None:
        m["grid"] = grid
    if source_link:  # where the cited files are on the web (render --source-link): the details panel links each source there
        if not isinstance(m.get("meta"), dict):
            m["meta"] = {}
        m["meta"]["sourceLink"] = source_link
    if "title" in m and m["title"] is None:  # no title, as validate() reads it: the root view's, or the file's name (audit 18)
        del m["title"]
    vs = [v for v in m.get("views") or [] if isinstance(v, dict)]
    if "title" not in m and not next((v for v in vs if not v.get("parent")), vs[0] if vs else {}).get("title"):  # as visual.py's load_map
        m["title"] = Path(source or model_path).stem  # the model file's name, never the copy's the engine reads (.name.1a2b3c4d.icons, audit 31)
    own_media(m, Path(model_path).resolve().parent, source or model_path, view_sources=view_sources)  # ENGINE_ONLY keys dropped there too
    # visual.py records the checkout's root relative to the page; for a page outside the checkout that path climbs
    # through the folders above it (a home folder, a user name) into a page that gets shared
    # bytes, as the file system names the folder: a locale's code page (Latin-1) read a checkout path's letters as mojibake (audit 74)
    root = os.fsdecode(soft_git(subprocess.run)(["git", "rev-parse", "--show-toplevel"], capture_output=True).stdout.strip())
    base = Path(root or os.getcwd()).resolve()
    # the root visual.py records is the model's own (load_map: the checkout around the model's folder, else that folder),
    # not the one around the cwd: a model in another tree, rendered into a page in this one, recorded a path up through
    # the folders above both (../../home/<name>/proj, audit cf1)
    mdir = Path(model_path).resolve().parent
    mtop = os.fsdecode(soft_git(subprocess.run)(["git", "rev-parse", "--show-toplevel"], cwd=mdir, capture_output=True).stdout.strip())
    if not Path(out).resolve().is_relative_to(Path(mtop or mdir).resolve()):
        m.setdefault("meta", {}).setdefault("root", "")
    table = {**icon_table([m]), **packs().table([m])}  # pack keys hold a `/`, logos' never
    if table:  # only this table: own_media dropped the model's own, whose entries name what a page draws through <image> (audit 19)
        m["icons"] = table
    # the path visual.py would record for the model itself (its portable_path): in the checkout, under home as ~/, else the name
    src = Path(source or model_path).resolve()
    m.setdefault("source", next((pre + src.relative_to(b).as_posix() for b, pre in ((base, ""), (Path.home().resolve(), "~/"))
                                 if src.is_relative_to(b)), src.name))
    m.setdefault("meta", {})[WRITTEN] = written(orig, m)
    return temp_json(m, model_path, ".icons.json")


# render's record of what it changed in the model, for the page's Export > Map model (JSON) to undo (page.js asWritten), in a
# key of meta's own: the model's own meta.added and meta.generated are its own (audit 31). A model that holds this key
# itself gets it back like any other value render replaced
WRITTEN = "umlimator:written"


def written(orig, m):
    """What render changes in the model `orig` on its way to the page: {"added": [path, ...], "was": [[path, value], ...]},
    each path a list of keys (an index into a list as a number), so the page can give back the model as written: each
    added key taken off, each replaced value put back (audit 30, 31). `m` is the model page_model hands the engine; the
    engine's own changes are known by their places: kind, title, source, avatarsEmbedded, meta.generated, meta.project
    and meta.root; each author's avatar it inlines; each intake logo it embeds; and each view's layout its search bakes
    over none. What own_media leaves out (an address an avatar, an example or the model's icons names, risks.md S2) is
    never written into the page to put back: the export leaves it out too, as render said. Nor are a model's
    ENGINE_ONLY keys (files, hunks, areas, fileNotes, stats): they can hold source hunks and paths (risks.md S1, audit 32)."""
    added, was, seen = [], [], set()
    d = lambda x: x if isinstance(x, dict) else {}
    lst = lambda x: x if isinstance(x, list) else []
    def note(path, keep=True):
        if (key := json.dumps(path)) in seen:
            return
        seen.add(key)
        o = orig
        for k in path[:-1]:
            o = d(o).get(k) if isinstance(k, str) else lst(o)[k] if k < len(lst(o)) else None
        if keep and isinstance(o, dict) and path[-1] in o:
            was.append([path, o[path[-1]]])
        else:
            added.append(path)
    for path in (["kind"], ["title"], ["source"], ["skin"], ["grid"], ["avatarsEmbedded"], ["meta", "generated"], ["meta", "project"], ["meta", "root"], ["meta", WRITTEN]):
        note(path)
    if not isinstance(orig.get("meta"), dict):  # no meta in the file: render's whole
        note(["meta"])
    # ENGINE_ONLY keys (files, hunks, areas, fileNotes, stats) are never written into the page to put back: they can hold a
    # diff's hunks and file paths, which round 19 kept out of a page that gets shared. The export leaves them out too
    if d(m.get("meta")).get("sourceLink") != d(orig.get("meta")).get("sourceLink"):  # render --source-link
        note(["meta", "sourceLink"])
    if "icons" in m:  # render's table from the manifest and packs; the model's own, which names addresses, is left out (own_media)
        note(["icons"], keep=False)
    for login, a in d(m.get("authors")).items():
        if isinstance(a, dict) and not str(a.get("avatar", "")).lower().startswith("data:"):  # visual.py's embed_avatars fills it
            note(["authors", login, "avatar"], keep=d(d(orig.get("authors")).get(login)).get("avatar") in (None, ""))
    for i, v in enumerate(lst(m.get("views"))):
        if isinstance(v, dict) and not v.get("layout"):  # one render's search bakes a layout over none (null, {}, absent)
            note(["views", i, "layout"])
        ov = lst(orig.get("views"))
        given = lst(d(ov[i] if i < len(ov) else None).get("intake"))
        for j, src in enumerate(lst(d(v).get("intake"))):  # own_logos embedded it: the path the file names comes back
            if j < len(given) and "logo" in d(src) and d(given[j]).get("logo") != d(src)["logo"]:
                note(["views", i, "intake", j, "logo"])
    return {"added": added, "was": was}


LOGO_MAX = 1 << 20  # bytes: an intake logo is a small mark
ENGINE_ONLY = ("files", "hunks", "areas", "fileNotes", "stats")


def fetched(url):
    """Whether a browser would fetch `url` from somewhere other than the page's own folder: it names a scheme (http:, file:)
    or a host (//host, \\\\host), read as a browser reads it (with tabs, newlines and leading controls or spaces removed)."""
    u = re.sub(r"[\t\n\r]", "", url).lstrip("".join(map(chr, range(33))))
    return bool(re.match(r"[a-z][a-z0-9+.-]*:|[\\/]{2}", u, re.I))


def own_media(m, folder, said, view_sources=None):
    """The model with nothing a page, its stills or the diff Action's browser would fetch from an address the model names
    (risks.md S1, S2): intake logos embedded as own_logos does; an author's avatar kept only as a data: image (the engine
    inlines the author's GitHub picture in its place, or the page draws initials); an example's thumbnail or full image
    kept only as a path beside the page or a data: image; and the model's own icons table dropped (page_model builds the
    table from the pinned manifest and fetched packs). Each dropped address is said in one line (audit 19). And the model's
    ENGINE_ONLY keys (files, hunks, areas, fileNotes, stats), upstream's explore and recap keys, which a map never draws:
    they can hold source hunks and paths (risks.md S1, audit 32), and a shape the engine does not expect ended in a
    traceback (audit 19). Every page writer calls this one (render, diff, drift and MCP through page_model, and timelapse
    on each version, which kept the keys while only page_model dropped them, audit 33)."""
    for k in ENGINE_ONLY:
        m.pop(k, None)
    own_logos(m, folder, said, view_sources=view_sources)
    if m.pop("icons", None):
        print(f"{said}: icons is built by render from the icon manifest and fetched packs; the model's own table is left out", file=sys.stderr)
    image = lambda x: DATA_IMAGE.match(x) is not None
    d = lambda x: x if isinstance(x, dict) else {}
    lst = lambda x: x if isinstance(x, list) else []
    for login, a in d(m.get("authors")).items():
        if isinstance(a, dict) and a.get("avatar") not in (None, "") and not (isinstance(a["avatar"], str) and image(a["avatar"])):
            del a["avatar"]
            print(f"{said}: authors.{login}.avatar is not a data: image; it is left out (render inlines the author's GitHub picture, else draws initials)", file=sys.stderr)
    where = [(f"nodes[{i}]", n) for i, n in enumerate(lst(m.get("nodes")))]
    where += [(f"views[{i}].nodes[{j}]", n) for i, v in enumerate(lst(m.get("views"))) for j, n in enumerate(lst(d(v).get("nodes")))]
    where += [(f"views[{i}].nodeOverrides.{k}", n) for i, v in enumerate(lst(m.get("views"))) for k, n in d(d(v).get("nodeOverrides")).items()]
    stack = list(where)
    while stack:  # members too, at any depth (a member's examples draw in its details panel like a card's)
        at, n = stack.pop()
        stack += [(f"{at}.members[{j}]", c) for j, c in enumerate(lst(d(n).get("members")))]
        for j, x in enumerate(lst(d(n).get("examples"))):
            for k in ("thumb", "full"):
                # kept only when it is known safe: a data: image, or a string the browser reads as a path beside the page;
                # anything else (an address, a list, an object, a number) is dropped (an allowlist, not a deny-list)
                if isinstance(x, dict) and k in x and not (isinstance(x[k], str) and (image(x[k]) or not fetched(x[k]))):
                    del x[k]
                    print(f"{said}: {at}.examples[{j}].{k} names an address the page would fetch; it is left out (a path beside the page, or a data: image)", file=sys.stderr)


def own_logos(m, folder, said, view_sources=None):
    """Each view's intake `logo` embedded here, before the engine (which reads any path it is given, risks.md S1): an SVG
    file inside the model's own folder, a symbolic link's target included, as a data URI. A path that leaves the folder,
    an absolute path, a file that is not an SVG, and a data URI that is not an image are dropped, each said in one line,
    so a page never carries an unrelated local file (a key, a token in .git/config) (audit 18). `folder` may be None when
    the model's own folder is missing or blocked outside the checkout (relative paths are dropped without reading disk).
    `view_sources`: optional mapping `{view_index: (folder, said)}` for views carried from another model (removed views
    in a cross-directory diff)."""
    folder = folder.resolve() if folder is not None else None
    lst = lambda x: x if isinstance(x, list) else []  # timelapse reads old versions, which render's not_objects never saw
    for i, v in enumerate(lst(m.get("views"))):
        src_info = view_sources.get(i) if view_sources else None
        vfolder = (Path(src_info[0]).resolve() if src_info[0] is not None else None) if src_info is not None else folder
        vsaid = src_info[1] if src_info is not None else said
        for j, src in enumerate(lst(v.get("intake")) if isinstance(v, dict) else []):
            logo = src.get("logo") if isinstance(src, dict) else None
            if not isinstance(logo, str) or not logo:
                continue
            if logo.lower().startswith("data:"):
                if DATA_IMAGE.match(logo):
                    continue
                why = "a data URI that is not an image"
            elif vfolder is None:
                norm = os.path.normpath(logo.replace("\\", "/"))
                why = "a path outside the model's folder" if Path(logo).is_absolute() or norm == ".." or norm.startswith(("../", "/")) else "no SVG file in the model's folder"
            else:
                try:
                    f, b = (vfolder / logo).resolve(), b""
                    if Path(logo).is_absolute() or not f.is_relative_to(vfolder):
                        why = "a path outside the model's folder"
                    elif f.suffix.lower() != ".svg" or not f.is_file():
                        why = "no SVG file in the model's folder"
                    else:
                        with f.open("rb") as h:
                            b = h.read(LOGO_MAX + 1)
                        why = "not an SVG file" if len(b) > LOGO_MAX or not re.search(rb"<svg[\s>]", b) else None
                except (OSError, ValueError) as e:  # a NUL in the path, a loop of links, no permission
                    why = f"not a file that can be read ({e.__class__.__name__})"
                if not why:
                    src["logo"] = "data:image/svg+xml;base64," + base64.b64encode(b).decode()
                    continue
            del src["logo"]
            print(f"{vsaid}: views[{i}].intake[{j}].logo is {why}; it is left out", file=sys.stderr)


_temps = set()  # temp_json's copies still on disk: removed however the process ends, SIGTERM (exit 143) included
atexit.register(lambda: [p.unlink(missing_ok=True) for p in list(_temps)])


def temp_json(m, near, suffix):
    """`m` written to a file of its own next to `near` (hidden), so parallel renders never share one. Its name is
    registered before the file exists, so a stop at any moment leaves nothing behind; the caller removes it (untemp)."""
    d, stem = Path(near).resolve().parent, Path(near).stem
    # the name's bytes as the file system holds them: under C on Linux a non-ASCII letter is a surrogate, which UTF-8 refuses
    if len(os.fsencode(stem)) > 180:  # a name the disk takes (255 bytes) is one the copy's, 25 bytes longer, overflows (audit 31), cut as still_names does
        stem = os.fsdecode(os.fsencode(stem)[:180].decode(errors="ignore").encode()) + "-" + hashlib.sha256(os.fsencode(stem)).hexdigest()[:8]
    while True:
        tmp = d / f".{stem}.{os.urandom(4).hex()}{suffix}"
        _temps.add(tmp)
        try:
            fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            break
        except FileExistsError:
            _temps.discard(tmp)
        except OSError as e:  # a read-only folder: one line, not a traceback (audit 6). Not a copy elsewhere: an intake
            _temps.discard(tmp)  # logo and the git root are read from the model's own folder
            sys.exit(f"cannot write in {d}, the folder of {near} ({e.strerror or e}): the model is rendered from a copy beside it, so copy it to a folder you can write")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(re.sub("[\ud800-\udfff]", "\ufffd", json.dumps(m, ensure_ascii=False)))  # as write() does (audit 30)
    return str(tmp)


def untemp(path):
    """A temp_json copy, removed."""
    Path(path).unlink(missing_ok=True)
    _temps.discard(Path(path))


def cards(m):
    """A model's cards and its views' own (view.nodes), as the page's mapContext has them; a malformed entry stays as it is."""
    lst = lambda x: x if isinstance(x, list) else []
    return [*lst(m.get("nodes")), *(n for v in lst(m.get("views")) if isinstance(v, dict) for n in lst(v.get("nodes")))]


def icon_table(models):
    """Every icon the models' cards name, by name (see page_model)."""
    d = lambda x: x if isinstance(x, dict) else {}  # a malformed entry names no icon: the engine reports it (validate)
    lst = lambda x: x if isinstance(x, list) else []
    names = {n["icon"] for m in models for n in map(d, cards(m)) if isinstance(n.get("icon"), str) and n["icon"]}
    names |= {o["icon"] for m in models for v in map(d, lst(m.get("views"))) for o in map(d, d(v.get("nodeOverrides")).values())
              if isinstance(o.get("icon"), str) and o["icon"]}
    man = json.loads((ICONS / "manifest.json").read_text())
    table = {}
    for name in sorted(names):
        e = man.get(name)
        b = icon_bytes(e) if e else None
        if b is None:
            if not e:
                print(f"icon {name!r} not in {ICONS / 'manifest.json'}; the card keeps its kind sigil", file=sys.stderr)
            continue
        if e["source"] == "lucide":
            table[name] = {"g": re.sub(r"(?s)^.*?<svg[^>]*>|</svg>\s*$", "", b.decode()).strip()}
        else:
            mime = "image/svg+xml" if e["file"].endswith(".svg") else "image/" + e["file"].rsplit(".", 1)[1]
            table[name] = {"src": f"data:{mime};base64,{base64.b64encode(b).decode()}", "dark": bool(e.get("white_fill"))}
    return table


def node_error(err, status=1):
    """What a Node run that failed said, in short and in one line: its error and message (an uncaught error's lines from
    its header, `TypeError: `, `Error [ERR_X]: `, `FooBar [Error]: `, to its stack), or the value it threw, never the
    stack, the inline script or the paths Node prints with them, which diff --base wrote into the summary, the diff
    Action's pull request comment (audit 74). Node out of memory says so; a failure in no form known says Node failed,
    with its exit status and at most its first line that is no stack frame, path or version banner, never its last line,
    which is Node's version or a native frame with the path of a system library (audit 75)."""
    how = f"exit status {status}" if status >= 0 else f"signal {-status}"
    if re.search(r"heap out of memory|^FATAL ERROR: .*out of memory|Fatal (?:JavaScript|process) out of memory", err, re.M | re.I):
        return f"Node ran out of memory ({how}): the model is too large for Node's heap; NODE_OPTIONS=--max-old-space-size=MB gives it more"
    head = r"^(?:Uncaught )?(?:\w*(?:Error|Exception|Rejection)(?: \[\w+\])?|\w+ \[\w*Error\])(?:: |:?$)"
    at = [m.start() for m in re.finditer(head, err, re.M)]
    # each pattern bounded by its line (whitespace but a newline, never \s, which runs across lines): a stderr of many blank lines took a time
    # growing with the square of its length (audit 77)
    caret = list(re.finditer(r"^[^\S\n]*\^+[^\S\n]*$\n?", err, re.M))
    end = r"\n[^\S\n]+at |\n[^\S\n]*\nNode\.js v|\n\(Use `node |\nThrown at:| \{\n  (?:code|\[\w+\]|\w+):"
    if at:
        said = re.split(end, err[at[-1]:])[0]
        if said.startswith("Error [ERR_MODULE_NOT_FOUND]"):  # the folder Node ran in, no part of the error
            said = re.sub(r" imported from \S.*$", "", said.strip(), flags=re.S)
    elif caret:  # a thrown string or object: Node prints its source line, a caret, then the value
        said = re.split(r"\n[^\S\n]*\n|\n\(Use `node |\nThrown at:", err[caret[-1].end():].lstrip())[0].strip()
        said = said and "Uncaught " + said
    else:
        noise = re.compile(r"^\s*(?:at |\d+: 0x|\^|\[\d+:0x|<--- |----- |Node\.js v)|node:|file:|(?:^|[\s\[(])(?:/|[A-Za-z]:\\)|\[eval")
        first = next((x.strip() for x in err.splitlines() if x.strip() and not noise.search(x)), "")
        return f"Node failed ({how})" + (f": {first[:300]}" if first else "" if err.strip() else " and said nothing")
    said = " ".join(x.strip() for x in said.strip().split("\n") if x.strip())[:2000]  # its lines as one, no regex: a long run of spaces was quadratic
    return said or f"Node failed ({how}) and said nothing"


def js(fn, *args, module=LIB):
    """One of the module's functions run in Node (for diff, drift, trace, the MCP server's read tools, and import's
    Mermaid class reader, an internal source), so the CLI and the module share one implementation."""
    node = node_bin() or sys.exit(f"{fn} needs Node.js 18 or later: it runs the module's own {fn}()")
    code = (f"import * as u from {json.dumps(module.as_uri())}; let s = ''; process.stdin.setEncoding('utf8'); for await (const c of process.stdin) s += c;"
            f"process.stdout.write(JSON.stringify(u[{json.dumps(fn)}](...JSON.parse(s))));")
    r = run([node, "--input-type=module", "-e", code], input=json.dumps(args))
    if r.returncode:
        sys.exit(node_error(r.stderr, r.returncode))
    return json.loads(r.stdout)


def validating(m):
    """validate() of the model `m`, started now in Node beside whatever the command does next; the call it returns waits for
    it: each problem the model has as {level, path, message, ids}, ids naming what its path passes through (a view's, a
    card's, a line's ends), or None when there is no Node to ask."""
    node, box = node_bin(), []
    if not node:
        return lambda: None
    code = (f"import {{ validate }} from {json.dumps(LIB.as_uri())}; let s = ''; process.stdin.setEncoding('utf8');"
            "for await (const c of process.stdin) s += c; process.stdout.write(JSON.stringify(validate(JSON.parse(s))));")
    t = threading.Thread(target=lambda: box.append(run([node, "--input-type=module", "-e", code], input=json.dumps(m))), daemon=True)
    t.start()

    def said():
        t.join()
        r = box[0] if box else None
        try:
            found = json.loads(r.stdout) if r and r.returncode == 0 else None
        except ValueError:
            found = None
        if not isinstance(found, list):
            print(f"the model's own check (validate()) did not run: {node_error(r.stderr, r.returncode) if r else 'Node did not start'}", file=sys.stderr)
            return None
        for f in found:
            f["ids"] = ids_on(m, f.get("path", ""))
        return found
    return said


def with_icons(found, m):
    """validating()'s call, with icon_problems(m) after validate()'s own (None stays None: there was no Node to ask)."""
    def said():
        got = found()
        if got is None:
            return None
        have = {(f.get("path"), f.get("code")) for f in got}
        return got + [f for f in icon_problems(m) if (f["path"], f["code"]) not in have]
    return said


def icon_problems(m):
    """What only a fetched icon pack knows, as validate() would say it: each cloud card whose props.icon the pack has no icon
    of, with the nearest ids it has. An alias and a product that draws its category's icon are drawn, and not said. Nothing
    for a pack that is not fetched: its ids are in the vendor's files only, and one line on stderr says so (packs().tell)."""
    if os.environ.get("UMLIMATOR_NO_PACKS") or not isinstance(m, dict):
        return []
    P, out, asked, got = packs(), [], {}, {}
    rs = P.rows()
    lst = lambda x: x if isinstance(x, list) else []
    at = [(f"nodes[{i}]", n) for i, n in enumerate(lst(m.get("nodes")))]
    at += [(f"views[{i}].nodes[{j}]", n) for i, v in enumerate(lst(m.get("views"))) if isinstance(v, dict) for j, n in enumerate(lst(v.get("nodes")))]
    for path, n in at:
        p, i = P.pick(n)
        if p not in rs or not isinstance(i, str) or not i:
            continue
        if p not in got:
            got[p] = P.ids_of(p, rs[p])  # read once a run, not once a card
        ids = got[p]
        if ids is None or i in ids or i in rs[p].get("aliases", {}) or P.row_cat(rs[p], i) in ids:
            continue
        near = P.near_ids(i, ids, asked.setdefault(p, {}))  # bounded: a model is untrusted
        name = n.get("label") if isinstance(n.get("label"), str) and n["label"] else n.get("id")
        out.append({"level": "warning", "code": "icon-missing", "rule": "icon-missing", "path": f"{path}.props.icon", "ids": [n["id"]] if isinstance(n.get("id"), str) else [],
                    "message": f"icon-missing: the {rs[p]['vendor']} pack (pin {rs[p]['label']}) has no icon {json.dumps(i)} for {json.dumps(name)}: it is drawn with a glyph",
                    "fix": (f"Did you mean {' or '.join(json.dumps(x) for x in near)}? " if near else "")
                    + f"Write an icon id of the pack in props.icon: `umlimator.py pack ids {p}` lists them, and a word after it filters them."})
    return out


def cmd_pack(a):
    """`pack list` and `pack fetch` (umlimator_packs.py), and `pack ids PACK [WORD...]`: the icon ids a fetched pack has, one
    a line, those that hold every WORD (letter case aside) when any is given. A card names one in props.icon."""
    if a.what != "ids":
        return packs().main(a)
    P = packs()
    rs = P.rows()
    row = rs.get(a.pack) or sys.exit(f"pack ids: no pack {a.pack!r}; packs: {', '.join(rs)}")
    ids = P.ids_of(a.pack, row)
    if ids is None:
        sys.exit(f"pack ids: the {row['vendor']} pack is not fetched, and its icon ids are read from it: "
                 f"`umlimator.py pack fetch {a.pack}` fetches it after showing its terms")
    words = [w.lower() for w in a.words]
    hits = [i for i in sorted({*ids, *(k for k, c in row.get("category", {}).items() if c in ids)}, key=str.lower) if all(w in i.lower() for w in words)]
    if not hits:
        sys.exit(f"pack ids: no icon id of the {row['vendor']} pack holds {' and '.join(json.dumps(w) for w in a.words)}")
    print("\n".join(hits))


def ids_on(m, path):
    """The ids the place `path` (validate()'s, as views[2].nodeIds[4] or edges[10]) passes through: each object's id, a line's
    ends, and the id it ends on."""
    out, at = [], m
    for key, i in re.findall(r"([^.\[\]]+)|\[(\d+)\]", str(path)):
        at = (at.get(key) if isinstance(at, dict) else None) if key else (at[int(i)] if isinstance(at, list) and int(i) < len(at) else None)
        if isinstance(at, dict):
            out += [at[k] for k in ("id", "from", "to") if isinstance(at.get(k), str)]
    if isinstance(at, str) and at not in out and re.search(r"(?:Ids?|from|to|parent|opensView|view)$", str(path).split(".")[-1].split("[")[0]):
        out.append(at)
    return list(dict.fromkeys(out))


CAUSES = ("unknown-property", "unknown-type", "unknown-diagram", "diagram-needs-schema-version", "unknown-kind", "diagram-on-model")


def a_cause(f):
    """Whether the problem is a misspelt or misplaced name (of a field, a type, a diagram, an id): by its code, or by a fix
    that names what was most likely meant."""
    return f.get("code") in CAUSES or (isinstance(f.get("fix"), str) and f["fix"].startswith("Did you mean"))


def counted(n, word):
    return f"{n} {word}{'' if n == 1 else 's'}"


def warn_model(found, cmd, strict, say=True, drawn=True):
    """validate()'s problems said on stderr, one line each (unless not `say`), and under each the one sentence validate()
    gives on what to change (its `fix`), when it gives one; with --strict, the end of the command when there are any, or
    when there was no Node to ask. A model with an error that was drawn all the same (a diagram type's rule it breaks) ends
    with one line that counts them and names --strict, since they leave the exit status as it is without it (not `drawn`:
    the command is about to fail for a reason of its own, or --strict is about to say the count itself)."""
    fixes = set()  # a fix is said once, under the first problem it answers: forty lines to one missing card repeat nothing
    # a misspelt name (of a field, a type, a diagram) is said first: the problems after it are mostly what it led to
    for f in sorted(found or [], key=lambda f: not a_cause(f)) if say else []:
        where = f.get("path") or "the model"
        print(f"{cmd}: {f.get('level', 'warning')} at {where}" + (f" ({', '.join(f['ids'])})" if f.get("ids") else "") + f": {f.get('message')}",
              file=sys.stderr)
        fix = f["fix"].strip() if isinstance(f.get("fix"), str) else ""
        if fix and fix not in fixes:
            fixes.add(fix)
            print(f"  fix: {fix}", file=sys.stderr)
    errors = sum(1 for f in found or [] if f.get("level") == "error")
    if say and drawn and errors and not strict:
        rest = len(found) - errors
        print(f"{cmd}: the model has {counted(errors, 'error')}" + (f" and {counted(rest, 'warning')}" if rest else "") + " (above). The page is drawn all the same and they leave the exit status as it is: "
              f"add --strict to exit 1 on any problem", file=sys.stderr)
    if strict and found is None:
        sys.exit(f"{cmd} --strict: the model's own check needs Node.js 18 or later, and it did not run")
    if strict and found:
        sys.exit(f"{cmd} --strict: the model has {len(found)} problem{'s' if len(found) > 1 else ''} validate() finds (above)")


def page_model_of(page):
    """The model a page draws (a diff page's is under `map`), for validate()."""
    data = page_data(page)[0]
    return data if "nodes" in data else (data.get("map") if isinstance(data.get("map"), dict) else {})


MODDLE = "bpmn-moddle@10.3.1"  # the version the adapter is tested with (notes/milestone-4b.md §12.1, decision 24)


def bpmn(fn, a, *args):
    """readBpmnXml or writeBpmnXml (src/readers/bpmn-xml.js) run in Node with a bpmn-moddle the user installed, found in
    --moddle, else UMLIMATOR_BPMN_MODDLE, else the working folder (notes/milestone-4b.md §12.4)."""
    node = node_bin() or sys.exit(f"{a.cmd}: BPMN is read and written by the module's adapter in Node.js 18 or later: install Node")
    adapter = HERE / "src" / "readers" / "bpmn-xml.js"
    if not adapter.is_file():
        sys.exit(f"{a.cmd}: BPMN's adapter is src/readers/bpmn-xml.js, which this copy of umlimator does not have: use a full clone of the repository")
    # read against the working folder, as every path the CLI is given: Node's createRequire refuses a relative one, and its
    # error was said as bpmn-moddle not found (audit 26)
    folder = os.path.abspath(a.moddle or os.environ.get("UMLIMATOR_BPMN_MODDLE") or os.getcwd())
    code = ("import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import path from 'node:path';"
            f"let f, B; try {{ f = createRequire(path.join({json.dumps(folder)}, 'x')).resolve('bpmn-moddle'); }} catch {{ process.exit(3); }}"
            "try { B = (await import(pathToFileURL(f))).BpmnModdle; } catch {} if (typeof B !== 'function') process.exit(4);"
            f"const BpmnModdle = B, u = await import({json.dumps(adapter.as_uri())});"
            "let s = ''; process.stdin.setEncoding('utf8'); for await (const c of process.stdin) s += c; const a = JSON.parse(s);"
            # export with no geometry given: the type's layout of the view (lib/umlimator-all.js), a pool's or lane's its band,
            # an expanded sub-process its frame, every other node its box, a line its points (notes/milestone-4b.md §12.3, 4b.5)
            f"if ({json.dumps(fn)} === 'writeBpmnXml' && a[2] == null) {{ const g = (await import({json.dumps((HERE / 'lib' / 'umlimator-all.js').as_uri())})).layout(a[0], a[1]), at = new Map();"
            "if (g.map) throw new Error('export: view is a map, not BPMN (schemaVersion 2 required)');"
            "for (const n of [...g.nodes, ...(g.families || []), ...(g.bands || [])]) if (typeof n.id === 'string' && !n.id.startsWith('\\u0000')) at.set(n.id, { id: n.id, x: n.x, y: n.y, w: n.w, h: n.h });"
            "a[2] = { nodes: [...at.values()], edges: g.edges.filter(e => e.id).map(e => ({ id: e.id, pts: e.pts })) }; }"
            f"process.stdout.write(JSON.stringify(await u[{json.dumps(fn)}](...a, BpmnModdle())));")
    r = run([node, "--input-type=module", "-e", code], input=json.dumps(args))
    if r.returncode in (3, 4):
        why = f"not found in {folder}" if r.returncode == 3 else f"the one in {folder} has no BpmnModdle export: an older or another package"
        sys.exit(f"{a.cmd}: BPMN needs bpmn-moddle: npm install {MODDLE} ({why}; --moddle DIR or UMLIMATOR_BPMN_MODDLE names another folder)")
    if r.returncode:
        sys.exit(node_error(r.stderr, r.returncode))
    return json.loads(r.stdout)


DOCS_HREF = re.compile(r"(?:https?://|[./]|[A-Za-z0-9_-])[^\x00-\x1f\x7f\s<>\"'`]*")  # a web address or a relative path: never javascript: or data:


def cmd_render(a):
    if not Path(a.model).is_file():
        sys.exit(f"no model at {a.model}")
    if a.docs is not None and (
        not DOCS_HREF.fullmatch(a.docs)
        or re.match(r"[\\/]{2}", a.docs)
        or (re.match(r"(?i)[a-z][a-z0-9+.-]*:", a.docs) and not re.match(r"(?i)https?://[^\s/\\?#]", a.docs))
    ):
        sys.exit(f"render: --docs {a.docs!r} is not a web address (http:// or https://) or a relative path")
    brand_css = None
    brand_skin = None
    if getattr(a, "brand", None):
        bp = Path(a.brand)
        if not bp.is_file():
            sys.exit(f"render: no brand profile at {a.brand}")
        sys.path.insert(0, str(HERE))
        import umlimator_brand as brand_mod
        prof = read_json(bp)
        brand_css = brand_mod.build_brand_css(prof)
        if isinstance(prof.get("skin"), str) and prof["skin"].strip():
            brand_skin = prof["skin"].strip()
    skin = getattr(a, "skin", None) or brand_skin
    grid = getattr(a, "grid", None)
    asked = read_json(a.model)
    found = with_icons(validating(asked), asked)  # beside the engine's run
    link = getattr(a, "source_link", None)
    if link is not None and not re.fullmatch(r"https?://[^\s/\\?#][^\s]*", link):
        sys.exit(f"render: --source-link {link!r} is not a web address (http:// or https://)")
    model = page_model(a.model, a.out, skin=skin, grid=grid, source_link=link)
    try:
        said = render(a, model, brand_css=brand_css, skin=skin, found=found)
    finally:
        untemp(model)
    warn_model(said.get("validate"), "render", a.strict)


def render(a, model, show=print, brand_css=None, skin=None, found=None):
    """The page at a.out, then (without --no-check) the engine's layout check. The engine writes a file of its own beside
    a.out, which replaces a.out once it succeeded: a model it rejects leaves the previous page as it was, and only the
    reason is said (stderr, exit 1). The check takes no screenshots (visual_cmd): nothing read them. found: validating()'s
    call, whose problems the report holds as `validate`."""
    args = ["render", "--map", model, "--no-open"]
    if a.no_check:
        args.append("--no-check")
    model_data = json.loads(Path(model).read_text(encoding="utf-8"))
    if getattr(a, "no_optimize", False) or all(isinstance(v, dict) and v.get("layout") for v in model_data.get("views") or [{}]):
        args.append("--no-optimize")  # every view laid out already: the layout search would bake nothing (and stalls on a large page)
    with tempfile.TemporaryDirectory() as tmp, replacing(a.out) as page:
        docs = getattr(a, "docs", None)  # passed only when given: a test's stand-in for visual_cmd takes (tmp, *args)
        vc_kw = {"docs": docs} if docs is not None else {}
        if "model_data" in inspect.signature(visual_cmd).parameters:
            vc_kw["model_data"] = model_data
            if getattr(a, "all_packs", False):
                vc_kw["all_packs"] = True
            if brand_css:
                vc_kw["brand_css"] = brand_css
            if skin or (isinstance(model_data.get("skin"), str) and model_data["skin"].strip()):
                vc_kw["skin"] = skin or model_data["skin"].strip()
        # the engine asks git what page_model and replacing asked already (TOPS); stamp: what write_page puts in meta.generated
        env = {"UMLIMATOR_GIT_TOPS": json.dumps(TOPS), "UMLIMATOR_STAMP": stamp(getattr(a, "no_stamp", False))}
        r = run(visual_cmd(tmp, *args, "--out", str(page), *([] if a.no_check else ["--shots", tmp]), **vc_kw),
                env=env, **(getattr(a, "bound", None) or {}))
        out = r.stdout + r.stderr
        if r.returncode not in (0, 2) or not page.is_file():
            # the engine's reason names no place in the model: validate()'s problems, each with its path and its fix, are
            # said first, so a model the engine rejects (a line to a card that is not there, a card with no id) says where
            if found:
                warn_model(found(), "render", False, drawn=False)
            sys.exit(out.strip()[-2000:] or f"the engine failed (exit status {r.returncode})")
    i = r.stdout.find("{")  # the engine's report; what it says on stderr (a cache it cannot keep) is passed on, never read as it
    try:
        rep = json.loads(r.stdout[i:]) if i >= 0 else {}
    except json.JSONDecodeError:
        rep = {}
    if r.stderr.strip():
        print(r.stderr.strip(), file=sys.stderr)
    chk = rep.get("check", {})
    if chk.get("errors"):  # a check that timed out or never reported is not a clean check
        if found:  # the model's own problems are said first, as before any other end of this command: the page is written
            warn_model(found(), "render", False, drawn=False)
        sys.exit(f"{a.out} is written, but its check did not complete: " + "; ".join(chk["errors"]))
    if chk.get("skipped"):  # no Chrome: the engine drew no check, so none is claimed (audit 10)
        print(f"{a.out} is written, but its layout check was skipped: {chk['skipped']}", file=sys.stderr)
    # the counts check gives the same page, each problem by kind_of: the engine's own call any message holding " cross" a
    # crossing, a broken rule among them, and have no key for rules (audit 44)
    ids = views_of(a.out) if chk.get("overlaps") else []  # read once: the page is megabytes and a big view has thousands of findings
    counts = counts_of(chk.get("overlaps", []), None, ids) if isinstance(chk.get("counts"), dict) else chk.get("counts")
    said = {"out": str(Path(a.out).resolve()), "bytes": rep.get("bytes"), "checked": not (a.no_check or chk.get("skipped")), "counts": counts,
            "problems": chk.get("overlaps", []), "errors": chk.get("errors", []), **({"skipped": chk["skipped"]} if chk.get("skipped") else {})}
    if found:
        said["validate"] = found()
    show(as_json(said, indent=1))
    if piled := [o for o in chk.get("overlaps", []) if kind_of(o, None, ids) == "drawnOverlap"]:  # the page draws cards on top of each other
        warn_model(said.get("validate"), "render", False, drawn=False)
        sys.exit(f"{a.out} is written, but it draws cards on top of each other: {piled[0]}")
    return said


def quiet(*a, **k):
    pass


def render_model(m, near, out, base=None, base_near=None, view_sources=None, base_folder=True, **bound):
    """A model made here (a diff, a drift) as a page, without its layout check: a copy sits next to the file `near` for
    the render, so it is drawn as that file would be. base: the model before an edit, which the page draws it against
    (stableFrom): the cards the edit left alone keep their cells (docs/diagrams/notes/layout-flow.md section 8). base_near:
    the before model's own file (default `near`), whose folder its intake logos are read from, as the page's own are (unless
    base_folder is False because the before folder is missing or blocked). bound: run()'s timeout and started, for the
    engine's run (the MCP server stops a render that runs too long, or is cancelled)."""
    stable = isinstance(base, dict)
    if stable and base_folder:  # a model before whose folder is gone or blocked is drawn against as it is: nothing is written or read elsewhere for it
        base = baked(base, base_near or near, bound)
    tmp = temp_json(m, near, ".change.json")
    try:
        model = page_model(tmp, out, source=near, view_sources=view_sources)
        try:  # drawn against base: the page's own layout search would bake cells of its own over the ones base gives
            rep = render(argparse.Namespace(out=str(out), no_check=True, no_optimize=stable, bound=bound), model, show=quiet)
        finally:
            untemp(model)
    finally:
        untemp(tmp)
    if stable:
        with_base(Path(rep["out"]), base, Path(base_near or near).resolve().parent if base_folder else None)
    return rep


def baked(base, near, bound=None):
    """base with each view's cells as `render` bakes them (the layout search, visual.py's page_layouts), so a page drawn
    against base keeps each card the edit left alone where `render` drew it before the edit. Drawn against base as laid
    out without the search, and with the page's own search baked over it, the benchmark's m30 edits kept 83 and 77 percent
    of the cards' order, where a fresh render kept 83 and 93. A view with a layout of its own keeps it."""
    views = base.get("views") if isinstance(base.get("views"), list) else []
    if all(not isinstance(v, dict) or v.get("layout") for v in views):
        return base
    try:
        tmp = temp_json(base, near, ".base.json")
    except SystemExit:  # its folder cannot be written: drawn against as it is
        return base
    try:
        with tempfile.TemporaryDirectory() as d:
            page = Path(d) / "base.html"
            model = page_model(tmp, page, source=near)
            try:
                render(argparse.Namespace(out=str(page), no_check=True, bound=bound or {}), model, show=quiet)
            finally:
                untemp(model)
            data = page_data(page)[0]
    except SystemExit:  # a base the engine does not draw: drawn against as it is
        return base
    finally:
        untemp(tmp)
    vs = data.get("views") if data.get("views") is not None else (data.get("map") or {}).get("views")
    laid = {v["id"]: v["layout"] for v in (vs if isinstance(vs, list) else []) if isinstance(v, dict) and isinstance(v.get("id"), str) and isinstance(v.get("layout"), dict)}
    out = json.loads(json.dumps(base))
    for v in out["views"]:
        if isinstance(v, dict) and not v.get("layout") and isinstance(v.get("id"), str) and v["id"] in laid:
            v["layout"] = laid[v["id"]]
    return out


def with_base(page, base, folder):
    """The page drawn against base: its JSON in a #umlimator-base script the page's template reads, before the page's own
    script (every '<' in it escaped by script_json, as the page's own data block is, so no text in the model, such as '<!--'
    then '<script', ends the script or opens a state its </script> no longer closes: audit 8, audit 66). The base goes through own_media as every page
    model does: its ENGINE_ONLY keys (files, hunks, areas, fileNotes, stats) and any address a browser would fetch never reach
    the page (risks.md S1, S2, audit 33). Its intake logos are read from `folder`, the before model's own folder, as page_model
    reads the page's: the page's folder let a before model inline any SVG file under --out's folder (audit bh1). Its notes are
    not said again: the page's own model said the same ones."""
    base = json.loads(json.dumps(base))
    with contextlib.redirect_stderr(io.StringIO()):
        own_media(base, folder, "base")
    text = page.read_text(encoding="utf-8")
    tag = '<script id="umlimator-base" type="application/json">' + script_json(base) + "</script>\n"
    at = text.find('<script id="visual-data"')
    write(page, text[:at] + tag + text[at:] if at >= 0 else text)


def shots(page, out, views):
    """Stills of these views, for a document (no CHECK tab or drill-down pill): their PNG paths, and why a view has none.
    The pictures are extras here: no Chrome, or a view Chrome cannot draw, leaves them out and says so."""
    if not (out and views):
        return [], {}
    try:
        done, failed, _ = stills(Path(page), Path(out), views, reader=True, again=True)
    except ChromeError as e:  # no Chrome at all
        return [], {v: str(e) for v in views}
    return [s["png"] for s in done], failed


def no_pictures(failed):
    """The views a diff or drift has no picture of, by reason, in one line."""
    by = {}
    for v, why in failed.items():
        by.setdefault(why, []).append(v)
    return "; ".join(f"no picture of {', '.join(vs)}: {why}" for why, vs in by.items())


def cmd_diff(a):
    """What changed from BEFORE to AFTER, on one map: the after model with each card and line marked added, changed or
    removed (removed ones faded, where they were), the summary in words, and stills of the views that show a change.
    With --base, every model file the working tree changed since that git ref, each as a page in --out, and a summary.md
    for a pull request (the diff Action posts it)."""
    if a.base:
        return diff_since(a)
    if len(a.files) != 2:
        sys.exit("diff: give BEFORE.json and AFTER.json, or --base REF")
    before, after = map(read_model, a.files)
    if a.stills:
        stills_folder(a.stills, "--stills")  # before any work: the page and the summary are not left half done (audit 22)
    r = diff_page(before, after, a.files[1], a.out, a.stills, stable=a.stable, story=a.story, before_near=a.files[0])
    print(as_json({k: v for k, v in r.items() if k != "model"}, indent=1))
    if r.get("stillsFailed"):
        print(f"diff: {no_pictures(r['stillsFailed'])}", file=sys.stderr)


def diff_page(before, after, near, out, stills=None, unchanged=True, stable=True, story=False, before_near=None, before_folder=True):
    """The diff of two models as a page at `out` (and stills). unchanged=False: none for a diff of nothing, as diff --base
    leaves a model re-indented or with its keys reordered out (audit 32: its page was written, and its render's time spent).
    stable (the default, layout-flow.md section 12 step 14): the page draws the model after against the model before, so the
    cards the change left alone keep their cells; False draws it fresh.
    story: each view that shows a change gets a story of it (storyFromDiff, told on the diff's model), in the page's Stories
    menu, and the answer names them. before_near: the before model's file when it is not `near` (diff BEFORE AFTER), whose
    folder the page's base reads its intake logos from (when before_folder is True; False prevents falling back to `near`)."""
    d = js("diff", before, after, {"stable": bool(stable)})
    if not d["summary"] and not unchanged:
        return {"summary": [], "views": d["views"], "model": d["model"]}
    m = d["model"]
    told = []
    if story:  # a story of each view's change, on the page's own model (which draws the removed cards and lines too)
        mine = {s.get("id") for s in m.get("stories") or [] if isinstance(s, dict)}
        for v in d["views"]:
            sid = f"diff-{v}"
            while sid in mine:
                sid += "-2"
            try:
                told.append(js("storyFromDiff", before, after, v, {"on": "diff", "id": sid}))
                mine.add(sid)
            except SystemExit:  # a view whose change draws nothing the story can name (a moved view): no story
                pass
        if told:
            m["stories"] = [*(m.get("stories") if isinstance(m.get("stories"), list) else []), *told]
    m["title"] = f"{title_of(m, near)}: what changed"
    view_sources = None
    if before_near is not None or not before_folder:
        lst = lambda x: x if isinstance(x, list) else []
        def vkey(v):
            vid = v.get("id") if isinstance(v, dict) else None
            return None if vid is None else (type(vid), vid) if isinstance(vid, (str, int, float, bool)) else json.dumps(vid, sort_keys=True)
        before_ids = {k for v in (lst(before.get("views")) if isinstance(before, dict) else []) if (k := vkey(v)) is not None}
        after_ids = {k for v in (lst(after.get("views")) if isinstance(after, dict) else []) if (k := vkey(v)) is not None}
        gone_ids = before_ids - after_ids
        bfolder = Path(before_near).resolve().parent if (before_folder and before_near is not None) else None
        bsaid = before_near if before_near is not None else near
        view_sources = {
            i: (bfolder, bsaid)
            for i, v in enumerate(lst(m.get("views")))
            if (k := vkey(v)) is not None and k in gone_ids
        } or None
    rep = render_model(m, near, out, d.get("stableFrom") if stable else None, before_near, view_sources=view_sources, base_folder=before_folder)
    pngs, failed = shots(out, stills, d["views"])
    return {"out": rep["out"], "summary": d["summary"], "views": d["views"], **({"stories": [s["id"] for s in told]} if story else {}),
            "stills": pngs, **({"stillsFailed": failed} if failed else {}), "model": m}


def model_of(text, where=None):
    """A file's bytes as (its map model, or None; why it is not JSON, or None). json.loads reads UTF-8 (a BOM too),
    UTF-16 and UTF-32; bytes that are none of them are not JSON (UnicodeDecodeError is a ValueError). JSON too deep for
    Python's parser is a RecursionError: said, not a traceback that ends the summary of every other file (audit 20)."""
    if text is None:
        return None, None
    try:
        m = load_json(text, where)
    except (ValueError, RecursionError) as e:
        return None, e
    return (m if isinstance(m, dict) and isinstance(m.get("nodes"), list) and isinstance(m.get("views"), list) else None), None


def diff_since(a):
    no_git("diff --base")
    # git's output as bytes, each path decoded as the file system names it, never with the locale's code page: under Latin-1
    # a checkout path or a model name holding a non-ASCII letter was mojibake, so an edited model read as removed or not
    # changed (audit 74). A pathspec is written to git the same way; what git says (an error) is UTF-8 text
    def git(*x, env=None, put=None):
        r = subprocess.run([*git_cmd(), "-c", "core.quotepath=false", *x], capture_output=True, env=child_env(env), input=None if put is None else os.fsencode(put))
        return subprocess.CompletedProcess(r.args, r.returncode, os.fsdecode(r.stdout), r.stderr.decode("utf-8", "replace"))
    shown = lambda x: os.fsencode(x).decode("utf-8", "replace")  # a path as the summary writes it: UTF-8, as git stores it
    # --base is a ref, never an option: a value starting with '-' (--output=FILE) went to git diff as its own option and
    # wrote a file (audit 67). It is refused, and the ref is resolved once, after --end-of-options, to the object id each
    # git call below reads, so no call is given the text itself
    if a.base.startswith("-"):
        sys.exit(f"diff --base: {a.base!r} is not a git ref (a ref never starts with '-')")
    rev = git("rev-parse", "--verify", "--quiet", "--end-of-options", a.base)
    if rev.returncode or not rev.stdout.strip():
        sys.exit(f"diff --base: git knows no ref {a.base!r} here" + (f" ({rev.stderr.strip()})" if rev.stderr.strip() else ""))
    base = rev.stdout.strip()
    # a new model not yet added to git is a working-tree change too, named from the top as diff's are (audit 10)
    new = git("ls-files", "-z", "--others", "--exclude-standard", "--full-name", "--", *(a.models or ["*.json"]))
    top = Path(git("rev-parse", "--show-toplevel").stdout.strip())  # git names files from the top, wherever diff runs
    with tempfile.TemporaryDirectory() as tmp:
        # a model moved with a plain mv, not yet added: git pairs only the paths its index holds, so each new file goes,
        # with intent to add, into a copy of the index, which the rename detection then reads; the user's own index is
        # never written (audit 25). Names are passed as literal paths, never read as patterns; should git refuse the
        # copy, the moves are found as before
        index, env = Path(git("rev-parse", "--git-path", "index").stdout.strip()), None
        if new.stdout.strip("\0") and index.is_file():
            shutil.copyfile(index, Path(tmp) / "index")
            env = {**os.environ, "GIT_INDEX_FILE": str(Path(tmp) / "index")}
            added = git("-C", str(top), "add", "-N", "--pathspec-from-file=-", "--pathspec-file-nul",
                        env=env, put="\0".join(f":(top,literal){x}" for x in new.stdout.split("\0") if x))
            env = env if added.returncode == 0 else None
        # renames found (audit 24): a model only moved or renamed is its old version against its new, not one map removed
        # and one added; an R row is its status, the old path and the new
        changed = git("diff", "--name-status", "-z", "-M", base, "--", *(a.models or ["*.json"]), env=env)
        if changed.returncode and env:
            env, changed = None, git("diff", "--name-status", "-z", "-M", base, "--", *(a.models or ["*.json"]))
        # git pairs a rename only when both paths are in the pathspec: a model moved into --models' folder from outside it
        # read as one added (audit 30). The renames of a diff of every path pair those, each kept when its new path is one
        # the pathspec takes in (a model moved out of the folder stays one removed from it)
        every = git("diff", "--name-status", "-z", "-M", base, env=env) if a.models and changed.returncode == 0 else None
    if changed.returncode:
        sys.exit(changed.stderr.strip())

    def name_status(out):
        """git diff --name-status -z's rows as (each path a row names, newest last; {new path: old} for each rename; the
        paths a D row names, deleted from the working tree)."""
        rows, moved, names, gone, i = out.split("\0"), {}, [], set(), 0
        while i + 1 < len(rows):
            if rows[i][:1] in ("R", "C") and i + 2 < len(rows):
                if rows[i][:1] == "R":
                    moved[rows[i + 2]] = rows[i + 1]
                names.append(rows[i + 2])
                i += 3
            else:
                names.append(rows[i + 1])
                if rows[i][:1] == "D":
                    gone.add(rows[i + 1])
                i += 2
        return names, moved, gone
    names, moved, gone = name_status(changed.stdout)  # moved: each new path, the old path its version at --base is read from
    if every is not None and every.returncode == 0:
        # the whole diff's pairing wins over the pathspec's, which pairs only among the paths it takes in: a model moved in
        # and another moved out in one change read as one moved from the other (audit 31). A pair the whole diff does not
        # make, where it pairs the old path with another new one, is dropped, and the old path not paired any more is a
        # model removed from the folder; with no pairing of either path in the whole diff, the pathspec's stands
        whole = name_status(every.stdout)[1]
        olds, paired = set(moved.values()), {old: new for new, old in whole.items()}
        for new_path in set(names):
            if new_path in whole:
                moved[new_path] = whole[new_path]
            elif new_path in moved and paired.get(moved[new_path], new_path) != new_path:
                del moved[new_path]
        names += sorted(olds - set(moved.values()))
        gone |= olds - set(moved.values())  # a model moved out of the folder: gone from it
    out = Path(a.out)
    if out.exists() and not out.is_dir():
        sys.exit(f"diff --base: --out {out} is a file: name a folder for the pages and summary.md")
    make_folder(out)
    # stems: each name written in --out, casefolded: the run's own summary.md, and each model's page, stills folder and copy
    done, md, stems = [], ["<!-- umlimator-diff -->", "### Map changes", ""], {"summary.md"}
    # a path (or, folder=True, its folder) that resolves inside the checkout with no symbolic link on the way below its top
    # a path that is itself a symbolic link never counts, even one whose target is gone (a dangling link: written through)
    inside = lambda p, folder=False: not p.is_symlink() and (q := p.parent if folder else p).exists() and (q.is_dir() or not folder) and q.resolve().is_relative_to(top.resolve()) \
        and not any(x.is_symlink() for x in [q, *q.parents] if x.is_relative_to(top) and x != top)
    def linked_model(p, old):
        """Whether a file diff --base does not read (a link, or one under a linked folder) could be a model: its version at
        --base was one, or its target is a file inside the checkout that is one now, or it is a link out of the checkout named
        .json. A target outside the checkout is never opened, not even to look at it: what is said of a link out must depend
        only on what the pull request wrote, or a pull request could learn which files on the runner hold which words (the
        security review of audit 45; a link out named .json was dropped unsaid, "No map model changed.", audit 45)."""
        if old.returncode == 0 and model_of(old.stdout)[0] is not None:
            return True
        try:
            q = p.resolve()
            if q.is_relative_to(top.resolve()):
                return q.is_file() and model_of(q.read_bytes())[0] is not None
        except (OSError, RuntimeError, ValueError):
            return False
        return p.name.lower().endswith(".json")
    untracked = set(new.stdout.split("\0")) - {""}  # a D row's path a new, untracked file holds again: read from the disk
    for name in dict.fromkeys(filter(None, names + ([] if env else new.stdout.split("\0")))):  # with the copy, diff named the new ones
        was = moved.get(name, name)
        # bytes: a file need not be UTF-8. cat-file, as git show reads a rev:path it cannot find as a pathspec, so a new
        # model named a*.json was its version at --base, empty, and no JSON (audit 25)
        old = subprocess.run([*git_cmd(), "cat-file", "blob", f"{base}:{was}"], capture_output=True, env=child_env())
        # the file's name in the summary: a code span of its own, and the one it moved from
        span = lambda x: "`" + flat(shown(x).replace("`", "'"), code=True) + "`"
        fname = span(name) + (f" (moved from {span(was)})" if was != name else "")
        # a model file that is a symbolic link, or sits in a folder that is one, or resolves outside the checkout, is not
        # read: a pull request could point it at another checkout's file, whose labels and logos would go into the comment
        # and the page (audit 20, the security review)
        # Only a file that could be a model is said (audit 44: a shared tsconfig.json linked in was a map that cannot be read):
        # one that was a model at --base, or a link whose target, inside the checkout, is one (reading it leaks nothing), or
        # whose target outside holds "nodes" and "views" (only searched for them, audit 45)
        try:  # a file the system cannot look at (its whole path is longer than a path is here) is said, as one it cannot read is
            os.lstat(top / name)
        except (FileNotFoundError, NotADirectoryError):
            pass
        except (OSError, ValueError) as e:
            why = f"it cannot be looked at ({getattr(e, 'strerror', None) or e})"
            done.append({"file": shown(name), "error": why})
            md += [f"**{fname}**: cannot be read: {why}", ""]
            continue
        if ((top / name).is_symlink() or (top / name).is_file()) and not inside(top / name):  # a dangling link too
            if not linked_model(top / name, old):
                continue
            why = "it is a symbolic link, or resolves outside the checkout: not read"
            done.append({"file": shown(name), "error": why})
            md += [f"**{fname}**: cannot be read: {why}", ""]
            continue
        # its version now: the file, unless git says it was deleted (a D row), so on a disk that ignores case a model git says
        # was deleted (Map.json) is not read from the one that replaced it (map.json, audit 41). Absence is git's word, not the
        # disk's spelling: a model git still tracks as modified (M Map.json) after a plain mv to map.json, or in a folder the
        # checkout spells Docs/ where git says docs/, is read as edited (audit 42)
        texts = (old.stdout if old.returncode == 0 else None, (top / name).read_bytes() if (top / name).is_file() and not (name in gone and name not in untracked) else None)
        (before, e1), (after, e2) = model_of(texts[0], f"{name} at {a.base}"), model_of(texts[1], name)
        # a model that no longer parses (a conflict marker, a cut) is a change to say, not a file to skip; other JSON that
        # does not parse (a tsconfig.json with comments) is not a model, and neither is a file not named .json (a guide in
        # Markdown that names "nodes" and "views", under a folder pathspec: audit 36) unless its other version was a model
        js = lambda x: x.lower().endswith(".json")
        why = [f"{at} nests too deep to read" if isinstance(e, RecursionError) else f"{at} is not valid JSON ({e})"
               for at, e, t, other in ((f"its version at {a.base}", e1, texts[0], after), ("it", e2, texts[1], before))
               if e and (other or (js(name) or js(was)) and (isinstance(e, RecursionError) or b'"nodes"' in t and b'"views"' in t))]
        if not why and before and texts[1] is not None and after is None:  # a key mistyped: not a deletion (audit 10)
            why = ["it is no longer a map model (its nodes and views are not both lists)"]
        if not why:  # each version as render reads it, said under its own version (audit 11)
            why = [f"{at}: " + "; ".join(bad) for at, x in ((f"its version at {a.base}", before), ("it", after)) if x and (bad := not_objects(x))]
        if why:
            done.append({"file": shown(name), "error": "; ".join(why)})
            md += [f"**{fname}**: cannot be read: " + flat("; ".join(why)), ""]
            continue
        if not (before or after):
            continue  # JSON, but not a map model
        if was != name and before == after:
            continue  # only moved: nothing on the map changed, so no page and no stills (audit 24)
        # a model in a dot folder (.github/maps/x.json) or literally named .json at the root: a page and stills folder
        # named .github-maps-x or .html would be hidden, and the Action's artifact leaves hidden names out (audit 25); its
        # leading dot is written as still_names writes one before stripping .json so root .json becomes %2Ejson, not ''
        # (which made out / stem equal out itself and spilled .stills/ and view images into --out root)
        stem = name.replace("/", "-")
        stem = "%2E" + stem[1:] if stem.startswith(".") else stem
        if stem.endswith(".json"):
            stem = stem[:-5]
        # a name holding " : < > | * ? or a control character: the Action's artifact refuses the whole upload (audit 27)
        stem = NOT_IN_NAMES.sub(lambda c: f"%{ord(c[0]):02X}", stem)
        # a deep path: a file name holds 255 bytes, so a long stem is cut and hashed as still_names cuts a view id (audit 26)
        if len(os.fsencode(stem)) > 200:
            stem = os.fsdecode(os.fsencode(stem)[:180].decode(errors="ignore").encode()) + "-" + hashlib.sha256(os.fsencode(name)).hexdigest()[:8]
        # a/b-c.json and a-b/c.json; and docs/Map.json and Docs-map.json, one file on a disk that ignores case (macOS,
        # Windows), as still_names does for view ids (audit 21). A stem's names are its page, its stills folder and its
        # copy, none of them one already written: summary.md.json's stills folder was summary.md, and the summary was
        # never written (audit 28); x.json.json's folder was x.json's copy
        mine = lambda x: {x.casefold(), f"{x}.html".casefold(), f"{x}.json".casefold()}
        if mine(stem) & stems:
            stem += "-" + hashlib.sha256(os.fsencode(name)).hexdigest()[:6]
        stems |= mine(stem)
        try:
            # a removed model is drawn from a copy in its own folder while that folder is there, so its intake logos resolve
            # and messages name it; else beside the pages (audit 19)
            # the copy is written there only when its folder resolves inside the checkout and no folder on the way is a
            # symbolic link, so a deleted model never writes outside it (audit 19)
            near = top / name if after or inside(top / name, folder=True) else out / f"{stem}.json"
            before_near = (top / was if was != name
                           else top / name if not after and not inside(top / name, folder=True)
                           else None)
            before_folder = inside(before_near, folder=True) if before_near is not None else True
            r = diff_page(before, after, near, out / f"{stem}.html", out / stem, unchanged=False, stable=a.stable, story=a.story,
                          before_near=before_near, before_folder=before_folder)
        except (SystemExit, Exception) as e:  # the module failed on this model (js() ends the CLI), or an odd one: said for this file, and the rest go on
            why = str(e.code if isinstance(e, SystemExit) else e)
            done.append({"file": shown(name), "error": why})
            md += [f"**{fname}**: cannot be diffed: {flat(why)}", ""]
            continue
        if not r["summary"]:
            continue
        done.append({"file": shown(name), **({"movedFrom": shown(was)} if was != name else {}), **{k: v for k, v in r.items() if k != "model"}})
        md += [f"**{fname}**: " + flat(", ".join(r["views"])) if r["views"] else f"**{fname}**", ""]
        try:  # a sketch that fails costs this file its sketch, never the summary of the rest (audit 54)
            drawn = sketch(r["model"], after=after or {}, before=before or {})
        except Exception as e:
            drawn = [f"_No sketch: {flat(str(e))}._"]
        md += [f"- {flat(s)}" for s in r["summary"]] + [""] + drawn + [""]
        if r.get("stillsFailed"):
            said = no_pictures(r["stillsFailed"])
            md += [f"_{flat(said[:1].upper() + said[1:])}._", ""]  # view ids are model words (audit 11)
    if not done:
        md += ["No map model changed."]
    write(out / "summary.md", capped("\n".join(md)) + "\n")
    print(as_json(done, indent=1))


def capped(md, most=60000):
    """The summary, cut short under GitHub's 65536 characters for a comment (the Action adds its links after it): at a line,
    never inside a sketch, and saying so. Past the limit GitHub refuses the comment, and the last push's would stay."""
    if len(md) <= most:
        return md
    cut = md[:md.rfind("\n", 0, most - 200)]
    if cut.count("\n```") % 2:  # inside a sketch: before it
        cut = cut[:cut.rfind("\n```mermaid")]
    return cut + "\n\n_The rest is cut: a comment holds up to 65536 characters. Every change is in the pages and stills._"


def flat(s, code=False):
    """A model's words (labels, view ids) for one Markdown line of the summary a bot posts: one line, read as written (no
    tag, emphasis or link of GitHub's: List<Order> stays whole), and no backtick that opens a code block. In a code span
    (`code`) only the line: a code span shows an escape as it is. An @ is followed by a word joiner, so a label such as
    @Transactional or "calls @ops" mentions (notifies) no one; so is a # or GH- before a digit, so "Order #42", owner/repo#7
    or GH-12 links (and cross-references) no issue."""
    s = re.sub(r"\s*[\r\n]+\s*", " ", str(s))
    if code:
        return s
    s = re.sub(r"([\\`*_\[\]~|])", r"\\\1", html.escape(s, quote=False)).replace("@", "@\u2060")
    # GFM's extended autolinks: an address (https://, www.) and a scheme GitHub links (mailto:, xmpp:) are text (audit 21).
    # The joiner goes inside what GFM looks for: after the scheme's colon, and inside www. (a joiner after www. is read as
    # part of the domain); and with no \b, since GFM finds a scheme after _, a digit or a letter too (login_https://, audit 22)
    s = re.sub(r"(?i)(https?|ftp|mailto|xmpp):", "\\1:\u2060", s)
    s = re.sub(r"(?i)w(?=ww\.)", "\\g<0>\u2060", s)
    return re.sub(r"(#|\bGH-)(?=\d)", "\\1\u2060", s, flags=re.I)


def label_of(x, i):
    """What names an element, as the module's labelOr: its label, else its id. A number is a label, 0 too; only null and ''
    are none (audit 34: `label or id` named a card labelled 0 by its id). Written as the page writes it (String())."""
    if x is None or x == "":
        return str(i)
    if isinstance(x, bool):
        return "true" if x else "false"
    return str(int(x)) if isinstance(x, float) and x.is_integer() and abs(x) < 1e21 else str(x)


def title_of(m, path):
    """A map's title as render gives it (page_model, as visual.py's load_map): the model's, else its root view's (the first
    view with no parent, else the first view), else the file's name (audit 34: diff, drift and timelapse gave the file's)."""
    if m.get("title") is not None:
        return str(m["title"])
    vs = [v for v in m.get("views") or [] if isinstance(v, dict)]
    return str(next((v for v in vs if not v.get("parent")), vs[0] if vs else {}).get("title") or Path(path).stem)


MARKS = {"added": "#1a7f37", "changed": "#9a6700", "removed": "#cf222e"}


def sketch(m, most=60, after=None, before=None):
    """The cards a diff marks, and the cards next to them, as a mermaid flowchart: GitHub draws it in a comment or a
    job summary, so the picture needs no hosting. The map's own pictures are the stills. after: the model after the
    change, whose views tell the ones the diff removed; before: the model before it, whose lines a removed view's copies are."""
    lst = lambda x: x if isinstance(x, list) else []
    views = [v for v in lst(m.get("views")) if isinstance(v, dict)]
    # a view the diff removed comes back with its cards marked removed there and copies of its model lines marked removed
    # (so the diff page draws it gone): its cards and those lines stay in the model, so they mark nothing here; what was
    # its own (its cards, its lines) went with it (audit 56: a removed view drew its shared cards and lines as removed)
    kept = None if not isinstance(after, dict) else {v.get("id") for v in lst(after.get("views")) if isinstance(v, dict)}
    gone = lambda v: kept is not None and v.get("id") not in kept
    # a change the sketch draws: a mark, as a string; a list or object an author wrote is no mark and is left out, as the
    # module's own pictures leave it (audit 54: `[1] in MARKS` raised TypeError and the diff Action wrote no summary)
    mark = lambda x: x["change"] if isinstance(x, dict) and isinstance(x.get("change"), str) and x["change"] in MARKS else None
    is_typed = lambda v, model=m: isinstance(model, dict) and model.get("schemaVersion") == 2 and v.get("diagram") not in (None, "map")
    nodes = {n["id"]: n for n in [*lst(m.get("nodes")), *(n for v in views for n in lst(v.get("nodes")))]
             if isinstance(n, dict) and isinstance(n.get("id"), (str, int, float)) and not isinstance(n.get("id"), bool)}
    # map container boxes (views[*].containers): edges may end on a box (audit 88 [27]), and diff() only marks added/removed
    # boxes, leaving renamed or field-edited boxes unmarked, so those are checked against before/after for kept map views
    boxes, boxes_rank, live_boxes = {}, {}, set()
    for v in views:
        if not is_typed(v):
            for c in lst(v.get("containers")):
                if isinstance(c, dict) and isinstance(c.get("id"), str) and c["id"]:
                    cid = c["id"]
                    live = not gone(v) and mark(c) != "removed"
                    if live:
                        live_boxes.add(cid)
                    rank = (0 if gone(v) else 2) + (0 if mark(c) == "removed" else 1)
                    if rank > boxes_rank.get(cid, -1):
                        boxes[cid], boxes_rank[cid] = c, rank
    cards = {**nodes, **{cid: c for cid, c in boxes.items() if cid not in nodes}}
    owner, todo = {}, [(x, i) for i, n in cards.items() for x in lst(n.get("members"))]
    while todo:  # a member (a port, a part) at any depth stands for the card it is on, as the stills draw it (audit 34); a stack, not recursion
        x, i = todo.pop()
        if isinstance(x, dict):
            if isinstance(x.get("id"), str) and x["id"] not in cards:
                owner.setdefault(x["id"], i)
            todo += [(y, i) for y in lst(x.get("members"))]
    at = lambda r: r if isinstance(r, str) and r in cards else owner.get(r) if isinstance(r, str) else None
    # lifted: an end was a member, drawn on its card; a line from a card to itself (a self-transition, a reflexive call) is not
    lines = [({**e, "from": at(e.get("from")), "to": at(e.get("to")), "lifted": e.get("from") not in cards or e.get("to") not in cards}, w, e)
             for w, es in enumerate([lst(m.get("edges")), *(lst(v.get("edges")) for v in views)]) for e in es if isinstance(e, dict) and at(e.get("from")) and at(e.get("to"))]
    # a removed view's copies are the model lines as they were before the change: matched against those as well as the
    # model's, and a line with an id by its id alone (audit 57: a line re-pointed, or one with no id edited, while a view
    # that showed it was removed was sketched removed too)
    whose = lambda e: ("id", e.get("id")) if isinstance(e.get("id"), (str, int, float)) and not isinstance(e.get("id"), bool) else \
        json.dumps({k: v for k, v in e.items() if k not in ("change", "style", "edited")}, sort_keys=True, default=repr)
    model = {whose(e) for e in [*lst(m.get("edges")), *lst((before if isinstance(before, dict) else {}).get("edges"))] if isinstance(e, dict)}
    lines = [x for x in lines if not (x[1] and gone(views[x[1] - 1]) and whose(x[2]) in model)]
    # one line is drawn once (audit 55): diff() writes a copy of a model line, marked or not, into each view that lists lines
    # (a line taken out of a view or put in, a card taken out or put in), so the model's line and a view's copy, or two views'
    # copies, are one line. A line is keyed by its id and ends, or with no id by all it says but its mark, and by how many
    # such lines its own list held before it (two alike in one list stay two); a marked copy wins over an unmarked one, and two
    # different marks are 'changed'
    one, seen = {}, {}
    for e, w, raw in lines:
        i = raw.get("id")
        say = (i, e["from"], e["to"]) if isinstance(i, (str, int, float)) and not isinstance(i, bool) else \
            json.dumps({k: v for k, v in raw.items() if k not in ("change", "style")}, sort_keys=True, default=repr)
        n = seen[w, say] = seen.get((w, say), -1) + 1
        key, was = (say, n), one.get((say, n))
        if was is None or (not mark(was) and mark(e)):
            one[key] = e
        elif mark(e) and mark(was) != mark(e):
            one[key] = {**was, "change": "changed"}
    lines = list(one.values())
    # a card a view takes out or puts in: diff() marks it in that view's nodeOverrides, not on the card (audit 55); the card's
    # own mark wins, and two different marks from two views are 'changed'
    viewmark = {}
    for v in views:
        ov = v.get("nodeOverrides") if isinstance(v.get("nodeOverrides"), dict) and not gone(v) else {}
        for i, o in ov.items():
            if i in cards and mark(o):
                viewmark[i] = mark(o) if viewmark.get(i) in (None, mark(o)) else "changed"
    box_lbl = lambda c: c.get("label") if c.get("label") not in (None, "") else c.get("title")
    box_rest = lambda c: json.dumps({k: v for k, v in c.items() if k not in ("id", "label", "title", "nodeIds")}, sort_keys=True, default=repr)
    box_map = lambda model: {} if not isinstance(model, dict) else {
        (v["id"], c["id"]): c
        for v in lst(model.get("views")) if isinstance(v, dict) and isinstance(v.get("id"), str) and not is_typed(v, model)
        for c in lst(v.get("containers")) if isinstance(c, dict) and isinstance(c.get("id"), str) and c["id"]
    }
    before_boxes, after_boxes = box_map(before), box_map(after)
    before_box_ids = {cid for (_, cid) in before_boxes}
    removed_boxes = {c["id"] for v in views if not is_typed(v) and not gone(v)
                     for c in lst(v.get("containers")) if isinstance(c, dict) and mark(c) == "removed" and isinstance(c.get("id"), str) and c["id"]}
    for v in views:
        if is_typed(v):
            continue
        vid = v.get("id")
        for c in lst(v.get("containers")):
            cid = c.get("id") if isinstance(c, dict) else None
            if not (isinstance(cid, str) and cid and cid in cards):
                continue
            if gone(v) and cid in live_boxes:
                continue
            cm = mark(c)
            if cm is None and not gone(v) and isinstance(vid, str):
                bc, ac = before_boxes.get((vid, cid)), after_boxes.get((vid, cid))
                if bc is not None and ac is not None and (
                    label_of(box_lbl(bc), cid) != label_of(box_lbl(ac), cid) or box_rest(bc) != box_rest(ac)
                ):
                    cm = "changed"
                elif isinstance(before, dict) and bc is None and ac is not None and (cid not in before_box_ids or cid in removed_boxes):
                    cm = "added"
            if cm:
                viewmark[cid] = cm if viewmark.get(cid) in (None, cm) else "changed"
    cmark = lambda i: (mark(cards[i]) if i in nodes else None) or viewmark.get(i)
    hot = {i for i in cards if cmark(i)}
    lines = [e for e in lines if mark(e) or e["from"] in hot or e["to"] in hot]  # marked lines, and the lines of marked cards
    # a line between two members of one card, or a member and its card: the card, with no line (audit 34); a card's own loop
    # is drawn (audit 35)
    inside = {e["from"] for e in lines if e["from"] == e["to"] and e["lifted"]}
    lines = [e for e in lines if e["from"] != e["to"] or not e["lifted"]]
    near = hot | inside | {x for e in lines for x in (e["from"], e["to"])}
    if not near or len(near) > most:
        return [] if not near else [f"_{len(near)} cards changed or next to a change: too many to sketch; see the pictures._"]
    key = {i: f"n{k}" for k, i in enumerate(i for i in cards if i in near)}
    q = lambda s: re.sub(r"[\r\n]+", " ", str(s)).replace("#", "#35;").replace('"', "#quot;").replace("`", "#96;").replace("<", "#lt;").replace(">", "#gt;")
    out = ["```mermaid", "flowchart LR"]
    out += [f'  {key[i]}["{q(label_of(cards[i].get("label") if i in nodes else box_lbl(cards[i]), i))}"]' + (f":::{cmark(i)}" if cmark(i) else "") for i in key]
    style = []
    for k, e in enumerate(lines):
        out.append(f'  {key[e["from"]]} {"-.->" if mark(e) == "removed" else "-->"}' + (f'|"{q(label_of(e["label"], ""))}"|' if label_of(e.get("label"), "") != "" else "") + f' {key[e["to"]]}')
        if mark(e):
            style.append(f"  linkStyle {k} stroke:{MARKS[mark(e)]},stroke-width:2px")
    out += style + [f"  classDef {c} stroke:{v},stroke-width:2px" + (",stroke-dasharray:4 3" if c == "removed" else "") for c, v in MARKS.items()]
    return out + ["```"]


def cmd_drift(a):
    """The map against the traffic seen: lines that run but are not drawn come in dashed rose, drawn lines between
    services traffic reached that carried nothing fade. OBSERVED.json: [{from, to, count}], or a Jaeger or Tempo
    dependency list ([{parent, child, callCount}], or {"data": [...]}); --match: {service: card id} where names differ."""
    m, seen = read_model(a.model), read_json(a.observed, model=False)
    if a.stills:
        stills_folder(a.stills, "--stills")  # before any work (audit 22)
    r = js("drift", m, seen, {"match": read_json(a.match, model=False) if a.match else {}})
    r["model"]["title"] = f"{title_of(m, a.model)}: drawn vs. seen"
    rep = render_model(r["model"], a.model, a.out)
    pngs, failed = shots(a.out, a.stills, r["views"])
    print(as_json({"out": rep["out"], "counts": r["counts"], "views": r["views"], "stills": pngs, **({"stillsFailed": failed} if failed else {})}, indent=1))
    if failed:
        print(f"drift: {no_pictures(failed)}", file=sys.stderr)


def cmd_trace(a):
    """A trace kept as a numbered view (#96): MODEL.json with a sequence view made from an OpenTelemetry trace in OTLP JSON,
    its calls between cards in time order, each labelled with its span's name and its duration; written to --out (which
    may be MODEL.json itself). A view with that id that a trace made is replaced; one a person made is never. --match: {service name: card id} where names differ.
    --diagram uml.sequence: the view is a UML sequence view, and the model written is a version-2 model (which releases
    before 0.17.0 refuse); the summary printed adds `diagram` and the helper's `report`. It needs src/uml/convert.js, so
    a full clone of the repository: without it trace exits with a message."""
    if not a.view.strip():  # a view needs an id: render refuses the model it would write (audit 11)
        sys.exit("trace: --view needs a view id")
    m, trace = read_model(a.model), read_json(a.trace, model=False)
    was = next((v for v in m.get("views") or [] if isinstance(v, dict) and v.get("id") == a.view), None)
    if was and not str(was.get("caption") or "").startswith("From a trace"):  # a view a person made is theirs (audit 6)
        sys.exit(f"trace: {a.model} has a view {a.view!r} that no trace made: name another --view (trace replaces only a view it made)")
    # a card opens the view of its id: a trace view named as a card turns that card, on every view, into a way into the
    # trace (audit 21)
    lst = lambda x: x if isinstance(x, list) else []
    if any(isinstance(n, dict) and n.get("id") is not None and str(n["id"]) == a.view
           for n in [*lst(m.get("nodes")), *(n for v in lst(m.get("views")) if isinstance(v, dict) for n in lst(v.get("nodes")))]):
        sys.exit(f"trace: --view {a.view!r} is a card's id in {a.model}, and a card opens the view of its id: name another --view")
    opts = {"view": a.view, "match": read_json(a.match, model=False) if a.match else {}, **({"title": a.title} if a.title else {})}
    report = None
    if a.diagram:  # a UML sequence view (notes/stage-3.md §7): the numbered view through the internal helper, in src/uml/convert.js
        helper = HERE / "src" / "uml" / "convert.js"
        if not helper.is_file():
            sys.exit(f"trace --diagram: its helper is src/uml/convert.js, which this copy of umlimator does not have: run it from a full clone of the repository")
        r = js("sequenceFromSpans", m, js("otlpSpans", trace), opts, module=helper)
        out, report = r["model"], r["report"]
    else:
        out = js("sequenceFromTrace", m, js("otlpSpans", trace), opts)
    # the UML sequence view replaced takes its lifelines with it: those no view of the result lists (audit 24: they piled up)
    if was and was.get("diagram") == "uml.sequence":
        listed = {i for x in lst(out.get("views")) if isinstance(x, dict) for i in lst(x.get("nodeIds")) if isinstance(i, str)}
        old = {i for i in lst(was.get("nodeIds")) if isinstance(i, str)} - listed
        out["nodes"] = [n for n in lst(out.get("nodes")) if not (isinstance(n, dict) and n.get("type") == "uml.Lifeline" and n.get("id") in old)]
    v = next(x for x in out["views"] if x.get("id") == a.view)
    if not v["edges"]:
        sys.exit(f"trace: no call in {a.trace} runs between two cards of {a.model} (--match names a service's card)")
    write(a.out, json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    print(as_json({"out": a.out, "view": a.view, "steps": len(v["edges"]), "cards": len(v["nodeIds"]), "caption": v.get("caption"),
                      **({"diagram": a.diagram, "report": report} if a.diagram else {})}, indent=1))


def cmd_timelapse(a):
    """The model's versions in git history, oldest first (the first-parent line, merges included, so the last is HEAD's), as one page with a slider: the map eases from each version to
    the next (new cards fade in, removed ones fade out, moved ones glide), with what changed in words."""
    # git run in the model's own folder, so its history is its repository's wherever the command runs (audit 28: from a
    # folder outside it, git said "not a git repository" or that the model is outside the repository)
    no_git("timelapse")
    here = Path(a.model).absolute()
    # the model named as a literal path, never a pattern: map[v].json is no glob that takes in mapv.json's history (audit 29)
    git = lambda *x: subprocess.run([*git_cmd(), "-C", str(here.parent), *x], capture_output=True, env=child_env({**os.environ, "GIT_LITERAL_PATHSPECS": "1"}))
    # -z: each path as it is, never C-quoted ("s\306\241.json", audit 29: a name with a non-ASCII letter, a quote, a
    # backslash or a tab had no version). Read as fields at NUL: "", "sha\tdate\tsubject", "\n" and its first path, its
    # other paths, then "" before the next commit's; no path is empty, so the field after an empty one is a commit's
    log = git("log", "-z", "--follow", "--first-parent", "-m", "--name-only", "--format=%x00%H%x09%cs%x09%s", "--", str(here))
    if log.returncode:
        sys.exit(log.stderr.decode(errors="replace").strip())
    rows, fields = [], log.stdout.split(b"\0")
    for k in range(1, len(fields)):
        if not fields[k - 1] and fields[k]:  # a commit: its line, then its first path, if any
            rows.append([fields[k].decode(errors="replace"), fields[k + 1][1:] if k + 1 < len(fields) and fields[k + 1][:1] == b"\n" else b""])
    versions = []
    for head, raw in rows[::-1][-a.limit:]:
        sha, day, subject = (head.strip().split("\t", 2) + ["", ""])[:3]
        path = os.fsdecode(raw) if raw else None  # from the top, as --name-only names it; bytes in no encoding kept as they are
        r = git("show", f"{sha}:{path}" if path else f"{sha}:./{here.name}")  # bytes: json.loads finds the encoding
        path = raw.decode(errors="replace") if raw else a.model
        try:
            subject = subject if len(subject) <= 90 else subject[:89].rstrip() + "…"
            m = load_json(r.stdout, f"{sha[:7]}: {path}")
            if not isinstance(m, dict):
                raise ValueError
            # a version render refuses is left out, as one that is not JSON is: the slider's words and picture would read
            # it as a model (audit 30, the half of audit 20's fix not done)
            if bad := not_objects(m) or ([] if "views" in m else ["no views: not a map model"]):
                print(f"{sha[:7]}: {path} is not a model render reads ({'; '.join(bad)}); left out", file=sys.stderr)
                continue
            own_media(m, Path(a.model).resolve().parent, f"{sha[:7]}: {path}")  # as render's page: nothing fetched from an address the model names (audit 19)
            versions.append({"label": f"{day} {subject}".strip(), "model": m})
        except (ValueError, RecursionError):  # not JSON, bytes in no encoding JSON has, too deep to read (audit 20), or no model
            print(f"{sha[:7]}: {path} is not a JSON model there; left out", file=sys.stderr)
    if not versions:
        sys.exit(f"no versions of {a.model} in git history")
    data = {"title": title_of(versions[-1]["model"], a.model), "icons": {**icon_table(ms := [v["model"] for v in versions]), **packs().table(ms)}, "versions": versions}
    page = (HERE / "engine" / "assets" / "timelapse.html").read_text(encoding="utf-8")
    # each placeholder filled once, in one pass: a model's text holding a placeholder is data, never filled (audit 16)
    fill = {"__TITLE__": html.escape(data["title"]), "/*__UMLIMATOR_THEME__*/": THEME.read_text(encoding="utf-8"),
            "/*__VERSIONS__*/": script_json(data), "/*__UMLIMATOR_LIB__*/": LIB.read_text(encoding="utf-8")}
    page = re.sub("|".join(map(re.escape, fill)), lambda x: fill.pop(x[0], x[0]), page)
    write(a.out, page)
    print(as_json({"out": a.out, "versions": [v["label"] for v in versions]}, indent=1))


def above_0(s):
    """--scale, a finite number above 0 (not nan, not inf: audit 37)."""
    if not (math.isfinite(float(s)) and float(s) > 0):
        raise argparse.ArgumentTypeError(f"{s!r} is not a finite number above 0")
    return float(s)


def size(s):
    """--size WxH, as two whole numbers above 0."""
    try:
        w, h = (int(x) for x in s.lower().split("x"))
        if w > 0 and h > 0:
            return w, h
    except ValueError:
        pass
    raise argparse.ArgumentTypeError(f"{s!r} is not WxH, e.g. 1160x740")


def port(s):
    """--port, 0 to 65535 (0: any free one)."""
    if not (s.isascii() and s.isdigit() and int(s) <= 65535):  # ASCII: isdigit() takes ², which int() does not (audit 70)
        raise argparse.ArgumentTypeError(f"{s!r} is not a port, 0 to 65535")
    return int(s)


def seconds(s):
    """check --timeout: whole seconds, 1 to 86400 (a day). A larger number overflowed the wait (OverflowError), and 0 or
    less said Chrome did not finish though it never started (audit 71)."""
    if not (s.isascii() and s.isdigit() and 1 <= int(s) <= 86400):
        raise argparse.ArgumentTypeError(f"{s!r} is not a number of seconds, 1 to 86400")
    return int(s)


def at_least_1(s):
    if int(s) < 1:
        raise argparse.ArgumentTypeError(f"{s} is less than 1")
    return int(s)


# The kinds of the layout check's messages, each by the words the check itself writes, rules first and each message of
# one kind: a label or a rule title may hold another kind's words ("Apps never cross ..."), which must not move it. Each
# is read from the start of what follows "view <id>: ", where its own words begin (audit 31: a card labelled "Rail cross"
# ended a label-on-line message in " cross", which read as a crossing)
KINDS = {"rules": r'(?:edge .+|boxes .+ form a cycle, which) breaks rule ".*"$', "crossings": r"edges .+ and .+ cross$", "rightToLeft": r"edge .+ runs (?:right-to-left|left-to-right|bottom-to-top)$",
         "detours": r"edge .+ takes a detour \(\d+px for \d+px\)$", "shortLine": r'label ".*" leaves its line \d+ px \(.*\)$',
         "roundEnd": r'edge .+ runs round its own end ".*"$', "nearNode": r'edge .+ passes within [\d.]+px of node ".*"$',
         "onMark": r'text ".*" touches the mark on node ".*"$', "labelOnBorder": r'label ".*" sits on the border of family ".*"$',
         "labelNoRoom": r'(?:label ".*"|step .+) has no room on edge .+: (?:not drawn|only its step .+ shows)$',
         "labelOnLine": r'(?:label|name tag) ".*" lies on edge .+$',
         # audit 45: these were other, and render's counts (visual.py's until round 44) had sharedLines, labelOnNode and lanes
         "sharedLines": r"edges .+ and .+ share a line$", "labelOnNode": r'(?:edge label ".*" covers|text ".*" overlaps) node ".*"$',
         "overflow": r'(?:(?:text|chip) ".*" overflows (?:the shape of )?node ".*"|family title ".*" overflows its box)$',
         "labelsOverlap": r'edge labels ".*" and ".*" overlap$',
         "drawnOverlap": r"\d+ pairs? of cards (?:is|are) drawn on top of each other, as .+$",  # the page as drawn (audit B3): fails check and render
         "lanes": r'(?:lanes ".*" and ".*" overlap|lane ".*": (?:header covers node ".*"|header crossed by edge .+|node ".*" '
                  r'(?:sticks out|of another lane sits in it|belongs to no lane but sits in it)))$'}


def kind_of(o, rules=None, views=None):
    """A message's kind. `rules`: the broken rules the page lists apart, which are the rules; a page rendered before
    0.28.0's next release lists none, and its rules are found by their words. `views`: the page's view ids, so the
    "view <id>: " a message starts with is taken off whole, though an id holds ": "; else up to its first ": ". A message of
    check --expand starts "view <id> with <card> unfolded: " (template.html), taken off whole too: split at its first ": ",
    an id or a card holding ": " left the kind's words behind it, and a crossing read as other (audit 32)."""
    def after(v):  # what follows the prefix of view id v, or None
        if o.startswith(f"view {v}: "):
            return o[len(f"view {v}: "):]
        if o.startswith(f"view {v} with ") and " unfolded: " in o[len(f"view {v} with "):]:
            return o[len(f"view {v} with "):].split(" unfolded: ", 1)[1]
        return None
    rest = next((r for v in sorted(views or [], key=len, reverse=True) if (r := after(v)) is not None), None)
    if rest is not None:
        rests = [rest]
    else:  # no known id: the words after its first ": ", or after an unfolded card's prefix; the first a kind reads
        u = re.match(r"view .+? with .+? unfolded: ", o, re.S)
        rests = [o.split(": ", 1)[1]] if o.startswith("view ") and ": " in o else [o]
        rests += [o[u.end():]] if u else []
    if rules is not None:
        return "rules" if o in rules else next((k for r in rests for k, t in KINDS.items() if k != "rules" and re.match(t, r, re.S)), "other")
    return next((k for r in rests for k, t in KINDS.items() if re.match(t, r, re.S)), "other")


def counts_of(ov, rules=None, views=None):
    """How many of the problems `ov` are of each kind, as kind_of reads them: render's and check's counts agree."""
    of = [kind_of(o, rules, views) for o in ov]
    return {k: of.count(k) for k in [*KINDS, "other"]}


def cmd_check(a):
    """The page's own layout check, limited to --views (a trailing * is a prefix) and with a longer wait than
    visual.py check, which gives up after 45 s on a large model. A check of no view fails: it would pass by checking
    nothing."""
    # --ignore drops whole kinds from the report (pictures that keep a source drawing's own direction run lines right to left)
    asked = [k for k in (a.ignore or "").replace("right-to-left", "rightToLeft").split(",") if k]
    if bad := [k for k in asked if k not in KINDS]:
        sys.exit(f"--ignore: unknown kind {', '.join(bad)}; known: right-to-left, {', '.join(k for k in KINDS if k != 'rightToLeft')}")
    views = pick(a.page, a.views)
    data = page_data(a.page)[0]
    found = validating(page_model_of(a.page))
    packs().check(data if "nodes" in data else (data.get("map") if isinstance(data.get("map"), dict) else {}))  # icon ids the cached pack lacks, with the nearest
    url = Path(a.page).resolve().as_uri() + "#check=1&theme=light" + (f"&views={fragment(views)}" if a.views else "") + ("&expand=1" if a.expand else "")
    dom = headless(chrome(), "--virtual-time-budget=6000", "--window-size=1440,900", "--dump-dom", url, timeout=a.timeout)
    m = re.search(r'<pre id="visual-check"[^>]*>(.*?)</pre>', dom, re.S)
    if not m:
        sys.exit("check did not complete: the page did not report")
    rep = json.loads(html.unescape(m.group(1)))
    if not re.match(r"[1-9]", str(rep.get("checked") or "")):  # "0 views"
        sys.exit(f"check: no view was checked ({rep.get('checked') or 'the page did not say what it checked'})")
    ov = rep.get("overlaps", [])
    rules = set(rep["rules"]) if isinstance(rep.get("rules"), list) else None
    ids = views_of(a.page)  # read once, not once per finding: 7,000 findings on a 300-card view took ten seconds of rereading the page
    of = [kind_of(o, rules, ids) for o in ov]
    counts = counts_of(ov, rules, ids)
    shown = [o for o, k in zip(ov, of) if k not in asked]
    print(as_json({"checked": rep.get("checked"), "counts": counts, "ignored": len(ov) - len(shown),
                      "problems": shown, "errors": rep.get("errors", []), "validate": (said := found())}, indent=1))
    warn_model(said, "check", False, drawn=not a.strict)  # said before the check's own ends, whose exit status stays as it was
    if rep.get("errors"):
        sys.exit("check reported errors")
    if broken := sum(k == "rules" for k in of if k not in asked):  # the model's own rules (#70) are a contract: CI fails on them
        sys.exit(f"{broken} broken rule{'s' if broken > 1 else ''}")
    if piled := [o for o, k in zip(ov, of) if k == "drawnOverlap" and k not in asked]:  # cards drawn on top of each other: no reader can tell them apart
        sys.exit(piled[0])
    warn_model(said, "check", a.strict, say=False)


DATA = re.compile(r'<script id="visual-data" type="application/json">(.*?)</script>', re.S)


def page_data(page):
    """A page's model, and its text and the match of DATA in it; a file that is no umlimator page ends the command."""
    t = Path(page).read_text(encoding="utf-8", errors="replace")
    if not (m := DATA.search(t)):
        sys.exit(f"{page} is not a umlimator page (render the model first)")
    try:
        data = load_json(m.group(1))
    except (ValueError, RecursionError):
        sys.exit(f"{page} is not a umlimator page (render the model first)")
    if not isinstance(data, dict) or ("map" in data and not isinstance(data["map"], dict)):
        sys.exit(f"{page} is not a umlimator page (render the model first)")
    return data, t, m


def views_of(page):
    data = page_data(page)[0]
    vs = data.get("views") if data.get("views") is not None else (data.get("map") or {}).get("views")
    return [v["id"] for v in (vs if isinstance(vs, list) else []) if isinstance(v, dict) and isinstance(v.get("id"), str)]


def pick(page, spec):
    """--views (a,b,pic-*: a trailing * is a prefix) as the page's view ids, in the page's order; every view without it.
    A spec that is a view's id whole names that view, comma and all (audit 28: an id holding a comma could not be named);
    else it is split at its commas. A name that matches no view ends the command before Chrome starts, saying which views
    there are, each quoted, so a comma in an id reads as the id's."""
    ids = views_of(page)
    if spec is None:
        return ids
    want = [spec] if spec in ids else spec.split(",")
    # a name that is a view's id is that view, though it end in * (audit 31: "api*" took api-v2 as well), as the page reads it
    hit = lambda w, i: i == w or w.endswith("*") and w not in ids and i.startswith(w[:-1])
    if bad := [w for w in want if not any(hit(w, i) for i in ids)]:
        sys.exit(f"--views: no view {', '.join(map(repr, bad))} in {Path(page).name}; its views: {', '.join(map(repr, ids))}")
    return [i for i in ids if not want or any(hit(w, i) for w in want)]


def fragment(views):
    """View ids for the page's link, each encoded twice: an id may hold & + % # and a comma. URLSearchParams decodes the
    value once, the page splits it on ',' and decodes each id again, so a comma in an id is never a separator."""
    return ",".join(urllib.parse.quote(urllib.parse.quote(v, safe=""), safe="") for v in views)


def still_keys(page, opts):
    """A key per view over everything its still is drawn from: the view, its cards, every line between them or ending
    on one of its boxes, the icons and authors they use, the model's rules (a line that breaks one is drawn rose), the
    size of each card's inner view (the ⤢ pill: a typed one's from the whole model), the model's schemaVersion (version 1 draws a typed view as a map), the
    engine code and the export options. A view whose key is unchanged
    since its last export draws the same still."""
    data, t, m = page_data(page)
    engine = hashlib.sha256((t[:m.start()] + t[m.end():]).encode()).hexdigest()
    views = [v for v in (data.get("views") if isinstance(data.get("views"), list) else []) if isinstance(v, dict) and isinstance(v.get("id"), str)]
    raw_nodes = data.get("nodes") if isinstance(data.get("nodes"), list) else []
    raw_edges = data.get("edges") if isinstance(data.get("edges"), list) else []
    # a view's own cards join the model's, as the page's mapContext has them (audit 7): another view may list one
    V = {v["id"]: v for v in views}
    all_nodes = [*raw_nodes, *(n for v in views for n in (v.get("nodes") if isinstance(v.get("nodes"), list) else []))]
    N = {n["id"]: n for n in all_nodes if isinstance(n, dict) and isinstance(n.get("id"), str)}
    icons = data.get("icons") if isinstance(data.get("icons"), dict) else {}
    authors = data.get("authors") if isinstance(data.get("authors"), dict) else {}
    owner = {}  # each member's (a port's) card, at any depth: walked with a list, not recursion
    for n in all_nodes:
        if not isinstance(n, dict) or not isinstance(n.get("id"), str):
            continue
        todo = list(n.get("members")) if isinstance(n.get("members"), list) else []
        while todo:
            x = todo.pop()
            if isinstance(x, dict):  # a member id that is no string names nothing (a list there ended in a TypeError, audit 18)
                if isinstance(x.get("id"), str):
                    owner.setdefault(x["id"], n.get("id"))
                if isinstance(x.get("members"), list):
                    todo += x["members"]
    own = lambda x: owner.get(x, x) if isinstance(x, str) else x
    of_node = {}
    for x in views:
        if isinstance(x.get("node"), str):
            of_node.setdefault(x["node"], x["id"])

    def inner(i, v):  # a card's inner view, as the page's childOf finds it: the view's override, then the card's view or opensView,
        ov = v.get("nodeOverrides")
        n = {**(N.get(i) or {}), **(ov.get(i) if isinstance(ov, dict) and isinstance(ov.get(i), dict) else {})}  # a view with its id, a view whose `node` it is
        o = n.get("view") or n.get("opensView")
        c = o if isinstance(o, str) and o in V else i if i in V else of_node.get(i)
        return c if c != v["id"] else None
    typed_kid = lambda c: is_typed_sv(data) and (V.get(c) or {}).get("diagram") not in (None, "map")
    model = []

    def whole():
        if not model:
            model.append(hashlib.sha256(json.dumps([data.get("nodes"), data.get("edges"), views], sort_keys=True).encode()).hexdigest())
        return model[0]
    keys = {}
    for v in views:
        ids = {x for x in (v.get("nodeIds") if isinstance(v.get("nodeIds"), list) else []) if isinstance(x, str)}
        ends = ids | {c.get("id") for c in (v.get("containers") if isinstance(v.get("containers"), list) else []) if isinstance(c, dict) and isinstance(c.get("id"), str)}  # a line may end on a box (#28)
        nodes = [N.get(i) for i in sorted(ids)]
        # a typed view draws from more than its cards: a part's ports are its type's, found by label anywhere in the model,
        # and a connector may end on one (audit 4): its key is the whole model's cards and lines
        lines = raw_edges if v.get("diagram") else [e for e in raw_edges if isinstance(e, dict) and own(e.get("from")) in ends and own(e.get("to")) in ends]
        # a card's pill counts its inner view's cards, or what a typed inner view draws (audit 40: its elementCount over its layout,
        # which any element or line of the model may change): that view and the whole model's cards, lines and views, hashed once
        kids = {i: whole() if typed_kid(inner(i, v)) else (len(kid_ids) if isinstance(kid_ids := (V.get(inner(i, v)) or {}).get("nodeIds"), list) else 0) for i in sorted(ids)}
        ov = v.get("nodeOverrides")
        cards = [n for n in nodes if n] + [x for x in (ov.values() if isinstance(ov, dict) else []) if isinstance(x, dict)]
        used, who = ({n.get(k) for n in cards if isinstance(n.get(k), str)} for k in ("icon", "author"))  # a list names none (audit 18)
        used |= {f"{p}/{i}" for p, i in map(packs().pick, cards) if isinstance(i, str)} | {f"{p}/" for p, _ in map(packs().pick, cards)}  # a pack's icon and its legal line
        # a typed view also draws other views: their titles (a card that opens one), the lifelines, messages and fragments of the
        # sequence view an overview's inline interaction draws (audit 30), and a DFD level its parent's cards, as the page's viewKey
        par = V.get(v.get("parent")) if isinstance(v.get("parent"), str) else None
        typed = [views, par.get("nodeIds") if isinstance(par, dict) else None] if v.get("diagram") else None
        blob = json.dumps([v, data.get("nodes") if v.get("diagram") else nodes, typed, lines, kids, {k: icons[k] for k in sorted(used) if k in icons},
                           {k: authors[k] for k in sorted(who) if k in authors}, data.get("rules"), engine, opts,
                           data.get("schemaVersion")], sort_keys=True)  # version 1 draws a typed view as a map (audit 38)
        keys[v["id"]] = hashlib.sha256(blob.encode()).hexdigest()
    return keys


def sha(f):
    return hashlib.sha256(Path(f).read_bytes()).hexdigest()


# what a written file's name never holds raw, beside / and %: a control character, and what upload-artifact (the diff
# Action's artifact) refuses in any path, " : < > | * ? CR LF, which Windows refuses too (audit 27); each is written %XX
NOT_IN_NAMES = re.compile('[\x00-\x1f"*:<>?|]')


def still_names(ids):
    """Each view's file name in a stills folder: its id, with only what would leave the folder or break the name encoded
    (% / \\, a control character, " : < > | * ?, an id of . or ..), an id too long for a file name cut and hashed, and a
    hash after an id that one before it matches but for case (macOS and Windows fold case in file names, so the two would
    share files)."""
    out, seen = {}, set()
    for v in ids:
        n = NOT_IN_NAMES.sub(lambda c: f"%{ord(c[0]):02X}", v.replace("%", "%25").replace("/", "%2F").replace("\\", "%5C"))
        n = {".": "%2E", "..": "%2E%2E"}.get(n, n)
        if len(n.encode()) > 200:  # a file name holds 255 bytes, and replacing() adds its own to it
            n = n.encode()[:180].decode(errors="ignore") + "-" + hashlib.sha256(v.encode()).hexdigest()[:8]
        if n.casefold() in seen:
            n += "-" + hashlib.sha256(v.encode()).hexdigest()[:6]
        seen.add(n.casefold()); out[v] = n
    return out


def stills_folder(out, flag):
    """`out` made as a folder for stills, or the one line naming the flag that named it (`stills --out`, and diff's and
    drift's --stills, said before their page is written, audit 22) the CLI ends with."""
    out = Path(out)
    if out.exists() and not out.is_dir():
        sys.exit(f"{flag} {out} is a file: name a folder for the stills")
    make_folder(out)


def stills(page, out, views, scale=2.0, theme="light", reader=False, again=False):
    """Each view's still as out/<view>.svg and .png: (what was exported, {view: why it failed}, the views skipped). A view
    whose key file (out/.stills/<view>.json) holds its key and both files' hashes is unchanged and skipped, unless
    `again`. A view counts as exported only once both files are whole and the PNG is a PNG; its key file is written last.
    A file another run, or a person, changed since is drawn again, never trusted."""
    stills_folder(out, "--out")  # before Chrome is looked for
    if (out / ".stills").is_symlink():  # its key files are replaced in place: through a link, in the link's target (audit cf1)
        sys.exit(f"{out / '.stills'} is a symbolic link: name a folder of its own for the stills")
    # each file is then written as a new one beside its name and renamed over it (replacing()): a link at a file's name is
    # replaced, never written through
    b, page = chrome(), Path(page).resolve()  # as_uri needs an absolute path (a relative --out)
    keys = still_keys(page, [float(scale), theme, bool(reader)])
    done, failed, skipped, names = [], {}, [], still_names(views_of(page))
    for v in views:
        n = names[v]  # a view id is the model's, not a path: ../x stays in out
        rec, files = out / ".stills" / f"{n}.json", {"svg": out / f"{n}.svg", "png": out / f"{n}.png"}
        try:
            was = json.loads(rec.read_text())
            if not again and was["key"] == keys.get(v) and all(sha(f) == was[k] for k, f in files.items()):
                skipped.append(v)
                continue
        except (OSError, ValueError, KeyError, TypeError):
            pass  # no key file, or one cut short: drawn again
        make_folder(out)  # again before this view's files: a link put on the way since is refused, not written through (audit cf1)
        try:
            dom = headless(b, "--virtual-time-budget=20000", "--dump-dom", f"{page.as_uri()}#still={urllib.parse.quote(v, safe='')}&scale={scale}&theme={theme}" + ("&reader=1" if reader else ""))
            meta = re.search(r'data-still="([^"]+)"', dom)
            svg = re.search(r'<div id="still">(<svg.*?</svg>)</div>', dom, re.S)
            if not (meta and svg):
                raise ChromeError("the page drew no still (a script error in the page?)")
            info = json.loads(html.unescape(meta.group(1)))
            with replacing(files["svg"]) as s, replacing(files["png"]) as p, tempfile.TemporaryDirectory() as tmp:
                s.write_text(svg.group(1), encoding="utf-8")
                pic = Path(tmp) / "still.html"
                pic.write_text("<!doctype html><meta charset=utf-8><body style='margin:0'>" + svg.group(1), encoding="utf-8")
                headless(b, f"--window-size={info['w']},{info['h']}", f"--screenshot={p.resolve()}", pic.as_uri())
                if not p.is_file() or p.read_bytes()[:8] != b"\x89PNG\r\n\x1a\n":
                    raise ChromeError("Chrome wrote no PNG")
                hashes = {"svg": sha(s), "png": sha(p)}
        except (ChromeError, OSError) as e:  # OSError: a file this view's pictures cannot be written to
            failed[v] = str(e)
            continue
        make_folder(rec.parent)  # .stills: a link is refused, as out itself, never written through (audit cf1)
        write(rec, json.dumps({"key": keys.get(v), **hashes}))
        done.append({"view": v, "w": info["w"], "h": info["h"], "png": str(files["png"])})
    (out / ".stills.json").unlink(missing_ok=True)  # the one shared record before 0.14.0
    return done, failed, skipped


def cmd_stills(a):
    page, out = Path(a.page).resolve(), Path(a.out)
    found = validating(page_model_of(page))
    done, failed, skipped = stills(page, out, pick(page, a.views), a.scale, a.theme, a.reader, a.all)
    names = set(still_names(views_of(page)).values())
    if gone := sorted(urllib.parse.unquote(r.stem) for r in (out / ".stills").glob("*.json") if r.stem not in names):
        print(f"stills: {out} still holds pictures of views the page no longer has: {', '.join(gone)}", file=sys.stderr)
    if failed:
        sys.exit(f"stills: {len(failed)} view(s) failed ({len(done)} exported, {len(skipped)} unchanged): "
                 + "; ".join(f"{v}: {why}" for v, why in failed.items()))
    print(as_json(done, indent=1))  # a list, as before: the model's problems are said on stderr
    print(f"{len(done)} still(s) exported, {len(skipped)} unchanged and skipped (--all exports every view)", file=sys.stderr)
    warn_model(found(), "stills", a.strict)


def cmd_pdf(a):
    """The map as one PDF (#93), printed by headless Chrome itself (--print-to-pdf, its Page.printToPDF): the page lays
    the document out a page at a time (#pdf=1, a reader copy) and Chrome prints it, on A4 or US Letter (--paper), across.
    A cover with the contents; each view (--views, else every one) from a page of its own: its picture in vectors, its
    legend, and tables of its cards, lines and boxes; the model's rules, if it has any. The views are the PDF's bookmarks.
    Chrome prints to a file of its own, which replaces --out only once it holds the views: a failed print leaves the
    previous PDF."""
    page, out = Path(a.page).resolve(), Path(a.out)
    views = pick(page, a.views)
    found = validating(page_model_of(page))
    url = page.as_uri() + f"#pdf=1&reader=1&theme={a.theme}&paper={a.paper}" + (f"&views={fragment(views)}" if a.views else "")
    with replacing(out) as tmp:  # no header or footer: Chrome's would print the page's file path (the older flag too, for an older Chrome)
        headless(chrome(), "--virtual-time-budget=20000", "--no-pdf-header-footer", "--print-to-pdf-no-header", "--generate-pdf-document-outline",
                 f"--print-to-pdf={tmp.resolve()}", url, timeout=600)
        pages = len(re.findall(rb"/Type\s*/Page\b", tmp.read_bytes())) if tmp.is_file() else 0
        if pages < 2:  # the cover and a view; a page from before 0.13.0 has no #pdf and prints as one screen
            sys.exit(f"pdf: no view printed ({pages} page(s)): the views have no cards, or the page is older than umlimator 0.13.0"
                     f" (render it again){f'; {a.out} is as it was' if out.exists() else ''}")
    print(as_json({"out": a.out, "pages": pages, "bytes": out.stat().st_size, "validate": (said := found())}, indent=1))
    warn_model(said, "pdf", a.strict)


def step_ms(d):
    """A story step's time on screen, as the page plays it: Math.max(500, +duration || 4000)."""
    try:
        d = float(d or 0)
    except (TypeError, ValueError):
        d = 0
    return int(max(500, d)) if 0 < abs(d) < 1e9 else 4000  # not nan, inf or 0


def apng(frames, delays, out):
    """PNG files of one size as one animated PNG, each frame shown for its delay in ms: the frames' own image data,
    numbered into APNG's frame chunks (nothing decoded or encoded again)."""
    def chunks(b):
        i = 8
        while i < len(b):
            n = int.from_bytes(b[i:i + 4], "big")
            yield b[i + 4:i + 8], b[i + 8:i + 8 + n]
            i += 12 + n
    def chunk(t, d):
        return len(d).to_bytes(4, "big") + t + d + zlib.crc32(t + d).to_bytes(4, "big")
    pngs = [list(chunks(Path(f).read_bytes())) for f in frames]
    head = pngs[0][0][1]
    if any(p[0] != (b"IHDR", head) for p in pngs):
        sys.exit("record: the frames are not all the same size and kind of PNG")
    w, h = struct.unpack(">II", head[:8])
    # a delay is a fraction of two 16-bit numbers: in ms up to 65.535 s, else in coarser units, so a step of minutes or
    # hours lasts as long as the page plays it; past 65535 s the frame is shown again, the delay shared (audit 24)
    shown = []
    for k, (p, ms) in enumerate(zip(pngs, delays)):
        n = max(1, -(-int(ms) // 65535000))
        shown += [(k, p, int(ms) / n)] * n
    def delay(ms):  # in ms while that fits (as before), else ms / 1000 in lowest terms when that does, else the finest unit that does
        ms = round(ms)
        g = 1 if ms <= 65535 else math.gcd(ms, 1000)
        if ms // g <= 65535:
            return ms // g, 1000 // g
        den = next(d for d in (100, 10, 1) if round(ms * d / 1000) <= 65535)
        return round(ms * den / 1000), den
    parts = [b"\x89PNG\r\n\x1a\n", chunk(b"IHDR", head), chunk(b"acTL", struct.pack(">II", len(shown), 0))]
    parts += [chunk(t, d) for t, d in pngs[0] if t in (b"sRGB", b"gAMA", b"cHRM", b"iCCP", b"pHYs")]  # the colour space, as the first frame says
    seq = 0
    for i, (k, p, ms) in enumerate(shown):
        parts.append(chunk(b"fcTL", struct.pack(">IIIIIHHBB", seq, w, h, 0, 0, *delay(ms), 0, 0)))
        seq += 1
        for t, d in p:
            if t == b"IDAT" and i == 0:
                parts.append(chunk(b"IDAT", d))  # the first frame is the still a viewer without APNG shows
            elif t == b"IDAT":
                parts.append(chunk(b"fdAT", seq.to_bytes(4, "big") + d))
                seq += 1
    parts.append(chunk(b"IEND", b""))
    with replacing(out) as tmp:
        tmp.write_bytes(b"".join(parts))


def cmd_record(a):
    """A story (#69) as an animated PNG (default), 1080p MP4/WebM (via Chrome + ffmpeg; --fallback-bundle for an APNG and frame bundle without it),
    16:9 PPTX deck with speaker notes from describe(), or 1200x630 OG social card PNG."""
    if a.size is None:
        fmt_hint = getattr(a, "format", None) or (Path(a.out).suffix.lower().lstrip(".") if Path(a.out).suffix.lower() in (".mp4", ".webm") else "apng")
        a.size = (1920, 1080) if fmt_hint in ("mp4", "webm") else (1160, 740)
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    import umlimator_record
    umlimator_record.run_record(sys.modules[__name__], a)


# The views import --arrange lays out by business flow (arrange "flow", docs/diagrams/notes/layout-flow.md section 12 step 14):
# a map view, and a view of a type that reads the flow (its registry entry gives flowRole or zoneOf; tests/flow-defaults.test.mjs
# holds this list to the registry). Any other type takes no arrange, as it would change nothing (validate() warns of it on a
# type that does not rank). Opt-in: on the import fixtures the arranged layout scores worse than the ranked one today
# (bench/models/a8.json, layout-flow.md section 13, question 2), so a default import lays out as before
FLOW_TYPES = ("map", "c4.context", "c4.container", "c4.component", "c4.dynamic", "c4.landscape", "flowchart", "dfd", "uml.activity",
              "uml.interaction-overview", "uml.use-case", "bpmn", "aws", "azure", "gcp",
              "cloud.alibaba", "cloud.cloudflare", "cloud.cncf", "cloud.hybrid", "cloud.oci",
              "data.dimensional", "data.dp-integration", "data.event-storming", "data.lineage", "data.medallion", "data.vault",
              "devops.blast-radius", "devops.cicd", "devops.telemetry", "devops.traffic-mesh",
              "dist.consensus", "dist.streaming", "ea.arch-delta", "ea.it-state",
              "infra.floorplan", "infra.k8s", "infra.network", "lean.vsm",
              "ops.procedure", "ops.schedule-network", "ops.service-blueprint", "ops.swimlane",
              "proc.epc", "rel.fault-tree", "sec.attack-tree", "sec.compliance-map", "sec.privacy-flow", "sec.threat-model")


def arranged(m):
    """Each view of m that FLOW_TYPES names, and that says nothing of arrange, set to arrange "flow"; the views it set."""
    done = []
    for v in m.get("views") or []:
        if isinstance(v, dict) and "arrange" not in v and (v.get("diagram") if v.get("diagram") is not None else "map") in FLOW_TYPES:
            v["arrange"] = "flow"
            done.append(v.get("id"))
    return done


def cmd_import(a):
    """A diagram a team has already, as a model (#90): Structurizr DSL, C4-PlantUML, Mermaid, or the JSON of `docker
    compose config` or `kubectl get`. umlimator_import.py reads them, but for a Mermaid classDiagram, sequenceDiagram,
    stateDiagram, erDiagram, requirementDiagram or mindmap, a Mermaid flowchart given --typed, a Structurizr JSON workspace and a
    .dbml file, which the module's readers read in Node into a typed model (schema version 2: uml.class, uml.sequence,
    uml.state-machine, er, sysml.requirement, flowchart or C4 views; notes/milestone-2.md §8.5, milestone-3.md §12.4). A
    .dbml file is parsed by @dbml/core where it resolves from the working folder, which umlimator does not install. A
    Structurizr JSON or .dbml file over 1 MiB is refused before it is parsed. What it does not import is listed on
    stderr, each with its line (in JSON, its path)."""
    sys.path.insert(0, str(HERE))
    import umlimator_import as imp
    named = {"structurizr-json": "a Structurizr JSON workspace", "dbml": "DBML"}
    if not Path(a.file).is_file():
        sys.exit(f"import: no file at {a.file}")
    early = a.format or ("dbml" if Path(a.file).suffix.lower() == ".dbml" else None)  # ponytail: a .dbml file's name is trusted here, before detect reads it
    if early in imp.NODE_FORMATS and (size := Path(a.file).stat().st_size) > imp.LIMIT:  # hostile input (milestone-2.md §8): not even read
        sys.exit(f"import: {a.file} is {size} bytes, over the limit of {imp.LIMIT} (1 MiB) for {named[early]}: nothing read, nothing written")
    try:
        text = Path(a.file).read_text(encoding="utf-8-sig")  # a byte-order mark is not the diagram's
    except UnicodeDecodeError as e:
        sys.exit(f"import: {a.file} is not UTF-8 text ({e.reason} at byte {e.start}): nothing read, nothing written")
    fmt = a.format or imp.detect(a.file, text)
    if not fmt and text.lstrip()[:1] in ("{", "["):  # JSON that does not parse (cut short?) is not a format it can't tell
        try:
            json.loads(text, parse_int=imp.lenient)  # a number with 4,300 digits is JSON (audit 79)
        except ValueError as e:
            sys.exit(f"import: {a.file} is not valid JSON ({e}): is it cut short? (give --format if it is not JSON)")
        except RecursionError:
            sys.exit(f"import: {a.file} nests too deep to read: nothing written")
    fmt = fmt or sys.exit(f"import: cannot tell the format of {a.file}: give --format ({', '.join(imp.FORMATS + imp.NODE_FORMATS + imp.BIDIR_FORMATS + ['bpmn'])})")
    kind = fmt == "mermaid" and imp.mermaid_typed(text, a.typed)
    if a.typed and not kind and fmt not in imp.NODE_FORMATS + imp.BIDIR_FORMATS + ["bpmn"]:  # those are typed already
        sys.exit(f"import: --typed reads a Mermaid flowchart typed; {a.file} is {fmt}"
                 f"{' but not a flowchart' if fmt == 'mermaid' else ''}, which imports as a map: nothing written")
    what = f"a Mermaid {kind}" if kind else named.get(fmt)
    if fmt == "bpmn":  # BPMN XML: the module's adapter, through the user's bpmn-moddle (notes/milestone-4b.md §12)
        r = bpmn("readBpmnXml", a, text)
        m, unread = r["model"], [(x["line"] or None, f"{x['status']}: {x['message']}") for x in r["report"]]
    elif fmt in imp.BIDIR_FORMATS:
        bidir_fn = {"drawio": "readDrawio", "excalidraw": "readExcalidraw", "plantuml-uml": "readPlantUml",
                    "archimate": "readArchimateXml", "xmi": "readXmi"}[fmt]
        if not node_bin():
            sys.exit(f"import: {a.file} is {fmt}, which the module's reader reads in Node.js 18 or later; install Node to import it")
        r = js(bidir_fn, text)
        m, unread = r["model"], [(x.get("line") or None, f"{x.get('status', 'warning')}: {x['message']}") for x in r.get("report") or []]
    elif what:  # the module's reader, in Node (risks.md R7)
        name, fn = {"classDiagram": ("mermaid-class.js", "readMermaidClass"), "sequenceDiagram": ("mermaid-sequence.js", "readMermaidSequence"),
                    "stateDiagram": ("mermaid-state.js", "readMermaidState"), "erDiagram": ("mermaid-er.js", "readMermaidEr"),
                    "requirementDiagram": ("mermaid-requirement.js", "readMermaidRequirement"),
                    "flowchart": ("mermaid-flowchart.js", "readMermaidFlowchart"), "mindmap": ("mermaid-mindmap.js", "readMermaidMindmap"), "structurizr-json": ("structurizr.js", "readStructurizr"),
                    "dbml": ("dbml.js", "readDbml")}[kind or fmt]
        size = Path(a.file).stat().st_size
        if fmt in imp.NODE_FORMATS and size > imp.LIMIT:  # hostile input (milestone-2.md §8): before Node or @dbml/core parses it
            sys.exit(f"import: {a.file} is {size} bytes, over the limit of {imp.LIMIT} (1 MiB) for {what}: nothing read, nothing written")
        reader = HERE / "src" / "readers" / name
        if not node_bin():
            sys.exit(f"import: {a.file} is {what}, which the module's reader reads in Node.js 18 or later; install Node to import it"
                     + (", or import it without --typed, as a map, which needs only Python" if kind == "flowchart" else
                        ". Structurizr DSL, C4-PlantUML, compose, Kubernetes and Mermaid's flowcharts and C4 diagrams need only Python"))
        if not reader.is_file():  # a copy of the CLI with lib/ but not src/
            sys.exit(f"import: {a.file} is {what}, whose reader is src/readers/{name}, which this copy of "
                     f"umlimator does not have ({reader.parent} is missing it): import it from a full clone of the repository")
        if fmt == "dbml":  # @dbml/core parses, the adapter reads its Database; required, not imported (milestone-2.md §8.4)
            code = ("import { createRequire } from 'node:module'; import { readDbml } from " + json.dumps(reader.as_uri()) + ";"
                    "const req = createRequire(process.cwd() + '/'); let at; try { at = req.resolve('@dbml/core') } catch { process.stdout.write('null'); process.exit(0) }"
                    "let P; try { P = req(at).Parser; if (typeof (P && P.parse) !== 'function') throw new Error('it has no Parser.parse') }"
                    " catch (e) { process.stdout.write(JSON.stringify({ broken: at, why: String(e && e.message || e) })); process.exit(0) }"
                    "let s = ''; process.stdin.setEncoding('utf8'); for await (const c of process.stdin) s += c; let db;"
                    "try { db = P.parse(s, 'dbmlv2') } catch (e) { process.stdout.write(JSON.stringify({ diags: (Array.isArray(e && e.diags) ? e.diags : [e])"
                    ".map(d => [d && d.location && d.location.start ? d.location.start.line : null, String(d && d.message || d)]) })); process.exit(0) }"
                    "process.stdout.write(JSON.stringify(readDbml(db)));")
            p = run([node_bin(), "--input-type=module", "-e", code], input=text)
            if p.returncode:
                sys.exit(node_error(p.stderr, p.returncode))
            r = json.loads(p.stdout)
            if r is None:
                sys.exit(f"import: {a.file} is DBML, which @dbml/core parses, and @dbml/core does not resolve from this folder ({Path.cwd()}): "
                         "install it here (npm install @dbml/core) and import again; umlimator does not depend on it. Nothing written")
            if "broken" in r:  # an install that does not load is not the user's DBML at fault
                sys.exit(f"import: @dbml/core at {r['broken']} did not load ({r['why']}): reinstall it (npm install @dbml/core) and import again. "
                         f"{a.file} was not parsed; nothing written")
            for where, msg in r.get("diags") or []:
                print(f"{a.file}:{where}: {msg}" if where is not None else f"{a.file}: {msg}", file=sys.stderr)
            if "diags" in r:
                sys.exit(f"import: @dbml/core could not parse {a.file}: nothing written")
        else:
            r = js(fn, text, module=reader)
        # a JSON source's item is named by its path (Structurizr's `path`, the DBML adapter's `line`); '' is the whole file
        m, unread = r["model"], [(x.get("line", x.get("path")) if x.get("line", x.get("path")) != "" else None,
                                  f"{x['status']}: {x['message']}") for x in r["report"]]
    else:
        try:
            m, unread = imp.read(fmt, text, Path(a.file).stem)
        except ValueError as e:  # JSON that does not parse, or a number JSON has not (1e400, NaN: imp.loads, audit 31)
            if fmt not in ("compose", "kubernetes"):
                raise
            sys.exit(f"import: {a.file} is not {fmt} JSON ({e}): nothing written")
        except RecursionError:  # json.loads on a hostile nest (R2)
            sys.exit(f"import: {a.file} nests too deep to read: nothing written")
    for where, msg in unread:  # ponytail: JSON keeps no line numbers, so a JSON source's item is named by its path
        print(f"{a.file}:{where}: {msg}" if where is not None else f"{a.file}: {msg}", file=sys.stderr)
    if not m["nodes"]:
        sys.exit(f"import: {a.file} has nothing to import as {fmt}")
    flowed = arranged(m) if a.arrange else []
    out = json.dumps(m, indent=2, ensure_ascii=False) + "\n"
    if (fixed := re.sub("[\ud800-\udfff]", "\ufffd", out)) != out:  # a lone surrogate (an entity or escape gave it) has no UTF-8
        print(f"{a.file}: a lone surrogate code point (U+D800 to U+DFFF), which no UTF-8 file holds: written as U+FFFD", file=sys.stderr)
    write(a.out, fixed)
    inline = sum(isinstance(e, dict) for v in m["views"] for e in v.get("edges") or [])  # a sequence view's messages
    print(as_json({"out": a.out, "format": fmt, "cards": len(m["nodes"]), "lines": len(m["edges"]) + inline,
                      "views": [v["id"] for v in m["views"]], "arranged": flowed, "unread": len(unread),
                      "notImported": [{"where": w, "message": msg} for w, msg in unread]}, indent=1))


MERMAID_WRITERS = {
    "uml.class": "writeMermaidClass",
    "er": "writeMermaidEr",
    "data.db-schema": "writeMermaidEr",
    "uml.sequence": "writeMermaidSequence",
    "uml.state-machine": "writeMermaidState",
    "sysml.requirement": "writeMermaidRequirement",
    "mindmap": "writeMermaidMindmap",
    "flowchart": "writeMermaidFlowchart",
}

BIDIR_WRITERS = {
    "drawio": "writeDrawio",
    "excalidraw": "writeExcalidraw",
    "plantuml": "writePlantUml",
    "archimate": "writeArchimateXml",
    "xmi": "writeXmi",
}


def cmd_export(a):
    """Export a model to BPMN XML, Mermaid (7 writers), Draw.io XML, Excalidraw JSON, PlantUML, ArchiMate XML, XMI 2.5, or SQL DDL."""
    if not Path(a.model).is_file():
        sys.exit(f"no model at {a.model}")
    m = read_model(a.model)
    sv = m.get("schemaVersion")
    int_sv = (isinstance(sv, int) or (isinstance(sv, float) and sv.is_integer())) and not isinstance(sv, bool)
    if int_sv and sv > 3:
        sys.exit(f"export: schemaVersion {int(sv)} is newer than this release reads (3): upgrade umlimator to read it")
    fmt = getattr(a, "format", "bpmn") or "bpmn"
    is_v23 = int_sv and int(sv) in (2, 3)

    if fmt == "bpmn":
        raw_views = [v.get("id") for v in m.get("views") or [] if isinstance(v, dict) and v.get("diagram") == "bpmn"]
        views = raw_views if is_v23 else []
        view = a.view if a.view is not None else (views[0] if views else None)
        if view not in views:
            why = "" if is_v23 or not raw_views else (
                " (it has no schemaVersion 2: every view is a map)" if sv is None
                else f" (schemaVersion {sv!r} draws every view as a map; schemaVersion 2 required)"
            )
            sys.exit((f"export: {a.model} has no bpmn view {view or repr(view)}" if view is not None else f"export: {a.model} has no bpmn view to export") + why)
        r = bpmn("writeBpmnXml", a, m, view, None)
        for x in r["report"]:
            print(f"{a.model}:{x['line']}: {x['message']}" if x["line"] else f"{a.model}: {x['message']}", file=sys.stderr)
        if not r["xml"]:
            sys.exit(f"export: nothing written to {a.out}")
        write(a.out, r["xml"])
        print(as_json({"out": a.out, "format": "bpmn", "view": view, "notWritten": len(r["report"])}, indent=1))
        return

    all_views = [v for v in m.get("views") or [] if isinstance(v, dict) and isinstance(v.get("id"), str)]
    if a.view is not None and not any(v["id"] == a.view for v in all_views):
        sys.exit(f"export: {a.model} has no view {a.view!r}")
    target_v = next((v for v in all_views if v["id"] == a.view), all_views[0] if all_views else None)
    vid = target_v["id"] if target_v else None

    if fmt == "mermaid":
        diag = target_v.get("diagram") if (target_v and is_v23) else "map"
        fn = MERMAID_WRITERS.get(diag, "writeMermaidFlowchart")  # a map view too: writeMermaidFlowchart writes maps
        out_text = js(fn, m, vid) if vid is not None else js(fn, m)
        if not any(x.strip() and not x.strip().startswith("%%") and not x.strip().startswith(("---", "title:")) for x in str(out_text).splitlines()):
            said = "; ".join(x.strip()[2:].strip() for x in str(out_text).splitlines() if x.strip().startswith("%%"))
            sys.exit(f"export: nothing to write to {a.out} as Mermaid" + (f" ({said})" if said else "") + (f"; {a.out} is as it was" if Path(a.out).exists() else ""))
        write(a.out, out_text)
        print(as_json({"out": a.out, "format": "mermaid", "writer": fn, "view": vid}, indent=1))
        return

    if fmt in BIDIR_WRITERS:
        fn = BIDIR_WRITERS[fmt]
        out_text = js(fn, m, a.view) if a.view is not None else js(fn, m)
        write(a.out, out_text)
        print(as_json({"out": a.out, "format": fmt, "view": a.view}, indent=1))
        return

    if fmt == "sql":
        dialect = getattr(a, "dialect", "postgres") or "postgres"
        out_text = js("exportSqlDdl", m, dialect)
        write(a.out, out_text)
        print(as_json({"out": a.out, "format": "sql", "dialect": dialect}, indent=1))
        return

    sys.exit(f"export: unsupported format {fmt!r}")


def cmd_brand(a):
    """Extract design tokens / CSS vars from a URL or local tokens file into .umlimator/brand-profile.json."""
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    import umlimator_brand as brand_mod
    try:
        profile = brand_mod.init_brand(a.source, offline=bool(getattr(a, "offline", False)))
    except ValueError as e:
        sys.exit(str(e))
    except OSError as e:
        sys.exit(f"brand init: cannot read {a.source} ({getattr(e, 'strerror', None) or e})")
    write(a.out, json.dumps(profile, indent=2, ensure_ascii=False) + "\n")
    print(as_json({"out": a.out, "name": profile.get("name"), "skin": profile.get("skin"), "wcag": profile.get("wcag")}, indent=1))


def cmd_sync(a):
    """Incrementally sync IaC / API / Schema sources into a model while preserving pins and manual annotations."""
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    import umlimator_sync
    umlimator_sync.run_sync(sys.modules[__name__], a)


def cmd_diagnose(a):
    """Run Architecture Diagnosis Engine (SPOFs, cycles, hotspots, blast radius, Well-Architected score)."""
    if not Path(a.model).is_file():
        sys.exit(f"no model at {a.model}")
    m = read_model(a.model)
    views = [v.get("id") for v in m.get("views") or [] if isinstance(v, dict) and isinstance(v.get("id"), str)]
    if getattr(a, "view", None) is not None and a.view not in views:
        sys.exit(f"diagnose: no view {a.view!r} in {a.model}; its views: {', '.join(views) or 'none'}")
    rep = js("diagnose", m, a.view) if getattr(a, "view", None) is not None else js("diagnose", m)
    if getattr(a, "format", "json") == "markdown":
        print(no_commands(rep.get("markdown", "")))
    else:
        print(as_json(rep, indent=1))


def cmd_mcp(a):
    """A Model Context Protocol server over stdio or Streamable HTTP/SSE for one model (#91)."""
    if not Path(a.model).is_file():
        sys.exit(f"no model at {a.model}")
    import umlimator_mcp
    transport = getattr(a, "transport", "stdio") or "stdio"
    host = getattr(a, "host", "127.0.0.1") or "127.0.0.1"
    mcp_port = getattr(a, "mcp_port", 7392)
    enterprise = bool(getattr(a, "enterprise_tools", False))
    if transport == "stdio" and host == "127.0.0.1" and mcp_port == 7392 and not enterprise:
        umlimator_mcp.serve(a.model, a.port)
    else:
        umlimator_mcp.serve(a.model, a.port, transport=transport, host=host, mcp_port=mcp_port, enterprise=enterprise)


class PlainParser(argparse.ArgumentParser):
    """A parser, and each of its subcommands' (they take their parent's class), that writes usage and errors in plain
    characters. From Python 3.14 argparse colours them where stderr is a terminal or FORCE_COLOR is set, and Terminal
    writes each escape character as the four characters \\x1b: every usage error showed escape codes as text. Before 3.14
    the attribute is read by nothing."""
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.color = False


def main():
    if not isinstance(sys.stderr, Terminal):
        sys.stderr = Terminal(sys.stderr)
    p = PlainParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("render"); r.add_argument("model"); r.add_argument("--out", required=True)
    r.add_argument("--no-check", action="store_true")
    r.add_argument("--docs", metavar="HREF", help="a Back to Docs link in the page's header to HREF (a relative path or an http(s) address)")
    r.add_argument("--skin", choices=list(EDITORIAL_SKINS), help="editorial skin palette for the rendered page")
    r.add_argument("--grid", type=at_least_1, help="snap layout coordinates to multiples of N pixels (e.g. 4)")
    r.add_argument("--brand", metavar="PROFILE.json", help="brand profile JSON from `brand init` to inject --um-* CSS overrides")
    r.add_argument("--all-packs", action="store_true", help="inline all diagram packs rather than only those used by views[].diagram")
    r.add_argument("--source-link", metavar="URL", help="where the repository's files are on the web, as https://forge/owner/repo/blob/<commit>/: each card's and line's source links there, at its lines (#L12-L20)")
    r.add_argument("--no-stamp", action="store_true", help="no meta.generated time in the page, so the same model gives the same bytes (SOURCE_DATE_EPOCH, when set, is the time written otherwise)")
    r.add_argument("--strict", action="store_true", help="exit 1 when validate() finds any problem with the model (each is said on stderr and in the JSON either way); "
                   "without it a model that can be drawn exits 0, a diagram type's broken rule included, and one that cannot exits 1 with no page written; "
                   "with or without it, a written page that draws cards on top of each other, or whose layout check did not complete, exits 1")
    r.set_defaults(f=cmd_render)
    s = sub.add_parser("stills"); s.add_argument("page"); s.add_argument("--out", required=True)
    s.add_argument("--views", help="a,b,pic-* (a trailing * is a prefix)"); s.add_argument("--scale", type=above_0, default=2.0); s.add_argument("--theme", default="light", choices=["light", "dark"])
    s.add_argument("--reader", action="store_true", help="reader copy: no CHECK tab, no drill-down pill (as stillsv.js)")
    s.add_argument("--all", action="store_true", help="export every view, even one whose inputs are unchanged since its last export")
    s.add_argument("--strict", action="store_true", help="exit 1 when validate() finds any problem with the model (each is said on stderr and in the JSON either way)")
    s.set_defaults(f=cmd_stills)
    pd = sub.add_parser("pdf", help="every view in one PDF, a document for a review: a cover with the contents, each view with its legend and tables, the rules")
    pd.add_argument("page"); pd.add_argument("--out", required=True)
    pd.add_argument("--views", help="a,b,pic-* (a trailing * is a prefix)"); pd.add_argument("--theme", default="light", choices=["light", "dark"])
    pd.add_argument("--paper", default="a4", choices=["a4", "letter"], help="the paper, across (default a4)"); pd.add_argument("--strict", action="store_true", help="exit 1 when validate() finds any problem with the model (each is said on stderr and in the JSON either way)"); pd.set_defaults(f=cmd_pdf)
    rc = sub.add_parser("record", help="a story as APNG/MP4/WebM, views as a 16:9 PPTX deck, or an OG social card PNG"); rc.add_argument("page")
    rc.add_argument("--story"); rc.add_argument("--out", required=True, help="output file (.png, .mp4, .webm, .pptx)")
    rc.add_argument("--format", choices=["apng", "mp4", "webm", "pptx", "og"], help="media format (default: apng, or inferred from .mp4/.webm/.pptx)")
    rc.add_argument("--size", type=size, default=None, help="the window, WxH (default 1160x740 for apng, 1920x1080 for mp4/webm)")
    rc.add_argument("--scale", type=above_0, default=1)
    rc.add_argument("--theme", default="light", choices=["light", "dark"])
    rc.add_argument("--views", help="for pptx: view selector a,b,pic-*")
    rc.add_argument("--view", help="for og: view id to preview")
    rc.add_argument("--fps", type=at_least_1, default=30, help="for mp4/webm/smooth: output frame rate (default 30)")
    rc.add_argument("--smooth", action="store_true", help="render interpolated smooth motion frames via virtual clock")
    rc.add_argument("--fallback-bundle", action="store_true", help="for mp4/webm: when ffmpeg is missing or cannot encode, write an animated PNG (OUT with .png) "
                    "and a ZIP of the frames (OUT with .zip) beside --out and exit 0; without it, record exits 1 and writes nothing")
    rc.set_defaults(f=cmd_record)
    i = sub.add_parser("pin-icons", help="record each new brand mark's sha256 and move it out of icons/ into the cache"); i.set_defaults(f=cmd_pin_icons)
    pk = sub.add_parser("pack", help="the cloud vendors' icon packs, fetched only on request and after their terms (icons/packs.json)")
    pks = pk.add_subparsers(dest="what", required=True); pks.add_parser("list", help="each pack's pin, whether it is fetched and accepted")
    pf = pks.add_parser("fetch", help="show a pack's terms, ask for a yes, then download its pinned zips into the cache"); pf.add_argument("pack")
    pf.add_argument("--accept-terms", metavar="PACK@LABEL", help="with no terminal: the user's yes to the terms printed, for this pack and pin only")
    pi = pks.add_parser("ids", help="the icon ids a fetched pack has (what a cloud card's props.icon names), one a line; words after the pack filter them")
    pi.add_argument("pack"); pi.add_argument("words", nargs="*", metavar="WORD", help="keep the ids that hold every word, letter case aside")
    pk.set_defaults(f=cmd_pack)
    c = sub.add_parser("check"); c.add_argument("page"); c.add_argument("--views", help="a,b,pic-* (a trailing * is a prefix)")
    c.add_argument("--timeout", type=seconds, default=600, help="how long Chrome may take, in seconds, 1 to 86400 (default 600)")
    c.add_argument("--expand", action="store_true", help="also check each view with each stacked card unfolded in place, one at a time (#71)")
    c.add_argument("--ignore", help=f"kinds left out of the report: right-to-left, {', '.join(k for k in KINDS if k not in ('rules', 'rightToLeft'))} (comma list)")
    c.add_argument("--strict", action="store_true", help="exit 1 when validate() finds any problem with the model (each is said on stderr and in the JSON either way)")
    c.set_defaults(f=cmd_check)
    d = sub.add_parser("diff", help="what changed between two models, or in every model changed since a git ref (--base)")
    d.add_argument("files", nargs="*", metavar="BEFORE.json AFTER.json"); d.add_argument("--out", required=True, help="the page (with --base: a folder)")
    d.add_argument("--stills", help="a folder for stills of the views that show a change"); d.add_argument("--base", help="a git ref: diff the working tree's models against it")
    d.add_argument("--models", nargs="*", help="with --base, git pathspecs of the model files (default: every .json that is a map model)")
    d.add_argument("--stable", action=argparse.BooleanOptionalAction, default=True,
                   help="draw the model after against the model before, so the cards the change left alone keep their places (the default); --no-stable draws it fresh")
    d.add_argument("--story", action="store_true", help="a story of each changed view (what was added, changed or removed, along its main flow) in the page's Stories menu")
    d.set_defaults(f=cmd_diff)
    dr = sub.add_parser("drift", help="the map against the traffic seen"); dr.add_argument("model"); dr.add_argument("observed")
    dr.add_argument("--out", required=True); dr.add_argument("--match", help="JSON: {service name: card id}"); dr.add_argument("--stills")
    dr.set_defaults(f=cmd_drift)
    tr = sub.add_parser("trace", help="a trace (OTLP JSON) kept as a numbered view of the model"); tr.add_argument("model"); tr.add_argument("trace")
    tr.add_argument("--view", required=True, help="the new view's id (one with that id that a trace made is replaced)"); tr.add_argument("--out", required=True, help="the model with the view: a .json file")
    tr.add_argument("--match", help="JSON: {service name: card id}"); tr.add_argument("--title", help="the view's title (default: its id)")
    tr.add_argument("--diagram", choices=["uml.sequence"], help="the view as a UML sequence diagram (a version-2 model), not a numbered view")
    tr.set_defaults(f=cmd_trace)
    t = sub.add_parser("timelapse", help="the model's versions in git history on a slider"); t.add_argument("model"); t.add_argument("--out", required=True)
    t.add_argument("--limit", type=at_least_1, default=30, help="the latest N versions (default 30)"); t.set_defaults(f=cmd_timelapse)
    im = sub.add_parser("import", help="a Structurizr (DSL or JSON), C4-PlantUML, Mermaid, DBML, Draw.io, Excalidraw, PlantUML, ArchiMate XML, XMI, compose, Kubernetes, or BPMN diagram, as a model")
    im.add_argument("file"); im.add_argument("--out", required=True, help="the model, a .json file")
    im.add_argument("--format", choices=["structurizr", "plantuml", "mermaid", "compose", "kubernetes", "structurizr-json", "dbml", "bpmn", "drawio", "excalidraw", "plantuml-uml", "archimate", "xmi"], help="default: read from the content, then the extension")
    im.add_argument("--typed", action="store_true", help="a Mermaid flowchart as a typed flowchart view (needs Node), not a map")
    im.add_argument("--moddle", help="BPMN: the folder bpmn-moddle is installed in (default: UMLIMATOR_BPMN_MODDLE, else the working folder)")
    im.add_argument("--arrange", action="store_true", help='lay the model\'s map views, and its typed views of a type that reads the flow, out by business flow (arrange "flow"); without it each lays out by rank')
    im.set_defaults(f=cmd_import)
    ex = sub.add_parser("export", help="export a model to BPMN XML, Mermaid, Draw.io, Excalidraw, PlantUML, ArchiMate XML, XMI 2.5, or SQL DDL"); ex.add_argument("model")
    ex.add_argument("--out", required=True, help="the output file"); ex.add_argument("--view", help="the view whose layout/diagram it carries (default: the first)")
    ex.add_argument("--format", choices=["bpmn", "mermaid", "drawio", "excalidraw", "plantuml", "archimate", "xmi", "sql"], default="bpmn")
    ex.add_argument("--dialect", choices=["postgres", "mysql", "sqlserver", "oracle", "snowflake", "bigquery"], default="postgres", help="for --format sql: target SQL dialect")
    ex.add_argument("--moddle", help="the folder bpmn-moddle is installed in (default: UMLIMATOR_BPMN_MODDLE, else the working folder)")
    ex.set_defaults(f=cmd_export)
    br = sub.add_parser("brand", help="brand governance and token onboarding"); br_sub = br.add_subparsers(dest="brand_cmd", required=True)
    bri = br_sub.add_parser("init", help="extract design tokens / CSS vars from a URL or file into .umlimator/brand-profile.json")
    bri.add_argument("source"); bri.add_argument("--out", default=".umlimator/brand-profile.json"); bri.add_argument("--offline", action="store_true")
    bri.set_defaults(f=cmd_brand)
    sy = sub.add_parser("sync", help="incrementally sync Terraform, Helm/Kustomize, OpenAPI, AsyncAPI, GraphQL, Protobuf, or SQL into a model while preserving pins")
    sy.add_argument("source"); sy.add_argument("--model", help="existing model JSON to update (optional)"); sy.add_argument("--out", required=True)
    sy.add_argument("--source-type", choices=["auto", "terraform", "helm", "kustomize", "openapi", "asyncapi", "graphql", "proto", "sql"], default="auto")
    sy.add_argument("--diagram", help="target diagram type override for extractors")
    sy.add_argument("--prune", choices=["synced", "all", "false"], default="synced")
    sy.add_argument("--stable", action=argparse.BooleanOptionalAction, default=True)
    sy.set_defaults(f=cmd_sync)
    dg = sub.add_parser("diagnose", help="run Architecture Diagnosis Engine (SPOFs, cycles, hotspots, blast radius, Well-Architected score)")
    dg.add_argument("model"); dg.add_argument("--view", help="view id (default: root/first view)")
    dg.add_argument("--format", choices=["json", "markdown"], default="json")
    dg.set_defaults(f=cmd_diagnose)
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    try:  # code evidence: evidence (check citations against the working tree) and cite, from umlimator_evidence.py beside this file
        import umlimator_evidence
    except ImportError:  # umlimator.py copied on its own: render, check, diff and stills still work, and these two say what they need
        def missing(a):
            sys.exit(f"{a.cmd}: needs umlimator_evidence.py next to umlimator.py (a full clone of the repository has it)")
        for name in ("evidence", "cite"):
            # no flag is read here (prefix_chars names no character a word starts with), so "evidence --models x" says
            # the same one line as "evidence x --strict": REMAINDER alone takes no flag that comes first
            sp = sub.add_parser(name, help="needs umlimator_evidence.py next to umlimator.py", prefix_chars="\0", add_help=False)
            sp.add_argument("rest", nargs=argparse.REMAINDER)
            sp.set_defaults(f=missing, cmd=name)
    else:
        ev, ci = umlimator_evidence.add_parsers(sub)
        ev.set_defaults(f=umlimator_evidence.run_evidence)
        ci.set_defaults(f=umlimator_evidence.run_cite)
    mc = sub.add_parser("mcp", help="a Model Context Protocol server over stdio or Streamable HTTP/SSE: an AI assistant reads/edits the model and drives its page")
    mc.add_argument("model"); mc.add_argument("--port", type=port, default=7391, help="the page's port on 127.0.0.1 (default 7391; another if it is taken)")
    mc.add_argument("--transport", choices=["stdio", "http"], default="stdio", help="MCP transport (default stdio)")
    mc.add_argument("--host", default="127.0.0.1", help="HTTP bind host when --transport http (default 127.0.0.1)")
    mc.add_argument("--mcp-port", type=port, default=7392, help="HTTP MCP port when --transport http (default 7392; 0 for free ephemeral port)")
    mc.add_argument("--enterprise-tools", action="store_true", help="expose enterprise MCP tools (diagnose, blast_radius, split_view, export_diagram)")
    mc.set_defaults(f=cmd_mcp)
    a = p.parse_args()
    if getattr(a, "page", None) and not Path(a.page).is_file():
        sys.exit(f"{a.cmd}: no page at {a.page}")
    # trace's --out may be MODEL.json itself, never its TRACE or --match (audit 14); so may sync's (`sync infra --model m.json
    # --out m.json` updates the model in place, as documented): it reads the model whole, then write() renames a finished temp
    # file over it, so the model is never half-written. Never the sync SOURCE.
    ins = [getattr(a, k, None) for k in ("model", "file", "page", "observed", "trace", "match", "source", "brand") if not (a.cmd in ("trace", "sync") and k == "model")] + (getattr(a, "files", None) or [])
    if getattr(a, "out", None) and any(isinstance(x, str) and x and same_file(x, a.out) for x in ins):  # the file, not its spelling: case, hard links
        sys.exit(f"{a.cmd}: --out {a.out} is its input: name another file")  # else replacing() renames the output over it
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))  # as Ctrl-C: temp files go, and the children run() started
    try:
        a.f(a)
    except ChromeError as e:  # Chrome missing, out of time or failing, in every command that runs it
        sys.exit(f"{a.cmd}: {e}")


if __name__ == "__main__":
    main()
