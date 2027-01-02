"""Offline checks for small, reviewed submission batches. No browser authority."""

import csv
import io
import json
import re
from collections.abc import Mapping, Sequence


def read_submission_csv(raw: bytes, columns: Sequence[str]) -> list[dict[str, str]]:
    """Read up to twenty single-line rows with an exact, ordered header."""
    if not 0 < len(raw) <= 16384:
        raise ValueError("Choose a nonempty CSV up to 16 KiB")
    if not 1 <= len(columns) <= 10 or len(set(columns)) != len(columns):
        raise ValueError("Expected 1–10 unique columns")
    reserved = re.compile("password|token|secret|cookie|credential|constructor|prototype|authorization", re.I)
    if any(not re.fullmatch("[a-zA-Z][a-zA-Z0-9_]{0,39}", k) or reserved.search(k) for k in columns):
        raise ValueError("Expected public column names")
    rows = []
    for number, line in enumerate(io.StringIO(raw.decode("utf-8-sig"), newline=None)):
        quoted = False
        for i, char in enumerate(line):
            if char == '"':
                if not quoted and i and line[i - 1] not in ',"':
                    raise ValueError("Malformed CSV quoting")
                quoted = not quoted
        if quoted or number > 20:
            raise ValueError("Expected up to 20 single-line records")
        values = next(csv.reader([line], strict=True))
        if number == 0:
            if values != list(columns):
                raise ValueError("Unexpected CSV headers")
            continue
        if len(values) != len(columns) or any(
            len(v.encode("utf-16-le")) > 400 or (v and not v.isprintable()) for v in values
        ):
            raise ValueError(f"Invalid record {number}")
        rows.append(dict(zip(columns, values)))
    if not rows:
        raise ValueError("Empty CSV")
    return rows


def has_receipt(result: Mapping[str, object], expected: str) -> bool:
    """Check an ID-filtered DOM page. Only a complete empty result means absent."""
    rows = result.get("rows")
    if result.get("more") is not False or not isinstance(rows, list) or not expected:
        raise ValueError("Incomplete receipt search")
    if not rows:
        return False
    row = rows[0]
    if (
        len(rows) != 1
        or not isinstance(row, dict)
        or row.get("visible") is not True
        or type(row.get("children")) is not int
        or row["children"] != 1
        or row.get("text") != expected
    ):
        raise ValueError("Ambiguous or conflicting receipt. Check the destination.")
    return True


def _unique_fields(pairs: list[tuple[str, object]]) -> dict[str, object]:
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Repeated field in report")
    return result


def confirmed_prefix(text: str, batch: str, states: Sequence[str]) -> int:
    """Count consecutive resolved rows. A partial attempt requires manual review."""
    if not text.endswith("\n") or len(text) > 65536 or not re.fullmatch("[0-9a-f]{64}", batch):
        raise ValueError("Empty or incomplete report")
    count = 0
    started = False
    for line in text[:-1].split("\n"):
        event = json.loads(line, object_pairs_hook=_unique_fields)
        if (
            count >= len(states)
            or not isinstance(event, dict)
            or set(event) != {"row", "status", "batch"}
            or event["batch"] != batch
            or type(event["row"]) is not int
            or event["row"] != count + 1
        ):
            raise ValueError("Changed or out-of-order report")
        status = event["status"]
        if states[count] == "eligible":
            if not started and status == "started":
                started = True
                continue
            if status != ("confirmed" if started else "existing"):
                raise ValueError("Unresolved submission. Review the destination.")
        elif status != states[count] or status not in ("ineligible", "duplicate", "invalid"):
            raise ValueError("Unexpected row status")
        started = False
        count += 1
    if started:
        raise ValueError("Incomplete attempt. Review the destination.")
    return count
