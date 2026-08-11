"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createVoiceSession,
  fetchBody,
  fetchItems,
  patchBucket,
  patchNote,
  patchPriority,
  patchStatus,
  patchTags,
} from "@/lib/api";
import type { Bucket, ItemFilters, Priority, TriageItem } from "@/lib/types";
import {
  microphoneErrorMessage,
  requestMicrophoneStream,
} from "@/lib/voice/mic";
import { buildQueue, type QueueScope } from "@/lib/voice/queue";
import { realtimeSdpErrorMessage } from "@/lib/voice/sdp";
import {
  commandResultPrompt,
  currentEmailPrompt,
} from "@/lib/voice/realtimeMessages";
import {
  sendRealtimeUserPrompt,
  updateRealtimeResponseState,
  type RealtimeResponseState,
} from "@/lib/voice/realtimeEvents";
import {
  dispatchVoiceTool,
  parseTextCommand,
  type VoiceRuntime,
  type VoiceToolName,
} from "@/lib/voice/tools";
import type { VoiceSessionSettings } from "@/lib/voice/realtime";
import {
  shouldRemoveFromVoiceQueue,
  withNextOpenItemAfterClose,
} from "@/lib/voice/queueRemoval";

type VoiceStatus = "idle" | "connecting" | "listening" | "speaking" | "error";

export interface TranscriptLine {
  id: string;
  speaker: "assistant" | "user" | "system";
  text: string;
}

export interface VoiceSessionState {
  status: VoiceStatus;
  error: string | null;
  queue: TriageItem[];
  current: TriageItem | null;
  transcript: TranscriptLine[];
  start: () => Promise<void>;
  stop: () => void;
  runTextCommand: (raw: string) => Promise<void>;
  narrateCurrent: () => void;
}

interface Args {
  items: TriageItem[];
  onLocalPatch: (id: string, patch: Partial<TriageItem>) => void;
  onRefresh: () => void;
  settings?: VoiceSessionSettings;
}

function line(
  speaker: TranscriptLine["speaker"],
  text: string
): TranscriptLine {
  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    speaker,
    text,
  };
}

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function pickPatchHandlers(patch: Partial<TriageItem>): {
  status?: TriageItem["status"];
  bucket?: Bucket;
  priority?: Priority;
  tags?: string[];
  note?: string;
} {
  return {
    status: patch.status,
    bucket: patch.bucket,
    priority: patch.priority,
    tags: patch.tags,
    note: patch.note,
  };
}

function hasActiveScope(scope: QueueScope): boolean {
  return Object.values(scope).some((value) => {
    if (Array.isArray(value)) return value.length > 0;
    return value !== undefined && value !== false && value !== "";
  });
}

function scopeToFilters(scope: QueueScope): ItemFilters {
  return {
    bucket: scope.bucket,
    priority: scope.priority,
    account: scope.account,
    status: scope.status,
    search: scope.search,
    tags: scope.tags,
    since: scope.since,
    until: scope.until,
    sort: scope.sort,
    includeClosed:
      scope.includeClosed ?? Boolean(scope.status && scope.status !== "open"),
    includeJunk: scope.includeJunk ?? scope.bucket === "junk",
  };
}

function realtimeErrorMessage(event: Record<string, unknown>): string {
  const error = event.error;
  if (!error || typeof error !== "object") {
    return "Realtime session reported an error.";
  }

  const message = (error as { message?: unknown }).message;
  if (typeof message === "string" && message.trim()) {
    return `Realtime error: ${message.trim()}`;
  }

  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" && code.trim()) {
    return `Realtime error: ${code.trim()}`;
  }

  return "Realtime session reported an error.";
}

export function useVoiceSession({
  items,
  onLocalPatch,
  onRefresh,
  settings,
}: Args): VoiceSessionState {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<QueueScope>({ bucket: "unsorted" });
  const [voiceItems, setVoiceItems] = useState<TriageItem[]>(items);
  const [usingVoiceItems, setUsingVoiceItems] = useState(false);
  const [removedVoiceItemIds, setRemovedVoiceItemIds] = useState<Set<string>>(
    () => new Set()
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const realtimeResponseRef = useRef<RealtimeResponseState>({ active: false });

  useEffect(() => {
    if (!usingVoiceItems) setVoiceItems(items);
  }, [items, usingVoiceItems]);

  const visibleVoiceItems = useMemo(
    () => voiceItems.filter((item) => !removedVoiceItemIds.has(item.id)),
    [removedVoiceItemIds, voiceItems]
  );
  const queue = useMemo(
    () => buildQueue(visibleVoiceItems, scope),
    [scope, visibleVoiceItems]
  );
  const current = queue[currentIndex] ?? null;

  useEffect(() => {
    setCurrentIndex((index) =>
      queue.length === 0 ? 0 : Math.min(index, queue.length - 1)
    );
  }, [queue.length]);

  const append = useCallback(
    (speaker: TranscriptLine["speaker"], text: string) => {
      setTranscript((prev) => [...prev, line(speaker, text)]);
    },
    []
  );

  const sendEvent = useCallback((event: unknown) => {
    const dc = dcRef.current;
    if (!dc || dc.readyState !== "open") return false;
    dc.send(JSON.stringify(event));
    return true;
  }, []);

  const requestRealtimeResponse = useCallback(() => {
    const sent = sendEvent({ type: "response.create" });
    if (sent) realtimeResponseRef.current.active = true;
    return sent;
  }, [sendEvent]);

  const sendUserPrompt = useCallback(
    (text: string) =>
      sendRealtimeUserPrompt(sendEvent, realtimeResponseRef.current, text),
    [sendEvent]
  );

  const narrateItem = useCallback(
    (item: TriageItem | null = current) => {
      if (!item) {
        append("system", "No emails are in the current queue.");
        return;
      }
      sendUserPrompt(currentEmailPrompt(item));
    },
    [append, current, sendUserPrompt]
  );

  const move = useCallback(
    (delta: number): TriageItem | null => {
      const bounded = Math.max(0, Math.min(queue.length - 1, currentIndex + delta));
      const next = queue[bounded] ?? null;
      setCurrentIndex(bounded);
      return next;
    },
    [currentIndex, queue]
  );

  const runtime = useCallback((): VoiceRuntime => {
    return {
      getCurrentItem: () => queue[currentIndex] ?? null,
      move,
      setQueue: async (nextScope) => {
        setScope(nextScope);
        setCurrentIndex(0);
        setRemovedVoiceItemIds(new Set());
        const shouldFetch = hasActiveScope(nextScope);
        setUsingVoiceItems(shouldFetch);
        if (!shouldFetch) {
          setVoiceItems(items);
          return buildQueue(items, nextScope);
        }

        try {
          const result = await fetchItems(scopeToFilters(nextScope));
          setVoiceItems(result.items);
          return buildQueue(result.items, nextScope);
        } catch {
          return buildQueue(voiceItems, nextScope);
        }
      },
      patchCurrent: async (patch) => {
        const item = queue[currentIndex] ?? null;
        if (!item) return null;

        const normalized = pickPatchHandlers(patch);
        setVoiceItems((prev) =>
          prev.map((candidate) =>
            candidate.id === item.id ? { ...candidate, ...normalized } : candidate
          )
        );
        onLocalPatch(item.id, normalized);

        let updated: TriageItem | null = null;
        if (normalized.status) {
          updated = await patchStatus(item.id, normalized.status);
        }
        if (normalized.bucket) {
          updated = await patchBucket(item.id, normalized.bucket);
        }
        if (normalized.priority) {
          updated = await patchPriority(item.id, normalized.priority);
        }
        if (normalized.tags) {
          updated = await patchTags(item.id, normalized.tags);
        }
        if (normalized.note !== undefined) {
          updated = await patchNote(item.id, normalized.note);
        }
        onRefresh();
        return updated;
      },
      fetchBody,
    };
  }, [
    currentIndex,
    items,
    move,
    onLocalPatch,
    onRefresh,
    queue,
    voiceItems,
  ]);

  const handleToolCall = useCallback(
    async (event: Record<string, unknown>) => {
      const name = event.name;
      if (typeof name !== "string") return;

      const args = safeParse(
        typeof event.arguments === "string" ? event.arguments : "{}"
      ) as Record<string, unknown>;
      const result = await dispatchVoiceTool(
        name as VoiceToolName,
        args,
        runtime()
      );
      const currentBeforeAction = queue[currentIndex] ?? null;
      const promptResult = withNextOpenItemAfterClose(
        result,
        name,
        queue,
        currentIndex
      );
      if (
        currentBeforeAction &&
        shouldRemoveFromVoiceQueue(name, result)
      ) {
        setRemovedVoiceItemIds((prev) => {
          const next = new Set(prev);
          next.add(currentBeforeAction.id);
          return next;
        });
      }

      append("system", result.message);
      sendEvent({
        type: "conversation.item.create",
        item: {
          type: "function_call_output",
          call_id: event.call_id,
          output: JSON.stringify(promptResult),
        },
      });

      if (promptResult.fullText) {
        sendEvent({
          type: "conversation.item.create",
          item: {
            type: "message",
            role: "user",
            content: [
              {
                type: "input_text",
                text: `Read or summarize this full email body for the user:\n\n${promptResult.fullText.slice(0, 12000)}`,
              },
            ],
          },
        });
      } else if (promptResult.nextItem) {
        sendEvent({
          type: "conversation.item.create",
          item: {
            type: "message",
            role: "user",
            content: [
              { type: "input_text", text: currentEmailPrompt(promptResult.nextItem) },
            ],
          },
        });
      } else if (
        promptResult.item &&
        promptResult.item.status === "open"
      ) {
        sendEvent({
          type: "conversation.item.create",
          item: {
            type: "message",
            role: "user",
            content: [
              { type: "input_text", text: currentEmailPrompt(promptResult.item) },
            ],
          },
        });
      }

      requestRealtimeResponse();
    },
    [append, currentIndex, queue, requestRealtimeResponse, runtime, sendEvent]
  );

  const handleServerEvent = useCallback(
    (raw: MessageEvent) => {
      const event = safeParse(String(raw.data)) as Record<string, unknown>;
      updateRealtimeResponseState(realtimeResponseRef.current, event);
      if (
        event.type === "response.audio_transcript.delta" &&
        typeof event.delta === "string"
      ) {
        setStatus("speaking");
      }
      if (
        event.type === "response.audio_transcript.done" &&
        typeof event.transcript === "string"
      ) {
        append("assistant", event.transcript);
        setStatus("listening");
      }
      if (
        event.type === "conversation.item.input_audio_transcription.completed" &&
        typeof event.transcript === "string"
      ) {
        append("user", event.transcript);
      }
      if (event.type === "response.function_call_arguments.done") {
        void handleToolCall(event);
      }
      if (event.type === "error") {
        append("system", realtimeErrorMessage(event));
      }
    },
    [append, handleToolCall]
  );

  const stop = useCallback(() => {
    dcRef.current?.close();
    pcRef.current?.close();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    dcRef.current = null;
    pcRef.current = null;
    streamRef.current = null;
    realtimeResponseRef.current.active = false;
    setStatus("idle");
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setStatus("connecting");

    try {
      const stream = await requestMicrophoneStream();
      streamRef.current = stream;

      const token = await createVoiceSession(settings);
      const pc = new RTCPeerConnection();
      pcRef.current = pc;

      audioRef.current = new Audio();
      audioRef.current.autoplay = true;
      pc.ontrack = (event) => {
        if (audioRef.current) audioRef.current.srcObject = event.streams[0];
      };

      const [track] = stream.getTracks();
      if (track) pc.addTrack(track, stream);

      const dc = pc.createDataChannel("oai-events");
      dcRef.current = dc;
      dc.addEventListener("message", handleServerEvent);
      dc.addEventListener("open", () => {
        setStatus("listening");
        narrateItem(queue[0] ?? null);
      });

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const sdpResponse = await fetch("https://api.openai.com/v1/realtime/calls", {
        method: "POST",
        body: offer.sdp,
        headers: {
          authorization: `Bearer ${token.value}`,
          "content-type": "application/sdp",
        },
      });

      if (!sdpResponse.ok) {
        throw new Error(await realtimeSdpErrorMessage(sdpResponse));
      }

      await pc.setRemoteDescription({
        type: "answer",
        sdp: await sdpResponse.text(),
      });
    } catch (err) {
      stop();
      const message = microphoneErrorMessage(err);
      setError(message);
      setStatus("error");
      append("system", message);
    }
  }, [append, handleServerEvent, narrateItem, queue, settings, stop]);

  const runTextCommand = useCallback(
    async (raw: string) => {
      const parsed = parseTextCommand(raw);
      if (!parsed) {
        append("system", "Text command was not recognized.");
        return;
      }

      append("user", raw);
      const result = await dispatchVoiceTool(
        parsed.name,
        parsed.args,
        runtime()
      );
      const currentBeforeAction = queue[currentIndex] ?? null;
      const promptResult = withNextOpenItemAfterClose(
        result,
        parsed.name,
        queue,
        currentIndex
      );
      if (
        currentBeforeAction &&
        shouldRemoveFromVoiceQueue(parsed.name, result)
      ) {
        setRemovedVoiceItemIds((prev) => {
          const next = new Set(prev);
          next.add(currentBeforeAction.id);
          return next;
        });
      }
      append("system", result.message);
      sendUserPrompt(commandResultPrompt(raw, promptResult));
      if (result.fullText) append("assistant", result.fullText.slice(0, 1200));
    },
    [append, currentIndex, queue, runtime, sendUserPrompt]
  );

  return {
    status,
    error,
    queue,
    current,
    transcript,
    start,
    stop,
    runTextCommand,
    narrateCurrent: () => narrateItem(current),
  };
}
