"use client";

import { useRef } from "react";
import { History } from "lucide-react";
import { ActionBridgeWorkspace } from "@/components/ActionBridgeWorkspace";
import {
  ChaosInputDock,
  type ChaosSubmissionPayload,
} from "@/components/ChaosInputDock";
import { EmptyStateHero } from "@/components/EmptyStateHero";
import { HeaderBar } from "@/components/HeaderBar";
import { PipelineVisualizer } from "@/components/PipelineVisualizer";
import { useEmergencyAnalysis } from "@/hooks/useEmergencyAnalysis";

export default function HomePage() {
  const {
    isLoading,
    errorMessage,
    activeResult,
    history,
    analyze,
    selectResult,
    clearError,
  } = useEmergencyAnalysis();

  const resultsRegionRef = useRef<HTMLDivElement | null>(null);

  const handleAnalyze = async (payload: ChaosSubmissionPayload) => {
    const succeeded = await analyze(payload);
    if (succeeded) {
      requestAnimationFrame(() => {
        resultsRegionRef.current?.focus({ preventScroll: true });
        resultsRegionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    }
  };

  return (
    <div className="bg-command-grid flex min-h-screen flex-col">
      <HeaderBar />

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8"
      >
        {history.length > 0 && (
          <nav
            aria-label="Recent verified triage sessions"
            className="no-print mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3.5 py-2.5"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <History
                className="h-3.5 w-3.5 text-cyan-300"
                aria-hidden="true"
              />
              Session History:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {history.map((item) => {
                const isActive = activeResult?.incidentId === item.incidentId;
                return (
                  <button
                    key={item.incidentId}
                    type="button"
                    onClick={() => selectResult(item)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition focus:outline-none focus:ring-2 focus:ring-cyan-400 motion-reduce:transition-none ${
                      isActive
                        ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-200"
                        : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-white"
                    }`}
                  >
                    <span className="font-mono-telemetry text-[10px] font-bold">
                      {item.incidentId}
                    </span>
                    <span className="max-w-[160px] truncate">
                      {item.headline}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <ChaosInputDock
              isLoading={isLoading}
              errorMessage={errorMessage}
              onSubmit={handleAnalyze}
              onClearError={clearError}
            />
          </div>

          <div
            ref={resultsRegionRef}
            tabIndex={-1}
            className="lg:col-span-7 focus:outline-none"
          >
            {isLoading ? (
              <PipelineVisualizer />
            ) : activeResult ? (
              <ActionBridgeWorkspace result={activeResult} />
            ) : (
              <EmptyStateHero />
            )}
          </div>
        </div>
      </main>

      <footer className="no-print border-t border-slate-800/80 bg-[#070B12]/90 py-4 text-center text-xs text-slate-400">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          AegisBridge • AI-assisted triage support only — always confirm
          critical actions with emergency responders or licensed clinicians.
        </div>
      </footer>
    </div>
  );
}
