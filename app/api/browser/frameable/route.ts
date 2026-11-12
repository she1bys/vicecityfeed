import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { checkFrameable } from "@/lib/frameable-server";

export const runtime = "nodejs";

const querySchema = z.object({ url: z.url().max(2000) });

/**
 * GET /api/browser/frameable?url=<https address>
 * Tells the Browser page whether a site lets itself be shown in a frame:
 * { frameable: "yes" | "no" | "unknown" }. Nothing from the site is returned.
 */
export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse({ url: request.nextUrl.searchParams.get("url") });
  if (!parsed.success) {
    return NextResponse.json({ error: "A web address is required." }, { status: 400 });
  }
  const frameable = await checkFrameable(parsed.data.url);
  return NextResponse.json(
    { frameable },
    // A site's answer rarely changes: keep it for an hour (a day at the edge).
    { headers: { "Cache-Control": frameable === "unknown" ? "no-store" : "public, max-age=3600, s-maxage=86400" } },
  );
}
