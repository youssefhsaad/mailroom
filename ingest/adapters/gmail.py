from __future__ import annotations
from email.utils import parseaddr, parsedate_to_datetime
from ingest.schema import Message, make_id


def _headers(raw: dict) -> dict[str, str]:
    out = {}
    for h in raw.get("payload", {}).get("headers", []):
        out.setdefault(h["name"].lower(), h["value"])
    return out


def _iso(date_header: str) -> str:
    if not date_header:
        return ""
    try:
        return parsedate_to_datetime(date_header).isoformat()
    except (TypeError, ValueError):
        return ""


def from_gmail(raw: dict, account: str) -> Message:
    h = _headers(raw)
    name, addr = parseaddr(h.get("from", ""))
    to_name_addrs = [parseaddr(p)[1] for p in h.get("to", "").split(",") if p.strip()]
    return Message(
        id=make_id(account, raw["id"]),
        account=account,
        provider="gmail",
        thread_id=raw.get("threadId", ""),
        from_name=name,
        from_email=addr,
        to=to_name_addrs,
        subject=h.get("subject", ""),
        date=_iso(h.get("date", "")),
        snippet=raw.get("snippet", ""),
        labels=raw.get("labelIds", []),
        list_unsubscribe=h.get("list-unsubscribe"),
        has_body=False,
        body=None,
    )
