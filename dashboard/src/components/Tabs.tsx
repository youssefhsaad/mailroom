"use client";

export type TabKey = "board" | "replies" | "todos" | "voice";

const TABS: { key: TabKey; label: string; hint: string }[] = [
  { key: "board", label: "Board", hint: "Everything by bucket" },
  { key: "replies", label: "Replies owed", hint: "respond · open" },
  { key: "todos", label: "To-dos", hint: "action · open" },
  { key: "voice", label: "Voice", hint: "hands-off triage" },
];

export default function Tabs({
  active,
  onChange,
  counts,
}: {
  active: TabKey;
  onChange: (t: TabKey) => void;
  counts: Record<TabKey, number>;
}) {
  return (
    <nav className="flex items-center gap-1" aria-label="Views">
      {TABS.map((t) => {
        const on = active === t.key;
        return (
          <button
            key={t.key}
            onClick={() => onChange(t.key)}
            className={[
              "group relative flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition",
              on
                ? "bg-ink text-paper"
                : "text-ink-mute hover:bg-paper-sunk hover:text-ink",
            ].join(" ")}
            title={t.hint}
          >
            {t.label}
            {t.key !== "board" && (
              <span
                className={[
                  "tabular rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                  on ? "bg-paper/20 text-paper" : "bg-paper-sunk text-ink-mute",
                ].join(" ")}
              >
                {counts[t.key]}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
