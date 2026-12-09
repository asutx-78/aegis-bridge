// @vitest-environment node
import { GoogleGenAI } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import {
  AiServiceError,
  createGeminiClient,
  extractJsonObject,
  runLifeBridgePipeline,
  sanitizeEnvVar,
  type GeminiClientLike,
} from "@/lib/gemini-service";
import { LifeBridgeOutputSchema } from "@/lib/schemas";

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return {
    ...actual,
    GoogleGenAI: vi.fn((opts: unknown) => ({
      opts,
      models: { generateContent: vi.fn() },
    })),
  };
});

const VALID_STAGE1_JSON = {
  domain: "MEDICAL",
  severity: "CRITICAL",
  urgencyScore: 92,
  headline: "Severe Hypoglycemia & Polypharmacy Risk in 74yo Patient",
  executiveSummary:
    "Elderly diabetic patient with glucometer reading of 54 mg/dL, sweating, and slurred speech after possible double morning dose.",
  extractedEntities: [
    {
      category: "Vital",
      label: "Blood Glucose",
      value: "54 mg/dL",
      critical: true,
    },
    {
      category: "Medication",
      label: "Glipizide",
      value: "5mg (possible double dose)",
      critical: true,
    },
  ],
  actionChecklist: [
    {
      id: "step-1",
      stepNumber: 1,
      title: "Assess Airway & Consciousness Before Oral Glucose",
      instruction:
        "Because slurred speech is present, verify she can swallow safely before giving fast-acting sugar; call emergency services immediately if drowsy.",
      timeframe: "Immediate (0-2 min)",
      priority: "IMMEDIATE",
      requiresHumanConfirm: true,
    },
  ],
  dispatchForm: {
    formType: "Emergency Medical Triage Brief",
    subjectNameOrGroup: "74yo Female (Diabetic + AFib)",
    location: "Home residence (verify exact address)",
    primaryRisk: "Acute hypoglycemia (54 mg/dL) with neurological signs",
    keyObservations: ["Slurred speech", "Diaphoresis", "Possible sulfonylurea overdose"],
    requestedResources: ["ALS Ambulance / Paramedics"],
    recommendedHotline: "911 / Local EMS",
  },
};

const VALID_STAGE2_JSON = {
  status: "VERIFIED",
  confidenceScore: 94,
  verificationSummary:
    "Hypoglycemia threshold (<70 mg/dL) and aspiration precaution with slurred speech align with ADA clinical guidelines.",
  claimChecks: [
    {
      claim: "54 mg/dL requires immediate hypoglycemia intervention",
      verdict: "SUPPORTED",
      note: "Level 2 hypoglycemia is defined as blood glucose <54 mg/dL.",
    },
  ],
  safetyFlags: [],
  safetyDisclaimer:
    "AI-assisted triage only; contact emergency medical services immediately.",
};

describe("runLifeBridgePipeline", () => {
  it("runs Stage 1 + Stage 2 sequentially, deduplicates HTTPS grounded sources, and validates output", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({
        text: JSON.stringify(VALID_STAGE1_JSON),
      })
      .mockResolvedValueOnce({
        text: "```json\n" + JSON.stringify(VALID_STAGE2_JSON) + "\n```",
        candidates: [
          {
            groundingMetadata: {
              groundingChunks: [
                {
                  web: {
                    title: "ADA Hypoglycemia Guidelines",
                    uri: "https://diabetes.org/living-with-diabetes/hypoglycemia",
                  },
                },
                {
                  web: {
                    title: "Duplicate ADA Link",
                    uri: "https://diabetes.org/living-with-diabetes/hypoglycemia",
                  },
                },
                {
                  web: {
                    title: "Insecure HTTP Link",
                    uri: "http://insecure.example.com/guide",
                  },
                },
              ],
            },
          },
        ],
      });

    const mockClient: GeminiClientLike = { models: { generateContent } };

    const result = await runLifeBridgePipeline(
      {
        textInput: "Mom dizzy, sugar 54 mg/dL, slurring speech.",
        scenarioHint: "MEDICAL",
      },
      { client: mockClient, model: "gemini-3.5-flash-lite" }
    );

    expect(generateContent).toHaveBeenCalledTimes(2);

    const stage1Call = generateContent.mock.calls[0]?.[0] as {
      config?: Record<string, unknown>;
    };
    expect(stage1Call.config?.responseMimeType).toBe("application/json");
    expect(stage1Call.config?.responseSchema).toBeDefined();
    expect(stage1Call.config?.maxOutputTokens).toBe(2048);
    expect(stage1Call.config?.temperature).toBe(0.1);
    expect(stage1Call.config?.tools).toBeUndefined();

    const stage2Call = generateContent.mock.calls[1]?.[0] as {
      config?: Record<string, unknown>;
    };
    expect(stage2Call.config?.tools).toEqual([{ googleSearch: {} }]);
    expect(stage2Call.config?.maxOutputTokens).toBe(1024);
    expect(stage2Call.config?.temperature).toBe(0.1);
    expect(stage2Call.config?.responseMimeType).toBeUndefined();
    expect(stage2Call.config?.responseSchema).toBeUndefined();

    expect(result.verification.status).toBe("VERIFIED");
    expect(result.verification.groundedSources).toEqual([
      {
        title: "ADA Hypoglycemia Guidelines",
        uri: "https://diabetes.org/living-with-diabetes/hypoglycemia",
      },
    ]);
    expect(() => LifeBridgeOutputSchema.parse(result)).not.toThrow();
  });

  it("downgrades verification to NEEDS_HUMAN_REVIEW if Stage 2 fails or returns invalid JSON", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({
        text: JSON.stringify(VALID_STAGE1_JSON),
      })
      .mockResolvedValueOnce({
        text: "Not valid JSON at all",
      });

    const mockClient: GeminiClientLike = { models: { generateContent } };

    const result = await runLifeBridgePipeline(
      {
        textInput: "Mom dizzy, sugar 54 mg/dL.",
        scenarioHint: "MEDICAL",
      },
      { client: mockClient }
    );

    expect(result.verification.status).toBe("NEEDS_HUMAN_REVIEW");
    expect(result.verification.safetyFlags.length).toBeGreaterThan(0);
    expect(() => LifeBridgeOutputSchema.parse(result)).not.toThrow();
  });

  it("downgrades VERIFIED to VERIFIED_WITH_CAUTIONS when safetyFlags are present", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({ text: JSON.stringify(VALID_STAGE1_JSON) })
      .mockResolvedValueOnce({
        text: JSON.stringify({
          ...VALID_STAGE2_JSON,
          status: "VERIFIED",
          safetyFlags: ["Verify Warfarin dosage on bottle."],
        }),
      });

    const result = await runLifeBridgePipeline(
      { textInput: "Mom dizzy", scenarioHint: "MEDICAL" },
      { client: { models: { generateContent } } }
    );
    expect(result.verification.status).toBe("VERIFIED_WITH_CAUTIONS");
  });

  it("extractJsonObject handles plain JSON, markdown fences, prose-wrapped JSON, and invalid strings", () => {
    expect(extractJsonObject('{"ok":true}')).toEqual({ ok: true });
    expect(extractJsonObject('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(
      extractJsonObject('Here is the audit result:\n{"status":"VERIFIED"}\nDone.')
    ).toEqual({ status: "VERIFIED" });
    expect(() => extractJsonObject("no json here")).toThrow(
      /unable to parse json/i
    );
  });

  it("retries once on transient 429/503 error and throws AiServiceError without leaking secrets on permanent failure", async () => {
    const transientErr = Object.assign(new Error("503 Service Unavailable"), {
      status: 503,
    });

    const retrySuccessMock = vi
      .fn()
      .mockRejectedValueOnce(transientErr)
      .mockResolvedValueOnce({ text: JSON.stringify(VALID_STAGE1_JSON) })
      .mockResolvedValueOnce({ text: JSON.stringify(VALID_STAGE2_JSON) });

    const recovered = await runLifeBridgePipeline(
      { textInput: "Emergency test", scenarioHint: "AUTO" },
      { client: { models: { generateContent: retrySuccessMock } } }
    );
    expect(recovered.headline).toBe(VALID_STAGE1_JSON.headline);
    expect(retrySuccessMock).toHaveBeenCalledTimes(3);

      const err = new Error("401 Unauthorized: API key AIzaSecretFakeKey12345");
    const permanentFailMock = vi.fn().mockRejectedValue(err);

    await expect(
      runLifeBridgePipeline(
        { textInput: "Emergency test", scenarioHint: "AUTO" },
        { client: { models: { generateContent: permanentFailMock } } }
      )
    ).rejects.toSatisfy((thrown: unknown) => {
      return (
        thrown instanceof AiServiceError &&
        thrown.reason === "INVALID_API_KEY" &&
        !thrown.message.includes("AIzaSecretFakeKey12345")
      );
    });
  });

  it("sanitizes CRLF and whitespace from env vars and falls back when Stage 1 returns HTTP 400 INVALID_ARGUMENT", async () => {
    expect(sanitizeEnvVar("  gemini-3.5-flash-lite\r\n ")).toBe(
      "gemini-3.5-flash-lite"
    );
    expect(() => createGeminiClient("  \r\n  ")).toThrowError(
      expect.objectContaining({ reason: "MISSING_API_KEY" })
    );

    const badRequestErr = Object.assign(new Error("400 INVALID_ARGUMENT"), {
      status: 400,
    });

    const generateContent = vi
      .fn()
      .mockRejectedValueOnce(badRequestErr)
      .mockResolvedValueOnce({ text: JSON.stringify(VALID_STAGE1_JSON) })
      .mockResolvedValueOnce({ text: JSON.stringify(VALID_STAGE2_JSON) });

    const result = await runLifeBridgePipeline(
      { textInput: "Mom dizzy", scenarioHint: "MEDICAL" },
      {
        client: { models: { generateContent } },
        model: " gemini-3.5-flash-lite\r\n",
      }
    );

    expect(generateContent).toHaveBeenCalledTimes(3);
    const firstCall = generateContent.mock.calls[0]?.[0] as {
      model: string;
      config?: Record<string, unknown>;
    };
    const fallbackCall = generateContent.mock.calls[1]?.[0] as {
      model: string;
      config?: Record<string, unknown>;
    };
    expect(firstCall.model).toBe("gemini-3.5-flash-lite");
    expect(firstCall.config?.responseSchema).toBeDefined();
    expect(fallbackCall.config?.responseMimeType).toBe("application/json");
    expect(fallbackCall.config?.responseSchema).toBeUndefined();
    expect(result.headline).toBe(VALID_STAGE1_JSON.headline);
  });

  it("initializes GoogleGenAI with standard Developer API options for both AQ. and AIza keys", () => {
    const mockedCtor = vi.mocked(GoogleGenAI);
    mockedCtor.mockClear();

    createGeminiClient("  AQ.express_key_sample\r\n");
    expect(mockedCtor).toHaveBeenCalledWith({
      apiKey: "AQ.express_key_sample",
    });

    createGeminiClient("AIzaStudioKeySample");
    expect(mockedCtor).toHaveBeenCalledWith({
      apiKey: "AIzaStudioKeySample",
    });
  });

  it("maps HTTP 403 PERMISSION_DENIED to reason PERMISSION_DENIED", async () => {
    const permErr = Object.assign(new Error("403 PERMISSION_DENIED"), {
      status: 403,
    });
    const failMock = vi.fn().mockRejectedValue(permErr);

    await expect(
      runLifeBridgePipeline(
        { textInput: "Emergency test", scenarioHint: "AUTO" },
        { client: { models: { generateContent: failMock } } }
      )
    ).rejects.toSatisfy((thrown: unknown) => {
      return (
        thrown instanceof AiServiceError &&
        thrown.reason === "PERMISSION_DENIED"
      );
    });
  });

  it("falls back to NEEDS_HUMAN_REVIEW without throwing when Stage 2 times out", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({ text: JSON.stringify(VALID_STAGE1_JSON) })
      .mockImplementationOnce(() => new Promise(() => {}));

    const result = await runLifeBridgePipeline(
      { textInput: "Mom dizzy, sugar 54 mg/dL.", scenarioHint: "MEDICAL" },
      {
        client: { models: { generateContent } },
        stage2TimeoutMs: 25,
      }
    );

    expect(result.headline).toBe(VALID_STAGE1_JSON.headline);
    expect(result.verification.status).toBe("NEEDS_HUMAN_REVIEW");
    expect(result.verification.safetyFlags).toContain(
      "Automated search verification timed out; verify critical steps with a human responder before acting."
    );
  });

  it("retries Stage 2 without googleSearch tool when tool call errors and normalizes response fields", async () => {
    const toolErr = Object.assign(new Error("400 Tool unsupported"), {
      status: 400,
    });

    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({ text: JSON.stringify(VALID_STAGE1_JSON) })
      .mockRejectedValueOnce(toolErr)
      .mockResolvedValueOnce({
        text: JSON.stringify({
          status: "verified",
          confidenceScore: "91",
          verificationSummary: "Audit passed without search tool.",
          claimChecks: [
            {
              claim: "54 mg/dL is severe hypoglycemia",
              verdict: "supported",
              note: "Confirmed.",
            },
          ],
        }),
      });

    const result = await runLifeBridgePipeline(
      { textInput: "Mom dizzy, sugar 54 mg/dL.", scenarioHint: "MEDICAL" },
      { client: { models: { generateContent } } }
    );

    expect(generateContent).toHaveBeenCalledTimes(3);
    const fallbackStage2Call = generateContent.mock.calls[2]?.[0] as {
      config?: Record<string, unknown>;
    };
    expect(fallbackStage2Call.config?.tools).toBeUndefined();
    expect(fallbackStage2Call.config?.responseMimeType).toBe(
      "application/json"
    );
    expect(result.verification.status).toBe("VERIFIED");
    expect(result.verification.confidenceScore).toBe(91);
    expect(result.verification.claimChecks[0]?.verdict).toBe("SUPPORTED");
  });
});
