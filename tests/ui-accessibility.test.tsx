import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ActionBridgeWorkspace } from "@/components/ActionBridgeWorkspace";
import { ChaosInputDock } from "@/components/ChaosInputDock";
import { HeaderBar } from "@/components/HeaderBar";
import { UrgencyGauge } from "@/components/UrgencyGauge";
import type { LifeBridgeOutput } from "@/lib/schemas";

const MOCK_RESULT: LifeBridgeOutput = {
  incidentId: "AEG-UI0001",
  generatedAt: "2026-12-09T01:10:00.000Z",
  domain: "MEDICAL",
  severity: "CRITICAL",
  urgencyScore: 91,
  headline: "Severe Hypoglycemia & Polypharmacy Risk",
  executiveSummary: "Glucometer 54 mg/dL with slurred speech.",
  detectedInputs: ["Raw Text", "Document/Scene Photo"],
  extractedEntities: [
    {
      category: "Vital",
      label: "Blood Glucose",
      value: "54 mg/dL",
      critical: true,
    },
    {
      category: "Medication",
      label: "Metformin",
      value: "500mg",
      critical: false,
    },
  ],
  actionChecklist: [
    {
      id: "step-1",
      stepNumber: 1,
      title: "Verify Swallowing Reflex",
      instruction: "Check alertness before giving oral sugar.",
      timeframe: "Immediate",
      priority: "IMMEDIATE",
      requiresHumanConfirm: true,
    },
    {
      id: "step-2",
      stepNumber: 2,
      title: "Call Emergency Services",
      instruction: "Provide patient age and medication list to dispatcher.",
      timeframe: "0-2 min",
      priority: "URGENT",
      requiresHumanConfirm: false,
    },
  ],
  dispatchForm: {
    formType: "Emergency Clinical Intake",
    subjectNameOrGroup: "74yo Female",
    location: "Home residence",
    primaryRisk: "Acute hypoglycemia",
    keyObservations: ["54 mg/dL", "Slurred speech"],
    requestedResources: ["ALS Ambulance"],
    recommendedHotline: "911",
  },
  verification: {
    status: "VERIFIED_WITH_CAUTIONS",
    confidenceScore: 88,
    verificationSummary: "Cross-checked with ADA hypoglycemia guidance.",
    claimChecks: [
      {
        claim: "54 mg/dL is severe hypoglycemia",
        verdict: "SUPPORTED",
        note: "Matches ADA Level 2 threshold.",
      },
    ],
    safetyFlags: ["Confirm exact Warfarin dose from bottle label."],
    groundedSources: [
      {
        title: "ADA Hypoglycemia Guide",
        uri: "https://diabetes.org/living-with-diabetes/hypoglycemia",
      },
    ],
    safetyDisclaimer: "AI triage support only; call EMS in emergencies.",
  },
  liveContext: null,
};

describe("UI Accessibility & Interaction", () => {
  it("HeaderBar toggles high-contrast mode via aria-pressed and data-contrast attribute", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ status: "ok", geminiConfigured: true }), {
        status: 200,
      })
    );

    render(<HeaderBar />);
    const toggleBtn = screen.getByRole("button", { name: /high contrast/i });
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.getAttribute("data-contrast")).toBe("high");

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(document.documentElement.getAttribute("data-contrast")).toBeNull();
  });

  it("UrgencyGauge exposes role='img' and descriptive aria-label with score and severity", () => {
    render(<UrgencyGauge score={91} severity="CRITICAL" />);
    const gauge = screen.getByRole("img", {
      name: /urgency score 91 out of 100, severity CRITICAL/i,
    });
    expect(gauge).toBeInTheDocument();
  });

  it("ChaosInputDock loads demo preset, enables submit, and renders assertive error banner", () => {
    const onSubmit = vi.fn();
    const onClearError = vi.fn();

    render(
      <ChaosInputDock
        isLoading={false}
        errorMessage="Rate limit exceeded."
        onSubmit={onSubmit}
        onClearError={onClearError}
      />
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("aria-live", "assertive");
    expect(alert).toHaveTextContent("Rate limit exceeded.");

    const submitBtn = screen.getByRole("button", {
      name: /transform chaos to verified action/i,
    });
    expect(submitBtn).toBeDisabled();

    const presetBtn = screen.getByRole("button", {
      name: /medical polypharmacy chaos/i,
    });
    fireEvent.click(presetBtn);

    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("ActionBridgeWorkspace manages accessible tabs, checklist completion, and human-confirm guards", () => {
    render(<ActionBridgeWorkspace result={MOCK_RESULT} />);

    // Verify human confirmation badge and step completion
    expect(
      screen.getByText(/requires human confirmation before execution/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/0 of 2 steps completed/i)).toBeInTheDocument();

    // Step 2 has no human-confirm guard -> can check directly
    const step2Checkbox = screen.getByRole("checkbox", {
      name: /mark step 2: call emergency services/i,
    });
    fireEvent.click(step2Checkbox);
    expect(screen.getByText(/1 of 2 steps completed/i)).toBeInTheDocument();

    // Step 1 requires human confirmation first
    const step1Checkbox = screen.getByRole("checkbox", {
      name: /mark step 1: verify swallowing reflex/i,
    });
    expect(step1Checkbox).toBeDisabled();

    const confirmCheckbox = screen.getByRole("checkbox", {
      name: /i verified this step/i,
    });
    fireEvent.click(confirmCheckbox);
    expect(step1Checkbox).toBeEnabled();

    // Accessible tab switching
    const tablist = screen.getByRole("tablist");
    expect(tablist).toBeInTheDocument();

    const verificationTab = screen.getByRole("tab", {
      name: /verification & grounding audit/i,
    });
    fireEvent.click(verificationTab);
    expect(verificationTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("ADA Hypoglycemia Guide")).toBeInTheDocument();

    const entitiesTab = screen.getByRole("tab", { name: /extracted entities/i });
    fireEvent.click(entitiesTab);
    expect(screen.getByText("Metformin")).toBeInTheDocument();
    expect(screen.getAllByText("54 mg/dL").length).toBeGreaterThanOrEqual(1);

    const dispatchTab = screen.getByRole("tab", {
      name: /dispatch \/ intake form/i,
    });
    fireEvent.click(dispatchTab);
    expect(screen.getByText("Emergency Clinical Intake")).toBeInTheDocument();
  });
});
