# Triage — inbox operations dashboard

A calm, local-first console for working through triaged email. It reads the
canonical triage file at `../triage.json`, seeds it into a local SQLite
database, and lets you sort, filter, and clear items. Your work (done /
dismissed / re-bucketed) persists across reloads and is **never** overwritten
when you resync from JSON.

Built with **Next.js (App Router) + TypeScript**, **SQLite via
better-sqlite3**, and **Tailwind CSS**. No cloud services — everything runs on
your machine.

## Run it (development)

```bash
cd dashboard
npm install
npm run dev
```

Open http://localhost:3000.

On first launch the app creates `dashboard/triage.db` and seeds it from
`../triage.json`. The home page renders items grouped by bucket.

## Build / production

```bash
npm run build   # must succeed with no errors
npm start        # serves the production build on :3000
```

## Run it (Docker, optional one-command)

The Docker image mounts the parent directory so it can read `triage.json` and
keep `triage.db` on the host.

```bash
cd dashboard
docker build -t triage-dashboard .
docker run --rm -p 3000:3000 \
  -v "$(pwd)/..":/data \
  -e TRIAGE_JSON_PATH=/data/triage.json \
  -e TRIAGE_DB_PATH=/data/dashboard/triage.db \
  triage-dashboard
```

Then open http://localhost:3000.

## How it works

### Data flow
- `src/lib/db.ts` owns the SQLite connection, schema, seeding, and queries.
  It runs **server-side only** (better-sqlite3 is a native module).
- On first run (empty DB) it auto-seeds from `triage.json`. The header's
  **Resync from JSON** button (or `POST /api/reseed`) refreshes on demand.
- **User-owned fields survive reseed.** Reseed upserts items by `id` and
  refreshes `summary`, `sender`, `date`, `suggested_action`, and
  `message_refs` from JSON. It **never** overwrites the user-owned fields:
  - `status` — never touched by reseed.
  - `tags`, `note` — never touched by reseed.
  - `bucket` — refreshed from JSON *unless* the user re-bucketed it (tracked
    via `bucket_changed`).
  - `priority` — refreshed from JSON *unless* the user changed it (tracked
    via `priority_changed`).

### Views
- **Board** — items grouped by bucket in order: Replies owed (respond),
  To-dos (action), Waiting on, FYI, Unsorted, Junk (hidden behind a toggle).
  High-priority items float to the top of each bucket with a clear accent;
  med is neutral, low is muted.
- **Replies owed** — pulled-out list of `respond` + open, priority-sorted.
- **To-dos** — pulled-out list of `action` + open, priority-sorted.

### Filters
Free-text search (sender / subject / summary / **tags / note**), bucket,
priority, account, **tags (multi-select)**, and a **time range** (presets
All / 24h / 7d / 30d / 90d, or a custom from/to date). A **sort** control
(Priority order / Newest / Oldest) is provided; date sorts still keep
high-priority items visually surfaced. Toggles show closed (done/dismissed)
and junk items.

The **bucket count chips** in the header are clickable: a chip sets the bucket
filter, clicking the active chip clears it, and the "High open" chip filters
to high priority. Chips and the FilterBar's bucket control share one source of
truth (`filters`), so they always agree; the active chip shows a filled state.

### Organise
Each item shows its message date/time and supports inline **tags**
(add/remove) and a free-text **note**. Both are user-owned and survive reseed,
and both are searchable.

### Reading view (full message body)
Clicking an item's subject or its **Read** button opens a side drawer showing
the full message body, fetched on demand from `../bodies.json` (kept out of the
item-list response, which would be too large). The drawer header repeats the
subject, sender, account, date, bucket/priority, tags and note, and keeps the
per-item actions (done / dismiss / re-bucket / tag / note) available.

- **Security:** email HTML is rendered in a **fully sandboxed iframe**
  (`sandbox=""` — no scripts, no same-origin, no forms) via `srcDoc`, with a
  restrictive `Content-Security-Policy` and `referrerpolicy="no-referrer"`.
  Email content can never execute scripts.
- **Privacy:** a **"Load remote images"** toggle (default **off**) gates remote
  subresources through the CSP; with it off only `self`/`data:` images load.
- Text-only bodies render as preformatted, wrapped text.
- If `bodies.json` has no entry for the id yet (the background job hasn't
  reached it), the drawer shows **"Body not fetched yet — try Resync"** with a
  "Check again" button. An entry that exists but is still empty is treated the
  same way.

### Per-item actions (persisted)
Mark done, dismiss, reopen, re-bucket via the dropdown, change priority, add
or remove tags, and edit a note. Closed items are hidden by default; toggle
"Show closed" to see them.

## Stable JSON API (Next.js route handlers)

The browser talks to these; `better-sqlite3` runs server-side only. They are
stable enough for an external agent to query and organise items
programmatically.

### `GET /api/items`
Returns `{ "items": [...], "stats": {...} }`. Each item includes **all**
fields: `id`, `account`, `sender`, `thread_subject`, `summary`, `bucket`,
`priority`, `suggested_action`, `message_refs`, `status`, `date`, `tags`,
`note`.

Query parameters (all optional, combine with AND):

| Param | Values | Meaning |
| --- | --- | --- |
| `bucket` | `respond`/`action`/`waiting`/`fyi`/`unsorted`/`junk` | exact bucket |
| `priority` | `high`/`med`/`low` | exact priority |
| `account` | email address | exact account |
| `status` | `open`/`done`/`dismissed` | exact status (also implies closed are included) |
| `q` | text | case-insensitive match over sender / subject / summary / tags / note |
| `tag` | string (repeatable: `&tag=a&tag=b`) | item must have **all** listed tags |
| `since` | ISO date/datetime | items with `date >= since` (empty-date items excluded) |
| `until` | ISO date/datetime | items with `date <= until` |
| `sort` | `newest`/`oldest` | sort by `date` (priority still surfaced first) |
| `includeJunk` | `1` | include the `junk` bucket (hidden by default) |
| `includeClosed` | `1` | include done/dismissed (hidden by default) |

Items with an empty `date` appear only when no `since`/`until` is set.

```bash
# Items received in a date range
curl "http://localhost:3000/api/items?since=2026-06-06T00:00:00&until=2026-06-07T23:59:59"

# All open items tagged both "finance" and "q3-review", newest first
curl "http://localhost:3000/api/items?tag=finance&tag=q3-review&sort=newest"
```

### `PATCH /api/items`
Partial update of one item. Body: `{ "id", "status"?, "bucket"?, "priority"?,
"tags"?, "note"? }`. Only the provided fields change. Enums are validated:
**400** on invalid input (bad enum, malformed JSON, missing `id`, non-array
`tags`, non-string `note`); **404** on unknown `id`. Returns
`{ "item": <updated item> }`.

```bash
curl -X PATCH http://localhost:3000/api/items \
  -H 'content-type: application/json' \
  -d '{"id":"<id>","tags":["finance"],"note":"Follow up Friday","priority":"high"}'
```

### `POST /api/reseed`
Re-seed from `../triage.json`, preserving all user-owned fields (see
"User-owned fields survive reseed" above). Returns
`{ "ok": true, "seeded": <count>, "stats": {...} }`.

### `GET /api/body?id=<item_id>`
Read one message body on demand from `../bodies.json` (which a background job
populates over time, so it may be partial). The file is read fresh per request
(cached by file signature, with a forced re-read on a miss so newly-appended
entries are seen). Returns:

- **400** if `id` is missing.
- **404** if the id is not present in `bodies.json`.
- **200** `{ "id", "text", "html", "empty" }` otherwise. `empty` is `true` when
  the entry exists but has no content yet — the UI treats this the same as
  "not fetched yet".

```bash
curl "http://localhost:3000/api/body?id=<id>"
```

Body HTML is only ever rendered in a sandboxed iframe (see "Reading view")
— this endpoint returns the raw stored content unchanged.

## Voice mode

The **Voice** tab adds a hands-off triage loop for open, non-junk emails. It
uses the OpenAI Realtime API through browser WebRTC:

- `POST /api/voice/session` runs server-side and mints a short-lived Realtime
  client secret. The real `OPENAI_API_KEY` is never sent to the browser.
- The browser uses the returned secret to connect to
  `https://api.openai.com/v1/realtime/calls` with WebRTC SDP.
- Realtime function calls execute in the browser against existing local APIs:
  `PATCH /api/items` and `GET /api/body`.

Required env var:

| Env var | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Server-side key used by `/api/voice/session` |
| `OPENAI_SAFETY_IDENTIFIER` | Optional stable local safety identifier; defaults to `local-email-triage` |

Run with:

```bash
cd dashboard
OPENAI_API_KEY="$OPENAI_API_KEY" npm run dev
```

The text-command input in the Voice tab exercises the same tool path without
microphone audio. Supported commands include `next`, `read full`, `done`,
`dismiss`, `priority high`, `bucket action`, `tag finance`, and
`note call them Friday`.

## Configuration
| Env var | Default | Purpose |
| --- | --- | --- |
| `TRIAGE_JSON_PATH` | `../triage.json` | Source triage file |
| `TRIAGE_DB_PATH` | `./triage.db` | SQLite database location |
| `BODIES_JSON_PATH` | `../bodies.json` | Full message bodies (job-populated) |

## Project structure
```
dashboard/
  src/
    app/
      layout.tsx            # fonts (Fraunces / Public Sans / JetBrains Mono) + shell
      page.tsx              # server component: seeds DB, passes initial data
      globals.css           # theme, paper texture, animations
      api/
        items/route.ts      # GET (filters/sort) + PATCH (status/bucket/priority/tags/note)
        reseed/route.ts     # POST reseed-from-json
        body/route.ts       # GET full message body on demand (from bodies.json)
    components/
      Dashboard.tsx         # client shell: tabs, filters, optimistic updates, reading view
      HeaderStats.tsx       # header counts + clickable filter chips + resync
      FilterBar.tsx         # search + selects + toggles
      Tabs.tsx              # Board / Replies / To-dos
      BucketSection.tsx     # collapsible bucket group
      ListView.tsx          # pulled-out list views
      ItemCard.tsx          # single item with actions + Read affordance
      ReadingView.tsx       # side drawer: sandboxed-iframe body reader
      Badges.tsx            # priority + pills
    lib/
      types.ts              # strict domain types (no `any`)
      db.ts                 # SQLite layer (server-only)
      bodies.ts             # bodies.json reader (server-only, fresh-per-request)
      api.ts                # client fetch helpers
      format.ts             # sender parsing, time, colors
  Dockerfile
  README.md
```

## Notes & limitations
- `triage.db` is git-ignored — it's local user state.
- The pulled-out **Replies owed** / **To-dos** tabs always show open items in
  their bucket regardless of the closed/junk toggles, by design.
- `npm run build` is verified to pass with no errors. Next.js 16 uses
  Turbopack and removed the built-in `next lint`; the `lint` script is left as
  a placeholder for a future ESLint setup.
