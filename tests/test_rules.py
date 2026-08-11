from ingest.rules import classify_sender, classify_subject, classify_message


def test_test_flow_sender_and_domain():
    assert classify_sender("agent@business.example") == ("junk", "low", "test-flow")
    assert classify_sender("sales@client.example") == ("junk", "low", "test-flow")


def test_shopping_notice():
    assert classify_sender("notify@buildinglink.com") == ("junk", "low", "shopping-notice")
    assert classify_sender("shipment-tracking@amazon.ca") == ("junk", "low", "shopping-notice")


def test_financial_is_fyi():
    assert classify_sender("notify@payments.interac.ca") == ("fyi", "low", "financial")
    assert classify_sender("invoice+statements+acct_1@stripe.com") == ("fyi", "low", "financial")


def test_unknown_sender_returns_none():
    assert classify_sender("jane@orasis-capital.com") is None
    assert classify_sender("") is None


def test_automation_error_subject_is_junk():
    assert classify_subject("❗ HVAC Ontario Automation failed at Supabase - Insert Call1 (Exec 1311)") \
        == ("junk", "low", "automation-error")
    assert classify_subject("retell_call_supabase failed at HTTP - Refresh Token - Chat") \
        == ("junk", "low", "automation-error")
    assert classify_subject("Re: Performance Prompts") is None


def test_classify_message_combines_sender_and_subject():
    # sender rule wins
    assert classify_message("agent@business.example", "anything") == ("junk", "low", "test-flow")
    # falls through to subject rule
    assert classify_message("you@personal.example", "❗ Automation failed at Supabase (Exec 1)") \
        == ("junk", "low", "automation-error")
    # genuine human message
    assert classify_message("jane@orasis-capital.com", "Re: deck feedback") is None
