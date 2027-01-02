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


def named_inputs(paths: list[str], aliases: list[str]) -> dict[str, Path]:
    """Resolve --alias name=1 pairs against ordered --data paths."""
    import re

    result: dict[str, Path] = {}
    if len(paths) > 100:
        raise ValueError("Choose up to 100 files")
    for pair in aliases:
        match = re.fullmatch(r"([A-Za-z][A-Za-z0-9_]{0,31})=([1-9][0-9]?|100)", pair)
        if not match or match[1] in result or int(match[2]) > len(paths):
            raise ValueError("Use distinct aliases with valid one-based positions")
        result[match[1]] = Path(paths[int(match[2]) - 1])
    return result
