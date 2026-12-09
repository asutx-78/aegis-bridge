"use client";

import { CloudSun, Wind } from "lucide-react";
import { PAYLOAD_LIMITS } from "@/lib/constants";
import type { LiveContext } from "@/lib/schemas";

/** Props for the LiveWeatherControl component. */
export interface LiveWeatherControlProps {
  includeLiveWeather: boolean;
  locationQuery: string;
  weatherPreview: LiveContext | null;
  weatherStatus: string | null;
  isFetchingWeather: boolean;
  onToggleWeather: () => void;
  onLocationChange: (value: string) => void;
  onFetchPreview: () => void;
}

/**
 * Controls live Open-Meteo weather context inclusion, city input, and preview chip.
 */
export function LiveWeatherControl({
  includeLiveWeather,
  locationQuery,
  weatherPreview,
  weatherStatus,
  isFetchingWeather,
  onToggleWeather,
  onLocationChange,
  onFetchPreview,
}: LiveWeatherControlProps) {
  return (
    <div className="rounded-xl border border-slate-800/90 bg-slate-950/50 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="weather-location-input"
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300"
        >
          <CloudSun className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
          Live Weather &amp; Hazard Context
        </label>
        <button
          type="button"
          role="switch"
          aria-checked={includeLiveWeather}
          aria-label="Include live weather context"
          onClick={onToggleWeather}
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition focus:outline-none focus:ring-2 focus:ring-cyan-400 motion-reduce:transition-none ${
            includeLiveWeather
              ? "border-cyan-400 bg-cyan-500/40"
              : "border-slate-700 bg-slate-800"
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition motion-reduce:transition-none ${
              includeLiveWeather ? "translate-x-4" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      <div className="mt-2.5 flex gap-2">
        <input
          id="weather-location-input"
          type="text"
          maxLength={PAYLOAD_LIMITS.MAX_LOCATION_QUERY_CHARS}
          value={locationQuery}
          onChange={(e) => onLocationChange(e.target.value)}
          placeholder="City or area (e.g. Bhubaneswar, Seattle)"
          className="w-full rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
        />
        <button
          type="button"
          onClick={onFetchPreview}
          disabled={isFetchingWeather}
          className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:opacity-50"
        >
          {isFetchingWeather ? "Checking..." : "Fetch Preview"}
        </button>
      </div>

      {weatherPreview && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 text-cyan-100">
            <Wind className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            <span className="font-medium">{weatherPreview.locationName}:</span>
            <span>
              {weatherPreview.weatherSummary}, {weatherPreview.temperatureC}°C,{" "}
              {weatherPreview.windKph} km/h
            </span>
          </div>
          <span
            className={`rounded px-1.5 py-0.5 font-mono-telemetry text-[10px] font-bold ${
              weatherPreview.hazardLevel === "SEVERE"
                ? "bg-rose-500/20 text-rose-300"
                : weatherPreview.hazardLevel === "ADVISORY"
                  ? "bg-amber-500/20 text-amber-300"
                  : "bg-emerald-500/20 text-emerald-300"
            }`}
          >
            {weatherPreview.hazardLevel}
          </span>
        </div>
      )}

      {weatherStatus && (
        <p className="mt-2 text-[11px] text-amber-300">{weatherStatus}</p>
      )}
    </div>
  );
}
