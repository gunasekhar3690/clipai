import type { Project, VideoAsset } from "@/types";

/**
 * Extracts a YouTube video ID from watch, youtu.be, shorts, or embed URLs.
 */
export function extractYouTubeId(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtube\.com\/watch\?.*&v=)([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const match = trimmed.match(re);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export async function fetchYouTubeOEmbed(
  url: string
): Promise<{ title?: string; author_name?: string; thumbnail_url?: string } | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
  } catch {
    return null;
  }
}

export interface ResolvedVideoSource {
  kind: "youtube" | "html5" | "demo";
  youtubeId: string | null;
  playbackUrl: string;
  thumbnailUrl: string | null;
}

export function resolveVideoSource(
  project?: Project | null,
  video?: VideoAsset | null
): ResolvedVideoSource {
  const playbackUrl = video?.playbackUrl || "";
  if (playbackUrl.startsWith("/api/uploads/") || playbackUrl.startsWith("blob:")) {
    return {
      kind: "html5",
      youtubeId: null,
      playbackUrl,
      thumbnailUrl: video?.thumbnailUrl || null,
    };
  }

  const candidateUrl =
    project?.sourceUrl || playbackUrl || video?.storagePath || "";
  const youtubeId = extractYouTubeId(candidateUrl);

  if (youtubeId) {
    return {
      kind: "youtube",
      youtubeId,
      playbackUrl: candidateUrl,
      thumbnailUrl: getYouTubeThumbnailUrl(youtubeId),
    };
  }

  const isPlayableHtml5 =
    playbackUrl.startsWith("http") &&
    !playbackUrl.includes("cdn.clipforge.ai/samples/") &&
    (/\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(playbackUrl) ||
      project?.sourceType === "drive" ||
      project?.sourceType === "direct_url");

  if (isPlayableHtml5 && playbackUrl) {
    return {
      kind: "html5",
      youtubeId: null,
      playbackUrl,
      thumbnailUrl: video?.thumbnailUrl || null,
    };
  }

  return {
    kind: "demo",
    youtubeId: null,
    playbackUrl: "",
    thumbnailUrl: video?.thumbnailUrl || null,
  };
}
