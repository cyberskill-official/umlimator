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
    <root>/plugins/umlimator/skills/<skill>/scripts/cli.py: that one folder is looked at, never the folders above."""
    here = Path(__file__).resolve()
    scripts, skill = here.parent, here.parent.parent
    if here.name != "cli.py" or scripts.name != "scripts" or [p.name for p in list(skill.parents)[:3]] != ["skills", "umlimator", "plugins"]:
        return None
    root = skill.parents[3]
    return root if (root / "umlimator.py").is_file() and is_umlimator_checkout(root) else None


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
