from __future__ import annotations
from datetime import datetime
from ingest.schema import Message, make_id


def _list_unsubscribe(raw: dict) -> str | None:
    for h in raw.get("internetMessageHeaders", []) or []:
        if h.get("name", "").lower() == "list-unsubscribe":
            return h.get("value")
    return None


def _normalise_dt(s: str) -> str:
    if not s:
        return ""
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).isoformat()
    except ValueError:
        return s


def from_graph(raw: dict, account: str) -> Message:
    sender = raw.get("from", {}).get("emailAddress", {})
    to = [
        r["emailAddress"]["address"]
        for r in raw.get("toRecipients", [])
        if r.get("emailAddress") and r["emailAddress"].get("address")
    ]
    return Message(
        id=make_id(account, raw["id"]),
        account=account,
        provider="graph",
        thread_id=raw.get("conversationId", ""),
        from_name=sender.get("name", ""),
        from_email=sender.get("address", ""),
        to=to,
        subject=raw.get("subject", ""),
        date=_normalise_dt(raw.get("receivedDateTime", "")),
        snippet=raw.get("bodyPreview", ""),
        labels=[],
        list_unsubscribe=_list_unsubscribe(raw),
        has_body=False,
        body=None,
    )
