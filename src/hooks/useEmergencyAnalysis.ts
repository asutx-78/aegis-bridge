"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChaosSubmissionPayload } from "@/components/ChaosInputDock";
import { PIPELINE_TIMEOUTS } from "@/lib/constants";
import type { LifeBridgeOutput } from "@/lib/schemas";

const MAX_HISTORY_ITEMS = 5;

/** State and actions returned by the useEmergencyAnalysis hook. */
export interface EmergencyAnalysisState {
  isLoading: boolean;
  errorMessage: string | null;
  activeResult: LifeBridgeOutput | null;
  history: LifeBridgeOutput[];
  analyze: (payload: ChaosSubmissionPayload) => Promise<boolean>;
  selectResult: (item: LifeBridgeOutput) => void;
  clearError: () => void;
}

function buildAnalyzeRequestInit(
  payload: ChaosSubmissionPayload,
  signal: AbortSignal
): RequestInit {
  if (payload.mediaFile) {
    const formData = new FormData();
    if (payload.textInput) formData.append("textInput", payload.textInput);
    if (payload.locationQuery) {
      formData.append("locationQuery", payload.locationQuery);
    }
    formData.append("includeLiveWeather", String(payload.includeLiveWeather));
    formData.append("scenarioHint", payload.scenarioHint);
    formData.append("file", payload.mediaFile);
    return { method: "POST", body: formData, signal };
  }

  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      textInput: payload.textInput,
      locationQuery: payload.locationQuery || undefined,
      includeLiveWeather: payload.includeLiveWeather,
      scenarioHint: payload.scenarioHint,
    }),
  };
}

/**
 * Custom hook managing /api/analyze submission, 65s AbortController timeout,
 * error surfacing, and in-memory session history.
 */
export function useEmergencyAnalysis(): EmergencyAnalysisState {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<LifeBridgeOutput | null>(
    null
  );
  const [history, setHistory] = useState<LifeBridgeOutput[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const clearError = useCallback(() => setErrorMessage(null), []);
  const selectResult = useCallback(
    (item: LifeBridgeOutput) => setActiveResult(item),
    []
  );

  const analyze = useCallback(
    async (payload: ChaosSubmissionPayload): Promise<boolean> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const timeoutId = setTimeout(
        () => controller.abort(),
        PIPELINE_TIMEOUTS.CLIENT_ANALYZE_MS
      );

      setIsLoading(true);
      setErrorMessage(null);

      try {
        const response = await fetch(
          "/api/analyze",
          buildAnalyzeRequestInit(payload, controller.signal)
        );

        const data = (await response.json()) as
          | LifeBridgeOutput
          | { error?: string; details?: string };

        if (!response.ok) {
          const errData = data as { error?: string; details?: string };
          const msg = errData.details
            ? `${errData.error ?? "Request failed."} ${errData.details}`
            : (errData.error ?? `Request failed (HTTP ${response.status}).`);
          setErrorMessage(msg);
          return false;
        }

        const verified = data as LifeBridgeOutput;
        setActiveResult(verified);
        setHistory((prev) =>
          [
            verified,
            ...prev.filter((item) => item.incidentId !== verified.incidentId),
          ].slice(0, MAX_HISTORY_ITEMS)
        );
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return false;
        }
        setErrorMessage(
          "Unable to reach AegisBridge verification service. Check your connection and try again."
        );
        return false;
      } finally {
        clearTimeout(timeoutId);
        if (abortRef.current === controller) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  return {
    isLoading,
    errorMessage,
    activeResult,
    history,
    analyze,
    selectResult,
    clearError,
  };
}
