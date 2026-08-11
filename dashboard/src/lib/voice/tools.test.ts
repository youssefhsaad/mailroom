import { describe, expect, it, vi } from "vitest";
import type { BodyResult } from "../api";
import type { TriageItem } from "../types";
import {
  dispatchVoiceTool,
  parseTextCommand,
  type VoiceRuntime,
} from "./tools";

function item(overrides: Partial<TriageItem> = {}): TriageItem {
  return {
    id: "item-1",
    account: "main@example.com",
    sender: "Sender <sender@example.com>",
    thread_subject: "Quarterly update",
    summary: "A short summary.",
    bucket: "respond",
    priority: "high",
    suggested_action: "Reply today.",
    message_refs: ["m1"],
    status: "open",
    date: "2026-06-11T10:00:00.000Z",
    tags: ["existing"],
    note: "",
    ...overrides,
  };
}

function runtime(current: TriageItem | null = item()): VoiceRuntime {
  return {
    getCurrentItem: vi.fn(() => current),
    move: vi.fn(() => item({ id: "item-2", thread_subject: "Next item" })),
    setQueue: vi.fn(async () => [item({ id: "scoped" })]),
    patchCurrent: vi.fn(async (patch) => ({ ...current!, ...patch })),
    fetchBody: vi.fn(
      async (): Promise<BodyResult> => ({
        found: true,
        empty: false,
        text: "Full email text",
        html: "",
      })
    ),
  };
}

describe("dispatchVoiceTool", () => {
  it("returns the dashboard current email for model resync", async () => {
    const current = item({ id: "current-1", thread_subject: "Live item" });
    const result = await dispatchVoiceTool("get_current_email", {}, runtime(current));

    expect(result.ok).toBe(true);
    expect(result.item).toEqual(current);
    expect(result.message).toBe("Current email loaded.");
  });

  it("patches done state", async () => {
    const rt = runtime();
    const result = await dispatchVoiceTool("mark_done", { item_id: "item-1" }, rt);

    expect(rt.patchCurrent).toHaveBeenCalledWith({ status: "done" });
    expect(result.ok).toBe(true);
    expect(result.message).toBe("Marked done.");
  });

  it("rejects stale item-specific mutations", async () => {
    const rt = runtime(item({ id: "fresh-item" }));
    const result = await dispatchVoiceTool(
      "mark_reply_owed",
      { item_id: "stale-item" },
      rt
    );

    expect(rt.patchCurrent).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    expect(result.item?.id).toBe("fresh-item");
    expect(result.message).toBe(
      "Current email changed. Refresh context before applying that action."
    );
  });

  it("maps explicit voice actions to buckets", async () => {
    const rt = runtime(item({ bucket: "unsorted" }));

    await dispatchVoiceTool("mark_reply_owed", { item_id: "item-1" }, rt);
    await dispatchVoiceTool("mark_todo", { item_id: "item-1" }, rt);
    await dispatchVoiceTool("mark_waiting", { item_id: "item-1" }, rt);
    await dispatchVoiceTool("mark_fyi", { item_id: "item-1" }, rt);
    await dispatchVoiceTool("mark_junk", { item_id: "item-1" }, rt);

    expect(rt.patchCurrent).toHaveBeenNthCalledWith(1, { bucket: "respond" });
    expect(rt.patchCurrent).toHaveBeenNthCalledWith(2, { bucket: "action" });
    expect(rt.patchCurrent).toHaveBeenNthCalledWith(3, { bucket: "waiting" });
    expect(rt.patchCurrent).toHaveBeenNthCalledWith(4, { bucket: "fyi" });
    expect(rt.patchCurrent).toHaveBeenNthCalledWith(5, { bucket: "junk" });
  });

  it("adds a deduped tag", async () => {
    const rt = runtime(item({ tags: ["existing"] }));
    await dispatchVoiceTool("add_tag", { tag: "finance" }, rt);

    expect(rt.patchCurrent).toHaveBeenCalledWith({
      tags: ["existing", "finance"],
    });
  });

  it("returns full body text", async () => {
    const rt = runtime();
    const result = await dispatchVoiceTool("read_full", {}, rt);

    expect(result.fullText).toBe("Full email text");
  });

  it("falls back to message refs and normalizes html for full body text", async () => {
    const rt = runtime(item({ id: "thread-1", message_refs: ["message-1"] }));
    vi.mocked(rt.fetchBody).mockImplementation(async (id) => {
      if (id === "message-1") {
        return {
          found: true,
          empty: false,
          text: "",
          html: "<p>Hello&nbsp;<strong>Sam</strong></p><br><p>Next line</p>",
        };
      }
      return { found: false, empty: true, text: "", html: "" };
    });

    const result = await dispatchVoiceTool("read_full", {}, rt);

    expect(rt.fetchBody).toHaveBeenCalledTimes(2);
    expect(rt.fetchBody).toHaveBeenNthCalledWith(1, "thread-1");
    expect(rt.fetchBody).toHaveBeenNthCalledWith(2, "message-1");
    expect(result.fullText).toBe("Hello Sam\nNext line");
  });

  it("handles missing current item", async () => {
    const result = await dispatchVoiceTool("dismiss", {}, runtime(null));

    expect(result.ok).toBe(false);
    expect(result.message).toBe("There is no current email.");
  });

  it("appends and replaces notes explicitly", async () => {
    const rt = runtime(item({ note: "First line" }));

    await dispatchVoiceTool(
      "append_note",
      { item_id: "item-1", text: "Second line" },
      rt
    );
    await dispatchVoiceTool(
      "replace_note",
      { item_id: "item-1", text: "Replacement" },
      rt
    );

    expect(rt.patchCurrent).toHaveBeenNthCalledWith(1, {
      note: "First line\nSecond line",
    });
    expect(rt.patchCurrent).toHaveBeenNthCalledWith(2, {
      note: "Replacement",
    });
  });

  it("passes rich filters to the queue runtime", async () => {
    const rt = runtime();
    const result = await dispatchVoiceTool(
      "set_queue",
      {
        bucket: "junk",
        status: "done",
        q: "invoice",
        tags: ["finance", "urgent"],
        since: "2026-06-01T00:00:00.000Z",
        includeClosed: true,
        includeJunk: true,
        sort: "oldest",
      },
      rt
    );

    expect(rt.setQueue).toHaveBeenCalledWith({
      bucket: "junk",
      status: "done",
      search: "invoice",
      tags: ["finance", "urgent"],
      since: "2026-06-01T00:00:00.000Z",
      includeClosed: true,
      includeJunk: true,
      sort: "oldest",
    });
    expect(result.queueLength).toBe(1);
  });
});

describe("parseTextCommand", () => {
  it("parses navigation and edits", () => {
    expect(parseTextCommand("next")).toEqual({ name: "next_email", args: {} });
    expect(parseTextCommand("mark done")).toEqual({
      name: "mark_done",
      args: {},
    });
    expect(parseTextCommand("priority low")).toEqual({
      name: "set_priority",
      args: { level: "low" },
    });
    expect(parseTextCommand("tag finance")).toEqual({
      name: "add_tag",
      args: { tag: "finance" },
    });
    expect(parseTextCommand("note call them Friday")).toEqual({
      name: "append_note",
      args: { text: "call them Friday" },
    });
  });

  it("parses natural bucket action labels", () => {
    expect(parseTextCommand("reply owed")).toEqual({
      name: "mark_reply_owed",
      args: {},
    });
    expect(parseTextCommand("to-do")).toEqual({
      name: "mark_todo",
      args: {},
    });
    expect(parseTextCommand("waiting")).toEqual({
      name: "mark_waiting",
      args: {},
    });
    expect(parseTextCommand("fyi")).toEqual({
      name: "mark_fyi",
      args: {},
    });
  });

  it("parses note replacement and search filters", () => {
    expect(parseTextCommand("replace note call after lunch")).toEqual({
      name: "replace_note",
      args: { text: "call after lunch" },
    });
    expect(parseTextCommand("search invoices")).toEqual({
      name: "set_queue",
      args: { search: "invoices" },
    });
    expect(parseTextCommand("queue junk")).toEqual({
      name: "set_queue",
      args: { bucket: "junk", includeJunk: true },
    });
  });
});
