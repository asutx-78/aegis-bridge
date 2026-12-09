import {
  ALLOWED_MEDIA_MIME_TYPES,
  PAYLOAD_LIMITS,
  RATE_LIMIT_DEFAULTS,
  type AllowedMediaMimeType,
} from "./constants";

export const MAX_UPLOAD_SIZE_BYTES = PAYLOAD_LIMITS.MAX_UPLOAD_BYTES;
export { ALLOWED_MEDIA_MIME_TYPES, type AllowedMediaMimeType };

/** Error thrown when user input or uploaded media fails validation. */
export class ValidationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "ValidationError";
    this.statusCode = statusCode;
  }
}

/** Error thrown when a client exceeds the sliding-window rate limit. */
export class RateLimitError extends Error {
  public readonly statusCode = 429;
  public readonly retryAfterSeconds: number;

  constructor(message: string, retryAfterSeconds: number) {
    super(message);
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Result of evaluating a client key against the rate limiter. */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

/** Optional overrides for rate-limit evaluation. */
export interface RateLimitOptions {
  maxRequests?: number;
  windowMs?: number;
  nowMs?: number;
}

const rateLimitStore = new Map<string, number[]>();

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Sliding-window in-memory rate limiter keyed by client identifier.
 */
export function checkRateLimit(
  clientKey: string,
  options: RateLimitOptions = {}
): RateLimitResult {
  const maxRequests =
    options.maxRequests ??
    parsePositiveInt(
      process.env.RATE_LIMIT_MAX_REQUESTS,
      RATE_LIMIT_DEFAULTS.MAX_REQUESTS
    );
  const windowMs =
    options.windowMs ??
    parsePositiveInt(
      process.env.RATE_LIMIT_WINDOW_MS,
      RATE_LIMIT_DEFAULTS.WINDOW_MS
    );
  const now = options.nowMs ?? Date.now();
  const windowStart = now - windowMs;

  const existing = rateLimitStore.get(clientKey) ?? [];
  const activeTimestamps = existing.filter((ts) => ts > windowStart);

  if (activeTimestamps.length >= maxRequests) {
    const oldestInWindow = activeTimestamps[0] ?? now;
    const resetAt = oldestInWindow + windowMs;
    rateLimitStore.set(clientKey, activeTimestamps);
    return {
      allowed: false,
      remaining: 0,
      resetAt,
    };
  }

  activeTimestamps.push(now);
  rateLimitStore.set(clientKey, activeTimestamps);

  const oldestInWindow = activeTimestamps[0] ?? now;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - activeTimestamps.length),
    resetAt: oldestInWindow + windowMs,
  };
}

/** Clears all in-memory rate-limit buckets (intended for unit tests). */
export function resetRateLimitStore(): void {
  rateLimitStore.clear();
}

/** Validated media payload extracted from an uploaded File. */
export interface ValidatedFileResult {
  mimeType: AllowedMediaMimeType;
  fileName: string;
  sizeBytes: number;
  buffer: Buffer;
}

function normalizeMimeType(rawMime: string): string {
  return rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
}

function matchesMagicBytes(
  bytes: Uint8Array,
  mimeType: AllowedMediaMimeType
): boolean {
  if (bytes.length < 4) {
    return false;
  }

  switch (mimeType) {
    case "image/png":
      return (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );

    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

    case "image/webp":
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 && // R
        bytes[1] === 0x49 && // I
        bytes[2] === 0x46 && // F
        bytes[3] === 0x46 && // F
        bytes[8] === 0x57 && // W
        bytes[9] === 0x45 && // E
        bytes[10] === 0x42 && // B
        bytes[11] === 0x50 // P
      );

    case "audio/wav":
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 && // R
        bytes[1] === 0x49 && // I
        bytes[2] === 0x46 && // F
        bytes[3] === 0x46 && // F
        bytes[8] === 0x57 && // W
        bytes[9] === 0x41 && // A
        bytes[10] === 0x56 && // V
        bytes[11] === 0x45 // E
      );

    case "audio/ogg":
      return (
        bytes[0] === 0x4f && // O
        bytes[1] === 0x67 && // g
        bytes[2] === 0x67 && // g
        bytes[3] === 0x53 // S
      );

    case "audio/mpeg":
    case "audio/mp3": {
      const hasId3 =
        bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
      const hasMpegSync =
        bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0;
      return hasId3 || hasMpegSync;
    }

    case "audio/webm":
      return (
        bytes[0] === 0x1a &&
        bytes[1] === 0x45 &&
        bytes[2] === 0xdf &&
        bytes[3] === 0xa3
      );

    case "audio/mp4":
      return (
        bytes.length >= 8 &&
        bytes[4] === 0x66 && // f
        bytes[5] === 0x74 && // t
        bytes[6] === 0x79 && // y
        bytes[7] === 0x70 // p
      );

    default:
      return false;
  }
}

/**
 * Validates uploaded image/audio files by size, allowlisted MIME type, and magic bytes.
 */
export async function validateUploadedFile(
  file: File
): Promise<ValidatedFileResult> {
  if (file.size <= 0) {
    throw new ValidationError("Uploaded file is empty.", 400);
  }

  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    throw new ValidationError(
      "Uploaded file exceeds the 4 MB size limit.",
      413
    );
  }

  const normalizedMime = normalizeMimeType(file.type);
  const isAllowed = (ALLOWED_MEDIA_MIME_TYPES as readonly string[]).includes(
    normalizedMime
  );

  if (!isAllowed) {
    throw new ValidationError(
      `Unsupported media type "${file.type || "unknown"}".`,
      415
    );
  }

  const mimeType = normalizedMime as AllowedMediaMimeType;
  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  if (bytes.byteLength === 0) {
    throw new ValidationError("Uploaded file has no readable bytes.", 400);
  }

  if (bytes.byteLength > MAX_UPLOAD_SIZE_BYTES) {
    throw new ValidationError(
      "Uploaded file exceeds the 4 MB size limit.",
      413
    );
  }

  if (!matchesMagicBytes(bytes, mimeType)) {
    throw new ValidationError(
      `File signature does not match declared media type (${mimeType}).`,
      415
    );
  }

  const safeFileName = (file.name || "upload")
    .replace(/[^\w.\- ]+/g, "_")
    .slice(0, 255);

  return {
    mimeType,
    fileName: safeFileName,
    sizeBytes: bytes.byteLength,
    buffer: Buffer.from(arrayBuffer),
  };
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /<\|(?:im_start|im_end|system|user|assistant|endoftext)\|>/gi,
  /<\/?(?:system|instruction|developer|prompt)>/gi,
  /\[\/?INST\]/gi,
  /^#{2,}\s*(?:system|developer|override)\s*(?:prompt|instructions?)?\s*:?/gim,
  /```\s*(?:system|instruction)\b/gi,
];

const CONTROL_CHAR_PATTERN = new RegExp(
  "[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]",
  "g"
);

/**
 * Strips control characters, invisible bidi overrides, and common prompt-injection
 * delimiter tokens while preserving the human meaning of the text.
 */
export function sanitizeUntrustedText(input: string): string {
  let cleaned = input.replace(CONTROL_CHAR_PATTERN, "");

  // Remove zero-width & directional override characters
  cleaned = cleaned.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "");

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, "[filtered-delimiter]");
  }

  // Collapse excessive blank lines while keeping readable paragraph breaks
  cleaned = cleaned.replace(/\r\n/g, "\n").replace(/\n{4,}/g, "\n\n\n").trim();

  return cleaned;
}

/**
 * Extracts the client IP from Cloud Run's x-forwarded-for header with safe fallback.
 */
export function extractClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp && firstIp.length <= 64 && /^[a-fA-F0-9.:]+$/.test(firstIp)) {
      return firstIp;
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 64 && /^[a-fA-F0-9.:]+$/.test(realIp)) {
    return realIp;
  }

  return "127.0.0.1";
}
