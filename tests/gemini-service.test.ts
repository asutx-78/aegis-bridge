// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  AiServiceError,
  runLifeBridgePipeline,
  type GeminiClientLike,
} from "@/lib/gemini-service";
import { LifeBridgeOutputSchema } from "@/lib/schemas";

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
      { client: mockClient, model: "gemini-2.5-flash" }
    );

    expect(generateContent).toHaveBeenCalledTimes(2);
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

    const permanentFailMock = vi
      .fn()
      .mockRejectedValue(
        new Error("401 Unauthorized: API key AIzaSecretFakeKey12345")
      );

    await expect(
      runLifeBridgePipeline(
        { textInput: "Emergency test", scenarioHint: "AUTO" },
        { client: { models: { generateContent: permanentFailMock } } }
      )
    ).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof AiServiceError &&
        !err.message.includes("AIzaSecretFakeKey12345")
      );
    });
  });
});
