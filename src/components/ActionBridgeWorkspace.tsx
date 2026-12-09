"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  ClipboardCheck,
  CloudSun,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Info,
  ListChecks,
  PhoneCall,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Volume2,
  VolumeX,
} from "lucide-react";
import type {
  LifeBridgeOutput,
  SeverityLevel,
  VerificationStatus,
} from "@/lib/schemas";
import { UrgencyGauge } from "./UrgencyGauge";

type WorkspaceTab = "checklist" | "verification" | "entities" | "dispatch";

const TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "checklist", label: "Action Checklist" },
  { id: "verification", label: "Verification & Grounding Audit" },
  { id: "entities", label: "Extracted Entities" },
  { id: "dispatch", label: "Dispatch / Intake Form" },
];

const SEVERITY_BADGE: Record<SeverityLevel, string> = {
  CRITICAL: "border-rose-500/60 bg-rose-500/20 text-rose-200",
  HIGH: "border-amber-500/60 bg-amber-500/20 text-amber-200",
  MODERATE: "border-cyan-500/60 bg-cyan-500/20 text-cyan-200",
  LOW: "border-emerald-500/60 bg-emerald-500/20 text-emerald-200",
};

const VERIFICATION_STYLES: Record<
  VerificationStatus,
  { border: string; badge: string; label: string }
> = {
  VERIFIED: {
    border: "border-emerald-500/40 bg-emerald-500/10",
    badge: "bg-emerald-500/20 text-emerald-200 border-emerald-400/40",
    label: "VERIFIED BY SEARCH GROUNDING",
  },
  VERIFIED_WITH_CAUTIONS: {
    border: "border-amber-500/40 bg-amber-500/10",
    badge: "bg-amber-500/20 text-amber-200 border-amber-400/40",
    label: "VERIFIED WITH CAUTIONS",
  },
  NEEDS_HUMAN_REVIEW: {
    border: "border-rose-500/50 bg-rose-500/10",
    badge: "bg-rose-500/20 text-rose-200 border-rose-400/40",
    label: "NEEDS HUMAN REVIEW",
  },
};

interface ActionBridgeWorkspaceProps {
  result: LifeBridgeOutput;
}

export function ActionBridgeWorkspace({ result }: ActionBridgeWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("checklist");
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>(
    {}
  );
  const [humanConfirmedSteps, setHumanConfirmedSteps] = useState<
    Record<string, boolean>
  >({});
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [actionStatusMsg, setActionStatusMsg] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setSpeechSupported(
      typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof window.SpeechSynthesisUtterance === "function"
    );
  }, []);

  // Reset checklist state and stop speech when a new incident is loaded or unmounted
  useEffect(() => {
    setCompletedSteps({});
    setHumanConfirmedSteps({});
    setActiveTab("checklist");
    setIsSpeaking(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [result.incidentId]);

  const totalSteps = result.actionChecklist.length;
  const doneCount = result.actionChecklist.filter(
    (step) => completedSteps[step.id]
  ).length;
  const progressPct =
    totalSteps > 0 ? Math.round((doneCount / totalSteps) * 100) : 0;

  const sortedEntities = [...result.extractedEntities].sort(
    (a, b) => Number(b.critical) - Number(a.critical)
  );

  const verificationStyle = VERIFICATION_STYLES[result.verification.status];

  const handleTabKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = (index + 1) % TABS.length;
      const nextTab = TABS[next];
      if (nextTab) setActiveTab(nextTab.id);
      tabRefs.current[next]?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = (index - 1 + TABS.length) % TABS.length;
      const prevTab = TABS[prev];
      if (prevTab) setActiveTab(prevTab.id);
      tabRefs.current[prev]?.focus();
    }
  };

  const toggleStep = (stepId: string, requiresConfirm: boolean) => {
    if (requiresConfirm && !humanConfirmedSteps[stepId]) {
      return;
    }
    setCompletedSteps((prev) => ({
      ...prev,
      [stepId]: !prev[stepId],
    }));
  };

  const announceAction = (message: string) => {
    setActionStatusMsg(message);
    setTimeout(() => {
      setActionStatusMsg((prev) => (prev === message ? null : prev));
    }, 2600);
  };

  const toggleReadAloud = () => {
    if (!speechSupported) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      announceAction("Stopped reading actions aloud.");
      return;
    }

    window.speechSynthesis.cancel();
    const stepsSpeech = result.actionChecklist
      .map(
        (s) =>
          `Step ${s.stepNumber}, ${s.priority}: ${s.title}. ${s.instruction}`
      )
      .join(" ");
    const fullSpeech = [
      `Severity ${result.severity}, urgency score ${Math.round(result.urgencyScore)} out of 100.`,
      result.headline,
      result.executiveSummary,
      `Verification status: ${result.verification.status.replace(/_/g, " ")}.`,
      stepsSpeech,
    ].join(" ");

    const utterance = new window.SpeechSynthesisUtterance(fullSpeech);
    utterance.rate = 1;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    announceAction("Reading verified actions aloud.");
    window.speechSynthesis.speak(utterance);
  };

  const copyFormattedBrief = async () => {
    const d = result.dispatchForm;
    const lines = [
      `AEGISBRIDGE DISPATCH BRIEF (${result.incidentId})`,
      `Generated: ${result.generatedAt}`,
      `Domain: ${result.domain} | Severity: ${result.severity} (${result.urgencyScore}/100)`,
      `Verification: ${result.verification.status} (${result.verification.confidenceScore}%)`,
      "",
      `HEADLINE: ${result.headline}`,
      `SUMMARY: ${result.executiveSummary}`,
      "",
      `FORM TYPE: ${d.formType}`,
      `SUBJECT/GROUP: ${d.subjectNameOrGroup}`,
      `LOCATION: ${d.location}`,
      `PRIMARY RISK: ${d.primaryRisk}`,
      `RECOMMENDED HOTLINE: ${d.recommendedHotline}`,
      "",
      "KEY OBSERVATIONS:",
      ...d.keyObservations.map((obs) => `- ${obs}`),
      "",
      "REQUESTED RESOURCES:",
      ...d.requestedResources.map((res) => `- ${res}`),
      "",
      "ACTION CHECKLIST:",
      ...result.actionChecklist.map(
        (s) =>
          `${s.stepNumber}. [${s.priority}] ${s.title} (${s.timeframe}): ${s.instruction}`
      ),
    ];

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedBrief(true);
      announceAction("Formatted dispatch brief copied to clipboard.");
      setTimeout(() => setCopiedBrief(false), 2200);
    } catch {
      announceAction("Unable to copy brief automatically.");
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(result, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${result.incidentId.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    announceAction(`Exported ${result.incidentId.toLowerCase()}.json.`);
  };

  const handlePrint = () => {
    announceAction("Opening print dialog for action sheet.");
    window.print();
  };

  return (
    <section
      aria-label="Verified Action Workspace"
      className="space-y-5"
    >
      {/* Triage Command Header */}
      <div className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                  SEVERITY_BADGE[result.severity]
                }`}
              >
                {result.severity === "CRITICAL" && (
                  <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {result.severity}
              </span>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono-telemetry text-xs text-slate-200">
                {result.domain}
              </span>
              <span className="font-mono-telemetry text-xs text-slate-400">
                {result.incidentId} •{" "}
                {new Date(result.generatedAt).toLocaleTimeString()}
              </span>
            </div>

            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              {result.headline}
            </h1>

            <p className="text-sm leading-relaxed text-slate-200">
              {result.executiveSummary}
            </p>

            {/* Detected Modality Pills + Read Aloud */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-400">
                  Fused Inputs:
                </span>
                {result.detectedInputs.map((modality) => (
                  <span
                    key={modality}
                    className="rounded-md border border-slate-700/80 bg-slate-900/80 px-2 py-0.5 text-[11px] font-medium text-cyan-200"
                  >
                    {modality}
                  </span>
                ))}
              </div>

              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleReadAloud}
                  aria-pressed={isSpeaking}
                  className={`no-print inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-cyan-400 motion-reduce:transition-none ${
                    isSpeaking
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                      : "border-slate-700 bg-slate-900/90 text-slate-200 hover:border-cyan-400/50 hover:text-white"
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                      <span>Stop Reading</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                      <span>Read Actions Aloud</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <UrgencyGauge
            score={result.urgencyScore}
            severity={result.severity}
          />
        </div>

        {/* Live Weather Telemetry Strip */}
        {result.liveContext && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-cyan-100">
              <CloudSun className="h-4 w-4 text-cyan-300" aria-hidden="true" />
              <span className="font-semibold">
                {result.liveContext.locationName}
              </span>
              <span className="text-slate-300">•</span>
              <span>{result.liveContext.weatherSummary}</span>
              <span className="font-mono-telemetry">
                ({result.liveContext.temperatureC}°C, Wind{" "}
                {result.liveContext.windKph} km/h)
              </span>
            </div>
            <span
              className={`rounded px-2 py-0.5 font-mono-telemetry text-[11px] font-bold ${
                result.liveContext.hazardLevel === "SEVERE"
                  ? "bg-rose-500/20 text-rose-200"
                  : result.liveContext.hazardLevel === "ADVISORY"
                    ? "bg-amber-500/20 text-amber-200"
                    : "bg-emerald-500/20 text-emerald-200"
              }`}
            >
              WEATHER HAZARD: {result.liveContext.hazardLevel}
            </span>
          </div>
        )}
      </div>

      {/* Verification Gate Banner */}
      <div
        className={`glass-panel rounded-2xl border p-4 sm:p-5 ${verificationStyle.border}`}
        role="region"
        aria-label="Stage 2 Verification Gate Summary"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {result.verification.status === "VERIFIED" ? (
              <ShieldCheck
                className="h-5 w-5 text-emerald-400"
                aria-hidden="true"
              />
            ) : result.verification.status === "VERIFIED_WITH_CAUTIONS" ? (
              <ShieldAlert
                className="h-5 w-5 text-amber-400"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="h-5 w-5 text-rose-400"
                aria-hidden="true"
              />
            )}
            <span
              className={`rounded-md border px-2.5 py-0.5 font-mono-telemetry text-xs font-bold ${verificationStyle.badge}`}
            >
              {verificationStyle.label}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono-telemetry text-xs text-slate-200">
              Confidence: {Math.round(result.verification.confidenceScore)}%
            </span>
            <div
              className="h-2 w-24 overflow-hidden rounded-full bg-slate-800"
              aria-hidden="true"
            >
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                style={{
                  width: `${Math.max(0, Math.min(100, result.verification.confidenceScore))}%`,
                }}
              />
            </div>
          </div>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-slate-200">
          {result.verification.verificationSummary}
        </p>

        {result.verification.safetyFlags.length > 0 && (
          <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-200">
              Critical Safety Flags
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-rose-100">
              {result.verification.safetyFlags.map((flag, i) => (
                <li key={i}>{flag}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Accessible Tabbed Workspace */}
      <div className="glass-panel rounded-2xl p-5 sm:p-6">
        <div
          role="tablist"
          aria-label="Triage Output Views"
          className="no-print flex flex-wrap gap-2 border-b border-slate-800 pb-3"
        >
          {TABS.map((tab, index) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={`tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={isSelected}
                aria-controls={`panel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-cyan-400 motion-reduce:transition-none ${
                  isSelected
                    ? "border border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
                    : "border border-transparent bg-slate-900/60 text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Action Checklist */}
        <div
          id="panel-checklist"
          role="tabpanel"
          aria-labelledby="tab-checklist"
          hidden={activeTab !== "checklist"}
          className="mt-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <ListChecks className="h-4 w-4 text-cyan-300" aria-hidden="true" />
              <span aria-live="polite">
                {doneCount} of {totalSteps} steps completed ({progressPct}%)
              </span>
            </div>
            <div
              className="h-2 w-40 overflow-hidden rounded-full bg-slate-800"
              aria-hidden="true"
            >
              <div
                className="h-full bg-emerald-400 transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <ol className="space-y-3">
            {result.actionChecklist.map((step) => {
              const isDone = Boolean(completedSteps[step.id]);
              const isConfirmed = Boolean(humanConfirmedSteps[step.id]);
              const isBlocked = step.requiresHumanConfirm && !isConfirmed;

              return (
                <li
                  key={step.id}
                  className={`rounded-xl border p-4 transition motion-reduce:transition-none ${
                    isDone
                      ? "border-emerald-500/40 bg-emerald-500/10"
                      : "border-slate-800 bg-slate-950/60"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      id={`step-check-${step.id}`}
                      type="checkbox"
                      checked={isDone}
                      disabled={isBlocked}
                      onChange={() =>
                        toggleStep(step.id, step.requiresHumanConfirm)
                      }
                      aria-label={`Mark step ${step.stepNumber}: ${step.title} as completed`}
                      className="mt-1 h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-400 focus:ring-2 focus:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                    />
                    <div className="flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor={`step-check-${step.id}`}
                          className={`text-sm font-semibold ${
                            isDone
                              ? "text-emerald-200 line-through"
                              : "text-white"
                          }`}
                        >
                          {step.stepNumber}. {step.title}
                        </label>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono-telemetry text-[10px] font-bold ${
                            step.priority === "IMMEDIATE"
                              ? "bg-rose-500/20 text-rose-200"
                              : step.priority === "URGENT"
                                ? "bg-amber-500/20 text-amber-200"
                                : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {step.priority}
                        </span>
                        <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono-telemetry text-[10px] text-slate-300">
                          {step.timeframe}
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-300">
                        {step.instruction}
                      </p>

                      {step.requiresHumanConfirm && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2">
                          <span className="flex items-center gap-1.5 text-[11px] font-medium text-amber-200">
                            <AlertTriangle
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            Requires Human Confirmation before execution
                          </span>
                          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-white">
                            <input
                              type="checkbox"
                              checked={isConfirmed}
                              onChange={(e) =>
                                setHumanConfirmedSteps((prev) => ({
                                  ...prev,
                                  [step.id]: e.target.checked,
                                }))
                              }
                              className="h-3.5 w-3.5 rounded border-amber-400 bg-slate-900 text-amber-400 focus:ring-2 focus:ring-amber-400"
                            />
                            I verified this step
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Tab 2: Verification & Grounding Audit */}
        <div
          id="panel-verification"
          role="tabpanel"
          aria-labelledby="tab-verification"
          hidden={activeTab !== "verification"}
          className="mt-5 space-y-5"
        >
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Itemized Claim Checks
            </h3>
            {result.verification.claimChecks.length === 0 ? (
              <p className="mt-2 text-xs text-slate-400">
                No itemized claim checks returned for this run.
              </p>
            ) : (
              <div className="mt-2.5 space-y-2.5">
                {result.verification.claimChecks.map((check, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-white">
                        {check.claim}
                      </p>
                      <span
                        className={`rounded px-2 py-0.5 font-mono-telemetry text-[10px] font-bold ${
                          check.verdict === "SUPPORTED"
                            ? "bg-emerald-500/20 text-emerald-200"
                            : check.verdict === "CAUTION"
                              ? "bg-amber-500/20 text-amber-200"
                              : "bg-rose-500/20 text-rose-200"
                        }`}
                      >
                        {check.verdict}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">{check.note}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Google Search Grounded Sources
            </h3>
            {result.verification.groundedSources.length === 0 ? (
              <p className="mt-2 text-xs text-slate-400">
                No external web sources were attached by grounding metadata.
              </p>
            ) : (
              <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {result.verification.groundedSources.map((src) => (
                  <li key={src.uri}>
                    <a
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-xs text-cyan-200 transition hover:border-cyan-400/50 hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400 motion-reduce:transition-none"
                    >
                      <span className="truncate font-medium">{src.title}</span>
                      <ExternalLink
                        className="h-3.5 w-3.5 shrink-0 text-cyan-400"
                        aria-hidden="true"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-slate-700/80 bg-slate-900/70 p-3.5 text-xs text-slate-300">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300"
              aria-hidden="true"
            />
            <p>{result.verification.safetyDisclaimer}</p>
          </div>
        </div>

        {/* Tab 3: Extracted Entities */}
        <div
          id="panel-entities"
          role="tabpanel"
          aria-labelledby="tab-entities"
          hidden={activeTab !== "entities"}
          className="mt-5"
        >
          {sortedEntities.length === 0 ? (
            <p className="text-xs text-slate-400">No structured entities extracted.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {sortedEntities.map((entity, idx) => (
                <div
                  key={`${entity.label}-${idx}`}
                  className={`rounded-xl border p-3.5 ${
                    entity.critical
                      ? "border-rose-500/40 bg-rose-500/10"
                      : "border-slate-800 bg-slate-950/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-mono-telemetry text-[10px] uppercase tracking-wider text-slate-400">
                      <Tag className="h-3 w-3" aria-hidden="true" />
                      {entity.category}
                    </span>
                    {entity.critical && (
                      <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono-telemetry text-[10px] font-bold text-rose-200">
                        CRITICAL
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-200">
                    {entity.label}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-white">
                    {entity.value}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tab 4: Auto-Filled Dispatch / Intake Form */}
        <div
          id="panel-dispatch"
          role="tabpanel"
          aria-labelledby="tab-dispatch"
          hidden={activeTab !== "dispatch"}
          className="mt-5 space-y-4"
        >
          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyFormattedBrief}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 focus:outline-none focus:ring-2 focus:ring-cyan-400"
            >
              {copiedBrief ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Copied Brief
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Formatted Brief
                </>
              )}
            </button>
            <button
              type="button"
              onClick={exportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print Action Sheet
            </button>
          </div>

          <p
            role="status"
            aria-live="polite"
            className="no-print min-h-[1rem] text-xs font-medium text-emerald-300"
          >
            {actionStatusMsg ?? ""}
          </p>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText
                  className="h-4 w-4 text-cyan-300"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-white">
                  {result.dispatchForm.formType}
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-200">
                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                {result.dispatchForm.recommendedHotline}
              </span>
            </div>

            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="font-mono-telemetry text-[11px] uppercase text-slate-400">
                  Subject / Affected Group
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-white">
                  {result.dispatchForm.subjectNameOrGroup}
                </dd>
              </div>
              <div>
                <dt className="font-mono-telemetry text-[11px] uppercase text-slate-400">
                  Location
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-white">
                  {result.dispatchForm.location}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="font-mono-telemetry text-[11px] uppercase text-slate-400">
                  Primary Risk
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-amber-200">
                  {result.dispatchForm.primaryRisk}
                </dd>
              </div>
              <div>
                <dt className="font-mono-telemetry text-[11px] uppercase text-slate-400">
                  Key Observations
                </dt>
                <dd className="mt-1">
                  <ul className="list-disc space-y-1 pl-4 text-xs text-slate-200">
                    {result.dispatchForm.keyObservations.map((obs, i) => (
                      <li key={i}>{obs}</li>
                    ))}
                  </ul>
                </dd>
              </div>
              <div>
                <dt className="font-mono-telemetry text-[11px] uppercase text-slate-400">
                  Requested Resources
                </dt>
                <dd className="mt-1">
                  <ul className="list-disc space-y-1 pl-4 text-xs text-slate-200">
                    {result.dispatchForm.requestedResources.map((res, i) => (
                      <li key={i}>{res}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex items-center gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
              <ClipboardCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>
                Auto-populated from Stage 1 extraction &amp; Stage 2 verification.
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
