import { describe, expect, it } from "vitest";
import type { TriageItem } from "../types";
import { commandResultPrompt, currentEmailPrompt } from "./realtimeMessages";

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
    message_refs: ["message-1"],
    status: "open",
    date: "2026-06-11T10:00:00.000Z",
    tags: ["existing"],
    note: "",
    ...overrides,
  };
}

describe("currentEmailPrompt", () => {
  it("describes the current email for realtime narration", () => {
    const prompt = currentEmailPrompt(item());

    expect(prompt).toContain("Current email for narration:");
    expect(prompt).toContain("Subject: Quarterly update");
    expect(prompt).toContain("Suggested action: Reply today.");
  });
});

describe("commandResultPrompt", () => {
  it("tells the realtime agent about local UI command results", () => {
    const prompt = commandResultPrompt("Next button", {
      ok: true,
      message: "Ready.",
      item: item({ id: "item-2", thread_subject: "Follow-up" }),
    });

    expect(prompt).toContain("The user used a dashboard control: Next button.");
    expect(prompt).toContain("Local dashboard result: Ready.");
    expect(prompt).toContain("Subject: Follow-up");
  });

  it("describes the next open email after closing the current one", () => {
    const prompt = commandResultPrompt("done", {
      ok: true,
      message: "Marked done.",
      item: item({ thread_subject: "Closed item", status: "done" }),
      nextItem: item({ id: "item-2", thread_subject: "Next open item" }),
    });

    expect(prompt).toContain("The dashboard advanced to the next open email.");
    expect(prompt).toContain("Subject: Next open item");
    expect(prompt).not.toContain("Subject: Closed item");
  });
});
