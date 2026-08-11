"use client";

import { useEffect, useRef, useState } from "react";
import {
  BUCKETS,
  BUCKET_LABELS,
  type Bucket,
  type TriageItem,
} from "@/lib/types";
import { PriorityBadge, Pill } from "./Badges";
import {
  formatMessageDate,
  initials,
  parseSender,
  seedColor,
  shortAccount,
} from "@/lib/format";

interface Props {
  item: TriageItem;
  onStatus: (id: string, status: TriageItem["status"]) => void;
  onBucket: (id: string, bucket: Bucket) => void;
  onTags: (id: string, tags: string[]) => void;
  onNote: (id: string, note: string) => void;
  onOpen: (item: TriageItem) => void;
  index: number;
}

const REBUCKET_OPTIONS: Bucket[] = [
  "respond",
  "action",
  "waiting",
  "fyi",
  "unsorted",
  "junk",
];

export default function ItemCard({
  item,
  onStatus,
  onBucket,
  onTags,
  onNote,
  onOpen,
  index,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const { name, email } = parseSender(item.sender);
  const high = item.priority === "high";
  const closed = item.status !== "open";
  const dateLabel = formatMessageDate(item.date);

  const addTag = (raw: string) => {
    const t = raw.trim();
    if (!t || item.tags.includes(t)) return;
    onTags(item.id, [...item.tags, t]);
  };
  const removeTag = (t: string) =>
    onTags(
      item.id,
      item.tags.filter((x) => x !== t)
    );

  return (
    <article
      className={[
        "group relative animate-rise rounded-xl border bg-paper-raised shadow-card transition",
        "hover:-translate-y-px hover:shadow-lift",
        high ? "border-accent/30" : "border-line",
        closed ? "opacity-60" : "",
      ].join(" ")}
      style={{ animationDelay: `${Math.min(index, 14) * 22}ms` }}
    >
      {high && !closed && (
        <span className="absolute left-0 top-4 h-7 w-[3px] -translate-x-px rounded-r bg-accent" />
      )}
      <div className="flex items-start gap-3 p-4">
        <div
          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-paper-raised"
          style={{ backgroundColor: seedColor(email || name) }}
          aria-hidden
        >
          {initials(name)}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate font-display text-[15px] font-medium leading-snug text-ink">
                <button
                  onClick={() => onOpen(item)}
                  className="truncate text-left underline-offset-2 transition hover:text-accent hover:underline"
                  title="Read full message"
                >
                  {item.thread_subject || "(no subject)"}
                </button>
              </h3>
              <p className="mt-0.5 truncate text-[12.5px] text-ink-mute">
                <span className="text-ink-soft">{name}</span>
                {email && <span className="text-ink-faint"> · {email}</span>}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <PriorityBadge priority={item.priority} />
              {dateLabel && (
                <time
                  dateTime={item.date}
                  className="tabular whitespace-nowrap font-mono text-[10.5px] text-ink-faint"
                  title={item.date}
                >
                  {dateLabel}
                </time>
              )}
            </div>
          </div>

          <p
            className={[
              "mt-2 text-[13px] leading-relaxed text-ink-soft",
              expanded ? "" : "line-clamp-2",
            ].join(" ")}
          >
            {item.summary || "No summary available."}
          </p>

          {item.suggested_action && (
            <div className="mt-2 flex items-center gap-1.5 text-[12px] text-ink-mute">
              <span className="font-mono text-[10px] uppercase tracking-caps text-accent-soft">
                suggests
              </span>
              <span className="italic">{item.suggested_action}</span>
            </div>
          )}

          {/* Tags */}
          <TagEditor tags={item.tags} onAdd={addTag} onRemove={removeTag} />

          {/* Note */}
          <NoteEditor
            note={item.note}
            onSave={(n) => onNote(item.id, n)}
          />

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              onClick={() => onOpen(item)}
              className="inline-flex items-center gap-1 rounded-md border border-line bg-paper px-1.5 py-0.5 text-[11px] font-semibold text-ink-soft transition hover:border-accent hover:text-accent"
              title="Read full message"
            >
              ¶ Read
            </button>
            <Pill tone="ghost">{shortAccount(item.account)}</Pill>
            {item.message_refs.length > 1 && (
              <Pill tone="neutral">{item.message_refs.length} msgs</Pill>
            )}
            {closed && (
              <Pill tone="accent">
                {item.status === "done" ? "done" : "dismissed"}
              </Pill>
            )}
            {item.summary.length > 110 && (
              <button
                onClick={() => setExpanded((v) => !v)}
                className="text-[11px] font-medium text-ink-faint underline-offset-2 hover:text-accent hover:underline"
              >
                {expanded ? "less" : "more"}
              </button>
            )}
          </div>

          {/* Action row reveals on hover / focus-within for a calm default state */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100">
            {item.status !== "done" && (
              <ActionBtn onClick={() => onStatus(item.id, "done")} accent>
                ✓ Done
              </ActionBtn>
            )}
            {item.status !== "dismissed" && (
              <ActionBtn onClick={() => onStatus(item.id, "dismissed")}>
                Dismiss
              </ActionBtn>
            )}
            {closed && (
              <ActionBtn onClick={() => onStatus(item.id, "open")}>
                Reopen
              </ActionBtn>
            )}
            <label className="ml-auto flex items-center gap-1.5 text-[11px] text-ink-faint">
              <span className="hidden sm:inline">move to</span>
              <select
                value={item.bucket}
                onChange={(e) => onBucket(item.id, e.target.value as Bucket)}
                className="cursor-pointer rounded-md border border-line bg-paper px-2 py-1 text-[11px] font-medium text-ink-soft outline-none transition hover:border-line-strong focus:border-accent"
              >
                {REBUCKET_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {BUCKET_LABELS[b]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>
    </article>
  );
}

function TagEditor({
  tags,
  onAdd,
  onRemove,
}: {
  tags: string[];
  onAdd: (t: string) => void;
  onRemove: (t: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);

  const commit = () => {
    if (draft.trim()) onAdd(draft);
    setDraft("");
    setAdding(false);
  };

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
      {tags.map((t) => (
        <span
          key={t}
          className="inline-flex items-center gap-1 rounded-md bg-accent-wash px-1.5 py-0.5 text-[11px] font-medium text-accent"
        >
          {t}
          <button
            onClick={() => onRemove(t)}
            className="text-accent/60 hover:text-accent"
            aria-label={`Remove tag ${t}`}
          >
            ✕
          </button>
        </span>
      ))}
      {adding ? (
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") {
              setDraft("");
              setAdding(false);
            }
          }}
          placeholder="tag…"
          className="w-20 rounded-md border border-line bg-paper px-1.5 py-0.5 text-[11px] text-ink outline-none focus:border-accent"
        />
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="rounded-md border border-dashed border-line-strong px-1.5 py-0.5 text-[11px] font-medium text-ink-faint transition hover:border-accent hover:text-accent"
        >
          + tag
        </button>
      )}
    </div>
  );
}

function NoteEditor({
  note,
  onSave,
}: {
  note: string;
  onSave: (n: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note);
  const taRef = useRef<HTMLTextAreaElement>(null);

  // Keep local draft in sync when the item refreshes from the server.
  useEffect(() => {
    if (!editing) setDraft(note);
  }, [note, editing]);

  useEffect(() => {
    if (editing) taRef.current?.focus();
  }, [editing]);

  const commit = () => {
    if (draft !== note) onSave(draft);
    setEditing(false);
  };

  if (editing) {
    return (
      <textarea
        ref={taRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commit();
          if (e.key === "Escape") {
            setDraft(note);
            setEditing(false);
          }
        }}
        rows={2}
        placeholder="Add a note… (⌘↵ to save, esc to cancel)"
        className="mt-2 w-full resize-y rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[12.5px] leading-relaxed text-ink outline-none focus:border-accent"
      />
    );
  }

  if (note) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="mt-2 block w-full rounded-lg border-l-2 border-accent/40 bg-paper-sunk/60 px-2.5 py-1.5 text-left text-[12.5px] leading-relaxed text-ink-soft transition hover:bg-paper-sunk"
      >
        <span className="font-mono text-[9.5px] uppercase tracking-caps text-ink-faint">
          note
        </span>
        <span className="mt-0.5 block whitespace-pre-wrap">{note}</span>
      </button>
    );
  }

  return (
    <button
      onClick={() => setEditing(true)}
      className="mt-2 text-[11px] font-medium text-ink-faint underline-offset-2 transition hover:text-accent hover:underline"
    >
      + note
    </button>
  );
}

function ActionBtn({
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
        "rounded-md px-2.5 py-1 text-[11px] font-semibold transition",
        accent
          ? "bg-accent text-paper-raised hover:bg-accent/90"
          : "border border-line bg-paper text-ink-soft hover:border-line-strong hover:bg-paper-sunk",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

// Ensure all buckets are referenced so exhaustiveness stays honest.
void BUCKETS;
