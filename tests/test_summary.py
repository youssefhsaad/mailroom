from ingest.schema import Message
from ingest.cache import write_messages
from ingest.summary import summarize


def _msg(i, account, **kw):
    base = dict(id=f"{account}:{i}", account=account, provider="gmail", thread_id="t",
                from_name="N", from_email="n@x.com", to=[], subject=f"s{i}",
                date="2026-05-01T00:00:00Z", snippet="", labels=[],
                list_unsubscribe=None, has_body=False, body=None)
    base.update(kw)
    return Message(**base)


def test_summarize_counts_total_and_junk(tmp_path):
    write_messages(tmp_path, "a", [
        _msg(1, "a", list_unsubscribe="<mailto:u@x.com>"),
        _msg(2, "a", from_email="jane@gmail.com"),
    ])
    rows = summarize(tmp_path, accounts=["a"])
    assert rows["a"]["total"] == 2
    assert rows["a"]["junk"] == 1
    assert rows["a"]["keep"] == 1
