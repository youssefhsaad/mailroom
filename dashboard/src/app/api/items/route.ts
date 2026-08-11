import { NextRequest, NextResponse } from "next/server";
import { queryItems, getStats, getItem, patchItem } from "@/lib/db";
import {
  BUCKETS,
  PRIORITIES,
  STATUSES,
  SORTS,
  type Bucket,
  type Priority,
  type Status,
  type Sort,
  type ItemsResponse,
} from "@/lib/types";

export const dynamic = "force-dynamic";

function parseBucket(v: string | null): Bucket | undefined {
  return v && (BUCKETS as readonly string[]).includes(v)
    ? (v as Bucket)
    : undefined;
}
function parsePriority(v: string | null): Priority | undefined {
  return v && (PRIORITIES as readonly string[]).includes(v)
    ? (v as Priority)
    : undefined;
}
function parseStatus(v: string | null): Status | undefined {
  return v && (STATUSES as readonly string[]).includes(v)
    ? (v as Status)
    : undefined;
}
function parseSort(v: string | null): Sort | undefined {
  return v && (SORTS as readonly string[]).includes(v) ? (v as Sort) : undefined;
}

export async function GET(
  req: NextRequest
): Promise<NextResponse<ItemsResponse>> {
  const sp = req.nextUrl.searchParams;
  const status = parseStatus(sp.get("status"));
  // tag may be repeated (?tag=a&tag=b) or comma-separated.
  const tags = [
    ...sp.getAll("tag"),
    ...(sp.get("tags")?.split(",") ?? []),
  ]
    .map((t) => t.trim())
    .filter(Boolean);

  const items = queryItems({
    bucket: parseBucket(sp.get("bucket")),
    priority: parsePriority(sp.get("priority")),
    account: sp.get("account") ?? undefined,
    status,
    // `q` is the documented param; `search` kept for the existing UI.
    search: sp.get("q") ?? sp.get("search") ?? undefined,
    tags,
    since: sp.get("since") ?? undefined,
    until: sp.get("until") ?? undefined,
    sort: parseSort(sp.get("sort")),
    includeJunk: sp.get("includeJunk") === "1",
    // A bare `status` query implies the caller wants that status regardless
    // of the open-only default.
    includeClosed: sp.get("includeClosed") === "1" || status !== undefined,
  });
  const stats = getStats();
  return NextResponse.json({ items, stats });
}

interface PatchBody {
  id?: unknown;
  status?: unknown;
  bucket?: unknown;
  priority?: unknown;
  tags?: unknown;
  note?: unknown;
}

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  let body: PatchBody;
  try {
    body = (await req.json()) as PatchBody;
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id : null;
  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }
  if (!getItem(id)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const patch: {
    status?: Status;
    bucket?: Bucket;
    priority?: Priority;
    tags?: string[];
    note?: string;
  } = {};

  if (body.status !== undefined) {
    if (
      typeof body.status !== "string" ||
      !(STATUSES as readonly string[]).includes(body.status)
    ) {
      return NextResponse.json({ error: "invalid status" }, { status: 400 });
    }
    patch.status = body.status as Status;
  }

  if (body.bucket !== undefined) {
    if (
      typeof body.bucket !== "string" ||
      !(BUCKETS as readonly string[]).includes(body.bucket)
    ) {
      return NextResponse.json({ error: "invalid bucket" }, { status: 400 });
    }
    patch.bucket = body.bucket as Bucket;
  }

  if (body.priority !== undefined) {
    if (
      typeof body.priority !== "string" ||
      !(PRIORITIES as readonly string[]).includes(body.priority)
    ) {
      return NextResponse.json({ error: "invalid priority" }, { status: 400 });
    }
    patch.priority = body.priority as Priority;
  }

  if (body.tags !== undefined) {
    if (
      !Array.isArray(body.tags) ||
      body.tags.some((t) => typeof t !== "string")
    ) {
      return NextResponse.json(
        { error: "tags must be an array of strings" },
        { status: 400 }
      );
    }
    patch.tags = body.tags as string[];
  }

  if (body.note !== undefined) {
    if (typeof body.note !== "string") {
      return NextResponse.json(
        { error: "note must be a string" },
        { status: 400 }
      );
    }
    patch.note = body.note;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json(
      { error: "nothing to update (status, bucket, priority, tags or note)" },
      { status: 400 }
    );
  }

  const item = patchItem(id, patch);
  return NextResponse.json({ item });
}
