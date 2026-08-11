import path from "node:path";
import fs from "node:fs";
import Database from "better-sqlite3";
import {
  BUCKETS,
  PRIORITIES,
  STATUSES,
  type Bucket,
  type Priority,
  type Status,
  type Sort,
  type RawTriageItem,
  type TriageFile,
  type TriageItem,
  type Meta,
} from "./types";

// --- paths -----------------------------------------------------------------
// The dashboard lives in .../emails/dashboard; triage.json is one level up.
const DASHBOARD_ROOT = process.cwd();
// Built at runtime (not statically resolvable) so the bundler's file tracer
// doesn't try to vacuum up the parent project alongside triage.json.
const DB_PATH =
  process.env.TRIAGE_DB_PATH ?? path.join(DASHBOARD_ROOT, "triage.db");
const TRIAGE_JSON_PATH =
  process.env.TRIAGE_JSON_PATH ??
  path.resolve(DASHBOARD_ROOT, "..", ["triage", "json"].join("."));

// --- singleton connection --------------------------------------------------
let _db: Database.Database | null = null;

function connect(): Database.Database {
  const db = new Database(/* turbopackIgnore: true */ DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id               TEXT PRIMARY KEY,
      account          TEXT NOT NULL DEFAULT '',
      sender           TEXT NOT NULL DEFAULT '',
      thread_subject   TEXT NOT NULL DEFAULT '',
      summary          TEXT NOT NULL DEFAULT '',
      bucket           TEXT NOT NULL DEFAULT 'unsorted',
      priority         TEXT NOT NULL DEFAULT 'low',
      suggested_action TEXT NOT NULL DEFAULT '',
      message_refs     TEXT NOT NULL DEFAULT '[]',
      status           TEXT NOT NULL DEFAULT 'open',
      date             TEXT NOT NULL DEFAULT '',
      tags             TEXT NOT NULL DEFAULT '[]',
      note             TEXT NOT NULL DEFAULT '',
      status_changed   INTEGER NOT NULL DEFAULT 0,
      bucket_changed   INTEGER NOT NULL DEFAULT 0,
      priority_changed INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_items_bucket   ON items(bucket);
    CREATE INDEX IF NOT EXISTS idx_items_status   ON items(status);
    CREATE INDEX IF NOT EXISTS idx_items_account  ON items(account);
    CREATE INDEX IF NOT EXISTS idx_items_priority ON items(priority);

    CREATE TABLE IF NOT EXISTS meta (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  migrate(db);
  return db;
}

/** Add columns introduced after the initial schema, for pre-existing DBs. */
function migrate(db: Database.Database): void {
  const cols = new Set(
    (db.prepare("PRAGMA table_info(items)").all() as { name: string }[]).map(
      (c) => c.name
    )
  );
  if (!cols.has("date")) {
    db.exec("ALTER TABLE items ADD COLUMN date TEXT NOT NULL DEFAULT ''");
  }
  if (!cols.has("tags")) {
    db.exec("ALTER TABLE items ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'");
  }
  if (!cols.has("note")) {
    db.exec("ALTER TABLE items ADD COLUMN note TEXT NOT NULL DEFAULT ''");
  }
  if (!cols.has("priority_changed")) {
    db.exec(
      "ALTER TABLE items ADD COLUMN priority_changed INTEGER NOT NULL DEFAULT 0"
    );
  }
  db.exec("CREATE INDEX IF NOT EXISTS idx_items_date ON items(date)");
}

export function getDb(): Database.Database {
  if (!_db) {
    _db = connect();
    // Seed automatically on first ever run if the DB is empty.
    const count = (
      _db.prepare("SELECT COUNT(*) AS n FROM items").get() as { n: number }
    ).n;
    if (count === 0 && fs.existsSync(TRIAGE_JSON_PATH)) {
      reseedFromJson();
    }
  }
  return _db;
}

// --- normalization ---------------------------------------------------------
function asBucket(value: string | undefined): Bucket {
  return (BUCKETS as readonly string[]).includes(value ?? "")
    ? (value as Bucket)
    : "unsorted";
}

function asPriority(value: string | undefined): Priority {
  return (PRIORITIES as readonly string[]).includes(value ?? "")
    ? (value as Priority)
    : "low";
}

function asStatus(value: string | undefined): Status {
  return (STATUSES as readonly string[]).includes(value ?? "")
    ? (value as Status)
    : "open";
}

interface ItemRow {
  id: string;
  account: string;
  sender: string;
  thread_subject: string;
  summary: string;
  bucket: string;
  priority: string;
  suggested_action: string;
  message_refs: string;
  status: string;
  date: string;
  tags: string;
  note: string;
}

/** Parse a JSON-encoded string[] column, tolerant of bad data. */
function parseStringArray(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    /* fall through */
  }
  return [];
}

/** Normalize an incoming tag list: trim, drop empties, dedupe, cap length. */
export function normalizeTags(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") continue;
    const t = raw.trim().slice(0, 40);
    if (t && !out.includes(t)) out.push(t);
  }
  return out.slice(0, 24);
}

function rowToItem(row: ItemRow): TriageItem {
  return {
    id: row.id,
    account: row.account,
    sender: row.sender,
    thread_subject: row.thread_subject,
    summary: row.summary,
    bucket: asBucket(row.bucket),
    priority: asPriority(row.priority),
    suggested_action: row.suggested_action,
    message_refs: parseStringArray(row.message_refs),
    status: asStatus(row.status),
    date: row.date ?? "",
    tags: parseStringArray(row.tags),
    note: row.note ?? "",
  };
}

// --- reseed ----------------------------------------------------------------
/**
 * Upsert items from triage.json. status is user-owned: never overwritten once
 * the user has changed it (status_changed = 1). bucket is refreshed from JSON
 * unless the user manually re-bucketed it (bucket_changed = 1). tags and note
 * are user-owned and never touched here. summary / sender / date / priority /
 * suggested_action are always refreshed from JSON.
 */
export function reseedFromJson(): { seeded: number; meta: Meta } {
  const db = _db ?? connect();
  _db = db;

  if (!fs.existsSync(TRIAGE_JSON_PATH)) {
    throw new Error(`triage.json not found at ${TRIAGE_JSON_PATH}`);
  }
  const parsed = JSON.parse(
    fs.readFileSync(TRIAGE_JSON_PATH, "utf8")
  ) as TriageFile;
  const items: RawTriageItem[] = Array.isArray(parsed.items)
    ? parsed.items
    : [];

  const upsert = db.prepare(`
    INSERT INTO items (
      id, account, sender, thread_subject, summary,
      bucket, priority, suggested_action, message_refs, status, date
    ) VALUES (
      @id, @account, @sender, @thread_subject, @summary,
      @bucket, @priority, @suggested_action, @message_refs, @status, @date
    )
    ON CONFLICT(id) DO UPDATE SET
      account          = excluded.account,
      sender           = excluded.sender,
      thread_subject   = excluded.thread_subject,
      summary          = excluded.summary,
      suggested_action = excluded.suggested_action,
      message_refs     = excluded.message_refs,
      date             = excluded.date,
      -- only refresh bucket / priority if the user has not changed them
      bucket   = CASE WHEN items.bucket_changed = 1   THEN items.bucket   ELSE excluded.bucket   END,
      priority = CASE WHEN items.priority_changed = 1 THEN items.priority ELSE excluded.priority END
      -- status, tags and note are user-owned and never touched here
  `);

  const run = db.transaction((rows: RawTriageItem[]) => {
    for (const it of rows) {
      if (!it || typeof it.id !== "string") continue;
      upsert.run({
        id: it.id,
        account: it.account ?? "",
        sender: it.sender ?? "",
        thread_subject: it.thread_subject ?? "",
        summary: it.summary ?? "",
        bucket: asBucket(it.bucket),
        priority: asPriority(it.priority),
        suggested_action: it.suggested_action ?? "",
        message_refs: JSON.stringify(
          Array.isArray(it.message_refs) ? it.message_refs : []
        ),
        status: asStatus(it.status),
        date: typeof it.date === "string" ? it.date : "",
      });
    }
  });
  run(items);

  const reseeded_at = new Date().toISOString();
  const meta: Meta = {
    generated_at: parsed.generated_at ?? "",
    window_days:
      typeof parsed.window_days === "number" ? parsed.window_days : 0,
    reseeded_at,
  };
  const setMeta = db.prepare(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  setMeta.run("generated_at", meta.generated_at);
  setMeta.run("window_days", String(meta.window_days));
  setMeta.run("reseeded_at", meta.reseeded_at);

  return { seeded: items.length, meta };
}

export function getMeta(): Meta {
  const db = getDb();
  const rows = db.prepare("SELECT key, value FROM meta").all() as {
    key: string;
    value: string;
  }[];
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    generated_at: map.get("generated_at") ?? "",
    window_days: Number(map.get("window_days") ?? "0"),
    reseeded_at: map.get("reseeded_at") ?? "",
  };
}

// --- queries ---------------------------------------------------------------
export interface QueryFilters {
  bucket?: Bucket;
  priority?: Priority;
  account?: string;
  status?: Status;
  search?: string;
  /** All listed tags must be present on the item (AND semantics). */
  tags?: string[];
  /** Inclusive lower / upper bound on item date (ISO strings). */
  since?: string;
  until?: string;
  sort?: Sort;
  includeJunk: boolean;
  includeClosed: boolean;
}

export function queryItems(f: QueryFilters): TriageItem[] {
  const db = getDb();
  const where: string[] = [];
  const params: Record<string, string> = {};

  if (f.bucket) {
    where.push("bucket = @bucket");
    params.bucket = f.bucket;
  } else if (!f.includeJunk) {
    where.push("bucket != 'junk'");
  }
  if (f.priority) {
    where.push("priority = @priority");
    params.priority = f.priority;
  }
  if (f.account) {
    where.push("account = @account");
    params.account = f.account;
  }
  // Explicit status filter wins; otherwise hide closed unless includeClosed.
  if (f.status) {
    where.push("status = @status");
    params.status = f.status;
  } else if (!f.includeClosed) {
    where.push("status = 'open'");
  }
  if (f.search && f.search.trim()) {
    // Search across sender / subject / summary / tags / note.
    where.push(
      "(LOWER(sender) LIKE @q OR LOWER(thread_subject) LIKE @q OR LOWER(summary) LIKE @q OR LOWER(tags) LIKE @q OR LOWER(note) LIKE @q)"
    );
    params.q = `%${f.search.trim().toLowerCase()}%`;
  }
  // Date range. Empty-date rows have date='' which sorts below any ISO string,
  // so a `since` bound naturally excludes them; that matches the spec
  // (empty-date items appear only when no time filter is applied).
  if (f.since) {
    where.push("date != '' AND date >= @since");
    params.since = f.since;
  }
  if (f.until) {
    where.push("date != '' AND date <= @until");
    params.until = f.until;
  }
  // Tag filter: each tag matched against the JSON-encoded tags column.
  const tagList = (f.tags ?? []).filter((t) => t.trim());
  tagList.forEach((tag, i) => {
    const key = `tag${i}`;
    where.push(`LOWER(tags) LIKE @${key}`);
    // Match the JSON-quoted token so "ab" doesn't match "abc".
    params[key] = `%${JSON.stringify(tag.trim()).toLowerCase().slice(1, -1)}%`;
  });

  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";

  // Date sort when requested; empty dates pushed to the end either way.
  // Priority always participates first so high-priority stays surfaced.
  let order: string;
  if (f.sort === "newest") {
    order =
      "CASE priority WHEN 'high' THEN 0 WHEN 'med' THEN 1 ELSE 2 END ASC, (date = '') ASC, date DESC";
  } else if (f.sort === "oldest") {
    order =
      "CASE priority WHEN 'high' THEN 0 WHEN 'med' THEN 1 ELSE 2 END ASC, (date = '') ASC, date ASC";
  } else {
    order =
      "CASE priority WHEN 'high' THEN 0 WHEN 'med' THEN 1 ELSE 2 END ASC, (date = '') ASC, date DESC, thread_subject COLLATE NOCASE ASC";
  }

  const sql = `SELECT * FROM items ${clause} ORDER BY ${order}`;
  const rows = db.prepare(sql).all(params) as ItemRow[];
  return rows.map(rowToItem);
}

// --- stats -----------------------------------------------------------------
export function getStats() {
  const db = getDb();
  const byBucketRows = db
    .prepare(
      `SELECT bucket,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open
       FROM items GROUP BY bucket`
    )
    .all() as { bucket: string; total: number; open: number }[];

  const byAccountRows = db
    .prepare(
      `SELECT account, COUNT(*) AS total FROM items
       WHERE bucket != 'junk' GROUP BY account ORDER BY total DESC`
    )
    .all() as { account: string; total: number }[];

  const totals = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open,
         SUM(CASE WHEN status = 'open' AND priority = 'high' THEN 1 ELSE 0 END) AS highOpen
       FROM items WHERE bucket != 'junk'`
    )
    .get() as { total: number; open: number; highOpen: number };

  // Distinct tags across non-junk items, for the multi-select filter.
  const tagRows = db
    .prepare("SELECT tags FROM items WHERE bucket != 'junk' AND tags != '[]'")
    .all() as { tags: string }[];
  const tagSet = new Set<string>();
  for (const r of tagRows) {
    for (const t of parseStringArray(r.tags)) tagSet.add(t);
  }

  return {
    total: totals.total ?? 0,
    open: totals.open ?? 0,
    highOpen: totals.highOpen ?? 0,
    byBucket: byBucketRows.map((r) => ({
      bucket: asBucket(r.bucket),
      total: r.total,
      open: r.open ?? 0,
    })),
    byAccount: byAccountRows.filter((r) => r.account),
    tags: [...tagSet].sort((a, b) => a.localeCompare(b)),
    meta: getMeta(),
  };
}

// --- mutations -------------------------------------------------------------
export interface ItemPatch {
  status?: Status;
  bucket?: Bucket;
  priority?: Priority;
  tags?: string[];
  note?: string;
}

/** Apply a partial, user-owned update. Returns the updated item, or null. */
export function patchItem(id: string, patch: ItemPatch): TriageItem | null {
  const db = getDb();
  if (!getItem(id)) return null;

  const sets: string[] = [];
  const params: Record<string, string> = { id };

  if (patch.status !== undefined) {
    sets.push("status = @status", "status_changed = 1");
    params.status = patch.status;
  }
  if (patch.bucket !== undefined) {
    sets.push("bucket = @bucket", "bucket_changed = 1");
    params.bucket = patch.bucket;
  }
  if (patch.priority !== undefined) {
    sets.push("priority = @priority", "priority_changed = 1");
    params.priority = patch.priority;
  }
  if (patch.tags !== undefined) {
    sets.push("tags = @tags");
    params.tags = JSON.stringify(normalizeTags(patch.tags));
  }
  if (patch.note !== undefined) {
    sets.push("note = @note");
    params.note = patch.note.slice(0, 4000);
  }

  if (sets.length === 0) return getItem(id);

  db.prepare(`UPDATE items SET ${sets.join(", ")} WHERE id = @id`).run(params);
  return getItem(id);
}

// Thin wrappers kept for the existing UI call sites.
export function updateStatus(id: string, status: Status): TriageItem | null {
  return patchItem(id, { status });
}

export function updateBucket(id: string, bucket: Bucket): TriageItem | null {
  return patchItem(id, { bucket });
}

export function getItem(id: string): TriageItem | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM items WHERE id = ?").get(id) as
    | ItemRow
    | undefined;
  return row ? rowToItem(row) : null;
}
