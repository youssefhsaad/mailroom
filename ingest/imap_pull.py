from __future__ import annotations
import imaplib
import email
import sys
from datetime import datetime, timedelta, timezone
from email.utils import parseaddr, parsedate_to_datetime
from pathlib import Path
from ingest.schema import Message, make_id
from ingest.cache import write_messages

UNIVERSITY_IMAP = "outlook.office365.com"


def _to_message(raw_bytes: bytes, account: str, uid: str) -> Message:
    e = email.message_from_bytes(raw_bytes)
    name, addr = parseaddr(e.get("From", ""))
    try:
        date_iso = parsedate_to_datetime(e.get("Date", "")).isoformat()
    except (TypeError, ValueError):
        date_iso = ""
    return Message(
        id=make_id(account, uid),
        account=account,
        provider="imap",
        thread_id=e.get("Message-ID", uid),
        from_name=name,
        from_email=addr,
        to=[parseaddr(e.get("To", ""))[1]],
        subject=e.get("Subject", ""),
        date=date_iso,
        snippet="",
        labels=[],
        list_unsubscribe=e.get("List-Unsubscribe"),
        has_body=False,
        body=None,
    )


def pull(account: str, password: str, base: Path, window_days: int = 120,
         host: str = UNIVERSITY_IMAP) -> int:
    M = imaplib.IMAP4_SSL(host)
    M.login(account, password)
    M.select("INBOX")
    since = (datetime.now(timezone.utc) - timedelta(days=window_days)).strftime("%d-%b-%Y")
    typ, data = M.search(None, f'(SINCE {since})')
    uids = data[0].split()
    batch = []
    for uid in uids:
        typ, msg_data = M.fetch(uid, "(RFC822.HEADER)")
        if msg_data and msg_data[0]:
            batch.append(_to_message(msg_data[0][1], account, uid.decode()))
    write_messages(base, account, batch)
    M.logout()
    return len(batch)


def main() -> None:
    import os
    account = sys.argv[1]
    password = os.environ["UNIVERSITY_APP_PASSWORD"]
    n = pull(account, password, Path("."))
    print(f"pulled {n} messages for {account}")


if __name__ == "__main__":
    main()
