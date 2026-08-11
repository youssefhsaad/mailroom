from __future__ import annotations
from pathlib import Path
from ingest.adapters.gmail import from_gmail
from ingest.cache import write_messages


def ingest(account: str, raw_messages: list[dict], base: Path) -> int:
    batch = [from_gmail(raw, account) for raw in raw_messages]
    write_messages(base, account, batch)
    return len(batch)
