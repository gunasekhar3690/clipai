import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { whisperService } from "@/lib/ai/whisper";
import { generateSocialCopyWithLlm } from "@/lib/ai/social-copy";
import { getDb, makeId, saveDb, UPLOADS_DIR } from "@/lib/store-server";

export async function POST(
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

  let video = db.videos.find((v) => v.projectId === id);
  if (!video) {
    return NextResponse.json({ error: "Video asset not found." }, { status: 404 });
  }

  let overrideSource: string | null = null;
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const file = formData.get("file");
    if (file instanceof File) {
      if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      const ext = path.extname(file.name).toLowerCase() || ".mp4";
      const storedName = `${makeId("capmedia")}${ext}`;
      const destPath = path.join(UPLOADS_DIR, storedName);
      fs.writeFileSync(destPath, Buffer.from(await file.arrayBuffer()));
      overrideSource = `/api/uploads/${storedName}`;
      // If it's a video file, attach playbackUrl if project didn't have local playback
      if ([".mp4", ".mov", ".webm", ".mkv"].includes(ext) && !video.playbackUrl) {
        video.playbackUrl = overrideSource;
        video.storagePath = overrideSource;
      }
    }
  }

  const audioSource =
    overrideSource ||
    (project.sourceType === "upload"
      ? video.playbackUrl || video.storagePath
      : project.sourceUrl || video.playbackUrl || video.storagePath);

  const out = await whisperService.transcribeDetailed({
    projectId: id,
    videoId: video.id,
    audioPath: audioSource,
    durationSeconds: video.duration,
    language: project.config.language || "auto",
    titleHint: project.title,
  });

  if (out.detectedDuration && out.detectedDuration > 5) {
    video.duration = out.detectedDuration;
  }

  const trIdx = db.transcripts.findIndex((t) => t.projectId === id);
  if (trIdx >= 0) db.transcripts[trIdx] = out.transcript;
  else db.transcripts.push(out.transcript);

  // Sync updated auto-caption words onto every clip of this project
  const projectClips = db.clips.filter((c) => c.projectId === id);
  for (const clip of projectClips) {
    const inRange = out.transcript.wordTimestamps.filter(
      (w) => w.end > clip.edit.startTime && w.start < clip.edit.endTime
    );
    clip.words = inRange;
    if (inRange.length > 0) {
      clip.transcriptExcerpt = inRange.map((w) => w.word).join(" ");
      clip.hookQuote = inRange.slice(0, 14).map((w) => w.word).join(" ");
    } else if (out.transcript.note) {
      clip.transcriptExcerpt = out.transcript.note;
    }
    const generated = await generateSocialCopyWithLlm(clip, {
      projectTitle: project.title,
      video,
    });
    clip.title = generated.title;
    clip.description = generated.description;
    clip.hashtags = generated.hashtags;
    clip.reason = generated.reason;
    clip.socialCaptions = generated.socialCaptions;
  }

  saveDb(db);

  return NextResponse.json({
    transcript: out.transcript,
    clips: projectClips,
    wordCount: out.transcript.wordTimestamps.length,
    source: out.transcript.source,
    note: out.transcript.note,
  });
}
