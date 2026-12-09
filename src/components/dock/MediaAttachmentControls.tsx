"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  FileAudio,
  ImagePlus,
  Mic,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { PAYLOAD_LIMITS } from "@/lib/constants";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_AUDIO_TYPES = [
  "audio/webm",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",
  "audio/mp4",
];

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

/** Props for the MediaAttachmentControls component. */
export interface MediaAttachmentControlsProps {
  imageFile: File | null;
  imagePreviewUrl: string | null;
  audioFile: File | null;
  audioPreviewUrl: string | null;
  mediaError: string | null;
  onImageChange: (file: File | null) => void;
  onAudioChange: (file: File | null) => void;
  onMediaError: (message: string | null) => void;
}

/**
 * Handles voice recording via MediaRecorder, audio file upload, and
 * drag-and-drop image/document upload with client-side 4 MB / MIME validation.
 */
export function MediaAttachmentControls({
  imageFile,
  imagePreviewUrl,
  audioFile,
  audioPreviewUrl,
  mediaError,
  onImageChange,
  onAudioChange,
  onMediaError,
}: MediaAttachmentControlsProps) {
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const handleImageSelect = (file: File | null | undefined) => {
    if (!file) return;
    onMediaError(null);
    if (file.size > PAYLOAD_LIMITS.MAX_UPLOAD_BYTES) {
      onMediaError("Image exceeds 4 MB limit. Please choose a smaller file.");
      return;
    }
    const baseMime = file.type.split(";")[0]?.toLowerCase() ?? "";
    if (!ALLOWED_IMAGE_TYPES.includes(baseMime)) {
      onMediaError("Unsupported image format. Use JPG, PNG, or WEBP.");
      return;
    }
    onImageChange(file);
  };

  const handleAudioSelect = (file: File | null | undefined) => {
    if (!file) return;
    onMediaError(null);
    setMicError(null);
    if (file.size > PAYLOAD_LIMITS.MAX_UPLOAD_BYTES) {
      onMediaError(
        "Audio file exceeds 4 MB limit. Please upload a shorter clip."
      );
      return;
    }
    const baseMime = file.type.split(";")[0]?.toLowerCase() ?? "";
    if (!ALLOWED_AUDIO_TYPES.includes(baseMime)) {
      onMediaError(
        "Unsupported audio format. Use WAV, MP3, WEBM, OGG, or M4A."
      );
      return;
    }
    onAudioChange(file);
  };

  const handleDropImage = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingImage(false);
    handleImageSelect(e.dataTransfer.files?.[0]);
  };

  const startRecording = async () => {
    setMicError(null);
    onMediaError(null);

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
        handleAudioSelect(
          new File([blob], `voice-note.${ext}`, { type: mimeType })
        );
        setIsRecording(false);
        setRecordingSeconds(0);
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(
        () => setRecordingSeconds((prev) => prev + 1),
        1000
      );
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

  return (
    <>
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
                onClick={() => {
                  if (audioInputRef.current) audioInputRef.current.value = "";
                  onAudioChange(null);
                }}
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
                onClick={() => {
                  if (imageInputRef.current) imageInputRef.current.value = "";
                  onImageChange(null);
                }}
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
    </>
  );
}
