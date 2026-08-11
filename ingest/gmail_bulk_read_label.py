from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Iterable

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build

from ingest.gmail_pull import _creds as readonly_creds

CLIENT_SECRET = "client_secret.json"
CLEANUP_SCOPE = "https://www.googleapis.com/auth/gmail.modify"
CLEANUP_SCOPES = [CLEANUP_SCOPE]
TOKENS_DIR = Path("tokens")

JOBS = {
    "personal@example.com": [
        {
            "name": "linkedin_bulk",
            "label": "Bulk Read/LinkedIn",
            "query": (
                "in:inbox is:unread "
                "from:(jobalerts-noreply@linkedin.com OR "
                "newsletters-noreply@linkedin.com OR "
                "messages-noreply@linkedin.com OR "
                "updates-noreply@linkedin.com OR "
                "editors-noreply@linkedin.com)"
            ),
        },
        {
            "name": "skool",
            "label": "Bulk Read/Skool",
            "query": "in:inbox is:unread from:noreply@skool.com",
        },
        {
            "name": "uber_receipts",
            "label": "Bulk Read/Uber Receipts",
            "query": "in:inbox is:unread from:noreply@uber.com",
        },
        {
            "name": "amazon_transactional",
            "label": "Bulk Read/Amazon Transactional",
            "query": (
                "in:inbox is:unread "
                "from:(shipment-tracking@amazon.ca OR auto-confirm@amazon.ca OR "
                "order-update@amazon.ca OR return@amazon.ca OR "
                "payments-update@amazon.ca)"
            ),
        },
        {
            "name": "finance_billing",
            "label": "Bulk Read/Finance Billing",
            "query": (
                "in:inbox is:unread "
                "from:(catch@payments.interac.ca OR notify@payments.interac.ca OR "
                "info@email.hsbc.ae OR information@uaeservice.hsbc.com OR "
                "payments-noreply@google.com OR ebill@bell.ca)"
            ),
        },
        {
            "name": "pizza_hut",
            "label": "Bulk Read/Pizza Hut",
            "query": (
                "in:inbox is:unread "
                "from:(pizzahut@uae.pizzahut.me OR "
                "pizzahut@mails.egypt.pizzahut.me)"
            ),
        },
        {
            "name": "poshmark",
            "label": "Bulk Read/Poshmark",
            "query": "in:inbox is:unread from:poshmark.com",
        },
        {
            "name": "hellofresh",
            "label": "Bulk Read/HelloFresh",
            "query": "in:inbox is:unread hellofresh",
        },
        {
            "name": "metro",
            "label": "Bulk Read/Metro",
            "query": "in:inbox is:unread metro",
        },
        {
            "name": "buildinglink",
            "label": "Bulk Read/BuildingLink",
            "query": "in:inbox is:unread buildinglink",
        },
    ],
    "agent@business.example": [
        {
            "name": "hvac_customer_received",
            "label": "Bulk Read/HVAC Automation",
            "query": (
                'in:inbox is:unread from:sales@client.example '
                'subject:"Customer Email Received"'
            ),
        },
        {
            "name": "hvac_quotes",
            "label": "Bulk Read/HVAC Automation",
            "query": (
                'in:inbox is:unread from:sales@client.example '
                'subject:"Your HVAC Ontario Quote"'
            ),
        },
    ],
}


def cleanup_creds(account: str) -> Credentials:
    token_path = TOKENS_DIR / f"cleanup-{account}.json"
    creds: Credentials | None = None
    if token_path.exists():
        creds = Credentials.from_authorized_user_file(str(token_path), CLEANUP_SCOPES)
        if CLEANUP_SCOPE not in set(creds.scopes or []):
            creds = None

    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            flow = InstalledAppFlow.from_client_secrets_file(
                CLIENT_SECRET, CLEANUP_SCOPES
            )
            creds = flow.run_local_server(
                port=0,
                login_hint=account,
                prompt="consent",
            )
        TOKENS_DIR.mkdir(exist_ok=True)
        token_path.write_text(creds.to_json())
    return creds


def service_for(account: str, apply: bool):
    creds = cleanup_creds(account) if apply else readonly_creds(account)
    return build("gmail", "v1", credentials=creds)


def list_ids(service, query: str, limit: int | None = None) -> list[str]:
    ids: list[str] = []
    req = service.users().messages().list(
        userId="me",
        q=query,
        maxResults=min(limit or 500, 500),
        includeSpamTrash=False,
        fields="messages/id,nextPageToken",
    )
    while req is not None:
        resp = req.execute(num_retries=2)
        ids.extend(m["id"] for m in resp.get("messages", []))
        if limit and len(ids) >= limit:
            return ids[:limit]
        req = service.users().messages().list_next(req, resp)
    return ids


def chunks(values: list[str], size: int) -> Iterable[list[str]]:
    for i in range(0, len(values), size):
        yield values[i : i + size]


def ensure_label(service, label_name: str) -> str:
    resp = service.users().labels().list(userId="me").execute(num_retries=2)
    for label in resp.get("labels", []):
        if label.get("name") == label_name:
            return label["id"]

    created = (
        service.users()
        .labels()
        .create(
            userId="me",
            body={
                "name": label_name,
                "labelListVisibility": "labelShow",
                "messageListVisibility": "show",
            },
        )
        .execute(num_retries=2)
    )
    return created["id"]


def selected_jobs(accounts: list[str], only: set[str] | None) -> dict[str, list[dict]]:
    selected: dict[str, list[dict]] = {}
    for account in accounts:
        jobs = JOBS.get(account)
        if not jobs:
            raise SystemExit(f"No cleanup jobs configured for {account}")
        selected[account] = [job for job in jobs if not only or job["name"] in only]
        if not selected[account]:
            raise SystemExit(f"No selected jobs for {account}")
    return selected


def run(apply: bool, accounts: list[str], only: set[str] | None, limit: int | None) -> dict:
    result = {"apply": apply, "accounts": {}}
    for account, jobs in selected_jobs(accounts, only).items():
        service = service_for(account, apply)
        account_result = []
        for job in jobs:
            ids = list_ids(service, job["query"], limit=limit)
            entry = {
                "job": job["name"],
                "label": job["label"],
                "query": job["query"],
                "matched": len(ids),
                "modified": 0,
            }
            if apply and ids:
                label_id = ensure_label(service, job["label"])
                for batch in chunks(ids, 1000):
                    (
                        service.users()
                        .messages()
                        .batchModify(
                            userId="me",
                            body={
                                "ids": batch,
                                "addLabelIds": [label_id],
                                "removeLabelIds": ["UNREAD"],
                            },
                        )
                        .execute(num_retries=2)
                    )
                    entry["modified"] += len(batch)
            account_result.append(entry)
        result["accounts"][account] = account_result
    return result


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Label selected unread Gmail piles and mark them read."
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Mutate Gmail. Without this flag, only counts selected messages.",
    )
    parser.add_argument(
        "--account",
        action="append",
        choices=sorted(JOBS),
        help="Account to process. Can be repeated. Defaults to all configured accounts.",
    )
    parser.add_argument(
        "--only",
        action="append",
        help="Run one configured job name. Can be repeated.",
    )
    parser.add_argument(
        "--limit",
        type=int,
        help="Limit matches per job, useful for testing.",
    )
    args = parser.parse_args()

    accounts = args.account or list(JOBS)
    result = run(
        apply=args.apply,
        accounts=accounts,
        only=set(args.only) if args.only else None,
        limit=args.limit,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
