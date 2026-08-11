from __future__ import annotations
import sys
from pathlib import Path
from ingest.cache import read_messages
from ingest.junk import classify_junk

ACCOUNTS = [
    "you@university.edu",
    "you@personal.example",
    "personal@example.com",
    "agent@business.example",
    "support@business.example",
]


def summarize(base: Path, accounts: list[str]) -> dict:
    rows = {}
    for account in accounts:
        msgs = read_messages(base, account)
        junk = sum(1 for m in msgs if classify_junk(m)[0])
        rows[account] = {"total": len(msgs), "junk": junk, "keep": len(msgs) - junk}
    return rows


def main() -> None:
    base = Path(".")
    rows = summarize(base, ACCOUNTS)
    print(f"{'account':40} {'total':>7} {'junk':>7} {'keep':>7}")
    for account, r in rows.items():
        print(f"{account:40} {r['total']:>7} {r['junk']:>7} {r['keep']:>7}")


if __name__ == "__main__":
    main()
