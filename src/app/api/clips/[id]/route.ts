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

  const video = db.videos.find((v) => v.projectId === project.id) || null;
  const transcript = db.transcripts.find((t) => t.projectId === project.id) || null;

  const enrichedClip = {
    ...clip,
    socialCaptions:
      clip.socialCaptions ||
      generateSocialCopyForClip(clip, { projectTitle: project.title }),
  };

  return NextResponse.json({ clip: enrichedClip, project, video, transcript });
}

export async function PATCH(
  req: NextRequest,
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

  const body = (await req.json()) as {
    title?: string;
    description?: string;
    hashtags?: string[];
    words?: typeof clip.words;
  };

  if (typeof body.title === "string") clip.title = body.title.slice(0, 160);
  if (typeof body.description === "string") clip.description = body.description.slice(0, 800);
  if (Array.isArray(body.hashtags)) clip.hashtags = body.hashtags.slice(0, 15);
  if (Array.isArray(body.words)) {
    clip.words = body.words;
    clip.transcriptExcerpt = body.words.map((w) => w.word).join(" ");
  }

  clip.status = "edited";
  saveDb(db);

  return NextResponse.json({ clip });
}

export async function DELETE(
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

  db.clips = db.clips.filter((c) => c.id !== id);
  saveDb(db);

  return NextResponse.json({ ok: true });
}
