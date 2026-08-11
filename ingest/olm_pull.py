"""Ingest a university Outlook-for-Mac .olm export into the cache.

An .olm is a zip of OPF-format message XML files under
Accounts/<acct>/com.microsoft.__Messages/<Folder>/message_NNNNN.xml. We read the
Inbox (received mail) by default and map each into the normalized Message, tagged
as the university account so attribution is correct. Used because the university blocks every
API path for this account.
"""
from __future__ import annotations
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
from ingest.schema import Message, make_id
from ingest.cache import write_messages

ACCOUNT = "you@university.edu"


def _text(el: ET.Element, tag: str) -> str:
    c = el.find(tag)
    return (c.text or "").strip() if c is not None else ""


def parse_email(raw: bytes, account: str = ACCOUNT, fallback_id: str = "") -> Message | None:
    root = ET.fromstring(raw)               # <emails><email>...</email></emails>
    e = root.find("email")
    if e is None:
        return None

    from_name = from_addr = ""
    fa = e.find("OPFMessageCopyFromAddresses")
    if fa is not None:
        ea = fa.find("emailAddress")
        if ea is not None:
            from_addr = ea.get("OPFContactEmailAddressAddress", "")
            from_name = ea.get("OPFContactEmailAddressName", "")

    to = []
    ta = e.find("OPFMessageCopyToAddresses")
    if ta is not None:
        for ea in ta.findall("emailAddress"):
            a = ea.get("OPFContactEmailAddressAddress")
            if a:
                to.append(a)

    msgid = _text(e, "OPFMessageCopyMessageID") or _text(e, "OPFMessageCopyExchangeConversationId") or fallback_id
    thread = _text(e, "OPFMessageCopyExchangeConversationId") or msgid
    return Message(
        id=make_id(account, msgid),
        account=account,
        provider="olm",
        thread_id=thread,
        from_name=from_name,
        from_email=from_addr,
        to=to,
        subject=_text(e, "OPFMessageCopySubject"),
        date=_text(e, "OPFMessageCopyReceivedTime"),
        snippet=_text(e, "OPFMessageCopyPreview")[:300],
        labels=[],
        list_unsubscribe=None,   # OLM doesn't expose the raw header
        has_body=False,
        body=None,
    )


def pull(olm_path: Path, base: Path, account: str = ACCOUNT,
         folders: tuple[str, ...] = ("Inbox",)) -> int:
    batch = []
    with zipfile.ZipFile(olm_path) as z:
        for name in z.namelist():
            if not name.endswith(".xml") or "message_" not in name:
                continue
            if not any(f"/{folder}/" in name for folder in folders):
                continue
            try:
                msg = parse_email(z.read(name), account, fallback_id=name)
            except ET.ParseError:
                continue
            if msg and msg.from_email:
                batch.append(msg)
    write_messages(base, account, batch)
    return len(batch)


def main() -> None:
    olm = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("mail_export.olm")
    n = pull(olm, Path("."))
    print(f"ingested {n} messages from {olm} for {ACCOUNT}")


if __name__ == "__main__":
    main()
