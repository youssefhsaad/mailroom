from ingest.olm_pull import parse_email

SAMPLE = b"""<?xml version="1.0" encoding="UTF-8"?>
<emails xml:space="preserve" elementCount="1"><email xml:space="preserve">
<OPFMessageCopyFromAddresses xml:space="preserve"><emailAddress xml:space="preserve" OPFContactEmailAddressAddress="prof@university.edu" OPFContactEmailAddressName="Prof Smith"></emailAddress></OPFMessageCopyFromAddresses>
<OPFMessageCopyToAddresses xml:space="preserve"><emailAddress OPFContactEmailAddressAddress="you@university.edu"></emailAddress></OPFMessageCopyToAddresses>
<OPFMessageCopyExchangeConversationId xml:space="preserve">CONV123</OPFMessageCopyExchangeConversationId>
<OPFMessageCopyMessageID xml:space="preserve">MSG123@university.edu</OPFMessageCopyMessageID>
<OPFMessageCopyReceivedTime xml:space="preserve">2026-05-12T09:30:00</OPFMessageCopyReceivedTime>
<OPFMessageCopySubject xml:space="preserve">Thesis meeting</OPFMessageCopySubject>
<OPFMessageCopyPreview xml:space="preserve">Can we move the meeting?</OPFMessageCopyPreview>
</email></emails>"""


def test_parse_email_maps_fields():
    m = parse_email(SAMPLE)
    assert m.id == "you@university.edu:MSG123@university.edu"
    assert m.provider == "olm"
    assert m.from_name == "Prof Smith"
    assert m.from_email == "prof@university.edu"
    assert m.subject == "Thesis meeting"
    assert m.thread_id == "CONV123"
    assert m.date == "2026-05-12T09:30:00"
    assert m.snippet == "Can we move the meeting?"
    assert m.to == ["you@university.edu"]


def test_parse_email_no_email_element_returns_none():
    assert parse_email(b"<emails></emails>") is None
