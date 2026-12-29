"""Read a flat workbook in an isolated helper with no browser credentials."""

import json
import subprocess
import sys
from pathlib import Path


def read_workbook(data: bytes) -> list[dict[str, str]]:
    """Decode up to 2 MiB of plain XLSX data. Reject formulas and hidden rows."""
    if not 0 < len(data) <= 2097152:
        raise ValueError("Supply a workbook up to 2 MiB")
    source = Path(__file__).with_name("protocol").joinpath("workbook.txt").read_text(encoding="utf-8")
    result = subprocess.run(
        [sys.executable, "-I", "-S", "-c", source],
        input=data,
        capture_output=True,
        env={"LANG": "C.UTF-8"},
        timeout=6,
        check=False,
    )
    if result.returncode != 0:
        raise ValueError("Invalid or unsupported workbook")
    return json.loads(result.stdout)
