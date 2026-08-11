from __future__ import annotations

import argparse
import json
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build

CLIENT_SECRET = "client_secret.json"
TOKENS_DIR = Path("tokens")
SCOPES = [
    "https://www.googleapis.com/auth/gmail.modify",
    "https://www.googleapis.com/auth/gmail.settings.basic",
]

FILTERS = {
    "personal@example.com": [
        {
            "name": "linkedin_bulk",
            "label": "Bulk Read/LinkedIn",
            "query": (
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
            "query": "from:noreply@skool.com",
        },
        {
            "name": "uber_receipts",
            "label": "Bulk Read/Uber Receipts",
            "query": "from:noreply@uber.com",
        },
        {
            "name": "amazon_transactional",
            "label": "Bulk Read/Amazon Transactional",
            "query": (
                "from:(shipment-tracking@amazon.ca OR auto-confirm@amazon.ca OR "
                "order-update@amazon.ca OR return@amazon.ca OR "
                "payments-update@amazon.ca)"
            ),
        },
    ],
    "agent@business.example": [
        {
            "name": "hvac_automation",
            "label": "Bulk Read/HVAC Automation",
            "query": (
                'from:sales@client.example '
                'subject:("Customer Email Received" OR "Your HVAC Ontario Quote")'
            ),
        },
    ],
}


def filter_creds(account: str) -> Credentials:
    token_path = TOKENS_DIR / f"filter-{account}.json"
    creds: Credentials | None = None
    if token_path.exists():
        creds = Credentials.from_authorized_user_file(str(token_path), SCOPES)
        if not set(SCOPES).issubset(set(creds.scopes or [])):
            creds = None

    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            flow = InstalledAppFlow.from_client_secrets_file(CLIENT_SECRET, SCOPES)
            creds = flow.run_local_server(
                port=0,
                login_hint=account,
                prompt="consent",
            )
        TOKENS_DIR.mkdir(exist_ok=True)
        token_path.write_text(creds.to_json())
    return creds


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


def existing_filters(service) -> list[dict]:
    resp = service.users().settings().filters().list(userId="me").execute(num_retries=2)
    return resp.get("filter", [])


def has_filter(filters: list[dict], query: str, label_id: str) -> bool:
    for item in filters:
        criteria = item.get("criteria", {})
        action = item.get("action", {})
        if criteria.get("query") != query:
            continue
        if label_id not in action.get("addLabelIds", []):
            continue
        if "UNREAD" not in action.get("removeLabelIds", []):
            continue
        return True
    return False


def create_filter(service, query: str, label_id: str) -> dict:
    body = {
        "criteria": {"query": query},
        "action": {
            "addLabelIds": [label_id],
            "removeLabelIds": ["UNREAD"],
        },
    }
    return (
        service.users()
        .settings()
        .filters()
        .create(userId="me", body=body)
        .execute(num_retries=2)
    )


def selected_filters(accounts: list[str], only: set[str] | None) -> dict[str, list[dict]]:
    selected: dict[str, list[dict]] = {}
    for account in accounts:
        filters = FILTERS.get(account)
        if not filters:
            raise SystemExit(f"No filters configured for {account}")
        selected[account] = [item for item in filters if not only or item["name"] in only]
        if not selected[account]:
            raise SystemExit(f"No selected filters for {account}")
    return selected


def run(accounts: list[str], only: set[str] | None) -> dict:
    result = {"accounts": {}}
    for account, items in selected_filters(accounts, only).items():
        service = build("gmail", "v1", credentials=filter_creds(account))
        filters = existing_filters(service)
        account_result = []
        for item in items:
            label_id = ensure_label(service, item["label"])
            if has_filter(filters, item["query"], label_id):
                status = "already_exists"
                filter_id = None
            else:
                created = create_filter(service, item["query"], label_id)
                filters.append(created)
                status = "created"
                filter_id = created.get("id")
            account_result.append(
                {
                    "name": item["name"],
                    "status": status,
                    "filter_id": filter_id,
                    "label": item["label"],
                    "query": item["query"],
                    "action": {
                        "addLabel": item["label"],
                        "removeLabelIds": ["UNREAD"],
                    },
                }
            )
        result["accounts"][account] = account_result
    return result


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Create approved Gmail filters that label and mark mail read."
    )
    parser.add_argument(
        "--account",
        action="append",
        choices=sorted(FILTERS),
        help="Account to process. Can be repeated. Defaults to all configured accounts.",
    )
    parser.add_argument(
        "--only",
        action="append",
        help="Create one configured filter name. Can be repeated.",
    )
    args = parser.parse_args()

    result = run(
        accounts=args.account or list(FILTERS),
        only=set(args.only) if args.only else None,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
