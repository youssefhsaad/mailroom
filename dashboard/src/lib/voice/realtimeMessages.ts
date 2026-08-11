import type { TriageItem } from "../types";
import type { VoiceToolResult } from "./tools";

export function currentEmailPrompt(item: TriageItem): string {
  return [
    "Current email for narration:",
    `Item ID: ${item.id}`,
    `Subject: ${item.thread_subject || "(no subject)"}`,
    `Sender: ${item.sender}`,
    `Account: ${item.account}`,
    `Date: ${item.date || "unknown"}`,
    `Bucket: ${item.bucket}`,
    `Priority: ${item.priority}`,
    `Tags: ${item.tags.length ? item.tags.join(", ") : "none"}`,
    `Note: ${item.note || "none"}`,
    `Message refs: ${item.message_refs.length ? item.message_refs.join(", ") : "none"}`,
    `Summary: ${item.summary || "No summary available."}`,
    `Suggested action: ${item.suggested_action || "No suggested action."}`,
    "Narrate this in one or two concise spoken sentences, then suggest the next action.",
  ].join("\n");
}

export function commandResultPrompt(
  rawCommand: string,
  result: VoiceToolResult
): string {
  const lines = [
    `The user used a dashboard control: ${rawCommand}.`,
    `Local dashboard result: ${result.message}`,
  ];

  if (result.nextItem) {
    lines.push(
      "",
      "The dashboard advanced to the next open email.",
      currentEmailPrompt(result.nextItem)
    );
  } else if (result.item && result.item.status === "open") {
    lines.push("", currentEmailPrompt(result.item));
  }

  if (result.fullText) {
    lines.push(
      "",
      `Read or summarize this full email body for the user:\n\n${result.fullText.slice(0, 12000)}`
    );
  }

  return lines.join("\n");
}
