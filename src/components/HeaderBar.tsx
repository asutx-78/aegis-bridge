"use client";

import { useEffect, useState } from "react";
import { Activity, Contrast, ShieldCheck, Sparkles } from "lucide-react";

interface HealthPayload {
  status?: string;
  geminiConfigured?: boolean;
}

export function HeaderBar() {
  const [highContrast, setHighContrast] = useState(false);
  const [health, setHealth] = useState<"checking" | "online" | "degraded">(
    "checking"
  );
  const [geminiReady, setGeminiReady] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then(async (res) => {
        if (!res.ok) throw new Error("Health check failed");
        return (await res.json()) as HealthPayload;
      })
      .then((data) => {
        if (!active) return;
        setHealth(data.status === "ok" ? "online" : "degraded");
        setGeminiReady(Boolean(data.geminiConfigured));
      })
      .catch(() => {
        if (!active) return;
        setHealth("degraded");
      });

    return () => {
      active = false;
    };
  }, []);

  const toggleContrast = () => {
    const next = !highContrast;
    setHighContrast(next);
    if (next) {
      document.documentElement.setAttribute("data-contrast", "high");
    } else {
      document.documentElement.removeAttribute("data-contrast");
    }
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-800/80 bg-[#070B12]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <span
              className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#070B12]"
              aria-hidden="true"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-white">
                AegisBridge
              </span>
              <span className="hidden rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-300 sm:inline-flex">
                The Gemini Life Bridge
              </span>
            </div>
            <p className="text-xs text-slate-400">
              From Chaos to Verified Action • Dual-Pass Grounded Triage
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Two-Stage Verification Badge */}
          <div className="hidden items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 md:inline-flex">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Gemini 3.5 Flash-Lite + Search Grounding</span>
          </div>

          {/* Live API Health Pill */}
          <div
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-1.5 text-xs"
            role="status"
            aria-live="polite"
          >
            <Activity
              className={`h-3.5 w-3.5 ${
                health === "online"
                  ? "text-emerald-400"
                  : health === "checking"
                    ? "text-amber-400"
                    : "text-rose-400"
              }`}
              aria-hidden="true"
            />
            <span className="font-mono-telemetry text-[11px] text-slate-200">
              {health === "checking"
                ? "API: CHECKING"
                : health === "online"
                  ? geminiReady
                    ? "API: ONLINE"
                    : "API: NO KEY"
                  : "API: DEGRADED"}
            </span>
          </div>

          {/* High-Contrast Mode Toggle */}
          <button
            type="button"
            onClick={toggleContrast}
            aria-pressed={highContrast}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/60 hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400 motion-reduce:transition-none"
          >
            <Contrast className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            <span>{highContrast ? "Standard Contrast" : "High Contrast"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
