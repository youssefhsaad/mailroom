"use client";

import { useState } from "react";
import {
  BUCKET_BLURB,
  BUCKET_LABELS,
  type Bucket,
  type TriageItem,
} from "@/lib/types";
import { BUCKET_DOT } from "@/lib/format";
import ItemCard from "./ItemCard";

interface Props {
  bucket: Bucket;
  items: TriageItem[];
  onStatus: (id: string, status: TriageItem["status"]) => void;
  onBucket: (id: string, bucket: Bucket) => void;
  onTags: (id: string, tags: string[]) => void;
  onNote: (id: string, note: string) => void;
  onOpen: (item: TriageItem) => void;
}

export default function BucketSection({
  bucket,
  items,
  onStatus,
  onBucket,
  onTags,
  onNote,
  onOpen,
}: Props) {
  const [collapsed, setCollapsed] = useState(false);
  if (items.length === 0) return null;
  const highCount = items.filter((i) => i.priority === "high").length;

  return (
    <section className="mb-9">
      <header className="sticky top-0 z-10 -mx-2 mb-3 flex items-center gap-3 bg-paper/85 px-2 py-2 backdrop-blur">
        <button
          onClick={() => setCollapsed((v) => !v)}
          className="flex items-center gap-3 text-left"
          aria-expanded={!collapsed}
        >
          <span
            className={`h-2.5 w-2.5 rounded-full ${BUCKET_DOT[bucket]}`}
            aria-hidden
          />
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink">
            {BUCKET_LABELS[bucket]}
          </h2>
          <span className="tabular rounded-full bg-paper-sunk px-2 py-0.5 text-[11px] font-semibold text-ink-mute">
            {items.length}
          </span>
          {highCount > 0 && (
            <span className="tabular rounded-full bg-accent-wash px-2 py-0.5 text-[11px] font-semibold text-accent">
              {highCount} high
            </span>
          )}
        </button>
        <span className="hidden text-[12px] italic text-ink-faint sm:inline">
          {BUCKET_BLURB[bucket]}
        </span>
        <span
          className="ml-auto select-none text-ink-faint transition"
          aria-hidden
        >
          {collapsed ? "+" : "–"}
        </span>
      </header>

      {!collapsed && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {items.map((item, i) => (
            <ItemCard
              key={item.id}
              item={item}
              index={i}
              onStatus={onStatus}
              onBucket={onBucket}
              onTags={onTags}
              onNote={onNote}
              onOpen={onOpen}
            />
          ))}
        </div>
      )}
    </section>
  );
}
