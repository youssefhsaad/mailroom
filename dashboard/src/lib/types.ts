// Core domain types for the email-triage dashboard.
// Kept strict and `any`-free; these mirror the triage.json shape plus DB state.

export const BUCKETS = [
  "respond",
  "action",
  "waiting",
  "fyi",
  "unsorted",
  "junk",
] as const;
export type Bucket = (typeof BUCKETS)[number];

export const PRIORITIES = ["high", "med", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const STATUSES = ["open", "done", "dismissed"] as const;
export type Status = (typeof STATUSES)[number];

export const SORTS = ["newest", "oldest"] as const;
export type Sort = (typeof SORTS)[number];

export const TIME_PRESETS = ["all", "24h", "7d", "30d", "90d"] as const;
export type TimePreset = (typeof TIME_PRESETS)[number];

/** Maps a time preset to a lookback in days (null = no lower bound). */
export const PRESET_DAYS: Record<TimePreset, number | null> = {
  all: null,
  "24h": 1,
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

/** Display order of buckets in the board view. junk is intentionally last. */
export const BUCKET_ORDER: Bucket[] = [
  "respond",
  "action",
  "waiting",
  "fyi",
  "unsorted",
  "junk",
];

export const BUCKET_LABELS: Record<Bucket, string> = {
  respond: "Replies owed",
  action: "To-dos",
  waiting: "Waiting on",
  fyi: "FYI",
  unsorted: "Unsorted",
  junk: "Junk",
};

export const BUCKET_BLURB: Record<Bucket, string> = {
  respond: "Threads expecting a reply from you",
  action: "Tasks you need to carry out",
  waiting: "Blocked on someone else",
  fyi: "Informational, no action needed",
  unsorted: "Not yet classified",
  junk: "Filtered noise",
};

export interface TriageItem {
  id: string;
  account: string;
  sender: string;
  thread_subject: string;
  summary: string;
  bucket: Bucket;
  priority: Priority;
  suggested_action: string;
  message_refs: string[];
  status: Status;
  /** ISO-8601 message received time; may be empty. */
  date: string;
  /** User-owned labels; survive reseed. */
  tags: string[];
  /** User-owned free-text note; survives reseed. */
  note: string;
}

/** Raw JSON item before normalization (fields may be missing / unknown bucket). */
export interface RawTriageItem {
  id: string;
  account?: string;
  sender?: string;
  thread_subject?: string;
  summary?: string;
  bucket?: string;
  priority?: string;
  suggested_action?: string;
  message_refs?: string[];
  status?: string;
  date?: string;
}

export interface TriageFile {
  generated_at: string;
  window_days: number;
  items: RawTriageItem[];
}

export interface Meta {
  generated_at: string;
  window_days: number;
  reseeded_at: string;
}

export interface BucketCount {
  bucket: Bucket;
  total: number;
  open: number;
}

export interface Stats {
  total: number;
  open: number;
  highOpen: number;
  byBucket: BucketCount[];
  byAccount: { account: string; total: number }[];
  tags: string[];
  meta: Meta;
}

export interface ItemsResponse {
  items: TriageItem[];
  stats: Stats;
}

export interface ItemFilters {
  bucket?: Bucket;
  priority?: Priority;
  account?: string;
  status?: Status;
  search?: string;
  includeJunk?: boolean;
  includeClosed?: boolean;
  tags?: string[];
  preset?: TimePreset;
  /** Custom range (ISO date strings); override preset when set. */
  since?: string;
  until?: string;
  sort?: Sort;
}
