import { describe, expect, it } from "vitest";
import { realtimeSdpErrorMessage } from "./sdp";

describe("realtimeSdpErrorMessage", () => {
  it("surfaces OpenAI rate limit details from JSON responses", async () => {
    const response = new Response(
      JSON.stringify({
        error: {
          message: "Rate limit reached for realtime sessions.",
          type: "rate_limit_error",
          code: "rate_limit_exceeded",
        },
      }),
      {
        status: 429,
        headers: {
          "retry-after": "60",
          "x-request-id": "req_123",
        },
      }
    );

    await expect(realtimeSdpErrorMessage(response)).resolves.toBe(
      "OpenAI Realtime rejected the WebRTC session with 429: Rate limit reached for realtime sessions. Retry after 60 seconds. Request id: req_123."
    );
  });

  it("falls back to status text when the response body is empty", async () => {
    const response = new Response("", { status: 503, statusText: "Unavailable" });

    await expect(realtimeSdpErrorMessage(response)).resolves.toBe(
      "OpenAI Realtime rejected the WebRTC session with 503: Unavailable."
    );
  });
});
