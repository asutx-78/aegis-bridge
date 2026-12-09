import { FileCheck2, Layers, ShieldAlert } from "lucide-react";

const STEPS = [
  {
    step: "01",
    title: "Drop Messy Reality",
    description:
      "Paste fragmented texts, record a panicked voice note, snap a smudged prescription or hazard photo, and attach live weather.",
    icon: Layers,
    accent: "text-cyan-300 border-cyan-500/30 bg-cyan-500/10",
  },
  {
    step: "02",
    title: "Dual-Pass Gemini Verification",
    description:
      "Stage 1 extracts structured clinical & hazard facts. Stage 2 audits every claim via Google Search Grounding before surfacing actions.",
    icon: ShieldAlert,
    accent: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
  },
  {
    step: "03",
    title: "Execute Verified Action",
    description:
      "Receive a prioritized checklist with human-confirmation guards, grounded citations, and a printable dispatch/intake brief.",
    icon: FileCheck2,
    accent: "text-indigo-300 border-indigo-500/30 bg-indigo-500/10",
  },
];

export function EmptyStateHero() {
  return (
    <section
      aria-label="How AegisBridge works"
      className="glass-panel flex h-full flex-col justify-between rounded-2xl p-6 sm:p-8"
    >
      <div className="space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-cyan-300">
          Tactical Command HUD • Ready
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Turn Multimodal Chaos into{" "}
          <span className="text-cyan-300">Search-Verified Action</span>
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
          In high-stress medical, disaster, civic, and caregiving emergencies,
          critical facts arrive fragmented across voice notes, photos, and
          panicked messages. AegisBridge fuses them into a verified,
          human-in-the-loop response plan.
        </p>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <span
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${item.accent}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="font-mono-telemetry text-xs font-semibold text-slate-400">
                  STEP {item.step}
                </span>
              </div>
              <h2 className="text-sm font-semibold text-white">{item.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {item.description}
              </p>
            </div>
          );
        })}
      </div>

      <div className="mt-8 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
        <strong className="font-semibold">Tip for Evaluators:</strong> Click any
        of the 3{" "}
        <span className="font-semibold text-white">Quick Demo Presets</span>{" "}
        on the left to load a realistic emergency scenario, or upload your own
        photo/voice note.
      </div>
    </section>
  );
}
