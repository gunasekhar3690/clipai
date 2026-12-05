import type { ClipEditState, ExportSettings } from "@/types";
import { getResolutionDimensions } from "@/lib/utils";

/**
 * Production FFmpeg command templates for ClipForge AI media workers.
 * Handles trimming, speaker reframing, blurred-fill backgrounds, ASS caption burn-in,
 * audio replacement/ducking/loudness normalization, visual grading, and multi-codec export.
 */

export function buildProbeMetadataCommand(inputPath: string): string {
  return `ffprobe -v quiet -print_format json -show_format -show_streams "${inputPath}"`;
}

export function buildExtractAudioCommand(inputPath: string, outputAudioPath: string): string {
  return `ffmpeg -y -i "${inputPath}" -vn -acodec pcm_s16le -ar 16000 -ac 1 "${outputAudioPath}"`;
}

export function buildThumbnailCommand(
  inputPath: string,
  timestampSeconds: number,
  outputImagePath: string
): string {
  return `ffmpeg -y -ss ${timestampSeconds.toFixed(3)} -i "${inputPath}" -vframes 1 -vf "scale=720:-2" -q:v 2 "${outputImagePath}"`;
}

export function buildSceneDetectCommand(inputPath: string, threshold = 0.35): string {
  return `ffmpeg -i "${inputPath}" -filter_complex "select='gt(scene,${threshold})',showinfo" -f null -`;
}

export function buildRenderClipCommand(params: {
  inputPath: string;
  outputPath: string;
  subtitleAssPath?: string;
  musicPath?: string;
  replacedAudioPath?: string;
  edit: ClipEditState;
  exportSettings: ExportSettings;
}): string {
  const { inputPath, outputPath, subtitleAssPath, musicPath, replacedAudioPath, edit, exportSettings } = params;
  const { width, height } = getResolutionDimensions(
    exportSettings.resolutionPreset,
    edit.framing.aspectRatio,
    exportSettings.width,
    exportSettings.height
  );

  const duration = Math.max(1, edit.endTime - edit.startTime);
  const filters: string[] = [];

  // 1. Background treatment + scaling/reframe
  if (edit.framing.backgroundMode === "blur") {
    filters.push(
      `[0:v]split=2[bg][fg]`,
      `[bg]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},boxblur=${edit.framing.backgroundBlurAmount}:2[bgblur]`,
      `[fg]scale=${Math.round(width * edit.framing.zoom)}:-2:force_original_aspect_ratio=decrease[fgscaled]`,
      `[bgblur][fgscaled]overlay=(W-w)/2+(${Math.round(edit.framing.panX * 2)}):(H-h)/2+(${Math.round(edit.framing.panY * 2)})[vframed]`
    );
  } else {
    filters.push(
      `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}[vframed]`
    );
  }

  let currentV = "[vframed]";
  const postOps: string[] = [];

  // 2. Flip & Rotate
  if (edit.framing.flipH) postOps.push("hflip");
  if (edit.framing.flipV) postOps.push("vflip");
  if (edit.framing.rotation !== 0) {
    const rad = ((edit.framing.rotation * Math.PI) / 180).toFixed(4);
    postOps.push(`rotate=${rad}:fillcolor=black`);
  }

  // 3. Visual effects (brightness, contrast, saturation, blur, vignette)
  const brightness = ((edit.effects.brightness - 100) / 100).toFixed(2);
  const contrast = (edit.effects.contrast / 100).toFixed(2);
  const saturation = (edit.effects.saturation / 100).toFixed(2);
  if (
    edit.effects.brightness !== 100 ||
    edit.effects.contrast !== 100 ||
    edit.effects.saturation !== 100
  ) {
    postOps.push(`eq=brightness=${brightness}:contrast=${contrast}:saturation=${saturation}`);
  }
  if (edit.effects.filterPreset === "bw") {
    postOps.push("hue=s=0");
  }
  if (edit.effects.blur > 0) {
    postOps.push(`gblur=sigma=${edit.effects.blur}`);
  }
  if (edit.effects.vignette > 0) {
    postOps.push(`vignette=PI/${Math.max(2, 8 - Math.round(edit.effects.vignette / 20))}`);
  }

  // 4. Video fade in/out
  if (edit.audio.videoFadeIn > 0) {
    postOps.push(`fade=t=in:st=0:d=${edit.audio.videoFadeIn}`);
  }
  if (edit.audio.videoFadeOut > 0) {
    const fadeOutStart = Math.max(0, duration - edit.audio.videoFadeOut);
    postOps.push(`fade=t=out:st=${fadeOutStart.toFixed(2)}:d=${edit.audio.videoFadeOut}`);
  }

  // 5. Burned-in ASS captions
  if (exportSettings.burnCaptions && edit.captions.enabled && subtitleAssPath) {
    const escapedPath = subtitleAssPath.replace(/\\/g, "/").replace(/:/g, "\\:");
    postOps.push(`ass='${escapedPath}'`);
  }

  if (postOps.length > 0) {
    filters.push(`${currentV}${postOps.join(",")}[vout]`);
    currentV = "[vout]";
  }

  // 6. Audio pipeline
  const inputs = [`-ss ${edit.startTime.toFixed(3)} -t ${duration.toFixed(3)} -i "${inputPath}"`];
  let audioMap = "0:a?";

  if (replacedAudioPath) {
    inputs.push(`-stream_loop -1 -t ${duration.toFixed(3)} -i "${replacedAudioPath}"`);
    audioMap = "1:a";
  } else if (musicPath && edit.audio.musicTrackId && edit.audio.musicTrackId !== "none") {
    inputs.push(`-stream_loop -1 -t ${duration.toFixed(3)} -i "${musicPath}"`);
    const origVol = edit.audio.muted ? 0 : edit.audio.originalVolume / 100;
    const musVol = edit.audio.musicVolume / 100;
    const normFilter = edit.audio.normalizeLoudness ? ",loudnorm=I=-14:TP=-1.5:LRA=11" : "";
    const nrFilter = edit.audio.noiseReduction ? ",afftdn=nf=-25" : "";
    if (edit.audio.duckMusicUnderSpeech) {
      filters.push(
        `[0:a]volume=${origVol.toFixed(2)}${nrFilter}[speech]`,
        `[1:a]volume=${musVol.toFixed(2)},afade=t=in:st=0:d=${edit.audio.musicFadeIn}[bgm]`,
        `[bgm][speech]sidechaincompress=threshold=0.03:ratio=6:attack=50:release=400[ducked]`,
        `[speech][ducked]amix=inputs=2:duration=first${normFilter}[aout]`
      );
    } else {
      filters.push(
        `[0:a]volume=${origVol.toFixed(2)}${nrFilter}[speech]`,
        `[1:a]volume=${musVol.toFixed(2)}[bgm]`,
        `[speech][bgm]amix=inputs=2:duration=first${normFilter}[aout]`
      );
    }
    audioMap = "[aout]";
  } else if (edit.audio.muted) {
    audioMap = "";
  } else {
    const origVol = (edit.audio.originalVolume / 100).toFixed(2);
    const aOps = [`volume=${origVol}`];
    if (edit.audio.noiseReduction) aOps.push("afftdn=nf=-25");
    if (edit.audio.normalizeLoudness) aOps.push("loudnorm=I=-14:TP=-1.5:LRA=11");
    filters.push(`[0:a]${aOps.join(",")}[aout]`);
    audioMap = "[aout]";
  }

  // 7. Codec flags
  let codecFlags = "";
  if (exportSettings.format === "webm") {
    codecFlags = `-c:v libvpx-vp9 -crf ${exportSettings.crf} -b:v ${exportSettings.videoBitrateKbps}k -c:a libopus -b:a ${exportSettings.audioBitrateKbps}k`;
  } else if (exportSettings.format === "mp4_h265") {
    codecFlags = `-c:v libx265 -tag:v hvc1 -crf ${exportSettings.crf} -preset medium -c:a aac -b:a ${exportSettings.audioBitrateKbps}k -movflags +faststart`;
  } else {
    codecFlags = `-c:v libx264 -profile:v high -level 4.1 -pix_fmt yuv420p -crf ${exportSettings.crf} -preset fast -c:a aac -b:a ${exportSettings.audioBitrateKbps}k -movflags +faststart`;
  }

  const filterComplex = `-filter_complex "${filters.join(";")}"`;
  const mapAudio = audioMap ? `-map "${audioMap}"` : "-an";

  return `ffmpeg -y ${inputs.join(" ")} ${filterComplex} -map "${currentV}" ${mapAudio} -r ${exportSettings.fps} ${codecFlags} "${outputPath}"`;
}
