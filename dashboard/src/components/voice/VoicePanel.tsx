"use client";

import { useMemo, useState } from "react";
import type { TriageItem } from "@/lib/types";
import { formatMessageDate, parseSender, shortAccount } from "@/lib/format";
import { PriorityBadge } from "../Badges";
import { useVoiceSession } from "./useVoiceSession";
import {
  SESSION_SPEEDS,
  type RealtimeVoice,
  type SpeechSpeed,
  type VoiceSessionSettings,
} from "@/lib/voice/realtime";

interface Props {
  items: TriageItem[];
  onLocalPatch: (id: string, patch: Partial<TriageItem>) => void;
  onRefresh: () => void;
}

export default function VoicePanel({ items, onLocalPatch, onRefresh }: Props) {
  const [command, setCommand] = useState("");
  const [voiceId, setVoiceId] = useState<RealtimeVoice>("cedar");
  const [speed, setSpeed] = useState<SpeechSpeed>("normal");
  const voiceSettings = useMemo<VoiceSessionSettings>(
    () => ({
      voice: voiceId,
      speed: SESSION_SPEEDS[speed],
      persona: voiceId === "cedar" ? "butler" : "neutral",
    }),
    [speed, voiceId]
  );
  const voice = useVoiceSession({
    items,
    onLocalPatch,
    onRefresh,
    settings: voiceSettings,
  });
  const sender = voice.current ? parseSender(voice.current.sender) : null;
  const transcript = [...voice.transcript].reverse();
  const settingsLocked = voice.status !== "idle" && voice.status !== "error";

  const submitCommand = async () => {
    const raw = command.trim();
    if (!raw) return;
    setCommand("");
    await voice.runTextCommand(raw);
  };

  return (
    <section className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_380px]">
      <div className="rounded-xl border border-line bg-paper-raised p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold text-ink">
              Voice triage
            </h2>
            <p className="mt-1 text-[13px] text-ink-mute">
              {voice.queue.length} open emails in the current voice queue
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full border border-line bg-paper px-3 py-1 font-mono text-[11px] uppercase tracking-caps text-ink-mute">
              {voice.status}
            </span>
            {voice.status === "idle" || voice.status === "error" ? (
              <button
                onClick={() => void voice.start()}
                className="rounded-lg bg-ink px-4 py-2 text-[13px] font-semibold text-paper transition hover:bg-accent"
              >
                Start mic
              </button>
            ) : (
              <button
                onClick={voice.stop}
                className="rounded-lg border border-line bg-paper px-4 py-2 text-[13px] font-semibold text-ink-soft transition hover:border-accent hover:text-accent"
              >
                Stop
              </button>
            )}
          </div>
        </div>

        {voice.error && (
          <div className="mt-4 rounded-lg border border-accent/30 bg-accent-wash px-3 py-2 text-[13px] text-accent">
            {voice.error}
          </div>
        )}

        <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1fr)]">
          <SegmentedControl
            label="Voice"
            disabled={settingsLocked}
            value={voiceId}
            options={[
              { label: "Butler", value: "cedar" },
              { label: "Standard", value: "marin" },
            ]}
            onChange={(value) => setVoiceId(value as RealtimeVoice)}
          />
          <SegmentedControl
            label="Speed"
            disabled={settingsLocked}
            value={speed}
            options={[
              { label: "Calm", value: "calm" },
              { label: "Normal", value: "normal" },
              { label: "Fast", value: "fast" },
              { label: "Briefing", value: "briefing" },
            ]}
            onChange={(value) => setSpeed(value as SpeechSpeed)}
          />
        </div>

        <div className="mt-5 min-h-[260px] rounded-xl border border-line bg-paper p-5">
          {voice.current ? (
            <article>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <PriorityBadge priority={voice.current.priority} />
                <span className="rounded-md bg-paper-sunk px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-caps text-ink-mute">
                  {voice.current.bucket}
                </span>
                <span className="font-mono text-[11px] text-ink-faint">
                  {formatMessageDate(voice.current.date)}
                </span>
              </div>
              <h3 className="font-display text-[26px] font-semibold leading-tight text-ink">
                {voice.current.thread_subject || "(no subject)"}
              </h3>
              <p className="mt-2 text-[13px] text-ink-mute">
                <span className="text-ink-soft">{sender?.name}</span>
                {sender?.email && (
                  <span className="text-ink-faint"> · {sender.email}</span>
                )}
                <span className="text-ink-faint">
                  {" "}
                  · {shortAccount(voice.current.account)}
                </span>
              </p>
              <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-ink-soft">
                {voice.current.summary || "No summary available."}
              </p>
              {voice.current.suggested_action && (
                <p className="mt-3 text-[13px] italic text-ink-mute">
                  {voice.current.suggested_action}
                </p>
              )}
              <div className="mt-5 flex flex-wrap gap-2">
                <ActionButton onClick={voice.narrateCurrent}>Repeat</ActionButton>
                <ActionButton
                  onClick={() => void voice.runTextCommand("read full")}
                >
                  Read full
                </ActionButton>
                <ActionButton
                  onClick={() => void voice.runTextCommand("reply owed")}
                >
                  Reply owed
                </ActionButton>
                <ActionButton onClick={() => void voice.runTextCommand("to-do")}>
                  To-do
                </ActionButton>
                <ActionButton
                  onClick={() => void voice.runTextCommand("waiting")}
                >
                  Waiting
                </ActionButton>
                <ActionButton onClick={() => void voice.runTextCommand("fyi")}>
                  FYI
                </ActionButton>
                <ActionButton onClick={() => void voice.runTextCommand("junk")}>
                  Junk
                </ActionButton>
                <ActionButton
                  accent
                  onClick={() => void voice.runTextCommand("done")}
                >
                  Done
                </ActionButton>
                <ActionButton
                  onClick={() => void voice.runTextCommand("dismiss")}
                >
                  Dismiss
                </ActionButton>
                <ActionButton onClick={() => void voice.runTextCommand("next")}>
                  Next
                </ActionButton>
                <ActionButton
                  onClick={() => void voice.runTextCommand("reopen")}
                >
                  Reopen
                </ActionButton>
              </div>
            </article>
          ) : (
            <div className="flex min-h-[220px] items-center justify-center text-center">
              <p className="font-display text-xl text-ink-soft">
                No unsorted emails in the queue.
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 flex gap-2">
          <input
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submitCommand();
            }}
            placeholder="Text command: next, read full, done, dismiss, priority high, tag finance"
            className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 py-2 text-[13px] text-ink outline-none transition focus:border-accent"
          />
          <button
            onClick={() => void submitCommand()}
            className="rounded-lg border border-line bg-paper px-3 py-2 text-[13px] font-semibold text-ink-soft transition hover:border-accent hover:text-accent"
          >
            Run
          </button>
        </div>
      </div>

      <aside className="rounded-xl border border-line bg-paper-raised p-4 shadow-card">
        <h3 className="font-display text-lg font-semibold text-ink">
          Transcript
        </h3>
        <div className="mt-3 max-h-[560px] space-y-2 overflow-auto pr-1 scrollbar-thin">
          {voice.transcript.length === 0 ? (
            <p className="text-[13px] text-ink-faint">
              The conversation transcript will appear here.
            </p>
          ) : (
            transcript.map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg border border-line bg-paper px-3 py-2"
              >
                <p className="font-mono text-[10px] uppercase tracking-caps text-ink-faint">
                  {entry.speaker}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-soft">
                  {entry.text}
                </p>
              </div>
            ))
          )}
        </div>
      </aside>
    </section>
  );
}

function SegmentedControl({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  options: { label: string; value: string }[];
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="w-12 shrink-0 font-mono text-[10px] uppercase tracking-caps text-ink-faint">
        {label}
      </span>
      <div className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(74px,1fr))] rounded-lg border border-line bg-paper p-0.5">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={[
                "min-h-8 rounded-md px-2 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
                active
                  ? "bg-ink text-paper"
                  : "text-ink-soft hover:bg-paper-sunk hover:text-ink",
              ].join(" ")}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ActionButton({
  children,
  onClick,
  accent = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  accent?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={[
        "rounded-md px-3 py-1.5 text-[12px] font-semibold transition",
        accent
          ? "bg-accent text-paper transition hover:bg-accent/90"
          : "border border-line bg-paper text-ink-soft hover:border-accent hover:text-accent",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
