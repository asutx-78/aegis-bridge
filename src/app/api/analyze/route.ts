import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { ZodError } from "zod";
import {
  AiServiceError,
  runLifeBridgePipeline,
  type MediaPayload,
} from "@/lib/gemini-service";
import { fetchLiveWeatherContext } from "@/lib/live-context";
import {
  AnalyzeRequestSchema,
  LifeBridgeOutputSchema,
  type ScenarioHint,
} from "@/lib/schemas";
import {
  ValidationError,
  checkRateLimit,
  extractClientIp,
  sanitizeUntrustedText,
  validateUploadedFile,
} from "@/lib/security";

export const runtime = "nodejs";

function parseBooleanField(value: FormDataEntryValue | null): boolean {
  if (typeof value !== "string") return false;
  return value.trim().toLowerCase() === "true";
}

function parseOptionalString(
  value: FormDataEntryValue | null
): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = sanitizeUntrustedText(value);
  return cleaned.length > 0 ? cleaned : undefined;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const requestId = crypto.randomUUID();

  try {
    const clientIp = extractClientIp(request);
    const rateLimit = checkRateLimit(clientIp);

    if (!rateLimit.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((rateLimit.resetAt - Date.now()) / 1000)
      );
      return NextResponse.json(
        {
          error: "Rate limit exceeded. Please wait before retrying.",
          retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfterSeconds),
            "X-Request-ID": requestId,
          },
        }
      );
    }

    const contentType = (request.headers.get("content-type") ?? "").toLowerCase();

    let rawTextInput: string | undefined;
    let rawLocationQuery: string | undefined;
    let includeLiveWeather = false;
    let rawScenarioHint: string = "AUTO";
    let mediaPayload: MediaPayload | undefined;
    let mediaMeta:
      | { mimeType: string; fileName: string; sizeBytes: number }
      | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      rawTextInput = parseOptionalString(formData.get("textInput"));
      rawLocationQuery = parseOptionalString(formData.get("locationQuery"));
      includeLiveWeather = parseBooleanField(formData.get("includeLiveWeather"));
      rawScenarioHint =
        parseOptionalString(formData.get("scenarioHint")) ?? "AUTO";

      const fileEntry = formData.get("file");
      if (fileEntry instanceof File && fileEntry.size > 0) {
        const validated = await validateUploadedFile(fileEntry);
        mediaPayload = {
          mimeType: validated.mimeType,
          fileName: validated.fileName,
          buffer: validated.buffer,
        };
        mediaMeta = {
          mimeType: validated.mimeType,
          fileName: validated.fileName,
          sizeBytes: validated.sizeBytes,
        };
      }
    } else if (contentType.includes("application/json")) {
      const body = (await request.json()) as Record<string, unknown>;
      if (typeof body.textInput === "string") {
        const cleaned = sanitizeUntrustedText(body.textInput);
        rawTextInput = cleaned.length > 0 ? cleaned : undefined;
      }
      if (typeof body.locationQuery === "string") {
        const cleanedLoc = sanitizeUntrustedText(body.locationQuery);
        rawLocationQuery = cleanedLoc.length > 0 ? cleanedLoc : undefined;
      }
      includeLiveWeather = Boolean(body.includeLiveWeather);
      if (typeof body.scenarioHint === "string") {
        rawScenarioHint = body.scenarioHint.trim();
      }
    } else {
      throw new ValidationError(
        "Unsupported Content-Type. Use multipart/form-data or application/json.",
        415
      );
    }

    const parsedInput = AnalyzeRequestSchema.parse({
      textInput: rawTextInput,
      locationQuery: rawLocationQuery,
      includeLiveWeather,
      scenarioHint: rawScenarioHint as ScenarioHint,
      media: mediaMeta,
    });

    const liveContext =
      parsedInput.includeLiveWeather && parsedInput.locationQuery
        ? await fetchLiveWeatherContext(parsedInput.locationQuery)
        : null;

    const result = await runLifeBridgePipeline({
      textInput: parsedInput.textInput,
      scenarioHint: parsedInput.scenarioHint,
      media: mediaPayload,
      liveContext,
    });

    const validatedOutput = LifeBridgeOutputSchema.parse(result);

    return NextResponse.json(validatedOutput, {
      status: 200,
      headers: {
        "X-RateLimit-Remaining": String(rateLimit.remaining),
        "X-Request-ID": requestId,
      },
    });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode, headers: { "X-Request-ID": requestId } }
      );
    }

    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Request validation failed.",
          details: error.issues[0]?.message ?? "Invalid input.",
        },
        { status: 400, headers: { "X-Request-ID": requestId } }
      );
    }

    if (error instanceof AiServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode, headers: { "X-Request-ID": requestId } }
      );
    }

    return NextResponse.json(
      { error: "An unexpected internal error occurred." },
      { status: 500, headers: { "X-Request-ID": requestId } }
    );
  }
}
