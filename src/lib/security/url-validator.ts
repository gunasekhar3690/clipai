import type { SourceType } from "@/types";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "metadata.google.internal",
  "169.254.169.254",
]);

const PRIVATE_IP_PATTERNS = [
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^fc00:/i,
  /^fe80:/i,
];

export interface UrlValidationResult {
  valid: boolean;
  sanitizedUrl?: string;
  detectedSourceType?: SourceType;
  error?: string;
}

export function validateSubmittedVideoUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: "Please enter a video URL." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "Invalid URL format. Include https://." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, error: "Only HTTP and HTTPS video URLs are permitted." };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(hostname) || PRIVATE_IP_PATTERNS.some((re) => re.test(hostname))) {
    return {
      valid: false,
      error: "Security policy blocked private, loopback, or metadata network addresses.",
    };
  }

  let detectedSourceType: SourceType = "direct_url";
  if (hostname.includes("youtube.com") || hostname === "youtu.be") {
    detectedSourceType = "youtube";
  } else if (hostname.includes("drive.google.com") || hostname.includes("drive.usercontent.google.com")) {
    detectedSourceType = "drive";
    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const idParam = parsed.searchParams.get("id");
    const driveId = fileMatch?.[1] || idParam;
    if (driveId) {
      parsed = new URL(
        `https://drive.usercontent.google.com/download?id=${driveId}&export=download&confirm=t`
      );
    }
  }

  return {
    valid: true,
    sanitizedUrl: parsed.toString(),
    detectedSourceType,
  };
}

const ALLOWED_VIDEO_MIME_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-matroska",
]);

const ALLOWED_VIDEO_EXTENSIONS = [".mp4", ".mov", ".webm", ".mkv"];

export function validateVideoUpload(
  fileName: string,
  mimeType: string,
  sizeBytes: number,
  maxSizeMb = Number(process.env.MAX_UPLOAD_SIZE_MB || 2048)
): { valid: boolean; error?: string } {
  const lower = fileName.toLowerCase();
  const hasValidExt = ALLOWED_VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const hasValidMime = !mimeType || ALLOWED_VIDEO_MIME_TYPES.has(mimeType);

  if (!hasValidExt || !hasValidMime) {
    return {
      valid: false,
      error: "Unsupported file format. Upload MP4, MOV, or WebM videos.",
    };
  }

  const maxBytes = maxSizeMb * 1024 * 1024;
  if (sizeBytes <= 0 || sizeBytes > maxBytes) {
    return {
      valid: false,
      error: `File size must be between 1 byte and ${maxSizeMb} MB.`,
    };
  }

  return { valid: true };
}

// Simple in-memory token bucket rate limiter for API protection
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  key: string,
  maxRequests = 30,
  windowMs = 60_000
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const existing = rateLimitBuckets.get(key);

  if (!existing || existing.resetAt <= now) {
    const entry = { count: 1, resetAt: now + windowMs };
    rateLimitBuckets.set(key, entry);
    return { allowed: true, remaining: maxRequests - 1, resetAt: entry.resetAt };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAt: existing.resetAt,
  };
}
