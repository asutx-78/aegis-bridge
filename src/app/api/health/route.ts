import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  const apiKey = (process.env.GEMINI_API_KEY ?? "").replace(/[\r\n]+/g, "").trim();
  const model =
    (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite")
      .replace(/[\r\n]+/g, "")
      .trim() || "gemini-3.5-flash-lite";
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
