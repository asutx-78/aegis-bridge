/**
 * Centralized configuration constants, limits, and defaults for AegisBridge.
 */

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite" as const;

export const PIPELINE_TIMEOUTS = {
  STAGE1_MS: 38_000,
  STAGE2_MS: 14_000,
  WEATHER_MS: 4_000,
  CLIENT_ANALYZE_MS: 65_000,
  TRANSIENT_RETRY_DELAY_MS: 600,
} as const;

export const TOKEN_BUDGETS = {
  STAGE1_MAX_OUTPUT: 2048,
  STAGE2_MAX_OUTPUT: 1024,
  STAGE1_TEMPERATURE: 0.1,
  STAGE2_TEMPERATURE: 0.1,
} as const;

export const PAYLOAD_LIMITS = {
  MAX_UPLOAD_BYTES: 4 * 1024 * 1024, // 4 MB
  MAX_JSON_BODY_BYTES: 64 * 1024, // 64 KB
  MAX_TEXT_INPUT_CHARS: 12_000,
  MAX_LOCATION_QUERY_CHARS: 120,
} as const;

export const RATE_LIMIT_DEFAULTS = {
  MAX_REQUESTS: 20,
  WINDOW_MS: 60_000,
} as const;

export const WEATHER_CACHE_CONFIG = {
  TTL_MS: 5 * 60 * 1000, // 5 minutes
  MAX_ENTRIES: 100,
} as const;

export const ALLOWED_MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "audio/webm",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",
  "audio/mp4",
] as const;

export type AllowedMediaMimeType = (typeof ALLOWED_MEDIA_MIME_TYPES)[number];

export const INDIA_EMERGENCY_HOTLINES = {
  ALL_IN_ONE: "112",
  MEDICAL_AMBULANCE: "108",
  FIRE_HAZMAT: "101",
  DISASTER_MANAGEMENT: "1070 / 1077",
  POISON_CONTROL_AIIMS: "1800-116-117",
} as const;

export const HTTP_PRIVACY_HEADERS = {
  NO_STORE: "no-store, max-age=0",
} as const;
