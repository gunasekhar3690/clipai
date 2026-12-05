import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/store-server";
import { formatTime } from "@/lib/utils";
import { extractYouTubeId, getYouTubeThumbnailUrl } from "@/lib/video-source";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDb();
  const clip = db.clips.find((c) => c.id === id);
  const project = clip ? db.projects.find((p) => p.id === clip.projectId) : undefined;
  const video = clip ? db.videos.find((v) => v.projectId === clip.projectId) : undefined;

  // If the clip comes from a YouTube video, return the real YouTube video frame thumbnail
  const ytId =
    extractYouTubeId(project?.sourceUrl) ||
    extractYouTubeId(video?.playbackUrl) ||
    extractYouTubeId(video?.storagePath);
  if (ytId) {
    return NextResponse.redirect(getYouTubeThumbnailUrl(ytId), 302);
  }

  const rawTitle = (clip?.title || "ClipForge AI Highlight").replace(/[<>&"]/g, "");
  const line1 = rawTitle.slice(0, 26);
  const line2 = rawTitle.slice(26, 52);
  const score = clip?.score ?? 92;
  const duration = clip
    ? `${formatTime(clip.startTime)} - ${formatTime(clip.endTime)}`
    : "00:00 - 00:30";
  const hue = ((clip?.index ?? 1) * 53) % 360;

  // Pure SVG without <foreignObject> so it renders reliably inside every <img> tag
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="960" viewBox="0 0 540 960">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="hsl(${hue}, 65%, 22%)"/>
      <stop offset="50%" stop-color="#0A0A0F"/>
      <stop offset="100%" stop-color="hsl(${(hue + 90) % 360}, 70%, 18%)"/>
    </linearGradient>
  </defs>
  <rect width="540" height="960" fill="url(#g)"/>
  <circle cx="270" cy="370" r="88" fill="#7C3AED" fill-opacity="0.25" stroke="#22D3EE" stroke-opacity="0.5" stroke-width="2"/>
  <polygon points="254,342 254,398 302,370" fill="#FFFFFF" fill-opacity="0.92"/>
  <rect x="32" y="34" width="166" height="40" rx="20" fill="#09090F" fill-opacity="0.82" stroke="#A3E635" stroke-opacity="0.7"/>
  <text x="52" y="60" fill="#A3E635" font-family="sans-serif" font-size="17" font-weight="700">SCORE ${score}/100</text>
  <rect x="28" y="720" width="484" height="190" rx="22" fill="#09090F" fill-opacity="0.78" stroke="#FFFFFF" stroke-opacity="0.14"/>
  <text x="54" y="766" fill="#22D3EE" font-family="sans-serif" font-size="18" font-weight="700">${duration}</text>
  <text x="54" y="818" fill="#FFFFFF" font-family="sans-serif" font-size="28" font-weight="700">${line1}</text>
  <text x="54" y="858" fill="#CBD5E1" font-family="sans-serif" font-size="24" font-weight="600">${line2}</text>
</svg>`;

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=60",
    },
  });
}
