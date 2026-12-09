"use client";

import {
  AlertTriangle,
  ExternalLink,
  Info,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { VerificationResult, VerificationStatus } from "@/lib/schemas";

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

/** Props for the VerificationBanner component. */
export interface VerificationBannerProps {
  verification: VerificationResult;
}

/**
 * Prominent Stage 2 verification status banner with confidence bar and safety flags.
 */
export function VerificationBanner({ verification }: VerificationBannerProps) {
  const style = VERIFICATION_STYLES[verification.status];

  return (
    <div
      className={`glass-panel rounded-2xl border p-4 sm:p-5 ${style.border}`}
      role="region"
      aria-label="Stage 2 Verification Gate Summary"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {verification.status === "VERIFIED" ? (
            <ShieldCheck
              className="h-5 w-5 text-emerald-400"
              aria-hidden="true"
            />
          ) : verification.status === "VERIFIED_WITH_CAUTIONS" ? (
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
            className={`rounded-md border px-2.5 py-0.5 font-mono-telemetry text-xs font-bold ${style.badge}`}
          >
            {style.label}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono-telemetry text-xs text-slate-200">
            Confidence: {Math.round(verification.confidenceScore)}%
          </span>
          <div
            className="h-2 w-24 overflow-hidden rounded-full bg-slate-800"
            aria-hidden="true"
          >
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400"
              style={{
                width: `${Math.max(0, Math.min(100, verification.confidenceScore))}%`,
              }}
            />
          </div>
        </div>
      </div>

      <p className="mt-2.5 text-xs leading-relaxed text-slate-200">
        {verification.verificationSummary}
      </p>

      {verification.safetyFlags.length > 0 && (
        <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-rose-200">
            Critical Safety Flags
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-rose-100">
            {verification.safetyFlags.map((flag, i) => (
              <li key={i}>{flag}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Props for the VerificationAuditPanel component. */
export interface VerificationAuditPanelProps {
  verification: VerificationResult;
  hidden: boolean;
}

/**
 * Renders itemized Stage 2 claim checks, Google Search grounded citations, and disclaimer.
 */
export function VerificationAuditPanel({
  verification,
  hidden,
}: VerificationAuditPanelProps) {
  return (
    <div
      id="panel-verification"
      role="tabpanel"
      aria-labelledby="tab-verification"
      hidden={hidden}
      className="mt-5 space-y-5"
    >
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Itemized Claim Checks
        </h3>
        {verification.claimChecks.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">
            No itemized claim checks returned for this run.
          </p>
        ) : (
          <div className="mt-2.5 space-y-2.5">
            {verification.claimChecks.map((check, idx) => (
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
        {verification.groundedSources.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">
            No external web sources were attached by grounding metadata.
          </p>
        ) : (
          <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {verification.groundedSources.map((src) => (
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
        <p>{verification.safetyDisclaimer}</p>
      </div>
    </div>
  );
}
