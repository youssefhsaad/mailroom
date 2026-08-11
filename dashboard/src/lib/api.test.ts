import { afterEach, describe, expect, it, vi } from "vitest";
import { createVoiceSession } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createVoiceSession", () => {
  it("returns the voice session token from the local API", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        value: "ek_test",
        expires_at: 1781221656,
        session: { id: "sess_123", model: "gpt-realtime-2" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(createVoiceSession()).resolves.toEqual({
      value: "ek_test",
      expires_at: 1781221656,
      session: { id: "sess_123", model: "gpt-realtime-2" },
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/voice/session", {
      method: "POST",
      cache: "no-store",
    });
  });

  it("posts voice settings to the local session endpoint", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        value: "ek_test",
        expires_at: 1781221656,
        session: { id: "sess_123", model: "gpt-realtime-2" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await createVoiceSession({ voice: "cedar", speed: 1.25, persona: "butler" });

    expect(fetchMock).toHaveBeenCalledWith("/api/voice/session", {
      method: "POST",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        voice: "cedar",
        speed: 1.25,
        persona: "butler",
      }),
    });
  });
});
