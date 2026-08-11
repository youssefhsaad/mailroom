"""Tier-2 triage support: export the unsorted human messages into balanced chunks
for parallel classification, and merge the classifications back into triage.json.

Classification itself is done by LLM agents (one per chunk); this module is the
deterministic IO around them.
"""
from __future__ import annotations
import json
from pathlib import Path
from ingest.cache import read_messages
from ingest.junk import classify_junk
from ingest.rules import classify_message


def collect_unsorted(base: Path, accounts: list[str]) -> list:
    out = []
    for account in accounts:
        for m in read_messages(base, account):
            if classify_junk(m)[0] or classify_message(m.from_email, m.subject):
                continue
            out.append(m)
    return out


def export_chunks(base: Path, accounts: list[str], out_dir: Path, n_chunks: int = 5) -> list[Path]:
    items = collect_unsorted(base, accounts)
    recs = [{
        "id": m.id,
        "account": m.account,
        "sender": f"{m.from_name} <{m.from_email}>".strip(),
        "subject": m.subject,
        "snippet": (m.snippet or "")[:300],
        "date": m.date,
    } for m in items]
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    chunks: list[list] = [[] for _ in range(n_chunks)]
    for i, r in enumerate(recs):          # round-robin keeps chunks balanced
        chunks[i % n_chunks].append(r)
    paths = []
    for i, c in enumerate(chunks):
        p = out_dir / f"chunk_{i:02d}.json"
        p.write_text(json.dumps(c, indent=2))
        paths.append(p)
    return paths


def apply_classifications(triage_path: Path, class_paths: list[Path]) -> int:
    triage = json.loads(Path(triage_path).read_text())
    cls = {}
    for p in class_paths:
        for rec in json.loads(Path(p).read_text()):
            cls[rec["id"]] = rec
    n = 0
    for it in triage["items"]:
        # Hard rules (junk sweeps) are authoritative — never let an LLM
        # classification un-junk a message the rules already filtered.
        if it["bucket"] == "junk":
            continue
        c = cls.get(it["id"])
        if c:
            it["bucket"] = c["bucket"]
            it["priority"] = c["priority"]
            it["suggested_action"] = c.get("suggested_action", "")
            n += 1
    Path(triage_path).write_text(json.dumps(triage, indent=2))
    return n
