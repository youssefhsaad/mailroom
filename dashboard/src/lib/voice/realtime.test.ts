import { describe, expect, it } from "vitest";
import {
  REALTIME_MODEL,
  REALTIME_VOICE,
  SESSION_SPEEDS,
  buildRealtimeClientSecretRequest,
  parseClientSecretResponse,
} from "./realtime";

describe("realtime config", () => {
  it("builds the current GA client secret request shape", () => {
    const body = buildRealtimeClientSecretRequest();

    expect(body.session.type).toBe("realtime");
    expect(body.session.model).toBe(REALTIME_MODEL);
    expect(body.session.audio.output.voice).toBe(REALTIME_VOICE);
    expect(body.session.tool_choice).toBe("auto");
    expect(body.session.tools.map((tool) => tool.name)).toEqual([
      "get_current_email",
      "next_email",
      "previous_email",
      "repeat",
      "read_full",
      "mark_done",
      "dismiss",
      "mark_reply_owed",
      "mark_todo",
      "mark_waiting",
      "mark_fyi",
      "mark_junk",
      "reopen",
      "set_bucket",
      "set_priority",
      "add_tag",
      "add_note",
      "append_note",
      "replace_note",
      "set_queue",
    ]);
  });

  it("applies butler voice and speech pace settings", () => {
    const body = buildRealtimeClientSecretRequest({
      voice: "cedar",
      speed: SESSION_SPEEDS.fast,
      persona: "butler",
    });

    expect(body.session.audio.output.voice).toBe("cedar");
    expect("speed" in body.session).toBe(false);
    expect(body.session.instructions).toContain("executive butler");
    expect(body.session.instructions).toContain("brisk pace");
  });

  it("parses a valid client secret response", () => {
    expect(
      parseClientSecretResponse({
        value: "ek_test",
        expires_at: 1781221656,
        session: { id: "sess_123", model: "gpt-realtime-2" },
      })
    ).toEqual({
      value: "ek_test",
      expires_at: 1781221656,
      session: { id: "sess_123", model: "gpt-realtime-2" },
    });
  });

  it("rejects malformed client secret responses", () => {
    expect(() => parseClientSecretResponse({ expires_at: 123 })).toThrow(
      "OpenAI client secret response missing value"
    );
  });
});
