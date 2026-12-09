"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, Send, X } from "lucide-react";
import { PAYLOAD_LIMITS } from "@/lib/constants";
import type { DemoPreset } from "@/lib/demo-presets";
import type { LiveContext, ScenarioHint } from "@/lib/schemas";
import { DemoPresetsBar } from "./dock/DemoPresetsBar";
import { LiveWeatherControl } from "./dock/LiveWeatherControl";
import { MediaAttachmentControls } from "./dock/MediaAttachmentControls";

/** Normalized submission payload emitted by ChaosInputDock. */
export interface ChaosSubmissionPayload {
  textInput: string;
  locationQuery: string;
  includeLiveWeather: boolean;
  scenarioHint: ScenarioHint;
  mediaFile: File | null;
}

/** Props for the ChaosInputDock component. */
export interface ChaosInputDockProps {
  isLoading: boolean;
  errorMessage: string | null;
  onSubmit: (payload: ChaosSubmissionPayload) => void;
  onClearError: () => void;
}

/**
 * Multimodal chaos intake dock orchestrating demo presets, text dump,
 * voice/photo attachments, and live weather telemetry preview.
 */
export function ChaosInputDock({
  isLoading,
  errorMessage,
  onSubmit,
  onClearError,
}: ChaosInputDockProps) {
  const [textInput, setTextInput] = useState("");
  const [scenarioHint, setScenarioHint] = useState<ScenarioHint>("AUTO");
  const [includeLiveWeather, setIncludeLiveWeather] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [weatherPreview, setWeatherPreview] = useState<LiveContext | null>(
    null
  );
  const [weatherStatus, setWeatherStatus] = useState<string | null>(null);
  const [isFetchingWeather, setIsFetchingWeather] = useState(false);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const weatherAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      weatherAbortRef.current?.abort();
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    };
  }, [imagePreviewUrl, audioPreviewUrl]);

  const applyPreset = (preset: DemoPreset) => {
    onClearError();
    setMediaError(null);
    setTextInput(preset.textInput);
    setScenarioHint(preset.scenarioHint);
    setLocationQuery(preset.locationQuery);
    setIncludeLiveWeather(preset.includeLiveWeather);
    setWeatherPreview(null);
    setWeatherStatus(null);
  };

  const handleImageChange = (file: File | null) => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(file);
    setImagePreviewUrl(file ? URL.createObjectURL(file) : null);
    if (file) onClearError();
  };

  const handleAudioChange = (file: File | null) => {
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioFile(file);
    setAudioPreviewUrl(file ? URL.createObjectURL(file) : null);
    if (file) onClearError();
  };

  const fetchWeatherPreview = async () => {
    const trimmed = locationQuery.trim();
    if (!trimmed) {
      setWeatherStatus("Enter a city or neighborhood name first.");
      return;
    }
    weatherAbortRef.current?.abort();
    const controller = new AbortController();
    weatherAbortRef.current = controller;
    setIsFetchingWeather(true);
    setWeatherStatus(null);

    try {
      const res = await fetch(
        `/api/context?q=${encodeURIComponent(trimmed)}`,
        { signal: controller.signal }
      );
      if (!res.ok) {
        setWeatherStatus("Unable to fetch weather for that query.");
        setWeatherPreview(null);
        return;
      }
      const data = (await res.json()) as {
        found: boolean;
        liveContext: LiveContext | null;
      };
      if (data.found && data.liveContext) {
        setWeatherPreview(data.liveContext);
        setIncludeLiveWeather(true);
        setWeatherStatus(null);
      } else {
        setWeatherPreview(null);
        setWeatherStatus("Location not found on Open-Meteo.");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setWeatherStatus("Network error while fetching live weather.");
    } finally {
      if (weatherAbortRef.current === controller) setIsFetchingWeather(false);
    }
  };

  const activeMediaFile = imageFile ?? audioFile;
  const hasAnyInput = textInput.trim().length > 0 || Boolean(activeMediaFile);

  const submitCurrentPayload = () => {
    if (!hasAnyInput || isLoading) return;
    onSubmit({
      textInput: textInput.trim(),
      locationQuery: locationQuery.trim(),
      includeLiveWeather,
      scenarioHint,
      mediaFile: activeMediaFile,
    });
  };

  return (
    <aside
      aria-label="Multimodal Chaos Input Dock"
      className="no-print glass-panel rounded-2xl p-5 sm:p-6"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitCurrentPayload();
        }}
        className="space-y-5"
        noValidate
      >
        <DemoPresetsBar
          scenarioHint={scenarioHint}
          onSelectPreset={applyPreset}
          onSelectHint={setScenarioHint}
        />

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="chaos-text-input"
              className="text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Unstructured Text / Notes / SMS Dump
            </label>
            <div className="flex items-center gap-2">
              <span className="hidden rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono-telemetry text-[10px] text-slate-400 sm:inline-block">
                Ctrl+Enter
              </span>
              <span className="font-mono-telemetry text-[11px] text-slate-400">
                {textInput.length.toLocaleString()} / 12,000
              </span>
              {textInput.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTextInput("");
                    onClearError();
                  }}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                  Clear
                </button>
              )}
            </div>
          </div>
          <textarea
            id="chaos-text-input"
            rows={5}
            maxLength={PAYLOAD_LIMITS.MAX_TEXT_INPUT_CHARS}
            value={textInput}
            onChange={(e) => {
              setTextInput(e.target.value);
              if (errorMessage) onClearError();
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                submitCurrentPayload();
              }
            }}
            placeholder="Paste chaotic messages, symptoms, medication labels, hazard reports, or care notes..."
            className="w-full rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
          />
        </div>

        <MediaAttachmentControls
          imageFile={imageFile}
          imagePreviewUrl={imagePreviewUrl}
          audioFile={audioFile}
          audioPreviewUrl={audioPreviewUrl}
          mediaError={mediaError}
          onImageChange={handleImageChange}
          onAudioChange={handleAudioChange}
          onMediaError={setMediaError}
        />

        <LiveWeatherControl
          includeLiveWeather={includeLiveWeather}
          locationQuery={locationQuery}
          weatherPreview={weatherPreview}
          weatherStatus={weatherStatus}
          isFetchingWeather={isFetchingWeather}
          onToggleWeather={() => setIncludeLiveWeather((v) => !v)}
          onLocationChange={setLocationQuery}
          onFetchPreview={fetchWeatherPreview}
        />

        {errorMessage && (
          <div
            role="alert"
            aria-live="assertive"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/50 bg-rose-500/15 p-3 text-xs text-rose-100"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={!hasAnyInput || isLoading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:from-cyan-400 hover:to-emerald-400 focus:outline-none focus:ring-2 focus:ring-white disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
        >
          {isLoading ? (
            <>
              <Loader2
                className="h-4 w-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
              <span>Running Two-Stage Verification...</span>
            </>
          ) : (
            <>
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Transform Chaos to Verified Action</span>
            </>
          )}
        </button>
      </form>
    </aside>
  );
}
