import { NextRequest, NextResponse } from "next/server";
import { getBody } from "@/lib/bodies";

export const dynamic = "force-dynamic";

/**
 * GET /api/body?id=<item_id>
 * Reads bodies.json (populated by a background job) and returns the body.
 * - 400 if no id is supplied.
 * - 404 if the id is not present in bodies.json.
 * - 200 with { id, text, html, empty } otherwise. `empty` is true when the
 *   entry exists but has no content yet (job hasn't filled it).
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }

  const body = getBody(id);
  if (body === null) {
    return NextResponse.json(
      { error: "body not found", id },
      { status: 404 }
    );
  }

  const text = typeof body.text === "string" ? body.text : "";
  const html = typeof body.html === "string" ? body.html : "";
  return NextResponse.json({
    id,
    text,
    html,
    empty: text.trim() === "" && html.trim() === "",
  });
}
