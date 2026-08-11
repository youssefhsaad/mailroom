function extractOpenAIError(raw: string): string {
  if (!raw.trim()) return "";

  try {
    const parsed = JSON.parse(raw) as {
      error?: { message?: unknown; code?: unknown; type?: unknown };
    };
    const message = parsed.error?.message;
    return typeof message === "string" ? message : raw.trim();
  } catch {
    return raw.trim();
  }
}

export async function realtimeSdpErrorMessage(
  response: Response
): Promise<string> {
  const raw = await response.text();
  const detail = extractOpenAIError(raw) || response.statusText;
  const punctuatedDetail = /[.!?]$/.test(detail) ? detail : `${detail}.`;
  const retryAfter = response.headers.get("retry-after");
  const requestId = response.headers.get("x-request-id");

  return [
    `OpenAI Realtime rejected the WebRTC session with ${response.status}: ${punctuatedDetail}`,
    retryAfter ? `Retry after ${retryAfter} seconds.` : "",
    requestId ? `Request id: ${requestId}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
