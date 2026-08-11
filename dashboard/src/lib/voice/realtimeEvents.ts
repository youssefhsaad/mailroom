export interface RealtimeResponseState {
  active: boolean;
}

export type RealtimeEventSender = (event: unknown) => boolean;

export function updateRealtimeResponseState(
  state: RealtimeResponseState,
  event: Record<string, unknown>
): void {
  if (event.type === "response.created") {
    state.active = true;
  }
  if (
    event.type === "response.done" ||
    event.type === "response.cancelled" ||
    event.type === "response.function_call_arguments.done"
  ) {
    state.active = false;
  }
}

export function sendRealtimeUserPrompt(
  sendEvent: RealtimeEventSender,
  state: RealtimeResponseState,
  text: string
): boolean {
  if (state.active) {
    sendEvent({ type: "response.cancel" });
    state.active = false;
  }

  const sent = sendEvent({
    type: "conversation.item.create",
    item: {
      type: "message",
      role: "user",
      content: [{ type: "input_text", text }],
    },
  });

  if (!sent) return false;

  const responseSent = sendEvent({ type: "response.create" });
  if (responseSent) state.active = true;
  return responseSent;
}
