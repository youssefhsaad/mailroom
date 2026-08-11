import type { Bucket, Priority } from "./types";

/** Parse a `Name <email>` sender string into display parts. */
export function parseSender(raw: string): { name: string; email: string } {
  const m = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (m) {
    const name = m[1].replace(/^"|"$/g, "").trim();
    return { name: name || m[2], email: m[2] };
  }
  return { name: raw.trim(), email: raw.includes("@") ? raw.trim() : "" };
}

export function initials(name: string): string {
  const parts = name
    .replace(/[<>"]/g, "")
    .split(/[\s.@]+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function shortAccount(account: string): string {
  return account.split("@")[0] || account;
}

export function relativeTime(iso: string): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "—";
  const diff = Date.now() - then;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

export function formatStamp(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  // Fixed locale so server and client render identical strings (avoids
  // React hydration mismatches from differing runtime default locales).
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Human-friendly message date, e.g. "May 12, 9:30 AM".
 * Includes the year only when it isn't the current year.
 */
export function formatMessageDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

export const PRIORITY_RANK: Record<Priority, number> = {
  high: 0,
  med: 1,
  low: 2,
};

/** Deterministic warm-toned avatar color from a string seed. */
export function seedColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) % 360;
  }
  // Constrain to a warm/earthy band to stay on-palette.
  const hue = 20 + (h % 200);
  return `hsl(${hue} 32% 46%)`;
}

export const BUCKET_DOT: Record<Bucket, string> = {
  respond: "bg-signal-respond",
  action: "bg-signal-action",
  waiting: "bg-signal-waiting",
  fyi: "bg-signal-fyi",
  unsorted: "bg-signal-unsorted",
  junk: "bg-signal-junk",
};
