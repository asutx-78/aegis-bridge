// @vitest-environment node
import { describe, expect, it } from "vitest";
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
} from "@/lib/gemini-parsers";

describe("gemini-parsers", () => {
  it("sanitizeEnvVar strips CR/LF and whitespace", () => {
    expect(sanitizeEnvVar("  abc\r\n  ")).toBe("abc");
    expect(sanitizeEnvVar(undefined)).toBe("");
  });

  it("isBadRequestError and isTransientError classify SDK errors accurately", () => {
    expect(isBadRequestError(null)).toBe(false);
    expect(isBadRequestError({ status: 400 })).toBe(true);
    expect(isBadRequestError({ message: "INVALID_ARGUMENT" })).toBe(true);
    expect(isBadRequestError({ status: 500 })).toBe(false);

    expect(isTransientError(null)).toBe(false);
    expect(isTransientError({ status: 429 })).toBe(true);
    expect(isTransientError({ code: 503 })).toBe(true);
    expect(isTransientError({ status: 500 })).toBe(true);
    expect(isTransientError({ message: "Service overloaded" })).toBe(true);
    expect(isTransientError({ status: 400 })).toBe(false);
  });

  it("classifyGeminiError covers all error reason branches", () => {
    expect(classifyGeminiError("not-an-object")).toBe("UPSTREAM_ERROR");
    expect(classifyGeminiError({ status: 403 })).toBe("PERMISSION_DENIED");
    expect(classifyGeminiError({ message: "PERMISSION_DENIED" })).toBe(
      "PERMISSION_DENIED"
    );
    expect(classifyGeminiError({ status: 401 })).toBe("INVALID_API_KEY");
    expect(classifyGeminiError({ message: "API_KEY_INVALID" })).toBe(
      "INVALID_API_KEY"
    );
    expect(classifyGeminiError({ status: 429 })).toBe("QUOTA_EXCEEDED");
    expect(classifyGeminiError({ message: "RESOURCE_EXHAUSTED" })).toBe(
      "QUOTA_EXCEEDED"
    );
    expect(classifyGeminiError({ status: 404 })).toBe("MODEL_NOT_FOUND");
    expect(classifyGeminiError({ message: "model xyz not found" })).toBe(
      "MODEL_NOT_FOUND"
    );
    expect(classifyGeminiError({ status: 400 })).toBe("UPSTREAM_400");
    expect(classifyGeminiError({ status: 502 })).toBe("UPSTREAM_ERROR");
  });

  it("extractJsonObject handles plain, fenced, prose-wrapped, and invalid strings", () => {
    expect(extractJsonObject('{"a":1}')).toEqual({ a: 1 });
    expect(extractJsonObject('```json\n{"b":2}\n```')).toEqual({ b: 2 });
    expect(extractJsonObject('Result:\n{"c":3}\nEnd.')).toEqual({ c: 3 });
    expect(() => extractJsonObject("no braces")).toThrow();
  });

  it("normalizeStage2Draft normalizes status, clamps confidence, and defaults missing fields", () => {
    expect(normalizeStage2Draft(null)).toBeNull();

    const cautionNorm = normalizeStage2Draft({
      status: "caution",
      confidenceScore: "145",
      claimChecks: [{ claim: "", verdict: "invalid", note: "" }, null],
      safetyFlags: ["Flag 1", "", 123],
    });
    expect(cautionNorm?.status).toBe("VERIFIED_WITH_CAUTIONS");
    expect(cautionNorm?.confidenceScore).toBe(100);
    expect(cautionNorm?.claimChecks).toEqual([
      {
        claim: "Triage claim",
        verdict: "UNVERIFIED",
        note: "Reviewed by verification gate.",
      },
    ]);
    expect(cautionNorm?.safetyFlags).toEqual(["Flag 1"]);

    const clampedLow = normalizeStage2Draft({
      status: "unknown_status",
      confidenceScore: -20,
      verificationSummary: "  ",
      safetyDisclaimer: "",
    });
    expect(clampedLow?.status).toBe("NEEDS_HUMAN_REVIEW");
    expect(clampedLow?.confidenceScore).toBe(0);
    expect(clampedLow?.verificationSummary).toBe(
      "Independent safety audit completed."
    );

    const nanScore = normalizeStage2Draft({
      status: "VERIFIED",
      confidenceScore: "not-a-number",
    });
    expect(nanScore?.confidenceScore).toBe(65);
  });

  it("extractGroundedSources filters non-HTTPS, deduplicates, and caps at 15", () => {
    const chunks = [
      { web: { uri: "http://insecure.example.com", title: "HTTP" } },
      { web: { uri: "not-a-url", title: "Broken" } },
      { web: { uri: "https://example.org/a", title: "" } },
      { web: { uri: "https://example.org/a", title: "Duplicate" } },
      ...Array.from({ length: 20 }, (_, i) => ({
        web: { uri: `https://example.org/${i}`, title: `Source ${i}` },
      })),
    ];

    const sources = extractGroundedSources({
      candidates: [{ groundingMetadata: { groundingChunks: chunks } }],
    });
    expect(sources).toHaveLength(15);
    expect(sources[0]).toEqual({
      title: "example.org",
      uri: "https://example.org/a",
    });
  });

  it("buildFallbackVerification and buildDetectedInputs cover all branches", () => {
    const timeoutFallback = buildFallbackVerification("timed out", true);
    expect(timeoutFallback.status).toBe("NEEDS_HUMAN_REVIEW");
    expect(timeoutFallback.safetyFlags[0]).toContain("timed out");

    expect(buildDetectedInputs({})).toEqual(["Raw Text"]);
    expect(
      buildDetectedInputs({
        textInput: "help",
        mediaMimeType: "audio/webm",
        liveContext: {
          locationName: "Mumbai",
          temperatureC: 30,
          windKph: 10,
          weatherSummary: "Clear",
          hazardLevel: "NORMAL",
          fetchedAt: "2026-12-10T00:00:00.000Z",
        },
      })
    ).toEqual(["Raw Text", "Voice Note", "Live Weather Feed"]);
  });
});
