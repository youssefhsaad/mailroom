from __future__ import annotations
import json
from datetime import datetime, timezone
from pathlib import Path
from ingest.cache import read_messages
from ingest.junk import classify_junk
from ingest.rules import classify_message


def build_triage(base: Path, accounts: list[str], window_days: int,
                 out_path: Path | None = None, junk_domains: set[str] | None = None) -> dict:
    # Date-window filtering happens at pull time (Tasks 9-11 fetch only the last
    # `window_days`); here `window_days` is recorded as metadata only.
    items = []
    for account in accounts:
        for m in read_messages(base, account):
            is_junk, reason = classify_junk(m, junk_domains)
            if is_junk:
                bucket, priority, action = "junk", "low", reason
            else:
                rule = classify_message(m.from_email, m.subject)
                if rule:
                    bucket, priority, action = rule
                else:
                    # genuine message with no rule match — awaits real (Tier-2) triage
                    bucket, priority, action = "unsorted", "med", ""
            items.append({
                "id": m.id,
                "account": m.account,
                "date": m.date,
                "sender": f"{m.from_name} <{m.from_email}>".strip(),
                "thread_subject": m.subject,
                "summary": m.snippet,
                "bucket": bucket,
                "priority": priority,
                "suggested_action": action,
                "message_refs": [m.id],
                "status": "open",
            })
    triage = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "window_days": window_days,
        "items": items,
    }
    if out_path:
        Path(out_path).write_text(json.dumps(triage, indent=2))
    return triage
