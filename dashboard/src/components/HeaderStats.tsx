"use client";

import {
  BUCKET_LABELS,
  BUCKET_ORDER,
  type Bucket,
  type Priority,
  type Stats,
} from "@/lib/types";
import { BUCKET_DOT, formatStamp, relativeTime } from "@/lib/format";

export default function HeaderStats({
  stats,
  onReseed,
  reseeding,
  activeBucket,
  onBucketSelect,
  activePriority,
  onPrioritySelect,
}: {
  stats: Stats;
  onReseed: () => void;
  reseeding: boolean;
  activeBucket?: Bucket;
  onBucketSelect: (bucket: Bucket) => void;
  activePriority?: Priority;
  onPrioritySelect: (priority: Priority) => void;
}) {
  const open = (b: string) =>
    stats.byBucket.find((x) => x.bucket === b)?.open ?? 0;

  return (
    <header className="border-b border-line bg-paper-raised/70 backdrop-blur">
      <div className="mx-auto max-w-[1400px] px-6 pt-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-caps text-accent-soft">
              Inbox operations
            </p>
            <h1 className="mt-1 font-display text-[34px] font-semibold leading-none tracking-tight text-ink">
              Triage
            </h1>
            <p className="mt-2 max-w-md text-[13px] leading-relaxed text-ink-mute">
              {stats.open.toLocaleString()} open of{" "}
              {stats.total.toLocaleString()} live items across a{" "}
              {stats.meta.window_days}-day window.{" "}
              {stats.highOpen > 0 ? (
                <span className="font-medium text-accent">
                  {stats.highOpen} high-priority need attention.
                </span>
              ) : (
                <span>No high-priority items waiting.</span>
              )}
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <button
              onClick={onReseed}
              disabled={reseeding}
              className="group inline-flex items-center gap-2 rounded-lg border border-line-strong bg-paper px-3.5 py-2 text-[12px] font-semibold text-ink-soft transition hover:border-accent hover:text-accent disabled:opacity-50"
            >
              <span
                className={`inline-block transition-transform ${
                  reseeding ? "animate-spin" : "group-hover:rotate-180"
                }`}
              >
                ↻
              </span>
              {reseeding ? "Resyncing…" : "Resync from JSON"}
            </button>
            <p
              className="text-right font-mono text-[10.5px] leading-tight text-ink-faint"
              suppressHydrationWarning
            >
              generated {formatStamp(stats.meta.generated_at)}
              <br />
              synced {relativeTime(stats.meta.reseeded_at)}
            </p>
          </div>
        </div>

        {/* Bucket count rail — chips are clickable filter toggles */}
        <div className="mt-6 flex flex-wrap gap-2 pb-5">
          <Stat
            label="High open"
            value={stats.highOpen}
            accent
            active={activePriority === "high"}
            onClick={() => onPrioritySelect("high")}
          />
          {BUCKET_ORDER.filter((b) => b !== "junk" && open(b) > 0).map((b) => (
            <Stat
              key={b}
              label={BUCKET_LABELS[b]}
              value={open(b)}
              dot={BUCKET_DOT[b]}
              active={activeBucket === b}
              onClick={() => onBucketSelect(b)}
            />
          ))}
        </div>
      </div>
    </header>
  );
}

function Stat({
  label,
  value,
  dot,
  accent = false,
  active = false,
  onClick,
}: {
  label: string;
  value: number;
  dot?: string;
  accent?: boolean;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={active ? `Clear ${label} filter` : `Filter by ${label}`}
      className={[
        "flex items-center gap-2 rounded-lg border px-3 py-1.5 transition",
        "hover:-translate-y-px hover:shadow-card",
        active
          ? "border-ink bg-ink text-paper shadow-card ring-1 ring-ink"
          : accent
            ? "border-accent/30 bg-accent-wash hover:border-accent/60"
            : "border-line bg-paper-raised hover:border-line-strong",
      ].join(" ")}
    >
      {dot && (
        <span
          className={`h-2 w-2 rounded-full ${active ? "bg-paper" : dot}`}
        />
      )}
      <span
        className={[
          "tabular text-[15px] font-semibold",
          active ? "text-paper" : accent ? "text-accent" : "text-ink",
        ].join(" ")}
      >
        {value.toLocaleString()}
      </span>
      <span
        className={[
          "text-[11px] font-medium uppercase tracking-caps",
          active ? "text-paper/80" : "text-ink-faint",
        ].join(" ")}
      >
        {label}
      </span>
      {active && <span className="ml-0.5 text-[11px] text-paper/70">✕</span>}
    </button>
  );
}
