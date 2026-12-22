"""Code evidence: the cards and lines of a model that say where in the code they are, checked against a working tree.

A card's or a line's `source` lists its evidence: a path as text ("src/api.py", "src/api.py:12", "src/api.py:12-40"), or a
citation object { "path": "src/api.py", "lines": "12-40", "anchor": "def handle", "hash": "sha256:..." }. `evidence`
checks each one against a checkout: the file is there, the cited lines are in it, the anchor text is still in those lines,
and the lines still hash the same. A citation that no longer holds is named with where it went, when it can be found, so
the model can be brought up to date. `cite` prints the citation object for lines of a file, hash included.

  umlimator.py evidence docs/architecture/map.json --strict     every citation, exit 1 when one is stale or missing
  umlimator.py cite src/api.py:12-40 --anchor "def handle"       the citation to paste into a card's source

Paths are untrusted input: a citation is read only when it names a file inside the root, after any symbolic link is
followed; an absolute path, a path with a .. segment or a backslash, and one under .git are refused, never read.

The root is untrusted ground too. A model's repository is found by looking at folders, never by asking git: git answers
from files a repository can ship (a folder holding HEAD, config, objects and refs is a repository to git, and its
core.worktree names any folder on the machine as its top). The root is --root, else the nearest folder at or above the
model that holds a .git entry, else the model's own folder; so it is the model's folder or a folder above it and nothing
else. The home folder and the folders above it are never a root: a model kept there has no citation checked. A model
that is a symbolic link, or whose path runs through a linked folder up to its root, is not read: its real place would
decide what is read, and a repository chooses where its links point.
"""
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

LINES = re.compile(r"^([1-9]\d{0,8})(?:-([1-9]\d{0,8}))?$")
SUFFIX = re.compile(r"^(.*?)(?::([1-9]\d{0,8})(?:-([1-9]\d{0,8}))?)?$", re.S)
HASH = re.compile(r"^sha256:[0-9a-f]{8,64}$")
CONTROL = re.compile(r"[\x00-\x1f\x7f]")
NEWLINE = re.compile(r"\r\n|\n|\r")
MAX_BYTES = 8 * 1024 * 1024  # a larger file is not read: its citation is said to be unchecked
FAILED = ("missing", "outside", "invalid", "out-of-range", "stale", "unreadable")


def parse(item):
    """One source item as a citation {path, start, end, anchor, hash, text, structured}, or None when it names nothing."""
    if isinstance(item, str):
        if not item:
            return None
        m = SUFFIX.match(item)
        a = int(m[2]) if m[2] else None
        b = int(m[3]) if m[3] and a and int(m[3]) >= a else a
        return {"path": m[1] or item, "start": a, "end": b, "anchor": None, "hash": None, "text": item, "structured": False}
    if not isinstance(item, dict) or not isinstance(item.get("path"), str) or not item["path"]:
        return None
    raw = item.get("lines")
    m = LINES.match(str(raw)) if isinstance(raw, (int, str)) and not isinstance(raw, bool) else None
    a = int(m[1]) if m else None
    b = int(m[2]) if m and m[2] and int(m[2]) >= a else a
    c = {"path": item["path"], "start": a, "end": b, "structured": True,
         "anchor": item["anchor"] if isinstance(item.get("anchor"), str) and item["anchor"] else None,
         "hash": item["hash"] if isinstance(item.get("hash"), str) and HASH.match(item["hash"]) else None}
    c["text"] = text_of(c)
    c["bad"] = [k for k in ("lines", "anchor", "hash") if item.get(k) is not None and (
        (k == "lines" and (not m or bool(m[2] and int(m[2]) < a))) or (k == "anchor" and not c["anchor"]) or (k == "hash" and not c["hash"]))]
    return c


def text_of(c):
    """path:12-40, as a reader sees a citation."""
    if not c.get("start"):
        return c["path"]
    return f"{c['path']}:{c['start']}" + (f"-{c['end']}" if c["end"] and c["end"] > c["start"] else "")


def items_of(model):
    """Every source item of a model: (where, owner, item), where a JSON path (nodes[2].source[1]) and owner the card's id or
    the line's id (else from->to)."""
    def obj(x):
        return isinstance(x, dict)

    def lst(x):
        return x if isinstance(x, list) else []

    def each(x, at, owner):
        src = x.get("source")
        if src is None:
            return
        if isinstance(src, list):
            for i, s in enumerate(src):
                yield f"{at}.source[{i}]", owner, s
        else:
            yield f"{at}.source", owner, src

    def line_name(e):
        return str(e["id"]) if isinstance(e.get("id"), str) and e["id"] else f"{e.get('from')}->{e.get('to')}"

    for i, n in enumerate(lst(model.get("nodes"))):
        if obj(n):
            yield from each(n, f"nodes[{i}]", str(n.get("id")))
    for i, e in enumerate(lst(model.get("edges"))):
        if obj(e):
            yield from each(e, f"edges[{i}]", line_name(e))
    for i, v in enumerate(lst(model.get("views"))):
        if not obj(v):
            continue
        for j, n in enumerate(lst(v.get("nodes"))):
            if obj(n):
                yield from each(n, f"views[{i}].nodes[{j}]", str(n.get("id")))
        for j, e in enumerate(lst(v.get("edges"))):
            if obj(e):
                yield from each(e, f"views[{i}].edges[{j}]", line_name(e))
        ov = v.get("nodeOverrides")
        for k, o in (ov.items() if obj(ov) else ()):
            if obj(o):
                yield from each(o, f"views[{i}].nodeOverrides.{k}", str(k))


def unsafe(path):
    """Why a repository-relative path is refused before anything is read, or None: absolute, a drive, a backslash, a
    control character, an empty, . or .. segment, or under a .git folder."""
    if CONTROL.search(path):
        return "it holds a control character"
    if "\\" in path:
        return "it holds a backslash (write paths with /)"
    if path.startswith("/") or re.match(r"[A-Za-z]:", path):
        return "it is absolute (write it from the repository root)"
    segs = path.rstrip("/").split("/")
    if any(s == ".." for s in segs):
        return "it climbs out with .."
    if any(s in ("", ".") for s in segs):
        return "it has an empty or . segment"
    if any(s.lower() == ".git" for s in segs):  # in any folder (a submodule's), and in any case (a file system that folds case)
        return "it is under .git"
    return None


FLAT = ("not checked: the model is kept in the home folder or above it, which is never read as a repository (keep the "
        "model in its repository, or name the repository: --root on the command line)")


def locate(root, base, path, flat=False):
    """(the file inside root, None) or (None, (status, why)). root is resolved; base is the model's sourcesBase. flat: root
    is the home folder or above it, and nothing in it is looked at: every path that is not refused is skipped."""
    for part, what in ((base, "sourcesBase"), (path, "the path")):
        if part and (why := unsafe(part)):
            return None, ("outside" if "absolute" in why or ".." in why else "invalid", f"{what} {part!r} is refused: {why}")
    if flat:
        return None, ("skipped", FLAT)
    full = root.joinpath(*(p for p in (base or "").split("/") if p), *path.rstrip("/").split("/"))
    try:
        real = full.resolve(strict=False)
    except (OSError, RuntimeError) as e:  # a link loop
        return None, ("invalid", f"{path!r} cannot be resolved: {e}")
    if real != root and root not in real.parents:
        return None, ("outside", f"{path!r} leads out of the repository (through a symbolic link)")
    if any(s.lower() == ".git" for s in real.relative_to(root).parts):
        return None, ("invalid", f"{path!r} leads into .git (through a symbolic link)")
    return real, None


def lines_of(data):
    """The file's lines as GitHub numbers them: split on \\r\\n, \\n or \\r, no empty last line after a final newline."""
    text = data.decode("utf-8", errors="replace")
    if not text:
        return []
    out = NEWLINE.split(text)
    if out and out[-1] == "":
        out.pop()
    return out


def digest(lines):
    """sha256: and the hex digest of lines, each with trailing spaces and tabs dropped, joined by newlines."""
    return "sha256:" + hashlib.sha256("\n".join(s.rstrip(" \t") for s in lines).encode("utf-8")).hexdigest()


def squash(s):
    return " ".join(s.split())


def anchor_line(lines, anchor):
    """The first line (1-based) whose text holds the anchor, spaces aside, or None."""
    a = squash(anchor)
    for i, s in enumerate(lines):
        if a and a in squash(s):
            return i + 1
    return None


SEARCH = 50_000_000  # the lines one run may hash while looking for moved text; after it no citation is searched for


def moved_to(lines, want, size, budget):
    """Where a run of `size` lines hashing to `want` (a prefix) is now: (start, end), or None. Bounded, as a model is
    untrusted and may hold many citations: a file over 20000 lines or a run over 2000 is not searched, nor one that would
    hash over 2 million lines, and a run of the check stops searching after 50 million lines in all (budget: what is left
    of them, a list of one number, which the caller owns: one for a run of the command over every model it names, a new
    one for each call of the MCP tool, whose process outlives any number of calls). Only the hint of where the lines went
    is lost then: the citation is stale either way."""
    cost = (len(lines) - size + 1) * size
    if size < 1 or size > 2000 or len(lines) > 20000 or cost > 2_000_000 or cost > budget[0]:
        return None
    budget[0] -= max(cost, 0)
    for i in range(0, len(lines) - size + 1):
        if digest(lines[i:i + size]).startswith(want):
            return i + 1, i + size
    return None


def check_one(root, base, c, flat=False, budget=None):
    """A citation checked: (status, message, suggest). suggest: the lines to cite now, when the cited text was found
    elsewhere in the file. flat: as locate reads it. budget: as moved_to spends it (a new one when none is given)."""
    budget = [SEARCH] if budget is None else budget
    p = c["path"]
    if re.match(r"(?i)https?:", p):
        return "skipped", "a web address: not checked against the working tree", None
    if p.startswith("~"):
        return "skipped", "a path outside the repository (~): not checked", None
    if not c["structured"] and (p.startswith("/") or re.match(r"[A-Za-z]:[\\/]", p)):
        return "skipped", "an absolute path: not checked (write it from the repository root to have it checked)", None
    if c.get("bad"):
        return "invalid", "the citation's " + " and ".join(c["bad"]) + " cannot be read (validate() says why)", None
    f, why = locate(root, base, p, flat)
    if why:
        return why[0], why[1], None
    if not f.exists():
        return "missing", f"no file {p} in the repository", None
    wants_text = c["start"] or c["anchor"] or c["hash"]
    if f.is_dir():
        return ("invalid", f"{p} is a folder: lines, an anchor or a hash need a file", None) if wants_text else ("ok", "the folder is there", None)
    if not f.is_file():
        return "invalid", f"{p} is not a regular file", None
    if not wants_text:
        return "ok", "the file is there", None
    try:
        if f.stat().st_size > MAX_BYTES:
            return "skipped", f"{p} is over {MAX_BYTES // (1024 * 1024)} MiB: its lines are not checked", None
        lines = lines_of(f.read_bytes())
    except OSError as e:
        return "unreadable", f"{p} cannot be read: {e.strerror or e}", None
    a, b = c["start"], c["end"]
    if a and b > len(lines):
        return "out-of-range", f"{text_of(c)} cites past the end: {p} has {len(lines)} line{'s' if len(lines) != 1 else ''}", None
    cited = lines[a - 1:b] if a else lines
    problems, suggest = [], None
    if c["anchor"] and squash(c["anchor"]) not in squash("\n".join(cited)):
        at = anchor_line(lines, c["anchor"])
        span = "the file" if not a else f"line {a}" if a == b else f"lines {a}-{b}"
        problems.append(f"the anchor {c['anchor']!r} is not in {span}"
                        + (f"; it is at line {at}" if at else "; it is nowhere in the file"))
        if at and a:  # as many lines as were cited, from the anchor's line, and never past the file's last line
            to = min(at + b - a, len(lines))
            suggest = f"{at}" if to == at else f"{at}-{to}"
    if c["hash"] and not digest(cited).startswith(c["hash"]):
        now = moved_to(lines, c["hash"], b - a + 1, budget) if a else None
        problems.append("the cited lines changed since they were hashed" + (f"; the same lines are now at {now[0]}-{now[1]}" if now else ""))
        if now:
            suggest = f"{now[0]}" if now[0] == now[1] else f"{now[0]}-{now[1]}"
    if problems:
        return "stale", "; ".join(problems), suggest
    return "ok", "the cited lines hold", None


def same(a, b):
    """Whether two paths are one folder on disk (a file system that folds case writes one folder two ways). A path that
    is not there is the same as nothing."""
    try:
        return os.path.samefile(a, b)
    except (OSError, ValueError):
        return False


def home_folder():
    try:
        return Path.home().resolve()
    except (OSError, RuntimeError):
        return None


def root_of(path):
    """Where the citations of the model at `path` start from when no --root says: (root, flat, None), or (None, False,
    why the model is not read). Folders are looked at and git is never asked (the notes at the top say why).

    The root is the nearest folder, the model's own or one above it, that holds a .git entry. The walk goes up the path as
    it is written, and stops below the home folder: a .git there (dotfiles kept in git) is no checkout of the model's and
    would open the whole home. With no .git on the way the root is the model's own folder. flat: that folder is the home
    folder or one above it, and no citation is checked (locate). A symbolic link among the folders from the model's up to
    the one that holds .git, that one included, refuses the model: the folders a link leads through are not the folders
    the path names, and a repository chooses where its links point (a link to another checkout as well)."""
    p = Path(os.path.abspath(path))
    home, real = home_folder(), p.parent.resolve()
    if home is not None and any(same(real, h) for h in (home, *home.parents)):
        return real, True, None
    link = None
    for up in p.parents:
        if home is not None and same(up, home):
            break
        if link is None and up.is_symlink():
            link = up
        if (up / ".git").exists():
            if link is not None:
                return None, False, f"lies under a symbolic link ({link}): name it by its real path, or give --root"
            return up.resolve(), False, None
    return real, False, None


def linked_below(path, root):
    """The first symbolic link among the folders the file at `path` is reached through below root, or None: there is none,
    or the path does not pass through root at all (a model kept apart from the --root it is checked against)."""
    link = None
    for up in Path(os.path.abspath(path)).parents:
        if same(up, root):
            return link
        if link is None and up.is_symlink():
            link = up
    return None


def check_model(model, root, name="model", flat=False, budget=None):
    """Every citation of one model checked against root: a list of findings (dicts). flat: root is the home folder or
    above it, and no file in it is looked at (locate). budget: what is left of the lines a run may hash to
    find moved text (moved_to); a new one when none is given."""
    base = model.get("sourcesBase") if isinstance(model.get("sourcesBase"), str) else ""
    base = base.strip("/")
    budget = [SEARCH] if budget is None else budget
    out = []
    for where, owner, item in items_of(model):
        c = parse(item)
        if c is None:
            out.append({"model": name, "where": where, "of": owner, "source": item if isinstance(item, (str, int, float)) else None,
                        "status": "invalid", "message": "not a path or a citation object"})
            continue
        status, message, suggest = check_one(root, base, c, flat, budget)
        f = {"model": name, "where": where, "of": owner, "source": c["text"], "status": status, "message": message}
        if suggest:
            f["suggest"] = {"lines": suggest}
        out.append(f)
    return out


def one_line(s):
    """Text of a model or a file name said on one line: a control character (a line end too) is a space, so nothing a model
    holds starts a line of its own in a job's log, where a line that starts with :: is a workflow command."""
    return CONTROL.sub(" ", str(s))


def annotate(f, strict):
    """A GitHub Actions annotation for a finding, so a pull request shows it."""
    msg = f"{f['where']} ({f['of']}): {f['source']} - {f['status']}: {f['message']}".replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
    model = str(f["model"]).replace("%", "%25").replace(",", "%2C").replace(":", "%3A").replace("\n", "%0A")
    return f"::{'error' if strict else 'warning'} file={model},title=umlimator evidence::{msg}"


def tracked(specs):
    """The tracked files git matches to the pathspecs, from the working folder (as the diff Action's --models)."""
    try:
        # a bare repository is taken only where one is named: a folder a repository ships cannot pass for one (umlimator.py's GIT)
        r = subprocess.run(["git", "-c", "safe.bareRepository=explicit", "ls-files", "-z", "--", *specs], capture_output=True, timeout=120)
    except (OSError, subprocess.SubprocessError) as e:
        sys.exit(f"evidence: --models needs git: {e}")
    if r.returncode:
        sys.exit(f"evidence: git ls-files failed: {os.fsdecode(r.stderr).strip()}")
    return [os.fsdecode(x) for x in r.stdout.split(b"\0") if x]


def read_model(path, name):
    """A model file as every command of umlimator.py reads one: (the map model, None), or (None, why it is none, in
    words that follow the file's name). UTF-8 with or without a BOM, UTF-16 and UTF-32 are read, a nest too deep for the
    parser is said and not a traceback, and a map model is what `diff --base` takes for one: an object with a nodes list
    and a views list (umlimator.py's model_of)."""
    import umlimator as cli  # umlimator.py, beside this file: it loads this module, and the MCP server loads both
    try:
        data = Path(path).read_bytes()
    except OSError as e:
        return None, f"cannot be read ({e.strerror or e})"
    m, err = cli.model_of(data, "evidence: " + one_line(name))
    if err is not None:
        return None, "nests too deep to read" if isinstance(err, RecursionError) else f"is not a JSON model: {one_line(err)}"
    if m is None:
        return None, "is not a map model (an object with a nodes list and a views list)"
    return m, None


MD_SECTION = 4000  # characters of the comment's section: a comment holds 65536, and the map diff's summary up to 60000


def md_code(s, most=0, tail=False):
    """Text of a model as a code span of a pull request comment, where Markdown reads nothing: no link, no picture, no
    @mention, no HTML. A backquote would end the span and a line end the list item, so neither is kept. most: the
    characters kept, with ... where the rest was (tail: the end is kept, as a path is known by its end)."""
    text = one_line(s).replace("`", "'").strip() or "-"
    if most and len(text) > most:
        text = "..." + text[-(most - 3):].lstrip() if tail else text[:most - 3].rstrip() + "..."
    return "`" + text + "`"


def markdown(results, failed, limit=30):
    """The pull request comment's section: each citation that no longer holds, the first `limit` of them, and fewer when
    they would not fit. A model is untrusted and its text is long when it likes: each item is cut to about 300 characters
    and the section to MD_SECTION, or the comment would pass what GitHub takes and the last push's would stay."""
    out = ["", "### Code evidence", "",
           f"{len(failed)} of {len(results)} citation{'s' if len(results) != 1 else ''} no longer hold{'s' if len(failed) == 1 else ''} against this commit:", ""]
    more = "- and {} more: the job's log lists every one"
    used, shown = sum(len(x) + 1 for x in out), 0
    for f in failed[:limit]:
        hint = f" (cite lines {f['suggest']['lines']})" if f.get("suggest") else ""
        item = (f"- {md_code(f['model'], 50, True)} {md_code(f['where'] + ' (' + str(f['of']) + ')', 60)}: {md_code(f['source'], 60, True)} - {f['status']}: "
                + md_code(md_code(f['message'], 120 - len(hint))[1:-1] + hint))
        if used + len(item) + 1 + len(more) + 8 > MD_SECTION:
            break
        out.append(item)
        used, shown = used + len(item) + 1, shown + 1
    if shown < len(failed):
        out.append(more.format(len(failed) - shown))
    return "\n".join(out) + "\n"


def write_out(flag, path, text):
    try:
        Path(path).write_text(text, encoding="utf-8")
    except OSError as e:
        sys.exit(f"evidence: cannot write {flag} {one_line(path)} ({e.strerror or e})")


def run_evidence(a):
    results, budget, unread = [], [SEARCH], []
    names = list(a.models or [])
    picked = tracked(a.git) if a.git is not None else []
    if not names and a.git is None:
        sys.exit("evidence: name the model files, or --models PATHSPEC to check every tracked map model git matches")
    root = None
    if a.root:
        if not Path(a.root).is_dir():
            sys.exit(f"evidence: --root {a.root} is not a folder")
        root = Path(a.root).resolve()
    # a file named on the command line is a model, or the run ends saying why not; a file --models matched is one of many
    # tracked files and is passed over when it is no model, when it is no file here (a sparse checkout, a deleted file, a
    # link to nothing), and, said on stderr, when it is a symbolic link
    same_file = {os.path.normpath(n) for n in names}  # ./docs/map.json named and docs/map.json matched are one file, checked once
    for name, named in [(n, True) for n in names] + [(n, False) for n in picked if os.path.normpath(n) not in same_file]:
        p = Path(name)
        if p.is_symlink():
            if named:
                sys.exit(f"evidence: {one_line(name)} is a symbolic link: name the file it points at")
            print(f"evidence: {one_line(name)} is a symbolic link: not read (a link is never followed to a model)", file=sys.stderr)
            unread.append((name, "a symbolic link: not read, so no citation of it is checked (a link is never followed to a model)"))
            continue
        if not p.is_file():
            if named:
                sys.exit(f"evidence: no model at {name}")
            continue
        at, flat, why = (root, False, None) if root else root_of(p)
        if root and (link := linked_below(p, root)):
            why = f"lies under a symbolic link ({link}): name it by its real path"
        if why:
            if named:
                sys.exit(f"evidence: {one_line(name)} {why}")
            print(f"evidence: {one_line(name)} {why}: not read", file=sys.stderr)
            unread.append((name, f"{why}: not read, so no citation of it is checked"))
            continue
        model, why = read_model(p, name)
        if model is None:
            if named:
                sys.exit(f"evidence: {one_line(name)} {why}")
            continue  # a JSON file the pathspec matched that is no model
        if flat:
            print(f"evidence: {one_line(name)} is kept in the home folder or above it, which is never read as a repository: its citations are not checked (give --root)", file=sys.stderr)
        results += check_model(model, at, name, flat, budget)
    failed = [f for f in results if f["status"] in FAILED]
    count = {s: sum(1 for f in results if f["status"] == s) for s in ("ok", *FAILED, "skipped")}
    report = {"checked": len(results), "ok": count["ok"], "failed": len(failed), "skipped": count["skipped"],
              "counts": {k: v for k, v in count.items() if v}, "citations": results}
    if a.out:
        write_out("--out", a.out, json.dumps(report, indent=1) + "\n")
    else:
        print(json.dumps(report, indent=1))
    # on GitHub Actions each failure is an annotation on the pull request: on stdout when the report went to --out, so the
    # report on stdout stays JSON; else on stderr with the rest of what is said
    gh = os.environ.get("GITHUB_ACTIONS") == "true"
    for f in results:
        if f["status"] in FAILED:
            hint = f" (cite lines {f['suggest']['lines']} instead)" if f.get("suggest") else ""
            print("evidence: " + one_line(f"{f['model']}: {f['where']} ({f['of']}): {f['source']} - {f['status']}: {f['message']}{hint}"), file=sys.stderr)
            if gh:
                print(annotate(f, a.strict), file=sys.stdout if a.out else sys.stderr)
    # a file --models matched and a link kept from being read is said on the pull request too: a change that turns a model
    # into a link takes its citations out of the check, and the job's log alone would say so. A warning, under --strict as
    # well: the file cannot be read to tell whether it is a model at all
    for name, why in unread if gh else []:
        print(annotate({"model": name, "where": "model", "of": "file", "source": name, "status": "skipped", "message": why}, False),
              file=sys.stdout if a.out else sys.stderr)
    if not results:
        print("evidence: no card or line cites a source", file=sys.stderr)
    else:
        print(f"evidence: {len(results)} citation{'s' if len(results) != 1 else ''}, {count['ok']} hold, {len(failed)} failed, {count['skipped']} not checked", file=sys.stderr)
    if a.markdown:
        write_out("--markdown", a.markdown, markdown(results, failed) if failed else "")
    if failed and a.strict:
        sys.exit(1)


def run_cite(a):
    root = Path(a.root).resolve() if a.root else (root_of(Path.cwd() / "-")[0] or Path.cwd().resolve())
    out = []
    for spec in a.specs:
        m = SUFFIX.match(spec)
        path, s, e = m[1] or spec, m[2], m[3]
        f, why = locate(root, "", path)
        if why:
            sys.exit(f"cite: {why[1]}")
        if not f.is_file():
            sys.exit(f"cite: no file {path} under {root}")
        lines = lines_of(f.read_bytes())
        a1 = int(s) if s else None
        b1 = int(e) if e else a1
        if a1 and (b1 < a1 or b1 > len(lines)):
            sys.exit(f"cite: {spec} is not inside {path}, which has {len(lines)} lines")
        cited = lines[a1 - 1:b1] if a1 else lines
        c = {"path": path.rstrip("/")}
        if a1:
            c["lines"] = f"{a1}-{b1}" if b1 > a1 else a1
        if a.anchor:
            if squash(a.anchor) not in squash("\n".join(cited)):
                sys.exit(f"cite: the anchor {a.anchor!r} is not in {spec}")
            c["anchor"] = a.anchor
        c["hash"] = digest(cited)[:7 + a.digits]
        out.append(c)
    print(json.dumps(out[0] if len(out) == 1 else out, indent=1))


def add_parsers(sub):
    ev = sub.add_parser("evidence", help="check each card's and line's source citations against the working tree: the file, the lines, the anchor, the hash")
    ev.add_argument("models", nargs="*", metavar="MODEL.json")
    ev.add_argument("--models", dest="git", nargs="*", metavar="PATHSPEC", help="every tracked map model git matches to these pathspecs (as the diff Action's models input); a file that is no map model, or is not in the working tree, is passed over")
    ev.add_argument("--root", help="the repository root the paths start from (default: the nearest folder at or above each model that holds .git, else the model's folder)")
    ev.add_argument("--strict", action="store_true", help="exit 1 when a citation is missing, stale, out of range or refused")
    ev.add_argument("--out", metavar="FILE", help="write the JSON report to FILE instead of stdout")
    ev.add_argument("--markdown", metavar="FILE", help="write a Markdown section naming each failed citation (empty when all hold), for a pull request comment")
    ci = sub.add_parser("cite", help="print the citation object for a file's lines (path, lines, anchor, hash), to paste into a card's or a line's source")
    ci.add_argument("specs", nargs="+", metavar="PATH[:A[-B]]", help="a path from the repository root, with the line or lines to cite")
    ci.add_argument("--root", help="the repository root (default: the nearest folder at or above the working folder that holds .git, else that folder)")
    ci.add_argument("--anchor", help="text the lines hold (a function's name): checked now, and by evidence later")
    ci.add_argument("--digits", type=int, choices=range(8, 65), default=16, metavar="8..64", help="hex digits of the hash to keep (default 16)")
    return ev, ci
