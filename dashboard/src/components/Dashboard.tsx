"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BUCKET_ORDER,
  type Bucket,
  type ItemFilters,
  type ItemsResponse,
  type Priority,
  type Status,
  type TriageItem,
} from "@/lib/types";
import {
  fetchItems,
  patchBucket,
  patchStatus,
  patchTags,
  patchNote,
  reseed as reseedApi,
} from "@/lib/api";
import HeaderStats from "./HeaderStats";
import FilterBar from "./FilterBar";
import Tabs, { type TabKey } from "./Tabs";
import BucketSection from "./BucketSection";
import ListView from "./ListView";
import ReadingView from "./ReadingView";
import VoicePanel from "./voice/VoicePanel";

export default function Dashboard({ initial }: { initial: ItemsResponse }) {
  const [data, setData] = useState<ItemsResponse>(initial);
  const [tab, setTab] = useState<TabKey>("board");
  const [reseeding, setReseeding] = useState(false);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<ItemFilters>({
    includeJunk: false,
    includeClosed: false,
    preset: "all",
    tags: [],
  });
  const [openItemId, setOpenItemId] = useState<string | null>(null);

  // Debounced refetch whenever filters change.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    const t = setTimeout(() => {
      fetchItems(filters)
        .then((res) => {
          if (alive) setData(res);
        })
        .catch(() => {})
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, 180);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [filters]);

  // Optimistic local update + server PATCH, then reconcile stats.
  const applyLocal = useCallback(
    (id: string, mut: (it: TriageItem) => TriageItem) => {
      setData((prev) => ({
        ...prev,
        items: prev.items.map((it) => (it.id === id ? mut(it) : it)),
      }));
    },
    []
  );

  const refetch = useCallback(() => {
    fetchItems(filters)
      .then(setData)
      .catch(() => {});
  }, [filters]);

  const onStatus = useCallback(
    (id: string, status: Status) => {
      applyLocal(id, (it) => ({ ...it, status }));
      patchStatus(id, status)
        .then(() => refetch())
        .catch(() => refetch());
    },
    [applyLocal, refetch]
  );

  const onBucket = useCallback(
    (id: string, bucket: Bucket) => {
      applyLocal(id, (it) => ({ ...it, bucket }));
      patchBucket(id, bucket)
        .then(() => refetch())
        .catch(() => refetch());
    },
    [applyLocal, refetch]
  );

  const onTags = useCallback(
    (id: string, tags: string[]) => {
      applyLocal(id, (it) => ({ ...it, tags }));
      patchTags(id, tags)
        .then(() => refetch())
        .catch(() => refetch());
    },
    [applyLocal, refetch]
  );

  const onNote = useCallback(
    (id: string, note: string) => {
      applyLocal(id, (it) => ({ ...it, note }));
      patchNote(id, note)
        .then(() => refetch())
        .catch(() => refetch());
    },
    [applyLocal, refetch]
  );

  const onVoiceLocalPatch = useCallback(
    (id: string, patch: Partial<TriageItem>) => {
      applyLocal(id, (it) => ({ ...it, ...patch }));
    },
    [applyLocal]
  );

  const onReseed = useCallback(() => {
    setReseeding(true);
    reseedApi()
      .then(() => refetch())
      .catch(() => {})
      .finally(() => setReseeding(false));
  }, [refetch]);

  // Bucket chip click: toggle the bucket filter (single source of truth =
  // `filters`). Clicking the active bucket clears it. Switch to the board view
  // so the filtered list is visible.
  const onBucketSelect = useCallback((bucket: Bucket) => {
    setTab("board");
    setFilters((f) => ({
      ...f,
      bucket: f.bucket === bucket ? undefined : bucket,
    }));
  }, []);

  const onPrioritySelect = useCallback((priority: Priority) => {
    setTab("board");
    setFilters((f) => ({
      ...f,
      priority: f.priority === priority ? undefined : priority,
    }));
  }, []);

  // Group items by bucket for the board, preserving server priority sort.
  const grouped = useMemo(() => {
    const map = new Map<Bucket, TriageItem[]>();
    for (const b of BUCKET_ORDER) map.set(b, []);
    for (const it of data.items) {
      const arr = map.get(it.bucket);
      if (arr) arr.push(it);
    }
    return map;
  }, [data.items]);

  // Pulled-out lists. These ignore the closed/junk toggles for clarity:
  // they always show open items in their bucket, priority-sorted.
  const replies = useMemo(
    () =>
      data.items.filter((i) => i.bucket === "respond" && i.status === "open"),
    [data.items]
  );
  const todos = useMemo(
    () =>
      data.items.filter((i) => i.bucket === "action" && i.status === "open"),
    [data.items]
  );

  const tabCounts: Record<TabKey, number> = {
    board: data.items.length,
    replies: data.stats.byBucket.find((b) => b.bucket === "respond")?.open ?? 0,
    todos: data.stats.byBucket.find((b) => b.bucket === "action")?.open ?? 0,
    voice: data.items.filter((i) => i.status === "open" && i.bucket !== "junk")
      .length,
  };

  const boardEmpty = data.items.length === 0;

  // Resolve the open item from current data so the reading view reflects edits.
  const openItem = openItemId
    ? data.items.find((i) => i.id === openItemId) ?? null
    : null;
  const onOpen = useCallback((it: TriageItem) => setOpenItemId(it.id), []);

  return (
    <div className="min-h-screen">
      <HeaderStats
        stats={data.stats}
        onReseed={onReseed}
        reseeding={reseeding}
        activeBucket={filters.bucket}
        onBucketSelect={onBucketSelect}
        activePriority={filters.priority}
        onPrioritySelect={onPrioritySelect}
      />

      <div className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-3 px-6 py-3 lg:flex-row lg:items-center lg:justify-between">
          <Tabs active={tab} onChange={setTab} counts={tabCounts} />
          <div className="flex items-center gap-3">
            {loading && (
              <span className="font-mono text-[11px] text-ink-faint">
                updating…
              </span>
            )}
          </div>
        </div>
        <div className="mx-auto max-w-[1400px] px-6 pb-3">
          <FilterBar
            filters={filters}
            setFilters={setFilters}
            stats={data.stats}
            showBucketFilter={tab === "board"}
          />
        </div>
      </div>

      <main className="mx-auto max-w-[1400px] px-6 py-8 scrollbar-thin">
        {tab === "board" && (
          <>
            {boardEmpty ? (
              <div className="animate-fade rounded-xl border border-dashed border-line-strong bg-paper-raised/50 px-6 py-20 text-center">
                <p className="font-display text-2xl text-ink-soft">
                  Nothing matches
                </p>
                <p className="mt-1 text-[13px] text-ink-faint">
                  Try clearing a filter, or toggle “Show closed” / “Show junk”.
                </p>
              </div>
            ) : (
              BUCKET_ORDER.map((bucket) => (
                <BucketSection
                  key={bucket}
                  bucket={bucket}
                  items={grouped.get(bucket) ?? []}
                  onStatus={onStatus}
                  onBucket={onBucket}
                  onTags={onTags}
                  onNote={onNote}
                  onOpen={onOpen}
                />
              ))
            )}
          </>
        )}

        {tab === "replies" && (
          <ListView
            title="Replies owed"
            subtitle="threads waiting on a response from you, highest priority first"
            items={replies}
            onStatus={onStatus}
            onBucket={onBucket}
            onTags={onTags}
            onNote={onNote}
            onOpen={onOpen}
            emptyLabel="No open threads need a reply right now."
          />
        )}

        {tab === "todos" && (
          <ListView
            title="To-dos"
            subtitle="actions you need to carry out, highest priority first"
            items={todos}
            onStatus={onStatus}
            onBucket={onBucket}
            onTags={onTags}
            onNote={onNote}
            onOpen={onOpen}
            emptyLabel="No open action items. Nice."
          />
        )}

        {tab === "voice" && (
          <VoicePanel
            items={data.items}
            onLocalPatch={onVoiceLocalPatch}
            onRefresh={refetch}
          />
        )}
      </main>

      <footer className="mx-auto max-w-[1400px] px-6 pb-10 pt-2">
        <p className="border-t border-line pt-4 font-mono text-[10.5px] text-ink-faint">
          local · sqlite-backed · status, bucket, priority, tags & notes are
          yours and survive resync · summary, sender & date refresh from JSON
        </p>
      </footer>

      {openItem && (
        <ReadingView
          item={openItem}
          onClose={() => setOpenItemId(null)}
          onStatus={onStatus}
          onBucket={onBucket}
          onTags={onTags}
          onNote={onNote}
        />
      )}
    </div>
  );
}
