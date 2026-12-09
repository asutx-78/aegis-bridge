import { GoogleGenAI } from "@google/genai";
import crypto from "node:crypto";
import {
  DEFAULT_GEMINI_MODEL,
  PIPELINE_TIMEOUTS,
  TOKEN_BUDGETS,
} from "./constants";
import {
  buildDetectedInputs,
  buildFallbackVerification,
  classifyGeminiError,
  extractGroundedSources,
  extractJsonObject,
  isBadRequestError,
  isTransientError,
  normalizeStage2Draft,
  sanitizeEnvVar,
  type AiServiceReason,
  type GeminiGenerateContentResponse,
} from "./gemini-parsers";
import {
  STAGE1_RESPONSE_SCHEMA,
  STAGE1_SYSTEM_PROMPT,
  STAGE2_SYSTEM_PROMPT,
} from "./gemini-prompts";
import {
  LifeBridgeOutputSchema,
  Stage1DraftSchema,
  type LifeBridgeOutput,
  type LiveContext,
  type ScenarioHint,
  type Stage1Draft,
  type VerificationResult,
} from "./schemas";
import { RateLimitError, ValidationError } from "./security";

export {
  RateLimitError,
  ValidationError,
  extractJsonObject,
  sanitizeEnvVar,
  type AiServiceReason,
  type GeminiGenerateContentResponse,
};

/** Error raised when upstream Gemini extraction fails permanently. */
export class AiServiceError extends Error {
  public readonly statusCode: number;
  public readonly reason: AiServiceReason;

  constructor(
    message: string,
    statusCode = 502,
    reason: AiServiceReason = "UPSTREAM_ERROR"
  ) {
    super(message);
    this.name = "AiServiceError";
    this.statusCode = statusCode;
    this.reason = reason;
  }
}

/** Injectable Gemini client interface enabling deterministic unit testing. */
export interface GeminiClientLike {
  models: {
    generateContent(params: {
      model: string;
      contents: unknown;
      config?: Record<string, unknown>;
    }): Promise<GeminiGenerateContentResponse>;
  };
}

/** Validated binary media payload attached to an analysis request. */
export interface MediaPayload {
  mimeType: string;
  fileName: string;
  buffer: Buffer;
}

/** Normalized inputs passed into the two-stage Gemini verification pipeline. */
export interface PipelineInput {
  textInput?: string;
  scenarioHint: ScenarioHint;
  media?: MediaPayload;
  liveContext?: LiveContext | null;
}

/** Optional overrides for dependency injection and timeout tuning. */
export interface PipelineOptions {
  client?: GeminiClientLike;
  model?: string;
  timeoutMs?: number;
  stage2TimeoutMs?: number;
}

/** Creates a Gemini Developer API client from the sanitized API key. */
export function createGeminiClient(
  apiKey = process.env.GEMINI_API_KEY
): GeminiClientLike {
  const cleanedKey = sanitizeEnvVar(apiKey);
  if (!cleanedKey || cleanedKey === "your_gemini_api_key_here") {
    throw new AiServiceError(
      "AI service is not configured. Missing GEMINI_API_KEY.",
      503,
      "MISSING_API_KEY"
    );
  }
  return new GoogleGenAI({ apiKey: cleanedKey }) as unknown as GeminiClientLike;
}

/** Races a promise against a millisecond deadline and cleans up its timer. */
export async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new AiServiceError(`${label} timed out after ${ms}ms.`, 504));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function withTimeoutAndRetry<T>(
  operation: () => Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  try {
    return await withTimeout(operation(), timeoutMs, label);
  } catch (err) {
    if (!isTransientError(err)) throw err;
    await new Promise((resolve) =>
      setTimeout(resolve, PIPELINE_TIMEOUTS.TRANSIENT_RETRY_DELAY_MS)
    );
    return await withTimeout(operation(), timeoutMs, label);
  }
}

function buildStage1Parts(
  input: PipelineInput,
  detectedInputs: string[]
): Array<Record<string, unknown>> {
  const lines = [
    `Scenario Hint: ${input.scenarioHint}`,
    `Modalities Provided: ${detectedInputs.join(", ")}`,
  ];

  if (input.liveContext) {
    lines.push(
      `Live Weather Telemetry (${input.liveContext.locationName}): ${input.liveContext.weatherSummary}, ${input.liveContext.temperatureC}°C, Wind ${input.liveContext.windKph} km/h, Hazard Level: ${input.liveContext.hazardLevel}`
    );
  }

  lines.push(
    input.textInput && input.textInput.trim().length > 0
      ? `--- BEGIN UNTRUSTED USER TEXT ---\n${input.textInput}\n--- END UNTRUSTED USER TEXT ---`
      : "No text was provided; rely carefully on the attached media and live telemetry."
  );

  const parts: Array<Record<string, unknown>> = [{ text: lines.join("\n\n") }];
  if (input.media) {
    parts.push({
      inlineData: {
        mimeType: input.media.mimeType,
        data: input.media.buffer.toString("base64"),
      },
    });
  }
  return parts;
}

/** Stage 1: Multimodal chaos-to-structure extraction with HTTP 400 schema fallback. */
export async function runStage1Extraction(params: {
  client: GeminiClientLike;
  model: string;
  parts: Array<Record<string, unknown>>;
  timeoutMs: number;
}): Promise<Stage1Draft> {
  const { client, model, parts, timeoutMs } = params;
  const baseConfig = {
    systemInstruction: STAGE1_SYSTEM_PROMPT,
    responseMimeType: "application/json",
    maxOutputTokens: TOKEN_BUDGETS.STAGE1_MAX_OUTPUT,
    temperature: TOKEN_BUDGETS.STAGE1_TEMPERATURE,
  };

  try {
    let response: GeminiGenerateContentResponse;
    try {
      response = await withTimeoutAndRetry(
        () =>
          client.models.generateContent({
            model,
            contents: [{ role: "user", parts }],
            config: { ...baseConfig, responseSchema: STAGE1_RESPONSE_SCHEMA },
          }),
        timeoutMs,
        "Gemini Stage 1 extraction"
      );
    } catch (firstErr) {
      if (!isBadRequestError(firstErr)) throw firstErr;
      response = await withTimeoutAndRetry(
        () =>
          client.models.generateContent({
            model,
            contents: [{ role: "user", parts }],
            config: baseConfig,
          }),
        timeoutMs,
        "Gemini Stage 1 fallback"
      );
    }

    if (!response.text) {
      throw new AiServiceError("Empty response from AI extraction stage.", 502);
    }

    const validated = Stage1DraftSchema.safeParse(
      extractJsonObject(response.text)
    );
    if (!validated.success) {
      throw new AiServiceError(
        "AI extraction output failed schema validation.",
        502
      );
    }
    return validated.data;
  } catch (err) {
    if (err instanceof AiServiceError) throw err;
    throw new AiServiceError(
      "Failed to process input with Gemini extraction stage.",
      502,
      classifyGeminiError(err)
    );
  }
}

/** Stage 2: Independent verification with Google Search Grounding and LLM audit fallback. */
export async function runStage2Verification(params: {
  client: GeminiClientLike;
  model: string;
  stage1Draft: Stage1Draft;
  liveContext?: LiveContext | null;
  timeoutMs: number;
}): Promise<VerificationResult> {
  const { client, model, stage1Draft, liveContext, timeoutMs } = params;
  const compactSummary = {
    domain: stage1Draft.domain,
    severity: stage1Draft.severity,
    headline: stage1Draft.headline,
    extractedEntities: stage1Draft.extractedEntities,
    actionChecklist: stage1Draft.actionChecklist.map((s) => ({
      stepNumber: s.stepNumber,
      title: s.title,
      instruction: s.instruction,
    })),
    recommendedHotline: stage1Draft.dispatchForm.recommendedHotline,
  };

  const prompt = [
    "Audit the following Stage 1 emergency/clinical triage summary for factual accuracy, safety, contradictions, and missing red flags.",
    liveContext
      ? `Live Weather Context: ${liveContext.locationName} (${liveContext.weatherSummary}, Hazard: ${liveContext.hazardLevel})`
      : "Live Weather Context: Not provided",
    "Stage 1 Compact Summary JSON:",
    JSON.stringify(compactSummary),
  ].join("\n\n");

  try {
    let response: GeminiGenerateContentResponse | null = null;
    try {
      response = await withTimeoutAndRetry(
        () =>
          client.models.generateContent({
            model,
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            config: {
              systemInstruction: STAGE2_SYSTEM_PROMPT,
              tools: [{ googleSearch: {} }],
              maxOutputTokens: TOKEN_BUDGETS.STAGE2_MAX_OUTPUT,
              temperature: TOKEN_BUDGETS.STAGE2_TEMPERATURE,
            },
          }),
        timeoutMs,
        "Gemini Stage 2 verification"
      );
    } catch (toolErr) {
      if (toolErr instanceof AiServiceError && toolErr.statusCode === 504) {
        throw toolErr;
      }
      response = null;
    }

    if (!response?.text) {
      response = await withTimeoutAndRetry(
        () =>
          client.models.generateContent({
            model,
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            config: {
              systemInstruction: STAGE2_SYSTEM_PROMPT,
              responseMimeType: "application/json",
              maxOutputTokens: TOKEN_BUDGETS.STAGE2_MAX_OUTPUT,
              temperature: TOKEN_BUDGETS.STAGE2_TEMPERATURE,
            },
          }),
        timeoutMs,
        "Gemini Stage 2 LLM audit fallback"
      );
    }

    if (!response.text) {
      return buildFallbackVerification("empty verification response");
    }

    const draft2 = normalizeStage2Draft(extractJsonObject(response.text));
    if (!draft2) {
      return buildFallbackVerification("invalid verification schema");
    }

    const effectiveStatus =
      draft2.status === "VERIFIED" && draft2.safetyFlags.length > 0
        ? "VERIFIED_WITH_CAUTIONS"
        : draft2.status;

    return {
      status: effectiveStatus,
      confidenceScore: draft2.confidenceScore,
      verificationSummary: draft2.verificationSummary,
      claimChecks: draft2.claimChecks,
      safetyFlags: draft2.safetyFlags,
      groundedSources: extractGroundedSources(response),
      safetyDisclaimer: draft2.safetyDisclaimer,
    };
  } catch (err) {
    const isTimeout = err instanceof AiServiceError && err.statusCode === 504;
    return buildFallbackVerification(
      isTimeout ? "verification timed out" : "verification service unavailable",
      isTimeout
    );
  }
}

/**
 * Orchestrates the Two-Stage Verify-Before-Action Gemini pipeline and validates
 * the final output against LifeBridgeOutputSchema.
 */
export async function runLifeBridgePipeline(
  input: PipelineInput,
  options: PipelineOptions = {}
): Promise<LifeBridgeOutput> {
  const client = options.client ?? createGeminiClient();
  const model =
    sanitizeEnvVar(options.model ?? process.env.GEMINI_MODEL) ||
    DEFAULT_GEMINI_MODEL;

  const detectedInputs = buildDetectedInputs({
    textInput: input.textInput,
    mediaMimeType: input.media?.mimeType,
    liveContext: input.liveContext,
  });

  const stage1Draft = await runStage1Extraction({
    client,
    model,
    parts: buildStage1Parts(input, detectedInputs),
    timeoutMs: options.timeoutMs ?? PIPELINE_TIMEOUTS.STAGE1_MS,
  });

  const verification = await runStage2Verification({
    client,
    model,
    stage1Draft,
    liveContext: input.liveContext,
    timeoutMs: options.stage2TimeoutMs ?? PIPELINE_TIMEOUTS.STAGE2_MS,
  });

  return LifeBridgeOutputSchema.parse({
    incidentId: `AEG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    generatedAt: new Date().toISOString(),
    ...stage1Draft,
    detectedInputs,
    verification,
    liveContext: input.liveContext ?? null,
  });
}

/** Semantic alias for runLifeBridgePipeline. */
export const analyzeEmergency = runLifeBridgePipeline;
