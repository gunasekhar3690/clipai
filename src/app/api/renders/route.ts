import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/security/url-validator";
import { generateSocialCopyForClip } from "@/lib/ai/social-copy";
import { EXPORTS_DIR, getDb, makeId, saveDb } from "@/lib/store-server";
import { cancelRenderJob, runRenderPipeline } from "@/workers/pipeline";

const createRenderSchema = z.object({
  clipIds: z.array(z.string()).min(1).max(30),
  settings: z.object({
    format: z.enum(["mp4_h264", "mp4_h265", "webm", "srt", "vtt", "thumbnail"]),
    resolutionPreset: z.enum([
      "1080x1920",
      "1080x1080",
      "1080x1350",
      "1920x1080",
      "720p",
      "4k",
      "custom",
    ]),
    width: z.number().int().min(240).max(3840).default(1080),
    height: z.number().int().min(240).max(3840).default(1920),
    fps: z.union([z.literal(24), z.literal(30), z.literal(60)]).default(30),
    videoBitrateKbps: z.number().int().min(500).max(50000).default(6500),
    crf: z.number().int().min(12).max(35).default(19),
    audioCodec: z.enum(["aac", "opus"]).default("aac"),
    audioBitrateKbps: z.union([z.literal(128), z.literal(192), z.literal(320)]).default(192),
    burnCaptions: z.boolean().default(true),
    includeSrt: z.boolean().default(true),
    includeVtt: z.boolean().default(false),
    includeThumbnail: z.boolean().default(true),
  }),
});

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    const db = await getDb();

    const renderJobs = db.renderJobs
      .filter((r) => r.userId === user.id || r.userId === "user-demo-001")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const exports = db.exports
      .filter((e) => e.userId === user.id || e.userId === "user-demo-001")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const socialCaptionsByClipId: Record<string, ReturnType<typeof generateSocialCopyForClip>> = {};
    for (const exp of exports) {
      if (!socialCaptionsByClipId[exp.clipId]) {
        const clip = db.clips.find((c) => c.id === exp.clipId);
        if (clip) {
          const proj = db.projects.find((p) => p.id === clip.projectId);
          socialCaptionsByClipId[exp.clipId] =
            clip.socialCaptions ||
            generateSocialCopyForClip(clip, { projectTitle: proj?.title });
        }
      }
    }

    return NextResponse.json({ renderJobs, exports, socialCaptionsByClipId });
  } catch {
    return NextResponse.json({ renderJobs: [], exports: [], socialCaptionsByClipId: {} });
  }
}

export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser();
  const rate = checkRateLimit(`render:${user.id}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const body = await req.json();
  const parsed = createRenderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid export settings.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = await getDb();
  const createdJobs = [];
  const now = new Date().toISOString();

  for (const clipId of parsed.data.clipIds) {
    const clip = db.clips.find((c) => c.id === clipId);
    if (!clip) continue;
    const project = db.projects.find(
      (p) => p.id === clip.projectId && (p.userId === user.id || p.userId === "user-demo-001")
    );
    if (!project) continue;

    const jobId = makeId("render");
    const job = {
      id: jobId,
      clipId: clip.id,
      projectId: project.id,
      userId: user.id,
      clipTitle: clip.title,
      status: "queued" as const,
      progress: 0,
      settings: parsed.data.settings,
      ffmpegCommand: "",
      createdAt: now,
      updatedAt: now,
    };
    db.renderJobs.unshift(job);
    createdJobs.push(job);
  }

  if (createdJobs.length === 0) {
    return NextResponse.json({ error: "No valid clips found to render." }, { status: 404 });
  }

  saveDb(db);

  for (const job of createdJobs) {
    void runRenderPipeline(job.id);
  }

  return NextResponse.json({ renderJobs: createdJobs }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const user = await getAuthenticatedUser();
  const db = await getDb();
  const scope = req.nextUrl.searchParams.get("scope") || "completed";
  const includeExports = req.nextUrl.searchParams.get("includeExports") === "1";

  const isOwned = (uid: string) => uid === user.id || uid === "user-demo-001";
  const removedJobIds = new Set<string>();

  db.renderJobs = db.renderJobs.filter((job) => {
    if (!isOwned(job.userId)) return true;
    const isFinished =
      job.status === "complete" ||
      job.status === "failed" ||
      job.status === "cancelled";
    if (scope === "all" || isFinished) {
      cancelRenderJob(job.id);
      removedJobIds.add(job.id);
      return false;
    }
    return true;
  });

  let removedExports = 0;
  if (includeExports) {
    db.exports = db.exports.filter((exp) => {
      if (!isOwned(exp.userId)) return true;
      if (scope === "all" || removedJobIds.has(exp.renderJobId)) {
        const file = path.join(EXPORTS_DIR, path.basename(exp.filePath));
        if (fs.existsSync(file)) {
          try {
            fs.unlinkSync(file);
          } catch {
            // ignore
          }
        }
        removedExports += 1;
        return false;
      }
      return true;
    });
  }

  saveDb(db);
  return NextResponse.json({
    ok: true,
    removedJobs: removedJobIds.size,
    removedExports,
  });
}
