// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getContext } from "@/app/api/context/route";
import { POST as postAnalyze } from "@/app/api/analyze/route";
import * as geminiService from "@/lib/gemini-service";
import * as liveContextModule from "@/lib/live-context";
import { LifeBridgeOutputSchema, type LifeBridgeOutput } from "@/lib/schemas";
import { MAX_UPLOAD_SIZE_BYTES, resetRateLimitStore } from "@/lib/security";

const MOCK_OUTPUT: LifeBridgeOutput = {
  incidentId: "AEG-TEST0001",
  generatedAt: "2026-12-09T01:00:00.000Z",
  domain: "MEDICAL",
  severity: "HIGH",
  urgencyScore: 84,
  headline: "Acute Hypoglycemia Triage Plan",
  executiveSummary: "Patient presents with 54 mg/dL blood sugar and dizziness.",
  detectedInputs: ["Raw Text"],
  extractedEntities: [
    {
      category: "Vital",
      label: "Blood Sugar",
      value: "54 mg/dL",
      critical: true,
    },
  ],
  actionChecklist: [
    {
      id: "step-1",
      stepNumber: 1,
      title: "Verify Swallowing Before Oral Glucose",
      instruction: "Ensure airway is clear before giving fast-acting carbs.",
      timeframe: "Immediate",
      priority: "IMMEDIATE",
      requiresHumanConfirm: true,
    },
  ],
  dispatchForm: {
    formType: "Medical Triage Brief",
    subjectNameOrGroup: "74yo Female",
    location: "Home",
    primaryRisk: "Hypoglycemia",
    keyObservations: ["54 mg/dL", "Dizziness"],
    requestedResources: ["EMS"],
    recommendedHotline: "911",
  },
  verification: {
    status: "VERIFIED",
    confidenceScore: 93,
    verificationSummary: "Verified against ADA hypoglycemia guidelines.",
    claimChecks: [
      {
        claim: "54 mg/dL is Level 2 hypoglycemia",
        verdict: "SUPPORTED",
        note: "Confirmed by clinical standards.",
      },
    ],
    safetyFlags: [],
    groundedSources: [
      {
        title: "American Diabetes Association",
        uri: "https://diabetes.org/living-with-diabetes/hypoglycemia",
      },
    ],
    safetyDisclaimer: "Always consult licensed clinicians or EMS.",
  },
  liveContext: null,
};

describe("API routes", () => {
  beforeEach(() => {
    resetRateLimitStore();
    vi.restoreAllMocks();
  });

  it("GET /api/health returns HTTP 200 with service status", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      service: string;
      model: string;
      geminiConfigured: boolean;
    };
    expect(body.status).toBe("ok");
    expect(body.service).toBe("aegis-bridge");
    expect(body.model).toBe("gemini-3.5-flash-lite");
    expect(typeof body.geminiConfigured).toBe("boolean");
  });

  it("GET /api/context validates query parameter and returns telemetry", async () => {
    const badReq = new NextRequest("http://localhost:3000/api/context?q=");
    const badRes = await getContext(badReq);
    expect(badRes.status).toBe(400);

    vi.spyOn(liveContextModule, "fetchLiveWeatherContext").mockResolvedValueOnce(
      {
        locationName: "Bhubaneswar, Odisha, India",
        temperatureC: 28,
        windKph: 22,
        weatherSummary: "Moderate rain",
        hazardLevel: "ADVISORY",
        fetchedAt: "2026-12-09T01:00:00.000Z",
      }
    );

    const goodReq = new NextRequest(
      "http://localhost:3000/api/context?q=Bhubaneswar"
    );
    const goodRes = await getContext(goodReq);
    expect(goodRes.status).toBe(200);
    const data = (await goodRes.json()) as {
      found: boolean;
      liveContext: { locationName: string; hazardLevel: string };
    };
    expect(data.found).toBe(true);
    expect(data.liveContext.locationName).toContain("Bhubaneswar");
    expect(data.liveContext.hazardLevel).toBe("ADVISORY");
  });

  it("POST /api/analyze returns HTTP 400 on empty input", async () => {
    const req = new NextRequest("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "198.51.100.1",
      },
      body: JSON.stringify({ textInput: "   " }),
    });

    const res = await postAnalyze(req);
    expect(res.status).toBe(400);
  });

  it("POST /api/analyze rejects spoofed and oversized file uploads", async () => {
    const spoofedForm = new FormData();
    spoofedForm.append(
      "file",
      new File([new TextEncoder().encode("not an image")], "evil.png", {
        type: "image/png",
      })
    );

    const spoofedReq = new NextRequest("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.2" },
      body: spoofedForm,
    });
    const spoofedRes = await postAnalyze(spoofedReq);
    expect(spoofedRes.status).toBe(415);

    const oversizedForm = new FormData();
    oversizedForm.append(
      "file",
      new File(
        [new Uint8Array(MAX_UPLOAD_SIZE_BYTES + 10)],
        "huge.png",
        { type: "image/png" }
      )
    );
    const oversizedReq = new NextRequest("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.3" },
      body: oversizedForm,
    });
    const oversizedRes = await postAnalyze(oversizedReq);
    expect(oversizedRes.status).toBe(413);
  });

  it("POST /api/analyze enforces rate limit with HTTP 429 and Retry-After header", async () => {
    vi.spyOn(geminiService, "runLifeBridgePipeline").mockResolvedValue(
      MOCK_OUTPUT
    );

    const prevMax = process.env.RATE_LIMIT_MAX_REQUESTS;
    process.env.RATE_LIMIT_MAX_REQUESTS = "2";

    try {
      const makeReq = () =>
        new NextRequest("http://localhost:3000/api/analyze", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": "198.51.100.4",
          },
          body: JSON.stringify({ textInput: "Emergency test message" }),
        });

      expect((await postAnalyze(makeReq())).status).toBe(200);
      expect((await postAnalyze(makeReq())).status).toBe(200);

      const limitedRes = await postAnalyze(makeReq());
      expect(limitedRes.status).toBe(429);
      expect(limitedRes.headers.get("Retry-After")).toBeTruthy();
    } finally {
      if (prevMax === undefined) {
        delete process.env.RATE_LIMIT_MAX_REQUESTS;
      } else {
        process.env.RATE_LIMIT_MAX_REQUESTS = prevMax;
      }
    }
  });

  it("POST /api/analyze returns HTTP 200 with schema-validated output for JSON and multipart PNG", async () => {
    vi.spyOn(geminiService, "runLifeBridgePipeline").mockResolvedValue(
      MOCK_OUTPUT
    );

    const jsonReq = new NextRequest("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "198.51.100.5",
      },
      body: JSON.stringify({
        textInput: "Mom dizzy, blood sugar 54 mg/dL",
        scenarioHint: "MEDICAL",
      }),
    });
    const jsonRes = await postAnalyze(jsonReq);
    expect(jsonRes.status).toBe(200);
    const jsonBody = await jsonRes.json();
    expect(() => LifeBridgeOutputSchema.parse(jsonBody)).not.toThrow();

    const multipartForm = new FormData();
    multipartForm.append("textInput", "Prescription photo attached");
    multipartForm.append(
      "file",
      new File(
        [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
        "rx.png",
        { type: "image/png" }
      )
    );

    const multipartReq = new NextRequest("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.6" },
      body: multipartForm,
    });
    const multipartRes = await postAnalyze(multipartReq);
    expect(multipartRes.status).toBe(200);
    const multipartBody = await multipartRes.json();
    expect(() => LifeBridgeOutputSchema.parse(multipartBody)).not.toThrow();
    expect(multipartRes.headers.get("X-Request-ID")).toBeTruthy();
    expect(multipartRes.headers.get("Cache-Control")).toBe(
      "no-store, max-age=0"
    );
  });

  it("POST /api/analyze rejects oversized (> 64 KB) JSON bodies with HTTP 413 and Cache-Control", async () => {
    const oversizedPayload = JSON.stringify({
      textInput: "A".repeat(66 * 1024),
    });
    const req = new NextRequest("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "198.51.100.9",
      },
      body: oversizedPayload,
    });
    const res = await postAnalyze(req);
    expect(res.status).toBe(413);
    expect(res.headers.get("X-Request-ID")).toBeTruthy();
    expect(res.headers.get("Cache-Control")).toBe("no-store, max-age=0");
  });

  it("POST /api/analyze returns 415 for unsupported Content-Type and 502/503 on AiServiceError", async () => {
    const badTypeReq = new NextRequest("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: {
        "content-type": "text/plain",
        "x-forwarded-for": "198.51.100.7",
      },
      body: "raw text",
    });
    const badTypeRes = await postAnalyze(badTypeReq);
    expect(badTypeRes.status).toBe(415);
    expect(badTypeRes.headers.get("X-Request-ID")).toBeTruthy();

    vi.spyOn(geminiService, "runLifeBridgePipeline").mockRejectedValueOnce(
      new geminiService.AiServiceError(
        "AI service unavailable",
        503,
        "QUOTA_EXCEEDED"
      )
    );
    const aiErrReq = new NextRequest("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "198.51.100.8",
      },
      body: JSON.stringify({ textInput: "Emergency test" }),
    });
    const aiErrRes = await postAnalyze(aiErrReq);
    expect(aiErrRes.status).toBe(503);
    expect(aiErrRes.headers.get("X-Request-ID")).toBeTruthy();
    const aiErrBody = (await aiErrRes.json()) as { reason?: string };
    expect(aiErrBody.reason).toBe("QUOTA_EXCEEDED");
  });

  it("POST /api/analyze continues with liveContext: null when weather lookup fails or times out", async () => {
    vi.spyOn(
      liveContextModule,
      "fetchLiveWeatherContext"
    ).mockRejectedValueOnce(new Error("Open-Meteo timeout"));
    vi.spyOn(geminiService, "runLifeBridgePipeline").mockResolvedValueOnce(
      MOCK_OUTPUT
    );

    const req = new NextRequest("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "198.51.100.10",
      },
      body: JSON.stringify({
        textInput: "Flooding in Bhubaneswar",
        locationQuery: "Bhubaneswar",
        includeLiveWeather: true,
      }),
    });

    const res = await postAnalyze(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { liveContext: unknown };
    expect(body.liveContext).toBeNull();
  });
});
