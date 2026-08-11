import { NextResponse } from "next/server";
import { reseedFromJson, getStats } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(): Promise<NextResponse> {
  try {
    const { seeded, meta } = reseedFromJson();
    const stats = getStats();
    return NextResponse.json({ ok: true, seeded, meta, stats });
  } catch (err) {
    const message = err instanceof Error ? err.message : "reseed failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
