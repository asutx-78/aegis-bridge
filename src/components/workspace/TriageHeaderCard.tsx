"use client";

import { AlertOctagon, CloudSun, Volume2, VolumeX } from "lucide-react";
import type { LifeBridgeOutput, SeverityLevel } from "@/lib/schemas";
import { UrgencyGauge } from "../UrgencyGauge";

const SEVERITY_BADGE: Record<SeverityLevel, string> = {
  CRITICAL: "border-rose-500/60 bg-rose-500/20 text-rose-200",
  HIGH: "border-amber-500/60 bg-amber-500/20 text-amber-200",
  MODERATE: "border-cyan-500/60 bg-cyan-500/20 text-cyan-200",
  LOW: "border-emerald-500/60 bg-emerald-500/20 text-emerald-200",
};

/** Props for the TriageHeaderCard component. */
export interface TriageHeaderCardProps {
  result: LifeBridgeOutput;
  speechSupported: boolean;
  isSpeaking: boolean;
  onToggleReadAloud: () => void;
}

/**
 * Displays the incident severity badge, domain, urgency gauge, executive summary,
 * detected input modalities, Read Actions Aloud control, and live weather strip.
 */
export function TriageHeaderCard({
  result,
  speechSupported,
  isSpeaking,
  onToggleReadAloud,
}: TriageHeaderCardProps) {
  return (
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
                onClick={onToggleReadAloud}
                aria-pressed={isSpeaking}
                className={`no-print inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-cyan-400 motion-reduce:transition-none ${
                  isSpeaking
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                    : "border-slate-700 bg-slate-900/90 text-slate-200 hover:border-cyan-400/50 hover:text-white"
                }`}
              >
                {isSpeaking ? (
                  <>
                    <VolumeX
                      className="h-3.5 w-3.5 text-cyan-300"
                      aria-hidden="true"
                    />
                    <span>Stop Reading</span>
                  </>
                ) : (
                  <>
                    <Volume2
                      className="h-3.5 w-3.5 text-cyan-300"
                      aria-hidden="true"
                    />
                    <span>Read Actions Aloud</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <UrgencyGauge score={result.urgencyScore} severity={result.severity} />
      </div>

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
  );
}
