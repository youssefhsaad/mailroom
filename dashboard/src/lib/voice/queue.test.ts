import { describe, expect, it } from "vitest";
import type { TriageItem } from "../types";
import { buildQueue } from "./queue";

function item(
  id: string,
  bucket: TriageItem["bucket"],
  priority: TriageItem["priority"],
  date: string,
  subject = id,
  status: TriageItem["status"] = "open",
  account = "main@example.com"
): TriageItem {
  return {
    id,
    account,
    sender: `${id} <${id}@example.com>`,
    thread_subject: subject,
    summary: `summary ${id}`,
    bucket,
    priority,
    suggested_action: "",
    message_refs: [id],
    status,
    date,
    tags: [],
    note: "",
  };
}

describe("buildQueue", () => {
  it("orders open non-junk items by bucket, priority, date desc, then subject", () => {
    const items = [
      item("fyi-new", "fyi", "high", "2026-06-10T10:00:00.000Z"),
      item("respond-low", "respond", "low", "2026-06-10T10:00:00.000Z"),
      item("action-high-old", "action", "high", "2026-06-01T10:00:00.000Z"),
      item(
        "respond-high-b",
        "respond",
        "high",
        "2026-06-10T10:00:00.000Z",
        "Beta"
      ),
      item(
        "respond-high-a",
        "respond",
        "high",
        "2026-06-10T10:00:00.000Z",
        "Alpha"
      ),
      item("junk", "junk", "high", "2026-06-11T10:00:00.000Z"),
      item(
        "closed",
        "respond",
        "high",
        "2026-06-11T10:00:00.000Z",
        "Closed",
        "done"
      ),
    ];

    expect(buildQueue(items).map((x) => x.id)).toEqual([
      "respond-high-a",
      "respond-high-b",
      "respond-low",
      "action-high-old",
      "fyi-new",
    ]);
  });

  it("filters by priority, bucket, and account when scoped", () => {
    const items = [
      item(
        "a",
        "respond",
        "high",
        "2026-06-11T10:00:00.000Z",
        "A",
        "open",
        "a@example.com"
      ),
      item(
        "b",
        "respond",
        "med",
        "2026-06-11T10:00:00.000Z",
        "B",
        "open",
        "b@example.com"
      ),
      item(
        "c",
        "action",
        "high",
        "2026-06-11T10:00:00.000Z",
        "C",
        "open",
        "a@example.com"
      ),
    ];

    expect(
      buildQueue(items, {
        priority: "high",
        bucket: "respond",
        account: "a@example.com",
      }).map((x) => x.id)
    ).toEqual(["a"]);
  });

  it("supports status, search, tags, date, junk, and sort filters", () => {
    const items = [
      item(
        "open-match",
        "respond",
        "med",
        "2026-06-12T10:00:00.000Z",
        "Investor follow-up"
      ),
      item(
        "closed-match",
        "respond",
        "high",
        "2026-06-13T10:00:00.000Z",
        "Investor closed",
        "done"
      ),
      item(
        "junk-match",
        "junk",
        "low",
        "2026-06-14T10:00:00.000Z",
        "Investor junk"
      ),
      item(
        "old-match",
        "action",
        "high",
        "2026-06-01T10:00:00.000Z",
        "Investor old"
      ),
    ].map((it) =>
      it.id === "open-match" || it.id === "closed-match"
        ? { ...it, tags: ["orasis"] }
        : it
    );

    expect(
      buildQueue(items, {
        search: "investor",
        tags: ["orasis"],
        includeClosed: true,
        since: "2026-06-10T00:00:00.000Z",
        sort: "newest",
      }).map((x) => x.id)
    ).toEqual(["closed-match", "open-match"]);

    expect(
      buildQueue(items, {
        includeJunk: true,
        bucket: "junk",
      }).map((x) => x.id)
    ).toEqual(["junk-match"]);
  });
});
