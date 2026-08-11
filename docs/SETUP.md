# Account Setup — One-Time Registrations

To pull all 5 accounts unattended, you register one app per provider, then sign in
once per account. After that, tokens refresh automatically. Secrets (`.env`,
`client_secret.json`, `tokens/`) are gitignored and never leave your machine.

---

## A. Google (covers the 3 Gmail accounts)

**Accounts:** `personal@example.com`, `agent@business.example`, `support@business.example`

1. Go to https://console.cloud.google.com → create a project, name it e.g.
   `email-triage`.
2. **APIs & Services → Library →** search **Gmail API → Enable**.
3. **APIs & Services → OAuth consent screen:**
   - User type: **External** → Create.
   - App name `email-triage`, your email for support + developer contact → Save.
   - **Publishing status → PUBLISH APP → confirm "In production".**
     *(Critical: in "Testing" mode refresh tokens expire after 7 days. Production
     gives non-expiring tokens. You'll see an "unverified app" warning at consent —
     that's expected for a personal tool; click "Advanced → Go to email-triage".)*
4. **APIs & Services → Credentials → Create credentials → OAuth client ID:**
   - Application type: **Desktop app** → Create.
   - **Download JSON.** Save it as `client_secret.json` in the repo root
     (`/path/to/mailroom/client_secret.json`).
5. Tell me it's in place. I'll run, per account:
   ```
   .venv/bin/python -m ingest.gmail_pull <account>
   ```
   A browser opens — **sign in as that exact account** and allow read access.
   Repeat for all three.

**Workspace note:** `support@business.example` is Google Workspace (you own business.example). If the
consent is blocked by an admin policy, go to **admin.google.com → Security → API
controls → App access control** and trust the OAuth client. (Or skip — the other
two still work.)

---

## B. Microsoft (covers the 2 Outlook accounts)

**Accounts:** `you@personal.example`, `you@university.edu`

1. Go to https://entra.microsoft.com → **Applications → App registrations → New
   registration.**
   - Name: `email-triage`.
   - Supported account types: **Accounts in any organizational directory and
     personal Microsoft accounts** (multitenant).
   - Register.
2. **Authentication → Advanced settings → Allow public client flows → Yes** → Save.
   *(Required for the device-code login.)*
3. **API permissions → Add a permission → Microsoft Graph → Delegated permissions
   → add `Mail.Read` and `offline_access`** → Add.
4. **Overview → copy the Application (client) ID.** Put it in `.env`:
   ```
   GRAPH_CLIENT_ID=<that-id>
   ```
5. Tell me. I'll run, per account:
   ```
   .venv/bin/python -m ingest.graph_pull <account>
   ```
   It prints a URL + code — open it, enter the code, sign in as that account, grant
   read. Start with `you@personal.example`.

**UofT note:** `you@university.edu` is a university tenant and will
probably block this app ("Need admin approval"). If so, the automated fallback is
IMAP via an app password — set `UNIVERSITY_APP_PASSWORD` in `.env` and I run
`ingest.imap_pull`. We try Graph first and only fall back if it's blocked.

---

## Where secrets live (all gitignored)

| File | Contains | Provider |
|---|---|---|
| `client_secret.json` | OAuth client (not account creds) | Google |
| `tokens/<account>.json` | Per-account refresh token | Google |
| `.env` → `GRAPH_CLIENT_ID` | App client id | Microsoft |
| `.env` → `UNIVERSITY_APP_PASSWORD` | IMAP app password (only if needed) | Microsoft |

These grant **read-only** mail access and stay on your machine.
