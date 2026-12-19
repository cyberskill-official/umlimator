#!/usr/bin/env python3
"""The umlimator CLI launcher of a umlimator skill (local installation only). The map-repo and enterprise-diagramming
skills each carry this file as scripts/cli.py, so either folder works when it is copied on its own.

Resolves a local `umlimator` installation without downloading code at runtime:
  1. UMLIMATOR_HOME (folder containing `umlimator.py`, or direct path to `umlimator.py`)
  2. UMLIMATOR_CLI_CACHE (+ optional UMLIMATOR_REF) holding `umlimator.py`
  3. The umlimator checkout this launcher is a file of: only when this script is at its own place in one,
     <root>/plugins/umlimator/skills/<skill>/scripts/cli.py, with `umlimator.py` and a package.json named
     @cyberskill/umlimator at <root>
  4. `umlimator` or `umlimator.py` on PATH, unless it resolves inside the current working directory

UMLIMATOR_HOME, UMLIMATOR_CLI_CACHE, UMLIMATOR_REF and PATH are the user's own environment and are trusted: whoever
sets them chooses the code that runs. Nothing else is: the skill runs inside the repository it works on, which may be
hostile, so no file of that repository is ever run.

The current working directory is never searched, and a `umlimator.py` planted in it must not be executed. On Windows,
shutil.which() looks in the current directory before PATH, and a relative PATH entry does the same anywhere, so a
PATH hit under the working directory is dropped.

No folder above this script is searched either. A skill copied into a project (<repo>/.agents/skills/<skill>/, or
.claude/skills/) has that project's root among its parents, and a package.json with the umlimator name is two lines
anyone can write: a walk up would run the repository's own `umlimator.py`. Step 3 therefore looks at one folder only,
the fixed number of levels up that a real checkout puts this script at, and in every other install it finds nothing.
The path the script is called by must be that place too, as written: a skill reached through a symlink (one a
repository ships, or your own link to a checkout's skill folder) is no checkout's, and needs UMLIMATOR_HOME or PATH.
What this cannot tell from a checkout: a copy that lies at the checkout's place through such a symlink and is then
called by the path with the symlinks followed. Set UMLIMATOR_HOME when a skill is copied into a repository.

  python3 cli.py render map.json --out map.html     the page, then its layout check
  python3 cli.py check map.html                     the layout check again
  python3 cli.py stills map.html --out stills/      every view as SVG and PNG

Needs Python 3.9+, and Google Chrome or Chromium for render, check and stills.
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path


def resolve_local_cli():
    home_env = os.environ.get("UMLIMATOR_HOME", "").strip()
    if home_env:
        p = Path(home_env).expanduser()
        cand = p if p.is_file() else p / "umlimator.py"
        if cand.is_file():
            return [sys.executable, str(cand)]
        return None

    cache_env = os.environ.get("UMLIMATOR_CLI_CACHE", "").strip()
    if cache_env:
        cache_dir = Path(cache_env).expanduser()
        ref = os.environ.get("UMLIMATOR_REF", "").strip()
        candidates = ([cache_dir / ref / "umlimator.py"] if ref else []) + [cache_dir / "umlimator.py"]
        for cand in candidates:
            if cand.is_file():
                return [sys.executable, str(cand)]

    root = own_checkout()
    if root:
        return [sys.executable, str(root / "umlimator.py")]

    cwd = Path.cwd().resolve()
    for exe in ("umlimator", "umlimator.py"):
        found = shutil.which(exe)
        if found and not is_within(Path(found).resolve(), cwd):
            return [sys.executable, found] if found.endswith(".py") else [found]

    return None


def own_checkout():
    """The root of the umlimator checkout this script is a file of, or None. A checkout keeps it at exactly
    <root>/plugins/umlimator/skills/<skill>/scripts/cli.py: that one folder is looked at, never the folders above.

    The script must be at that place twice: where it is once every symlink is followed, and by every path it was called
    through, as written. A repository can ship `.agents` as a symlink to its own `plugins/umlimator`: a skill copied into
    `.agents/skills/` then lies at the checkout's place in that repository, and only the path it was called by tells."""
    here = Path(__file__).resolve()
    root = root_above(here.parent) if here.name == "cli.py" else None
    if not root or not (root / "umlimator.py").is_file() or not is_umlimator_checkout(root):
        return None
    for folder in called_through(here.parent):
        written = root_above(folder)
        if not written or not same(written, root):
            return None
    return root


def root_above(scripts):
    """The folder five levels above `scripts` when its path, as written, ends plugins/umlimator/skills/<skill>/scripts."""
    parts = Path(scripts).parts
    names = [os.path.normcase(p) for p in parts[-5:]]
    if len(parts) < 6 or names[:3] != ["plugins", "umlimator", "skills"] or names[4] != "scripts":
        return None
    return Path(*parts[:-5])


def called_through(scripts):
    """Every path this script's folder was reached by, as written, with no symlink followed: this file's own path, and
    the folder of the script Python was started with (this file, or one beside it that loads it) under the working
    directory, both as the system names it and as the shell does (PWD keeps the symlinks a `cd` went through)."""
    own = os.path.dirname(os.path.abspath(__file__))
    found = [own if same(own, scripts) else ""]
    started = sys.argv[0] if sys.argv else ""
    if started and started != "-c":
        try:
            cwds = [os.getcwd()]
        except OSError:
            cwds = []
        pwd = os.environ.get("PWD", "")
        if cwds and os.path.isabs(pwd) and same(pwd, cwds[0]):
            cwds.append(pwd)
        for cwd in cwds:
            folder = os.path.dirname(os.path.normpath(os.path.join(cwd, started)))
            if same(folder, scripts):
                found.append(folder)
    return found


def same(a, b):
    try:
        return os.path.samefile(a, b)
    except (OSError, ValueError):
        return False


def is_umlimator_checkout(folder):
    """True when folder holds the umlimator package.json (the marker of a real checkout or install)."""
    try:
        with open(folder / "package.json", encoding="utf-8") as fh:
            return json.load(fh).get("name") == "@cyberskill/umlimator"
    except (OSError, ValueError, AttributeError):
        return False


def is_within(path, folder):
    try:
        path.relative_to(folder)
        return True
    except ValueError:
        return False


def main():
    cmd = resolve_local_cli()
    if not cmd:
        sys.exit(
            "umlimator CLI is not installed locally. Install umlimator (https://umlimator.cyberskill.world/) "
            "and put `umlimator` on PATH or set UMLIMATOR_HOME to a folder containing umlimator.py."
        )
    sys.exit(subprocess.run([*cmd, *sys.argv[1:]]).returncode)


if __name__ == "__main__":
    main()
