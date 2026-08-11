import type { Bucket, Priority, TriageItem } from "../types";
import type { Sort, Status } from "../types";

export type QueueBucket = Bucket;
type QueueItem = TriageItem;

export interface QueueScope {
  bucket?: QueueBucket;
  priority?: Priority;
  account?: string;
  status?: Status;
  search?: string;
  tags?: string[];
  since?: string;
  until?: string;
  includeClosed?: boolean;
  includeJunk?: boolean;
  sort?: Sort;
}

const BUCKET_RANK: Record<QueueBucket, number> = {
  respond: 0,
  action: 1,
  waiting: 2,
  fyi: 3,
  unsorted: 4,
  junk: 5,
};

const PRIORITY_RANK: Record<Priority, number> = {
  high: 0,
  med: 1,
  low: 2,
};

function dateRank(value: string): number {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : Number.NEGATIVE_INFINITY;
}

function isQueueItem(item: TriageItem): item is QueueItem {
  return Boolean(item.id);
}

function matchesScope(item: TriageItem, scope: QueueScope): boolean {
  if (scope.status && item.status !== scope.status) return false;
  if (!scope.status && !scope.includeClosed && item.status !== "open") {
    return false;
  }
  if (!scope.includeJunk && scope.bucket !== "junk" && item.bucket === "junk") {
    return false;
  }
  if (scope.bucket && item.bucket !== scope.bucket) return false;
  if (scope.priority && item.priority !== scope.priority) return false;
  if (scope.account && item.account !== scope.account) return false;
  if (scope.search && scope.search.trim()) {
    const needle = scope.search.trim().toLowerCase();
    const haystack = [
      item.sender,
      item.thread_subject,
      item.summary,
      item.suggested_action,
      item.note,
      item.tags.join(" "),
    ]
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  for (const tag of scope.tags ?? []) {
    if (!item.tags.includes(tag)) return false;
  }
  if (scope.since && (!item.date || item.date < scope.since)) return false;
  if (scope.until && (!item.date || item.date > scope.until)) return false;
  return true;
}

function defaultOrder(a: QueueItem, b: QueueItem): number {
  const bucketDelta = BUCKET_RANK[a.bucket] - BUCKET_RANK[b.bucket];
  if (bucketDelta !== 0) return bucketDelta;

  const priorityDelta =
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (priorityDelta !== 0) return priorityDelta;

  const dateDelta = dateRank(b.date) - dateRank(a.date);
  if (dateDelta !== 0) return dateDelta;

  return (a.thread_subject || "").localeCompare(b.thread_subject || "");
}

export function buildQueue(
  items: readonly TriageItem[],
  scope: QueueScope = {}
): TriageItem[] {
  return items
    .filter((item): item is QueueItem => isQueueItem(item))
    .filter((item) => matchesScope(item, scope))
    .toSorted((a, b) => {
      if (scope.sort === "newest") {
        return dateRank(b.date) - dateRank(a.date) || defaultOrder(a, b);
      }
      if (scope.sort === "oldest") {
        return dateRank(a.date) - dateRank(b.date) || defaultOrder(a, b);
      }
      return defaultOrder(a, b);
    });
}
