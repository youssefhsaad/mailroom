from ingest.schema import Message, make_id


def test_make_id_combines_account_and_provider_id():
    assert make_id("you@personal.example", "AAA123") == "you@personal.example:AAA123"


def test_message_roundtrips_to_dict():
    msg = Message(
        id="acct:1",
        account="acct",
        provider="gmail",
        thread_id="t1",
        from_name="Jane Doe",
        from_email="jane@example.com",
        to=["me@example.com"],
        subject="Hello",
        date="2026-05-01T10:00:00Z",
        snippet="hi there",
        labels=["INBOX"],
        list_unsubscribe="<mailto:u@example.com>",
        has_body=False,
        body=None,
    )
    d = msg.to_dict()
    assert d["from_email"] == "jane@example.com"
    assert d["list_unsubscribe"] == "<mailto:u@example.com>"
    assert Message.from_dict(d).subject == "Hello"
