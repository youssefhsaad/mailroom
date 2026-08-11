import type { Priority } from "@/lib/types";

export function PriorityBadge({ priority }: { priority: Priority }) {
  if (priority === "high") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-wash px-2 py-0.5 text-[10px] font-semibold uppercase tracking-caps text-accent">
        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
        High
      </span>
    );
  }
  if (priority === "med") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-2 py-0.5 text-[10px] font-semibold uppercase tracking-caps text-ink-soft">
        <span className="h-1.5 w-1.5 rounded-full bg-signal-action" />
        Med
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-caps text-ink-faint">
      <span className="h-1.5 w-1.5 rounded-full bg-line-strong" />
      Low
    </span>
  );
}

export function Pill({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "accent" | "ghost";
}) {
  const base =
    "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular";
  const tones: Record<string, string> = {
    neutral: "bg-paper-sunk text-ink-mute",
    accent: "bg-accent-wash text-accent",
    ghost: "text-ink-faint",
  };
  return <span className={`${base} ${tones[tone]}`}>{children}</span>;
}
