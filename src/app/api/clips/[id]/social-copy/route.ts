import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { generateSocialCopyForClip, generateSocialCopyWithLlm } from "@/lib/ai/social-copy";
import { getDb, saveDb } from "@/lib/store-server";
import type { SocialCopyTone, SocialPlatformKey } from "@/types";

export async function POST(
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

  const video = db.videos.find((v) => v.projectId === project.id) || null;
  const body = (await req.json().catch(() => ({}))) as { tone?: SocialCopyTone };
  const generated = await generateSocialCopyWithLlm(clip, {
    projectTitle: project.title,
    video,
    tone: body.tone || "engaging",
  });

  clip.socialCaptions = generated.socialCaptions;
  if (generated.hashtags.length > 0) clip.hashtags = generated.hashtags;
  saveDb(db);

  return NextResponse.json({
    socialCaptions: clip.socialCaptions,
    modelUsed: generated.modelUsed,
  });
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
    platform: SocialPlatformKey;
    fullPost: string;
  };

  if (!clip.socialCaptions) {
    clip.socialCaptions = generateSocialCopyForClip(clip, { projectTitle: project.title });
  }

  if (body.platform && typeof body.fullPost === "string" && clip.socialCaptions[body.platform]) {
    clip.socialCaptions[body.platform] = {
      ...clip.socialCaptions[body.platform],
      body: body.fullPost,
      fullPost: body.fullPost,
    };
    saveDb(db);
  }

  return NextResponse.json({ socialCaptions: clip.socialCaptions });
}
