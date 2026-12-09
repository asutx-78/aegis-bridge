import {
  Stage2DraftSchema,
  type GroundedSource,
  type LiveContext,
  type Stage2Draft,
  type VerificationResult,
} from "./schemas";

/** Safe, non-secret classification of upstream Gemini API failures. */
export type AiServiceReason =
  | "MISSING_API_KEY"
  | "INVALID_API_KEY"
  | "PERMISSION_DENIED"
  | "QUOTA_EXCEEDED"
  | "MODEL_NOT_FOUND"
  | "UPSTREAM_400"
  | "UPSTREAM_ERROR";

/** Minimal subset of the Gemini SDK response consumed by AegisBridge. */
export interface GeminiGenerateContentResponse {
  text?: string;
  candidates?: Array<{
    groundingMetadata?: {
      groundingChunks?: Array<{
        web?: {
          uri?: string;
          title?: string;
        };
      }>;
    };
  }>;
}

/** Strips CR/LF newlines and leading/trailing whitespace from env values. */
export function sanitizeEnvVar(value: string | undefined): string {
  return (value ?? "").replace(/[\r\n]+/g, "").trim();
}

/** Returns true if an upstream SDK error represents HTTP 400 INVALID_ARGUMENT. */
export function isBadRequestError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const errObj = error as { status?: number; code?: number; message?: string };
  const status = errObj.status ?? errObj.code;
  if (status === 400) return true;
  const msg = (errObj.message ?? "").toLowerCase();
  return msg.includes("400") || msg.includes("invalid_argument");
}

/** Returns true if an upstream SDK error is transient and safe to retry once. */
export function isTransientError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const errObj = error as { status?: number; code?: number; message?: string };
  const status = errObj.status ?? errObj.code;
  if (status === 429 || status === 503 || status === 500) {
    return true;
  }
  const msg = (errObj.message ?? "").toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("rate limit") ||
    msg.includes("temporarily unavailable") ||
    msg.includes("overloaded")
  );
}

/** Maps an arbitrary SDK error into a safe, non-secret AiServiceReason tag. */
export function classifyGeminiError(error: unknown): AiServiceReason {
  if (!error || typeof error !== "object") return "UPSTREAM_ERROR";
  const errObj = error as { status?: number; code?: number; message?: string };
  const status = errObj.status ?? errObj.code;
  const msg = (errObj.message ?? "").toLowerCase();

  if (
    status === 403 ||
    msg.includes("permission_denied") ||
    msg.includes("permission denied")
  ) {
    return "PERMISSION_DENIED";
  }

  if (
    status === 401 ||
    msg.includes("api_key_invalid") ||
    msg.includes("api key") ||
    msg.includes("unauthorized")
  ) {
    return "INVALID_API_KEY";
  }

  if (
    status === 429 ||
    msg.includes("429") ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted")
  ) {
    return "QUOTA_EXCEEDED";
  }

  if (
    status === 404 ||
    msg.includes("404") ||
    (msg.includes("model") && msg.includes("not found"))
  ) {
    return "MODEL_NOT_FOUND";
  }

  if (isBadRequestError(error)) {
    return "UPSTREAM_400";
  }

  return "UPSTREAM_ERROR";
}

/**
 * Extracts a JSON object from raw model text, stripping markdown code fences
 * or surrounding prose if present.
 */
export function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch?.[1]?.trim() ?? trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Unable to parse JSON from model response.");
  }
}

/**
 * Normalizes Stage 2 verification output, clamping confidence to 0..100,
 * uppercasing status/verdicts, and defaulting missing optional fields.
 */
export function normalizeStage2Draft(raw: unknown): Stage2Draft | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const rawStatus =
    typeof obj.status === "string" ? obj.status.trim().toUpperCase() : "";
  const status =
    rawStatus === "VERIFIED" ||
    rawStatus === "VERIFIED_WITH_CAUTIONS" ||
    rawStatus === "NEEDS_HUMAN_REVIEW"
      ? rawStatus
      : rawStatus === "CAUTION" || rawStatus === "CAUTIONS"
        ? "VERIFIED_WITH_CAUTIONS"
        : "NEEDS_HUMAN_REVIEW";

  const rawScore =
    typeof obj.confidenceScore === "number"
      ? obj.confidenceScore
      : typeof obj.confidenceScore === "string"
        ? Number(obj.confidenceScore)
        : 65;
  const confidenceScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : 65;

  const verificationSummary =
    typeof obj.verificationSummary === "string" &&
    obj.verificationSummary.trim().length > 0
      ? obj.verificationSummary.trim().slice(0, 1200)
      : "Independent safety audit completed.";

  const rawClaims = Array.isArray(obj.claimChecks) ? obj.claimChecks : [];
  const claimChecks = rawClaims
    .filter((c): c is Record<string, unknown> =>
      Boolean(c && typeof c === "object")
    )
    .slice(0, 20)
    .map((c) => {
      const rawVerdict =
        typeof c.verdict === "string" ? c.verdict.trim().toUpperCase() : "";
      const verdict =
        rawVerdict === "SUPPORTED" ||
        rawVerdict === "CAUTION" ||
        rawVerdict === "UNVERIFIED"
          ? rawVerdict
          : "UNVERIFIED";
      return {
        claim:
          typeof c.claim === "string" && c.claim.trim()
            ? c.claim.trim().slice(0, 400)
            : "Triage claim",
        verdict,
        note:
          typeof c.note === "string" && c.note.trim()
            ? c.note.trim().slice(0, 500)
            : "Reviewed by verification gate.",
      };
    });

  const rawFlags = Array.isArray(obj.safetyFlags) ? obj.safetyFlags : [];
  const safetyFlags = rawFlags
    .filter((f): f is string => typeof f === "string" && f.trim().length > 0)
    .slice(0, 20)
    .map((f) => f.trim().slice(0, 400));

  const safetyDisclaimer =
    typeof obj.safetyDisclaimer === "string" &&
    obj.safetyDisclaimer.trim().length > 0
      ? obj.safetyDisclaimer.trim().slice(0, 600)
      : "AegisBridge provides AI-assisted triage support only and does not replace emergency services, licensed clinicians, or official authorities.";

  const parsed = Stage2DraftSchema.safeParse({
    status,
    confidenceScore,
    verificationSummary,
    claimChecks,
    safetyFlags,
    safetyDisclaimer,
  });

  return parsed.success ? parsed.data : null;
}

/**
 * Extracts deduplicated HTTPS-only grounded web sources from Gemini metadata.
 */
export function extractGroundedSources(
  response: GeminiGenerateContentResponse
): GroundedSource[] {
  const chunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundedSource[] = [];

  for (const chunk of chunks) {
    const uri = chunk.web?.uri?.trim();
    if (!uri) continue;
    try {
      const parsed = new URL(uri);
      if (parsed.protocol !== "https:") continue;
      const normalizedUri = parsed.toString();
      if (seen.has(normalizedUri)) continue;
      seen.add(normalizedUri);

      const title =
        chunk.web?.title?.trim() || parsed.hostname || "Verified Source";
      sources.push({
        title: title.slice(0, 240),
        uri: normalizedUri.slice(0, 1000),
      });
      if (sources.length >= 15) break;
    } catch {
      // Ignore malformed URLs from grounding metadata
    }
  }

  return sources;
}

/** Builds a conservative fail-safe verification result when Stage 2 cannot complete. */
export function buildFallbackVerification(
  reason: string,
  timedOut = false
): VerificationResult {
  return {
    status: "NEEDS_HUMAN_REVIEW",
    confidenceScore: 35,
    verificationSummary: `Independent verification could not be completed automatically (${reason}). Manual human review is required before acting.`,
    claimChecks: [],
    safetyFlags: [
      timedOut
        ? "Automated search verification timed out; verify critical steps with a human responder before acting."
        : "Automated Stage 2 verification did not complete cleanly; verify all doses, hazards, and instructions with a qualified professional.",
    ],
    groundedSources: [],
    safetyDisclaimer:
      "AegisBridge provides AI-assisted triage support only and does not replace emergency services, licensed clinicians, or official authorities.",
  };
}

/** Lists human-readable modality labels fused into the triage request. */
export function buildDetectedInputs(params: {
  textInput?: string;
  mediaMimeType?: string;
  liveContext?: LiveContext | null;
}): string[] {
  const detected: string[] = [];
  if (params.textInput && params.textInput.trim().length > 0) {
    detected.push("Raw Text");
  }
  if (params.mediaMimeType) {
    if (params.mediaMimeType.startsWith("audio/")) {
      detected.push("Voice Note");
    } else if (params.mediaMimeType.startsWith("image/")) {
      detected.push("Document/Scene Photo");
    }
  }
  if (params.liveContext) {
    detected.push("Live Weather Feed");
  }
  return detected.length > 0 ? detected : ["Raw Text"];
}
