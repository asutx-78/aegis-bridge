"use client";

import {
  Check,
  ClipboardCheck,
  Copy,
  Download,
  FileText,
  PhoneCall,
  Printer,
  Tag,
} from "lucide-react";
import type { DispatchForm, ExtractedEntity } from "@/lib/schemas";

/** Props for the ExtractedEntitiesPanel component. */
export interface ExtractedEntitiesPanelProps {
  entities: ExtractedEntity[];
  hidden: boolean;
}

/** Renders extracted structured entities sorted with critical facts first. */
export function ExtractedEntitiesPanel({
  entities,
  hidden,
}: ExtractedEntitiesPanelProps) {
  const sortedEntities = [...entities].sort(
    (a, b) => Number(b.critical) - Number(a.critical)
  );

  return (
    <div
      id="panel-entities"
      role="tabpanel"
      aria-labelledby="tab-entities"
      hidden={hidden}
      className="mt-5"
    >
      {sortedEntities.length === 0 ? (
        <p className="text-xs text-slate-400">
          No structured entities extracted.
        </p>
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
  );
}

/** Props for the DispatchFormPanel component. */
export interface DispatchFormPanelProps {
  dispatchForm: DispatchForm;
  copiedBrief: boolean;
  actionStatusMsg: string | null;
  hidden: boolean;
  onCopyBrief: () => void;
  onExportJson: () => void;
  onPrint: () => void;
}

/** Renders the auto-filled printable dispatch/intake form and export actions. */
export function DispatchFormPanel({
  dispatchForm,
  copiedBrief,
  actionStatusMsg,
  hidden,
  onCopyBrief,
  onExportJson,
  onPrint,
}: DispatchFormPanelProps) {
  return (
    <div
      id="panel-dispatch"
      role="tabpanel"
      aria-labelledby="tab-dispatch"
      hidden={hidden}
      className="mt-5 space-y-4"
    >
      <div className="no-print flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onCopyBrief}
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
          onClick={onExportJson}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export JSON
        </button>
        <button
          type="button"
          onClick={onPrint}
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
            <FileText className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            <h3 className="text-sm font-bold text-white">
              {dispatchForm.formType}
            </h3>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-200">
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            {dispatchForm.recommendedHotline}
          </span>
        </div>

        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="font-mono-telemetry text-[11px] uppercase text-slate-400">
              Subject / Affected Group
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-white">
              {dispatchForm.subjectNameOrGroup}
            </dd>
          </div>
          <div>
            <dt className="font-mono-telemetry text-[11px] uppercase text-slate-400">
              Location
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-white">
              {dispatchForm.location}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="font-mono-telemetry text-[11px] uppercase text-slate-400">
              Primary Risk
            </dt>
            <dd className="mt-0.5 text-sm font-semibold text-amber-200">
              {dispatchForm.primaryRisk}
            </dd>
          </div>
          <div>
            <dt className="font-mono-telemetry text-[11px] uppercase text-slate-400">
              Key Observations
            </dt>
            <dd className="mt-1">
              <ul className="list-disc space-y-1 pl-4 text-xs text-slate-200">
                {dispatchForm.keyObservations.map((obs, i) => (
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
                {dispatchForm.requestedResources.map((res, i) => (
                  <li key={i}>{res}</li>
                ))}
              </ul>
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex items-center gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
          <ClipboardCheck
            className="h-3.5 w-3.5 text-emerald-400"
            aria-hidden="true"
          />
          <span>
            Auto-populated from Stage 1 extraction &amp; Stage 2 verification.
          </span>
        </div>
      </div>
    </div>
  );
}
