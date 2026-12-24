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
import stat
import subprocess
import sys
import unicodedata
from array import array
from itertools import accumulate
from pathlib import Path

LINES = re.compile(r"^([1-9]\d{0,8})(?:-([1-9]\d{0,8}))?\Z")  # \Z: the end, as JavaScript's $ is (Python's $ is also before a last line end)
SUFFIX = re.compile(r"^(.*?)(?::([1-9]\d{0,8})(?:-([1-9]\d{0,8}))?)?\Z", re.S)
HASH = re.compile(r"^sha256:[0-9a-f]{8,64}\Z")
CONTROL = re.compile(r"[\x00-\x1f\x7f]")
NEWLINE = re.compile(r"\r\n|\n|\r")
MAX_BYTES = 8 * 1024 * 1024  # a larger file is not read: its citation is said to be unchecked
MAX_PATH, MAX_DEPTH = 4096, 256  # the characters and the parts (folders and the file) of a cited path, and of a model's sourcesBase: past either it is refused unread
MAX_LINKS = 40  # the symbolic links inside one another that a cited path is followed through
LINK_STEPS = 10_000  # the parts of the targets of symbolic links one run walks: past it a citation through a new link fails unchecked
EACH_LINE, EACH_NOTE = 1000, 10  # the failures one run says a line each for, and the annotations it writes for them (GitHub shows ten of a kind for one step): the rest are counted
MAX_ANCHOR = 1000  # an anchor's most characters, runs of white space counted as one: a longer one is not looked for (validate() says so)
SAID = 400  # what a finding keeps of a text the model chose (an id, a path, a message): a report is no place for megabytes of one id
FAILED = ("missing", "outside", "invalid", "out-of-range", "stale", "unreadable")


def parse(item):
    """One source item as a citation {path, start, end, anchor, hash, text, structured}, or None when it names nothing."""
    if isinstance(item, str):
        if not item:
            return None
        m = SUFFIX.match(item)
        a = int(m[2]) if m[2] else None
        back = bool(m[3] and a and int(m[3]) < a)  # src/a.js:20-12: no range, and never checked as its first line alone
        b = int(m[3]) if m[3] and a and not back else a
        return {"path": m[1] or item, "start": a, "end": b, "anchor": None, "hash": None, "text": item, "structured": False,
                "bad": ["lines"] if back else []}
    if not isinstance(item, dict) or not isinstance(item.get("path"), str) or not item["path"]:
        return None
    raw = item.get("lines")
    if isinstance(raw, float) and raw.is_integer():
        raw = int(raw)  # 12.0, as a serializer of floats writes 12: the number validate() reads
    m = LINES.match(str(raw)) if isinstance(raw, (int, str)) and not isinstance(raw, bool) else None
    a = int(m[1]) if m else None
    b = int(m[2]) if m and m[2] and int(m[2]) >= a else a
    c = {"path": item["path"], "start": a, "end": b, "structured": True,
         "anchor": item["anchor"] if isinstance(item.get("anchor"), str) and item["anchor"] and len(squash(item["anchor"])) <= MAX_ANCHOR else None,
         "hash": item["hash"] if isinstance(item.get("hash"), str) and HASH.match(item["hash"]) else None}
    c["text"] = text_of(c)
    c["bad"] = [k for k in ("lines", "anchor", "hash") if item.get(k) is not None and (
        (k == "lines" and (not m or bool(m[2] and int(m[2]) < a))) or (k == "anchor" and not c["anchor"]) or (k == "hash" and not c["hash"]))]
    return c


def brief(path, quoted=False):
    """A path as a message says it: whole up to 60 characters, else its first 57 and "...". A finding keeps 400
    characters (said) and a message's reason stands after the path, so a long path said whole left no reason: `invalid`
    alone is five different things. quoted: the path as repr writes it, between its quotes, and the 60 and the 57 are
    counted in what is written (a character repr writes as an escape is up to ten there, so 57 of them cut before they
    were written left no reason either). repr is given the first 61 characters and no more: each is written as one
    character at least, so they settle the cut, and a sourcesBase of a million characters is not written whole for each
    citation under it."""
    text = repr(path[:61]) if quoted else path
    return text if len(text) <= 60 + 2 * quoted else text[:57 + quoted] + "..." + (text[0] if quoted else "")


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
    control character, an empty, . or .. segment, under a .git folder, or longer or deeper than a path is (resolving one
    takes time that grows with the square of its folders, and a model may hold many)."""
    if len(path) > MAX_PATH:
        return f"it is over {MAX_PATH} characters"
    if path.rstrip("/").count("/") >= MAX_DEPTH:
        return f"it has over {MAX_DEPTH} parts"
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


class Lost(Exception):
    """A cited path that cannot be placed: a status, and why, with {} where the path is said."""


def follow(here, parts, seen, depth=0):
    """(here / parts with every symbolic link on the way followed: a path with no link in it; how deep the links met
    lie inside one another). here has no link.

    A checkout is untrusted and chooses where its links point. A link's target may name more links, each as long as a
    path is, and resolving a path walks every part of every one: one short citation through such a nest took a second, and
    each citation paid again. So each link is followed once in a run (seen["links"]: where the link at a path leads, and how deep), the
    parts of the targets walked are counted for the run (LINK_STEPS), and links inside one another are followed MAX_LINKS
    deep. Below a part that is not there nothing is a link, and the parts are joined as written; gone counts how far
    below it the walk is, so that a target which climbs back out of it (none/../more) is looked at again from there, link
    by link, and no link is left in the place returned for another to follow uncounted."""
    links, gone, high = seen.setdefault("links", {}), 0, 0
    deep = Lost("invalid", f"{{}} cannot be resolved: it runs through more than {MAX_LINKS} symbolic links inside one another")
    for part in parts:
        if part in ("", "."):
            continue
        if part == "..":  # (in a link's target only: a cited path holds none. here has no link, so its parent is its parent)
            here, gone = here.parent, max(gone - 1, 0)
            continue
        nxt = here / part
        if gone:
            here, gone = nxt, gone + 1
            continue
        key = str(nxt)
        if key in links:
            if links[key] is None:  # the link being followed leads back to itself
                raise Lost("invalid", "{} cannot be resolved: it runs through a loop of symbolic links")
            here, height = links[key]
            if depth + height > MAX_LINKS:  # (the same answer whichever citation met the link first)
                raise deep
            high = max(high, height)
            continue
        try:
            target = os.readlink(nxt)
        except (FileNotFoundError, NotADirectoryError):
            gone, here = 1, nxt
            continue
        except (OSError, ValueError):  # no link: a file or a folder, or a name the system cannot look at (no file, later)
            here = nxt
            continue
        if depth >= MAX_LINKS:
            raise deep
        if target.startswith("\\\\?\\") and not target.startswith("\\\\?\\UNC\\"):  # (Windows writes a whole target so)
            target = target[4:]
        to = Path(target)
        seen["link steps"] = seen.get("link steps", 0) + len(to.parts) + 1
        if seen["link steps"] > LINK_STEPS:
            raise Lost("unreadable", f"not checked: {{}} runs through a symbolic link, and this run has followed as much of the targets of links as one run follows ({LINK_STEPS} parts)")
        if to.anchor and not to.is_absolute():  # a target with a drive or a root and not both: not followed
            raise Lost("outside", "{} leads out of the repository (through a symbolic link)")
        links[key] = None
        try:
            here, below = follow(Path(to.anchor) if to.anchor else here, to.parts[1:] if to.anchor else to.parts, seen, depth + 1)
        except Lost:
            del links[key]
            raise
        links[key] = here, below + 1
        high = max(high, below + 1)
    return here, high


def locate(root, base, path, flat=False, seen=None):
    """(the file inside root, None) or (None, (status, why)). root is resolved; base is the model's sourcesBase. flat: root
    is the home folder or above it, and nothing in it is looked at: every path that is not refused is skipped. seen: what
    a run keeps between citations (check_one): where each path and each link was found to lead."""
    for part, what in ((base, "sourcesBase"), (path, "the path")):
        if part and (why := unsafe(part)):
            return None, ("outside" if "absolute" in why or ".." in why else "invalid", f"{what} {brief(part, True)} is refused: {why}")
    if flat:
        return None, ("skipped", FLAT)
    seen = {} if seen is None else seen
    # where the base leads, where each path under it leads, and what this said of each: a model may cite one path often
    led, said = seen.setdefault("led", {}), seen.setdefault("placed", {})

    def lead(start, text, key):
        if key not in led:
            try:
                led[key] = follow(start, text.rstrip("/").split("/"), seen)[0], None
            except Lost as e:
                led[key] = None, e.args
        return led[key]

    at = str(root)  # (one run checks models of several repositories)
    key = at, base or "", path
    if key not in said:
        here, lost = lead(root, base, (at, "", base)) if base else (root, None)
        if not lost:
            here, lost = lead(here, path, key)
        said[key] = (None, (lost[0], lost[1].format(brief(path, True)))) if lost else inside_root(root, here, path)
    return said[key]


def inside_root(root, here, path):
    """locate's answer for the place a cited path leads to, every link followed (follow): the place itself when it is
    inside root and not under .git. The place holds no link, so resolving it follows none: it is resolved for the names
    one folder goes by where a file system folds case or keeps short names, which must not hide a .git. Resolving looks
    at each part of the place by its whole path, so a place is bounded as a cited path is: a link may lead to a folder as
    deep as the file system goes, and each short citation through it would pay for that depth, squared."""
    if len(here.parts) > len(root.parts) + MAX_DEPTH or len(str(here)) > len(str(root)) + 1 + MAX_PATH:
        return None, ("invalid", f"{brief(path, True)} leads to a place over {MAX_PATH} characters or {MAX_DEPTH} parts deeper than the repository's top folder")
    try:
        real = here.resolve(strict=False)
    except (OSError, RuntimeError) as e:
        return None, ("invalid", f"{brief(path, True)} cannot be resolved: {e}")
    try:
        inside = real.relative_to(root).parts
    except ValueError:
        return None, ("outside", f"{brief(path, True)} leads out of the repository (through a symbolic link)")
    if any(s.lower() == ".git" for s in inside):
        return None, ("invalid", f"{brief(path, True)} leads into .git (through a symbolic link)")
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
    """The lines (1-based) the anchor's first place in the file starts and ends on, spaces and line ends aside, or None.
    The whole text is searched, as the check of the cited lines reads them joined: an anchor may run over a line end, and
    then it ends on a later line than it starts on."""
    a = squash(anchor)
    if not a:
        return None
    words = [squash(s) for s in lines]
    at = " ".join(w for w in words if w).find(a)
    if at < 0:
        return None
    first, last = None, at + len(a) - 1
    for i, w in enumerate(words):  # the lines that hold the characters the anchor starts and ends at
        if w and first is None and at < len(w):
            first = i + 1
        if w and last < len(w):
            return first, i + 1
        at -= len(w) + 1 if w else 0
        last -= len(w) + 1 if w else 0
    return None


SEARCH = 50_000_000  # the lines one run may hash while looking for moved text; after it no citation is searched for
SEARCH_CHARS = 32 * 1024 * 1024  # the characters one search for moved text may hash: every window of a file of few, long lines is long
WORK = 1 << 30  # the bytes one run reads from cited files plus the characters and the lines of cited text it checks; after it a citation fails unchecked
KEEP = 64 * 1024 * 1024  # what a run keeps of the files it read, so a file cited many times is read and split once: each line as it lies in memory (one character over U+FFFF makes a line four bytes a character) and its place in the list


def sums_of(lines):
    """What window_chars reads, made once for a file: q[k] is the sum of the first k of the running totals of the lines'
    costs (a line costs one more than its characters, as an empty line is hashed too). At most 20002 numbers."""
    return array("q", accumulate(accumulate((len(s) + 1 for s in lines), initial=0), initial=0))


def window_chars(n, size, q):
    """The characters of every run of `size` lines among n, added up: what a search of them all hashes. From sums_of, in
    no time that grows with the file: a search that is refused must cost nothing a model can multiply."""
    return (q[n + 1] - q[size]) - q[n - size + 1]


def moved_to(lines, want, size, budget, seen=None, sums=None):
    """Where a run of `size` lines hashing to `want` (a prefix) is now: (start, end), or None. Bounded, as a model is
    untrusted and may hold many citations: a file over 20000 lines or a run over 2000 is not searched, nor one that would
    hash over 2 million lines or over 32 MiB of characters (a file of a few very long lines: each window holds megabytes),
    and a run of the check stops searching after 50 million lines in all (budget: what is left of them, a list of one
    number, which the caller owns: one for a run of the command over every model it names, a new one for each call of the
    MCP tool, whose process outlives any number of calls). The characters a search hashes are work of the run as any other
    (seen: check_one's; spent). sums: a list of one, the file's sums_of once they are made, kept by the caller with the
    file's lines, so a search that is refused reads two numbers and no line. Only the hint of where the lines went is lost
    then: the citation is stale either way."""
    windows = len(lines) - size + 1
    cost = windows * size
    if size < 1 or size > 2000 or len(lines) > 20000 or cost > 2_000_000 or cost > budget[0]:
        return None
    sums = [None] if sums is None else sums
    if sums[0] is None:
        sums[0] = sums_of(lines)
    chars = window_chars(len(lines), size, sums[0])
    if chars > SEARCH_CHARS or spent({} if seen is None else seen, chars):
        return None
    budget[0] -= max(cost, 0)
    for i in range(0, len(lines) - size + 1):
        if digest(lines[i:i + size]).startswith(want):
            return i + 1, i + size
    return None


def spent(seen, cost):
    """Whether a run has no work left for `cost` more (WORK); else the cost is taken from what is left."""
    left = seen.setdefault("work", WORK)
    if cost > left:
        return True
    seen["work"] = left - cost
    return False


def check_one(root, base, c, flat=False, budget=None, seen=None):
    """A citation checked: (status, message, suggest). suggest: the lines to cite now, when the cited text was found
    elsewhere in the file. flat: as locate reads it. budget: as moved_to spends it (a new one when none is given).
    seen: what one run keeps between citations, as a model is untrusted and may hold many: the lines of the files read
    (up to KEEP bytes of them) and the work left (WORK); a new one when none is given."""
    budget = [SEARCH] if budget is None else budget
    seen = {} if seen is None else seen
    # said as a failure, never passed over: text piled into a model must not take the citations after it out of --strict
    over = "unreadable", f"not checked: this run has read as much cited text as one run reads ({WORK >> 20} MiB); check fewer models in one run", None
    p = c["path"]
    if re.match(r"(?i)https?:", p):
        return "skipped", "a web address: not checked against the working tree", None
    if p.startswith("~"):
        return "skipped", "a path outside the repository (~): not checked", None
    if not c["structured"] and (p.startswith("/") or re.match(r"[A-Za-z]:[\\/]", p)):
        return "skipped", "an absolute path: not checked (write it from the repository root to have it checked)", None
    if c.get("bad"):
        return "invalid", "the citation's " + " and ".join(c["bad"]) + " cannot be read (validate() says why)", None
    f, why = locate(root, base, p, flat, seen)
    if why:
        return why[0], why[1], None
    try:  # a name the file system cannot hold (a part over 255 bytes) raises before Python 3.14: it is no file
        there, folder, regular = f.exists(), f.is_dir(), f.is_file()
    except (OSError, ValueError):
        there = folder = regular = False
    if not there:
        return "missing", f"no file {brief(p)} in the repository", None
    wants_text = c["start"] or c["anchor"] or c["hash"]
    if folder:
        return ("invalid", f"{brief(p)} is a folder: lines, an anchor or a hash need a file", None) if wants_text else ("ok", "the folder is there", None)
    if not regular:
        return "invalid", f"{brief(p)} is not a regular file", None
    if not wants_text:
        return "ok", "the file is there", None
    files = seen.setdefault("files", {})
    try:
        size = f.stat().st_size
        if size > MAX_BYTES:
            return "skipped", f"{brief(p)} is over {MAX_BYTES // (1024 * 1024)} MiB: its lines are not checked", None
        sums = [None]  # moved_to's, made when a search first asks and kept with the lines
        if str(f) in files:
            lines, chars, sums = files[str(f)]
        else:
            if spent(seen, size):
                return over
            lines = lines_of(f.read_bytes())
            chars = sum(map(len, lines)) + len(lines)  # a line costs one more than its characters: an empty line is work too
            weight = sum(map(sys.getsizeof, lines)) + 8 * len(lines)
            if seen.get("kept", 0) + weight <= KEEP:
                files[str(f)], seen["kept"] = (lines, chars, sums), seen.get("kept", 0) + weight
    except OSError as e:
        return "unreadable", f"{brief(p)} cannot be read: {e.strerror or e}", None
    a, b = c["start"], c["end"]
    if a and b > len(lines):
        return "out-of-range", f"{brief(p)}{text_of(c)[len(p):]} cites past the end: {brief(p)} has {len(lines)} line{'s' if len(lines) != 1 else ''}", None
    if not (c["anchor"] or c["hash"]):
        return "ok", "the cited lines hold", None  # the lines are there, and nothing of their text was asked
    if a and spent(seen, b - a + 1):  # a line each, before the slice is made: a model may cite a long file's every line many times
        return over
    cited = lines[a - 1:b] if a else lines
    if spent(seen, chars if not a else sum(map(len, cited))):
        return over
    problems, suggest = [], None
    if c["anchor"] and squash(c["anchor"]) not in squash("\n".join(cited)):
        looked = not spent(seen, chars)  # with no work left the file is not searched, and nothing is said of where the anchor is
        at = anchor_line(lines, c["anchor"]) if looked else None
        span = "the file" if not a else f"line {a}" if a == b else f"lines {a}-{b}"
        shown = brief(c["anchor"], True)  # where it is now is said after it, and is not to be cut off
        at, end = at or (None, None)
        problems.append(f"the anchor {shown} is not in {span}"
                        + (f"; it is at line {at}" if at and end == at else f"; it is at lines {at}-{end}" if at else "; it is nowhere in the file" if looked else ""))
        if at and a:  # as many lines as were cited, from the anchor's first line, and as many more as the anchor runs over: the lines suggested hold it
            to = min(max(at + b - a, end), len(lines))
            suggest = f"{at}" if to == at else f"{at}-{to}"
    if c["hash"] and not digest(cited).startswith(c["hash"]):
        now = moved_to(lines, c["hash"], b - a + 1, budget, seen, sums) if a else None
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


def looked(p):
    """Whether the folder at p is a symbolic link, or None when the system cannot look at it (its path is longer than a
    path is here: the model below it was opened by a shorter one, from the working folder). pathlib's own test raises for
    such a path before Python 3.14 and says "no link" after it."""
    try:
        return stat.S_ISLNK(os.lstat(p).st_mode)
    except (FileNotFoundError, NotADirectoryError):
        return False
    except (OSError, ValueError):
        return None


UNSEEN = "lies under a folder the system cannot look at (its whole path is longer than a path is here)"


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
        if link is None and (is_link := looked(up)) is not False:
            if is_link is None:
                return None, False, UNSEEN
            link = up
        if holds((up / ".git").exists):
            if link is not None:
                return None, False, f"lies under a symbolic link ({link}): name it by its real path, or give --root"
            return up.resolve(), False, None
    return real, False, None


def linked_below(path, root):
    """Why the file at `path` is not read for the folders it is reached through below root (the first of them that is a
    symbolic link, or that cannot be looked at), or None: there is none, or the path does not pass through root at all (a
    model kept apart from the --root it is checked against)."""
    why = None
    for up in Path(os.path.abspath(path)).parents:
        if same(up, root):
            return why
        if why is None and (is_link := looked(up)) is not False:
            why = UNSEEN if is_link is None else f"lies under a symbolic link ({up}): name it by its real path"
    return None


def said(x):
    """A text the model chose, as a finding keeps it: whole up to SAID characters, else its start and how much more there was."""
    return x if not isinstance(x, str) or len(x) <= SAID else f"{x[:SAID]}... ({len(x) - SAID} more characters)"


def check_model(model, root, name="model", flat=False, budget=None, seen=None):
    """Every citation of one model checked against root: a list of findings (dicts). flat: root is the home folder or
    above it, and no file in it is looked at (locate). budget: what is left of the lines a run may hash to
    find moved text (moved_to); seen: the files a run has read and the work it has left (check_one). A new one of each
    when none is given."""
    base = model.get("sourcesBase") if isinstance(model.get("sourcesBase"), str) else ""
    base = base.strip("/")
    budget = [SEARCH] if budget is None else budget
    seen = {} if seen is None else seen
    out = []
    for where, owner, item in items_of(model):
        c = parse(item)
        if c is None:
            out.append({"model": name, "where": said(where), "of": said(owner), "source": said(item) if isinstance(item, (str, int, float)) else None,
                        "status": "invalid", "message": "a citation object needs a path" if isinstance(item, dict) else "not a path or a citation object"})
            continue
        status, message, suggest = check_one(root, base, c, flat, budget, seen)
        f = {"model": name, "where": said(where), "of": said(owner), "source": said(c["text"]), "status": status, "message": said(message)}
        if suggest:
            f["suggest"] = {"lines": suggest}
        out.append(f)
    return out


def one_line(s):
    """Text of a model or a file name said on one line: a control character (a line end too) is a space, so nothing a model
    holds starts a line of its own in a job's log, where a line that starts with :: is a workflow command. The runner's
    older form, ##[command]text, is read wherever it stands in a line: its opening is written apart (# #[)."""
    return CONTROL.sub(" ", str(s)).replace("##[", "# #[")


def said_source(f):
    """A finding's source as it is said: the text as written, and what is no text as JSON writes it (null, 3)."""
    return f["source"] if isinstance(f["source"], str) else json.dumps(f["source"])


def annotate(f, strict):
    """A GitHub Actions annotation for a finding, so a pull request shows it."""
    msg = f"{f['where']} ({f['of']}): {said_source(f)} - {f['status']}: {f['message']}".replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A").replace("##[", "# #[")
    # a property's value ends at a comma or a colon, and the line at either line end (the runner splits on \r too)
    # (the runner's older ##[ has no escape in a property: a file named with one is written apart, and its annotation names no file)
    model = str(f["model"]).replace("%", "%25").replace(",", "%2C").replace(":", "%3A").replace("\r", "%0D").replace("\n", "%0A").replace("##[", "# #[")
    return f"::{'error' if strict else 'warning'} file={model},title=umlimator evidence::{msg}"


def program(name):
    """A program's whole path, looked for in the absolute entries of PATH only, or None: a relative entry is read against
    the working folder, which is the repository being checked (umlimator.py's program, which says more)."""
    names = [name + e for e in os.environ.get("PATHEXT", ".COM;.EXE;.BAT;.CMD").split(os.pathsep) if e] if sys.platform == "win32" else [name]
    for entry in os.environ.get("PATH", os.defpath).split(os.pathsep):
        for n in names if os.path.isabs(entry) else ():
            found = os.path.join(entry, n)
            if os.path.isfile(found) and os.access(found, os.X_OK):
                return found
    return None


def tracked(specs):
    """The tracked files git matches to the pathspecs, from the working folder (as the diff Action's --models)."""
    git = program("git") or sys.exit("evidence: --models needs git, and none is installed")
    try:
        # a bare repository is taken only where one is named: a folder a repository ships cannot pass for one (umlimator.py's
        # git_cmd), and git's own PATH is the absolute entries too (its child_env): what git starts by name is no file here
        path = os.pathsep.join(e for e in os.environ.get("PATH", os.defpath).split(os.pathsep) if os.path.isabs(e)) or os.defpath
        r = subprocess.run([git, "-c", "safe.bareRepository=explicit", "ls-files", "-z", "--", *specs], capture_output=True, timeout=120, env={**os.environ, "PATH": path})
    except (OSError, subprocess.SubprocessError) as e:
        sys.exit(f"evidence: --models needs git: {e}")
    if r.returncode:
        sys.exit(f"evidence: git ls-files failed: {os.fsdecode(r.stderr).strip()}")
    return [os.fsdecode(x) for x in r.stdout.split(b"\0") if x]


NO_MAP = "is not a map model (an object with a nodes list and a views list)"


def broken_map(path, name, why):
    """Whether a file --models matched, and read_model took for no model, is likely a map that broke (a merge's marks, a
    brace gone): a .json that cannot be read, or that is no JSON and holds the word "nodes" in quotes, as a map does. A
    settings file with comments in it is no JSON either, and is passed over unsaid."""
    if why == NO_MAP or not name.casefold().endswith(".json"):
        return False
    return why.startswith("cannot be read") or holds(lambda: b'"nodes"' in Path(path).read_bytes().replace(b"\0", b""))  # (UTF-16 and UTF-32 write a letter with zeros beside it)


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
        return None, NO_MAP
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


def in_log(failed):
    """What a run's lines on stderr hold of its failures, for a message that sends its reader to them."""
    return "every one" if failed <= EACH_LINE else f"the first {EACH_LINE}"


def markdown(results, failed, limit=30):
    """The pull request comment's section: each citation that no longer holds, the first `limit` of them, and fewer when
    they would not fit. A model is untrusted and its text is long when it likes: each item is cut to about 300 characters
    and the section to MD_SECTION, or the comment would pass what GitHub takes and the last push's would stay."""
    out = ["", "### Code evidence", "",
           f"{len(failed)} of {len(results)} citation{'s' if len(results) != 1 else ''} no longer hold{'s' if len(failed) == 1 else ''} against this commit:", ""]
    more = "- and {} more: the job's log lists " + in_log(len(failed))
    used, shown = sum(len(x) + 1 for x in out), 0
    for f in failed[:limit]:
        hint = f" (cite lines {f['suggest']['lines']})" if f.get("suggest") else ""
        item = (f"- {md_code(f['model'], 50, True)} {md_code(f['where'] + ' (' + str(f['of']) + ')', 60)}: {md_code(said_source(f), 60, True)} - {f['status']}: "
                + md_code(md_code(f['message'], 120 - len(hint))[1:-1] + hint))
        if used + len(item) + 1 + len(more) + 8 > MD_SECTION:
            break
        out.append(item)
        used, shown = used + len(item) + 1, shown + 1
    if shown < len(failed):
        out.append(more.format(len(failed) - shown))
    return "\n".join(out) + "\n"


def command(line, stream):
    """A workflow command on a stream, as UTF-8 whatever the locale's encoding is (the runner reads UTF-8), and with what
    UTF-8 cannot hold (half of a pair, from a file name that is no text) escaped: a card's id never ends the run."""
    raw = getattr(stream, "buffer", None)
    if raw is None:
        print(line.encode("utf-8", "backslashreplace").decode("utf-8"), file=stream)
        return
    stream.flush()
    raw.write(line.encode("utf-8", "backslashreplace") + b"\n")
    raw.flush()


def write_out(flag, path, text):
    try:
        Path(path).write_bytes(text.encode("utf-8", "backslashreplace"))
    except OSError as e:
        sys.exit(f"evidence: cannot write {flag} {one_line(path)} ({e.strerror or e})")


def holds(test):
    """is_file, is_dir or is_symlink asked of a name the file system cannot hold (a part over 255 bytes), which raises
    before Python 3.14: such a name is no file, folder or link. So is a name that cannot be resolved (a loop of links)."""
    try:
        return test()
    except (OSError, ValueError, RuntimeError):  # (a loop of links, resolved, is a RuntimeError before Python 3.13)
        return False


def run_evidence(a):
    results, budget, unread, seen = [], [SEARCH], [], {}
    names = list(a.models or [])
    picked = tracked(a.git or ["*.json"]) if a.git is not None else []  # no pathspec: every .json, as `diff --models` reads it
    if not names and a.git is None:
        sys.exit("evidence: name the model files, or --models PATHSPEC to check every tracked map model git matches")
    one = lambda x, y: holds(lambda: Path(x).resolve() == Path(y).resolve() or os.path.exists(y) and os.path.samefile(x, y))  # the file, not its spelling
    # the report is never written over a model it read. A matched file is tested by its name and by the file itself, and
    # never resolved: a pathspec may match many, as deep as a path goes, and a file that is there is the report only when
    # the report is there. A matched file that is not there (a sparse checkout, a file taken away) is the report when
    # their names are one: the report's name is resolved, once, so a link to the place, a linked folder on the way and
    # another spelling of the working folder name it too, and letters are compared without their case, as a file system
    # that folds case would (on one that does not, a name that differs by case only is refused: name another)
    # (and in one form of its letters: a file system that takes "e" with an accent after it for the one letter names one place by both)
    nfc = lambda s: unicodedata.normalize("NFC", s)
    here, fold = holds(lambda: os.path.realpath(os.getcwd())) or os.getcwd(), lambda p: nfc(nfc(os.path.normpath(p)).casefold())
    real_of = lambda p: holds(lambda: os.path.realpath(p)) or os.path.abspath(p)
    for flag, out in (("--out", a.out), ("--markdown", a.markdown)):
        real = out and real_of(out)
        if out and (any(one(n, out) for n in names) or any(fold(os.path.join(here, n)) == fold(real) or os.path.abspath(n) == os.path.abspath(out) for n in picked)
                    or holds(lambda: os.path.exists(out)) and any(holds(lambda n=n: os.path.samefile(n, out)) for n in picked)):
            sys.exit(f"evidence: {flag} {one_line(out)} is its input: name another file")
    # nor the section over the report: two names of one place, by case too (neither file need be there yet, and where
    # case is folded the second written would be the only one left)
    if a.out and a.markdown and (one(a.out, a.markdown) or fold(real_of(a.out)) == fold(real_of(a.markdown))):
        sys.exit(f"evidence: --out and --markdown name one file ({one_line(a.out)}): name two")
    root = None
    if a.root:
        if not holds(Path(a.root).is_dir):
            sys.exit(f"evidence: --root {one_line(a.root)} is not a folder")
        root = Path(a.root).resolve()
    # a file named on the command line is a model, or the run ends saying why not; a file --models matched is one of many
    # tracked files and is passed over when it is no model, when it is no file here (a sparse checkout, a deleted file, a
    # link to nothing), and, said on stderr, when it is a symbolic link or a map that broke
    read = set()  # the models read, by whole path
    once = set()  # ./docs/map.json or its whole path named, and docs/map.json matched, are one file, checked once
    for name, named in [(n, True) for n in names] + [(n, False) for n in picked]:
        if os.path.abspath(name) in once:
            continue
        once.add(os.path.abspath(name))
        p = Path(name)
        # the folders above a model are looked at one by one, each by its whole path, before the model is read: a file
        # deeper or longer than a path is would cost the square of its depth, and a pathspec may match many
        if len(os.path.abspath(name)) > MAX_PATH or len(Path(os.path.abspath(name)).parts) > MAX_DEPTH:
            cut = name if len(name) <= 120 else name[:58] + "..." + name[-59:]
            why = f"has a path over {MAX_PATH} characters or {MAX_DEPTH} parts"
            if named:
                sys.exit(f"evidence: {one_line(cut)} {why}")
            print(f"evidence: {one_line(cut)} {why}: not read", file=sys.stderr)
            unread.append((name, f"{why}: not read, so no citation of it is checked"))
            continue
        if holds(p.is_symlink):
            if named:
                sys.exit(f"evidence: {one_line(name)} is a symbolic link: name the file it points at")
            print(f"evidence: {one_line(name)} is a symbolic link: not read (a link is never followed to a model)", file=sys.stderr)
            unread.append((name, "a symbolic link: not read, so no citation of it is checked (a link is never followed to a model)"))
            continue
        if not holds(p.is_file):
            if named:
                sys.exit(f"evidence: no model at {one_line(name)}")
            continue
        at, flat, why = (root, False, None) if root else root_of(p)
        if root and (below := linked_below(p, root)):
            why = below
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
            if broken_map(p, name, why):
                print(f"evidence: {one_line(name)} {why}: not read", file=sys.stderr)
                unread.append((name, f"{why}: not read, so no citation of it is checked"))
            continue  # a JSON file the pathspec matched that is no model
        read.add(os.path.abspath(name))
        if flat:
            print(f"evidence: {one_line(name)} is kept in the home folder or above it, which is never read as a repository: its citations are not checked (give --root)", file=sys.stderr)
        results += check_model(model, at, name, flat, budget, seen)
    failed = [f for f in results if f["status"] in FAILED]
    count = {s: sum(1 for f in results if f["status"] == s) for s in ("ok", *FAILED, "skipped")}
    report = {"checked": len(results), "ok": count["ok"], "failed": len(failed), "skipped": count["skipped"],
              "counts": {k: v for k, v in count.items() if v}, "citations": results}
    if a.out:
        write_out("--out", a.out, json.dumps(report, indent=1) + "\n")
    else:
        # (the runner's older command form is read wherever it stands in a line: a # of it is written as JSON's escape)
        print(json.dumps(report, indent=1).replace("##[", "#\\u0023["))
    # --models that read no model checked nothing (the maps moved, or the pathspec has a slip): said below, and under
    # --strict a failure, or a gate stays green for good
    none = a.git is not None and not any(os.path.abspath(n) in read for n in picked)
    if a.markdown:  # before the annotations: what is said next never keeps the comment's section from being written
        section = markdown(results, failed) if failed else ""
        if none and a.strict:
            section += ("" if failed else "\n### Code evidence\n") + "\nThe check failed: the pathspecs given to `--models` read no map model, so nothing is checked by them. The job's log names them.\n"
        write_out("--markdown", a.markdown, section)
    # on GitHub Actions a failure is an annotation on the pull request: on stdout when the report went to --out, so the
    # report on stdout stays JSON; else on stderr with the rest of what is said
    gh, notes = os.environ.get("GITHUB_ACTIONS") == "true", sys.stdout if a.out else sys.stderr
    # a file --models matched and a link kept from being read is said on the pull request too: a change that turns a model
    # into a link takes its citations out of the check, and the job's log alone would say so. A warning, under --strict as
    # well: the file cannot be read to tell whether it is a model at all. GitHub shows the first ten annotations of a
    # kind a step writes. Under --strict a failure is an error, and these warnings have their ten to themselves; else
    # both are warnings and share the ten: with citations that fail, the models not read take three of them at most. Of
    # more than there is room for, the first says how many there are (the log names each, above)
    room = EACH_NOTE if a.strict or not failed else 3
    named = len(unread) if len(unread) <= room else room - 1
    if gh and named < len(unread):
        command(f"::warning title=umlimator evidence::{len(unread)} files the models' pathspecs match are not read, so no citation of them is checked: the first {named} are annotations here, and the job's log names each", notes)
    for name, why in unread[:named] if gh else []:
        command(annotate({"model": name, "where": "model", "of": "file", "source": name, "status": "skipped", "message": why}, False), notes)
    # a model is untrusted and may hold a citation every two bytes: the first EACH_LINE failures are a line each, and the
    # report lists all. Of annotations a step shows ten of a kind: the failures have what the models not read left of the
    # ten (all of it under --strict). Up to that many failures are one each, and of more the first says how many there
    # are and the rest follow it, so the count is among those shown
    left = EACH_NOTE if a.strict else EACH_NOTE - min(len(unread), room)
    each = len(failed) if len(failed) <= left else left - 1
    if gh and each < len(failed):
        command(f"::{'error' if a.strict else 'warning'} title=umlimator evidence::{len(failed)} citations do not hold: the first {each} are annotations here, and the job's log lists {in_log(len(failed))}", notes)
    for k, f in enumerate(failed):
        if k < EACH_LINE:
            hint = f" (cite lines {f['suggest']['lines']} instead)" if f.get("suggest") else ""
            print("evidence: " + one_line(f"{f['model']}: {f['where']} ({f['of']}): {said_source(f)} - {f['status']}: {f['message']}{hint}"), file=sys.stderr)
        if gh and k < each:
            command(annotate(f, a.strict), notes)
    if len(failed) > EACH_LINE:
        print(f"evidence: and {len(failed) - EACH_LINE} more that {'does' if len(failed) - EACH_LINE == 1 else 'do'} not hold: the report lists every one", file=sys.stderr)
    # on the pull request too: always under --strict, where it is why the job fails, else where a pathspec was given and
    # no file above says why
    if none:
        why = f"--models read no map model ({one_line(' '.join(a.git or ['*.json']))}): nothing is checked by it"
        print(f"evidence: {why}", file=sys.stderr)
        if gh and (a.strict or not unread and (a.git or ["*.json"]) != ["*.json"]):
            command(f"::{'error' if a.strict else 'warning'} title=umlimator evidence::" + why.replace("%", "%25"), notes)
    if not results and read:
        print("evidence: no card or line cites a source", file=sys.stderr)
    elif results:
        print(f"evidence: {len(results)} citation{'s' if len(results) != 1 else ''}, {count['ok']} hold, {len(failed)} failed, {count['skipped']} not checked", file=sys.stderr)
    if a.strict and (failed or none):
        sys.exit(1)


def run_cite(a):
    if a.root and not holds(Path(a.root).is_dir):
        sys.exit(f"cite: --root {one_line(a.root)} is not a folder")
    root = Path(a.root).resolve() if a.root else (root_of(Path.cwd() / "-")[0] or Path.cwd().resolve())
    if a.anchor and len(squash(a.anchor)) > MAX_ANCHOR:
        sys.exit(f"cite: the anchor is over {MAX_ANCHOR} characters: cite a shorter piece of the lines")
    out = []
    for spec in a.specs:
        m = SUFFIX.match(spec)
        path, s, e = m[1] or spec, m[2], m[3]
        f, why = locate(root, "", path)
        if why:
            sys.exit(f"cite: {why[1]}")
        if not holds(f.is_file):
            sys.exit(f"cite: no file {path} under {root}")
        try:
            lines = lines_of(f.read_bytes())
        except OSError as e:
            sys.exit(f"cite: {path} cannot be read: {e.strerror or e}")
        a1 = int(s) if s else None
        b1 = int(e) if e else a1
        if a1 and (b1 < a1 or b1 > len(lines)):
            sys.exit(f"cite: {spec} is not inside {path}, which has {len(lines)} line{'s' if len(lines) != 1 else ''}")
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
    # (a file's name may hold the runner's older command form, read wherever it stands in a line: as the report writes it)
    print(json.dumps(out[0] if len(out) == 1 else out, indent=1).replace("##[", "#\\u0023["))


def add_parsers(sub):
    ev = sub.add_parser("evidence", help="check each card's and line's source citations against the working tree: the file, the lines, the anchor, the hash")
    ev.add_argument("models", nargs="*", metavar="MODEL.json")
    ev.add_argument("--models", dest="git", nargs="*", metavar="PATHSPEC", help="every tracked map model git matches to these pathspecs (as the diff Action's models input; with no pathspec, *.json); a file that is no map model, or is not in the working tree, is passed over, and a run that reads no model says so")
    ev.add_argument("--root", help="the repository root the paths start from (default: the nearest folder at or above each model that holds .git, else the model's folder)")
    ev.add_argument("--strict", action="store_true", help="exit 1 when a citation does not hold: missing, stale, out of range, refused or unreadable; or when --models reads no map model")
    ev.add_argument("--out", metavar="FILE", help="write the JSON report to FILE instead of stdout")
    ev.add_argument("--markdown", metavar="FILE", help="write a Markdown section for a pull request comment: the first 30 failed citations, fewer when they are long, and a count of the rest (empty when all hold)")
    ci = sub.add_parser("cite", help="print the citation object for a file's lines (path, lines, anchor, hash), to paste into a card's or a line's source")
    ci.add_argument("specs", nargs="+", metavar="PATH[:A[-B]]", help="a path from the repository root, with the line or lines to cite")
    ci.add_argument("--root", help="the repository root (default: the nearest folder at or above the working folder that holds .git, else that folder)")
    ci.add_argument("--anchor", help="text the lines hold (a function's name): checked now, and by evidence later")
    ci.add_argument("--digits", type=int, choices=range(8, 65), default=16, metavar="8..64", help="hex digits of the hash to keep (default 16)")
    return ev, ci
