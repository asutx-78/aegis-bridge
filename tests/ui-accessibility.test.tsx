import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ActionBridgeWorkspace } from "@/components/ActionBridgeWorkspace";
import { ChaosInputDock } from "@/components/ChaosInputDock";
import { EmptyStateHero } from "@/components/EmptyStateHero";
import { HeaderBar } from "@/components/HeaderBar";
import { PipelineVisualizer } from "@/components/PipelineVisualizer";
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

  it("EmptyStateHero and PipelineVisualizer render accessible status steps", () => {
    render(<EmptyStateHero />);
    expect(
      screen.getByText(/turn multimodal chaos into/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/drop messy reality/i)).toBeInTheDocument();

    vi.useFakeTimers();
    try {
      render(<PipelineVisualizer />);
      const status = screen.getByRole("status");
      expect(status).toHaveTextContent(/stage 1 of 4/i);

      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(status).toHaveTextContent(/stage 2 of 4/i);

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(status).toHaveTextContent(/stage 3 of 4/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it("ChaosInputDock supports Ctrl+Enter submit, clear button, weather preview, and invalid file alert", async () => {
    URL.createObjectURL = vi.fn(() => "blob:mock-url");
    URL.revokeObjectURL = vi.fn();
    const onSubmit = vi.fn();
    const onClearError = vi.fn();

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          found: true,
          liveContext: {
            locationName: "Seattle, Washington, United States",
            temperatureC: 15,
            windKph: 18,
            weatherSummary: "Moderate rain",
            hazardLevel: "ADVISORY",
            fetchedAt: "2026-12-09T01:00:00.000Z",
          },
        }),
        { status: 200 }
      )
    );

    render(
      <ChaosInputDock
        isLoading={false}
        errorMessage={null}
        onSubmit={onSubmit}
        onClearError={onClearError}
      />
    );

    const textarea = screen.getByLabelText(/unstructured text/i);
    fireEvent.change(textarea, { target: { value: "Flooding on 4th Ave" } });

    // Ctrl+Enter submits directly
    fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true });
    expect(onSubmit).toHaveBeenCalledTimes(1);

    // Clear button resets text
    const clearBtn = screen.getByRole("button", { name: /clear/i });
    fireEvent.click(clearBtn);
    expect(textarea).toHaveValue("");

    // Weather preview fetch
    const locInput = screen.getByPlaceholderText(/city or area/i);
    fireEvent.change(locInput, { target: { value: "Seattle" } });
    fireEvent.click(screen.getByRole("button", { name: /fetch preview/i }));
    await waitFor(() => {
      expect(screen.getByText(/ADVISORY/i)).toBeInTheDocument();
    });

    // Oversized image triggers assertive alert
    const imageInput = screen.getByLabelText(/upload image file/i);
    const bigFile = new File(
      [new Uint8Array(4 * 1024 * 1024 + 100)],
      "huge.png",
      { type: "image/png" }
    );
    fireEvent.change(imageInput, { target: { files: [bigFile] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/exceeds 4 MB/i);

    // Valid image + remove button
    const validPng = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47])],
      "rx.png",
      { type: "image/png" }
    );
    fireEvent.change(imageInput, { target: { files: [validPng] } });
    expect(screen.getByText("rx.png")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /remove attached image/i })
    );
    expect(screen.queryByText("rx.png")).not.toBeInTheDocument();

    // Valid audio upload + remove button
    const audioInput = screen.getByLabelText(/upload audio file/i);
    const validWav = new File(
      [new Uint8Array([0x52, 0x49, 0x46, 0x46])],
      "voice.wav",
      { type: "audio/wav" }
    );
    fireEvent.change(audioInput, { target: { files: [validWav] } });
    expect(screen.getByText(/voice\.wav/i)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /remove attached audio/i })
    );
    expect(screen.queryByText(/voice\.wav/i)).not.toBeInTheDocument();

    // Scenario hint radio + live weather switch + unsupported mic alert
    const medicalRadio = screen.getByRole("radio", { name: "Medical" });
    fireEvent.click(medicalRadio);
    expect(medicalRadio).toHaveAttribute("aria-checked", "true");

    const weatherSwitch = screen.getByRole("switch", {
      name: /include live weather context/i,
    });
    expect(weatherSwitch).toHaveAttribute("aria-checked", "true");
    fireEvent.click(weatherSwitch);
    expect(weatherSwitch).toHaveAttribute("aria-checked", "false");

    // Unsupported image & audio MIME types (re-query freshly mounted inputs)
    const badImg = new File(["abc"], "doc.txt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText(/upload image file/i), {
      target: { files: [badImg] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      /unsupported image format/i
    );

    const badAudio = new File(["abc"], "doc.txt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText(/upload audio file/i), {
      target: { files: [badAudio] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      /unsupported audio format/i
    );

    const bigAudio = new File(
      [new Uint8Array(4 * 1024 * 1024 + 100)],
      "big.wav",
      { type: "audio/wav" }
    );
    fireEvent.change(screen.getByLabelText(/upload audio file/i), {
      target: { files: [bigAudio] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      /audio file exceeds 4 MB/i
    );

    fireEvent.click(screen.getByRole("button", { name: /record voice/i }));
    expect(screen.getAllByRole("alert")[0]).toHaveTextContent(
      /voice recording is not supported/i
    );
  });

  it("ActionBridgeWorkspace renders VERIFIED status and liveContext strip", () => {
    const verifiedResult: LifeBridgeOutput = {
      ...MOCK_RESULT,
      incidentId: "AEG-UI0002",
      severity: "LOW",
      urgencyScore: 22,
      verification: {
        ...MOCK_RESULT.verification,
        status: "VERIFIED",
        safetyFlags: [],
      },
      liveContext: {
        locationName: "Mumbai, Maharashtra, India",
        temperatureC: 31,
        windKph: 14,
        weatherSummary: "Clear sky",
        hazardLevel: "NORMAL",
        fetchedAt: "2026-12-10T00:00:00.000Z",
      },
    };
    render(<ActionBridgeWorkspace result={verifiedResult} />);
    expect(
      screen.getByText(/verified by search grounding/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/mumbai, maharashtra, india/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/weather hazard: normal/i)).toBeInTheDocument();
  });

  it("ActionBridgeWorkspace supports Copy Brief, Export JSON, Print, and Read Actions Aloud", async () => {
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    const printMock = vi.spyOn(window, "print").mockImplementation(() => {});
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText: writeTextMock } });
    Object.assign(window, {
      speechSynthesis: { speak: speakMock, cancel: cancelMock },
      SpeechSynthesisUtterance: class MockUtterance {
        text: string;
        rate = 1;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      },
    });
    URL.createObjectURL = vi.fn(() => "blob:mock-url");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<ActionBridgeWorkspace result={MOCK_RESULT} />);

    // Read Aloud toggle
    const readBtn = screen.getByRole("button", { name: /read actions aloud/i });
    expect(readBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(readBtn);
    expect(speakMock).toHaveBeenCalledTimes(1);
    expect(readBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(readBtn);
    expect(cancelMock).toHaveBeenCalled();

    // Switch to Dispatch tab with ArrowLeft from Checklist tab
    const checklistTab = screen.getByRole("tab", { name: /action checklist/i });
    fireEvent.keyDown(checklistTab, { key: "ArrowLeft" });
    expect(screen.getByText("Emergency Clinical Intake")).toBeInTheDocument();

    // Copy Brief, Export JSON, Print
    fireEvent.click(screen.getByRole("button", { name: /copy formatted brief/i }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    fireEvent.click(screen.getByRole("button", { name: /export json/i }));
    fireEvent.click(screen.getByRole("button", { name: /print action sheet/i }));
    expect(printMock).toHaveBeenCalledTimes(1);
  });
});
