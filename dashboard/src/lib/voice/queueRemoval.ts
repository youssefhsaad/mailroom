import type { TriageItem } from "../types";
import type { VoiceToolResult } from "./tools";

const VOICE_QUEUE_REMOVAL_TOOLS = new Set([
  "mark_done",
  "dismiss",
  "mark_junk",
  "mark_reply_owed",
  "mark_todo",
  "mark_waiting",
  "mark_fyi",
  "set_bucket",
]);

export function shouldRemoveFromVoiceQueue(
  name: string,
  result: Pick<VoiceToolResult, "ok">
): boolean {
  return result.ok && VOICE_QUEUE_REMOVAL_TOOLS.has(name);
}

function nextItemAfterCurrentRemoval(
  queue: TriageItem[],
  currentIndex: number
): TriageItem | null {
  return queue[currentIndex + 1] ?? queue[currentIndex - 1] ?? null;
}

export function withNextOpenItemAfterClose(
  result: VoiceToolResult,
  name: string,
  queue: TriageItem[],
  currentIndex: number
): VoiceToolResult {
  if (!shouldRemoveFromVoiceQueue(name, result)) return result;
  const nextItem = nextItemAfterCurrentRemoval(queue, currentIndex);
  return nextItem ? { ...result, nextItem } : result;
}
