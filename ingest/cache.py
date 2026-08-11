from __future__ import annotations
import json
import os
import re
from pathlib import Path
from ingest.schema import Message


def _safe(account: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]", "_", account)


def _path(base: Path, account: str) -> Path:
    d = Path(base) / "raw_cache"
    d.mkdir(parents=True, exist_ok=True)
    return d / f"{_safe(account)}.jsonl"


def read_messages(base: Path, account: str) -> list[Message]:
    p = _path(base, account)
    if not p.exists():
        return []
    out = []
    for line in p.read_text().splitlines():
        if line.strip():
            out.append(Message.from_dict(json.loads(line)))
    return out


def write_messages(base: Path, account: str, messages: list[Message]) -> None:
    existing = {m.id: m for m in read_messages(base, account)}
    for m in messages:
        existing[m.id] = m
    p = _path(base, account)
    tmp = p.with_suffix(".tmp")
    with tmp.open("w") as f:
        for m in existing.values():
            f.write(json.dumps(m.to_dict()) + "\n")
    os.replace(tmp, p)


def latest_message_date(base: Path, account: str) -> str | None:
    dates = [m.date for m in read_messages(base, account) if m.date]
    return max(dates) if dates else None
