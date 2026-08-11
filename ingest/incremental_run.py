from __future__ import annotations

import os
import json
from datetime import datetime, timezone
from pathlib import Path

from ingest import fetch_bodies, gmail_pull, graph_pull, olm_pull
from ingest.cache import latest_message_date, read_messages
from ingest.summary import ACCOUNTS, summarize
from ingest.triage_writer import build_triage

GMAIL_ACCOUNTS = {
    "personal@example.com",
    "agent@business.example",
    "support@business.example",
}
GRAPH_ACCOUNTS = {"you@personal.example"}
OLM_ACCOUNTS = {"you@university.edu"}


def _ids(base: Path, account: str) -> set[str]:
    return {m.id for m in read_messages(base, account)}


def _front_voice_ids(triage: dict, limit: int) -> set[str]:
    if limit <= 0:
        return set()
    out: list[str] = []
    for item in triage.get("items", []):
        if item.get("status") != "open" or item.get("bucket") == "junk":
            continue
        out.append(item["id"])
        if len(out) >= limit:
            break
    return set(out)


def _parse_iso(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed


def _ids_after_date(triage: dict, since: str | None) -> set[str]:
    if not since:
        return set()
    try:
        lower_bound = _parse_iso(since)
    except ValueError:
        return set()

    out: set[str] = set()
    for item in triage.get("items", []):
        try:
            if item.get("date") and _parse_iso(item["date"]) > lower_bound:
                out.add(item["id"])
        except (KeyError, ValueError):
            continue
    return out


def main() -> None:
    base = Path(".")
    new_ids: set[str] = set()
    triage_path = base / "triage.json"
    previous_generated_at = None
    if triage_path.exists():
        previous_generated_at = json.loads(triage_path.read_text()).get("generated_at")

    for account in ACCOUNTS:
        before = _ids(base, account)
        since = latest_message_date(base, account)
        label = since or "initial window"

        if account in GMAIL_ACCOUNTS:
            n = gmail_pull.pull(account, base, since=since)
        elif account in GRAPH_ACCOUNTS:
            n = graph_pull.pull(
                account, os.environ["GRAPH_CLIENT_ID"], base, since=since
            )
        elif account in OLM_ACCOUNTS:
            # UofT comes from a local export, not a network pull. Re-reading it
            # is cheap and write_messages still dedupes by message id.
            n = olm_pull.pull(base / "mail_export.olm", base, account)
        else:
            print(f"{account}: skipped unknown provider", flush=True)
            continue

        after = _ids(base, account)
        new_ids |= after - before
        print(
            f"{account}: pulled {n} after {label}; {len(after - before)} new",
            flush=True,
        )

    triage = build_triage(base, ACCOUNTS, window_days=120, out_path=triage_path)
    body_ids = (
        new_ids
        | _ids_after_date(triage, previous_generated_at)
        | _front_voice_ids(triage, limit=25)
    )
    if body_ids:
        count = fetch_bodies.fetch(
            triage_path=base / "triage.json",
            out_path=base / "bodies.json",
            only_ids=body_ids,
        )
        print(f"body cache now has {count} entries", flush=True)

    rows = summarize(base, ACCOUNTS)
    total = sum(r["total"] for r in rows.values())
    junk = sum(r["junk"] for r in rows.values())
    print(
        f"wrote triage.json: {len(triage['items'])} items "
        f"({total} messages, {junk} swept as junk)",
        flush=True,
    )


if __name__ == "__main__":
    main()
