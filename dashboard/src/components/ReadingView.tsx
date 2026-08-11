"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BUCKET_LABELS,
  type Bucket,
  type TriageItem,
} from "@/lib/types";
import { fetchBody, type BodyResult } from "@/lib/api";
import { PriorityBadge } from "./Badges";
import {
  BUCKET_DOT,
  formatMessageDate,
  parseSender,
  shortAccount,
} from "@/lib/format";

interface Props {
  item: TriageItem;
  onClose: () => void;
  onStatus: (id: string, status: TriageItem["status"]) => void;
  onBucket: (id: string, bucket: Bucket) => void;
  onTags: (id: string, tags: string[]) => void;
  onNote: (id: string, note: string) => void;
}

const REBUCKET_OPTIONS: Bucket[] = [
  "respond",
  "action",
  "waiting",
  "fyi",
  "unsorted",
  "junk",
];

/**
 * Wrap raw email HTML so remote content can be gated. When images are blocked
 * we neutralize loading of remote subresources via a restrictive CSP meta tag.
 * Combined with a fully sandboxed iframe (no allow-scripts), nothing executes.
 */
function buildSrcDoc(html: string, allowRemote: boolean): string {
  const csp = allowRemote
    ? "default-src 'none'; img-src * data:; style-src 'unsafe-inline'; font-src *;"
    : "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline';";
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<base target="_blank">
<style>
  html,body{margin:0;padding:16px;background:#fbf9f4;color:#1c1a17;
    font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
    word-break:break-word;overflow-wrap:anywhere;}
  img{max-width:100%;height:auto;}
  a{color:#b1411f;}
  table{max-width:100%;}
  pre{white-space:pre-wrap;}
</style>
</head>
<body>${html}</body>
</html>`;
}

export default function ReadingView({
  item,
  onClose,
  onStatus,
  onBucket,
  onTags,
  onNote,
}: Props) {
  const [body, setBody] = useState<BodyResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [allowRemote, setAllowRemote] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(false);
    fetchBody(item.id)
      .then(setBody)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [item.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const { name, email } = parseSender(item.sender);
  const dateLabel = formatMessageDate(item.date);
  const closed = item.status !== "open";

  const hasHtml = !!body && body.found && !body.empty && body.html.trim() !== "";
  const hasText = !!body && body.found && !body.empty && body.text.trim() !== "";

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Scrim */}
      <button
        className="absolute inset-0 animate-fade bg-ink/30 backdrop-blur-[1px]"
        onClick={onClose}
        aria-label="Close reading view"
      />

      {/* Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Reading: ${item.thread_subject || "message"}`}
        className="relative flex h-full w-full max-w-[680px] animate-rise flex-col border-l border-line bg-paper shadow-lift"
        style={{ animationDuration: "0.28s" }}
      >
        {/* Header */}
        <div className="shrink-0 border-b border-line bg-paper-raised px-6 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="mb-1.5 flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${BUCKET_DOT[item.bucket]}`}
                />
                <span className="font-mono text-[10.5px] uppercase tracking-caps text-ink-mute">
                  {BUCKET_LABELS[item.bucket]}
                </span>
                <PriorityBadge priority={item.priority} />
                {closed && (
                  <span className="rounded-md bg-accent-wash px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                    {item.status}
                  </span>
                )}
              </div>
              <h2 className="font-display text-[19px] font-semibold leading-snug text-ink">
                {item.thread_subject || "(no subject)"}
              </h2>
              <p className="mt-1 text-[12.5px] text-ink-mute">
                <span className="text-ink-soft">{name}</span>
                {email && <span className="text-ink-faint"> · {email}</span>}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-ink-faint">
                {shortAccount(item.account)}
                {dateLabel && <span> · {dateLabel}</span>}
              </p>
            </div>
            <button
              onClick={onClose}
              className="shrink-0 rounded-md border border-line bg-paper px-2.5 py-1 text-[12px] font-semibold text-ink-mute transition hover:border-line-strong hover:text-ink"
            >
              Close ✕
            </button>
          </div>

          {/* Tags + note editors */}
          <TagEditor
            tags={item.tags}
            onAdd={(t) =>
              !item.tags.includes(t) && onTags(item.id, [...item.tags, t])
            }
            onRemove={(t) =>
              onTags(
                item.id,
                item.tags.filter((x) => x !== t)
              )
            }
          />
          <NoteEditor note={item.note} onSave={(n) => onNote(item.id, n)} />
        </div>

        {/* Body */}
        <div className="relative flex-1 overflow-hidden">
          {loading && (
            <div className="flex h-full items-center justify-center">
              <span className="font-mono text-[12px] text-ink-faint">
                loading message…
              </span>
            </div>
          )}

          {!loading && error && (
            <Notice
              title="Couldn’t load body"
              detail="Something went wrong reading bodies.json."
              action={{ label: "Retry", onClick: load }}
            />
          )}

          {!loading && !error && body && !body.found && (
            <Notice
              title="Body not fetched yet"
              detail="This message isn’t in bodies.json yet. The background job may still be running — try Resync."
              action={{ label: "Check again", onClick: load }}
            />
          )}

          {!loading && !error && body && body.found && body.empty && (
            <Notice
              title="Body not fetched yet"
              detail="An entry exists but is still empty. Try again shortly."
              action={{ label: "Check again", onClick: load }}
            />
          )}

          {!loading && !error && hasHtml && (
            <HtmlBody html={body!.html} allowRemote={allowRemote} />
          )}

          {!loading && !error && !hasHtml && hasText && (
            <pre className="h-full overflow-auto whitespace-pre-wrap break-words px-6 py-5 text-[13.5px] leading-relaxed text-ink-soft scrollbar-thin">
              {body!.text}
            </pre>
          )}
        </div>

        {/* Footer: remote-image toggle + actions */}
        <div className="shrink-0 border-t border-line bg-paper-raised px-6 py-3">
          {hasHtml && (
            <label className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
              <input
                type="checkbox"
                checked={allowRemote}
                onChange={(e) => setAllowRemote(e.target.checked)}
                className="accent-accent"
              />
              Load remote images
              <span className="text-ink-faint">
                (off by default for privacy)
              </span>
            </label>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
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
              <span>move to</span>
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
      </aside>
    </div>
  );
}

function HtmlBody({
  html,
  allowRemote,
}: {
  html: string;
  allowRemote: boolean;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  // Render into a fully sandboxed iframe: sandbox="" removes ALL capabilities
  // (no scripts, no same-origin, no forms, no popups). Email content can never
  // execute. srcDoc carries a CSP that further gates remote subresources.
  return (
    <iframe
      ref={ref}
      title="message body"
      sandbox=""
      referrerPolicy="no-referrer"
      srcDoc={buildSrcDoc(html, allowRemote)}
      className="h-full w-full border-0 bg-paper-raised"
    />
  );
}

function Notice({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-10 text-center">
      <p className="font-display text-lg text-ink-soft">{title}</p>
      <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-ink-faint">
        {detail}
      </p>
      {action && (
        <button
          onClick={action.onClick}
          className="mt-4 rounded-lg border border-line-strong bg-paper px-3.5 py-2 text-[12px] font-semibold text-ink-soft transition hover:border-accent hover:text-accent"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

// --- compact tag + note editors (drawer variants) --------------------------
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
    if (draft.trim()) onAdd(draft.trim());
    setDraft("");
    setAdding(false);
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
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
