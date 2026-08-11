"""Automated Microsoft Graph pull with a persisted token cache + retry.

First run per account does a device-code login; the token cache is saved to
tokens/graph_<account>.json so later runs acquire tokens silently (unattended).
Mirrors gmail_pull.py for the Google side.
"""
from __future__ import annotations
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
import msal
import requests
from ingest.adapters.graph import from_graph
from ingest.cache import write_messages

AUTHORITY = "https://login.microsoftonline.com/common"
SCOPES = ["Mail.Read"]
GRAPH = "https://graph.microsoft.com/v1.0"
SELECT = "id,conversationId,subject,receivedDateTime,bodyPreview,from,toRecipients,internetMessageHeaders"
TOKENS_DIR = Path("tokens")


def _normalise_graph_since(since: str) -> str:
    return since.replace("+00:00", "Z")


def _messages_url(since: str | None, window_days: int = 120) -> str:
    if since:
        filter_expr = f"receivedDateTime gt {_normalise_graph_since(since)}"
    else:
        lower_bound = (
            datetime.now(timezone.utc) - timedelta(days=window_days)
        ).strftime("%Y-%m-%dT%H:%M:%SZ")
        filter_expr = f"receivedDateTime ge {lower_bound}"

    return (
        f"{GRAPH}/me/messages?$select={SELECT}"
        f"&$filter={filter_expr}&$top=50&$orderby=receivedDateTime desc"
    )


def _token(client_id: str, account: str) -> str:
    cache_path = TOKENS_DIR / f"graph_{account}.json"
    cache = msal.SerializableTokenCache()
    if cache_path.exists():
        cache.deserialize(cache_path.read_text())
    app = msal.PublicClientApplication(client_id, authority=AUTHORITY, token_cache=cache)

    result = None
    accounts = app.get_accounts()
    if accounts:
        result = app.acquire_token_silent(SCOPES, account=accounts[0])
    if not result:
        flow = app.initiate_device_flow(scopes=SCOPES)
        if "user_code" not in flow:
            raise RuntimeError(f"device flow failed: {flow}")
        print(flow["message"], flush=True)  # URL + code, unbuffered
        result = app.acquire_token_by_device_flow(flow)
    if "access_token" not in result:
        raise RuntimeError(f"auth failed: {result.get('error_description')}")

    if cache.has_state_changed:
        TOKENS_DIR.mkdir(exist_ok=True)
        cache_path.write_text(cache.serialize())
    return result["access_token"]


def _get(url: str, headers: dict, retries: int = 5) -> dict:
    for attempt in range(retries):
        try:
            resp = requests.get(url, headers=headers, timeout=60)
            resp.raise_for_status()
            return resp.json()
        except (requests.ConnectionError, requests.Timeout, requests.HTTPError) as e:
            status = getattr(getattr(e, "response", None), "status_code", None)
            # retry transient network errors and 429/5xx; re-raise the rest
            if attempt == retries - 1 or (status is not None and status < 500 and status != 429):
                raise
            time.sleep(2 ** attempt)
    raise RuntimeError("unreachable")


def pull(
    account: str,
    client_id: str,
    base: Path,
    window_days: int = 120,
    since: str | None = None,
) -> int:
    token = _token(client_id, account)
    url = _messages_url(since, window_days)
    headers = {"Authorization": f"Bearer {token}"}
    count = 0
    while url:
        data = _get(url, headers)
        batch = [from_graph(raw, account) for raw in data.get("value", [])]
        write_messages(base, account, batch)
        count += len(batch)
        print(f"  ...{count} so far", flush=True)
        url = data.get("@odata.nextLink")
    return count


def main() -> None:
    account = sys.argv[1]
    client_id = os.environ["GRAPH_CLIENT_ID"]
    n = pull(account, client_id, Path("."))
    print(f"pulled {n} messages for {account}", flush=True)


if __name__ == "__main__":
    main()
