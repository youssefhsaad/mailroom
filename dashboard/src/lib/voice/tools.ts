import type { BodyResult } from "../api";
import type { Bucket, Priority, Sort, Status, TriageItem } from "../types";
import type { QueueScope } from "./queue";

export type VoiceToolName =
  | "get_current_email"
  | "next_email"
  | "previous_email"
  | "repeat"
  | "read_full"
  | "mark_done"
  | "dismiss"
  | "mark_reply_owed"
  | "mark_todo"
  | "mark_waiting"
  | "mark_fyi"
  | "mark_junk"
  | "reopen"
  | "set_bucket"
  | "set_priority"
  | "add_tag"
  | "add_note"
  | "append_note"
  | "replace_note"
  | "set_queue";

export type VoiceToolArgs = Record<string, unknown>;

export interface VoiceToolResult {
  ok: boolean;
  message: string;
  item?: TriageItem;
  nextItem?: TriageItem;
  fullText?: string;
  queueLength?: number;
}

type PatchableItemFields = Pick<
  TriageItem,
  "status" | "bucket" | "priority" | "tags" | "note"
>;

export interface VoiceRuntime {
  getCurrentItem: () => TriageItem | null;
  move: (delta: number) => TriageItem | null;
  setQueue: (scope: QueueScope) => Promise<TriageItem[]>;
  patchCurrent: (patch: Partial<PatchableItemFields>) => Promise<TriageItem | null>;
  fetchBody: (id: string) => Promise<BodyResult>;
}

function currentOrResult(runtime: VoiceRuntime): TriageItem | VoiceToolResult {
  const item = runtime.getCurrentItem();
  return item ?? { ok: false, message: "There is no current email." };
}

function asBucket(value: unknown): Bucket | null {
  return value === "respond" ||
    value === "action" ||
    value === "waiting" ||
    value === "fyi" ||
    value === "unsorted" ||
    value === "junk"
    ? value
    : null;
}

function asPriority(value: unknown): Priority | null {
  return value === "high" || value === "med" || value === "low"
    ? value
    : null;
}

function asStatus(value: unknown): Status | null {
  return value === "open" || value === "done" || value === "dismissed"
    ? value
    : null;
}

function asSort(value: unknown): Sort | null {
  return value === "newest" || value === "oldest" ? value : null;
}

function asBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return undefined;
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((tag) => (typeof tag === "string" ? tag.trim() : ""))
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
  }
  return [];
}

function staleCurrentResult(
  args: VoiceToolArgs,
  current: TriageItem
): VoiceToolResult | null {
  const expectedId = asText(args.item_id);
  if (!expectedId || expectedId === current.id) return null;
  return {
    ok: false,
    message: "Current email changed. Refresh context before applying that action.",
    item: current,
  };
}

function buildQueueScope(args: VoiceToolArgs): QueueScope {
  const scope: QueueScope = {};
  const bucket = asBucket(args.bucket);
  const priority = asPriority(args.priority);
  const status = asStatus(args.status);
  const sort = asSort(args.sort);
  const search = asText(args.search) || asText(args.q);
  const tags = asTags(args.tags ?? args.tag);
  const includeClosed = asBoolean(args.includeClosed);
  const includeJunk = asBoolean(args.includeJunk);

  if (bucket) {
    scope.bucket = bucket;
    if (bucket === "junk") scope.includeJunk = true;
  }
  if (priority) scope.priority = priority;
  if (status) {
    scope.status = status;
    if (status !== "open") scope.includeClosed = true;
  }
  if (sort) scope.sort = sort;
  if (search) scope.search = search;
  if (tags.length) scope.tags = tags;
  if (includeClosed !== undefined) scope.includeClosed = includeClosed;
  if (includeJunk !== undefined) scope.includeJunk = includeJunk;
  if (asText(args.account)) scope.account = asText(args.account);
  if (asText(args.since)) scope.since = asText(args.since);
  if (asText(args.until)) scope.until = asText(args.until);

  return scope;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_match, code: string) =>
      String.fromCodePoint(Number(code))
    );
}

function htmlToText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/\s*(p|div|li|tr|h[1-6])\s*>/gi, "\n")
      .replace(/<[^>]+>/g, "")
  )
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

function isPlaceholderBody(text: string): boolean {
  return /^\((body not in export|olm export not found|could not fetch body):?/i.test(
    text.trim()
  );
}

function bodyTextForVoice(body: BodyResult): string {
  const text = body.text.trim();
  if (text && !isPlaceholderBody(text)) return text;

  const htmlText = htmlToText(body.html.trim());
  return isPlaceholderBody(htmlText) ? "" : htmlText;
}

export async function dispatchVoiceTool(
  name: VoiceToolName,
  args: VoiceToolArgs,
  runtime: VoiceRuntime
): Promise<VoiceToolResult> {
  if (name === "next_email" || name === "previous_email") {
    const item = runtime.move(name === "next_email" ? 1 : -1);
    return item
      ? { ok: true, message: "Ready.", item }
      : { ok: true, message: "That is everything in this direction." };
  }

  if (name === "set_queue") {
    const queue = await runtime.setQueue(buildQueueScope(args));
    return {
      ok: true,
      message: queue.length
        ? `Queue updated. ${queue.length} emails match.`
        : "Queue updated. No emails match.",
      item: queue[0],
      queueLength: queue.length,
    };
  }

  const current = currentOrResult(runtime);
  if ("ok" in current) return current;

  if (name === "get_current_email") {
    return {
      ok: true,
      message: "Current email loaded.",
      item: current,
    };
  }

  if (name === "repeat") {
    return { ok: true, message: "Repeating current email.", item: current };
  }

  const stale = staleCurrentResult(args, current);
  if (stale) return stale;

  if (name === "read_full") {
    const ids = [current.id, ...current.message_refs].filter(
      (id, index, all): id is string => Boolean(id) && all.indexOf(id) === index
    );

    for (const id of ids) {
      const body = await runtime.fetchBody(id);
      const fullText = bodyTextForVoice(body);
      if (body.found && !body.empty && fullText) {
        return {
          ok: true,
          message: "Full text loaded.",
          fullText,
        };
      }
    }

    return { ok: true, message: "No full text is available for this email." };
  }

  if (name === "mark_done") {
    const item = await runtime.patchCurrent({ status: "done" });
    return {
      ok: !!item,
      message: item ? "Marked done." : "Could not mark done.",
      item: item ?? undefined,
    };
  }

  if (name === "dismiss") {
    const item = await runtime.patchCurrent({ status: "dismissed" });
    return {
      ok: !!item,
      message: item ? "Dismissed." : "Could not dismiss.",
      item: item ?? undefined,
    };
  }

  const explicitBucket: Partial<Record<VoiceToolName, Bucket>> = {
    mark_reply_owed: "respond",
    mark_todo: "action",
    mark_waiting: "waiting",
    mark_fyi: "fyi",
    mark_junk: "junk",
  };
  const explicitBucketTarget = explicitBucket[name];
  if (explicitBucketTarget) {
    const item = await runtime.patchCurrent({ bucket: explicitBucketTarget });
    return {
      ok: !!item,
      message: item
        ? `Moved to ${explicitBucketTarget}.`
        : "Could not move email.",
      item: item ?? undefined,
    };
  }

  if (name === "reopen") {
    const item = await runtime.patchCurrent({ status: "open" });
    return {
      ok: !!item,
      message: item ? "Reopened." : "Could not reopen email.",
      item: item ?? undefined,
    };
  }

  if (name === "set_bucket") {
    const bucket = asBucket(args.bucket);
    if (!bucket) return { ok: false, message: "That bucket is not valid." };
    const item = await runtime.patchCurrent({ bucket });
    return {
      ok: !!item,
      message: item ? `Moved to ${bucket}.` : "Could not move email.",
      item: item ?? undefined,
    };
  }

  if (name === "set_priority") {
    const priority = asPriority(args.level);
    if (!priority) {
      return { ok: false, message: "That priority is not valid." };
    }
    const item = await runtime.patchCurrent({ priority });
    return {
      ok: !!item,
      message: item
        ? `Priority set to ${priority}.`
        : "Could not change priority.",
      item: item ?? undefined,
    };
  }

  if (name === "add_tag") {
    const tag = typeof args.tag === "string" ? args.tag.trim() : "";
    if (!tag) return { ok: false, message: "Tag cannot be empty." };
    const tags = current.tags.includes(tag)
      ? current.tags
      : [...current.tags, tag];
    const item = await runtime.patchCurrent({ tags });
    return {
      ok: !!item,
      message: item ? `Tagged ${tag}.` : "Could not add tag.",
      item: item ?? undefined,
    };
  }

  if (name === "add_note" || name === "append_note") {
    const text = asText(args.text);
    if (!text) return { ok: false, message: "Note cannot be empty." };
    const note = current.note.trim() ? `${current.note.trim()}\n${text}` : text;
    const item = await runtime.patchCurrent({ note });
    return {
      ok: !!item,
      message: item ? "Note appended." : "Could not update note.",
      item: item ?? undefined,
    };
  }

  if (name === "replace_note") {
    const note = asText(args.text);
    const item = await runtime.patchCurrent({ note });
    return {
      ok: !!item,
      message: item ? "Note updated." : "Could not update note.",
      item: item ?? undefined,
    };
  }

  return { ok: false, message: `Unknown tool: ${name}` };
}

export function parseTextCommand(
  raw: string
): { name: VoiceToolName; args: VoiceToolArgs } | null {
  const text = raw.trim();
  const lower = text.toLowerCase();
  const bucketAliases: Record<string, Bucket> = {
    respond: "respond",
    action: "action",
    unsorted: "unsorted",
    junk: "junk",
  };
  const directActionAliases: Record<string, VoiceToolName> = {
    reply: "mark_reply_owed",
    "reply owed": "mark_reply_owed",
    "mark reply owed": "mark_reply_owed",
    "mark as reply owed": "mark_reply_owed",
    "to-do": "mark_todo",
    todo: "mark_todo",
    "to do": "mark_todo",
    "mark todo": "mark_todo",
    "mark to-do": "mark_todo",
    "mark to do": "mark_todo",
    waiting: "mark_waiting",
    "mark waiting": "mark_waiting",
    fyi: "mark_fyi",
    "mark fyi": "mark_fyi",
    junk: "mark_junk",
    "mark junk": "mark_junk",
  };

  if (["next", "next email", "skip"].includes(lower)) {
    return { name: "next_email", args: {} };
  }
  if (["previous", "back", "previous email"].includes(lower)) {
    return { name: "previous_email", args: {} };
  }
  if (["repeat", "again"].includes(lower)) {
    return { name: "repeat", args: {} };
  }
  if (["read", "read full", "read full email", "full email"].includes(lower)) {
    return { name: "read_full", args: {} };
  }
  if (["done", "mark done", "mark as done"].includes(lower)) {
    return { name: "mark_done", args: {} };
  }
  if (["dismiss", "discard", "old news"].includes(lower)) {
    return { name: "dismiss", args: {} };
  }
  if (["reopen", "open", "mark open"].includes(lower)) {
    return { name: "reopen", args: {} };
  }
  if (directActionAliases[lower]) {
    return { name: directActionAliases[lower], args: {} };
  }
  if (bucketAliases[lower]) {
    return { name: "set_bucket", args: { bucket: bucketAliases[lower] } };
  }

  const priority = lower.match(/^priority\s+(high|med|medium|low)$/);
  if (priority) {
    return {
      name: "set_priority",
      args: { level: priority[1] === "medium" ? "med" : priority[1] },
    };
  }

  const bucket = lower.match(
    /^bucket\s+(respond|action|waiting|fyi|unsorted|junk)$/
  );
  if (bucket) return { name: "set_bucket", args: { bucket: bucket[1] } };

  const tag = text.match(/^tag\s+(.+)$/i);
  if (tag) return { name: "add_tag", args: { tag: tag[1].trim() } };

  const replaceNote = text.match(/^(replace|overwrite)\s+note\s+(.+)$/i);
  if (replaceNote) {
    return { name: "replace_note", args: { text: replaceNote[2].trim() } };
  }

  const note = text.match(/^note\s+(.+)$/i);
  if (note) return { name: "append_note", args: { text: note[1].trim() } };

  const appendNote = text.match(/^append\s+note\s+(.+)$/i);
  if (appendNote) {
    return { name: "append_note", args: { text: appendNote[1].trim() } };
  }

  const queuePriority = lower.match(/^queue\s+(high|med|medium|low)$/);
  if (queuePriority) {
    return {
      name: "set_queue",
      args: {
        priority:
          queuePriority[1] === "medium" ? "med" : queuePriority[1],
      },
    };
  }

  const queueBucket = lower.match(/^queue\s+(.+)$/);
  if (queueBucket) {
    const bucketText = queueBucket[1].trim();
    const bucket =
      bucketText === "reply owed"
        ? "respond"
        : bucketText === "to-do" ||
            bucketText === "todo" ||
            bucketText === "to do"
          ? "action"
          : asBucket(bucketText);
    if (bucket) {
      return {
        name: "set_queue",
        args: {
          bucket,
          ...(bucket === "junk" ? { includeJunk: true } : {}),
        },
      };
    }
    if (bucketText === "done" || bucketText === "dismissed") {
      return {
        name: "set_queue",
        args: { status: bucketText, includeClosed: true },
      };
    }
  }

  const search = text.match(/^(search|filter)\s+(.+)$/i);
  if (search) {
    return { name: "set_queue", args: { search: search[2].trim() } };
  }

  if (["show closed", "include closed"].includes(lower)) {
    return { name: "set_queue", args: { includeClosed: true } };
  }
  if (["hide closed", "open only"].includes(lower)) {
    return { name: "set_queue", args: { includeClosed: false } };
  }
  if (["show junk", "include junk"].includes(lower)) {
    return { name: "set_queue", args: { includeJunk: true } };
  }

  return null;
}
