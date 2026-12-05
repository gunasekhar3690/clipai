import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { AspectRatio, ResolutionPreset } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(seconds: number, includeMs = false): string {
  if (!Number.isFinite(seconds) || seconds < 0) return includeMs ? "00:00.0" : "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 10);
  const base = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return includeMs ? `${base}.${ms}` : base;
}

export function formatSrtTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.round((seconds % 1) * 1000);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function formatVttTime(seconds: number): string {
  return formatSrtTime(seconds).replace(",", ".");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function getResolutionDimensions(
  preset: ResolutionPreset,
  aspectRatio: AspectRatio,
  customWidth = 1080,
  customHeight = 1920
): { width: number; height: number } {
  switch (preset) {
    case "1080x1920":
      return { width: 1080, height: 1920 };
    case "1080x1080":
      return { width: 1080, height: 1080 };
    case "1080x1350":
      return { width: 1080, height: 1350 };
    case "1920x1080":
      return { width: 1920, height: 1080 };
    case "720p":
      if (aspectRatio === "9:16") return { width: 720, height: 1280 };
      if (aspectRatio === "1:1") return { width: 720, height: 720 };
      if (aspectRatio === "4:5") return { width: 720, height: 900 };
      return { width: 1280, height: 720 };
    case "4k":
      if (aspectRatio === "9:16") return { width: 2160, height: 3840 };
      if (aspectRatio === "1:1") return { width: 2160, height: 2160 };
      if (aspectRatio === "4:5") return { width: 2160, height: 2700 };
      return { width: 3840, height: 2160 };
    case "custom":
    default:
      return {
        width: Math.max(240, Math.min(3840, Math.round(customWidth / 2) * 2)),
        height: Math.max(240, Math.min(3840, Math.round(customHeight / 2) * 2)),
      };
  }
}

export function getAspectRatioDimensions(ratio: AspectRatio): { w: number; h: number } {
  switch (ratio) {
    case "9:16":
      return { w: 9, h: 16 };
    case "1:1":
      return { w: 1, h: 1 };
    case "4:5":
      return { w: 4, h: 5 };
    case "16:9":
    default:
      return { w: 16, h: 9 };
  }
}

export function estimateExportSizeBytes(
  durationSec: number,
  videoBitrateKbps: number,
  audioBitrateKbps: number
): number {
  const totalKbps = videoBitrateKbps + audioBitrateKbps;
  return Math.round(((totalKbps * 1000) / 8) * Math.max(1, durationSec));
}
