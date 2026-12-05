import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { clipAnalyzerService } from "@/lib/ai/clip-analyzer";
import { getDb, saveDb } from "@/lib/store-server";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getAuthenticatedUser();
  const db = await getDb();

  const clip = db.clips.find((c) => c.id === id);
  if (!clip) {
    return NextResponse.json({ error: "Clip not found." }, { status: 404 });
  }

  const project = db.projects.find(
    (p) => p.id === clip.projectId && (p.userId === user.id || p.userId === "user-demo-001")
  );
  if (!project) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }

  const video = db.videos.find((v) => v.projectId === project.id);
  const transcript = db.transcripts.find((t) => t.projectId === project.id);
  if (!video || !transcript) {
    return NextResponse.json({ error: "Missing video or transcript." }, { status: 400 });
  }

  const candidates = await clipAnalyzerService.generateClips({
    projectId: project.id,
    video,
    transcript,
    config: { ...project.config, clipCount: Math.max(project.config.clipCount + 2, 6), allowOverlap: true },
  });

  const alternative =
    candidates.find((cand) => Math.abs(cand.startTime - clip.startTime) > 3) || candidates[0];

  if (alternative) {
    clip.startTime = alternative.startTime;
    clip.endTime = alternative.endTime;
    clip.duration = alternative.duration;
    clip.title = alternative.title;
    clip.description = alternative.description;
    clip.hashtags = alternative.hashtags;
    clip.score = alternative.score;
    clip.scoreBreakdown = alternative.scoreBreakdown;
    clip.reason = alternative.reason;
    clip.hookQuote = alternative.hookQuote;
    clip.transcriptExcerpt = alternative.transcriptExcerpt;
    clip.words = alternative.words;
    clip.edit.startTime = alternative.startTime;
    clip.edit.endTime = alternative.endTime;
    clip.status = "suggested";
    saveDb(db);
  }

  return NextResponse.json({ clip });
}
