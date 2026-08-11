"use client";

import {
  BUCKET_LABELS,
  BUCKET_ORDER,
  PRIORITIES,
  TIME_PRESETS,
  type Bucket,
  type ItemFilters,
  type Priority,
  type Sort,
  type Stats,
  type TimePreset,
} from "@/lib/types";
import { shortAccount } from "@/lib/format";

const PRESET_LABELS: Record<TimePreset, string> = {
  all: "All time",
  "24h": "24h",
  "7d": "7 days",
  "30d": "30 days",
  "90d": "90 days",
};

interface Props {
  filters: ItemFilters;
  setFilters: (f: ItemFilters) => void;
  stats: Stats;
  showBucketFilter: boolean;
}

export default function FilterBar({
  filters,
  setFilters,
  stats,
  showBucketFilter,
}: Props) {
  const patch = (p: Partial<ItemFilters>) => setFilters({ ...filters, ...p });
  const activePreset: TimePreset = filters.since || filters.until
    ? "all"
    : filters.preset ?? "all";
  const usingCustom = !!(filters.since || filters.until);

  const toggleTag = (tag: string) => {
    const cur = filters.tags ?? [];
    patch({
      tags: cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag],
    });
  };

  // Convert between an ISO timestamp and a yyyy-mm-dd input value.
  const toDateInput = (iso?: string) => (iso ? iso.slice(0, 10) : "");

  return (
    <div className="flex flex-col gap-2.5">
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="relative min-w-[220px] flex-1">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint">
          ⌕
        </span>
        <input
          type="text"
          value={filters.search ?? ""}
          onChange={(e) => patch({ search: e.target.value })}
          placeholder="Search sender, subject, summary…"
          className="w-full rounded-lg border border-line bg-paper-raised py-2 pl-9 pr-3 text-[13px] text-ink outline-none transition placeholder:text-ink-faint focus:border-accent focus:bg-paper-raised"
        />
        {filters.search && (
          <button
            onClick={() => patch({ search: "" })}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint hover:text-accent"
            aria-label="Clear search"
          >
            ✕
          </button>
        )}
      </div>

      {showBucketFilter && (
        <Select
          label="Bucket"
          value={filters.bucket ?? ""}
          onChange={(v) =>
            patch({ bucket: (v || undefined) as Bucket | undefined })
          }
          options={[
            { value: "", label: "All buckets" },
            ...BUCKET_ORDER.map((b) => ({ value: b, label: BUCKET_LABELS[b] })),
          ]}
        />
      )}

      <Select
        label="Priority"
        value={filters.priority ?? ""}
        onChange={(v) =>
          patch({ priority: (v || undefined) as Priority | undefined })
        }
        options={[
          { value: "", label: "Any priority" },
          ...PRIORITIES.map((p) => ({
            value: p,
            label: p[0].toUpperCase() + p.slice(1),
          })),
        ]}
      />

      <Select
        label="Account"
        value={filters.account ?? ""}
        onChange={(v) => patch({ account: v || undefined })}
        options={[
          { value: "", label: "All accounts" },
          ...stats.byAccount.map((a) => ({
            value: a.account,
            label: shortAccount(a.account),
          })),
        ]}
      />

      <Toggle
        active={!!filters.includeClosed}
        onClick={() => patch({ includeClosed: !filters.includeClosed })}
      >
        Show closed
      </Toggle>

      {showBucketFilter && (
        <Toggle
          active={!!filters.includeJunk}
          onClick={() => patch({ includeJunk: !filters.includeJunk })}
        >
          Show junk
        </Toggle>
      )}
    </div>

    {/* Secondary row: time range, sort, tags */}
    <div className="flex flex-wrap items-center gap-2.5">
      <div
        className="inline-flex items-center rounded-lg border border-line bg-paper-raised p-0.5"
        role="group"
        aria-label="Time range preset"
      >
        {TIME_PRESETS.map((p) => {
          const on = !usingCustom && activePreset === p;
          return (
            <button
              key={p}
              onClick={() => patch({ preset: p, since: undefined, until: undefined })}
              aria-pressed={on}
              className={[
                "rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition",
                on
                  ? "bg-ink text-paper"
                  : "text-ink-mute hover:text-ink",
              ].join(" ")}
            >
              {PRESET_LABELS[p]}
            </button>
          );
        })}
      </div>

      <label className="flex items-center gap-1.5 text-[11px] text-ink-faint">
        <span>from</span>
        <input
          type="date"
          value={toDateInput(filters.since)}
          onChange={(e) =>
            patch({
              since: e.target.value
                ? new Date(e.target.value + "T00:00:00").toISOString()
                : undefined,
              preset: "all",
            })
          }
          className="rounded-md border border-line bg-paper-raised px-2 py-1 text-[12px] text-ink-soft outline-none focus:border-accent"
        />
        <span>to</span>
        <input
          type="date"
          value={toDateInput(filters.until)}
          onChange={(e) =>
            patch({
              until: e.target.value
                ? new Date(e.target.value + "T23:59:59").toISOString()
                : undefined,
              preset: "all",
            })
          }
          className="rounded-md border border-line bg-paper-raised px-2 py-1 text-[12px] text-ink-soft outline-none focus:border-accent"
        />
        {usingCustom && (
          <button
            onClick={() => patch({ since: undefined, until: undefined })}
            className="text-ink-faint hover:text-accent"
            aria-label="Clear custom date range"
          >
            ✕
          </button>
        )}
      </label>

      <Select
        label="Sort"
        value={filters.sort ?? ""}
        onChange={(v) => patch({ sort: (v || undefined) as Sort | undefined })}
        options={[
          { value: "", label: "Priority order" },
          { value: "newest", label: "Newest first" },
          { value: "oldest", label: "Oldest first" },
        ]}
      />

      {stats.tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-caps text-ink-faint">
            tags
          </span>
          {stats.tags.map((tag) => {
            const on = (filters.tags ?? []).includes(tag);
            return (
              <button
                key={tag}
                onClick={() => toggleTag(tag)}
                aria-pressed={on}
                className={[
                  "rounded-md border px-2 py-0.5 text-[11px] font-medium transition",
                  on
                    ? "border-accent/40 bg-accent-wash text-accent"
                    : "border-line bg-paper-raised text-ink-mute hover:border-line-strong",
                ].join(" ")}
              >
                {tag}
              </button>
            );
          })}
        </div>
      )}
    </div>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="cursor-pointer appearance-none rounded-lg border border-line bg-paper-raised py-2 pl-3 pr-8 text-[12.5px] font-medium text-ink-soft outline-none transition hover:border-line-strong focus:border-accent"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-2.5 text-[10px] text-ink-faint">
        ▾
      </span>
    </label>
  );
}

function Toggle({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={[
        "rounded-lg border px-3 py-2 text-[12px] font-semibold transition",
        active
          ? "border-accent/40 bg-accent-wash text-accent"
          : "border-line bg-paper-raised text-ink-mute hover:border-line-strong",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
