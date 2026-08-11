import { describe, expect, it } from "vitest";
import type { TriageItem } from "../types";
import {
  shouldRemoveFromVoiceQueue,
  withNextOpenItemAfterClose,
} from "./queueRemoval";

function item(overrides: Partial<TriageItem> = {}): TriageItem {
  return {
    id: "item-1",
    account: "main@example.com",
    sender: "Sender <sender@example.com>",
    thread_subject: "Quarterly update",
    summary: "A short summary.",
    bucket: "unsorted",
    priority: "high",
    suggested_action: "Reply today.",
    message_refs: ["m1"],
    status: "open",
    date: "2026-06-11T10:00:00.000Z",
    tags: [],
    note: "",
    ...overrides,
  };
}

describe("voice queue removal", () => {
  it("treats reply owed like a completed voice-queue action", () => {
    expect(shouldRemoveFromVoiceQueue("mark_reply_owed", { ok: true })).toBe(
      true
    );
  });

  it("returns the next queue item after marking reply owed", () => {
    const result = withNextOpenItemAfterClose(
      {
        ok: true,
        message: "Moved to respond.",
        item: item({ id: "item-1", bucket: "respond" }),
      },
      "mark_reply_owed",
      [item({ id: "item-1" }), item({ id: "item-2" })],
      0
    );

    expect(result.nextItem?.id).toBe("item-2");
  });
});
