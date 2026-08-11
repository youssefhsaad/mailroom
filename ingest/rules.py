"""Tier-1.5 recurring-sender rules.

Applied after the Tier-1 junk sweep (junk.py) and before LLM triage. Maps known
recurring senders to a bucket so they auto-sort on every pull. Edit these sets as
new recurring senders show up — they are deliberately plain data, not code.

Returns (bucket, priority, reason) or None if no rule matches (= a genuine message
that still needs real triage).
"""
from __future__ import annotations
import re

# n8n / workflow automation FAILURE notifications — operational log noise, not to-dos.
# e.g. "❗ HVAC Ontario Automation failed at Supabase - Insert Call1 (Exec 1311)".
AUTOMATION_ERROR_RE = re.compile(
    r"^\s*❗|failed at .*(exec|supabase|refresh token|google sheet|jobber|agentid|auth code|token validity)",
    re.I,
)

# Test-flow traffic from the agent experiments — bucket as junk.
TEST_FLOW_SENDERS = {"agent@business.example"}
TEST_FLOW_DOMAINS = {"client.example"}

# Shopping / food / app / property notices — bucket as junk ("rest" per user).
NOTICE_SENDERS = {
    "shipment-tracking@amazon.ca", "auto-confirm@amazon.ca", "orders@amazon.ca",
    "orders@instacart.com", "orders@skipthedishes.com",
}
NOTICE_DOMAINS = {
    "buildinglink.com", "instacart.com", "skipthedishes.com", "mariosbakery.ca",
    "email.apple.com", "members.netflix.com", "uber.com",
}

# Financial / bills — keep visible as low-priority FYI.
FINANCIAL_DOMAINS = {
    "email.hsbc.ae", "proxydocs.com", "payments.interac.ca", "intl.paypal.com",
}
FINANCIAL_SUBSTRINGS = ("invoice+statements", "@stripe.com")


def classify_sender(from_email: str) -> tuple[str, str, str] | None:
    e = (from_email or "").lower()
    domain = e.split("@")[-1] if "@" in e else ""
    if e in TEST_FLOW_SENDERS or domain in TEST_FLOW_DOMAINS:
        return ("junk", "low", "test-flow")
    if e in NOTICE_SENDERS or domain in NOTICE_DOMAINS:
        return ("junk", "low", "shopping-notice")
    if domain in FINANCIAL_DOMAINS or any(s in e for s in FINANCIAL_SUBSTRINGS):
        return ("fyi", "low", "financial")
    return None


def classify_subject(subject: str) -> tuple[str, str, str] | None:
    if subject and AUTOMATION_ERROR_RE.search(subject):
        return ("junk", "low", "automation-error")
    return None


def classify_message(from_email: str, subject: str) -> tuple[str, str, str] | None:
    return classify_sender(from_email) or classify_subject(subject)
