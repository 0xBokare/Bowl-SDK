"""Plan reviewed groups locally. No browser connection or writes."""

import json
import re
import unicodedata
from collections import Counter
from typing import Iterable, Iterator, Sequence, TypedDict


class Group(TypedDict):
    positions: list[int]
    records: list[dict[str, str]]


class BatchPlan(TypedDict):
    groups: list[Group]
    rejected: list[int]


def plan_batches(
    rows: Sequence[dict[str, str]], key: str, size: int = 100, *, writes_per_row: int | None = None
) -> BatchPlan:
    """Return independent groups and one-based rejected positions, including all duplicate IDs."""
    if type(size) is not int or not 1 <= size <= 100 or not 1 <= len(rows) <= 1000:
        raise ValueError("Choose 1–1000 rows and a group size of 1–100")
    fields = set(rows[0])
    if key not in fields or not 1 <= len(fields) <= 20:
        raise ValueError("Map 1–20 fields including the ID")
    for name in fields:
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{0,39}", name) or name in {"constructor", "prototype"}:
            raise ValueError("Invalid field name")
    writes = len(fields) + 1 if writes_per_row is None else writes_per_row
    if type(writes) is not int or not 2 <= writes <= 22:
        raise ValueError("Choose 2–22 writes per row including submit and optional upload")
    size = min(size, 600 // max(writes, len(fields) + 1))
    counts = Counter(r.get(key) for r in rows if isinstance(r.get(key), str))
    groups: list[Group] = []
    rejected: list[int] = []
    budget = 2
    for pos, row in enumerate(rows, 1):
        if (
            set(row) != fields
            or not all(_valid(v) for v in row.values())
            or not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", row[key])
            or counts[row[key]] != 1
        ):
            rejected.append(pos)
            continue
        raw = json.dumps(row, ensure_ascii=False, separators=(",", ":"))
        cost = len(json.dumps(raw, ensure_ascii=False).encode()) + 1
        if not groups or len(groups[-1]["records"]) >= size or budget + cost > 27000:
            groups.append({"positions": [], "records": []})
            budget = 2
        groups[-1]["positions"].append(pos)
        groups[-1]["records"].append(dict(row))
        budget += cost
    return {"groups": groups, "rejected": rejected}


def _valid(value: str) -> bool:
    return (
        isinstance(value, str)
        and bool(value.strip())
        and all(not unicodedata.category(c).startswith("C") for c in value)
        and len(value.encode("utf-16-le")) <= 240
    )


def stream_batches(
    rows: Iterable[dict[str, str]], key: str, size: int = 100, *, writes_per_row: int | None = None
) -> Iterator[Group]:
    """Yield bounded groups with absolute positions. Require strictly increasing ASCII IDs."""
    if type(size) is not int or not 1 <= size <= 100:
        raise ValueError("Choose 1–100 records")
    previous = ""
    fields = None
    chunk: list[dict[str, str]] = []
    offset = 0
    for index, row in enumerate(rows, 1):
        if fields is None:
            fields = set(row)
        if set(row) != fields or not isinstance(row.get(key), str) or row[key] <= previous:
            raise ValueError(f"Changed fields or unordered ID at row {index}")
        previous = row[key]
        chunk.append(dict(row))
        if len(chunk) == size:
            yield from _groups(chunk, key, offset, writes_per_row)
            offset = index
            chunk.clear()
    if chunk:
        yield from _groups(chunk, key, offset, writes_per_row)


def _groups(
    chunk: list[dict[str, str]], key: str, offset: int, writes_per_row: int | None
) -> Iterator[Group]:
    plan = plan_batches(chunk, key, writes_per_row=writes_per_row)
    if plan["rejected"]:
        raise ValueError(f"Invalid record at row {offset + plan['rejected'][0]}")
    for group in plan["groups"]:
        yield {"records": group["records"], "positions": [offset + n for n in group["positions"]]}
