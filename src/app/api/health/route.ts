import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  const apiKey = process.env.GEMINI_API_KEY;
  const geminiConfigured = Boolean(
    apiKey && apiKey.trim().length > 0 && apiKey !== "your_gemini_api_key_here"
  );

  return NextResponse.json(
    {
      status: "ok",
      service: "aegis-bridge",
      timestamp: new Date().toISOString(),
      geminiConfigured,
    },
    { status: 200 }
  );
}
