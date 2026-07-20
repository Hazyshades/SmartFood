"""Точка входа перенесена в Korotko/fetch_category.py (совместимость со старыми командами)."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parents[2]
_TARGET = _ROOT / "Korotko" / "fetch_category.py"

if __name__ == "__main__":
    raise SystemExit(
        subprocess.call([sys.executable, "-u", str(_TARGET)] + sys.argv[1:], cwd=str(_ROOT))
    )
