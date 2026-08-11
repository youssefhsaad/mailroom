import { afterEach, describe, expect, it, vi } from "vitest";
import {
  microphoneErrorMessage,
  requestMicrophoneStream,
} from "./mic";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("requestMicrophoneStream", () => {
  it("requests audio from mediaDevices immediately", async () => {
    const stream = { id: "stream-1" } as MediaStream;
    const getUserMedia = vi.fn(() => Promise.resolve(stream));
    const mediaDevices = { getUserMedia } as unknown as MediaDevices;

    const promise = requestMicrophoneStream(mediaDevices);

    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    await expect(promise).resolves.toBe(stream);
  });

  it("maps browser permission failures to an actionable message", () => {
    const error = new DOMException(
      "The request is not allowed by the user agent or the platform in the current context",
      "NotAllowedError"
    );

    expect(microphoneErrorMessage(error)).toBe(
      "Microphone access was blocked. Open this page in a regular browser tab, allow microphone permission for ghostwriter.business.example, then press Start mic again."
    );
  });
});
