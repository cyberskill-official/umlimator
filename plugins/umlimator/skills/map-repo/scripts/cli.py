#!/usr/bin/env python3
"""The umlimator CLI launcher of a umlimator skill (local installation only). The map-repo and enterprise-diagramming
skills each carry this file as scripts/cli.py, so either folder works when it is copied on its own.

Resolves a local `umlimator` installation without downloading code at runtime:
  1. UMLIMATOR_HOME (folder containing `umlimator.py`, or direct path to `umlimator.py`)
  2. UMLIMATOR_CLI_CACHE (+ optional UMLIMATOR_REF) holding `umlimator.py`
  3. The checkout this launcher itself lives in (a parent folder of this script holding `umlimator.py`
     next to a package.json named @cyberskill/umlimator)
  4. `umlimator` or `umlimator.py` on PATH, unless it resolves inside the current working directory

The current working directory is never searched: the skill runs inside the repository it maps, and a
`umlimator.py` planted in that repository must not be executed. On Windows, shutil.which() looks in the
current directory before PATH, and a relative PATH entry does the same anywhere, so a PATH hit under the
working directory is dropped. A parent folder counts only with the umlimator package.json beside it, so
a plugin copy placed inside the mapped repository does not pick up that repository's `umlimator.py`.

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

    here = Path(__file__).resolve().parent
    for parent in (here, *here.parents):
        cand = parent / "umlimator.py"
        if cand.is_file() and is_umlimator_checkout(parent):
            return [sys.executable, str(cand)]

    cwd = Path.cwd().resolve()
    for exe in ("umlimator", "umlimator.py"):
        found = shutil.which(exe)
        if found and not is_within(Path(found).resolve(), cwd):
            return [sys.executable, found] if found.endswith(".py") else [found]

    return None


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
