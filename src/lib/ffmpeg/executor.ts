import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import type { Clip, ClipEditState, ExportSettings, Project, VideoAsset } from "@/types";
import { EXPORTS_DIR, UPLOADS_DIR } from "@/lib/store-server";
import { generateAssContent } from "@/lib/subtitles";
import { getResolutionDimensions } from "@/lib/utils";
import { extractYouTubeId, getYouTubeThumbnailUrl } from "@/lib/video-source";

export function resolveFfmpegBinary(): string {
  const localWin = path.join(
    process.cwd(),
    "node_modules",
    "ffmpeg-static",
    process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"
  );
  if (fs.existsSync(localWin)) return localWin;
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  return "ffmpeg";
}

export async function probeMediaDurationSeconds(inputPathOrUrl: string): Promise<number | null> {
  const bin = resolveFfmpegBinary();
  return new Promise((resolve) => {
    const child = spawn(bin, ["-i", inputPathOrUrl], { windowsHide: true });
    let stderr = "";
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      resolve(null);
    }, 8000);
    child.stderr.on("data", (c: Buffer) => { stderr += c.toString(); });
    child.on("error", () => { clearTimeout(timer); resolve(null); });
    child.on("close", () => {
      clearTimeout(timer);
      const m = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      if (!m) return resolve(null);
      const total = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      resolve(Number.isFinite(total) && total > 0 ? Number(total.toFixed(2)) : null);
    });
  });
}

function runFfmpegArgs(
  args: string[],
  cwd: string,
  onProgress?: (pct: number) => void,
  durationSec = 10
): Promise<void> {
  const bin = resolveFfmpegBinary();
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, windowsHide: true });
    let stderrLog = "";

    child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString();
      stderrLog += text;
      const match = text.match(/time=(\d+):(\d+):(\d+\.\d+)/);
      if (match && onProgress) {
        const secs =
          Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
        const pct = Math.min(95, Math.max(20, Math.round((secs / Math.max(1, durationSec)) * 85) + 10));
        onProgress(pct);
      }
    });

    child.on("error", (err) => reject(err));
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited with code ${code}: ${stderrLog.slice(-500)}`));
    });
  });
}

async function fetchBinaryToFile(url: string, destPath: string, timeoutMs = 8000): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1024) return false;
    fs.writeFileSync(destPath, buf);
    return true;
  } catch {
    return false;
  }
}

export async function renderRealVideoFile(params: {
  renderJobId: string;
  clip: Clip;
  project?: Project;
  video?: VideoAsset;
  settings: ExportSettings;
  outputFileName: string;
  onProgress?: (pct: number) => void;
}): Promise<{
  filePath: string;
  fileSizeBytes: number;
  isPreviewFallback: boolean;
  warning?: string;
}> {
  const { renderJobId, clip, project, video, settings, outputFileName, onProgress } = params;
  if (!fs.existsSync(EXPORTS_DIR)) fs.mkdirSync(EXPORTS_DIR, { recursive: true });

  const edit: ClipEditState = clip.edit;
  const { width, height } = getResolutionDimensions(
    settings.resolutionPreset,
    edit.framing.aspectRatio,
    settings.width,
    settings.height
  );

  // Use even dimensions required by yuv420p / libx264
  const safeW = Math.max(240, Math.round(width / 2) * 2);
  const safeH = Math.max(240, Math.round(height / 2) * 2);
  const duration = Math.max(2, Number((edit.endTime - edit.startTime).toFixed(3)));

  // 1. Write ASS subtitles file into EXPORTS_DIR so FFmpeg can reference it cleanly via relative path
  const assFileName = `${renderJobId}-subs.ass`;
  const assAbsPath = path.join(EXPORTS_DIR, assFileName);
  let hasSubs = false;
  if (settings.burnCaptions && edit.captions.enabled && clip.words.length > 0) {
    const assText = generateAssContent(
      clip.words,
      edit.startTime,
      edit.endTime,
      edit.captions,
      safeW,
      safeH
    );
    fs.writeFileSync(assAbsPath, assText, "utf-8");
    hasSubs = true;
  }

  // 2. Locate local uploaded video OR use direct HTTP Range streaming for remote MP4/CDN/Drive URLs
  let localVideoPath: string | null = null;
  let remoteRangeInputUrl: string | null = null;
  const candidatePlayback = video?.playbackUrl || "";

  if (candidatePlayback.startsWith("/api/uploads/")) {
    const candidate = path.join(UPLOADS_DIR, path.basename(candidatePlayback));
    if (fs.existsSync(candidate)) {
      localVideoPath = candidate;
    }
  } else if (
    (project?.sourceType === "direct_url" || project?.sourceType === "drive") &&
    candidatePlayback.startsWith("http") &&
    !candidatePlayback.includes("cdn.clipforge.ai/samples/")
  ) {
    // Pass HTTP URL directly to FFmpeg with -ss/-t before -i so FFmpeg uses HTTP Byte-Range requests
    // and downloads ONLY the clip window (e.g. 30s), even from a 10+ hour source video!
    remoteRangeInputUrl = candidatePlayback;
  }

  const effectiveMediaInput = localVideoPath || remoteRangeInputUrl;

  // 3. Fallback visual source if external platform (e.g. YouTube 403) blocks server download
  let tempThumbName: string | null = null;
  const ytId =
    extractYouTubeId(project?.sourceUrl) ||
    extractYouTubeId(video?.playbackUrl) ||
    extractYouTubeId(video?.storagePath);

  if (!effectiveMediaInput && ytId) {
    const thumbFile = `${renderJobId}-thumb.jpg`;
    const ok = await fetchBinaryToFile(
      getYouTubeThumbnailUrl(ytId),
      path.join(EXPORTS_DIR, thumbFile),
      6000
    );
    if (ok) tempThumbName = thumbFile;
  }

  const codecArgs =
    settings.format === "webm"
      ? [
          "-c:v",
          "libvpx-vp9",
          "-crf",
          String(settings.crf),
          "-b:v",
          `${settings.videoBitrateKbps}k`,
          "-c:a",
          "libopus",
          "-b:a",
          `${settings.audioBitrateKbps}k`,
        ]
      : settings.format === "mp4_h265"
        ? [
            "-c:v",
            "libx265",
            "-tag:v",
            "hvc1",
            "-pix_fmt",
            "yuv420p",
            "-preset",
            "fast",
            "-crf",
            String(settings.crf),
            "-c:a",
            "aac",
            "-b:a",
            `${settings.audioBitrateKbps}k`,
            "-movflags",
            "+faststart",
          ]
        : [
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-preset",
            "veryfast",
            "-crf",
            String(settings.crf),
            "-c:a",
            "aac",
            "-b:a",
            `${settings.audioBitrateKbps}k`,
            "-movflags",
            "+faststart",
          ];

  const brightness = ((edit.effects.brightness + edit.effects.exposure * 0.6 - 100) / 100).toFixed(2);
  const contrast = (edit.effects.contrast / 100).toFixed(2);
  const saturation = (edit.effects.saturation / 100).toFixed(2);

  const buildFilterGraph = (withSubs: boolean): string => {
    const chains: string[] = [];
    const zoomFactor = Math.max(0.5, Math.min(2.5, edit.framing.zoom || 1));
    const fgW = Math.round((safeW * zoomFactor) / 2) * 2;
    const fgH = Math.round((safeH * zoomFactor) / 2) * 2;
    const offsetX = Math.round(edit.framing.panX * 3);
    const offsetY = Math.round(edit.framing.panY * 3);

    if (edit.framing.backgroundMode === "blur") {
      // Downscale background 4x before blurring, then upscale cleanly — ~10x faster than full-HD boxblur
      const blurW = Math.max(160, Math.round(safeW / 4 / 2) * 2);
      const blurH = Math.max(160, Math.round(safeH / 4 / 2) * 2);
      const rawBlur = Math.max(10, Math.min(28, edit.framing.backgroundBlurAmount || 18));
      const smallBlur = Math.max(3, Math.round(rawBlur / 4));
      chains.push(
        `[0:v]split=2[bg][fg]`,
        `[bg]scale=${blurW}:${blurH}:force_original_aspect_ratio=increase,crop=${blurW}:${blurH},boxblur=${smallBlur}:1,scale=${safeW}:${safeH}:flags=bilinear[bgblur]`,
        `[fg]scale=${fgW}:${fgH}:force_original_aspect_ratio=decrease[fgscaled]`,
        `[bgblur][fgscaled]overlay=(W-w)/2+(${offsetX}):(H-h)/2+(${offsetY})[vbase]`
      );
    } else if (edit.framing.backgroundMode === "solid") {
      const hex = (edit.framing.backgroundColor || "#0A0A0F").replace("#", "0x");
      chains.push(
        `color=c=${hex}:s=${safeW}x${safeH}:d=${duration.toFixed(3)}[solidbg]`,
        `[0:v]scale=${fgW}:${fgH}:force_original_aspect_ratio=decrease[fgscaled]`,
        `[solidbg][fgscaled]overlay=(W-w)/2+(${offsetX}):(H-h)/2+(${offsetY}):shortest=1[vbase]`
      );
    } else {
      chains.push(
        `[0:v]scale=${safeW}:${safeH}:force_original_aspect_ratio=increase,crop=${safeW}:${safeH}[vbase]`
      );
    }

    const post: string[] = ["setsar=1"];
    if (edit.framing.flipH) post.push("hflip");
    if (edit.framing.flipV) post.push("vflip");
    if (edit.framing.rotation !== 0) {
      const rad = ((edit.framing.rotation * Math.PI) / 180).toFixed(4);
      post.push(`rotate=${rad}:fillcolor=black`);
    }
    if (
      edit.effects.brightness !== 100 ||
      edit.effects.contrast !== 100 ||
      edit.effects.saturation !== 100 ||
      edit.effects.exposure !== 0
    ) {
      post.push(`eq=brightness=${brightness}:contrast=${contrast}:saturation=${saturation}`);
    }
    if (edit.effects.filterPreset === "bw") {
      post.push("hue=s=0");
    } else if (edit.effects.filterPreset === "warm") {
      post.push("eq=saturation=1.1:brightness=0.02");
    } else if (edit.effects.filterPreset === "vivid") {
      post.push("eq=contrast=1.1:saturation=1.3");
    } else if (edit.effects.filterPreset === "moody") {
      post.push("eq=brightness=-0.08:contrast=1.15");
    }
    if (edit.effects.blur > 0) {
      post.push(`gblur=sigma=${edit.effects.blur}`);
    }
    if (edit.effects.vignette > 0) {
      post.push(`vignette=PI/${Math.max(2, 8 - Math.round(edit.effects.vignette / 20))}`);
    }
    if (edit.audio.videoFadeIn > 0) {
      post.push(`fade=t=in:st=0:d=${edit.audio.videoFadeIn}`);
    }
    if (edit.audio.videoFadeOut > 0) {
      const st = Math.max(0, duration - edit.audio.videoFadeOut);
      post.push(`fade=t=out:st=${st.toFixed(2)}:d=${edit.audio.videoFadeOut}`);
    }
    if (withSubs && hasSubs) {
      post.push(`ass=${assFileName}`);
    }
    chains.push(`[vbase]${post.join(",")}[vout]`);
    return chains.join(";");
  };

  const buildAudioFlags = (): string[] => {
    if (edit.audio.muted) return ["-an"];
    const aOps: string[] = [];
    const vol = Math.max(0, Math.min(2, (edit.audio.originalVolume ?? 100) / 100));
    if (Math.abs(vol - 1) > 0.02) {
      aOps.push(`volume=${vol.toFixed(2)}`);
    }
    if (edit.audio.noiseReduction) {
      aOps.push("afftdn=nf=-25");
    }
    if (edit.audio.normalizeLoudness) {
      aOps.push("dynaudnorm=f=150:g=15:p=0.9");
    }
    return aOps.length > 0 ? ["-map", "0:a?", "-af", aOps.join(",")] : ["-map", "0:a?"];
  };

  try {
    let args: string[] = [];
    const isPreviewFallback = !effectiveMediaInput;
    const isRemote = Boolean(remoteRangeInputUrl);
    const reconnectFlags = isRemote
      ? ["-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "5"]
      : [];

    if (effectiveMediaInput) {
      const filterComplex = buildFilterGraph(true);
      args = [
        "-y",
        "-threads",
        "0",
        ...reconnectFlags,
        "-ss",
        edit.startTime.toFixed(3),
        "-t",
        duration.toFixed(3),
        "-i",
        effectiveMediaInput,
        "-filter_complex",
        filterComplex,
        "-map",
        "[vout]",
        ...buildAudioFlags(),
        "-r",
        String(settings.fps),
        ...codecArgs,
        outputFileName,
      ];
    } else if (tempThumbName) {
      const filterComplex = buildFilterGraph(true);
      args = [
        "-y",
        "-loop",
        "1",
        "-t",
        duration.toFixed(3),
        "-i",
        tempThumbName,
        "-f",
        "lavfi",
        "-t",
        duration.toFixed(3),
        "-i",
        "anullsrc=channel_layout=stereo:sample_rate=44100",
        "-filter_complex",
        filterComplex,
        "-map",
        "[vout]",
        "-map",
        "1:a",
        "-shortest",
        "-r",
        String(settings.fps),
        ...codecArgs,
        outputFileName,
      ];
    } else {
      const subFilter = hasSubs ? `,ass=${assFileName}` : "";
      args = [
        "-y",
        "-f",
        "lavfi",
        "-t",
        duration.toFixed(3),
        "-i",
        `color=c=#0E0E1A:s=${safeW}x${safeH}:r=${settings.fps}`,
        "-f",
        "lavfi",
        "-t",
        duration.toFixed(3),
        "-i",
        "anullsrc=channel_layout=stereo:sample_rate=44100",
        "-vf",
        `setsar=1${subFilter}`,
        "-map",
        "0:v",
        "-map",
        "1:a",
        "-shortest",
        ...codecArgs,
        outputFileName,
      ];
    }

    try {
      await runFfmpegArgs(args, EXPORTS_DIR, onProgress, duration);
    } catch {
      if (effectiveMediaInput) {
        const fallbackArgs = [
          "-y",
          ...reconnectFlags,
          "-ss",
          edit.startTime.toFixed(3),
          "-t",
          duration.toFixed(3),
          "-i",
          effectiveMediaInput,
          "-filter_complex",
          buildFilterGraph(false),
          "-map",
          "[vout]",
          ...buildAudioFlags(),
          "-r",
          String(settings.fps),
          ...codecArgs,
          outputFileName,
        ];
        await runFfmpegArgs(fallbackArgs, EXPORTS_DIR, onProgress, duration);
      } else {
        const fallbackArgs = [
          "-y",
          "-f",
          "lavfi",
          "-t",
          duration.toFixed(3),
          "-i",
          `color=c=#0E0E1A:s=${safeW}x${safeH}:r=${settings.fps}`,
          "-f",
          "lavfi",
          "-t",
          duration.toFixed(3),
          "-i",
          "anullsrc=channel_layout=stereo:sample_rate=44100",
          "-map",
          "0:v",
          "-map",
          "1:a",
          "-shortest",
          ...codecArgs,
          outputFileName,
        ];
        await runFfmpegArgs(fallbackArgs, EXPORTS_DIR, onProgress, duration);
      }
    }

    const outAbs = path.join(EXPORTS_DIR, outputFileName);
    const stat = fs.statSync(outAbs);
    const warning = isPreviewFallback
      ? ytId
        ? "YouTube blocked server download of the raw video/audio stream (HTTP 403). This export is a preview reel; attach/upload the local MP4 file on the project page to export full moving video with audible audio."
        : "No local source video file was attached to this project. Upload an MP4/MOV/WebM file to export full moving video with audio."
      : undefined;

    return {
      filePath: outputFileName,
      fileSizeBytes: stat.size,
      isPreviewFallback,
      warning,
    };
  } finally {
    if (fs.existsSync(assAbsPath)) {
      try {
        fs.unlinkSync(assAbsPath);
      } catch {
        // ignore
      }
    }
    if (tempThumbName) {
      const thumbAbs = path.join(EXPORTS_DIR, tempThumbName);
      if (fs.existsSync(thumbAbs)) {
        try {
          fs.unlinkSync(thumbAbs);
        } catch {
          // ignore
        }
      }
    }
  }
}
