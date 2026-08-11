from ingest.schema import Message
from ingest.junk import classify_junk


def _msg(**kw):
    base = dict(id="a:1", account="a", provider="gmail", thread_id="t",
                from_name="N", from_email="n@x.com", to=[], subject="s",
                date="2026-05-01T00:00:00Z", snippet="", labels=[],
                list_unsubscribe=None, has_body=False, body=None)
    base.update(kw)
    return Message(**base)


def test_list_unsubscribe_is_junk():
    is_junk, reason = classify_junk(_msg(list_unsubscribe="<mailto:u@x.com>"))
    assert is_junk is True
    assert reason == "list-unsubscribe"


def test_noreply_sender_is_junk():
    is_junk, reason = classify_junk(_msg(from_email="no-reply@service.com"))
    assert is_junk is True
    assert reason == "no-reply-sender"


def test_noreply_display_name_is_junk():
    is_junk, reason = classify_junk(_msg(from_name="No Reply", from_email="info@service.com"))
    assert is_junk is True
    assert reason == "no-reply-sender"


def test_junk_domain_is_junk():
    is_junk, reason = classify_junk(_msg(from_email="x@mailchimpapp.net"),
                                    junk_domains={"mailchimpapp.net"})
    assert is_junk is True
    assert reason == "junk-domain"


def test_normal_human_is_not_junk():
    is_junk, reason = classify_junk(_msg(from_email="jane@gmail.com"))
    assert is_junk is False
    assert reason is None
