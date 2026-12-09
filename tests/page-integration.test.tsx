import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "@/app/page";
import type { LifeBridgeOutput } from "@/lib/schemas";

const MOCK_ANALYSIS: LifeBridgeOutput = {
  incidentId: "AEG-PAGE01",
  generatedAt: "2026-12-09T02:00:00.000Z",
  domain: "MEDICAL",
  severity: "CRITICAL",
  urgencyScore: 95,
  headline: "Severe Hypoglycemia Emergency Plan",
  executiveSummary: "Blood glucose 54 mg/dL with slurred speech.",
  detectedInputs: ["Raw Text"],
  extractedEntities: [
    {
      category: "Vital",
      label: "Blood Glucose",
      value: "54 mg/dL",
      critical: true,
    },
  ],
  actionChecklist: [
    {
      id: "step-1",
      stepNumber: 1,
      title: "Call Emergency Medical Services",
      instruction: "Dial 911 immediately due to slurred speech.",
      timeframe: "Immediate",
      priority: "IMMEDIATE",
      requiresHumanConfirm: false,
    },
  ],
  dispatchForm: {
    formType: "EMS Triage Form",
    subjectNameOrGroup: "74yo Female",
    location: "Home",
    primaryRisk: "Hypoglycemia",
    keyObservations: ["54 mg/dL"],
    requestedResources: ["ALS Ambulance"],
    recommendedHotline: "911",
  },
  verification: {
    status: "VERIFIED",
    confidenceScore: 96,
    verificationSummary: "Verified with ADA hypoglycemia protocol.",
    claimChecks: [],
    safetyFlags: [],
    groundedSources: [],
    safetyDisclaimer: "AI triage support only.",
  },
  liveContext: null,
};

describe("HomePage Integration", () => {
  it("submits chaos input to /api/analyze, renders workspace, and supports session history + error banner", async () => {
    Element.prototype.scrollIntoView = vi.fn();

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      // 1. HeaderBar /api/health
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "ok", geminiConfigured: true }), {
          status: 200,
        })
      )
      // 2. First /api/analyze success
      .mockResolvedValueOnce(
        new Response(JSON.stringify(MOCK_ANALYSIS), { status: 200 })
      )
      // 3. Second /api/analyze error
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: "Rate limit exceeded." }),
          { status: 429 }
        )
      );

    render(<HomePage />);

    // Empty state shown initially
    expect(
      screen.getByText(/turn multimodal chaos into/i)
    ).toBeInTheDocument();

    // Load preset & submit
    fireEvent.click(
      screen.getByRole("button", { name: /medical polypharmacy chaos/i })
    );
    const submitBtn = screen.getByRole("button", {
      name: /transform chaos to verified action/i,
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          name: "Severe Hypoglycemia Emergency Plan",
        })
      ).toBeInTheDocument();
    });

    // Session history bar appears
    expect(screen.getByText("AEG-PAGE01")).toBeInTheDocument();

    // Trigger second submission that returns 429 error
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Rate limit exceeded."
      );
    });

    // Click back on history item
    fireEvent.click(screen.getByRole("button", { name: /AEG-PAGE01/i }));
    expect(
      screen.getByRole("heading", {
        name: "Severe Hypoglycemia Emergency Plan",
      })
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
