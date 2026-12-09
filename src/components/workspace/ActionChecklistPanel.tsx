"use client";

import { AlertTriangle, ListChecks } from "lucide-react";
import type { ActionChecklistItem } from "@/lib/schemas";

/** Props for the ActionChecklistPanel component. */
export interface ActionChecklistPanelProps {
  checklist: ActionChecklistItem[];
  completedSteps: Record<string, boolean>;
  humanConfirmedSteps: Record<string, boolean>;
  hidden: boolean;
  onToggleStep: (stepId: string, requiresConfirm: boolean) => void;
  onConfirmStep: (stepId: string, confirmed: boolean) => void;
}

/**
 * Interactive action checklist with progress indicator and human-confirmation guards.
 */
export function ActionChecklistPanel({
  checklist,
  completedSteps,
  humanConfirmedSteps,
  hidden,
  onToggleStep,
  onConfirmStep,
}: ActionChecklistPanelProps) {
  const totalSteps = checklist.length;
  const doneCount = checklist.filter((step) => completedSteps[step.id]).length;
  const progressPct =
    totalSteps > 0 ? Math.round((doneCount / totalSteps) * 100) : 0;

  return (
    <div
      id="panel-checklist"
      role="tabpanel"
      aria-labelledby="tab-checklist"
      hidden={hidden}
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
        {checklist.map((step) => {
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
                    onToggleStep(step.id, step.requiresHumanConfirm)
                  }
                  aria-label={`Mark step ${step.stepNumber}: ${step.title} as completed`}
                  className="mt-1 h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-400 focus:ring-2 focus:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                />
                <div className="flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor={`step-check-${step.id}`}
                      className={`text-sm font-semibold ${
                        isDone ? "text-emerald-200 line-through" : "text-white"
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
                            onConfirmStep(step.id, e.target.checked)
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
  );
}
