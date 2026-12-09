"use client";

import { DEMO_PRESETS, type DemoPreset } from "@/lib/demo-presets";
import type { ScenarioHint } from "@/lib/schemas";

const SCENARIO_HINTS: Array<{ value: ScenarioHint; label: string }> = [
  { value: "AUTO", label: "Auto" },
  { value: "MEDICAL", label: "Medical" },
  { value: "DISASTER", label: "Disaster" },
  { value: "CIVIC", label: "Civic" },
  { value: "CAREGIVING", label: "Caregiving" },
];

/** Props for the DemoPresetsBar component. */
export interface DemoPresetsBarProps {
  scenarioHint: ScenarioHint;
  onSelectPreset: (preset: DemoPreset) => void;
  onSelectHint: (hint: ScenarioHint) => void;
}

/**
 * Renders the 3 one-click demo scenario presets and the accessible
 * scenario domain hint radiogroup.
 */
export function DemoPresetsBar({
  scenarioHint,
  onSelectPreset,
  onSelectHint,
}: DemoPresetsBarProps) {
  return (
    <>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Quick Demo Presets
          </span>
          <span className="font-mono-telemetry text-[11px] text-slate-400">
            1-CLICK LOAD
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
          {DEMO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset)}
              className="group rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-left transition hover:border-cyan-400/50 hover:bg-slate-900/90 focus:outline-none focus:ring-2 focus:ring-cyan-400 motion-reduce:transition-none"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono-telemetry text-[10px] font-semibold text-cyan-300">
                  {preset.badge}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-semibold text-white group-hover:text-cyan-200">
                {preset.title}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-400">
                {preset.description}
              </p>
            </button>
          ))}
        </div>
      </div>

      <div>
        <span
          id="scenario-hint-label"
          className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-300"
        >
          Scenario Domain Hint
        </span>
        <div
          role="radiogroup"
          aria-labelledby="scenario-hint-label"
          className="flex flex-wrap gap-1.5"
        >
          {SCENARIO_HINTS.map((hint) => {
            const selected = scenarioHint === hint.value;
            return (
              <button
                key={hint.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onSelectHint(hint.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-cyan-400 motion-reduce:transition-none ${
                  selected
                    ? "border border-cyan-400/60 bg-cyan-500/20 text-cyan-200"
                    : "border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-white"
                }`}
              >
                {hint.label}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
