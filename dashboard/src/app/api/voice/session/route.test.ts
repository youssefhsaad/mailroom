import { afterEach, describe, expect, it, vi } from "vitest";
import { buildRealtimeClientSecretRequest } from "../../../../lib/voice/realtime";
import { POST } from "./route";

const originalApiKey = process.env.OPENAI_API_KEY;
const originalSafetyId = process.env.OPENAI_SAFETY_IDENTIFIER;

afterEach(() => {
  process.env.OPENAI_API_KEY = originalApiKey;
  process.env.OPENAI_SAFETY_IDENTIFIER = originalSafetyId;
  vi.unstubAllGlobals();
});

describe("POST /api/voice/session", () => {
  it("returns a clear error when OPENAI_API_KEY is missing", async () => {
    delete process.env.OPENAI_API_KEY;

    const res = await POST(
      new Request("http://localhost/api/voice/session", { method: "POST" })
    );

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({
      error: "OPENAI_API_KEY is required to start voice mode",
    });
  });

  it("mints an OpenAI Realtime client secret", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    process.env.OPENAI_SAFETY_IDENTIFIER = "email-triage-test";
    const fetchMock = vi.fn(async () =>
      Response.json({
        value: "ek_test",
        expires_at: 1781221656,
        session: { id: "sess_123", model: "gpt-realtime-2" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      new Request("http://localhost/api/voice/session", { method: "POST" })
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.openai.com/v1/realtime/client_secrets",
      expect.objectContaining({
        method: "POST",
        cache: "no-store",
        headers: {
          authorization: "Bearer sk-test",
          "content-type": "application/json",
          "OpenAI-Safety-Identifier": "email-triage-test",
        },
        body: JSON.stringify(buildRealtimeClientSecretRequest()),
      })
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      value: "ek_test",
      expires_at: 1781221656,
      session: { id: "sess_123", model: "gpt-realtime-2" },
    });
  });

  it("forwards requested voice settings to OpenAI", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    const fetchMock = vi.fn(async () =>
      Response.json({
        value: "ek_test",
        expires_at: 1781221656,
        session: { id: "sess_123", model: "gpt-realtime-2" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await POST(
      new Request("http://localhost/api/voice/session", {
        method: "POST",
        body: JSON.stringify({
          voice: "cedar",
          speed: 1.25,
          persona: "butler",
        }),
      })
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.openai.com/v1/realtime/client_secrets",
      expect.objectContaining({
        body: JSON.stringify(
          buildRealtimeClientSecretRequest({
            voice: "cedar",
            speed: 1.25,
            persona: "butler",
          })
        ),
      })
    );
  });
});
