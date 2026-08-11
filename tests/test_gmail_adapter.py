import json
from pathlib import Path
from ingest.adapters.gmail import from_gmail

FIX = Path(__file__).parent / "fixtures" / "gmail_message.json"


def test_from_gmail_maps_core_fields():
    raw = json.loads(FIX.read_text())
    msg = from_gmail(raw, account="personal@example.com")
    assert msg.id == "personal@example.com:18ab2"
    assert msg.provider == "gmail"
    assert msg.from_name == "Acme Billing"
    assert msg.from_email == "billing@acme.com"
    assert msg.subject == "Invoice #443"
    assert msg.thread_id == "thr9"
    assert msg.labels == ["INBOX", "IMPORTANT"]
    assert msg.list_unsubscribe == "<mailto:unsub@acme.com>"
    assert msg.date == "2026-05-06T14:03:00+00:00"
    assert msg.has_body is False


def test_from_gmail_handles_bare_email_from():
    raw = {"id": "x", "threadId": "x", "snippet": "", "labelIds": [],
            "payload": {"headers": [{"name": "From", "value": "bob@b.com"}]}}
    msg = from_gmail(raw, account="a")
    assert msg.from_email == "bob@b.com"
    assert msg.from_name == ""


def test_from_gmail_first_duplicate_header_wins():
    raw = {"id": "x", "threadId": "x", "snippet": "", "labelIds": [],
           "payload": {"headers": [
               {"name": "From", "value": "Real Sender <real@good.com>"},
               {"name": "From", "value": "Spoofed <evil@bad.com>"},
           ]}}
    msg = from_gmail(raw, account="a")
    assert msg.from_email == "real@good.com"
    assert msg.from_name == "Real Sender"
