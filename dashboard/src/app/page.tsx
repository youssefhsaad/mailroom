import { queryItems, getStats } from "@/lib/db";
import type { ItemsResponse } from "@/lib/types";
import Dashboard from "@/components/Dashboard";

// Always render fresh from SQLite (which seeds itself from triage.json on first run).
export const dynamic = "force-dynamic";

export default function Page() {
  const items = queryItems({ includeJunk: false, includeClosed: false });
  const stats = getStats();
  const initial: ItemsResponse = { items, stats };
  return <Dashboard initial={initial} />;
}
