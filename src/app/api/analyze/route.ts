import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { ZodError } from "zod";
import { HTTP_PRIVACY_HEADERS, PAYLOAD_LIMITS } from "@/lib/constants";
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
export const maxDuration = 60;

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

/**
 * Executes the two-stage Gemini emergency triage and verification pipeline.
 * Supports multipart/form-data (text + media) and application/json (<= 64 KB).
 */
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
            "Cache-Control": HTTP_PRIVACY_HEADERS.NO_STORE,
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
      const contentLengthHeader = request.headers.get("content-length");
      if (contentLengthHeader) {
        const declaredLength = Number.parseInt(contentLengthHeader, 10);
        if (
          Number.isFinite(declaredLength) &&
          declaredLength > PAYLOAD_LIMITS.MAX_JSON_BODY_BYTES
        ) {
          throw new ValidationError(
            "JSON payload exceeds the 64 KB size limit.",
            413
          );
        }
      }

      const rawBody = await request.text();
      if (
        Buffer.byteLength(rawBody, "utf8") > PAYLOAD_LIMITS.MAX_JSON_BODY_BYTES
      ) {
        throw new ValidationError(
          "JSON payload exceeds the 64 KB size limit.",
          413
        );
      }

      const body = JSON.parse(rawBody) as Record<string, unknown>;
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

    let liveContext = null;
    if (parsedInput.includeLiveWeather && parsedInput.locationQuery) {
      try {
        liveContext = await fetchLiveWeatherContext(parsedInput.locationQuery);
      } catch {
        liveContext = null;
      }
    }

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
        "Cache-Control": HTTP_PRIVACY_HEADERS.NO_STORE,
      },
    });
  } catch (error) {
    const errorHeaders = {
      "X-Request-ID": requestId,
      "Cache-Control": HTTP_PRIVACY_HEADERS.NO_STORE,
    };

    if (error instanceof ValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode, headers: errorHeaders }
      );
    }

    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Request validation failed.",
          details: error.issues[0]?.message ?? "Invalid input.",
        },
        { status: 400, headers: errorHeaders }
      );
    }

    if (error instanceof AiServiceError) {
      return NextResponse.json(
        { error: error.message, reason: error.reason },
        { status: error.statusCode, headers: errorHeaders }
      );
    }

    return NextResponse.json(
      { error: "An unexpected internal error occurred." },
      { status: 500, headers: errorHeaders }
    );
  }
}
