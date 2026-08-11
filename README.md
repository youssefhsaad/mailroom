# MailRoom

Sorts several mailboxes into what needs an answer, what needs a decision, and
what needs nothing.

The problem it was built for was not volume. It was that everything arrived
looking equally urgent, so a message that genuinely needed a person got the same
attention as a receipt. Filters do not help much, because the question is not
what a message *is*, it is what it *requires* from you.

MailRoom pulls from each account, classifies every message by what it actually
asks of the reader, and presents the result on a small dashboard rather than
writing back into the inbox. Something you have already decided about should not
be sitting where you will decide about it again.

## How it works

**Ingest.** Adapters per source, normalising into one message schema:

| Source | Adapter | Notes |
|---|---|---|
| Gmail | `ingest/gmail_*.py` | OAuth, incremental via history IDs |
| Microsoft Graph | `ingest/graph_*.py` | For accounts on Microsoft 365 |
| IMAP | `ingest/imap_pull.py` | Fallback where APIs are unavailable |
| Outlook `.olm` export | `ingest/olm_pull.py` | One-time backfill for archives behind a blocked API |

A local cache sits behind the adapters so re-runs are cheap and classification
can be re-done without re-fetching.

**Triage.** `ingest/rules.py` handles the traffic that does not need a model:
list mail, receipts, notifications, and anything matching a deterministic rule.
What survives goes to a model for tiering. Doing it in that order keeps the cost
proportional to the genuinely ambiguous mail, which is a small fraction of it.

**Dashboard.** A Next.js app reading the local store, grouped by what a message
needs rather than which account it came from.

## Running it

```bash
pip install -r requirements.txt
python -m ingest.incremental_run          # pull and classify
cd dashboard && npm install && npm run dev
```

Credentials are per-provider and never committed. `docs/SETUP.md` covers the
one-time registration for each source; `client_secret.json`, `tokens/` and
`.env` are gitignored and stay on your machine.

## Tests

```bash
pytest
```

Adapter tests run against fixtures in `tests/fixtures/`, so the suite needs no
credentials and touches no live mailbox.

## Scope and honesty

This is a personal tool that I run on my own mail daily, which is the only
reason I trust its classification. It is not a product and it is not
multi-tenant.

The tiering is tuned to how I work. Someone else's definition of "needs an
answer" will differ, and the rules in `ingest/rules.py` are the first place to
change that.

**This repository is a scrubbed copy.** The working version holds live
credentials and real message content. Everything here runs on synthetic
fixtures; addresses and domains in tests and docs are placeholders.

MIT licensed.
