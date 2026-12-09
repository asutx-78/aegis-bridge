"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { LifeBridgeOutput } from "@/lib/schemas";
import { ActionChecklistPanel } from "./workspace/ActionChecklistPanel";
import {
  DispatchFormPanel,
  ExtractedEntitiesPanel,
} from "./workspace/EntitiesAndDispatchPanel";
import { TriageHeaderCard } from "./workspace/TriageHeaderCard";
import {
  VerificationAuditPanel,
  VerificationBanner,
} from "./workspace/VerificationAuditPanel";

type WorkspaceTab = "checklist" | "verification" | "entities" | "dispatch";

const TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "checklist", label: "Action Checklist" },
  { id: "verification", label: "Verification & Grounding Audit" },
  { id: "entities", label: "Extracted Entities" },
  { id: "dispatch", label: "Dispatch / Intake Form" },
];

/** Props for the ActionBridgeWorkspace component. */
export interface ActionBridgeWorkspaceProps {
  result: LifeBridgeOutput;
}

/**
 * Orchestrates the verified triage header, Stage 2 gate banner, and accessible
 * tabbed workspace for checklist execution, verification audit, entities, and dispatch.
 */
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

  const handleTabKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const delta = e.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (index + delta + TABS.length) % TABS.length;
    const nextTab = TABS[nextIndex];
    if (nextTab) setActiveTab(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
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
    <section aria-label="Verified Action Workspace" className="space-y-5">
      <TriageHeaderCard
        result={result}
        speechSupported={speechSupported}
        isSpeaking={isSpeaking}
        onToggleReadAloud={toggleReadAloud}
      />

      <VerificationBanner verification={result.verification} />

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

        <ActionChecklistPanel
          checklist={result.actionChecklist}
          completedSteps={completedSteps}
          humanConfirmedSteps={humanConfirmedSteps}
          hidden={activeTab !== "checklist"}
          onToggleStep={(stepId, requiresConfirm) => {
            if (requiresConfirm && !humanConfirmedSteps[stepId]) return;
            setCompletedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
          }}
          onConfirmStep={(stepId, confirmed) =>
            setHumanConfirmedSteps((prev) => ({ ...prev, [stepId]: confirmed }))
          }
        />

        <VerificationAuditPanel
          verification={result.verification}
          hidden={activeTab !== "verification"}
        />

        <ExtractedEntitiesPanel
          entities={result.extractedEntities}
          hidden={activeTab !== "entities"}
        />

        <DispatchFormPanel
          dispatchForm={result.dispatchForm}
          copiedBrief={copiedBrief}
          actionStatusMsg={actionStatusMsg}
          hidden={activeTab !== "dispatch"}
          onCopyBrief={copyFormattedBrief}
          onExportJson={exportJson}
          onPrint={handlePrint}
        />
      </div>
    </section>
  );
}
