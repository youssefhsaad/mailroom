import json
from pathlib import Path
from ingest.adapters.graph import from_graph

FIX = Path(__file__).parent / "fixtures" / "graph_message.json"


def test_from_graph_maps_core_fields():
    raw = json.loads(FIX.read_text())
    msg = from_graph(raw, account="you@university.edu")
    assert msg.id == "you@university.edu:AAQk123"
    assert msg.provider == "graph"
    assert msg.from_name == "Prof Smith"
    assert msg.from_email == "colleague@university.edu"
    assert msg.subject == "Thesis meeting Thursday"
    assert msg.thread_id == "conv5"
    assert msg.date == "2026-05-12T09:30:00+00:00"
    assert msg.snippet == "Can we move our meeting to Thursday?"
    assert msg.to == ["you@university.edu"]
    assert msg.list_unsubscribe == "<mailto:no@university.edu>"


def test_from_graph_missing_headers_yields_none_unsubscribe():
    raw = {"id": "z", "conversationId": "z", "subject": "", "receivedDateTime": "2026-05-12T09:30:00Z",
           "bodyPreview": "", "from": {"emailAddress": {"name": "A", "address": "a@b.com"}},
           "toRecipients": []}
    msg = from_graph(raw, account="acct")
    assert msg.list_unsubscribe is None
    assert msg.to == []


def test_from_graph_skips_null_email_address_recipient():
    raw = {"id": "z", "conversationId": "z", "subject": "", "receivedDateTime": "2026-05-12T09:30:00Z",
           "bodyPreview": "", "from": {"emailAddress": {"name": "A", "address": "a@b.com"}},
           "toRecipients": [
               {"emailAddress": None},
               {"emailAddress": {"name": "Real", "address": "real@x.com"}},
           ]}
    msg = from_graph(raw, account="acct")
    assert msg.to == ["real@x.com"]
