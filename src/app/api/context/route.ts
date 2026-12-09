import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PAYLOAD_LIMITS } from "@/lib/constants";
import { fetchLiveWeatherContext } from "@/lib/live-context";
import { sanitizeUntrustedText } from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 15;

const QuerySchema = z
  .string()
  .trim()
  .min(1, "Query parameter 'q' is required.")
  .max(
    PAYLOAD_LIMITS.MAX_LOCATION_QUERY_CHARS,
    "Query parameter 'q' must not exceed 120 characters."
  );

/** Fetches live Open-Meteo weather and hazard telemetry for a location query. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  const sanitized = sanitizeUntrustedText(rawQuery);
  const parsed = QuerySchema.safeParse(sanitized);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid location query.",
        details: parsed.error.issues[0]?.message ?? "Invalid query parameter.",
      },
      { status: 400 }
    );
  }

  const liveContext = await fetchLiveWeatherContext(parsed.data);

  return NextResponse.json(
    {
      query: parsed.data,
      found: Boolean(liveContext),
      liveContext,
    },
    { status: 200 }
  );
}
