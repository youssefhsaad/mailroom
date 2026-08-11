import json
from ingest.schema import Message
from ingest.cache import write_messages
from ingest.triage_writer import build_triage


def _msg(i, account, **kw):
    base = dict(id=f"{account}:{i}", account=account, provider="gmail", thread_id="t",
                from_name="N", from_email="n@x.com", to=[], subject=f"s{i}",
                date="2026-05-01T00:00:00Z", snippet="", labels=[],
                list_unsubscribe=None, has_body=False, body=None)
    base.update(kw)
    return Message(**base)


def test_build_triage_marks_junk_and_defaults(tmp_path):
    write_messages(tmp_path, "a", [
        _msg(1, "a", list_unsubscribe="<mailto:u@x.com>"),
        _msg(2, "a", from_email="jane@gmail.com"),
    ])
    triage = build_triage(tmp_path, accounts=["a"], window_days=120)
    by_id = {it["id"]: it for it in triage["items"]}
    assert by_id["a:1"]["bucket"] == "junk"
    assert by_id["a:1"]["suggested_action"] == "list-unsubscribe"
    # a normal human sender with no rule match awaits Tier-2 triage
    assert by_id["a:2"]["bucket"] == "unsorted"
    assert by_id["a:2"]["priority"] == "med"
    assert triage["window_days"] == 120


def test_build_triage_applies_sender_rules(tmp_path):
    write_messages(tmp_path, "a", [
        _msg(1, "a", from_email="agent@business.example"),
        _msg(2, "a", from_email="sales@client.example"),
        _msg(3, "a", from_email="notify@buildinglink.com"),
        _msg(4, "a", from_email="notify@payments.interac.ca"),
    ])
    by_id = {it["id"]: it for it in build_triage(tmp_path, ["a"], 120)["items"]}
    assert by_id["a:1"]["bucket"] == "junk" and by_id["a:1"]["suggested_action"] == "test-flow"
    assert by_id["a:2"]["bucket"] == "junk" and by_id["a:2"]["suggested_action"] == "test-flow"
    assert by_id["a:3"]["bucket"] == "junk" and by_id["a:3"]["suggested_action"] == "shopping-notice"
    assert by_id["a:4"]["bucket"] == "fyi" and by_id["a:4"]["suggested_action"] == "financial"


def test_build_triage_writes_file(tmp_path):
    write_messages(tmp_path, "a", [_msg(1, "a")])
    triage = build_triage(tmp_path, accounts=["a"], window_days=120, out_path=tmp_path / "triage.json")
    written = json.loads((tmp_path / "triage.json").read_text())
    assert written["items"][0]["id"] == "a:1"
    assert written["items"][0]["date"] == "2026-05-01T00:00:00Z"
    assert "generated_at" in written
