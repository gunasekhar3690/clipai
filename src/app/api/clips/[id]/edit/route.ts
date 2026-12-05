import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { getDb, saveDb } from "@/lib/store-server";
import type { ClipEditState } from "@/types";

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
    edit?: ClipEditState;
    words?: typeof clip.words;
    title?: string;
    description?: string;
    hashtags?: string[];
  };

  if (body.edit) {
    clip.edit = {
      ...body.edit,
      clipId: clip.id,
      updatedAt: new Date().toISOString(),
    };
    clip.startTime = body.edit.startTime;
    clip.endTime = body.edit.endTime;
    clip.duration = Number(Math.max(1, body.edit.endTime - body.edit.startTime).toFixed(2));
  }
  if (Array.isArray(body.words)) {
    clip.words = body.words;
    clip.transcriptExcerpt = body.words.map((w) => w.word).join(" ");
  }
  if (typeof body.title === "string") clip.title = body.title;
  if (typeof body.description === "string") clip.description = body.description;
  if (Array.isArray(body.hashtags)) clip.hashtags = body.hashtags;

  clip.status = "edited";
  saveDb(db);

  return NextResponse.json({ clip });
}
