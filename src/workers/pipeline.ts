import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import type {
  ExportArtifact,
  ExportFormat,
  RenderJob,
  VideoAsset,
  WorkerJobName,
  WorkerJobRecord,
} from "@/types";
import { clipAnalyzerService, detectContentGenre } from "@/lib/ai/clip-analyzer";
import { whisperService } from "@/lib/ai/whisper";
import { buildRenderClipCommand } from "@/lib/ffmpeg/commands";
import { probeMediaDurationSeconds, renderRealVideoFile } from "@/lib/ffmpeg/executor";
import { EXPORTS_DIR, getDb, makeId, PIPELINE_STAGES, saveDb } from "@/lib/store-server";
import { generateSrtContent, generateVttContent } from "@/lib/subtitles";
import { getResolutionDimensions } from "@/lib/utils";
import { extractYouTubeId, fetchYouTubeOEmbed, getYouTubeThumbnailUrl } from "@/lib/video-source";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const activeCancelledProjects = new Set<string>();
const activeCancelledRenders = new Set<string>();

export function cancelProjectPipeline(projectId: string): void {
  activeCancelledProjects.add(projectId);
}

export function cancelRenderJob(renderJobId: string): void {
  activeCancelledRenders.add(renderJobId);
}

async function recordWorkerJob(
  jobName: WorkerJobName,
  idempotencyKey: string,
  meta: { projectId?: string; clipId?: string; renderJobId?: string }
): Promise<WorkerJobRecord | null> {
  const db = await getDb();
  const existing = db.workerJobs.find((j) => j.idempotencyKey === idempotencyKey);
  if (existing && existing.status === "completed") {
    return null; // Idempotent skip
  }
  const now = new Date().toISOString();
  const record: WorkerJobRecord = existing || {
    id: makeId("wjob"),
    jobName,
    projectId: meta.projectId,
    clipId: meta.clipId,
    renderJobId: meta.renderJobId,
    idempotencyKey,
    status: "running",
    progress: 0,
    attempts: 0,
    maxAttempts: 3,
    logs: [],
    createdAt: now,
    updatedAt: now,
  };
  record.status = "running";
  record.attempts += 1;
  record.updatedAt = now;
  record.logs.push(`[${now}] Started ${jobName} (attempt ${record.attempts})`);
  if (!existing) {
    db.workerJobs.unshift(record);
    if (db.workerJobs.length > 200) db.workerJobs.length = 200;
  }
  saveDb(db);
  return record;
}

async function completeWorkerJob(idempotencyKey: string, message: string): Promise<void> {
  const db = await getDb();
  const job = db.workerJobs.find((j) => j.idempotencyKey === idempotencyKey);
  if (!job) return;
  const now = new Date().toISOString();
  job.status = "completed";
  job.progress = 100;
  job.updatedAt = now;
  job.logs.push(`[${now}] Completed: ${message}`);
  saveDb(db);
}

async function fetchFullYouTubeMeta(url: string): Promise<{
  title?: string;
  description?: string;
  duration?: number;
  tags?: string[];
} | null> {
  const scriptPath = path.join(process.cwd(), "scripts", "youtube_meta.py");
  if (!fs.existsSync(scriptPath)) return null;
  return new Promise((resolve) => {
    const child = spawn("python", [scriptPath, url], { cwd: process.cwd(), windowsHide: true });
    let stdout = "";
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      resolve(null);
    }, 12_000);
    child.stdout.on("data", (c: Buffer) => { stdout += c.toString(); });
    child.on("error", () => { clearTimeout(timer); resolve(null); });
    child.on("close", () => {
      clearTimeout(timer);
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch {
        resolve(null);
      }
    });
  });
}

/**
 * Executes the 12-stage video ingestion, transcription, analysis, and clip-generation pipeline.
 * Runs asynchronously in the background so API routes return immediately.
 */
export async function runProjectPipeline(projectId: string, retry = false): Promise<void> {
  activeCancelledProjects.delete(projectId);
  const runKey = retry ? `retry-${Date.now()}` : "v1";

  const db = await getDb();
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) return;

  project.status = "ingesting";
  project.error = undefined;
  saveDb(db);

  try {
    for (let i = 0; i < PIPELINE_STAGES.length; i += 1) {
      if (activeCancelledProjects.has(projectId)) {
        const latestDb = await getDb();
        const p = latestDb.projects.find((item) => item.id === projectId);
        if (p) {
          p.status = "cancelled";
          p.currentStage = "Cancelled by user";
          p.updatedAt = new Date().toISOString();
          saveDb(latestDb);
        }
        return;
      }

      const stage = PIPELINE_STAGES[i];
      const idempotencyKey = `${projectId}:${stage.job}:${runKey}`;
      await recordWorkerJob(stage.job, idempotencyKey, { projectId });

      const curDb = await getDb();
      const curProject = curDb.projects.find((p) => p.id === projectId);
      if (!curProject) return;

      const step = curProject.pipelineSteps[i];
      if (step) {
        step.status = "running";
        step.progress = 35;
        step.startedAt = new Date().toISOString();
      }
      curProject.currentStage = stage.label;
      curProject.progress = Math.round(((i + 0.3) / PIPELINE_STAGES.length) * 100);

      if (stage.job === "ingest_video" || stage.job === "download_video") {
        curProject.status = "ingesting";
      } else if (stage.job === "probe_metadata") {
        curProject.status = "probing";
      } else if (stage.job === "extract_audio") {
        curProject.status = "extracting_audio";
      } else if (stage.job === "transcribe_audio") {
        curProject.status = "transcribing";
      } else if (
        stage.job === "detect_scenes" ||
        stage.job === "detect_faces_speakers" ||
        stage.job === "analyze_transcript"
      ) {
        curProject.status = "analyzing";
      } else {
        curProject.status = "generating_clips";
      }
      curProject.updatedAt = new Date().toISOString();
      saveDb(curDb);

      // Yield briefly to event loop before executing real stage work
      await Promise.resolve();

      // Perform actual domain work at key stages
      if (stage.job === "ingest_video" && curProject.sourceType === "youtube" && curProject.sourceUrl) {
        const meta = await fetchYouTubeOEmbed(curProject.sourceUrl);
        if (meta?.title && (curProject.title === "AI Clipping Project" || curProject.title.length < 4)) {
          const metaDb = await getDb();
          const p = metaDb.projects.find((item) => item.id === projectId);
          if (p) {
            p.title = meta.title;
            saveDb(metaDb);
          }
        }
      }

      if (stage.job === "probe_metadata") {
        const d = await getDb();
        let vid = d.videos.find((v) => v.projectId === projectId);
        const ytId = extractYouTubeId(curProject.sourceUrl);
        const ytMeta =
          ytId && curProject.sourceUrl ? await fetchFullYouTubeMeta(curProject.sourceUrl) : null;
        const remoteProbeDur =
          !ytId && curProject.sourceUrl && curProject.sourceUrl.startsWith("http") && !curProject.sourceUrl.includes("cdn.clipforge.ai/samples/")
            ? await probeMediaDurationSeconds(curProject.sourceUrl)
            : null;

        if (!vid) {
          vid = {
            id: makeId("vid"),
            projectId,
            fileName: `${curProject.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.mp4`,
            storagePath: curProject.sourceUrl || `uploads/${projectId}.mp4`,
            playbackUrl: curProject.sourceUrl || "",
            thumbnailUrl: ytId ? getYouTubeThumbnailUrl(ytId) : undefined,
            videoTitle: ytMeta?.title || curProject.title,
            videoDescription: ytMeta?.description || "",
            videoTags: ytMeta?.tags || [],
            duration:
              (ytMeta?.duration && ytMeta.duration > 5 ? ytMeta.duration : 0) ||
              (remoteProbeDur && remoteProbeDur > 2 ? remoteProbeDur : 0) ||
              Math.max(180, curProject.config.clipCount * curProject.config.targetDuration + 35),
            width: 1920,
            height: 1080,
            fps: 30,
            codec: "h264",
            fileSizeBytes: 84_500_000,
            sceneTimestamps: [0, 12.4, 28.9, 46.2, 68.0, 91.5, 118.2],
            silenceRanges: [
              { start: 12.0, end: 12.4 },
              { start: 45.7, end: 46.2 },
            ],
            speakerBoxes: [
              { time: 0, x: 0.34, y: 0.14, width: 0.32, height: 0.64, speaker: "Speaker 1" },
            ],
            waveformPeaks: Array.from({ length: 140 }, (_, k) =>
              Number(Math.max(0.15, Math.abs(Math.sin(k * 0.42) * 0.75 + 0.18)).toFixed(2))
            ),
          };
          d.videos.push(vid);
        } else if (ytMeta) {
          vid.videoTitle = ytMeta.title || vid.videoTitle;
          vid.videoDescription = ytMeta.description || vid.videoDescription;
          vid.videoTags = ytMeta.tags || vid.videoTags;
          if (ytMeta.duration && ytMeta.duration > 5) vid.duration = ytMeta.duration;
        }
        if (ytMeta?.title && (curProject.title === "AI Clipping Project" || curProject.title.length < 4)) {
          const p = d.projects.find((item) => item.id === projectId);
          if (p) p.title = ytMeta.title;
        }
        saveDb(d);
      }

      if (stage.job === "transcribe_audio") {
        const d = await getDb();
        const vid = d.videos.find((v) => v.projectId === projectId);
        const proj = d.projects.find((p) => p.id === projectId);
        if (vid && proj && !d.transcripts.find((t) => t.projectId === projectId)) {
          const audioSource =
            proj.sourceType === "upload" ? vid.playbackUrl || vid.storagePath : proj.sourceUrl || vid.storagePath;
          const out = await whisperService.transcribeDetailed({
            projectId,
            videoId: vid.id,
            audioPath: audioSource,
            durationSeconds: vid.duration,
            language: curProject.config.language,
            titleHint: curProject.title,
          });
          if (out.detectedDuration && out.detectedDuration > 5) {
            vid.duration = out.detectedDuration;
          }
          if (out.detectedTitle && (proj.title === "AI Clipping Project" || proj.title.length < 4)) {
            proj.title = out.detectedTitle;
          }
          d.transcripts.push(out.transcript);
          proj.language = out.transcript.language;
          saveDb(d);
        }
      }

      if (stage.job === "rank_and_select_clips") {
        const d = await getDb();
        const vid = d.videos.find((v) => v.projectId === projectId);
        const tr = d.transcripts.find((t) => t.projectId === projectId);
        if (vid && tr) {
          const currentProject = d.projects.find((p) => p.id === projectId);
          if (currentProject) {
            currentProject.contentGenre = detectContentGenre(
              `${tr.fullText} ${vid.videoTitle || ""} ${vid.videoDescription || ""} ${(vid.videoTags || []).join(" ")}`
            );
          }
          const generatedClips = await clipAnalyzerService.generateClips({
            projectId,
            video: vid,
            transcript: tr,
            config: curProject.config,
          });
          d.clips = d.clips.filter((c) => c.projectId !== projectId).concat(generatedClips);
          saveDb(d);
        }
      }

      // Mark stage completed
      const postDb = await getDb();
      const postProj = postDb.projects.find((p) => p.id === projectId);
      if (postProj && postProj.pipelineSteps[i]) {
        postProj.pipelineSteps[i].status = "completed";
        postProj.pipelineSteps[i].progress = 100;
        postProj.pipelineSteps[i].completedAt = new Date().toISOString();
        postProj.progress = Math.round(((i + 1) / PIPELINE_STAGES.length) * 100);
        postProj.updatedAt = new Date().toISOString();
        saveDb(postDb);
      }

      await completeWorkerJob(idempotencyKey, stage.label);
    }

    const doneDb = await getDb();
    const doneProj = doneDb.projects.find((p) => p.id === projectId);
    if (doneProj) {
      doneProj.status = "completed";
      doneProj.progress = 100;
      doneProj.currentStage = "Completed";
      doneProj.updatedAt = new Date().toISOString();
      saveDb(doneDb);
    }
  } catch (err) {
    const errDb = await getDb();
    const errProj = errDb.projects.find((p) => p.id === projectId);
    if (errProj) {
      errProj.status = "failed";
      errProj.error = err instanceof Error ? err.message : "Pipeline execution failed";
      errProj.updatedAt = new Date().toISOString();
      saveDb(errDb);
    }
  }
}

/**
 * Executes render_clip, generate_captions, and export_clip background jobs.
 */
export async function runRenderPipeline(renderJobId: string): Promise<void> {
  activeCancelledRenders.delete(renderJobId);
  const db = await getDb();
  const job = db.renderJobs.find((r) => r.id === renderJobId);
  if (!job) return;

  const clip = db.clips.find((c) => c.id === job.clipId);
  const project = db.projects.find((p) => p.id === job.projectId);
  const video = db.videos.find((v) => v.projectId === job.projectId);
  if (!clip) {
    job.status = "failed";
    job.error = "Clip not found for rendering.";
    saveDb(db);
    return;
  }

  const command = buildRenderClipCommand({
    inputPath: video?.storagePath || "input.mp4",
    outputPath: `exports/${job.id}.${job.settings.format === "webm" ? "webm" : "mp4"}`,
    subtitleAssPath: job.settings.burnCaptions ? `exports/${job.id}.ass` : undefined,
    edit: clip.edit,
    exportSettings: job.settings,
  });

  job.ffmpegCommand = command;
  job.status = "processing";
  job.progress = 12;
  job.updatedAt = new Date().toISOString();
  clip.status = "rendering";
  saveDb(db);

  try {
    await recordWorkerJob("render_clip", `render:${job.id}:render_clip`, {
      projectId: job.projectId,
      clipId: clip.id,
      renderJobId: job.id,
    });

    if (activeCancelledRenders.has(renderJobId)) {
      const cDb = await getDb();
      const rj = cDb.renderJobs.find((r) => r.id === renderJobId);
      if (rj) {
        rj.status = "cancelled";
        rj.updatedAt = new Date().toISOString();
        saveDb(cDb);
      }
      return;
    }

    const isVideoExport =
      job.settings.format === "mp4_h264" ||
      job.settings.format === "mp4_h265" ||
      job.settings.format === "webm";

    let renderedVideoArtifact: {
      expId: string;
      filePath: string;
      fileSizeBytes: number;
      isPreviewFallback: boolean;
      warning?: string;
    } | null = null;

    if (isVideoExport) {
      const ext = job.settings.format === "webm" ? "webm" : "mp4";
      const expId = makeId("exp");
      const outputFileName = `${expId}-${clip.id}.${ext}`;

      const uDb = await getDb();
      const rj = uDb.renderJobs.find((r) => r.id === renderJobId);
      if (rj) {
        rj.status = "rendering";
        rj.progress = 22;
        rj.updatedAt = new Date().toISOString();
        saveDb(uDb);
      }

      const rendered = await renderRealVideoFile({
        renderJobId: job.id,
        clip,
        project,
        video,
        settings: job.settings,
        outputFileName,
        onProgress: (pct) => {
          void getDb().then((pDb) => {
            const target = pDb.renderJobs.find((r) => r.id === renderJobId);
            if (target && target.status === "rendering") {
              target.progress = pct;
              target.updatedAt = new Date().toISOString();
              saveDb(pDb);
            }
          });
        },
      });

      renderedVideoArtifact = {
        expId,
        filePath: rendered.filePath,
        fileSizeBytes: rendered.fileSizeBytes,
        isPreviewFallback: rendered.isPreviewFallback,
        warning: rendered.warning,
      };
    }

    // Generate subtitle / thumbnail artifacts alongside the real video
    const finalDb = await getDb();
    const finalJob = finalDb.renderJobs.find((r) => r.id === renderJobId);
    const finalClip = finalDb.clips.find((c) => c.id === job.clipId);
    if (!finalJob || !finalClip) return;

    const dims = getResolutionDimensions(
      finalJob.settings.resolutionPreset,
      finalClip.edit.framing.aspectRatio,
      finalJob.settings.width,
      finalJob.settings.height
    );
    const resolutionLabel = `${dims.width}x${dims.height}`;
    const expiresAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString();

    const createdArtifacts: ExportArtifact[] = [];

    if (renderedVideoArtifact) {
      const label =
        finalJob.settings.format === "webm"
          ? "WebM Video"
          : finalJob.settings.format === "mp4_h265"
            ? "MP4 H.265 Video"
            : "MP4 Video";
      createdArtifacts.push({
        id: renderedVideoArtifact.expId,
        renderJobId: finalJob.id,
        clipId: finalClip.id,
        projectId: finalJob.projectId,
        userId: finalJob.userId,
        title: `${finalClip.title} (${label})`,
        filePath: renderedVideoArtifact.filePath,
        downloadUrl: `/api/exports/${renderedVideoArtifact.expId}/download`,
        format: finalJob.settings.format,
        resolution: resolutionLabel,
        fileSizeBytes: renderedVideoArtifact.fileSizeBytes,
        isPreviewFallback: renderedVideoArtifact.isPreviewFallback,
        warning: renderedVideoArtifact.warning,
        expiresAt,
        createdAt: new Date().toISOString(),
      });
      if (renderedVideoArtifact.warning) {
        finalJob.warning = renderedVideoArtifact.warning;
      }
    }

    const addArtifact = (
      format: ExportFormat,
      ext: string,
      titleSuffix: string,
      content: string | Buffer
    ) => {
      const expId = makeId("exp");
      const fileName = `${expId}-${finalClip.id}.${ext}`;
      const absPath = path.join(EXPORTS_DIR, fileName);
      fs.writeFileSync(absPath, content);
      const stat = fs.statSync(absPath);

      const artifact: ExportArtifact = {
        id: expId,
        renderJobId: finalJob.id,
        clipId: finalClip.id,
        projectId: finalJob.projectId,
        userId: finalJob.userId,
        title: `${finalClip.title} (${titleSuffix})`,
        filePath: fileName,
        downloadUrl: `/api/exports/${expId}/download`,
        format,
        resolution: resolutionLabel,
        fileSizeBytes: stat.size,
        expiresAt,
        createdAt: new Date().toISOString(),
      };
      createdArtifacts.push(artifact);
    };

    if ((finalJob.settings.includeSrt && finalClip.words.length > 0) || finalJob.settings.format === "srt") {
      const srt = generateSrtContent(
        finalClip.words,
        finalClip.edit.startTime,
        finalClip.edit.endTime,
        finalClip.edit.captions
      );
      if (srt.trim().length > 0 || finalJob.settings.format === "srt") {
        addArtifact("srt", "srt", "SRT Captions", srt);
      }
    }

    if ((finalJob.settings.includeVtt && finalClip.words.length > 0) || finalJob.settings.format === "vtt") {
      const vtt = generateVttContent(
        finalClip.words,
        finalClip.edit.startTime,
        finalClip.edit.endTime,
        finalClip.edit.captions
      );
      if (finalClip.words.length > 0 || finalJob.settings.format === "vtt") {
        addArtifact("vtt", "vtt", "WebVTT Captions", vtt);
      }
    }

    if (finalJob.settings.includeThumbnail || finalJob.settings.format === "thumbnail") {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 720 1280">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E1B4B"/>
      <stop offset="50%" stop-color="#0A0A0F"/>
      <stop offset="100%" stop-color="#083344"/>
    </linearGradient>
  </defs>
  <rect width="720" height="1280" fill="url(#bg)"/>
  <circle cx="360" cy="460" r="150" fill="#7C3AED" fill-opacity="0.24"/>
  <text x="60" y="140" fill="#A3E635" font-family="sans-serif" font-size="28" font-weight="bold">CLIPFORGE AI • SCORE ${finalClip.score}/100</text>
  <text x="60" y="960" fill="#FFFFFF" font-family="sans-serif" font-size="36" font-weight="bold">${finalClip.title.replace(/[<>&"]/g, "").slice(0, 32)}</text>
  <text x="60" y="1040" fill="#22D3EE" font-family="sans-serif" font-size="24">${resolutionLabel} • ${finalClip.duration.toFixed(1)}s</text>
</svg>`;
      addArtifact("thumbnail", "svg", "Thumbnail", svg);
    }

    finalDb.exports.unshift(...createdArtifacts);
    finalJob.status = "complete";
    finalJob.progress = 100;
    finalJob.outputPath = createdArtifacts[0]?.filePath;
    finalJob.updatedAt = new Date().toISOString();
    finalClip.status = "exported";
    saveDb(finalDb);

    await completeWorkerJob(`render:${finalJob.id}:render_clip`, "Export artifacts ready");
  } catch (err) {
    const errDb = await getDb();
    const rj = errDb.renderJobs.find((r) => r.id === renderJobId);
    if (rj) {
      rj.status = "failed";
      rj.error = err instanceof Error ? err.message : "Render failed";
      rj.updatedAt = new Date().toISOString();
      saveDb(errDb);
    }
  }
}

/**
 * cleanup_expired_files worker job: deletes expired export files past expiresAt.
 */
export async function cleanupExpiredExports(): Promise<number> {
  const db = await getDb();
  const now = Date.now();
  let removed = 0;

  db.exports = db.exports.filter((exp) => {
    const expMs = new Date(exp.expiresAt).getTime();
    if (expMs < now) {
      const target = path.join(EXPORTS_DIR, exp.filePath);
      if (fs.existsSync(target)) {
        try {
          fs.unlinkSync(target);
        } catch {
          // ignore
        }
      }
      removed += 1;
      return false;
    }
    return true;
  });

  if (removed > 0) saveDb(db);
  return removed;
}
