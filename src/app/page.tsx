"use client";

import { useEffect, useRef, useState } from "react";
import { History } from "lucide-react";
import { ActionBridgeWorkspace } from "@/components/ActionBridgeWorkspace";
import {
  ChaosInputDock,
  type ChaosSubmissionPayload,
} from "@/components/ChaosInputDock";
import { EmptyStateHero } from "@/components/EmptyStateHero";
import { HeaderBar } from "@/components/HeaderBar";
import { PipelineVisualizer } from "@/components/PipelineVisualizer";
import type { LifeBridgeOutput } from "@/lib/schemas";

const MAX_HISTORY_ITEMS = 5;

export default function HomePage() {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<LifeBridgeOutput | null>(
    null
  );
  const [history, setHistory] = useState<LifeBridgeOutput[]>([]);

  const resultsRegionRef = useRef<HTMLDivElement | null>(null);
  const analyzeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      analyzeAbortRef.current?.abort();
    };
  }, []);

  const handleAnalyze = async (payload: ChaosSubmissionPayload) => {
    analyzeAbortRef.current?.abort();
    const controller = new AbortController();
    analyzeAbortRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 65_000);

    setIsLoading(true);
    setErrorMessage(null);

    try {
      let response: Response;

      if (payload.mediaFile) {
        const formData = new FormData();
        if (payload.textInput) {
          formData.append("textInput", payload.textInput);
        }
        if (payload.locationQuery) {
          formData.append("locationQuery", payload.locationQuery);
        }
        formData.append(
          "includeLiveWeather",
          String(payload.includeLiveWeather)
        );
        formData.append("scenarioHint", payload.scenarioHint);
        formData.append("file", payload.mediaFile);

        response = await fetch("/api/analyze", {
          method: "POST",
          body: formData,
          signal: controller.signal,
        });
      } else {
        response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            textInput: payload.textInput,
            locationQuery: payload.locationQuery || undefined,
            includeLiveWeather: payload.includeLiveWeather,
            scenarioHint: payload.scenarioHint,
          }),
        });
      }

      const data = (await response.json()) as
        | LifeBridgeOutput
        | { error?: string; details?: string; retryAfterSeconds?: number };

      if (!response.ok) {
        const errData = data as {
          error?: string;
          details?: string;
          retryAfterSeconds?: number;
        };
        const msg = errData.details
          ? `${errData.error ?? "Request failed."} ${errData.details}`
          : errData.error ?? `Request failed (HTTP ${response.status}).`;
        setErrorMessage(msg);
        return;
      }

      const verified = data as LifeBridgeOutput;
      setActiveResult(verified);
      setHistory((prev) =>
        [
          verified,
          ...prev.filter((item) => item.incidentId !== verified.incidentId),
        ].slice(0, MAX_HISTORY_ITEMS)
      );

      requestAnimationFrame(() => {
        resultsRegionRef.current?.focus({ preventScroll: true });
        resultsRegionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } catch (err) {
      if (
        err instanceof DOMException &&
        err.name === "AbortError"
      ) {
        return;
      }
      setErrorMessage(
        "Unable to reach AegisBridge verification service. Check your connection and try again."
      );
    } finally {
      clearTimeout(timeoutId);
      if (analyzeAbortRef.current === controller) {
        setIsLoading(false);
      }
    }
  };

  return (
    <div className="bg-command-grid flex min-h-screen flex-col">
      <HeaderBar />

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8"
      >
        {/* Session History Bar */}
        {history.length > 0 && (
          <nav
            aria-label="Recent verified triage sessions"
            className="no-print mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3.5 py-2.5"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <History className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              Session History:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {history.map((item) => {
                const isActive = activeResult?.incidentId === item.incidentId;
                return (
                  <button
                    key={item.incidentId}
                    type="button"
                    onClick={() => setActiveResult(item)}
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

        {/* 12-Column Command Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <ChaosInputDock
              isLoading={isLoading}
              errorMessage={errorMessage}
              onSubmit={handleAnalyze}
              onClearError={() => setErrorMessage(null)}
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
