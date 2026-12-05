import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { checkRateLimit, validateSubmittedVideoUrl } from "@/lib/security/url-validator";
import {
  createInitialPipelineSteps,
  getDb,
  makeId,
  saveDb,
} from "@/lib/store-server";
import { runProjectPipeline } from "@/workers/pipeline";

const createProjectSchema = z.object({
  title: z.string().min(1).max(160),
  sourceType: z.enum(["upload", "direct_url", "youtube", "drive"]),
  sourceUrl: z.string().optional(),
  uploadedFileName: z.string().optional(),
  uploadedPlaybackUrl: z.string().optional(),
  uploadedSizeBytes: z.number().optional(),
  uploadedDuration: z.number().optional(),
  uploadedWidth: z.number().optional(),
  uploadedHeight: z.number().optional(),
  rightsConfirmed: z.boolean(),
  config: z.object({
    clipCount: z.number().int().min(1).max(30),
    targetDuration: z.number().int().min(5).max(180),
    platform: z.enum(["tiktok", "reels", "shorts", "linkedin", "x", "youtube", "custom"]),
    aspectRatio: z.enum(["9:16", "1:1", "4:5", "16:9", "custom"]),
    language: z.string().min(2).max(12),
    captionStyle: z.enum(["tiktok", "podcast", "minimal", "bold", "neon", "karaoke", "custom"]),
    autoReframe: z.boolean(),
    removeSilences: z.boolean(),
    addIntroOutro: z.boolean(),
    mixBackgroundMusic: z.boolean(),
    allowOverlap: z.boolean().default(false),
    aiInstructions: z.string().max(400).optional(),
  }),
});

export async function GET() {
  const user = await getAuthenticatedUser();
  const db = await getDb();

  const projects = db.projects
    .filter((p) => p.userId === user.id || p.userId === "user-demo-001")
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((p) => {
      const clipCount = db.clips.filter((c) => c.projectId === p.id).length;
      const video = db.videos.find((v) => v.projectId === p.id);
      return {
        ...p,
        generatedClipCount: clipCount,
        videoDuration: video?.duration ?? 0,
      };
    });

  return NextResponse.json({
    user,
    projects,
    stats: {
      totalProjects: projects.length,
      totalClips: db.clips.filter((c) => projects.some((p) => p.id === c.projectId)).length,
      totalExports: db.exports.filter((e) => e.userId === user.id || e.userId === "user-demo-001").length,
      credits: user.credits,
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    const rate = checkRateLimit(`create-project:${user.id}`, 20, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please wait before creating another project." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid project configuration.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (!data.rightsConfirmed) {
      return NextResponse.json(
        { error: "You must confirm that you own or have rights to process this video." },
        { status: 400 }
      );
    }

    let sourceUrl = data.sourceUrl;
    let sourceType = data.sourceType;
    if (data.sourceType !== "upload") {
      const urlCheck = validateSubmittedVideoUrl(data.sourceUrl || "");
      if (!urlCheck.valid) {
        return NextResponse.json({ error: urlCheck.error }, { status: 400 });
      }
      sourceUrl = urlCheck.sanitizedUrl;
      sourceType = urlCheck.detectedSourceType || data.sourceType;
    }

    const db = await getDb();
    const userRecord = db.users.find((u) => u.id === user.id) || db.users[0];
    const creditCost = Math.max(2, data.config.clipCount);

    if (userRecord.credits < creditCost) {
      return NextResponse.json(
        { error: `Insufficient credits. Need ${creditCost} credits, have ${userRecord.credits}.` },
        { status: 402 }
      );
    }

    const now = new Date().toISOString();
    const projectId = makeId("proj");

    const project = {
      id: projectId,
      userId: userRecord.id,
      title: data.title,
      sourceType,
      sourceUrl,
      rightsConfirmed: true,
      status: "queued" as const,
      progress: 0,
      currentStage: "Queued for background pipeline",
      language: data.config.language,
      config: data.config,
      pipelineSteps: createInitialPipelineSteps(),
      createdAt: now,
      updatedAt: now,
    };

    db.projects.unshift(project);

    // If an uploaded file was provided, register the VideoAsset immediately
    if (data.sourceType === "upload" && data.uploadedPlaybackUrl) {
      db.videos.push({
        id: makeId("vid"),
        projectId,
        fileName: data.uploadedFileName || `${data.title}.mp4`,
        storagePath: data.uploadedPlaybackUrl,
        playbackUrl: data.uploadedPlaybackUrl,
        duration: data.uploadedDuration || Math.max(90, data.config.clipCount * data.config.targetDuration + 15),
        width: data.uploadedWidth || 1920,
        height: data.uploadedHeight || 1080,
        fps: 30,
        codec: "h264",
        fileSizeBytes: data.uploadedSizeBytes || 25_000_000,
        sceneTimestamps: [0, 12.4, 28.9, 46.2, 68.0, 91.5, 118.2],
        silenceRanges: [{ start: 12.0, end: 12.4 }],
        speakerBoxes: [
          { time: 0, x: 0.34, y: 0.14, width: 0.32, height: 0.64, speaker: "Speaker 1" },
        ],
        waveformPeaks: Array.from({ length: 140 }, (_, k) =>
          Number(Math.max(0.15, Math.abs(Math.sin(k * 0.42) * 0.75 + 0.18)).toFixed(2))
        ),
      });
    }

    userRecord.credits -= creditCost;
    db.creditsLedger.unshift({
      id: makeId("cred"),
      userId: userRecord.id,
      amount: -creditCost,
      reason: `AI clip generation: ${data.title} (${data.config.clipCount} clips)`,
      createdAt: now,
    });

    saveDb(db);

    // Fire background pipeline asynchronously without blocking the HTTP response
    void runProjectPipeline(projectId);

    return NextResponse.json({ project, creditsRemaining: userRecord.credits }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create project." }, { status: 500 });
  }
}
