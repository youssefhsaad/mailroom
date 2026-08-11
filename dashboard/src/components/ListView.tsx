"use client";

import { type Bucket, type TriageItem } from "@/lib/types";
import ItemCard from "./ItemCard";

export default function ListView({
  title,
  subtitle,
  items,
  onStatus,
  onBucket,
  onTags,
  onNote,
  onOpen,
  emptyLabel,
}: {
  title: string;
  subtitle: string;
  items: TriageItem[];
  onStatus: (id: string, status: TriageItem["status"]) => void;
  onBucket: (id: string, bucket: Bucket) => void;
  onTags: (id: string, tags: string[]) => void;
  onNote: (id: string, note: string) => void;
  onOpen: (item: TriageItem) => void;
  emptyLabel: string;
}) {
  return (
    <section>
      <div className="mb-4 flex items-baseline gap-3">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
          {title}
        </h2>
        <span className="tabular rounded-full bg-paper-sunk px-2 py-0.5 text-[12px] font-semibold text-ink-mute">
          {items.length}
        </span>
        <span className="text-[13px] italic text-ink-faint">{subtitle}</span>
      </div>

      {items.length === 0 ? (
        <Empty label={emptyLabel} />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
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

function Empty({ label }: { label: string }) {
  return (
    <div className="animate-fade rounded-xl border border-dashed border-line-strong bg-paper-raised/50 px-6 py-16 text-center">
      <p className="font-display text-xl text-ink-soft">All clear</p>
      <p className="mt-1 text-[13px] text-ink-faint">{label}</p>
    </div>
  );
}
