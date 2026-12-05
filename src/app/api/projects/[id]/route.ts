import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { generateSocialCopyForClip } from "@/lib/ai/social-copy";
import { getDb, saveDb } from "@/lib/store-server";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getAuthenticatedUser();
  const db = await getDb();

  const project = db.projects.find(
    (p) => p.id === id && (p.userId === user.id || p.userId === "user-demo-001")
  );
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const video = db.videos.find((v) => v.projectId === id) || null;
  const transcript = db.transcripts.find((t) => t.projectId === id) || null;
  const clips = db.clips
    .filter((c) => c.projectId === id)
    .sort((a, b) => a.index - b.index)
    .map((c) => ({
      ...c,
      socialCaptions:
        c.socialCaptions ||
        generateSocialCopyForClip(c, { projectTitle: project.title }),
    }));
  const renderJobs = db.renderJobs.filter((r) => r.projectId === id);
  const exports = db.exports.filter((e) => e.projectId === id);

  return NextResponse.json({
    project,
    video,
    transcript,
    clips,
    renderJobs,
    exports,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getAuthenticatedUser();
  const db = await getDb();

  const project = db.projects.find(
    (p) => p.id === id && (p.userId === user.id || p.userId === "user-demo-001")
  );
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const body = (await req.json()) as {
    title?: string;
    attachedPlaybackUrl?: string;
    attachedFileName?: string;
    attachedSizeBytes?: number;
  };
  if (body.title && typeof body.title === "string") {
    project.title = body.title.slice(0, 160);
  }
  if (body.attachedPlaybackUrl && body.attachedPlaybackUrl.startsWith("/api/uploads/")) {
    const vid = db.videos.find((v) => v.projectId === id);
    if (vid) {
      vid.playbackUrl = body.attachedPlaybackUrl;
      vid.storagePath = body.attachedPlaybackUrl;
      if (body.attachedFileName) vid.fileName = body.attachedFileName;
      if (body.attachedSizeBytes) vid.fileSizeBytes = body.attachedSizeBytes;
    }
    project.sourceType = "upload";
  }
  project.updatedAt = new Date().toISOString();
  saveDb(db);

  return NextResponse.json({ project });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getAuthenticatedUser();
  const db = await getDb();

  const project = db.projects.find(
    (p) => p.id === id && (p.userId === user.id || p.userId === "user-demo-001")
  );
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  db.projects = db.projects.filter((p) => p.id !== id);
  db.videos = db.videos.filter((v) => v.projectId !== id);
  db.transcripts = db.transcripts.filter((t) => t.projectId !== id);
  db.clips = db.clips.filter((c) => c.projectId !== id);
  db.renderJobs = db.renderJobs.filter((r) => r.projectId !== id);
  db.exports = db.exports.filter((e) => e.projectId !== id);
  saveDb(db);

  return NextResponse.json({ ok: true, deletedProjectId: id });
}
