"use client";

import { PRESET_DAYS } from "./types";
import type { Bucket, ItemFilters, ItemsResponse, TriageItem } from "./types";
import type { VoiceSessionSettings, VoiceSessionToken } from "./voice/realtime";

/** Resolve a time preset to an ISO `since` lower bound (or undefined). */
function presetSince(f: ItemFilters): string | undefined {
  if (f.since) return f.since;
  if (!f.preset || f.preset === "all") return undefined;
  const days = PRESET_DAYS[f.preset];
  if (days == null) return undefined;
  const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return d.toISOString();
}

function buildQuery(f: ItemFilters): string {
  const p = new URLSearchParams();
  if (f.bucket) p.set("bucket", f.bucket);
  if (f.priority) p.set("priority", f.priority);
  if (f.account) p.set("account", f.account);
  if (f.status) p.set("status", f.status);
  if (f.search) p.set("q", f.search);
  if (f.includeJunk) p.set("includeJunk", "1");
  if (f.includeClosed) p.set("includeClosed", "1");
  for (const t of f.tags ?? []) p.append("tag", t);
  const since = presetSince(f);
  if (since) p.set("since", since);
  if (f.until) p.set("until", f.until);
  if (f.sort) p.set("sort", f.sort);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export async function fetchItems(f: ItemFilters): Promise<ItemsResponse> {
  const res = await fetch(`/api/items${buildQuery(f)}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`fetch items failed: ${res.status}`);
  return (await res.json()) as ItemsResponse;
}

interface PatchInput {
  status?: TriageItem["status"];
  bucket?: Bucket;
  priority?: TriageItem["priority"];
  tags?: string[];
  note?: string;
}

async function patch(id: string, body: PatchInput): Promise<TriageItem | null> {
  const res = await fetch("/api/items", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, ...body }),
  });
  if (!res.ok) throw new Error(`patch failed: ${res.status}`);
  const data = (await res.json()) as { item: TriageItem | null };
  return data.item;
}

export const patchStatus = (id: string, status: TriageItem["status"]) =>
  patch(id, { status });
export const patchBucket = (id: string, bucket: Bucket) =>
  patch(id, { bucket });
export const patchPriority = (id: string, priority: TriageItem["priority"]) =>
  patch(id, { priority });
export const patchTags = (id: string, tags: string[]) => patch(id, { tags });
export const patchNote = (id: string, note: string) => patch(id, { note });

export async function reseed(): Promise<void> {
  const res = await fetch("/api/reseed", { method: "POST" });
  if (!res.ok) throw new Error(`reseed failed: ${res.status}`);
}

export interface BodyResult {
  /** Present in bodies.json (even if content is still empty). */
  found: boolean;
  /** Has actual content (job has filled it). */
  empty: boolean;
  text: string;
  html: string;
}

/** Fetch a message body on demand. Distinguishes "missing" from "empty stub". */
export async function fetchBody(id: string): Promise<BodyResult> {
  const res = await fetch(`/api/body?id=${encodeURIComponent(id)}`, {
    cache: "no-store",
  });
  if (res.status === 404) {
    return { found: false, empty: true, text: "", html: "" };
  }
  if (!res.ok) throw new Error(`fetch body failed: ${res.status}`);
  const data = (await res.json()) as {
    text?: string;
    html?: string;
    empty?: boolean;
  };
  return {
    found: true,
    empty: data.empty ?? false,
    text: data.text ?? "",
    html: data.html ?? "",
  };
}

export async function createVoiceSession(
  settings?: VoiceSessionSettings
): Promise<VoiceSessionToken> {
  const init: RequestInit = {
    method: "POST",
    cache: "no-store",
  };
  if (settings) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(settings);
  }
  const res = await fetch("/api/voice/session", init);
  if (!res.ok) throw new Error(`voice session failed: ${res.status}`);
  return (await res.json()) as VoiceSessionToken;
}
