from pathlib import Path
import subprocess
import sys


repository_root = Path(__file__).resolve().parents[1]
result = subprocess.run(
    ["node", str(repository_root / "scripts" / "smoke_period_comparison.mjs")],
    cwd=repository_root,
    check=False,
)
sys.exit(result.returncode)
