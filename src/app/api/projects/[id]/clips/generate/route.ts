import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { clipAnalyzerService } from "@/lib/ai/clip-analyzer";
import { checkRateLimit } from "@/lib/security/url-validator";
import { getDb, saveDb } from "@/lib/store-server";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getAuthenticatedUser();

  const rate = checkRateLimit(`regen-all:${user.id}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const db = await getDb();
  const project = db.projects.find(
    (p) => p.id === id && (p.userId === user.id || p.userId === "user-demo-001")
  );
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const video = db.videos.find((v) => v.projectId === id);
  const transcript = db.transcripts.find((t) => t.projectId === id);
  if (!video || !transcript) {
    return NextResponse.json(
      { error: "Video or transcript not ready yet." },
      { status: 400 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    clipCount?: number;
    targetDuration?: number;
    aiInstructions?: string;
    allowOverlap?: boolean;
  };

  if (typeof body.clipCount === "number") {
    project.config.clipCount = Math.max(1, Math.min(30, body.clipCount));
  }
  if (typeof body.targetDuration === "number") {
    project.config.targetDuration = Math.max(10, Math.min(180, body.targetDuration));
  }
  if (typeof body.aiInstructions === "string") {
    project.config.aiInstructions = body.aiInstructions;
  }
  if (typeof body.allowOverlap === "boolean") {
    project.config.allowOverlap = body.allowOverlap;
  }

  const regenerated = await clipAnalyzerService.generateClips({
    projectId: id,
    video,
    transcript,
    config: project.config,
  });

  db.clips = db.clips.filter((c) => c.projectId !== id).concat(regenerated);
  project.updatedAt = new Date().toISOString();
  saveDb(db);

  return NextResponse.json({ clips: regenerated, project });
}
