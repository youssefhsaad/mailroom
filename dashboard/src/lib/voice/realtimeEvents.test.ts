import { describe, expect, it } from "vitest";
import {
  sendRealtimeUserPrompt,
  updateRealtimeResponseState,
  type RealtimeResponseState,
} from "./realtimeEvents";

describe("updateRealtimeResponseState", () => {
  it("tracks whether a realtime response is active", () => {
    const state: RealtimeResponseState = { active: false };

    updateRealtimeResponseState(state, { type: "response.created" });
    expect(state.active).toBe(true);

    updateRealtimeResponseState(state, { type: "response.done" });
    expect(state.active).toBe(false);
  });
});

describe("sendRealtimeUserPrompt", () => {
  it("cancels an active response before requesting a new one", () => {
    const state: RealtimeResponseState = { active: true };
    const events: unknown[] = [];

    const sent = sendRealtimeUserPrompt(
      (event) => {
        events.push(event);
        return true;
      },
      state,
      "Local action completed."
    );

    expect(sent).toBe(true);
    expect(state.active).toBe(true);
    expect(events).toEqual([
      { type: "response.cancel" },
      {
        type: "conversation.item.create",
        item: {
          type: "message",
          role: "user",
          content: [{ type: "input_text", text: "Local action completed." }],
        },
      },
      { type: "response.create" },
    ]);
  });
});
