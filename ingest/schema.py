from __future__ import annotations
from dataclasses import dataclass, asdict
from typing import Optional


def make_id(account: str, provider_msg_id: str) -> str:
    return f"{account}:{provider_msg_id}"


@dataclass
class Message:
    id: str
    account: str
    provider: str          # "gmail" | "graph" | "imap"
    thread_id: str
    from_name: str
    from_email: str
    to: list[str]
    subject: str
    date: str              # ISO-8601 UTC
    snippet: str
    labels: list[str]
    list_unsubscribe: Optional[str]
    has_body: bool
    body: Optional[str]

    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, d: dict) -> "Message":
        return cls(**d)
