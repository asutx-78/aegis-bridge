"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  CloudSun,
  FileAudio,
  ImagePlus,
  Loader2,
  Mic,
  Send,
  Square,
  Trash2,
  Upload,
  Wind,
  X,
} from "lucide-react";
import { DEMO_PRESETS, type DemoPreset } from "@/lib/demo-presets";
import type { LiveContext, ScenarioHint } from "@/lib/schemas";

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_AUDIO_TYPES = [
  "audio/webm",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",
  "audio/mp4",
];

const SCENARIO_HINTS: Array<{ value: ScenarioHint; label: string }> = [
  { value: "AUTO", label: "Auto" },
  { value: "MEDICAL", label: "Medical" },
  { value: "DISASTER", label: "Disaster" },
  { value: "CIVIC", label: "Civic" },
  { value: "CAREGIVING", label: "Caregiving" },
];

export interface ChaosSubmissionPayload {
  textInput: string;
  locationQuery: string;
  includeLiveWeather: boolean;
  scenarioHint: ScenarioHint;
  mediaFile: File | null;
}

interface ChaosInputDockProps {
  isLoading: boolean;
  errorMessage: string | null;
  onSubmit: (payload: ChaosSubmissionPayload) => void;
  onClearError: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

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

  // Media states
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isDraggingImage, setIsDraggingImage] = useState(false);

  // Voice recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const weatherAbortRef = useRef<AbortController | null>(null);

  // Clean up object URLs and active streams on unmount
  useEffect(() => {
    return () => {
      weatherAbortRef.current?.abort();
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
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

  const clearImage = () => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(null);
    setImagePreviewUrl(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
  };

  const clearAudio = () => {
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioFile(null);
    setAudioPreviewUrl(null);
    if (audioInputRef.current) audioInputRef.current.value = "";
  };

  const handleImageSelect = (file: File | null | undefined) => {
    if (!file) return;
    setMediaError(null);
    onClearError();

    if (file.size > MAX_FILE_BYTES) {
      setMediaError("Image exceeds 4 MB limit. Please choose a smaller file.");
      return;
    }

    const baseMime = file.type.split(";")[0]?.toLowerCase() ?? "";
    if (!ALLOWED_IMAGE_TYPES.includes(baseMime)) {
      setMediaError("Unsupported image format. Use JPG, PNG, or WEBP.");
      return;
    }

    clearImage();
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
  };

  const handleAudioSelect = (file: File | null | undefined) => {
    if (!file) return;
    setMediaError(null);
    setMicError(null);
    onClearError();

    if (file.size > MAX_FILE_BYTES) {
      setMediaError(
        "Audio file exceeds 4 MB limit. Please upload a shorter clip."
      );
      return;
    }

    const baseMime = file.type.split(";")[0]?.toLowerCase() ?? "";
    if (!ALLOWED_AUDIO_TYPES.includes(baseMime)) {
      setMediaError(
        "Unsupported audio format. Use WAV, MP3, WEBM, OGG, or M4A."
      );
      return;
    }

    clearAudio();
    setAudioFile(file);
    setAudioPreviewUrl(URL.createObjectURL(file));
  };

  const handleDropImage = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingImage(false);
    const file = e.dataTransfer.files?.[0];
    handleImageSelect(file);
  };

  const startRecording = async () => {
    setMicError(null);
    setMediaError(null);
    onClearError();

    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicError(
        "Voice recording is not supported in this browser. You can upload an audio file instead."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      recordedChunksRef.current = [];

      const preferredMime = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/ogg")
          ? "audio/ogg"
          : "";

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        const ext = mimeType.includes("ogg") ? "ogg" : "webm";
        const recordedFile = new File([blob], `voice-note.${ext}`, {
          type: mimeType,
        });

        handleAudioSelect(recordedFile);
        setIsRecording(false);
        setRecordingSeconds(0);
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      setMicError(
        "Microphone access was denied or unavailable. Please allow microphone access or upload an audio file."
      );
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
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
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setWeatherStatus("Network error while fetching live weather.");
    } finally {
      if (weatherAbortRef.current === controller) {
        setIsFetchingWeather(false);
      }
    }
  };

  const activeMediaFile = imageFile ?? audioFile;
  const hasAnyInput = textInput.trim().length > 0 || Boolean(activeMediaFile);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* Quick Demo Preset Strip */}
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
                onClick={() => applyPreset(preset)}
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

        {/* Scenario Hint Pills */}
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
                  onClick={() => setScenarioHint(hint.value)}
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

        {/* Unstructured Text Dump */}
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
            maxLength={12000}
            value={textInput}
            onChange={(e) => {
              setTextInput(e.target.value);
              if (errorMessage) onClearError();
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                if (hasAnyInput && !isLoading) {
                  onSubmit({
                    textInput: textInput.trim(),
                    locationQuery: locationQuery.trim(),
                    includeLiveWeather,
                    scenarioHint,
                    mediaFile: activeMediaFile,
                  });
                }
              }
            }}
            placeholder="Paste chaotic messages, symptoms, medication labels, hazard reports, or care notes..."
            className="w-full rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
          />
        </div>

        {/* Native Voice Note Recorder & Audio Upload */}
        <div className="rounded-xl border border-slate-800/90 bg-slate-950/50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <FileAudio className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              Voice Note / Audio (Max 4 MB)
            </span>

            <div className="flex items-center gap-2">
              {!isRecording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25 focus:outline-none focus:ring-2 focus:ring-cyan-400 motion-reduce:transition-none"
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  Record Voice
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/60 bg-rose-500/20 px-2.5 py-1.5 text-xs font-semibold text-rose-200 focus:outline-none focus:ring-2 focus:ring-rose-400"
                >
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  Stop ({formatTimer(recordingSeconds)})
                </button>
              )}

              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Upload Audio
              </button>
              <input
                ref={audioInputRef}
                type="file"
                accept=".wav,.mp3,.webm,.ogg,.m4a,audio/*"
                className="sr-only"
                aria-label="Upload audio file"
                onChange={(e) => handleAudioSelect(e.target.files?.[0])}
              />
            </div>
          </div>

          {isRecording && (
            <div
              className="mt-3 flex items-center justify-between rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2"
              role="status"
              aria-live="polite"
            >
              <div className="flex items-center gap-2 text-xs text-rose-200">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse-ring motion-reduce:animate-none" />
                <span>Recording live audio...</span>
              </div>
              <div className="flex h-4 items-end gap-1" aria-hidden="true">
                <span className="h-4 w-1 rounded-full bg-rose-400 animate-eq-bar motion-reduce:animate-none" />
                <span
                  className="h-4 w-1 rounded-full bg-rose-400 animate-eq-bar motion-reduce:animate-none"
                  style={{ animationDelay: "150ms" }}
                />
                <span
                  className="h-4 w-1 rounded-full bg-rose-400 animate-eq-bar motion-reduce:animate-none"
                  style={{ animationDelay: "300ms" }}
                />
                <span
                  className="h-4 w-1 rounded-full bg-rose-400 animate-eq-bar motion-reduce:animate-none"
                  style={{ animationDelay: "450ms" }}
                />
              </div>
            </div>
          )}

          {micError && (
            <div
              role="alert"
              className="mt-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
            >
              {micError}
            </div>
          )}

          {audioFile && audioPreviewUrl && (
            <div className="mt-3 space-y-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-slate-200">
                  {audioFile.name}{" "}
                  <span className="font-mono-telemetry text-slate-400">
                    ({formatBytes(audioFile.size)})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={clearAudio}
                  aria-label="Remove attached audio"
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <audio controls src={audioPreviewUrl} className="h-8 w-full" />
            </div>
          )}
        </div>

        {/* Photo / Document Snap Dropzone */}
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
            Photo / Document Snap (JPG, PNG, WEBP • Max 4 MB)
          </span>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingImage(true);
            }}
            onDragLeave={() => setIsDraggingImage(false)}
            onDrop={handleDropImage}
            className={`rounded-xl border border-dashed p-3.5 transition motion-reduce:transition-none ${
              isDraggingImage
                ? "border-cyan-400 bg-cyan-500/10"
                : "border-slate-700/80 bg-slate-950/50 hover:border-slate-600"
            }`}
          >
            {!imageFile ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-slate-300">
                  <ImagePlus
                    className="h-4 w-4 text-cyan-300"
                    aria-hidden="true"
                  />
                  <span>
                    Drop prescription, handwritten note, or hazard photo here
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                >
                  Browse
                </button>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  aria-label="Upload image file"
                  onChange={(e) => handleImageSelect(e.target.files?.[0])}
                />
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 overflow-hidden">
                  {imagePreviewUrl && (
                    <Image
                      src={imagePreviewUrl}
                      alt="Uploaded document or scene preview"
                      width={48}
                      height={48}
                      unoptimized
                      className="h-12 w-12 shrink-0 rounded-lg border border-slate-700 object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-white">
                      {imageFile.name}
                    </p>
                    <p className="font-mono-telemetry text-[11px] text-slate-400">
                      {formatBytes(imageFile.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearImage}
                  aria-label="Remove attached image"
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-rose-400/50 hover:text-rose-300 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {imageFile && audioFile && (
            <p className="mt-1.5 text-[11px] text-amber-300">
              Both image and audio are attached; the photo will be sent as the
              primary media attachment for this request.
            </p>
          )}
        </div>

        {mediaError && (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            {mediaError}
          </div>
        )}

        {/* Live Weather & Hazard Context Connector */}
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
              onClick={() => setIncludeLiveWeather((v) => !v)}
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
              maxLength={120}
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              placeholder="City or area (e.g. Bhubaneswar, Seattle)"
              className="w-full rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
            />
            <button
              type="button"
              onClick={fetchWeatherPreview}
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
                <span className="font-medium">
                  {weatherPreview.locationName}:
                </span>
                <span>
                  {weatherPreview.weatherSummary}, {weatherPreview.temperatureC}
                  °C, {weatherPreview.windKph} km/h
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

        {/* Assertive Error Banner */}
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

        {/* Primary CTA */}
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
