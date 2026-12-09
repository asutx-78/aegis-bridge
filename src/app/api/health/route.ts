import { NextResponse } from "next/server";
import { DEFAULT_GEMINI_MODEL } from "@/lib/constants";
import { sanitizeEnvVar } from "@/lib/gemini-parsers";

export const runtime = "nodejs";

/** Health-check endpoint reporting service readiness and configured Gemini model. */
export async function GET(): Promise<NextResponse> {
  const apiKey = sanitizeEnvVar(process.env.GEMINI_API_KEY);
  const model =
    sanitizeEnvVar(process.env.GEMINI_MODEL) || DEFAULT_GEMINI_MODEL;
  const geminiConfigured = Boolean(
    apiKey && apiKey.length > 0 && apiKey !== "your_gemini_api_key_here"
  );

  return NextResponse.json(
    {
      status: "ok",
      service: "aegis-bridge",
      model,
      timestamp: new Date().toISOString(),
      geminiConfigured,
    },
    { status: 200 }
  );
}
