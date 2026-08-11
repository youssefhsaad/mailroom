export function microphoneErrorMessage(error: unknown): string {
  if (
    error instanceof DOMException &&
    (error.name === "NotAllowedError" || error.name === "SecurityError")
  ) {
    return "Microphone access was blocked. Open this page in a regular browser tab, allow microphone permission for ghostwriter.business.example, then press Start mic again.";
  }

  if (
    error instanceof DOMException &&
    (error.name === "NotFoundError" || error.name === "DevicesNotFoundError")
  ) {
    return "No microphone was found for this browser session.";
  }

  return error instanceof Error ? error.message : "Voice mode failed to start";
}

export function requestMicrophoneStream(
  mediaDevices: MediaDevices = navigator.mediaDevices
): Promise<MediaStream> {
  if (!mediaDevices?.getUserMedia) {
    return Promise.reject(
      new Error("This browser does not expose microphone access.")
    );
  }

  return mediaDevices.getUserMedia({ audio: true });
}
