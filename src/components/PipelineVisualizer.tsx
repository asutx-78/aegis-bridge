"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Loader2, ShieldCheck } from "lucide-react";

const PIPELINE_STAGES = [
  {
    id: 1,
    title: "Input Sanitization & Modality Fusion",
    detail:
      "Validating media magic bytes, stripping injection delimiters, and fusing live weather telemetry.",
  },
  {
    id: 2,
    title: "Gemini Stage 1 — Structured Extraction",
    detail:
      "Extracting entities, severity, and initial triage steps with strict JSON schema enforcement.",
  },
  {
    id: 3,
    title: "Gemini Stage 2 — Search-Grounded Verification Gate",
    detail:
      "Cross-checking medical, hazard, and safety claims against Google Search Grounding.",
  },
  {
    id: 4,
    title: "Action Checklist & Dispatch Form Generation",
    detail:
      "Applying human-confirmation guards and assembling the printable emergency brief.",
  },
];

export function PipelineVisualizer() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timers = [
      setTimeout(() => setActiveIndex(1), 900),
      setTimeout(() => setActiveIndex(2), 2600),
      setTimeout(() => setActiveIndex(3), 5200),
    ];
    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);

  const activeStage = PIPELINE_STAGES[activeIndex] ?? PIPELINE_STAGES[0];

  return (
    <section
      aria-label="Verification pipeline progress"
      className="glass-panel rounded-2xl p-6 sm:p-8"
    >
      <div className="flex items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Two-Stage Verification Pipeline Active
            </h2>
            <p
              className="text-xs text-cyan-300"
              role="status"
              aria-live="polite"
            >
              Running Stage {activeStage?.id ?? 1} of 4: {activeStage?.title}
            </p>
          </div>
        </div>
        <span className="font-mono-telemetry text-xs font-semibold text-slate-300">
          {Math.round(((activeIndex + 1) / PIPELINE_STAGES.length) * 100)}%
        </span>
      </div>

      <ol className="mt-6 space-y-4">
        {PIPELINE_STAGES.map((stage, index) => {
          const isComplete = index < activeIndex;
          const isCurrent = index === activeIndex;

          return (
            <li
              key={stage.id}
              className={`flex items-start gap-3.5 rounded-xl border p-4 transition motion-reduce:transition-none ${
                isCurrent
                  ? "border-cyan-400/50 bg-cyan-500/10"
                  : isComplete
                    ? "border-emerald-500/30 bg-emerald-500/5"
                    : "border-slate-800/80 bg-slate-950/50 opacity-65"
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isComplete ? (
                  <CheckCircle2
                    className="h-5 w-5 text-emerald-400"
                    aria-hidden="true"
                  />
                ) : isCurrent ? (
                  <Loader2
                    className="h-5 w-5 animate-spin text-cyan-300 motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="h-5 w-5 text-slate-600"
                    aria-hidden="true"
                  />
                )}
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  {stage.id}. {stage.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-300">{stage.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
