from __future__ import annotations
import re
from ingest.schema import Message

_NOREPLY = re.compile(r"(no[-\s]?reply|do[-\s]?not[-\s]?reply|newsletter|mailer|notifications?|bounce)", re.I)


def classify_junk(msg: Message, junk_domains: set[str] | None = None) -> tuple[bool, str | None]:
    junk_domains = junk_domains or set()
    if msg.list_unsubscribe:
        return True, "list-unsubscribe"
    local = msg.from_email.split("@", 1)[0] if "@" in msg.from_email else msg.from_email
    if _NOREPLY.search(local) or _NOREPLY.search(msg.from_name):
        return True, "no-reply-sender"
    domain = msg.from_email.split("@", 1)[1].lower() if "@" in msg.from_email else ""
    if domain in junk_domains:
        return True, "junk-domain"
    return False, None
