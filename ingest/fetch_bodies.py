"""Fetch full message bodies for the non-junk triaged items so they can be read
in the dashboard. Writes bodies.json: { "<item_id>": {"text": str, "html": str} }.

Bodies are fetched on demand (not during the metadata pull) and only for non-junk
items, to keep the main pull fast and cheap. Sources mirror the pull adapters:
Gmail API (format=full), Microsoft Graph ($select=body), and the local .olm export.
"""
from __future__ import annotations
import base64
import json
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

from googleapiclient.discovery import build
from ingest.gmail_pull import _creds, METADATA_HEADERS  # noqa: F401
from ingest import graph_pull
import requests

GMAIL_ACCOUNTS = {"personal@example.com", "agent@business.example", "support@business.example"}
GRAPH_ACCOUNTS = {"you@personal.example"}
OLM_ACCOUNTS = {"you@university.edu"}
OLM_PATH = Path("mail_export.olm")


def _b64(data: str) -> str:
    return base64.urlsafe_b64decode(data + "===").decode("utf-8", "replace")


def _gmail_body(payload: dict) -> tuple[str, str]:
    text = html = ""

    def walk(p: dict) -> None:
        nonlocal text, html
        mt = p.get("mimeType", "")
        data = p.get("body", {}).get("data")
        if data and mt == "text/plain" and not text:
            text = _b64(data)
        elif data and mt == "text/html" and not html:
            html = _b64(data)
        for sp in p.get("parts", []) or []:
            walk(sp)

    walk(payload)
    return text, html


def _gmail_bodies(account: str, ids: list[str], out: dict) -> None:
    service = build("gmail", "v1", credentials=_creds(account))
    for full_id in ids:
        mid = full_id.split(":", 1)[1]
        try:
            raw = service.users().messages().get(userId="me", id=mid, format="full").execute()
            text, html = _gmail_body(raw.get("payload", {}))
            out[full_id] = {"text": text or raw.get("snippet", ""), "html": html}
        except Exception as e:  # noqa: BLE001
            out[full_id] = {"text": f"(could not fetch body: {e})", "html": ""}


def _graph_bodies(account: str, ids: list[str], out: dict) -> None:
    token = graph_pull._token(graph_pull_client_id(), account)
    headers = {"Authorization": f"Bearer {token}"}
    for full_id in ids:
        mid = full_id.split(":", 1)[1]
        try:
            r = requests.get(f"{graph_pull.GRAPH}/me/messages/{mid}?$select=body",
                             headers=headers, timeout=60)
            r.raise_for_status()
            body = r.json().get("body", {})
            if body.get("contentType") == "html":
                out[full_id] = {"text": "", "html": body.get("content", "")}
            else:
                out[full_id] = {"text": body.get("content", ""), "html": ""}
        except Exception as e:  # noqa: BLE001
            out[full_id] = {"text": f"(could not fetch body: {e})", "html": ""}


def graph_pull_client_id() -> str:
    import os
    return os.environ["GRAPH_CLIENT_ID"]


def _olm_bodies(ids: list[str], out: dict) -> None:
    wanted = {fid.split(":", 1)[1]: fid for fid in ids}
    if not OLM_PATH.exists():
        for fid in ids:
            out[fid] = {"text": "(olm export not found)", "html": ""}
        return
    with zipfile.ZipFile(OLM_PATH) as z:
        for name in z.namelist():
            if not (name.endswith(".xml") and "message_" in name):
                continue
            try:
                e = ET.fromstring(z.read(name)).find("email")
            except ET.ParseError:
                continue
            if e is None:
                continue
            mid_el = e.find("OPFMessageCopyMessageID")
            mid = (mid_el.text or "").strip() if mid_el is not None else ""
            if mid in wanted:
                html = e.findtext("OPFMessageCopyHTMLBody") or ""
                text = e.findtext("OPFMessageCopyBody") or ""
                out[wanted[mid]] = {"text": text, "html": html}
    for fid in ids:                       # anything not found
        out.setdefault(fid, {"text": "(body not in export)", "html": ""})


def fetch(
    triage_path: Path = Path("triage.json"),
    out_path: Path = Path("bodies.json"),
    only_ids: set[str] | None = None,
) -> int:
    triage = json.loads(triage_path.read_text())
    by_account: dict[str, list[str]] = {}
    for it in triage["items"]:
        if it["bucket"] == "junk":
            continue
        if only_ids is not None and it["id"] not in only_ids:
            continue
        by_account.setdefault(it["account"], []).append(it["id"])

    out: dict = json.loads(out_path.read_text()) if out_path.exists() else {}
    for account, ids in by_account.items():
        todo = [i for i in ids if i not in out]      # resumable
        if not todo:
            continue
        print(f"{account}: fetching {len(todo)} bodies...", flush=True)
        if account in GMAIL_ACCOUNTS:
            _gmail_bodies(account, todo, out)
        elif account in GRAPH_ACCOUNTS:
            _graph_bodies(account, todo, out)
        elif account in OLM_ACCOUNTS:
            _olm_bodies(todo, out)
        out_path.write_text(json.dumps(out))         # checkpoint per account
    print(f"wrote {len(out)} bodies to {out_path}", flush=True)
    return len(out)


if __name__ == "__main__":
    fetch()
