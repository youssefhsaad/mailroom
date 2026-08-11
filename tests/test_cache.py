from ingest.schema import Message
from ingest.cache import latest_message_date, write_messages, read_messages


def _msg(i, account="a"):
    return Message(id=f"{account}:{i}", account=account, provider="gmail", thread_id="t",
                   from_name="N", from_email="n@x.com", to=[], subject=f"s{i}",
                   date="2026-05-01T00:00:00Z", snippet="", labels=[],
                   list_unsubscribe=None, has_body=False, body=None)


def test_write_then_read_roundtrip(tmp_path):
    msgs = [_msg(1), _msg(2)]
    write_messages(tmp_path, "a", msgs)
    out = read_messages(tmp_path, "a")
    assert {m.id for m in out} == {"a:1", "a:2"}


def test_write_dedupes_by_id(tmp_path):
    write_messages(tmp_path, "a", [_msg(1)])
    write_messages(tmp_path, "a", [_msg(1), _msg(2)])
    out = read_messages(tmp_path, "a")
    assert sorted(m.id for m in out) == ["a:1", "a:2"]


def test_read_missing_account_returns_empty(tmp_path):
    assert read_messages(tmp_path, "nope") == []


def test_latest_message_date_returns_newest_valid_date(tmp_path):
    write_messages(
        tmp_path,
        "a",
        [
            _msg(1),
            _msg(2),
            _msg(3),
        ],
    )

    assert latest_message_date(tmp_path, "a") == "2026-05-01T00:00:00Z"


def test_latest_message_date_ignores_empty_dates(tmp_path):
    write_messages(tmp_path, "a", [_msg(1), _msg(2)])
    messages = read_messages(tmp_path, "a")
    messages[0].date = ""
    messages[1].date = "2026-05-03T12:00:00+00:00"
    write_messages(tmp_path, "a", messages)

    assert latest_message_date(tmp_path, "a") == "2026-05-03T12:00:00+00:00"
