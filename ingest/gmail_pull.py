"""Automated, unattended Gmail pull via our own OAuth client.

One-time per account: an InstalledApp consent flow opens a browser; the resulting
refresh token is stored under tokens/<account>.json and reused/refreshed forever
after. Mirrors graph_pull.py for the Microsoft side.

Setup (see docs/SETUP.md): create a Google Cloud OAuth "Desktop app" client,
download it to client_secret.json at the repo root, enable the Gmail API.
"""
from __future__ import annotations
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from ingest.adapters.gmail import from_gmail
from ingest.cache import write_messages

SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"]
TOKENS_DIR = Path("tokens")
CLIENT_SECRET = "client_secret.json"
METADATA_HEADERS = ["From", "To", "Subject", "Date", "List-Unsubscribe"]


def _parse_iso(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed


def _query_for_pull(window_days: int, since: str | None = None) -> str:
    if not since:
        return f"newer_than:{window_days}d"

    # Gmail search is day-granular. Query from the previous day and filter the
    # returned metadata by exact timestamp so same-day new messages are not lost.
    day = (_parse_iso(since) - timedelta(days=1)).date()
    return f"after:{day.year}/{day.month}/{day.day}"


def _is_after_since(message_date: str, since: str | None) -> bool:
    if not since:
        return True
    if not message_date:
        return True
    try:
        return _parse_iso(message_date) > _parse_iso(since)
    except ValueError:
        return True


def _creds(account: str, client_secret: str = CLIENT_SECRET) -> Credentials:
    token_path = TOKENS_DIR / f"{account}.json"
    creds = None
    if token_path.exists():
        creds = Credentials.from_authorized_user_file(str(token_path), SCOPES)
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            flow = InstalledAppFlow.from_client_secrets_file(client_secret, SCOPES)
            # login_hint nudges the consent screen toward the right account.
            creds = flow.run_local_server(port=0, login_hint=account, prompt="consent")
        TOKENS_DIR.mkdir(exist_ok=True)
        token_path.write_text(creds.to_json())
    return creds


def pull(account: str, base: Path, window_days: int = 120,
         since: str | None = None,
         client_secret: str = CLIENT_SECRET) -> int:
    creds = _creds(account, client_secret)
    service = build("gmail", "v1", credentials=creds)
    q = _query_for_pull(window_days, since)
    ids: list[str] = []
    req = service.users().messages().list(userId="me", q=q, maxResults=500)
    while req is not None:
        resp = req.execute()
        ids.extend(m["id"] for m in resp.get("messages", []))
        req = service.users().messages().list_next(req, resp)
    batch = []
    for mid in ids:
        raw = service.users().messages().get(
            userId="me", id=mid, format="metadata",
            metadataHeaders=METADATA_HEADERS).execute()
        msg = from_gmail(raw, account)
        if _is_after_since(msg.date, since):
            batch.append(msg)
    write_messages(base, account, batch)
    return len(batch)


def main() -> None:
    account = sys.argv[1]
    n = pull(account, Path("."))
    print(f"pulled {n} messages for {account}")


if __name__ == "__main__":
    main()
