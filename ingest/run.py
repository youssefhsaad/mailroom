from __future__ import annotations
from pathlib import Path
from ingest.summary import ACCOUNTS, summarize
from ingest.triage_writer import build_triage


def main() -> None:
    base = Path(".")
    triage = build_triage(base, ACCOUNTS, window_days=120, out_path=base / "triage.json")
    rows = summarize(base, ACCOUNTS)
    total = sum(r["total"] for r in rows.values())
    junk = sum(r["junk"] for r in rows.values())
    print(f"wrote triage.json: {len(triage['items'])} items "
          f"({total} messages, {junk} swept as junk)")
    for account, r in rows.items():
        print(f"  {account:40} total={r['total']:>5} junk={r['junk']:>5} keep={r['keep']:>5}")


if __name__ == "__main__":
    main()
