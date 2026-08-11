"""Claude-facing query/edit/organise layer for the triage lists.

Talks to the running dashboard's JSON API (default http://localhost:3000) so any
change shows in the UI immediately and goes through the same validation/persistence
as the user's own clicks. This is what Claude drives on natural-language requests
("show high-priority replies to George", "mark the YC item done", "tag the Orasis
threads"), and the user can run it directly too.

Usage:
  python -m ingest.dbops query [--bucket respond] [--priority high] [--account ys@...]
                               [--status open] [--tag orasis] [--q elliott]
                               [--since 2026-05-01] [--until 2026-06-01]
                               [--sort newest|oldest] [--limit 30]
  python -m ingest.dbops show <id>
  python -m ingest.dbops set <id> [--status done|dismissed|open] [--bucket ...]
                               [--priority high|med|low] [--add-tag X] [--rm-tag X]
                               [--note "text"]
  python -m ingest.dbops counts
"""
from __future__ import annotations
import argparse
import json
import os
import sys
import urllib.parse
import urllib.request

BASE = os.environ.get("DASH_URL", "http://localhost:3000")
TIMEOUT = 15


def _get(params: dict) -> list[dict]:
    qs = urllib.parse.urlencode({k: v for k, v in params.items() if v not in (None, "")})
    url = f"{BASE}/api/items" + (f"?{qs}" if qs else "")
    with urllib.request.urlopen(url, timeout=TIMEOUT) as r:
        return json.loads(r.read()).get("items", [])


def _patch(body: dict) -> dict:
    req = urllib.request.Request(
        f"{BASE}/api/items", data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"}, method="PATCH")
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return json.loads(r.read())


def _row(it: dict) -> str:
    date = (it.get("date") or "")[:16].replace("T", " ")
    sender = (it.get("sender") or "").split("<")[0].strip()[:22]
    subj = (it.get("thread_subject") or "(no subject)")[:46]
    tags = (" #" + ",".join(it["tags"])) if it.get("tags") else ""
    pri = {"high": "‼", "med": "·", "low": " "}.get(it.get("priority"), " ")
    return f"{pri} [{it.get('bucket','?'):8}] {date:16} {sender:22} {subj}{tags}"


def cmd_query(a) -> None:
    items = _get(dict(bucket=a.bucket, priority=a.priority, account=a.account,
                      status=a.status, tag=a.tag, q=a.q, since=a.since,
                      until=a.until, sort=a.sort))
    items = items[: a.limit] if a.limit else items
    for it in items:
        print(_row(it))
        print(f"    id={it['id']}")
    print(f"\n{len(items)} item(s).")


def cmd_show(a) -> None:
    for it in _get({}):
        if it["id"] == a.id:
            print(json.dumps(it, indent=2))
            return
    print(f"not found: {a.id}", file=sys.stderr)
    sys.exit(1)


def cmd_set(a) -> None:
    body: dict = {"id": a.id}
    if a.status:
        body["status"] = a.status
    if a.bucket:
        body["bucket"] = a.bucket
    if a.priority:
        body["priority"] = a.priority
    if a.note is not None:
        body["note"] = a.note
    if a.add_tag or a.rm_tag:
        current = next((it for it in _get({}) if it["id"] == a.id), None)
        tags = set(current.get("tags", []) if current else [])
        tags |= set(a.add_tag or [])
        tags -= set(a.rm_tag or [])
        body["tags"] = sorted(tags)
    print(json.dumps(_patch(body), indent=2))


def cmd_counts(a) -> None:
    items = _get({})
    from collections import Counter
    for k, v in Counter(it["bucket"] for it in items).most_common():
        print(f"  {v:>5}  {k}")
    openhi = sum(1 for it in items if it.get("priority") == "high"
                 and it.get("status") == "open" and it.get("bucket") in ("respond", "action", "waiting"))
    print(f"\n  high-priority open actionable: {openhi}")


def main() -> None:
    p = argparse.ArgumentParser(prog="dbops")
    sub = p.add_subparsers(dest="cmd", required=True)

    q = sub.add_parser("query")
    for f in ("bucket", "priority", "account", "status", "tag", "q", "since", "until", "sort"):
        q.add_argument(f"--{f}")
    q.add_argument("--limit", type=int, default=40)
    q.set_defaults(fn=cmd_query)

    s = sub.add_parser("show")
    s.add_argument("id")
    s.set_defaults(fn=cmd_show)

    st = sub.add_parser("set")
    st.add_argument("id")
    st.add_argument("--status")
    st.add_argument("--bucket")
    st.add_argument("--priority")
    st.add_argument("--note")
    st.add_argument("--add-tag", action="append", dest="add_tag")
    st.add_argument("--rm-tag", action="append", dest="rm_tag")
    st.set_defaults(fn=cmd_set)

    c = sub.add_parser("counts")
    c.set_defaults(fn=cmd_counts)

    args = p.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
