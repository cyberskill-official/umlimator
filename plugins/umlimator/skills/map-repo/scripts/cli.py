#!/usr/bin/env python3
"""The umlimator CLI launcher of a umlimator skill (local installation only). The map-repo and enterprise-diagramming
skills each carry this file as scripts/cli.py, so either folder works when it is copied on its own.

Resolves a local `umlimator` installation without downloading code at runtime, from three places and no other:
  1. UMLIMATOR_HOME (folder containing `umlimator.py`, or direct path to `umlimator.py`)
  2. UMLIMATOR_CLI_CACHE (+ optional UMLIMATOR_REF) holding `umlimator.py`
  3. `umlimator` or `umlimator.py` on PATH, unless it resolves inside the current working directory

UMLIMATOR_HOME, UMLIMATOR_CLI_CACHE, UMLIMATOR_REF and PATH are the user's own environment and are trusted: whoever
sets them chooses the code that runs. Nothing else is: the skill runs inside the repository it works on, which may be
hostile, so no file of that repository is ever run.

No file is ever run because of where this script lies. It does not look beside itself, in the folders above itself, or
for the umlimator checkout it may be a file of. A skill copied into a project (<repo>/.agents/skills/<skill>/, or
.claude/skills/) has that project's folders above it; a project can hold a `umlimator.py` beside a package.json with
the umlimator name, and can ship `.agents` as a symlink to its own `plugins/umlimator`, so that the copy is a file at
the very place a real checkout keeps this script. No path and no working directory tells the two apart, so neither is
asked. Running the skill out of a umlimator checkout takes one line: `export UMLIMATOR_HOME=/path/to/umlimator`
(`UMLIMATOR_HOME=.` at its root).

The current working directory is never searched, and a `umlimator.py` planted in it must not be executed. On Windows,
shutil.which() looks in the current directory before PATH, and a relative PATH entry does the same anywhere, so a
PATH hit under the working directory is dropped. Under means: one of the folders the hit lies in, once every symlink
is followed, is the same folder as the working directory. They are compared as folders (os.path.samefile), never as
text, since a file system that ignores letter case writes one folder two ways.

  python3 cli.py render map.json --out map.html     the page, then its layout check
  python3 cli.py check map.html                     the layout check again
  python3 cli.py stills map.html --out stills/      every view as SVG and PNG

Needs Python 3.9+, and Google Chrome or Chromium for render, check and stills.
"""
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

    for exe in ("umlimator", "umlimator.py"):
        found = shutil.which(exe)
        if found and not under_working_directory(found):
            return [sys.executable, found] if found.endswith(".py") else [found]

    return None


def under_working_directory(found):
    """True when the file lies in the working directory or in a folder under it: one of its folders, with every symlink
    followed, is the working directory itself. Compared as folders, not as text. True too when that cannot be told."""
    try:
        folder = Path(found).resolve().parent
        cwd = os.getcwd()
        return any(os.path.samefile(p, cwd) for p in (folder, *folder.parents))
    except (OSError, ValueError, RuntimeError):
        return True


def main():
    cmd = resolve_local_cli()
    if not cmd:
        sys.exit(
            "umlimator CLI is not installed locally. Set UMLIMATOR_HOME to a umlimator checkout, the folder that holds "
            "umlimator.py (for example `export UMLIMATOR_HOME=~/umlimator`), or put `umlimator` on PATH. This script "
            "never runs a umlimator.py it finds near itself or in the working directory. "
            "Installation: https://umlimator.cyberskill.world/"
        )
    sys.exit(subprocess.run([*cmd, *sys.argv[1:]]).returncode)


if __name__ == "__main__":
    main()
