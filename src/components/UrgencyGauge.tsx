import type { SeverityLevel } from "@/lib/schemas";

interface UrgencyGaugeProps {
  score: number;
  severity: SeverityLevel;
}

const SEVERITY_STROKE: Record<SeverityLevel, string> = {
  CRITICAL: "#f43f5e", // crimson/rose-500
  HIGH: "#f97316", // orange-500
  MODERATE: "#22d3ee", // cyan-400
  LOW: "#10b981", // emerald-500
};

const SEVERITY_TEXT: Record<SeverityLevel, string> = {
  CRITICAL: "text-rose-300",
  HIGH: "text-amber-300",
  MODERATE: "text-cyan-300",
  LOW: "text-emerald-300",
};

export function UrgencyGauge({ score, severity }: UrgencyGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      role="img"
      aria-label={`Urgency score ${clamped} out of 100, severity ${severity}`}
      className="relative flex h-24 w-24 shrink-0 items-center justify-center"
    >
      <svg
        viewBox="0 0 96 96"
        className="h-24 w-24 -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.18)"
          strokeWidth="8"
        />
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke={SEVERITY_STROKE[severity]}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className={`font-mono-telemetry text-xl font-bold leading-none ${SEVERITY_TEXT[severity]}`}
        >
          {clamped}
        </span>
        <span className="mt-1 font-mono-telemetry text-[9px] uppercase tracking-wider text-slate-400">
          URGENCY
        </span>
      </div>
    </div>
  );
}
