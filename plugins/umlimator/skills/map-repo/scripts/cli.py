#!/usr/bin/env python3
"""The umlimator CLI launcher of a umlimator skill (local installation only). The map-repo and enterprise-diagramming
skills each carry this file as scripts/cli.py, so either folder works when it is copied on its own.

Resolves a local `umlimator` installation without downloading code at runtime, from three places and no other:
  1. UMLIMATOR_HOME (folder containing `umlimator.py`, or direct path to `umlimator.py`)
  2. UMLIMATOR_CLI_CACHE (+ optional UMLIMATOR_REF) holding `umlimator.py`, unless that file lies in the current
     working directory
  3. `umlimator` or `umlimator.py` in an absolute folder of PATH, unless that file lies in the current working directory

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

The current working directory is never searched, and no file of it is run: not a `umlimator.py` planted in it, and not
a link in it named `umlimator` that points at a program outside it (a link to a shell would run the repository's own
`render` file as a script). Three rules keep that:
  - A PATH entry that is not an absolute path (`.`, an empty entry, `..`, `../tools`) is read against the working
    directory, so it is never searched. A relative UMLIMATOR_CLI_CACHE is passed over for the same reason.
  - On Windows, shutil.which() looks in the current directory before PATH and answers with a relative path: a hit that
    is not an absolute path is dropped.
  - A hit under the working directory is dropped, from PATH or from the cache. Under means: one of the folders the hit
    lies in is the same folder as the working directory, by the path it was found at and by the path it has once every
    symlink is followed. Both are asked, since a link in the working directory lies there and its target does not.
    Folders are compared as folders (os.path.samefile), never as text, since a file system that ignores letter case
    writes one folder two ways.
UMLIMATOR_HOME is not held to these rules: it names one folder as trusted, and `UMLIMATOR_HOME=.` at a checkout's root
is how a checkout runs its own skill. A relative value follows the working directory, so export an absolute path.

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

PASSED_OVER = []  # what the last resolve_local_cli() found and did not run, for the message


def resolve_local_cli():
    PASSED_OVER.clear()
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
            if cand.is_file() and not passed_over(str(cand)):
                return [sys.executable, str(cand)]

    # only the absolute folders of PATH: any other entry is a folder of the working directory, or one beside or above it
    path = os.pathsep.join(e for e in os.environ.get("PATH", "").split(os.pathsep) if os.path.isabs(e))
    for exe in ("umlimator", "umlimator.py"):
        found = shutil.which(exe, path=path)
        if found and not passed_over(found):
            return [sys.executable, found] if found.endswith(".py") else [found]

    return None


def passed_over(found):
    """True, and noted for the message, when a file found through UMLIMATOR_CLI_CACHE or PATH must not be run: its path
    is relative (read against the working directory), or it lies under the working directory."""
    if os.path.isabs(found) and not under_working_directory(found):
        return False
    PASSED_OVER.append(found)
    return True


def under_working_directory(found):
    """True when the file lies in the working directory or in a folder under it: one of the folders it lies in is the
    working directory itself, by the path it was found at or by its path with every symlink followed. Compared as
    folders, not as text. True too when that cannot be told."""
    try:
        cwd = os.getcwd()
        folders = dict.fromkeys((*Path(found).parents, *Path(found).resolve().parents))
        return any(os.path.samefile(p, cwd) for p in folders)
    except (OSError, ValueError, RuntimeError):
        return True


def main():
    cmd = resolve_local_cli()
    if not cmd:
        home = os.environ.get("UMLIMATOR_HOME", "").strip()
        why = "."
        if home:
            why = f": UMLIMATOR_HOME is set to {home!r}, and no umlimator.py is there (nothing else is tried while it is set)."
        elif PASSED_OVER:
            why = (". Found and not run, since a file named by a relative path or lying in the working directory is "
                   f"never run: {', '.join(repr(p) for p in PASSED_OVER)}.")
        sys.exit(
            f"umlimator CLI is not installed locally{why} "
            "Set UMLIMATOR_HOME to a umlimator checkout, the folder that holds "
            "umlimator.py (for example `export UMLIMATOR_HOME=~/umlimator`), or put `umlimator` on PATH. This script "
            "never runs a umlimator.py it finds near itself or in the working directory. "
            "Installation: https://umlimator.cyberskill.world/"
        )
    sys.exit(subprocess.run([*cmd, *sys.argv[1:]]).returncode)


if __name__ == "__main__":
    main()
